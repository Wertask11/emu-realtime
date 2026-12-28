"use strict";
/* 完走の証明を、ブロックチェーンに残す（本人がボタンを押したときだけ）。
   コントラクトは、クエストの完走と同じ、公開ずみの SchoolParkQuestStar（譲渡不可）。新しくは作らない。
   書くのは、受取先のウォレット、鍵（ハッシュ）、中身を返すURLだけ。名前、パスポート番号、学校名、文は書かない。
   送る前に署名まで済ませ（prepare）、取引番号を記録してから送る（push）。どうなったかは、必ずチェーンから読む（look）。
   POE_CHAIN_ENABLED=1 で送れる。旗を外しても、送りかけの分を読むことはできる。 */
const ethers = require("ethers");
const { utils } = ethers;
const ABI = [
  "function tokenForCompletion(bytes32) view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function mint(address,bytes32,string) returns (uint256)",
];
const CHAIN_ID = 137;
const TIP = "30"; // Polygonの下限（25 gwei）より少し上。quest-completion.js の polygonFees と同じ考え方
const pol = (wei) => Number(utils.formatEther(wei));
async function fees(provider) {
  let tip = utils.parseUnits(TIP, "gwei"),
    base = null;
  try {
    const fd = await provider.getFeeData();
    if (fd.maxPriorityFeePerGas?.gt(tip)) tip = fd.maxPriorityFeePerGas;
    base = fd.lastBaseFeePerGas || null;
  } catch {
    /* 聞けないときは、下限の額で出す */
  }
  return {
    maxPriorityFeePerGas: tip,
    maxFeePerGas: base ? base.mul(2).add(tip) : tip.mul(2),
  };
}
function openChain(env, make) {
  const address = String(env.SP_QUEST_STAR_CONTRACT || ""),
    key = env.SP_QUEST_STAR_MINTER_PRIVATE_KEY || "";
  if (!utils.isAddress(address) || !key) return null;
  let parts;
  const open = () =>
    (parts ||= (() => {
      const provider = make
        ? make()
        : new ethers.providers.StaticJsonRpcProvider(
            {
              url: env.POLYGON_RPC_URL || "https://polygon-bor-rpc.publicnode.com",
              timeout: 20_000,
            },
            CHAIN_ID,
          );
      return {
        provider,
        signer: new ethers.Wallet(key, provider),
        contract: new ethers.Contract(address, ABI, provider),
      };
    })());
  return {
    on: env.POE_CHAIN_ENABLED === "1",
    contract: address,
    // もう発行ずみなら、番号と、だれの手元にあるか
    async find(id) {
      const { contract } = open(),
        token = await contract.tokenForCompletion(id);
      return token.isZero()
        ? null
        : { tokenId: token.toString(), wallet: (await contract.ownerOf(token)).toLowerCase() };
    },
    // 署名まで。まだ送らない。cost は、いちばん高くついたときの手数料（POL）
    async prepare(to, id, uri) {
      const { provider, signer, contract } = open(),
        from = signer.address,
        data = contract.interface.encodeFunctionData("mint", [to, id, uri]);
      const [nonce, fee, gas, balance] = await Promise.all([
        provider.getTransactionCount(from, "pending"),
        fees(provider),
        provider.estimateGas({ from, to: address, data }),
        provider.getBalance(from),
      ]);
      const gasLimit = gas.mul(12).div(10),
        raw = await signer.signTransaction({
          type: 2, chainId: CHAIN_ID, nonce, to: address, data, value: 0, gasLimit, ...fee,
        });
      return {
        to: to.toLowerCase(), tx: utils.keccak256(raw), raw, nonce,
        cost: pol(gasLimit.mul(fee.maxFeePerGas)), balance: pol(balance),
      };
    },
    // 送る。同じ署名を何度送っても、1件にしかならない
    async push(sent, wait = 90_000) {
      const { provider } = open();
      try {
        if (!(await provider.getTransactionReceipt(sent.tx)))
          await provider.sendTransaction(sent.raw);
      } catch (e) {
        console.error("effort chain push:", e.code || String(e.message).slice(0, 60)); // もう届いている、も含む。結果は look で読む
      }
      if (wait) await provider.waitForTransaction(sent.tx, 2, wait);
    },
    /* minted … 発行ずみ／gone … この取引では発行されない／open … まだ分からない */
    async look(sent, id) {
      const { provider, signer, contract } = open();
      const latest = await provider.getTransactionCount(signer.address, "latest"),
        r = await provider.getTransactionReceipt(sent.tx),
        token = await contract.tokenForCompletion(id),
        cost = r ? pol(r.gasUsed.mul(r.effectiveGasPrice)) : undefined;
      if (r && r.confirmations < 2) return { state: "open" };
      if (!token.isZero())
        return { state: "minted", tokenId: token.toString(), wallet: (await contract.ownerOf(token)).toLowerCase(), cost };
      if (r) return r.status === 0 ? { state: "gone", cost } : { state: "open" };
      return { state: latest > sent.nonce ? "gone" : "open" }; // 同じ番号を、別の取引が使った
    },
  };
}
module.exports = { openChain, isAddress: utils.isAddress };
