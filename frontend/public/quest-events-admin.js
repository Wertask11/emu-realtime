/* 運営だけ：交流の日程（11/30 オーナー：「CONNECT にこれ（① 何をやるか → ② つまずいたところと学び）はあってない」）。
   カフェ会・勉強会などの日付・時間・やること・場所（会場 または オンラインのURL）を出す。
   参加する人は Emu for SchoolPark のクエストの詳細で、カレンダーから日を選ぶ。
   オンラインのURLは、その回を選んだ人にだけ出る（みんなの画面には出さない）。
   参加した人の承認は、今までどおり下の「クエストの承認」から（感想＝つまずいた・気づいた＋知恵カードがそろうと押せる）。
   置き場所はサーバー（backend/quest-events.js）。参加者がいる回は消せない（「中止」にする）。 */
(function () {
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
  const ERR = {
    BAD_DATE: "日付を選んでください。", BAD_START: "始まる時間を入れてください。", BAD_END: "終わる時間は、始まる時間より後にしてください。",
    PLACE_REQUIRED: "リアルの回は、会場（お店の名前・住所など）を入れてください。", BAD_URL: "URL は https:// から始まる形で入れてください。",
    SESSION_HAS_PEOPLE: "参加する人がいる回は消せません。「中止にする」を使ってください。", QUEST_NOT_FOUND: "クエストが見つかりません。",
    OWNER_ONLY: "運営のアカウントでログインしてください。", LOGIN_REQUIRED: "ログインしてください。"
  };
  const errText = (e) => ERR[e && (e.code || e.message)] || ("保存できませんでした：" + ((e && (e.code || e.message)) || ""));
  let S = { quests: [], questId: "", data: null, editing: null };

  function dayLabel(s) {
    const d = new Date(s.date + "T12:00:00+09:00");
    return Number(s.date.slice(5, 7)) + "/" + Number(s.date.slice(8, 10)) + "（" + WEEK[d.getUTCDay()] + "）";
  }
  function panel() {
    if (document.getElementById("questEventsPanel")) return;
    const tab = document.getElementById("tab-schoolpark");
    if (!tab) return;
    const after = document.getElementById("jpycGiftsPanel");
    const html = '<div id="questEventsPanel" class="card">'
      + '<h3>📅 交流の日程（カフェ会・勉強会など／CONNECT）</h3>'
      + '<p class="empty" style="text-align:left;margin:0 0 10px">ここで出した日程が、クエストの詳細の「開催日程」とカレンダーに出ます。参加する人は「受ける」を押してカレンダーから日を選び、参加したら感想を出します。'
      + 'オンラインの URL は、その回を選んだ人にだけ見えます。参加の承認は、いつもの「クエストの承認」からです。</p>'
      + '<div class="actions" style="align-items:center;gap:8px;flex-wrap:wrap"><select id="qevQuest" style="min-width:240px"><option value="">（読み込む）</option></select>'
      + '<button class="act neutral" id="qevLoad">読み込む</button></div>'
      + '<div id="qevBody"></div></div>';
    if (after) after.insertAdjacentHTML("afterend", html); else tab.insertAdjacentHTML("afterbegin", html);
    document.getElementById("qevLoad").onclick = () => load(document.getElementById("qevQuest").value);
    document.getElementById("qevQuest").onchange = (e) => { if (e.target.value) load(e.target.value); };
    if (S.quests.length) fillQuests();
  }
  function fillQuests() {
    const sel = document.getElementById("qevQuest");
    if (!sel) return;
    sel.innerHTML = S.quests.map((q) => '<option value="' + esc(q.id) + '"' + (q.id === S.questId ? " selected" : "") + ">"
      + esc((q.series === "special" ? "特殊 " : "一般 ") + "#" + String(q.questNumber || 0).padStart(3, "0") + " " + (q.title || "")) + "</option>").join("");
  }
  async function load(questId) {
    const body = document.getElementById("qevBody");
    if (!body) return;
    body.innerHTML = '<p class="empty">読み込んでいます…</p>';
    try {
      if (!S.quests.length) {
        const all = await window.questEventsListQuests();
        S.quests = all.filter((q) => q.guildId === "connect").sort((a, b) => (a.series === b.series ? Number(a.questNumber) - Number(b.questNumber) : a.series === "general" ? -1 : 1));
      }
      if (!questId) {
        const four = S.quests.find((q) => q.series === "general" && Number(q.questNumber) === 4);
        questId = (four || S.quests[0] || {}).id || "";
      }
      S.questId = questId;
      fillQuests();
      if (!questId) { body.innerHTML = '<p class="empty">CONNECT のクエストがありません。</p>'; return; }
      S.data = await window.questEventsAdminApi("/" + encodeURIComponent(questId) + "/admin");
      S.editing = null;
      render();
    } catch (e) { body.innerHTML = '<p class="empty" style="text-align:left">' + esc(errText(e)) + "</p>"; }
  }
  function form(s) {
    const v = s || { date: "", start: "14:00", end: "16:00", title: "カフェ会", what: "", mode: "real", place: "", mapUrl: "", url: "", note: "" };
    return '<div class="qev-form" style="display:grid;gap:8px;background:#faf7f0;border:1px solid #ddd;border-radius:10px;padding:12px;margin:10px 0">'
      + '<b>' + (s ? "この回を直す" : "新しい回を足す") + "</b>"
      + '<label>日付 <input type="date" id="qevDate" value="' + esc(v.date) + '"></label>'
      + '<label>時間 <input type="time" id="qevStart" value="' + esc(v.start) + '"> 〜 <input type="time" id="qevEnd" value="' + esc(v.end) + '">（終わりは空でもよい）</label>'
      + '<label>会の名前 <input id="qevTitle" maxlength="40" value="' + esc(v.title) + '" placeholder="カフェ会／勉強会 など"></label>'
      + '<label>やること <textarea id="qevWhat" maxlength="400" rows="3" style="width:100%" placeholder="例：近況と、最近やってみたことを1人1つずつ話す">' + esc(v.what) + "</textarea></label>"
      + '<div>開き方 <label><input type="radio" name="qevMode" value="real"' + (v.mode !== "online" ? " checked" : "") + "> リアル（会場）</label> "
      + '<label><input type="radio" name="qevMode" value="online"' + (v.mode === "online" ? " checked" : "") + "> オンライン（URL）</label></div>"
      + '<label>会場 <input id="qevPlace" maxlength="120" style="width:100%" value="' + esc(v.place) + '" placeholder="例：〇〇カフェ（〇〇駅 徒歩3分）"></label>'
      + '<label>会場の地図（任意） <input id="qevMap" maxlength="300" style="width:100%" value="' + esc(v.mapUrl) + '" placeholder="https://maps.google.com/…"></label>'
      + '<label>オンラインのURL <input id="qevUrl" maxlength="300" style="width:100%" value="' + esc(v.url) + '" placeholder="https://meet.google.com/…（あとからでもよい）"></label>'
      + '<label>ひとこと（任意） <input id="qevNote" maxlength="200" style="width:100%" value="' + esc(v.note) + '" placeholder="例：飲み物代は各自。初めての人も歓迎"></label>'
      + '<div class="actions"><button class="act ok" id="qevSave">' + (s ? "直して保存" : "足して保存") + '</button>' + (s ? '<button class="act neutral" id="qevCancelEdit">やめる</button>' : "") + "</div></div>";
  }
  function render() {
    const body = document.getElementById("qevBody");
    const d = S.data;
    if (!body || !d) return;
    const people = d.people || [];
    const bySession = {};
    people.forEach((p) => { (bySession[p.sessionId || ""] = bySession[p.sessionId || ""] || []).push(p); });
    const now = Date.now();
    const rows = (d.sessions || []).map((s) => {
      const list = bySession[s.id] || [];
      const past = Date.parse(s.date + "T" + (s.end || s.start) + ":00+09:00") < now;
      return '<div class="row" style="align-items:flex-start;gap:10px' + (s.canceled ? ";opacity:.55" : "") + '"><span style="flex:1;min-width:0">'
        + "<b>" + esc(dayLabel(s) + " " + s.start + (s.end ? "〜" + s.end : "〜") + " " + s.title) + "</b>"
        + (s.canceled ? ' <span style="color:#b33">中止</span>' : past ? ' <span style="color:#888">終わった回</span>' : "")
        + "<br><small>" + esc(s.mode === "online" ? "オンライン：" + (s.url || "URLまだ") : "会場：" + s.place) + "</small>"
        + (s.what ? "<br><small>やること：" + esc(s.what) + "</small>" : "")
        + "<br><small>参加する人 " + list.length + "人" + (list.length ? "：" + list.map((p) => esc(p.name || p.addr.slice(0, 8)) + (p.approved ? "✓" : "")).join("、") : "") + "</small></span>"
        + '<span style="display:flex;gap:6px;flex-wrap:wrap"><button class="act neutral" data-qev-edit="' + esc(s.id) + '">直す</button>'
        + (s.canceled ? '<button class="act neutral" data-qev-uncancel="' + esc(s.id) + '">中止をやめる</button>'
          : '<button class="act neutral" data-qev-cancel="' + esc(s.id) + '">中止にする</button>')
        + (list.length ? "" : '<button class="act no" data-qev-del="' + esc(s.id) + '">消す</button>') + "</span></div>";
    }).join("");
    const noDay = bySession[""] || [];
    body.innerHTML = (rows || '<p class="empty">まだ日程がありません。下から足してください。</p>')
      + (noDay.length ? '<p class="empty" style="text-align:left">日を選ばずに受けている人（前の形で受けた人）：' + noDay.map((p) => esc(p.name || p.addr.slice(0, 8))).join("、") + "</p>" : "")
      + (S.editing ? "" : form(null))
      + '<div id="qevMsg" class="empty" style="text-align:left"></div>';
    body.querySelectorAll("[data-qev-edit]").forEach((b) => { b.onclick = () => edit(b.dataset.qevEdit); });
    body.querySelectorAll("[data-qev-cancel]").forEach((b) => { b.onclick = () => setCancel(b.dataset.qevCancel, true); });
    body.querySelectorAll("[data-qev-uncancel]").forEach((b) => { b.onclick = () => setCancel(b.dataset.qevUncancel, false); });
    body.querySelectorAll("[data-qev-del]").forEach((b) => { b.onclick = () => remove(b.dataset.qevDel); });
    const save = document.getElementById("qevSave");
    if (save) save.onclick = () => saveForm(null);
  }
  function readForm() {
    const val = (id) => (document.getElementById(id) || {}).value || "";
    const mode = (document.querySelector('input[name="qevMode"]:checked') || {}).value || "real";
    return { date: val("qevDate"), start: val("qevStart"), end: val("qevEnd"), title: val("qevTitle").trim() || "カフェ会",
      what: val("qevWhat"), mode, place: val("qevPlace"), mapUrl: val("qevMap").trim(), url: val("qevUrl").trim(), note: val("qevNote") };
  }
  function edit(id) {
    const s = (S.data.sessions || []).find((x) => x.id === id);
    if (!s) return;
    S.editing = id;
    render();
    const body = document.getElementById("qevBody");
    body.insertAdjacentHTML("afterbegin", form(s));
    document.getElementById("qevSave").onclick = () => saveForm(id);
    document.getElementById("qevCancelEdit").onclick = () => { S.editing = null; render(); };
  }
  async function put(sessions, okText) {
    const msg = document.getElementById("qevMsg");
    try {
      const r = await window.questEventsAdminApi("/" + encodeURIComponent(S.questId), { method: "PUT", body: { enabled: true, sessions } });
      S.data.sessions = r.sessions;
      S.editing = null;
      render();
      const m2 = document.getElementById("qevMsg"); if (m2) m2.textContent = okText;
      return true;
    } catch (e) {
      const m2 = document.getElementById("qevMsg") || msg;
      if (m2) m2.textContent = errText(e); else alert(errText(e));
      return false;
    }
  }
  async function saveForm(id) {
    const v = readForm();
    if (!v.date) { alert(ERR.BAD_DATE); return; }
    const list = (S.data.sessions || []).map((s) => (s.id === id ? Object.assign({}, s, v) : s));
    if (!id) list.push(v);
    await put(list, id ? "直しました。" : "足しました。クエストの詳細とカレンダーに出ます。");
  }
  async function setCancel(id, canceled) {
    if (canceled && !confirm("この回を中止にしますか？（選んでいた人には「中止になりました。別の日を選んでください」と出ます）")) return;
    await put((S.data.sessions || []).map((s) => (s.id === id ? Object.assign({}, s, { canceled }) : s)), canceled ? "中止にしました。" : "中止をやめました。");
  }
  async function remove(id) {
    if (!confirm("この回を消しますか？")) return;
    await put((S.data.sessions || []).filter((s) => s.id !== id), "消しました。");
  }
  /* 「知識を試す・City」タブは開くたびに描き直されるので、消えたら付け直す（jpyc-gifts-admin.js と同じ） */
  function watch() {
    panel();
    const tab = document.getElementById("tab-schoolpark");
    if (tab && !tab.dataset.qevWatch) { tab.dataset.qevWatch = "1"; new MutationObserver(panel).observe(tab, { childList: true }); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
  setTimeout(watch, 1500);
})();
