/* GUAVA FARM - reports.js
 * Shared date filter bar + Reports screen.
 * Sales (value of guava sold) and money collected are always shown separately.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, UI = GFB.UI;
  var money = Core.formatMoney;

  function rangeFor(mode) {
    var t = Core.today();
    if (mode === 'yesterday') { var y = Core.addDays(t, -1); return [y, y]; }
    if (mode === 'week') return [Core.weekStart(t), t];
    if (mode === 'month') return [Core.monthStart(t), t];
    return [t, t];
  }

  /**
   * state: {mode, from, to}   onChange(): called after state changed
   * opts: {nav: true} shows previous / next day arrows when one single day is selected.
   */
  function filterBar(state, onChange, opts) {
    opts = opts || {};
    var wrap = h('div', { class: 'filter' });
    function set(mode) {
      state.mode = mode;
      if (mode !== 'custom') { var r = rangeFor(mode); state.from = r[0]; state.to = r[1]; }
      paint(); onChange();
    }
    function paint() {
      GFB.clear(wrap);
      var single = state.from === state.to;
      if (opts.nav && single) {
        var w = Core.weekday(state.from);
        var isToday = state.from >= Core.today();
        wrap.appendChild(h('div', { class: 'daynav' },
          h('button', { type: 'button', class: 'btn btn-ghost nav-btn', id: 'day-prev', 'aria-label': 'Previous day', onclick: function () { state.mode = 'custom'; state.from = state.to = Core.addDays(state.from, -1); paint(); onChange(); } }, '◀'),
          h('div', { class: 'daynav-label' }, h('b', null, Core.formatDate(state.from)), bi(w.en, w.ta)),
          h('button', { type: 'button', class: 'btn btn-ghost nav-btn', id: 'day-next', 'aria-label': 'Next day', disabled: isToday, onclick: function () { state.mode = 'custom'; state.from = state.to = Core.addDays(state.from, 1); paint(); onChange(); } }, '▶')));
      } else {
        wrap.appendChild(h('div', { class: 'range-label' }, h('b', null, Core.formatDate(state.from) + '  →  ' + Core.formatDate(state.to))));
      }
      var chips = [['today', 'today'], ['yesterday', 'yesterday'], ['week', 'thisWeek'], ['month', 'thisMonth'], ['custom', 'custom']];
      wrap.appendChild(h('div', { class: 'chips wrap' }, chips.map(function (c) {
        return h('button', { type: 'button', class: 'chip' + (state.mode === c[0] ? ' on' : ''), 'data-range': c[0], onclick: function () { set(c[0]); } }, GFB.t(c[1]));
      })));
      if (state.mode === 'custom') {
        var f = h('input', { type: 'date', class: 'txt', value: state.from, max: Core.today(), id: 'range-from' });
        var t = h('input', { type: 'date', class: 'txt', value: state.to, max: Core.today(), id: 'range-to' });
        function apply() {
          if (!Core.isDateStr(f.value) || !Core.isDateStr(t.value)) return;
          if (f.value > t.value) { UI.toast(bi('"From" date must be before "To" date', '"முதல்" தேதி "வரை" தேதிக்கு முன் இருக்க வேண்டும்'), 'bad'); f.value = state.from; t.value = state.to; return; }
          state.from = f.value; state.to = t.value; onChange();
        }
        f.addEventListener('change', apply); t.addEventListener('change', apply);
        wrap.appendChild(h('div', { class: 'two-col' },
          h('label', null, h('span', { class: 'lbl' }, GFB.t('from')), f),
          h('label', null, h('span', { class: 'lbl' }, GFB.t('to')), t)));
      }
    }
    paint();
    return wrap;
  }

  function daysBetween(from, to) {
    var out = [], d = from, guard = 0;
    while (d <= to && guard++ < 800) { out.push(d); d = Core.addDays(d, 1); }
    return out;
  }

  var state = { mode: 'month', from: rangeFor('month')[0], to: rangeFor('month')[1] };

  function view(root) {
    if (state.mode !== 'custom') { var r0 = rangeFor(state.mode); state.from = r0[0]; state.to = r0[1]; }
    var out = h('div', { class: 'report-out' });
    var bar = filterBar(state, render);
    root.appendChild(h('div', { class: 'screen' }, bar, out));
    var cache;
    function render() {
      return GFB.Data.load().then(function (d) {
        cache = d;
        var S = Core.summarize(d.snap, state.from, state.to);
        GFB.clear(out);
        out.appendChild(h('div', { class: 'card rep-card' },
          h('h3', null, '🍈 ', bi('Guava sold', 'விற்ற கொய்யா')),
          h('div', { class: 'kv red' }, h('span', null, h('span', { class: 'dot red' }), GFB.t('red')), h('b', { id: 'rep-red' }, Core.formatKg(S.redGrams) + ' kg')),
          h('div', { class: 'kv white' }, h('span', null, h('span', { class: 'dot white' }), GFB.t('white')), h('b', { id: 'rep-white' }, Core.formatKg(S.whiteGrams) + ' kg')),
          h('div', { class: 'kv strong' }, h('span', null, bi('Total kilograms', 'மொத்த கிலோ')), h('b', { id: 'rep-kg' }, Core.formatKg(S.totalGrams) + ' kg'))));
        out.appendChild(h('div', { class: 'card rep-card' },
          h('h3', null, '🧾 ', bi('Sales (value of guava sold)', 'விற்பனை தொகை')),
          h('div', { class: 'kv strong' }, h('span', null, bi('Total sales', 'மொத்த விற்பனை')), h('b', { id: 'rep-sales' }, money(S.salesTotal))),
          h('div', { class: 'kv' }, h('span', null, bi('Not paid yet from these sales', 'இந்த விற்பனையில் பாக்கி')), h('b', { class: 'owe-txt', id: 'rep-unpaid' }, money(S.pendingFromSales)))));
        out.appendChild(h('div', { class: 'card rep-card' },
          h('h3', null, '💰 ', bi('Money received (actual)', 'பெற்ற பணம் (உண்மையில்)')),
          h('div', { class: 'kv' }, h('span', null, '💵 ', GFB.t('cash')), h('b', { id: 'rep-cash' }, money(S.byMethod.cash || 0))),
          h('div', { class: 'kv' }, h('span', null, '📱 ', GFB.t('upi')), h('b', { id: 'rep-upi' }, money(S.byMethod.upi || 0))),
          h('div', { class: 'kv' }, h('span', null, '🔁 ', GFB.t('other')), h('b', { id: 'rep-other' }, money(S.byMethod.other || 0))),
          h('div', { class: 'kv strong' }, h('span', null, bi('Total received', 'மொத்தம் பெற்றது')), h('b', { class: 'good', id: 'rep-collected' }, money(S.collected))),
          h('div', { class: 'muted small' }, bi('Includes money for older balances.', 'பழைய பாக்கிக்கு பெற்றதும் சேர்த்து.'))));
        out.appendChild(h('div', { class: 'card rep-card pend' },
          h('h3', null, '⏳ ', bi('Pending balances (all customers, now)', 'மொத்த பாக்கி (இப்போது)')),
          h('div', { class: 'kv strong' }, h('span', null, bi('Customers owe', 'வாடிக்கையாளர்கள் தர வேண்டியது')), h('b', { class: 'owe-txt', id: 'rep-outstanding' }, money(d.ledger.totals.outstanding))),
          d.ledger.totals.advance > 0 ? h('div', { class: 'kv' }, h('span', null, bi('Advance held (separate)', 'முன்பணம் (தனியாக)')), h('b', null, money(d.ledger.totals.advance))) : null));

        // per-day breakdown
        var days = daysBetween(state.from, state.to);
        if (days.length > 1) {
          var list = h('div', { class: 'card' }, h('h3', null, '📅 ', bi('Day by day', 'நாள் வாரியாக')));
          days.slice().reverse().forEach(function (day) {
            var s = Core.summarize(d.snap, day, day);
            if (!s.saleCount && !s.paymentCount) return;
            list.appendChild(h('div', { class: 'day-row' },
              h('b', null, Core.formatDate(day)),
              h('span', null, Core.formatKg(s.totalGrams) + ' kg'),
              h('span', null, bi('Sales', 'விற்பனை'), ' ' + money(s.salesTotal)),
              h('span', { class: 'good' }, bi('Got', 'பெற்றது'), ' ' + money(s.collected))));
          });
          out.appendChild(list);
        }
        out.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'export-range-csv', onclick: function () { GFB.Backup.exportRangeCsv(state.from, state.to); } }, '⬇ ', bi('Download CSV (Excel)', 'CSV பதிவிறக்கம் (Excel)')));
      }).catch(UI.errorToast);
    }
    return render();
  }

  GFB.filterBar = filterBar;
  GFB.rangeFor = rangeFor;
  GFB.Reports = { view: view };
})();
