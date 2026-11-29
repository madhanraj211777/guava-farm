/* Tests for the recording / playback helpers. Run: node --test tests/audio.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../js/audio.js');
const V = require('../js/voice-core.js');

test('WAV file is a valid 16 kHz mono 16-bit file', () => {
  const f = new Float32Array([0, 0.5, -0.5, 1, -1, 2]);
  const w = A.encodeWav(f, 16000);
  const dv = new DataView(w.buffer);
  const str = (o, n) => String.fromCharCode(...w.slice(o, o + n));
  assert.equal(str(0, 4), 'RIFF'); assert.equal(str(8, 4), 'WAVE'); assert.equal(str(12, 4), 'fmt '); assert.equal(str(36, 4), 'data');
  assert.equal(dv.getUint16(22, true), 1);          // mono
  assert.equal(dv.getUint32(24, true), 16000);      // sample rate
  assert.equal(dv.getUint16(34, true), 16);         // bits
  assert.equal(dv.getUint32(40, true), f.length * 2);
  assert.equal(w.length, 44 + f.length * 2);
  assert.equal(dv.getInt16(44 + 3 * 2, true), 32767);   // 1.0
  assert.equal(dv.getInt16(44 + 4 * 2, true), -32768);  // -1.0
  assert.equal(dv.getInt16(44 + 5 * 2, true), 32767);   // 2.0 is clipped
});

test('48 kHz is reduced to 16 kHz', () => {
  const f = new Float32Array(48000).fill(0.25);
  const d = A.downsample(f, 48000, 16000);
  assert.equal(d.length, 16000);
  assert.ok(Math.abs(d[100] - 0.25) < 1e-6);
});

test("Gemini's voice (base64 PCM) decodes to the right samples", () => {
  const pcm = new Int16Array([0, 1, -1, 32767, -32768, 1234]);
  const b64 = Buffer.from(pcm.buffer).toString('base64');
  assert.deepEqual(Array.from(A.b64ToInt16(b64)), Array.from(pcm));
  const bytes = new Uint8Array([1, 2, 3, 250]);
  assert.deepEqual(Array.from(A.b64ToBytes(A.bytesToB64(bytes))), [1, 2, 3, 250]);
});

test('silence detection: waits, hears speech, stops ~1.3 s after he stops', () => {
  const vad = A.makeVad();
  const frame = 85;     // ~4096 samples at 48 kHz
  const feed = (level, ms) => { let st; for (let t = 0; t < ms; t += frame) st = vad.feed(level, frame); return st; };
  assert.equal(feed(0.003, 400), 'waiting');        // quiet room (calibration)
  assert.equal(feed(0.004, 800), 'waiting');
  assert.equal(feed(0.08, 1500), 'speaking');       // he talks
  assert.equal(feed(0.004, 700), 'speaking');       // short pause inside a sentence: keep listening
  assert.equal(feed(0.08, 500), 'speaking');
  assert.equal(feed(0.004, 1400), 'done');          // finished
});

test('silence detection: nothing said, and never-ending noise', () => {
  let vad = A.makeVad();
  let st; for (let t = 0; t < 7200; t += 85) st = vad.feed(0.002, 85);
  assert.equal(st, 'nospeech');
  vad = A.makeVad();
  for (let t = 0; t < 400; t += 85) vad.feed(0.002, 85);
  for (let t = 0; t < 15200; t += 85) st = vad.feed(0.2, 85);
  assert.equal(st, 'toolong');
  // a single click is not speech
  vad = A.makeVad();
  for (let t = 0; t < 400; t += 85) vad.feed(0.002, 85);
  assert.equal(vad.feed(0.5, 85), 'waiting');
  assert.equal(vad.feed(0.002, 85), 'waiting');
});

test('sentences are split for speaking (and for remembering fixed questions)', () => {
  assert.deepEqual(A.sentences('முருகன், இன்னிக்கு. சிவப்பு கொய்யா எத்தனை கிலோ? வாங்கலைன்னா "இல்லை" சொல்லுங்க.'),
    ['முருகன், இன்னிக்கு.', 'சிவப்பு கொய்யா எத்தனை கிலோ?', 'வாங்கலைன்னா "இல்லை" சொல்லுங்க.']);
});

test('the voice request asks Gemini to write down what he said', () => {
  assert.equal(V.SCHEMA_AUDIO.properties.heard_text.type, 'STRING');
  assert.ok(V.SCHEMA_AUDIO.required.includes('heard_text'));
  assert.equal(V.SCHEMA.properties.heard_text, undefined, 'the text request is unchanged');
});
