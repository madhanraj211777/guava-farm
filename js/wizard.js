/* GUAVA FARM - wizard.js
 * The step-by-step screens behind the big home buttons:
 *   sale  – கொய்யா கொடுத்தேன் (name -> day -> red kg -> white kg -> check -> save)
 *   pay   – பணம் வாங்கினேன் (name -> day -> amount -> check -> save)
 *   fix   – தவறு திருத்து   (say what is wrong, or tap: name -> entry -> part -> new number -> check)
 *   ask   – கேள்வி கேள்     (balance, last entry, a day, today's total)
 *   new   – புதிய ஆள்        (name -> village -> old balance -> check -> save)
 * Every step: the app SAYS one question in Tamil and SHOWS it big; he can SPEAK, TAP or TYPE.
 * Nothing is saved before he says ஆமா / taps YES on the final check. All money maths is done by the app.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, UI = GFB.UI;
  var money = Core.formatMoney;

  // ------------------------------------------------------------ ears (Groq -> Gemini -> phone)
  function transcribe(mode, wav, ctx) {
    var AI = GFB.AI, V = GFB.VoiceCore;
    function viaGemini() {
      return AI.understandAudio('Write down exactly what was said. The speaker talks colloquial Tamil from Cuddalore, Tamil Nadu. Numbers may be Tamil or English words.',
        'Transcribe the audio.', { type: 'OBJECT', properties: { heard_text: { type: 'STRING' } }, required: ['heard_text'] }, wav)
        .then(function (r) { return String(r.heard_text || '').trim(); });
    }
    if (mode === 'groq') {
      return AI.transcribeGroq(wav, V.hintWords(ctx)).catch(function (e) {
        // Groq failed: try Gemini's ears once; if that fails too, tell him the first (Groq) problem
        return AI.getKey().then(function (k) { if (k) return viaGemini().catch(function () { throw e; }); throw e; });
      });
    }
    return viaGemini();
  }
  /** Listen once. o: {mode, onLevel, onWorking, onText(text), onError(code, err)}. Returns stop(). */
  function hear(o, ctx) {
    var stopped = false, stopFn = function () {};
    if (o.mode === 'none') { setTimeout(function () { o.onError('none'); }, 0); return function () {}; }
    if (o.mode === 'phone') {
      stopFn = GFB.AI.listen({ onText: function (t) { if (!stopped) o.onText(t); }, onError: function (c) { if (!stopped) o.onError(c); } });
    } else {
      stopFn = GFB.Audio.record({
        onLevel: o.onLevel, onError: function (c) { if (!stopped) o.onError(c); },
        onDone: function (wav) {
          if (stopped) return;
          o.onWorking && o.onWorking();
          transcribe(o.mode, wav, ctx).then(function (t) { if (!stopped) o.onText(t); }, function (e) { if (!stopped) o.onError('ai', e); });
        }
      });
    }
    return function () { stopped = true; try { stopFn(); } catch (e) { /* ignore */ } };
  }

  // ------------------------------------------------------------ record helpers
  function entryDate(e) { return e.kind === 'sale' ? e.sale.date : e.payment.date; }
  function active(L) { return L.entries.filter(function (e) { return !e.void; }); }
  function gramsOf(e, type) { var it = e.items && e.items.filter(function (i) { return i.type === type; })[0]; return it ? it.weightGrams : 0; }
  function itemOf(e, type) { return e.items && e.items.filter(function (i) { return i.type === type; })[0]; }
  function kgSay(g) { return Core.formatKg(g) + ' கிலோ'; }
  function rs(p) { return GFB.VoiceCore.rupeesSpeech(p) + ' ரூபாய்'; }
  /** "சிவப்பு 20 கிலோ, வெள்ளை 10 கிலோ, பணம் 500 ரூபாய்" */
  function entryTa(e) {
    var parts = [];
    if (e.kind === 'sale') {
      ['red', 'white'].forEach(function (t) { var g = gramsOf(e, t); if (g) parts.push((t === 'red' ? 'சிவப்பு ' : 'வெள்ளை ') + kgSay(g)); });
      if (e.paid) parts.push('பணம் ' + rs(e.paid));
    } else parts.push('பணம் ' + rs(e.amount));
    return parts.join(', ');
  }

  // ------------------------------------------------------------ the screen
  function view(root, params) {
    var V = GFB.VoiceCore, AI = GFB.AI;
    var flowName = params.id || 'sale';
    var box = h('div', { class: 'screen wiz' });
    root.appendChild(box);
    box.addEventListener('pointerdown', function () { autoTotal = 0; });
    box.addEventListener('keydown', function () { autoTotal = 0; });

    var ctx, ears = 'none', voiceOn = true, gone = false;
    var step = null, stack = [], d = {}, note = null, tries = 0, autoHere = 0, autoTotal = 0;
    var listening = false, working = false, stopHear = function () {}, speakTok = 0, saved = null, savedAll = [];
    var speaking = false, speakCount = 0, progAt = 0;
    var el = {};
    var FLOWS;

    function loadCtx() {
      return GFB.Data.load().then(function (x) {
        ctx = { today: Core.today(), customers: x.snap.customers, priceHistory: x.snap.priceHistory, ledger: x.ledger,
          sales: x.snap.sales, saleItems: x.snap.saleItems, payments: x.snap.payments };
      });
    }
    function L() { return d.customerId && ctx.ledger.byCustomer[d.customerId]; }
    function cname() { var l = L(); return l ? l.customer.name : ''; }
    function today() { return ctx.today; }
    function dateTa(x) {
      var s = V.dateSpeech(x, today());
      if (x === today() || x === Core.addDays(today(), -1) || x === Core.addDays(today(), -2)) {
        var p = x.split('-'); s += ', ' + parseInt(p[2], 10) + ' ' + ['ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்'][parseInt(p[1], 10) - 1];
      }
      return s;
    }

    GFB.cleanup = function () { gone = true; stopHear(); AI.stopSpeaking(); if (GFB.Audio) GFB.Audio.releaseMic(); GFB.stepBack = null; };
    /** Header BACK goes one step back inside the screen first. */
    GFB.stepBack = function () {
      if (!stack.length || saved) return false;
      stopHear(); AI.stopSpeaking();
      show(stack.pop(), true);
      return true;
    };

    // ---------------------------------------------------------- navigation
    function show(id, isBack) {
      var def = FLOWS[flowName].steps[id];
      if (!def) return;
      if (!isBack && step && step.id !== id && !step.noBack) stack.push(step.id);
      if (!step || step.id !== id || isBack) autoHere = 0;     // same question asked again keeps its count
      step = Object.assign({ id: id }, def);
      if (def.dyn) Object.assign(step, def.dyn());
      tries = 0;
      render();
      talk();
    }
    function setNote(ta, en) { note = ta ? { ta: ta, en: en || '' } : null; }
    function quit() { stopHear(); AI.stopSpeaking(); GFB.guard = null; GFB.go('home'); }

    // ---------------------------------------------------------- speaking + listening
    function question() { return step.say(); }
    /** Speak, and let the little guava helper "talk" while the voice plays. */
    function speakNow(text) {
      var my = ++speakCount;
      speaking = true; if (el.helper) el.helper.classList.add('talking');
      function done() { if (my !== speakCount) return; speaking = false; if (el.helper) el.helper.classList.remove('talking'); }
      return AI.speak(text).then(function (x) { done(); return x; }, function (e) { done(); throw e; });
    }
    function talk(extraTa) {
      var q = question(), token = ++speakTok;
      var text = (note ? note.ta + ' ' : '') + (extraTa ? extraTa + ' ' : '') + q.ta;
      note = null;
      paintMic();
      (voiceOn ? speakNow(text) : Promise.resolve()).then(function () {
        if (gone || token !== speakTok || step.listen === false || saved && step.listen !== true) return;
        if (voiceOn && ears !== 'none' && tries < 3 && handsFree()) autoHear();
      });
    }
    /**
     * Listen again by itself - but not forever: at most 3 times on one question and 15 times
     * without him touching the screen. Then he taps 🎤 (a wrong key, noise or a stuck reply can never loop).
     */
    /**
     * Listen by itself only after he has tapped 🎤 once (then it is a conversation), and never on
     * the name list or the free-sentence box: there he taps 🎤 or a name. This stops noise being "heard".
     */
    function handsFree() { return GFB._handsFree === true && step && step.kind !== 'customer' && step.kind !== 'free'; }
    function autoHear() {
      if (autoHere >= 3 || autoTotal >= 15) { showBubbleNote('🎤 தொட்டு பேசுங்க, இல்லைன்னா கீழே தொடுங்க.'); return; }
      autoHere++; autoTotal++;
      startHear();
    }
    function startHear() {
      if (listening || working || gone) return;
      AI.stopSpeaking(); speakTok++;
      listening = true; paintMic();
      stopHear = hear({
        mode: ears,
        onLevel: setLevel,
        onWorking: function () { listening = false; working = true; setLevel(0); paintMic(); },
        onText: function (t) { listening = false; working = false; paintMic(); showHeard(t); handleVoice(t); },
        onError: function (code, e) { listening = false; working = false; setLevel(0); paintMic(); voiceError(code, e); }
      }, ctx);
    }
    function stopListening() { stopHear(); listening = false; working = false; setLevel(0); paintMic(); }
    function voiceError(code, e) {
      if (gone) return;
      if (code === 'no-speech' || code === 'aborted') {
        tries++;
        if (tries < 2) { say('கேட்கலை. மீண்டும் சொல்லுங்க.'); return; }
        hint('கேட்கலை. 🎤 தொட்டு பேசுங்க, இல்லைன்னா கீழே தொடுங்க.'); return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') { hint('மைக் அனுமதி இல்லை. Chrome-இல் 🔒 → Microphone → Allow.'); return; }
      if (code === 'none') { hint('இந்த போனில் குரல் கேட்க முடியாது. கீழே தொடுங்க அல்லது எழுதுங்க.'); return; }
      if (e && e.code === 'badkey') AI.earsMode().then(function (m) { ears = m; paintMic(); });   // a refused key is not used again
      hint(((e && e.ta) || 'குரல் பிழை') + '. கீழே தொடுங்க அல்லது எழுதுங்க.');
    }
    /** Speak a short line, then listen again. */
    function say(ta) {
      showBubbleNote(ta);
      var token = ++speakTok;
      (voiceOn ? speakNow(ta) : Promise.resolve()).then(function () {
        if (!gone && token === speakTok && voiceOn && ears !== 'none' && step.listen !== false && handsFree()) autoHear();
      });
    }
    /** Show (and say) a line but do NOT listen again. */
    function hint(ta) { showBubbleNote(ta); if (voiceOn) speakNow(ta); }
    function notUnderstood(ta) {
      tries++;
      if (tries >= 3) { hint((ta || 'மன்னிக்கணும், புரியலை.') + ' கீழே தொட்டு போடுங்க.'); return; }
      say((ta || 'மன்னிக்கணும், புரியலை.') + ' ' + question().ta);
    }

    function handleVoice(text) {
      text = String(text || '').trim();
      if (!text) return voiceError('no-speech');
      var k = V.classifyReply(text);
      if (k === 'stop') return quit();
      var r = step.voice ? step.voice(text) : defaultVoice(text);
      Promise.resolve(r).then(function (ok) { if (ok === false) notUnderstood(); }, function () { notUnderstood(); });
    }
    function defaultVoice(text) {
      var k = V.classifyReply(text);
      if (step.kind === 'yesno') {
        if (k === 'yes') { step.yes(); return true; }
        if (k === 'no') { step.no(); return true; }
        return step.other ? step.other(text) : false;
      }
      if (step.kind === 'choices') return chooseByVoice(text);
      if (step.kind === 'date') return dateVoice(text);
      if (step.kind === 'number') return numberVoice(text);
      if (step.kind === 'text') { var v = V.cleanName(text); if (!v || V.notAName(v)) return false; step.set(v); return true; }
      if (step.kind === 'customer') return customerVoice(text, step.pick);
      if (step.kind === 'summary') {
        if (k === 'yes') { step.yes(); return true; }
        if (k === 'no') { step.no(); return true; }
        return step.other ? step.other(text) : false;
      }
      if (step.kind === 'free') return step.free(text);
      return false;
    }
    function aiAsk(stepName, text) {
      working = true; paintMic();
      return AI.understand(V.WIZ_SYSTEM, V.buildWizPrompt(ctx, stepName, text, known()), V.WIZ_SCHEMA)
        .then(function (a) { working = false; paintMic(); return V.cleanWiz(a, ctx); },
          function (e) { working = false; paintMic(); throw e; });
    }
    function known() { return { customer: cname() || null, date: d.date || null, flow: flowName }; }

    // ---------------------------------------------------------- shared step parts
    function customerVoice(text, pick) {
      // "சரி", "ஆமா", a cough... are never taken as a name (that once offered to add a person called "சரி")
      if (V.notAName(text)) { notUnderstood('பேரை சொல்லுங்க, இல்லைன்னா கீழே பேரை தொடுங்க.'); return true; }
      var r = V.searchCustomers(text, ctx.customers);
      var list = r.exact.length ? r.exact : r.close;
      if (list.length === 1) { pick(list[0]); return true; }
      if (list.length > 1) { d._ids = list; render(); say('இவங்கள்ல யாரு? ஊர் பேரோட சொல்லுங்க, இல்லைன்னா தொடுங்க.'); return true; }
      return aiAsk('customer', text).then(function (a) {
        if (a.customerId) { pick(a.customerId); return true; }
        if (a.candidates && a.candidates.length) {
          if (a.candidates.length === 1) { pick(a.candidates[0]); return true; }
          d._ids = a.candidates; render(); say('இவங்கள்ல யாரு? தொடுங்க.'); return true;
        }
        return offerNew(a.heard || V.cleanName(text));
      }, function () { return offerNew(V.cleanName(text)); });
    }
    /** Not in the list: offer to add - only for something that looks like a name. */
    function offerNew(name) {
      name = String(name || '').trim();
      if (!name || V.notAName(name) || name.split(' ').length > 3) { notUnderstood('அந்த பேர் பட்டியலில் இல்லை. கீழே பேரை தொடுங்க.'); return true; }
      d._heard = name; show('notFound'); return true;
    }
    function dateVoice(text) {
      var x = V.parseDate(text, today());
      if (x) { step.set(x); return true; }
      return aiAsk('date', text).then(function (a) { if (a.date) { step.set(a.date); return true; } return false; }, function () { return false; });
    }
    function numberVoice(text) {
      var v = step.parse ? step.parse(text) : undefined;
      if (v === undefined) {
        var n = V.numbers(text), k = V.classifyReply(text);
        if (n.length >= 1) v = n[n.length - 1];
        else if (k === 'no' || /ஒன்னும்|ஒண்ணும்|எதுவும்|வாங்கல|எடுக்கல|கொடுக்கல|குடுக்கல|தரலை|தரல|தரல்ல|அப்புறம்|நாளைக்கு|பின்னாடி|later|not paid|nothing|zero|ஜீரோ|சைபர்/.test(text)) v = step.allowZero ? 0 : undefined;
        else if (k === 'yes') { notUnderstood(step.unit === 'kg' ? 'எத்தனை கிலோ? எண்ணை சொல்லுங்க.' : 'எவ்வளவு? எண்ணை சொல்லுங்க.'); return true; }
      }
      if (v === undefined) {
        return aiAsk(step.id, text).then(function (a) {
          var x = a.amount !== undefined ? a.amount : a.newValue !== undefined ? a.newValue : a[step.id] !== undefined ? a[step.id] : (step.id === 'red' ? a.red : step.id === 'white' ? a.white : undefined);
          if (x === undefined) return false;
          return submitNumber(x);
        }, function () { return false; });
      }
      return submitNumber(v);
    }
    function submitNumber(v) {
      if (v === null) return true;               // the step handled it itself
      var err = checkNumber(v);
      if (err) { notUnderstood(err); return true; }
      unitCheck(step, v); return true;
    }
    /**
     * KG and money mixed up? 500 "kg" of guava is very unusual (that is money), ₹10 is very little (that is kg).
     * Ask once, in plain words, before going on.
     */
    function unitCheck(s, v) {
      var odd = s.unit === 'kg' ? v > 150 : s.unit === 'rs' ? (v > 0 && v < 30) : false;
      if (!odd) { s.set(v); return; }
      var ta = s.unit === 'kg' ? v + ' கிலோவா? இது பணம் இல்லையே? சரியா பாருங்க.' : v + ' ரூபாய் தானா? இது கிலோ இல்லையே? சரியா பாருங்க.';
      if (voiceOn) speakNow(ta);
      UI.confirm({ title: s.unit === 'kg' ? bi('Is this KG?', v + ' கிலோவா?') : bi('Is this money?', '₹' + v + ' பணமா?'),
        body: h('div', { class: 'unit-check' }, h('div', { class: 'uc-big ' + (s.unit === 'kg' ? 'kg' : 'rs') }, s.unit === 'kg' ? v + ' கிலோ' : '₹' + v),
          h('p', { class: 'lead' }, bi(s.unit === 'kg' ? 'That is a lot of guava. Is it really KG, not money?' : 'That is very little money. Is it really money, not KG?', ta))),
        noLabel: bi('NO, CHANGE IT', 'இல்லை, மாத்து'), yesLabel: s.unit === 'kg' ? bi('YES, ' + v + ' KG', 'ஆமா, ' + v + ' கிலோ') : bi('YES, ₹' + v, 'ஆமா, ₹' + v) })
        .then(function (ok) { if (ok) s.set(v); else { render(); var i = box.querySelector('#w-input'); if (i) { i.value = ''; i.focus(); } } });
    }
    function checkNumber(v) {
      if (typeof v !== 'number' || !isFinite(v) || v < 0) return 'சரியான எண்ணை சொல்லுங்க.';
      if (v === 0 && !step.allowZero) return 'பூஜ்ஜியம் வேண்டாம். சரியான தொகையை சொல்லுங்க.';
      if (step.unit === 'kg' && v > V.MAX_KG) return v + ' கிலோ ரொம்ப அதிகம்.';
      if (step.unit === 'rs' && v > 1000000) return 'தொகை ரொம்ப அதிகம்.';
      return null;
    }
    function chooseByVoice(text) {
      var opts = step.options(), t = String(text).toLowerCase(), n = V.numbers(text);
      for (var i = 0; i < opts.length; i++) {
        if ((opts[i].words || []).some(function (w) { return t.indexOf(w) >= 0; })) { opts[i].go(); return true; }
      }
      if (step.byDate) { var x = V.parseDate(text, today()); if (x) return step.byDate(x); }
      if (n.length === 1 && n[0] >= 1 && n[0] <= opts.length && Number.isInteger(n[0])) { opts[n[0] - 1].go(); return true; }
      if (step.other) return step.other(text);
      return false;
    }

    // ---------------------------------------------------------- painting
    function render() {
      GFB.clear(box);
      el = {};
      var F = FLOWS[flowName];
      box.className = 'screen wiz flow-' + flowName;
      el.top = h('div', { class: 'wiz-top' },
        h('div', { class: 'wiz-flow' }, h('span', { class: 'wf-icon' }, F.icon), bi(F.title[0], F.title[1])),
        h('button', { type: 'button', class: 'voice-toggle' + (voiceOn ? ' on' : ''), id: 'w-voice', 'aria-pressed': voiceOn ? 'true' : 'false', onclick: function () {
          voiceOn = !voiceOn; AI.setVoiceOn(voiceOn);
          if (!voiceOn) { GFB._handsFree = false; AI.stopSpeaking(); stopListening(); }
          render(); if (voiceOn) talk();
        } }, h('span', { class: 'vt-knob' }, voiceOn ? '🔊' : '🔇'), voiceOn ? bi('AI VOICE ON', 'AI குரல் ON') : bi('AI VOICE OFF', 'AI குரல் OFF')));
      el.top.insertBefore(h('button', { type: 'button', class: 'coach-btn', id: 'w-coach', 'aria-label': 'How?', onclick: function () { coach(); } }, '❓', h('small', null, GFB.plain('HOW?', 'எப்படி?'))), el.top.lastChild);
      box.appendChild(el.top);
      if (F.order) {
        var at = F.order.indexOf(step.id);
        if (at >= 0) progAt = at;
        var bar = h('div', { class: 'wiz-progress', 'aria-hidden': 'true' });
        F.order.forEach(function (x, i) { bar.appendChild(h('i', { class: i < progAt ? 'done' : i === progAt ? 'now' : '' })); });
        box.appendChild(bar);
      }
      var chips = h('div', { class: 'wiz-chips' });
      var l = L();
      if (l) chips.appendChild(h('div', { class: 'wchip who' }, '👤 ', h('b', null, l.customer.name), ' · ' + l.customer.place));
      else if (d.name) chips.appendChild(h('div', { class: 'wchip who' }, '👤 ', h('b', null, d.name), d.place ? ' · ' + d.place : ''));
      if (d.date) chips.appendChild(h('div', { class: 'wchip day' }, '📅 ', GFB.Flow.dateBi(d.date === today() ? null : d.date)));
      if (chips.children.length) box.appendChild(chips);
      var q = question();
      el.note = h('div', { class: 'wiz-note', id: 'w-note', hidden: !note }, note ? note.ta : '');
      el.q = h('div', { class: 'wiz-q', id: 'w-q' },
        h('div', { class: 'wq-text' }, h('div', { class: 'wq-ta', lang: 'ta' }, q.ta), q.en ? h('div', { class: 'wq-en' }, q.en) : null));
      el.helper = h('div', { class: 'helper' + (speaking ? ' talking' : ''), 'aria-hidden': 'true' },
        h('img', { src: 'assets/img/guava-white.svg', alt: '' }), h('span', { class: 'ring r1' }), h('span', { class: 'ring r2' }));
      el.q.insertBefore(el.helper, el.q.firstChild);
      box.appendChild(el.note);
      box.appendChild(el.q);
      var typeFirst = step.kind === 'text' || step.kind === 'number' || step.kind === 'free';
      if (typeFirst) {                       // the box to type in comes first, so he sees he can write; the mic is below
        box.appendChild(bodyFor(step));
        box.appendChild(h('div', { class: 'or-line' }, h('span', null, bi('or speak', 'அல்லது பேசுங்க'))));
        box.appendChild(micBar());
      } else {
        if (step.kind !== 'end') box.appendChild(micBar());
        box.appendChild(bodyFor(step));
      }
    }
    function showBubbleNote(ta) {
      if (!el.note) return;
      el.note.hidden = false; GFB.clear(el.note); el.note.appendChild(document.createTextNode(ta));
    }
    function showHeard(t) { if (el.heard) el.heard.textContent = '🗣 ' + t; }
    function setLevel(x) { if (el.bar) el.bar.style.width = Math.round(Math.max(0, Math.min(1, x)) * 100) + '%'; }
    function micBar() {
      el.mic = h('button', { type: 'button', class: 'mic-btn small', id: 'w-mic', 'aria-label': 'Speak', onclick: function () {
        if (GFB.Audio) GFB.Audio.unlock();
        if (listening) stopListening(); else { GFB._handsFree = true; tries = 0; autoHere = 0; autoTotal = 0; startHear(); }
      } }, h('span', { class: 'mic-icon' }, '🎤'), el.micLabel = h('span', { class: 'mic-label' }));
      el.bar = h('div', { class: 'meter-bar' });
      el.heard = h('div', { class: 'voice-heard', id: 'w-heard' });
      var wrap = h('div', { class: 'wiz-mic' }, el.mic, h('div', { class: 'meter' }, el.bar), el.heard);
      paintMic();
      return wrap;
    }
    function paintMic() {
      if (!el.mic) return;
      el.mic.className = 'mic-btn small' + (listening ? ' on' : '') + (working ? ' wait' : '');
      GFB.clear(el.micLabel);
      el.micLabel.appendChild(listening ? bi('LISTENING – SPEAK', 'பேசுங்க, கேட்கிறேன்') : working ? bi('WAIT…', 'கொஞ்சம் பொறுங்க…') : bi('TAP AND SPEAK', 'தொட்டு பேசுங்க'));
    }
    /** Something typed or tapped: stop listening first. */
    function act(fn) { return function () { stopListening(); AI.stopSpeaking(); speakTok++; fn.apply(null, arguments); }; }
    function bigBtn(label, cls, id, fn) { return h('button', { type: 'button', class: 'btn btn-huge btn-block ' + cls, id: id, onclick: act(fn) }, label); }

    function bodyFor(s) {
      var b = h('div', { class: 'wiz-body' });
      if (s.top) b.appendChild(s.top());
      if (s.kind === 'yesno' || s.kind === 'summary') {
        if (s.rows) b.appendChild(rowsCard(s.rows()));
        b.appendChild(h('div', { class: 'two-btn yn' },
          bigBtn(['✖ ', bi(s.noLabel ? s.noLabel[0] : 'NO', s.noLabel ? s.noLabel[1] : 'இல்லை')], 'btn-danger', 'w-no', function () { s.no(); }),
          bigBtn(['✔ ', bi(s.yesLabel ? s.yesLabel[0] : 'YES', s.yesLabel ? s.yesLabel[1] : 'ஆமா')], 'btn-primary', 'w-yes', function () { s.yes(); })));
      } else if (s.kind === 'customer') {
        b.appendChild(customerPicker(s));
      } else if (s.kind === 'date') {
        b.appendChild(datePicker(s));
      } else if (s.kind === 'number' || s.kind === 'text') {
        b.appendChild(inputBox(s));
      } else if (s.kind === 'choices') {
        b.appendChild(h('div', { class: 'list' }, s.options().map(function (o, i) {
          return h('button', { type: 'button', class: 'choice-btn ' + (o.cls || ''), 'data-choice': o.key || i, onclick: act(o.go) },
            h('span', { class: 'ch-no' }, String(i + 1)), h('span', { class: 'ch-label' }, o.label));
        })));
      } else if (s.kind === 'free') {
        b.appendChild(freeBox(s));
      }
      if (s.bottom) b.appendChild(s.bottom());
      return b;
    }
    function rowsCard(rows) {
      return h('div', { class: 'card sum-simple wiz-rows' }, rows.map(function (r) {
        if (r.big) return h('div', { class: 'remain ' + (r.cls || 'owe') }, h('span', { class: 'remain-label' }, r.label), h('div', { class: 'remain-amt', id: r.id || null }, r.value));
        return h('div', { class: 'kv' + (r.strong ? ' strong' : '') + (r.cls ? ' ' + r.cls : '') },
          h('span', null, r.label),
          h('span', { class: 'kv-right' }, h('b', { id: r.id || null }, r.value),
            r.edit ? h('button', { type: 'button', class: 'btn btn-small btn-ghost row-edit', 'data-edit-step': r.edit, onclick: act(function () { show(r.edit); }) }, '✏') : null));
      }));
    }
    /**
     * ❓ எப்படி? - on THIS real screen: a finger points at the button to use, with one line of help (spoken).
     * Shown by itself the first time he opens each job.
     */
    function coachTip() {
      var k = step.kind;
      if (k === 'customer') return ['#w-list [data-pick]', 'உங்க ஆள் பேரை இங்கே தொடுங்க. பேருக்கு பக்கத்தில் அவங்க பாக்கி தெரியும். இல்லைன்னா 🎤 தொட்டு பேரை சொல்லுங்க.'];
      if (step.id === 'confirmCustomer') return ['#w-yes', 'சரியான ஆளா? பச்சை "ஆமா" தொடுங்க. பாக்கி தப்புன்னா ✏ பேனாவை தொடுங்க.'];
      if (k === 'yesno' || k === 'summary') return ['#w-yes', 'எல்லாம் சரின்னா பச்சை "ஆமா" தொடுங்க. தப்புன்னா சிவப்பு "இல்லை" தொடுங்க.'];
      if (k === 'date') return ['#w-today', 'இன்னிக்குன்னா "இன்று" தொடுங்க. நேத்துன்னா "நேற்று". வேற நாள்னா கீழே காலண்டரில் தேதியை தொடுங்க. ◀ ▶ தொட்டா மாதம் மாறும்.'];
      if (k === 'number' && step.id === 'done') return ['#w-input', 'இப்போ பணம் கொடுத்தா தொகையை போட்டு "அடுத்து" தொடுங்க. கொடுக்கலைன்னா "பணம் தரலை" தொடுங்க.'];
      if (k === 'number') return ['#w-input', 'எண்ணை இங்கே போடுங்க, பிறகு பச்சை "அடுத்து" தொடுங்க.' + (step.allowZero ? ' இல்லைன்னா "இல்லை" பட்டனை தொடுங்க.' : '')];
      if (k === 'text') return ['#w-input', 'இங்கே எழுதுங்க, பிறகு பச்சை "அடுத்து" தொடுங்க. இல்லைன்னா 🎤 தொட்டு சொல்லுங்க.'];
      if (k === 'choices') return ['[data-choice]', 'வேண்டியதை தொடுங்க.'];
      if (k === 'free') return ['#w-free', 'என்ன வேணும்னு இங்கே எழுதுங்க அல்லது 🎤 தொட்டு சொல்லுங்க. இல்லைன்னா கீழே பேரை தொடுங்க.'];
      return ['#w-home', 'முடிஞ்சது! முகப்புக்கு போக இதை தொடுங்க.'];
    }
    /** ❓ எப்படி?  - a small hint inside the page (no popup): the right button glows, the line is read aloud. */
    function coach() {
      stopListening(); AI.stopSpeaking(); speakTok++;
      var tip = coachTip(), target = box.querySelector(tip[0]) || box.querySelector('.wiz-body button, .wiz-body input');
      showBubbleNote('💡 ' + tip[1]);
      if (target) {
        target.classList.add('glow-hint');
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setTimeout(function () { target.classList.remove('glow-hint'); }, 6000);
      }
      if (voiceOn) speakNow(tip[1]);
    }

    /** Who it is + balance with the small ✏ pen (tap = correct the balance). */
    function personCard() {
      var l = L(), b = l.balance, c = l.customer;
      return h('div', { class: 'person-card ' + (b > 0 ? 'owe' : b < 0 ? 'adv' : 'clear') },
        h('div', { class: 'avatar big' }, (c.name || '?').trim().charAt(0).toUpperCase()),
        h('div', { class: 'pc-who' }, h('div', { class: 'pc-name' }, c.name), h('div', { class: 'pc-place' }, '📍 ' + c.place)),
        h('div', { class: 'pc-bal' },
          h('span', { class: 'pc-bal-label' }, b < 0 ? bi('Advance', 'முன்பணம்') : bi('Balance', 'பாக்கி')),
          h('span', { class: 'pc-bal-row' },
            h('b', { class: 'pc-bal-amt', id: 'w-balance' }, money(Math.abs(b))),
            h('button', { type: 'button', class: 'pen-btn', id: 'w-pen', 'aria-label': 'Correct the balance', onclick: act(function () { show('penBal'); }) }, '✏'))));
    }
    /**
     * Which days are still unpaid (oldest first: money given is counted against the oldest days).
     * extraBack: a payment being changed, counted as not given. -> [{date|null, amt}]
     */
    function unpaidDays(extraBack) {
      var l = L(), debts = [], credit = -(extraBack || 0);
      if (l.opening) debts.push({ date: null, amt: l.opening });
      if (l.fix < 0) credit += -l.fix; else if (l.fix > 0) debts.push({ date: null, amt: l.fix });
      active(l).forEach(function (e) {
        if (e.kind === 'sale') { var a = e.total - e.paid; if (a > 0) debts.push({ date: e.sale.date, amt: a }); else credit -= a; }
        else credit += e.amount;
      });
      var out = [];
      debts.forEach(function (x) {
        var take = Math.min(Math.max(credit, 0), x.amt); credit -= take;
        var left = x.amt - take;
        if (left <= 0) return;
        var last = out[out.length - 1];
        if (last && last.date === x.date) last.amt += left; else out.push({ date: x.date, amt: left });
      });
      return out;
    }
    /** "பாக்கி விவரம்": unpaid days; tap a day = he paid up to that day. Last row = full balance. */
    function unpaidCard(extraBack, pick) {
      var list = unpaidDays(extraBack), total = L().balance + (extraBack || 0);
      if (total <= 0) return h('div', { class: 'info-box good' }, '✔ ', bi('Nothing to pay. No balance.', 'பாக்கி இல்லை.'));
      var cum = 0, rows = [];
      list.forEach(function (x, i) {
        cum += x.amt;
        if (i >= 6 && i < list.length - 1) return;
        var upto = cum;
        rows.push(h('button', { type: 'button', class: 'due-row', 'data-upto': upto, onclick: act(function () { pick(upto); }) },
          h('span', { class: 'due-date' }, x.date ? (x.date === today() ? bi('Today', 'இன்று') : x.date === Core.addDays(today(), -1) ? bi('Yesterday', 'நேற்று') : Core.formatDate(x.date)) : bi('Old notebook', 'பழைய நோட்டு')),
          h('span', { class: 'due-amt' }, money(x.amt)),
          h('span', { class: 'due-upto' }, h('small', null, GFB.plain('up to here', 'இதுவரை')), h('b', null, money(upto)))));
      });
      return h('div', { class: 'card due-card' },
        h('div', { class: 'due-title' }, '🧾 ', bi('Unpaid days – tap up to the day they paid', 'பாக்கி நாட்கள் – எந்த நாள் வரை கொடுத்தாங்க? தொடுங்க')),
        rows,
        h('button', { type: 'button', class: 'btn btn-green btn-big btn-block', id: 'w-full', onclick: act(function () { pick(total); }) }, '💯 ', bi('FULL BALANCE ' + money(total), 'முழு பாக்கி ' + money(total))));
    }
    /** A green tick that pops, with a little confetti. */
    function celebrate() {
      var conf = h('div', { class: 'confetti', 'aria-hidden': 'true' });
      for (var i = 0; i < 14; i++) conf.appendChild(h('i', { class: 'cf c' + (i % 7) }));
      return h('div', { class: 'celebrate' }, conf, h('div', { class: 'tick' }, '✔'));
    }
    /** Big month calendar, ◀ ▶ to move months. Future days cannot be chosen. */
    function calendar(sel, onPick) {
      var t = today(), min = Core.addDays(t, -400);
      var cur = (d._calMonth || sel || t).slice(0, 7);
      var MONTH_TA = ['ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்'];
      var MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      var marks = {};
      if (d.customerId && L()) active(L()).forEach(function (e) { marks[entryDate(e)] = e.kind; });
      var wrap = h('div', { class: 'cal', id: 'w-cal' });
      function shift(m) {
        var p = cur.split('-').map(Number), dt = new Date(p[0], p[1] - 1 + m, 1, 12);
        var next = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
        if (next > t.slice(0, 7) || next < min.slice(0, 7)) return;
        cur = next; d._calMonth = cur; paint();
      }
      function paint() {
        GFB.clear(wrap);
        var p = cur.split('-').map(Number), first = new Date(p[0], p[1] - 1, 1, 12), days = new Date(p[0], p[1], 0, 12).getDate();
        wrap.appendChild(h('div', { class: 'cal-head' },
          h('button', { type: 'button', class: 'cal-nav', id: 'w-cal-prev', 'aria-label': 'Previous month', disabled: cur <= min.slice(0, 7), onclick: function () { shift(-1); } }, '◀'),
          h('div', { class: 'cal-title' }, bi(MONTH_EN[p[1] - 1] + ' ' + p[0], MONTH_TA[p[1] - 1] + ' ' + p[0])),
          h('button', { type: 'button', class: 'cal-nav', id: 'w-cal-next', 'aria-label': 'Next month', disabled: cur >= t.slice(0, 7), onclick: function () { shift(1); } }, '▶')));
        var grid = h('div', { class: 'cal-grid' });
        ['ஞா', 'தி', 'செ', 'பு', 'வி', 'வெ', 'ச'].forEach(function (w, i) { grid.appendChild(h('div', { class: 'cal-wd' + (i === 0 ? ' sun' : '') }, w)); });
        for (var b = 0; b < first.getDay(); b++) grid.appendChild(h('div', { class: 'cal-blank' }));
        for (var day = 1; day <= days; day++) {
          var ds = cur + '-' + String(day).padStart(2, '0');
          (function (ds) {
            var off = ds > t || ds < min;
            grid.appendChild(h('button', { type: 'button', class: 'cal-day' + (ds === sel ? ' on' : '') + (ds === t ? ' today' : '') + (marks[ds] ? ' mark ' + marks[ds] : ''),
              'data-date': ds, disabled: off, onclick: act(function () { d._calMonth = null; onPick(ds); }) }, String(parseInt(ds.slice(8), 10))));
          })(ds);
        }
        wrap.appendChild(grid);
        if (d.customerId) wrap.appendChild(h('div', { class: 'cal-legend' }, h('span', { class: 'lg sale' }), bi('guava given', 'கொய்யா கொடுத்த நாள்'), ' ', h('span', { class: 'lg payment' }), bi('money', 'பணம்')));
      }
      paint();
      return wrap;
    }
    function customerPicker(s) {
      var wrap = h('div', { class: 'picker' });
      var search = h('input', { type: 'search', class: 'txt search', id: 'w-search', autocomplete: 'off', placeholder: GFB.plain('Type the name', 'பேரை எழுதுங்க'), value: d._typed || '' });
      var list = h('div', { class: 'list', id: 'w-list' });
      function paint() {
        GFB.clear(list);
        var all = ctx.customers.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
        var rows = d._ids && !search.value ? d._ids.map(function (id) { return all.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean)
          : all.filter(function (c) {
            var q = search.value.trim();
            if (Core.customerMatches(c, q)) return true;
            var m = q.length >= 2 && V.searchCustomers(q, [c]);           // typed "ராணி" finds "rani"
            return m && (m.exact.length || m.close.length);
          });
        if (!rows.length) list.appendChild(h('div', { class: 'empty' }, bi('No one found', 'யாரும் இல்லை')));
        rows.slice(0, 60).forEach(function (c, i) {
          var L0 = ctx.ledger.byCustomer[c.id], bal = L0.balance;
          list.appendChild(h('button', { type: 'button', class: 'buyer-card v2 pop ' + (bal > 0 ? 'owe' : bal < 0 ? 'adv' : 'clear'), 'data-pick': c.id, onclick: act(function () { s.pick(c.id); }) },
            h('div', { class: 'bc-line' },
              h('div', { class: 'avatar' }, (c.name || '?').trim().charAt(0).toUpperCase()),
              h('div', { class: 'bc-who' }, h('div', { class: 'bc-name' }, c.name), h('div', { class: 'bc-place' }, '📍 ' + c.place)),
              h('div', { class: 'bc-balbox' }, h('span', { class: 'bc-ballabel' }, bal < 0 ? bi('Advance', 'முன்பணம்') : bi('Balance', 'பாக்கி')), h('b', { class: 'bc-amt' }, money(Math.abs(bal)))),
              h('span', { class: 'bc-go', 'aria-hidden': 'true' }, '›')),
            GFB.Customers.todayLine(L0)));
        });
      }
      search.addEventListener('input', function () { d._typed = search.value; d._ids = null; stopListening(); paint(); });
      paint();
      wrap.appendChild(search);
      if (s.allowNew !== false) wrap.appendChild(h('button', { type: 'button', class: 'btn btn-green btn-big btn-block', id: 'w-add-new', onclick: act(function () { startNew(search.value); }) },
        '➕ ', bi('NEW PERSON', 'புதிய ஆள் சேர்')));
      wrap.appendChild(list);
      return wrap;
    }
    function datePicker(s) {
      var t = today();
      function chip(x, label, id, icon) { return h('button', { type: 'button', class: 'day-tile' + (d.date === x ? ' on' : ''), id: id, onclick: act(function () { s.set(x); }) }, h('span', { class: 'dt-icon' }, icon), label, h('small', { class: 'dt-date' }, Core.formatDate(x))); }
      return h('div', { class: 'wiz-date' },
        h('div', { class: 'day-tiles' },
          chip(t, bi('TODAY', 'இன்று'), 'w-today', '☀'), chip(Core.addDays(t, -1), bi('YESTERDAY', 'நேற்று'), 'w-yesterday', '🌙'), chip(Core.addDays(t, -2), bi('DAY BEFORE', 'முந்தாநேற்று'), 'w-daybefore', '⏪')),
        h('div', { class: 'lbl cal-lbl' }, '📅 ', bi('Other day – tap the date (◀ ▶ = month)', 'வேற நாள் – தேதியை தொடுங்க (◀ ▶ = மாதம்)')),
        calendar(d.date, function (x) { s.set(x); }));
    }
    function inputBox(s) {
      var inp = s.kind === 'number'
        ? UI.numInput({ kind: s.unit === 'kg' ? 'weight' : 'money', cls: s.unit === 'kg' ? 'weight-input' : 'recv-input', id: 'w-input', value: s.value ? s.value() : '', label: 'number' })
        : h('input', { type: 'text', class: 'txt big-text', id: 'w-input', autocomplete: 'off', maxlength: 60, value: s.value ? s.value() : '' });
      inp.addEventListener('focus', function () { stopListening(); AI.stopSpeaking(); speakTok++; });
      var err = h('div', { class: 'errbox', hidden: true });
      function next() {
        var v;
        if (s.kind === 'number') {
          if (inp.value.trim() === '' && s.allowZero) v = 0;
          else v = s.unit === 'kg' ? (Core.parseWeight(inp.value) === null ? NaN : Core.parseWeight(inp.value) / 1000) : (Core.parseMoney(inp.value) === null ? NaN : Core.parseMoney(inp.value) / 100);
          var e = checkNumber(v);
          if (e) { err.hidden = false; GFB.clear(err); err.appendChild(document.createTextNode('⚠ ' + e)); return; }
        } else {
          v = inp.value.trim().replace(/\s+/g, ' ');
          if (!v) { err.hidden = false; GFB.clear(err); err.appendChild(document.createTextNode('⚠ எழுதுங்க / Please type')); return; }
        }
        stopListening(); AI.stopSpeaking(); speakTok++;
        if (s.kind === 'number') unitCheck(s, v); else s.set(v);
      }
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') next(); });
      var wrap = h('div', { class: 'card wiz-input ' + (s.unit === 'kg' ? 'is-kg' : s.unit === 'rs' ? 'is-rs' : 'is-text') });
      wrap.appendChild(h('label', { class: 'type-lbl', for: 'w-input' }, '⌨ ',
        s.unit === 'kg' ? bi('Type the KG here', 'கிலோ இங்கே எழுதுங்க') : s.unit === 'rs' ? bi('Type the money (₹) here', 'பணம் (₹ ரூபாய்) இங்கே எழுதுங்க') : bi('Type here – Tamil or English', 'இங்கே எழுதுங்க – தமிழ் / English')));
      wrap.appendChild(h('div', { class: 'wbox' }, s.unit === 'rs' ? h('span', { class: 'unit rs' }, '₹') : null, inp,
        s.unit === 'kg' ? h('span', { class: 'unit kg' }, h('b', null, 'கிலோ'), h('small', null, 'KG')) : s.unit === 'rs' ? h('span', { class: 'unit rsw' }, h('b', null, 'ரூபாய்')) : null));
      if (s.kind === 'text') wrap.appendChild(h('div', { class: 'hint small' }, bi('Tamil letters: on the keyboard tap 🌐 and choose தமிழ்', 'தமிழில் எழுத: கீபோர்டில் 🌐 தொட்டு "தமிழ்" தேர்வு செய்யுங்க')));
      if (s.quick) s.quick().forEach(function (q) { wrap.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: q.id, onclick: act(q.go) }, q.label)); });
      if (s.allowZero) wrap.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'w-zero', onclick: act(function () { s.set(0); }) }, '✖ ', s.zeroLabel ? bi(s.zeroLabel[0], s.zeroLabel[1]) : bi('NONE', 'இல்லை')));
      wrap.appendChild(err);
      wrap.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-huge btn-block', id: 'w-next', onclick: act(next) }, bi('NEXT ➜', 'அடுத்து ➜')));
      return wrap;
    }
    function freeBox(s) {
      var inp = h('input', { type: 'text', class: 'txt big-text', id: 'w-free', autocomplete: 'off', placeholder: s.placeholder || '' });
      inp.addEventListener('focus', function () { stopListening(); AI.stopSpeaking(); speakTok++; });
      function send() { var t = inp.value.trim(); if (!t) return; showHeard('⌨ ' + t); var r = s.free(t); Promise.resolve(r).then(function (ok) { if (ok === false) notUnderstood(); }); }
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
      var wrap = h('div', { class: 'card wiz-input is-text' },
        h('label', { class: 'type-lbl', for: 'w-free' }, '⌨ ', bi('Type here – Tamil or English', 'இங்கே எழுதுங்க – தமிழ் / English')), inp,
        h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'w-send', onclick: act(send) }, bi('SEND', 'அனுப்பு')));
      return wrap;
    }

    // ---------------------------------------------------------- saving + the end screen
    function afterSave(res, line) {
      saved = res || { done: true };
      if (res && res.kind) savedAll.push(res);
      GFB.guard = null;
      return loadCtx().then(function () { return line(); });
    }
    function startNew(name) {
      GFB.go('do/new', Object.assign({ ret: flowName }, name ? { n: name } : {}));
    }
    function endButtons(extra, noTick) {
      var l = L(), cid = d.customerId;
      var btns = (extra || []).slice();
      if (cid) btns.push(['📒 ', bi('FULL HISTORY', 'முழு கணக்கு'), 'btn-ghost', 'w-history', function () { GFB.go('history/' + cid); }]);
      btns.push(['🏠 ', bi('HOME', 'முகப்பு'), 'btn-ghost', 'w-home', function () { GFB.go('home'); }]);
      return h('div', { class: 'wiz-end' }, saved && !noTick ? celebrate() : null, l ? balanceBig(l.balance) : null,
        btns.map(function (x) { return h('button', { type: 'button', class: 'btn btn-big btn-block ' + x[2], id: x[3], onclick: act(x[4]) }, x[0], x[1]); }));
    }
    function balanceBig(bal) {
      return h('div', { class: 'remain ' + (bal < 0 ? 'adv' : bal === 0 ? 'zero' : 'owe') },
        h('span', { class: 'remain-label' }, bal < 0 ? bi('ADVANCE', 'முன்பணம்') : bi('REMAINING BALANCE', 'மீதி பாக்கி')),
        h('div', { class: 'remain-amt', id: 'w-final' }, money(Math.abs(bal))));
    }
    function undoBtn() {
      return ['↩ ', bi('MISTAKE? UNDO', 'தவறா? திரும்ப எடு'), 'btn-danger', 'w-undo', function () {
        if (!savedAll.length) return;
        UI.confirm({ title: bi('UNDO THIS ENTRY?', 'இந்த பதிவை திரும்ப எடுக்கவா?'), danger: true, noLabel: bi('NO', 'வேண்டாம்'), yesLabel: bi('YES, UNDO', 'ஆம், திரும்ப எடு'),
          body: h('p', { class: 'lead' }, bi('It will not count in the balance.', 'பாக்கியில் சேராது.')) }).then(function (ok) {
          if (!ok) return;
          savedAll.slice().reverse().reduce(function (p, s) { return p.then(function () { return GFB.Flow.undoEntry(s); }); }, Promise.resolve()).then(function () { if (voiceOn) AI.speak('திரும்ப எடுத்தாச்சு. பாக்கி பழையபடி.'); GFB.go('home'); });
        });
      }];
    }

    // ---------------------------------------------------------- common steps (customer, day, not found)
    function customerSteps(askTa, askEn, next) {
      return {
        customer: { kind: 'customer', say: function () { return { ta: askTa, en: askEn }; },
          pick: function (id) { d.customerId = id; d._ids = null; d._typed = ''; show('confirmCustomer'); } },
        confirmCustomer: { kind: 'yesno',
          say: function () {
            var l = L(), b = l.balance;
            return { ta: l.customer.name + ', ' + l.customer.place + '. ' + (b < 0 ? 'முன்பணம் ' + rs(-b) : 'பாக்கி ' + rs(b)) + '. சரியா?', en: l.customer.name + ', ' + l.customer.place + '. Is this the right person?' };
          },
          top: function () { return personCard(); },
          yes: function () { next(); },
          no: function () { d.customerId = null; show('customer'); },
          other: function (text) {
            if (/பாக்கி|balance/i.test(text) && /தப்பு|தவறு|மாத்து|திருத்து|wrong|change|edit/i.test(text)) { show('penBal'); return true; }
            return customerVoice(text, function (id) { d.customerId = id; show('confirmCustomer'); });
          } },
        // ✏ the small pen next to the balance: type / say the correct balance
        penBal: { kind: 'number', unit: 'rs', allowZero: true, zeroLabel: ['BALANCE IS ZERO', 'பாக்கி இல்லை (₹0)'],
          say: function () { return { ta: cname() + ' பாக்கி இப்போ ' + rs(L().balance) + '. சரியான பாக்கி எவ்வளவு?', en: 'What is the correct balance?' }; },
          value: function () { var b = L().balance; return b > 0 ? String(b / 100) : ''; },
          set: function (v) { d.penTo = Math.round(v * 100); show('penSummary'); } },
        penSummary: { kind: 'summary', yesLabel: ['YES, CORRECT IT', 'ஆமா, திருத்து'], noLabel: ['NO', 'வேண்டாம்'],
          rows: function () {
            return [{ label: bi('Balance now', 'இப்போ பாக்கி'), value: money(L().balance), cls: 'old-val' },
              { big: true, label: bi('CORRECT BALANCE', 'சரியான பாக்கி'), value: money(d.penTo), cls: d.penTo ? 'owe' : 'zero', id: 'w-pen-after' }];
          },
          say: function () { return { ta: cname() + ' பாக்கி ' + rs(L().balance) + '-லிருந்து ' + rs(d.penTo) + ' ஆக மாத்தட்டுமா?', en: 'Change the balance to ' + money(d.penTo) + '?' }; },
          other: function (text) { var n = V.numbers(text); if (n.length === 1) { d.penTo = Math.round(n[0] * 100); render(); talk(); return true; } return false; },
          yes: function () {
            GFB.Customers.setBalance(d.customerId, d.penTo).then(function () {
              return loadCtx().then(function () { setNote('பாக்கி திருத்தியாச்சு.', 'Balance corrected.'); stack = stack.filter(function (x) { return x !== 'penBal' && x !== 'penSummary'; }); show('confirmCustomer', true); });
            }, function (e) {
              if (e.code === 'too-low') { setNote(rs(e.min) + '-க்கு கீழே இங்கே குறைக்க முடியாது. பணம் வாங்கினதுன்னா "பணம் வாங்கினேன்" போடுங்க. தப்பான பதிவுன்னா "தவறு திருத்து".'); show('confirmCustomer', true); }
              else UI.errorToast(e);
            });
          },
          no: function () { show('confirmCustomer', true); } },
        notFound: { kind: 'yesno', noBack: true,
          say: function () { return { ta: '"' + (d._heard || '') + '" என்ற பேர்ல யாரும் இல்லை. புது ஆளா? சேர்க்கவா?', en: 'Nobody called "' + (d._heard || '') + '". Add a new person?' }; },
          yesLabel: ['ADD NEW', 'புதுசா சேர்'], noLabel: ['SAY AGAIN', 'மீண்டும் சொல்'],
          yes: function () { startNew(d._heard); },
          no: function () { show('customer'); } }
      };
    }
    function daySteps(askTa, askEn, after) {
      return {
        date: { kind: 'date', say: function () { return { ta: askTa, en: askEn }; }, set: function (x) { d.date = x; show('confirmDate'); } },
        confirmDate: { kind: 'yesno',
          say: function () { return { ta: dateTa(d.date) + '. சரியா?', en: Core.formatDate(d.date) + '. Correct?' }; },
          yes: function () { after(); },
          no: function () { show('date'); },
          other: function (text) { var x = V.parseDate(text, today()); if (x) { d.date = x; render(); talk(); return true; } return false; } }
      };
    }
    function mergeAll(list) { var o = {}; list.forEach(function (x) { Object.keys(x).forEach(function (k) { o[k] = x[k]; }); }); return o; }

    // ---------------------------------------------------------- 1. SALE
    function saleLines() {
      var lines = [];
      var old = d.editSaleId && active(L()).filter(function (e) { return e.kind === 'sale' && e.sale.id === d.editSaleId; })[0];
      ['red', 'white'].forEach(function (t) {
        var kg = d[t];
        if (!kg) return;
        var it = old && itemOf(old, t);
        var price = it ? it.pricePaise : Core.priceAt(ctx.priceHistory, t, d.date);
        var g = Math.round(kg * 1000);
        lines.push({ type: t, kg: kg, grams: g, price: price, amount: Core.itemTotal(g, price) });
      });
      var total = lines.reduce(function (a, l) { return a + l.amount; }, 0);
      var bal = L().balance, after = bal + total - (old ? old.total : 0);
      return { lines: lines, total: total, before: bal, after: after, old: old };
    }
    function afterKg() {
      if (!d.red && !d.white) { setNote('சிவப்பும் வெள்ளையும் இல்லைன்னு சொன்னீங்க.'); d.red = null; d.white = null; show('red'); return; }
      show('summary');
    }
    function kgStep(type) {
      var other = type === 'red' ? 'white' : 'red';
      var nameTa = type === 'red' ? 'சிவப்பு' : 'வெள்ளை';
      return {
        kind: 'number', unit: 'kg', allowZero: true, zeroLabel: type === 'red' ? ['NO RED', 'சிவப்பு இல்லை'] : ['NO WHITE', 'வெள்ளை இல்லை'],
        top: function () { return h('div', { class: 'type-panel small ' + type }, h('img', { class: 'gimg', src: 'assets/img/guava-' + type + '.svg', alt: '' }),
          h('div', { class: 'type-name' }, GFB.typeBi(type)), h('div', { class: 'rate-line' }, bi('Rate', 'விலை'), ' ', h('b', null, money(Core.priceAt(ctx.priceHistory, type, d.date)) + ' / KG'))); },
        say: function () {
          var now = d.editSaleId && d['_old_' + type] ? 'இப்போ ' + nameTa + ' ' + kgSay(d['_old_' + type]) + '. ' : '';
          return { ta: now + nameTa + ' கொய்யா எத்தனை கிலோ? இல்லைன்னா "இல்லை" சொல்லுங்க.', en: (type === 'red' ? 'Red' : 'White') + ' guava: how many KG? Say "no" if none.' };
        },
        value: function () { return d[type] ? String(d[type]) : ''; },
        parse: function (text) {
          var k = V.parseKg(text);
          if (k[other] !== undefined) { d[other] = k[other]; if (type === 'red') d._whiteSaid = true; }
          if (k[type] !== undefined) return k[type];
          if (k[other] !== undefined) {                       // he answered about the other guava
            if (/மட்டும்|only/.test(text)) return 0;
            setNote((other === 'red' ? 'சிவப்பு ' : 'வெள்ளை ') + kgSay(Math.round(k[other] * 1000)) + ' சரி.');
            render(); talk(); return null;
          }
          if (k.plain.length) return k.plain[k.plain.length - 1];
          return undefined;
        },
        set: function (v) {
          d[type] = v;
          if (type === 'red') { if (d._whiteSaid) afterKg(); else show('white'); }
          else afterKg();
        }
      };
    }

    function saleFlow() {
      return {
        title: ['GUAVA SOLD', 'கொய்யா கொடுத்தேன்'], icon: '🛒', order: ['customer', 'confirmCustomer', 'date', 'confirmDate', 'red', 'white', 'summary', 'done', 'end'],
        start: function () { return d.customerId ? (d.date ? 'confirmDate' : 'date') : 'customer'; },
        steps: mergeAll([
          customerSteps('யாருக்கு கொய்யா கொடுத்தீங்க? பேரை சொல்லுங்க, இல்லைன்னா கீழே தொடுங்க.', 'Who bought guava? Say the name, or tap it below.', function () { show(d.date ? 'confirmDate' : 'date'); }),
          daySteps('எந்த நாள் கொடுத்தீங்க? இன்னிக்கா, நேத்தா? இல்லைன்னா தேதி சொல்லுங்க, உதாரணமா "நவம்பர் 24".', 'Which day? Today, yesterday, or say a date like "November 24".', function () {
            var dup = active(L()).filter(function (e) { return e.kind === 'sale' && e.sale.date === d.date; });
            if (dup.length) { d._dup = dup[dup.length - 1]; show('dup'); } else { d.editSaleId = null; show(d._pre ? 'summary' : 'red'); }
          }),
          {
            dup: { kind: 'choices',
              say: function () { return { ta: 'இந்த நாளில் ஏற்கனவே ' + entryTa(d._dup) + ' போட்டிருக்கீங்க. அதை மாத்தவா, புதுசா சேர்க்கவா?', en: 'Already entered on this day. Change it, or add a new one?' }; },
              options: function () {
                return [
                  { key: 'change', label: ['✏ ', bi('CHANGE THAT ENTRY', 'அதை மாத்து')], words: ['மாத்து', 'மாற்று', 'திருத்து', 'மாத்த', 'change', 'edit'], go: function () {
                    d.editSaleId = d._dup.sale.id; d._old_red = gramsOf(d._dup, 'red'); d._old_white = gramsOf(d._dup, 'white');
                    d.red = d._old_red / 1000 || null; d.white = d._old_white / 1000 || null;
                    if (d._pre) { d.red = d._pre.red; d.white = d._pre.white; show('summary'); } else show('red'); } },
                  { key: 'add', label: ['➕ ', bi('ADD A NEW ONE', 'புதுசா சேர்')], words: ['புது', 'சேர்', 'இன்னொன்னு', 'add', 'new'], go: function () { d.editSaleId = null; if (d._pre) { d.red = d._pre.red; d.white = d._pre.white; show('summary'); } else { d.red = null; d.white = null; show('red'); } } },
                  { key: 'cancel', label: ['✖ ', bi('NOTHING', 'எதுவும் வேண்டாம்')], cls: 'muted', words: ['வேண்டாம்', 'வேணாம்', 'cancel'], go: quit }
                ];
              } },
            red: kgStep('red'),
            white: kgStep('white'),
            summary: { kind: 'summary', yesLabel: ['YES, SAVE', 'ஆமா, சேமி'], noLabel: ['NO, CHANGE', 'இல்லை, மாத்து'],
              rows: function () {
                var c = saleLines(), rows = [];
                rows.push({ label: bi('Name', 'பேரு'), value: cname(), edit: 'customer' });
                rows.push({ label: bi('Day', 'நாள்'), value: Core.formatDate(d.date), edit: 'date' });
                ['red', 'white'].forEach(function (t) {
                  var l = c.lines.filter(function (x) { return x.type === t; })[0];
                  rows.push({ label: [h('span', { class: 'dot ' + t }), GFB.typeBi(t)], value: l ? Core.formatKg(l.grams) + ' KG × ' + money(l.price) + ' = ' + money(l.amount) : '—', edit: t, id: 'w-sum-' + t });
                });
                rows.push({ label: bi('TOTAL', 'மொத்தம்'), value: money(c.total), strong: true, id: 'w-sum-total' });
                rows.push({ label: bi('Old balance', 'பழைய பாக்கி'), value: money(c.before - (c.old ? c.old.total - c.old.paid : 0)) });
                rows.push({ big: true, label: bi('NEW BALANCE', 'புது பாக்கி'), value: money(Math.abs(c.after)), cls: c.after < 0 ? 'adv' : c.after === 0 ? 'zero' : 'owe', id: 'w-sum-after' });
                return rows;
              },
              say: function () {
                var c = saleLines();
                var parts = c.lines.map(function (l) { return (l.type === 'red' ? 'சிவப்பு ' : 'வெள்ளை ') + kgSay(l.grams) + ', ' + rs(l.amount); });
                return { ta: cname() + ', ' + V.dateSpeech(d.date, today()) + '. ' + parts.join('. ') + '. ' + (c.lines.length > 1 ? 'மொத்தம் ' + rs(c.total) + '. ' : '') + 'புது பாக்கி ' + rs(c.after) + '. சேமிக்கட்டுமா?',
                  en: 'Total ' + money(c.total) + '. New balance ' + money(c.after) + '. Save?' };
              },
              other: function (text) {
                var k = V.parseKg(text);
                if (k.red !== undefined || k.white !== undefined) { if (k.red !== undefined) d.red = k.red; if (k.white !== undefined) d.white = k.white; if (!d.red && !d.white) { afterKg(); return true; } render(); talk(); return true; }
                var f = V.matchField(text);
                if (f === 'red' || f === 'white') { show(f); return true; }
                if (f === 'date') { show('date'); return true; } if (f === 'name') { show('customer'); return true; }
                var x = V.parseDate(text, today()); if (x) { d.date = x; render(); talk(); return true; }
                return false;
              },
              yes: function () { saveSale(); },
              no: function () { show('whatChange'); } },
            whatChange: changeMenu([['customer', 'பேரு', 'NAME', ['பேர்', 'பெயர்', 'ஆள்', 'name']], ['date', 'நாள்', 'DAY', ['நாள்', 'தேதி', 'date', 'day']],
              ['red', 'சிவப்பு', 'RED', ['சிவப்பு', 'செவப்பு', 'red']], ['white', 'வெள்ளை', 'WHITE', ['வெள்ளை', 'white']]]),
            // saved -> straight away: how much money did they give now? (₹0 = not today, pays later)
            done: { kind: 'number', unit: 'rs', allowZero: true, noBack: true, listen: true, zeroLabel: ['NOT PAID NOW (₹0)', 'இப்போ பணம் தரலை (₹0)'],
              say: function () { var l = L(); return { ta: 'சேமிச்சாச்சு. ' + l.customer.name + ' பாக்கி ' + rs(l.balance) + '. இப்போ எவ்வளவு பணம் கொடுத்தாங்க? தரலைன்னா "இல்லை" சொல்லுங்க.', en: 'Saved. How much money did they give now? Say "no" if nothing.' }; },
              top: function () { return h('div', null, celebrate(), unpaidCard(0, function (p) { d.amount = p / 100; show('paidSummary'); })); },
              value: function () { return ''; },
              set: function (v) { d.amount = v; if (!v) { setNote('சரி, பணம் பின்னாடி தருவாங்க.', 'OK, they will pay later.'); show('end'); } else show('paidSummary'); } },
            paidSummary: { kind: 'summary', listen: true, yesLabel: ['YES, SAVE', 'ஆமா, சேமி'], noLabel: ['NO, CHANGE', 'இல்லை, மாத்து'],
              rows: function () {
                var b = L().balance, a = b - Math.round(d.amount * 100);
                return [{ label: bi('Balance', 'பாக்கி'), value: money(b) },
                  { label: bi('Money received', 'வாங்கிய பணம்'), value: money(Math.round(d.amount * 100)), cls: 'paid', strong: true, edit: 'done', id: 'w-sum-amount' },
                  { big: true, label: a < 0 ? bi('ADVANCE', 'முன்பணம்') : bi('REMAINING BALANCE', 'மீதி பாக்கி'), value: money(Math.abs(a)), cls: a < 0 ? 'adv' : a === 0 ? 'zero' : 'owe', id: 'w-sum-after' }];
              },
              say: function () { var b = L().balance, a = b - Math.round(d.amount * 100); return { ta: rs(Math.round(d.amount * 100)) + ' வாங்கினீங்க. மீதி ' + (a < 0 ? 'முன்பணம் ' + rs(-a) : 'பாக்கி ' + rs(a)) + '. சேமிக்கட்டுமா?', en: 'Save the money?' }; },
              other: function (text) { var n = V.numbers(text); if (n.length === 1 && n[0] > 0) { d.amount = n[0]; render(); talk(); return true; } return false; },
              yes: function () {
                GFB.Flow.saveEntry({ customerId: d.customerId, date: d.date === today() ? null : d.date, lines: [], receivedPaise: Math.round(d.amount * 100), via: 'voice' })
                  .then(function (res) { return afterSave(res, function () { show('end'); }); }).catch(UI.errorToast);
              },
              no: function () { show('done', true); } },
            end: { kind: 'end', noBack: true, listen: false,
              say: function () { var l = L(); return { ta: 'எல்லாம் முடிஞ்சது. ' + l.customer.name + ' ' + (l.balance < 0 ? 'முன்பணம் ' + rs(-l.balance) : 'பாக்கி ' + rs(l.balance)) + '.', en: 'All done.' }; },
              bottom: function () { return endButtons([['🛒 ', bi('NEXT SALE', 'அடுத்த விற்பனை'), 'btn-primary', 'w-next-sale', function () { GFB.go('do/sale', null, { replace: true }); }], undoBtn()]); } }
          }
        ])
      };
    }
    function changeMenu(items) {
      return { kind: 'choices', say: function () { return { ta: 'எதை மாத்தணும்? ' + items.map(function (x) { return x[1]; }).join(', ') + '?', en: 'What should change?' }; },
        options: function () { return items.map(function (x) { return { key: x[0], label: ['✏ ', bi(x[2], x[1])], words: x[3], go: function () { show(x[0]); } }; }); } };
    }
    function saveSale() {
      var c = saleLines();
      var p = d.editSaleId
        ? GFB.Edit.updateSale(d.editSaleId, { red: d.red ? Math.round(d.red * 1000) : 0, white: d.white ? Math.round(d.white * 1000) : 0 }).then(function () { return null; })
        : GFB.Flow.saveEntry({ customerId: d.customerId, date: d.date === today() ? null : d.date, lines: c.lines.map(function (l) { return { type: l.type, weightGrams: l.grams, pricePaise: l.price }; }), receivedPaise: 0, via: 'voice' });
      p.then(function (res) { return afterSave(res, function () { show('done'); }); }).catch(UI.errorToast);
    }

    // ---------------------------------------------------------- 2. MONEY RECEIVED
    function payFlow() {
      function oldPay() { return d.editPaymentId && active(L()).filter(function (e) { return e.kind === 'payment' && e.payment.id === d.editPaymentId; })[0]; }
      function after() { var o = oldPay(); return L().balance + (o ? o.amount : 0) - Math.round((d.amount || 0) * 100); }
      return {
        title: ['MONEY RECEIVED', 'பணம் வாங்கினேன்'], icon: '💰', order: ['customer', 'confirmCustomer', 'date', 'confirmDate', 'amount', 'summary', 'done'],
        start: function () { if (d._preAmt) d.amount = d._preAmt; return d.customerId ? (d.date ? (params.s === 'amount' ? 'amount' : 'confirmDate') : 'date') : 'customer'; },
        steps: mergeAll([
          customerSteps('யார் பணம் கொடுத்தாங்க? பேரை சொல்லுங்க, இல்லைன்னா கீழே தொடுங்க.', 'Who gave money? Say the name, or tap it below.', function () { show(d.date ? 'confirmDate' : 'date'); }),
          daySteps('எப்போ பணம் கொடுத்தாங்க? இன்னிக்கா, நேத்தா? இல்லைன்னா தேதி சொல்லுங்க.', 'When did they pay? Today, yesterday, or a date.', function () {
            var dup = active(L()).filter(function (e) { return e.kind === 'payment' && e.payment.date === d.date; });
            if (dup.length) { d._dup = dup[dup.length - 1]; show('dup'); } else { d.editPaymentId = null; show(d._preAmt ? 'summary' : 'amount'); }
          }),
          {
            dup: { kind: 'choices',
              say: function () { return { ta: 'இந்த நாளில் ஏற்கனவே ' + rs(d._dup.amount) + ' போட்டிருக்கீங்க. அதை மாத்தவா, புதுசா சேர்க்கவா?', en: 'A payment is already entered on this day. Change it, or add another?' }; },
              options: function () {
                return [
                  { key: 'change', label: ['✏ ', bi('CHANGE THAT AMOUNT', 'அதை மாத்து')], words: ['மாத்து', 'மாற்று', 'திருத்து', 'மாத்த', 'change', 'edit'], go: function () { d.editPaymentId = d._dup.payment.id; d.amount = d._dup.amount / 100; show('amount'); } },
                  { key: 'add', label: ['➕ ', bi('ADD ANOTHER', 'புதுசா சேர்')], words: ['புது', 'சேர்', 'இன்னொன்னு', 'add', 'new'], go: function () { d.editPaymentId = null; if (d._preAmt) { d.amount = d._preAmt; show('summary'); } else { d.amount = null; show('amount'); } } },
                  { key: 'cancel', label: ['✖ ', bi('NOTHING', 'எதுவும் வேண்டாம்')], cls: 'muted', words: ['வேண்டாம்', 'வேணாம்', 'cancel'], go: quit }
                ];
              } },
            amount: { kind: 'number', unit: 'rs', allowZero: true, zeroLabel: ['NO MONEY GIVEN', 'பணம் தரலை (₹0)'],
              say: function () {
                var o = oldPay(), b = L().balance + (o ? o.amount : 0);
                return { ta: (o ? 'இப்போ ' + rs(o.amount) + ' போட்டிருக்கு. ' : '') + cname() + ' பாக்கி ' + rs(b) + '. எவ்வளவு பணம் கொடுத்தாங்க? தரலைன்னா "இல்லை" சொல்லுங்க.', en: 'How much money did they give? Say "no" if nothing.' };
              },
              value: function () { return d.amount ? String(d.amount) : ''; },
              top: function () { var o = oldPay(); return unpaidCard(o ? o.amount : 0, function (p) { d.amount = p / 100; show('summary'); }); },
              set: function (v) {
                if (v === 0) { d.amount = 0; show(d.editPaymentId ? 'cancelPay' : 'noMoney'); return; }
                d.amount = v; show('summary');
              } },
            noMoney: { kind: 'end', noBack: true, listen: false,
              say: function () { var l = L(); return { ta: 'சரி, இன்னிக்கு பணம் இல்லை. எதுவும் சேமிக்கலை. ' + l.customer.name + ' பாக்கி ' + rs(l.balance) + '.', en: 'OK, no money. Nothing saved.' }; },
              bottom: function () { return endButtons([['💰 ', bi('NEXT PAYMENT', 'அடுத்த பணம்'), 'btn-green', 'w-next-pay', function () { GFB.go('do/pay', null, { replace: true }); }]], true); } },
            cancelPay: { kind: 'yesno', yesLabel: ['YES, REMOVE IT', 'ஆமா, நீக்கு'], noLabel: ['NO', 'வேண்டாம்'],
              say: function () { var o = oldPay(); return { ta: 'போட்டிருக்கிற ' + rs(o.amount) + ' பணத்தை நீக்கவா? பாக்கி ' + rs(L().balance + o.amount) + ' ஆகும்.', en: 'Remove the ' + money(o.amount) + ' payment?' }; },
              yes: function () { GFB.Edit.cancelEntry('payment', d.editPaymentId).then(function () { return afterSave({ done: true }, function () { show('done'); }); }).catch(UI.errorToast); },
              no: function () { show('amount'); } },
            summary: { kind: 'summary', yesLabel: ['YES, SAVE', 'ஆமா, சேமி'], noLabel: ['NO, CHANGE', 'இல்லை, மாத்து'],
              rows: function () {
                var o = oldPay(), b = L().balance + (o ? o.amount : 0), a = after();
                return [{ label: bi('Name', 'பேரு'), value: cname(), edit: 'customer' }, { label: bi('Day', 'நாள்'), value: Core.formatDate(d.date), edit: 'date' },
                  { label: bi('Old balance', 'பழைய பாக்கி'), value: money(b) },
                  { label: bi('Money received', 'வாங்கிய பணம்'), value: money(Math.round(d.amount * 100)), cls: 'paid', strong: true, edit: 'amount', id: 'w-sum-amount' },
                  { big: true, label: a < 0 ? bi('ADVANCE', 'முன்பணம்') : bi('REMAINING BALANCE', 'மீதி பாக்கி'), value: money(Math.abs(a)), cls: a < 0 ? 'adv' : a === 0 ? 'zero' : 'owe', id: 'w-sum-after' }];
              },
              say: function () {
                var o = oldPay(), b = L().balance + (o ? o.amount : 0), a = after();
                return { ta: cname() + ', ' + V.dateSpeech(d.date, today()) + ' ' + rs(Math.round(d.amount * 100)) + ' கொடுத்தாங்க. பழைய பாக்கி ' + rs(b) + '. இப்போ மீதி ' + (a < 0 ? 'முன்பணம் ' + rs(-a) : 'பாக்கி ' + rs(a)) + '. சேமிக்கட்டுமா?',
                  en: 'Received ' + money(Math.round(d.amount * 100)) + '. New balance ' + money(a) + '. Save?' };
              },
              other: function (text) {
                var n = V.numbers(text); if (n.length === 1 && n[0] > 0) { d.amount = n[0]; render(); talk(); return true; }
                var f = V.matchField(text); if (f === 'money') { show('amount'); return true; } if (f === 'date') { show('date'); return true; } if (f === 'name') { show('customer'); return true; }
                return false;
              },
              yes: function () {
                var paise = Math.round(d.amount * 100);
                var p = d.editPaymentId ? GFB.Edit.updatePayment(d.editPaymentId, paise).then(function () { return null; })
                  : GFB.Flow.saveEntry({ customerId: d.customerId, date: d.date === today() ? null : d.date, lines: [], receivedPaise: paise, via: 'voice' });
                p.then(function (res) { return afterSave(res, function () { show('done'); }); }).catch(UI.errorToast);
              },
              no: function () { show('whatChange'); } },
            whatChange: changeMenu([['customer', 'பேரு', 'NAME', ['பேர்', 'பெயர்', 'ஆள்', 'name']], ['date', 'நாள்', 'DAY', ['நாள்', 'தேதி', 'date', 'day']], ['amount', 'பணம்', 'MONEY', ['பணம்', 'காசு', 'ரூபாய்', 'money', 'amount']]]),
            done: { kind: 'end', noBack: true, listen: false,
              say: function () { var l = L(); return { ta: 'சேமிச்சாச்சு. ' + l.customer.name + ' ' + (l.balance < 0 ? 'முன்பணம் ' + rs(-l.balance) : 'பாக்கி ' + rs(l.balance)) + '.', en: 'Saved.' }; },
              bottom: function () { return endButtons([['💰 ', bi('NEXT PAYMENT', 'அடுத்த பணம்'), 'btn-green', 'w-next-pay', function () { GFB.go('do/pay', null, { replace: true }); }], undoBtn()]); } }
          }
        ])
      };
    }

    // ---------------------------------------------------------- 5. NEW CUSTOMER
    function newFlow() {
      return {
        title: ['NEW PERSON', 'புதிய ஆள்'], icon: '➕', order: ['name', 'confirmName', 'place', 'confirmPlace', 'opening', 'summary', 'done'],
        start: function () { return d.name ? 'confirmName' : 'name'; },
        steps: {
          name: { kind: 'text', say: function () { return { ta: 'புது ஆள் பேரு என்ன? சொல்லுங்க, இல்லைன்னா எழுதுங்க.', en: 'What is the new person\'s name? Say it or type it.' }; },
            value: function () { return d.name || ''; }, set: function (v) { d.name = v; show('confirmName'); } },
          confirmName: { kind: 'yesno', say: function () { return { ta: 'பேரு: ' + d.name + '. சரியா?', en: 'Name: ' + d.name + '. Correct?' }; },
            yes: function () {
              var n = Core.normName(d.name);
              var same = ctx.customers.filter(function (c) { var m = Core.normName(c.name); return m === n || (n.length >= 4 && Core.levenshtein(m, n) <= 1); });
              if (same.length) { d._same = same[0]; show('same'); } else show(afterName());
            },
            no: function () { show('name'); },
            other: function (text) { var v = V.cleanName(text); if (v && V.classifyReply(text) === 'other') { d.name = v; render(); talk(); return true; } return false; } },
          same: { kind: 'yesno',
            say: function () { return { ta: d._same.name + ', ஊர் ' + d._same.place + ' ஏற்கனவே இருக்காங்க. இவங்களா?', en: d._same.name + ' from ' + d._same.place + ' already exists. Is it the same person?' }; },
            yesLabel: ['SAME PERSON', 'ஆமா, இவங்கதான்'], noLabel: ['NO, NEW PERSON', 'இல்லை, புது ஆள்'],
            yes: function () { finishNew(d._same.id); }, no: function () { show(afterName()); } },
          place: { kind: 'text', say: function () { return { ta: d.name + ' எந்த ஊர்?', en: 'Which village?' }; },
            value: function () { return d.place || ''; }, set: function (v) { d.place = v; show('confirmPlace'); } },
          confirmPlace: { kind: 'yesno', say: function () { return { ta: 'ஊர்: ' + d.place + '. சரியா?', en: 'Village: ' + d.place + '. Correct?' }; },
            yes: function () { show('opening'); }, no: function () { show('place'); } },
          opening: { kind: 'number', unit: 'rs', allowZero: true, zeroLabel: ['NO OLD BALANCE', 'பழைய பாக்கி இல்லை'],
            say: function () { return { ta: d.name + '-க்கு பழைய பாக்கி ஏதாவது இருக்கா? எவ்வளவு? இல்லைன்னா "இல்லை" சொல்லுங்க.', en: 'Any old balance from the notebook? How much? Say "no" if none.' }; },
            value: function () { return d.opening ? String(d.opening) : ''; }, set: function (v) { d.opening = v; show('summary'); } },
          summary: { kind: 'summary', yesLabel: ['YES, ADD', 'ஆமா, சேர்'], noLabel: ['NO, CHANGE', 'இல்லை, மாத்து'],
            rows: function () { return [{ label: bi('Name', 'பேரு'), value: d.name, edit: 'name' }, { label: bi('Village', 'ஊர்'), value: d.place, edit: 'place' },
              { label: bi('Old balance', 'பழைய பாக்கி'), value: money(Math.round((d.opening || 0) * 100)), edit: 'opening', strong: true }]; },
            say: function () { return { ta: 'புது ஆள்: ' + d.name + ', ஊர் ' + d.place + ', பழைய பாக்கி ' + rs(Math.round((d.opening || 0) * 100)) + '. சேர்க்கட்டுமா?', en: 'Add this person?' }; },
            other: function (text) { var f = V.matchField(text); if (f === 'name') { show('name'); return true; } if (f === 'money') { show('opening'); return true; } if (/ஊர்|village/.test(text)) { show('place'); return true; } return false; },
            yes: function () {
              GFB.Customers.create(d.name, d.place, Math.round((d.opening || 0) * 100)).then(function (c) {
                return afterSave({ done: true }, function () { finishNew(c.id); });
              }).catch(UI.errorToast);
            },
            no: function () { show('whatChange'); } },
          whatChange: changeMenu([['name', 'பேரு', 'NAME', ['பேர்', 'பெயர்', 'name']], ['place', 'ஊர்', 'VILLAGE', ['ஊர்', 'village', 'place']], ['opening', 'பாக்கி', 'OLD BALANCE', ['பாக்கி', 'பணம்', 'balance']]]),
          done: { kind: 'end', noBack: true, listen: false,
            say: function () { return { ta: cname() + ' சேர்த்தாச்சு.', en: cname() + ' added.' }; },
            bottom: function () {
              return endButtons([['🛒 ', bi('GUAVA SOLD TO THEM', 'இவருக்கு கொய்யா கொடுத்தேன்'), 'btn-primary', 'w-sell-new', function () { GFB.go('do/sale', { c: d.customerId }, { replace: true }); }],
                ['💰 ', bi('MONEY FROM THEM', 'இவர் பணம் கொடுத்தார்'), 'btn-green', 'w-pay-new', function () { GFB.go('do/pay', { c: d.customerId }, { replace: true }); }]]);
            } }
        }
      };
    }
    /** After the name: skip what the chat helper already filled in (village, old balance). */
    function afterName() { return d.place ? (d.opening !== undefined && d.opening !== null ? 'summary' : 'opening') : 'place'; }
    function finishNew(id) {
      d.customerId = id;
      if (params.ret && FLOWS[params.ret]) {
        if (voiceOn) AI.speak(cname() + ' சரி.');
        GFB.go('do/' + params.ret, { c: id }, { replace: true });
        return;
      }
      show('done');
    }

    // ---------------------------------------------------------- 3. CORRECT A MISTAKE
    function fieldTa(f) { return f === 'red' ? 'சிவப்பு' : f === 'white' ? 'வெள்ளை' : 'பணம்'; }
    function fixOld() {
      var e = d.entry, f = d.field;
      if (f === 'money') return e.kind === 'payment' ? e.amount : e.paid;
      return gramsOf(e, f);
    }
    function fixAfter() {
      var e = d.entry, f = d.field, bal = L().balance;
      if (d.cancelIt) return e.kind === 'payment' ? bal + e.amount : bal - (e.total - e.paid);
      if (f === 'money') return bal + fixOld() - Math.round(d.newValue * 100);
      var it = itemOf(e, f), price = it ? it.pricePaise : Core.priceAt(ctx.priceHistory, f, e.sale.date);
      return bal - Core.itemTotal(fixOld(), price) + Core.itemTotal(Math.round(d.newValue * 1000), price);
    }
    function fixOldSay() { return d.field === 'money' ? rs(fixOld()) : (fixOld() ? kgSay(fixOld()) : 'இல்லை'); }
    function fixNewSay() { return d.field === 'money' ? rs(Math.round(d.newValue * 100)) : (d.newValue ? kgSay(Math.round(d.newValue * 1000)) : 'இல்லை'); }
    /** Work out what he wants changed from one free sentence, and jump to the first missing step. */
    function analyzeFix(text) {
      var r = V.searchCustomers(text, ctx.customers), ids = r.exact.length ? r.exact : r.close;
      var local = { date: V.parseDate(text, today()), field: V.matchField(text), nums: V.numbers(text) };
      if (local.field === 'date' || local.field === 'name') local.field = null;
      // a number that is part of the date ("நவம்பர் 4") is not the new value
      var dayNums = {}; if (local.date) dayNums[parseInt(local.date.slice(8), 10)] = 1;
      var vals = local.nums.filter(function (n) { return !dayNums[n]; });
      function apply(a) {
        if (ids.length === 1) d.customerId = ids[0];
        else if (a.customerId) d.customerId = a.customerId;
        d.fDate = local.date || a.date || null;
        d.field = local.field || a.field || null;
        var nv = a.newValue !== undefined ? a.newValue : (vals.length ? vals[vals.length - 1] : undefined);
        d.newValue = nv !== undefined ? nv : null;
        if (!d.customerId) {
          d._ids = ids.length > 1 ? ids : (a.candidates || null);
          if (!d._ids && (a.heard || ids.length === 0)) { setNote('யாருடைய கணக்குன்னு புரியலை.'); }
          show('customer'); return true;
        }
        return routeFix();
      }
      if (ids.length === 1 && local.field && local.date && vals.length) return apply({});
      return aiAsk('fix', text).then(apply, function () { return apply({}); });
    }
    function routeFix() {
      var list = active(L());
      if (d.fDate) list = list.filter(function (e) { return entryDate(e) === d.fDate; });
      if (d.field) list = list.filter(function (e) { return d.field === 'money' ? (e.kind === 'payment' || e.paid > 0) : e.kind === 'sale'; });
      if (list.length === 1) { d.entry = list[0]; return afterEntry(); }
      if (d.fDate && !list.length) setNote(dateTa(d.fDate) + ' ' + cname() + '-க்கு அப்படி பதிவு இல்லை.');
      d._list = list.length ? list : null;
      show('pickEntry');
      return true;
    }
    function afterEntry() {
      var e = d.entry;
      if (e.kind === 'payment' && d.field && d.field !== 'money') d.field = 'money';
      if (d.field === 'money' && e.kind === 'sale' && !e.paid) d.field = null;
      if (!d.field) { show('pickField'); return true; }
      if (d.newValue === null || d.newValue === undefined) { show('newValue'); return true; }
      show('fixSummary'); return true;
    }
    function fixFlow() {
      return {
        title: ['CORRECT A MISTAKE', 'தவறு திருத்து'], icon: '✏', order: ['tell', 'pickEntry', 'pickField', 'newValue', 'fixSummary', 'done'],
        start: function () { return params.t ? 'tell' : d.customerId ? 'pickEntry' : 'customer'; },
        steps: mergeAll([
          (function () {
            var cs = customerSteps('யாருடைய கணக்கில் தவறு? பேரை தொடுங்க.', 'Whose account has the mistake? Tap the name.', function () { d.fDate = null; d.field = null; d.newValue = null; routeFix(); });
            cs.customer.bottom = function () {
              return h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'w-say-fix', onclick: act(function () { show('tell'); }) },
                '🗣 ', bi('Or say the whole mistake in one line', 'அல்லது தவறை ஒரே வரியில் சொல்லுங்க'));
            };
            return cs;
          })(),
          {
            tell: { kind: 'free', placeholder: 'எ.கா. ராமு நவம்பர் 4 பணம் 400',
              say: function () { return { ta: 'என்ன தவறு? சொல்லுங்க. உதாரணமா: "ராமு நவம்பர் 4 பணம் 500 இல்ல 400". இல்லைன்னா கீழே பேரை தொடுங்க.', en: 'What is wrong? Say it, e.g. "Ramu, 4 November, money 500 not 400". Or tap the name below.' }; },
              free: function (text) { return analyzeFix(text); },
              bottom: function () { return customerPicker({ allowNew: false, pick: function (id) { d.customerId = id; d.fDate = null; d.field = null; d.newValue = null; show('pickEntry'); } }); } },
            pickEntry: { kind: 'choices',
              say: function () { return { ta: cname() + '. எந்த நாள் பதிவை மாத்தணும்? தேதியை சொல்லுங்க, இல்லைன்னா தொடுங்க.', en: 'Which entry? Say the date, or tap it.' }; },
              options: function () {
                var list = (d._list || active(L()).slice().reverse()).slice(0, 14);
                if (!list.length) return [{ key: 'none', label: bi('Nothing written yet', 'இன்னும் எதுவும் இல்லை'), go: quit }];
                return list.map(function (e) {
                  return { key: e.id, label: [h('b', null, Core.formatDate(entryDate(e))), ' · ', entryTa(e)], go: function () { d.entry = e; d._list = null; afterEntry(); } };
                });
              },
              byDate: function (x) {
                var list = active(L()).filter(function (e) { return entryDate(e) === x; });
                if (list.length === 1) { d.entry = list[0]; afterEntry(); return true; }
                if (list.length > 1) { d._list = list; render(); say('அந்த நாளில் ' + list.length + ' பதிவு இருக்கு. எதை? தொடுங்க.'); return true; }
                notUnderstood(dateTa(x) + ' எதுவும் இல்லை.'); return true;
              } },
            pickField: { kind: 'choices',
              say: function () { return { ta: Core.formatDate(entryDate(d.entry)) + ': ' + entryTa(d.entry) + '. எதை மாத்தணும்? சிவப்பா, வெள்ளையா, பணமா?', en: 'What should change: red, white or money?' }; },
              options: function () {
                var e = d.entry, o = [];
                if (e.kind === 'sale') {
                  o.push({ key: 'red', label: [h('span', { class: 'dot red' }), bi('RED KG', 'சிவப்பு கிலோ'), ' (' + (gramsOf(e, 'red') ? Core.formatKg(gramsOf(e, 'red')) + ' KG' : '—') + ')'], words: ['சிவப்பு', 'செவப்பு', 'red'], go: function () { d.field = 'red'; show('newValue'); } });
                  o.push({ key: 'white', label: [h('span', { class: 'dot white' }), bi('WHITE KG', 'வெள்ளை கிலோ'), ' (' + (gramsOf(e, 'white') ? Core.formatKg(gramsOf(e, 'white')) + ' KG' : '—') + ')'], words: ['வெள்ளை', 'white'], go: function () { d.field = 'white'; show('newValue'); } });
                  if (e.paid) o.push({ key: 'money', label: ['💰 ', bi('MONEY ' + money(e.paid), 'பணம் ' + money(e.paid))], words: ['பணம்', 'காசு', 'ரூபாய்', 'money'], go: function () { d.field = 'money'; show('newValue'); } });
                }
                // the common slip: money typed as KG, or KG typed as money
                if (e.kind === 'payment') o.push({ key: 'money', label: ['💰 ', bi('MONEY AMOUNT ' + money(e.amount), 'பணம் தொகை ' + money(e.amount))], words: ['பணம்', 'காசு', 'ரூபாய்', 'தொகை', 'money', 'amount'], go: function () { d.field = 'money'; show('newValue'); } });
                if (e.kind === 'sale' && e.items.length === 1) o.push({ key: 'toMoney', cls: 'swap', label: ['🔁 ', bi('I TYPED MONEY AS KG – it was ₹' + Core.formatKg(e.items[0].weightGrams), 'கிலோ இல்ல, அது பணம் (₹' + Core.formatKg(e.items[0].weightGrams) + ')')],
                  words: ['பணம் தான்', 'அது பணம்', 'கிலோ இல்ல'], go: function () { show('swapToMoney'); } });
                if (e.kind === 'payment') o.push({ key: 'toKg', cls: 'swap', label: ['🔁 ', bi('I TYPED KG AS MONEY – it was ' + (e.amount / 100) + ' KG', 'பணம் இல்ல, அது கிலோ (' + (e.amount / 100) + ' கிலோ)')],
                  words: ['கிலோ தான்', 'அது கிலோ', 'பணம் இல்ல'], go: function () { show('swapType'); } });
                o.push({ key: 'cancel', cls: 'danger', label: ['❌ ', bi('CANCEL THIS WHOLE ENTRY', 'இந்த பதிவை முழுசா ரத்து செய்')], words: ['ரத்து', 'நீக்கு', 'அழி', 'cancel', 'delete'], go: function () { d.cancelIt = true; show('cancelConfirm'); } });
                return o;
              } },
            newValue: { kind: 'number',
              dyn: function () { return { unit: d.field === 'money' ? 'rs' : 'kg', allowZero: d.field !== 'money' || d.entry.kind === 'sale' }; },
              say: function () {
                var now = fieldTa(d.field) + ' இப்போ ' + fixOldSay() + '. ';
                return { ta: now + (d.field === 'money' ? 'சரியான தொகை எவ்வளவு?' : 'சரியான கிலோ எவ்வளவு? இல்லைன்னா "இல்லை" சொல்லுங்க.'), en: 'What is the correct ' + (d.field === 'money' ? 'amount?' : 'KG?') };
              },
              value: function () { return d.newValue !== null && d.newValue !== undefined ? String(d.newValue) : ''; },
              set: function (v) { d.newValue = v; show('fixSummary'); } },
            fixSummary: { kind: 'summary', yesLabel: ['YES, CHANGE', 'ஆமா, மாத்து'], noLabel: ['NO', 'இல்லை'],
              rows: function () {
                var a = fixAfter();
                return [{ label: bi('Name', 'பேரு'), value: cname() }, { label: bi('Day', 'நாள்'), value: Core.formatDate(entryDate(d.entry)), edit: 'pickEntry' },
                  { label: bi('Part', 'எது'), value: fieldTa(d.field), edit: 'pickField' },
                  { label: bi('Now written', 'இப்போ இருப்பது'), value: d.field === 'money' ? money(fixOld()) : Core.formatKg(fixOld()) + ' KG', cls: 'old-val' },
                  { label: bi('Correct', 'சரியானது'), value: d.field === 'money' ? money(Math.round(d.newValue * 100)) : Core.formatKg(Math.round(d.newValue * 1000)) + ' KG', strong: true, edit: 'newValue', id: 'w-fix-new' },
                  { label: bi('Balance now', 'இப்போ பாக்கி'), value: money(L().balance) },
                  { big: true, label: bi('BALANCE AFTER', 'மாத்தின பிறகு பாக்கி'), value: money(Math.abs(a)), cls: a < 0 ? 'adv' : a === 0 ? 'zero' : 'owe', id: 'w-fix-after' }];
              },
              say: function () {
                return { ta: cname() + ', ' + dateTa(entryDate(d.entry)) + '. ' + fieldTa(d.field) + ' ' + fixOldSay() + '-லிருந்து ' + fixNewSay() + '-ஆ மாத்தணும். பாக்கி ' + rs(L().balance) + '-லிருந்து ' + rs(fixAfter()) + ' ஆகும். மாத்தட்டுமா?',
                  en: 'Change it? Balance becomes ' + money(fixAfter()) + '.' };
              },
              other: function (text) { var n = V.numbers(text); if (n.length) { d.newValue = n[n.length - 1]; render(); talk(); return true; } var f = V.matchField(text); if (f === 'red' || f === 'white' || f === 'money') { d.field = f; show('newValue'); return true; } return false; },
              yes: function () {
                var e = d.entry, p;
                if (d.field === 'money' && e.kind === 'payment') p = GFB.Edit.updatePayment(e.payment.id, Math.round(d.newValue * 100));
                else if (d.field === 'money') p = GFB.Edit.updateSale(e.sale.id, { paid: Math.round(d.newValue * 100) });
                else { var ch = {}; ch[d.field] = Math.round(d.newValue * 1000); p = GFB.Edit.updateSale(e.sale.id, ch); }
                p.then(function () { return afterSave({ done: true }, function () { show('done'); }); }).catch(UI.errorToast);
              },
              no: function () { show('pickField'); } },
            swapToMoney: { kind: 'summary', yesLabel: ['YES, MAKE IT MONEY', 'ஆமா, பணமா மாத்து'], noLabel: ['NO', 'வேண்டாம்'],
              rows: function () {
                var it = d.entry.items[0], amt = Math.round(it.weightGrams / 10);       // "500 kg" -> ₹500
                var after = L().balance - (d.entry.total - d.entry.paid) - amt;
                return [{ label: bi('Now written', 'இப்போ இருப்பது'), value: (it.type === 'red' ? 'சிவப்பு ' : 'வெள்ளை ') + Core.formatKg(it.weightGrams) + ' கிலோ = ' + money(it.totalPaise), cls: 'old-val' },
                  { label: bi('Will be', 'இப்படி மாறும்'), value: 'பணம் வாங்கியது ' + money(amt), strong: true },
                  { big: true, label: after < 0 ? bi('ADVANCE AFTER', 'மாத்தின பிறகு முன்பணம்') : bi('BALANCE AFTER', 'மாத்தின பிறகு பாக்கி'), value: money(Math.abs(after)), cls: after < 0 ? 'adv' : after === 0 ? 'zero' : 'owe' }];
              },
              say: function () { var it = d.entry.items[0]; return { ta: Core.formatKg(it.weightGrams) + ' கிலோ கொய்யாவை நீக்கி, ' + Core.formatKg(it.weightGrams) + ' ரூபாய் பணம் வாங்கினதா போடவா?', en: 'Change it to money received?' }; },
              yes: function () {
                var e = d.entry, amt = Math.round(e.items[0].weightGrams / 10);
                GFB.Edit.cancelEntry('sale', e.id).then(function () {
                  return GFB.Flow.saveEntry({ customerId: d.customerId, date: e.sale.date, lines: [], receivedPaise: amt + (e.paid || 0), via: 'fix' });
                }).then(function () { return afterSave({ done: true }, function () { show('done'); }); }).catch(UI.errorToast);
              },
              no: function () { show('pickField'); } },
            swapType: { kind: 'choices',
              say: function () { return { ta: (d.entry.amount / 100) + ' கிலோ. சிவப்பு கொய்யாவா, வெள்ளை கொய்யாவா?', en: 'Red guava or white guava?' }; },
              options: function () {
                return [{ key: 'red', label: [h('span', { class: 'dot red' }), bi('RED GUAVA', 'சிவப்பு கொய்யா')], words: ['சிவப்பு', 'செவப்பு', 'red'], go: function () { d.swapType = 'red'; show('swapToKg'); } },
                  { key: 'white', label: [h('span', { class: 'dot white' }), bi('WHITE GUAVA', 'வெள்ளை கொய்யா')], words: ['வெள்ளை', 'white'], go: function () { d.swapType = 'white'; show('swapToKg'); } }];
              } },
            swapToKg: { kind: 'summary', yesLabel: ['YES, MAKE IT KG', 'ஆமா, கிலோவா மாத்து'], noLabel: ['NO', 'வேண்டாம்'],
              rows: function () {
                var e = d.entry, g = e.amount * 10, price = Core.priceAt(ctx.priceHistory, d.swapType, e.payment.date), tot = Core.itemTotal(g, price);
                var after = L().balance + e.amount + tot;
                return [{ label: bi('Now written', 'இப்போ இருப்பது'), value: 'பணம் ' + money(e.amount), cls: 'old-val' },
                  { label: bi('Will be', 'இப்படி மாறும்'), value: (d.swapType === 'red' ? 'சிவப்பு ' : 'வெள்ளை ') + Core.formatKg(g) + ' கிலோ × ' + money(price) + ' = ' + money(tot), strong: true },
                  { big: true, label: after < 0 ? bi('ADVANCE AFTER', 'மாத்தின பிறகு முன்பணம்') : bi('BALANCE AFTER', 'மாத்தின பிறகு பாக்கி'), value: money(Math.abs(after)), cls: after < 0 ? 'adv' : after === 0 ? 'zero' : 'owe' }];
              },
              say: function () { var e = d.entry; return { ta: (e.amount / 100) + ' ரூபாய் பணத்தை நீக்கி, ' + (d.swapType === 'red' ? 'சிவப்பு ' : 'வெள்ளை ') + (e.amount / 100) + ' கிலோ கொய்யா கொடுத்ததா போடவா?', en: 'Change it to guava KG?' }; },
              yes: function () {
                var e = d.entry, g = e.amount * 10, price = Core.priceAt(ctx.priceHistory, d.swapType, e.payment.date);
                GFB.Edit.cancelEntry('payment', e.id).then(function () {
                  return GFB.Flow.saveEntry({ customerId: d.customerId, date: e.payment.date, lines: [{ type: d.swapType, weightGrams: g, pricePaise: price }], receivedPaise: 0, via: 'fix' });
                }).then(function () { return afterSave({ done: true }, function () { show('done'); }); }).catch(UI.errorToast);
              },
              no: function () { show('pickField'); } },
            cancelConfirm: { kind: 'yesno', yesLabel: ['YES, CANCEL IT', 'ஆமா, ரத்து செய்'], noLabel: ['NO', 'வேண்டாம்'],
              say: function () { return { ta: Core.formatDate(entryDate(d.entry)) + ': ' + entryTa(d.entry) + '. இந்த பதிவை ரத்து செய்யவா? பாக்கி ' + rs(fixAfter()) + ' ஆகும்.', en: 'Cancel this whole entry?' }; },
              yes: function () { GFB.Edit.cancelEntry(d.entry.kind, d.entry.id).then(function () { return afterSave({ done: true }, function () { show('done'); }); }).catch(UI.errorToast); },
              no: function () { d.cancelIt = false; show('pickField'); } },
            done: { kind: 'end', noBack: true, listen: false,
              say: function () { var l = L(); return { ta: 'மாத்தியாச்சு. ' + l.customer.name + ' பாக்கி ' + rs(l.balance) + '.', en: 'Changed.' }; },
              bottom: function () { return endButtons([['✏ ', bi('ANOTHER CORRECTION', 'வேற திருத்தம்'), 'btn-primary', 'w-fix-again', function () { GFB.go('do/fix', null, { replace: true }); }]]); } }
          }
        ])
      };
    }

    // ---------------------------------------------------------- 4. ASK A QUESTION
    var CHANGE_WORDS = /மாத்த|மாற்ற|திருத்த|சரி\s*பண்ண|சரிபண்ண|தப்பா|தவறா|தப்பு|wrong|change/;
    function analyzeAsk(text) {
      var t = String(text), r = V.searchCustomers(t, ctx.customers), ids = r.exact.length ? r.exact : r.close;
      var date = V.parseDate(t, today());
      if (CHANGE_WORDS.test(t)) { d._askText = t; d._answer = null; show('offerFix'); return true; }
      function answer(slots) { d._answer = V.answer(slots, ctx).say; show('answer'); return true; }
      if (/யார்.*பாக்கி|யாருக்கெல்லாம்|யார் யார்|who owes/.test(t) && !ids.length) { d._answer = pendingSay(); show('answer'); return true; }
      if (ids.length === 1) {
        d.customerId = ids[0];
        if (/பாக்கி|balance|owe/.test(t)) return answer({ customerId: ids[0], infoType: 'balance' });
        if (date) return answer({ customerId: ids[0], infoType: 'day_entries', date: date });
        return answer({ customerId: ids[0], infoType: 'last_entry' });
      }
      if (!ids.length && /மொத்தம்|எல்லாம்|எவ்வளவு வித்த|விற்பனை|total/.test(t)) return answer({ infoType: 'day_summary', date: date || today() });
      return aiAsk('ask', t).then(function (a) {
        if (a.question === 'change_request') { d._askText = t; show('offerFix'); return true; }
        var cid = a.customerId || (ids.length === 1 ? ids[0] : null);
        if (a.question === 'day_summary') return answer({ infoType: 'day_summary', date: a.date || date || today() });
        if (!cid) { d._answer = { ta: 'யாரைப் பத்தி கேட்கறீங்கன்னு புரியலை. பேரோட மீண்டும் கேளுங்க.', en: 'Whom do you mean? Ask again with the name.' }; show('answer'); return true; }
        d.customerId = cid;
        return answer({ customerId: cid, infoType: a.question === 'day_entries' || (a.date && a.question !== 'balance') ? 'day_entries' : a.question === 'last_entry' ? 'last_entry' : 'balance', date: a.date || date });
      }, function () { return false; });
    }
    function pendingSay() {
      var list = Object.keys(ctx.ledger.byCustomer).map(function (k) { return ctx.ledger.byCustomer[k]; }).filter(function (l) { return l.balance > 0; })
        .sort(function (a, b) { return b.balance - a.balance; });
      if (!list.length) return { ta: 'யாருக்கும் பாக்கி இல்லை.', en: 'Nobody owes money.' };
      var top = list.slice(0, 5).map(function (l) { return l.customer.name + ' ' + rs(l.balance); });
      return { ta: list.length + ' பேர் பாக்கி வைச்சிருக்காங்க. ' + top.join('. ') + '. மொத்த பாக்கி ' + rs(ctx.ledger.totals.outstanding) + '.', en: list.length + ' people owe money. Total ' + money(ctx.ledger.totals.outstanding) + '.' };
    }
    function askFlow() {
      return {
        title: ['ASK', 'கேள்வி கேள்'], icon: '❓',
        start: function () { return 'question'; },
        steps: {
          question: { kind: 'free', placeholder: 'எ.கா. குமாருக்கு பாக்கி எவ்வளவு?',
            say: function () { return { ta: 'என்ன கேட்கணும்? சொல்லுங்க. உதாரணமா: "குமாருக்கு பாக்கி எவ்வளவு?", "இன்னிக்கு மொத்தம் எவ்வளவு?"', en: 'What do you want to know? e.g. "How much does Kumar owe?"' }; },
            free: function (text) { return analyzeAsk(text); },
            bottom: function () {
              return h('div', { class: 'list' },
                h('button', { type: 'button', class: 'choice-btn', id: 'w-q-pending', onclick: act(function () { d._answer = pendingSay(); show('answer'); }) }, h('span', { class: 'ch-label' }, '💰 ', bi('WHO OWES MONEY?', 'யார் யார் பாக்கி?'))),
                h('button', { type: 'button', class: 'choice-btn', id: 'w-q-today', onclick: act(function () { d._answer = V.answer({ infoType: 'day_summary', date: today() }, ctx).say; show('answer'); }) }, h('span', { class: 'ch-label' }, '📒 ', bi("TODAY'S TOTAL", 'இன்னிக்கு மொத்தம்'))),
                h('button', { type: 'button', class: 'choice-btn', id: 'w-q-fix', onclick: act(function () { GFB.go('do/fix', null, { replace: true }); }) }, h('span', { class: 'ch-label' }, '✏ ', bi('CORRECT A MISTAKE', 'தவறு திருத்து'))));
            } },
          answer: { kind: 'yesno', noBack: false,
            say: function () { return { ta: d._answer.ta + ' வேற ஏதாவது கேட்கணுமா?', en: (d._answer.en || '') + ' Anything else?' }; },
            top: function () { return h('div', { class: 'answer-box', id: 'w-answer' }, d._answer.ta); },
            yesLabel: ['ASK MORE', 'வேற கேள்வி'], noLabel: ['DONE', 'போதும்'],
            yes: function () { show('question'); }, no: function () { GFB.go('home'); },
            other: function (text) { return analyzeAsk(text); } },
          offerFix: { kind: 'yesno',
            say: function () { return { ta: 'நீங்க ஒரு தவறை திருத்தணும்னு சொல்றீங்க. இப்போ திருத்தவா?', en: 'You want to correct something. Do it now?' }; },
            yesLabel: ['YES, CORRECT', 'ஆமா, திருத்து'], noLabel: ['NO', 'வேண்டாம்'],
            yes: function () { GFB.go('do/fix', { t: d._askText }, { replace: true }); }, no: function () { show('question'); } }
        }
      };
    }

    // ---------------------------------------------------------- start
    return Promise.all([loadCtx(), AI.earsMode(), AI.getVoiceOn()]).then(function (r) {
      ears = r[1]; voiceOn = r[2] !== false;
      FLOWS = { sale: saleFlow(), pay: payFlow(), new: newFlow(), fix: fixFlow(), ask: askFlow() };
      if (!FLOWS[flowName]) flowName = 'sale';
      if (params.c && ctx.ledger.byCustomer[params.c]) d.customerId = params.c;
      if (params.d && Core.isDateStr(params.d) && params.d <= today()) d.date = params.d;
      if (params.n) d.name = String(params.n).slice(0, 60);
      if (params.p) d.place = String(params.p).slice(0, 60);
      if (params.o !== undefined && isFinite(+params.o) && +params.o >= 0) d.opening = +params.o;
      d.red = null; d.white = null;
      // filled in by the chat helper ("rani 10 kg red yesterday"): he still checks everything and says yes
      if (params.r !== undefined || params.w !== undefined) {
        var pr = +params.r || 0, pw = +params.w || 0;
        if (pr >= 0 && pw >= 0 && pr <= V.MAX_KG && pw <= V.MAX_KG && (pr || pw)) { d._pre = { red: pr || null, white: pw || null }; d.red = d._pre.red; d.white = d._pre.white; }
      }
      if (params.a !== undefined && +params.a > 0 && +params.a <= 1000000) d._preAmt = +params.a;
      GFB.guard = { dirty: function () { return !saved && !!(d.red || d.white || d.amount || d.name || d.newValue); },
        message: bi('This is not saved yet.', 'இது இன்னும் சேமிக்கப்படவில்லை.') };
      show(FLOWS[flowName].start());
      if (flowName === 'fix' && params.t) setTimeout(function () { showHeard(params.t); analyzeFix(params.t); }, 50);
    });
  }

  GFB.Wizard = { view: view, hear: hear };
})();
