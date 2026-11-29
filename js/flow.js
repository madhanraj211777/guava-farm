/* GUAVA FARM - flow.js
 * The daily workflow, in the order the farmer works:
 *   customer -> Red/White guava -> how many KG -> money received -> remaining balance -> SAVE
 * One unfinished sale ("draft") is kept per customer, so an interruption never mixes customers.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, DB = GFB.DB, UI = GFB.UI;
  var money = Core.formatMoney;

  // ------------------------------------------------------------ drafts
  var PREFIX = 'saleDraft:';
  var cache = {};

  function emptyDraft(cid) {
    return { saleId: Core.uid('S'), customerId: cid, date: null, lines: [], received: '', method: 'cash', notes: '' };
  }
  function validDraft(d) { return d && Array.isArray(d.lines) && d.saleId; }

  function loadDraft(cid) {
    if (cache[cid]) return Promise.resolve(cache[cid]);
    return DB.getSetting(PREFIX + cid, null).then(function (d) {
      if (validDraft(d)) return d;
      // a draft written by the older version of the app (single draft)
      return DB.getSetting('saleDraft', null).then(function (old) {
        return (validDraft(old) && old.customerId === cid) ? old : null;
      });
    }).then(function (d) {
      d = d || emptyDraft(cid);
      // A day chosen on an earlier day, with nothing added yet, must not stay selected: back to today.
      if (d.date && !d.lines.length && d.dateSetOn !== Core.today()) d.date = null;
      cache[cid] = d; return d;
    });
  }
  function saveDraft(d) {
    cache[d.customerId] = d;
    if (!d.lines.length && !d.date) return DB.delSetting(PREFIX + d.customerId);
    return DB.setSetting(PREFIX + d.customerId, d);
  }
  function clearDraft(cid) {
    delete cache[cid];
    return DB.delSetting(PREFIX + cid).then(function () {
      return DB.getSetting('saleDraft', null).then(function (old) {
        if (old && old.customerId === cid) return DB.delSetting('saleDraft');
      });
    });
  }
  /** {customerId: draft} for every customer that has an unfinished sale. */
  function listDrafts() {
    return DB.getAll('settings').then(function (rows) {
      var out = {};
      rows.forEach(function (r) {
        var d = r.value;
        if (!validDraft(d) || !d.lines.length || !d.customerId) return;
        if (r.key.indexOf(PREFIX) === 0 || (r.key === 'saleDraft' && !out[d.customerId])) out[d.customerId] = d;
      });
      return out;
    });
  }

  // ------------------------------------------------------------ dates
  var MAX_DAYS_BACK = 120;
  /** "today" | "yesterday" | null */
  function dayWord(dateStr) {
    var t = Core.today();
    if (!dateStr || dateStr === t) return 'today';
    if (dateStr === Core.addDays(t, -1)) return 'yesterday';
    return null;
  }
  /** Bilingual label: TODAY / YESTERDAY / 08 Nov 2026 (Sunday) */
  function dateBi(dateStr) {
    var d = dateStr || Core.today(), w = dayWord(d), wd = Core.weekday(d);
    if (w === 'today') return bi('TODAY · ' + Core.formatDate(d), 'இன்று · ' + Core.formatDate(d));
    if (w === 'yesterday') return bi('YESTERDAY · ' + Core.formatDate(d), 'நேற்று · ' + Core.formatDate(d));
    return bi(Core.formatDate(d) + ' · ' + wd.en, Core.formatDate(d) + ' · ' + wd.ta);
  }
  function validEntryDate(dateStr) {
    return Core.isDateStr(dateStr) && dateStr <= Core.today() && dateStr >= Core.addDays(Core.today(), -MAX_DAYS_BACK);
  }
  /** Change the draft's date; untouched lines take the rate that applied on that day. */
  function setDraftDate(draft, dateStr, priceHistory) {
    draft.date = (!dateStr || dateStr === Core.today()) ? null : dateStr;
    draft.dateSetOn = Core.today();
    draft.lines.forEach(function (l) { if (!l.manual) l.price = Core.priceAt(priceHistory, l.type, draft.date || Core.today()); });
    return saveDraft(draft);
  }
  function dateBar(dateStr) {
    var past = !!dateStr && dateStr !== Core.today();
    return h('div', { class: 'date-bar' + (past ? ' past' : ''), id: 'date-bar' }, '📅 ', h('span', null, bi('Date', 'தேதி'), ': '), h('b', null, dateBi(dateStr)));
  }

  // ------------------------------------------------------------ saving (shared by buttons and voice)
  /**
   * entry: {customerId, date, lines:[{type, weightGrams, pricePaise}], receivedPaise, method, saleId?, paymentId?}
   * With guava -> one sale (items + money received with it). Money only -> one payment.
   * Resolves {kind: 'sale'|'payment', id}.
   */
  function saveEntry(e) {
    var date = e.date || Core.today();
    if (e.lines && e.lines.length) {
      var recs = Core.makeSaleRecords({ saleId: e.saleId, customerId: e.customerId, date: date, lines: e.lines, paidPaise: e.receivedPaise || 0, paidMethod: e.method || 'cash', notes: e.notes || '' });
      return DB.run(['sales', 'saleItems', 'auditLogs'], 'readwrite', function (tx) {
        return tx.add('sales', recs.sale).then(function () {
          return Promise.all(recs.items.map(function (it) { return tx.add('saleItems', it); }));
        }).then(function () { return DB.audit(tx, 'create', 'sale', recs.sale.id, null, { sale: recs.sale, items: recs.items, via: e.via || 'buttons' }); });
      }).then(function () { return { kind: 'sale', id: recs.sale.id }; });
    }
    var rec = Core.makePaymentRecord({ id: e.paymentId, customerId: e.customerId, date: date, amountPaise: e.receivedPaise, method: e.method || 'cash' });
    return DB.run(['payments', 'auditLogs'], 'readwrite', function (tx) {
      return tx.add('payments', rec).then(function () { return DB.audit(tx, 'create', 'payment', rec.id, null, { payment: rec, via: e.via || 'buttons' }); });
    }).then(function () { return { kind: 'payment', id: rec.id }; });
  }
  /** UNDO = cancel (void) the entry. It stays in the history and can be brought back. */
  function undoEntry(saved) {
    var store = saved.kind === 'sale' ? 'sales' : 'payments';
    var now = Date.now();
    return DB.run([store, 'auditLogs'], 'readwrite', function (t) {
      return t.get(store, saved.id).then(function (cur) {
        var next = Object.assign({}, cur, { status: 'void', updatedAt: now, voidedAt: now });
        return t.put(store, next).then(function () { return DB.audit(t, 'void', saved.kind, saved.id, cur, next, 'undo right after saving'); });
      });
    });
  }
  function undoButton(saved, cid, after) {
    return h('button', { type: 'button', class: 'btn btn-danger btn-big btn-block', id: 'btn-undo', onclick: function () {
      UI.confirm({
        title: bi('UNDO THIS ENTRY?', 'இந்த பதிவை திரும்ப எடுக்கவா?'),
        body: h('p', { class: 'lead' }, bi('It will not count in the balance. You can bring it back from FULL HISTORY.', 'பாக்கியில் சேராது. முழு கணக்கில் மீண்டும் சேர்க்கலாம்.')),
        noLabel: bi('NO', 'வேண்டாம்'), yesLabel: bi('YES, UNDO', 'ஆம், திரும்ப எடு'), danger: true
      }).then(function (ok) {
        if (!ok) return;
        undoEntry(saved).then(function () {
          UI.toast(bi('Undone. Balance is back as before.', 'திரும்ப எடுக்கப்பட்டது. பாக்கி பழையபடி.'));
          if (after) after(); else GFB.go('customer/' + cid, null, { replace: true });
        }).catch(UI.errorToast);
      });
    } }, '↩ ', bi('MISTAKE? UNDO', 'தவறா? திரும்ப எடு'));
  }
  /** Balance after adding `addPaise` of guava and receiving `recPaise`. */
  function preview(L, addPaise, recPaise) { return L.balance + addPaise - recPaise; }

  function whoBar(c) {
    return h('div', { class: 'who-bar' }, h('b', null, c.name), h('span', null, '  📍 ' + c.place));
  }
  function lineAmount(l) {
    var g = Core.parseWeight(l.weight);
    return (g && g > 0) ? Core.itemTotal(g, l.price) : 0;
  }

  // =====================================================================
  //  SCREEN: how many KG? (Red or White guava)
  // =====================================================================
  function buyView(root, params) {
    var type = params.id === 'white' ? 'white' : 'red';
    var cid = params.c, key = params.k || null;
    var box = h('div', { class: 'screen' });
    root.appendChild(box);

    return Promise.all([GFB.Data.load(), loadDraft(cid)]).then(function (r) {
      var data = r[0], draft = r[1], L = data.ledger.byCustomer[cid];
      if (!L) { GFB.go('home'); return; }
      var line = key ? draft.lines.filter(function (l) { return l.key === key; })[0] : null;
      if (key && !line) { GFB.go('pay', { c: cid }); return; }
      if (line) type = line.type;
      var price = line ? line.price : Core.priceAt(data.snap.priceHistory, type, draft.date || Core.today());
      var busy = false;

      var amount = h('div', { class: 'big-amt', id: 'today-amount' }, '₹0');
      var calc = h('div', { class: 'calc-line', id: 'calc-line' });
      var errBox = h('div', { class: 'errbox', hidden: true });
      var kg = UI.numInput({ kind: 'weight', value: line ? line.weight : '', cls: 'weight-input', id: 'kg', label: 'KG', onInput: refresh });

      function refresh() {
        var g = Core.parseWeight(kg.value);
        GFB.clear(calc);
        if (g && g > 0) {
          var amt = Core.itemTotal(g, price);
          calc.textContent = Core.formatKg(g) + ' × ' + money(price) + ' = ' + money(amt);
          amount.textContent = money(amt);
        } else amount.textContent = '₹0';
        errBox.hidden = true;
      }

      function commit(g) {
        if (line) line.weight = kg.value;
        else draft.lines.push({ key: Core.uid('L').slice(-8), type: type, weight: kg.value, price: price, manual: false });
        return saveDraft(draft).then(function () { GFB.guard = null; GFB.go('pay', { c: cid }); });
      }

      function onSave() {
        if (busy) return;
        var g = Core.parseWeight(kg.value);
        if (kg.value === '' || g === null) { UI.showErrors(errBox, [{ en: 'Please enter KG', ta: 'கிலோ எண்ணை உள்ளிடவும்' }]); return; }
        if (g <= 0) { UI.showErrors(errBox, [{ en: 'KG must be more than zero', ta: 'கிலோ பூஜ்ஜியத்திற்கு மேல் இருக்க வேண்டும்' }]); return; }
        busy = true;
        var step = g >= 200000 ? UI.confirm({
          title: bi('Very large weight', 'மிக அதிக எடை'),
          body: h('p', { class: 'lead' }, h('b', null, Core.formatKg(g) + ' KG'), ' ', bi('Is this correct?', 'சரியா?')),
          yesLabel: bi('Yes, correct', 'ஆம், சரி')
        }) : Promise.resolve(true);
        step.then(function (ok) { if (!ok) { busy = false; return; } return commit(g); })
          .catch(function (e) { busy = false; UI.errorToast(e); });
      }

      var original = line ? line.weight : '';
      GFB.guard = { dirty: function () { return !busy && kg.value !== original; }, message: bi('The KG you typed is not saved.', 'நீங்கள் உள்ளிட்ட கிலோ சேமிக்கப்படவில்லை.') };
      box.appendChild(whoBar(L.customer));
      box.appendChild(dateBar(draft.date));
      box.appendChild(h('div', { class: 'type-panel ' + type },
        h('img', { class: 'gimg big', src: 'assets/img/guava-' + type + '.svg', alt: type === 'red' ? 'Red guava' : 'White guava' }),
        h('div', { class: 'type-name' }, GFB.typeBi(type))));
      box.appendChild(h('div', { class: 'rate-box' }, h('span', null, draft.date ? bi('Rate on that day', 'அன்றைய விலை') : bi("Today's rate", 'இன்றைய விலை')), h('b', { class: 'rate-big', id: 'rate' }, money(price) + ' / KG')));
      box.appendChild(h('div', { class: 'card' },
        h('label', { for: 'kg', class: 'big-q' }, bi('HOW MANY KG?', 'எத்தனை கிலோ?')),
        h('div', { class: 'wbox' }, kg, h('span', { class: 'unit' }, 'KG')),
        calc,
        h('div', { class: 'hint center' }, bi('To correct, touch the number and type again', 'திருத்த, எண்ணைத் தொட்டு மீண்டும் எழுதவும்'))));
      box.appendChild(h('div', { class: 'amount-box' }, h('span', null, bi('TOTAL', 'மொத்தம்')), amount));
      box.appendChild(errBox);
      box.appendChild(h('div', { class: 'two-btn' },
        h('button', { type: 'button', class: 'btn btn-ghost btn-huge', id: 'edit-kg', onclick: function () { kg.focus(); try { kg.select(); } catch (e) { /* ignore */ } } }, '✏ ', bi('EDIT', 'திருத்து')),
        h('button', { type: 'button', class: 'btn btn-primary btn-huge', id: 'save-buy', onclick: onSave }, '✔ ', bi('SAVE', 'சேமிக்க'))));
      refresh();
      setTimeout(function () { kg.focus(); }, 150);
    });
  }

  // =====================================================================
  //  SCREEN: money received + remaining balance + SAVE
  // =====================================================================
  function payView(root, params) {
    var cid = params.c;
    var box = h('div', { class: 'screen' });
    root.appendChild(box);
    var st = { saving: false, paymentId: Core.uid('P') };
    var data, draft, L;
    var refs = {};

    function totals() {
      var prev = L.balance, sums = { red: 0, white: 0 }, todayTotal = 0;
      draft.lines.forEach(function (l) { var a = lineAmount(l); sums[l.type] += a; todayTotal += a; });
      var rec = draft.received === '' ? 0 : Core.parseMoney(draft.received);
      var bad = rec === null; if (bad) rec = 0;
      return { prev: prev, sums: sums, today: todayTotal, total: prev + todayTotal, rec: rec, bad: bad, remain: prev + todayTotal - rec };
    }

    function refresh() {
      var t = totals();
      refs.total.textContent = money(t.total);
      refs.prev.textContent = (t.prev < 0 ? '-' : '') + money(Math.abs(t.prev));
      refs.recvEcho.textContent = money(t.rec);
      GFB.clear(refs.remainLabel);
      if (t.remain < 0) {
        refs.remainLabel.appendChild(bi('Advance (extra money given)', 'முன்பணம் (கூடுதலாக கொடுத்தது)'));
        refs.remainBox.className = 'remain adv';
      } else {
        refs.remainLabel.appendChild(bi('REMAINING BALANCE', 'இப்போது மீதி பாக்கி'));
        refs.remainBox.className = 'remain ' + (t.remain === 0 ? 'zero' : 'owe');
      }
      refs.remain.textContent = money(Math.abs(t.remain));
      refs.full.hidden = t.total <= 0;
      refs.totalEcho.textContent = money(t.total);
      Object.keys(refs.methods).forEach(function (m) { refs.methods[m].classList.toggle('on', draft.method === m); });
      refs.err.hidden = true;
    }

    var timer;
    function persistSoon() {
      if (st.done) return;                      // already saved: never bring the unfinished sale back
      clearTimeout(timer);
      timer = setTimeout(function () { if (!st.done && draft.lines.length) saveDraft(draft); }, 250);
    }

    function typeLabel(type) {
      return type === 'red' ? bi("Today's red guava", 'இன்றைய சிவப்பு கொய்யா') : bi("Today's white guava", 'இன்றைய வெள்ளை கொய்யா');
    }
    function typeRows(type) {
      var mine = draft.lines.filter(function (l) { return l.type === type; });
      if (!mine.length) {
        return h('div', { class: 'tr ' + type + ' empty-row', 'data-type': type },
          h('div', { class: 'tr-top' }, h('span', { class: 'tr-name' }, h('span', { class: 'dot ' + type }), typeLabel(type)), h('b', { class: 'tr-amt' }, '₹0')));
      }
      return h('div', null, mine.map(function (l) {
        var g = Core.parseWeight(l.weight);
        return h('div', { class: 'tr ' + type, 'data-type': type },
          h('div', { class: 'tr-top' }, h('span', { class: 'tr-name' }, h('span', { class: 'dot ' + type }), typeLabel(type)), h('b', { class: 'tr-amt' }, money(lineAmount(l)))),
          h('div', { class: 'tr-sub' }, Core.formatKg(g || 0) + ' KG × ' + money(l.price)),
          h('div', { class: 'tr-btns' },
            h('button', { type: 'button', class: 'btn btn-small btn-ghost', 'data-change': l.key, onclick: function () { saveDraft(draft).then(function () { GFB.go('buy/' + l.type, { c: cid, k: l.key }); }); } }, '✏ ', bi('EDIT', 'திருத்து')),
            h('button', { type: 'button', class: 'btn btn-small btn-danger-ghost', 'data-remove': l.key, onclick: function () { removeLine(l); } }, '🗑 ', bi('Remove', 'நீக்கு'))));
      }));
    }

    /** One clear button. If only one variety is missing it goes straight to it, else asks which. */
    function addAnother() {
      var have = {}; draft.lines.forEach(function (l) { have[l.type] = 1; });
      var missing = ['red', 'white'].filter(function (t) { return !have[t]; });
      if (missing.length === 1) { goBuy(missing[0]); return; }
      var m = UI.modal({
        title: bi('Which guava?', 'எந்த கொய்யா?'),
        body: h('div', { class: 'choose-row' }, ['red', 'white'].map(function (t) {
          return h('button', { type: 'button', class: 'guava-mini ' + t, 'data-choose': t, onclick: function () { m.close(); goBuy(t); } },
            h('img', { class: 'gimg', src: 'assets/img/guava-' + t + '.svg', alt: '' }), GFB.typeBi(t));
        })),
        actions: [{ label: bi('Cancel', 'வேண்டாம்'), cls: 'btn-ghost' }]
      });
    }

    function goBuy(type) { saveDraft(draft).then(function () { GFB.go('buy/' + type, { c: cid }); }); }

    function removeLine(l) {
      UI.confirm({
        title: bi('Remove this?', 'இதை நீக்கவா?'),
        body: h('p', { class: 'lead' }, GFB.typeBi(l.type), ' ', Core.formatKg(Core.parseWeight(l.weight) || 0) + ' KG'),
        yesLabel: bi('Yes, remove', 'ஆம், நீக்கு'), danger: true
      }).then(function (ok) {
        if (!ok) return;
        draft.lines = draft.lines.filter(function (x) { return x !== l; });
        saveDraft(draft).then(build);
      });
    }

    function build() {
      GFB.clear(box);
      refs = { methods: {} };
      var sale = draft.lines.length > 0;
      GFB.guard = { dirty: function () { return !st.done && (draft.lines.length > 0 || draft.received !== ''); },
        message: bi('This sale is not saved yet. It will wait as "not finished".', 'இந்த விற்பனை இன்னும் சேமிக்கப்படவில்லை. "முடிக்கவில்லை" என்று காத்திருக்கும்.') };
      box.appendChild(whoBar(L.customer));
      box.appendChild(dateBar(draft.date));
      if (!sale) box.appendChild(h('div', { class: 'info-box' }, '💰 ', bi('Money received only (no guava today)', 'பணம் மட்டும் (இன்று கொய்யா இல்லை)')));

      refs.prev = h('b', { id: 'pay-prev' }, '₹0');
      refs.total = h('b', { id: 'total-amount' }, '₹0');
      box.appendChild(h('div', { class: 'card sum-simple' },
        h('div', { class: 'kv prev-row' }, h('span', null, bi('OLD BALANCE', 'முந்தைய பாக்கி')), refs.prev),
        typeRows('red'), typeRows('white'),
        h('button', { type: 'button', class: 'btn btn-green btn-big btn-block', id: 'add-another', onclick: addAnother }, '➕ ', bi('ADD ANOTHER GUAVA', 'மற்றொரு கொய்யா சேர்க்க')),
        h('div', { class: 'kv strong total-row' }, h('span', null, bi('TOTAL', 'மொத்தம்')), refs.total)));

      refs.received = UI.numInput({ kind: 'money', value: draft.received, cls: 'recv-input', id: 'received', label: 'Money received', onInput: function (v) { draft.received = v; refresh(); persistSoon(); } });
      refs.full = h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'pay-full', onclick: function () {
        var t = totals(); draft.received = Core.paiseToInput(Math.max(0, t.total)); refs.received.value = draft.received; refresh(); persistSoon();
      } }, bi('Paid full amount', 'முழு தொகையும் கொடுத்தார்'));
      refs.recvEcho = h('b', { id: 'received-echo' }, '₹0');
      var methods = h('div', { class: 'chips' }, GFB.METHODS.map(function (m) {
        var b = h('button', { type: 'button', class: 'chip', 'data-method': m.id, onclick: function () { draft.method = m.id; refresh(); persistSoon(); } }, GFB.t(m.key));
        refs.methods[m.id] = b; return b;
      }));
      box.appendChild(h('div', { class: 'card recv-card' },
        h('label', { for: 'received', class: 'big-q' }, bi('MONEY RECEIVED TODAY', 'இன்று வாங்கிய பணம்')),
        h('div', { class: 'wbox' }, h('span', { class: 'unit rs' }, '₹'), refs.received),
        refs.full, methods));

      refs.totalEcho = h('b', null, '₹0');
      box.appendChild(h('div', { class: 'card echo-card' },
        h('div', { class: 'kv' }, h('span', null, bi('TOTAL', 'மொத்தம்')), refs.totalEcho),
        h('div', { class: 'kv paid' }, h('span', null, bi('RECEIVED', 'வாங்கியது')), refs.recvEcho)));
      refs.remainLabel = h('span', { class: 'remain-label' });
      refs.remain = h('div', { class: 'remain-amt', id: 'remaining' }, '₹0');
      refs.remainBox = h('div', { class: 'remain' }, refs.remainLabel, refs.remain);
      box.appendChild(refs.remainBox);
      refs.err = h('div', { class: 'errbox', hidden: true });
      box.appendChild(refs.err);
      box.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-huge btn-block', id: 'save-pay', onclick: onSave }, '✔ ', bi('SAVE', 'சேமிக்க')));
      refresh();
    }

    function onSave() {
      if (st.saving) return;
      var t = totals(), errs = [];
      draft.lines.forEach(function (l) {
        var g = Core.parseWeight(l.weight);
        if (!(g && g > 0)) errs.push({ en: 'Invalid KG', ta: 'தவறான கிலோ' });
      });
      if (t.bad) errs.push({ en: 'Invalid money amount', ta: 'பணத் தொகை தவறு' });
      if (!draft.lines.length && !(t.rec > 0)) errs.push({ en: 'Please enter the money received', ta: 'வாங்கிய பணத்தை உள்ளிடவும்' });
      UI.showErrors(refs.err, errs);
      if (errs.length) return;
      st.saving = true;
      clearTimeout(timer);
      confirmCheck(t).then(function (ok) {
        if (!ok) { st.saving = false; return; }
        return saveEntry({
          customerId: cid, date: draft.date, saleId: draft.saleId, paymentId: st.paymentId,
          lines: draft.lines.map(function (l) { return { type: l.type, weightGrams: Core.parseWeight(l.weight), pricePaise: l.price }; }),
          receivedPaise: t.rec, method: draft.method
        }).then(function (saved) { st.done = true; return clearDraft(cid).then(function () { st.saving = false; success(t, saved); }); },
          function (e) {
            st.saving = false;
            if (e && e.name === 'ConstraintError') { clearDraft(cid).then(function () { UI.toast(bi('Already saved', 'ஏற்கனவே சேமிக்கப்பட்டது'), 'warn'); GFB.go('customer/' + cid); }); return; }
            UI.errorToast(e);
          });
      });
    }

    /** One last look before saving: what changes and how the balance moves. */
    function confirmCheck(t) {
      var rows = draft.lines.map(function (l) {
        return h('div', { class: 'kv' }, h('span', null, h('span', { class: 'dot ' + l.type }), GFB.typeBi(l.type), ' ' + Core.formatKg(Core.parseWeight(l.weight)) + ' KG'), h('b', null, money(lineAmount(l))));
      });
      return UI.confirm({
        title: bi('IS THIS CORRECT?', 'சரியா?'),
        body: h('div', { class: 'check-box' },
          h('div', { class: 'who-bar' }, h('b', null, L.customer.name), h('span', null, '  📍 ' + L.customer.place)),
          dateBar(draft.date),
          rows,
          h('div', { class: 'kv paid' }, h('span', null, bi('Money received', 'வாங்கிய பணம்')), h('b', null, money(t.rec))),
          h('div', { class: 'bal-move', id: 'check-balance' },
            h('div', { class: 'bm-label' }, bi('BALANCE', 'பாக்கி')),
            h('div', { class: 'bm-row' }, h('span', { class: 'bm-old' }, money(t.prev)), h('span', { class: 'bm-arrow' }, '→'), h('b', { class: 'bm-new' }, money(t.remain))))),
        noLabel: bi('NO, CHANGE', 'இல்லை, மாற்று'), yesLabel: bi('YES, SAVE', 'ஆம், சேமி')
      });
    }

    function success(t, saved) {
      GFB.Data.customerLedger(cid).then(function (NL) {
        GFB.guard = null; GFB.setUrl('customer/' + cid);
        GFB.clear(box);
        box.appendChild(h('div', { class: 'success card' },
          h('div', { class: 'big-tick' }, '✅'),
          h('h2', null, bi('SAVED', 'சேமிக்கப்பட்டது')),
          h('div', { class: 'sel-name center' }, NL.customer.name),
          h('div', { class: 'muted center' }, '📍 ' + NL.customer.place),
          h('div', { class: 'kv' }, h('span', null, bi('Received today', 'இன்று வாங்கிய பணம்')), h('b', null, money(t.rec))),
          h('div', { class: 'remain ' + (NL.balance < 0 ? 'adv' : NL.balance === 0 ? 'zero' : 'owe') },
            h('span', { class: 'remain-label' }, NL.balance < 0 ? bi('Advance', 'முன்பணம்') : bi('REMAINING BALANCE', 'இப்போது மீதி பாக்கி')),
            h('div', { class: 'remain-amt', id: 'final-balance' }, money(Math.abs(NL.balance))))));
        box.appendChild(undoButton(saved, cid));
        box.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-huge btn-block', id: 'to-list', onclick: function () { GFB.go('customers'); } }, '👥 ', bi('CUSTOMERS', 'வாடிக்கையாளர்கள்')));
        box.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'to-history', onclick: function () { GFB.go('history/' + cid); } }, '📒 ', bi('FULL HISTORY', 'முழு கணக்கு')));
        window.scrollTo(0, 0);
      });
    }

    return Promise.all([GFB.Data.load(), loadDraft(cid)]).then(function (r) {
      data = r[0]; draft = r[1]; L = data.ledger.byCustomer[cid];
      if (!L) { GFB.go('home'); return; }
      build();
    });
  }

  GFB.Flow = {
    buyView: buyView, payView: payView, loadDraft: loadDraft, saveDraft: saveDraft, clearDraft: clearDraft, listDrafts: listDrafts, lineAmount: lineAmount,
    saveEntry: saveEntry, undoEntry: undoEntry, undoButton: undoButton, preview: preview,
    dateBi: dateBi, dateBar: dateBar, dayWord: dayWord, validEntryDate: validEntryDate, setDraftDate: setDraftDate, MAX_DAYS_BACK: MAX_DAYS_BACK
  };
})();
