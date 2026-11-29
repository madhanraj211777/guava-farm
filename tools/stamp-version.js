#!/usr/bin/env node
/* Stamps service-worker.js with a hash of all app files, so phones refresh their cache
 * whenever (and only when) a file changed.   Usage:  node tools/stamp-version.js
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const swPath = path.join(root, 'service-worker.js');
let sw = fs.readFileSync(swPath, 'utf8');

const m = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
if (!m) throw new Error('ASSETS list not found in service-worker.js');
const files = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).filter((f) => f !== './');

const hash = crypto.createHash('sha256');
for (const f of files) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) throw new Error('Listed in ASSETS but missing: ' + f);
  hash.update(f).update(fs.readFileSync(p));
}
// the service worker's own code counts too (without its version line)
hash.update(sw.replace(/const CACHE_VERSION = '[^']*';/, ''));
const version = 'gfb-' + hash.digest('hex').slice(0, 10);
sw = sw.replace(/const CACHE_VERSION = '[^']*';/, `const CACHE_VERSION = '${version}';`);
fs.writeFileSync(swPath, sw);
console.log('service-worker.js stamped:', version, '(' + files.length + ' files)');
