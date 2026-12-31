'use strict';
/* 大きくて変わらないファイルを Vercel から配る（2026-12-29 創業者）。Render の無料枠は送る量が月 5GB しかないため。
   同じ URL のまま frontend/public に置くと、Vercel は転送の設定より先に自分のファイルを返す。3443 や、置き忘れたときは、今までどおりサーバーが返す。
   ページ（.html）と、人によって変わる物は入れない。それは今までどおりサーバーが、本人を確かめて返す。
   使い方: node tools/phase02/static-files.cjs <配備するフォルダー>   … その中の frontend/public へ写す（今ある違う中身のファイルは絶対に上書きしない） */
const fs = require('node:fs'), path = require('node:path');
const ROUTED = /^\/(?:entry\/(?!legal\/|demo-)|hud\/|fonts\/|assets\/(?:brand|ehon)\/|js\/(?:city-shell|wallet-balances)\.js$|(?:app|city-shell|fonts)\.css$|(?:pass-orders|preview-client)\.js$)/;
const walk = (d, at = '') => fs.readdirSync(path.join(d, at), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d, at + '/' + e.name) : [at + '/' + e.name]);
// 返すもの: Map<URL, 元のファイル>
function staticFiles(root) {
  const web = path.join(root, 'tools/phase02/web'), pin = JSON.parse(fs.readFileSync(path.join(root, 'tools/phase02/preview-embed.json'), 'utf8')), embed = path.join(root, 'frontend/phase02', pin.dir), all = new Map();
  for (const url of walk(web)) if (ROUTED.test(url) && !url.endsWith('.html')) all.set(url, path.join(web, url));
  if (fs.existsSync(embed)) for (const f of walk(path.join(embed, 'city-app/Build'))) all.set('/city-app/Build' + f, path.join(embed, 'city-app/Build', f));
  all.set('/webauthn.js', require('./deps.cjs').file('@simplewebauthn/browser').replace(/([\\/]@simplewebauthn[\\/]browser)[\\/].*$/, '$1/dist/bundle/index.umd.min.js'));
  return all;
}
/* 最初のページも Vercel から出す（2026-12-31 創業者）。無料の Render は 15 分で眠り、起きるまで黒い画面が見えるため。
   入れる人だけの物は入っていない。入ってよいかは、今までどおりサーバーが、ページの中からの問い合わせで決める */
const PAGES = { '/entry/index.html': 'tools/phase02/web/entry/index.html', '/city/index.html': 'tools/phase02/city-shell.html', '/entry/inquiry.html': 'tools/phase02/web/entry/inquiry.html' };
const page = (root, url) => { const t = fs.readFileSync(path.join(root, PAGES[url]), 'utf8'); return url === '/entry/inquiry.html' ? t : t.replace(/<html\b/, '<html data-live="1"'); };
function place(root) {
  let n = 0, bytes = 0; const pub = path.join(root, 'frontend/public');
  for (const [url, from] of staticFiles(root)) {
    const to = path.join(pub, url), body = fs.readFileSync(from);
    if (fs.existsSync(to) && !fs.readFileSync(to).equals(body)) throw Error('今ある違うファイルとぶつかる: ' + url);
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, body); n++; bytes += body.length;
  }
  for (const url of Object.keys(PAGES)) { const to = path.join(pub, url), body = page(root, url); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, body); n++; bytes += Buffer.byteLength(body); }
  return { n, bytes };
}
module.exports = { staticFiles, place, PAGES, page };
if (require.main === module) { const r = place(path.resolve(process.argv[2])); console.log('STATIC ' + r.n + ' 件 ' + (r.bytes / 1e6).toFixed(1) + 'MB'); }
