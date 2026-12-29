'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createKycProvider } = require('./kyc-provider');
const { classifyPassEvidence, migrationPhase, passAfterReturn, inspectWalletPlan, WINDOW_MS } = require('./founder-policy');
const { paymentRecordId, classifyJpycTransfer } = require('./jpyc-match');
const { DECIDED_RETURN_ADDRESS, decidedReturnConfig, resolveReturnDestination, reviewPassReturn } = require('./return-destination');
const { draftPassRegistry } = require('./official-pass-registry');
const { queryOfficialPass } = require('./pass-holding');
const { walletHub } = require('./wallet-hub');
const { quoteJpyc, reviewJpycPayment, planPayOutcome } = require('./pay-connector');
const { qualifyOfficialPass, acceptHexaProof } = require('./pass-qualification');
const { summarizeMigrationLedger } = require('./emuer-migration-audit');
const { UNIT } = require('../emuer-v2/policy');

test('未設定の本人確認は unknown のまま', async () => {
  const provider = createKycProvider(null);
  const result = await provider.lookup('SP-1');
  assert.equal(result.status, 'unknown');
  assert.equal(result.configured, false);
});

test('本人確認結果は状態と識別子と日時だけを受け、書類項目は捨てて unknown にする', async () => {
  const provider = createKycProvider({
    async lookup() {
      return { status: 'verified', subjectRef: 'opaque', checkedAt: 1, expiresAt: Date.now() + 1000, name: 'hidden' };
    }
  });
  const rejected = await provider.lookup('SP-1');
  assert.equal(rejected.status, 'unknown');
  assert.equal(rejected.rejected, 'fields');
});

test('購入記録はチェーン上の保有にしない', () => {
  assert.equal(classifyPassEvidence('paid_users').chainHolding, 'unknown');
  assert.equal(classifyPassEvidence('chain', null).cityAdmission, 'deny');
  assert.equal(classifyPassEvidence('chain', 'absent').cityAdmission, 'pass_absent');
});

test('移行の通常30日と、期間後の遅延申請を分ける', () => {
  const start = 1_000_000;
  assert.equal(migrationPhase(start - 1, start), 'before_opening');
  assert.equal(migrationPhase(start + WINDOW_MS - 1, start), 'open');
  assert.equal(migrationPhase(start + WINDOW_MS, start), 'late');
  assert.equal(migrationPhase(start, null), 'not_opened');
});

test('別の公式パスが残る返却ではパス条件を維持し、不明は非保有にしない', () => {
  assert.equal(passAfterReturn('held'), 'still_holding');
  assert.equal(passAfterReturn('absent'), 'no_remaining_pass');
  assert.equal(passAfterReturn('unknown'), 'unknown');
});

test('内蔵 Wallet は必須だが、未承認の事業者とサーバー単独署名は拒む', () => {
  assert.equal(inspectWalletPlan({ embeddedRequired: true, vendorAdopted: false, serverCanSignAlone: false }).custodial, false);
  assert.throws(() => inspectWalletPlan({ embeddedRequired: true, vendorAdopted: true }), /vendor_not_approved/);
  assert.throws(() => inspectWalletPlan({ embeddedRequired: true, vendorAdopted: true, vendor: 'other' }), /vendor_not_approved/);
  assert.deepEqual(inspectWalletPlan({ embeddedRequired: true, vendorAdopted: true, vendor: 'crossmint' }), { custodial: false, vendorAdopted: true });
  assert.throws(() => inspectWalletPlan({ embeddedRequired: true, vendorAdopted: true, vendor: 'crossmint', serverCanSignAlone: true }), /server_signature/);
  assert.throws(() => inspectWalletPlan({ embeddedRequired: true, privateKey: 'x' }), /key_material/);
});

