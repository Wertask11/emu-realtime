/* 運営だけ：📰 お知らせ管理（2027-01-02 創業者）。ここで書いたものが、公式ホームページのお知らせに出る。
   サーバーは backend/site-news.js。下書き・予約・非公開は、ホームページには出ない。
   書いている途中の内容は、この端末にだけ控えておく（閉じてしまっても続きから書ける）。 */
(function () {
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEEP = "sp_news_writing";
  const STATE = { public: ["公開中", "on"], scheduled: ["予約", ""], draft: ["下書き", ""], hidden: ["非公開", "warn"] };
  const ERR = { OWNER_ONLY: "この画面はオーナー専用です。", LOGIN_REQUIRED: "ログインしてください。", DB_UNAVAILABLE: "記録の置き場につながりませんでした。少し待ってからもう一度お試しください。" };
  const say = (e) => (e && e.detail) || ERR[e && e.code] || ("できませんでした：" + ((e && (e.code || e.message)) || ""));
  const api = (path, body) => window.siteNewsAdminApi(path, body === undefined ? undefined : { method: "POST", body });
  const box = () => document.getElementById("tab-news");
  const $ = (q) => box().querySelector(q);
  let D = null, show = "all", E = null, dirty = false;

  const pad = (n) => String(n).padStart(2, "0");
  const local = (iso) => { if (!iso) return ""; const d = new Date(iso); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const when = (iso) => { const d = new Date(iso); return (d.getMonth() + 1) + "/" + d.getDate() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const keep = () => { dirty = true; try { localStorage.setItem(KEEP, JSON.stringify(E)); } catch (_) {} };
  const forget = () => { dirty = false; try { localStorage.removeItem(KEEP); } catch (_) {} };
  const kept = () => { try { return JSON.parse(localStorage.getItem(KEEP) || "null"); } catch (_) { return null; } };
  const blank = () => ({ id: "", title: "", category: "notice", services: [], body: "", media: [], links: [{ label: "", url: "" }], publishAt: null, noDate: false, pinned: false, targets: ["home"], status: "draft", updatedAt: "" });
  window.addEventListener("beforeunload", (e) => { if (dirty && E) { e.preventDefault(); e.returnValue = ""; } });

  async function load() {
    box().innerHTML = '<p class="empty">読み込み中…</p>';
    try { D = await api(""); }
    catch (e) { box().innerHTML = '<div class="card"><h3>お知らせ管理を開けませんでした</h3><p class="empty" style="text-align:left">' + esc(say(e)) + "</p></div>"; return; }
    list();
  }

  function list(message) {
    E = null;
    const n = (s) => D.rows.filter((r) => s === "all" || r.state === s).length, k = kept();
    const rows = D.rows.filter((r) => show === "all" || r.state === show);
    box().innerHTML = (message ? '<div class="card" role="status">' + message + "</div>" : "")
      + '<div class="card"><h3>📰 お知らせ管理</h3><p class="hint">ここで公開したものが、公式ホームページの「お知らせ」に出ます。トップページには新しい5件、固定したものは先頭です。</p>'
      + '<div class="actions"><button class="act ok" data-n="new">＋ 新しく書く</button>'
      + (k ? '<button class="act neutral" data-n="resume">書きかけの続き（' + esc((k.title || "タイトルなし").slice(0, 16)) + "）</button>" : "")
      + '<a class="act neutral news-open" href="' + esc(D.home) + '/news.html" target="_blank" rel="noopener">ホームページで見る ↗</a></div>'
      + '<div class="actions">' + ["all", "public", "scheduled", "draft", "hidden"].map((s) => '<button class="btn' + (show === s ? " primary" : "") + '" data-show="' + s + '">' + (s === "all" ? "すべて" : STATE[s][0]) + "（" + n(s) + "）</button>").join("") + "</div></div>"
      + (rows.length ? rows.map((r) => {
        const c = (r.media || []).find((m) => m.type === "image");
        return '<div class="card news-row">' + (c ? '<img src="' + esc(c.url) + '" alt="" loading="lazy">' : "") + '<div><p class="meta"><span class="pill ' + STATE[r.state][1] + '">' + STATE[r.state][0] + "</span> " + (r.pinned ? "📌 固定　" : "")
          + esc(D.categories[r.category]) + "　" + esc(r.state === "scheduled" ? when(r.publishAt) + " に公開" : r.date || "") + "</p><b>" + esc(r.title) + "</b>"
          + '<div class="actions"><button class="btn" data-edit="' + esc(r.id) + '">開いて直す</button>'
          + (r.state === "public" ? '<button class="btn" data-copy="' + esc(r.id) + '">リンクをコピー</button><button class="btn" data-hide="' + esc(r.id) + '">非公開にする</button>' : "")
          + '<button class="btn" data-del="' + esc(r.id) + '">消す</button></div></div></div>';
      }).join("") : '<p class="empty">いまはありません。</p>');
    box().querySelector('[data-n="new"]').onclick = () => { if (kept() && !confirm("書きかけがあります。消して、新しく書きますか？")) return; forget(); edit(blank()); };
    const re = box().querySelector('[data-n="resume"]'); if (re) re.onclick = () => { edit(kept()); dirty = true; };
    const find = (id) => D.rows.find((r) => r.id === id);
    const all = (q, fn) => box().querySelectorAll(q).forEach(fn);
    all("[data-show]", (b) => { b.onclick = () => { show = b.dataset.show; list(); }; });
    all("[data-edit]", (b) => { b.onclick = () => edit(JSON.parse(JSON.stringify(find(b.dataset.edit)))); });
    all("[data-copy]", (b) => { b.onclick = () => copy(D.home + "/news/" + b.dataset.copy, b); });
    all("[data-hide]", (b) => { b.onclick = async () => { const r = find(b.dataset.hide); if (!confirm("「" + r.title + "」を、ホームページから下げますか？（記事は残ります）")) return; b.disabled = true; await save({ ...r, status: "hidden" }); }; });
    all("[data-del]", (b) => { b.onclick = () => remove(find(b.dataset.del), b); });
  }
  async function copy(t, b) { try { await navigator.clipboard.writeText(t); b.textContent = "コピーしました"; } catch (_) { prompt("このアドレスをコピーしてください", t); } }
  async function remove(r, b) {
    if (!confirm("「" + r.title + "」を消しますか？載せた画像も消えます。元には戻せません。")) return;
    b.disabled = true;
    try { await api("/" + encodeURIComponent(r.id) + "/delete", {}); const k = kept(); if (k && k.id === r.id) forget(); dirty = false; ping(r.id); D = await api(""); list("消しました。"); }
    catch (e) { b.disabled = false; alert(say(e)); }
  }

  function edit(a) {
    E = a; dirty = false; if (!E.links || !E.links.length) E.links = [{ label: "", url: "" }];
    const check = (name, id, label, on, off) => '<label class="news-check"><input type="checkbox" class="pick" data-' + name + '="' + id + '"' + (on ? " checked" : "") + (off ? " disabled" : "") + "><span>" + esc(label) + (off ? "（準備中）" : "") + "</span></label>";
    box().innerHTML = '<div class="card news-edit"><p><button class="btn" data-n="back">← 一覧へ</button></p><h3>' + (E.id ? "お知らせを直す" : "新しいお知らせ") + "</h3>"
      + '<label>タイトル<input id="nwTitle" maxlength="120" value="' + esc(E.title) + '"></label>'
      + '<div class="news-two"><label>カテゴリー<select id="nwCat">' + Object.entries(D.categories).map(([k, v]) => '<option value="' + k + '"' + (k === E.category ? " selected" : "") + ">" + esc(v) + "</option>").join("") + "</select></label>"
      + '<label>公開日時（空なら、押したとき。先の日時なら予約）<input id="nwAt" type="datetime-local" value="' + local(E.publishAt) + '"></label></div>'
      + '<label>本文<textarea id="nwBody" rows="12" maxlength="20000">' + esc(E.body) + "</textarea></label>"
      + '<p class="hint">行の頭に「■」で見出し、「・」で箇条書き。URL は自動でリンクになります。1行あけると段落が変わります。</p>'
      + '<fieldset><legend>画像・動画</legend><div id="nwMedia"></div><div class="actions"><label class="act neutral news-file">画像・動画を選ぶ<input id="nwFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4" multiple></label></div>'
      + '<div class="news-two"><label>YouTube のアドレス<input id="nwYt" inputmode="url" placeholder="https://youtu.be/…"></label><div class="actions"><button class="btn" data-n="yt">足す</button></div></div>'
      + '<p class="hint">1枚目の画像が、一覧と X の見出し画像になります。8つまで。動画は5MBまで、長いものは YouTube で。</p></fieldset>'
      + '<fieldset><legend>関連リンク（note・X・サービス）</legend><div id="nwLinks"></div><div class="actions"><button class="btn" data-n="link">リンクを足す</button></div></fieldset>'
      + "<fieldset><legend>対象の事業</legend>" + Object.entries(D.services).map(([k, v]) => check("svc", k, v, E.services.includes(k))).join("") + "</fieldset>"
      + "<fieldset><legend>掲載先</legend>" + D.targets.map((t) => check("tgt", t.id, t.label, E.targets.includes(t.id), !t.live)).join("") + "</fieldset>"
      + "<fieldset><legend>出し方</legend>" + check("flag", "pinned", "📌 いちばん上に固定する", E.pinned) + check("flag", "noDate", "日付を出さない", E.noDate) + "</fieldset>"
      + '<p id="nwMsg" class="contact-warn hide" role="alert"></p><div class="actions news-save"><button class="act neutral" data-n="look">公開前に見る</button><button class="act neutral" data-n="draft">' + (E.status === "public" ? "下書きに戻して保存" : "下書き保存") + '</button><button class="act ok" data-n="go"></button>'
      + (E.id ? '<button class="act no" data-n="del">消す</button>' : "") + '</div><div id="nwLook"></div></div>';
    const on = (q, k) => { $(q).oninput = (e) => { E[k] = e.target.value; keep(); }; };
    on("#nwTitle", "title"); on("#nwBody", "body"); on("#nwCat", "category");
    const label = () => { $('[data-n="go"]').textContent = E.publishAt && new Date(E.publishAt) > new Date() ? "予約する" : E.status === "public" ? "直して公開" : "公開する"; }; label();
    $("#nwAt").onchange = (e) => { E.publishAt = e.target.value ? new Date(e.target.value).toISOString() : null; keep(); label(); };
    const group = (name, key) => box().querySelectorAll("[data-" + name + "]").forEach((c) => { c.onchange = () => { const id = c.dataset[name]; E[key] = c.checked ? E[key].concat(id) : E[key].filter((x) => x !== id); keep(); }; });
    group("svc", "services"); group("tgt", "targets");
    box().querySelectorAll("[data-flag]").forEach((c) => { c.onchange = () => { E[c.dataset.flag] = c.checked; keep(); }; });
    const act = (n, fn) => { const b = $('[data-n="' + n + '"]'); if (b) b.onclick = () => fn(b); };
    act("back", () => { if (dirty && !confirm("保存していません。一覧へ戻りますか？（書きかけは、この端末に残ります）")) return; dirty = false; list(); });
    act("link", () => { if (E.links.length < 5) { E.links.push({ label: "", url: "" }); links(); } });
    act("yt", () => { const u = $("#nwYt").value.trim(); if (!/^https:\/\/(?:(?:www\.|m\.)?youtube\.com|youtu\.be)\//.test(u)) return msg("YouTube のアドレスを入れてください"); if (full()) return; E.media.push({ type: "youtube", url: u, alt: "" }); $("#nwYt").value = ""; msg(""); keep(); media(); });
    act("look", look); act("draft", (b) => { if (E.status === "public" && !confirm("ホームページから下げて、下書きに戻しますか？")) return; save({ ...E, status: "draft" }, b); });
    act("go", (b) => { const r = E.publishAt && new Date(E.publishAt) > new Date(); if (!confirm(r ? when(E.publishAt) + " に公開します。よろしいですか？" : "ホームページに公開します。よろしいですか？")) return; save({ ...E, status: "public" }, b); });
    act("del", (b) => remove(E, b));
    $("#nwFile").onchange = async (e) => { const fs = [...e.target.files]; e.target.value = ""; for (const f of fs) { if (full()) break; if (!await upload(f)) break; } };
    media(); links(); window.scrollTo(0, 0);
  }
  const full = () => { if (E.media.length < 8) return false; msg("画像・動画は8つまでです"); return true; };
  function msg(t, ok) { const m = $("#nwMsg"); if (!m) return; m.textContent = t; m.classList.toggle("hide", !t); m.classList.toggle("news-ok", !!ok); }
  function media() {
    const m = $("#nwMedia");
    m.innerHTML = E.media.map((x, i) => '<div class="news-media-row">' + (x.type === "image" ? '<img src="' + esc(x.url) + '" alt="">' : '<span class="news-thumb">' + (x.type === "video" ? "動画" : "YouTube") + "</span>")
      + '<input data-alt="' + i + '" maxlength="120" aria-label="説明" placeholder="写っているもの（説明として出ます）" value="' + esc(x.alt) + '">' + (i ? '<button class="btn" data-up="' + i + '">前へ</button>' : "") + '<button class="btn" data-off="' + i + '">外す</button></div>').join("");
    m.querySelectorAll("[data-alt]").forEach((c) => { c.oninput = () => { E.media[c.dataset.alt].alt = c.value; keep(); }; });
    m.querySelectorAll("[data-up]").forEach((c) => { c.onclick = () => { const i = +c.dataset.up; E.media.splice(i - 1, 0, E.media.splice(i, 1)[0]); keep(); media(); }; });
    m.querySelectorAll("[data-off]").forEach((c) => { c.onclick = () => { E.media.splice(+c.dataset.off, 1); keep(); media(); }; });
  }
  function links() {
    const m = $("#nwLinks");
    m.innerHTML = E.links.map((x, i) => '<div class="news-two"><label>ボタンの文字<input data-ll="' + i + '" maxlength="40" value="' + esc(x.label) + '"></label><label>アドレス<input data-lu="' + i + '" inputmode="url" placeholder="https://" value="' + esc(x.url) + '"></label></div>').join("");
    m.querySelectorAll("[data-ll]").forEach((c) => { c.oninput = () => { E.links[c.dataset.ll].label = c.value; keep(); }; });
    m.querySelectorAll("[data-lu]").forEach((c) => { c.oninput = () => { E.links[c.dataset.lu].url = c.value; keep(); }; });
    $('[data-n="link"]').disabled = E.links.length >= 5;
  }

  /* 写真は長い辺1600pxまでに小さくして送る。このとき、写真に入っている撮影場所などの情報も消える。GIF と動画はそのまま */
  async function shrink(f) {
    if (f.type === "image/gif" || f.type === "video/mp4") return { blob: f, type: f.type };
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    return { blob: await new Promise((r) => c.toBlob(r, "image/jpeg", .86)), type: "image/jpeg" };
  }
  async function upload(f) {
    const mine = E;
    try {
      msg("送っています… " + f.name, true);
      const s = await shrink(f); if (s.blob.size > 5 * 1024 * 1024) throw { detail: "1つ5MBまでです。長い動画は YouTube のアドレスを入れてください" };
      const base64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(s.blob); });
      const r = await api("/media", { base64, mimeType: s.type });
      mine.media.push({ type: r.type, url: r.url, alt: "" }); if (E !== mine) return false; msg(""); keep(); media(); return true;
    } catch (e) { if (E === mine) msg(e && (e.detail || e.code) ? say(e) : "この画像は読めませんでした。JPEG か PNG にしてお試しください"); return false; }
  }

  async function look(b) {
    b.disabled = true; msg("");
    try {
      const r = await api("/preview", clean(E)), f = document.createElement("iframe");
      f.className = "news-look"; f.title = "公開前の見え方"; f.setAttribute("sandbox", "allow-popups"); f.srcdoc = r.html;
      const w = $("#nwLook"); w.innerHTML = '<h3>ホームページでの見え方（まだ公開していません）</h3>'; w.appendChild(f); w.scrollIntoView({ block: "start" });
    } catch (e) { msg(say(e)); }
    b.disabled = false;
  }
  const clean = (a) => ({ title: a.title, category: a.category, services: a.services, body: a.body, media: a.media, links: (a.links || []).filter((l) => l.url.trim()), publishAt: a.publishAt, noDate: a.noDate, pinned: a.pinned, targets: a.targets, status: a.status });
  /* ホームページの手前にある控えを、新しいものに入れ替えてもらう（読みに行くだけ） */
  function ping(id) { const go = () => ["/api/site-news", "/news/" + id].forEach((p) => fetch(D.home + p, { mode: "no-cors", credentials: "omit", cache: "no-store" }).catch(() => {})); go(); setTimeout(go, 62000); }
  async function save(a, b) {
    if (b) b.disabled = true; msgSafe("");
    try {
      const r = await api(a.id ? "/" + encodeURIComponent(a.id) : "", { ...clean(a), baseUpdatedAt: a.updatedAt || "" }), s = r.row.state;
      forget(); ping(r.row.id); D = await api("");
      const share = "https://x.com/intent/post?text=" + encodeURIComponent(r.row.title) + "&url=" + encodeURIComponent(r.url);
      list(s === "public" ? '<b>公開しました。</b>ホームページには1〜2分で出ます。<div class="actions"><a class="act neutral news-open" href="' + esc(r.url) + '" target="_blank" rel="noopener">記事を見る ↗</a><a class="act neutral news-open" href="' + esc(share) + '" target="_blank" rel="noopener">Xで共有する ↗</a></div>'
        : s === "scheduled" ? "<b>予約しました。</b>" + esc(when(r.row.publishAt)) + " に公開されます。" : s === "hidden" ? "非公開にしました。" : "下書きに保存しました。");
      window.scrollTo(0, 0);
    } catch (e) { if (b) b.disabled = false; if (E) msgSafe(say(e)); else { alert(say(e)); load(); } }
  }
  const msgSafe = (t) => { if (E && $("#nwMsg")) msg(t); };

  const css = document.createElement("style");
  css.textContent = "#tab-news .btn{border:1.5px solid var(--line);background:#fff;color:var(--ink);border-radius:999px;padding:7px 14px;min-height:36px;font:600 12px/1.4 inherit;font-family:inherit;cursor:pointer}#tab-news .btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}#tab-news .hint{font-size:12px;color:var(--muted);margin:6px 0 0}" + ".news-row{display:flex;gap:14px}.news-row>div{flex:1;min-width:0}.news-row>img{width:112px;height:84px;object-fit:cover;border-radius:10px;flex:none}.news-row p{margin:0 0 4px}.news-open{display:inline-block;border-radius:999px;padding:10px 18px;font-weight:700;font-size:13px;text-decoration:none;background:#fff;color:var(--ink);border:1.5px solid var(--line)}"
    + ".news-two{display:grid;grid-template-columns:1fr 1fr;gap:0 14px;align-items:end}.news-edit fieldset{border:1px solid var(--line);border-radius:12px;padding:8px 14px 14px;margin:16px 0 0}.news-edit legend{font-size:12px;font-weight:700;color:var(--muted);padding:0 6px}.news-edit textarea{line-height:1.8}"
    + ".news-check{display:inline-flex;align-items:center;margin:8px 18px 0 0;font-size:13px;color:var(--ink);cursor:pointer}.news-check input{margin:0 8px 0 0}.news-check:has(:disabled){color:var(--muted);cursor:default}"
    + ".news-media-row{display:flex;gap:8px;align-items:center;margin-top:8px}.news-media-row img,.news-thumb{width:72px;height:54px;object-fit:cover;border-radius:8px;flex:none;background:#f2efeb;display:grid;place-items:center;font-size:11px}.news-media-row input{margin:0;min-width:0}.news-media-row .btn{flex:none}"
    + ".news-file{position:relative;border:1.5px solid var(--line);border-radius:999px;padding:10px 18px;color:var(--ink);font-size:13px;font-weight:700;margin:0;cursor:pointer}.news-file input{position:absolute;inset:0;opacity:0;cursor:pointer;margin:0;padding:0}.news-file:focus-within{outline:2px solid var(--accent)}"
    + ".news-look{width:100%;height:640px;border:1px solid var(--line);border-radius:12px;background:#fff}.contact-warn.news-ok{background:#eef6f1;color:#1c5a3a}@media(max-width:560px){.news-two{grid-template-columns:1fr}.news-row{flex-direction:column}.news-row>img{width:100%;height:150px}.news-media-row{flex-wrap:wrap}.news-media-row input{flex:1 1 160px}}";
  document.head.appendChild(css);
  window.renderNews = () => E ? undefined : load();   // 書いている途中でほかのタブへ行っても、戻れば続きから
})();
