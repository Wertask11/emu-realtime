"use strict";
// Passport owns the subject. Partner servers never send an SPID or a public payload.
const express = require("express");
const crypto = require("node:crypto");
const { LINKS, subjectOk } = require("./inquiry-link");
const TYPES = {
  bridge: ["action", "assessment"],
  inquiry: ["action", "inquiry", "assessment", "completion"],
};
const CODES = {
  completion: ["program_completed"],
  action: ["participated", "tested", "retried"],
  inquiry: ["question", "observed", "revised", "reflected"],
  assessment: ["teacher_checked", "partner_responded"],
};
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const random = () => crypto.randomBytes(32).toString("base64url");
const token = (s) => typeof s === "string" && /^[A-Za-z0-9_-]{43}$/.test(s);
const check = (v, status = 400) => {
  if (!v) throw Object.assign(new Error("Rejected"), { http: status });
};
function exact(b, keys) {
  check(
    b &&
      typeof b === "object" &&
      !Array.isArray(b) &&
      Object.keys(b).length === keys.length &&
      keys.every((k) => Object.hasOwn(b, k) && typeof b[k] === "string"),
  );
}
function createEffortRouter({
  db,
  requireFirebaseUser,
  env = process.env,
  now = Date.now,
}) {
  const router = express.Router();
  // Subcollections inherit the existing recursive exclusion from generic client access.
  const col = (name) =>
    db.collection("sp_quest_certificates").doc("_effort_v1").collection(name);
  const ref = (name, id) => col(name).doc(id);
  function signer() {
    const key = env.POE_PRIVATE_KEY;
    check(key, 503);
    const sk = crypto.createPrivateKey({
      key: Buffer.from(key, "base64"),
      format: "der",
      type: "pkcs8",
    });
    check(sk.asymmetricKeyType === "ed25519", 503);
    const pk = crypto.createPublicKey(sk),
      jwk = pk.export({ format: "jwk" });
    return { sk, pk, jwk, kid: hash(jwk.x) };
  }
  // 鍵を替えたあとも、古い記録を確かめられるように、前の公開鍵を残しておく（POE_PUBLIC_KEYS：JWKの配列）
  function publicKeys() {
    const { pk, jwk, kid } = signer(),
      all = new Map([[kid, { pk, jwk }]]);
    for (const old of JSON.parse(env.POE_PUBLIC_KEYS || "[]")) {
      check(old.kty === "OKP" && old.crv === "Ed25519" && !old.d, 503);
      const clean = { crv: old.crv, x: old.x, kty: old.kty };
      if (!all.has(hash(old.x)))
        all.set(hash(old.x), {
          pk: crypto.createPublicKey({ key: clean, format: "jwk" }),
          jwk: clean,
        });
    }
    return { all, jwk, kid };
  }
  // パスポートで入る発行元は、だれの記録かが決まっているので、受取コードを使わない（コードを人に渡せてしまうため）
  const linked = (source) =>
    source === "inquiry" && env.INQUIRY_LINK_ENABLED === "1";
  function enabled(source) {
    const t = env["POE_" + source.toUpperCase() + "_TOKEN"];
    return t?.length >= 40 && env.POE_INQUIRY_TOKEN !== env.POE_BRIDGE_TOKEN;
  }
  function issuer(req) {
    const source = req.params.source;
    check(Object.hasOwn(TYPES, source), 404);
    const secret = env["POE_" + source.toUpperCase() + "_TOKEN"];
    check(
      secret &&
        secret.length >= 40 &&
        secret !==
          env[source === "bridge" ? "POE_INQUIRY_TOKEN" : "POE_BRIDGE_TOKEN"],
      503,
    );
    const auth = req.get("authorization") || "";
    check(
      crypto.timingSafeEqual(
        Buffer.from(hash(auth)),
        Buffer.from(hash("Bearer " + secret)),
      ),
      401,
    );
    return source;
  }
  const owner = (req) => {
    const id = req.identity?.account?.spid;
    check(typeof id === "string" && id.length > 0, 403);
    return id;
  };
  const route = (fn) => async (req, res) => {
    try {
      res.json({ ok: true, ...(await fn(req)) });
    } catch (e) {
      const code = e.http || 503;
      res
        .status(code)
        .json({
          ok: false,
          error:
            {
              400: "INVALID",
              401: "AUTH",
              403: "DENIED",
              404: "NOT_FOUND",
              409: "CONFLICT",
              410: "EXPIRED",
            }[code] || "UNAVAILABLE",
        });
    }
  };
  router.use(
    (req, res, next) => {
      res.set({
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex",
      });
      if (!db) return res.status(503).json({ error: "UNAVAILABLE" });
      if (
        req.method === "POST" &&
        (!req.is("application/json") ||
          Number(req.get("content-length")) > 4096)
      )
        return res.status(400).json({ error: "INVALID" });
      next();
    },
    express.json({ limit: "4kb" }),
  );
  router.get(
    "/sources",
    route(() => {
      signer();
      const on = Object.keys(TYPES).filter(enabled);
      return {
        sources: on.filter((s) => !linked(s)),
        linked: on.filter(linked),
      };
    }),
  );
  router.get(
    "/key",
    route(() => {
      const { all, kid, jwk } = publicKeys();
      return { kid, jwk, keys: [...all.values()].map((k) => k.jwk) };
    }),
  );
  router.post(
    "/grants",
    requireFirebaseUser,
    route(async (req) => {
      exact(req.body, ["source", "kind"]);
      const { source, kind } = req.body;
      check(Object.hasOwn(TYPES, source) && TYPES[source].includes(kind));
      signer();
      check(enabled(source), 503);
      check(!linked(source), 403);
      const grant = random(),
        expiresAt = now() + 600000;
      await ref("grants", hash(grant)).create({
        source,
        kind,
        spid: owner(req),
        expiresAt,
        purgeAt: new Date(expiresAt),
      });
      return { grant, expiresAt };
    }),
  );
  router.post(
    "/issuers/:source/events",
    route(async (req) => {
      const source = issuer(req);
      const bySubject = !!req.body && Object.hasOwn(req.body, "subject"),
        who = bySubject ? "subject" : "grant";
      exact(req.body, [who, "eventId", "kind", "code", "digest"]);
      const { eventId, kind, code, digest } = req.body,
        key = req.body[who];
      check(
        (bySubject ? subjectOk(key) : token(key)) &&
          /^[a-zA-Z0-9_-]{16,100}$/.test(eventId) &&
          TYPES[source].includes(kind) &&
          CODES[kind].includes(code) &&
          /^[a-f0-9]{64}$/.test(digest),
      );
      if (kind === "assessment")
        check(
          code ===
            (source === "bridge" ? "partner_responded" : "teacher_checked"),
        );
      // 個人が自分で送れるのは、行動と探究だけ。確認と完走は、確かめる人がいるときだけ
      if (bySubject)
        check(linked(source) && ["action", "inquiry"].includes(kind), 403);
      const id = hash(JSON.stringify([source, eventId])),
        g = hash(key),
        fingerprint = hash(JSON.stringify([g, kind, code, digest]));
      const record = ref("records", id),
        ticket = bySubject
          ? db.collection(LINKS).doc(key)
          : ref("grants", g),
        { sk, kid } = signer();
      return db.runTransaction(async (tx) => {
        const old = (await tx.get(record)).data();
        if (old) {
          check(
            !old.erased && old.fingerprint === fingerprint && !old.revoked,
            409,
          );
          return { id, replay: true };
        }
        const consent = (await tx.get(ticket)).data();
        if (bySubject) check(consent?.spid, 403);
        else {
          check(consent && consent.expiresAt > now(), 410);
          check(consent.source === source && consent.kind === kind, 403);
        }
        const spid = consent.spid,
          head = ref("heads", hash(spid)),
          prev = (await tx.get(head)).data()?.hash || "0".repeat(64);
        const payload = {
          version: 1,
          id,
          source,
          kind,
          code,
          receivedAt: now(),
          kid,
        };
        // Bind the public receipt to its private evidence without disclosing the evidence hash or subject.
        const salt = random(),
          commitment = hash(JSON.stringify([salt, spid, digest, prev]));
        const receipt = JSON.stringify({ ...payload, commitment });
        const signature = crypto
          .sign(null, Buffer.from(receipt), sk)
          .toString("base64url");
        tx.create(record, {
          spid,
          receipt,
          signature,
          salt,
          digest,
          prev,
          fingerprint,
          revoked: false,
          share: null,
        });
        tx.set(head, { hash: hash(receipt) });
        if (!bySubject) tx.delete(ticket);
        return { id, replay: false };
      });
    }),
  );
  function validate(row, id) {
    const p = JSON.parse(row.receipt),
      pk = publicKeys().all.get(p.kid)?.pk;
    check(
      p.id === id &&
        pk &&
        p.commitment ===
          hash(JSON.stringify([row.salt, row.spid, row.digest, row.prev])) &&
        crypto.verify(
          null,
          Buffer.from(row.receipt),
          pk,
          Buffer.from(row.signature, "base64url"),
        ),
      503,
    );
    return p;
  }
  router.get(
    "/mine",
    requireFirebaseUser,
    route(async (req) => {
      const spid = owner(req),
        records = [],
        certificates = [];
      const [external, legacy] = await Promise.all([
        col("records").where("spid", "==", spid).get(),
        db.collection("sp_quest_certificates").where("spid", "==", spid).get(),
      ]);
      external.forEach((doc) => {
        const row = doc.data();
        if (row.revoked) return;
        const p = validate(row, doc.id);
        records.push({
          id: doc.id,
          source: p.source,
          kind: p.kind,
          code: p.code,
          receivedAt: p.receivedAt,
          shared: !!row.share,
        });
      });
      legacy.forEach((doc) => {
        const v = doc.data();
        if (/^0x[0-9a-f]{64}$/.test(doc.id))
          certificates.push({
            id: doc.id,
            source: "emu",
            kind: "completion",
            title: String(v.questTitle || ""),
            round: v.round || 1,
            receivedAt: v.completedAt || null,
          });
      });
      return {
        records: records.sort((a, b) => b.receivedAt - a.receivedAt),
        certificates,
      };
    }),
  );
  async function change(req, op) {
    const { id } = req.params;
    check(/^[a-f0-9]{64}$/.test(id));
    const source = op === "revoke" ? issuer(req) : null;
    exact(req.body, []);
    const doc = ref("records", id);
    return db.runTransaction(async (tx) => {
      const row = (await tx.get(doc)).data();
      check(row && !row.erased, 404);
      if (source) check(JSON.parse(row.receipt).source === source, 404);
      else check(row.spid === owner(req), 404);
      if (row.revoked) {
        check(op === "revoke", 404);
        return {};
      }
      if (op === "share") validate(row, id);
      if (row.share) tx.delete(ref("shares", row.share));
      const key = op === "share" ? random() : null;
      if (key) tx.create(ref("shares", hash(key)), { id });
      tx.set(doc, {
        ...row,
        share: key ? hash(key) : null,
        ...(source ? { revoked: true, revokedAt: now() } : {}),
      });
      return key ? { token: key } : {};
    });
  }
  // 消す。中身と共有リンクを保存先からなくし、「消した」印だけを残す。
  // 発行元からの「消す」は、発行より先に着くことがあるので、まだない番号にも印を残す
  async function erase(req, source) {
    const { id } = req.params;
    check(/^[a-f0-9]{64}$/.test(id));
    exact(req.body, []);
    const doc = ref("records", id);
    return db.runTransaction(async (tx) => {
      const row = (await tx.get(doc)).data();
      if (row?.erased) return {};
      if (source) check(!row || JSON.parse(row.receipt).source === source, 404);
      else check(row && row.spid === owner(req), 404);
      if (row?.share) tx.delete(ref("shares", row.share));
      tx.set(doc, { erased: true, erasedAt: now() });
      return {};
    });
  }
  router.post(
    "/records/:id/erase",
    requireFirebaseUser,
    route((req) => erase(req)),
  );
  router.post(
    "/issuers/:source/:id/erase",
    route((req) => erase(req, issuer(req))),
  );
  for (const op of ["share", "stop"])
    router.post(
      "/records/:id/" + op,
      requireFirebaseUser,
      route((req) => change(req, op)),
    );
  router.post(
    "/issuers/:source/:id/revoke",
    route((req) => change(req, "revoke")),
  );
  router.post(
    "/verify",
    route(async (req) => {
      exact(req.body, ["token"]);
      check(token(req.body.token), 404);
      const key = hash(req.body.token);
      return db.runTransaction(async (tx) => {
        const link = (await tx.get(ref("shares", key))).data();
        check(link, 404);
        const row = (await tx.get(ref("records", link.id))).data();
        check(row && !row.erased && !row.revoked && row.share === key, 404);
        validate(row, link.id);
        return { receipt: row.receipt, signature: row.signature };
      });
    }),
  );
  return router;
}
module.exports = { createEffortRouter };
