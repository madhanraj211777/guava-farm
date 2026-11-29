/* GUAVA FARM - cloud.js
 * ☁ Automatic cloud backup (free) in the owner's own Google Firebase project.
 *  - Login ID = an email (e.g. the son's Gmail) or a 10-digit phone number, plus a secret PIN (6+ digits).
 *    A phone number is only used as a login name - no SMS is sent (SMS is not free).
 *  - When the phone is online the app saves a copy by itself: after changes (checked every 2 minutes and
 *    when the app is closed) plus one copy per day, kept for 60 days.
 *  - On a new phone, or after the records were deleted: enter the same ID + PIN -> everything comes back.
 * Uses only Firebase's plain web addresses (no extra library). The login stays on this phone only;
 * it is never part of a backup file.
 */
(function () {
  'use strict';
  var GFB = window.GFB = window.GFB || {};
  var DB = GFB.DB, Core = GFB.Core;

  var KEEP_DAYS = 60, PART = 700 * 1024, CHECK_MS = 120000;

  function cfg() { var c = window.GFB_CONFIG || {}; return { key: c.firebaseApiKey || '', project: c.firebaseProjectId || '' }; }
  function ready() { var c = cfg(); return !!(c.key && c.project); }
  function err(code, en, ta) { var e = new Error(en); e.code = code; e.ta = ta; return e; }

  /** "9344697525" -> "9344697525@phone.guava-farm.app" (a login name only), an email stays an email. */
  function loginName(id) {
    id = String(id || '').trim().toLowerCase();
    var digits = id.replace(/[^\d]/g, '');
    if (!/@/.test(id) && digits.length >= 10) return digits.slice(-10) + '@phone.guava-farm.app';
    return id;
  }
  function validId(id) { var n = loginName(id); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n); }

  // ------------------------------------------------------------ login
  function post(url, body, form) {
    if (navigator.onLine === false) return Promise.reject(err('offline', 'No internet', 'இணையம் இல்லை'));
    return fetch(url, { method: 'POST', headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' }, body: form ? body : JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }, function () { throw err('offline', 'Cannot reach the cloud', 'இணையம் இல்லை / மேகம் கிடைக்கவில்லை'); })
      .then(function (x) {
        if (x.ok) return x.j;
        var m = (x.j && x.j.error && x.j.error.message) || 'ERROR';
        if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(m)) throw err('login', 'ID or PIN is wrong (or no backup for this ID yet)', 'ID அல்லது PIN தவறு (அல்லது இந்த ID-க்கு இன்னும் காப்பு இல்லை)');
        if (/EMAIL_EXISTS/.test(m)) throw err('exists', 'This ID already has a backup. Use the same PIN.', 'இந்த ID-க்கு ஏற்கனவே காப்பு இருக்கு. அதே PIN போடுங்க.');
        if (/WEAK_PASSWORD/.test(m)) throw err('weak', 'PIN must be at least 6 digits', 'PIN குறைந்தது 6 எண்கள் வேண்டும்');
        if (/TOO_MANY_ATTEMPTS/.test(m)) throw err('many', 'Too many tries. Wait a few minutes.', 'நிறைய முறை முயற்சி. சில நிமிடம் கழித்து.');
        if (/API key|API_KEY|CONFIGURATION_NOT_FOUND|OPERATION_NOT_ALLOWED/.test(m)) throw err('setup', 'Cloud is not set up correctly: ' + m, 'மேக அமைப்பு சரியில்லை: ' + m);
        throw err('server', 'Cloud error: ' + m, 'மேக பிழை: ' + m);
      });
  }
  var token = null, tokenUntil = 0;
  function getAuth() { return DB.getSetting('cloudAuth', null); }
  function saveAuth(a) { return DB.setSetting('cloudAuth', a); }
  function signIn(id, pin, create) {
    if (!ready()) return Promise.reject(err('setup', 'Cloud backup is not set up', 'மேக காப்பு அமைக்கப்படவில்லை'));
    var c = cfg(), email = loginName(id);
    var url = 'https://identitytoolkit.googleapis.com/v1/accounts:' + (create ? 'signUp' : 'signInWithPassword') + '?key=' + encodeURIComponent(c.key);
    return post(url, { email: email, password: String(pin), returnSecureToken: true }).then(function (j) {
      token = j.idToken; tokenUntil = Date.now() + (parseInt(j.expiresIn, 10) || 3600) * 1000 - 60000;
      var a = { id: String(id).trim(), email: email, uid: j.localId, refreshToken: j.refreshToken, since: Date.now() };
      return saveAuth(a).then(function () { registerDaily(); return a; });
    });
  }
  function signOut() { token = null; return DB.setSetting('cloudAuth', null); }
  function idToken() {
    if (token && Date.now() < tokenUntil) return getAuth().then(function (a) { if (!a) throw err('nologin', 'Not connected', 'இணைக்கவில்லை'); return { t: token, a: a }; });
    return getAuth().then(function (a) {
      if (!a || !a.refreshToken) throw err('nologin', 'Not connected', 'இணைக்கவில்லை');
      return post('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(cfg().key), 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.refreshToken), true).then(function (j) {
        token = j.id_token; tokenUntil = Date.now() + (parseInt(j.expires_in, 10) || 3600) * 1000 - 60000;
        if (j.refresh_token && j.refresh_token !== a.refreshToken) { a.refreshToken = j.refresh_token; saveAuth(a); }
        return { t: token, a: a };
      });
    });
  }

  // ------------------------------------------------------------ Firestore (plain REST)
  function docUrl(uid, id) { var c = cfg(); return 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(c.project) + '/databases/(default)/documents/backups/' + encodeURIComponent(uid) + '/files' + (id ? '/' + encodeURIComponent(id) : ''); }
  function fs(method, url, t, body) {
    if (navigator.onLine === false) return Promise.reject(err('offline', 'No internet', 'இணையம் இல்லை'));
    return fetch(url, { method: method, headers: Object.assign({ Authorization: 'Bearer ' + t }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        if (r.status === 404 && method === 'GET') return null;
        return r.text().then(function (txt) {
          if (!r.ok) {
            if (r.status === 403 || r.status === 401) throw err('denied', 'Cloud refused (check the Firestore rules)', 'மேகம் அனுமதிக்கவில்லை');
            throw err('server', 'Cloud error ' + r.status + ': ' + txt.slice(0, 120), 'மேக பிழை ' + r.status);
          }
          return txt ? JSON.parse(txt) : {};
        });
      }, function () { throw err('offline', 'Cannot reach the cloud', 'மேகம் கிடைக்கவில்லை'); });
  }

  // ------------------------------------------------------------ pack / unpack (gzip when the phone can)
  function gzip(str) {
    var bytes = new TextEncoder().encode(str);
    if (typeof CompressionStream === 'undefined') return Promise.resolve({ bytes: bytes, z: false });
    var cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Response(cs).arrayBuffer().then(function (b) { return { bytes: new Uint8Array(b), z: true }; });
  }
  function gunzip(bytes, z) {
    if (!z) return Promise.resolve(new TextDecoder().decode(bytes));
    var ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(ds).text();
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + str.length; }

  function writeDoc(t, uid, name, packed, meta) {
    var b = packed.bytes, parts = Math.max(1, Math.ceil(b.length / PART)), jobs = [];
    for (var i = 1; i < parts; i++) {
      jobs.push(fs('PATCH', docUrl(uid, name + '-p' + i), t, { fields: { data: { bytesValue: GFB.Audio.bytesToB64(b.subarray(i * PART, (i + 1) * PART)) } } }));
    }
    return Promise.all(jobs).then(function () {
      return fs('PATCH', docUrl(uid, name), t, { fields: {
        data: { bytesValue: GFB.Audio.bytesToB64(b.subarray(0, PART)) }, parts: { integerValue: String(parts) }, gz: { booleanValue: packed.z },
        savedAt: { integerValue: String(meta.savedAt) }, customers: { integerValue: String(meta.customers) }, sales: { integerValue: String(meta.sales) },
        payments: { integerValue: String(meta.payments) }, device: { stringValue: meta.device } } });
    });
  }
  function readDoc(t, uid, name) {
    return fs('GET', docUrl(uid, name), t).then(function (d) {
      if (!d || !d.fields) throw err('none', 'No backup found', 'காப்பு கிடைக்கவில்லை');
      var f = d.fields, parts = parseInt((f.parts && f.parts.integerValue) || '1', 10), list = [GFB.Audio.b64ToBytes(f.data.bytesValue || '')];
      var jobs = [];
      for (var i = 1; i < parts; i++) jobs.push(fs('GET', docUrl(uid, name + '-p' + i), t).then(function (p) { return GFB.Audio.b64ToBytes(p.fields.data.bytesValue || ''); }));
      return Promise.all(jobs).then(function (rest) {
        var all = list.concat(rest), len = all.reduce(function (a, x) { return a + x.length; }, 0), out = new Uint8Array(len), o = 0;
        all.forEach(function (x) { out.set(x, o); o += x.length; });
        return gunzip(out, !!(f.gz && f.gz.booleanValue));
      }).then(function (txt) { return JSON.parse(txt); });
    });
  }

  // ------------------------------------------------------------ backup now / automatic
  var busy = false;
  function backupNow(force) {
    if (!ready() || busy) return Promise.resolve(null);
    busy = true;
    return Promise.all([idToken(), GFB.Backup.buildBackup(), DB.getSetting('cloudLastHash', ''), DB.getSetting('cloudLastDay', '')]).then(function (r) {
      var t = r[0].t, uid = r[0].a.uid, b = r[1], json = JSON.stringify(b);
      var hNow = hash(JSON.stringify(b.stores)), today = Core.today();
      if (!force && hNow === r[2] && r[3] === today) return { skipped: true };
      if (!b.stores.customers.length && !force) return { skipped: true, empty: true };      // never overwrite a good copy with an empty phone
      var meta = { savedAt: Date.now(), customers: b.stores.customers.length, sales: b.stores.sales.length, payments: b.stores.payments.length, device: (navigator.userAgent || '').slice(0, 80) };
      return gzip(json).then(function (packed) {
        var jobs = [writeDoc(t, uid, 'latest', packed, meta)];
        if (r[3] !== today) jobs.push(writeDoc(t, uid, 'day-' + today, packed, meta));
        return Promise.all(jobs);
      }).then(function () {
        return Promise.all([DB.setSetting('cloudLastHash', hNow), DB.setSetting('cloudLastDay', today), DB.setSetting('cloudLastAt', meta.savedAt)]);
      }).then(function () {
        if (r[3] !== today) prune(t, uid).catch(function () {});
        document.dispatchEvent(new CustomEvent('gfb-cloud', { detail: { ok: true, at: meta.savedAt } }));
        return meta;
      });
    }).then(function (x) { busy = false; return x; }, function (e) {
      busy = false; GFB.Cloud.lastError = e;
      document.dispatchEvent(new CustomEvent('gfb-cloud', { detail: { ok: false, error: e } }));
      throw e;
    });
  }
  /** Copies: [{name, savedAt, customers, sales, payments}] newest first. */
  function list() {
    return idToken().then(function (x) {
      return fs('GET', docUrl(x.a.uid) + '?pageSize=300&mask.fieldPaths=savedAt&mask.fieldPaths=customers&mask.fieldPaths=sales&mask.fieldPaths=payments', x.t).then(function (j) {
        return ((j && j.documents) || []).map(function (d) {
          var name = d.name.split('/').pop(), f = d.fields || {};
          return { name: name, savedAt: parseInt((f.savedAt && f.savedAt.integerValue) || '0', 10), customers: +(f.customers && f.customers.integerValue || 0), sales: +(f.sales && f.sales.integerValue || 0), payments: +(f.payments && f.payments.integerValue || 0) };
        }).filter(function (d) { return d.savedAt && !/-p\d+$/.test(d.name); }).sort(function (a, b) { return b.savedAt - a.savedAt; });
      });
    });
  }
  function prune(t, uid) {
    return list().then(function (all) {
      var cut = Core.addDays(Core.today(), -KEEP_DAYS);
      return Promise.all(all.filter(function (d) { return /^day-/.test(d.name) && d.name.slice(4) < cut; }).map(function (d) { return fs('DELETE', docUrl(uid, d.name), t).catch(function () {}); }));
    });
  }
  function download(name) { return idToken().then(function (x) { return readDoc(x.t, x.a.uid, name || 'latest'); }); }
  function restore(name) { return download(name).then(function (obj) { return GFB.Backup.restoreObject(obj); }); }

  var timer = null;
  function quietBackup() { if (navigator.onLine === false) return; getAuth().then(function (a) { if (a) backupNow(false).catch(function () {}); }); }
  /** Ask Chrome to run the cloud backup about once a day in the background (installed app only). */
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
  function start() {
    if (!ready() || timer) return;
    getAuth().then(function (a) { if (a) registerDaily(); });
    setTimeout(quietBackup, 8000);
    timer = setInterval(quietBackup, CHECK_MS);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') quietBackup(); });
    window.addEventListener('online', function () { setTimeout(quietBackup, 3000); });
  }
  function status() {
    return Promise.all([getAuth(), DB.getSetting('cloudLastAt', null)]).then(function (r) { return { ready: ready(), auth: r[0], lastAt: r[1] }; });
  }

  GFB.Cloud = { ready: ready, validId: validId, loginName: loginName, signIn: signIn, signOut: signOut, backupNow: backupNow, list: list, download: download, restore: restore, start: start, status: status, quietBackup: quietBackup };
})();
