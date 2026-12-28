"use strict";
/* 完走の証明を、ブロックチェーンに残す（本人がボタンを押したときだけ）。
   コントラクトは、クエストの完走と同じ、公開ずみの SchoolParkQuestStar（譲渡不可）。新しくは作らない。
   書くのは、受取先のウォレット、鍵（ハッシュ）、中身を返すURLだけ。名前、パスポート番号、学校名、文は書かない。
   POE_CHAIN_ENABLED=1 で、コントラクトと発行係の鍵があるときだけ動く。 */
const ethers = require("ethers");
const ABI = [
  "function tokenForCompletion(bytes32) view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function mint(address,bytes32,string) returns (uint256)",
];
const TIP = "30"; // Polygonの下限（25 gwei）より少し上。quest-completion.js の polygonFees と同じ考え方
async function fees(provider) {
  let tip = ethers.utils.parseUnits(TIP, "gwei"),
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
  if (env.POE_CHAIN_ENABLED !== "1" || !ethers.utils.isAddress(address) || !key)
    return null;
  let parts;
  const open = () =>
    (parts ||= make
      ? make()
      : (() => {
          const provider = new ethers.providers.JsonRpcProvider(
            env.POLYGON_RPC_URL || "https://polygon-bor-rpc.publicnode.com",
          );
          return {
            provider,
            contract: new ethers.Contract(
              address,
              ABI,
              new ethers.Wallet(key, provider),
            ),
          };
        })());
  // 発行係は1人なので、1件ずつ順番に送る（同時に送ると、送信の番号がぶつかる）
  let line = Promise.resolve();
  async function mint(to, id, uri) {
    const { provider, contract } = open();
    let token = await contract.tokenForCompletion(id),
      tx = "";
    if (token.isZero()) {
      const sent = await contract.mint(to, id, uri, await fees(provider));
      tx = sent.hash;
      await provider.waitForTransaction(tx, 2, 90_000);
      token = await contract.tokenForCompletion(id);
    }
    // 送り直しで、もう発行ずみのときもここに来る。だれの手元にあるかは、必ずチェーンから読む
    if (token.isZero()) throw new Error("MINT_NOT_CONFIRMED");
    return {
      tokenId: token.toString(),
      tx,
      wallet: (await contract.ownerOf(token)).toLowerCase(),
    };
  }
  return {
    contract: address,
    mint(...a) {
      const run = line.then(() => mint(...a));
      line = run.catch(() => {});
      return run;
    },
  };
}
module.exports = { openChain, isAddress: ethers.utils.isAddress };
