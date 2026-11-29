/* GUAVA FARM - history.js
 * FULL HISTORY of one customer: day by day, newest first.
 * Each day: what was bought, what was paid, and the balance carried forward.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, UI = GFB.UI;
  var money = Core.formatMoney;

  function entryDate(e) { return e.kind === 'sale' ? e.sale.date : e.payment.date; }

  function saleBlock(e, again) {
    var s = e.sale, isVoid = e.void;
    return h('div', { class: 'h-entry sale' + (isVoid ? ' void' : ''), 'data-sale': s.id },
      h('div', { class: 'h-time' }, Core.formatTime(s.timestamp)),
      isVoid ? h('div', { class: 'void-note' }, '⛔ ', bi('Cancelled', 'ரத்து செய்யப்பட்டது')) : null,
      e.items.map(function (it) {
        return h('div', { class: 'hl ' + it.type },
          h('div', { class: 'hl-name' }, h('span', { class: 'dot ' + it.type }), GFB.typeBi(it.type)),
          h('div', { class: 'hl-calc' }, Core.formatKg(it.weightGrams) + ' KG × ' + money(it.pricePaise) + ' = ', h('b', null, money(it.totalPaise))));
      }),
      (e.paid > 0) ? h('div', { class: 'hl-paid' }, bi('Received', 'வாங்கியது'), h('b', null, money(e.paid))) : null,
      h('button', { type: 'button', class: 'btn btn-small btn-ghost h-edit', 'data-edit': 'sale', onclick: function () { GFB.Edit.sale(s.id).then(function (ch) { if (ch) again(); }); } },
        '✏ ', bi('EDIT', 'திருத்து')));
  }

  function payBlock(e, again) {
    var p = e.payment, isVoid = e.void;
    return h('div', { class: 'h-entry pay' + (isVoid ? ' void' : ''), 'data-payment': p.id },
      h('div', { class: 'h-time' }, Core.formatTime(p.timestamp)),
      isVoid ? h('div', { class: 'void-note' }, '⛔ ', bi('Cancelled', 'ரத்து செய்யப்பட்டது')) : null,
      h('div', { class: 'hl-paid' }, bi('Received', 'வாங்கியது'), h('b', null, money(p.amountPaise))),
      h('button', { type: 'button', class: 'btn btn-small btn-ghost h-edit', 'data-edit': 'payment', onclick: function () { GFB.Edit.payment(p.id).then(function (ch) { if (ch) again(); }); } },
        '✏ ', bi('EDIT', 'திருத்து')));
  }

  function view(root, params) {
    var id = params.id;
    var box = h('div', { class: 'screen' });
    root.appendChild(box);

    function render() {
      return GFB.Data.load().then(function (d) {
        var L = d.ledger.byCustomer[id];
        GFB.clear(box);
        if (!L) { box.appendChild(h('div', { class: 'empty' }, bi('Customer not found', 'வாடிக்கையாளர் இல்லை'))); return; }
        var c = L.customer;
        box.appendChild(h('div', { class: 'card acct-head' },
          h('h2', { class: 'acct-name' }, c.name),
          h('div', { class: 'cc-place' }, '📍 ' + c.place),
          GFB.balanceChip(L.balance, true)));

        // group by day (entries are already in time order)
        var days = {}, order = [];
        L.entries.forEach(function (e) {
          var dt = entryDate(e);
          if (!days[dt]) { days[dt] = []; order.push(dt); }
          days[dt].push(e);
        });
        order.sort();
        order.reverse();
        if (!order.length && !L.opening) box.appendChild(h('div', { class: 'empty' }, bi('Nothing written yet', 'இன்னும் எதுவும் எழுதப்படவில்லை')));

        order.forEach(function (dt) {
          var es = days[dt], bought = 0, got = 0, last = null;
          es.forEach(function (e) {
            if (!e.void) {
              if (e.kind === 'sale') { bought += e.total; got += e.paid; } else got += e.amount;
            }
            last = e;
          });
          var w = Core.weekday(dt);
          var bal = last.balanceAfter;
          box.appendChild(h('div', { class: 'day-card', 'data-day': dt },
            h('div', { class: 'day-title' }, h('b', null, Core.formatDate(dt)), h('span', null, bi(w.en, w.ta))),
            es.map(function (e) { return e.kind === 'sale' ? saleBlock(e, render) : payBlock(e, render); }),
            h('div', { class: 'day-sum' },
              h('div', { class: 'kv' }, h('span', null, bi('TOTAL', 'மொத்தம்')), h('b', { class: 'ds-bought' }, money(bought))),
              h('div', { class: 'kv paid' }, h('span', null, bi('Received', 'வாங்கியது')), h('b', { class: 'ds-got' }, money(got))),
              h('div', { class: 'kv strong' }, h('span', null, bal < 0 ? bi('Advance', 'முன்பணம்') : bi('Remaining balance', 'மீதி பாக்கி')),
                h('b', { class: 'ds-bal ' + (bal > 0 ? 'owe-txt' : 'good') }, money(Math.abs(bal)))))));
        });

        // STARTING BALANCE (from the old notebook) - shown apart from sales and payments
        var fixes = d.snap.auditLogs.filter(function (a) { return a.entityId === id && a.action === 'edit-opening'; })
          .sort(function (a, b) { return a.timestamp - b.timestamp; });
        if (L.opening > 0 || fixes.length) {
          var lastFix = fixes[fixes.length - 1];
          box.appendChild(h('div', { class: 'day-card opening-card', id: 'opening-card' },
            h('div', { class: 'day-title' }, h('b', null, bi('STARTING BALANCE', 'ஆரம்ப பாக்கி')), h('span', { class: 'muted small' }, bi('From the old notebook', 'பழைய நோட்டிலிருந்து'))),
            h('div', { class: 'kv strong' }, h('span', null, bi('Amount', 'தொகை')), h('b', { id: 'opening-amount' }, money(L.opening))),
            L.fix ? h('div', { class: 'kv', id: 'balance-fix' }, h('span', null, bi('Corrected with the ✏ pen', '✏ பேனா திருத்தம்')), h('b', null, money(L.fix))) : null,
            lastFix ? h('div', { class: 'note', id: 'opening-fixed' }, '✔ ', bi('Corrected: ' + money(lastFix.before.openingPaise) + ' → ' + money(lastFix.after.openingPaise) + ' (' + Core.formatDate(Core.localDate(lastFix.timestamp)) + ')',
              'திருத்தம்: ' + money(lastFix.before.openingPaise) + ' → ' + money(lastFix.after.openingPaise) + ' (' + Core.formatDate(Core.localDate(lastFix.timestamp)) + ')')) : null,
            h('button', { type: 'button', class: 'btn btn-small btn-ghost h-edit', id: 'edit-opening', 'data-edit': 'opening', onclick: function () {
              GFB.Customers.openBalanceDialog(id).then(function (ch) { if (ch) render(); });
            } }, '✏ ', bi('EDIT', 'திருத்து'))));
        }
      }).catch(UI.errorToast);
    }
    return render();
  }

  GFB.History = { view: view };
})();
