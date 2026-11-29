/* GUAVA FARM - Cloudflare Pages Function: free cloud backup in Workers KV.
 *
 * Needs ONE KV namespace bound to this Pages project with the variable name  BACKUP
 * (Cloudflare dashboard → Workers & Pages → this project → Settings → Bindings → KV namespace).
 * Runs only when the site is deployed from Git (or with Wrangler), not with drag-and-drop upload.
 *
 * Login = an email or 10-digit phone number + a PIN (6+ digits). The PIN is never stored: only a
 * salted SHA-256 of it. After login the phone gets a random token and uses that for the daily copies.
 *
 *   POST   /api/backup/ping                      -> { ok: true }               (is backup available?)
 *   POST   /api/backup/login   {id, pin, create} -> { token }
 *   PUT    /api/backup/save?name=latest|day-YYYY-MM-DD   body = backup bytes (gzip), header X-Meta = JSON
 *   GET    /api/backup/list                      -> { files: [{name, savedAt, customers, sales, payments}] }
 *   GET    /api/backup/get?name=...              -> the bytes (header X-Gz: 1 when gzipped)
 *   POST   /api/backup/logout                    -> forgets this token
 * Every call except ping/login needs the header  Authorization: Bearer <token>.
 *
 * KV keys:  acct:<h>  {salt, pinHash, createdAt}   tok:<token> -> <h>   fail:<h> {n} (15 min)   b:<h>:<name> -> bytes (+metadata)
 * Free KV plan: 1 GB, 1,000 writes/day - far more than one farm needs.
 */

const KEEP_DAYS = 60;
const MAX_BYTES = 20 * 1024 * 1024;

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});
const fail = (code, message, status = 400) => json({ error: { code, message } }, status);

function loginName(id) {
  id = String(id || '').trim().toLowerCase();
  const digits = id.replace(/[^\d]/g, '');
  if (!id.includes('@') && digits.length >= 10) return 'phone:' + digits.slice(-10);
  return id;
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomHex(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function same(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const validName = (n) => n === 'latest' || /^day-\d{4}-\d{2}-\d{2}$/.test(n);

async function account(env, req) {
  const m = /^Bearer\s+([a-f0-9]{48})$/i.exec(req.headers.get('Authorization') || '');
  if (!m) return null;
  return env.BACKUP.get('tok:' + m[1]);
}

async function login(env, body) {
  const name = loginName(body.id), pin = String(body.pin || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name) && !/^phone:\d{10}$/.test(name)) return fail('id', 'Type an email or a 10-digit phone number');
  if (!/^\d{6,12}$/.test(pin)) return fail('weak', 'PIN must be 6 or more digits');
  const h = await sha256Hex('guava-farm:' + name);
  const failKey = 'fail:' + h;
  const f = await env.BACKUP.get(failKey, 'json');
  if (f && f.n >= 8) return fail('many', 'Too many wrong PINs. Wait 15 minutes.', 429);
  let acct = await env.BACKUP.get('acct:' + h, 'json');
  if (!acct) {
    if (!body.create) return fail('noacct', 'No backup for this ID yet', 404);
    const salt = randomHex(16);
    acct = { salt, pinHash: await sha256Hex(salt + ':' + pin), createdAt: Date.now() };
    await env.BACKUP.put('acct:' + h, JSON.stringify(acct));
  } else {
    if (body.create && !body.join) return fail('exists', 'This ID already has a backup. Use the same PIN.', 409);
    const ok = same(await sha256Hex(acct.salt + ':' + pin), acct.pinHash);
    if (!ok) {
      await env.BACKUP.put(failKey, JSON.stringify({ n: (f ? f.n : 0) + 1 }), { expirationTtl: 900 });
      return fail('login', 'ID or PIN is wrong', 401);
    }
  }
  const token = randomHex(24);
  await env.BACKUP.put('tok:' + token, h);
  return json({ token });
}

async function listFiles(env, h) {
  const out = []; let cursor;
  do {
    const r = await env.BACKUP.list({ prefix: 'b:' + h + ':', cursor });
    r.keys.forEach((k) => out.push(Object.assign({ name: k.name.slice(('b:' + h + ':').length) }, k.metadata || {})));
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

export async function onRequest(context) {
  const { request: req, env, params } = context;
  if (!env.BACKUP) return fail('setup', 'Cloud backup is not set up: bind a KV namespace named BACKUP to this Pages project', 503);
  const action = (params.path || []).join('/');
  const url = new URL(req.url);
  try {
    if (action === 'ping') return json({ ok: true });
    if (action === 'login' && req.method === 'POST') return login(env, await req.json());

    const h = await account(env, req);
    if (!h) return fail('nologin', 'Please connect again (ID + PIN)', 401);

    if (action === 'logout' && req.method === 'POST') {
      const tok = (req.headers.get('Authorization') || '').split(' ')[1];
      await env.BACKUP.delete('tok:' + tok);
      return json({ ok: true });
    }
    if (action === 'save' && req.method === 'PUT') {
      const name = url.searchParams.get('name') || '';
      if (!validName(name)) return fail('name', 'Bad backup name');
      const bytes = await req.arrayBuffer();
      if (!bytes.byteLength) return fail('empty', 'Empty backup');
      if (bytes.byteLength > MAX_BYTES) return fail('big', 'Backup too large', 413);
      let meta = {};
      try { meta = JSON.parse(req.headers.get('X-Meta') || '{}'); } catch (e) { meta = {}; }
      const md = { savedAt: Date.now(), customers: +meta.customers || 0, sales: +meta.sales || 0, payments: +meta.payments || 0, gz: !!meta.gz, size: bytes.byteLength };
      await env.BACKUP.put('b:' + h + ':' + name, bytes, { metadata: md });
      if (name !== 'latest') {                                   // a new day: drop copies older than 60 days
        const cut = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
        const old = (await listFiles(env, h)).filter((f) => /^day-/.test(f.name) && f.name.slice(4) < cut);
        for (const f of old) await env.BACKUP.delete('b:' + h + ':' + f.name);
      }
      return json({ ok: true, savedAt: md.savedAt });
    }
    if (action === 'list' && req.method === 'GET') return json({ files: await listFiles(env, h) });
    if (action === 'get' && req.method === 'GET') {
      const name = url.searchParams.get('name') || 'latest';
      if (!validName(name)) return fail('name', 'Bad backup name');
      const r = await env.BACKUP.getWithMetadata('b:' + h + ':' + name, 'arrayBuffer');
      if (!r || !r.value) return fail('none', 'No backup found', 404);
      return new Response(r.value, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Gz': r.metadata && r.metadata.gz ? '1' : '0' } });
    }
    return fail('notfound', 'Unknown request', 404);
  } catch (e) {
    return fail('server', 'Backup server error: ' + (e && e.message), 500);
  }
}
