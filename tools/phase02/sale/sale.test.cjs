'use strict';
/* 公式パス第二弾の販売用コントラクトの確認（この PC の中だけのテスト用の網。本物の JPYC・NFT・本番には触れない）。
   使い方: NODE_PATH=/home/aa/emu-check/node_modules:<repo>/backend/node_modules node --test tools/phase02/sale/sale.test.cjs */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ganache = require('ganache'), { ethers } = require('ethers');

const { compile } = require('./compile.cjs');
module.exports = { compile };

const Y = v => ethers.utils.parseUnits(String(v), 18);   // JPYC は 18 桁
async function setup() {
  const C = compile();
  const provider = new ethers.providers.Web3Provider(ganache.provider({ logging: { quiet: true }, chain: { chainId: 31337 }, wallet: { totalAccounts: 6, defaultBalance: 100 } }));
  const [operator, treasury, buyer, other, stranger, fulfiller] = await Promise.all([0, 1, 2, 3, 4, 5].map(i => provider.getSigner(i)));
  const dep = async (c, s, ...a) => { const k = await new ethers.ContractFactory(c.abi, c.bytecode, s).deploy(...a); await k.deployed(); return k; };
  const jpyc = await dep(C.jpyc, operator), pass = await dep(C.pass, operator, await operator.getAddress(), 20);
  const sale = await dep(C.sale, operator, pass.address, jpyc.address, await treasury.getAddress(), await operator.getAddress());
  for (const id of [1, 2, 3]) { await (await pass.safeTransferFrom(await operator.getAddress(), sale.address, id, 1, '0x')).wait(); await (await sale.setPrice(id, Y(3300))).wait(); }   // 運営が自分で預ける
  await (await sale.setFulfiller(await fulfiller.getAddress())).wait();
  await (await jpyc.mint(await buyer.getAddress(), Y(10000))).wait(); await (await jpyc.mint(await other.getAddress(), Y(10000))).wait();
  return { provider, operator, treasury, buyer, other, stranger, fulfiller, jpyc, pass, sale, A: async s => s.getAddress() };
}
const fails = async (p, re) => { try { await (await p).wait?.(); } catch (e) { if (!re || re.test(String(e.error?.message || e.message) + JSON.stringify(e.error?.data || e.data || ''))) return true; throw e; } return false; };

test('買う人の JPYC と、パスが 1 回の取引で同時に動く', async () => {
  const t = await setup(), b = await t.A(t.buyer), tr = await t.A(t.treasury);
  await (await t.jpyc.connect(t.buyer).approve(t.sale.address, Y(3300))).wait();   // 値段ぶんだけ承認
  const r = await (await t.sale.connect(t.buyer).buy(1, Y(3300))).wait();
  assert.equal((await t.pass.balanceOf(b, 1)).toString(), '1');
  assert.equal((await t.jpyc.balanceOf(tr)).toString(), Y(3300).toString());
  assert.equal((await t.jpyc.balanceOf(b)).toString(), Y(6700).toString());
  assert.equal((await t.sale.available(1)).toString(), '0');
  assert.equal((await t.jpyc.allowance(b, t.sale.address)).toString(), '0', '承認は使い切り（無制限の承認を残さない）');
  assert.ok(r.events.some(e => e.event === 'Sold'));
});

test('承認が足りないと、どちらも動かない（払ったのに届かない・届いたのに払っていない が起きない）', async () => {
  const t = await setup(), b = await t.A(t.buyer);
  await (await t.jpyc.connect(t.buyer).approve(t.sale.address, Y(3000))).wait();
  assert.ok(await fails(t.sale.connect(t.buyer).buy(1, Y(3300))));
  assert.equal((await t.pass.balanceOf(b, 1)).toString(), '0'); assert.equal((await t.jpyc.balanceOf(b)).toString(), Y(10000).toString()); assert.equal((await t.sale.available(1)).toString(), '1');
});

test('残高が足りないと、どちらも動かない', async () => {
  const t = await setup(), s = await t.A(t.stranger);
  await (await t.jpyc.connect(t.stranger).approve(t.sale.address, Y(3300))).wait();
  assert.ok(await fails(t.sale.connect(t.stranger).buy(1, Y(3300))));
  assert.equal((await t.pass.balanceOf(s, 1)).toString(), '0'); assert.equal((await t.sale.available(1)).toString(), '1');
});

test('売り切れ: 2 人目は買えず、お金も動かない', async () => {
  const t = await setup(), o = await t.A(t.other);
  for (const s of [t.buyer, t.other]) await (await t.jpyc.connect(s).approve(t.sale.address, Y(3300))).wait();
  await (await t.sale.connect(t.buyer).buy(2, Y(3300))).wait();
  assert.ok(await fails(t.sale.connect(t.other).buy(2, Y(3300))));
  assert.equal((await t.jpyc.balanceOf(o)).toString(), Y(10000).toString());
});

test('見た値段より高くは払わない（途中で値上げされても）', async () => {
  const t = await setup(), b = await t.A(t.buyer);
  await (await t.jpyc.connect(t.buyer).approve(t.sale.address, Y(5000))).wait();
  await (await t.sale.setPrice(3, Y(4000))).wait();
  assert.ok(await fails(t.sale.connect(t.buyer).buy(3, Y(3300))));
  assert.equal((await t.jpyc.balanceOf(b)).toString(), Y(10000).toString());
});

