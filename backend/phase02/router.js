"use strict";

const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { decideAdmission, fixturesEnabled, fixtureInput } = require("./admission");
const { createTutorialStore } = require("./tutorial-store");
const { createAssetGate } = require("./assets");
const { createPayLedger, createMigrationDesk, createPassReturnDesk } = require("./economy-gates");

const BUILD_ID = "p02-embed-20261215-1908";

function createPhase02Router(options) {
  const env = options.env || process.env;
  const assets = createAssetGate({ root: options.embedRoot });
  if (assets.buildId !== (options.buildId || BUILD_ID)) {
    throw new Error("embed build id mismatch");
  }
  const tutorials = options.tutorials || createTutorialStore();
  const pay = createPayLedger();
  const migration = createMigrationDesk();
  const passReturn = createPassReturnDesk();
  const router = express.Router();
  const page = fs.readFileSync(path.join(__dirname, "city.html"), "utf8");
  const outside = fs.readFileSync(path.join(__dirname, "outside.html"), "utf8");
  const intro = fs.readFileSync(path.join(__dirname, "intro.html"), "utf8");

  function secure(req) {
    return req.secure || req.headers["x-forwarded-proto"] === "https";
  }

  async function identityOf(req) {
    if (fixturesEnabled(env)) {
      const name = String(req.headers["x-phase02-fixture"] || "");
      if (name === "anonymous") return null;
      const fixture = fixtureInput(name);
      if (fixture) return { uid: "fixture:" + name, fixture };
    }
    if (typeof options.resolveIdentity !== "function") return null;
    return options.resolveIdentity(req);
  }

  async function admissionFor(identity) {
    if (!identity) return decideAdmission({ authenticated: false }, env);
    if (identity.unavailable) return { state: "error", roles: [] };
    const facts = identity.fixture || await (options.lookupEligibility
      ? options.lookupEligibility(identity)
      : { pass: "unknown", kyc: "unknown" });
    const progress = tutorials.view(identity.uid);
    return decideAdmission({
      authenticated: true,
      sessionValid: facts.sessionValid !== false,
      pass: facts.pass,
      kyc: facts.kyc,
      uid: identity.uid,
      expiresInSec: facts.expiresInSec,
      firstVisit: progress.firstVisit,
      tutorialStep: progress.tutorialStep
    }, env);
  }

  router.get("/city", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "same-origin");
    res.type("html").send(page);
  });

  router.get("/phase02", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.type("html").send(intro);
  });

  router.get("/phase02/outside", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.type("html").send(outside);
  });

  router.get("/phase02/bridge-protocol.js", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.type("application/javascript");
    res.sendFile(path.join(__dirname, "protocol.js"));
  });

  router.get("/api/phase02/city/session", async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const identity = await identityOf(req);
      const view = await admissionFor(identity);
      if (view.state === "entered" && identity) {
        res.set("Set-Cookie", assets.issue(identity.uid, view.expiresInSec, secure(req)).cookie);
      } else {
        res.set("Set-Cookie", assets.clearCookie(secure(req)));
      }
      const body = { ok: true, state: view.state, roles: view.roles };
      if (view.state === "entered") {
        body.expiresInSec = view.expiresInSec;
        body.firstVisit = view.firstVisit;
        if (view.tutorialStep != null) body.tutorialStep = view.tutorialStep;
      }
      res.json(body);
    } catch (_error) {
      res.set("Set-Cookie", assets.clearCookie(secure(req)));
      res.status(503).json({ ok: false, state: "error", roles: [] });
    }
  });

  router.post("/api/phase02/city/tutorial", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const identity = await identityOf(req);
    if (!identity || identity.unavailable) return res.status(401).json({ ok: false, saved: false });
    const action = req.body && req.body.action;
    const step = req.body && req.body.step;
    const requestId = req.body && req.body.requestId;
    if (!["progress", "skip", "finish"].includes(action) || !Number.isInteger(step) || step < 1 || step > 14) {
      return res.status(400).json({ ok: false, saved: false });
    }
    if (typeof requestId !== "string" || requestId.length < 8 || requestId.length > 80) {
      return res.status(400).json({ ok: false, saved: false });
    }
    const result = tutorials.apply(identity.uid, { action, step, requestId });
    res.json({ ok: true, saved: result.saved });
  });

  async function requirePerson(req, res) {
    const identity = await identityOf(req);
    if (!identity || identity.unavailable || (identity.fixture && identity.fixture.sessionValid === false)) {
      res.status(401).json({ ok: false });
      return null;
    }
    return identity;
  }

  router.post("/api/phase02/pay/orders", async (req, res) => {
    if (!(await requirePerson(req, res))) return;
    const order = req.body || {};
    if (order.execute === true) return res.status(403).json({ ok: false, code: "NOT_APPROVED" });
    try {
      res.json({ ok: true, order: pay.begin(order), executes: false });
    } catch (_error) {
      res.status(400).json({ ok: false, code: "ORDER_INVALID" });
    }
  });

  router.post("/api/phase02/pay/orders/:id/confirm", async (req, res) => {
    if (!(await requirePerson(req, res))) return;
    if ((req.body || {}).execute === true) return res.status(403).json({ ok: false, code: "NOT_APPROVED" });
    const result = pay.confirm(req.params.id, String((req.body || {}).proof || ""));
    res.status(result.ok ? 200 : 409).json(result);
  });

  router.post("/api/phase02/migration/applications", async (req, res) => {
    if (!(await requirePerson(req, res))) return;
    const id = String((req.body || {}).id || "");
    if (!id) return res.status(400).json({ ok: false });
    res.json(migration.request(id, req.body));
  });

  router.post("/api/phase02/migration/applications/:id/execute", async (req, res) => {
    if (!(await requirePerson(req, res))) return;
    res.status(403).json(migration.execute());
  });

  router.post("/api/phase02/pass-return", async (req, res) => {
    if (!(await requirePerson(req, res))) return;
    const id = String((req.body || {}).id || "");
    if (!id) return res.status(400).json({ ok: false });
    res.json(passReturn.submit(id));
  });

  router.post("/api/phase02/pass-return/:id/settle", async (req, res) => {
    if (!(await requirePerson(req, res))) return;
    res.status(403).json(passReturn.settle());
  });

  router.get("/city-app/index.html", (req, res) => {
    assets.send(req, res);
  });

  router.get("/city-app/Build/:name", (req, res) => {
    if (!assets.send(req, res)) res.status(404).type("text/plain").send("見つかりません");
  });

  return { router, assets, tutorials, pay, migration, passReturn };
}

function previewRequestId() {
  return crypto.randomUUID();
}

module.exports = { createPhase02Router, BUILD_ID, previewRequestId };
