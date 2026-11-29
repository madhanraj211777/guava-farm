/* GUAVA FARM - data.js
 * First-run setup and shared loading of snapshot + ledger, so every screen
 * uses exactly the same numbers (single source of truth: Core.buildLedger).
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var Core = GFB.Core, DB = GFB.DB;

  var INITIAL = { white: 4000, red: 5000 }; // Rs 40 and Rs 50 per kg (editable)

  function init() {
    return DB.open().then(function () {
      return DB.run(['priceHistory', 'settings'], 'readwrite', function (t) {
        return t.getAll('priceHistory').then(function (rows) {
          if (rows.length) return;
          var now = Date.now();
          return Promise.all(['white', 'red'].map(function (type) {
            return t.add('priceHistory', {
              id: Core.uid('PR'), type: type, pricePaise: INITIAL[type],
              date: Core.localDate(now), timestamp: now, initial: true
            });
          })).then(function () { return t.put('settings', { key: 'installedAt', value: now }); });
        });
      });
    }).then(function () {
      // Ask the browser not to evict our data when storage is low.
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().then(function (granted) { GFB.persisted = !!granted; }).catch(function () { });
      }
    });
  }

  /** Everything the screens need, computed from one consistent read. */
  function load() {
    return DB.snapshot().then(function (snap) {
      var ledger = Core.buildLedger(snap);
      return {
        snap: snap,
        ledger: ledger,
        price: {
          white: Core.currentPrice(snap.priceHistory, 'white'),
          red: Core.currentPrice(snap.priceHistory, 'red')
        }
      };
    });
  }

  /** Ledger line for one customer (always fresh from the DB). */
  function customerLedger(id) {
    return load().then(function (d) { return d.ledger.byCustomer[id] || null; });
  }

  GFB.Data = { init: init, load: load, customerLedger: customerLedger, INITIAL: INITIAL };
})();
