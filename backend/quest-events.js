"use strict";

/* 日程から参加するクエスト（11/30 オーナー：CONNECT #004 カフェ会・勉強会）。

   運営（オーナー）が管理画面で、会の日付・時間・やること・場所（会場 または オンラインのURL）を出す。
   参加する人は「受ける」を押してカレンダーから日を選び、会場へ行く／URLから入る。
   参加したら感想を出し、運営が認めたら完走（報酬・パスポート・星空は、今までの承認の口がそのまま出す）。

   置き場所は sp_quest_events/{questId}。サーバーだけが読み書きする（Firestore の決まりは変えない。
   決まりに書いていない場所は、画面からは読めない）。
     { enabled, sessions: [{ id, date, start, end, title, what, mode, place, mapUrl, url, note, canceled }], updatedAt }

   オンラインの URL は、その回を選んだ人と運営にだけ返す（知らない人が入ってこないように）。
   どの回を選んだかは、受けた印（sp_quests/{id}/commits/{名義}）の sessionId に、本人が受けるときに書く。 */
const express = require("express");
const december = require("./emuer-v2/calendar");
const { DAYS: JPYC_DAYS } = require("./emuer-v2/jpyc-gifts");

/* 12月の「挑戦納めカレンダー」（ログインボーナス・全員向け。クエストではない）を、日程のカレンダーにも重ねて出す（11/30 オーナー）。
   額は backend/emuer-v2/calendar.js と jpyc-gifts.js がそのまま元（ここで数字を持たない） */
/* カレンダーのマスに書く短い名前（12月の告知画像と同じ言い方） */
const SHORT = { "2026-12-05": "週末クエスト", "2026-12-15": "知識シェア", "2026-12-22": "冬至の夜", "2026-12-25": "クリスマス", "2026-12-31": "挑戦納め" };
function challengeCalendar() {
  return {
    name: "挑戦納めカレンダー", month: december.MONTH, normalEmuer: december.NORMAL,
    special: Object.keys(december.SPECIAL).sort().map((date) => ({
      date, name: december.SPECIAL[date].name, short: SHORT[date] || december.SPECIAL[date].name,
      emuer: december.SPECIAL[date].emuer, jpyc: JPYC_DAYS[date] || 0 }))
  };
}

/* Emu 全体のカレンダー（11/30 オーナー：「全部をカレンダーに反映させて。いちいちXとかで確認しなくてもいいように」）。
   ログインボーナスの日（calendar.js）とクエストの日程に加えて、運営のお知らせ（メンテナンス・City の催し・Xの抽選など）を出す。
   お知らせは管理画面で足したり直したりできる（sp_site_calendar/main）。まだ一度も保存していないときは、下の12月の予定を出す
   （どれもコードと本番で確かめたもの：maintenance.json・city-time.js・city-shop.js・calendar.js・jpyc-gifts.js）。 */
const SITE_KINDS = ["notice", "bonus", "city", "x", "event"];
const DEFAULT_SITE_EVENTS = Object.freeze([
  { id: "e_mt1201", date: "2026-12-01", end: "", time: "0:00〜12:00", kind: "notice", title: "メンテナンス（冬の模様替え）", detail: "この間は入れません。12:00 に再開します。" },
  { id: "e_start1201", date: "2026-12-01", end: "", time: "12:00〜", kind: "bonus", title: "挑戦納めカレンダー スタート", detail: "12月は毎日ログインボーナス +20 EMUER（特別な日はもっと）。1日1回、その日のうちに「報酬を受け取る」から受け取れます。毎日受け取ると1人最大 1000 EMUER。" },
  { id: "e_theme1201", date: "2026-12-01", end: "", time: "", kind: "notice", title: "今月のテーマ「ふりかえる」", detail: "12月のテーマは「ふりかえる」。今年やってみたことを、知識や知恵として残そう。" },
  { id: "e_toji1222", date: "2026-12-22", end: "", time: "", kind: "city", title: "冬至｜願いの泉の夜（City）", detail: "City の願いの泉で、今年の挑戦をふり返るひとこと。" },
  { id: "e_xmas1224", date: "2026-12-24", end: "2026-12-25", time: "", kind: "city", title: "City に雪とクリスマスツリー", detail: "街に雪が降り、お店の前にクリスマスツリーが立ちます。" },
  { id: "e_ny1231", date: "2026-12-31", end: "", time: "", kind: "city", title: "年越しの願い・除夜の鐘・花火（City）", detail: "来年の願いが光になって空へ。夜は除夜の鐘と花火。" },
  { id: "e_x1231", date: "2026-12-31", end: "", time: "23:59まで", kind: "x", title: "Xの抽選の締切（3,000 JPYC × 3名）", detail: "① @DAO_SchoolPark をフォロー ② 固定ポストをリポスト ③ Emu for SchoolPark か Camellia を使ってみる（無料でOK）。当選した人には1月上旬にDMで連絡し、1月中旬に送ります。" },
  { id: "e_back0101", date: "2027-01-01", end: "", time: "", kind: "bonus", title: "ログインボーナスがふだんの額に戻る", detail: "1/1 からは1日 1 EMUER です。12月の特別な日の JPYC は、1月中旬にまとめて送ります。" }
]);
function cleanSiteEvent(raw, rand) {
  const r = raw || {};
  const date = str(r.date, 10), end = str(r.end, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date + "T00:00:00+09:00"))) return { error: "BAD_DATE" };
  if (end && (!/^\d{4}-\d{2}-\d{2}$/.test(end) || end < date)) return { error: "BAD_END" };
  const title = str(r.title, 60);
  if (!title) return { error: "TITLE_REQUIRED" };
  const id = /^e_[a-z0-9]{4,16}$/.test(String(r.id || "")) ? String(r.id) : "e_" + newId(rand).slice(2);
  return { event: { id, date, end, time: str(r.time, 20), kind: SITE_KINDS.includes(r.kind) ? r.kind : "notice", title, detail: str(r.detail, 300) } };
}

