'use strict';
/* 試験用: 本番の Vercel と同じ順番（自分のファイル → 転送）で返し、送った量を Vercel と Render に分けて数える。この PC の中だけ。
   設定は frontend/vercel.phase02.json をそのまま読む。Vercel は文字のファイルを圧縮して送る。Render からは圧縮なしで受け取る（多めに出る側で数える）。 */
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), zlib = require('node:zlib'), { createHash } = require('node:crypto');
const TYPES = { html: 'text/html; charset=utf-8', js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', ico: 'image/x-icon', woff2: 'font/woff2', ttf: 'font/ttf', m4a: 'audio/mp4', bin: 'application/octet-stream', unityweb: 'application/octet-stream' };
// 本物の Vercel と同じ合い方（2026-12-29 確認用ページで照合）: 「:path*」は、最後が「/」の住所には合わない。/entry/ などは 1 行ずつ要る。続いた「//」にも合わない
const rx = s => new RegExp('^' + s.replace(/\/:([a-z]+)\*/g, '(?:/(?<$1>[^/]+(?:/[^/]+)*))?').replace(/\/:([a-z]+)/g, '/(?<$1>[^/]+)') + '$');
const fill = (to, m) => to.replace(/:([a-z]+)\*?/g, (_, k) => m.groups[k] || '');
function front({ root, port, backend }) {
  const conf = JSON.parse(fs.readFileSync(path.join(root, 'frontend/vercel.phase02.json'), 'utf8')), pub = path.join(root, 'frontend/public');
  const rewrites = conf.rewrites.map(r => ({ re: rx(r.source), to: r.destination })), redirects = conf.redirects.map(r => ({ re: rx(r.source), host: r.has[0].value, to: r.destination })), heads = conf.headers.map(h => ({ re: rx(h.source), h: h.headers })), etags = new Map(), log = [];
  const extra = p => Object.assign({}, ...heads.filter(x => x.re.test(p)).map(x => Object.fromEntries(x.h.map(k => [k.key.toLowerCase(), k.value]))));
  const count = (res, from, p) => { const s = res.socket, a = s.bytesWritten; res.on('close', () => log.push({ from, path: p, status: res.statusCode, bytes: s.bytesWritten - a, at: Date.now() })); };
  const server = http.createServer(async (req, res) => {
    { const p = req.url.split('?')[0], r = redirects.find(r => r.host === req.headers.host && r.re.test(p)); if (r) { const u = new URL(r.to); res.writeHead(307, { location: u.origin + fill(u.pathname, r.re.exec(p)) + req.url.slice(p.length) }); return res.end(); } }   // 旧住所からの転送
    // 本番と同じく、frontend/middleware.js を先に通す（/ と .html だけ）
    if (/^\/(?:[^?]*\.html)?(?:\?|$)/.test(req.url)) {
      const { default: middleware } = await import(require('node:url').pathToFileURL(path.join(root, 'frontend/middleware.js')));
      const r = middleware(new Request('http://' + req.headers.host + req.url, { headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string') }));
      if (r && !r.headers.get('x-middleware-next')) { res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(); }
      if (r) res.setHeader('Set-Cookie', r.headers.get('set-cookie'));
    }
    const p = decodeURIComponent(req.url.split('?')[0]), plain = path.join(pub, p), file = fs.existsSync(plain) && fs.statSync(plain).isDirectory() ? path.join(plain, 'index.html') : plain;
    if (/^(GET|HEAD)$/.test(req.method) && file.startsWith(pub) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      count(res, 'vercel', p); let body = fs.readFileSync(file); const tag = etags.get(file) || '"' + createHash('md5').update(body).digest('hex') + '"'; etags.set(file, tag);
      const h = { 'content-type': TYPES[path.extname(file).slice(1)] || 'application/octet-stream', etag: tag, 'accept-ranges': 'bytes', ...extra(p) };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      if (m) { const a = +m[1], b = Math.min(m[2] ? +m[2] : body.length - 1, body.length - 1); res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${body.length}`, 'content-length': b - a + 1 }); return res.end(body.subarray(a, b + 1)); }
      if (!h['content-encoding'] && /\.(html|js|css|json|svg)$/.test(file) && /br/.test(req.headers['accept-encoding'] || '')) { body = zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); h['content-encoding'] = 'br'; }
      res.writeHead(200, { ...h, 'content-length': body.length }); return res.end(body);
    }
    const hit = rewrites.map(r => ({ m: r.re.exec(p), to: r.to })).find(x => x.m), known = hit && hit.to.startsWith('https://emu-realtime.onrender.com');
    if (!known) { if (!/^\/(?:v1\/|api\/)/.test(p)) { count(res, 'none', p); res.writeHead(404); return res.end('NOT_FOUND'); } }   // 転送の設定が無い URL は、本番でも 404
    // 今の Emu の画面は /api を Render へ直接呼ぶ（試験では同じ番号に書き換えてあるので、ここを通す）
    count(res, known ? 'render' : 'render-direct', p); const to = known ? fill(hit.to.slice('https://emu-realtime.onrender.com'.length), hit.m) : p, q = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const up = http.request({ host: '127.0.0.1', port: backend, path: encodeURI(to) + q, method: req.method, headers: { ...req.headers, 'accept-encoding': 'identity' } }, r => { const h = { ...r.headers }; if (known) Object.assign(h, extra(p)); res.writeHead(r.statusCode, h); r.pipe(res); });
    up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); }); req.pipe(up);
  });
  return new Promise(ok => server.listen(port, () => ok({ server, log, sum(from = 0) { const o = {}; for (const l of log.slice(from)) { const k = o[l.from] ||= { bytes: 0, count: 0, paths: {} }; k.bytes += l.bytes; k.count++; const g = l.path; k.paths[g] = (k.paths[g] || 0) + l.bytes; } return o; } })));
}
module.exports = { front, rx };
