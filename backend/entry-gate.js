"use strict";
/* Emu forS（City と今の Emu の機能）を、公式パスをいま持っている人だけにする（2026-12-29 創業者。無料・ゲスト・月額プランだけの人は使えない）。
   - 「いま持っている」は City の入場と同じ確かめ方。プラン（entitlement.js の plus 相当など）の計算は使わず、変えない。
   - 閉めるのは SCHOOLPARK_PASS_ONLY_FROM の日時から。入口を開く日時とは別。無ければ閉めない。
   - 読めなかったときは「持っていない」と決めつけない。503 ACCESS_CHECK_FAILED を返し、覚えない。
   - 記録には触らない。あとでパスを買えば、同じ人の記録の続きになる。
   設定の一覧は frontend/entry-rules.cjs。 */
const rules = require("../frontend/entry-rules.cjs");
const ANY = null, GET = ["GET", "HEAD"];
/* パスの無い人が使ってよい受け口。[方法, 道]。checkout と change-plan は、billing.js が subscriptionsPaused を見て止める */
const OPEN = [
  [ANY, /^\/api\/(?:auth|camellia-auth|identity|phase02|setup)(?:\/|$)/],                       // ログイン・パスポート・入口・City の入場（それぞれが自分で確かめる）
  [ANY, /^\/api\/billing\/(?:webhook|features|status|checkout|change-plan|portal|refund\/(?:request|status))$/],   // 契約・支払い・解約・返金
  [ANY, /^\/api\/kyc\/(?:status|declare-age)$/], [GET, /^\/api\/dialogue\/(?:my|profile)$/],       // 契約と返金の画面が読む本人の分
  [ANY, /^\/api\/schoolpark\/(?:effort\/v1|inquiry|proofs)(?:\/|$)/],                            // 証明の受け取りと共有・Inquiry OS
  [GET, /^\/api\/schoolpark\/(?:entry-status|access)$/],
  [GET, /^\/api\/schoolpark\/quest-completions\/(?:certificate\/config|certificates\/(?:mine|[^/]+\/metadata)|stars\/(?:mine|[^/]+\/metadata))$/],
  [["POST"], /^\/api\/schoolpark\/quest-completions\/(?:[^/]+\/certificate\/claim|stars\/[^/]+\/claim)$/],          // もらった証明の受け取り
  [ANY, /^\/api\/contact$/], [GET, /^\/api\/site-news$/], [["POST"], /^\/api\/client-errors$/], [GET, /^\/api\/reizo\/config$/],
  [ANY, /^\/api\/emu\/tickets\/[^/]+(?:\/use)?$/]                                                // 買った品の引き換え（お店の人が開く。番号と合言葉で確かめる）
];
const GATED = /^\/(?:api|upload)(?:\/|$)/;

function createEntryGate({ on, db, firebaseAdmin, entitlement, ownerAddresses = [], passOnChain, env = process.env, now = Date.now }) {
  const owners = ownerAddresses.map(a => String(a).toLowerCase()), kept = new Map();
  const isOpen = (method, path) => OPEN.some(([m, re]) => (!m || m.includes(method)) && re.test(path));
  const from = rules.when(env.SCHOOLPARK_PASS_ONLY_FROM);
  if (Number.isNaN(from)) console.error("SCHOOLPARK_PASS_ONLY_FROM を読めません。2027-01-13T00:00:00+09:00 の形で入れてください（読めない間は閉めません）");
  if (Number.isNaN(rules.when(env.SCHOOLPARK_ENTRY_FROM))) console.error("SCHOOLPARK_ENTRY_FROM を読めません。2027-01-01T14:12:00+09:00 の形で入れてください（読めない間は / を切り替えません）");
  /* 閉めることとサブスクの停止は、設定と日時だけで決まる。入口（live.cjs）の起動に失敗しても外れない（2026-12-29 監査 A1R-002） */
  const due = () => !!String(env.SCHOOLPARK_ENTRY_ORIGIN || "").trim() && rules.opened(env.SCHOOLPARK_ENTRY_FROM, now());
  const opened = () => !!on() && due();                                            // / を入口へ進める。入口が起動したときだけ
  const closed = () => due() && from !== null && now() >= from;                    // パスの無い人を閉める（入口より先には閉めない）
  const subscriptionsPaused = () => due() && String(env.SCHOOLPARK_SUBSCRIPTIONS || "").trim() !== "on";

  /* usable: true ＝ 使える ／ false ＝ パスが無い ／ null ＝ 確かめられなかった */
  async function read(uid) {
    let unread = false; const trouble = () => { unread = true; };
    if (await entitlement.holdsOfficialPass(uid, null, { live: true, trouble })) return { usable: true, why: "pass" };
    const chain = passOnChain ? await passOnChain(uid) : null;   // City と同じく、一覧に無ければ Polygon を読む。null ＝ 読めない・読む道具が無い
    if (chain) return { usable: true, why: "pass" };
    const account = (await db.collection("ches_accounts").doc(uid).get()).data() || {};
    if ([account.walletAddress, account.chesAddress].some(a => owners.includes(String(a || "").toLowerCase()))) return { usable: true, why: "owner" };
    return { usable: unread || chain === null ? null : false };
  }
  async function usable(uid) {
    if (!uid) return { usable: false };
    if (!closed()) return { usable: true, why: "before" };
    const hit = kept.get(uid); if (hit && hit.until > now()) return hit.value;
    let value;
    try { value = await read(uid); }
    catch (e) { console.error("公式パスの確かめに失敗:", String(e && (e.code || e.message) || e).slice(0, 80)); value = { usable: null }; }
    if (kept.size > 5000) kept.clear();
    if (value.usable !== null) kept.set(uid, { value, until: now() + (value.usable ? 60000 : 15000) });   // 買ったばかりの人を長く待たせない
    return value;
  }
  async function middleware(req, res, next) {
    if (!closed() || !GATED.test(req.path) || req.method === "OPTIONS") return next();
    const path = req.path.replace(/\/+$/, "") || "/";
    if (isOpen(req.method, path)) return next();
    const key = env.ADMIN_SECRET_KEY; if (key && req.headers["x-admin-key"] === key) return next();
    res.set("Cache-Control", "no-store");
    const failed = () => res.status(503).json({ error: "ACCESS_CHECK_FAILED", message: "確かめられませんでした。もう一度お試しください。" });
    const refuse = () => res.status(403).json({ error: "PASS_REQUIRED", message: "Emu forS を使えるのは、公式パスをお持ちの方だけです。" });
    const header = String(req.headers.authorization || "");
    if (!header.startsWith("Bearer ")) return refuse();
    if (!firebaseAdmin || !db) return failed();
    let uid;
    try { uid = (await firebaseAdmin.auth().verifyIdToken(header.slice(7))).uid; }
    catch (e) { return /^auth\/(?:id-token|argument|user|invalid)/.test(String(e && e.code || "")) ? res.status(401).json({ error: "INVALID_AUTH_TOKEN" }) : failed(); }
    const v = await usable(uid);
    if (v.usable === true) { res.removeHeader("Cache-Control"); return next(); }
    return v.usable === null ? failed() : refuse();
  }
  return { usable, middleware, subscriptionsPaused, opened, closed, isOpen };
}
module.exports = { createEntryGate };
