/* 運営だけ：いまの SchoolPark（2027-01-02 創業者「今の最新に合わせて管理画面もアップデートして」）。
   membership-admin.html の最初のタブ。公式パス第二弾の注文・コメント・お問い合わせ・人数・活動の証明を、数で出す。
   読む・手入れするのは、ログイン中のオーナーだけ（backend/park-admin.js）。買った人の番号や受け取りアドレスは、ここには来ない。 */
(function () {
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const day = ms => ms ? new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(ms) : "—";
  const n = v => Number(v || 0).toLocaleString("ja-JP");
  const api = (p, o) => window.emuAdminApi(p, o);
  const row = (a, b, strong) => '<div class="row"><span>' + (strong ? "<b>" + esc(a) + "</b>" : esc(a)) + '</span><span class="row-label">' + (strong ? "<b>" + esc(b) + "</b>" : esc(b)) + "</span></div>";
  const card = (title, body) => '<div class="card"><h3>' + esc(title) + "</h3>" + body + "</div>";
  const unread = '<p class="empty" style="text-align:left;padding:0">いまは読めませんでした。「読み直す」を押してください。</p>';
  const go = (href, text) => '<a class="golink" href="' + href + '" target="_blank" rel="noopener">' + esc(text) + "</a>";
  const PLACE = { emu: "Emu forS", inquiry: "Emu Inquiry OS", bridge: "SchoolPark Bridge" };
  const DONE = { question: "問いを立てた", observed: "調べた・観察した", revised: "問いや考えを直した", reflected: "ふり返った", tested: "試した", retried: "もう一度試した", program_completed: "最後までやった", participated: "参加した", partner_responded: "相手から返事が来た", quest_completed: "クエストを最後までやった" };
  const WHY = { own_message: "自分は止められません。", not_found: "そのコメントは、もう消えています。" };

  function orders(o) {
    if (!o) return unread;
    return row("まだ送っていない注文", n(o.waiting.length) + " 件", true)
      + o.waiting.map(x => row("No." + x.item + "　" + (x.how === "card" ? "カード" : "すてぶるペイ") + (x.told ? "（おくれる連絡済み）" : ""), "支払い " + day(x.paidAtMs))).join("")
      + row("届いた注文", n(o.sent) + " 件")
      + '<div class="actions">' + go("/pass-orders", "公式パスを送る画面を開く") + "</div>"
      + '<p class="meta" style="margin:10px 0 0">注文が入ったら、その日のうちに送ります。送る画面だけは、運営のウォレットでのログインが必要です。</p>';
  }
  function comment(m) {
    const act = (k, t, cls) => '<button class="act ' + cls + '" data-park-do="' + k + '" data-park-id="' + esc(m.id) + '">' + t + "</button>";
    return '<div class="parkc' + (m.hidden ? " is-hidden" : "") + '"><div class="row"><span><b>' + esc(m.name || "名前なし") + "</b>"
      + (m.hidden ? ' <span class="pill warn">かくれています</span>' : "") + (m.reports ? ' <span class="pill warn">報告 ' + n(m.reports) + " 件</span>" : "") + (m.stopped ? ' <span class="pill">書けないようにしています</span>' : "")
      + '</span><span class="meta row-label">' + esc(day(m.at)) + "</span></div><p>" + esc(m.text) + '</p><div class="actions">'
      + (m.hidden ? act("restore", "もう一度見せる", "ok") : "") + act("remove", "消す", "no") + (m.stopped ? act("unstop", "また書けるようにする", "neutral") : act("stop", "この人を書けないようにする", "neutral")) + "</div></div>";
  }
  function comments(c) {
    if (!c) return unread;
    const care = c.list.filter(m => m.hidden || m.reports), rest = c.list.filter(m => !m.hidden && !m.reports);
    return row("確かめてほしいコメント", n(care.length) + " 件", true) + care.map(comment).join("")
      + (rest.length ? '<details class="parkd"><summary>ほかのコメント（新しい順・' + n(rest.length) + " 件）</summary>" + rest.map(comment).join("") + "</details>" : c.list.length ? "" : '<p class="empty" style="text-align:left;padding:4px 0">まだコメントはありません。</p>')
      + '<p class="meta" style="margin:10px 0 0">2 人が報告したコメントは、自動でかくれます。新しい 100 件まで見られます。</p>';
  }
  function proofs(p) {
    if (!p) return unread;
    const places = Object.keys(PLACE).map(s => { const k = Object.keys(p.by).filter(x => x.split(".")[0] === s).sort((a, b) => p.by[b] - p.by[a]), sum = k.reduce((t, x) => t + p.by[x], 0);
      return row(PLACE[s], n(sum) + " 件", true) + k.map(x => row("　" + (DONE[x.split(".")[1]] || x.split(".")[1]), n(p.by[x]) + " 件")).join(""); });
    return row("ぜんぶ", n(p.total) + " 件" + (p.more ? " 以上" : ""), true) + places.join("") + row("ブロックチェーンにも残したもの", n(p.onchain) + " 件");
  }
  function people(h) { return h ? row("パスポートを持っている人", n(h.passports) + " 人", true) + row("今月できたパスポート", n(h.passportsThisMonth) + " 冊") + row("アカウント", n(h.accounts) + " 人") : unread; }
  function contact(c) { return c ? row("まだ返していないもの", n(c.counts.open) + " 件", true) + row("対応済み", n(c.counts.done) + " 件") + '<div class="actions"><button class="act neutral" data-park-tab="contacts">お問い合わせを開く</button></div>' : unread; }
  const RULES = row("Emu forS（3Dの街）", "公式パスが必要") + row("Emu", "1月13日 0時から、公式パスが必要") + row("Emu Inquiry OS", "1人3件まで無料")
    + row("SchoolPark Bridge", "公式パスなしで使える") + row("SchoolPark パスポート", "だれでも無料") + row("月額プラン", "新しい申し込みは止めています");

  let turn = 0;
  window.renderPark = async function (fresh) {
    const el = document.getElementById("tab-park"); if (!el) return;
    const mine = ++turn;
    if (!el.firstChild) el.innerHTML = '<p class="empty">読み込み中…</p>';
    const quiet = p => p.catch(() => null);
    const [park, head, mail] = await Promise.all([quiet(api("/api/park/admin" + (fresh ? "?fresh=1" : ""))), quiet(api("/api/identity/admin/headcount")), quiet(api("/api/contact/admin?status=open"))]);
    if (mine !== turn) return;
    const p = park || {};
    el.innerHTML = '<div class="actions" style="margin:0 0 12px"><button class="act neutral" id="parkAgain">読み直す</button></div>'
      + '<div class="parkgrid">' + card("公式パス第二弾の注文", orders(p.orders)) + card("お問い合わせ", contact(mail)) + card("使っている人", people(head)) + card("活動の証明", proofs(p.proofs)) + card("いまの決まり", RULES) + "</div>"
      + '<div id="parkComments">' + card("コメント（メイン画面と Emu forS のオープンチャット）", comments(p.comments)) + "</div>";
    el.querySelector("#parkAgain").onclick = function () { this.disabled = true; window.renderPark(true); };
    const t = el.querySelector("[data-park-tab]"); if (t) t.onclick = () => document.querySelector('.tabs button[data-tab="contacts"]').click();
  };
  document.addEventListener("click", async function (e) {
    const b = e.target.closest && e.target.closest("[data-park-do]"); if (!b) return;
    const k = b.dataset.parkDo;
    if (k === "remove" && !confirm("このコメントを消しますか？ 消すと元に戻せません。")) return;
    if (k === "stop" && !confirm("この人が、コメントを書けないようにしますか？ あとで戻せます。")) return;
    b.disabled = true;
    try { const r = await api("/api/park/admin/comments", { method: "POST", body: { [k]: b.dataset.parkId } }), box = document.querySelector("#parkComments"), open = !!box.querySelector("details[open]");
      box.innerHTML = card("コメント（メイン画面と Emu forS のオープンチャット）", comments(r)); const d = box.querySelector("details"); if (d && open) d.open = true; }
    catch (x) { b.disabled = false; alert(WHY[x.code] || "できませんでした。時間をおいて、もう一度押してください。"); }
  });
})();
