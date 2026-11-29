/* GUAVA FARM - service-worker.js
 * Makes the app work with NO internet after it has loaded once.
 * Only app files are cached. Business data lives in IndexedDB and is NEVER touched here.
 *
 * Why it is written this way (fixes ERR_FAILED on repeat visits):
 *  - Cloudflare static assets (default html_handling "auto-trailing-slash") redirect
 *    /index.html -> /. The previous version cached that *redirected* response with
 *    cache.addAll() and served it for every page load; Chrome rejects a redirected response
 *    for a navigation, so every visit after the first failed with ERR_FAILED.
 *    Redirected responses are now never served as-is: they are rebuilt as clean 200 responses.
 *  - Hosts may answer a missing file with index.html + status 200. Every response is checked
 *    against the expected type (.js must be JavaScript, ...) and bad ones are never cached.
 *  - Page loads go to the network first (always the latest version) and fall back to the
 *    cached copy only when offline / too slow.
 *
 * CACHE_VERSION is stamped automatically by:  node tools/stamp-version.js
 * (run it before every deployment so phones pick up the new files).
 */
const CACHE_VERSION = 'gfb-53b26c9f47';
const CACHE = CACHE_VERSION;
const CACHE_PREFIX = 'gfb-';
const NAV_TIMEOUT_MS = 4000;

const ASSETS = [
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/core.js',
  'js/db.js',
  'js/ui.js',
  'js/language.js',
  'js/data.js',
  'js/home.js',
  'js/customers.js',
  'js/prices.js',
  'js/flow.js',
  'js/edit.js',
  'js/voice-core.js',
  'js/config.js',
  'js/audio.js',
  'js/ai.js',
  'js/voice.js',
  'js/wizard.js',
  'js/help.js',
  'js/chat.js',
  'js/history.js',
  'js/reports.js',
  'js/notebook.js',
  'js/pending.js',
  'js/backup.js',
  'js/cloud.js',
  'js/demo.js',
  'js/settings.js',
  'js/app.js',
  'assets/img/guava-red.svg',
  'assets/img/guava-white.svg',
  'assets/img/farm.svg',
  'assets/icons/icon.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png'
];

// The page is stored and refreshed from the ROOT address ("/"). Cloudflare serves "/" directly
// (no redirect); asking for "/index.html" would trigger the /index.html -> / redirect.
const SHELL = self.registration.scope;

const EXPECTED_TYPE = {
  html: /text\/html/i, js: /javascript|ecmascript/i, css: /text\/css/i,
  json: /json/i, svg: /svg/i, png: /image\/png/i
};

function extOf(url) {
  const path = new URL(url).pathname;
  if (path.endsWith('/')) return 'html';
  const m = /\.([a-z0-9]+)$/i.exec(path);
  return m ? m[1].toLowerCase() : 'html';
}

/** true when the response really is the kind of file that was asked for. */
function typeOk(url, res) {
  const re = EXPECTED_TYPE[extOf(url)];
  return !re || re.test(res.headers.get('content-type') || '');
}

/** A plain 200 copy that is safe to cache and to serve for navigations (never "redirected"). */
async function clean(res) {
  if (!res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: 200, statusText: 'OK', headers: { 'Content-Type': res.headers.get('content-type') || 'text/html; charset=utf-8' } });
}

/** Fetch for the cache: must be a successful, correctly typed response. */
async function fetchGood(url) {
  const res = await fetch(url, { cache: 'reload', redirect: 'follow' });
  if (!res.ok) throw new Error('Bad status ' + res.status + ' for ' + url);
  if (!typeOk(url, res)) throw new Error('Wrong file type for ' + url);
  return clean(res);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Only the page itself is required. Other files are cached one by one and a missing or
    // wrong file is simply skipped (it is fetched from the network later). This matters:
    // if install failed, an older broken service worker would stay on the phone for good.
    await cache.put(SHELL, await fetchGood(SHELL));
    await Promise.all(ASSETS.filter((a) => a !== 'index.html').map(async (a) => {   // index.html = SHELL
      const url = new URL(a, self.registration.scope).href;
      try { await cache.put(url, await fetchGood(url)); } catch (e) { /* skip, use network later */ }
    }));
    await self.skipWaiting();   // replace a broken older version as soon as possible
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Remove only OLD app caches. IndexedDB (customer data) is never touched.
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function handleNavigation(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  try {
    let net = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), NAV_TIMEOUT_MS))
    ]);
    // A navigation request cannot follow redirects itself (e.g. an old home-screen icon that opens
    // /index.html, which Cloudflare redirects to /): load the root page directly instead.
    if (net && net.type === 'opaqueredirect') net = await fetch(SHELL);
    if (net && net.ok && typeOk(req.url, net)) {
      const good = await clean(net);
      event.waitUntil(cache.put(SHELL, good.clone()).catch(() => {}));   // keep the offline copy fresh
      return good;
    }
  } catch (e) { /* offline or slow: use the saved copy below */ }
  const saved = await cache.match(SHELL);
  return saved || new Response('Offline. Please connect to the internet once and open the app again.\nஇணையம் இல்லை. ஒருமுறை இணையத்தில் ஆப்பை திறக்கவும்.',
    { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

async function handleAsset(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok && res.type === 'basic' && !res.redirected && typeOk(req.url, res)) {
    cache.put(req, res.clone());
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;   // never touch other sites
  event.respondWith(req.mode === 'navigate' ? handleNavigation(event) : handleAsset(req));
});
