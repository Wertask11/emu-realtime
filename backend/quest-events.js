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
function challengeCalendar() {
  return {
    name: "挑戦納めカレンダー", month: december.MONTH, normalEmuer: december.NORMAL,
    special: Object.keys(december.SPECIAL).sort().map((date) => ({
      date, name: december.SPECIAL[date].name, emuer: december.SPECIAL[date].emuer, jpyc: JPYC_DAYS[date] || 0 }))
  };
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
      res.json({ ok: true, questId, enabled: row.enabled, sessions: row.sessions });
    } catch (e) {
      console.warn("quest-events save:", e && (e.code || e.message));
      res.status(500).json({ error: "SAVE_FAILED" });
    }
  });

  return { router, cleanSession, publicSession };
}

module.exports = { createQuestEventsRouter, cleanSession, publicSession, challengeCalendar };
