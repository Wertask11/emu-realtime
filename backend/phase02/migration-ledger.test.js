'use strict';
const { test } = require('node:test'), assert = require('node:assert/strict');
const { migrationPlan } = require('./migration-ledger');
const { UNIT, MONTHLY_CAP } = require('../emuer-v2/policy');
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), C = '0x' + 'c'.repeat(40), E = n => (BigInt(n) * UNIT).toString();
const chain = { block: 1, treasuryWei: E(1000000), reservedForRefundsWei: '0', paidThisMonthWei: '0' };
const row = (id, data) => ({ id, data: { status: 'pending', ...data } });
const plan = x => migrationPlan({ legacy: [], rewards: [], paid: new Map(), now: 1e12, chain, ...x });

test('旧残高と申請中の報酬を 1 対 1 で数え、使った分・変換済みは数えない', () => {
  const r = plan({ legacy: [{ id: A, data: { status: 'identity_pending', unconverted: 120 } }, { id: B, data: { status: 'identity_pending', unconverted: 50 } }, { id: C, data: { status: 'converted', unconverted: 70 } }],
    rewards: [row('r1', { recipient: A, amountWei: E(30) }), row('r2', { recipient: B, amountWei: E(50), kind: 'legacy-good-change' }), row('r3', { recipient: A, amountWei: E(9), status: 'spent' })],
    paid: new Map([['r1', 10n * UNIT], ['r2', 0n]]) });
  assert.deepEqual(r.people.map(p => [p.owner, p.amountWei]), [[A, E(140)], [B, E(50)]]);   // B の旧残高は申請と二重に数えない
  assert.equal(r.eligibleWei, E(190)); assert.equal(r.funded, true); assert.deepEqual(r.review, []);
});
test('決めつけない: 読めない支払い・使われうる署名・まとめ・未知の状態は人の確認へ', () => {
  const r = plan({ rewards: [row('u', { recipient: A, amountWei: E(1) }), row('s', { recipient: A, amountWei: E(1), authorizedUntilMs: 1e12 }), row('b', { recipient: A, amountWei: E(1), status: 'bundled' }), row('x', { recipient: A, amountWei: E(1), status: 'odd' })], paid: new Map([['s', 0n]]) });
  assert.deepEqual(r.review.map(x => x.reason), ['chain_unread', 'signature_outstanding', 'bundle', 'unknown_status']);
  assert.equal(r.eligibleWei, '0');
});
test('月の上限と運営の残高を超えない。合計は必ず一致する', () => {
  const legacy = [[A, 300000], [B, 300000]].map(([id, unconverted]) => ({ id, data: { status: 'identity_pending', unconverted } }));
  const r = plan({ legacy }), sum = k => r.people.reduce((s, p) => s + BigInt(p[k]), 0n);
  assert.equal(sum('thisMonthWei'), MONTHLY_CAP); assert.equal(sum('thisMonthWei') + sum('laterWei'), BigInt(r.eligibleWei)); assert.equal(r.monthsAtCap, 2);
  assert.equal(plan({ legacy, chain: { ...chain, treasuryWei: E(1000) } }).funded, false);
});
