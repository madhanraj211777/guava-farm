/* GUAVA FARM - chat.js
 * "உதவி & கேள்வி" - a chat helper, like ChatGPT, that knows this app and his records.
 * He can type or speak (Tamil, English or both mixed).
 *  - Questions about the records ("ராணி பாக்கி எவ்வளவு?", "இன்னிக்கு மொத்தம்", "யார் யார் பாக்கி?",
 *    "kavi details") are answered from the phone's own records - numbers are never made up.
 *  - "How do I ...?" is answered from the app guide (help.js), with buttons to do it now / watch the guide.
 *  - Anything else goes to Gemini together with the app guide and a short summary of the records.
 * The chat never saves or changes anything; it sends him to the right screen instead.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core;
  var money = Core.formatMoney;

  var CHANGE_WORDS = /மாத்த|மாற்ற|திருத்த|சரி\s*பண்ண|சரிபண்ண|தப்பா|தவறா|தப்பு|wrong|change|correct|edit|fix|mistake/i;
  var HOWTO_WORDS = /எப்படி|எங்கே|எங்க|how|where|what to do|என்ன செய்ய|சொல்லிக்கொடு|சொல்லி தா|help|உதவி/i;
  var BAL_WORDS = /பாக்கி|balance|owe|due|கடன்|கொடுக்கணும்|எவ்வளவு/i;
  var DETAIL_WORDS = /விவரம்|detail|history|கணக்கு|எல்லாம்|என்ன வாங்கின|எப்போ|when|last|கடைசி/i;
  var TOTAL_WORDS = /மொத்தம்|total|எவ்வளவு வித்த|விற்பனை|sales|வந்த பணம்|collection|எத்தனை கிலோ/i;
  var WHO_OWES = /யார்.*பாக்கி|யாருக்கெல்லாம்|யார் யார்|who owes|who all|pending|பாக்கி வைச்சிருக்க|பாக்கி உள்ளவங்க/i;

  var SYSTEM = 'You are the friendly helper inside "Guava Farm" (என் கொய்யா தோட்டம்), an Android app a Tamil guava farmer near Cuddalore uses to write guava sales and money received. ' +
    'He cannot read much: answer in very simple spoken Tamil, 1-4 short sentences, no English unless he wrote only English. Use the app guide below to explain how to do things (which button to tap). ' +
    'For numbers about customers use ONLY the records given; never invent numbers. If the answer is not in the records, say you do not know. You can not change data: tell him which screen to use. ' +
    'Set "go" to the screen that helps: home, do/new, do/sale, do/pay, do/fix, chat, customers, rates, settings, help, or customer/<id> for one person, or "" for none. ' +
    'If he asks to WRITE something (add a new person, guava given with kg, money received, a correction), set "action" (new_person / sale / payment / fix) and the facts he said ' +
    '(customer_id only from the list, person_name, village, date YYYY-MM-DD, red_kg, white_kg, amount in rupees, old_balance). Never invent facts. The app will show it to him to check before saving.';
  var SCHEMA = { type: 'OBJECT', properties: {
    answer_ta: { type: 'STRING' }, answer_en: { type: 'STRING' }, go: { type: 'STRING' },
    action: { type: 'STRING', enum: ['none', 'new_person', 'sale', 'payment', 'fix'] },
    customer_id: { type: 'STRING', nullable: true }, person_name: { type: 'STRING', nullable: true }, village: { type: 'STRING', nullable: true },
    date: { type: 'STRING', nullable: true }, red_kg: { type: 'NUMBER', nullable: true }, white_kg: { type: 'NUMBER', nullable: true },
    amount: { type: 'NUMBER', nullable: true }, old_balance: { type: 'NUMBER', nullable: true } }, required: ['answer_ta'] };
  var TODAY_LOG = /இன்றைய பதிவு|இன்னிக்கு யார்|இன்று யார்|யார் யார் வாங்கின|யாரெல்லாம் வாங்கின|today.*(log|entries|list|who)|who (bought|came) today|transaction/i;
  var NEW_WORDS = /(புது|புதிய|new)\s*(ஆள்|ஆளு|ஆளை|நபர்|person|customer|கஸ்டமர்|contact)|add\s+(a\s+)?(new\s+)?(person|customer)|சேர்த்துக்கோ|சேர்க்கணும்/i;

  function view(root) {
    var V = GFB.VoiceCore, AI = GFB.AI, Help = GFB.Help;
    var ctx = null, ears = 'none', voiceOn = true, gone = false, listening = false, stopHear = function () {}, busy = false;
    var box = h('div', { class: 'screen chat-screen' });
    root.appendChild(box);
    var log = h('div', { class: 'chat-log', id: 'chat-log', 'aria-live': 'polite' });
    var input = h('input', { type: 'text', class: 'txt chat-input', id: 'chat-input', autocomplete: 'off', placeholder: GFB.plain('Type here…', 'இங்கே எழுதுங்க…') });
    var mic = h('button', { type: 'button', class: 'chat-mic', id: 'chat-mic', 'aria-label': 'Speak' }, '🎤');
    var send = h('button', { type: 'button', class: 'chat-send', id: 'chat-send', 'aria-label': 'Send' }, '➤');
    var heard = h('div', { class: 'chat-heard', id: 'chat-heard' });
    var vt = h('button', { type: 'button', class: 'voice-toggle', id: 'chat-voice' });

    box.appendChild(h('div', { class: 'wiz-top' }, h('div', { class: 'wiz-flow' }, h('span', { class: 'wf-icon' }, '💬'), bi('HELP & ASK', 'உதவி & கேள்வி')), vt));
    box.appendChild(log);
    var sugBox = h('div', { class: 'chat-suggest', id: 'chat-suggest' });
    box.appendChild(sugBox);
    function paintSuggest() {
      GFB.clear(sugBox);
      var todays = ctx ? allL().filter(function (L) { return L.entries.some(function (e) { return !e.void && (e.kind === 'sale' ? e.sale.date : e.payment.date) === ctx.today; }); }) : [];
      var list = [['📒', 'இன்றைய பதிவு', "Today's log"]].concat(todays.slice(0, 6).map(function (L) { return ['👤', L.customer.name + ' விவரம்', L.customer.name]; })).concat(BASE_SUG);
      list.forEach(function (s) { sugBox.appendChild(h('button', { type: 'button', class: 'sug', onclick: function () { ask(s[1]); } }, s[0] + ' ' + s[1])); });
    }
    var BASE_SUG = [
      ['💰', 'யார் யார் பாக்கி?', 'Who owes money?'], ['📒', 'இன்னிக்கு மொத்தம் எவ்வளவு?', "Today's total?"],
      ['🛒', 'கொய்யா எப்படி போடுவது?', 'How to write a sale?'], ['💵', 'பணம் எப்படி போடுவது?', 'How to write money?'],
      ['✏', 'தவறு எப்படி திருத்துவது?', 'How to correct?'], ['📅', 'பழைய தேதிக்கு எப்படி போடுவது?', 'Old date?'],
      ['➕', 'புது ஆள் எப்படி சேர்ப்பது?', 'Add a person?'], ['☁', 'காப்பு எப்படி?', 'Backup?']
    ];
    box.appendChild(h('div', { class: 'chat-bar' }, mic, input, send));
    box.appendChild(heard);

    function paintVt() {
      GFB.clear(vt);
      vt.className = 'voice-toggle' + (voiceOn ? ' on' : '');
      vt.appendChild(h('span', { class: 'vt-knob' }, voiceOn ? '🔊' : '🔇'));
      vt.appendChild(voiceOn ? bi('AI VOICE ON', 'AI குரல் ON') : bi('AI VOICE OFF', 'AI குரல் OFF'));
    }
    vt.addEventListener('click', function () { voiceOn = !voiceOn; AI.setVoiceOn(voiceOn); if (!voiceOn) AI.stopSpeaking(); paintVt(); });

    function scroll() { setTimeout(function () { log.lastChild && log.lastChild.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, 30); }
    function me(text) { log.appendChild(h('div', { class: 'msg me' }, h('div', { class: 'bubble' }, text))); scroll(); }
    function typing() { var t = h('div', { class: 'msg bot typing-msg' }, h('div', { class: 'bot-av' }, h('img', { src: 'assets/img/guava-white.svg', alt: '' })), h('div', { class: 'bubble' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')))); log.appendChild(t); scroll(); return t; }
    /** a: {ta, en, buttons:[[icon, en, ta, route]]} */
    function bot(a, wait) {
      if (wait && wait.parentNode) wait.parentNode.removeChild(wait);
      var msg = h('div', { class: 'msg bot' },
        h('div', { class: 'bot-av' }, h('img', { src: 'assets/img/guava-white.svg', alt: '' })),
        h('div', { class: 'bubble' },
          h('div', { class: 'b-ta', lang: 'ta' }, a.ta),
          a.en ? h('div', { class: 'b-en' }, a.en) : null,
          a.buttons && a.buttons.length ? h('div', { class: 'b-acts' }, a.buttons.map(function (b) {
            return h('button', { type: 'button', class: 'b-act', 'data-go': b[3], onclick: function () { GFB.go(b[3]); } }, b[0] + ' ', bi(b[1], b[2]));
          })) : null,
          h('button', { type: 'button', class: 'b-say', 'aria-label': 'Read aloud', onclick: function () { AI.speak(a.ta); } }, '🔊')));
      log.appendChild(msg); scroll();
      if (voiceOn) AI.speak(a.ta.replace(/\n/g, ' '));
    }

    // ------------------------------------------------------------ answers from the records
    function rs(p) { return V.rupeesSpeech(p) + ' ரூபாய்'; }
    function allL() { return Object.keys(ctx.ledger.byCustomer).map(function (k) { return ctx.ledger.byCustomer[k]; }); }
    function personAnswer(L, text) {
      var c = L.customer, act = L.entries.filter(function (e) { return !e.void; });
      var date = V.parseDate(text, ctx.today);
      var btns = [['📒', 'OPEN ACCOUNT', 'கணக்கு பார்', 'customer/' + c.id], ['🛒', 'GUAVA SOLD', 'கொய்யா போடு', 'do/sale?c=' + c.id], ['💰', 'MONEY', 'பணம் போடு', 'do/pay?c=' + c.id]];
      if (date) { var a1 = V.answer({ customerId: c.id, infoType: 'day_entries', date: date }, ctx).say; return { ta: a1.ta, en: a1.en, buttons: btns }; }
      var bal = L.balance < 0 ? c.name + ' முன்பணம் ' + rs(-L.balance) + '.' : c.name + ' (' + c.place + ') பாக்கி ' + rs(L.balance) + '.';
      if (BAL_WORDS.test(text) && !DETAIL_WORDS.test(text)) return { ta: bal, en: c.name + ': balance ' + money(L.balance), buttons: btns };
      var lastSale = act.filter(function (e) { return e.kind === 'sale'; }).pop();
      var lastPay = act.filter(function (e) { return e.kind === 'payment' || e.paid > 0; }).pop();
      var parts = [bal];
      if (lastSale) {
        var kg = lastSale.items.map(function (it) { return (it.type === 'red' ? 'சிவப்பு ' : 'வெள்ளை ') + Core.formatKg(it.weightGrams) + ' கிலோ'; }).join(', ');
        parts.push('கடைசியா கொய்யா ' + V.dateSpeech(lastSale.sale.date, ctx.today) + ' (' + Core.formatDate(lastSale.sale.date) + '): ' + kg + ', ' + rs(lastSale.total) + '.');
      } else parts.push('இன்னும் கொய்யா எதுவும் போடலை.');
      if (lastPay) parts.push('கடைசியா பணம் ' + V.dateSpeech(lastPay.kind === 'sale' ? lastPay.sale.date : lastPay.payment.date, ctx.today) + ': ' + rs(lastPay.kind === 'sale' ? lastPay.paid : lastPay.amount) + '.');
      var month = ctx.today.slice(0, 7), mg = 0, mt = 0;
      act.forEach(function (e) { if (e.kind === 'sale' && e.sale.date.slice(0, 7) === month) { mt += e.total; e.items.forEach(function (it) { mg += it.weightGrams; }); } });
      if (mt) parts.push('இந்த மாதம் மொத்தம் ' + Core.formatKg(mg) + ' கிலோ, ' + rs(mt) + '.');
      return { ta: parts.join('\n'), en: c.name + ' · ' + c.place + ' · balance ' + money(L.balance), buttons: btns };
    }
    function pendingAnswer() {
      var list = allL().filter(function (l) { return l.balance > 0; }).sort(function (a, b) { return b.balance - a.balance; });
      if (!list.length) return { ta: 'யாருக்கும் பாக்கி இல்லை. 👍', en: 'Nobody owes money.' };
      var lines = list.slice(0, 8).map(function (l, i) { return (i + 1) + '. ' + l.customer.name + ' – ' + money(l.balance); });
      return { ta: list.length + ' பேர் பாக்கி வைச்சிருக்காங்க. மொத்தம் ' + money(ctx.ledger.totals.outstanding) + '.\n' + lines.join('\n'), en: list.length + ' people owe money.',
        buttons: [['👥', 'ACCOUNTS', 'கணக்கு பார்', 'customers']] };
    }
    function people(text) {
      var r = V.searchCustomers(text, ctx.customers);
      return r.exact.length ? r.exact : r.close;
    }

    function routeFor(kind, o) {
      var q = [];
      Object.keys(o).forEach(function (k) { if (o[k] !== null && o[k] !== undefined && o[k] !== '') q.push(k + '=' + encodeURIComponent(o[k])); });
      return 'do/' + kind + (q.length ? '?' + q.join('&') : '');
    }
    /** He asked the chat to WRITE something: show what was understood + one button that opens the check screen. */
    function actionAnswer(kind, o) {
      var c = o.c && ctx.ledger.byCustomer[o.c] && ctx.ledger.byCustomer[o.c].customer;
      var dayTa = o.d ? V.dateSpeech(o.d, ctx.today) : '';
      if (kind === 'sale') {
        var parts = []; if (o.r) parts.push('சிவப்பு ' + o.r + ' கிலோ'); if (o.w) parts.push('வெள்ளை ' + o.w + ' கிலோ');
        return { ta: c.name + ', ' + dayTa + ': ' + parts.join(', ') + '.\nகீழே தொட்டு சரி பாருங்க. "ஆமா" சொன்னா தான் சேமிக்கும்.', en: 'Check and save the sale.',
          buttons: [['✔', 'CHECK & SAVE', 'சரி பார்த்து போடு', routeFor('sale', o)]] };
      }
      if (kind === 'pay') return { ta: c.name + ', ' + dayTa + ': பணம் ' + o.a + ' ரூபாய்.\nகீழே தொட்டு சரி பாருங்க. "ஆமா" சொன்னா தான் சேமிக்கும்.', en: 'Check and save the money.',
        buttons: [['✔', 'CHECK & SAVE', 'சரி பார்த்து போடு', routeFor('pay', o)]] };
      if (kind === 'new') return { ta: 'புது ஆள்' + (o.n ? ': ' + o.n : '') + (o.p ? ', ஊர் ' + o.p : '') + '.\nகீழே தொட்டு சேருங்க.', en: 'Add the new person.',
        buttons: [['➕', 'ADD THIS PERSON', 'இவரை சேர்', routeFor('new', o)]] };
      return null;
    }
    function localAction(text, ids) {
      var date = V.parseDate(text, ctx.today) || ctx.today;
      if (NEW_WORDS.test(text) && !ids.length) {
        var name = V.cleanName(text.replace(NEW_WORDS, ' ').replace(/\b(add|new|person|customer|name|from|village)\b/gi, ' ').replace(/சேர்|சேர்க்க|சேர்த்து|ஒரு|போடு|பேரு/g, ' '));
        if (V.notAName(name)) name = '';
        var w = name.split(' ').filter(Boolean);
        return actionAnswer('new', { n: w[0] || '', p: w.slice(1).join(' ') });
      }
      if (ids.length !== 1 || CHANGE_WORDS.test(text) || HOWTO_WORDS.test(text)) return null;
      var kg = V.parseKg(text);
      var red = kg.red || 0, white = kg.white || 0;
      if (red > 0 || white > 0) return actionAnswer('sale', { c: ids[0], d: date, r: red || '', w: white || '' });
      var nums = V.numbers(text).filter(function (n) { var dd = date !== ctx.today ? parseInt(date.slice(8), 10) : -1; return n !== dd; });
      if (nums.length && /பணம்|காசு|ரூபாய்|ரூபா|கொடுத்|குடுத்|தந்த|paid|money|gave|cash|\brs\b/i.test(text) && !/பாக்கி|balance/i.test(text)) return actionAnswer('pay', { c: ids[0], d: date, a: nums[nums.length - 1] });
      return null;
    }
    function todayLog() {
      var t = ctx.today, lines = [];
      allL().forEach(function (L) {
        var red = 0, white = 0, total = 0, got = 0;
        L.entries.forEach(function (e) {
          if (e.void) return;
          if (e.kind === 'sale' && e.sale.date === t) { total += e.total; got += e.paid; e.items.forEach(function (it) { if (it.type === 'red') red += it.weightGrams; else white += it.weightGrams; }); }
          if (e.kind === 'payment' && e.payment.date === t) got += e.amount;
        });
        if (!red && !white && !got) return;
        var p = [];
        if (red) p.push('🔴 ' + Core.formatKg(red) + ' கி'); if (white) p.push('⚪ ' + Core.formatKg(white) + ' கி');
        if (total) p.push(money(total)); if (got) p.push('💰 ' + money(got));
        lines.push('• ' + L.customer.name + ': ' + p.join(', ') + ' → பாக்கி ' + money(L.balance));
      });
      if (!lines.length) return { ta: 'இன்னிக்கு இன்னும் எதுவும் போடலை.', en: 'Nothing written today yet.', buttons: [['🛒', 'GUAVA SOLD', 'கொய்யா போடு', 'do/sale']] };
      return { ta: 'இன்னிக்கு ' + lines.length + ' பேர்:\n' + lines.join('\n'), en: lines.length + ' people today.', buttons: [['📒', 'DAILY NOTEBOOK', 'தினசரி கணக்கு', 'notebook']] };
    }

    function localAnswer(text) {
      var ids = people(text), date = V.parseDate(text, ctx.today);
      if (TODAY_LOG.test(text) && !ids.length) return todayLog();
      var act = localAction(text, ids);
      if (act) return act;
      var howto = HOWTO_WORDS.test(text) && !(ids.length && !/எப்படி|how/i.test(text));
      if (howto || (!ids.length && Help.match(text) && !TOTAL_WORDS.test(text) && !WHO_OWES.test(text))) {
        var tp = Help.match(text);
        if (tp) return { ta: tp.ta + ':\n' + Help.answerOf(tp), en: tp.en, buttons: [['👉', 'DO IT NOW', 'இப்போ செய்', tp.go], ['📺', 'WATCH HOW', 'வீடியோ பார்', 'help/' + tp.id]] };
      }
      if (ids.length && CHANGE_WORDS.test(text)) {
        return { ta: 'திருத்தணும்னா "தவறு திருத்து" போகலாம். நீங்க சொன்னதை அங்கே கொண்டு போறேன்.', en: 'Use CORRECT A MISTAKE.',
          buttons: [['✏', 'CORRECT IT NOW', 'இப்போ திருத்து', 'do/fix?t=' + encodeURIComponent(text)]] };
      }
      if (WHO_OWES.test(text) && !ids.length) return pendingAnswer();
      if (ids.length === 1) return personAnswer(ctx.ledger.byCustomer[ids[0]], text);
      if (ids.length > 1) {
        return { ta: 'இந்த பேர்ல ' + ids.length + ' பேர் இருக்காங்க: ' + ids.map(function (id) { var c = ctx.ledger.byCustomer[id].customer; return c.name + ' (' + c.place + ')'; }).join(', ') + '. ஊர் பேரோட கேளுங்க.',
          en: 'More than one person with this name. Ask with the village.',
          buttons: ids.slice(0, 3).map(function (id) { var c = ctx.ledger.byCustomer[id].customer; return ['👤', c.name, c.name + ' · ' + c.place, 'customer/' + id]; }) };
      }
      if (TOTAL_WORDS.test(text) || (date && !ids.length)) {
        var a = V.answer({ infoType: 'day_summary', date: date || ctx.today }, ctx).say;
        return { ta: a.ta, en: a.en, buttons: [['📒', 'DAILY NOTEBOOK', 'தினசரி கணக்கு', 'notebook']] };
      }
      if (/^(hi|hello|வணக்கம்|ஹலோ|ஹாய்)/i.test(text.trim())) return { ta: 'வணக்கம்! 🙏 பாக்கி, ஒரு நாள் கணக்கு, ஆப் எப்படி பயன்படுத்துவது — எதுவும் கேளுங்க.', en: 'Hello! Ask anything.' };
      if (/நன்றி|thanks|thank/i.test(text)) return { ta: 'சந்தோஷம்! 🙏', en: 'You are welcome!' };
      return null;
    }

    // ------------------------------------------------------------ Gemini for everything else
    function guideText() {
      return Help.TOPICS.map(function (tp) { return '## ' + tp.en + ' / ' + tp.ta + ' (screen: ' + tp.go + ')\n' + tp.steps.map(function (s) { return '- ' + s.en + ' | ' + s.ta; }).join('\n'); }).join('\n') +
        '\n## Q&A\n' + Help.FAQ.map(function (f) { return '- ' + f[1] + ' | ' + f[2]; }).join('\n');
    }
    function recordsText() {
      var list = allL().sort(function (a, b) { return b.balance - a.balance; }).slice(0, 60);
      var S = Core.summarize({ customers: ctx.customers, sales: ctx.sales, saleItems: ctx.saleItems, payments: ctx.payments }, ctx.today, ctx.today);
      return 'Today: ' + ctx.today + '. Today sold red ' + S.redGrams / 1000 + ' kg, white ' + S.whiteGrams / 1000 + ' kg, sales Rs ' + S.salesTotal / 100 + ', money received Rs ' + S.collected / 100 + '.\n' +
        'Customers (id | name | village | balance Rs | last entry date):\n' + list.map(function (l) { return l.customer.id + ' | ' + l.customer.name + ' | ' + l.customer.place + ' | ' + l.balance / 100 + ' | ' + (l.lastDate || '-'); }).join('\n');
    }
    function aiAnswer(text) {
      var prompt = 'APP GUIDE:\n' + guideText() + '\n\nRECORDS:\n' + recordsText() + '\n\nHIS QUESTION: ' + text;
      return AI.understand(SYSTEM, prompt, SCHEMA).then(function (r) {
        var cid = r.customer_id && ctx.ledger.byCustomer[r.customer_id] ? r.customer_id : null;
        var dd = r.date && Core.isDateStr(r.date) && r.date <= ctx.today ? r.date : ctx.today;
        if (r.action === 'sale' && cid && (r.red_kg > 0 || r.white_kg > 0)) return actionAnswer('sale', { c: cid, d: dd, r: r.red_kg > 0 ? r.red_kg : '', w: r.white_kg > 0 ? r.white_kg : '' });
        if (r.action === 'payment' && cid && r.amount > 0) return actionAnswer('pay', { c: cid, d: dd, a: r.amount });
        if (r.action === 'new_person' && r.person_name && !V.notAName(r.person_name)) return actionAnswer('new', { n: r.person_name, p: r.village || '', o: r.old_balance >= 0 && r.old_balance !== null ? r.old_balance : '' });
        if (r.action === 'fix' && cid) return { ta: String(r.answer_ta || 'திருத்தலாம்.'), buttons: [['✏', 'CORRECT IT NOW', 'இப்போ திருத்து', 'do/fix?t=' + encodeURIComponent(text)]] };
        var go = String(r.go || '').trim(), btns = [];
        if (/^(home|do\/(new|sale|pay|fix)|chat|customers|rates|settings|help|customer\/[\w-]+)$/.test(go) && go !== 'chat') btns.push(['👉', 'GO THERE', 'அங்கே போ', go]);
        return { ta: String(r.answer_ta || '').trim() || 'மன்னிக்கணும், புரியலை.', en: r.answer_en ? String(r.answer_en).trim() : '', buttons: btns };
      });
    }

    function ask(text) {
      text = String(text || '').trim();
      if (!text || busy) return;
      stopListening(); AI.stopSpeaking();
      me(text);
      input.value = '';
      var wait = typing();
      busy = true;
      loadCtx().then(function () {
        var a = localAnswer(text);
        if (a) return a;
        return aiAnswer(text).catch(function (e) {
          var tp = Help.match(text);
          if (tp) return { ta: tp.ta + ':\n' + Help.answerOf(tp), en: tp.en, buttons: [['👉', 'DO IT NOW', 'இப்போ செய்', tp.go], ['📺', 'WATCH HOW', 'வீடியோ பார்', 'help/' + tp.id]] };
          return { ta: ((e && e.ta) ? e.ta + '. ' : '') + 'புரியலை. பேரோட கேளுங்க (உதாரணமா "ராணி பாக்கி"), இல்லைன்னா கீழே உள்ள கேள்விகளை தொடுங்க.', en: 'Not understood. Ask with a name, or tap a question below.',
            buttons: [['📺', 'HOW TO USE', 'எப்படி பயன்படுத்துவது', 'help']] };
        });
      }).then(function (a) { busy = false; if (!gone) setTimeout(function () { bot(a, wait); }, 350); }, function (e) { busy = false; if (wait.parentNode) wait.parentNode.removeChild(wait); GFB.UI.errorToast(e); });
    }
    function loadCtx() {
      return GFB.Data.load().then(function (x) {
        ctx = { today: Core.today(), customers: x.snap.customers, priceHistory: x.snap.priceHistory, ledger: x.ledger, sales: x.snap.sales, saleItems: x.snap.saleItems, payments: x.snap.payments };
      });
    }

    // ------------------------------------------------------------ voice in
    function paintMic() { mic.className = 'chat-mic' + (listening ? ' on' : ''); mic.textContent = listening ? '⏺' : '🎤'; }
    function stopListening() { stopHear(); listening = false; paintMic(); }
    mic.addEventListener('click', function () {
      if (GFB.Audio) GFB.Audio.unlock();
      if (listening) { stopListening(); return; }
      if (ears === 'none') { heard.textContent = 'இந்த போனில் குரல் கேட்க முடியாது. எழுதுங்க.'; return; }
      AI.stopSpeaking();
      listening = true; paintMic(); heard.textContent = '🗣 …';
      stopHear = GFB.Wizard.hear({
        mode: ears,
        onLevel: function () {},
        onWorking: function () { listening = false; paintMic(); heard.textContent = '⏳ …'; },
        onText: function (t) { listening = false; paintMic(); heard.textContent = ''; if (String(t || '').trim()) ask(t); else heard.textContent = 'கேட்கலை. 🎤 தொட்டு மீண்டும் பேசுங்க.'; },
        onError: function (code, e) {
          listening = false; paintMic();
          if (e && e.code === 'badkey') AI.earsMode().then(function (m) { ears = m; });
          heard.textContent = code === 'no-speech' || code === 'aborted' ? 'கேட்கலை. 🎤 தொட்டு மீண்டும் பேசுங்க.' : ((e && e.ta) || 'குரல் பிழை') + '. எழுதுங்க.';
        }
      }, ctx);
    });
    send.addEventListener('click', function () { ask(input.value); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') ask(input.value); });
    input.addEventListener('focus', function () { stopListening(); AI.stopSpeaking(); });

    GFB.cleanup = function () { gone = true; stopListening(); AI.stopSpeaking(); if (GFB.Audio) GFB.Audio.releaseMic(); };

    return Promise.all([loadCtx(), AI.earsMode(), AI.getVoiceOn()]).then(function (r) {
      ears = r[1]; voiceOn = r[2] !== false; paintVt(); paintMic(); paintSuggest();
      var cfg = window.GFB_CONFIG || {};
      bot({ ta: 'வணக்கம் ' + (cfg.ownerNameTa || '') + '! 🙏 நான் உங்க உதவியாளர்.\n• "ராணி பாக்கி எவ்வளவு?"\n• "ராணி நேத்து சிவப்பு 10 கிலோ" (போடவும் செய்வேன்)\n• "கவி 500 ரூபாய் கொடுத்தாங்க"\n• "புது ஆள் செல்வி கடலூர்"\n• "பணம் எப்படி போடுவது?"\n🎤 தொட்டு பேசுங்க, இல்லைன்னா எழுதுங்க.',
        en: 'Hello! Ask a balance, or tell me to write a sale / money / new person. Tap 🎤 or type.' });
    });
  }

  GFB.Chat = { view: view };
})();
