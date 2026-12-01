"use strict";

/* 今日のぶん（+1 EMUER）を、MetaMask の無いところでも受け取れるか（10/29 オーナーから）。

   LINE・Google のアプリ内ブラウザには MetaMask が無い。前は、押すと
   サーバーが報酬を作って署名まで出し、そのあと画面が「missing provider」で止まっていた。
   報酬は作られるのに、署名の期限（15分）のあいだは公式ショップでも使えなかった。

   いまは claim:false で、報酬を「待っている報酬」として作るだけにする（署名は出さない）。
   ウォレットに移す前のEMUERとして、すぐ公式ショップで使える。 */
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const ethers = require("ethers");
const { makeFirestore } = require("../fake-firestore");
const { createEmuerV2Router } = require("./router");
const calendar = require("./calendar");
const policy = require("./policy");
/* 12月は額が日付で変わる（挑戦納めカレンダー）。今日の額で確かめる */
const TODAY = () => String(calendar.loginAmountFor(policy.dayKey(Date.now())));

const ME = ethers.Wallet.createRandom().address.toLowerCase();

async function setup({ signerReady = true } = {}) {
  const db = makeFirestore({});
  const router = createEmuerV2Router({
    db, signer: ethers.Wallet.createRandom(),
    contract: { hasRole: async () => signerReady, claimPaid: async () => ethers.BigNumber.from(0) },
    env: { EMUER_V2_ENABLED: "true" },
    identity: { knowledgeParticipants: async () => ({ ok: true }) },
    requireFirebaseUser: (req, res, next) => { req.identity = { uid: "u1", walletAddress: ME }; next(); },
    requireOwnAddress: (req, res, next) => next()
  }).router;
  const app = express();
  app.use(express.json());
  app.use("/v2", router);
  const server = http.createServer(app);
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body || {}) });
    return { status: r.status, body: await r.json() };
  };
  return { db, call, close: () => server.close() };
}

test("MetaMask が無いときは、今日のぶんを作るだけにする。署名を出さないので、すぐ公式ショップで使える", async () => {
  const t = await setup();
  try {
    const r = await t.call("POST", "/v2/daily/login", { address: ME, claim: false });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.recorded, true); assert.equal(r.body.amount, TODAY());
    assert.equal(r.body.reward, undefined, "署名は返さない");
    const rows = Object.values(t.db._dump("emuer_v2_rewards"));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].kind, "login"); assert.equal(rows[0].status, "pending"); assert.equal(rows[0].recipient, ME);
    assert.equal(rows[0].authorizedUntilMs, undefined, "署名の期限を付けない（付けると15分は使えない）");
    // 同じ日にもう一度押しても、1つのまま
    assert.equal((await t.call("POST", "/v2/daily/login", { address: ME, claim: false })).status, 200);
    assert.equal(Object.keys(t.db._dump("emuer_v2_rewards")).length, 1);
    assert.equal((await t.call("GET", "/v2/daily/login/status?address=" + ME)).body.claimedToday, true);
    // 未請求の報酬の一覧にも出る（MetaMask のあるところから、あとで受け取れる）
    const list = await t.call("GET", "/v2/rewards?address=" + ME);
    assert.deepEqual(list.body.rewards.map(x => [x.kind, x.amount]), [["login", TODAY()]]);
  } finally { t.close(); }
});

test("MetaMask があるときは、これまでどおり署名まで出す", async () => {
  const t = await setup();
  try {
    const r = await t.call("POST", "/v2/daily/login", { address: ME });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.reward && r.body.reward.authorization, "署名を返す");
    assert.ok(Object.values(t.db._dump("emuer_v2_rewards"))[0].authorizedUntilMs > Date.now());
  } finally { t.close(); }
});

test("署名の鍵が使えないときでも、作るだけなら受け付ける", async () => {
  const t = await setup({ signerReady: false });
  try {
    assert.equal((await t.call("POST", "/v2/daily/login", { address: ME })).status, 503);
    const r = await t.call("POST", "/v2/daily/login", { address: ME, claim: false });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(Object.keys(t.db._dump("emuer_v2_rewards")).length, 1);
  } finally { t.close(); }
});

/* 11/28 オーナー：12月の「挑戦納めカレンダー」。全員に配る（案B）。
   11/29 に額を上げた：通常日 20・12/5 と 12/15 と冬至は 60・12/25 は 100・12/31 は 200 EMUER。12月以外は 1 のまま。1日1回は同じ */
