/* GUAVA FARM - edit.js
 * EDIT a past sale or payment. Nothing is silently deleted: "cancel" keeps the record
 * (struck through, not counted) and can be brought back. Old values go to the correction log.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, DB = GFB.DB, UI = GFB.UI;
  var money = Core.formatMoney;

  function setStatus(store, id, makeVoid, entity) {
    var now = Date.now();
    return DB.run([store, 'auditLogs'], 'readwrite', function (t) {
      return t.get(store, id).then(function (cur) {
        var next = Object.assign({}, cur, { status: makeVoid ? 'void' : 'active', updatedAt: now, voidedAt: makeVoid ? now : null });
        return t.put(store, next).then(function () { return DB.audit(t, makeVoid ? 'void' : 'restore', entity, id, cur, next); });
      });
    });
  }

  function confirmCancel(isVoid, summary) {
    return UI.confirm({
      title: isVoid ? bi('Bring this back?', 'இதை மீண்டும் சேர்க்கவா?') : bi('Cancel this entry?', 'இந்த பதிவை ரத்து செய்யவா?'),
      body: h('div', null, h('p', { class: 'lead' }, summary),
        h('p', { class: 'muted' }, isVoid
          ? bi('It will count in the balance again.', 'மீண்டும் பாக்கியில் சேரும்.')
          : bi('It will NOT count in the balance. It stays in the history and can be brought back.', 'பாக்கியில் சேராது. கணக்கில் இருக்கும்; மீண்டும் சேர்க்கலாம்.'))),
      danger: !isVoid,
      yesLabel: isVoid ? bi('Yes, bring back', 'ஆம், சேர்') : bi('Yes, cancel it', 'ஆம், ரத்து செய்')
    });
  }

  function balanceLine(label, node) {
    return h('div', { class: 'kv strong' }, h('span', null, label), node);
  }

  // =========================================================== EDIT A SALE
  function sale(saleId) {
    return new Promise(function (resolve) {
      GFB.Data.load().then(function (d) {
        var s = d.snap.sales.filter(function (x) { return x.id === saleId; })[0];
        if (!s) { UI.toast(bi('Not found', 'கிடைக்கவில்லை'), 'bad'); resolve(false); return; }
        var items = d.snap.saleItems.filter(function (i) { return i.saleId === saleId; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
        var cust = d.ledger.byCustomer[s.customerId].customer;
        var isVoid = s.status === 'void';
        var changed = false;
        var errBox = h('div', { class: 'errbox', hidden: true });

        var work = items.map(function (i) { return { id: i.id, type: i.type, weight: Core.formatKg(i.weightGrams), price: Core.paiseToInput(i.pricePaise) }; });
        var dateIn = h('input', { type: 'date', class: 'txt', id: 'edit-date', max: Core.today(), value: s.date });
        var paidIn = UI.numInput({ kind: 'money', value: Core.paiseToInput(s.paidPaise), cls: 'recv-input', id: 'edit-paid', label: 'Money received', onInput: preview });
        var linesBox = h('div', { class: 'lines' });
        var totalEl = h('b', { id: 'edit-total' }, '₹0');
        var balEl = h('b', { id: 'edit-balance' }, '—');

        function read() {
          var lines = work.map(function (l) { return { id: l.id, type: l.type, weightGrams: Core.parseWeight(l.weight), pricePaise: Core.parseMoney(l.price) }; });
          var errs = Core.validateSaleLines(lines).errors.slice();
          var paid = paidIn.value.trim() === '' ? 0 : Core.parseMoney(paidIn.value);
          if (paid === null) errs.push({ en: 'Invalid money amount', ta: 'பணத் தொகை தவறு' });
          if (!Core.isDateStr(dateIn.value) || dateIn.value > Core.today()) errs.push({ en: 'Invalid date', ta: 'தவறான தேதி' });
          return { errs: errs, lines: lines, paid: paid, date: dateIn.value };
        }
        function build(f) {
          var ts = f.date === s.date ? s.timestamp : Core.tsOnDate(f.date, s.timestamp);
          return Core.makeSaleRecords({ saleId: s.id, customerId: s.customerId, date: f.date, timestamp: ts, lines: f.lines, paidPaise: f.paid, paidMethod: s.paidMethod || 'cash', notes: s.notes || '' });
        }
        function preview() {
          var f = read();
          if (f.errs.length) { totalEl.textContent = '—'; balEl.textContent = '—'; return; }
          var recs = build(f);
          var snap2 = {
            customers: d.snap.customers, payments: d.snap.payments,
            sales: d.snap.sales.filter(function (x) { return x.id !== s.id; }).concat([Object.assign({}, s, recs.sale)]),
            saleItems: d.snap.saleItems.filter(function (i) { return i.saleId !== s.id; }).concat(recs.items)
          };
          totalEl.textContent = money(recs.sale.totalPaise);
          balEl.textContent = money(Core.buildLedger(snap2).byCustomer[s.customerId].balance);
        }
        function paint() {
          GFB.clear(linesBox);
          work.forEach(function (l, idx) {
            var w = UI.numInput({ kind: 'weight', value: l.weight, cls: 'weight-input', label: 'KG', onInput: function (v) { l.weight = v; preview(); } });
            w.setAttribute('data-edit-weight', idx);
            var p = UI.numInput({ kind: 'money', value: l.price, label: 'Rate', onInput: function (v) { l.price = v; preview(); } });
            p.setAttribute('data-edit-price', idx);
            linesBox.appendChild(h('div', { class: 'edit-card ' + l.type },
              h('div', { class: 'type-head small ' + l.type }, h('span', { class: 'dot big ' + l.type }), GFB.typeBi(l.type)),
              h('label', { class: 'field' }, h('span', { class: 'lbl' }, bi('How many KG?', 'எத்தனை கிலோ?')), w),
              h('label', { class: 'field' }, h('span', { class: 'lbl' }, bi('Rate ₹ per KG', 'விலை ₹ ஒரு கிலோ')), p),
              work.length > 1 ? h('button', { type: 'button', class: 'btn btn-small btn-danger-ghost', 'data-remove-line': idx, onclick: function () { work.splice(idx, 1); paint(); preview(); } }, '🗑 ', bi('Remove this guava', 'இந்த கொய்யாவை நீக்கு')) : null));
          });
        }
        paint(); preview();
        dateIn.addEventListener('change', preview);

        function onSave() {
          var f = read();
          UI.showErrors(errBox, f.errs);
          if (f.errs.length) return false;
          var recs = build(f);
          return saveSale(s, recs).then(function () {
            changed = true;
            UI.toast(bi('Corrected', 'திருத்தப்பட்டது'));
          });
        }

        var body, actions = [{ label: bi('Close', 'மூடு'), cls: 'btn-ghost' }];
        if (isVoid) {
          body = h('div', null, h('div', { class: 'void-note' }, '⛔ ', bi('This entry is cancelled', 'இந்த பதிவு ரத்து செய்யப்பட்டது')),
            items.map(function (i) {
              return h('div', { class: 'tr ' + i.type }, h('div', { class: 'tr-top' }, h('span', { class: 'tr-name' }, h('span', { class: 'dot ' + i.type }), GFB.typeBi(i.type)), h('b', { class: 'tr-amt' }, money(i.totalPaise))),
                h('div', { class: 'tr-sub' }, Core.formatKg(i.weightGrams) + ' KG × ' + money(i.pricePaise)));
            }));
        } else {
          body = h('div', { class: 'form' },
            h('div', { class: 'who-bar' }, h('b', null, cust.name), h('span', null, '  📍 ' + cust.place)),
            h('label', { class: 'field' }, h('span', { class: 'lbl' }, bi('Date', 'தேதி')), dateIn),
            linesBox,
            h('label', { class: 'field' }, h('span', { class: 'lbl' }, bi('Money received that day ₹', 'அன்று வாங்கிய பணம் ₹')), paidIn),
            h('div', { class: 'card' },
              h('div', { class: 'kv' }, h('span', null, bi('Amount of this sale', 'இந்த விற்பனை தொகை')), totalEl),
              balanceLine(bi('Balance after correction', 'திருத்திய பின் பாக்கி'), balEl)),
            errBox);
          actions.push({ label: bi('SAVE', 'சேமிக்க'), cls: 'btn-primary', onClick: onSave });
        }
        actions.push({
          label: isVoid ? bi('BRING BACK', 'மீண்டும் சேர்') : bi('CANCEL THIS ENTRY', 'இந்த பதிவை ரத்து செய்'),
          cls: isVoid ? 'btn-green' : 'btn-danger',
          onClick: function () {
            return confirmCancel(isVoid, cust.name + ' – ' + Core.formatDate(s.date) + ' – ' + money(s.totalPaise)).then(function (ok) {
              if (!ok) return false;
              return setStatus('sales', s.id, !isVoid, 'sale').then(function () {
                changed = true;
                UI.toast(isVoid ? bi('Brought back', 'மீண்டும் சேர்க்கப்பட்டது') : bi('Cancelled', 'ரத்து செய்யப்பட்டது'));
              });
            });
          }
        });
        UI.modal({ full: true, title: bi('EDIT', 'திருத்து'), body: body, actions: actions, onClose: function () { resolve(changed); } });
      }).catch(function (e) { UI.errorToast(e); resolve(false); });
    });
  }

  function saveSale(oldSale, recs) {
    var now = Date.now();
    return DB.run(['sales', 'saleItems', 'auditLogs'], 'readwrite', function (t) {
      return t.get('sales', oldSale.id).then(function (cur) {
        var next = Object.assign({}, cur, {
          date: recs.sale.date, timestamp: recs.sale.timestamp, totalPaise: recs.sale.totalPaise,
          paidPaise: recs.sale.paidPaise, updatedAt: now, editCount: (cur.editCount || 0) + 1
        });
        return t.byIndex('saleItems', 'saleId', oldSale.id).then(function (existing) {
          var keepIds = {};
          recs.items.forEach(function (it) { keepIds[it.id] = true; });
          return Promise.all(existing.filter(function (e) { return !keepIds[e.id]; }).map(function (e) { return t.del('saleItems', e.id); }))
            .then(function () {
              return Promise.all(recs.items.map(function (it) { if (cur.demo) it.demo = true; return t.put('saleItems', it); }));
            })
            .then(function () { return t.put('sales', next); })
            .then(function () { return DB.audit(t, 'edit', 'sale', cur.id, { sale: cur, items: existing }, { sale: next, items: recs.items }); });
        });
      });
    });
  }

  // ======================================================== EDIT A PAYMENT
  function payment(paymentId) {
    return new Promise(function (resolve) {
      GFB.Data.load().then(function (d) {
        var p = d.snap.payments.filter(function (x) { return x.id === paymentId; })[0];
        if (!p) { UI.toast(bi('Not found', 'கிடைக்கவில்லை'), 'bad'); resolve(false); return; }
        var cust = d.ledger.byCustomer[p.customerId].customer;
        var isVoid = p.status === 'void';
        var changed = false;
        var errBox = h('div', { class: 'errbox', hidden: true });
        var amtIn = UI.numInput({ kind: 'money', value: Core.paiseToInput(p.amountPaise), cls: 'recv-input', id: 'edit-pay-amount', label: 'Money received', onInput: preview });
        var dateIn = h('input', { type: 'date', class: 'txt', id: 'edit-pay-date', max: Core.today(), value: p.date });
        var balEl = h('b', { id: 'edit-balance' }, '—');

        function read() {
          var errs = [], amt = Core.parseMoney(amtIn.value);
          if (amt === null || amt <= 0) errs.push({ en: 'Please enter the money received', ta: 'வாங்கிய பணத்தை உள்ளிடவும்' });
          if (!Core.isDateStr(dateIn.value) || dateIn.value > Core.today()) errs.push({ en: 'Invalid date', ta: 'தவறான தேதி' });
          return { errs: errs, amt: amt, date: dateIn.value };
        }
        function next(f) {
          return Object.assign({}, p, { amountPaise: f.amt, date: f.date, timestamp: f.date === p.date ? p.timestamp : Core.tsOnDate(f.date, p.timestamp) });
        }
        function preview() {
          var f = read();
          if (f.errs.length) { balEl.textContent = '—'; return; }
          var snap2 = { customers: d.snap.customers, sales: d.snap.sales, saleItems: d.snap.saleItems,
            payments: d.snap.payments.filter(function (x) { return x.id !== p.id; }).concat([next(f)]) };
          balEl.textContent = money(Core.buildLedger(snap2).byCustomer[p.customerId].balance);
        }
        preview();
        dateIn.addEventListener('change', preview);

        function onSave() {
          var f = read();
          UI.showErrors(errBox, f.errs);
          if (f.errs.length) return false;
          var n = next(f), now = Date.now();
          return DB.run(['payments', 'auditLogs'], 'readwrite', function (t) {
            return t.get('payments', p.id).then(function (cur) {
              var rec = Object.assign({}, cur, { amountPaise: n.amountPaise, date: n.date, timestamp: n.timestamp, updatedAt: now, editCount: (cur.editCount || 0) + 1 });
              return t.put('payments', rec).then(function () { return DB.audit(t, 'edit', 'payment', cur.id, cur, rec); });
            });
          }).then(function () { changed = true; UI.toast(bi('Corrected', 'திருத்தப்பட்டது')); });
        }

        var body, actions = [{ label: bi('Close', 'மூடு'), cls: 'btn-ghost' }];
        if (isVoid) {
          body = h('div', null, h('div', { class: 'void-note' }, '⛔ ', bi('This entry is cancelled', 'இந்த பதிவு ரத்து செய்யப்பட்டது')),
            h('p', { class: 'lead' }, h('b', null, money(p.amountPaise)), ' – ' + Core.formatDate(p.date)));
        } else {
          body = h('div', { class: 'form' },
            h('div', { class: 'who-bar' }, h('b', null, cust.name), h('span', null, '  📍 ' + cust.place)),
            h('label', { class: 'field' }, h('span', { class: 'lbl' }, bi('Money received ₹', 'வாங்கிய பணம் ₹')), amtIn),
            h('label', { class: 'field' }, h('span', { class: 'lbl' }, bi('Date', 'தேதி')), dateIn),
            h('div', { class: 'card' }, balanceLine(bi('Balance after correction', 'திருத்திய பின் பாக்கி'), balEl)),
            errBox);
          actions.push({ label: bi('SAVE', 'சேமிக்க'), cls: 'btn-primary', onClick: onSave });
        }
        actions.push({
          label: isVoid ? bi('BRING BACK', 'மீண்டும் சேர்') : bi('CANCEL THIS ENTRY', 'இந்த பதிவை ரத்து செய்'),
          cls: isVoid ? 'btn-green' : 'btn-danger',
          onClick: function () {
            return confirmCancel(isVoid, cust.name + ' – ' + money(p.amountPaise) + ' – ' + Core.formatDate(p.date)).then(function (ok) {
              if (!ok) return false;
              return setStatus('payments', p.id, !isVoid, 'payment').then(function () {
                changed = true;
                UI.toast(isVoid ? bi('Brought back', 'மீண்டும் சேர்க்கப்பட்டது') : bi('Cancelled', 'ரத்து செய்யப்பட்டது'));
              });
            });
          }
        });
        UI.modal({ full: true, title: bi('EDIT', 'திருத்து'), body: body, actions: actions, onClose: function () { resolve(changed); } });
      }).catch(function (e) { UI.errorToast(e); resolve(false); });
    });
  }

  // ============================================ changes without a dialog (used by the step-by-step screens)
  /**
   * Change a saved sale. ch: {red: grams, white: grams, paid: paise} - only the given parts change.
   * A guava set to 0 is removed; if no guava is left the sale is cancelled (kept in history, not counted).
   */
  function updateSale(saleId, ch) {
    return GFB.Data.load().then(function (d) {
      var s = d.snap.sales.filter(function (x) { return x.id === saleId; })[0];
      if (!s) throw new Error('Sale not found');
      var items = d.snap.saleItems.filter(function (i) { return i.saleId === saleId; });
      var lines = [];
      ['red', 'white'].forEach(function (t) {
        var it = items.filter(function (i) { return i.type === t; })[0];
        var g = ch[t] !== undefined && ch[t] !== null ? ch[t] : (it ? it.weightGrams : 0);
        if (g > 0) lines.push({ id: it ? it.id : undefined, type: t, weightGrams: g, pricePaise: it ? it.pricePaise : Core.priceAt(d.snap.priceHistory, t, s.date) });
      });
      if (!lines.length) return setStatus('sales', saleId, true, 'sale').then(function () { return { cancelled: true }; });
      var recs = Core.makeSaleRecords({
        saleId: s.id, customerId: s.customerId, date: s.date, timestamp: s.timestamp, lines: lines,
        paidPaise: ch.paid !== undefined && ch.paid !== null ? ch.paid : (s.paidPaise || 0), paidMethod: s.paidMethod || 'cash', notes: s.notes || ''
      });
      return saveSale(s, recs).then(function () { return { cancelled: false }; });
    });
  }
  /** Change the amount of a saved payment. */
  function updatePayment(paymentId, amountPaise) {
    var now = Date.now();
    return DB.run(['payments', 'auditLogs'], 'readwrite', function (t) {
      return t.get('payments', paymentId).then(function (cur) {
        if (!cur) throw new Error('Payment not found');
        var rec = Object.assign({}, cur, { amountPaise: amountPaise, updatedAt: now, editCount: (cur.editCount || 0) + 1 });
        return t.put('payments', rec).then(function () { return DB.audit(t, 'edit', 'payment', cur.id, cur, rec, 'changed by voice / steps'); });
      });
    });
  }
  /** Cancel a sale or payment (kept in history, struck through, can be brought back). */
  function cancelEntry(kind, id) { return setStatus(kind === 'sale' ? 'sales' : 'payments', id, true, kind); }

  GFB.Edit = { sale: sale, payment: payment, updateSale: updateSale, updatePayment: updatePayment, cancelEntry: cancelEntry };
})();
