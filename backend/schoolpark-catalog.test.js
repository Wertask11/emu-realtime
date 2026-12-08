"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const { createSchoolParkCatalogRouter, buildCatalog, loadSources } = require("./schoolpark-catalog");

function serve(router) {
  const app = express();
  app.use("/api/schoolpark", router);
  return new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
}
async function get(server, p) {
  const { port } = server.address();
  return new Promise((resolve, reject) => {
    http.get({ port, path: p }, (res) => {
      let d = ""; res.on("data", (c) => (d += c));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(d), cache: res.headers["cache-control"] }));
    }).on("error", reject);
  });
}

test("カタログは画面と同じ正本から作る（20サービス・3ギルド・INTERNAL）", () => {
  const c = buildCatalog(loadSources());
  assert.equal(c.stage, "INTERNAL");
  assert.equal(c.businesses.reduce((n, b) => n + b.services.length, 0), 20);
  assert.deepEqual(c.guilds.next.map((g) => g.id), ["school", "park", "society"]);
  assert.equal(c.guilds.legacyToNext.connect, "park");
  assert.equal(c.guilds.threeGuildsApproved, false);
  assert.equal(c.passport.length, 10);
  assert.equal(c.aiAgents.length, 10);
});

test("価格・個人の記録は返さない", () => {
  const text = JSON.stringify(buildCatalog(loadSources()));
  assert.ok(!/円|price|uid|addr|email/i.test(text));
});

test("GET /api/schoolpark/catalog", async () => {
  const s = await serve(createSchoolParkCatalogRouter());
  try {
    const r = await get(s, "/api/schoolpark/catalog");
    assert.equal(r.status, 200);
    assert.equal(r.body.businesses.length, 3);
    assert.match(r.cache, /max-age=300/);
  } finally { s.close(); }
});

test("正本が読めない配置では 503（推測で作らない）", async () => {
  const s = await serve(createSchoolParkCatalogRouter({ root: "/nonexistent" }));
  try {
    const r = await get(s, "/api/schoolpark/catalog");
    assert.equal(r.status, 503);
    assert.equal(r.body.error, "CATALOG_UNAVAILABLE");
  } finally { s.close(); }
});