test("12月のカレンダー：日付で今日のぶんの額が変わる。12月以外は 1 EMUER のまま", async () => {
  const real = Date.now;
  try {
    for (const [iso, want] of [["2026-12-25T03:00:00Z", "100"], ["2026-12-31T14:00:00Z", "200"], ["2026-12-05T00:00:00Z", "60"], ["2026-12-22T05:00:00Z", "60"], ["2026-12-09T05:00:00Z", "20"], ["2027-01-01T05:00:00Z", "1"], ["2026-11-30T05:00:00Z", "1"]]) {
      Date.now = () => Date.parse(iso);
      const t = await setup();
      try {
        const st = await t.call("GET", "/v2/daily/login/status?address=" + ME);
        assert.equal(st.body.amount, want, iso + " の受け取る前の額");
        const r = await t.call("POST", "/v2/daily/login", { address: ME, claim: false });
        assert.equal(r.body.amount, want, iso);
        const rows = Object.values(t.db._dump("emuer_v2_rewards"));
        assert.equal(rows[0].amountWei, (BigInt(want) * 10n ** 18n).toString(), "鎖の上で受け取る額も同じ");
        assert.equal((await t.call("POST", "/v2/daily/login", { address: ME, claim: false })).body.amount, want, "2回押しても1つ・額も同じ");
        assert.equal(Object.keys(t.db._dump("emuer_v2_rewards")).length, 1);
      } finally { t.close(); }
    }
  } finally { Date.now = real; }
});

test("12月のカレンダー：受け取る画面に出す、今日の額と次の特別な日（日本時間）", () => {
  assert.deepEqual(calendar.info("2026-12-24"), { name: "挑戦納めカレンダー", active: true,
    today: { date: "2026-12-24", emuer: 20, jpyc: 0, special: "" }, next: { date: "2026-12-25", emuer: 100, jpyc: 30, special: "クリスマス" } });
  assert.equal(calendar.info("2026-12-16").next.date, "2026-12-22", "冬至も特別な日（60）");
  assert.equal(calendar.info("2026-12-31").next, null);
  assert.equal(calendar.info("2026-11-29").active, false, "前の日から予告だけ出す");
  assert.equal(calendar.info("2026-11-29").next.date, "2026-12-05");
  assert.equal(calendar.info("2027-01-02"), null);
  /* 11/29 オーナー「1人最大 1000 EMUER」：通常日26日×20 + 5日・15日・冬至×60 + 25日100 + 31日200 = 1000 */
  let total = 0; for (let d = 1; d <= 31; d++) total += calendar.loginAmountFor("2026-12-" + String(d).padStart(2, "0"));
  assert.equal(total, 1000);
  assert.equal(calendar.loginAmountFor("2027-01-01"), 1, "1月からはふだんの 1 EMUER");
});

/* 12/1 オーナー「ログボ受け取った後、同じ場所に次回予告おいて…毎日入ってもらう」：
   12月のあいだは、今月受け取った日数・連続日数・今月の合計を返す（受け取ったあとの「次回予告」に出す） */
test("12月の受け取り状況：今月の日数・連続日数・合計（12/1・12/2・12/4 に受け取り、12/5 に見る）", async () => {
  const real = Date.now;
  const t = await setup();
  try {
    for (const iso of ["2026-12-01T03:00:00Z", "2026-12-02T03:00:00Z", "2026-12-04T03:00:00Z"]) {
      Date.now = () => Date.parse(iso);
      assert.equal((await t.call("POST", "/v2/daily/login", { address: ME, claim: false })).status, 200);
    }
    Date.now = () => Date.parse("2026-12-05T03:00:00Z");
    let st = (await t.call("GET", "/v2/daily/login/status?address=" + ME)).body;
    assert.equal(st.claimedToday, false);
    assert.deepEqual(st.month, { claimedDays: 3, streak: 1, earned: 60, max: 1000 }, "受け取る前：きのう（12/4）までの連続は1日");
    await t.call("POST", "/v2/daily/login", { address: ME, claim: false });
    st = (await t.call("GET", "/v2/daily/login/status?address=" + ME)).body;
    assert.deepEqual(st.month, { claimedDays: 4, streak: 2, earned: 120, max: 1000 }, "12/5（60）を受け取ったあと：4日・2日連続・120");
    Date.now = () => Date.parse("2027-01-02T03:00:00Z");
    assert.equal((await t.call("GET", "/v2/daily/login/status?address=" + ME)).body.month, null, "12月以外は返さない（読まない）");
  } finally { Date.now = real; t.close(); }
});
