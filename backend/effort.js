"use strict";
// Passport owns the subject. Partner servers never send an SPID or a public payload.
const express = require("express");
const crypto = require("node:crypto");
const { LINKS, subjectOk } = require("./inquiry-link");
const { openChain, isAddress } = require("./effort-chain");
const { createMintLine } = require("./mint-line");
// ブロックチェーンに残せる数と、手数料の上限。手数料は発行係が払う。数えるのは、実際に送ったとき
const CHAIN_PERSON = 5; // 1人、30日で
const CHAIN_DAY = 30; // 全員で、1日に
const POL_ONE = 0.3; // 1件（いちばん高くついたとき）
const POL_DAY = 1; // 全員で、1日に
const POL_MONTH = 3; // 全員で、30日に。POE_CHAIN_POL_MONTH で変えられる
const POL_KEEP = 1; // クエストの証明書のために、残しておく額
const DAY = 86400000;
const GONE_GAP = 5 * 60000; // 「入れかわった」を2回確かめる間
const META =
  "https://emu-realtime.onrender.com/api/schoolpark/effort/v1/chain/";
const TYPES = {
  bridge: ["action", "assessment", "completion"],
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
  identity,
  requireFirebaseUser,
  env = process.env,
  now = Date.now,
  chain = openChain(env),
  line = db && createMintLine(db),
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
  // 自分で送れるのは、行動、探究、完走。完走は、問いからまとめまでの6つがそろったことをInquiry OSのサーバーが確かめる。
  // 第三者の確認は、確かめる人がいるときだけ
  const SELF = ["action", "inquiry", "completion"];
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
          e.say ||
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
        chain: !!chain?.on,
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
      return write({ source, bySubject, key, eventId, kind, code, digest, retainUntil });
    }),
  );
  // 1件を残す。spid があるのは、Emuのサーバーの中から呼ぶとき（completeQuest）だけ
  async function write({ source, bySubject, key, spid: own, eventId, kind, code, digest, retainUntil }) {
      check(permitted(source, kind, code));
      const id = hash(JSON.stringify([source, eventId])),
        g = hash(key),
        fingerprint = hash(
          JSON.stringify([g, kind, code, digest, retainUntil]),
        );
      const record = ref("records", id),
        ticket = own
          ? null
          : bySubject
            ? db.collection(LINKS).doc(key)
            : ref("grants", g),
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
        const consent = own ? { spid: own } : (await tx.get(ticket)).data();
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
  }
  /* Emuのサーバーの中から、クエストの完走を残す。画面からは呼べない。
     最後までやったかどうかを、サーバーの記録で確かめてから呼ぶ。同じ人の同じクエストは、何度呼んでも1件。
     questKey … クエストの番号（周回があるときは、何周目かも入れる）。evidence … 確かめた記録（ハッシュだけが残る） */
  router.completeQuest = async ({ spid, questKey, evidence }) => {
    check(typeof spid === "string" && spid && typeof questKey === "string" && questKey && evidence !== undefined);
    try {
      return await write({
        source: "emu", bySubject: true, key: spid, spid,
        eventId: "quest-" + hash(JSON.stringify([spid, questKey])),
        kind: "completion", code: "quest_completed",
        digest: hash(JSON.stringify([questKey, evidence])),
      });
    } catch (e) {
      if (e.http === 409) return { kept: true }; // 前に残した分がある。または、本人が消した。書きかえない
      throw e;
    }
  };
  /* Emuの中で、本人が試して、やったことを文で残した記録（City の本・冷蔵庫くんと進める実践）。画面からは呼べない。
     確かめるのは「記録があること」だけなので、完走ではなく「試した」。POE_ALLOWED_CODES の emu に tested が無いときは、何もしない */
  router.recordTest = async ({ spid, testKey, evidence }) => {
    check(typeof spid === "string" && spid && typeof testKey === "string" && testKey && evidence !== undefined);
    if (!permitted("emu", "action", "tested")) return { off: true };
    try {
      return await write({
        source: "emu", bySubject: true, key: spid, spid,
        eventId: "test-" + hash(JSON.stringify([spid, testKey])),
        kind: "action", code: "tested",
        digest: hash(JSON.stringify([testKey, evidence])),
      });
    } catch (e) {
      if (e.http === 409) return { kept: true }; // 前に残した分がある。または、本人が消した。書きかえない
      throw e;
    }
  };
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
  // 本人の記録と証明書の一覧。City の「実績」（tools/phase02/city-deeds.cjs）も同じものを読む
  const mine = async (spid) => {
      const records = [],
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
          chain: row.chain?.tokenId
            ? { tokenId: row.chain.tokenId, tx: row.chain.tx || "" }
            : null,
          sending: !!row.flight,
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
  };
  router.get("/mine", requireFirebaseUser, route(async (req) => mine(owner(req))));
  router.mine = mine;
  // state … 本人や発行元が消したとき、取り消したとき。期限で消えるときは、本人が選んで残した分なので変えない
  async function erase(tx, doc, row, state) {
    const head = ref("heads", hash(row.spid));
    const last = (await tx.get(head)).data(),
      sent = row.chain?.sent,
      both = uses(row.spid),
      old = sent && (await readUses(tx, both));
    if (sent) tally(tx, both, old, sent, false); // 分からないまま消すときも、数には残す
    if (last?.hash === hash(row.receipt)) tx.delete(head);
    if (row.share) tx.delete(ref("shares", row.share));
    if (row.chain && state) tx.set(ref("chain", row.chain.key), { state });
    tx.delete(doc);
  }
  const no = (http, say) => {
    throw Object.assign(new Error(say), { http, say });
  };
  // ウォレットは、本人が署名して連携したものだけ。アプリの名義のアドレスには出さない（本人が鍵を持っていないため）。
  // 書いたら取り消せないので、持ち主の台帳（sp_auth_links）でも同じ人のものと分かったときだけ使う
  const person = (spid) => db.collection("sp_identities").doc(spid);
  function linkedWallet(p) {
    if (p?.status !== "active" || p.duplicateReview) no(409, "PASSPORT_INACTIVE");
    return (p.links || [])
      .find((x) => x && x.kind === "wallet" && isAddress(x.subject))
      ?.subject.toLowerCase();
  }
  async function walletOf(spid) {
    const w = linkedWallet((await person(spid).get()).data());
    if (!w || (await identity?.findByAddress(w)) !== spid)
      no(409, "WALLET_REQUIRED");
    return w;
  }
  /* 送った数と手数料の記録。{ n, at, open, cost }
     open … まだ終わっていない。何日たっても数に入れる。終わったら at をその時刻にして、30日で消す */
  const uses = (spid) => [ref("chainuse", hash(spid)), ref("chainuse", "all")];
  const recent = (snap) =>
    (snap.data()?.sends || []).filter((x) => x.open || x.at > now() - 30 * DAY);
  function keepUses(tx, r, sends) {
    const ends = sends.filter((x) => !x.open).map((x) => x.at + 30 * DAY);
    if (!sends.length) return tx.delete(r);
    tx.set(r, { sends, expiresAt: Math.min(now() + 30 * DAY, ...ends) });
  }
  // 1件を書きかえる。前の記録がもう無くても、書き足す
  const tally = (tx, both, old, { n, cost }, open) =>
    both.forEach((r, i) =>
      keepUses(tx, r, [
        ...old[i].filter((x) => x.n !== n),
        { n, at: now(), open, ...(i ? { cost } : {}) },
      ]),
    );
  const readUses = async (tx, both) => [
    recent(await tx.get(both[0])),
    recent(await tx.get(both[1])),
  ];
  // 受取先が、送った相手とちがうときは、成功にしない
  function owned(key, got, sent) {
    if (got.wallet === sent.to) return { key, tokenId: got.tokenId, tx: sent.tx };
    console.error("effort chain: OWNER_MISMATCH", key);
    return { key, tx: sent.tx, wrong: true };
  }
  // 送った取引がどうなったかを読み、記録に書く。送らない。まだ分からないときは、そのまま
  async function settle(id, { spid, chain: { key, sent } }) {
    const begun = now(),
      got = await chain.look(sent, key),
      doc = ref("records", id),
      both = uses(spid);
    return db.runTransaction(async (tx) => {
      const row = (await tx.get(doc)).data(),
        old = await readUses(tx, both),
        mine = row?.chain?.sent;
      if (mine?.n !== sent.n) return row?.chain || { key };
      // 「別の取引と入れかわった」は、時間をあけて2回続けて同じ答えのときだけ信じる。
      // seen … 答えを書いた回数。読んでいる間にほかの答えが書かれていたら、順番が分からないので、この「入れかわった」は数えない。
      // 「まだ分からない」は、いつでも印を消して数え直す
      const gone = got.state === "gone";
      if (gone && (mine.seen || 0) !== (sent.seen || 0)) return row.chain;
      const twice = gone && mine.goneAt && begun - mine.goneAt >= GONE_GAP;
      if (got.state === "open" || (gone && !twice)) {
        const goneAt = gone ? mine.goneAt || now() : 0;
        const next = { key, sent: { ...mine, goneAt, seen: (mine.seen || 0) + 1 } };
        tx.set(doc, { ...row, chain: next });
        return next;
      }
      // 実際の手数料が読めないときは、多めに見た額のまま数える
      const cost = got.cost ?? sent.cost;
      tally(tx, both, old, { n: sent.n, cost }, false);
      const next =
        got.state === "minted"
          ? owned(key, got, sent)
          : { key, last: { to: sent.to, tx: sent.tx, n: sent.n } }; // 手数料は、30日で消える記録（chainuse）だけに置く
      const { flight, ...rest } = row;
      tx.set(doc, { ...rest, chain: next });
      return next;
    });
  }
  const say = (e) =>
    console.error("effort chain:", e.code || String(e.message).slice(0, 60));
  // 完走だけを、本人が選んだときに、ブロックチェーンへ残す。
  // 1件ずつ順番に、署名 → 「送る」と記録 → 送信。記録する前に消されていたら、送らない。記録したあとは、終わるまで消せない
  async function toChain(req) {
    const { id } = req.params;
    check(/^[a-f0-9]{64}$/.test(id));
    exact(req.body, ["sure"]);
    check(req.body.sure === "1");
    check(chain?.on, 503);
    const spid = owner(req),
      doc = ref("records", id);
    const fit = (row) => {
      check(row && row.spid === spid, 404);
      if (row.chain?.wrong) no(409, "CHAIN_CHECK");
      if (row.chain?.tokenId) return null;
      check(alive(row), 410);
      check(!row.pending, 403);
      const p = validate(row, id);
      check(p.kind === "completion", 403);
      check(permitted(p.source, p.kind, p.code), 503); // 発行を止めているときは、チェーンにも出さない
      return p;
    };
    const look = async () => (await doc.get()).data();
    const out = (c) => {
      if (c.wrong) no(409, "CHAIN_CHECK");
      if (!c.tokenId) no(503, "CHAIN_RETRY");
      return { tokenId: c.tokenId, tx: c.tx };
    };
    const both = uses(spid),
      month = Number(env.POE_CHAIN_POL_MONTH) || POL_MONTH;
    /* 「送る」と記録してから、送る。はじめて送るときも、続きから送るときも、ここを通る。
       証明がまだあること、本人、ウォレット、発行の許可、上限、順番の札を、1つの取引の中で確かめる */
    async function send(held, key, sent) {
      const row = await db.runTransaction(async (tx) => {
        const row = (await tx.get(doc)).data(),
          p = fit(row),
          was = row.chain?.sent;
        if (!p || (was && was.n !== sent.n) || (!was && sent.old)) no(503, "CHAIN_RETRY");
        await held(tx);
        if (linkedWallet((await tx.get(person(spid))).data()) !== sent.to)
          no(409, "WALLET_REQUIRED");
        const old = await readUses(tx, both),
          [a, b] = old.map((l) => l.filter((x) => x.n !== sent.n)), // 自分の分は、数え直す
          day = b.filter((x) => x.open || x.at > now() - DAY),
          sum = (l) => l.reduce((n, x) => n + x.cost, sent.cost);
        if (a.length >= CHAIN_PERSON) no(429, "CHAIN_LIMIT");
        if (day.length >= CHAIN_DAY || sum(day) > POL_DAY) no(429, "CHAIN_BUSY");
        if (sum(b) > month) no(429, "CHAIN_BUDGET");
        tally(tx, both, old, sent, true);
        tx.set(ref("chain", key), {
          state: "ok",
          source: p.source,
          code: p.code,
          at: p.receivedAt,
        });
        const { old: _, ...keep } = sent,
          next = { ...row, chain: { key, sent: { ...keep, goneAt: 0, seen: (was?.seen || 0) + 1 } }, flight: now() };
        tx.set(doc, next);
        return next;
      });
      try {
        await chain.push(row.chain.sent, held);
      } catch (e) {
        say(e);
      }
      return settle(id, row);
    }
    const first = await look();
    if (!fit(first)) return out(first.chain);
    await walletOf(spid);
    try {
      return await line(async (held) => {
        let row = await look();
        if (!fit(row)) return out(row.chain);
        const wallet = await walletOf(spid);
        // 送りかけがあれば、まずチェーンを読む。まだ終わっていなければ、同じ署名で続きから
        if (row.chain?.sent) {
          let c = await settle(id, row);
          if (c.sent && !c.sent.goneAt) c = await send(held, c.key, { ...c.sent, old: true });
          if (c.tokenId || c.wrong || c.sent) return out(c);
          row = await look();
          fit(row);
        }
        const key = "0x" + hash(JSON.stringify(["poe-v1", row.receipt, row.salt])); // 証明を消すと、この鍵から元はたどれない
        // 前に送った分が、あとから届いていたとき
        const had = await chain.find(key);
        if (had) {
          const last = row.chain?.last || { to: wallet, tx: "", n: random() },
            next = owned(key, had, last),
            paid = last.tx ? (await chain.look(last, key).catch(() => null))?.cost ?? POL_ONE : 0; // 読めないときは、多めに数える
          await db.runTransaction(async (tx) => {
            const r = (await tx.get(doc)).data(),
              old = await readUses(tx, both);
            if (!r || r.chain?.tokenId) return;
            tally(tx, both, old, { n: last.n, cost: paid }, false);
            tx.set(doc, { ...r, chain: next });
          });
          return out(next);
        }
        const { balance, ...made } = await chain.prepare(wallet, key, META + key);
        if (made.cost > POL_ONE) no(429, "CHAIN_FEE");
        if (balance - made.cost < POL_KEEP) {
          say({ code: "MINTER_LOW_BALANCE" });
          no(429, "CHAIN_BUDGET");
        }
        return out(await send(held, key, { ...made, n: random() }));
      });
    } catch (e) {
      if (e.http) throw e;
      say(e);
      no(503, "CHAIN_RETRY");
    }
  }
  router.post("/records/:id/chain", requireFirebaseUser, route(toChain));
  // NFTの中身。だれでも読める。人の情報は入れない
  router.get("/chain/:key", async (req, res) => {
    const { key } = req.params;
    const row = /^0x[a-f0-9]{64}$/.test(key)
      ? (await ref("chain", key).get()).data()
      : null;
    if (!row) return res.status(404).json({ error: "NOT_FOUND" });
    const by = {
        emu: ["クエスト完走", "Emu forS", "Emu forSのサーバーが、最後までの記録を確かめました"],
        inquiry: ["探究の完走", "Emu Inquiry OS", "問いからまとめまでの手順がそろったことを、システムが確かめました"],
        bridge: ["探究・WILの完走", "SchoolPark Bridge", "最後まで行ったことを、担当者が1人ずつ確かめました"],
      }[row.source],
      title = by ? by[0] : row.state === "revoked" ? "取り消された証明" : "消された証明";
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="#14202A"/><circle cx="300" cy="250" r="' +
      (by ? '60" fill="#D4A843' : '58" fill="none" stroke="#77838a" stroke-width="4') +
      '"/><text x="300" y="410" text-anchor="middle" fill="#F4F1EA" font-size="34" font-family="sans-serif">' +
      title +
      '</text><text x="300" y="460" text-anchor="middle" fill="#F4F1EA" fill-opacity=".6" font-size="20" font-family="sans-serif">SchoolPark Proof of Effort</text></svg>';
    res.json({
      name: "SchoolPark " + title,
      description: by
        ? by[2] + "。譲渡できない証明です。能力や合格を示すものではありません。"
        : "この証明は、いまは有効ではありません。",
      image: "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"),
      attributes: by
        ? [
            { trait_type: "Source", value: by[1] },
            {
              trait_type: "Date",
              value: new Date(row.at + 9 * 3600000).toISOString().slice(0, 10),
            },
          ]
        : [{ trait_type: "Status", value: row.state }],
    });
  });
  // チェーンへ送っている途中。この間は消せない（消したあとに発行されるのを防ぐ）。1日たっても分からなければ、消せる
  const flying = (row) => row.flight > now() - DAY;
  async function change(req, op) {
    const { id } = req.params;
    check(/^[a-f0-9]{64}$/.test(id));
    const source = ["revoke", "erase"].includes(op) ? issuer(req) : null;
    // 共有のとき、ブロックチェーンの番号も見せるかは、本人が選ぶ（ウォレットのアドレスが分かるため）
    const open = op === "share" && req.body?.chain === "1";
    exact(req.body, open ? ["chain"] : []);
    const doc = ref("records", id);
    const run = () => db.runTransaction(async (tx) => {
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
        if (flying(row)) no(409, "CHAIN_SENDING");
        await erase(tx, doc, row, op === "revoke" ? "revoked" : "erased");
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
      tx.set(doc, {
        ...row,
        share: key ? hash(key) : null,
        shareUntil,
        shareChain: open && !!row.chain?.tokenId,
      });
      return key ? { token: key, shareUntil } : {};
    });
    try {
      return await run();
    } catch (e) {
      if (e.say !== "CHAIN_SENDING" || !chain) throw e;
      // もう終わっているかもしれない。チェーンを読んでから、もう一度だけ
      const row = (await doc.get()).data();
      if (row?.chain?.sent) await settle(id, row).catch(say);
      return run();
    }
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
    // チェーンへ送りかけたまま止まった分を、読んで確かめる。ここからは、決して送らない
    if (chain) {
      const rows = await col("records").where("flight", "<=", now() - 120000).limit(100).get();
      for (const item of rows.docs)
        try {
          await settle(item.id, item.data());
        } catch (e) {
          say(e);
        }
    }
    for (const name of ["records", "shares", "grants", "revocations", "chainuse"]) {
      const rows = await col(name)
        .where("expiresAt", "<=", now())
        .limit(100)
        .get();
      for (const item of rows.docs) {
        const doc = ref(name, item.id);
        await db.runTransaction(async (tx) => {
          const row = (await tx.get(doc)).data();
          if (!row || row.expiresAt > now()) return;
          // 30日を過ぎた分だけを消す。残りがあれば、文書は残す
          if (name === "chainuse") return keepUses(tx, doc, (row.sends || []).filter((x) => x.open || x.at > now() - 30 * DAY));
          if (name === "records") {
            if (!flying(row)) await erase(tx, doc, row);
          }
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
        return {
          receipt: row.receipt,
          signature: row.signature,
          ...(row.shareChain && chain
            ? { chain: { tokenId: row.chain.tokenId, contract: chain.contract } }
            : {}),
        };
      });
    }),
  );
  return router;
}
module.exports = { createEffortRouter };
