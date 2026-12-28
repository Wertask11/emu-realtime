'use strict';
/* EMUER の移行と公式パスの返却の予行（書き込み・送金・署名の代行はしない）。
   - チェーン: 本物の Polygon から、運営の EMUER 残高・返金の取り置き・今月の支払い済みを読むだけ
   - 台帳: 隔離した Firestore エミュレータに置いた見本の行（本番の台帳は読まない）
   使い方: NODE_PATH=backend/node_modules node tools/phase02/emuer-dryrun.cjs [出力先.json] */
const { createHash } = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const back = path.resolve(__dirname, '../../backend'), need = require('node:module').createRequire(back + '/package.json');
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8171';
const { ethers } = need('ethers'), { initializeApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const { migrationPlan } = require('../../backend/phase02/migration-ledger'), { migrationPhase, WINDOW_MS } = require('../../backend/phase02/founder-policy');
const { returnSignature } = require('../../backend/phase02/return-signature'), { reviewPassReturn, decidedReturnConfig } = require('../../backend/phase02/return-destination');
const { authState } = require('../../backend/phase02/auth-state'), { createWalletSignatureVerifier } = require('../../backend/wallet-signature');
const { EMUER_V2, TREASURY } = require('../../backend/mitemiru'), { UNIT } = require('../../backend/emuer-v2/policy');
const whole = w => ethers.utils.formatUnits(w, 18), E = n => (BigInt(n) * UNIT).toString();

(async () => {
  const report = { at: new Date().toISOString(), writesToChain: false, productionLedgerRead: false };
  const provider = new ethers.providers.JsonRpcProvider({ url: process.env.POLYGON_RPC_URL || 'https://polygon-bor-rpc.publicnode.com', timeout: 15000 });
  const c = new ethers.Contract(EMUER_V2, ['function balanceOf(address) view returns(uint256)', 'function reservedForRefunds() view returns(uint256)', 'function currentJstMonthId() view returns(uint256)', 'function rewardsPaidByMonth(uint256) view returns(uint256)'], provider);
  const block = await provider.getBlockNumber(), at = { blockTag: block };
  const [bal, res, month] = await Promise.all([c.balanceOf(TREASURY, at), c.reservedForRefunds(at), c.currentJstMonthId(at)]);
  const chain = { block, treasuryWei: bal.toString(), reservedForRefundsWei: res.toString(), paidThisMonthWei: (await c.rewardsPaidByMonth(month, at)).toString() };
  report.chain = { block, treasury: whole(bal), reservedForRefunds: whole(res), paidThisMonth: whole(chain.paidThisMonthWei) };

  // 見本の台帳（本番と同じ形の行）
  const db = getFirestore(initializeApp({ projectId: 'demo-schoolpark-dryrun' })), W = n => '0x' + String(n).repeat(40);
  const rows = { emuer_v2_unconverted_legacy: { [W(1)]: { status: 'identity_pending', unconverted: 1200 }, [W(2)]: { status: 'identity_pending', unconverted: 300 }, [W(3)]: { status: 'converted', unconverted: 80 } },
    emuer_v2_rewards: { a: { status: 'pending', recipient: W(1), amountWei: E(30) }, b: { status: 'pending', kind: 'legacy-good-change', recipient: W(2), amountWei: E(300) }, c: { status: 'spent', recipient: W(1), amountWei: E(5) },
      d: { status: 'pending', recipient: W(3), amountWei: E(10) }, e: { status: 'bundled', recipient: W(3), amountWei: E(7) } } };
  for (const [k, v] of Object.entries(rows)) for (const [id, data] of Object.entries(v)) await db.collection(k).doc(id).set(data);
  const read = async k => (await db.collection(k).get()).docs.map(d => ({ id: d.id, data: d.data(), v: d.updateTime.toMillis() }));
  const print = async () => createHash('sha256').update(JSON.stringify([await read('emuer_v2_unconverted_legacy'), await read('emuer_v2_rewards')])).digest('hex');
  const before = await print(), now = Date.now();
  const plan = migrationPlan({ legacy: await read('emuer_v2_unconverted_legacy'), rewards: await read('emuer_v2_rewards'), paid: new Map([['a', 0n], ['b', 100n * UNIT], ['d', 0n]]), now, chain });
  assert.equal(plan.eligibleWei, E(1200 + 30 + 200 + 10)); assert.equal(await print(), before, '台帳が変わっていない');
  report.migration = { eligible: whole(plan.eligibleWei), thisMonth: whole(plan.availableThisMonthWei), later: whole(plan.deferredWei), funded: plan.funded, people: plan.people.length, review: plan.review.map(r => r.reason), ledgerUnchanged: true,
    phases: { notDecided: migrationPhase(now, null), before: migrationPhase(now, now + 1), open: migrationPhase(now, now), late: migrationPhase(now + WINDOW_MS, now) } };

  // 返却: 本人の署名 → 審査待ちの記録まで。NFT は動かない
  const me = ethers.Wallet.createRandom(), subject = { uid: 'dryrun', passportId: 'SP-DRYRUN' }, asset = { chainId: 137, address: me.address, contract: '0x20a32466e6d9c43d73c569b8a934e6622d89c2db', tokenId: '1' };
  let owns = true; const svc = returnSignature({ state: authState(db), verify: createWalletSignatureVerifier({ ethers }), owns: async () => owns, origin: 'https://localhost:3443' });
  const t = await svc.begin(subject, asset), sig = await me.signMessage(t.message), signed = await svc.finish(subject, t.ticket, sig);
  await assert.rejects(svc.finish(subject, t.ticket, sig), /invalid_challenge/);
  const t2 = await svc.begin(subject, asset); await assert.rejects(async () => svc.finish(subject, t2.ticket, await ethers.Wallet.createRandom().signMessage(t2.message)));
  const t3 = await svc.begin(subject, asset), s3 = await me.signMessage(t3.message); owns = false; await assert.rejects(svc.finish(subject, t3.ticket, s3), /ownership_unverified/);
  const review = o => reviewPassReturn({ reauthenticated: true, signed: true, serverConfig: decidedReturnConfig(), ...o });
  const r = review({ otherHolding: 'held' }); assert.equal(r.transfer, false); assert.throws(() => review({ clientDestination: me.address }), /client_destination/);
  report.passReturn = { signed: signed.status, replayRefused: true, otherSignerRefused: true, lostOwnershipRefused: true, clientDestinationRefused: true, transfer: r.transfer, reason: r.reason,
    after: { otherPass: r.eligibility, lastPass: review({ otherHolding: 'absent' }).eligibility, unknown: review({ otherHolding: 'unknown' }).eligibility }, hexa: review({ custody: 'hexa', otherHolding: 'absent' }).reason };
  const text = JSON.stringify(report, null, 2); if (process.argv[2]) fs.writeFileSync(process.argv[2], text + '\n'); console.log(text); console.log('PASS dry run'); process.exit(0);
})().catch(e => { console.error('NG', e.message); process.exit(1); });
