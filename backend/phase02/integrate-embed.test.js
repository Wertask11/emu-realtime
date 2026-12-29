"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { createPreview } = require("../../tools/phase02/preview.cjs");
const { loadOfficialEmbed } = require("../../tools/phase02/official-embed.cjs");

const EMBED = path.join(__dirname, "..", "..", "frontend", "phase02", "embed");

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

function get(port, urlPath, headers) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: urlPath, headers }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks)
      }));
    });
    req.on("error", reject);
  });
}

test("official embed keeps Codex admission and the shipped Unity bytes", async () => {
  const build = loadOfficialEmbed();
  assert.equal(build.id, "p02-embed-20261215-1908");
  assert.equal(build.assets.size, 5);
  const credential = () => ({ passportId: "TEST", checkedAt: Date.now() - 10, expiresAt: Date.now() + 60000, status: "verified" });
  const admitted = createPreview({
    currentSession: async () => ({ uid: "synthetic", passportId: "TEST", expiresAt: Date.now() + 60000 }),
    currentPass: async () => credential(),
    currentKyc: async () => credential(),
    tutorialInfo: async () => ({ firstVisit: true, step: 1 }),
    integrationBuild: build
  });
  const denied = createPreview({
    currentSession: async () => null,
    currentPass: async () => null,
    currentKyc: async () => null,
    integrationBuild: build
  });
  const admittedPort = await listen(admitted);
  const deniedPort = await listen(denied);
  try {
    const session = await get(admittedPort, "/api/phase02/city/session");
    const view = JSON.parse(session.body.toString());
    assert.equal(view.state, "entered");
    assert.equal(view.build, "p02-embed-20261215-1908");
    assert.deepEqual(view.roles, []);
    const direct = await get(deniedPort, "/city-app/index.html");
    const shipped = fs.readFileSync(path.join(EMBED, "city-app", "index.html"));
    assert.equal(direct.status, 200);
    assert.equal(crypto.createHash("sha256").update(direct.body).digest("hex"), crypto.createHash("sha256").update(shipped).digest("hex"));
    assert.match(direct.body.toString(), /SchoolParkCity は SchoolPark の入口から開いてください/);
    const hidden = await get(deniedPort, "/city-app/Build/web_city_embed.loader.js");
    assert.equal(hidden.status, 403);
    const framed = await get(admittedPort, "/city-app/index.html", { "sec-fetch-dest": "iframe" });
    assert.equal(crypto.createHash("sha256").update(framed.body).digest("hex"), "50ad593887b5095681b1aa936f450fc3bf4b4926ddd4c8e9315e4965b80de187");
    assert.match(framed.headers["content-security-policy"], /script-src[^;]*blob:/);
    assert.doesNotMatch(framed.headers["content-security-policy"], /\*/);
    assert.equal(framed.headers["content-length"], "3450");
    const wasm = await get(admittedPort, "/city-app/Build/web_city_embed.wasm.unityweb", { "sec-fetch-dest": "iframe" });
    assert.equal(wasm.status, 200);
    assert.equal(wasm.headers["content-encoding"], "br");
    assert.equal(wasm.headers["content-type"], "application/wasm");
    assert.equal(crypto.createHash("sha256").update(wasm.body).digest("hex"), "455988c5541896fdacd0436e41422b11a01069e983e5bca79b8335a6f09f2908");
    const unknown = JSON.parse((await get(deniedPort, "/api/phase02/city/session")).body.toString());
    assert.equal(unknown.state, "expired");
    assert.notEqual(unknown.state, "revoked");
  } finally {
    admitted.close();
    denied.close();
  }
});