test('売っていない番号・止めている間は買えない', async () => {
  const t = await setup();
  await (await t.jpyc.connect(t.buyer).approve(t.sale.address, Y(3300))).wait();
  assert.ok(await fails(t.sale.connect(t.buyer).buy(4, Y(3300))), '預けていない番号');
  await (await t.sale.pause()).wait(); assert.ok(await fails(t.sale.connect(t.buyer).buy(1, Y(3300))), '止めている間');
  await (await t.sale.unpause()).wait(); await (await t.sale.connect(t.buyer).buy(1, Y(3300))).wait();
});

test('運営以外は値段・受取先・停止・引き取りを変えられない', async () => {
  const t = await setup(), s = t.sale.connect(t.stranger), me = await t.A(t.stranger);
  assert.ok(await fails(s.setPrice(1, 1))); assert.ok(await fails(s.setTreasury(me))); assert.ok(await fails(s.pause())); assert.ok(await fails(s.withdraw(1, 1, me)));
});

test('運営は売れ残りを引き取れる', async () => {
  const t = await setup(), op = await t.A(t.operator);
  await (await t.sale.withdraw(3, 1, op)).wait();
  assert.equal((await t.pass.balanceOf(op, 3)).toString(), '1'); assert.equal((await t.sale.available(3)).toString(), '0');
});

test('決めたパス以外の NFT は預けられない', async () => {
  const t = await setup(), C = compile();
  const other = await new ethers.ContractFactory(C.pass.abi, C.pass.bytecode, t.stranger).deploy(await t.A(t.stranger), 1); await other.deployed();
  assert.ok(await fails(other.safeTransferFrom(await t.A(t.stranger), t.sale.address, 1, 1, '0x')));
});

const OID = s => ethers.utils.id('stripe-test:' + s);
test('カード: 届ける役が、払い終わった注文の人にパスを 1 つ渡す', async () => {
  const t = await setup(), to = ethers.Wallet.createRandom().address;   // 内蔵ウォレット（Crossmint）の代わり
  const r = await (await t.sale.connect(t.fulfiller).deliver(1, to, OID('cs_1'))).wait();
  assert.equal((await t.pass.balanceOf(to, 1)).toString(), '1'); assert.ok(await t.sale.delivered(OID('cs_1'))); assert.ok(r.events.some(e => e.event === 'Delivered'));
  assert.equal((await t.jpyc.balanceOf(await t.A(t.treasury))).toString(), '0', 'カードの代金は契約を通らない');
});
test('カード: 同じ注文番号では二度渡せない', async () => {
  const t = await setup(), to = ethers.Wallet.createRandom().address;
  await (await t.sale.connect(t.fulfiller).deliver(1, to, OID('cs_2'))).wait();
  assert.ok(await fails(t.sale.connect(t.fulfiller).deliver(2, to, OID('cs_2'))));
  assert.equal((await t.sale.available(2)).toString(), '1');
});
test('カード: 届ける役以外は deliver を呼べない（運営の鍵でも）', async () => {
  const t = await setup(), to = await t.A(t.stranger);
  assert.ok(await fails(t.sale.connect(t.stranger).deliver(1, to, OID('x'))));
  assert.ok(await fails(t.sale.connect(t.operator).deliver(1, to, OID('y'))));
});
test('カード: 届ける役は値段・受取先・停止・引き取り・JPYC に触れられない', async () => {
  const t = await setup(), s = t.sale.connect(t.fulfiller), me = await t.A(t.fulfiller);
  assert.ok(await fails(s.setPrice(1, 1))); assert.ok(await fails(s.setTreasury(me))); assert.ok(await fails(s.pause())); assert.ok(await fails(s.withdraw(1, 1, me))); assert.ok(await fails(s.setFulfiller(me)));
  assert.ok(await fails(s.buy(1, Y(3300))), 'JPYC を持っていない／承認していない');
});
test('カード: 売り切れ・売っていない番号・止めている間は渡せない', async () => {
  const t = await setup(), to = ethers.Wallet.createRandom().address;
  await (await t.jpyc.connect(t.buyer).approve(t.sale.address, Y(3300))).wait(); await (await t.sale.connect(t.buyer).buy(3, Y(3300))).wait();
  assert.ok(await fails(t.sale.connect(t.fulfiller).deliver(3, to, OID('a'))), '売り切れ');
  assert.ok(await fails(t.sale.connect(t.fulfiller).deliver(9, to, OID('b'))), '売っていない');
  await (await t.sale.pause()).wait(); assert.ok(await fails(t.sale.connect(t.fulfiller).deliver(1, to, OID('c'))), '停止中');
  assert.equal(await t.sale.delivered(OID('a')), false, '失敗した注文は記録されない（あとで別の番号で渡し直せる）');
});
test('カード: 運営は届ける役を替えられ、古い鍵は使えなくなる', async () => {
  const t = await setup(), to = ethers.Wallet.createRandom().address;
  await (await t.sale.setFulfiller(await t.A(t.other))).wait();
  assert.ok(await fails(t.sale.connect(t.fulfiller).deliver(1, to, OID('old'))));
  await (await t.sale.connect(t.other).deliver(1, to, OID('new'))).wait();
  await (await t.sale.setFulfiller(ethers.constants.AddressZero)).wait();
  assert.ok(await fails(t.sale.connect(t.other).deliver(2, to, OID('off'))), '0 にすると誰も渡せない');
});
