// 完走の証明を、公開ずみと同じコントラクトで発行できるか（手元のチェーン。本番には触れない）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), solc = require('solc'), ganache = require('ganache');
const ethers = require('../../backend/node_modules/ethers'), { openChain } = require('../../backend/effort-chain');
const src = fs.readFileSync(path.join(__dirname, '../src/SchoolParkQuestStar.sol'), 'utf8');
const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'S.sol': { content: src } }, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'shanghai', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } }), { import: (p) => ({ contents: fs.readFileSync(require.resolve(p), 'utf8') }) })), art = out.contracts['S.sol'].SchoolParkQuestStar;
(async () => {
  const node = ganache.provider({ logging: { quiet: true }, chain: { chainId: 137, hardfork: 'shanghai' }, miner: { blockTime: 1 } }), provider = new ethers.providers.Web3Provider(node), keys = Object.values(node.getInitialAccounts()).map((x) => x.secretKey), admin = new ethers.Wallet(keys[0], provider), minter = new ethers.Wallet(keys[1], provider); provider.pollingInterval = 50;
  const nft = await new ethers.ContractFactory(art.abi, art.evm.bytecode.object, admin).deploy(admin.address); await nft.deployed(); const env = { POE_CHAIN_ENABLED: '1', SP_QUEST_STAR_CONTRACT: nft.address, SP_QUEST_STAR_MINTER_PRIVATE_KEY: keys[1] };
  const chain = openChain(env, () => provider), to = ethers.Wallet.createRandom().address, k = (n) => ethers.utils.id('poe' + n), go = async (n) => { const x = await chain.prepare(to, k(n), 'https://example.org/' + n); await chain.push(x); return [x, await chain.look(x, k(n))]; };
  await assert.rejects(chain.prepare(to, k(1), 'u'), '役がなければ、送る前に止まる'); await (await nft.grantRole(await nft.MINTER_ROLE(), minter.address)).wait();
  const had = await provider.getBalance(minter.address), first = await go(1); assert.equal(first[1].state, 'minted'); assert.equal(first[1].tokenId, '1'); assert.equal(first[1].wallet, to.toLowerCase()); assert.ok(Math.abs(Number(ethers.utils.formatEther(had.sub(await provider.getBalance(minter.address)))) - first[1].cost) < 1e-9, '手数料は、実際に減った額と同じ'); assert.ok(first[1].cost <= first[0].cost, '見込みは、実際の額より多い');
  await chain.push(first[0]); await assert.rejects(chain.prepare(to, k(1), 'u'), '同じ鍵の2つ目は、送る前に止まる'); assert.deepEqual(await chain.find(k(1)), { tokenId: '1', wallet: to.toLowerCase() }); assert.equal(await chain.find(k(9)), null);
  const lost = await chain.prepare(to, k(2), 'u2'); assert.equal((await chain.look(lost, k(2))).state, 'open', '送る直前に落ちた'); const other = await go(3); assert.equal(other[1].state, 'minted'); assert.equal((await chain.look(lost, k(2))).state, 'gone', '別の取引が番号を使った'); await chain.push(lost, 0); assert.equal((await nft.balanceOf(to)).toString(), '2', '古い署名は、もう通らない');
  assert.equal((await go(2))[1].tokenId, '3'); assert.equal(await nft.tokenURI(2), 'https://example.org/3');
  console.log('PASS 完走の証明：同じ鍵は1つだけ。落ちても続きから。手数料は実際の額と合う。役がなければ出ない'); await node.disconnect(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
