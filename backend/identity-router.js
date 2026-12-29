"use strict";

/**
 * SchoolPark ID の窓口（/api/identity）。
 *
 * 番号を作れるのはここだけ。ブラウザは受け取って表示するだけで、
 * 自分で番号を作ったり、他人の番号を名乗ったりはできない。
 *
 * どの入り口でも、まず Firebase の ID トークンを検証する
 * （requireFirebaseUser）。localStorage の値は一切信用しない。
 */

const express = require("express");
const { randomUUID } = require("crypto");

/* 1つのパスポートに引換券で足せるログインの上限（いまある数がこれ以上なら、足せない）。 */
const MAX_LOGIN_LINKS = 8;

function createIdentityRouter(deps) {
  const {
    db, identity, requireFirebaseUser, requireOwner, rateLimit,
    ethers, walletNonces, purgeWalletNonces, walletNonceTtlMs
  } = deps || {};
  /* 署名の確かめ。server.js からはスマートコントラクト型も確かめられるもの（wallet-signature.js）が来る。
     渡されないとき（試験など）は、ふつうのウォレットだけを確かめる。 */
  const verifyWalletSignature = deps.verifyWalletSignature ||
    require("./wallet-signature").createWalletSignatureVerifier({ ethers, provider: null });
  const router = express.Router();

  const NONCE_TTL = Number(walletNonceTtlMs) || 5 * 60 * 1000;

  const limitRead = rateLimit
    ? rateLimit({ windowMs: 60_000, max: 60, key: "identity-read" })
    : (req, res, next) => next();
  const limitWrite = rateLimit
    ? rateLimit({ windowMs: 60_000, max: 20, key: "identity-write" })
    : (req, res, next) => next();

  function unavailable(res) {
    return res.status(503).json({ error: "IDENTITY_UNAVAILABLE" });
  }

  /* 画面へ返す一式。公式パスの有無もここで返す。
     ウォレットを繋いでいなくても、連携済みなら true になる。 */
  async function summarize(spid, extra) {
    const record = await identity.readIdentity(spid);
    const view = identity.publicView(record) || { schoolParkId: spid };
    let hasOfficialPass = false;
    try { hasOfficialPass = await identity.holdsOfficialPass(spid); } catch (e) {}
    return { ok: true, ...view, hasOfficialPass, ...(extra || {}) };
  }

  /* ───────── いまの自分の SchoolPark ID ─────────
     無ければ一度だけ作る。何度呼んでも増えない。 */
  async function resolveHandler(req, res) {
    if (!db || !identity) return unavailable(res);
    res.set("Cache-Control", "no-store, max-age=0");
    try {
      const out = await identity.resolveForUid(req.identity.uid, {
        signInProvider: req.identity.signInProvider,
        linkedBy: "login"
      });
      /* 招待リンクから来た人。いま初めて番号ができたときだけ数える。

         すでに番号がある人が招待リンクを踏んでも数えない。
         数えると「前からいる人を呼び直す」だけで件数が増やせてしまう。
         数えられなくても、番号の発行そのものは止めない。 */
      let invited = null;
      if (out.isNew) {
        const ref = String((req.body && req.body.ref) || "").trim().toUpperCase();
        if (ref && typeof identity.recordInvite === "function") {
          try {
            const r = await identity.recordInvite(ref, out.spid, { via: "link" });
            invited = r && r.ok ? { ok: true } : { ok: false, reason: (r && r.reason) || "FAILED" };
          } catch (e) { invited = { ok: false, reason: "FAILED" }; }
        }
      }
      const body = await summarize(out.spid, { isNew: !!out.isNew, ...(invited ? { invited } : {}) });
      return res.json(body);
    } catch (e) {
      console.error("SchoolPark ID の解決に失敗:", e.message);
      /* ここで新しい番号を作らない。失敗したら失敗と返し、
         画面は「確認中」を出して、次の機会に読み直す。 */
      return res.status(500).json({ error: "RESOLVE_FAILED" });
    }
  }

  router.get("/me", requireFirebaseUser, limitRead, resolveHandler);
  router.post("/resolve", requireFirebaseUser, limitRead, resolveHandler);

  /* 本人のパスポートに出す記録。Firestore の一覧を直接読めない人（公式パスの無い人）の画面だけが使う */
  const ownRecords = require("./own-records").createOwnRecords({ db, identity });
  router.get("/records", requireFirebaseUser, limitRead, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    res.set("Cache-Control", "no-store, max-age=0");
    try { return res.json({ ok: true, ...await ownRecords.mine(req.identity.uid, req.identity.account || {}) }); }
    catch (e) { console.error("パスポートの記録:", e.message); return res.status(503).json({ error: "RECORDS_UNAVAILABLE" }); }
  });

  /* ───────── 番号を作らずに、いまの状態だけ見る ─────────

     「はじめまして、でよろしいですか？」の確認を出すかどうかを決めるためのもの。
     ここでは絶対に発行しない。確認より先に作ってしまっては意味がないため。

     番号がまだ無い人には、二通りある。

       ① 前から SchoolPark / Emu を使っている人
          （番号の仕組みより前からいるので、まだ振られていないだけ）
          → 黙って発行してよい。確認を出しても驚かせるだけ。

       ② いま初めて、この入り方で入ってきた人
          → すでに別の入り方でパスポートを持っているかもしれない。
            ここで確かめないと、同じ人に2つ目のパスポートができる。

     見分けは ches_accounts が作られた日。いま作られたばかりなら ②。
     ログイン方法を増やすと、その方法ぶんの ches_accounts が新しく作られるので、
     「前からいる人が、別の入り方で入ってきた」場合もちゃんと ② になる。 */
  const NEW_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;

  function accountCreatedMs(account) {
    const v = account && account.createdAt;
    if (!v) return 0;
    if (typeof v === "number") return v;
    if (typeof v.toDate === "function") return v.toDate().getTime();
    if (v instanceof Date) return v.getTime();
    const parsed = Date.parse(String(v));
    return isNaN(parsed) ? 0 : parsed;
  }

  router.get("/status", requireFirebaseUser, limitRead, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    res.set("Cache-Control", "no-store, max-age=0");
    try {
      const spid = await identity.findByUid(req.identity.uid);
      if (spid) {
        const body = await summarize(spid, { exists: true, looksNew: false });
        return res.json(body);
      }
      const createdAt = accountCreatedMs(req.identity.account);
      const ageMs = createdAt ? Math.max(0, Date.now() - createdAt) : 0;
      return res.json({
        ok: true,
        exists: false,
        schoolParkId: null,
        /* 作られた日が分からないときは、確かめる側に倒す。
           黙って2つ目を作るより、一度聞くほうが害が小さい。 */
        looksNew: !createdAt || ageMs < NEW_ACCOUNT_WINDOW_MS,
        accountAgeMs: ageMs
      });
    } catch (e) {
      console.error("SchoolPark ID の状態を読めませんでした:", e.message);
      return res.status(500).json({ error: "STATUS_FAILED" });
    }
  });

  /* ───────── ログイン方法を足す：① 引換券をもらう ─────────

     いま入っている SchoolPark ID に紐づく、10分だけ有効な1回きりの券。
     券は、いまのパスポートへログイン済みでないと受け取れない。 */
  /* ───────── 招待リンク（一般クエスト #005） ─────────

     自分の合言葉を受け取る。無ければここで一度だけ作る。
     番号そのものは返さない（SNS に貼る値なので、番号は出さない）。 */
  router.get("/invite", requireFirebaseUser, limitRead, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    res.set("Cache-Control", "no-store, max-age=0");
    try {
      /* findByUid は番号そのもの（文字列）を返す。オブジェクトではない。
         ここを me.spid と書いていたので、常に undefined になり、
         パスポートを持っている人にも 404 を返していた（10/4 に判明）。 */
      const spid = await identity.findByUid(req.identity.uid);
      if (!identity.isSchoolParkId(spid)) return res.status(404).json({ error: "NO_PASSPORT" });
      const code = await identity.inviteCodeFor(spid);
      const out = await identity.invitesOf(spid, 0);
      return res.json({ ok: true, code, total: out.total });
    } catch (e) {
      console.error("招待の合言葉を作れませんでした:", e.message);
      return res.status(500).json({ error: "INVITE_FAILED" });
    }
  });

  router.post("/link/ticket", requireFirebaseUser, limitWrite, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    try {
      const out = await identity.resolveForUid(req.identity.uid, {
        signInProvider: req.identity.signInProvider, linkedBy: "login"
      });
      const ticket = await identity.issueLinkTicket(out.spid, req.identity.uid);
      return res.json({ ok: true, ...ticket });
    } catch (e) {
      console.error("連携の引換券を作れませんでした:", e.message);
      return res.status(500).json({ error: "TICKET_FAILED" });
    }
  });

  /* ───────── ログイン方法を足す：② 新しい方法で認証して券を使う ─────────

     Authorization は「これから足すログイン方法」の ID トークン。
     つまり、足す側の本人確認は Firebase の正式な認証結果で行う。
     名前・表示名・メールアドレスの一致では、絶対に結び付けない。 */
  /* 券の行き先のパスポートに、もう上限までログインが付いているか。
     券の形が違う・読めないときは false（その先の確認が、これまでどおり断る）。 */
  async function loginLimitReached(ticket, uid) {
    if (!/^[a-f0-9]{16,128}$/.test(ticket)) return false;
    try {
      const snap = await db.collection("sp_link_tickets").doc(ticket).get();
      const spid = snap.exists ? String((snap.data() || {}).spid || "") : "";
      if (!spid) return false;
      const record = await identity.readIdentity(spid);
      const logins = (record && Array.isArray(record.links) ? record.links : []).filter((l) => l && l.kind === "fb");
      if (logins.some((l) => l.subject === uid)) return false;
      return logins.length >= MAX_LOGIN_LINKS;
    } catch (e) { return false; }
  }

  router.post("/link/complete", requireFirebaseUser, limitWrite, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    const ticket = String((req.body && req.body.ticket) || "").trim();
    if (!ticket) return res.status(400).json({ error: "MISSING_TICKET" });
    try {
      /* 1つのパスポートに足せるログインの数に上限を置く（11/11）。
         プランは、つながっている全部のログインに効く。上限が無かったので、引換券を配れば
         1つの契約や公式パスを何人でも共用できた。LINE・Google・メール・ウォレットを
         ひととおり足しても届かない数にしてある。すでに入っているログインは数えない。 */
      if (await loginLimitReached(ticket, req.identity.uid)) {
        return res.status(409).json({
          error: "LINK_LIMIT_REACHED",
          message: "このパスポートには、これ以上ログイン方法を足せません。運営にお問い合わせください。"
        });
      }
      const out = await identity.completeLinkWithTicket(ticket, req.identity.uid, {
        signInProvider: req.identity.signInProvider
      });
      const body = await summarize(out.spid, { already: !!out.already });
      return res.json(body);
    } catch (e) {
      const code = String(e && e.message || "");
      if (code === "AUTH_LINKED_TO_OTHER") {
        /* 付け替えない。同じ人かもしれないので、重複候補として記録済み。 */
        return res.status(409).json({
          error: "AUTH_LINKED_TO_OTHER",
          message: "このログイン方法は、すでに別の SchoolPark ID で使われています。"
            + "運営の確認が必要です。"
        });
      }
      if (code === "LINK_LIMIT_REACHED") {
        return res.status(409).json({
          error: "LINK_LIMIT_REACHED",
          message: "このパスポートには、これ以上ログイン方法を足せません。運営にお問い合わせください。"
        });
      }
      if (code === "IDENTITY_REVIEW_REQUIRED") {
        return res.status(403).json({ error: "IDENTITY_REVIEW_REQUIRED" });
      }
      if (["TICKET_NOT_FOUND", "TICKET_USED", "TICKET_EXPIRED", "TICKET_BROKEN"].includes(code)) {
        return res.status(400).json({ error: code });
      }

      console.error("連携に失敗:", code);
      return res.status(500).json({ error: "LINK_FAILED" });
    }
  });

  /* ───────── ゲストのパスポートに LINE をつなぐ（12/1 はじめての冒険） ─────────

     はじめての冒険では、まずゲストのパスポートを作り、最後に「失くさないように」LINE などをつなぐ。
     LINE は自前のログイン（uid = line:…）なので、Google やメールのようにゲストのまま格上げできない。
     そこで、LINE の認可コードをサーバーが確かめ（/api/auth/line と同じ確かめ方）、
     その LINE を、いまのパスポートへ引換券と同じ道（completeLinkWithTicket）で足す。
     ブラウザはゲストのまま（ここではログインの証を出さない）。次に LINE で入れば同じパスポートになる。
     LINE がすでに別のパスポートのものなら、付け替えない（引換券と同じく断る）。 */
  router.post("/link/line", requireFirebaseUser, limitWrite, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    const verifyLineCode = deps.verifyLineCode || require("./line-verify").verifyLineCode;
    const code = String((req.body && req.body.code) || "").trim();
    const redirectUri = String((req.body && req.body.redirectUri) || "").trim();
    if (!code || !redirectUri) return res.status(400).json({ error: "MISSING_CODE" });
    let profile;
    try { profile = await verifyLineCode({ code, redirectUri }); }
    catch (e) { return res.status(e.status === 500 ? 500 : 401).json({ error: e.message === "LINE_NOT_CONFIGURED" ? "LINE_NOT_CONFIGURED" : "LINE_AUTH_FAILED" }); }
    const lineUid = "line:" + profile.sub;
    try {
      const out = await identity.resolveForUid(req.identity.uid, { signInProvider: req.identity.signInProvider, linkedBy: "login" });
      const ticket = await identity.issueLinkTicket(out.spid, req.identity.uid);
      if (await loginLimitReached(ticket.ticket, lineUid)) {
        return res.status(409).json({ error: "LINK_LIMIT_REACHED", message: "このパスポートには、これ以上ログイン方法を足せません。運営にお問い合わせください。" });
      }
      const done = await identity.completeLinkWithTicket(ticket.ticket, lineUid, { signInProvider: "custom" });
      return res.json(await summarize(done.spid, { already: !!done.already }));
    } catch (e) {
      const code2 = String(e && e.message || "");
      if (code2 === "AUTH_LINKED_TO_OTHER") {
        return res.status(409).json({ error: "AUTH_LINKED_TO_OTHER", message: "この LINE は、すでに別の SchoolPark ID で使われています。" });
      }
      console.error("LINE の連携に失敗:", code2);
      return res.status(500).json({ error: "LINK_FAILED" });
    }
  });

  /* ───────── ウォレットを連携する ─────────

     所有の確認は署名（personal_sign / EIP-191）。手数料はかからない。
     アドレスを名乗るだけでは連携できない。 */
  router.get("/link/wallet/nonce", requireFirebaseUser, limitRead, async (req, res) => {
    if (!ethers || (!walletNonces && !deps.authState)) return unavailable(res);
    let address;
    try {
      address = ethers.utils.getAddress(String(req.query.address || "").trim());
    } catch (e) {
      return res.status(400).json({ error: "INVALID_ADDRESS" });
    }
    if (!deps.authState) {
      if (typeof purgeWalletNonces === "function") purgeWalletNonces();
      if (walletNonces.size > 5000) return res.status(503).json({ error: "BUSY" });
    }

    const nonce = randomUUID();
    const issuedAt = new Date().toISOString();
    const message = [
      "SchoolPark Passport にこのウォレットを連携します。",
      "このメッセージへの署名でウォレットの所有を確認します（手数料はかかりません）。",
      "",
      "address: " + address,
      "nonce: " + nonce,
      "issuedAt: " + issuedAt
    ].join("\n");

    const record = {
      address, message, purpose: "link",
      uid: req.identity.uid,
      expiresAt: Date.now() + NONCE_TTL,
      expires: Date.now() + NONCE_TTL
    };
    if (deps.authState) {
      await deps.authState.create("identity_wallet_nonce", nonce, record);
    } else {
      walletNonces.set(nonce, record);
    }
    return res.json({ nonce, message, issuedAt, expiresInMs: NONCE_TTL });
  });

  router.post("/link/wallet", requireFirebaseUser, limitWrite, async (req, res) => {
    if (!db || !identity || !ethers || (!walletNonces && !deps.authState)) return unavailable(res);
    try {
      const { address, nonce, signature } = req.body || {};
      if (!address || !nonce || !signature) return res.status(400).json({ error: "MISSING_PARAMS" });

      let issued;
      if (deps.authState) {
        issued = await deps.authState.consume("identity_wallet_nonce", String(nonce));
      } else {
        if (typeof purgeWalletNonces === "function") purgeWalletNonces();
        issued = walletNonces.get(String(nonce));
        // 1回限り。検証の成否にかかわらず捨てる（使い回しを防ぐ）。
        walletNonces.delete(String(nonce));
      }
      if (!issued) return res.status(401).json({ error: "NONCE_EXPIRED" });
      if (issued.purpose !== "link") return res.status(401).json({ error: "NONCE_PURPOSE" });
      /* 券を出した本人と、いま署名している本人が同じであること。 */
      if (issued.uid && issued.uid !== req.identity.uid) {
        return res.status(403).json({ error: "NONCE_OWNER_MISMATCH" });
      }

      let checksummed;
      try { checksummed = ethers.utils.getAddress(String(address).trim()); }
      catch (e) { return res.status(400).json({ error: "INVALID_ADDRESS" }); }
      if (checksummed !== issued.address) return res.status(401).json({ error: "ADDRESS_MISMATCH" });

      const verified = await verifyWalletSignature(checksummed, issued.message, String(signature));
      if (!verified.ok) {
        return res.status(verified.code === "SIGNATURE_CHECK_UNAVAILABLE" ? 503 : 401).json({ error: verified.code });
      }

      const me = await identity.resolveForUid(req.identity.uid, {
        signInProvider: req.identity.signInProvider, linkedBy: "login"
      });
      await identity.registerWalletLink(me.spid, checksummed.toLowerCase(), { source: "passport-link" });
      const body = await summarize(me.spid, { linkedAddress: checksummed });
      return res.json(body);
    } catch (e) {
      const code = String(e && e.message || "");
      if (code === "WALLET_LINKED_TO_OTHER") {
        return res.status(409).json({
          error: "WALLET_LINKED_TO_OTHER",
          message: "このウォレットは、すでに別の SchoolPark ID に連携されています。"
            + "運営の確認が必要です。"
        });
      }
      console.error("ウォレット連携に失敗:", code);
      return res.status(500).json({ error: "WALLET_LINK_FAILED" });
    }
  });

  /* ───────── 運営用 ─────────
     どれも requireOwner（ログイン済みの運営本人）でしか通らない。 */

  router.get("/admin/whois", requireOwner, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    try {
      const out = await identity.whois({
        spid: req.query.spid, uid: req.query.uid, address: req.query.address
      });
      return res.json({ ok: true, ...out });
    } catch (e) {
      return res.status(500).json({ error: "WHOIS_FAILED" });
    }
  });

  /* 招待の照合。クエスト #005 の判定に使う。

     since にクエストを受けた日（tookAt）を入れると、それより後に
     できたパスポートだけが返る。運営が名前で突き合わせていた作業が、
     ここの件数を見るだけになる。

     ただし「同じ人が別のログイン方法で入って作った番号」は、この
     仕組みでは見分けられない（identity.js の頭に書いたとおり）。
     数えるだけなので、認めるかどうかは運営が決める。 */
  router.get("/admin/invites", requireOwner, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    try {
      /* 管理画面はクエストの参加者を名義（アドレス）で持っている。
         番号を手で引き直さずに済むよう、どちらでも受ける。 */
      let spid = String(req.query.spid || "").trim().toUpperCase();
      if (!identity.isSchoolParkId(spid)) {
        const addr = String(req.query.address || "").trim();
        if (!addr) return res.status(400).json({ error: "BAD_SPID" });
        /* 連携ウォレットだけでなく、CHESの名義からも引く。
           クエストの参加者は、LINE・Google で入った人の名義で
           記録されていることが多い（findByAddress だけでは当たらない）。 */
        spid = String((await identity.spidForAddress(addr)) || "");
        if (!identity.isSchoolParkId(spid)) return res.status(404).json({ error: "NO_PASSPORT" });
      }
      const out = await identity.invitesOf(spid, Number(req.query.since) || 0);
      return res.json({ ok: true, spid, ...out, count: out.invited.length });
    } catch (e) {
      return res.status(500).json({ error: "INVITES_FAILED" });
    }
  });

  /* いまの人数。会員一覧（有料の契約だけ）では見えない、
     無料で使っている人まで含めた数を出す。

     count() で数えるので、何人いても読み取りはごくわずか。 */
  router.get("/admin/headcount", requireOwner, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    res.set("Cache-Control", "no-store, max-age=0");
    try {
      const out = await identity.headcount(Date.now());
      return res.json({ ok: true, ...out });
    } catch (e) {
      console.error("人数を数えられませんでした:", e.message);
      return res.status(500).json({ error: "HEADCOUNT_FAILED" });
    }
  });

  router.get("/admin/duplicates", requireOwner, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    try {
      const rows = await identity.listDuplicates(Number(req.query.limit) || 100);
      return res.json({ ok: true, total: rows.length, duplicates: rows });
    } catch (e) {
      return res.status(500).json({ error: "DUPLICATES_FAILED" });
    }
  });

  /* 既存ユーザーへの割り当て。既定は空打ち（何件になるかを見るだけ）。
     実行するときは明示的に dry=0 を付ける。 */
  router.post("/admin/backfill", requireOwner, limitWrite, async (req, res) => {
    if (!db || !identity) return unavailable(res);
    try {
      const dry = String((req.query.dry ?? req.body?.dry) ?? "1") !== "0";
      const out = await identity.backfill({ dryRun: dry, limit: Number(req.query.limit) || 2000 });
      return res.json({ ok: true, ...out });
    } catch (e) {
      console.error("割り当てに失敗:", e.message);
      return res.status(500).json({ error: "BACKFILL_FAILED" });
    }
  });

  return { router };
}

module.exports = { createIdentityRouter };
