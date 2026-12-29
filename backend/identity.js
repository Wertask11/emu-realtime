"use strict";

/**
 * SchoolPark ID（＝ Passport ID）。
 *
 * これまで「その人」を表していたのは chesAddress で、これは
 * Firebase の uid から作られていた（keccak256("ches-wallet:v1:" + uid)）。
 * uid はログイン方法ごとに別物になる。
 *
 *   Google   … Firebase が作る uid
 *   LINE     … "line:<LINEのユーザーID>"
 *   メール   … Firebase が作る uid
 *   ウォレット … "wallet:<小文字アドレス>"
 *
 * つまり同じ人でも、入り方を変えれば別の chesAddress になり、
 * 別のパスポート・別の投稿・別の EMUER になっていた。
 * 公式パスの持ち主かどうかも、そのときの名義でしか当たらなかった。
 *
 * ここでは「人」そのものを表す固定の番号を1本立て、
 * ログイン方法はその番号へ入るための入口として、下にぶら下げる。
 *
 *   SchoolPark ID （変わらない・一人に一つ）
 *     ├─ ログイン方法（LINE / Google / メール / ウォレット）
 *     ├─ 連携ウォレット（署名で所有を確かめたもの）
 *     ├─ 名義（walletAddress / chesAddress）← 既存データはこれで紐づいている
 *     └─ 公式パス・Membership・ギルド・Quest・星空・貢献 …
 *
 * 大事な約束:
 *   - 番号を作れるのはサーバーだけ。ブラウザは受け取って表示するだけ。
 *   - ひとつの認証情報は、ひとつの SchoolPark ID にしか結び付かない。
 *     これは Firestore の「同じIDの文書は一度しか作れない」性質で担保する
 *     （ches_wallets と同じ考え方）。
 *   - 既存の名義（walletAddress / chesAddress）は消さない・変えない。
 *     既存データは全部そこにぶら下がっているため、動かした時点で壊れる。
 *   - 同じ人に見える別番号が見つかっても、勝手に統合しない。記録して運営が見る。
 */

const crypto = require("crypto");

const ID_COL      = "sp_identities";        // SchoolPark ID そのもの
const LINK_COL    = "sp_auth_links";        // 認証情報 → SchoolPark ID（ここが重複防止の要）
const TICKET_COL  = "sp_link_tickets";      // ログイン方法を足すときの一時引換券
const DUP_COL     = "sp_identity_duplicates"; // 同一人物かもしれない重複候補（運営確認用）
const AUDIT_COL   = "sp_identity_audit";    // 発行・連携・拒否の記録
const INVITE_COL  = "sp_invite_codes";      // 招待リンクの合言葉 → 招待した人
const ACCOUNT_COL = "ches_accounts";
const PASS_COL    = "paid_users";
const { passHolders } = require("./phase02/pass-holders");

