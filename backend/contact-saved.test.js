"use strict";
/* お問い合わせ（/api/contact）: どこかに残せたときだけ「受け付けた」と答える（2026-12-28 第1回監査 A1-008）。
   server.js の受け口そのものを取り出して動かす。外へはつながない */
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const from = src.indexOf("const CONTACT_EXTRA_LABELS"), to = src.indexOf("\n});", src.indexOf('app.post("/api/contact",')) + 4;
async function send({ store = "ok", notion = "none" }) {
  let handler, rows = 0;
  const db = store === "none" ? null : { collection: () => ({ add: async () => { if (store === "fail") throw Error("x"); rows++; } }) };
  const fetch = async () => { if (notion === "down") throw Error("x"); return { ok: notion === "ok", json: async () => ({}) }; };
  vm.runInNewContext(src.slice(from, to), { app: { post: (_p, _l, h) => { handler = h; } }, publicFormRateLimit: null, db, fetch, AbortSignal, String, Object, Date, console: { log() {}, error() {} }, process: { env: notion === "none" ? {} : { NOTION_TOKEN: "x" } } });
  const out = { status: 200 }, res = { status(s) { out.status = s; return res; }, json(b) { out.body = b; return res; } };
  await handler({ body: { email: "a@example.invalid", message: "試験", type: "nft" } }, res); return { ...out, rows };
}
test("保存先が無い・どちらも失敗なら、成功と答えない", async () => {
  assert.ok(from > 0 && to > from);
  for (const c of [{ store: "none" }, { store: "none", notion: "bad" }, { store: "fail" }, { store: "fail", notion: "down" }]) { const r = await send(c); assert.equal(r.status, 503, JSON.stringify(c)); assert.ok(!r.body.success); assert.match(r.body.error, /もう一度/); }
});
test("どちらか1つに残せたら成功。残せたのに「失敗」と答えて二重に送らせない", async () => {
  for (const c of [{ store: "ok" }, { store: "ok", notion: "down" }, { store: "ok", notion: "bad" }, { store: "none", notion: "ok" }, { store: "fail", notion: "ok" }]) { const r = await send(c); assert.equal(r.status, 200, JSON.stringify(c)); assert.equal(r.body.success, true); }
  assert.equal((await send({ store: "ok" })).rows, 1);
});
