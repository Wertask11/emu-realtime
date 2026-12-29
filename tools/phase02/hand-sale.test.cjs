'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), ethers = require('ethers'), { handSale } = require('./hand-sale.cjs');
const H = '0x' + '11'.repeat(20), B = '0x' + '22'.repeat(20), C = '0x' + '33'.repeat(20);
function make() {
  const at = { 1: H, 2: H, 3: C }, s = { down: false }, I = new ethers.utils.Interface(['function balanceOf(address,uint256) view returns (uint256)', 'function balanceOfBatch(address[],uint256[]) view returns (uint256[])']);
  const provider = new ethers.providers.StaticJsonRpcProvider('http://127.0.0.1:1', { name: 'matic', chainId: 137 });
  provider.send = async (m, a) => { if (s.down) throw Error('down'); if (m === 'eth_blockNumber') return '0x10'; if (m === 'eth_chainId') return '0x89'; const f = I.parseTransaction({ data: a[0].data }), n = (w, i) => at[i] === w.toLowerCase() ? 1 : 0;
    return I.encodeFunctionResult(f.name, [f.name === 'balanceOf' ? n(f.args[0], +f.args[1]) : f.args[0].map((w, i) => n(w, +f.args[1][i]))]); };
  return { at, s, sale: handSale({ ethers, provider, contract: C, holder: H, ids: [1, 2, 3] }) };
}
test('only passes still in the holder wallet are for sale', async () => { const { sale, at } = make(); assert.deepEqual(await sale.stock(), { 1: 1, 2: 1, 3: 0 }); at[1] = B; assert.deepEqual(await sale.stock(), { 1: 0, 2: 1, 3: 0 }); });
test('delivered only when the exact pass is in the buyer wallet', async () => {
  const { sale, at, s } = make(); await assert.rejects(sale.deliver(1, B), /AWAITING_HAND/); at[2] = B; await assert.rejects(sale.deliver(1, B), /AWAITING_HAND/); at[1] = B; assert.equal((await sale.deliver(1, B)).ok, true);
  await assert.rejects(sale.deliver(9, B), /BAD_DELIVERY/); await assert.rejects(sale.deliver(1, 'x'), /BAD_DELIVERY/);
  s.down = true; await assert.rejects(sale.deliver(1, B), e => !/AWAITING_HAND/.test(e.message));   // 読めないときを「まだ」とも「届いた」ともしない
});
test('no key, no transfer: paying JPYC directly stays closed', async () => { const { sale } = make(); for (const f of ['rpc', 'faucet', 'confirmBuy']) await assert.rejects(sale[f](), /JPYC_PAUSED/); assert.equal(sale.info().chainId, 137); assert.ok(!sale.testNetwork && !sale.testSend && !sale.info().test); });
test('registering the goods: plan writes nothing, existing goods are kept, only passes in the operator wallet', async () => {
  const { register } = require('./pass2-register.cjs'), { TREASURY } = require('../../backend/mitemiru'), t = new Map(), I = new ethers.utils.Interface(['function balanceOfBatch(address[],uint256[]) view returns (uint256[])']);
  const provider = new ethers.providers.StaticJsonRpcProvider('http://127.0.0.1:1', { name: 'matic', chainId: 137 });
  provider.send = async (m, a) => { const f = I.parseTransaction({ data: a[0].data }); return I.encodeFunctionResult(f.name, [f.args[0].map((w, i) => w.toLowerCase() === TREASURY.toLowerCase() && +f.args[1][i] !== 7 ? 1 : 0)]); };
  const db = { collection: () => ({ doc: id => ({ create: async v => { if (t.has(id)) throw Object.assign(Error('x'), { code: 6 }); t.set(id, v); } }) }) };
  const plan = await register({ db, provider }); assert.equal(t.size, 0); assert.equal(plan.out.length, 18); assert.deepEqual(plan.away, [7]);
  t.set('pass2-no-1', { sold: 1 }); const r = await register({ db, provider, write: true }); assert.equal(r.out[0].result, 'kept'); assert.deepEqual(t.get('pass2-no-1'), { sold: 1 }); assert.equal(t.size, 18);
  assert.ok(!t.has('pass2-no-4') && !t.has('pass2-no-7')); const g = t.get('pass2-no-2'); assert.ok(g.entryOnly === true && g.prices.JPY === 2000 && g.stock === 1 && !('phase02TestCardGoods' in g));
});
test('an address its owner holds no key for never reaches the operator list', async () => {
  const { handOrders } = require('./hand-sale.cjs'), { sale } = make(), row = { id: 'o1', item: 1, wallet: B, spid: 'SP-1', origin: 'x', paidAtMs: 1 };
  const db = { collection: n => ({ where: () => ({ where: () => ({ get: async () => ({ docs: [] }) }), get: async () => ({ docs: n === 'phase02_stable_orders' ? [{ data: () => row }] : [] }) }) }) };
  const list = canReceive => handOrders({ db, sale, origin: 'x', innerWallet: async () => B, canReceive, nameOf: async () => '' }).list();
  assert.equal((await list(async () => true))[0].to, B);
  for (const bad of [async () => false, async () => { throw Error('down'); }]) { const [r] = await list(bad); assert.equal(r.to, null); assert.equal(r.blocked, true); }
});