test('未確認の公式パス一覧では RPC を呼ばず、購入記録では入場しない', async () => {
  let calls = 0;
  const draft = await queryOfficialPass({
    registry: draftPassRegistry(),
    readSeries() { calls += 1; return [{ amount: '1' }]; },
    addresses: ['0x' + 'ab'.repeat(20)]
  });
  assert.equal(draft.status, 'unknown');
  assert.equal(calls, 0);
  const confirmed = {
    founderConfirmed: true,
    admissionEnabled: true,
    series: [{ id: 'second', holderWalletProvesOwnership: true }]
  };
  const held = await queryOfficialPass({
    registry: confirmed,
    readSeries: async () => [{ amount: '1' }],
    addresses: ['0x' + 'ab'.repeat(20)]
  });
  assert.equal(held.status, 'verified');
  const hexa = await queryOfficialPass({
    registry: { ...confirmed, series: [{ id: 'first', holderWalletProvesOwnership: false }] },
    readSeries: async () => [{ amount: '0' }],
    addresses: ['0x' + 'ab'.repeat(20)]
  });
  assert.equal(hexa.status, 'unknown');
});

test('同じ住所の外部と内蔵は一つにまとめ、署名は資産を動かさない', () => {
  const address = '0x' + 'cd'.repeat(20);
  const hub = walletHub([
    { kind: 'external', address, verified: true },
    { kind: 'embedded', address: address.toUpperCase(), verified: false }
  ]);
  assert.equal(hub.links.length, 1);
  assert.deepEqual(hub.links[0].kinds.sort(), ['embedded', 'external']);
  assert.equal(hub.vendorAdopted, false);
  assert.match(hub.challenge('SP-1', address, 'parent'), /does not move assets/);
  assert.throws(() => hub.challenge('SP-1', address, 'unity'), /parent_only/);
});

test('JPYC の見積は現行コントラクトで、決済実行はしない', () => {
  const quote = quoteJpyc({
    orderId: 'ord-1', amount: 5n,
    from: '0x' + '11'.repeat(20), to: '0x' + '22'.repeat(20), expiresAt: 100
  });
  assert.equal(quote.token, '0xe7c3d8c9a439fede00d2600032d5db0be71c3c29');
  assert.equal(quote.execute, false);
  const transfer = { ok: true, confirmations: 2, from: quote.from, to: quote.to, value: 5n, txHash: '0x' + 'ab'.repeat(32), logIndex: 1 };
  const review = reviewJpycPayment({ ...quote, chainId: 137, confirmations: 2, now: 50, amount: 5n }, transfer, 'ord-1');
  assert.equal(review.settle, false);
  assert.equal(review.verdict, 'matched');
  assert.equal(reviewJpycPayment({ ...quote, chainId: 137, confirmations: 2, now: 50, amount: 5n }, transfer, 'ord-2').verdict, 'already_used');
});

test('第三弾は未発行を欠番にせず、購入記録だけでは入場しない', () => {
  const third = draftPassRegistry().series.find((series) => series.id === 'third');
  assert.equal(third.standard, 'erc721');
  assert.equal(third.contract, null);
  assert.equal(third.unissuedIsExpected, true);
  assert.equal(qualifyOfficialPass([{ method: 'hexa', status: 'legacy_record' }, { method: 'external', status: 'absent' }]).status, 'unknown');
  assert.equal(qualifyOfficialPass([{ method: 'embedded', status: 'verified' }]).status, 'verified');
  assert.equal(qualifyOfficialPass([{ method: 'external', status: 'absent' }, { method: 'embedded', status: 'absent' }]).status, 'absent');
  const proof = acceptHexaProof({
    source: 'operator_confirmed_hexa', passportId: 'SP-1', tokenKey: 'first:1', expiresAt: 200, now: 100
  }, {});
  assert.equal(proof.accepted, true);
  assert.equal(proof.onChainBalance, 'separate');
  assert.equal(acceptHexaProof({ source: 'paid_users', passportId: 'SP-1', tokenKey: 'first:1' }, {}).reason, 'purchase_record_is_not_current_holding');
  assert.equal(acceptHexaProof({
    source: 'operator_confirmed_hexa', passportId: 'SP-2', tokenKey: 'first:1', expiresAt: 200, now: 100
  }, proof.bindings).reason, 'duplicate_token');
});

