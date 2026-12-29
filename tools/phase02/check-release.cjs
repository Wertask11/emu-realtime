'use strict';
/* 公開の前の点検（2026-12-28 第1回監査 A1-003「Git のタグだけで配備すると City が欠ける」）。
   City 一式（約 41MB）は Git に入っていない。配備する物を空の場所に組み立て、その場所のファイルだけで City が読めるかを確かめる。
   使い方: node tools/phase02/check-release.cjs pack <空の置き場所>   … Git の今の版 ＋ City 一式を組み立てて点検
           node tools/phase02/check-release.cjs <配備するフォルダー>  … すでにある物を点検だけする
   どこにも送らない。 */
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process'), { createHash } = require('node:crypto');
const repo = path.join(__dirname, '..', '..'), pack = process.argv[2] === 'pack', dir = path.resolve(process.argv[pack ? 3 : 2] || '');
if (!process.argv[pack ? 3 : 2]) { console.log('使い方: check-release.cjs [pack] <フォルダー>'); process.exit(2); }
const bad = [], ok = m => console.log('OK ' + m), ng = m => { bad.push(m); console.log('NG ' + m); };
const git = (...a) => execFileSync('git', a, { cwd: repo, maxBuffer: 1 << 30 });
if (pack) {
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) { console.log('NG 置き場所が空ではありません'); process.exit(2); }
  const left = String(git('status', '--porcelain')).split('\n').filter(l => l && !/ ((?:backend|tools\/phase02)\/node_modules|frontend\/phase02\/embed-p03b\/|frontend\/public\/wallet-choice\.js)$/.test(l));
  if (left.length) ng('まだ記録（コミット）していない変更があります: ' + left.join(', '));
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['-x', '-C', dir], { input: git('archive', '--format=tar', 'HEAD'), maxBuffer: 1 << 30 });
  const pin = JSON.parse(fs.readFileSync(path.join(dir, 'tools/phase02/preview-embed.json'), 'utf8'));
  try { require(path.join(dir, 'tools/phase02/official-embed.cjs')).loadPreviewEmbed(); ng('City を足す前なのに読めました（別の場所を見ています）'); } catch (e) { e.code === 'ENOENT' ? ok('Git の版だけでは City が欠けることを確かめた') : ng(e.message); }
  fs.cpSync(path.join(repo, 'frontend/phase02', pin.dir), path.join(dir, 'frontend/phase02', pin.dir), { recursive: true });
  try { const r = require('./static-files.cjs').place(dir); ok('Vercel から配るファイルを置いた ' + r.n + ' 件 ' + (r.bytes / 1e6).toFixed(1) + 'MB'); } catch (e) { ng(e.message); }   // 今ある違うファイルとぶつかるときは止まる
  ok('組み立てた版 ' + String(git('rev-parse', 'HEAD')).trim());
}
try {
  const b = require(path.join(dir, 'tools/phase02/official-embed.cjs')).loadPreviewEmbed(), pin = require(path.join(dir, 'tools/phase02/preview-embed.json')), root = path.join(dir, 'frontend/phase02', pin.dir);
  ok('City ' + b.id + ' を、この場所のファイルだけで読めた（' + b.assets.size + ' 件、' + Math.round([...b.assets.values()].reduce((n, a) => n + a.body.length, 0) / 1048576) + 'MB）');
  let n = 0; for (const l of fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8').split('\n').filter(Boolean)) { const [h, f] = l.trim().split(/\s+\*?/); createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex') === h ? n++ : ng('中身が違う ' + f); } ok('照合表と一致 ' + n + ' 件');
} catch (e) { ng('City を読めない: ' + e.message); }
// 2026-12-29: / を新しい入口へ切り替える 1 組（Vercel と Render が同じ決まりを読む）
{ const need = ['frontend/middleware.js', 'frontend/entry-rules.cjs', 'backend/entry-gate.js', 'frontend/public/pass-fetch.js'], none = need.filter(f => !fs.existsSync(path.join(dir, f))); none.length ? ng('入口の切り替えのファイルが無い: ' + none.join(', ')) : ok('入口の切り替えのファイルがそろっている'); }
// Render から大きいファイルを送らない: 同じ URL のファイルが全部 frontend/public にある。音は 1 つにまとめた物だけ
{ const { staticFiles } = require('./static-files.cjs'), pub = path.join(dir, 'frontend/public'), miss = [...staticFiles(dir)].filter(([u, f]) => !fs.existsSync(path.join(pub, u)) || !fs.readFileSync(path.join(pub, u)).equals(fs.readFileSync(f))).map(x => x[0]);
  miss.length ? ng('Vercel 側に無い、または中身が違うファイル ' + miss.length + ' 件: ' + miss.slice(0, 5).join(', ')) : ok('大きくて変わらないファイルは全部 Vercel 側にある');
  const all = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'node_modules' ? [] : e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)]), mp3 = all(dir).filter(f => /\.(mp3|wav|ogg)$/i.test(f)); mp3.length ? ng('ばらの音のファイル ' + mp3.slice(0, 3).join(', ')) : ok('ばらの音のファイルは無い'); }
const v = JSON.parse(fs.readFileSync(path.join(dir, 'frontend/vercel.phase02.json'), 'utf8')), to = p => (v.rewrites.find(r => r.source === p) || {}).destination;
for (const p of ['/api/contact', '/api/phase02/:path*', '/staging/:path*', '/entry', '/city']) to(p) ? ok('行き先がある ' + p) : ng('行き先がない ' + p);
console.log(bad.length ? 'NG release ' + bad.length + ' 件' : 'PASS release'); process.exitCode = bad.length ? 1 : 0;
