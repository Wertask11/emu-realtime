"use strict";

/* ───────── お知らせ管理（2027-01-02 創業者）─────────

   統合管理画面の「お知らせ管理」で書いたものを、公式ホームページに出す。
   - 書くのも消すのも、オーナーだけ（requireOwner）。ホームページ側は読むだけ。
   - 置き場所は Firestore の site_news。画面から直接は触れない（rules に書いていない＝閉じている）。
   - 予約投稿は、公開日時が来たら出るだけ。時計で動く仕事は作らない（無料のサーバーは眠るため）。
   - 本文は文字として扱い、HTML は受け取らない。決まった書き方（見出し・箇条書き・URL）だけを形にする。
   - 掲載先は targets に持つ。いま出せるのは公式ホームページだけ。ほかのサービスは、出す側ができてから LIVE_TARGETS に足す。 */

const express = require("express");
const crypto = require("crypto");

const COL = "site_news";
const HOME = "https://school-park-homepage.vercel.app";
const CATEGORIES = { notice: "お知らせ", update: "アップデート", event: "イベント", report: "活動報告", partner: "連携・協業", important: "重要", maintenance: "メンテナンス" };
const SERVICES = { schoolpark: "SchoolPark", emufors: "Emu forS", bridge: "SchoolPark Bridge", inquiry: "Emu Inquiry OS", camellia: "Camellia" };
const TARGETS = { home: "SchoolPark公式ホームページ", emufors: "Emu forS", city: "SchoolParkCity", bridge: "SchoolPark Bridge", inquiry: "Emu Inquiry OS", camellia: "Camellia" };
const LIVE_TARGETS = ["home"];
const STATUSES = ["draft", "public", "hidden"];
const MAX_MEDIA = 8, MAX_LINKS = 5, KEEP_MS = 5 * 60 * 1000;
const MIME = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4" };

/* ホームページに前から書いてあった2件。直したり消したりしたら、Firestore の同じ番号のほうを使う。 */
const FIRST = Object.freeze([
  { id: "phase", title: "2027年1月1日14時12分、新しいEmu forSを公開。福岡でのオフライン事業も始めます", category: "notice", services: ["schoolpark", "emufors"],
    body: "1月1日14時12分、3Dの街が入った新しいEmu forSを公開。探究の窓口と、Emu Inquiry OS（探究の提供・WIL）も、福岡から始めます。学校、企業、自治体や地域の方からのご相談を受け付けています。個別の開催日は決まり次第ご案内します。",
    links: [{ label: "4つの事業へ", url: HOME + "/index.html#business" }], media: [], targets: ["home"], status: "public", pinned: false, publishAt: "2027-01-01T05:12:00.000Z", noDate: false },
  { id: "activity", title: "cafe studio みや美でのCamelliaの店頭紹介", category: "report", services: ["camellia"],
    body: "cafe studio みや美にCamelliaの紹介資料を設置しました。店頭でサービスを知っていただくための取り組みです。",
    links: [{ label: "店舗向け案内", url: HOME + "/camellia-place.html" }], media: [], targets: ["home"], status: "public", pinned: false, publishAt: "2026-12-01T00:00:00.000Z", noDate: true }
]);

const text = (v, max) => String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);
const pick = (v, table) => [...new Set((Array.isArray(v) ? v : []).map(String))].filter(k => Object.hasOwn(table, k));
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function httpsUrl(v) {
  try { const u = new URL(String(v).trim()); return u.protocol === "https:" && !u.username && !u.password && u.href.length <= 600 ? u.href : ""; } catch { return ""; }
}
function youtubeId(v) {
  const m = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]|$)/.exec(String(v).trim());
  return m ? m[1] : "";
}
class BadNews extends Error { constructor(code, message) { super(message); this.code = code; } }

