"use strict";
// Passport owns the subject. Partner servers never send an SPID or a public payload.
const express = require("express");
const crypto = require("node:crypto");
const { LINKS, subjectOk } = require("./inquiry-link");
const TYPES = {
  bridge: ["action", "assessment"],
  emu: ["action", "completion"],
  inquiry: ["action", "inquiry", "assessment", "completion"],
};
const CODES = {
  completion: ["program_completed", "quest_completed"],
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
  function keys() {
    const active = signer(),
      all = new Map([[active.kid, active.jwk]]);
    for (const j of JSON.parse(env.POE_PREVIOUS_KEYS || "[]")) {
      check(j.kty === "OKP" && j.crv === "Ed25519" && token(j.x) && !j.d, 503);
      all.set(hash(j.x), { kty: j.kty, crv: j.crv, x: j.x });
    }
    return all;
  }
  function enabled(source) {
    const t = env["POE_" + source.toUpperCase() + "_TOKEN"];
    return (
      t?.length >= 40 &&
      Object.keys(TYPES).filter(
        (k) => env["POE_" + k.toUpperCase() + "_TOKEN"] === t,
      ).length === 1
    );
  }
  function permitted(source, kind, code) {
    if (!TYPES[source].includes(kind) || !CODES[kind].includes(code))
      return false;
    if (
      kind === "completion" &&
      code !== (source === "emu" ? "quest_completed" : "program_completed")
    )
      return false;
    if (
      kind === "assessment" &&
      code !== (source === "bridge" ? "partner_responded" : "teacher_checked")
    )
      return false;
    if (source === "inquiry" && code === "participated") return false;
    if (source === "bridge" && kind === "action" && code !== "participated")
      return false;
    if (env.POE_ALLOWED_CODES === undefined) return true;
    const list = JSON.parse(env.POE_ALLOWED_CODES);
    return Array.isArray(list[source]) && list[source].includes(code);
  }
  // パスポートで入る発行元は、だれの記録かが決まっている。受取コードを使わず（人に渡せてしまうため）、
  // 本人がボタンで送るので「受け取る」も要らない。保存は、本人が消すまで（expiresAt を持たない）
  const linked = (source) =>
    source === "inquiry" && env.INQUIRY_LINK_ENABLED === "1";
  // 自分で送れるのは、行動と探究だけ。確認と完走は、確かめる人がいるときだけ
  const SELF = ["action", "inquiry"];
  const alive = (row) => row.expiresAt === undefined || row.expiresAt > now();
  const available = (s) =>
    TYPES[s].filter((k) => CODES[k].some((c) => permitted(s, k, c)));
  function issuer(req) {
    const source = req.params.source;
    check(Object.hasOwn(TYPES, source), 404);
    const secret = env["POE_" + source.toUpperCase() + "_TOKEN"];
    check(enabled(source), 503);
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
      res.status(code).json({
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
      keys();
      const sources = Object.keys(TYPES).filter(
        (s) => enabled(s) && !linked(s) && available(s).length,
      );
      return {
        sources,
        linked: Object.keys(TYPES).filter(
          (s) =>
            linked(s) && enabled(s) && available(s).some((k) => SELF.includes(k)),
        ),
        types: Object.fromEntries(sources.map((s) => [s, available(s)])),
      };
    }),
  );
  router.get(
    "/key",
    route(() => {
      const { kid, jwk } = signer();
      return { kid, jwk };
    }),
  );
  router.get(
    "/keys",
    route(() => ({ keys: Array.from(keys(), ([kid, jwk]) => ({ kid, jwk })) })),
  );
  router.post(
    "/grants",
    requireFirebaseUser,
    route(async (req) => {
      exact(req.body, ["source", "kind"]);
      const { source, kind } = req.body;
      check(Object.hasOwn(TYPES, source) && available(source).includes(kind));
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
      const bySubject = !!req.body && Object.hasOwn(req.body, "subject");
      exact(
        req.body,
        bySubject
          ? ["subject", "eventId", "kind", "code", "digest"]
          : ["grant", "eventId", "kind", "code", "digest", "retainUntil"],
      );
      const { eventId, kind, code, digest } = req.body,
        key = bySubject ? req.body.subject : req.body.grant,
        retainUntil = bySubject ? undefined : Number(req.body.retainUntil);
      check(
        (bySubject ? subjectOk(key) : token(key)) &&
          /^[\w-]{16,100}$/.test(eventId) &&
          /^[a-f0-9]{64}$/.test(digest),
      );
      if (bySubject) check(linked(source) && SELF.includes(kind), 403);
      else
        check(
          /^\d{1,13}$/.test(req.body.retainUntil) &&
            retainUntil > now() &&
            retainUntil <= now() + 730 * 86400000,
        );
      check(permitted(source, kind, code));
      const id = hash(JSON.stringify([source, eventId])),
        g = hash(key),
        fingerprint = hash(
          JSON.stringify([g, kind, code, digest, retainUntil]),
        );
      const record = ref("records", id),
        ticket = bySubject ? db.collection(LINKS).doc(key) : ref("grants", g),
        { sk, kid } = signer();
      return db.runTransaction(async (tx) => {
        const old = (await tx.get(record)).data();
        check(
          !(await tx.get(ref("revocations", source + "." + id))).exists,
          409,
        );
        if (old) {
          check(old.fingerprint === fingerprint && !old.revoked, 409);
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
          version: 2,
          ...(bySubject ? {} : { retainUntil }),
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
          pending: !bySubject,
          ...(bySubject
            ? {}
            : { expiresAt: Math.min(retainUntil, now() + 86400000) }),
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
      jwk = keys().get(p.kid);
    check(jwk, 503);
    const pk = crypto.createPublicKey({ key: jwk, format: "jwk" });
    check(
      p.id === id &&
        p.version === 2 &&
        (p.retainUntil === undefined
          ? row.expiresAt === undefined
          : row.expiresAt <= p.retainUntil) &&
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
        if (row.revoked || !alive(row)) return;
        const p = validate(row, doc.id);
        records.push({
          id: doc.id,
          source: p.source,
          kind: p.kind,
          code: p.code,
          receivedAt: p.receivedAt,
          pending: row.pending,
          retainUntil: p.retainUntil || null,
          shared: !!row.share && row.shareUntil > now(),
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
  async function erase(tx, doc, row) {
    const head = ref("heads", hash(row.spid));
    const last = (await tx.get(head)).data();
    if (last?.hash === hash(row.receipt)) tx.delete(head);
    if (row.share) tx.delete(ref("shares", row.share));
    tx.delete(doc);
  }
  async function change(req, op) {
    const { id } = req.params;
    check(/^[a-f0-9]{64}$/.test(id));
    const source = ["revoke", "erase"].includes(op) ? issuer(req) : null;
    exact(req.body, []);
    const doc = ref("records", id);
    return db.runTransaction(async (tx) => {
      const row = (await tx.get(doc)).data();
      // 「消す」が、発行より先に着くことがある。まだない番号にも消した印を残し、あとから入らないようにする。
      // 印は発行元ごとに分ける（ほかの発行元の番号を止められないように）。
      // 受取コードで出した分の印は、記録の期限（最長730日）で消える。subject で出した分は残る
      const mark = (from, until) =>
        tx.set(ref("revocations", from + "." + id), {
          erasedAt: now(),
          ...(until ? { expiresAt: until } : {}),
        });
      if (!row && source) {
        mark(source, linked(source) ? 0 : now() + 730 * 86400000);
        return {};
      }
      check(row, 404);
      if (source) check(JSON.parse(row.receipt).source === source, 404);
      else check(row.spid === owner(req), 404);
      if (source || op === "delete") {
        const { source: from, retainUntil } = JSON.parse(row.receipt);
        await erase(tx, doc, row);
        mark(from, retainUntil);
        return {};
      }
      check(alive(row), 410);
      if (op === "accept") {
        const p = validate(row, id);
        if (row.pending)
          tx.set(doc, {
            ...row,
            pending: false,
            acceptedAt: now(),
            expiresAt: p.retainUntil,
          });
        return {};
      }
      check(!row.pending, 403);
      if (op === "share") validate(row, id);
      if (row.share) tx.delete(ref("shares", row.share));
      const key = op === "share" ? random() : null;
      const shareUntil = key
        ? Math.min(now() + 30 * 86400000, row.expiresAt ?? Infinity)
        : 0;
      if (key)
        tx.create(ref("shares", hash(key)), { id, expiresAt: shareUntil });
      tx.set(doc, { ...row, share: key ? hash(key) : null, shareUntil });
      return key ? { token: key, shareUntil } : {};
    });
  }
  for (const op of ["share", "stop", "accept", "delete"])
    router.post(
      "/records/:id/" + op,
      requireFirebaseUser,
      route((req) => change(req, op)),
    );
  for (const op of ["revoke", "erase"])
    router.post(
      "/issuers/:source/:id/" + op,
      route((req) => change(req, op)),
    );
  // Run bounded cleanup after startup and periodically, checking expiry again inside the transaction.
  router.sweep = async () => {
    if (!db) return;
    for (const name of ["records", "shares", "grants", "revocations"]) {
      const rows = await col(name)
        .where("expiresAt", "<=", now())
        .limit(100)
        .get();
      for (const item of rows.docs) {
        const doc = ref(name, item.id);
        await db.runTransaction(async (tx) => {
          const row = (await tx.get(doc)).data();
          if (!row || row.expiresAt > now()) return;
          if (name === "records") await erase(tx, doc, row);
          else tx.delete(doc);
        });
      }
    }
  };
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
        check(
          row &&
            !row.pending &&
            alive(row) &&
            row.shareUntil > now() &&
            row.share === key,
          404,
        );
        validate(row, link.id);
        return { receipt: row.receipt, signature: row.signature };
      });
    }),
  );
  return router;
}
module.exports = { createEffortRouter };
