// 完走の証明を、公開ずみと同じコントラクトで発行できるか（手元のチェーン。本番には触れない）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), solc = require('solc'), ganache = require('ganache');
const ethers = require('../../backend/node_modules/ethers'), { openChain } = require('../../backend/effort-chain');
const src = fs.readFileSync(path.join(__dirname, '../src/SchoolParkQuestStar.sol'), 'utf8');
const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'S.sol': { content: src } }, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'shanghai', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } }), { import: (p) => ({ contents: fs.readFileSync(require.resolve(p), 'utf8') }) })), art = out.contracts['S.sol'].SchoolParkQuestStar;
(async () => {
  const node = ganache.provider({ logging: { quiet: true }, chain: { chainId: 137, hardfork: 'shanghai' }, miner: { blockTime: 1 } }), provider = new ethers.providers.Web3Provider(node), keys = Object.values(node.getInitialAccounts()).map((x) => x.secretKey), admin = new ethers.Wallet(keys[0], provider), minter = new ethers.Wallet(keys[1], provider); provider.pollingInterval = 50;
  const nft = await new ethers.ContractFactory(art.abi, art.evm.bytecode.object, admin).deploy(admin.address); await nft.deployed(); const env = { POE_CHAIN_ENABLED: '1', SP_QUEST_STAR_CONTRACT: nft.address, SP_QUEST_STAR_MINTER_PRIVATE_KEY: keys[1] };
  const abi = ['function tokenForCompletion(bytes32) view returns (uint256)', 'function ownerOf(uint256) view returns (address)', 'function mint(address,bytes32,string) returns (uint256)'], chain = openChain(env, () => ({ provider, contract: new ethers.Contract(nft.address, abi, minter) })), to = ethers.Wallet.createRandom().address, k = (n) => ethers.utils.id('poe' + n);
  await assert.rejects(chain.mint(to, k(1), 'u'), '役がなければ出せない'); await (await nft.grantRole(await nft.MINTER_ROLE(), minter.address)).wait();
  const r = await Promise.all([1, 2, 3, 1].map((n) => chain.mint(to, k(n), 'https://example.org/' + n))); assert.deepEqual(r.map((x) => x.tokenId), ['1', '2', '3', '1']); assert.equal((await nft.balanceOf(to)).toString(), '3'); assert.ok(r.every((x) => x.wallet === to.toLowerCase())); assert.equal(await nft.tokenURI(2), 'https://example.org/2');
  console.log('PASS 完走の証明：4回送って3つ。役がなければ出ない'); await node.disconnect(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
