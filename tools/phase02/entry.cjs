'use strict';
// Phase 3B entry flow (start, Passport issuing, login method). Built by CentralHub tools/p03b/make_walkthrough.py --entry.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'web/entry');
const types = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', ttf: 'font/ttf' };
// Returns true when handled. The page itself needs the login CSP, so the caller renders it.
function serveEntry(url, res, page, live = false) {
  // 確認専用の公開入口（demo-preview.cjs）だけ: パスキーの代わりのテスト用の本人確認を先に読み込む（AI のブラウザでも通せるように）
  const demo = process.env.PHASE02_DEMO_AUTHN === '1';
  if (url === '/entry/') { const file = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), html = live ? file.replace(/<html\b/, '<html data-live="1"') : file; page(res, demo ? html.replace('<script src="/webauthn.js"></script>', '<script src="/webauthn.js"></script>\n<script src="/entry/demo-authn.js"></script>\n<script src="/entry/demo-authn-use.js"></script>') : html); return true; }
  if (demo && url === '/entry/demo-authn-use.js') { res.writeHead(200, { 'Content-Type': types.js, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); res.end('if (window.SP_DEMO_WEBAUTHN) window.SimpleWebAuthnBrowser = Object.assign({}, window.SimpleWebAuthnBrowser, window.SP_DEMO_WEBAUTHN);'); return true; }
  if (demo && url === '/entry/demo-authn.js') { res.writeHead(200, { 'Content-Type': types.js, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); res.end(fs.readFileSync(path.join(__dirname, 'web/demo-authn.js'))); return true; }
  // 規約の本文は今の公開版の 1 か所から（City の規約画面が文章だけを取り出す）
  const law = /^\/entry\/legal\/(terms|privacy|tokushoho)\.html$/.exec(url);
  if (law) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" }); res.end(fs.readFileSync(path.join(__dirname, '../../frontend/public', law[1] + '.html'))); return true; }
  const name = url.slice('/entry/'.length);
  const type = /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(name) && types[path.extname(name).slice(1)];
  const file = path.join(root, name);
  if (!type || !fs.existsSync(file)) return false;
  res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': /^(?:image|font)\//.test(type) ? 'private, max-age=86400' : 'no-store' });   // 絵と文字の形は 1 日おぼえる。プログラムは毎回読む
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  return true;
}
module.exports = { serveEntry };
