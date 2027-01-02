'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'web');
const types = { bin:'application/octet-stream', html:'text/html; charset=utf-8', js:'text/javascript', css:'text/css', json:'application/json',
  woff2:'font/woff2', webp:'image/webp', jpg:'image/jpeg', png:'image/png' };
function serveWeb(url, res) {
  const pathname = url.split('?')[0];
  if (pathname !== '/' && !/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(pathname)) return false;
  const cityAsset = /^\/atlas\/(index\.json|roads\.webp|-?\d+_-?\d+\.bin)$/.test(pathname) || ['/fukuoka.js','/tenjin.js','/atlas.js','/tenjin.webp','/tenjin-tree.webp','/tenjin-road.webp','/tenjin-road-n.webp','/tenjin-walk.webp','/tenjin-walk-n.webp','/tenjin-sky.webp','/tenjin-road-small.webp','/tenjin-road-n-small.webp','/tenjin-sky-small.webp','/tenjin-walk-small.webp','/tenjin-walk-n-small.webp','/schoolpark/vendor/city-three.min.js'].includes(pathname);
  const file = path.join(cityAsset ? path.resolve(__dirname,'../../frontend/public') : root, pathname === '/' ? 'index.html' : pathname);
  const type = types[path.extname(file).slice(1)];
  if (!type || !fs.existsSync(file)) return false;
  res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options':'nosniff', 'Cache-Control':/^(?:image|font)\//.test(type) ? 'private, max-age=86400' : 'no-store',
    'Referrer-Policy':'no-referrer', 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://asset.hexanft.com; font-src 'self'; frame-ancestors 'self'; form-action 'none'; object-src 'none'; base-uri 'none'" });
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
  return true;
}
// City BGM and sound effects. iPhone needs byte ranges to play audio.
const SOUND = /^\/hud\/city-(?:bgm\.[0-9a-f]{10}\.m4a|se\.[0-9a-f]{10}\.bin)$/;   // 名前に中身の版が入っているので、一度受け取ったら聞き直さなくてよい
function serveSound(req, res) {
  const url = req.url.split('?')[0];
  if (req.method !== 'GET' || !SOUND.test(url)) return false;
  const file = path.join(root, url); if (!fs.existsSync(file)) return false;
  const size = fs.statSync(file).size, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''), ask = m && (m[1] || m[2]);
  const from = ask ? (m[1] ? +m[1] : Math.max(0, size - +m[2])) : 0, to = ask && m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  const head = { 'Content-Type': url.endsWith('.bin') ? 'application/octet-stream' : 'audio/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' };
  if (from > to) { res.writeHead(416, { ...head, 'Content-Range': 'bytes */' + size }); res.end(); return true; }
  res.writeHead(ask ? 206 : 200, { ...head, 'Content-Length': to - from + 1, ...(ask ? { 'Content-Range': `bytes ${from}-${to}/${size}` } : {}) });
  fs.createReadStream(file, { start: from, end: to }).on('error', () => res.destroy()).pipe(res);
  return true;
}
module.exports = { serveWeb, serveSound, SOUND };
