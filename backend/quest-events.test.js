"use strict";
/* 日程から参加するクエスト（11/30 オーナー：CONNECT #004 カフェ会・勉強会） */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { makeFirestore } = require("./fake-firestore");
const { createQuestEventsRouter, cleanSession, challengeCalendar } = require("./quest-events");

const ME = "0x" + "a".repeat(40);
async function setup() {
  const db = makeFirestore();
  await db.collection("sp_quests").doc("q4").set({ series: "general", questNumber: 4, guildId: "connect" });
  await db.collection("sp_identities").doc("SP-ME").set({ addresses: [ME] });
  const requireFirebaseUser = (req, res, next) => {
    const who = req.headers["x-test-user"];
    if (!who) return res.status(401).json({ error: "AUTH_REQUIRED" });
    req.identity = { walletAddress: "0x" + "c".repeat(40), account: { spid: who } };
    next();
  };
  const requireOwner = (req, res, next) => req.headers["x-test-owner"] === "1"
    ? ((req.identity = { walletAddress: "0xowner" }), next()) : res.status(403).json({ error: "OWNER_ONLY" });
  const app = express();
  app.use(express.json());
  app.use("/ev", createQuestEventsRouter({ db, requireOwner, requireFirebaseUser, now: () => 1000 }).router);
  const server = app.listen(0, "127.0.0.1");
  await new Promise(r => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}/ev`;
  const call = async (path, { method = "GET", body, headers = {} } = {}) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  return { db, server, call };
}
const REAL = { date: "2026-12-07", start: "14:00", end: "16:00", title: "カフェ会", what: "近況と、やってみたいこと", mode: "real", place: "〇〇カフェ（駅前）", mapUrl: "https://maps.example.com/x" };
const ONLINE = { date: "2026-12-14", start: "20:00", end: "21:00", title: "勉強会", mode: "online", url: "https://meet.example.com/abc" };

test("1回分の形を確かめる：日付・時間・リアルは会場が要る・URLは https だけ", () => {
  assert.equal(cleanSession({ ...REAL, date: "12/7" }).error, "BAD_DATE");
  assert.equal(cleanSession({ ...REAL, start: "25:00" }).error, "BAD_START");
  assert.equal(cleanSession({ ...REAL, end: "13:00" }).error, "BAD_END");
  assert.equal(cleanSession({ ...REAL, place: "" }).error, "PLACE_REQUIRED");
  assert.equal(cleanSession({ ...ONLINE, url: "http://meet.example.com" }).error, "BAD_URL");
  assert.equal(cleanSession({ ...ONLINE, url: "javascript:alert(1)" }).error, "BAD_URL");
  const ok = cleanSession(ONLINE).session;
  assert.match(ok.id, /^s_[a-z0-9]{10}$/);
  assert.equal(ok.place, "");
});

test("日程を出せるのは運営だけ。みんなには URL を見せず、選んだ本人と運営にだけ見せる", async () => {
  const { db, server, call } = await setup();
  try {
    assert.equal((await call("/q4", { method: "PUT", body: { sessions: [REAL] } })).status, 403);
    const put = await call("/q4", { method: "PUT", headers: { "x-test-owner": "1" }, body: { sessions: [ONLINE, REAL] } });
    assert.equal(put.status, 200);
    assert.deepEqual(put.body.sessions.map(s => s.date), ["2026-12-07", "2026-12-14"], "日付の順に並べる");
    const online = put.body.sessions[1];
    /* 本人が受けて、オンラインの回を選んだ */
    await db.collection("sp_quests").doc("q4").collection("commits").doc(ME).set({ name: "天輝", tookAt: 1, sessionId: online.id });
    const pub = await call("/q4");
    assert.equal(pub.status, 200);
    assert.ok(!JSON.stringify(pub.body).includes("meet.example.com"), "みんなには URL を出さない");
    assert.equal(pub.body.sessions[1].hasUrl, true);
    assert.equal(pub.body.sessions[1].joined, 1);
    assert.ok(!JSON.stringify(pub.body).includes("天輝"), "名前も出さない");
    const mine = await call("/q4/mine", { headers: { "x-test-user": "SP-ME" } });
    assert.equal(mine.body.session.url, "https://meet.example.com/abc");
    const stranger = await call("/q4/mine", { headers: { "x-test-user": "SP-NOBODY" } });
    assert.deepEqual(stranger.body, { taken: false, session: null });
    const admin = await call("/q4/admin", { headers: { "x-test-owner": "1" } });
    assert.equal(admin.body.people[0].name, "天輝");
    assert.equal(admin.body.sessions[1].url, "https://meet.example.com/abc");
    assert.equal((await call("/q4/admin")).status, 403);
    /* 参加者がいる回は消せない（中止にはできる） */
    const del = await call("/q4", { method: "PUT", headers: { "x-test-owner": "1" }, body: { sessions: [put.body.sessions[0]] } });
    assert.equal(del.status, 409);
    assert.equal(del.body.error, "SESSION_HAS_PEOPLE");
    const cancel = await call("/q4", { method: "PUT", headers: { "x-test-owner": "1" }, body: { sessions: put.body.sessions.map(s => s.id === online.id ? { ...s, canceled: true } : s) } });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.body.sessions.find(s => s.id === online.id).canceled, true);
    assert.equal(cancel.body.sessions.find(s => s.id === online.id).id, online.id, "番号は変えない（選んだ人の印がずれない）");
  } finally { server.close(); }
});

test("日程が無いクエストは enabled:false・空。無いクエストには置けない", async () => {
  const { server, call } = await setup();
  try {
    const empty = (await call("/q9")).body;
    assert.deepEqual({ ...empty, december: undefined }, { questId: "q9", enabled: false, sessions: [], december: undefined });
    assert.equal((await call("/q9", { method: "PUT", headers: { "x-test-owner": "1" }, body: { sessions: [REAL] } })).status, 404);
    assert.equal((await call("/bad$id")).status, 400);
  } finally { server.close(); }
});


test("12月の挑戦納めカレンダー（ログインボーナスの特別な日）も返す。額はログインボーナスの決まりそのまま", () => {
  const c = challengeCalendar();
  assert.equal(c.month, "2026-12");
  assert.equal(c.normalEmuer, 20);
  assert.deepEqual(c.special.map(d => [d.date, d.name, d.emuer, d.jpyc]), [
    ["2026-12-05", "週末のクエストDay", 60, 10], ["2026-12-15", "知識シェアDay", 60, 10],
    ["2026-12-22", "冬至｜願いの泉の夜", 60, 0], ["2026-12-25", "クリスマス", 100, 30], ["2026-12-31", "挑戦納め", 200, 50]]);
  assert.deepEqual(c.special.map(d => d.short), ["週末クエスト", "知識シェア", "冬至の夜", "クリスマス", "挑戦納め"], "マスの短い名前は告知画像と同じ");
});

test("Emu 全体のカレンダー：お知らせ（保存前は12月の予定）・ログインボーナスの日・日程のあるクエスト（PLAY も CONNECT も）。お知らせは運営だけが直せる", async () => {
  const { db, server, call } = await setup();
  try {
    await db.collection("sp_quests").doc("q3").set({ series: "general", questNumber: 3, guildId: "play", title: "自分の町で、ゴミを拾う" });
    let idx = (await call("/")).body;
    assert.deepEqual(idx.quests, [], "日程がまだ無い");
    assert.ok(idx.siteEvents.some(e => e.date === "2026-12-01" && /メンテナンス/.test(e.title)), "12/1 のメンテナンス");
    assert.ok(idx.siteEvents.some(e => e.date === "2026-12-31" && /Xの抽選の締切/.test(e.title)), "Xの抽選の締切");
    assert.equal(idx.december.special.length, 5);
    assert.ok(!JSON.stringify(idx).includes("稼げ") && !JSON.stringify(idx).includes("儲か"));
    /* PLAY のクエストにも日程を出せる */
    const put = await call("/q3", { method: "PUT", headers: { "x-test-owner": "1" }, body: { sessions: [{ ...REAL, title: "ゴミ拾い", place: "〇〇公園" }] } });
    assert.equal(put.status, 200);
    await db.collection("sp_quests").doc("q3").collection("commits").doc(ME).set({ name: "天輝", sessionId: put.body.sessions[0].id });
    idx = (await call("/")).body;
    assert.equal(idx.quests.length, 1);
    assert.equal(idx.quests[0].guildId, "play");
    assert.equal(idx.quests[0].title, "自分の町で、ゴミを拾う");
    assert.equal(idx.quests[0].sessions[0].joined, 1);
    assert.ok(!JSON.stringify(idx).includes("天輝"), "名前は出さない");
    /* お知らせを直す */
    assert.equal((await call("/site", { method: "PUT", body: { events: [] } })).status, 403);
    assert.equal((await call("/site", { method: "PUT", headers: { "x-test-owner": "1" }, body: { events: [{ date: "2026-12-20", title: "" }] } })).body.error, "TITLE_REQUIRED");
    const site = await call("/site", { method: "PUT", headers: { "x-test-owner": "1" }, body: { events: [{ date: "2026-12-20", time: "19:00〜", kind: "event", title: "年末の大掃除クエストDay", detail: "みんなで片付け" }] } });
    assert.equal(site.status, 200);
    assert.match(site.body.events[0].id, /^e_[a-z0-9]+$/);
    idx = (await call("/")).body;
    assert.deepEqual(idx.siteEvents.map(e => e.title), ["年末の大掃除クエストDay"], "保存したら、それを出す");
  } finally { server.close(); }
});
