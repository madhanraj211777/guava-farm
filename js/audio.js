/* GUAVA FARM - audio.js
 * "Like ChatGPT voice": the app itself records his voice (no phone speech service needed),
 * notices when he has finished talking, packs it as a small WAV for Gemini, and plays
 * Gemini's Tamil voice (no Tamil voice needs to be installed on the phone).
 * The pure parts (WAV, silence detection, base64) are tested in Node.
 */
(function (root) {
  'use strict';
  var A = {};

  // ------------------------------------------------------------ pure helpers (tested)
  /** Average the samples down to `outRate` (e.g. 48000 -> 16000). */
  A.downsample = function (f32, inRate, outRate) {
    if (outRate >= inRate) return f32;
    var ratio = inRate / outRate, n = Math.floor(f32.length / ratio), out = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var a = Math.floor(i * ratio), b = Math.min(f32.length, Math.floor((i + 1) * ratio)), sum = 0;
      for (var j = a; j < b; j++) sum += f32[j];
      out[i] = sum / Math.max(1, b - a);
    }
    return out;
  };
  /** Float samples (-1..1) -> 16-bit mono WAV bytes. */
  A.encodeWav = function (f32, rate) {
    var buf = new ArrayBuffer(44 + f32.length * 2), v = new DataView(buf);
    function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + f32.length * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, f32.length * 2, true);
    for (var i = 0; i < f32.length; i++) {
      var x = Math.max(-1, Math.min(1, f32[i]));
      v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return new Uint8Array(buf);
  };
  A.bytesToB64 = function (bytes) {
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined') return Buffer.from(bytes).toString('base64');
    var s = '', chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  };
  A.b64ToBytes = function (b64) {
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
    var s = atob(b64), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  };
  /** Gemini's voice comes as raw 16-bit little-endian PCM. */
  A.b64ToInt16 = function (b64) {
    var bytes = A.b64ToBytes(b64), n = Math.floor(bytes.length / 2), out = new Int16Array(n);
    for (var i = 0; i < n; i++) { var u = bytes[2 * i] | (bytes[2 * i + 1] << 8); out[i] = u >= 0x8000 ? u - 0x10000 : u; }
    return out;
  };
  A.rms = function (f32) {
    var s = 0;
    for (var i = 0; i < f32.length; i++) s += f32[i] * f32[i];
    return Math.sqrt(s / Math.max(1, f32.length));
  };

  /**
   * Silence detection, fed with the loudness of each small piece of sound.
   * feed(rms, ms) -> 'waiting' | 'speaking' | 'done' | 'nospeech' | 'toolong'
   */
  A.makeVad = function (o) {
    o = Object.assign({ calibrateMs: 350, endSilenceMs: 1300, minSpeechMs: 300, noSpeechMs: 7000, maxMs: 15000, minLevel: 0.012, factor: 3 }, o || {});
    var t = 0, noise = 0, nNoise = 0, started = -1, lastLoud = -1, loudRun = 0;
    return {
      threshold: function () { return Math.max(o.minLevel, (nNoise ? noise / nNoise : 0) * o.factor); },
      feed: function (level, ms) {
        t += ms;
        if (t <= o.calibrateMs && started < 0) { noise += level; nNoise++; return 'waiting'; }
        var thr = this.threshold();
        if (level > thr) { loudRun++; lastLoud = t; if (started < 0 && loudRun >= 2) started = t - ms; }
        else loudRun = 0;
        if (started < 0) return t >= o.noSpeechMs ? 'nospeech' : 'waiting';
        if (t - started >= o.maxMs) return 'toolong';
        if (t - lastLoud >= o.endSilenceMs && lastLoud - started >= o.minSpeechMs) return 'done';
        if (t - lastLoud >= o.endSilenceMs) { started = -1; loudRun = 0; return t >= o.noSpeechMs ? 'nospeech' : 'waiting'; }   // a short noise, not speech: forget it
        return 'speaking';
      }
    };
  };

  /** Split a Tamil sentence list into pieces to speak (and remember) one by one. */
  A.sentences = function (text) {
    return String(text || '').split(/(?<=[.?!])\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = A; return; }

  // ------------------------------------------------------------ browser: one shared audio engine
  var GFB = root.GFB = root.GFB || {};
  var ctx = null, stream = null;
  function audioCtx() {
    var C = root.AudioContext || root.webkitAudioContext;
    if (!C) return null;
    if (!ctx) ctx = new C();
    return ctx;
  }
  /** Must be called from a tap (Chrome only allows sound after a tap). */
  A.unlock = function () { var c = audioCtx(); if (c && c.state === 'suspended') c.resume(); };
  A.canRecord = function () { return !!(root.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && audioCtx()); };

  function micStream() {
    if (stream && stream.active) return Promise.resolve(stream);
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      .then(function (s) { stream = s; return s; });
  }
  A.releaseMic = function () { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } };

  /**
   * Record one reply. Stops by itself ~1.3 s after he stops talking.
   * h: {onLevel(0..1), onSpeechStart(), onDone(wavB64), onError(code)}   Returns stop().
   */
  A.record = function (h) {
    var c = audioCtx(), stopped = false, node, src, chunks = [], pre = [], vad = A.makeVad({ minSpeechMs: 550, minLevel: 0.02, factor: 3.5 });   // ignore short noises (a cough, a vehicle, a click)
    if (!c) { h.onError && h.onError('unsupported'); return function () {}; }
    A.unlock();
    micStream().then(function (s) {
      if (stopped) return;
      src = c.createMediaStreamSource(s);
      node = c.createScriptProcessor(4096, 1, 1);
      var ms = 4096 / c.sampleRate * 1000, speaking = false;
      node.onaudioprocess = function (ev) {
        if (stopped) return;
        var data = new Float32Array(ev.inputBuffer.getChannelData(0));
        var level = A.rms(data);
        h.onLevel && h.onLevel(Math.min(1, level * 8));
        var st = vad.feed(level, ms);
        if (st === 'waiting') {
          if (speaking) { speaking = false; chunks = []; pre = []; h.onNoise && h.onNoise(); }   // that was only a noise: start again
          pre.push(data); if (pre.length > 6) pre.shift(); return;                                // keep ~0.5 s before he starts
        }
        if (!speaking && st !== 'nospeech') { speaking = true; chunks = pre.slice(); h.onSpeechStart && h.onSpeechStart(); }
        if (speaking) chunks.push(data);
        if (st === 'nospeech') { finish(); h.onError && h.onError('no-speech'); }
        else if (st === 'done' || st === 'toolong') { finish(); deliver(); }
      };
      src.connect(node); node.connect(c.destination);
    }).catch(function (e) {
      h.onError && h.onError(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'not-allowed' : e && e.name === 'NotFoundError' ? 'audio-capture' : 'start');
    });
    function finish() {
      stopped = true;
      try { node && node.disconnect(); src && src.disconnect(); } catch (e) { /* ignore */ }
    }
    function deliver() {
      var len = chunks.reduce(function (a, x) { return a + x.length; }, 0), all = new Float32Array(len), o = 0;
      chunks.forEach(function (x) { all.set(x, o); o += x.length; });
      var wav = A.encodeWav(A.downsample(all, c.sampleRate, 16000), 16000);
      h.onDone && h.onDone(A.bytesToB64(wav));
    }
    return function () { if (!stopped) finish(); };
  };

  // ------------------------------------------------------------ playing Gemini's voice
  var playing = null;
  A.stop = function () { if (playing) { try { playing.stop(); } catch (e) { /* ignore */ } playing = null; } };
  /** Play 16-bit PCM. Resolves when finished. */
  /** Wake the sound engine (Chrome keeps it asleep until he taps). Rejects if it stays asleep. */
  A.awake = function () {
    var c = audioCtx();
    if (!c) return Promise.reject(new Error('No sound'));
    if (c.state === 'running') return Promise.resolve(c);
    return Promise.race([c.resume().then(function () { return c; }), new Promise(function (r) { setTimeout(r, 700); })]).then(function () {
      if (c.state !== 'running') { var e = new Error('Sound is asleep - tap the screen once'); e.code = 'asleep'; throw e; }
      return c;
    });
  };
  // the first touch anywhere wakes the sound engine (so the voice can play later)
  if (root.document) ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { root.document.addEventListener(ev, function () { A.unlock(); }, { passive: true }); });

  A.playPcm = function (pcm, rate) {
    var c = audioCtx();
    if (!c || !pcm || !pcm.length) return Promise.resolve();
    return A.awake().then(function () { return playNow(c, pcm, rate); });
  };
  function playNow(c, pcm, rate) {
    var buf = c.createBuffer(1, pcm.length, rate), ch = buf.getChannelData(0);
    for (var i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    return new Promise(function (resolve) {
      var s = c.createBufferSource();
      s.buffer = buf; s.connect(c.destination);
      s.onended = function () { if (playing === s) playing = null; resolve(); };
      A.stop(); playing = s; s.start();
      setTimeout(resolve, buf.duration * 1000 + 1500);     // safety net
    });
  }

  // Remembered sentences (fixed questions are fetched once, then reused offline and for free)
  var mem = {};
  var CACHE = 'tts-cache-v2';     // v1 could contain sentences spoken with an English instruction: thrown away
  if (root.caches) root.caches.delete('tts-cache-v1').catch(function () {});
  function cacheKey(text) { return 'https://tts.local/' + encodeURIComponent(text); }
  A.voiceFor = function (text, synth) {
    if (mem[text]) return Promise.resolve(mem[text]);
    var store = root.caches ? root.caches.open(CACHE) : Promise.resolve(null);
    return store.then(function (cache) {
      return (cache ? cache.match(cacheKey(text)) : Promise.resolve(null)).then(function (hit) {
        if (hit) return hit.json().then(function (j) { var v = { pcm: A.b64ToInt16(j.b64), rate: j.rate }; mem[text] = v; return v; });
        return synth(text).then(function (v) {
          mem[text] = v;
          if (cache && !/\d/.test(text)) {          // only sentences without numbers are worth remembering
            var bytes = new Uint8Array(v.pcm.buffer, v.pcm.byteOffset, v.pcm.byteLength);
            cache.put(cacheKey(text), new Response(JSON.stringify({ b64: A.bytesToB64(bytes), rate: v.rate }), { headers: { 'Content-Type': 'application/json' } })).catch(function () {});
          }
          return v;
        });
      });
    });
  };

  GFB.Audio = A;
})(typeof window !== 'undefined' ? window : globalThis);
