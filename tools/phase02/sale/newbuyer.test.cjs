'use strict';
/* 新しく買う人の通し（この PC の中のテスト用の網だけ。本物の JPYC・NFT・本番には触れない）:
   はじめての人のウォレット → テスト用 JPYC を値段ぶんだけ承認 → 販売用コントラクトで買う → パスが届く
   → 今の第二工程の「パスを持っているか」の確かめ（chain-reader）→ 根拠の分け方（founder-policy）→ City の入場判定（admission）。
   確かめ方は本番と同じ部品をそのまま使う（テストの網とテストのパスを登録に入れるだけ）。 */
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const ganache = require('ganache'), { ethers } = require('ethers');
const { compile } = require('./compile.cjs');
const ROOT = path.join(__dirname, '../../..');
const { chainReader } = require(path.join(ROOT, 'backend/phase02/chain-reader'));
const { classifyPassEvidence } = require(path.join(ROOT, 'backend/phase02/founder-policy'));
const { decideAdmission } = require(path.join(ROOT, 'backend/phase02/admission'));
const Y = v => ethers.utils.parseUnits(String(v), 18);

async function world() {
  const C = compile(), provider = new ethers.providers.Web3Provider(ganache.provider({ logging: { quiet: true }, chain: { chainId: 31337 }, wallet: { totalAccounts: 3, defaultBalance: 100 } }));
  const operator = provider.getSigner(0), treasury = provider.getSigner(1), op = await operator.getAddress(), fulfiller = provider.getSigner(2);
  const dep = async (c, ...a) => { const k = await new ethers.ContractFactory(c.abi, c.bytecode, operator).deploy(...a); await k.deployed(); return k; };
  const jpyc = await dep(C.jpyc), pass = await dep(C.pass, op, 20), sale = await dep(C.sale, pass.address, jpyc.address, await treasury.getAddress(), op);
  await (await pass.safeBatchTransferFrom(op, sale.address, [1, 2, 3, 4, 5], [1, 1, 1, 1, 1], '0x')).wait();   // 運営が自分の署名で預ける
  for (const id of [1, 2, 3, 4, 5]) await (await sale.setPrice(id, Y(3300))).wait();
  await (await sale.setFulfiller(await fulfiller.getAddress())).wait();
  // テスト用の登録（本物の confirmed-pass-registry.json と同じ形。網とコントラクトだけがテスト用）
  const registry = { chainId: 31337, coversAllCustody: true, assets: [1, 2, 3, 4, 5].map(i => ({ id: 'test-pass-' + i, kind: 'erc1155', contract: pass.address, tokenId: String(i), officialPass: true, name: 'テスト用パス No.' + i })) };
  // はじめての人: 新しいウォレット（鍵はこの確かめの中だけ）。ガス代とテスト用 JPYC を配る
  const buyer = ethers.Wallet.createRandom().connect(provider);
  await (await operator.sendTransaction({ to: buyer.address, value: ethers.utils.parseEther('1') })).wait();
  await (await jpyc.mint(buyer.address, Y(5000))).wait();
  return { provider, operator, fulfiller, jpyc, pass, sale, registry, buyer };
}
const enter = async (reader, addr) => {
  const own = await reader.ownership('SP-TEST-NEW', [addr]), ev = classifyPassEvidence('chain', own.status);
  return { own: own.status, holding: ev.chainHolding, city: decideAdmission({ authenticated: true, sessionValid: true, pass: ev.chainHolding, kyc: 'unknown', uid: 'new' }, {}).state };
};

test('新しく買った人は、パスが届いて City に入れる', async () => {
  const w = await world(), reader = chainReader(ethers, w.provider, w.registry);
  const before = await enter(reader, w.buyer.address);
  assert.deepStrictEqual(before, { own: 'absent', holding: 'absent', city: 'revoked' }, '買う前は入れない');
  await (await w.jpyc.connect(w.buyer).approve(w.sale.address, Y(3300))).wait();
  await (await w.sale.connect(w.buyer).buy(5, Y(3300))).wait();
  assert.equal((await w.pass.balanceOf(w.buyer.address, 5)).toString(), '1');
  assert.deepStrictEqual(await enter(reader, w.buyer.address), { own: 'verified', holding: 'held', city: 'entered' }, '買ったあとは入れる');
});

test('買っていない人は入れない', async () => {
  const w = await world(), reader = chainReader(ethers, w.provider, w.registry);
  assert.equal((await enter(reader, ethers.Wallet.createRandom().address)).city, 'revoked');
});

test('確かめられないときは、持っていない扱いにも持っている扱いにもしない', async () => {
  const w = await world(), dead = new ethers.providers.JsonRpcProvider({ url: 'http://127.0.0.1:9', timeout: 1500 }, { chainId: 31337, name: 'dead' });
  const reader = chainReader(ethers, dead, w.registry);
  await assert.rejects(reader.ownership('SP-TEST-NEW', [w.buyer.address]));   // 呼び出し側で unknown になる
  assert.equal(decideAdmission({ authenticated: true, sessionValid: true, pass: classifyPassEvidence('chain', 'unknown').chainHolding }, {}).state, 'error');
});

test('パスを手放したら、次の確かめで入れなくなる', async () => {
  const w = await world(), reader = chainReader(ethers, w.provider, w.registry);
  await (await w.jpyc.connect(w.buyer).approve(w.sale.address, Y(3300))).wait(); await (await w.sale.connect(w.buyer).buy(4, Y(3300))).wait();
  assert.equal((await enter(reader, w.buyer.address)).city, 'entered');
  await (await w.pass.connect(w.buyer).safeTransferFrom(w.buyer.address, await w.operator.getAddress(), 4, 1, '0x')).wait();
  assert.equal((await enter(reader, w.buyer.address)).city, 'revoked');
});

test('カードで買った人も、内蔵ウォレットにパスが届いて City に入れる（ガス代も JPYC も要らない）', async () => {
  const w = await world(), reader = chainReader(ethers, w.provider, w.registry), inner = ethers.Wallet.createRandom().address;   // 内蔵ウォレット（Crossmint）の代わり。残高 0
  assert.equal((await enter(reader, inner)).city, 'revoked');
  await (await w.sale.connect(w.fulfiller).deliver(2, inner, ethers.utils.id('stripe-test:cs_newbuyer'))).wait();   // Stripe の支払い完了を受けて
  assert.deepStrictEqual(await enter(reader, inner), { own: 'verified', holding: 'held', city: 'entered' });
});
