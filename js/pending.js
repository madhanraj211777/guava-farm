/* GUAVA FARM - pending.js
 * Customers who owe money. Zero-balance customers are not listed.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, UI = GFB.UI;
  var money = Core.formatMoney;
  var sortMode = 'amount'; // 'amount' | 'oldest'

  function view(root) {
    var search = h('input', { type: 'search', class: 'txt search', placeholder: GFB.plain('Search name, place or phone', 'பெயர், ஊர் அல்லது எண்ணைத் தேடவும்'), autocomplete: 'off', 'aria-label': 'Search' });
    var totalBox = h('div', { class: 'pend-total' });
    var listBox = h('div', { class: 'list' });
    var sortBox = h('div', { class: 'chips' });
    root.appendChild(h('div', { class: 'screen' }, totalBox, sortBox, search, listBox));
    var data;

    function paintSort() {
      GFB.clear(sortBox);
      [['amount', bi('Highest first', 'அதிக பாக்கி முதல்')], ['oldest', bi('Oldest first', 'பழையது முதல்')]].forEach(function (s) {
        sortBox.appendChild(h('button', { type: 'button', class: 'chip' + (sortMode === s[0] ? ' on' : ''), 'data-sort': s[0], onclick: function () { sortMode = s[0]; paintSort(); paint(); } }, s[1]));
      });
    }

    function paint() {
      GFB.clear(listBox); GFB.clear(totalBox);
      var all = Object.keys(data.ledger.byCustomer).map(function (k) { return data.ledger.byCustomer[k]; }).filter(function (L) { return L.balance > 0; });
      totalBox.appendChild(h('div', { class: 'pend-total-in' },
        h('div', null, bi('Total pending', 'மொத்த பாக்கி'), h('div', { class: 'muted small' }, bi(all.length + ' customers', all.length + ' வாடிக்கையாளர்கள்'))),
        h('b', { id: 'pending-total' }, money(data.ledger.totals.outstanding))));
      var rows = all.filter(function (L) { return Core.customerMatches(L.customer, search.value); });
      rows.sort(function (a, b) {
        if (sortMode === 'oldest') return ((a.oldestUnpaidDate || '9') < (b.oldestUnpaidDate || '9') ? -1 : (a.oldestUnpaidDate || '9') > (b.oldestUnpaidDate || '9') ? 1 : b.balance - a.balance);
        return b.balance - a.balance;
      });
      if (!rows.length) {
        listBox.appendChild(h('div', { class: 'empty' }, all.length ? bi('No customer found', 'வாடிக்கையாளர் இல்லை') : bi('🎉 Nobody owes money', '🎉 யாருக்கும் பாக்கி இல்லை')));
        return;
      }
      rows.forEach(function (L) {
        var c = L.customer;
        listBox.appendChild(h('div', { class: 'pend-card', 'data-customer': c.id },
          h('button', { type: 'button', class: 'pc-main', onclick: function () { GFB.go('customer/' + c.id); } },
            h('div', { class: 'cc-name' }, c.name),
            h('div', { class: 'cc-place' }, '📍 ' + c.place),
            h('div', { class: 'muted small' }, bi('Last entry', 'கடைசி பதிவு'), ': ' + (L.lastDate ? Core.formatDate(L.lastDate) : '-')),
            L.oldestUnpaidDate ? h('div', { class: 'muted small' }, bi('Unpaid since', 'பாக்கி தொடக்கம்'), ': ' + Core.formatDate(L.oldestUnpaidDate)) : null),
          h('div', { class: 'pc-side' },
            h('div', { class: 'pc-amt' }, money(L.balance)),
            h('button', { type: 'button', class: 'btn btn-green btn-small', 'data-collect': c.id, onclick: function () { GFB.go('payment', { c: c.id }); } }, '💰 ', GFB.t('collect')))));
      });
    }

    return GFB.Data.load().then(function (d) {
      data = d; paintSort(); paint();
      search.addEventListener('input', paint);
    });
  }

  GFB.Pending = { view: view };
})();
