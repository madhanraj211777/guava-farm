/* GUAVA FARM - customers.js
 * CUSTOMERS screen (list), add/edit buyer (with optional STARTING BALANCE), EDIT BALANCE,
 * and the customer page (old balance + Red / White guava picture buttons).
 * Customers are never deleted, so history is never lost.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, DB = GFB.DB, UI = GFB.UI;
  var money = Core.formatMoney;
  var MAX_OPENING = 10000000 * 100; // Rs 1 crore sanity limit

  // ---------------------------------------------------------- small widgets
  function balanceChip(bal, big) {
    if (bal > 0) return h('div', { class: 'bal bal-owe' + (big ? ' big' : '') }, bi('Balance', 'பாக்கி', 'bal-label'), h('b', null, money(bal)));
    if (bal < 0) return h('div', { class: 'bal bal-adv' + (big ? ' big' : '') }, bi('Advance', 'முன்பணம்', 'bal-label'), h('b', null, money(-bal)));
    return h('div', { class: 'bal bal-clear' + (big ? ' big' : '') }, bi('Balance', 'பாக்கி', 'bal-label'), h('b', null, '₹0'));
  }
  GFB.balanceChip = balanceChip;

  // ----------------------------------------------------------- add / edit form
  function validateForm(v, withOpening) {
    var errs = [];
    if (!v.name) errs.push({ en: 'Please enter name', ta: 'பெயரை உள்ளிடவும்' });
    else if (v.name.length > 60) errs.push({ en: 'Name is too long', ta: 'பெயர் மிகவும் நீளம்' });
    if (!v.place) errs.push({ en: 'Please enter village', ta: 'ஊர் பெயரை உள்ளிடவும்' });
    else if (v.place.length > 60) errs.push({ en: 'Village name is too long', ta: 'ஊர் பெயர் மிகவும் நீளம்' });
    if (v.phone) {
      var digits = v.phone.replace(/\D/g, '');
      if (!/^[0-9+\-\s()]+$/.test(v.phone) || digits.length < 7 || digits.length > 15)
        errs.push({ en: 'Invalid phone number', ta: 'தவறான தொலைபேசி எண்' });
    }
    if (withOpening && v.opening === null) errs.push({ en: 'Invalid starting balance', ta: 'ஆரம்ப பாக்கி தவறு' });
    return errs;
  }

  /** Ask what to do when a similar customer exists. -> 'use' | 'add' | null */
  function duplicateDialog(similar, ledger, editing) {
    return new Promise(function (resolve) {
      var list = h('div', { class: 'dup-list' }, similar.map(function (c) {
        var L = ledger.byCustomer[c.id];
        return h('div', { class: 'dup-item' }, h('b', null, c.name + ' – ' + c.place), L ? balanceChip(L.balance) : null);
      }));
      var done = false;
      function fin(v) { if (!done) { done = true; resolve(v); } }
      UI.modal({
        title: bi('This name is already there', 'இந்த பெயர் ஏற்கனவே உள்ளது'),
        closable: false, onClose: function () { fin(null); },
        body: h('div', null, h('p', { class: 'lead' }, bi('Is this the same person?', 'இவர் அதே ஆளா?')), list),
        actions: [
          { label: bi('Cancel', 'வேண்டாம்'), cls: 'btn-ghost', onClick: function () { fin(null); } },
          { label: editing ? bi('Save anyway', 'அப்படியே சேமி') : bi('No, add as new person', 'இல்லை, புதியவர்'), cls: 'btn-warn', onClick: function () { fin('add'); } }
        ].concat(editing || similar.length !== 1 ? [] : [
          { label: bi('Yes, same person', 'ஆம், அதே ஆள்'), cls: 'btn-primary', onClick: function () { fin('use'); } }
        ])
      });
    });
  }

  /**
   * Add / edit form. New buyer: Name, Village, Phone (optional), STARTING BALANCE (optional).
   * Editing: Name, Village, Phone only (the balance has its own EDIT BALANCE button).
   * Resolves to the customer or null.
   */
  function openForm(o) {
    o = o || {};
    var editing = o.customer || null;
    return new Promise(function (resolve) {
      var nameIn = h('input', { type: 'text', class: 'txt', autocomplete: 'off', maxlength: 60, value: editing ? editing.name : (o.name || ''), id: 'cf-name' });
      var placeIn = h('input', { type: 'text', class: 'txt', autocomplete: 'off', maxlength: 60, value: editing ? editing.place : '', id: 'cf-place' });
      var phoneIn = h('input', { type: 'tel', inputmode: 'tel', class: 'txt', autocomplete: 'off', maxlength: 18, value: editing ? (editing.phone || '') : '', id: 'cf-phone' });
      var openIn = editing ? null : UI.numInput({ kind: 'money', value: '', cls: 'open-input', id: 'cf-opening', label: 'Starting balance', placeholder: '0' });
      var errBox = h('div', { class: 'errbox', hidden: true });
      var result = null;
      UI.modal({
        title: editing ? bi('EDIT', 'திருத்து') : bi('ADD NEW BUYER', 'புதிய வாடிக்கையாளர்'),
        onClose: function () { resolve(result); },
        body: h('div', { class: 'form' },
          h('label', { class: 'field', for: 'cf-name' }, h('span', { class: 'lbl' }, bi('Name', 'பெயர்')), nameIn),
          h('label', { class: 'field', for: 'cf-place' }, h('span', { class: 'lbl' }, bi('Village', 'ஊர்')), placeIn),
          h('label', { class: 'field', for: 'cf-phone' }, h('span', { class: 'lbl' }, bi('Phone number (optional)', 'தொலைபேசி எண் (விருப்பம்)')), phoneIn),
          editing ? null : h('label', { class: 'field', for: 'cf-opening' },
            h('span', { class: 'lbl' }, bi('STARTING BALANCE (optional)', 'ஆரம்ப பாக்கி (விருப்பம்)')),
            h('span', { class: 'hint' }, bi('Money this person already owes from your old notebook', 'பழைய நோட்டில் இவர் தர வேண்டிய பாக்கி')),
            h('div', { class: 'wbox' }, h('span', { class: 'unit rs' }, '₹'), openIn)),
          errBox),
        actions: [
          { label: bi('Cancel', 'வேண்டாம்'), cls: 'btn-ghost' },
          {
            label: bi('SAVE', 'சேமிக்க'), cls: 'btn-primary btn-big', onClick: function () {
              var v = { name: nameIn.value.trim().replace(/\s+/g, ' '), place: placeIn.value.trim().replace(/\s+/g, ' '), phone: phoneIn.value.trim(), opening: 0 };
              if (openIn && openIn.value.trim() !== '') {
                v.opening = Core.parseMoney(openIn.value);
                if (v.opening !== null && v.opening > MAX_OPENING) v.opening = null;
              }
              var errs = validateForm(v, !editing);
              UI.showErrors(errBox, errs);
              if (errs.length) return false;
              return GFB.Data.load().then(function (d) {
                var similar = Core.findSimilarCustomers(d.snap.customers, v.name, v.place, editing && editing.id);
                var step = similar.length ? duplicateDialog(similar, d.ledger, !!editing) : Promise.resolve('add');
                return step.then(function (choice) {
                  if (choice === null) return false;
                  if (choice === 'use') { result = similar[0]; return; }
                  return save(v, editing).then(function (c) { result = c; UI.toast(bi('Saved', 'சேமிக்கப்பட்டது')); });
                });
              });
            }
          }
        ]
      });
      setTimeout(function () { nameIn.focus(); }, 80);
    });
  }

  function save(v, editing) {
    var now = Date.now();
    if (!editing) {
      var c = { id: Core.uid('C'), name: v.name, place: v.place, phone: v.phone, openingPaise: v.opening || 0, createdAt: now, updatedAt: now };
      return DB.run(['customers', 'auditLogs'], 'readwrite', function (t) {
        return t.add('customers', c).then(function () { return DB.audit(t, 'create', 'customer', c.id, null, c); });
      }).then(function () { return c; });
    }
    return DB.run(['customers', 'auditLogs'], 'readwrite', function (t) {
      return t.get('customers', editing.id).then(function (cur) {
        var next = Object.assign({}, cur, { name: v.name, place: v.place, phone: v.phone, updatedAt: now });
        return t.put('customers', next).then(function () { return DB.audit(t, 'edit', 'customer', cur.id, cur, next); }).then(function () { return next; });
      });
    });
  }

  // ------------------------------------------------------------ EDIT BALANCE
  /** Correct the STARTING BALANCE (old notebook amount). Sales and payments are never touched. */
  function openBalanceDialog(cid) {
    return new Promise(function (resolve) {
      GFB.Data.load().then(function (d) {
        var L = d.ledger.byCustomer[cid];
        if (!L) { resolve(false); return; }
        var changed = false;
        var errBox = h('div', { class: 'errbox', hidden: true });
        var after = h('b', { id: 'balance-after' }, money(L.balance));
        var inp = UI.numInput({ kind: 'money', value: L.opening ? Core.paiseToInput(L.opening) : '', cls: 'open-input', id: 'opening-in', label: 'Starting balance', placeholder: '0', onInput: preview });
        function parsed() { var v = inp.value.trim() === '' ? 0 : Core.parseMoney(inp.value); return (v === null || v > MAX_OPENING) ? null : v; }
        function preview() {
          var v = parsed();
          after.textContent = v === null ? '—' : money(L.balance - L.opening + v);
        }
        UI.modal({
          title: bi('EDIT BALANCE', 'பாக்கி மாற்று'),
          onClose: function () { resolve(changed); },
          body: h('div', { class: 'form' },
            h('div', { class: 'who-bar' }, h('b', null, L.customer.name), h('span', null, '  📍 ' + L.customer.place)),
            h('label', { class: 'field', for: 'opening-in' },
              h('span', { class: 'lbl' }, bi('STARTING BALANCE', 'ஆரம்ப பாக்கி')),
              h('span', { class: 'hint' }, bi('The amount from your old notebook, before you started using this app', 'இந்த ஆப் பயன்படுத்தும் முன் பழைய நோட்டில் இருந்த பாக்கி')),
              h('div', { class: 'wbox' }, h('span', { class: 'unit rs' }, '₹'), inp)),
            h('div', { class: 'card' },
              h('div', { class: 'kv' }, h('span', null, bi('Balance now', 'தற்போதைய பாக்கி')), h('b', null, money(L.balance))),
              h('div', { class: 'kv strong' }, h('span', null, bi('Balance after correction', 'திருத்திய பின் பாக்கி')), after)),
            h('div', { class: 'info-box' }, bi('Sales and money received are not changed. Only the starting balance changes.', 'விற்பனையும் வாங்கிய பணமும் மாறாது. ஆரம்ப பாக்கி மட்டும் மாறும்.')),
            errBox),
          actions: [
            { label: bi('Cancel', 'வேண்டாம்'), cls: 'btn-ghost' },
            {
              label: bi('SAVE', 'சேமிக்க'), cls: 'btn-primary', onClick: function () {
                var v = parsed();
                if (v === null) { UI.showErrors(errBox, [{ en: 'Invalid amount', ta: 'தொகை தவறு' }]); return false; }
                if (v === L.opening) { UI.toast(bi('No change', 'மாற்றம் இல்லை'), 'warn'); return; }
                var now = Date.now();
                return DB.run(['customers', 'auditLogs'], 'readwrite', function (t) {
                  return t.get('customers', cid).then(function (cur) {
                    var next = Object.assign({}, cur, { openingPaise: v, updatedAt: now });
                    return t.put('customers', next).then(function () {
                      return DB.audit(t, 'edit-opening', 'customer', cid, { openingPaise: Core.openingOf(cur) }, { openingPaise: v }, 'starting balance corrected');
                    });
                  });
                }).then(function () { changed = true; UI.toast(bi('Balance corrected', 'பாக்கி திருத்தப்பட்டது')); });
              }
            }
          ]
        });
        setTimeout(function () { try { inp.focus(); } catch (e) { /* ignore */ } }, 120);
      }).catch(function (e) { UI.errorToast(e); resolve(false); });
    });
  }

  // ------------------------------------------------- SCREEN: CUSTOMERS (list)
  /** "இன்று: 🔴 20 கி · ⚪ 10 கி · 💰 ₹500" when this person bought or paid today. */
  function todayLine(L) {
    var t = Core.today(), red = 0, white = 0, got = 0;
    L.entries.forEach(function (e) {
      if (e.void) return;
      if (e.kind === 'sale' && e.sale.date === t) { e.items.forEach(function (it) { if (it.type === 'red') red += it.weightGrams; else white += it.weightGrams; }); got += e.paid; }
      if (e.kind === 'payment' && e.payment.date === t) got += e.amount;
    });
    if (!red && !white && !got) return null;
    var parts = [];
    if (red) parts.push(h('span', { class: 'tl red' }, h('span', { class: 'dot red' }), Core.formatKg(red) + ' KG'));
    if (white) parts.push(h('span', { class: 'tl white' }, h('span', { class: 'dot white' }), Core.formatKg(white) + ' KG'));
    if (got) parts.push(h('span', { class: 'tl got' }, '💰 ' + money(got)));
    return h('div', { class: 'bc-today' }, h('b', null, bi('Today', 'இன்று'), ': '), parts);
  }

  function buyerCard(L, hasDraft) {
    var c = L.customer, bal = L.balance;
    var cls = bal > 0 ? 'owe' : bal < 0 ? 'adv' : 'clear';
    return h('button', { type: 'button', class: 'buyer-card v2 ' + cls, 'data-customer': c.id, onclick: function () { GFB.go('customer/' + c.id); } },
      h('div', { class: 'bc-line' },
        h('div', { class: 'avatar' }, (c.name || '?').trim().charAt(0).toUpperCase()),
        h('div', { class: 'bc-who' }, h('div', { class: 'bc-name' }, c.name), h('div', { class: 'bc-place' }, '📍 ' + c.place)),
        h('div', { class: 'bc-balbox' }, h('span', { class: 'bc-ballabel' }, bal < 0 ? bi('Advance', 'முன்பணம்') : bi('Balance', 'பாக்கி')), h('b', { class: 'bc-amt' }, money(Math.abs(bal)))),
        h('span', { class: 'bc-go', 'aria-hidden': 'true' }, '›')),
      todayLine(L),
      hasDraft ? h('div', { class: 'bc-draft' }, '📝 ', bi('Not finished – tap to continue', 'முடிக்கவில்லை – தொடர தொடவும்')) : null);
  }

  function viewList(root) {
    var search = h('input', { type: 'search', class: 'txt search', id: 'search', placeholder: GFB.plain('Search name', 'பெயர் தேடு'), autocomplete: 'off', 'aria-label': 'Search name' });
    var listBox = h('div', { class: 'list' });
    root.appendChild(h('div', { class: 'screen' },
      h('button', { type: 'button', class: 'btn btn-green btn-huge btn-block', id: 'add-customer-btn', onclick: function () {
        openForm().then(function (c) { if (c) GFB.go('customer/' + c.id); });
      } }, '➕ ', bi('ADD NEW BUYER', 'புதிய வாடிக்கையாளர்')),
      search, listBox));

    return Promise.all([GFB.Data.load(), GFB.Flow.listDrafts()]).then(function (r) {
      var d = r[0], drafts = r[1];
      var all = Object.keys(d.ledger.byCustomer).map(function (k) { return d.ledger.byCustomer[k]; })
        .sort(function (a, b) { return a.customer.name.localeCompare(b.customer.name); });
      function paint() {
        GFB.clear(listBox);
        var rows = all.filter(function (L) { return Core.customerMatches(L.customer, search.value); });
        if (!rows.length) {
          listBox.appendChild(h('div', { class: 'empty' }, all.length ? bi('No one found', 'யாரும் இல்லை') :
            bi('Tap the green button to add your first buyer', 'பச்சை பட்டனை தொட்டு முதல் வாடிக்கையாளரை சேர்க்கவும்')));
          return;
        }
        rows.forEach(function (L) { listBox.appendChild(buyerCard(L, !!drafts[L.customer.id])); });
      }
      paint();
      search.addEventListener('input', paint);
    });
  }

  // --------------------------------------------- SCREEN: one customer
  function guavaButton(type, rate, cid) {
    return h('button', { type: 'button', class: 'guava-big ' + type, id: 'btn-' + type, onclick: function () { GFB.go('buy/' + type, { c: cid }); } },
      h('img', { class: 'gimg', src: 'assets/img/guava-' + type + '.svg', alt: type === 'red' ? 'Red guava' : 'White guava' }),
      GFB.typeBi(type),
      h('span', { class: 'gb-rate' }, money(rate) + ' / KG'));
  }

  /** WHICH DAY?  TODAY / YESTERDAY / CHOOSE DATE  (stored in this customer's unfinished sale) */
  function dayChooser(draft, d) {
    var F = GFB.Flow, cur = draft.date || Core.today(), word = F.dayWord(cur);
    var picker = h('input', { type: 'date', class: 'txt', id: 'pick-date', max: Core.today(), min: Core.addDays(Core.today(), -F.MAX_DAYS_BACK), value: cur, hidden: word !== null });
    function set(v) {
      if (!F.validEntryDate(v)) { UI.toast(bi('Invalid date', 'தவறான தேதி'), 'bad'); return; }
      F.setDraftDate(draft, v, d.snap.priceHistory).then(GFB.refresh);
    }
    picker.addEventListener('change', function () { if (picker.value) set(picker.value); });
    function chip(label, on, id, fn) { return h('button', { type: 'button', class: 'chip day-chip' + (on ? ' on' : ''), id: id, onclick: fn }, label); }
    return h('div', { class: 'card day-card-choose' + (word === 'today' ? '' : ' past') },
      h('div', { class: 'big-q small' }, '📅 ', bi('WHICH DAY?', 'எந்த நாள்?')),
      h('div', { class: 'chips day-chips' },
        chip(bi('TODAY', 'இன்று'), word === 'today', 'day-today', function () { set(Core.today()); }),
        chip(bi('YESTERDAY', 'நேற்று'), word === 'yesterday', 'day-yesterday', function () { set(Core.addDays(Core.today(), -1)); }),
        chip(bi('CHOOSE DATE', 'தேதி தேர்வு'), word === null, 'day-pick', function () { picker.hidden = false; try { picker.showPicker(); } catch (e) { picker.focus(); } })),
      picker,
      h('div', { class: 'day-now', id: 'day-now' }, GFB.Flow.dateBi(draft.date)));
  }

  /** Last thing written for this customer, so a wrong number is easy to spot. */
  function lastEntryCard(L) {
    var list = L.entries.filter(function (e) { return !e.void; });
    if (!list.length) return null;
    var e = list[list.length - 1];
    var date = e.kind === 'sale' ? e.sale.date : e.payment.date;
    var lines = e.kind === 'sale' ? e.items.map(function (it) {
      return h('div', { class: 'kv' }, h('span', null, h('span', { class: 'dot ' + it.type }), GFB.typeBi(it.type), ' ' + Core.formatKg(it.weightGrams) + ' KG'), h('b', null, money(it.totalPaise)));
    }) : [];
    var got = e.kind === 'sale' ? e.paid : e.amount;
    return h('div', { class: 'card last-card', id: 'last-entry' },
      h('div', { class: 'sub-title' }, bi('LAST ENTRY', 'கடைசி பதிவு'), ' · ', GFB.Flow.dateBi(date)),
      lines,
      h('div', { class: 'kv paid' }, h('span', null, bi('Received', 'வாங்கியது')), h('b', null, money(got))),
      h('button', { type: 'button', class: 'btn btn-small btn-ghost btn-block', id: 'last-edit', onclick: function () {
        (e.kind === 'sale' ? GFB.Edit.sale(e.sale.id) : GFB.Edit.payment(e.payment.id)).then(function (ch) { if (ch) GFB.refresh(); });
      } }, '✏ ', bi('WRONG? EDIT', 'தவறா? திருத்து')));
  }

  /** The ✏ pen next to a balance: type the correct balance, see old -> new, SAVE. */
  function openPenDialog(cid) {
    return new Promise(function (resolve) {
      GFB.Data.load().then(function (d) {
        var L = d.ledger.byCustomer[cid];
        if (!L) { resolve(false); return; }
        var changed = false;
        var errBox = h('div', { class: 'errbox', hidden: true });
        var after = h('b', { id: 'pen-after' }, money(L.balance));
        var inp = UI.numInput({ kind: 'money', value: L.balance > 0 ? Core.paiseToInput(L.balance) : '', cls: 'recv-input', id: 'pen-in', label: 'Correct balance', placeholder: '0', onInput: function () {
          var v = parsed(); after.textContent = v === null ? '—' : money(v);
        } });
        function parsed() { var v = inp.value.trim() === '' ? 0 : Core.parseMoney(inp.value); return (v === null || v > MAX_OPENING) ? null : v; }
        UI.modal({
          title: bi('CORRECT THE BALANCE', 'பாக்கியை திருத்து'),
          onClose: function () { resolve(changed); },
          body: h('div', { class: 'form' },
            h('div', { class: 'who-bar' }, h('b', null, L.customer.name), h('span', null, '  📍 ' + L.customer.place)),
            h('div', { class: 'kv' }, h('span', null, bi('Balance now', 'இப்போ பாக்கி')), h('b', null, money(L.balance))),
            h('label', { class: 'field', for: 'pen-in' }, h('span', { class: 'lbl' }, bi('CORRECT BALANCE', 'சரியான பாக்கி')), h('div', { class: 'wbox' }, h('span', { class: 'unit rs' }, '₹'), inp)),
            h('div', { class: 'kv strong' }, h('span', null, bi('Balance after saving', 'சேமித்த பின் பாக்கி')), after),
            h('div', { class: 'info-box' }, bi('Only the old-notebook amount is corrected. Sales and payments stay as they are.', 'பழைய நோட்டு பாக்கி மட்டும் திருத்தப்படும். விற்பனை, பணம் மாறாது.')),
            errBox),
          actions: [
            { label: bi('Cancel', 'வேண்டாம்'), cls: 'btn-ghost' },
            { label: bi('SAVE', 'சேமி'), cls: 'btn-primary', onClick: function () {
              var v = parsed();
              if (v === null) { UI.showErrors(errBox, [{ en: 'Invalid amount', ta: 'தொகை தவறு' }]); return false; }
              return setBalance(cid, v).then(function () { changed = true; UI.toast(bi('Balance corrected', 'பாக்கி திருத்தப்பட்டது')); }, function (e) {
                if (e.code === 'too-low') UI.showErrors(errBox, [{ en: 'Cannot go below ' + money(e.min) + ' here. Use MONEY RECEIVED or CORRECT A MISTAKE.', ta: money(e.min) + '-க்கு கீழே இங்கே குறைக்க முடியாது. "பணம் வாங்கினேன்" அல்லது "தவறு திருத்து" பயன்படுத்துங்க.' }]);
                else UI.errorToast(e);
                return false;
              });
            } }
          ]
        });
        setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) { /* ignore */ } }, 120);
      }).catch(function (e) { UI.errorToast(e); resolve(false); });
    });
  }

  /** One day in the account: what he bought (red / white kg × rate), money given, balance after. */
  function dayCard(date, list) {
    var today = Core.today(), word = date === today ? bi('TODAY', 'இன்று') : date === Core.addDays(today, -1) ? bi('YESTERDAY', 'நேற்று') : null;
    var w = Core.weekday(date), rows = [], got = 0, bought = 0;
    list.forEach(function (e) {
      if (e.kind === 'sale') {
        e.items.forEach(function (it) {
          bought += it.totalPaise;
          rows.push(h('div', { class: 'tl-row ' + it.type },
            h('span', { class: 'tl-ic' }, h('span', { class: 'dot ' + it.type })),
            h('span', { class: 'tl-txt' }, GFB.typeBi(it.type), h('small', null, Core.formatKg(it.weightGrams) + ' KG × ' + money(it.pricePaise))),
            h('b', { class: 'tl-amt' }, money(it.totalPaise))));
        });
        if (e.paid) got += e.paid;
      } else got += e.amount;
    });
    if (got) rows.push(h('div', { class: 'tl-row got' }, h('span', { class: 'tl-ic' }, '💰'), h('span', { class: 'tl-txt' }, bi('Money received', 'வாங்கிய பணம்')), h('b', { class: 'tl-amt' }, '− ' + money(got))));
    var bal = list[list.length - 1].balanceAfter;
    return h('div', { class: 'tl-day', 'data-day': date },
      h('div', { class: 'tl-head' }, h('span', { class: 'tl-date' }, '📅 ', h('b', null, Core.formatDate(date))), h('span', { class: 'tl-wd' }, word || bi(w.en, w.ta))),
      rows,
      h('div', { class: 'tl-foot' }, h('span', null, bi('Balance after this day', 'அன்றைய பாக்கி')), h('b', { class: bal > 0 ? 'owe-txt' : 'good' }, money(Math.abs(bal)) + (bal < 0 ? ' ' + GFB.plain('advance', 'முன்பணம்') : ''))));
  }

  function viewAccount(root, params) {
    var id = params.id;
    var box = h('div', { class: 'screen acct-v2' });
    root.appendChild(box);
    return Promise.all([GFB.Data.load(), GFB.Flow.loadDraft(id)]).then(function (r) {
      var d = r[0], draft = r[1], L = d.ledger.byCustomer[id];
      if (!L) { box.appendChild(h('div', { class: 'empty' }, bi('Customer not found', 'வாடிக்கையாளர் இல்லை'))); return; }
      var c = L.customer, bal = L.balance;
      var st = bal > 0 ? 'owe' : bal < 0 ? 'adv' : 'clear';

      // ---- who + balance (with the small pen)
      box.appendChild(h('div', { class: 'profile-card ' + st },
        h('div', { class: 'pc-top' },
          h('div', { class: 'avatar big', 'aria-hidden': 'true' }, (c.name || '?').trim().charAt(0).toUpperCase()),
          h('div', { class: 'pc-who' },
            h('h2', { class: 'acct-name', id: 'cust-name' }, c.name),
            h('div', { class: 'pc-place', id: 'cust-place' }, '📍 ' + c.place),
            c.phone ? h('a', { class: 'pc-place', href: 'tel:' + c.phone.replace(/[^\d+]/g, '') }, '📞 ' + c.phone) : null),
          h('button', { type: 'button', class: 'pen-btn', id: 'edit-customer-btn', 'aria-label': 'Edit name / village', onclick: function () {
            openForm({ customer: c }).then(function (x) { if (x) GFB.refresh(); });
          } }, '✏')),
        h('div', { class: 'pc-bal' },
          h('div', { class: 'pc-bal-label' }, bal < 0 ? bi('ADVANCE', 'முன்பணம்') : bi('BALANCE', 'பாக்கி')),
          h('div', { class: 'pc-bal-row' },
            h('div', { class: 'pc-bal-amt', id: 'prev-balance' }, money(Math.abs(bal))),
            h('button', { type: 'button', class: 'pen-btn light', id: 'btn-edit-balance', 'aria-label': 'Correct the balance', onclick: function () {
              openPenDialog(id).then(function (ch) { if (ch) GFB.refresh(); });
            } }, '✏'))),
        todayLine(L)));

      // ---- the jobs for this person
      function act(cls, icon, en, ta, idd, go) {
        return h('button', { type: 'button', class: 'act-tile ' + cls, id: idd, onclick: go }, h('span', { class: 'at-icon' }, icon), bi(en, ta));
      }
      box.appendChild(h('div', { class: 'act-grid' },
        act('sale', '🛒', 'GUAVA SOLD', 'கொய்யா கொடுத்தேன்', 'btn-speak', function () { GFB.go('do/sale', { c: id }); }),
        act('pay', '💰', 'MONEY RECEIVED', 'பணம் வாங்கினேன்', 'btn-speak-pay', function () { GFB.go('do/pay', { c: id }); }),
        act('fix', '✏', 'CORRECT A MISTAKE', 'தவறு திருத்து', 'btn-fix', function () { GFB.go('do/fix', { c: id }); }),
        act('hist', '📒', 'FULL HISTORY', 'முழு கணக்கு', 'btn-history', function () { GFB.go('history/' + id); })));

      if (draft.lines.length) {
        var rows = draft.lines.map(function (l) {
          return h('div', { class: 'kv' }, h('span', null, h('span', { class: 'dot ' + l.type }), GFB.typeBi(l.type), ' ' + Core.formatKg(Core.parseWeight(l.weight) || 0) + ' KG'), h('b', null, money(GFB.Flow.lineAmount(l))));
        });
        box.appendChild(h('div', { class: 'card draft-card' },
          h('div', { class: 'sub-title' }, '📝 ', bi('Not saved yet', 'இன்னும் சேமிக்கவில்லை')),
          rows,
          h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'continue-draft', onclick: function () { GFB.go('pay', { c: id }); } }, bi('CONTINUE', 'தொடர்')),
          h('button', { type: 'button', class: 'btn btn-small btn-danger-ghost btn-block', id: 'discard-draft', onclick: function () {
            UI.confirm({ title: bi('Throw away this list?', 'இந்த பட்டியலை நீக்கவா?'), body: h('p', null, bi('Nothing will be saved.', 'எதுவும் சேமிக்கப்படாது.')), danger: true, yesLabel: bi('Yes, throw away', 'ஆம், நீக்கு') })
              .then(function (ok) { if (ok) GFB.Flow.clearDraft(id).then(GFB.refresh); });
          } }, bi('Throw away', 'நீக்கு'))));
      }

      // ---- day by day: when they bought, how much, money given, balance
      var act2 = L.entries.filter(function (e) { return !e.void; });
      var byDay = {}, days = [];
      act2.forEach(function (e) { var dt = e.kind === 'sale' ? e.sale.date : e.payment.date; if (!byDay[dt]) { byDay[dt] = []; days.push(dt); } byDay[dt].push(e); });
      days.sort().reverse();
      var tl = h('div', { class: 'timeline', id: 'cust-timeline' });
      box.appendChild(h('div', { class: 'sec-title' }, '🗓 ', bi('WHEN THEY BOUGHT / PAID', 'எப்போ வாங்கினாங்க, எவ்வளவு கொடுத்தாங்க')));
      box.appendChild(tl);
      var shown = 0;
      function more() {
        days.slice(shown, shown + 10).forEach(function (dt) { tl.appendChild(dayCard(dt, byDay[dt])); });
        shown += 10;
        moreBtn.hidden = shown >= days.length;
      }
      var moreBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-big btn-block', id: 'tl-more', onclick: more }, '⬇ ', bi('SHOW OLDER DAYS', 'பழைய நாட்கள்'));
      if (!days.length) tl.appendChild(h('div', { class: 'empty' }, bi('Nothing written yet', 'இன்னும் எதுவும் இல்லை')));
      if (L.opening) box.appendChild(h('div', { class: 'tl-opening' }, '📓 ', bi('Old notebook balance', 'பழைய நோட்டு பாக்கி'), ': ', h('b', null, money(L.opening))));
      if (L.fix) box.appendChild(h('div', { class: 'tl-opening' }, '✏ ', bi('Balance corrected with the pen', 'பேனாவால் பாக்கி திருத்தம்'), ': ', h('b', null, money(L.fix))));
      box.appendChild(moreBtn);
      more();

      // ---- the older picture buttons (red / white) still work, folded away
      var onDay = draft.date || Core.today();
      var manual = h('details', { class: 'manual-box', id: 'manual-box' },
        h('summary', null, '👆 ', bi('Old way: tap the guava picture', 'பழைய முறை: கொய்யா படத்தை தொடு')),
        dayChooser(draft, d),
        guavaButton('red', Core.priceAt(d.snap.priceHistory, 'red', onDay), id),
        guavaButton('white', Core.priceAt(d.snap.priceHistory, 'white', onDay), id),
        h('button', { type: 'button', class: 'btn btn-green btn-big btn-block', id: 'btn-money-only', onclick: function () { GFB.go('pay', { c: id }); } },
          '💰 ', bi('MONEY RECEIVED ONLY', 'பணம் மட்டும் வாங்கினேன்')),
        h('button', { type: 'button', class: 'btn btn-small btn-ghost btn-block', id: 'btn-starting', onclick: function () { openBalanceDialog(id).then(function (ch) { if (ch) GFB.refresh(); }); } },
          '📓 ', bi('EDIT OLD NOTEBOOK BALANCE', 'பழைய நோட்டு பாக்கி மாற்று')));
      if (draft.date && draft.date !== Core.today()) manual.open = true;
      box.appendChild(manual);
    });
  }

  /**
   * The pen next to a balance: make the balance shown = target (paise) by correcting the
   * STARTING balance (old notebook amount). Sales and payments are never touched.
   * Resolves {before, after, opening}; rejects with code 'too-low' when the starting balance
   * would have to go below zero (then the money / sale itself is wrong -> use MONEY or CORRECT A MISTAKE).
   */
  function setBalance(cid, targetPaise) {
    return GFB.Data.load().then(function (d) {
      var L = d.ledger.byCustomer[cid];
      if (!L) throw new Error('Customer not found');
      if (!Number.isInteger(targetPaise) || targetPaise < 0 || targetPaise > MAX_OPENING) { var e0 = new Error('Invalid amount'); e0.code = 'bad'; throw e0; }
      // old-notebook amount + pen correction together move by the difference; the notebook amount never goes below 0
      var opening = Core.openingOf(L.customer), fix = Core.balanceFixOf(L.customer);
      var sum = opening + fix + (targetPaise - L.balance);
      var nOpen = sum >= 0 ? sum : 0, nFix = sum >= 0 ? 0 : sum;
      if (targetPaise === L.balance) return { before: L.balance, after: L.balance, opening: opening };
      var now = Date.now();
      return DB.run(['customers', 'auditLogs'], 'readwrite', function (t) {
        return t.get('customers', cid).then(function (cur) {
          var rec = Object.assign({}, cur, { openingPaise: nOpen, balanceFixPaise: nFix, updatedAt: now });
          return t.put('customers', rec).then(function () {
            return DB.audit(t, 'edit-opening', 'customer', cid, { openingPaise: opening, balanceFixPaise: fix }, { openingPaise: nOpen, balanceFixPaise: nFix }, 'balance corrected with the pen (' + L.balance + ' -> ' + targetPaise + ')');
          });
        });
      }).then(function () { return { before: L.balance, after: targetPaise, opening: nOpen }; });
    });
  }

  /** Used by the voice assistant: add a customer with name + village. */
  function create(name, place, openingPaise) { return save({ name: String(name).trim(), place: String(place).trim(), phone: '', opening: openingPaise > 0 ? openingPaise : 0 }, null); }

  GFB.Customers = { create: create, setBalance: setBalance, openPenDialog: openPenDialog, todayLine: todayLine, openForm: openForm, openBalanceDialog: openBalanceDialog, viewList: viewList, viewAccount: viewAccount };
})();
