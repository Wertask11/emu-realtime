'use strict';
/* 控え（backup-db.cjs）を、試験用データベースで確かめる: 取る → 別の試験用へ戻す → 1 件ずつ元と同じか比べる */
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8171'; process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { initializeApp } = require('firebase-admin/app'), { getFirestore, Timestamp, GeoPoint } = require('firebase-admin/firestore'), { getAuth } = require('firebase-admin/auth');
const { count, save, restore, enc } = require('./backup-db.cjs');
(async () => {
  const id = Date.now(), A = initializeApp({ projectId: 'demo-backup-a' + id }, 'a'), B = initializeApp({ projectId: 'demo-backup-b' + id }, 'b'), db = getFirestore(A), to = getFirestore(B), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-')), dir = path.join(tmp, 'out');
  const all = { t: new Timestamp(1798000000, 123456000), g: new GeoPoint(33.5, 130.4), r: db.doc('posts/p1'), b: Buffer.from([0, 255, 7]), a: [1, [2].length, { x: null }], n: NaN, i: -Infinity, z: -0, big: 9007199254740991, f: 0.1, s: '日本語\n"改行"', m: { $t: '印と同じ名前', deep: { e: {} } }, e: [] };
  await db.doc('posts/p1').set(all); for (let i = 0, b = db.bulkWriter(); i < 230; i++) { void b.set(db.doc('posts/x' + i), { i }); if (i === 229) await b.close(); }
  await db.doc('sp_quests/q1/commits/0xabc').set({ approved: true });          // 親の記録が無い子
  await db.doc('posts/p1/not_in_code_' + 'zz/c1/deeper_' + 'zz/d1').set({ v: 1 }); await db.doc('posts/p1/not_in_code_' + 'zz/c1').set({ v: 0 });   // コードに名前が無い、深い所
  await getAuth(A).createUser({ uid: 'line:test', displayName: 'ため' });
  const rows = await count(db); assert.equal(rows.posts, 231); assert.equal(rows.commits, 1); assert.equal(rows['deeper_' + 'zz'], 1);
  const r = await save(db, getAuth(A), dir, rows); assert.deepEqual(r.bad, []); assert.equal(r.users, 1);
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700); for (const f of fs.readdirSync(dir)) assert.equal(fs.statSync(path.join(dir, f)).mode & 0o777, 0o600, f);
  await assert.rejects(save(db, getAuth(A), dir, rows));                          // 前の控えに重ねない
  const n = await restore(to, dir); assert.equal(n, 234); assert.deepEqual(await count(to), rows);
  for (const name of Object.keys(rows)) for (const d of (await db.collectionGroup(name).get()).docs) assert.deepEqual(enc((await to.doc(d.ref.path).get()).data()), enc(d.data()), d.ref.path);
  const h = process.env.FIRESTORE_EMULATOR_HOST; delete process.env.FIRESTORE_EMULATOR_HOST; await assert.rejects(restore(to, dir)); process.env.FIRESTORE_EMULATOR_HOST = h;
  fs.rmSync(tmp, { recursive: true }); console.log('BACKUP_OK', n, '件。取る・戻す・比べる、本番へは戻せない'); process.exit(0);
})().catch(e => { console.error('NG', e); process.exit(1); });
