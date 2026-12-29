'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { authState } = require('../../backend/phase02/auth-state');
async function run() {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8171');
  const app = initializeApp({ projectId: 'demo-schoolpark-phase02' });
  try {
    let now = 1000;
    const db = getFirestore(app);
    const first = authState(db, () => now);
    const second = authState(db, () => now);
    const token = randomUUID();
    await first.create('session', token, { uid: 'isolated-test', expires: 2000 });
    assert.equal((await second.read('session', token)).uid, 'isolated-test');
    await second.remove('session', token);
    assert.equal(await first.read('session', token), null);
    await first.create('challenge', token, { expires: 2000 });
    const results = await Promise.all(Array.from({ length: 8 }, () => second.consume('challenge', token)));
    assert.equal(results.filter(Boolean).length, 1);
    await first.create('challenge', token, { expires: 2000 });
    now = 2000;
    assert.equal(await second.consume('challenge', token), null);
    assert.equal(await first.read('challenge', token), null);
    console.log('PASS: independent instances share state, revoke sessions, consume once under 8 concurrent requests, reject expiry boundary.');
  } finally { await deleteApp(app); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