/* 受け取った記事を、決まった形だけにする。ownMedia(url) は、自分たちの置き場のファイルかどうか。 */
function cleanArticle(input, ownMedia = () => false) {
  const b = input && typeof input === "object" ? input : {};
  const status = STATUSES.includes(b.status) ? b.status : "draft";
  const title = text(b.title, 120).replace(/\s*\n\s*/g, " ");
  if (!title) throw new BadNews("TITLE_REQUIRED", "タイトルを入れてください");
  const body = text(b.body, 20000);
  if (status === "public" && !body) throw new BadNews("BODY_REQUIRED", "公開するには、本文を入れてください");
  const category = Object.hasOwn(CATEGORIES, b.category) ? b.category : "notice";
  const targets = pick(b.targets, TARGETS);
  if (status === "public" && !targets.some(t => LIVE_TARGETS.includes(t))) throw new BadNews("TARGET_REQUIRED", "掲載先を選んでください");
  const links = [];
  for (const l of Array.isArray(b.links) ? b.links.slice(0, MAX_LINKS) : []) {
    if (!l || !text(l.url, 700)) continue;
    const url = httpsUrl(l.url);
    if (!url) throw new BadNews("BAD_LINK", "リンクは https:// から始まるアドレスを入れてください");
    links.push({ label: text(l.label, 40).replace(/\n/g, " ") || "くわしく見る", url });
  }
  const media = [];
  for (const m of Array.isArray(b.media) ? b.media.slice(0, MAX_MEDIA) : []) {
    if (!m) continue;
    const alt = text(m.alt, 120).replace(/\n/g, " "), yt = youtubeId(m.url);
    if (yt) { media.push({ type: "youtube", url: "https://www.youtube.com/watch?v=" + yt, alt }); continue; }
    const url = httpsUrl(m.url);
    if (!url || !ownMedia(url) || !["image", "video"].includes(m.type)) throw new BadNews("BAD_MEDIA", "画像か動画を読めませんでした。入れ直してください");
    media.push({ type: m.type, url, alt });
  }
  const at = b.publishAt ? Date.parse(b.publishAt) : NaN;
  if (b.publishAt && !Number.isFinite(at)) throw new BadNews("BAD_DATE", "公開日時を読めませんでした");
  return { title, body, category, services: pick(b.services, SERVICES), targets, links, media, status, pinned: b.pinned === true, noDate: b.noDate === true,
    publishAt: Number.isFinite(at) ? new Date(at).toISOString() : null };
}

/* いま、どこに出ているか（管理画面の印） */
const stateOf = (a, now) => a.status !== "public" ? a.status : Date.parse(a.publishAt) > now ? "scheduled" : "public";
const newest = (a, b) => (b.pinned === true) - (a.pinned === true) || Date.parse(b.publishAt || b.updatedAt || 0) - Date.parse(a.publishAt || a.updatedAt || 0) || (a.id < b.id ? -1 : 1);

