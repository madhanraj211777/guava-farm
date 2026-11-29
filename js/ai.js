/* GUAVA FARM - ai.js
 * Internet parts of the voice assistant:
 *  - Gemini (Google) to understand his Tamil words.  The key is typed once in
 *    BACKUP & MORE and stays on this phone only (never in the app files, never in backups).
 *  - Chrome's Tamil speech-to-text (microphone) and Tamil text-to-speech (voice).
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var DB = GFB.DB;

  var API = 'https://generativelanguage.googleapis.com/v1beta/models/';
  var DEFAULT_MODEL = 'gemini-flash-lite-latest';
  var TIMEOUT_MS = 15000;

  /** A key typed on this phone wins; otherwise the owner's built-in key from config.js. */
  function builtInKey() { return (window.GFB_CONFIG && window.GFB_CONFIG.geminiKey) || ''; }
  function getKey() { return DB.getSetting('aiKey', '').then(function (k) { return k || builtInKey(); }); }
  function getModel() { return DB.getSetting('aiModel', DEFAULT_MODEL).then(function (m) { return m || DEFAULT_MODEL; }); }
  function setKey(k) { geminiBroken = false; ttsBroken = false; return DB.setSetting('aiKey', String(k || '').trim()); }

  // A key the server refused (401/403) is not tried again until the app is reopened (or a new key is typed),
  // so a wrong key can never cause a stream of failing calls.
  var geminiBroken = false, groqBroken = false;
  function setModel(m) { return DB.setSetting('aiModel', String(m || '').trim() || DEFAULT_MODEL); }

  /** Error with a simple Tamil + English message for the farmer. */
  function aiError(code, en, ta) { var e = new Error(en); e.code = code; e.ta = ta; return e; }

  /** One Gemini request. Resolves the raw JSON reply, or rejects with a Tamil + English message. */
  function callGemini(model, body, timeoutMs) {
    if (navigator.onLine === false) return Promise.reject(aiError('offline', 'No internet', 'இணையம் இல்லை'));
    if (geminiBroken) return Promise.reject(aiError('badkey', 'The AI key is wrong', 'AI சாவி தவறு'));
    return getKey().then(function (key) {
      if (!key) throw aiError('nokey', 'AI key is not set', 'AI சாவி அமைக்கப்படவில்லை');
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs || TIMEOUT_MS);
      return fetch(API + encodeURIComponent(model) + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        clearTimeout(timer);
        return res.text().then(function (txt) {
          if (res.status === 429) throw aiError('quota', 'Free AI limit for today is over', 'இன்றைய இலவச AI அளவு முடிந்தது');
          if (res.status === 400 || res.status === 401 || res.status === 403) {
            if (/API key|API_KEY|permission|PERMISSION|unregistered|credential/i.test(txt)) { geminiBroken = true; throw aiError('badkey', 'The AI key is wrong', 'AI சாவி தவறு'); }
            if (/model/i.test(txt)) throw aiError('model', 'AI model name is wrong', 'AI மாடல் பெயர் தவறு');
            throw aiError('server', 'AI error ' + res.status + ': ' + txt.slice(0, 160), 'AI பிழை ' + res.status);
          }
          if (res.status === 404) throw aiError('model', 'AI model not found', 'AI மாடல் கிடைக்கவில்லை');
          if (!res.ok) throw aiError('server', 'AI error ' + res.status, 'AI பிழை ' + res.status);
          return JSON.parse(txt);
        });
      }, function (e) {
        clearTimeout(timer);
        if (e && e.name === 'AbortError') throw aiError('slow', 'AI is too slow', 'AI மிக மெதுவாக உள்ளது');
        throw aiError('offline', 'No internet', 'இணையம் இல்லை');
      });
    });
  }
  function firstPart(data) {
    return data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0];
  }
  function jsonBody(system, parts, schema) {
    return {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: parts }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: schema }
    };
  }
  function readJson(data) {
    var part = firstPart(data);
    if (!part || !part.text) throw aiError('empty', 'AI gave no answer', 'AI பதில் தரவில்லை');
    return JSON.parse(part.text);
  }

  /** Text -> facts (shape = VoiceCore.SCHEMA). */
  function understand(system, prompt, schema) {
    return getModel().then(function (model) {
      return callGemini(model, jsonBody(system, [{ text: prompt }], schema)).then(readJson);
    });
  }

  /**
   * AI EARS: his recorded voice (WAV, base64) -> facts + "heard_text" (what he said, in Tamil letters).
   * One request does both the listening and the understanding.
   */
  function understandAudio(system, prompt, schema, wavB64) {
    return getModel().then(function (model) {
      var parts = [
        { inlineData: { mimeType: 'audio/wav', data: wavB64 } },
        { text: prompt + '\nThe reply is in the AUDIO above (Tamil speech). First write exactly what he said in Tamil letters in heard_text, then fill the other fields.' }
      ];
      return callGemini(model, jsonBody(system, parts, schema), 25000).then(readJson);
    });
  }

  // ------------------------------------------------------------ AI MOUTH (Gemini Tamil voice)
  var TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-2.5-flash-preview-tts'];
  var ttsWorking = null;   // the first TTS model that answered

  /** Tamil text -> {pcm: Int16Array, rate} using Gemini's voice. Tries the known TTS models in order. */
  function synthesize(text) {
    var list = ttsWorking ? [ttsWorking] : TTS_MODELS.slice();
    function attempt(i, lastErr) {
      if (i >= list.length) return Promise.reject(lastErr || aiError('tts', 'AI voice failed', 'AI குரல் வேலை செய்யவில்லை'));
      var body = {
        // ONLY the Tamil sentence: an English instruction here can be read aloud in an English voice.
        contents: [{ parts: [{ text: text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } }
      };
      return callGemini(list[i], body, 25000).then(function (data) {
        var part = firstPart(data);
        var inline = part && (part.inlineData || part.inline_data);
        if (!inline || !inline.data) throw aiError('tts', 'AI voice gave no sound', 'AI குரல் ஒலி தரவில்லை');
        ttsWorking = list[i];
        var mime = inline.mimeType || inline.mime_type || '';
        var m = /rate=(\d+)/.exec(mime);
        return { pcm: GFB.Audio.b64ToInt16(inline.data), rate: m ? parseInt(m[1], 10) : 24000 };
      }).catch(function (e) {
        if (e && (e.code === 'model' || e.code === 'server' || e.code === 'tts')) return attempt(i + 1, e);   // try the next model name
        throw e;
      });
    }
    return attempt(0);
  }

  /** Small test call used by the settings screen. */
  function testKey() {
    return understand('Reply with JSON {"ok": true}.', 'test', { type: 'OBJECT', properties: { ok: { type: 'BOOLEAN' } }, required: ['ok'] });
  }

  // ------------------------------------------------------------ microphone (Tamil)
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  function canListen() { return !!Rec; }

  /**
   * Listen once. handlers: {onText(final), onPartial(text), onError(code), onEnd()}
   * Returns a stop() function.
   */
  function listen(handlers) {
    if (!Rec) { handlers.onError && handlers.onError('unsupported'); return function () {}; }
    var r = new Rec();
    r.lang = earsLangNow === 'en' ? 'en-IN' : 'ta-IN';
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    var gotFinal = false;
    r.onresult = function (ev) {
      var text = '', fin = false;
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        text += ev.results[i][0].transcript;
        if (ev.results[i].isFinal) fin = true;
      }
      if (fin) { gotFinal = true; handlers.onText && handlers.onText(text.trim()); }
      else handlers.onPartial && handlers.onPartial(text.trim());
    };
    r.onerror = function (ev) { handlers.onError && handlers.onError(ev.error || 'error'); };
    r.onend = function () { handlers.onEnd && handlers.onEnd(gotFinal); };
    try { r.start(); } catch (e) { handlers.onError && handlers.onError('start'); }
    return function () { try { r.abort(); } catch (e) { /* ignore */ } };
  }

  // ------------------------------------------------------------ voice (Tamil)
  var voice = null;
  function pickVoice() {
    if (!window.speechSynthesis) return null;
    var list = window.speechSynthesis.getVoices() || [];
    voice = list.filter(function (v) { return /^ta(-|_|$)/i.test(v.lang); })[0] || null;
    return voice;
  }
  if (window.speechSynthesis) {
    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;
  }
  function canSpeak() { return !!window.speechSynthesis; }
  function hasTamilVoice() { return !!(voice || pickVoice()); }

  /** Wait (max 1.5 s) for the phone's voice list, which Chrome loads late. */
  function voicesReady() {
    return new Promise(function (resolve) {
      if (!window.speechSynthesis) { resolve(); return; }
      if ((window.speechSynthesis.getVoices() || []).length) { pickVoice(); resolve(); return; }
      var done = false;
      function fin() { if (!done) { done = true; pickVoice(); resolve(); } }
      window.speechSynthesis.addEventListener && window.speechSynthesis.addEventListener('voiceschanged', fin, { once: true });
      setTimeout(fin, 1500);
    });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var speakToken = 0;

  function speakOne(text, token) {
    return new Promise(function (resolve) {
      if (token !== speakToken) { resolve(); return; }
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ta-IN';
      if (voice) u.voice = voice;
      u.rate = 0.9;
      var done = false;
      function fin(ok) { if (!done) { done = true; GFB.AI.lastSpeak = ok ? 'ok' : 'failed'; resolve(); } }
      u.onend = function () { fin(true); };
      u.onerror = function (e) { GFB.AI.lastSpeakError = e && e.error; fin(false); };
      setTimeout(function () { fin(true); }, Math.min(20000, 2500 + text.length * 130));   // some phones never fire "end"
      try { window.speechSynthesis.resume(); } catch (e) { /* ignore */ }
      window.speechSynthesis.speak(u);
    });
  }

  /** Phone's own voice, sentence by sentence. */
  function speakPhone(text) {
    if (!window.speechSynthesis || !text) return Promise.resolve();
    var token = ++speakToken;
    try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    var parts = String(text).split(/(?<=[.?!])\s+/).filter(function (x) { return x.trim(); });
    return voicesReady().then(function () { return wait(150); }).then(function () {
      return parts.reduce(function (p, part) { return p.then(function () { return speakOne(part, token); }); }, Promise.resolve());
    });
  }
  function stopSpeaking() { speakToken++; try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } if (GFB.Audio) GFB.Audio.stop(); if (webAudio) { try { webAudio.pause(); } catch (e) { /* ignore */ } webAudio = null; } }

  // ------------------------------------------------------------ choosing the voice and the ears
  // voiceOut: 'auto' (phone Tamil voice if installed, else Gemini voice) | 'ai' | 'phone'
  // voiceIn:  'auto' (Gemini listens when a key is set, else the phone) | 'ai' | 'phone'
  function getVoiceOut() { return DB.getSetting('voiceOut', 'auto'); }
  function getVoiceIn() { return DB.getSetting('voiceIn', 'auto'); }
  function setVoiceOut(v) { return DB.setSetting('voiceOut', v); }
  function setVoiceIn(v) { return DB.setSetting('voiceIn', v); }

  /** Gemini's Tamil voice, sentence by sentence (next sentence is fetched while this one plays). */
  function speakAI(text, token) {
    var parts = GFB.Audio.sentences(text);
    var jobs = parts.map(function (p) { return GFB.Audio.voiceFor(p, synthesize); });
    jobs.forEach(function (j) { j.catch(function () {}); });
    return parts.reduce(function (chain, p, i) {
      return chain.then(function () {
        if (token !== speakToken) return;
        return jobs[i].then(function (v) { if (token === speakToken) return GFB.Audio.playPcm(v.pcm, v.rate); });
      });
    }, Promise.resolve()).then(function () { GFB.AI.lastSpeak = 'ok'; GFB.AI.lastSpeakVia = 'ai'; });
  }

  /** Speak Tamil. Resolves when finished. Never throws: if one voice fails the other is tried; the text is always on screen. */
  function getVoiceOn() { return DB.getSetting('voiceOn', true); }
  function setVoiceOn(v) { return DB.setSetting('voiceOn', !!v); }

  /**
   * Speak Tamil. Resolves when finished. Never throws.
   * Rule: never let a non-Tamil voice read Tamil (that sounded like English and disturbed him).
   * If neither the AI Tamil voice nor a phone Tamil voice works, it stays silent - the text is on screen.
   */
  function speak(text) {
    if (!text) return Promise.resolve();
    stopSpeaking();
    if (GFB.Audio) GFB.Audio.unlock();
    var token = speakToken;
    return Promise.all([getVoiceOut(), voicesReady(), getKey(), getVoiceOn()]).then(function (r) {
      var mode = r[0], key = r[2], on = r[3] !== false;
      if (!on) { GFB.AI.lastSpeakVia = 'off'; return; }
      var tamilPhone = !!voice;
      // 1) the phone's own Tamil voice (free, works without internet) - unless he chose the AI voice
      if (tamilPhone && mode !== 'ai' && mode !== 'web') return speakPhone(text).then(function () { GFB.AI.lastSpeakVia = 'phone'; voiceOk(); });
      // 2) Gemini's Tamil voice (needs a key; may not be in the free plan) -> 3) Google Translate's Tamil voice
      var first = key && !ttsBroken && mode !== 'web' ? speakAI(text, token).then(voiceOk) : Promise.reject(new Error('skip'));
      return first.catch(function (e) {
        if (e && e.message !== 'skip') { GFB.AI.lastSpeakError = e.ta || e.message; if (e.code === 'quota' || e.code === 'badkey' || e.code === 'model') ttsBroken = true; }
        if (token !== speakToken) return;
        return speakWeb(text, token).then(function () { GFB.AI.lastSpeakVia = 'web'; voiceOk(); }, function (e2) {
          if (token !== speakToken) return;
          if (tamilPhone) { GFB.AI.lastSpeakVia = 'phone (others failed)'; return speakPhone(text); }
          GFB.AI.lastSpeakVia = 'none'; GFB.AI.lastSpeakError = (e2 && e2.message) || GFB.AI.lastSpeakError;
          noVoice();
        });
      });
    });
  }
  var ttsBroken = false;
  function voiceOk() { if (GFB.AI.noVoice) { GFB.AI.noVoice = false; document.dispatchEvent(new CustomEvent('gfb-voice', { detail: true })); } }
  function noVoice() { if (!GFB.AI.noVoice) { GFB.AI.noVoice = true; document.dispatchEvent(new CustomEvent('gfb-voice', { detail: false })); } }

  /**
   * Google Translate's free Tamil voice (plain <audio>, no key). Unofficial: it may stop working one day,
   * so it is only the last choice after the phone voice and the Gemini voice.
   */
  var webAudio = null;
  var WEB_TTS = [
    function (q) { return 'https://translate.google.com/translate_tts?ie=UTF-8&tl=ta&client=tw-ob&q=' + encodeURIComponent(q); },
    function (q) { return 'https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=ta&client=gtx&q=' + encodeURIComponent(q); }
  ];
  var webPick = 0;
  function playUrl(url, token) {
    return new Promise(function (resolve, reject) {
      if (token !== speakToken) { resolve(); return; }
      var a = new Audio();
      a.referrerPolicy = 'no-referrer';         // Google refuses some requests that say which site they came from
      a.preload = 'auto';
      webAudio = a;
      var started = false;
      var t = setTimeout(function () { if (!started) reject(new Error('Web voice too slow')); }, 9000);
      a.onplaying = function () { started = true; clearTimeout(t); t = setTimeout(resolve, 25000); };
      a.onended = function () { clearTimeout(t); resolve(); };
      a.onerror = function () { clearTimeout(t); reject(new Error('Web voice failed')); };
      a.src = url;
      var p = a.play();
      if (p && p.catch) p.catch(function (e) { clearTimeout(t); reject(e); });
    });
  }
  function speakWeb(text, token) {
    if (navigator.onLine === false) return Promise.reject(new Error('offline'));
    var parts = [];
    GFB.Audio.sentences(text).forEach(function (p) {
      while (p.length > 180) { var cut = p.lastIndexOf(' ', 180); if (cut < 60) cut = 180; parts.push(p.slice(0, cut)); p = p.slice(cut).trim(); }
      if (p) parts.push(p);
    });
    return parts.reduce(function (chain, p) {
      return chain.then(function () {
        if (token !== speakToken) return;
        return playUrl(WEB_TTS[webPick](p), token).catch(function (e) {      // first address failed: try the other one
          if (token !== speakToken) return;
          webPick = (webPick + 1) % WEB_TTS.length;
          return playUrl(WEB_TTS[webPick](p), token).catch(function () { throw e; });
        });
      });
    }, Promise.resolve());
  }

  // ------------------------------------------------------------ GROQ EARS (free Whisper Large v3)
  var groqKeyTyped = '';
  /** A Groq key typed on this phone (BACKUP & MORE) wins over the built-in one from config.js. */
  function groqKey() { return groqKeyTyped || (window.GFB_CONFIG && window.GFB_CONFIG.groqKey) || ''; }
  function loadGroqKey() { return DB.getSetting('groqKey', '').then(function (k) { groqKeyTyped = String(k || '').trim(); return groqKey(); }); }
  function setGroqKey(k) { groqKeyTyped = String(k || '').trim(); groqBroken = false; return DB.setSetting('groqKey', groqKeyTyped); }
  function groqModel() { return (window.GFB_CONFIG && window.GFB_CONFIG.groqModel) || 'whisper-large-v3'; }

  /**
   * His recorded voice (WAV base64) -> Tamil text, using Groq's Whisper.
   * hint: Tamil words to expect (customer names, guava words) - helps names and numbers.
   */
  function transcribeGroq(wavB64, hint) {
    if (navigator.onLine === false) return Promise.reject(aiError('offline', 'No internet', 'இணையம் இல்லை'));
    var key = groqKey();
    if (!key) return Promise.reject(aiError('nokey', 'Groq key is not set', 'Groq சாவி இல்லை'));
    if (groqBroken) return Promise.reject(aiError('badkey', 'The Groq key is wrong', 'Groq சாவி தவறு'));
    return getEarsLang().then(function (lang) { return groqCall(key, wavB64, hint, lang); });
  }
  /**
   * Which language the ears expect: 'ta' (Tamil; English words in between also work - default),
   * 'auto' (Tamil, English or mixed - Whisper decides) or 'en' (English).
   */
  function getEarsLang() { return DB.getSetting('earsLang', 'ta').then(function (v) { return v === 'auto' || v === 'en' ? v : 'ta'; }); }
  function setEarsLang(v) { earsLangNow = v === 'auto' || v === 'en' ? v : 'ta'; return DB.setSetting('earsLang', earsLangNow); }
  var earsLangNow = 'ta';
  function groqCall(key, wavB64, hint, lang) {
    var form = new FormData();
    form.append('file', new Blob([GFB.Audio.b64ToBytes(wavB64)], { type: 'audio/wav' }), 'speech.wav');
    form.append('model', groqModel());
    if (lang !== 'auto') form.append('language', lang);
    form.append('temperature', '0');
    form.append('response_format', 'verbose_json');   // gives "no_speech_prob" per piece, to drop noise
    if (hint) form.append('prompt', hint);
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
    return fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: form, signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      return res.text().then(function (txt) {
        if (res.status === 401 || res.status === 403) { groqBroken = true; throw aiError('badkey', 'The Groq key is wrong', 'Groq சாவி தவறு'); }
        if (res.status === 429) throw aiError('quota', 'Free Groq limit is over for now', 'இலவச Groq அளவு இப்போது முடிந்தது');
        if (!res.ok) throw aiError('server', 'Groq error ' + res.status + ': ' + txt.slice(0, 160), 'Groq பிழை ' + res.status);
        var data = JSON.parse(txt);
        var text = String(data.text || '').trim();
        if (GFB.VoiceCore && GFB.VoiceCore.isNoiseResult(data, hint)) { GFB.AI.lastDropped = text; return ''; }
        return text;
      });
    }, function (e) {
      clearTimeout(timer);
      if (e && e.name === 'AbortError') throw aiError('slow', 'Groq is too slow', 'Groq மிக மெதுவாக உள்ளது');
      throw aiError('offline', 'Cannot reach Groq', 'Groq-ஐ அடைய முடியவில்லை');
    });
  }

  /** Which ears to use now: 'groq' (record + Groq Whisper), 'ai' (record + Gemini), 'phone' (Chrome speech service) or 'none'. */
  function earsMode() {
    return Promise.all([getVoiceIn(), getKey(), getEarsLang().then(function (v) { earsLangNow = v; }), loadGroqKey()]).then(function (r) {
      var mode = r[0], gem = !!r[1] && !geminiBroken, rec = !!(GFB.Audio && GFB.Audio.canRecord()), groq = !!groqKey() && !groqBroken && rec;
      if (mode === 'phone') return canListen() ? 'phone' : groq ? 'groq' : (gem && rec ? 'ai' : 'none');
      if (mode === 'ai') return gem && rec ? 'ai' : groq ? 'groq' : canListen() ? 'phone' : 'none';
      if (groq) return 'groq';                                   // auto / groq: Groq first
      if (gem && rec) return 'ai';
      return canListen() ? 'phone' : 'none';
    });
  }

  /** For the TEST buttons: what this phone can do. */
  function speakerInfo() {
    return voicesReady().then(function () {
      var list = (window.speechSynthesis && window.speechSynthesis.getVoices()) || [];
      return { supported: !!window.speechSynthesis, voices: list.length, tamil: voice ? (voice.name + ' (' + voice.lang + ')') : null };
    });
  }

  GFB.AI = {
    understand: understand, understandAudio: understandAudio, synthesize: synthesize, testKey: testKey, builtInKey: builtInKey, getKey: getKey, setKey: setKey, getModel: getModel, setModel: setModel, DEFAULT_MODEL: DEFAULT_MODEL,
    canListen: canListen, listen: listen, canSpeak: canSpeak, hasTamilVoice: hasTamilVoice, speak: speak, speakPhone: speakPhone, stopSpeaking: stopSpeaking, speakerInfo: speakerInfo,
    earsMode: earsMode, getVoiceOn: getVoiceOn, setVoiceOn: setVoiceOn, transcribeGroq: transcribeGroq, groqKey: groqKey, loadGroqKey: loadGroqKey, setGroqKey: setGroqKey, speakWeb: function (t) { stopSpeaking(); return speakWeb(t, speakToken); },
    testVoice: function (which, t) {         // for BACKUP & MORE → voice test: one engine at a time, with the real error
      stopSpeaking(); if (GFB.Audio) GFB.Audio.unlock();
      var tok = speakToken;
      if (which === 'phone') return voicesReady().then(function () { if (!voice) throw new Error('No Tamil voice installed on this phone'); return speakPhone(t); });
      if (which === 'ai') return getKey().then(function (k) { if (!k) throw new Error('No Gemini key'); return speakAI(t, tok); });
      return speakWeb(t, tok);
    }, getEarsLang: getEarsLang, setEarsLang: setEarsLang, getVoiceOut: getVoiceOut, getVoiceIn: getVoiceIn, setVoiceOut: setVoiceOut, setVoiceIn: setVoiceIn
  };
})();
