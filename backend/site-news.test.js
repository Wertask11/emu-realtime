"use strict";
/* お知らせ管理（site-news.js）。オーナーだけが書けて、下書き・予約・非公開は外に出ないこと。本文から HTML やスクリプトが入らないこと。 */
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const { makeFirestore } = require("./fake-firestore");
const { createSiteNews, bodyHtml, youtubeId } = require("./site-news");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const OWN = "https://storage.googleapis.com/test-bucket/site-news/";
async function setup() {
  const db = makeFirestore(), files = new Map(); let t = Date.parse("2027-01-03T03:00:00Z"), n = 0;
  const bucket = () => ({ name: "test-bucket", file: k => ({ save: async (b, o) => files.set(k, { b, o }), makePublic: async () => { files.get(k).open = true; }, delete: async () => { if (!files.delete(k)) throw new Error("none"); } }) });
  const requireOwner = (req, res, next) => req.headers["x-test-owner"] === "1" ? (req.identity = { uid: "owner" }, next()) : res.status(403).json({ error: "OWNER_ONLY" });
  const news = createSiteNews({ db, requireOwner, bucket, now: () => t, random: () => "r" + (++n) });
  const app = express(); app.use(express.json({ limit: "10mb" }));
  app.use("/api/site-news/admin", news.admin); app.get("/api/site-news", news.feed); app.get("/site-news/:id", news.page);
  const server = http.createServer(app); await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, owner = true) => {
    const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(owner ? { "x-test-owner": "1" } : {}) }, body: method === "GET" ? undefined : JSON.stringify(body || {}) });
    const raw = await r.text(); let json = null; try { json = JSON.parse(raw); } catch {}
    return { status: r.status, body: json, raw, headers: r.headers };
  };
  const ids = async () => (await call("GET", "/api/site-news", null, false)).body.rows.map(r => r.id);
  return { db, files, call, ids, go: ms => { t += ms; }, close: () => server.close() };
}
const A = "/api/site-news/admin";
const good = { title: "新しいお知らせ", body: "本文です", category: "update", services: ["emufors"], targets: ["home"], status: "public" };
const run = (name, fn) => test(name, async () => { const t = await setup(); try { await fn(t); } finally { t.close(); } });

run("書く・直す・消す・画像・下見は、オーナーだけ", async t => {
  for (const [m, p] of [["GET", A], ["POST", A], ["POST", A + "/phase"], ["POST", A + "/phase/delete"], ["POST", A + "/media"], ["POST", A + "/preview"]])
    assert.equal((await t.call(m, p, good, false)).status, 403, m + p);
  assert.deepEqual(await t.ids(), ["phase", "activity"], "前からの2件は、そのまま出ている");
});