/* 番号の形。SP-XXXX-XXXX-XXXX-XXXX

   使う文字は Crockford Base32（0-9 と A-Z から I・L・O・U を除いたもの）。
   1 と I、0 と O を読み違えないようにするため。人が読み上げ・書き写しできる。

   16文字 ＝ 80ビット。総当たりで当てられる数ではないので、
   番号を順に試して他人のパスポートを探す（列挙）ことはできない。

   メールアドレス・LINEのID・Firebaseのuid・ウォレットアドレスは
   一切混ぜない。番号から本人の素性やログイン方法は分からない。 */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ID_RE = /^SP-[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/;

const TICKET_TTL_MS = 10 * 60 * 1000;   // 引換券の有効時間（10分）
const PASS_CACHE_MS = 60 * 1000;        // 公式パス判定の覚え置き
const MAX_LOGIN_LINKS = 8;              // 1つのパスポートに連携できるログイン上限

function newSchoolParkId() {
  /* 乱数から作る。連番にすると「隣の番号」を試せてしまう。 */
  const bytes = crypto.randomBytes(16);
  let out = "";
  for (let i = 0; i < 16; i += 1) {
    if (i > 0 && i % 4 === 0) out += "-";
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return "SP-" + out;
}

function isSchoolParkId(value) {
  return ID_RE.test(String(value || ""));
}

/* 招待リンクの合言葉。

   SchoolPark ID そのものを ?ref= に入れてはいけない。番号は
   「総当たりで当てられない・順に試せない」ことを前提に作ってあり（上の注）、
   SNS に貼った時点でその前提が崩れる。番号とは別の、短い合言葉を配る。

   10文字＝50ビット。合言葉が漏れても起きるのは「招待した人の取り違え」
   だけで、誰かのパスポートが覗かれることはない。 */
const INVITE_RE = /^[0-9A-HJKMNP-TV-Z]{10}$/;
function newInviteCode() {
  const bytes = crypto.randomBytes(10);
  let out = "";
  for (let i = 0; i < 10; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}
function isInviteCode(value) { return INVITE_RE.test(String(value || "").trim().toUpperCase()); }

/* 認証情報の置き場所（文書ID）。

   kind は "fb"（Firebase のログイン）か "wallet"（署名で確かめたウォレット）。
   Firestore の文書IDに使えない形が来たときは、取り違えないように
   ハッシュへ逃がす（実際には uid もアドレスも安全な形しか来ない）。 */
function linkIdFor(kind, subject) {
  const raw = String(subject || "").trim();
  if (!raw) throw new Error("BAD_SUBJECT");
  const safe = /^[A-Za-z0-9:_.-]{1,200}$/.test(raw) && raw.indexOf("..") < 0
    ? raw
    : "h_" + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 40);
  return kind + ":" + safe;
}

function lower(v) { return String(v || "").trim().toLowerCase(); }

/* アドレスの表記ゆれ。paid_users には小文字のものと
   チェックサム表記（大文字まじり）のものが混ざって現存する。 */
function addressForms(address, ethers) {
  const raw = String(address || "").trim();
  if (!raw) return [];
  const forms = [raw.toLowerCase(), raw];
  if (ethers) {
    try { forms.push(ethers.utils.getAddress(raw.toLowerCase())); } catch (e) { /* 形が違うだけ */ }
  }
  return [...new Set(forms.filter(Boolean))];
}

function isAddress(v) { return /^0x[0-9a-fA-F]{40}$/.test(String(v || "").trim()); }

/* 時刻をミリ秒にそろえる。

   Firestore から戻ってくる形は一つではない。Admin SDK の Timestamp、
   数値、ISOの文字列（JSON を経由したもの）が混ざる。
   読めなかったときは 0 を返す。0 は「分からない」の意味で使い、
   「受けた日より後か」の判定では必ず外れる側に倒れる。 */
function millisOf(v) {
  if (v == null) return 0;
  if (typeof v.toMillis === "function") { try { return v.toMillis(); } catch (e) { return 0; } }
  if (v instanceof Date) return v.getTime();
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const parsed = Date.parse(String(v));
  return Number.isFinite(parsed) ? parsed : 0;
}

/* ログイン方法の呼び名。表示と記録にだけ使う（権限には使わない）。 */
function providerOf(uid, account, signInProvider) {
  const u = String(uid || "");
  if (u.indexOf("writer:") === 0) return "writer";
  if (u.indexOf("line:") === 0) return "line";
  if (u.indexOf("wallet:") === 0) return "wallet";
  const s = String(signInProvider || "").toLowerCase();
  if (s === "anonymous") return "anonymous";
  if (s.indexOf("google") >= 0) return "google";
  if (s === "password" || s.indexOf("email") >= 0) return "email";
  const p = String((account && account.provider) || "").toLowerCase();
  if (p.indexOf("writer") >= 0) return "writer";
  if (p.indexOf("line") >= 0) return "line";
  if (p.indexOf("google") >= 0) return "google";
  if (p === "password" || p.indexOf("email") >= 0) return "email";
  if (p.indexOf("wallet") >= 0) return "wallet";
  if (u.indexOf("passkey:") === 0) return "passkey"; // 新しいSchoolParkの入口で、端末のパスキーから作った人
  return p || "unknown";
}

const PROVIDER_LABEL = {
  line: "LINE", google: "Google", email: "メール",
  wallet: "ウォレット", writer: "書き手", unknown: "不明",
  /* 12/1 はじめての冒険：まだどこにもつないでいないゲストのパスポート（Firebase の匿名ログイン） */
  anonymous: "ゲスト",
  passkey: "パスキー"
};

/* そのアカウントが名乗っている名義をぜんぶ集める。
   既存データ（投稿・Quest・星空・EMUER）はこの名義にぶら下がっているので、
   SchoolPark ID の下に「別名義」として保持する。書き換えはしない。 */
function addressesFromAccount(account) {
  if (!account) return [];
  const out = [];
  for (const v of [account.walletAddress, account.chesAddress]) {
    const a = lower(v);
    if (a && isAddress(a) && out.indexOf(a) < 0) out.push(a);
  }
  return out;
}

function mergeLists(a, b) {
  const out = Array.isArray(a) ? a.slice() : [];
  for (const v of (Array.isArray(b) ? b : [])) if (v && out.indexOf(v) < 0) out.push(v);
  return out;
}

function createIdentity(deps) {
  const db = deps && deps.db;
  const ethers = (deps && deps.ethers) || safeEthers();
  const passCache = new Map();

  /* ───────────────────── 読み取り ───────────────────── */

  async function readIdentity(spid) {
    if (!db || !isSchoolParkId(spid)) return null;
    const snap = await db.collection(ID_COL).doc(spid).get();
    return snap.exists ? (snap.data() || null) : null;
  }

  /* 資格判定・Asset表示用のウォレットアドレスのみ返す（chesAddress は絶対に含めない）。
     外部 Wallet は逆引き sp_auth_links の一致を確認済みのものだけ返す。 */
  async function addressesForSpid(spid) {
    if (!isSchoolParkId(spid)) return [];
    const rec = await readIdentity(spid);
    if (!rec || rec.spid !== spid || rec.status === "disabled" || rec.duplicateReview) return [];
    const out = [];
    for (const l of (Array.isArray(rec.links) ? rec.links : [])) {
      if (!l || !isAddress(l.subject)) continue;
      const addr = lower(l.subject);
      if (l.kind === "wallet") {
        const owner = await findByAddress(addr);
        if (owner === spid && out.indexOf(addr) < 0) out.push(addr);
      } else if (l.kind === "embedded_wallet" && l.verified !== false) {
        if (out.indexOf(addr) < 0) out.push(addr);
      }
    }
    return out;
  }

  /* uid から SchoolPark ID を引く。作らない（読むだけ）。
     入場判定のように何度も呼ばれるところは、こちらを使う。 */
  async function findByUid(uid) {
    if (!db || !uid) return null;
    try {
      const snap = await db.collection(LINK_COL).doc(linkIdFor("fb", uid)).get();
      if (!snap.exists) return null;
      const spid = String((snap.data() || {}).spid || "");
      return isSchoolParkId(spid) ? spid : null;
    } catch (e) {
      console.warn("SchoolPark ID: uid からの引き当てに失敗:", e.message);
      return null;
    }
  }

  // Resolve subscription/grant owners only through server-owned, reciprocal
  // Passport bindings. Neither editable account fields nor a client SPID suffice.
  async function linkedUidsForUid(uid) {
    const spid = await findByUid(uid);
    if (!spid) return [uid];
    const rec = await readIdentity(spid);
    if (!rec || rec.status === "disabled") return [uid];
    const candidates = [...new Set([uid, ...(rec.links || [])
      .filter(l => l.kind === "fb" && typeof l.subject === "string")
      .map(l => l.subject)])];
    if (candidates.length > 30) throw new Error("IDENTITY_LINK_LIMIT");
    const linked = await Promise.all(candidates.map(async subject =>
      (await findByUid(subject)) === spid ? subject : null));
    return linked.filter(Boolean);
  }

  /* 名義（アドレス）から番号を引く。

     findByAddress は「署名で確かめて連携したウォレット」しか見ない。
     LINE・Google・メールで入った人の名義（CHESアドレス）は、
     そこには載っていないので引けない。クエストの参加者はその名義で
     記録されているので、運営の照合にはこちらが要る。

     やり方は quest-completion.js と同じ。ches_accounts を名義で引いて、
     その文書に書いてある spid を使う。表記ゆれ（小文字とチェックサム）に
     当たるよう、両方の形で聞く。 */
  async function spidForAddress(address) {
    if (!db) return null;
    const direct = await findByAddress(address);
    if (direct) return direct;
    const forms = addressForms(address, ethers);
    if (!forms.length) return null;
    try {
      const [byChes, byWallet] = await Promise.all([
        db.collection(ACCOUNT_COL).where("chesAddress", "in", forms).limit(5).get(),
        db.collection(ACCOUNT_COL).where("walletAddress", "in", forms).limit(5).get()
      ]);
      const spids = new Set([...byChes.docs, ...byWallet.docs]
        .map((doc) => String((doc.data() || {}).spid || ""))
        .filter(isSchoolParkId));
      /* 2つ以上に当たったら、どちらの人か決められない。運営が見る。 */
      return spids.size === 1 ? [...spids][0] : null;
    } catch (e) {
      console.warn("SchoolPark ID: 名義からの引き当てに失敗:", e.message);
      return null;
    }
  }

  async function findByAddress(address) {
    if (!db || !isAddress(address)) return null;
    try {
      const snap = await db.collection(LINK_COL).doc(linkIdFor("wallet", lower(address))).get();
      if (!snap.exists) return null;
      const spid = String((snap.data() || {}).spid || "");
      return isSchoolParkId(spid) ? spid : null;
    } catch (e) { return null; }
  }

  // Reward/answer decisions use only server-owned verified bindings. Missing or
  // contradictory legacy data requires review; a user-supplied SPID is not proof.
  async function knowledgeParticipant(address, declaredSpid) {
    if (!db || !isAddress(address)) return null;
    const forms = addressForms(address, ethers);
    const candidates = new Set();
    const direct = await db.collection(LINK_COL).doc(linkIdFor('wallet', lower(address))).get();
    if (direct.exists) candidates.add(String(direct.data().spid || ''));
    const snaps = await Promise.all(['walletAddress', 'chesAddress'].map(field =>
      db.collection('ches_verified_accounts').where(field, 'in', forms).limit(6).get()));
    if (snaps.some(s => s.size >= 6)) return null;
    const accounts = new Map(snaps.flatMap(s => s.docs.map(d => [d.id, d.data()])));
    const reverse = await Promise.all(forms.map(value=>db.collection('ches_wallets').doc(value).get()));
    for(const s of reverse.filter(s=>s.exists)) {
      if(!accounts.has(s.data().uid)) return null;
      if(s.data().spid) candidates.add(String(s.data().spid));
    }
    for (const [uid, account] of accounts) {
      const link = await db.collection(LINK_COL).doc(linkIdFor('fb', uid)).get();
      if (!link.exists || !isSchoolParkId(link.data().spid)) return null;
      const spid = link.data().spid;
      if (account.spid && account.spid !== spid) return null;
      candidates.add(spid);
    }
    if (candidates.size !== 1) return null;
    const spid = [...candidates][0];
    if (!isSchoolParkId(spid) || (declaredSpid && declaredSpid !== spid)) return null;
    const canonical = await readIdentity(spid);
    return canonical && canonical.status !== 'disabled' ? spid : null;
  }
  async function knowledgeParticipants(request, answer) {
    const from = lower(request.author), to = lower(answer.answerAuthor);
    if (from && from === to) return { ok: false, code: 'SELF_ANSWER' };
    const [requester, respondent] = await Promise.all([
      knowledgeParticipant(from, request.authorSchoolParkId),
      knowledgeParticipant(to, answer.authorSchoolParkId)
    ]);
    if (!requester || !respondent) return { ok: false, code: 'IDENTITY_REVIEW_REQUIRED' };
    return requester === respondent
      ? { ok: false, code: 'SELF_ANSWER' }
      : { ok: true, requester, respondent };
  }

  /* ───────────────────── 記録 ───────────────────── */

  async function audit(action, detail) {
    if (!db) return;
    try {
      await db.collection(AUDIT_COL).add({
        action: String(action || ""), at: new Date(), ...(detail || {})
      });
    } catch (e) { /* 記録に失敗しても本筋は止めない */ }
  }

  /* 同じ人かもしれない別番号が見つかったときの記録。
     ここでは絶対に統合しない。運営が中身（EMUER・投稿・Quest・ギルド・
     星空・公式パス・Membership・ウォレット・実績）を見て決める。 */
  async function flagDuplicate(info) {
    if (!db) return null;
    const a = String((info && info.spid) || "");
    const b = String((info && info.otherSpid) || "");
    /* 同じ組み合わせを何度も積まない。IDは並び順を固定して作る。 */
    const pair = [a, b].sort().join("__");
    const id = crypto.createHash("sha256")
      .update(pair + "|" + String((info && info.reason) || "")).digest("hex").slice(0, 32);
    try {
      const ref = db.collection(DUP_COL).doc(id);
      const snap = await ref.get();
      const now = new Date();
      if (snap.exists) {
        await ref.set({ lastSeenAt: now, seenCount: (Number((snap.data() || {}).seenCount) || 1) + 1 }, { merge: true });
        return id;
      }
      await ref.set({
        id,
        spid: a, otherSpid: b,
        reason: String((info && info.reason) || "unknown"),
        detail: String((info && info.detail) || "").slice(0, 400),
        status: "pending_review",     // 運営が見るまでこのまま
        seenCount: 1,
        createdAt: now, lastSeenAt: now
      });
      await audit("duplicate.flagged", { spid: a, otherSpid: b, reason: (info && info.reason) || "" });
      return id;
    } catch (e) {
      console.warn("SchoolPark ID: 重複候補を記録できませんでした:", e.message);
      return null;
    }
  }

  /* ───────────────────── 発行と解決 ───────────────────── */

  /**
   * 認証済みの uid から SchoolPark ID を出す。無ければ一度だけ作る。
   *
   * ログインのたびに呼ばれる前提なので、
   *   - すでにある人は「読むだけ」で終わる（書き込みをしない）
   *   - 無い人だけ取引（トランザクション）で作る
   * 同時に何本来ても、認証情報1つにつき番号は1つしか生まれない。
   * これは sp_auth_links の文書が「一度しか作れない」ことで担保する。
   */
  async function resolveForUid(uid, opts) {
    const o = opts || {};
    if (!db) throw new Error("NO_DB");
    const u = String(uid || "").trim();
    if (!u) throw new Error("BAD_UID");

    const linkId = linkIdFor("fb", u);
    const linkRef = db.collection(LINK_COL).doc(linkId);
    const accRef = db.collection(ACCOUNT_COL).doc(u);

    /* ウォレットで入ってきた場合の「このアドレスは誰のものか」。

       uid が "wallet:0x…" になるのは /api/auth/wallet だけで、
       そこは署名（personal_sign）で所有を確かめてから custom token を出す。
       つまり、このアドレスの持ち主であることは確認済み。

       そのアドレスがすでにどこかの SchoolPark ID に連携されているなら、
       新しい番号を作らずに、そちらへ合流する。
       これが無いと「LINEで作ってウォレットを連携した人」が、
       次にウォレットで入ったときに別の番号になってしまう。 */
    const uidWalletAddress = u.indexOf("wallet:") === 0 ? lower(u.slice("wallet:".length)) : "";
    const walletLinkRef = isAddress(uidWalletAddress)
      ? db.collection(LINK_COL).doc(linkIdFor("wallet", uidWalletAddress))
      : null;

    // ふだんの道。すでに番号がある人は、ここで終わる。
    const existing = await linkRef.get();
    if (existing.exists) {
      const spid = String((existing.data() || {}).spid || "");
      if (!isSchoolParkId(spid)) throw new Error("CORRUPT_AUTH_LINK");
      const accFast = await safeAccount(u);
      if (accFast && isSchoolParkId(accFast.spid) && accFast.spid !== spid) {
        await flagDuplicate({
          spid, otherSpid: accFast.spid, reason: "uid-account-spid-mismatch",
          detail: "ches_accounts と sp_auth_links の SchoolPark ID が一致しません。"
        });
        throw new Error("IDENTITY_REVIEW_REQUIRED");
      }
      const identity = await readIdentity(spid);
      if (identity) {
        await upgradeGuestLink(spid, identity, existing.data() || {}, o.signInProvider).catch(() => {});
        if (o.strict === true && (identity.status === "disabled" || identity.duplicateReview)) {
          throw new Error("IDENTITY_REVIEW_REQUIRED");
        }
        return { spid, identity, isNew: false };
      }
      // 番号の本体が無い（途中で落ちた）。下の取引で直す。
    }
    if (o.create === false) return null;

    let out = null;
    let lastError = null;
    let mismatchConflict = null;
    for (let attempt = 0; attempt < 3 && !out; attempt += 1) {
      try {
        out = await db.runTransaction(async (tx) => {
          /* 取引の中では「読む」を全部先に済ませる（Firestore の決まり）。 */
          const lSnap = await tx.get(linkRef);
          const aSnap = await tx.get(accRef);
          const verifiedSnap = await tx.get(db.collection('ches_verified_accounts').doc(u));
          const wSnap = walletLinkRef ? await tx.get(walletLinkRef) : null;
          const account = aSnap.exists ? (aSnap.data() || {}) : null;

          if (lSnap.exists && !isSchoolParkId((lSnap.data() || {}).spid)) {
            throw new Error("CORRUPT_AUTH_LINK");
          }
          const linkSpid = lSnap.exists ? String((lSnap.data() || {}).spid || "") : "";
          const accSpid = (account && isSchoolParkId(account.spid)) ? String(account.spid) : "";
          const walletSpid = (wSnap && wSnap.exists && isSchoolParkId((wSnap.data() || {}).spid)) ? String((wSnap.data() || {}).spid) : "";
          if (linkSpid && accSpid && linkSpid !== accSpid) {
            mismatchConflict = { spid: linkSpid, otherSpid: accSpid, reason: "uid-account-spid-mismatch" };
            return { conflict: true };
          }
          if (walletSpid && accSpid && walletSpid !== accSpid) {
            mismatchConflict = { spid: walletSpid, otherSpid: accSpid, reason: "wallet-account-spid-mismatch" };
            return { conflict: true };
          }

          let spid = linkSpid;
          /* 途中まで進んで落ちた分を拾う（ches_accounts には書けたが
             逆引きを作れなかった、など）。作り直すと番号が増えてしまう。 */
          if (!spid && accSpid) spid = accSpid;
          /* 署名で確かめたウォレットが、すでにどこかの番号のものなら、そこへ合流する。 */
          if (!spid && walletSpid) spid = walletSpid;
          const minted = !spid;
          if (minted) spid = newSchoolParkId();

          const idRef = db.collection(ID_COL).doc(spid);
          const iSnap = await tx.get(idRef);
          if (minted && iSnap.exists) throw new Error("ID_COLLISION");   // 作り直す

          const now = Date.now();
          const prev = iSnap.exists ? (iSnap.data() || {}) : null;
          const provider = providerOf(u, account, o.signInProvider);
          const links = Array.isArray(prev && prev.links) ? prev.links.slice() : [];
          if (!links.some((l) => l && l.linkId === linkId)) {
            links.push({
              linkId, kind: "fb", provider,
              label: PROVIDER_LABEL[provider] || provider,
              subject: u, linkedAt: now, linkedBy: o.linkedBy || "login"
            });
          }
          const addresses = mergeLists(prev && prev.addresses, addressesFromAccount(account));

          if (!lSnap.exists) {
            /* create は「すでにあれば必ず失敗する」。
               同時に2本走っても、番号が2つ生まれることはない。 */
            tx.create(linkRef, {
              linkId, kind: "fb", provider, subject: u, spid,
              linkedAt: new Date(), linkedBy: o.linkedBy || "login"
            });
          }
          tx.set(idRef, {
            spid,
            version: 1,
            status: (prev && prev.status) || "active",
            primaryUid: (prev && prev.primaryUid) || u,
            links, addresses,
            createdAt: (prev && prev.createdAt) || now,
            updatedAt: now
          }, { merge: true });

          /* ches_accounts へ控えを書く。Firestore のルールが
             「この番号は自分のものか」を見るのに使う。
             まだ記録が無い人には作らない（walletAddress の無い
             欠けた記録ができると、APIが本人を確認できなくなるため）。 */
          if (aSnap.exists && String(account.spid || "") !== spid) {
            tx.set(accRef, { spid, spidLinkedAt: now }, { merge: true });
            tx.set(db.collection("ches_verified_accounts").doc(u), { spid, passportBindingVersion:1 }, { merge: true });
          }
          if (verifiedSnap.exists) {
            tx.set(db.collection('ches_verified_accounts').doc(u), {spid,passportBindingVersion:1}, {merge:true});
            for (const address of addressesFromAccount(verifiedSnap.data())) {
              tx.set(db.collection('ches_wallets').doc(address), {uid:u,address,spid,passportBindingVersion:1}, {merge:true});
            }
          }

          return { spid, isNew: minted, account };
        });
      } catch (e) {
        lastError = e;
        if (String(e && e.message) === "CORRUPT_AUTH_LINK") throw e;
        if (String(e && e.message) === "ID_COLLISION") continue;   // 番号を引き直す
        /* 同時に作られた（create が負けた）ときは、読み直して合流する。
           読み直しにも失敗したときは、番号を作らずに失敗として返す。
           通信の不調で新しいパスポートが生まれないようにするため。 */
        try {
          const again = await linkRef.get();
          if (again.exists) {
            const spid = String((again.data() || {}).spid || "");
            if (isSchoolParkId(spid)) { out = { spid, isNew: false, account: null }; break; }
          }
        } catch (readError) { /* 下の throw で失敗として返す */ }
        if (attempt >= 2) throw e;
      }
    }
    if (out && out.conflict && mismatchConflict) {
      await flagDuplicate({
        ...mismatchConflict,
        detail: "既存台帳の SchoolPark ID に不整合が見つかったため発行を停止しました。"
      });
      throw new Error("IDENTITY_REVIEW_REQUIRED");
    }
    if (!out) throw (lastError || new Error("RESOLVE_FAILED"));

    if (out.isNew) await audit("identity.issued", { spid: out.spid, uid: u });

    /* ウォレットで入った人は、その実アドレスも
       「この番号のもの」として登録しておく。

       すでに登録済みなら何もしない。ここを毎回走らせると、
       ログインのたびに取引がもう1本増える（ふだんの道を重くしない）。
       登録に失敗しても入場は止めない。 */
    let identity = await readIdentity(out.spid);
    const acc = out.account || (await safeAccount(u));
    const real = lower(acc && acc.walletAddress);
    const alreadyLinked = !!(identity && Array.isArray(identity.links)
      && identity.links.some((l) => l && l.kind === "wallet" && l.subject === real));
    if (real && isAddress(real) && u.indexOf("wallet:") === 0 && !alreadyLinked) {
      try {
        await registerWalletLink(out.spid, real, { source: "wallet-login" });
        identity = await readIdentity(out.spid);
      } catch (e) { /* 重複候補は registerWalletLink が記録済み */ }
    }
    if (o.strict === true && (!identity || identity.status === "disabled" || identity.duplicateReview)) {
      throw new Error("IDENTITY_REVIEW_REQUIRED");
    }
    return { spid: out.spid, identity, isNew: !!out.isNew };
  }

  async function safeAccount(uid) {
    try {
      const s = await db.collection(ACCOUNT_COL).doc(uid).get();
      return s.exists ? (s.data() || null) : null;
    } catch (e) { return null; }
  }

  /**
   * ウォレットアドレスをこの番号のものとして登録する。
   * 署名で所有を確かめたあとにだけ呼ぶこと（ここでは署名を見ない）。
   *
   * すでに別の番号のものなら、横取りせずに断る。
   * 断ったことは重複候補として残す（同じ人の可能性があるため）。
   */
  async function registerWalletLink(spid, address, opts) {
    const o = opts || {};
    if (!db) throw new Error("NO_DB");
    if (!isSchoolParkId(spid)) throw new Error("BAD_SPID");
    const addr = lower(address);
    if (!isAddress(addr)) throw new Error("BAD_ADDRESS");

    const linkId = linkIdFor("wallet", addr);
    const linkRef = db.collection(LINK_COL).doc(linkId);
    const idRef = db.collection(ID_COL).doc(spid);

    let conflict = null;
    const result = await db.runTransaction(async (tx) => {
      const lSnap = await tx.get(linkRef);
      const iSnap = await tx.get(idRef);
      if (!iSnap.exists) throw new Error("IDENTITY_NOT_FOUND");

      if (lSnap.exists) {
        const owner = String((lSnap.data() || {}).spid || "");
        if (owner !== spid) { conflict = owner; return { ok: false, owner }; }
        /* 自分のもの。名義だけ確実に載せておく。 */
        const cur = iSnap.data() || {};
        tx.set(idRef, {
          addresses: mergeLists(cur.addresses, [addr]), updatedAt: Date.now()
        }, { merge: true });
        return { ok: true, already: true };
      }

      const now = Date.now();
      const cur = iSnap.data() || {};
      const links = Array.isArray(cur.links) ? cur.links.slice() : [];
      if (!links.some((l) => l && l.linkId === linkId)) {
        links.push({
          linkId, kind: "wallet", provider: "wallet", label: "連携ウォレット",
          subject: addr, linkedAt: now, linkedBy: o.source || "link"
        });
      }
      tx.create(linkRef, {
        linkId, kind: "wallet", provider: "wallet", subject: addr, spid,
        linkedAt: new Date(), linkedBy: o.source || "link"
      });
      tx.set(idRef, {
        links, addresses: mergeLists(cur.addresses, [addr]), updatedAt: now
      }, { merge: true });
      return { ok: true, already: false };
    });

    if (!result.ok) {
      await flagDuplicate({
        spid, otherSpid: conflict, reason: "wallet-already-linked",
        detail: "ウォレット " + addr + " はすでに別の SchoolPark ID のものです。"
      });
      const err = new Error("WALLET_LINKED_TO_OTHER");
      err.otherSpid = conflict;
      throw err;
    }
    if (!result.already) {
      await audit("wallet.linked", { spid, address: addr, source: o.source || "link" });
      passCache.delete(spid);
    }
    return { spid, address: addr, already: !!result.already };
  }

  /* ───────────────────── ログイン方法を足す ───────────────────── */

  /**
   * 引換券を出す。いま入っている SchoolPark ID に紐づく、
   * 10分だけ有効な1回きりの券。
   *
   * 券だけでは何もできない。使うときにも、足そうとしている
   * ログイン方法の正式な認証（Firebase の ID トークン）が要る。
   */
  /* 12/1 はじめての冒険：ゲスト（匿名）で作ったパスポートを、同じ uid のまま Google・メールへ格上げしたとき、
     「入り方」の呼び名をゲストから Google・メールへ書き直す（番号・uid・ほかのつながりは変えない）。 */
  async function upgradeGuestLink(spid, identity, link, signInProvider) {
    if (String(link.provider || "") !== "anonymous") return;
    const now = providerOf(link.subject, null, signInProvider);
    if (!now || now === "anonymous" || now === "unknown") return;
    await db.collection(LINK_COL).doc(String(link.linkId || linkIdFor("fb", link.subject))).set({ provider: now }, { merge: true });
    const links = (Array.isArray(identity.links) ? identity.links : []).map((l) =>
      l && l.kind === "fb" && l.subject === link.subject && l.provider === "anonymous" ? { ...l, provider: now, label: PROVIDER_LABEL[now] || now } : l);
    await db.collection(ID_COL).doc(spid).set({ links, updatedAt: Date.now() }, { merge: true });
    identity.links = links;
  }

  async function issueLinkTicket(spid, uid, opts) {
    if (!db) throw new Error("NO_DB");
    if (!isSchoolParkId(spid)) throw new Error("BAD_SPID");
    const rec = await readIdentity(spid);
    if (!rec) throw new Error("IDENTITY_NOT_FOUND");
    if (rec.status === "disabled" || rec.duplicateReview) throw new Error("IDENTITY_REVIEW_REQUIRED");
    if (opts && opts.enforceLimit === true) {
      const fbCount = (Array.isArray(rec.links) ? rec.links : []).filter((l) => l && l.kind === "fb").length;
      if (fbCount >= MAX_LOGIN_LINKS) throw new Error("LINK_LIMIT_REACHED");
    }
    const ticket = crypto.randomBytes(24).toString("hex");
    const now = Date.now();
    await db.collection(TICKET_COL).doc(ticket).set({
      ticket, spid, issuedForUid: String(uid || ""),
      createdAt: now, expiresAt: now + TICKET_TTL_MS, usedAt: null
    });
    await audit("link.ticket.issued", { spid, uid: String(uid || "") });
    return { ticket, spid, expiresAt: new Date(now + TICKET_TTL_MS).toISOString(), expiresInMs: TICKET_TTL_MS };
  }

  /**
   * 引換券を使って、いま認証した方法を既存の SchoolPark ID に足す。
   *
   * 断る場合:
   *   - 券が無い・期限切れ・使用済み
   *   - その認証情報が、すでに別の SchoolPark ID のものになっている
   *     （＝勝手に付け替えない。重複候補として記録して運営が見る）
   */
  async function completeLinkWithTicket(ticketId, uid, opts) {
    const o = opts || {};
    if (!db) throw new Error("NO_DB");
    const t = String(ticketId || "").trim();
    const u = String(uid || "").trim();
    if (!t || !u) throw new Error("MISSING_PARAMS");

    const ticketRef = db.collection(TICKET_COL).doc(t);
    const linkId = linkIdFor("fb", u);
    const linkRef = db.collection(LINK_COL).doc(linkId);
    const accRef = db.collection(ACCOUNT_COL).doc(u);

    let conflict = null;
    const res = await db.runTransaction(async (tx) => {
      const tSnap = await tx.get(ticketRef);
      if (!tSnap.exists) throw new Error("TICKET_NOT_FOUND");
      const ticket = tSnap.data() || {};
      if (ticket.usedAt) throw new Error("TICKET_USED");
      if (Number(ticket.expiresAt) <= Date.now()) throw new Error("TICKET_EXPIRED");
      const spid = String(ticket.spid || "");
      if (!isSchoolParkId(spid)) throw new Error("TICKET_BROKEN");

      const idRef = db.collection(ID_COL).doc(spid);
      const lSnap = await tx.get(linkRef);
      const iSnap = await tx.get(idRef);
      const aSnap = await tx.get(accRef);
      const verifiedSnap = await tx.get(db.collection('ches_verified_accounts').doc(u));
      if (!iSnap.exists) throw new Error("IDENTITY_NOT_FOUND");
      const cur = iSnap.data() || {};
      if (cur.status === "disabled" || cur.duplicateReview) throw new Error("IDENTITY_REVIEW_REQUIRED");

      if (lSnap.exists) {
        const owner = String((lSnap.data() || {}).spid || "");
        if (owner !== spid) { conflict = owner; return { ok: false, spid, owner }; }
        tx.set(ticketRef, { usedAt: Date.now(), usedByUid: u }, { merge: true });
        return { ok: true, spid, already: true };
      }

      const fbCount = (Array.isArray(cur.links) ? cur.links : []).filter((l) => l && l.kind === "fb").length;
      if (fbCount >= MAX_LOGIN_LINKS) throw new Error("LINK_LIMIT_REACHED");

      const account = aSnap.exists ? (aSnap.data() || {}) : null;
      if (verifiedSnap.exists) for (const address of addressesFromAccount(verifiedSnap.data())) {
        tx.set(db.collection('ches_wallets').doc(address), {uid:u,address,spid,passportBindingVersion:1}, {merge:true});
      }
      const now = Date.now();
      const provider = providerOf(u, account, o.signInProvider);
      const links = Array.isArray(cur.links) ? cur.links.slice() : [];
      links.push({
        linkId, kind: "fb", provider,
        label: PROVIDER_LABEL[provider] || provider,
        subject: u, linkedAt: now, linkedBy: "link-ticket"
      });

      tx.create(linkRef, {
        linkId, kind: "fb", provider, subject: u, spid,
        linkedAt: new Date(), linkedBy: "link-ticket"
      });
      tx.set(idRef, {
        links,
        addresses: mergeLists(cur.addresses, addressesFromAccount(account)),
        updatedAt: now
      }, { merge: true });
      if (aSnap.exists && String((account || {}).spid || "") !== spid) {
        tx.set(accRef, { spid, spidLinkedAt: now }, { merge: true });
        tx.set(db.collection("ches_verified_accounts").doc(u), { spid, passportBindingVersion:1 }, { merge: true });
      }
      tx.set(ticketRef, { usedAt: now, usedByUid: u }, { merge: true });
      return { ok: true, spid, already: false };
    });

    if (!res.ok) {
      await flagDuplicate({
        spid: res.spid, otherSpid: conflict, reason: "auth-already-linked",
        detail: "このログイン方法は、すでに別の SchoolPark ID のものです。"
      });
      await audit("link.refused", { spid: res.spid, otherSpid: conflict, uid: u });
      const err = new Error("AUTH_LINKED_TO_OTHER");
      err.otherSpid = conflict;
      err.spid = res.spid;
      throw err;
    }
    if (!res.already) {
      await audit("link.completed", { spid: res.spid, uid: u });
      passCache.delete(res.spid);
    }

    /* ウォレットで入った方法を足した場合は、その実アドレスも登録する。 */
    const acc = await safeAccount(u);
    const real = lower(acc && acc.walletAddress);
    if (real && isAddress(real) && u.indexOf("wallet:") === 0) {
      try { await registerWalletLink(res.spid, real, { source: "link-ticket" }); } catch (e) {}
    }

    const identity = await readIdentity(res.spid);
    return { spid: res.spid, identity, already: !!res.already };
  }

  /* ───────────────────── 公式パス ───────────────────── */

  /**
   * この SchoolPark ID が公式パスを持っているか。
   *
   * 番号にぶら下がっている名義（連携済みウォレット・walletAddress・
   * chesAddress）を全部見る。いまウォレットを繋いでいなくても、
   * 一度でも正式に連携していれば当たる。
   */
  async function holdsOfficialPass(spid, options = {}) {
    if (!db || !isSchoolParkId(spid)) return false;
    const hit = passCache.get(spid);
    if (!options.live && hit && hit.expiresAt > Date.now()) return hit.value;

    let value = false;
    try {
      const identity = await readIdentity(spid);
      const addresses = (identity && Array.isArray(identity.addresses)) ? identity.addresses : [];
      const seen = {};
      outer:
      for (const base of addresses) {
        for (const form of addressForms(base, ethers)) {
          if (!form || seen[form]) continue;
          seen[form] = true;
          const p = await db.collection(PASS_COL).doc(form).get();
          /* City の入場（live）だけは、第二弾をいまも持っているかを確かめてから */
          if (p.exists && (!options.live || !passHolders.isPass2(p) || await passHolders(db, { identity: { readIdentity } }).holds(form, options.trouble))) { value = true; break outer; }
        }
      }
    } catch (e) {
      console.warn("SchoolPark ID: 公式パスを読めませんでした:", e.message);
      if (options.trouble) options.trouble();
      return false;   // 読めないときは「持っている」とはしない（旧判定が別に走る）
    }
    if (!options.live) passCache.set(spid, { value, expiresAt: Date.now() + PASS_CACHE_MS });
    return value;
  }

  /* uid から。入場判定はこれを旧判定と OR で使う（旧判定は消さない）。 */
  async function holdsOfficialPassForUid(uid, options) {
    const spid = await findByUid(uid);
    if (!spid) return false;
    return holdsOfficialPass(spid, options);
  }

  function forget(spid) { if (spid) passCache.delete(spid); }
  if (db) passHolders.onChange(db, forget);   // 一覧が変わったら、覚え置きを消す

  /* ───────────────────── 運営が見るもの ───────────────────── */

  /* 画面へ返す形。他人の情報は入れない。 */
  function publicView(identity) {
    if (!identity) return null;
    const links = (Array.isArray(identity.links) ? identity.links : []).map(function (l) {
      return {
        kind: l.kind || "", provider: l.provider || "",
        label: l.label || PROVIDER_LABEL[l.provider] || l.provider || "",
        /* ウォレットは本人のものなので出す。LINE/Google の内部IDは出さない。 */
        address: l.kind === "wallet" ? String(l.subject || "") : "",
        linkedAt: l.linkedAt || 0
      };
    });
    return {
      schoolParkId: identity.spid,
      createdAt: identity.createdAt || 0,
      status: identity.status || "active",
      links,
      addresses: Array.isArray(identity.addresses) ? identity.addresses : [],
      duplicateReview: !!identity.duplicateReview
    };
  }

  async function listDuplicates(limit) {
    if (!db) return [];
    const snap = await db.collection(DUP_COL).limit(Math.min(500, Number(limit) || 100)).get();
    const rows = [];
    snap.forEach(function (d) {
      const v = d.data() || {};
      rows.push({
        id: d.id, spid: v.spid || "", otherSpid: v.otherSpid || "",
        reason: v.reason || "", detail: v.detail || "",
        status: v.status || "pending_review",
        seenCount: Number(v.seenCount) || 1,
        createdAt: v.createdAt && v.createdAt.toDate ? v.createdAt.toDate().toISOString() : null
      });
    });
    rows.sort(function (a, b) { return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });
    return rows;
  }

  /* この番号について、サーバーが何を見ているかをそのまま返す（運営用）。 */
  async function whois(query) {
    const q = query || {};
    let spid = isSchoolParkId(q.spid) ? String(q.spid) : null;
    if (!spid && q.uid) spid = await findByUid(q.uid);
    if (!spid && q.address) spid = await findByAddress(q.address);
    if (!spid) return { found: false, spid: null };
    const identity = await readIdentity(spid);
    const hasPass = await holdsOfficialPass(spid);
    return { found: !!identity, spid, identity, hasOfficialPass: hasPass };
  }

  /* ───────────────────── 既存ユーザーの移行 ───────────────────── */

  /**
   * 既存の ches_accounts に SchoolPark ID を割り当てる。
   *
   * 既定は空打ち（dryRun）。何件に何をすることになるのかを先に見るためのもの。
   * 何度実行しても同じ結果になる（すでに番号がある人には触らない）。
   *
   * ここでは既存データを一切動かさない。
   *   - walletAddress / chesAddress はそのまま
   *   - 投稿・Quest・ギルド・星空・EMUER・公式パスもそのまま
   *   - 追加されるのは「この記録はこの番号のもの」という紐づけだけ
   */
  async function backfill(opts) {
    const o = opts || {};
    const dryRun = o.dryRun !== false;
    const limit = Math.min(5000, Number(o.limit) || 2000);
    if (!db) throw new Error("NO_DB");

    const snap = await db.collection(ACCOUNT_COL).limit(limit).get();
    const out = { dryRun, scanned: snap.size, alreadyHasId: 0, wouldIssue: 0, issued: 0, failed: 0, errors: [] };
    for (const doc of snap.docs) {
      const uid = doc.id;
      const data = doc.data() || {};
      if (isSchoolParkId(data.spid)) { out.alreadyHasId += 1; continue; }
      const found = await findByUid(uid);
      if (found) { out.alreadyHasId += 1; continue; }
      out.wouldIssue += 1;
      if (dryRun) continue;
      try {
        await resolveForUid(uid, { linkedBy: "backfill" });
        out.issued += 1;
      } catch (e) {
        out.failed += 1;
        if (out.errors.length < 20) out.errors.push({ uid, error: e.message });
      }
    }
    return out;
  }

  /* ══════════════════════════════════════════════════════════
     いまの人数

     「SchoolPark と Emu を何人が使っているか」を出す場所が無かった。
     管理画面の会員一覧は有料の契約（emu_subscriptions）しか数えないので、
     無料で使っている人が一人も入らない。

     数えるのに全件は読まない。count() は、読んだ件数ではなく
     索引の1000件ごとに1読み取りとして数えられる。数百人のうちは
     どの数字も1読み取りで済む。前に1日の読み取り枠を使い切ったことが
     あるので、ここは必ず count() を使うこと。

     絞り込みは、どれも1つの欄だけにしてある。2つ以上を組み合わせると
     索引を別に作ることになり、作るまで数えられなくなる。
     ══════════════════════════════════════════════════════════ */

  /* その月のはじまり（日本時間）。月の数は日本時間で切る。
     UTC で切ると、毎月1日の朝9時までが先月に入ってしまう。 */
  function jstMonthStart(now) {
    const t = Number(now) || Date.now();
    const jst = new Date(t + 9 * 3600 * 1000);
    return Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), 1) - 9 * 3600 * 1000;
  }

  async function countOf(query) {
    /* count() を持たない繋ぎ先（古い版・試験用）でも落ちないようにする。 */
    if (query && typeof query.count === "function") {
      const snap = await query.count().get();
      const d = (snap && typeof snap.data === "function") ? snap.data() : null;
      return Math.max(0, Number((d && d.count) || 0));
    }
    const snap = await query.get();
    return Math.max(0, Number((snap && snap.size) || 0));
  }

  async function headcount(now) {
    if (!db) throw new Error("NO_DB");
    const at = Number(now) || Date.now();
    const since = jstMonthStart(at);
    const ids = db.collection(ID_COL);
    const [accounts, passports, passportsThisMonth, invited, invitedThisMonth] =
      await Promise.all([
        countOf(db.collection(ACCOUNT_COL)),
        countOf(ids),
        countOf(ids.where("createdAt", ">=", since)),
        /* 招待から来た人。Firestore に「この欄があるか」で絞る道は無いので、
           文字列として空より大きいもの＝入っているもの、で絞る。 */
        countOf(ids.where("invitedBySpid", ">", "")),
        countOf(ids.where("invitedAt", ">=", since))
      ]);
    return {
      accounts, passports, passportsThisMonth, invited, invitedThisMonth,
      since, countedAt: at
    };
  }

  /* ══════════════════════════════════════════════════════════
     招待リンク（一般クエスト #005）

     クエストの判定は「そのパスポートが、クエストを受けた日より後に
     発行されたものか」を運営が照合する決まりになっている。
     名前で突き合わせるのは手間だし、同姓同名で間違う。

     合言葉つきのリンクから入ってパスポートができたら、その場で
     「誰の招待か」と「いつできたか」を残す。運営は日付を比べるだけで済む。

     できないことも書いておく。
       ・同じ人が LINE と Google で入れば別の番号になる（この仕組みの
         前提。identity.js の頭に書いたとおり、勝手に統合しない）。
         つまり自作自演は機械では見分けられない。数えるだけにして、
         認めるかどうかは運営が決める。
       ・「相手が自分で決めて発行した」ことは証明できない。
         リンクが踏まれたことしか分からない。
     ══════════════════════════════════════════════════════════ */

  /* その人の合言葉。無ければ一度だけ作る。何度呼んでも増えない。
     逆引き（合言葉→番号）は sp_invite_codes、
     順引き（番号→合言葉）は sp_identities.inviteCode に置く。 */
  async function inviteCodeFor(spid) {
    if (!db) throw new Error("NO_DB");
    if (!isSchoolParkId(spid)) throw new Error("BAD_SPID");
    const idRef = db.collection(ID_COL).doc(spid);
    const snap = await idRef.get();
    if (!snap.exists) throw new Error("IDENTITY_NOT_FOUND");
    const cur = snap.data() || {};
    if (isInviteCode(cur.inviteCode)) return String(cur.inviteCode);

    /* 合言葉がぶつかったら引き直す。tx.create は既にあれば失敗するので、
       先に居た人のものを上書きしない。 */
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newInviteCode();
      try {
        await db.runTransaction(async (tx) => {
          const codeRef = db.collection(INVITE_COL).doc(code);
          const [cSnap, iSnap] = await Promise.all([tx.get(codeRef), tx.get(idRef)]);
          if (cSnap.exists) throw new Error("CODE_TAKEN");
          const now = iSnap.data() || {};
          /* 待っているあいだに別の呼び出しが作っていたら、そちらを使う。 */
          if (isInviteCode(now.inviteCode)) throw new Error("ALREADY_MADE");
          tx.create(codeRef, { code, spid, total: 0, createdAt: new Date() });
          tx.set(idRef, { inviteCode: code, updatedAt: Date.now() }, { merge: true });
        });
        return code;
      } catch (e) {
        const why = String(e && e.message);
        if (why === "ALREADY_MADE") {
          const again = await idRef.get();
          const made = String(((again.exists && again.data()) || {}).inviteCode || "");
          if (isInviteCode(made)) return made;
        }
        if (why !== "CODE_TAKEN" && why !== "ALREADY_MADE") throw e;
      }
    }
    throw new Error("INVITE_CODE_FAILED");
  }

  /* 合言葉から、招待した人の番号を引く。 */
  async function inviterOf(code) {
    if (!db || !isInviteCode(code)) return null;
    const snap = await db.collection(INVITE_COL).doc(String(code).trim().toUpperCase()).get();
    if (!snap.exists) return null;
    const spid = String((snap.data() || {}).spid || "");
    return isSchoolParkId(spid) ? spid : null;
  }

  /* 招待を1件書き残す。番号ができた直後にだけ呼ぶ。

     同じ相手は一度しか数えない（invited/{相手の番号} を create するので、
     二度目は失敗する）。自分で自分を招待したことにはできない。 */
  async function recordInvite(code, newSpid, opts) {
    const o = opts || {};
    if (!db) return { ok: false, reason: "NO_DB" };
    const key = String(code || "").trim().toUpperCase();
    if (!isInviteCode(key)) return { ok: false, reason: "BAD_CODE" };
    if (!isSchoolParkId(newSpid)) return { ok: false, reason: "BAD_SPID" };

    const codeRef = db.collection(INVITE_COL).doc(key);
    const seatRef = codeRef.collection("invited").doc(newSpid);
    const newRef = db.collection(ID_COL).doc(newSpid);
    try {
      return await db.runTransaction(async (tx) => {
        const [cSnap, sSnap, nSnap] = await Promise.all([
          tx.get(codeRef), tx.get(seatRef), tx.get(newRef)
        ]);
        if (!cSnap.exists) return { ok: false, reason: "UNKNOWN_CODE" };
        const inviter = String((cSnap.data() || {}).spid || "");
        if (!isSchoolParkId(inviter)) return { ok: false, reason: "UNKNOWN_CODE" };
        if (inviter === newSpid) return { ok: false, reason: "SELF" };
        if (sSnap.exists) return { ok: false, reason: "ALREADY", inviter };
        if (!nSnap.exists) return { ok: false, reason: "IDENTITY_NOT_FOUND" };
        /* すでに別の人の招待で数えてあるなら、上書きしない。 */
        const already = String((nSnap.data() || {}).invitedByCode || "");
        if (already && already !== key) return { ok: false, reason: "ALREADY_INVITED", inviter };

        const now = new Date();
        tx.create(seatRef, { spid: newSpid, code: key, inviter, createdAt: now });
        tx.set(codeRef, {
          total: Math.max(0, Number((cSnap.data() || {}).total || 0)) + 1, updatedAt: now
        }, { merge: true });
        tx.set(newRef, {
          invitedByCode: key, invitedBySpid: inviter,
          invitedAt: now.getTime(), invitedVia: o.via || "link", updatedAt: Date.now()
        }, { merge: true });
        return { ok: true, inviter };
      });
    } catch (e) {
      /* 招待を数えられなくても、パスポートの発行そのものは止めない。 */
      return { ok: false, reason: "RECORD_FAILED", error: e.message };
    }
  }

  /* その人が招待した相手の一覧。since を渡すと、それより後にできたものだけ。
     クエストの判定は「受けた日より後か」なので、since に tookAt を入れる。 */
  async function invitesOf(spid, since) {
    if (!db) throw new Error("NO_DB");
    if (!isSchoolParkId(spid)) throw new Error("BAD_SPID");
    const idSnap = await db.collection(ID_COL).doc(spid).get();
    const code = String(((idSnap.exists && idSnap.data()) || {}).inviteCode || "");
    if (!isInviteCode(code)) return { code: "", total: 0, since: Number(since) || 0, invited: [] };
    const snap = await db.collection(INVITE_COL).doc(code)
      .collection("invited").limit(500).get();
    const from = Number(since) || 0;
    const rows = snap.docs.map((d) => {
      const r = d.data() || {};
      return { spid: String(r.spid || d.id), createdAt: millisOf(r.createdAt) };
    });
    return {
      code,
      total: rows.length,
      since: from,
      invited: rows.filter((r) => !from || r.createdAt > from)
        .sort((a, b) => a.createdAt - b.createdAt)
    };
  }

  return {
    // 番号そのもの
    newSchoolParkId, isSchoolParkId, linkIdFor,
    // 解決・発行
    resolveForUid, findByUid, linkedUidsForUid, findByAddress, spidForAddress, addressesForSpid, readIdentity, publicView,
    knowledgeParticipant, knowledgeParticipants,
    // 連携
    issueLinkTicket, completeLinkWithTicket, registerWalletLink,
    // 招待（一般クエスト #005）
    inviteCodeFor, inviterOf, recordInvite, invitesOf, isInviteCode,
    // 公式パス
    holdsOfficialPass, holdsOfficialPassForUid, forget,
    // 運営
    listDuplicates, whois, flagDuplicate, backfill, audit, headcount, jstMonthStart,
    // 定数
    ID_COL, LINK_COL, TICKET_COL, DUP_COL, AUDIT_COL, INVITE_COL, TICKET_TTL_MS
  };
}

function safeEthers() {
  try { return require("ethers"); } catch (e) { return null; }
}

module.exports = {
  createIdentity,
  newSchoolParkId, isSchoolParkId, newInviteCode, isInviteCode,
  linkIdFor, providerOf, addressesFromAccount,
  ID_COL, LINK_COL, TICKET_COL, DUP_COL, AUDIT_COL, INVITE_COL
};
