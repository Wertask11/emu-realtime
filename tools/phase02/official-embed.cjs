'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const frontend = path.join(__dirname, '..', '..', 'frontend', 'phase02');
const OFFICIAL = { dir: 'embed', id: 'p02-embed-20261215-1908', sha256: 'e8547ef6cc31222ee17706dfcfa5595e7849e388b64355b7455ba3b32ab8f3b3' };

// Unity loads its framework from a blob URL. script-src without blob stops startup at 90%.
const childPolicy = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'";

function loadEmbed(pin) {
  const root = path.join(frontend, pin.dir);
  const raw = fs.readFileSync(path.join(root, 'MANIFEST.json'));
  const manifestSha256 = createHash('sha256').update(raw).digest('hex');
  if (manifestSha256 !== pin.sha256) throw Error('unapproved_embed_manifest');
  const manifest = JSON.parse(raw);
  const headerDoc = JSON.parse(fs.readFileSync(path.join(root, 'headers.json'), 'utf8'));
  if (manifest.kind !== 'embed' || manifest.buildId !== pin.id) {
    throw new Error('official_embed_mismatch');
  }
  const assets = new Map();
  for (const file of manifest.files) {
    if (!file.path.startsWith('city-app/')) continue;
    const spec = headerDoc.headers[file.path] || {};
    const body = fs.readFileSync(path.join(root, file.path));
    if (body.length !== file.length) throw new Error('official_embed_length');
    if (createHash('sha256').update(body).digest('hex') !== file.sha256) throw new Error('official_embed_hash');
    assets.set('/' + file.path, {
      type: spec['Content-Type'] || 'application/octet-stream',
      encoding: spec['Content-Encoding'],
      cache: spec['Cache-Control'] || 'no-cache',
      referrer: spec['Referrer-Policy'],
      robots: spec['X-Robots-Tag'],
      csp: file.path.endsWith('index.html') ? childPolicy : false,
      etag: '"' + file.sha256 + '"',
      serveDirect: file.path === 'city-app/index.html',
      body
    });
  }
  if (!assets.has('/city-app/index.html') || assets.size !== 5) throw new Error('official_embed_files');
  return { id: manifest.buildId, manifestSha256, stationIds: [], assets };
}

const loadOfficialEmbed = () => loadEmbed(OFFICIAL);
// Phase 3B City UI under review: protected Preview only. The approved build above is untouched.
const loadPreviewEmbed = () => loadEmbed(require('./preview-embed.json'));
module.exports = { loadOfficialEmbed, loadPreviewEmbed };
