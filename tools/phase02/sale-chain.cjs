'use strict';
/* 公式パス第二弾の販売（隔離環境だけ）。この PC のメモリの中にテスト用の網（chainId 31337）を立て、
   テスト用 JPYC・テスト用パス（第二弾と同じ番号）・販売用コントラクト（sale/PassSale.sol）を置く。
   本物の JPYC・公式パス・Polygon には一切つながらない。運営と届ける役の鍵はこのプロセスのメモリの中だけで作り、保存しない。
   - JPYC 購入: 本人の内蔵ウォレットが approve と buy に署名する。サーバーは中継するだけで、署名はしない。
     中継できるのは「販売用コントラクトへの、値段ぶんだけの approve」と「buy」だけ。
   - カード購入: Stripe の支払いが確認できた注文だけ、届ける役が deliver で本人の内蔵ウォレットへ渡す（2026-12-23 創業者「方法１」）。 */
const path = require('node:path');
const CHAIN_ID = 31337, DECIMALS = 18;
const READ = new Set(['eth_chainId', 'net_version', 'eth_blockNumber', 'eth_getTransactionCount', 'eth_gasPrice', 'eth_maxPriorityFeePerGas', 'eth_feeHistory',
  'eth_estimateGas', 'eth_call', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBalance', 'eth_getCode', 'eth_getBlockByNumber']);

async function startSaleChain({ ethers, items, priceJpyc = 2000, ganache = null, hand = false }) {
  const A = require('./sale/artifacts.json');
  const g = (ganache || require(path.join(__dirname, 'node_modules/ganache'))).provider({ logging: { quiet: true }, chain: { chainId: CHAIN_ID }, wallet: { totalAccounts: 0 } });
  const provider = new ethers.providers.Web3Provider(g);
  const fund = (a, eth) => provider.send('evm_setAccountBalance', [a, ethers.utils.hexValue(ethers.utils.parseEther(String(eth)))]);
  const operator = ethers.Wallet.createRandom().connect(provider), fulfiller = ethers.Wallet.createRandom().connect(provider), treasury = ethers.Wallet.createRandom().address;
  await fund(operator.address, 1000); await fund(fulfiller.address, 100);
  const dep = async (c, ...a) => { const k = await new ethers.ContractFactory(c.abi, c.bytecode, operator).deploy(...a); await k.deployed(); return k; };
  const ids = items.map(x => x.id), forSale = items.filter(x => !x.sold).map(x => x.id), price = ethers.utils.parseUnits(String(priceJpyc), DECIMALS);
  const jpyc = await dep(A.jpyc), pass = await dep(A.pass, operator.address, Math.max(...ids));
  const sale = await dep(A.sale, pass.address, jpyc.address, treasury, operator.address);
  if (forSale.length && !hand) await (await pass.safeBatchTransferFrom(operator.address, sale.address, forSale, forSale.map(() => 1), '0x')).wait();   // 運営が自分の署名で預ける
  for (const id of forSale) await (await sale.setPrice(id, price)).wait();
  await (await sale.setFulfiller(fulfiller.address)).wait();
  const registry = { chainId: CHAIN_ID, coversAllCustody: true, assets: ids.map(id => ({ id: 'test-pass2-' + id, kind: 'erc1155', contract: pass.address, tokenId: String(id), officialPass: true, name: '第二弾（確認用）No.' + id })) };
  const saleIface = new ethers.utils.Interface(A.sale.abi), jpycIface = new ethers.utils.Interface(A.jpyc.abi);
  const given = new Set(), shopTreasury = require('../../backend/mitemiru').TREASURY.toLowerCase();

  // 本人のブラウザが署名した取引だけを中継する。中身を確かめ、販売に関係のないものは送らない
  async function relay(raw) {
    let tx; try { tx = ethers.utils.parseTransaction(raw); } catch { throw Object.assign(Error('BAD_TX'), { status: 400 }); }
    if (tx.chainId !== CHAIN_ID || !tx.from || !tx.to) throw Object.assign(Error('BAD_TX'), { status: 400 });
    const to = tx.to.toLowerCase();
    if (to === jpyc.address.toLowerCase()) {
      const f = jpycIface.parseTransaction({ data: tx.data });
      if (f.name === 'transfer') {   // みてみるの品の JPYC 払い: 運営の受け取り先へ、上限までの送金だけ
        if (f.args[0].toLowerCase() !== shopTreasury || f.args[1].lte(0) || f.args[1].gt(price) || !tx.value.isZero()) throw Object.assign(Error('TRANSFER_ONLY_SHOP'), { status: 403 });
        const hash = await provider.send('eth_sendRawTransaction', [raw]); await provider.send('evm_mine', []); return hash;   // 注文の確認は 2 ブロック待つ決まり
      }
      if (f.name !== 'approve' || f.args[0].toLowerCase() !== sale.address.toLowerCase() || f.args[1].gt(price)) throw Object.assign(Error('APPROVE_ONLY_PRICE'), { status: 403 });
    } else if (to === sale.address.toLowerCase()) {
      if (saleIface.parseTransaction({ data: tx.data }).name !== 'buy') throw Object.assign(Error('BUY_ONLY'), { status: 403 });
    } else throw Object.assign(Error('NOT_SALE'), { status: 403 });
    if (!tx.value.isZero()) throw Object.assign(Error('NO_VALUE'), { status: 403 });
    return provider.send('eth_sendRawTransaction', [raw]);
  }
  async function rpc(method, params) {
    if (method === 'eth_sendRawTransaction') return relay(String(params?.[0] || ''));
    if (!READ.has(method)) throw Object.assign(Error('METHOD_NOT_ALLOWED'), { status: 403 });
    if (method === 'eth_call' || method === 'eth_estimateGas') { const to = String(params?.[0]?.to || '').toLowerCase(); if (![jpyc.address, sale.address, pass.address].some(a => a.toLowerCase() === to)) throw Object.assign(Error('NOT_SALE'), { status: 403 }); }
    return provider.send(method, params || []);
  }
  // 確認用のテスト JPYC とガス代（1 人 1 回）。本番では JPYC は本人が用意し、ガス代は運営負担のしかたを別に決める
  async function faucet(spid, to) {
    if (!ethers.utils.isAddress(to)) throw Object.assign(Error('BAD_ADDRESS'), { status: 400 });
    if (given.has(spid)) return { already: true };
    given.add(spid);
    await (await jpyc.mint(to, price.mul(2))).wait(); await fund(to, 1);
    return { ok: true, jpyc: priceJpyc * 2 };
  }
  // 取引の記録が出てから残高に反映されるまで、わずかに間がある。反映を見てから返す（すぐ次の資格確認で「無い」と出さない）
  async function settled(id, to, block) {
    for (let i = 0; i < 50; i++) {
      const head = await provider.send('eth_getBlockByNumber', ['latest', false]);
      if (Number(head.number) >= block && !(await pass.balanceOf(to, id, { blockTag: Number(head.number) })).isZero()) return;
      await new Promise(r => setTimeout(r, 100));
    }
  }
  // 本人の取引の結果を確かめる（Sold が本人宛てに出ているか）
  async function confirmBuy(txHash, buyer) {
    const r = await provider.getTransactionReceipt(txHash);
    if (!r || r.status !== 1 || r.to?.toLowerCase() !== sale.address.toLowerCase()) throw Object.assign(Error('NOT_SOLD'), { status: 409 });
    const ev = r.logs.filter(l => l.address.toLowerCase() === sale.address.toLowerCase()).map(l => { try { return saleIface.parseLog(l); } catch { return null; } }).find(e => e && e.name === 'Sold');
    if (!ev || ev.args.buyer.toLowerCase() !== buyer.toLowerCase()) throw Object.assign(Error('NOT_SOLD'), { status: 409 });
    await settled(ev.args.id.toNumber(), buyer, r.blockNumber);
    return { id: ev.args.id.toNumber(), price: ethers.utils.formatUnits(ev.args.price, DECIMALS), block: r.blockNumber, txHash };
  }
  // カード: 支払い確認済みの注文だけ。同じ注文番号では二度渡さない（コントラクトでも止まる）
  async function deliver(id, to, orderId) {
    const key = ethers.utils.id('schoolpark-card:' + orderId);
    if (await sale.delivered(key)) return { already: true };
    const r = await (await sale.connect(fulfiller).deliver(id, to, key)).wait();
    await settled(id, to, r.blockNumber);
    return { ok: true, block: r.blockNumber, txHash: r.transactionHash };
  }
  // みてみるの注文の確認が、本物の Polygon の代わりにこのテスト用の網の送金を読む
  const transferTopic = ethers.utils.id('Transfer(address,address,uint256)');
  const shopChain = {
    jpycDecimals: async () => DECIMALS,
    tokenTransfers: async txHash => {
      const r = await provider.getTransactionReceipt(txHash); if (!r) return { found: false };
      return { found: true, ok: r.status === 1, confirmations: await provider.getBlockNumber() - r.blockNumber + 1,
        transfers: r.logs.filter(l => l.address.toLowerCase() === jpyc.address.toLowerCase() && l.topics[0] === transferTopic && l.topics.length === 3)
          .map(l => ({ from: ethers.utils.hexDataSlice(l.topics[1], 12).toLowerCase(), to: ethers.utils.hexDataSlice(l.topics[2], 12).toLowerCase(), value: BigInt(l.data), logIndex: l.logIndex })) };
    }
  };
  // 購入の取引なら、選ばれた番号。ほかの取引は 0
  const buyItem = raw => { try { const t = ethers.utils.parseTransaction(raw), f = t.to?.toLowerCase() === sale.address.toLowerCase() && saleIface.parseTransaction({ data: t.data }); return f && f.name === 'buy' ? f.args[0].toNumber() : 0; } catch { return 0; } };
  async function stock() { const out = {}; for (const id of ids) out[id] = (await sale.available(id)).toNumber(); return out; }
  if (hand) {   // 運営が自分で送る形（2026-12-27 創業者「A で行く」）。パスは運営の手元に置いたまま。みてみるの品の JPYC 払いは今までどおり
    const byHand = require('./hand-sale.cjs').handSale({ ethers, provider, contract: pass.address, holder: operator.address, ids: forSale, price: priceJpyc, chainId: CHAIN_ID });
    // 確認環境で「OpenSea から送った」の代わりをする。本物の公式パスは動かない
    const send = async (id, to) => { const r = await (await pass.safeTransferFrom(operator.address, to, id, 1, '0x')).wait(); await settled(id, to, r.blockNumber); return { ok: true, block: r.blockNumber, txHash: r.transactionHash }; };
    const info = () => ({ chainId: CHAIN_ID, sale: sale.address, jpyc: jpyc.address, pass: pass.address, price: String(priceJpyc), decimals: DECIMALS, test: true, hand: true });
    return { ...byHand, testNetwork: true, provider, registry, rpc, buyItem, faucet, shopChain, info, testSend: send, restore: send, _test: { operator, fulfiller, sale, jpyc, pass } };
  }
  return {
    provider, registry, rpc, buyItem, faucet, confirmBuy, deliver, stock, shopChain,
    info: () => ({ chainId: CHAIN_ID, sale: sale.address, jpyc: jpyc.address, pass: pass.address, price: String(priceJpyc), decimals: DECIMALS, test: true }),
    _test: { operator, fulfiller, sale, jpyc, pass }
  };
}
module.exports = { startSaleChain, CHAIN_ID };
