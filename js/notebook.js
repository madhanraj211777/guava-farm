/* GUAVA FARM - notebook.js
 * Daily digital notebook: replaces the paper notebook.
 * Keeps TODAY'S SALES separate from MONEY COLLECTED for older balances.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, UI = GFB.UI;
  var money = Core.formatMoney;

  var state = { mode: 'today', from: Core.today(), to: Core.today(), q: '' };

  function saleBlock(r, onChanged) {
    var s = r.sale, total = r.total;
    var pend = Math.max(0, total - s.paidPaise);
    var extra = Math.max(0, s.paidPaise - total);
    var isVoid = s.status === 'void';
    var c = r.customer;
    return h('div', { class: 'nb-entry sale' + (isVoid ? ' void' : ''), 'data-sale': s.id },
      h('div', { class: 'nb-head' },
        h('div', null, h('div', { class: 'nb-cust' }, c ? c.name : '?'), h('div', { class: 'cc-place' }, '📍 ' + (c ? c.place : ''))),
        h('div', { class: 'nb-time' }, Core.formatTime(s.timestamp), h('span', { class: 'tag tag-sale' }, GFB.t('sale')))),
      isVoid ? h('div', { class: 'void-note' }, '⛔ ', GFB.t('cancelled')) : null,
      r.items.map(function (it) {
        return h('div', { class: 'nb-item ' + it.type },
          h('div', { class: 'nb-item-top' }, h('span', { class: 'dot ' + it.type }), GFB.typeBi(it.type), h('b', null, Core.formatKg(it.weightGrams) + ' kg')),
          h('div', { class: 'nb-item-sub' }, bi('Rate', 'விலை'), ' ' + money(it.pricePaise) + ' · ', bi('Total', 'மொத்தம்'), ' ', h('b', null, money(it.totalPaise))));
      }),
      h('div', { class: 'kv strong' }, h('span', null, bi('Sale total', 'விற்பனை தொகை')), h('b', null, money(total))),
      h('div', { class: 'kv paid' }, h('span', null, bi('Received', 'பெற்றது'), ' (', GFB.methodBi(s.paidMethod), ')'), h('b', null, money(s.paidPaise))),
      isVoid ? null : h('div', { class: 'kv ' + (pend > 0 ? 'owe' : '') }, h('span', null, bi('Pending from this sale', 'இந்த விற்பனையில் பாக்கி')), h('b', null, money(pend))),
      (!isVoid && extra > 0) ? h('div', { class: 'kv' }, h('span', null, bi('Extra paid (old balance)', 'கூடுதல் (பழைய பாக்கி)')), h('b', null, money(extra))) : null,
      s.notes ? h('div', { class: 'note' }, '📝 ' + s.notes) : null,
      h('div', { class: 'entry-actions right' },
        h('span', { class: 'ref' }, '#' + Core.shortRef(s.id)),
        h('button', { type: 'button', class: 'btn btn-small btn-ghost', 'data-edit': 'sale', onclick: function () { GFB.Edit.sale(s.id).then(function (ch) { if (ch) onChanged(); }); } }, '✏️ ', GFB.t('edit'))));
  }

  function payBlock(r, onChanged) {
    var p = r.payment, c = r.customer, isVoid = p.status === 'void';
    return h('div', { class: 'nb-entry pay' + (isVoid ? ' void' : ''), 'data-payment': p.id },
      h('div', { class: 'nb-head' },
        h('div', null, h('div', { class: 'nb-cust' }, c ? c.name : '?'), h('div', { class: 'cc-place' }, '📍 ' + (c ? c.place : ''))),
        h('div', { class: 'nb-time' }, Core.formatTime(p.timestamp), h('span', { class: 'tag tag-pay' }, GFB.t('payment')))),
      isVoid ? h('div', { class: 'void-note' }, '⛔ ', GFB.t('cancelled')) : null,
      h('div', { class: 'kv paid' }, h('span', null, bi('Payment received', 'பணம் பெற்றது'), ' (', GFB.methodBi(p.method), ')'), h('b', null, money(p.amountPaise))),
      p.notes ? h('div', { class: 'note' }, '📝 ' + p.notes) : null,
      h('div', { class: 'entry-actions right' },
        h('span', { class: 'ref' }, '#' + Core.shortRef(p.id)),
        h('button', { type: 'button', class: 'btn btn-small btn-ghost', 'data-edit': 'payment', onclick: function () { GFB.Edit.payment(p.id).then(function (ch) { if (ch) onChanged(); }); } }, '✏️ ', GFB.t('edit'))));
  }

  function view(root) {
    if (state.mode !== 'custom') { var r0 = GFB.rangeFor(state.mode); state.from = r0[0]; state.to = r0[1]; } // app may have stayed open past midnight
    var out = h('div', { class: 'nb-out' });
    var search = h('input', { type: 'search', class: 'txt search', placeholder: GFB.plain('Search customer / place', 'வாடிக்கையாளர் / ஊர் தேடு'), autocomplete: 'off', value: state.q, 'aria-label': 'Search' });
    var bar = GFB.filterBar(state, render, { nav: true });
    root.appendChild(h('div', { class: 'screen' }, bar, search, out));
    var timer;
    search.addEventListener('input', function () { state.q = search.value; clearTimeout(timer); timer = setTimeout(render, 120); });

    function render() {
      return GFB.Data.load().then(function (d) {
        var S = Core.summarize(d.snap, state.from, state.to);
        GFB.clear(out);
        var multi = state.from !== state.to;
        out.appendChild(h('div', { class: 'card nb-summary' },
          h('h3', null, '🍈 ', multi ? bi('Summary for these dates', 'இந்த தேதிகளின் சுருக்கம்') : bi('Day summary', 'இன்றைய சுருக்கம்')),
          h('div', { class: 'kv red' }, h('span', null, h('span', { class: 'dot red' }), GFB.t('red')), h('b', { id: 'nb-red' }, Core.formatKg(S.redGrams) + ' kg')),
          h('div', { class: 'kv white' }, h('span', null, h('span', { class: 'dot white' }), GFB.t('white')), h('b', { id: 'nb-white' }, Core.formatKg(S.whiteGrams) + ' kg')),
          h('div', { class: 'kv strong' }, h('span', null, bi('Total kilograms', 'மொத்த கிலோ')), h('b', { id: 'nb-kg' }, Core.formatKg(S.totalGrams) + ' kg')),
          h('hr'),
          h('div', { class: 'sub-title' }, bi('SALES made', 'செய்த விற்பனை')),
          h('div', { class: 'kv strong' }, h('span', null, bi('Total sales amount', 'மொத்த விற்பனை தொகை')), h('b', { id: 'nb-sales' }, money(S.salesTotal))),
          h('div', { class: 'kv' }, h('span', null, bi('Paid for these sales', 'இந்த விற்பனைக்கு பெற்றது')), h('b', { id: 'nb-paidsales' }, money(S.paidForSales))),
          h('div', { class: 'kv owe' }, h('span', null, bi('Pending from these sales', 'இந்த விற்பனையில் பாக்கி')), h('b', { id: 'nb-pending' }, money(S.pendingFromSales))),
          h('hr'),
          h('div', { class: 'sub-title' }, bi('OLDER BALANCES collected', 'பழைய பாக்கி வசூல்')),
          h('div', { class: 'kv' }, h('span', null, bi('Payments for older balances', 'பழைய பாக்கிக்கு பெற்றது')), h('b', { id: 'nb-older' }, money(S.olderPayments))),
          h('hr'),
          h('div', { class: 'kv strong' }, h('span', null, bi('Total money received', 'மொத்தம் பெற்ற பணம்')), h('b', { class: 'good', id: 'nb-collected' }, money(S.collected)))));

        // entries (incl. cancelled ones, shown struck through)
        var custById = {}; d.snap.customers.forEach(function (c) { custById[c.id] = c; });
        var itemsBySale = {}; d.snap.saleItems.forEach(function (i) { (itemsBySale[i.saleId] = itemsBySale[i.saleId] || []).push(i); });
        var rows = [];
        d.snap.sales.forEach(function (s) {
          if (s.date < state.from || s.date > state.to) return;
          var items = (itemsBySale[s.id] || []).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
          rows.push({ kind: 'sale', ts: s.timestamp, date: s.date, sale: s, items: items, total: items.reduce(function (a, i) { return a + i.totalPaise; }, 0), customer: custById[s.customerId] });
        });
        d.snap.payments.forEach(function (p) {
          if (p.date < state.from || p.date > state.to) return;
          rows.push({ kind: 'payment', ts: p.timestamp, date: p.date, payment: p, customer: custById[p.customerId] });
        });
        var q = state.q.trim();
        if (q) rows = rows.filter(function (r) { return r.customer && Core.customerMatches(r.customer, q); });
        rows.sort(function (a, b) { return a.date === b.date ? a.ts - b.ts : (a.date < b.date ? 1 : -1); });
        // date groups newest first; entries inside a day in time order

        out.appendChild(h('div', { class: 'section-head' },
          h('h3', null, '📒 ', bi('Entries', 'பதிவுகள்')),
          h('button', { type: 'button', class: 'btn btn-small btn-ghost', id: 'export-day-csv', onclick: function () { GFB.Backup.exportRangeCsv(state.from, state.to); } }, '⬇ CSV')));
        if (!rows.length) out.appendChild(h('div', { class: 'empty' }, bi('No entries for these dates', 'இந்த தேதிகளில் பதிவு இல்லை')));
        var lastDate = null;
        rows.forEach(function (r) {
          if (multi && r.date !== lastDate) {
            var w = Core.weekday(r.date);
            out.appendChild(h('div', { class: 'date-sep' }, Core.formatDate(r.date) + ' · ', bi(w.en, w.ta)));
            lastDate = r.date;
          }
          out.appendChild(r.kind === 'sale' ? saleBlock(r, render) : payBlock(r, render));
        });
      }).catch(UI.errorToast);
    }
    return render();
  }

  GFB.Notebook = { view: view };
})();