test('決裁済みの返却先でも移転せず、紐付け解除は移転完了にしない', () => {
  const decided = reviewPassReturn({
    reauthenticated: true, signed: true, custody: 'withdrawable', otherHolding: 'held', serverConfig: decidedReturnConfig()
  });
  assert.equal(decided.transfer, false);
  assert.equal(decided.address, DECIDED_RETURN_ADDRESS);
  assert.equal(decided.eligibility, 'still_holding');
  assert.equal(decided.unlinkCompletesTransfer, false);
  const hexa = reviewPassReturn({
    reauthenticated: true, signed: true, custody: 'hexa', otherHolding: 'unknown', serverConfig: decidedReturnConfig()
  });
  assert.equal(hexa.reason, 'hexa_withdrawal_unavailable');
  assert.equal(hexa.eligibility, 'unknown');
  assert.equal(reviewPassReturn({ reauthenticated: false, signed: true, serverConfig: decidedReturnConfig() }).reason, 'reauth_required');
});

test('JPYC の一致でも履行と返金は実行せず、公式パスのカード払いは Stripe の承認まで渡さない', () => {
  assert.equal(planPayOutcome({ paymentVerdict: 'matched' }).wouldProvide, true);
  assert.equal(planPayOutcome({ paymentVerdict: 'matched' }).provide, false);
  assert.equal(planPayOutcome({ paymentVerdict: 'matched', alreadyFulfilled: true }).reason, 'already_fulfilled');
  assert.equal(planPayOutcome({ paymentVerdict: 'matched', fulfillmentFailed: true }).wouldRefund, true);
  assert.equal(planPayOutcome({ productKind: 'official_pass_nft', rail: 'stripe', paymentVerdict: 'matched' }).reason, 'stripe_nft_approval_required');
  const approved = planPayOutcome({ productKind: 'official_pass_nft', rail: 'stripe', stripeNftApproved: true, paymentVerdict: 'matched' });
  assert.equal(approved.wouldProvide, true);
  assert.equal(approved.provide, false);
});

test('移行原資の集計は識別子を出さず、台帳を書かない', () => {
  const summary = summarizeMigrationLedger([
    { kind: 'offchain', amount: 3n * UNIT, passportId: 'hidden' },
    { kind: 'unpaid', amount: 2n * UNIT, uid: 'hidden' }
  ], { treasuryBalance: 10n * UNIT, reservedForRefunds: 1n * UNIT, productionRowsRead: false });
  assert.equal(summary.offchainWhole, '3');
  assert.equal(summary.unpaidWhole, '2');
  assert.equal(summary.availableWhole, '9');
  assert.equal(summary.migrationSubjects, 1);
  assert.equal(summary.writes, false);
  assert.equal(JSON.stringify(summary).includes('hidden'), false);
  assert.equal(summary.monthlyCapWhole, '416000');
});

test('返却先はサーバー設定だけを使い、未設定では移転しない', () => {
  const address = '0x1111111111111111111111111111111111111111';
  assert.equal(resolveReturnDestination({}).reason, 'address_unset');
  assert.throws(() => resolveReturnDestination({ officialPassReturnAddress: address }, address), /client_destination/);
  const configured = resolveReturnDestination({ officialPassReturnAddress: address });
  assert.equal(configured.transfer, false);
  assert.equal(configured.reason, 'transfer_not_approved');
  assert.equal(configured.address, address);
});

test('JPYC の同一ログは一つの記録になり、不足と過剰を一致と分けない', () => {
  assert.equal(paymentRecordId('0x' + 'ab'.repeat(32), 4), '0x' + 'ab'.repeat(32) + ':4');
  const quote = { chainId: 137, amount: 10n, from: '0xa', to: '0xb', confirmations: 2, expiresAt: 100, now: 50 };
  const base = { ok: true, confirmations: 2, from: '0xa', to: '0xb', value: 10n };
  assert.equal(classifyJpycTransfer(quote, base), 'matched');
  assert.equal(classifyJpycTransfer(quote, { ...base, value: 9n }), 'underpaid');
  assert.equal(classifyJpycTransfer(quote, { ...base, value: 11n }), 'overpaid');
  assert.equal(classifyJpycTransfer({ ...quote, now: 101 }, base), 'expired');
});
