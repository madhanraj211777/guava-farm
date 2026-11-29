/* GUAVA FARM - settings.js
 * Settings & Backup screen: backup, restore, language, demo data, install help.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, DB = GFB.DB, UI = GFB.UI;

  function agoText(ts) {
    if (!ts) return null;
    var days = Math.floor((Date.now() - ts) / 86400000);
    if (days <= 0) return bi('today', 'இன்று');
    return bi(days + ' day(s) ago', days + ' நாள் முன்');
  }

  /** Three tests so the owner can see which part works on this phone. */
  function testsBox() {
    var AI = GFB.AI;
    var out = h('div', { class: 'test-out', id: 'test-out' });
    function line(ok, en, ta) { out.appendChild(h('div', { class: 'test-line ' + (ok ? 'ok' : 'bad') }, ok ? '✅ ' : '❌ ', bi(en, ta))); }
    function speaker() {
      GFB.clear(out);
      if (GFB.Audio) GFB.Audio.unlock();
      Promise.all([AI.speakerInfo(), AI.getVoiceOut(), AI.getKey()]).then(function (r) {
        var inf = r[0], mode = r[1], key = r[2];
        line(!!inf.tamil || !!key, inf.tamil ? 'Phone Tamil voice: ' + inf.tamil : 'No Tamil voice on the phone' + (key ? ' – the AI voice will be used.' : '.'),
          inf.tamil ? 'போனில் தமிழ் குரல்: ' + inf.tamil : 'போனில் தமிழ் குரல் இல்லை' + (key ? ' – AI குரல் பயன்படும்.' : '.'));
        line(true, 'Speaking now... (setting: ' + mode + ')', 'இப்போ பேசுகிறது... (' + mode + ')');
        return AI.speak('வணக்கம். நான் தமிழில் பேசுகிறேன். கேட்குதா?').then(function () {
          var via = AI.lastSpeakVia || '?';
          var ok = via === 'ai' || (via === 'phone' && AI.lastSpeak === 'ok');
          line(ok, 'Spoke with: ' + via + (AI.lastSpeakError ? ' (' + AI.lastSpeakError + ')' : '') + '. Did you hear it?',
            'பேசியது: ' + via + (AI.lastSpeakError ? ' (' + AI.lastSpeakError + ')' : '') + '. கேட்டதா?');
        });
      });
    }
    function mic() {
      GFB.clear(out);
      if (GFB.Audio) GFB.Audio.unlock();
      AI.earsMode().then(function (ears) {
        if (ears === 'none') { line(false, 'This browser cannot listen. Use Chrome on Android.', 'இந்த உலாவி கேட்க முடியாது. Android Chrome பயன்படுத்துங்க.'); return; }
        line(true, (ears === 'ai' ? 'AI is listening' : 'Phone is listening') + '... say something in Tamil now.', (ears === 'ai' ? 'AI கேட்கிறது' : 'போன் கேட்கிறது') + '... இப்போ தமிழில் ஏதாவது சொல்லுங்க.');
        function err(code) {
          var map = { 'not-allowed': ['Microphone is blocked. Chrome: tap 🔒 → Microphone → Allow.', 'மைக் தடுக்கப்பட்டுள்ளது. Chrome-இல் 🔒 → Microphone → Allow.'],
            'service-not-allowed': ['Microphone is blocked. Chrome: tap 🔒 → Microphone → Allow.', 'மைக் தடுக்கப்பட்டுள்ளது. Chrome-இல் 🔒 → Microphone → Allow.'],
            'no-speech': ['Heard nothing. Speak louder, closer to the phone.', 'எதுவும் கேட்கலை. சத்தமா, போனுக்கு அருகில் பேசுங்க.'],
            'network': ['Speech needs internet.', 'குரல் கேட்க இணையம் தேவை.'],
            'audio-capture': ['No microphone found.', 'மைக் கிடைக்கவில்லை.'],
            'language-not-supported': ['Tamil speech is not supported here.', 'இங்கு தமிழ் குரல் வசதி இல்லை.'] };
          var m = map[code] || ['Microphone error: ' + code, 'மைக் பிழை: ' + code];
          line(false, m[0], m[1]);
        }
        if (ears === 'groq') {
          GFB.Audio.record({
            onSpeechStart: function () { line(true, 'Hearing you...', 'கேட்கிறேன்...'); },
            onDone: function (wav) {
              line(true, 'Sending to Groq (Whisper)...', 'Groq-க்கு அனுப்புகிறது...');
              var t0 = Date.now();
              AI.transcribeGroq(wav, '').then(function (t) {
                line(!!t, 'Groq heard (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s): ' + (t || '(nothing)'), 'Groq கேட்டது: ' + (t || '(எதுவும் இல்லை)'));
              }, function (e) { line(false, 'Groq: ' + e.message, 'Groq: ' + (e.ta || e.message)); });
            },
            onError: err
          });
          return;
        }
        if (ears === 'phone') {
          AI.listen({ onText: function (t) { line(true, 'Heard: ' + t, 'கேட்டது: ' + t); }, onError: err });
          return;
        }
        GFB.Audio.record({
          onSpeechStart: function () { line(true, 'Hearing you...', 'கேட்கிறேன்...'); },
          onDone: function (wav) {
            line(true, 'Sending to the AI...', 'AI-க்கு அனுப்புகிறது...');
            AI.understandAudio('Write down exactly what was said, in the language spoken.', 'Transcribe.', { type: 'OBJECT', properties: { heard_text: { type: 'STRING' } }, required: ['heard_text'] }, wav)
              .then(function (r) { line(!!r.heard_text, 'Heard: ' + (r.heard_text || '(nothing)'), 'கேட்டது: ' + (r.heard_text || '(எதுவும் இல்லை)')); },
                function (e) { line(false, 'AI: ' + e.message, 'AI: ' + (e.ta || e.message)); });
          },
          onError: err
        });
      });
    }
    function ai() {
      GFB.clear(out);
      line(true, 'Asking the AI...', 'AI-இடம் கேட்கிறது...');
      AI.testKey().then(function () { line(true, 'The AI answered. The key works.', 'AI பதில் கொடுத்தது. சாவி வேலை செய்கிறது.'); },
        function (e) { line(false, 'AI: ' + e.message, 'AI: ' + (e.ta || e.message)); });
    }
    function modeRow(label, getter, setter, opts) {
      var row = h('div', { class: 'chips' });
      getter().then(function (cur) {
        opts.forEach(function (o) {
          row.appendChild(h('button', { type: 'button', class: 'chip' + (cur === o[0] ? ' on' : ''), 'data-mode': o[0], onclick: function () {
            setter(o[0]).then(function () { Array.prototype.forEach.call(row.children, function (c) { c.classList.toggle('on', c.getAttribute('data-mode') === o[0]); }); });
          } }, o[1]));
        });
      });
      return h('div', null, h('div', { class: 'lbl' }, label), row);
    }
    return h('div', { class: 'tests-box' },
      modeRow(bi('Speaking voice', 'பேசும் குரல்'), AI.getVoiceOut, AI.setVoiceOut,
        [['auto', bi('AUTO', 'தானாக')], ['phone', bi('PHONE VOICE', 'போன் குரல்')], ['ai', bi('GEMINI VOICE', 'Gemini குரல்')], ['web', bi('GOOGLE TRANSLATE VOICE', 'Google Translate குரல்')]]),
      h('details', { class: 'more', id: 'tamil-voice-help' }, h('summary', null, '🔊 ', bi('No Tamil voice? Install it (free, works offline)', 'தமிழ் குரல் வரலையா? நிறுவுங்க (இலவசம்)')),
        h('ol', { class: 'more-body' },
          h('li', null, bi('Android Settings → System → Languages → Text-to-speech output', 'Android Settings → System → Languages → Text-to-speech output')),
          h('li', null, bi('Preferred engine: "Speech Services by Google"', 'Engine: "Speech Services by Google"')),
          h('li', null, bi('Tap ⚙ → Install voice data → தமிழ் (India) → download', '⚙ → Install voice data → தமிழ் (India) → பதிவிறக்கு')),
          h('li', null, bi('Close and open the app, then tap 🔊 SPEAKER below', 'ஆப்பை மூடி திறந்து, கீழே 🔊 தொடுங்க')),
          h('a', { class: 'btn btn-ghost btn-block', href: 'https://play.google.com/store/apps/details?id=com.google.android.tts', target: '_blank', rel: 'noopener' }, '⬇ ', bi('Get "Speech Services by Google"', '"Speech Services by Google" பெறு')))),
      modeRow(bi('Listening', 'கேட்பது'), AI.getVoiceIn, AI.setVoiceIn,
        [['auto', bi('AUTO (GROQ)', 'தானாக (Groq)')], ['ai', bi('GEMINI EARS', 'Gemini காது')], ['phone', bi('PHONE', 'போன்')]]),
      modeRow(bi('Spoken language', 'பேச்சு மொழி'), AI.getEarsLang, AI.setEarsLang,
        [['ta', bi('TAMIL (+ English mixed)', 'தமிழ் (+ English கலந்து)')], ['auto', bi('ANY – app decides', 'எதுவானாலும் – தானா')], ['en', bi('ENGLISH', 'English')]]),
      voiceTest(),
      h('div', { class: 'lbl' }, '🔧 ', bi('Test on this phone', 'இந்த போனில் சோதனை')),
      h('div', { class: 'test-btns' },
        h('button', { type: 'button', class: 'btn btn-ghost', id: 'test-speaker', onclick: speaker }, '🔊 ', bi('SPEAKER', 'பேச்சு')),
        h('button', { type: 'button', class: 'btn btn-ghost', id: 'test-mic', onclick: mic }, '🎤 ', bi('MICROPHONE', 'மைக்')),
        h('button', { type: 'button', class: 'btn btn-ghost', id: 'test-ai', onclick: ai }, '🤖 ', bi('AI', 'AI'))),
      out);
  }

  /** 🔊 Which Tamil voice works on THIS phone? Try each one; the first that works can be chosen. */
  function voiceTest() {
    var AI = GFB.AI, res = h('div', { class: 'vt-results', id: 'voice-test-results' });
    var SAY = 'வணக்கம். இது கொய்யா தோட்டம் ஆப்.';
    function run(which, label, mode) {
      var line = h('div', { class: 'test-line', 'data-voice': which }, '⏳ ', label, ' …');
      res.insertBefore(line, res.firstChild);
      AI.testVoice(which, SAY).then(function () {
        GFB.clear(line); line.className = 'test-line ok';
        line.appendChild(document.createTextNode('✅ ')); line.appendChild(label);
        line.appendChild(h('span', null, ' – ', bi('did you hear it?', 'கேட்டதா?'), ' '));
        line.appendChild(h('button', { type: 'button', class: 'btn btn-small btn-primary', onclick: function () {
          AI.setVoiceOut(mode).then(function () { UI.toast(bi('This voice will be used', 'இந்த குரல் பயன்படும்')); });
        } }, bi('USE THIS', 'இதை வை')));
      }, function (e) {
        GFB.clear(line); line.className = 'test-line bad';
        line.appendChild(document.createTextNode('❌ ')); line.appendChild(label);
        line.appendChild(document.createTextNode(' – ' + ((e && (e.ta || e.message)) || 'failed')));
      });
    }
    return h('div', { class: 'voice-test' },
      h('div', { class: 'lbl' }, '🔊 ', bi('Voice test – tap each, listen', 'குரல் சோதனை – ஒவ்வொன்றையும் தொட்டு கேளுங்க')),
      h('div', { class: 'test-btns' },
        h('button', { type: 'button', class: 'btn btn-ghost', id: 'vt-phone', onclick: function () { run('phone', bi('Phone voice', 'போன் குரல்'), 'phone'); } }, '📱 ', bi('PHONE', 'போன்')),
        h('button', { type: 'button', class: 'btn btn-ghost', id: 'vt-web', onclick: function () { run('web', bi('Google voice', 'Google குரல்'), 'web'); } }, '🌐 ', bi('GOOGLE', 'Google')),
        h('button', { type: 'button', class: 'btn btn-ghost', id: 'vt-ai', onclick: function () { run('ai', bi('Gemini voice', 'Gemini குரல்'), 'ai'); } }, '🤖 ', bi('GEMINI', 'Gemini'))),
      h('div', { class: 'hint small' }, bi('Also check: phone volume is up (media volume), and the phone is not on silent.', 'போன் சத்தம் (Media volume) கூட்டி வைங்க. Silent-ல இல்லாம பாருங்க.')),
      res);
  }

  /** Groq key (the "ears"): a key typed here replaces the built-in one, e.g. when it expired. */
  function groqBox() {
    var AI = GFB.AI;
    var inp = h('input', { type: 'password', class: 'txt', id: 'groq-key', autocomplete: 'off', placeholder: 'gsk_…' });
    var st = h('div', { class: 'backup-status', id: 'groq-status' });
    function show(ok, node) { st.className = 'backup-status ' + (ok ? 'ok' : 'bad'); GFB.clear(st); st.appendChild(node); }
    AI.loadGroqKey().then(function (k) { if (k) show(true, bi('Groq key in use (ends with …' + k.slice(-4) + ')', 'Groq சாவி உள்ளது (கடைசி …' + k.slice(-4) + ')')); else show(false, bi('No Groq key', 'Groq சாவி இல்லை')); });
    return h('div', { class: 'tests-box' },
      h('div', { class: 'lbl' }, '👂 ', bi('Groq key (listening). Free at console.groq.com → API Keys', 'Groq சாவி (கேட்பது). console.groq.com-இல் இலவசம்')),
      st, inp,
      h('button', { type: 'button', class: 'btn btn-primary btn-block', id: 'groq-save', onclick: function () {
        var k = inp.value.trim();
        if (!/^gsk_/.test(k)) { show(false, bi('A Groq key starts with gsk_', 'Groq சாவி gsk_ என்று தொடங்கும்')); return; }
        AI.setGroqKey(k).then(function () { inp.value = ''; show(true, bi('Saved on this phone (ends with …' + k.slice(-4) + '). Test with 🎤 MICROPHONE below.', 'சேமிக்கப்பட்டது (கடைசி …' + k.slice(-4) + '). கீழே 🎤 மூலம் சோதிக்கவும்.')); });
      } }, '✔ ', bi('SAVE GROQ KEY', 'Groq சாவியை சேமி')),
      h('button', { type: 'button', class: 'btn btn-ghost btn-block', id: 'groq-reset', onclick: function () {
        AI.setGroqKey('').then(function () { return AI.loadGroqKey(); }).then(function (k) { show(!!k, bi('Back to the built-in key', 'உள்ளமைந்த சாவிக்கு திரும்பியது')); });
      } }, bi('Use the built-in key', 'உள்ளமைந்த சாவி')));
  }

  /** ☁ Automatic cloud backup with an ID (email or phone number) + PIN. */
  function cloudCard() {
    var C = GFB.Cloud;
    var card = h('div', { class: 'card cloud-card', id: 'cloud-card' });
    function paint() {
      GFB.clear(card);
      card.appendChild(h('h3', null, '☁ ', bi('Automatic cloud backup', 'தானியங்கி மேக காப்பு')));
      C.status().then(function (s) {
        if (!s.ready) {
          card.appendChild(h('div', { class: 'warn-box', id: 'cloud-notready' }, '⚙ ', bi('Not set up yet. One-time free setup in Cloudflare (README.md, "Cloud backup"): a site connected to GitHub gets it with a KV binding named BACKUP; a site uploaded by drag-and-drop needs the backup Worker and its address in js/config.js (backupUrl).' + (navigator.onLine === false ? ' (No internet now.)' : ''),
            'இந்த இணையதளத்தில் இன்னும் அமைக்கவில்லை. Cloudflare-இல் ஒருமுறை அமைக்கணும் (README.md → "Cloud backup").' + (navigator.onLine === false ? ' (இப்போ இணையம் இல்லை.)' : ''))));
          return;
        }
        if (s.auth) {
          card.appendChild(h('div', { class: 'backup-status ok', id: 'cloud-status' }, '✅ ', bi('Connected as ' + s.auth.id + '. Saves by itself when online.', s.auth.id + ' உடன் இணைந்துள்ளது. இணையம் இருக்கும்போது தானா சேமிக்கும்.'),
            h('br'), bi('Last cloud copy', 'கடைசி மேக காப்பு'), ': ', h('b', { id: 'cloud-last' }, s.lastAt ? Core.formatDate(Core.localDate(s.lastAt)) + ' ' + Core.formatTime(s.lastAt) : '—'),
            h('br'), h('small', null, bi('One full copy ("latest") is updated every time; one copy per day is kept for 60 days. Install the app on the home screen so Chrome can also save at night.',
              'ஒவ்வொரு முறையும் ஒரே முழு காப்பு ("latest") புதுப்பிக்கப்படும்; தினம் ஒரு காப்பு 60 நாள் இருக்கும். இரவிலும் சேமிக்க ஆப்பை முகப்புத் திரையில் நிறுவுங்க.'))));
          card.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'cloud-now', onclick: function () {
            UI.toast(bi('Saving to the cloud…', 'மேகத்தில் சேமிக்கிறது…'));
            C.backupNow(true).then(function () { UI.toast(bi('Saved to the cloud ✔', 'மேகத்தில் சேமிக்கப்பட்டது ✔')); paint(); }, UI.errorToast);
          } }, '☁ ', bi('SAVE TO CLOUD NOW', 'இப்போ மேகத்தில் சேமி')));
          card.appendChild(h('button', { type: 'button', class: 'btn btn-green btn-big btn-block', id: 'cloud-restore', onclick: pickCopy }, '♻ ', bi('BRING BACK FROM CLOUD', 'மேகத்திலிருந்து திரும்ப எடு')));
          card.appendChild(h('button', { type: 'button', class: 'btn btn-small btn-ghost btn-block', id: 'cloud-out', onclick: function () {
            UI.confirm({ title: bi('Disconnect cloud backup?', 'மேக காப்பை நிறுத்தவா?'), body: h('p', null, bi('Copies already in the cloud stay there.', 'மேகத்தில் உள்ள காப்புகள் அப்படியே இருக்கும்.')), yesLabel: bi('Disconnect', 'நிறுத்து') })
              .then(function (ok) { if (ok) C.signOut().then(paint); });
          } }, bi('Disconnect', 'இணைப்பை நிறுத்து')));
          return;
        }
        var idIn = h('input', { type: 'text', class: 'txt', id: 'cloud-id', autocomplete: 'username', value: (window.GFB_CONFIG && window.GFB_CONFIG.backupId) || '', placeholder: GFB.plain('Email or phone number', 'Email அல்லது போன் நம்பர்') });
        var pinIn = h('input', { type: 'password', class: 'txt', id: 'cloud-pin', inputmode: 'numeric', autocomplete: 'current-password', placeholder: GFB.plain('PIN (6 or more digits)', 'PIN (6 எண்கள் அல்லது அதிகம்)') });
        var errBox = h('div', { class: 'errbox', hidden: true });
        function fail(e) { errBox.hidden = false; GFB.clear(errBox); errBox.appendChild(bi(e.message, e.ta || e.message)); }
        function go(create) {
          errBox.hidden = true;
          var id = idIn.value.trim(), pin = pinIn.value.trim();
          if (!C.validId(id)) return fail({ message: 'Type an email or a 10-digit phone number', ta: 'Email அல்லது 10 இலக்க போன் நம்பர் போடுங்க' });
          if (pin.length < 6) return fail({ message: 'PIN must be at least 6 digits', ta: 'PIN குறைந்தது 6 எண்கள்' });
          C.signIn(id, pin, create).then(function () {
            UI.toast(bi('Connected ✔', 'இணைந்தது ✔'));
            return GFB.Data.load().then(function (d) {
              if (!d.snap.customers.length) return pickCopy();                       // empty phone: offer to bring the records back
              return C.backupNow(true).then(function () { UI.toast(bi('First cloud copy saved ✔', 'முதல் மேக காப்பு சேமிக்கப்பட்டது ✔')); });
            });
          }).then(paint, function (e) {
            if (e.code === 'noacct' && !create) {
              UI.confirm({ title: bi('Start a new cloud backup with this ID?', 'இந்த ID-க்கு புது மேக காப்பு தொடங்கவா?'),
                body: h('p', null, bi('No backup exists for this ID yet. Write the PIN down safely - it cannot be recovered.', 'இந்த ID-க்கு இன்னும் காப்பு இல்லை. PIN-ஐ எழுதி பத்திரமா வைங்க - மறந்தா திரும்ப கிடைக்காது.')),
                yesLabel: bi('Yes, start new', 'ஆமா, புதுசா'), noLabel: bi('No', 'இல்லை') }).then(function (ok) { if (ok) go(true); else fail(e); });
              return;
            }
            fail(e);
          });
        }
        card.appendChild(h('p', { class: 'muted' }, bi('Type an email or phone number and a secret PIN. The app then keeps a copy in the cloud by itself every day. On a new phone, type the same ID + PIN to get everything back. Write the PIN down safely.',
          'Email அல்லது போன் நம்பர், ரகசிய PIN போடுங்க. பிறகு ஆப் தினமும் தானா மேகத்தில் காப்பு வைக்கும். புது போனில் அதே ID + PIN போட்டா எல்லாம் திரும்ப வரும். PIN-ஐ எழுதி வைங்க.')));
        card.appendChild(h('label', { class: 'field', for: 'cloud-id' }, h('span', { class: 'lbl' }, bi('Email or phone number', 'Email / போன் நம்பர்')), idIn));
        card.appendChild(h('label', { class: 'field', for: 'cloud-pin' }, h('span', { class: 'lbl' }, bi('Secret PIN', 'ரகசிய PIN')), pinIn));
        card.appendChild(errBox);
        card.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'cloud-connect', onclick: function () { go(false); } }, '☁ ', bi('CONNECT', 'இணை')));
      }, UI.errorToast);
    }
    function pickCopy() {
      return C.list().then(function (all) {
        if (!all.length) { UI.toast(bi('No cloud copy yet', 'மேகத்தில் இன்னும் காப்பு இல்லை'), 'warn'); return; }
        return new Promise(function (resolve) {
          UI.modal({ title: bi('Choose a copy to bring back', 'எந்த காப்பை திரும்ப எடுக்கணும்?'), onClose: resolve,
            body: h('div', { class: 'list' }, all.slice(0, 30).map(function (d) {
              return h('button', { type: 'button', class: 'choice-btn', 'data-copy': d.name, onclick: function () {
                GFB.clear(document.getElementById('modal-root')); document.body.classList.remove('modal-open');
                UI.toast(bi('Downloading…', 'பதிவிறக்குகிறது…'));
                C.restore(d.name).then(resolve, function (e) { UI.errorToast(e); resolve(); });
              } }, h('span', { class: 'ch-label' }, h('b', null, (d.name === 'latest' ? '⭐ ' : '📅 ') + Core.formatDate(Core.localDate(d.savedAt)) + ' ' + Core.formatTime(d.savedAt)), ' · ', d.customers + ' 👤 · ' + d.sales + ' 🛒 · ' + d.payments + ' 💰'));
            })),
            actions: [{ label: bi('Cancel', 'வேண்டாம்'), cls: 'btn-ghost' }] });
        });
      }).catch(UI.errorToast);
    }
    paint();
    return card;
  }

  function aiCard() {
    var AI = GFB.AI;
    var keyIn = h('input', { type: 'password', class: 'txt', id: 'ai-key', autocomplete: 'off', placeholder: GFB.plain('Paste the key here', 'சாவியை இங்கே ஒட்டவும்') });
    var modelIn = h('input', { type: 'text', class: 'txt', id: 'ai-model', autocomplete: 'off' });
    var status = h('div', { class: 'backup-status', id: 'ai-status' });
    function show(ok, node) { status.className = 'backup-status ' + (ok ? 'ok' : 'bad'); GFB.clear(status); status.appendChild(node); }
    Promise.all([AI.getKey(), AI.getModel(), GFB.DB.getSetting('aiKey', '')]).then(function (r) {
      modelIn.value = r[1];
      if (r[0] && !r[2]) show(true, bi('Built-in key is used (ends with …' + r[0].slice(-4) + '). Tap SAVE & TEST to check it.', 'உள்ளமைந்த சாவி பயன்படுகிறது (கடைசி …' + r[0].slice(-4) + '). சோதிக்க SAVE & TEST தொடவும்.'));
      else if (r[0]) show(true, bi('Key is saved on this phone (ends with …' + r[0].slice(-4) + ')', 'சாவி இந்த போனில் உள்ளது (கடைசி …' + r[0].slice(-4) + ')'));
      else show(false, bi('No key yet. The voice assistant is off.', 'சாவி இல்லை. குரல் உதவியாளர் இயங்காது.'));
    });
    function saveAndTest() {
      var k = keyIn.value.trim();
      var step = k ? AI.setKey(k) : Promise.resolve();
      return step.then(function () { return AI.setModel(modelIn.value); }).then(function () {
        return AI.getKey();
      }).then(function (key) {
        if (!key) { show(false, bi('Please paste the key first', 'முதலில் சாவியை ஒட்டவும்')); return; }
        show(true, bi('Testing...', 'சோதிக்கிறது...'));
        return AI.testKey().then(function () {
          keyIn.value = '';
          show(true, bi('✅ The key works. Voice assistant is ready.', '✅ சாவி வேலை செய்கிறது. குரல் உதவியாளர் தயார்.'));
        }, function (e) {
          show(false, bi('❌ ' + e.message, '❌ ' + (e.ta || e.message)));
        });
      });
    }
    return h('div', { class: 'card', id: 'ai-card' },
      h('h3', null, '🎤 ', bi('Voice assistant (AI key)', 'குரல் உதவியாளர் (AI சாவி)')),
      status,
      h('label', { class: 'field', for: 'ai-key' }, h('span', { class: 'lbl' }, bi('Gemini API key', 'Gemini API சாவி')), keyIn),
      h('div', { class: 'hint' }, bi('Get it free at aistudio.google.com → "Get API key". It is kept only on this phone and is NOT put in backup files.', 'aistudio.google.com-இல் இலவசமாக பெறலாம். இந்த போனில் மட்டும் இருக்கும்; காப்பு கோப்பில் சேராது.')),
      h('details', { class: 'more' }, h('summary', null, bi('Advanced: model name', 'மாடல் பெயர்')),
        h('div', { class: 'more-body' }, modelIn, h('div', { class: 'hint' }, 'Default: ' + AI.DEFAULT_MODEL))),
      h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'ai-save', onclick: saveAndTest }, '✔ ', bi('SAVE & TEST', 'சேமித்து சோதி')),
      groqBox(),
      testsBox(),
      h('button', { type: 'button', class: 'btn btn-danger-ghost btn-block', id: 'ai-remove', onclick: function () {
        UI.confirm({ title: bi('Remove the AI key?', 'AI சாவியை நீக்கவா?'), body: h('p', null, bi('The voice assistant will stop. Customer records are not touched.', 'குரல் உதவியாளர் நிற்கும். வாடிக்கையாளர் பதிவுகள் மாறாது.')), danger: true, yesLabel: bi('Remove', 'நீக்கு') })
          .then(function (ok) { if (ok) GFB.DB.delSetting('aiKey').then(function () { show(false, bi('Key removed', 'சாவி நீக்கப்பட்டது')); }); });
      } }, bi('Remove key', 'சாவியை நீக்கு')));
  }

  function view(root) {
    var box = h('div', { class: 'screen' });
    root.appendChild(box);

    return Promise.all([
      GFB.Backup.lastBackup(), DB.getSetting('languageMode', 'both'), GFB.Demo.count(),
      (navigator.storage && navigator.storage.persisted) ? navigator.storage.persisted() : Promise.resolve(false)
    ]).then(function (r) {
      var last = r[0], lang = r[1], demoCount = r[2], persisted = r[3];
      var fileIn = h('input', { type: 'file', accept: '.json,.gz,application/json,application/gzip,application/octet-stream,*/*', hidden: true, id: 'restore-file', onchange: function () {
        var f = fileIn.files && fileIn.files[0];
        fileIn.value = '';
        if (f) GFB.Backup.restoreFromFile(f);
      } });

      GFB.Backup.prepareShare().catch(function () {});      // packed now, so SHARE works straight after the tap
      // ---- cloud backup (automatic) first: the most important thing
      box.appendChild(cloudCard());

      // ---- backup file
      box.appendChild(h('div', { class: 'card' },
        h('h3', null, '💾 ', bi('Backup', 'காப்புப் பிரதி')),
        h('div', { class: 'backup-status ' + (last ? 'ok' : 'bad') },
          last ? h('span', null, bi('Last backup', 'கடைசி காப்பு'), ': ', h('b', { id: 'last-backup' }, Core.formatDate(Core.localDate(last)) + ' ' + Core.formatTime(last)), ' (', agoText(last), ')')
            : h('b', { id: 'last-backup' }, bi('No backup taken yet!', 'இன்னும் காப்புப் பிரதி எடுக்கவில்லை!'))),
        h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'btn-backup', onclick: function () {
          GFB.Backup.exportJson().then(function (res) {
            UI.toast(bi('Backup file saved: ' + res.name, 'காப்பு கோப்பு சேமிக்கப்பட்டது: ' + res.name));
            GFB.refresh();
          }).catch(UI.errorToast);
        } }, '⬇ ', bi('Download Backup File', 'காப்பு கோப்பை பதிவிறக்கு')),
        h('button', { type: 'button', class: 'btn btn-green btn-big btn-block', id: 'btn-share', onclick: function () {
          GFB.Backup.shareJson().then(function (ok) { if (ok) setTimeout(GFB.refresh, 4000); }).catch(UI.errorToast);
        } }, '📤 ', bi('Share Backup (WhatsApp / Drive)', 'காப்பை பகிர் (WhatsApp / Drive)')),
        h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'btn-restore', onclick: function () { fileIn.click(); } }, '♻ ', bi('Restore from Backup File', 'காப்பு கோப்பிலிருந்து மீட்டெடு')),
        fileIn,
        h('div', { class: 'warn-box' }, '⚠ ',
          bi('Your records are stored only on this phone. Clearing browser data or uninstalling the app can DELETE them. Take a backup every week and keep it in WhatsApp / Google Drive.',
            'உங்கள் பதிவுகள் இந்த போனில் மட்டுமே உள்ளன. உலாவி தரவை அழித்தாலோ ஆப்பை நீக்கினாலோ அவை அழியலாம். வாரம் ஒருமுறை காப்புப் பிரதி எடுத்து WhatsApp / Google Drive-இல் வைக்கவும்.')),
        h('div', { class: 'muted small' }, persisted ? bi('✅ Storage protection is ON', '✅ சேமிப்பு பாதுகாப்பு இயக்கத்தில் உள்ளது') : bi('Storage protection: not confirmed. Install the app to the home screen and keep backups.', 'சேமிப்பு பாதுகாப்பு உறுதி இல்லை. ஆப்பை முகப்புத் திரையில் நிறுவி காப்பு வைக்கவும்.'))));

      // ---- voice assistant (AI key stays on this phone only)
      box.appendChild(aiCard());

      // ---- other screens (kept out of the main screen on purpose)
      box.appendChild(h('div', { class: 'card' },
        h('h3', null, '📋 ', bi('More', 'மற்றவை')),
        [['pending', '💰', 'pending'], ['notebook', '📒', 'notebook'], ['reports', '📊', 'reports']].map(function (x) {
          return h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', 'data-nav': x[0], onclick: function () { GFB.go(x[0]); } }, x[1] + ' ', GFB.t(x[2]));
        })));

      // ---- language
      var langBox = h('div', { class: 'chips wrap' });
      [['both', bi('Tamil + English', 'தமிழ் + English')], ['ta', bi('Tamil only', 'தமிழ் மட்டும்')], ['en', bi('English only', 'English மட்டும்')]].forEach(function (l) {
        langBox.appendChild(h('button', { type: 'button', class: 'chip' + (lang === l[0] ? ' on' : ''), 'data-lang': l[0], onclick: function () {
          DB.setSetting('languageMode', l[0]).then(function () { GFB.applyLanguageMode(l[0]); GFB.refresh(); });
        } }, l[1]));
      });
      box.appendChild(h('div', { class: 'card' }, h('h3', null, '🔤 ', bi('Language', 'மொழி')), langBox));

      // ---- install
      var installCard = h('div', { class: 'card' }, h('h3', null, '📲 ', bi('Install on phone', 'போனில் நிறுவு')));
      if (GFB.installPrompt) {
        installCard.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'btn-install', onclick: function () {
          var p = GFB.installPrompt; GFB.installPrompt = null; p.prompt();
          p.userChoice.then(function () { GFB.refresh(); });
        } }, bi('Install App', 'ஆப்பை நிறுவு')));
      }
      installCard.appendChild(h('p', { class: 'muted' }, bi('In Chrome: tap ⋮ menu → "Install app" or "Add to Home screen".', 'Chrome-இல்: ⋮ மெனு → "Install app" அல்லது "Add to Home screen" தொடவும்.')));
      box.appendChild(installCard);

      // ---- demo
      var demoCard = h('div', { class: 'card' },
        h('h3', null, '🧪 ', bi('Demo data', 'மாதிரி தரவு')),
        h('p', { class: 'muted' }, bi('Try the app with sample customers. Remove them before real use. Only demo records are removed.', 'மாதிரி வாடிக்கையாளர்களுடன் ஆப்பை முயற்சிக்கவும். உண்மை பயன்பாட்டிற்கு முன் நீக்கவும். மாதிரி பதிவுகள் மட்டுமே நீக்கப்படும்.')));
      demoCard.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'btn-demo-load', disabled: demoCount > 0, onclick: function () {
        GFB.Demo.load().then(function () { UI.toast(bi('Demo data added', 'மாதிரி தரவு சேர்க்கப்பட்டது')); GFB.refresh(); }).catch(UI.errorToast);
      } }, '➕ ', bi('Load Demo Data', 'மாதிரி தரவை ஏற்று')));
      demoCard.appendChild(h('button', { type: 'button', class: 'btn btn-danger btn-big btn-block', id: 'btn-demo-remove', disabled: demoCount === 0, onclick: function () {
        UI.confirm({
          title: bi('Remove demo data?', 'மாதிரி தரவை நீக்கவா?'),
          body: h('p', null, bi('Only the sample customers and their sample records will be removed. Your real records stay.', 'மாதிரி வாடிக்கையாளர்களும் அவர்களின் மாதிரி பதிவுகளும் மட்டுமே நீக்கப்படும். உங்கள் உண்மை பதிவுகள் அப்படியே இருக்கும்.')),
          danger: true, yesLabel: bi('Remove demo', 'மாதிரியை நீக்கு')
        }).then(function (ok) {
          if (!ok) return;
          GFB.Demo.remove().then(function (res) {
            UI.toast(bi('Demo data removed (' + res.removed + ' customers)', 'மாதிரி தரவு நீக்கப்பட்டது (' + res.removed + ' வாடிக்கையாளர்கள்)'));
            GFB.refresh();
          }).catch(UI.errorToast);
        });
      } }, '🗑 ', bi('Remove Demo Data', 'மாதிரி தரவை நீக்கு')));
      box.appendChild(demoCard);

      box.appendChild(h('div', { class: 'muted center small' }, 'Guava Farm · என் கொய்யா தோட்டம் v' + GFB.VERSION + ' · ', bi('Works offline. Records leave the phone only for the cloud backup you connect and for voice.', 'இணையம் இல்லாமல் வேலை செய்யும். நீங்க இணைக்கும் மேக காப்புக்கும் குரலுக்கும் மட்டும் இணையம்.')));
    });
  }

  GFB.Settings = { view: view };
})();
