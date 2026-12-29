'use strict';
// 隔離環境の販売（sale-chain.cjs）: 本人の署名だけで買える・中継は販売に関係する取引だけ・カードは確認済みの注文だけ・二重に渡さない
const test = require('node:test'), assert = require('node:assert'), path = require('node:path');
const { ethers } = require(path.join(__dirname, '../../backend/node_modules/ethers'));
const { startSaleChain } = require('./sale-chain.cjs');
const { chainReader } = require('../../backend/phase02/chain-reader');
const items = [{ id: 1, sold: true }, { id: 2 }, { id: 3 }, { id: 4 }];

// ブラウザの内蔵ウォレットと同じ: 鍵は手元、網へは rpc 中継だけで届く
function browser(chain) {
  const p = new ethers.providers.JsonRpcProvider({ url: 'http://unused' }, { chainId: 31337, name: 'sale' });
  p.send = (m, a) => chain.rpc(m, a);
  return p;
}
const Y = v => ethers.utils.parseUnits(String(v), 18);

test('JPYC: 本人の署名だけで買え、資格の確かめで持っている扱いになる', async () => {
  const c = await startSaleChain({ ethers, items }), me = ethers.Wallet.createRandom().connect(browser(c)), info = c.info();
  const reader = chainReader(ethers, c.provider, c.registry);
  assert.equal((await reader.ownership('SP-T', [me.address])).status, 'absent');
  assert.deepStrictEqual(await c.faucet('SP-T', me.address), { ok: true, jpyc: 4000 });
  assert.deepStrictEqual(await c.faucet('SP-T', me.address), { already: true }, '1 人 1 回');
  const jpyc = new ethers.Contract(info.jpyc, ['function approve(address,uint256) returns (bool)'], me), sale = new ethers.Contract(info.sale, ['function buy(uint256,uint256)'], me);
  await (await jpyc.approve(info.sale, Y(2000))).wait();
  const tx = await sale.buy(3, Y(2000)); await tx.wait();
  assert.deepStrictEqual(await c.confirmBuy(tx.hash, me.address), { id: 3, price: '2000.0', block: (await c.provider.getTransactionReceipt(tx.hash)).blockNumber, txHash: tx.hash });
  await assert.rejects(c.confirmBuy(tx.hash, ethers.Wallet.createRandom().address), /NOT_SOLD/, '他人の買い物を自分のものにできない');
  assert.equal((await reader.ownership('SP-T', [me.address])).status, 'verified');
  assert.equal((await c.stock())[3], 0);
});

test('中継: 値段より多い approve・販売以外の相手・送金・書き込み系の呼び出しは通さない', async () => {
  const c = await startSaleChain({ ethers, items }), me = ethers.Wallet.createRandom().connect(browser(c)), info = c.info();
  await c.faucet('SP-U', me.address);
  const jpyc = new ethers.Contract(info.jpyc, ['function approve(address,uint256) returns (bool)', 'function transfer(address,uint256) returns (bool)'], me);
  await assert.rejects(jpyc.approve(info.sale, Y(2001)), /APPROVE_ONLY_PRICE/);
  await assert.rejects(jpyc.approve(me.address, Y(1)), /APPROVE_ONLY_PRICE/);
  await assert.rejects(jpyc.transfer(me.address, Y(1)), /TRANSFER_ONLY_SHOP/);
  await assert.rejects(jpyc.transfer(require('../../backend/mitemiru').TREASURY, Y(2001)), /TRANSFER_ONLY_SHOP/);
  await assert.rejects(me.sendTransaction({ to: ethers.Wallet.createRandom().address, value: 1, gasLimit: 21000 }), /NOT_SALE/);
  await assert.rejects(c.rpc('eth_sendTransaction', [{}]), /METHOD_NOT_ALLOWED/);
  await assert.rejects(c.rpc('evm_setAccountBalance', [me.address, '0x1']), /METHOD_NOT_ALLOWED/);
  await assert.rejects(c.rpc('eth_call', [{ to: ethers.Wallet.createRandom().address, data: '0x' }, 'latest']), /NOT_SALE/);
});

test('カード: 届ける役が本人の内蔵ウォレットへ渡し、同じ注文では二度渡さない。売り切れは渡せない', async () => {
  const c = await startSaleChain({ ethers, items }), inner = ethers.Wallet.createRandom().address, reader = chainReader(ethers, c.provider, c.registry);
  const r = await c.deliver(2, inner, 'order-abc'); assert.equal(r.ok, true);
  assert.deepStrictEqual(await c.deliver(2, inner, 'order-abc'), { already: true });
  assert.equal((await reader.ownership('SP-C', [inner])).status, 'verified');
  await assert.rejects(c.deliver(2, inner, 'order-def'), 'ほかの注文でも、売り切れは渡せない');
  await assert.rejects(c.deliver(1, inner, 'order-sold'), '販売済みの番号は預けていない');
});

test('Pay の JPYC: 運営の受け取り先への送金だけ通り、注文の確認が読める形で返る', async () => {
  const { TREASURY } = require('../../backend/mitemiru');
  const c = await startSaleChain({ ethers, items }), me = ethers.Wallet.createRandom().connect(browser(c)), info = c.info();
  await c.faucet('SP-P', me.address);
  const tx = await new ethers.Contract(info.jpyc, ['function transfer(address,uint256) returns (bool)'], me).transfer(TREASURY, Y(100)); await tx.wait();
  const r = await c.shopChain.tokenTransfers(tx.hash);
  assert.equal(r.ok, true); assert.ok(r.confirmations >= 2, '確認 2 ブロック');
  assert.deepStrictEqual(r.transfers.map(t => [t.from, t.to, t.value]), [[me.address.toLowerCase(), TREASURY.toLowerCase(), 100n * 10n ** 18n]]);
  assert.deepStrictEqual(await c.shopChain.tokenTransfers('0x' + '1'.repeat(64)), { found: false });
});
