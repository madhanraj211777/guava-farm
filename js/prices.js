/* GUAVA FARM - prices.js
 * TODAY'S GUAVA RATE screen. He can change both rates every day.
 * A new rate affects NEW sales only: every saved sale item keeps its own copy of the rate it was sold at.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, DB = GFB.DB, UI = GFB.UI;
  var money = Core.formatMoney;
  var MAX_PRICE = 1000000; // Rs 10,000 per kg sanity limit

  /** Save changed rates. changes: [{type, pricePaise}] */
  function savePrices(changes) {
    var now = Date.now();
    return DB.run(['priceHistory', 'auditLogs'], 'readwrite', function (t) {
      return Promise.all(changes.map(function (c) {
        var rec = { id: Core.uid('PR'), type: c.type, pricePaise: c.pricePaise, date: Core.localDate(now), timestamp: now };
        return t.add('priceHistory', rec).then(function () { return DB.audit(t, 'price-change', 'price', rec.id, null, rec); });
      }));
    });
  }

  function lastChanged(snap, type) {
    var list = snap.priceHistory.filter(function (r) { return r.type === type; }).sort(function (a, b) { return a.timestamp - b.timestamp; });
    return list.length ? list[list.length - 1] : null;
  }

  function view(root) {
    var box = h('div', { class: 'screen' });
    root.appendChild(box);

    function render(justSaved) {
      return GFB.Data.load().then(function (d) {
        GFB.clear(box);
        var inputs = {};
        var errBox = h('div', { class: 'errbox', hidden: true });
        var busy = false;

        GFB.guard = { dirty: function () {
          return ['red', 'white'].some(function (t) { var v = Core.parseMoney(inputs[t].value); return v !== d.price[t]; });
        }, message: bi("The new rate is not saved yet.", 'புதிய விலை இன்னும் சேமிக்கப்படவில்லை.') };

        if (justSaved) {
          box.appendChild(h('div', { class: 'saved-banner', id: 'rate-saved' },
            h('div', { class: 'big-tick' }, '✅'),
            h('b', null, bi('SAVED', 'சேமிக்கப்பட்டது')),
            h('div', { class: 'sb-line' }, bi('New sales will use these rates', 'புதிய விற்பனைக்கு இந்த விலை')),
            h('button', { type: 'button', class: 'btn btn-primary btn-big btn-block', id: 'rate-to-customers', onclick: function () { GFB.go('customers'); } }, '👥 ', bi('CUSTOMERS', 'வாடிக்கையாளர்கள்'))));
        }

        function card(type) {
          inputs[type] = UI.numInput({ kind: 'money', value: Core.paiseToInput(d.price[type]), cls: 'price-input', label: type + ' rate', id: 'price-' + type });
          var lc = lastChanged(d.snap, type);
          return h('div', { class: 'rate-card ' + type },
            h('div', { class: 'rate-top' },
              h('img', { class: 'gimg', src: 'assets/img/guava-' + type + '.svg', alt: type === 'red' ? 'Red guava' : 'White guava' }),
              h('div', { class: 'rate-name' }, GFB.typeBi(type),
                h('div', { class: 'rate-now', id: 'now-' + type }, bi('Now', 'இப்போது'), ' ', h('b', null, money(d.price[type]) + ' / KG')))),
            h('label', { class: 'big-q', for: 'price-' + type }, bi('Price per KG', 'ஒரு கிலோ விலை')),
            h('div', { class: 'wbox' }, h('span', { class: 'unit rs' }, '₹'), inputs[type], h('span', { class: 'unit' }, '/ KG')),
            lc ? h('div', { class: 'hint center' }, bi('Last changed', 'கடைசியாக மாற்றியது'), ': ' + Core.formatDate(lc.date)) : null);
        }

        box.appendChild(h('div', { class: 'rate-title' }, bi("TODAY'S GUAVA RATE", 'இன்றைய கொய்யா விலை')));
        box.appendChild(card('red'));
        box.appendChild(card('white'));
        box.appendChild(h('div', { class: 'info-box' }, '💡 ', bi('New rate is used only for new sales. Old sales do not change.', 'புதிய விலை இனி செய்யும் விற்பனைக்கு மட்டும். பழைய கணக்கு மாறாது.')));
        box.appendChild(errBox);
        box.appendChild(h('button', { type: 'button', class: 'btn btn-primary btn-huge btn-block', id: 'save-prices', onclick: onSave }, '✔ ', bi("SAVE TODAY'S RATE", 'விலையை சேமிக்க')));

        function onSave() {
          if (busy) return;
          var changes = [], errs = [];
          ['red', 'white'].forEach(function (type) {
            var v = Core.parseMoney(inputs[type].value);
            if (v === null || v <= 0 || v > MAX_PRICE) {
              errs.push({ en: 'Invalid rate for ' + (type === 'red' ? 'red' : 'white') + ' guava', ta: (type === 'red' ? 'சிவப்பு' : 'வெள்ளை') + ' கொய்யா விலை தவறு' });
            } else if (v !== d.price[type]) changes.push({ type: type, pricePaise: v, from: d.price[type] });
          });
          UI.showErrors(errBox, errs);
          if (errs.length) return;
          if (!changes.length) { UI.toast(bi('Rate is the same', 'விலை மாறவில்லை'), 'warn'); return; }
          // protect against a typing slip such as 500 instead of 50
          var odd = changes.filter(function (c) { return c.pricePaise > c.from * 3 || c.pricePaise * 3 < c.from; });
          var ask = odd.length ? UI.confirm({
            title: bi('Is this rate correct?', 'இந்த விலை சரியா?'),
            body: h('div', null, odd.map(function (c) { return h('div', { class: 'confirm-line' }, GFB.typeBi(c.type), h('b', null, money(c.from) + '  →  ' + money(c.pricePaise))); })),
            yesLabel: bi('Yes, correct', 'ஆம், சரி')
          }) : Promise.resolve(true);
          busy = true;
          ask.then(function (ok) {
            if (!ok) { busy = false; return; }
            return savePrices(changes).then(function () { GFB.guard = null; return render(true); }).then(function () { window.scrollTo(0, 0); });
          }).catch(function (e) { busy = false; UI.errorToast(e); });
        }

        // old rates (kept out of the way)
        var hist = d.snap.priceHistory.slice().sort(function (a, b) { return b.timestamp - a.timestamp; });
        var list = h('div', { class: 'hist' });
        hist.forEach(function (r) {
          list.appendChild(h('div', { class: 'hist-row' },
            h('span', { class: 'dot ' + r.type }),
            h('span', { class: 'hist-name' }, GFB.typeBi(r.type)),
            h('b', null, money(r.pricePaise) + ' / KG'),
            h('span', { class: 'muted hist-date' }, Core.formatDate(r.date))));
        });
        box.appendChild(h('details', { class: 'more' }, h('summary', null, bi('Old rates', 'பழைய விலைகள்')), list));
      });
    }
    return render(false);
  }

  GFB.Prices = { view: view, savePrices: savePrices };
})();