run("公開すると一覧と記事ページに出て、下書き・非公開・予約前は出ない", async t => {
  const r = await t.call("POST", A, good); assert.equal(r.status, 200);
  const id = r.body.row.id; assert.equal(r.body.url, "https://school-park-homepage.vercel.app/news/" + id);
  assert.deepEqual(await t.ids(), [id, "phase", "activity"], "新しい順");
  const page = await t.call("GET", "/site-news/" + id, null, false);
  assert.equal(page.status, 200); assert.match(page.raw, /<h1>新しいお知らせ<\/h1>/); assert.match(page.raw, /2027年1月3日/); assert.match(page.raw, /og:title" content="新しいお知らせ"/);
  assert.match(page.headers.get("cdn-cache-control"), /stale-while-revalidate/);
  const draft = (await t.call("POST", A, { ...good, title: "下書き", status: "draft" })).body.row, later = (await t.call("POST", A, { ...good, title: "予約", publishAt: "2027-01-03T04:00:00Z" })).body.row;
  assert.equal(later.state, "scheduled");
  for (const x of [draft, later]) { assert.ok(!(await t.ids()).includes(x.id)); const p = await t.call("GET", "/site-news/" + x.id, null, false); assert.equal(p.status, 404); assert.ok(!p.raw.includes(x.title)); assert.match(p.headers.get("cdn-cache-control"), /max-age=60/, "下げた記事の控えも、404 に入れ替わる"); }
  t.go(61 * 60 * 1000); assert.equal((await t.ids())[0], later.id, "時刻が来たら出る");
  const hid = await t.call("POST", A + "/" + id, { ...good, status: "hidden", baseUpdatedAt: r.body.row.updatedAt }); assert.equal(hid.status, 200);
  assert.ok(!(await t.ids()).includes(id)); assert.equal((await t.call("GET", "/site-news/" + id, null, false)).status, 404);
});

run("固定は先頭。ほかの画面で直されていたら上書きしない。前からの記事も直せて消せる", async t => {
  await t.call("POST", A, good);
  const row = (await t.call("GET", A)).body.rows.find(x => x.id === "activity");
  const fix = await t.call("POST", A + "/activity", { ...row, title: "直した", pinned: true, baseUpdatedAt: row.updatedAt }); assert.equal(fix.status, 200);
  const feed = (await t.call("GET", "/api/site-news", null, false)).body.rows; assert.equal(feed[0].id, "activity"); assert.equal(feed[0].title, "直した"); assert.equal(feed[0].date, "", "日付を出さない印は残る");
  assert.equal(feed[0].updatedBy, undefined);
  assert.equal((await t.call("POST", A + "/activity", { ...row, baseUpdatedAt: "" })).status, 409);
  assert.equal((await t.call("POST", A + "/phase/delete")).status, 200); assert.ok(!(await t.ids()).includes("phase"));
  assert.equal((await t.call("POST", A + "/nope", good)).status, 404);
});

run("足りないもの・危ないアドレスは断る", async t => {
  const bad = async (x, code) => { const r = await t.call("POST", A, { ...good, ...x }); assert.equal(r.status, 400, code); assert.equal(r.body.error, code); assert.ok(r.body.message); };
  await bad({ title: " " }, "TITLE_REQUIRED"); await bad({ body: "" }, "BODY_REQUIRED"); await bad({ targets: [] }, "TARGET_REQUIRED"); await bad({ targets: ["city"] }, "TARGET_REQUIRED");
  await bad({ links: [{ label: "x", url: "javascript:alert(1)" }] }, "BAD_LINK"); await bad({ links: [{ url: "http://example.com" }] }, "BAD_LINK");
  await bad({ media: [{ type: "image", url: "https://example.com/a.png" }] }, "BAD_MEDIA"); await bad({ media: [{ type: "image", url: OWN + "../posts/a.png" }] }, "BAD_MEDIA"); await bad({ publishAt: "あした" }, "BAD_DATE");
});

run("本文の HTML は文字のまま。見出し・箇条書き・URL だけ形になる", async t => {
  const r = await t.call("POST", A, { ...good, title: '<img src=x onerror=alert(1)>"', body: "■ 変わったこと\n・速くなった\n・<script>alert(1)</script>\n\nくわしくは https://example.com/a?b=1&c=2 です。\n\"><svg onload=alert(1)>" });
  const { raw } = await t.call("GET", "/site-news/" + r.body.row.id, null, false);
  assert.ok(!/<script>alert|<svg|<img src=x/.test(raw)); assert.match(raw, /<h2>変わったこと<\/h2>\n<ul><li>速くなった<\/li>/); assert.match(raw, /<a href="https:\/\/example.com\/a\?b=1&amp;c=2" rel="noopener">/);
  assert.equal(bodyHtml("a\nb\n\nc"), "<p>a<br>b</p>\n<p>c</p>");
});

run("画像は中身を確かめて置き、記事を消すと画像も消える（ほかの記事で使っていれば残す）", async t => {
  const up = await t.call("POST", A + "/media", { base64: PNG.toString("base64"), mimeType: "image/png" }); assert.equal(up.status, 200); assert.ok(up.body.url.startsWith(OWN)); assert.equal(up.body.type, "image");
  assert.equal((await t.call("POST", A + "/media", { base64: Buffer.from("<svg>").toString("base64"), mimeType: "image/png" })).status, 400);
  assert.equal((await t.call("POST", A + "/media", { base64: PNG.toString("base64"), mimeType: "image/svg+xml" })).status, 400);
  const media = [{ type: "image", url: up.body.url, alt: "会場" }, { url: "https://youtu.be/abcdefghijk?t=3" }], one = (await t.call("POST", A, { ...good, media })).body.row, two = (await t.call("POST", A, { ...good, media })).body.row;
  const { raw } = await t.call("GET", "/site-news/" + one.id, null, false); assert.match(raw, /alt="会場"/); assert.match(raw, /youtube-nocookie\.com\/embed\/abcdefghijk/); assert.ok(raw.includes(`og:image" content="${up.body.url}"`));
  await t.call("POST", `${A}/${one.id}/delete`); assert.equal(t.files.size, 1); await t.call("POST", `${A}/${two.id}/delete`); assert.equal(t.files.size, 0);
  assert.equal(youtubeId("https://evil.example/watch?v=abcdefghijk"), "");
});

run("下見は保存しない", async t => {
  const r = await t.call("POST", A + "/preview", { title: "", body: "まだ途中" }); assert.equal(r.status, 200); assert.match(r.body.html, /まだ途中/); assert.match(r.body.html, /noindex/);
  assert.equal((await t.call("GET", A)).body.rows.length, 2);
});
