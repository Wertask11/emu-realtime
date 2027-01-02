"use strict";

/* ───────── 運営：いまの SchoolPark ─────────

   2027-01-01 に公開した SchoolPark（入口・メイン画面・Emu forS・Emu Inquiry OS・SchoolPark Bridge）の様子を、
   運営画面の最初のタブに出す。読むのも直すのもオーナーだけ（requireOwner）。

   出すもの … 公式パス第二弾の注文（数と、まだ送っていないもの）／オープンチャット／活動の証明の数。
   出さないもの … 買った人の SchoolPark ID・受け取りアドレス・メール。パスを送る作業は、これまでどおり /pass-orders だけでできる。
   書き込みは、オープンチャットの「消す・戻す・止める・止めるのをやめる」だけ（tools/phase02/city-chat.cjs と同じ決まり）。 */

const express = require("express");
const chat = require("../tools/phase02/city-chat.cjs");

const PROOF_MAX = 1000, KEEP = 60_000;
const passNo = (o) => Number(/^pass2-no-(\d+)$/.exec(String(o.productId || ""))?.[1] || 0);
const time = (v) => Number(v) || 0;

/* 公式パス第二弾。カード（mitemiru_orders）とすてぶるペイ（phase02_stable_orders） */
async function readOrders(db) {
  const cards = (await db.collection("mitemiru_orders").where("method", "==", "jpy_card").where("status", "==", "paid").get()).docs.map((d) => d.data()).filter(passNo);
  const stables = db.collection("phase02_stable_orders");
  const [paid, done] = await Promise.all(["paid", "fulfilled"].map(async (s) => (await stables.where("status", "==", s).get()).docs.map((d) => d.data())));
  const waiting = [
    ...cards.filter((o) => !o.passDelivery).map((o) => ({ item: passNo(o), how: "card", paidAtMs: time(o.paidAtMs || o.createdAtMs), told: !!o.passDelay })),
    ...paid.map((o) => ({ item: Number(o.item) || 0, how: "stable", paidAtMs: time(o.paidAtMs || o.closedAtMs || o.createdAtMs), told: !!o.passDelay })),
  ].sort((a, b) => a.paidAtMs - b.paidAtMs);
  return { waiting, sent: cards.filter((o) => o.passDelivery).length + done.length };
}

/* 活動の証明。取り消したもの・受け取り待ちのものは数えない */
async function readProofs(db) {
  const snap = await db.collection("sp_quest_certificates").doc("_effort_v1").collection("records").limit(PROOF_MAX).get();
  const by = {}; let total = 0, onchain = 0;
  snap.forEach((d) => {
    const v = d.data() || {}; if (v.revoked || v.pending) return;
    let r; try { r = JSON.parse(v.receipt); } catch { return; }
    const key = r.source + "." + r.code; by[key] = (by[key] || 0) + 1; total += 1;
    if (v.chain?.tokenId) onchain += 1;
  });
  return { total, onchain, by, more: snap.size >= PROOF_MAX };
}

function createParkAdminRouter({ db, requireOwner, now = Date.now }) {
  const router = express.Router();
  router.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  const owner = { spid: "admin-page", owner: true };
  const kept = {};   // 開くたびに全部を読み直さない（データベースの 1 日の上限を守る）
  async function keep(name, read) {
    const k = kept[name];
    if (k && now() - k.at < KEEP) return k.value;
    const value = await read(db); kept[name] = { at: now(), value }; return value;
  }

  // どれか 1 つを読めなくても、ほかは出す。読めなかったものは null
  router.get("/", requireOwner, async (req, res) => {
    if (!db) return res.status(503).json({ error: "DB_UNAVAILABLE" });
    if (req.query.fresh === "1") for (const k of Object.keys(kept)) delete kept[k];
    const safe = (name, run) => run().catch((e) => { console.error("いまの SchoolPark（" + name + "）:", e.message); return null; });
    const [orders, proofs, comments] = await Promise.all([
      safe("注文", () => keep("orders", readOrders)), safe("証明", () => keep("proofs", readProofs)), safe("コメント", () => chat.view(db, owner))]);
    res.json({ orders, proofs, comments: comments && { list: comments.list.slice().reverse() } });
  });

  router.post("/comments", requireOwner, async (req, res) => {
    if (!db) return res.status(503).json({ error: "DB_UNAVAILABLE" });
    const does = ["remove", "restore", "stop", "unstop"].filter((k) => typeof req.body?.[k] === "string");
    if (does.length !== 1 || Object.keys(req.body).length !== 1) return res.status(400).json({ error: "BAD_REQUEST" });
    try { const r = await chat.act(db, owner, req.body); res.json({ list: r.list.slice().reverse() }); }
    catch (e) { if (!e.status) console.error("コメントの手入れ:", e.message); res.status(e.status || 500).json({ error: e.status ? e.message : "COMMENT_FAILED" }); }
  });
  return { router };
}

module.exports = { createParkAdminRouter };