/* ───── 本文を形にする。文字はすべて無害にしてから、決まった書き方だけを変える ───── */
function inline(s) {
  return esc(s).replace(/https:\/\/[^\s<>"'「」（）、。]+/g, u => `<a href="${u}" rel="noopener">${u}</a>`);
}
function bodyHtml(body) {
  const out = []; let list = [], para = [];
  const flush = () => {
    if (list.length) out.push("<ul>" + list.map(x => `<li>${inline(x)}</li>`).join("") + "</ul>");
    if (para.length) out.push("<p>" + para.map(inline).join("<br>") + "</p>");
    list = []; para = [];
  };
  for (const raw of String(body || "").split("\n")) {
    const line = raw.trim(), h = /^(?:#{1,3}\s+|■\s*)(.+)$/.exec(line), li = /^(?:[-*]\s+|・\s*)(.+)$/.exec(line);
    if (!line) flush();
    else if (h) { flush(); out.push(`<h2>${inline(h[1])}</h2>`); }
    else if (li) { if (para.length) flush(); list.push(li[1]); }
    else { if (list.length) flush(); para.push(line); }
  }
  flush();
  return out.join("\n");
}
function mediaHtml(m) {
  const cap = m.alt ? `<figcaption>${esc(m.alt)}</figcaption>` : "";
  if (m.type === "youtube") return `<figure><iframe src="https://www.youtube-nocookie.com/embed/${youtubeId(m.url)}" title="${esc(m.alt || "動画")}" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe>${cap}</figure>`;
  if (m.type === "video") return `<figure><video src="${esc(m.url)}" controls playsinline preload="metadata"></video>${cap}</figure>`;
  return `<figure><img src="${esc(m.url)}" alt="${esc(m.alt)}" loading="lazy">${cap}</figure>`;
}
function dateText(a) {
  if (a.noDate || !a.publishAt) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(new Date(a.publishAt)).map(x => [x.type, x.value]));
  return `${p.year}年${p.month}月${p.day}日`;
}
const plain = (body, max) => { const s = String(body || "").replace(/^(?:#{1,3}\s+|■).*$/gm, "").replace(/^(?:[-*]\s+|・\s*)/gm, "").replace(/\s+/g, " ").trim(); return s.length > max ? s.slice(0, max - 1) + "…" : s; };
const cover = a => (a.media || []).find(m => m.type === "image");

/* ホームページに渡す形。下書きの欄・直した人などは渡さない */
function publicRow(a) {
  const c = cover(a);
  return { id: a.id, title: a.title, category: a.category, categoryLabel: CATEGORIES[a.category] || CATEGORIES.notice, services: (a.services || []).map(k => ({ id: k, label: SERVICES[k] })),
    date: dateText(a), publishAt: a.noDate ? null : a.publishAt, pinned: a.pinned === true, excerpt: plain(a.body, 110), image: c ? { url: c.url, alt: c.alt } : null, path: "/news/" + a.id };
}

/* 記事のページ。上と下は、ホームページ（school-park-homepage）と同じ形にそろえる */
function pageHtml(a, { preview = false } = {}) {
  const url = `${HOME}/news/${a.id}`, desc = plain(a.body, 120) || a.title, c = cover(a), img = c ? c.url : HOME + "/sp-social.jpg", first = (a.media || []).slice(0, 1), rest = (a.media || []).slice(1), d = dateText(a);
  const share = "https://x.com/intent/post?text=" + encodeURIComponent(a.title) + "&url=" + encodeURIComponent(url);
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${HOME}/"><title>${esc(a.title)}｜SchoolPark</title>
<link href="/home.css" rel="stylesheet"><link rel="stylesheet" href="/palette.css"><link rel="stylesheet" href="/news.css"><link rel="icon" href="/schoolpark-logo.webp" type="image/webp">
<meta name="description" content="${esc(desc)}">${preview ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta property="og:locale" content="ja_JP"><meta property="og:type" content="article"><meta property="og:site_name" content="SchoolPark"><meta property="og:title" content="${esc(a.title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">
</head><body><a class="skip" href="${url}#main">本文へ</a>
<header><a href="/index.html" class="brand"><img src="/schoolpark-logo.webp" width="48" height="48" alt="" class="official">SchoolPark</a><nav><details class="dropdown"><summary>事業紹介</summary><div><a href="/index.html#business">4つの事業</a><a href="/business-inquiry.html">探究の窓口</a><a href="/business-project.html">Emu Inquiry OS</a><a href="/service-emu.html">Emu forS</a><a href="/service-camellia.html">Camellia</a></div></details><a href="/about.html">SchoolParkとは</a><a href="/partnership.html">連携・協業</a><a href="/news.html">お知らせ</a><a href="/organization.html">運営情報</a><a href="/contact.html">お問い合わせ</a></nav><div class="item"><a class="btn main" href="/index.html#find">授業・教材を探す</a><button id="mobile" aria-label="メニュー" onclick="document.querySelector('dialog').showModal()">☰</button></div></header>
<dialog id="drawer"><nav onclick="this.parentNode.close()"><button aria-label="閉じる">× 閉じる</button><a href="/about.html">SchoolParkとは</a><a href="/index.html#business">事業紹介</a><a href="/partnership.html">連携・協業</a><a href="/news.html">お知らせ</a><a href="/organization.html">運営情報</a><a href="/contact.html">お問い合わせ</a></nav></dialog>
<main class="wrap subpage" id="main"><div class="crumb"><a href="/index.html">ホーム</a>　/　<a href="/news.html">お知らせ</a></div>
<article class="news-article"><p class="news-meta"><span class="chip" data-cat="${esc(a.category)}">${esc(CATEGORIES[a.category] || CATEGORIES.notice)}</span>${d ? `<time datetime="${esc(a.publishAt)}">${d}</time>` : ""}${(a.services || []).map(k => `<span class="news-service">${esc(SERVICES[k])}</span>`).join("")}</p>
<h1>${esc(a.title)}</h1>
${first.map(mediaHtml).join("")}<div class="news-body">${bodyHtml(a.body)}</div>${rest.length ? `<div class="news-media">${rest.map(mediaHtml).join("")}</div>` : ""}
${(a.links || []).length ? `<p class="news-links">${a.links.map(l => `<a class="button" href="${esc(l.url)}" rel="noopener">${esc(l.label)}</a>`).join("")}</p>` : ""}
<p class="news-foot"><a href="/news.html">← お知らせの一覧へ</a><a href="${esc(share)}" target="_blank" rel="noopener">Xで共有する</a></p></article></main>
<footer class="foot"><a href="/index.html" class="brand"><img src="/schoolpark-logo.webp" width="48" height="48" alt="" class="official">SchoolPark</a><div><a href="/about.html">SchoolParkとは</a><a href="/index.html#business">事業紹介</a><a href="/partnership.html">連携・協業</a><a href="/news.html">お知らせ</a><a href="/organization.html">運営情報</a></div><div><a href="/business-inquiry.html">探究の窓口</a><a href="/business-project.html">Emu Inquiry OS</a><a href="/service-emu.html">Emu forS</a><a href="/service-camellia.html">Camellia</a><a href="/infrastructure.html">社会インフラ</a><a href="/contact.html">お問い合わせ</a><a href="https://x.com/DAO_SchoolPark">公式X</a></div><div class="bottom">© SchoolPark<div><a href="/privacy.html">プライバシーポリシー</a><a href="/terms.html">利用規約</a><a href="/legal/tokusho.html">特定商取引法に基づく表記</a></div></div></footer></body></html>`;
}
const MISSING = { id: "", title: "このお知らせは見つかりませんでした", category: "notice", services: [], body: "公開が終わったか、アドレスが変わった可能性があります。", links: [], media: [], noDate: true };

/* 中身が、名のった種類のファイルかどうか */
function realType(buf, mime) {
  const head = buf.subarray(0, 12).toString("latin1");
  return mime === "image/jpeg" ? buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    : mime === "image/png" ? head.startsWith("\x89PNG\r\n\x1a\n")
    : mime === "image/gif" ? /^GIF8[79]a/.test(head)
    : mime === "image/webp" ? head.startsWith("RIFF") && head.slice(8, 12) === "WEBP"
    : mime === "video/mp4" ? head.slice(4, 8) === "ftyp" : false;
}

function createSiteNews({ db, requireOwner, bucket = () => null, now = Date.now, random = () => crypto.randomBytes(5).toString("hex") }) {
  let kept = null;   // 読む回数（Firestore の無料枠）を減らすため、少しの間おぼえておく。書いたらすぐ捨てる
  const prefix = () => { const b = bucket(); return b ? `https://storage.googleapis.com/${b.name}/site-news/` : null; };
  const ownMedia = url => { const p = prefix(); return !!p && url.startsWith(p) && /^[\w.-]+$/.test(url.slice(p.length)); };

  async function all(fresh) {
    if (!fresh && kept && kept.until > now()) return kept.rows;
    const byId = new Map(FIRST.map(a => [a.id, { ...a }]));
    const snap = await db.collection(COL).limit(1000).get();
    snap.forEach(d => { const v = d.data() || {}; if (v.deleted) byId.delete(d.id); else byId.set(d.id, { ...v, id: d.id }); });
    const rows = [...byId.values()].sort(newest);
    kept = { rows, until: now() + KEEP_MS };
    return rows;
  }
  const visible = async () => (await all()).filter(a => stateOf(a, now()) === "public" && (a.targets || []).includes("home"));
  const okId = id => /^[a-z0-9-]{1,40}$/.test(id);
  const fail = (res, e, code) => {
    if (e instanceof BadNews) return res.status(400).json({ error: e.code, message: e.message });
    console.error("お知らせ:", String(e && e.message || e).slice(0, 160));
    return res.status(500).json({ error: code });
  };

  /* ───── 運営 ───── */
  const admin = express.Router();
  admin.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  admin.use(requireOwner);
  admin.use((req, res, next) => db ? next() : res.status(503).json({ error: "DB_UNAVAILABLE" }));
  admin.get("/", async (req, res) => {
    try {
      const t = now(), rows = (await all(true)).map(a => ({ ...a, state: stateOf(a, t), date: dateText(a) }));
      res.json({ rows, categories: CATEGORIES, services: SERVICES, targets: Object.entries(TARGETS).map(([id, label]) => ({ id, label, live: LIVE_TARGETS.includes(id) })), home: HOME });
    } catch (e) { fail(res, e, "NEWS_LIST_FAILED"); }
  });
  admin.post("/preview", (req, res) => {
    try { const a = cleanArticle({ ...req.body, status: "draft", title: req.body && req.body.title || "（タイトル）" }, ownMedia); res.json({ html: pageHtml({ ...a, id: "preview", publishAt: a.publishAt || new Date(now()).toISOString() }, { preview: true }), row: publicRow({ ...a, id: "preview", publishAt: a.publishAt || new Date(now()).toISOString() }) }); }
    catch (e) { fail(res, e, "NEWS_PREVIEW_FAILED"); }
  });
  admin.post("/media", async (req, res) => {
    const { base64, mimeType } = req.body || {};
    if (!Object.hasOwn(MIME, String(mimeType)) || typeof base64 !== "string") return res.status(400).json({ error: "BAD_FILE", message: "JPEG・PNG・WebP・GIF・MP4 を選んでください" });
    const buf = Buffer.from(base64, "base64");
    if (!buf.length || buf.length > 5 * 1024 * 1024) return res.status(413).json({ error: "FILE_TOO_LARGE", message: "1つ5MBまでです。長い動画は YouTube のアドレスを入れてください" });
    if (!realType(buf, mimeType)) return res.status(400).json({ error: "BAD_FILE", message: "ファイルの中身を読めませんでした" });
    try {
      const b = bucket(); if (!b) return res.status(503).json({ error: "STORAGE_UNAVAILABLE", message: "画像の置き場につながりませんでした" });
      const name = `${new Date(now()).toISOString().slice(0, 10)}-${random()}.${MIME[mimeType]}`, file = b.file("site-news/" + name);
      await file.save(buf, { contentType: mimeType, metadata: { cacheControl: "public, max-age=31536000, immutable" } });
      await file.makePublic();
      res.json({ url: prefix() + name, type: mimeType.startsWith("video/") ? "video" : "image" });
    } catch (e) { fail(res, e, "MEDIA_SAVE_FAILED"); }
  });
  /* 新しく書く（番号なし）・直す（番号あり）。baseUpdatedAt が今と違えば、ほかの画面で直されている */
  admin.post(["/", "/:id"], async (req, res) => {
    try {
      const a = cleanArticle(req.body, ownMedia), t = new Date(now()).toISOString(), id = req.params.id || `${t.slice(0, 10).replace(/-/g, "")}-${random()}`;
      if (!okId(id)) return res.status(400).json({ error: "BAD_ID" });
      const before = (await all(true)).find(x => x.id === id);
      if (req.params.id && !before) return res.status(404).json({ error: "NOT_FOUND", message: "このお知らせは消されています" });
      if (before && (before.updatedAt || "") !== String(req.body.baseUpdatedAt || "")) return res.status(409).json({ error: "CHANGED_ELSEWHERE", message: "ほかの画面で直されています。開き直してください" });
      if (a.status === "public" && !a.publishAt) a.publishAt = t;
      const row = { ...a, createdAt: before && before.createdAt || t, updatedAt: t, updatedBy: String(req.identity && req.identity.uid || "owner").slice(0, 120) };
      await db.collection(COL).doc(id).set(row);
      kept = null;
      res.json({ ok: true, row: { ...row, id, state: stateOf(row, now()), date: dateText(row) }, url: `${HOME}/news/${id}` });
    } catch (e) { fail(res, e, "NEWS_SAVE_FAILED"); }
  });
  admin.post("/:id/delete", async (req, res) => {
    try {
      const id = String(req.params.id), before = okId(id) && (await all(true)).find(x => x.id === id);
      if (!before) return res.status(404).json({ error: "NOT_FOUND" });
      if (FIRST.some(a => a.id === id)) await db.collection(COL).doc(id).set({ deleted: true, updatedAt: new Date(now()).toISOString() });
      else await db.collection(COL).doc(id).delete();
      kept = null;
      // 載せていた画像も消す。ほかの記事で使っているものは残す。消せなくても、記事を消したことは変わらない
      const used = new Set((await all(true)).flatMap(a => (a.media || []).map(m => m.url))), b = bucket();
      for (const m of before.media || []) if (b && ownMedia(m.url) && !used.has(m.url)) await b.file("site-news/" + m.url.slice(prefix().length)).delete().catch(() => {});
      res.json({ ok: true });
    } catch (e) { fail(res, e, "NEWS_DELETE_FAILED"); }
  });

  /* ───── ホームページが読む。1分は中継（Vercel）の控えを使い、そのあとは控えを出しながら新しくする。
     サーバーが眠っていても、控えがあるので待たせない ───── */
  const CDN = "public, max-age=60, stale-while-revalidate=31536000, stale-if-error=31536000";
  const cached = res => res.set({ "Cache-Control": "public, max-age=0, must-revalidate", "CDN-Cache-Control": CDN });
  async function feed(req, res) {
    if (!db) return res.status(503).set("Cache-Control", "no-store").json({ error: "DB_UNAVAILABLE" });
    try { const rows = (await visible()).map(publicRow); cached(res).json({ rows, categories: CATEGORIES, services: SERVICES }); }
    catch (e) { res.set("Cache-Control", "no-store"); fail(res, e, "NEWS_LIST_FAILED"); }
  }
  async function page(req, res) {
    res.set({ "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" });
    try {
      if (!db) throw new Error("DB_UNAVAILABLE");
      const a = (await visible()).find(x => x.id === String(req.params.id));
      if (!a) return cached(res).status(404).send(pageHtml(MISSING, { preview: true }));
      cached(res).send(pageHtml(a));
    } catch (e) { console.error("お知らせのページ:", String(e.message).slice(0, 160)); res.set("Cache-Control", "no-store").status(503).send(pageHtml({ ...MISSING, title: "いま開けませんでした", body: "少し待ってから、もう一度お試しください。" }, { preview: true })); }
  }
  return { admin, feed, page };
}

module.exports = { createSiteNews, cleanArticle, bodyHtml, pageHtml, publicRow, stateOf, youtubeId, CATEGORIES, SERVICES, TARGETS, LIVE_TARGETS, FIRST };
