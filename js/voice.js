/* GUAVA FARM - voice.js
 * "பேசி போடுங்க" screen: he speaks Tamil, the app asks back in Tamil, shows everything big,
 * and saves only after he says "சரி" (or taps YES). Decisions live in voice-core.js.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, UI = GFB.UI;
  var money = Core.formatMoney;

  var NEEDS_REPLY = { start: 1, customer: 1, date: 1, items: 1, red: 1, white: 1, confirmItems: 1, money: 1, confirmSave: 1, fix: 1, switchCustomer: 1, retry: 1,
    newConfirm: 1, newPlace: 1, newSave: 1, useExisting: 1 };

  function view(root, params) {
    var V = GFB.VoiceCore, AI = GFB.AI;
    var box = h('div', { class: 'screen voice-screen' });
    root.appendChild(box);

    var ctx, slots, stage = 'start', extra = {}, misses = 0, step = null, aiFails = 0;
    var started = true, listening = false, thinking = false, saving = false, saved = null, gone = false;
    var stopListen = function () {};
    var el = {};

    function loadCtx() {
      return GFB.Data.load().then(function (d) {
        ctx = { today: Core.today(), customers: d.snap.customers, priceHistory: d.snap.priceHistory, ledger: d.ledger, sales: d.snap.sales, saleItems: d.snap.saleItems, payments: d.snap.payments };
      });
    }

    GFB.cleanup = function () { gone = true; stopListen(); AI.stopSpeaking(); if (GFB.Audio) GFB.Audio.releaseMic(); };

    // ------------------------------------------------------------ painting
    function paintSummary() {
      GFB.clear(el.summary);
      var L = slots.customerId && ctx.ledger.byCustomer[slots.customerId];
      el.who.textContent = L ? L.customer.name + '  📍 ' + L.customer.place : '👤 ?';
      el.who.className = 'who-bar' + (L ? '' : ' unknown');
      var c = V.calc(slots, ctx);
      el.summary.appendChild(h('div', { class: 'kv' }, h('span', null, '📅 ', bi('Day', 'நாள்')), h('b', { id: 'v-date' }, slots.date ? GFB.Flow.dateBi(slots.date === ctx.today ? null : slots.date) : '?')));
      c.lines.forEach(function (l) {
        el.summary.appendChild(h('div', { class: 'tr ' + l.type },
          h('div', { class: 'tr-top' }, h('span', { class: 'tr-name' }, h('span', { class: 'dot ' + l.type }), GFB.typeBi(l.type)), h('b', { class: 'tr-amt' }, money(l.totalPaise))),
          h('div', { class: 'tr-sub', 'data-line': l.type }, Core.formatKg(l.weightGrams) + ' KG × ' + money(l.pricePaise))));
      });
      if (c.lines.length) el.summary.appendChild(h('div', { class: 'kv strong' }, h('span', null, bi('TOTAL', 'மொத்தம்')), h('b', { id: 'v-total' }, money(c.total))));
      if (L) el.summary.appendChild(h('div', { class: 'kv' }, h('span', null, bi('OLD BALANCE', 'முந்தைய பாக்கி')), h('b', { id: 'v-prev' }, money(c.prev))));
      if (slots.received !== null) el.summary.appendChild(h('div', { class: 'kv paid' }, h('span', null, bi('RECEIVED', 'வாங்கியது')), h('b', { id: 'v-received' }, money(c.received))));
      if (L && (c.lines.length || slots.received !== null)) {
        el.summary.appendChild(h('div', { class: 'remain ' + (c.remain < 0 ? 'adv' : c.remain === 0 ? 'zero' : 'owe') },
          h('span', { class: 'remain-label' }, c.remain < 0 ? bi('ADVANCE', 'முன்பணம்') : bi('REMAINING BALANCE', 'மீதி பாக்கி')),
          h('div', { class: 'remain-amt', id: 'v-remain' }, money(Math.abs(c.remain)))));
      }
    }

    function paintActions() {
      GFB.clear(el.actions);
      if (!step || saved) return;
      if (step.buttons === 'yesno' || step.buttons === 'yesno+list') {
        el.actions.appendChild(h('div', { class: 'two-btn' },
          h('button', { type: 'button', class: 'btn btn-danger btn-huge', id: 'v-no', onclick: function () { reply('இல்லை'); } }, '✖ ', bi('NO', 'இல்லை')),
          h('button', { type: 'button', class: 'btn btn-primary btn-huge', id: 'v-yes', onclick: function () { reply('சரி'); } }, '✔ ', bi('YES', 'சரி'))));
      } else if (stage === 'red' || stage === 'white') {
        el.actions.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-huge btn-block', id: 'v-none', onclick: function () { reply('இல்லை'); } },
          '✖ ', stage === 'red' ? bi('NO RED GUAVA', 'சிவப்பு இல்லை') : bi('NO WHITE GUAVA', 'வெள்ளை இல்லை')));
      }
      if (step.buttons === 'list' || step.buttons === 'yesno+list') {
        var all = ctx.customers.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).slice(0, 40);
        el.actions.appendChild(h('div', { class: 'list' }, all.map(function (c) {
          return h('button', { type: 'button', class: 'buyer-card', 'data-pick': c.id, onclick: function () { setSlots(Object.assign({}, slots, { customerId: c.id, newName: null, newPlace: null, newConfirmed: false })); } },
            h('div', { class: 'bc-name' }, c.name), h('div', { class: 'bc-row' }, '📍 ' + c.place));
        })));
      } else if (step.buttons === 'days') {
        el.actions.appendChild(h('div', { class: 'chips day-chips' },
          [[ctx.today, bi('TODAY', 'இன்று'), 'v-today'], [Core.addDays(ctx.today, -1), bi('YESTERDAY', 'நேற்று'), 'v-yesterday'], [Core.addDays(ctx.today, -2), bi('DAY BEFORE', 'முந்தாநேற்று'), 'v-daybefore']]
            .map(function (x) { return h('button', { type: 'button', class: 'chip day-chip', id: x[2], onclick: function () { setSlots(Object.assign({}, slots, { date: x[0] })); } }, x[1]); })));
      } else if (step.buttons === 'candidates') {
        el.actions.appendChild(h('div', { class: 'list' }, step.candidates.map(function (id) {
          var L = ctx.ledger.byCustomer[id];
          return h('button', { type: 'button', class: 'buyer-card', 'data-pick': id, onclick: function () { setSlots(Object.assign({}, slots, { customerId: id })); } },
            h('div', { class: 'bc-name' }, L.customer.name), h('div', { class: 'bc-row' }, '📍 ' + L.customer.place));
        })));
      }
    }

    function paintMic() {
      el.mic.className = 'mic-btn' + (listening ? ' on' : '') + (thinking ? ' wait' : '');
      el.mic.disabled = thinking || saving || !!saved;
      GFB.clear(el.micLabel);
      el.micLabel.appendChild(listening ? bi('LISTENING... SPEAK', 'கேட்கிறேன்... பேசுங்க') : thinking ? bi('THINKING...', 'யோசிக்கிறேன்...') : bi('TAP AND SPEAK', 'தொட்டு பேசுங்க'));
    }

    function say(ta, en) {
      GFB.clear(el.bubble);
      el.bubble.appendChild(h('div', { class: 'vb-ta', lang: 'ta', id: 'v-say' }, ta));
      if (en) el.bubble.appendChild(h('div', { class: 'vb-en' }, en));
    }

    // ------------------------------------------------------------ conversation
    function setStep(s) {
      step = s; stage = s.stage;
      if (s.switchTo) extra = { switchTo: s.switchTo };
      say(s.say.ta, s.say.en);
      paintSummary(); paintActions(); paintMic();
      if (s.done) {                    // a question was answered: start fresh for the next thing he says
        slots = V.newSlots(params.c && ctx.ledger.byCustomer[params.c] ? params.c : null); stage = 'start';
      }
      return AI.speak(s.say.ta).then(function () {
        // after 2 AI failures in a row, wait for him to tap the mic (no endless listen -> fail -> listen)
        if (!gone && started && (NEEDS_REPLY[stage] || s.done) && !saved && aiFails < 2) startListening();
      });
    }

    function setSlots(n) {
      slots = n; misses = 0;
      return setStep(V.next(slots, ctx, {}));
    }

    var ears = 'phone';     // 'ai' = record + Gemini (like ChatGPT), 'phone' = Chrome speech service

    var quietTries = 0;
    function micError(code) {
      listening = false; paintMic(); setLevel(0);
      if (code === 'no-speech' && quietTries < 2 && !gone) {      // like a person: ask again, and listen again by itself
        quietTries++;
        say('கேட்கலை. மீண்டும் சொல்லுங்க. ' + (step ? step.say.ta : ''), "Didn't hear. Please say it again.");
        AI.speak('கேட்கலை. மீண்டும் சொல்லுங்க.').then(function () { if (!gone && !saved) startListening(); });
        return;
      }
      if (code === 'no-speech' || code === 'aborted') { quietTries = 0; say('கேட்கலை. 🎤 தொட்டு மீண்டும் பேசுங்க.', "Didn't hear. Tap the mic and speak again."); return; }
      if (code === 'not-allowed' || code === 'service-not-allowed') { say('மைக் அனுமதி இல்லை. Chrome-இல் மைக் அனுமதி கொடுங்க (🔒 → Microphone → Allow).', 'Microphone not allowed. In Chrome tap 🔒 → Microphone → Allow.'); return; }
      if (code === 'audio-capture') { say('மைக் கிடைக்கவில்லை.', 'No microphone found.'); return; }
      if (code === 'network') { say('இணையம் இல்லை. பட்டனை பயன்படுத்துங்க.', 'No internet. Use the buttons.'); return; }
      say('கேட்க முடியலை. மீண்டும் தொட்டு பேசுங்க.', 'Could not listen. Tap and try again.');
    }
    function setLevel(x) { if (el.meterBar) el.meterBar.style.width = Math.round(Math.max(0, Math.min(1, x)) * 100) + '%'; }

    function startListening() {
      if (listening || thinking || saving || saved || gone) return;
      if (ears === 'none') { say('இந்த போனில் குரல் கேட்க முடியாது. கீழே எழுதி போடுங்க.', 'This phone cannot listen. Type below.'); el.typeBox.open = true; return; }
      AI.stopSpeaking();
      started = true; listening = true; paintMic();
      el.heard.textContent = '';
      if (ears === 'groq') {
        stopListen = GFB.Audio.record({
          onLevel: setLevel,
          onSpeechStart: function () { el.heard.textContent = '🗣 …'; },
          onDone: function (wav) { listening = false; setLevel(0); paintMic(); replyGroq(wav); },
          onError: micError
        });
        return;
      }
      if (ears === 'ai') {
        stopListen = GFB.Audio.record({
          onLevel: setLevel,
          onSpeechStart: function () { el.heard.textContent = '🗣 …'; },
          onDone: function (wav) { listening = false; setLevel(0); paintMic(); replyAudio(wav); },
          onError: micError
        });
        return;
      }
      stopListen = AI.listen({
        onPartial: function (t) { el.heard.textContent = '🗣 ' + t; },
        onText: function (t) { listening = false; quietTries = 0; paintMic(); el.heard.textContent = '🗣 ' + t; reply(t); },
        onError: micError,
        onEnd: function () { listening = false; paintMic(); }
      });
    }

    /** A reply the phone can handle by itself (yes/no, day, number, short fix, new customer). */
    function useLocal(text) {
      if (stage === 'useExisting') {
        var k = V.classifyReply(text);
        if (k === 'yes') { var r0 = V.afterNewCustomer(slots, extra.similarId, ctx); slots = r0.slots; setStep(r0.step); return true; }
        if (k === 'no') { createCustomer(slots.newName, slots.newPlace, true); return true; }
      }
      var lt = V.localTurn(slots, stage, text, ctx, extra);
      if (!lt) return false;
      aiFails = 0;
      if (lt.stop) stopTalk();
      else if (lt.save) doSave();
      else if (lt.createCustomer) createCustomer(lt.createCustomer.name, lt.createCustomer.place, false);
      else { slots = lt.slots; misses = 0; setStep(lt.step); }
      return true;
    }

    /** What the AI understood -> next question. */
    function useAi(ai) {
      if (gone) return;
      aiFails = 0;
      if (ai.intent === 'cancel') return stopTalk();
      var before = JSON.stringify(slots);
      var r = V.merge(slots, ai, ctx);
      var changed = JSON.stringify(r.slots) !== before || Object.keys(r.notes).length > 0 || ai.intent === 'balance' || ai.intent === 'info';
      if (!changed) {
        misses++;
        if (misses >= 2) {
          paintButtonsFallback();
          return setStep({ stage: 'retry', say: { ta: 'மன்னிக்கணும், புரியலை. பட்டனை தொட்டு போடுங்க, இல்லைன்னா மெதுவா மீண்டும் சொல்லுங்க.', en: 'Sorry, I did not understand. Use the buttons, or say it again slowly.' } });
        }
        return setStep({ stage: stage, buttons: step && step.buttons, candidates: step && step.candidates,
          say: { ta: 'மன்னிக்கணும், புரியலை. மீண்டும் சொல்லுங்க.', en: 'Sorry, I did not understand. Please say it again.' } });
      }
      misses = 0; slots = r.slots; extra = {};
      return setStep(V.next(slots, ctx, r.notes));
    }

    /** The AI could not be reached: keep going with short answers and buttons. */
    function aiFailed(e, text) {
      thinking = false; paintMic();
      if (gone) return;
      aiFails++;
      var why = (e && e.ta) || 'AI பிழை';
      if (stage === 'customer' || stage === 'start' || !slots.customerId) {
        var heard = text ? V.cleanName(text) : '';
        if (heard && heard.split(' ').length <= 3 && !V.notAName(heard)) {          // a short reply is probably just the name: offer to add it, and show the list too
          slots = Object.assign({}, slots, { newName: heard, newPlace: null, newConfirmed: false });
          return setStep({ stage: 'newConfirm', buttons: 'yesno+list',
            say: { ta: why + '. "' + heard + '" புது ஆளா? சேர்க்கட்டுமா? பழைய ஆள்னா கீழே பேரை தொடுங்க.', en: ((e && e.message) || 'AI error') + '. Is "' + heard + '" a new person? Or tap the name below.' } });
        }
        return setStep({ stage: 'customer', buttons: 'list', say: { ta: why + '. கீழே பேரை தொட்டு தேர்வு செய்யுங்க.', en: ((e && e.message) || 'AI error') + '. Tap the name below.' } });
      }
      var again = V.next(slots, ctx, {});
      again = Object.assign({}, again, { say: { ta: why + '. பட்டனை தொடுங்க, அல்லது சின்னதா சொல்லுங்க. ' + again.say.ta, en: 'Tap the buttons, or say it shortly. ' + again.say.en } });
      paintButtonsFallback();
      return setStep(again);
    }

    /** Typed text, or text from the phone's speech service. */
    function reply(text) {
      if (thinking || saving || saved) return;
      text = String(text || '').trim();
      if (!text) return;
      stopListen(); AI.stopSpeaking();
      if (useLocal(text)) return;
      thinking = true; paintMic();
      GFB.AI.understand(V.SYSTEM, V.buildPrompt(ctx, slots, stage, text), V.SCHEMA)
        .then(function (ai) { thinking = false; useAi(ai); }, function (e) { aiFailed(e, text); });
    }

    /** His recorded voice: one Gemini call writes down what he said AND understands it. */
    /** Groq writes down what he said; then the phone (or Gemini) understands the text. */
    function replyGroq(wav) {
      if (thinking || saving || saved) return;
      thinking = true; paintMic();
      el.heard.textContent = '🗣 …';
      AI.transcribeGroq(wav, V.hintWords(ctx)).then(function (text) {
        thinking = false; paintMic();
        if (!text) return micError('no-speech');
        quietTries = 0;
        el.heard.textContent = '🗣 ' + text;
        reply(text);
      }, function (e) {
        thinking = false; paintMic();
        if (gone) return;
        // Groq not working: use Gemini's ears for this reply if there is a Gemini key, otherwise explain.
        AI.getKey().then(function (k) {
          if (k) { el.heard.textContent = '🗣 … (Gemini)'; return replyAudio(wav); }
          say(((e && e.ta) || 'Groq பிழை') + '. பட்டனை பயன்படுத்துங்க.', ((e && e.message) || 'Groq error') + '. Use the buttons.');
          paintButtonsFallback();
        });
      });
    }

    function replyAudio(wav) {
      if (thinking || saving || saved) return;
      thinking = true; paintMic();
      el.heard.textContent = '🗣 …';
      GFB.AI.understandAudio(V.SYSTEM, V.buildPrompt(ctx, slots, stage, '(he spoke - see the audio)'), V.SCHEMA_AUDIO, wav).then(function (ai) {
        thinking = false; paintMic();
        var heard = String(ai.heard_text || '').trim();
        el.heard.textContent = heard ? '🗣 ' + heard : '🗣 ?';
        if (!heard) return micError('no-speech');
        quietTries = 0;
        if (useLocal(heard)) return;      // "சரி", "நேத்து", "30" ... are checked on the phone, never guessed
        useAi(ai);
      }, function (e) { aiFailed(e, ''); });
    }

    function paintButtonsFallback() {
      if (!slots.customerId) return;
      GFB.clear(el.fallback);
      el.fallback.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'v-use-buttons', onclick: function () { GFB.go('customer/' + slots.customerId); } },
        '👆 ', bi('USE THE BUTTONS INSTEAD', 'பட்டனில் போடுங்க')));
    }

    function createCustomer(name, place, force) {
      if (!force) {
        var similar = Core.findSimilarCustomers(ctx.customers, name, place);
        if (similar.length) {
          extra = { similarId: similar[0].id };
          return setStep({ stage: 'useExisting', buttons: 'yesno',
            say: { ta: 'இதே பேர்ல ' + similar[0].name + ', ' + similar[0].place + ' ஏற்கனவே இருக்காங்க. அவங்களா?', en: similar[0].name + ', ' + similar[0].place + ' already exists. Is it the same person?' } });
        }
      }
      thinking = true; paintMic();
      return GFB.Customers.create(name, place).then(function (c) {
        return loadCtx().then(function () {
          thinking = false;
          var r = V.afterNewCustomer(slots, c.id, ctx);
          slots = r.slots;
          return setStep(Object.assign({}, r.step, { say: { ta: c.name + ' சேர்த்தாச்சு. ' + r.step.say.ta, en: c.name + ' added. ' + r.step.say.en } }));
        });
      }).catch(function (e) { thinking = false; paintMic(); UI.errorToast(e); });
    }

    function stopTalk() {
      stopListen(); AI.stopSpeaking();
      listening = false; thinking = false;
      slots = V.newSlots(params.c && ctx.ledger.byCustomer[params.c] ? params.c : null);
      step = null; stage = 'start'; extra = {};
      say('சரி, எதுவும் சேமிக்கலை.', 'OK, nothing was saved.');
      AI.speak('சரி, எதுவும் சேமிக்கலை.');
      paintSummary(); paintActions(); paintMic();
    }

    function doSave() {
      if (saving || saved) return;
      saving = true; paintMic();
      var entry = V.toEntry(slots, ctx);
      GFB.Flow.saveEntry(entry).then(function (res) {
        saved = res;
        return loadCtx();
      }).then(function () {
        saving = false;
        var cid = slots.customerId, L = ctx.ledger.byCustomer[cid];
        var bal = L.balance;
        var ta = 'சேமிச்சாச்சு. ' + L.customer.name + ' பாக்கி ' + V.rupeesSpeech(bal) + ' ரூபாய்.';
        say(ta, 'Saved. ' + L.customer.name + ' balance ' + money(bal) + '.');
        GFB.guard = null;
        paintActions(); paintMic();
        GFB.clear(el.summary);
        el.summary.appendChild(h('div', { class: 'success card', id: 'v-saved' },
          h('div', { class: 'big-tick' }, '✅'), h('h2', null, bi('SAVED', 'சேமிக்கப்பட்டது')),
          h('div', { class: 'remain ' + (bal < 0 ? 'adv' : bal === 0 ? 'zero' : 'owe') },
            h('span', { class: 'remain-label' }, bal < 0 ? bi('ADVANCE', 'முன்பணம்') : bi('REMAINING BALANCE', 'மீதி பாக்கி')),
            h('div', { class: 'remain-amt', id: 'v-final' }, money(Math.abs(bal))))));
        el.summary.appendChild(GFB.Flow.undoButton(saved, cid, function () {
          AI.speak('திரும்ப எடுக்கப்பட்டது. பாக்கி பழையபடி.');
          GFB.go('customer/' + cid, null, { replace: true });
        }));
        el.summary.appendChild(h('button', { type: 'button', class: 'btn btn-voice btn-huge btn-block', id: 'v-next', onclick: function () {
          saved = null; slots = V.newSlots(); step = null; stage = 'start'; extra = {}; misses = 0; started = true;
          GFB.setUrl('voice');
          setStep({ stage: 'start', say: { ta: 'அடுத்தது யாருக்கு? பேரு, நாள், கிலோ சொல்லுங்க.', en: 'Next: who, which day, how many kg?' } });
        } }, '🎤 ', bi('NEXT CUSTOMER', 'அடுத்த ஆள்')));
        el.summary.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'v-history', onclick: function () { GFB.go('history/' + cid); } }, '📒 ', bi('FULL HISTORY', 'முழு கணக்கு')));
        return AI.speak(ta);
      }).catch(function (e) { saving = false; paintMic(); UI.errorToast(e); });
    }

    // ------------------------------------------------------------ build
    return Promise.all([loadCtx(), AI.getKey(), params.c ? GFB.Flow.loadDraft(params.c) : Promise.resolve(null), AI.earsMode()]).then(function (r) {
      var key = r[1], draft = r[2];
      ears = r[3];
      if (!key) {
        box.appendChild(h('div', { class: 'card', id: 'v-nokey' },
          h('h3', null, '🎤 ', bi('Voice assistant is not set up', 'குரல் உதவியாளர் அமைக்கப்படவில்லை')),
          h('p', null, bi('Ask your son/daughter to put the AI key in BACKUP & MORE.', 'BACKUP & MORE-ல் AI சாவியை போட மகன்/மகளிடம் சொல்லுங்க.')),
          h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', onclick: function () { GFB.go('settings'); } }, '⚙ ', bi('BACKUP & MORE', 'காப்பு & மற்றவை')),
          params.c ? h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', onclick: function () { GFB.go('customer/' + params.c); } }, '👆 ', bi('USE THE BUTTONS', 'பட்டனில் போடுங்க')) : null));
        return;
      }
      var preset = params.c && ctx.ledger.byCustomer[params.c] ? params.c : null;
      slots = V.newSlots(preset);
      if (preset && draft && draft.date) slots.date = draft.date;      // he already chose the day on the customer page

      el.who = h('div', { class: 'who-bar' });
      el.bubble = h('div', { class: 'voice-bubble', 'aria-live': 'polite' });
      el.heard = h('div', { class: 'voice-heard', id: 'v-heard' });
      el.summary = h('div', { class: 'card sum-simple', id: 'v-summary' });
      el.actions = h('div', { class: 'voice-actions' });
      el.fallback = h('div');
      el.micLabel = h('span', { class: 'mic-label' });
      el.mic = h('button', { type: 'button', class: 'mic-btn', id: 'v-mic', 'aria-label': 'Speak', onclick: function () { if (GFB.Audio) GFB.Audio.unlock(); if (listening) { stopListen(); listening = false; setLevel(0); paintMic(); } else startListening(); } },
        h('span', { class: 'mic-icon' }, '🎤'), el.micLabel);
      var typeIn = h('input', { type: 'text', class: 'txt', id: 'v-type', placeholder: 'எ.கா. குமார் இன்னிக்கு சிவப்பு 10 கிலோ', autocomplete: 'off' });
      el.typeBox = h('details', { class: 'more', id: 'v-typebox' },
        h('summary', null, '⌨ ', bi('TYPE INSTEAD', 'எழுதி போடு')),
        h('div', { class: 'more-body' }, typeIn,
          h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'v-send', onclick: function () { var t = typeIn.value; typeIn.value = ''; started = true; el.heard.textContent = '⌨ ' + t; reply(t); } }, bi('SEND', 'அனுப்பு'))));

      box.appendChild(el.who);
      box.appendChild(el.bubble);
      box.appendChild(el.mic);
      el.meterBar = h('div', { class: 'meter-bar' });
      box.appendChild(h('div', { class: 'meter', 'aria-hidden': 'true' }, el.meterBar));
      box.appendChild(el.heard);
      box.appendChild(el.actions);
      box.appendChild(el.summary);
      box.appendChild(el.fallback);
      box.appendChild(h('div', { class: 'two-btn' },
        h('button', { type: 'button', class: 'btn btn-ghost btn-big', id: 'v-again', onclick: function () { if (step) AI.speak(step.say.ta); } }, '🔊 ', bi('HEAR AGAIN', 'மீண்டும் கேள்')),
        h('button', { type: 'button', class: 'btn btn-danger-ghost btn-big', id: 'v-stop', onclick: stopTalk }, '✖ ', bi('STOP', 'நிறுத்து'))));
      box.appendChild(el.typeBox);
      if (!AI.hasTamilVoice() && !key) box.appendChild(h('div', { class: 'info-box', id: 'v-novoice' }, '🔈 ',
        bi('This phone has no Tamil voice. Read the screen, or install "Google Speech Services" Tamil voice.', 'இந்த போனில் தமிழ் குரல் இல்லை. திரையைப் படிக்கவும், அல்லது Google தமிழ் குரலை நிறுவவும்.')));

      GFB.guard = { dirty: function () { return !saved && (V.hasItems(slots) || slots.received !== null); },
        message: bi('What you said is not saved yet.', 'நீங்க சொன்னது இன்னும் சேமிக்கப்படவில்லை.') };

      var L = preset && ctx.ledger.byCustomer[preset];
      var first = L
        ? { stage: 'start', say: { ta: L.customer.name + '. சொல்லுங்க: எந்த நாள், சிவப்பு எத்தனை கிலோ, வெள்ளை எத்தனை கிலோ.', en: 'Say: which day, red kg, white kg.' } }
        : { stage: 'start', say: { ta: 'சொல்லுங்க: யாருக்கு, எந்த நாள், எத்தனை கிலோ.', en: 'Say: who, which day, how many kg.' } };
      setStep(first);
    });
  }

  GFB.Voice = { view: view };
})();
