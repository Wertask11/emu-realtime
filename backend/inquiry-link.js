"use strict";
/* Emu Inquiry OS に、SchoolParkパスポートで入る。
   本人がボタンを押したときだけ、5分・1回きりの券を出す。Inquiry OS のサーバーが、合言葉をつけて引き換える。
   渡すのは、Inquiry OS 専用の番号（subject）と、いまの段だけ。SchoolPark ID・名前・メール・アドレスは渡さない。 */
const express = require("express");
const crypto = require("node:crypto");
const TICKETS = "sp_inquiry_tickets", LINKS = "sp_inquiry_links", TTL = 5 * 60_000;
const PLANS = ["guest", "light", "plus", "pro"];
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const token = (s) => typeof s === "string" && /^[A-Za-z0-9_-]{43}$/.test(s);
const subjectOk = (s) => typeof s === "string" && /^eio_[a-f0-9]{64}$/.test(s);
const check = (v, status, error) => { if (!v) throw Object.assign(new Error(error), { http: status }); };
const exact = (b, keys) => check(b && typeof b === "object" && !Array.isArray(b) && Object.keys(b).length === keys.length && keys.every((k) => Object.hasOwn(b, k) && typeof b[k] === "string"), 400, "INVALID");

function createInquiryLinkRouter({ db, identity, entitlement, requireFirebaseUser, env = process.env, now = Date.now }) {
  const router = express.Router();
  const keys = () => {
    const t = env.INQUIRY_LINK_TOKEN || "", k = env.INQUIRY_SUBJECT_KEY || "";
    check(db && identity && entitlement && t.length >= 40 && k.length >= 40 && new Set([t, k, env.POE_INQUIRY_TOKEN, env.POE_BRIDGE_TOKEN].filter(Boolean)).size === [t, k, env.POE_INQUIRY_TOKEN, env.POE_BRIDGE_TOKEN].filter(Boolean).length, 503, "UNAVAILABLE");
    return { t, k };
  };
  const partner = (req) => { const { t } = keys(); check(crypto.timingSafeEqual(Buffer.from(hash(req.get("authorization") || "")), Buffer.from(hash("Bearer " + t))), 401, "AUTH"); };
  const route = (fn) => async (req, res) => {
    try { res.json({ ok: true, ...(await fn(req)) }); }
    catch (e) { if (!e.http) console.error("Inquiry link failed:", e.code || e.name); res.status(e.http || 503).json({ ok: false, error: e.http ? e.message : "UNAVAILABLE" }); }
  };
  router.use((req, res, next) => { res.set({ "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" }); next(); }, express.json({ limit: "4kb" }));

  /* いまの段。番号が止まっている人、口座がなくなった人は active:false */
  async function planOf(spid, uid) {
    const none = { active: false, plan: "guest", pass: false };
    const [person, snap] = await Promise.all([identity.readIdentity(spid), db.collection("ches_accounts").doc(uid).get()]);
    if (!person || person.status !== "active" || !snap.exists) return none;
    const account = snap.data() || {};
    if (await identity.findByUid(uid) !== spid) return none;
    const e = await entitlement.getEntitlement(uid, account, { fresh: true });
    return { active: true, plan: PLANS.includes(e && e.plan) ? e.plan : "guest", pass: !!(await entitlement.holdsOfficialPass(uid, account)) };
  }

  router.post("/ticket", requireFirebaseUser, route(async (req) => {
    keys(); exact(req.body, ["state"]); check(token(req.body.state), 400, "INVALID");
    check(req.identity.signInProvider !== "anonymous", 403, "SIGN_IN_REQUIRED");
    const found = await identity.resolveForUid(req.identity.uid, { linkedBy: "inquiry-link", signInProvider: req.identity.signInProvider });
    check(found && found.spid, 503, "UNAVAILABLE");
    check(found.identity && found.identity.status === "active", 403, "PASSPORT_INACTIVE");
    const ticket = crypto.randomBytes(32).toString("base64url"), expiresAt = now() + TTL;
    await db.collection(TICKETS).doc(hash(ticket)).create({ spid: found.spid, uid: req.identity.uid, state: hash(req.body.state), expiresAt, purgeAt: new Date(expiresAt) });
    return { ticket, expiresAt };
  }));

  router.post("/exchange", route(async (req) => {
    partner(req); exact(req.body, ["ticket", "state"]); check(token(req.body.ticket) && token(req.body.state), 400, "INVALID");
    const ref = db.collection(TICKETS).doc(hash(req.body.ticket));
    /* 期限切れ・state違いでも、一度出された券は消す。理由は返さない */
    const row = await db.runTransaction(async (tx) => { const s = await tx.get(ref); if (!s.exists) return null; const v = s.data(); tx.delete(ref); return v; });
    check(row && row.expiresAt > now() && row.state === hash(req.body.state), 410, "TICKET_EXPIRED");
    const p = await planOf(row.spid, row.uid); check(p.active, 410, "TICKET_EXPIRED");
    const subject = "eio_" + crypto.createHmac("sha256", keys().k).update(row.spid).digest("hex");
    await db.collection(LINKS).doc(subject).set({ spid: row.spid, uid: row.uid, linkedAt: now() });
    return { subject, plan: p.plan, pass: p.pass };
  }));

  router.post("/status", route(async (req) => {
    partner(req); exact(req.body, ["subject"]); check(subjectOk(req.body.subject), 400, "INVALID");
    const s = await db.collection(LINKS).doc(req.body.subject).get(); if (!s.exists) return { active: false, plan: "guest", pass: false };
    const { spid, uid } = s.data(); return planOf(spid, uid);
  }));
  /* 使われなかった券を消す（使った券は、引き換えたときに消えている） */
  router.sweep = async () => {
    if (!db) return;
    const old = await db.collection(TICKETS).where("expiresAt", "<=", now()).limit(100).get();
    for (const d of old.docs) await db.collection(TICKETS).doc(d.id).delete();
  };
  return router;
}
module.exports = { createInquiryLinkRouter, LINKS, subjectOk };
