/* GUAVA FARM - backup.js
 * JSON backup / validated restore (merge or replace) and CSV exports.
 * Nothing leaves the phone except the files the farmer chooses to save or share.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var h = GFB.h, bi = GFB.bi, Core = GFB.Core, DB = GFB.DB, UI = GFB.UI;
  var money = Core.formatMoney;

  var EXCLUDE_SETTINGS = { saleDraft: 1, lastBackupAt: 1, aiKey: 1, groqKey: 1, cloudAuth: 1, cloudLastAt: 1, cloudLastHash: 1, cloudLastDay: 1 };   // keys / login never go into a backup
  /** Unfinished-sale drafts ("saleDraft", "saleDraft:<customer>") and the backup date are not part of a backup. */
  function skipSetting(key) { key = String(key); return !!EXCLUDE_SETTINGS[key] || key.indexOf('saleDraft:') === 0 || key.indexOf('marketCache:') === 0; }

  function stamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
  }

  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  }

  function buildBackup() {
    return DB.snapshot().then(function (snap) {
      snap.settings = snap.settings.filter(function (s) { return !skipSetting(s.key); });
      return { app: 'GuavaFarmBook', version: 1, exportedAt: new Date().toISOString(), exportedAtTs: Date.now(), stores: snap };
    });
  }

  /** Download backup. Marks "last backup" only after the file was handed to the browser. */
  function exportJson(prefix) {
    return buildBackup().then(function (b) {
      var name = (prefix || 'guava-farm-backup') + '_' + stamp() + '.json';
      download(name, JSON.stringify(b, null, 1), 'application/json');
      return DB.setSetting('lastBackupAt', Date.now()).then(function () { return { name: name, backup: b }; });
    });
  }

  /**
   * Chrome allows "share" only straight after a tap. Packing the data takes a moment, so the file is
   * packed BEFORE the tap (when BACKUP & MORE opens) and shared at once when he taps.
   */
  var ready = null;
  function prepareShare() {
    return buildBackup().then(function (b) {
      var name = 'guava-farm-backup_' + stamp() + '.json', text = JSON.stringify(b), file = null;
      try { file = new File([text], name, { type: 'application/json' }); } catch (e) { file = null; }
      ready = { file: file, name: name, text: text };
      return ready;
    });
  }
  /** Share with WhatsApp / Drive / email. If the phone refuses, the file is saved in Downloads instead. */
  function shareJson() {
    function fallback(why) {
      var r = ready;
      download(r.name, r.text, 'application/json');
      UI.toast(bi('Saved in Downloads. To send it: WhatsApp → 📎 → Document → Downloads → ' + r.name,
        'Downloads-இல் சேமிச்சாச்சு. அனுப்ப: WhatsApp → 📎 → Document → Downloads → ' + r.name), why ? 'warn' : 'ok');
      return DB.setSetting('lastBackupAt', Date.now()).then(function () { return true; });
    }
    if (!ready) return prepareShare().then(function () { return fallback(true); });       // not packed yet: save the file
    var f = ready.file;
    if (!f || !navigator.share || !(navigator.canShare && navigator.canShare({ files: [f] }))) return fallback(true);
    var p;
    try { p = navigator.share({ files: [f], title: 'Guava Farm backup' }); } catch (e) { return fallback(true); }
    return p.then(function () {
      prepareShare();
      return DB.setSetting('lastBackupAt', Date.now()).then(function () { return true; });
    }, function (e) {
      if (e && e.name === 'AbortError') return false;                 // he closed the share sheet
      return fallback(true);                                         // NotAllowedError etc.: save the file instead
    });
  }

  function lastBackup() { return DB.getSetting('lastBackupAt', null); }

  // ----------------------------------------------------------------- restore
  /** Text of a backup file. A packed (gzip) file - e.g. downloaded from Cloudflare KV - is unpacked first. */
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (file.size > 60 * 1024 * 1024) { reject(new Error('File too large / கோப்பு மிகப் பெரியது')); return; }
      var r = new FileReader();
      r.onload = function () {
        var bytes = new Uint8Array(r.result);
        if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
          if (typeof DecompressionStream === 'undefined') { reject(new Error('This phone cannot open packed backups. Use Chrome.')); return; }
          new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(resolve, function () { reject(new Error('Cannot unpack the file')); });
          return;
        }
        resolve(new TextDecoder().decode(bytes));
      };
      r.onerror = function () { reject(new Error('Cannot read file')); };
      r.readAsArrayBuffer(file);
    });
  }

  /** Entry point: file chosen -> validate -> show preview -> merge / replace. */
  function restoreFromFile(file) {
    return readFile(file).then(function (text) {
      var obj;
      try { obj = JSON.parse(text); } catch (e) {
        return UI.alert(bi('Invalid file', 'தவறான கோப்பு'), h('p', null, bi('This is not a readable backup file.', 'இது படிக்கக்கூடிய காப்பு கோப்பு அல்ல.')));
      }
      return restoreObject(obj);
    }).catch(UI.errorToast);
  }

  /** A backup (from a file or from the cloud): validate -> show preview -> merge / replace. */
  function restoreObject(obj) {
    return Promise.resolve().then(function () {
      var v = Core.validateBackup(obj);
      if (!v.ok) {
        return UI.alert(bi('Backup is not valid – nothing was changed', 'காப்பு கோப்பு சரியில்லை – எதுவும் மாற்றப்படவில்லை'),
          h('div', null, h('ul', { class: 'err-list' }, v.errors.slice(0, 10).map(function (e) { return h('li', null, e); }))));
      }
      return DB.snapshot().then(function (cur) {
        var S = obj.stores;
        var existing = {};
        Core.BACKUP_STORES.forEach(function (n) {
          existing[n] = {};
          cur[n].forEach(function (r) { existing[n][n === 'settings' ? r.key : r.id] = true; });
        });
        function newCount(n) {
          return (S[n] || []).filter(function (r) { return !existing[n][n === 'settings' ? r.key : r.id]; }).length;
        }
        var info = h('div', null,
          h('p', { class: 'muted' }, bi('Backup date', 'காப்பு தேதி'), ': ' + (obj.exportedAt ? obj.exportedAt.slice(0, 16).replace('T', ' ') : '?')),
          h('div', { class: 'card' },
            ['customers', 'sales', 'payments'].map(function (n) {
              var label = n === 'customers' ? bi('Customers', 'வாடிக்கையாளர்கள்') : n === 'sales' ? bi('Sales', 'விற்பனைகள்') : bi('Payments', 'பணப் பதிவுகள்');
              return h('div', { class: 'kv' }, h('span', null, label), h('b', null, v.counts[n] + '  (' + newCount(n) + ' new)'));
            })),
          h('p', null, bi('Choose how to restore:', 'எப்படி மீட்டெடுக்க வேண்டும்?')));
        return new Promise(function (resolve) {
          UI.modal({
            title: bi('Restore backup', 'காப்புப் பிரதியை மீட்டெடு'), body: info, onClose: resolve,
            actions: [
              { label: GFB.t('cancel'), cls: 'btn-ghost' },
              { label: bi('Add missing only (safe)', 'இல்லாதவற்றை மட்டும் சேர் (பாதுகாப்பானது)'), cls: 'btn-primary', onClick: function () { return doMerge(obj).then(function () { return true; }); } },
              { label: bi('Replace everything', 'அனைத்தையும் மாற்று'), cls: 'btn-danger', onClick: function () { return confirmReplace(obj).then(function (ok) { return ok ? true : false; }); } }
            ]
          });
        });
      });
    }).catch(UI.errorToast);
  }

  function doMerge(obj) {
    var S = obj.stores, added = {}, skipped = 0;
    return DB.run(Core.BACKUP_STORES, 'readwrite', function (t) {
      return Promise.all(Core.BACKUP_STORES.map(function (n) {
        return t.getAll(n).then(function (cur) {
          var have = {};
          cur.forEach(function (r) { have[n === 'settings' ? r.key : r.id] = true; });
          // A fresh install has auto-created starter prices (newer than the backup's prices).
          // If the farmer never changed them, drop them so the restored price history wins.
          var seedDel = [];
          if (n === 'priceHistory' && (S[n] || []).length && cur.length && cur.every(function (r) { return r.initial; })) {
            seedDel = cur.map(function (r) { return t.del(n, r.id); });
            cur = [];
          }
          var adds = (S[n] || []).filter(function (r) {
            var k = n === 'settings' ? r.key : r.id;
            if (n === 'settings' && (skipSetting(k) || k === 'installedAt')) return false;
            if (have[k]) { skipped++; return false; }
            return true;
          });
          added[n] = adds.length;
          return Promise.all(seedDel).then(function () { return Promise.all(adds.map(function (r) { return t.add(n, r); })); });
        });
      }));
    }).then(function () {
      UI.toast(bi('Restored: ' + added.customers + ' customers, ' + added.sales + ' sales, ' + added.payments + ' payments added. ' + skipped + ' existing records kept untouched.',
        'மீட்டெடுக்கப்பட்டது: ' + added.customers + ' வாடிக்கையாளர், ' + added.sales + ' விற்பனை, ' + added.payments + ' பணம் சேர்க்கப்பட்டது. ' + skipped + ' பழைய பதிவுகள் மாறவில்லை.'));
      return GFB.Data.init().then(GFB.refresh);
    });
  }

  function confirmReplace(obj) {
    return UI.confirm({
      title: bi('Replace ALL current data?', 'தற்போதைய அனைத்து தரவையும் மாற்றவா?'),
      body: h('div', null,
        h('p', null, bi('All records on this phone will be replaced by the backup file. A safety backup of the current data will be downloaded first.',
          'இந்த போனில் உள்ள அனைத்து பதிவுகளும் காப்பு கோப்பால் மாற்றப்படும். முதலில் தற்போதைய தரவின் பாதுகாப்பு காப்பு பதிவிறக்கப்படும்.'))),
      danger: true, yesLabel: bi('Yes, replace', 'ஆம், மாற்று')
    }).then(function (ok) {
      if (!ok) return false;
      return exportJson('guava-farm-BEFORE-RESTORE').then(function () {
        return DB.run(Core.BACKUP_STORES, 'readwrite', function (t) {
          return t.get('settings', 'lastBackupAt').then(function (lastRec) {
            return Promise.all(Core.BACKUP_STORES.map(function (n) { return t.clear(n); })).then(function () {
              return Promise.all(Core.BACKUP_STORES.map(function (n) {
                return Promise.all((obj.stores[n] || []).filter(function (r) { return !(n === 'settings' && skipSetting(r.key)); }).map(function (r) { return t.put(n, r); }));
              }));
            }).then(function () { return lastRec ? t.put('settings', lastRec) : null; }); // keep "last backup" (the safety backup just taken)
          });
        });
      }).then(function () {
        UI.toast(bi('Backup restored', 'காப்புப் பிரதி மீட்டெடுக்கப்பட்டது'));
        return GFB.Data.init().then(GFB.refresh).then(function () { return true; });
      });
    });
  }

  // ------------------------------------------------------------------- CSV
  function csvDownload(name, rows) {
    download(name, '\uFEFF' + Core.toCsv(rows), 'text/csv;charset=utf-8');
    UI.toast(bi('CSV file downloaded', 'CSV கோப்பு பதிவிறக்கப்பட்டது'));
  }

  var HEAD = ['Date', 'Time', 'Type', 'Customer', 'Place', 'Guava', 'Weight (kg)', 'Price per kg', 'Item amount', 'Sale total', 'Received', 'Method', 'Status', 'Ref', 'Note'];

  function ledgerRows(entries, cust) {
    var rows = [];
    entries.forEach(function (e) {
      var st = e.void ? 'Cancelled' : 'OK';
      if (e.kind === 'sale') {
        var s = e.sale;
        e.items.forEach(function (it, i) {
          rows.push([s.date, Core.formatTime(s.timestamp), 'Sale', cust.name, cust.place,
            it.type === 'red' ? 'Red guava' : 'White guava', Core.formatKg(it.weightGrams), Core.csvMoney(it.pricePaise), Core.csvMoney(it.totalPaise),
            i === 0 ? Core.csvMoney(e.total) : '', i === 0 ? Core.csvMoney(s.paidPaise) : '', i === 0 ? s.paidMethod : '', st, Core.shortRef(s.id), s.notes || '']);
        });
      } else {
        var p = e.payment;
        rows.push([p.date, Core.formatTime(p.timestamp), 'Payment', cust.name, cust.place, '', '', '', '', '', Core.csvMoney(p.amountPaise), p.method, st, Core.shortRef(p.id), p.notes || '']);
      }
    });
    return rows;
  }

  function exportCustomerCsv(id) {
    return GFB.Data.load().then(function (d) {
      var L = d.ledger.byCustomer[id]; if (!L) return;
      var rows = [HEAD];
      L.entries.forEach(function (e) {
        var r = ledgerRows([e], L.customer);
        r.forEach(function (row, i) { row.push(i === 0 && !e.void ? Core.csvMoney(e.balanceAfter) : ''); rows.push(row); });
      });
      rows[0] = HEAD.concat(['Balance after']);
      rows.push([]);
      rows.push(['Starting balance (old notebook)', Core.csvMoney(L.opening)]);
      rows.push(['Customer total purchase', Core.csvMoney(L.totalSales)]);
      rows.push(['Customer total paid', Core.csvMoney(L.totalPaid)]);
      rows.push(['Balance (positive = customer owes)', Core.csvMoney(L.balance)]);
      var safe = L.customer.name.replace(/[^\p{L}\p{N}]+/gu, '_');
      csvDownload('account_' + safe + '_' + Core.today() + '.csv', rows);
    }).catch(UI.errorToast);
  }

  function exportRangeCsv(from, to) {
    return GFB.Data.load().then(function (d) {
      var all = [];
      Object.keys(d.ledger.byCustomer).forEach(function (k) {
        var L = d.ledger.byCustomer[k];
        L.entries.forEach(function (e) {
          var date = e.kind === 'sale' ? e.sale.date : e.payment.date;
          if (date >= from && date <= to) all.push({ e: e, cust: L.customer, date: date });
        });
      });
      all.sort(function (a, b) { return a.e.ts - b.e.ts; });
      var rows = [HEAD];
      all.forEach(function (x) { ledgerRows([x.e], x.cust).forEach(function (r) { rows.push(r); }); });
      var S = Core.summarize(d.snap, from, to);
      rows.push([]);
      rows.push(['Summary ' + from + ' to ' + to]);
      rows.push(['Red guava kg', Core.formatKg(S.redGrams)]);
      rows.push(['White guava kg', Core.formatKg(S.whiteGrams)]);
      rows.push(['Total kg', Core.formatKg(S.totalGrams)]);
      rows.push(['Total sales', Core.csvMoney(S.salesTotal)]);
      rows.push(['Pending from these sales', Core.csvMoney(S.pendingFromSales)]);
      rows.push(['Cash received', Core.csvMoney(S.byMethod.cash || 0)]);
      rows.push(['UPI received', Core.csvMoney(S.byMethod.upi || 0)]);
      rows.push(['Other received', Core.csvMoney(S.byMethod.other || 0)]);
      rows.push(['Total received', Core.csvMoney(S.collected)]);
      rows.push(['All customers pending balance now', Core.csvMoney(d.ledger.totals.outstanding)]);
      csvDownload('records_' + from + (from === to ? '' : '_to_' + to) + '.csv', rows);
    }).catch(UI.errorToast);
  }

  GFB.Backup = {
    exportJson: exportJson, shareJson: shareJson, prepareShare: prepareShare, restoreFromFile: restoreFromFile, restoreObject: restoreObject, lastBackup: lastBackup,
    exportCustomerCsv: exportCustomerCsv, exportRangeCsv: exportRangeCsv, buildBackup: buildBackup
  };
})();
