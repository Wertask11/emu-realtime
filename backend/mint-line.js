"use strict";
/* 発行係（SP_QUEST_STAR_MINTER_PRIVATE_KEY）は1人なので、NFTの発行は1件ずつ順番にする。
   クエストの証明書、限定星、完走の証明（effort.js）が、同じ列に並ぶ。
   送る番号（nonce）は1回しか使えないので、もし札がすれちがっても、2つ発行されることはない。札は、失敗とむだを減らすためのもの。
   同じサーバーの中は queue で、サーバーが入れ替わるとき（2台が重なる間）は Firestore の札で順番を守る。 */
const crypto = require("node:crypto");
const LEASE = 5 * 60_000; // 札の期限。途中で落ちても、これを過ぎれば次へ進む
const WAIT = 100_000; // ほかのサーバーの札を待つ長さ
let queue = Promise.resolve();
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const busy = () => Object.assign(new Error("MINT_LINE_BUSY"), { code: "MINT_LINE_BUSY" });
function createMintLine(db, { lease = LEASE, wait = WAIT, step = 1000 } = {}) {
  const ref = () =>
    db.collection("sp_quest_certificates").doc("_effort_v1").collection("chainuse").doc("line");
  async function hold(fn) {
    const me = crypto.randomBytes(12).toString("hex"),
      end = Date.now() + wait;
    while (
      !(await db.runTransaction(async (tx) => {
        const now = (await tx.get(ref())).data();
        if (now?.by && now.until > Date.now()) return false;
        tx.set(ref(), { by: me, until: Date.now() + lease });
        return true;
      }))
    ) {
      if (Date.now() >= end) throw busy();
      await nap(step);
    }
    // 札をまだ持っているか。「送る」と決める取引の中と、送る直前の両方で呼ぶ。持っていなければ、送らない
    const held = async (tx) => {
      const now = (await (tx ? tx.get(ref()) : ref().get())).data();
      if (now?.by !== me || now.until < Date.now() + lease / 5) throw busy();
    };
    // 動いている間は、札の期限をのばす。期限で外れるのは、サーバーが落ちたときだけ
    const beat = setInterval(
      () =>
        db
          .runTransaction(async (tx) => {
            if ((await tx.get(ref())).data()?.by === me)
              tx.set(ref(), { by: me, until: Date.now() + lease });
          })
          .catch((e) => console.error("mint line:", e.code || e.name)),
      lease / 5,
    );
    beat.unref();
    try {
      return await fn(held);
    } finally {
      clearInterval(beat);
      await db
        .runTransaction(async (tx) => {
          if ((await tx.get(ref())).data()?.by === me) tx.set(ref(), { by: "", until: 0 });
        })
        .catch((e) => console.error("mint line:", e.code || e.name));
    }
  }
  return (fn) => {
    const run = queue.then(() => hold(fn));
    queue = run.catch(() => {});
    return run;
  };
}
// 送ったあと、順番を次へゆずるまでの待ち。長くても90秒
const settled = (sent, ms = 90_000) => {
  let t;
  return Promise.race([
    sent.wait(),
    new Promise((r) => { t = setTimeout(r, ms); }),
  ]).finally(() => clearTimeout(t));
};
module.exports = { createMintLine, settled };
