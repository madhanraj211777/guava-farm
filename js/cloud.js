/* GUAVA FARM - cloud.js
 * ☁ Automatic cloud backup (free) on the same Cloudflare site, stored in Cloudflare Workers KV
 * (server part: functions/api/backup/[[path]].js).
 *  - Login ID = an email or a 10-digit phone number, plus a secret PIN (6+ digits). No SMS is sent.
 *  - When the phone is online the app saves by itself: one full copy "latest" is replaced after every
 *    change (checked every 5 minutes and when the app is closed), plus one copy per day kept for 60 days.
 *  - On a new phone, or after the records were deleted: same ID + PIN -> everything comes back.
 * The login token stays on this phone only; it is never part of a backup file.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var DB = GFB.DB, Core = GFB.Core;

  var CHECK_MS = 5 * 60000;
  /** Where the backup server is: the site's own /api/backup/ (Git deploy), or a separate Worker (drag-and-drop site). */
  function apiBase() {
    var u = String((window.GFB_CONFIG && window.GFB_CONFIG.backupUrl) || '').trim();
    if (!u) return new URL('api/backup/', document.baseURI).href;
    return u.replace(/\/*$/, '/');
  }
  var available = null;           // null = not checked yet, true / false after the first check

  function err(code, en, ta) { var e = new Error(en); e.code = code; e.ta = ta; return e; }
  var TA = {
    login: 'ID அல்லது PIN தவறு', noacct: 'இந்த ID-க்கு இன்னும் காப்பு இல்லை', exists: 'இந்த ID-க்கு ஏற்கனவே காப்பு இருக்கு. அதே PIN போடுங்க.',
    weak: 'PIN குறைந்தது 6 எண்கள் வேண்டும்', many: 'நிறைய தவறான PIN. 15 நிமிடம் கழித்து முயற்சி செய்யுங்க.', id: 'Email அல்லது 10 இலக்க போன் நம்பர் போடுங்க',
    nologin: 'மீண்டும் இணைக்கவும் (ID + PIN)', setup: 'மேக காப்பு இன்னும் அமைக்கவில்லை', none: 'காப்பு கிடைக்கவில்லை', offline: 'இணையம் இல்லை', server: 'மேக பிழை'
  };

  /** "9344697525" or an email -> the name used for login (same rule as the server). */
  function loginName(id) {
    id = String(id || '').trim().toLowerCase();
    var digits = id.replace(/[^\d]/g, '');
    if (!/@/.test(id) && digits.length >= 10) return 'phone:' + digits.slice(-10);
    return id;
  }
  function validId(id) { var n = loginName(id); return /^phone:\d{10}$/.test(n) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n); }

  function getAuth() { return DB.getSetting('cloudAuth', null).then(function (a) { return a && a.token ? a : null; }); }   // an old login without a token does not count
  function call(method, path, opts) {
    opts = opts || {};
    if (navigator.onLine === false) return Promise.reject(err('offline', 'No internet', TA.offline));
    var headers = Object.assign({}, opts.headers || {});
    if (opts.json) headers['Content-Type'] = 'application/json';
    var p = opts.auth === false ? Promise.resolve(null) : getAuth();
    return p.then(function (a) {
      if (opts.auth !== false) { if (!a || !a.token) throw err('nologin', 'Not connected', TA.nologin); headers.Authorization = 'Bearer ' + a.token; }
      return fetch(apiBase() + path, { method: method, headers: headers, body: opts.json ? JSON.stringify(opts.json) : opts.body, cache: 'no-store' });
    }).then(function (r) {
      if (opts.raw && r.ok) return r;
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : {}; } catch (e) { j = null; }
        if (!j) throw err('setup', 'Cloud backup is not set up on this website', TA.setup);      // e.g. an HTML page: no backup function
        if (!r.ok) { var c = (j.error && j.error.code) || 'server'; throw err(c, (j.error && j.error.message) || ('Cloud error ' + r.status), TA[c] || TA.server); }
        return j;
      });
    }, function (e) {
      if (e && e.code) throw e;
      throw err('offline', 'Cannot reach the cloud', TA.offline);
    });
  }

  /** Is the backup service there (deployed from Git with the KV binding)? Cached after the first answer. */
  function check() {
    if (available !== null) return Promise.resolve(available);
    return call('POST', 'ping', { auth: false }).then(function () { available = true; return true; }, function (e) {
      if (e.code === 'offline') return false;                 // try again later
      available = false; GFB.Cloud.setupError = e; return false;
    });
  }
  function ready() { return available === true; }

  // ------------------------------------------------------------ login
  function signIn(id, pin, create) {
    return call('POST', 'login', { auth: false, json: { id: String(id).trim(), pin: String(pin), create: !!create } }).then(function (j) {
      var a = { id: String(id).trim(), token: j.token, since: Date.now() };
      return DB.setSetting('cloudAuth', a).then(function () { registerDaily(); return a; });
    });
  }
  function signOut() {
    return call('POST', 'logout').catch(function () {}).then(function () { return DB.setSetting('cloudAuth', null); });
  }

  // ------------------------------------------------------------ pack / unpack (gzip when the phone can)
  function gzip(str) {
    var bytes = new TextEncoder().encode(str);
    if (typeof CompressionStream === 'undefined') return Promise.resolve({ bytes: bytes, z: false });
    return new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer().then(function (b) { return { bytes: new Uint8Array(b), z: true }; });
  }
  function gunzip(buf, z) {
    if (!z) return Promise.resolve(new TextDecoder().decode(buf));
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + str.length; }

  // ------------------------------------------------------------ backup now / automatic
  var busy = false;
  function backupNow(force) {
    if (busy) return Promise.resolve(null);
    busy = true;
    return Promise.all([check(), getAuth(), GFB.Backup.buildBackup(), DB.getSetting('cloudLastHash', ''), DB.getSetting('cloudLastDay', '')]).then(function (r) {
      if (!r[0]) throw err('setup', 'Cloud backup is not set up on this website', TA.setup);
      if (!r[1]) throw err('nologin', 'Not connected', TA.nologin);
      var b = r[2], hNow = hash(JSON.stringify(b.stores)), today = Core.today();
      if (!force && hNow === r[3] && r[4] === today) return { skipped: true };
      if (!b.stores.customers.length && !force) return { skipped: true, empty: true };      // never overwrite a good copy with an empty phone
      var meta = { customers: b.stores.customers.length, sales: b.stores.sales.length, payments: b.stores.payments.length };
      return gzip(JSON.stringify(b)).then(function (packed) {
        var hdr = { 'X-Meta': JSON.stringify(Object.assign({ gz: packed.z }, meta)), 'Content-Type': 'application/octet-stream' };
        var jobs = [call('PUT', 'save?name=latest', { body: packed.bytes, headers: hdr })];
        if (r[4] !== today) jobs.push(call('PUT', 'save?name=day-' + today, { body: packed.bytes, headers: hdr }));
        return Promise.all(jobs);
      }).then(function () {
        var at = Date.now();
        return Promise.all([DB.setSetting('cloudLastHash', hNow), DB.setSetting('cloudLastDay', today), DB.setSetting('cloudLastAt', at)]).then(function () {
          document.dispatchEvent(new CustomEvent('gfb-cloud', { detail: { ok: true, at: at } }));
          return Object.assign({ savedAt: at }, meta);
        });
      });
    }).then(function (x) { busy = false; return x; }, function (e) {
      busy = false; GFB.Cloud.lastError = e;
      document.dispatchEvent(new CustomEvent('gfb-cloud', { detail: { ok: false, error: e } }));
      throw e;
    });
  }
  /** Copies: [{name, savedAt, customers, sales, payments}] newest first. */
  function list() { return call('GET', 'list').then(function (j) { return (j.files || []).filter(function (f) { return f.savedAt; }); }); }
  function download(name) {
    return call('GET', 'get?name=' + encodeURIComponent(name || 'latest'), { raw: true }).then(function (r) {
      var z = r.headers.get('X-Gz') === '1';
      return r.arrayBuffer().then(function (buf) { return gunzip(buf, z); });
    }).then(function (txt) { return JSON.parse(txt); });
  }
  function restore(name) { return download(name).then(function (obj) { return GFB.Backup.restoreObject(obj); }); }

  /** Ask Chrome to also run the backup about once a day in the background (installed app only). */
  function registerDaily() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(function (reg) {
      if (!reg.periodicSync) return;
      var q = navigator.permissions && navigator.permissions.query ? navigator.permissions.query({ name: 'periodic-background-sync' }) : Promise.resolve({ state: 'granted' });
      return q.then(function (st) {
        GFB.Cloud.dailyState = st.state;
        if (st.state === 'granted') return reg.periodicSync.register('gfb-cloud-backup', { minInterval: 12 * 3600 * 1000 });
      });
    }).catch(function () {});
  }

  var timer = null;
  function quietBackup() {
    if (navigator.onLine === false) return;
    getAuth().then(function (a) { if (a) backupNow(false).catch(function () {}); });
  }
  function start() {
    if (timer || !/^https?:$/.test(location.protocol)) return;
    check().then(function (ok) {
      if (!ok) return;
      getAuth().then(function (a) { if (a) registerDaily(); });
      setTimeout(quietBackup, 8000);
      timer = setInterval(quietBackup, CHECK_MS);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') quietBackup(); });
      window.addEventListener('online', function () { setTimeout(quietBackup, 3000); });
    });
  }
  function status() {
    return Promise.all([check(), getAuth(), DB.getSetting('cloudLastAt', null)]).then(function (r) { return { ready: r[0], auth: r[1], lastAt: r[2] }; });
  }

  GFB.Cloud = { ready: ready, check: check, validId: validId, loginName: loginName, signIn: signIn, signOut: signOut, backupNow: backupNow, list: list, download: download, restore: restore, start: start, status: status, quietBackup: quietBackup };
})();
