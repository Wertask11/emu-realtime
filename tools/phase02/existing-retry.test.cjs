'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { again, renewable } = require('./existing-auth.cjs');
const never = () => new Promise(() => {});
test('a dead connection is replaced and the check still succeeds', async () => {
  let made = 0; const closed = []; const { db, renew } = renewable(() => { const n = ++made; return { read: () => n === 1 ? never() : Promise.resolve('verified'), terminate: () => { closed.push(n); } }; }, 5);
  assert.equal(await again(() => db.read(), renew, 20, 300), 'verified'); assert.equal(made, 2);
  await new Promise(r => setTimeout(r, 30)); assert.deepEqual(closed, [1]);
});
test('a slow first answer is still used, and a definite refusal is not retried', async () => {
  let n = 0; assert.equal(await again(() => ++n === 1 ? new Promise(r => setTimeout(() => r('first'), 40)) : never(), () => {}, 10, 300), 'first');
  let m = 0; await assert.rejects(again(async () => { m++; throw Error('EXISTING_PASSPORT_REQUIRED'); }, () => {}, 10, 300), /EXISTING_PASSPORT/); assert.equal(m, 1);
});
test('errors: retried once, then reported; no answer ends at the limit', async () => {
  let n = 0; assert.equal(await again(async () => { if (++n === 1) throw Error('14 UNAVAILABLE'); return 'ok'; }, () => {}, 50, 300), 'ok');
  await assert.rejects(again(async () => { throw Error('14 UNAVAILABLE'); }, () => {}, 50, 300), /UNAVAILABLE/);
  await assert.rejects(again(never, () => {}, 10, 60), /IDENTITY_TIMEOUT/); await assert.rejects(again(never, null, 10, 60), /IDENTITY_TIMEOUT/);
  await assert.rejects(again(async () => { throw Error('x'); }, null, 50, 300), /^Error: x$/);
});
