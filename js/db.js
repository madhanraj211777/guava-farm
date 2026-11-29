/* GUAVA FARM - db.js
 * IndexedDB wrapper. All related writes happen inside ONE transaction (atomic).
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var Core = GFB.Core;

  var DB_NAME = 'guava_farm_book';
  var DB_VERSION = 1;
  var db = null;

  function open() {
    if (db) return Promise.resolve(db);
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB not supported')); return; }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var d = req.result;
        var s;
        if (!d.objectStoreNames.contains('customers')) {
          s = d.createObjectStore('customers', { keyPath: 'id' });
          s.createIndex('name', 'name'); s.createIndex('place', 'place'); s.createIndex('phone', 'phone');
        }
        if (!d.objectStoreNames.contains('sales')) {
          s = d.createObjectStore('sales', { keyPath: 'id' });
          s.createIndex('customerId', 'customerId'); s.createIndex('date', 'date'); s.createIndex('timestamp', 'timestamp');
        }
        if (!d.objectStoreNames.contains('saleItems')) {
          s = d.createObjectStore('saleItems', { keyPath: 'id' });
          s.createIndex('saleId', 'saleId'); s.createIndex('customerId', 'customerId');
        }
        if (!d.objectStoreNames.contains('payments')) {
          s = d.createObjectStore('payments', { keyPath: 'id' });
          s.createIndex('customerId', 'customerId'); s.createIndex('date', 'date'); s.createIndex('timestamp', 'timestamp');
        }
        if (!d.objectStoreNames.contains('priceHistory')) {
          s = d.createObjectStore('priceHistory', { keyPath: 'id' });
          s.createIndex('type', 'type'); s.createIndex('date', 'date');
        }
        if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('auditLogs')) {
          s = d.createObjectStore('auditLogs', { keyPath: 'id' });
          s.createIndex('entityId', 'entityId'); s.createIndex('timestamp', 'timestamp');
        }
      };
      req.onsuccess = function () {
        db = req.result;
        db.onversionchange = function () { db.close(); db = null; };
        resolve(db);
      };
      req.onerror = function () { reject(req.error); };
      req.onblocked = function () { reject(new Error('Database blocked')); };
    });
  }

  function reqP(r) {
    return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; });
  }

  /**
   * Run fn inside one transaction. fn receives `t` with promise helpers.
   * Resolves with fn's return value AFTER the transaction has committed.
   * Any thrown error aborts the whole transaction (nothing is saved).
   */
  function run(storeNames, mode, fn) {
    return open().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx = d.transaction(storeNames, mode);
        var result;
        var failed = false;
        function st(n) { return tx.objectStore(n); }
        var t = {
          get: function (n, k) { return reqP(st(n).get(k)); },
          getAll: function (n) { return reqP(st(n).getAll()); },
          byIndex: function (n, idx, key) { return reqP(st(n).index(idx).getAll(key)); },
          put: function (n, v) { return reqP(st(n).put(v)); },
          add: function (n, v) { return reqP(st(n).add(v)); },
          del: function (n, k) { return reqP(st(n).delete(k)); },
          clear: function (n) { return reqP(st(n).clear()); }
        };
        tx.oncomplete = function () { if (!failed) resolve(result); };
        tx.onerror = function () { failed = true; reject(tx.error || new Error('Transaction error')); };
        tx.onabort = function () { failed = true; reject(tx.error || new Error('Transaction aborted')); };
        Promise.resolve().then(function () { return fn(t); }).then(function (r) { result = r; }, function (e) {
          failed = true;
          try { tx.abort(); } catch (x) { /* already finished */ }
          reject(e);
        });
      });
    });
  }

  function getAll(name) { return run([name], 'readonly', function (t) { return t.getAll(name); }); }
  function get(name, key) { return run([name], 'readonly', function (t) { return t.get(name, key); }); }
  function put(name, val) { return run([name], 'readwrite', function (t) { return t.put(name, val); }); }

  var ALL = Core.BACKUP_STORES;

  /** Read every table in one consistent read transaction. */
  function snapshot() {
    return run(ALL, 'readonly', function (t) {
      var out = {};
      return Promise.all(ALL.map(function (n) {
        return t.getAll(n).then(function (rows) { out[n] = rows; });
      })).then(function () { return out; });
    });
  }

  // settings helpers ------------------------------------------------------
  function getSetting(key, dflt) {
    return get('settings', key).then(function (r) { return r ? r.value : dflt; });
  }
  function setSetting(key, value) { return put('settings', { key: key, value: value }); }
  function delSetting(key) { return run(['settings'], 'readwrite', function (t) { return t.del('settings', key); }); }

  function audit(t, action, entity, entityId, before, after, note) {
    return t.add('auditLogs', {
      id: Core.uid('A'), timestamp: Date.now(), action: action, entity: entity, entityId: entityId,
      before: before || null, after: after || null, note: note || ''
    });
  }

  GFB.DB = {
    open: open, run: run, getAll: getAll, get: get, put: put, snapshot: snapshot,
    getSetting: getSetting, setSetting: setSetting, delSetting: delSetting, audit: audit,
    STORES: ALL
  };
})();