const QID = /^[A-Za-z0-9_-]{1,120}$/;
const SID = /^s_[a-z0-9]{6,16}$/;
const MAX_SESSIONS = 80;

function str(v, max) { return String(v == null ? "" : v).replace(/\r\n/g, "\n").trim().slice(0, max); }
function httpsUrl(v) {
  const s = str(v, 300);
  if (!s) return "";
  try { const u = new URL(s); return u.protocol === "https:" ? u.toString() : null; } catch (e) { return null; }
}
function newId(rand = Math.random) {
  let s = "";
  while (s.length < 10) s += rand().toString(36).slice(2);
  return "s_" + s.slice(0, 10);
}

/* 運営が出した1回分を確かめて整える。だめなら理由を返す */
function cleanSession(raw, rand) {
  const r = raw || {};
  const date = str(r.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date + "T00:00:00+09:00"))) return { error: "BAD_DATE" };
  const start = str(r.start, 5), end = str(r.end, 5);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) return { error: "BAD_START" };
  if (end && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || end <= start)) return { error: "BAD_END" };
  const title = str(r.title, 40) || "カフェ会";
  const mode = r.mode === "online" ? "online" : "real";
  const place = str(r.place, 120);
  if (mode === "real" && !place) return { error: "PLACE_REQUIRED" };
  const mapUrl = httpsUrl(r.mapUrl), url = httpsUrl(r.url);
  if (mapUrl === null || url === null) return { error: "BAD_URL" };
  const id = SID.test(String(r.id || "")) ? String(r.id) : newId(rand);
  return { session: {
    id, date, start, end, title, mode, place,
    what: str(r.what, 400), mapUrl: mode === "real" ? mapUrl : "", url: mode === "online" ? url : "",
    note: str(r.note, 200), canceled: r.canceled === true
  } };
}

