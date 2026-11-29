/* GUAVA FARM - demo.js
 * Demo mode: sample customers and transactions (all flagged demo:true),
 * and a separate, safe way to remove ONLY the demo records before real use.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var Core = GFB.Core, DB = GFB.DB;

  function count() {
    return DB.getAll('customers').then(function (rows) { return rows.filter(function (c) { return c.demo; }).length; });
  }

  function load() {
    return DB.snapshot().then(function (snap) {
      var today = Core.today();
      function day(n) { return Core.addDays(today, -n); }
      function price(type, date) { return Core.priceAt(snap.priceHistory, type, date); }
      var now = Date.now();
      var customers = [
        ['Kumar (demo)', 'Villupuram', ''], ['Selvi (demo)', 'Gingee', '9876500001'], ['Murugan (demo)', 'Tindivanam', ''],
        ['Lakshmi (demo)', 'Villupuram', '9876500002'], ['Raja (demo)', 'Vikravandi', '']
      ].map(function (c) {
        return { id: Core.uid('C'), name: c[0], place: c[1], phone: c[2], createdAt: now, updatedAt: now, demo: true };
      });
      var K = customers[0].id, S = customers[1].id, M = customers[2].id, L = customers[3].id, R = customers[4].id;
      var sales = [], items = [], pays = [];
      function sale(cid, dAgo, lines, paid, method) {
        var date = day(dAgo);
        var recs = Core.makeSaleRecords({
          customerId: cid, date: date, demo: true, paidPaise: paid * 100, paidMethod: method || 'cash',
          lines: lines.map(function (l) { return { type: l[0], weightGrams: Math.round(l[1] * 1000), pricePaise: price(l[0], date) }; })
        });
        // spread times through the morning so they sort naturally
        var ts = Core.tsOnDate(date, new Date(2000, 0, 1, 8 + sales.length % 8, 10 + sales.length * 3).getTime());
        recs.sale.timestamp = ts;
        sales.push(recs.sale); recs.items.forEach(function (i) { items.push(i); });
      }
      function pay(cid, dAgo, amt, method) {
        var date = day(dAgo);
        var p = Core.makePaymentRecord({ customerId: cid, date: date, amountPaise: amt * 100, method: method || 'cash', demo: true });
        p.timestamp = Core.tsOnDate(date, new Date(2000, 0, 1, 16, 30 + pays.length).getTime());
        pays.push(p);
      }
      sale(K, 7, [['red', 15]], 500);
      sale(K, 6, [['white', 10]], 0);
      sale(K, 3, [['red', 10], ['white', 5]], 300, 'upi');
      pay(K, 1, 500);
      sale(S, 5, [['white', 20]], 800);
      sale(S, 2, [['red', 8]], 200, 'upi');
      sale(M, 4, [['red', 25]], 1000);
      sale(M, 0, [['white', 12.5]], 0);
      sale(L, 1, [['white', 6]], 240);
      sale(R, 0, [['red', 5], ['white', 5]], 450, 'upi');
      pay(S, 0, 100, 'cash');

      return DB.run(['customers', 'sales', 'saleItems', 'payments'], 'readwrite', function (t) {
        return Promise.all([].concat(
          customers.map(function (c) { return t.add('customers', c); }),
          sales.map(function (s) { return t.add('sales', s); }),
          items.map(function (i) { return t.add('saleItems', i); }),
          pays.map(function (p) { return t.add('payments', p); })));
      });
    });
  }

  /** Remove ONLY demo-flagged records. Real records are never touched. */
  function remove() {
    return DB.run(['customers', 'sales', 'saleItems', 'payments', 'auditLogs'], 'readwrite', function (t) {
      return Promise.all(['customers', 'sales', 'saleItems', 'payments', 'auditLogs'].map(function (n) { return t.getAll(n); })).then(function (all) {
        var customers = all[0], sales = all[1], items = all[2], pays = all[3], logs = all[4];
        var delIds = {};
        var ops = [];
        sales.filter(function (s) { return s.demo; }).forEach(function (s) { delIds[s.id] = 1; ops.push(t.del('sales', s.id)); });
        items.filter(function (i) { return i.demo || delIds[i.saleId]; }).forEach(function (i) { ops.push(t.del('saleItems', i.id)); });
        pays.filter(function (p) { return p.demo; }).forEach(function (p) { delIds[p.id] = 1; ops.push(t.del('payments', p.id)); });
        var kept = 0, removed = 0;
        customers.filter(function (c) { return c.demo; }).forEach(function (c) {
          var realSales = sales.some(function (s) { return s.customerId === c.id && !s.demo; });
          var realPays = pays.some(function (p) { return p.customerId === c.id && !p.demo; });
          if (realSales || realPays) {
            kept++;
            ops.push(t.put('customers', Object.assign({}, c, { demo: false })));
          } else { removed++; delIds[c.id] = 1; ops.push(t.del('customers', c.id)); }
        });
        logs.filter(function (l) { return delIds[l.entityId]; }).forEach(function (l) { ops.push(t.del('auditLogs', l.id)); });
        return Promise.all(ops).then(function () { return { removed: removed, kept: kept }; });
      });
    });
  }

  GFB.Demo = { load: load, remove: remove, count: count };
})();
