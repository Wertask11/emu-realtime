'use strict';
/* 本番データベースの控えを、この PC に取る（読むだけ。本番には何も書かない）。
   数えるだけ:   node tools/phase02/backup-db.cjs
   控えを取る:   node tools/phase02/backup-db.cjs --save <新しいフォルダー>
   戻す（restore）は、試験用データベースにだけ使える。本番へ戻すときは、創業者の承認を取ってから別に行う。
   控えには会員の情報が入る。フォルダーは本人だけが開ける形で作り、GitHub やクラウドには置かない。 */
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { once } = require('node:events');
const { Timestamp, GeoPoint, DocumentReference, FieldPath } = require('firebase-admin/firestore');
const ROOT = path.resolve(__dirname, '../..'), LIMIT = 40000, PAGE = 50;
// 子の置き場所（subcollection）の名前は、コードに出てくる名前と、実際の記録を少し見て見つけた名前から集める。どの深さでも名前ごとにまとめて読む
function namesInCode() {
  const out = new Set(require('./backup-names.json')), walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === 'node_modules' || e.name.startsWith('.')) continue; const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.(c?js|html)$/.test(e.name) && fs.statSync(f).size < 4e6) for (const m of fs.readFileSync(f, 'utf8').matchAll(/collection(?:Group)?\(\s*(?:db\s*,\s*)?["'`]([A-Za-z0-9_-]+)["'`]/g)) out.add(m[1]); } };
  for (const d of ['backend', 'tools/phase02', 'frontend/public']) if (fs.existsSync(path.join(ROOT, d))) walk(path.join(ROOT, d)); return out;
}
const enc = v => {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : { $n: Object.is(v, -0) ? '-0' : String(v) };
  if (v instanceof Timestamp) return { $t: [v.seconds, v.nanoseconds] };
  if (v instanceof GeoPoint) return { $g: [v.latitude, v.longitude] };
  if (v instanceof DocumentReference) return { $r: v.path };
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return { $b: Buffer.from(v).toString('base64') };
  if (Array.isArray(v)) return { $a: v.map(enc) };
  if (Object.getPrototypeOf(v) === Object.prototype) return { $m: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) };
  throw Error('控えに書けない種類の値: ' + v.constructor.name);
};
const dec = (v, db) => {
  if (v === null || typeof v !== 'object') return v; const [k] = Object.keys(v), x = v[k];
  return k === '$n' ? Number(x) : k === '$t' ? new Timestamp(x[0], x[1]) : k === '$g' ? new GeoPoint(x[0], x[1]) : k === '$r' ? db.doc(x) : k === '$b' ? Buffer.from(x, 'base64') : k === '$a' ? x.map(i => dec(i, db)) : Object.fromEntries(Object.entries(x).map(([n, i]) => [n, dec(i, db)]));
};
async function each(list, n, fn) { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); }
async function count(db) {
  const names = new Set([...namesInCode(), ...(await db.listCollections()).map(c => c.id)]), rows = {};
  for (let todo = [...names]; todo.length;) {
    const found = new Set();
    await each(todo, 8, async name => {
      const g = db.collectionGroup(name), n = (await g.count().get()).data().count; if (!n) return; rows[name] = n;
      for (const d of (await g.limit(5).get()).docs) for (const c of await d.ref.listCollections()) if (!names.has(c.id)) found.add(c.id);
    });
    todo = [...found]; todo.forEach(x => names.add(x));
  }
  return rows;
}
async function save(db, auth, dir, rows, say = () => { }) {
  fs.mkdirSync(dir, { mode: 0o700 }); const got = {};
  const open = f => { const z = zlib.createGzip(), w = fs.createWriteStream(path.join(dir, f), { mode: 0o600, flags: 'wx' }); z.pipe(w); return { line: async o => { if (!z.write(JSON.stringify(o) + '\n')) await once(z, 'drain'); }, end: async () => { z.end(); await once(w, 'close'); } }; };
  await each(Object.keys(rows), 4, async name => {
    const f = open(name + '.jsonl.gz'); let last = null, n = 0;
    for (;;) { let q = db.collectionGroup(name).orderBy(FieldPath.documentId()).limit(PAGE); if (last) q = q.startAfter(last); const s = await q.get(); for (const d of s.docs) { await f.line({ p: d.ref.path, d: enc(d.data()) }); n++; } if (s.size < PAGE) break; last = s.docs[s.size - 1]; }
    await f.end(); got[name] = n; say(name, n);
  });
  let users = 0; { const f = open('_login-users.jsonl.gz'); let t; do { const r = await auth.listUsers(1000, t); for (const u of r.users) { await f.line(u.toJSON()); users++; } t = r.pageToken; } while (t); await f.end(); }
  const check = {}; for (const name of Object.keys(got)) check[name] = zlib.gunzipSync(fs.readFileSync(path.join(dir, name + '.jsonl.gz'))).toString('utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).length;   // 書いたものを読み直す
  const bad = Object.keys(rows).filter(k => check[k] !== got[k] || got[k] < rows[k]);
  fs.writeFileSync(path.join(dir, '_summary.json'), JSON.stringify({ at: new Date().toISOString(), documents: got, users, bad }, null, 1), { mode: 0o600 }); return { got, users, bad };
}
async function restore(db, dir) {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('戻せるのは、試験用データベースだけです'); let n = 0;
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.jsonl.gz') && !x.startsWith('_'))) { const b = db.bulkWriter(); for (const l of zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString('utf8').split('\n').filter(Boolean)) { const o = JSON.parse(l); void b.set(db.doc(o.p), dec(o.d, db)); n++; } await b.close(); }
  return n;
}
module.exports = { count, save, restore, enc, dec, namesInCode };
if (require.main === module) (async () => {
  const a = require('firebase-admin'); a.initializeApp({ credential: a.credential.applicationDefault() }); const db = a.firestore(), at = process.argv.indexOf('--save'), rows = await count(db);
  const total = Object.values(rows).reduce((x, y) => x + y, 0); console.log('置き場所の数：' + Object.keys(rows).length + '　記録の数：' + total);
  if (at < 0) return console.log('数えただけです。控えは、まだ取っていません');
  if (total > LIMIT && process.env.BACKUP_ANYWAY !== 'yes') { console.log('止めました：1日の無料の読み取り（5万件）に近いので、このまま取ると本番の Emu が止まるおそれがあります'); process.exitCode = 1; return; }
  const dir = path.resolve(process.argv[at + 1]), r = await save(db, a.auth(), dir, rows);
  console.log('控えた記録：' + Object.values(r.got).reduce((x, y) => x + y, 0) + '　ログインの記録：' + r.users + '　足りない置き場所：' + (r.bad.join(', ') || 'なし')); if (r.bad.length) process.exitCode = 1;
})().catch(e => { console.error('止まりました：' + (e.code || '') + ' ' + String(e.message).slice(0, 200)); process.exit(1); });