/* みんなに見せる形（オンラインのURLは抜く。URLが決まっているかだけ伝える） */
function publicSession(s) {
  const { url, ...rest } = s;
  return { ...rest, hasUrl: !!url };
}
function sortSessions(list) {
  return list.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

function createQuestEventsRouter({ db, requireOwner, requireFirebaseUser, now = () => Date.now(), rand = Math.random }) {
  const router = express.Router();
  const ref = questId => db.collection("sp_quest_events").doc(questId);

  async function readConfig(questId) {
    const snap = await ref(questId).get();
    const d = snap.exists ? (snap.data() || {}) : {};
    return { enabled: d.enabled !== false && snap.exists, sessions: sortSessions(Array.isArray(d.sessions) ? d.sessions : []), updatedAt: Number(d.updatedAt) || 0, exists: snap.exists };
  }
  /* 受けた人を回ごとに数える（名前は返さない。運営には別の口で返す） */
  async function commitsOf(questId) {
    const out = [];
    const snap = await db.collection("sp_quests").doc(questId).collection("commits").get();
    snap.forEach(doc => out.push({ addr: doc.id, ...(doc.data() || {}) }));
    return out;
  }
  async function committedAddressOf(questId, identity) {
    const spid = String(((identity || {}).account || {}).spid || "");
    const seen = new Set();
    const tryAddr = async a => {
      const one = String(a || "").trim().toLowerCase();
      if (!/^0x[0-9a-f]{40}$/.test(one) || seen.has(one)) return "";
      seen.add(one);
      const s = await db.collection("sp_quests").doc(questId).collection("commits").doc(one).get();
      return s.exists ? one : "";
    };
    let hit = await tryAddr(identity && identity.walletAddress);
    if (hit) return hit;
    if (spid) {
      const idSnap = await db.collection("sp_identities").doc(spid).get();
      const addrs = idSnap.exists && Array.isArray((idSnap.data() || {}).addresses) ? idSnap.data().addresses : [];
      for (const a of addrs) { hit = await tryAddr(a); if (hit) return hit; }
    }
    return "";
  }

  async function readSite() {
    const snap = await db.collection("sp_site_calendar").doc("main").get();
    const d = snap.exists ? (snap.data() || {}) : null;
    const events = d && Array.isArray(d.events) ? d.events : DEFAULT_SITE_EVENTS.map(e => ({ ...e }));
    return { events: events.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), saved: !!d };
  }

  /* みんな：Emu 全体のカレンダー（お知らせ・ログインボーナスの日・日程のあるクエストの回）。1分は覚えておく（読み取りの枠を守る） */
  let indexMemo = null;
  router.get("/", async (_req, res) => {
    if (!db) return res.status(503).json({ error: "FIRESTORE_UNAVAILABLE" });
    try {
      if (!indexMemo || now() - indexMemo.at > 60000) {
        const site = await readSite();
        const quests = [];
        const all = await db.collection("sp_quest_events").get();
        const docs = [];
        all.forEach(doc => docs.push({ id: doc.id, ...(doc.data() || {}) }));
        for (const d of docs) {
          if (d.enabled === false || !Array.isArray(d.sessions) || !d.sessions.length) continue;
          const q = await db.collection("sp_quests").doc(d.id).get();
          if (!q.exists) continue;
          const qd = q.data() || {};
          const counts = {};
          (await commitsOf(d.id)).forEach(c => { if (c.sessionId) counts[c.sessionId] = (counts[c.sessionId] || 0) + 1; });
          quests.push({ questId: d.id, title: String(qd.title || ""), guildId: String(qd.guildId || ""), series: String(qd.series || ""),
            questNumber: Number(qd.questNumber) || 0, status: String(qd.status || ""),
            sessions: sortSessions(d.sessions).map(s => ({ ...publicSession(s), joined: counts[s.id] || 0 })) });
        }
        indexMemo = { at: now(), body: { december: challengeCalendar(), siteEvents: site.events, quests } };
      }
      res.set("Cache-Control", "public, max-age=30");
      res.json(indexMemo.body);
    } catch (e) {
      console.warn("quest-events index:", e && (e.code || e.message));
      if (indexMemo) return res.json({ ...indexMemo.body, stale: true });
      res.status(500).json({ error: "READ_FAILED" });
    }
  });

  /* 運営：お知らせの予定をまとめて置き直す */
  router.put("/site", requireOwner, async (req, res) => {
    const list = Array.isArray((req.body || {}).events) ? req.body.events : null;
    if (!list) return res.status(400).json({ error: "EVENTS_REQUIRED" });
    if (list.length > 120) return res.status(400).json({ error: "TOO_MANY_EVENTS" });
    const events = [], ids = new Set();
    for (let i = 0; i < list.length; i++) {
      const r = cleanSiteEvent(list[i], rand);
      if (r.error) return res.status(400).json({ error: r.error, index: i });
      if (ids.has(r.event.id)) r.event.id = "e_" + newId(rand).slice(2);
      ids.add(r.event.id);
      events.push(r.event);
    }
    try {
      await db.collection("sp_site_calendar").doc("main").set({ events, updatedAt: now(), updatedBy: String((req.identity && req.identity.walletAddress) || "") });
      indexMemo = null;
      res.json({ ok: true, events: (await readSite()).events });
    } catch (e) {
      console.warn("quest-events site:", e && (e.code || e.message));
      res.status(500).json({ error: "SAVE_FAILED" });
    }
  });

  /* みんな：日程（URL抜き）と、回ごとの参加予定の人数 */
  router.get("/:questId", async (req, res) => {
    if (!db) return res.status(503).json({ error: "FIRESTORE_UNAVAILABLE" });
    const questId = String(req.params.questId || "");
    if (!QID.test(questId)) return res.status(400).json({ error: "INVALID_QUEST" });
    try {
      const cfg = await readConfig(questId);
      const counts = {};
      if (cfg.sessions.length) (await commitsOf(questId)).forEach(c => { if (c.sessionId) counts[c.sessionId] = (counts[c.sessionId] || 0) + 1; });
      res.set("Cache-Control", "public, max-age=30");
      res.json({ questId, enabled: cfg.enabled, sessions: cfg.sessions.map(s => ({ ...publicSession(s), joined: counts[s.id] || 0 })),
        december: challengeCalendar() });
    } catch (e) {
      console.warn("quest-events:", e && (e.code || e.message));
      res.status(500).json({ error: "READ_FAILED" });
    }
  });

  /* 本人：自分が選んだ回（オンラインなら URL も） */
  router.get("/:questId/mine", requireFirebaseUser, async (req, res) => {
    const questId = String(req.params.questId || "");
    if (!QID.test(questId)) return res.status(400).json({ error: "INVALID_QUEST" });
    try {
      const addr = await committedAddressOf(questId, req.identity);
      if (!addr) return res.json({ taken: false, session: null });
      const commit = (await db.collection("sp_quests").doc(questId).collection("commits").doc(addr).get()).data() || {};
      const cfg = await readConfig(questId);
      const s = cfg.sessions.find(x => x.id === commit.sessionId) || null;
      res.json({ taken: true, sessionId: String(commit.sessionId || ""), session: s ? { ...publicSession(s), url: s.url } : null });
    } catch (e) {
      console.warn("quest-events mine:", e && (e.code || e.message));
      res.status(500).json({ error: "READ_FAILED" });
    }
  });

  /* 運営：URL込みの日程と、回ごとの参加者（名前・名義・認めたか） */
  router.get("/:questId/admin", requireOwner, async (req, res) => {
    const questId = String(req.params.questId || "");
    if (!QID.test(questId)) return res.status(400).json({ error: "INVALID_QUEST" });
    try {
      const [cfg, commits] = await Promise.all([readConfig(questId), commitsOf(questId)]);
      const people = commits.map(c => ({ addr: c.addr, name: String(c.name || ""), sessionId: String(c.sessionId || ""),
        approved: c.approved === true, tookAt: Number(c.tookAt) || 0 }));
      res.json({ questId, enabled: cfg.enabled, exists: cfg.exists, sessions: cfg.sessions, people, updatedAt: cfg.updatedAt,
        december: challengeCalendar() });
    } catch (e) {
      console.warn("quest-events admin:", e && (e.code || e.message));
      res.status(500).json({ error: "READ_FAILED" });
    }
  });

  /* 運営：日程をまとめて置き直す。参加者がいる回は消せない（中止にする） */
  router.put("/:questId", requireOwner, async (req, res) => {
    const questId = String(req.params.questId || "");
    if (!QID.test(questId)) return res.status(400).json({ error: "INVALID_QUEST" });
    const b = req.body || {};
    const list = Array.isArray(b.sessions) ? b.sessions : null;
    if (!list) return res.status(400).json({ error: "SESSIONS_REQUIRED" });
    if (list.length > MAX_SESSIONS) return res.status(400).json({ error: "TOO_MANY_SESSIONS" });
    const sessions = [];
    const ids = new Set();
    for (let i = 0; i < list.length; i++) {
      const r = cleanSession(list[i], rand);
      if (r.error) return res.status(400).json({ error: r.error, index: i });
      if (ids.has(r.session.id)) r.session.id = newId(rand);
      ids.add(r.session.id);
      sessions.push(r.session);
    }
    try {
      const quest = await db.collection("sp_quests").doc(questId).get();
      if (!quest.exists) return res.status(404).json({ error: "QUEST_NOT_FOUND" });
      const commits = await commitsOf(questId);
      const used = new Set(commits.map(c => c.sessionId).filter(Boolean));
      const missing = [...used].filter(id => !ids.has(id));
      if (missing.length) return res.status(409).json({ error: "SESSION_HAS_PEOPLE", sessionIds: missing });
      const row = { enabled: b.enabled !== false, sessions: sortSessions(sessions), updatedAt: now(),
        updatedBy: String((req.identity && req.identity.walletAddress) || "") };
      await ref(questId).set(row);
      indexMemo = null;
      res.json({ ok: true, questId, enabled: row.enabled, sessions: row.sessions });
    } catch (e) {
      console.warn("quest-events save:", e && (e.code || e.message));
      res.status(500).json({ error: "SAVE_FAILED" });
    }
  });

  return { router, cleanSession, publicSession };
}

module.exports = { createQuestEventsRouter, cleanSession, publicSession, challengeCalendar, cleanSiteEvent, DEFAULT_SITE_EVENTS };
