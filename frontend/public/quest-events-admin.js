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
      + '<h3>📅 日程とカレンダー（PLAY・CONNECT の会／お知らせ）</h3>'
      + '<p class="empty" style="text-align:left;margin:0 0 10px">ここで出した日程が、クエストの詳細の「開催日程」と、Emu のカレンダー（アカウントのメニュー・ギルドの画面から開く）に出ます。'
      + '参加する人はカレンダーから日を選んで参加し、参加したら感想を出します。オンラインの URL は、その回を選んだ人にだけ見えます。参加の承認は、いつもの「クエストの承認」からです。</p>'
      + '<div class="actions" style="align-items:center;gap:8px;flex-wrap:wrap"><select id="qevQuest" style="min-width:240px"><option value="">（読み込む）</option></select>'
      + '<button class="act neutral" id="qevLoad">読み込む</button></div>'
      + '<div id="qevBody"></div>'
      + '<h3 style="margin-top:18px">📢 カレンダーのお知らせ（全員に出る）</h3>'
      + '<p class="empty" style="text-align:left;margin:0 0 10px">メンテナンス・City の催し・Xの抽選など。ここに入れておけば、利用者は X を見なくてもカレンダーで分かります。ログインボーナスの日（🎄）は自動で出ます。</p>'
      + '<div id="qevSite"></div></div>';
    if (after) after.insertAdjacentHTML("afterend", html); else tab.insertAdjacentHTML("afterbegin", html);
    document.getElementById("qevLoad").onclick = () => load(document.getElementById("qevQuest").value);
    document.getElementById("qevQuest").onchange = (e) => { if (e.target.value) load(e.target.value); };
    if (S.quests.length) fillQuests();
  }
  function fillQuests() {
    const sel = document.getElementById("qevQuest");
    if (!sel) return;
    sel.innerHTML = S.quests.map((q) => '<option value="' + esc(q.id) + '"' + (q.id === S.questId ? " selected" : "") + ">"
      + esc((q.guildId === "play" ? "PLAY｜" : "CONNECT｜") + (q.series === "special" ? "特殊 " : "一般 ") + "#" + String(q.questNumber || 0).padStart(3, "0") + " " + (q.title || "")) + "</option>").join("");
  }
  async function load(questId) {
    const body = document.getElementById("qevBody");
    if (!body) return;
    body.innerHTML = '<p class="empty">読み込んでいます…</p>';
    try {
      if (!S.quests.length) {
        const all = await window.questEventsListQuests();
        /* 11/30 オーナー「PLAY と CONNECT はカレンダーからも選べるようにしたい」：PLAY のクエストにも日程を出せる */
        const order = { connect: 0, play: 1 };
        S.quests = all.filter((q) => q.guildId === "connect" || q.guildId === "play")
          .sort((a, b) => (order[a.guildId] - order[b.guildId]) || (a.series === b.series ? Number(a.questNumber) - Number(b.questNumber) : a.series === "general" ? -1 : 1));
      }
      if (!questId) {
        const four = S.quests.find((q) => q.series === "general" && Number(q.questNumber) === 4);
        questId = (four || S.quests[0] || {}).id || "";
      }
      S.questId = questId;
      fillQuests();
      if (!questId) { body.innerHTML = '<p class="empty">PLAY・CONNECT のクエストがありません。</p>'; return; }
      S.data = await window.questEventsAdminApi("/" + encodeURIComponent(questId) + "/admin");
      S.editing = null;
      render();
      loadSite();
    } catch (e) { body.innerHTML = '<p class="empty" style="text-align:left">' + esc(errText(e)) + "</p>"; }
  }
  /* 11/30 オーナー：「管理画面のカレンダー小さすぎる」。ブラウザの日付の小窓（とても小さい）をやめ、
     大きな月のカレンダーを画面の中に出して、日を押して選ぶ。開き方もラジオではなく大きいボタンにする。 */
  const STYLE = '#questEventsPanel .qev-form label{margin-top:4px}'
    + '#questEventsPanel .qev-cal{background:#fff;border:1.5px solid #e2dccd;border-radius:12px;padding:12px;max-width:560px}'
    + '#questEventsPanel .qev-cal-nav{display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:16px;margin-bottom:8px}'
    + '#questEventsPanel .qev-cal-nav button,#questEventsPanel .qev-mode button{font:inherit;cursor:pointer;border-radius:10px;border:1.5px solid #cfc7b4;background:#fff;padding:8px 14px;min-height:42px}'
    + '#questEventsPanel .qev-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}'
    + '#questEventsPanel .qev-wd{text-align:center;font-size:13px;font-weight:700;color:#6E695C}#questEventsPanel .qev-wd.sun{color:#B0405A}#questEventsPanel .qev-wd.sat{color:#3b58a3}'
    + '#questEventsPanel .qev-day{font:inherit;font-size:16px;min-height:52px;border-radius:10px;border:1.5px solid #e8e2d4;background:#fbf9f3;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:4px}'
    + '#questEventsPanel .qev-day:hover:not(:disabled){border-color:#B0405A}'
    + '#questEventsPanel .qev-day:disabled{opacity:.35;cursor:default}'
    + '#questEventsPanel .qev-day.on{background:#B0405A;border-color:#B0405A;color:#fff;font-weight:700}'
    + '#questEventsPanel .qev-day.today{border-color:#9A6A2B}'
    + '#questEventsPanel .qev-day i{font-style:normal;font-size:11px;line-height:1;color:#B0405A}#questEventsPanel .qev-day.on i{color:#fff}'
    + '#questEventsPanel .qev-picked{margin-top:8px;font-weight:700;font-size:15px;white-space:pre-line}'
    + '#questEventsPanel .qev-day.xmas{background:#fff7ec;border-color:rgba(154,106,43,.5)}#questEventsPanel .qev-day em{font-style:normal;font-size:10px;line-height:1.2;color:#9A6A2B;text-align:center}#questEventsPanel .qev-day.on em{color:#fff}'
    + '#questEventsPanel .qev-time{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#questEventsPanel .qev-time input{width:auto;min-width:150px;font-size:16px;margin-top:0}'
    + '#questEventsPanel .qev-mode{display:flex;gap:8px;flex-wrap:wrap}#questEventsPanel .qev-mode button[aria-pressed="true"]{background:#B0405A;border-color:#B0405A;color:#fff;font-weight:700}';
  function style() {
    if (document.getElementById("qevStyle")) return;
    const st = document.createElement("style"); st.id = "qevStyle"; st.textContent = STYLE; document.head.appendChild(st);
  }
  const pad = (n) => String(n).padStart(2, "0");
  const todayJst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  /* 大きな月のカレンダー（会の日程とお知らせの両方で使う）。st = { month, date }、marks(key) でその日の印 */
  function calHtml(st, marks) {
    const y = Math.floor(st.month / 12), m = st.month % 12;
    const startWd = new Date(Date.UTC(y, m, 1)).getUTCDay(), days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const today = todayJst();
    /* 12月の挑戦納めカレンダー（ログインボーナスの特別な日）も重ねる。会をどの日に置くか決めやすいように（11/30） */
    const dec = (S.data && S.data.december) || (S.index && S.index.december) || null;
    const sp = {};
    ((dec && dec.special) || []).forEach((x) => { sp[x.date] = x; });
    let cells = WEEK.map((w, i) => '<div class="qev-wd' + (i === 0 ? " sun" : i === 6 ? " sat" : "") + '">' + w + "</div>").join("");
    for (let i = 0; i < startWd; i++) cells += "<div></div>";
    for (let d = 1; d <= days; d++) {
      const key = y + "-" + pad(m + 1) + "-" + pad(d);
      const mk = marks(key) || {};
      cells += '<button type="button" class="qev-day' + (key === st.date ? " on" : "") + (key === today ? " today" : "") + (sp[key] ? " xmas" : "") + '" data-qev-day="' + key + '"'
        + (key < today ? " disabled" : "") + ' aria-label="' + (m + 1) + "月" + d + "日" + (mk.label ? "（" + esc(mk.label) + "）" : "") + (sp[key] ? "（" + esc(sp[key].name) + "）" : "") + '">'
        + d + (sp[key] ? '<em>🎄 ' + esc(sp[key].name) + "</em>" : "") + (mk.text ? "<i>" + esc(mk.text) + "</i>" : "") + "</button>";
    }
    const picked = (st.date ? "選んだ日：" + Number(st.date.slice(5, 7)) + "月" + Number(st.date.slice(8, 10)) + "日（" + WEEK[new Date(st.date + "T12:00:00+09:00").getUTCDay()] + "）"
        + (sp[st.date] ? "　🎄 " + sp[st.date].name + "（ログインボーナス +" + sp[st.date].emuer + " EMUER" + (sp[st.date].jpyc ? " ＋ " + sp[st.date].jpyc + " JPYC" : "") + "）" : "")
      : "日付を押して選んでください")
      + (dec && (y + "-" + pad(m + 1)) === dec.month ? "\n🎄 は挑戦納めカレンダーの特別な日（全員のログインボーナスが増える日。12月のほかの日は +" + dec.normalEmuer + " EMUER）" : "");
    return '<div class="qev-cal-nav"><button type="button" data-qev-month="-1" aria-label="前の月">‹ 前の月</button><span>' + y + "年" + (m + 1) + '月</span><button type="button" data-qev-month="1" aria-label="次の月">次の月 ›</button></div>'
      + '<div class="qev-cal-grid">' + cells + '</div><div class="qev-picked">' + esc(picked) + "</div>";
  }
  function mountCal(cal, hidden, date, marks) {
    const base = date || todayJst();
    const st = { date: date || "", month: Number(base.slice(0, 4)) * 12 + Number(base.slice(5, 7)) - 1 };
    const draw = () => { cal.innerHTML = calHtml(st, marks); if (hidden) hidden.value = st.date; };
    draw();
    cal.onclick = (e) => {
      const nav = e.target.closest("[data-qev-month]");
      if (nav) { st.month += Number(nav.dataset.qevMonth); draw(); return; }
      const day = e.target.closest("[data-qev-day]");
      if (day && !day.disabled) { st.date = day.dataset.qevDay; draw(); }
    };
    return st;
  }
  function mountForm(root, s) {
    const has = {};
    ((S.data && S.data.sessions) || []).forEach((x) => { if (!x.canceled) has[x.date] = (has[x.date] || 0) + 1; });
    mountCal(root.querySelector("#qevCal"), root.querySelector("#qevDate"), s ? s.date : "",
      (key) => (has[key] ? { text: "● " + has[key] + "回", label: "会が" + has[key] + "回" } : null));
    const modeBox = root.querySelector(".qev-mode");
    const setMode = (mode) => {
      modeBox.dataset.mode = mode;
      modeBox.querySelectorAll("[data-qev-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.qevMode === mode)));
      root.querySelector("#qevRealBox").hidden = mode !== "real";
      root.querySelector("#qevOnlineBox").hidden = mode !== "online";
    };
    modeBox.onclick = (e) => { const b = e.target.closest("[data-qev-mode]"); if (b) setMode(b.dataset.qevMode); };
    setMode(s && s.mode === "online" ? "online" : "real");
  }
  function form(s) {
    style();
    const q = S.quests.find((x) => x.id === S.questId) || {};
    const v = s || { date: "", start: "14:00", end: "16:00", title: q.guildId === "play" ? String(q.title || "PLAY の会").slice(0, 40) : "カフェ会", what: "", mode: "real", place: "", mapUrl: "", url: "", note: "" };
    return '<div class="qev-form" style="display:grid;gap:10px;background:#faf7f0;border:1px solid #ddd;border-radius:12px;padding:16px;margin:10px 0">'
      + '<b style="font-size:16px">' + (s ? "この回を直す" : "新しい回を足す") + "</b>"
      + '<div><div style="font-weight:700;margin-bottom:6px">日付</div><div class="qev-cal" id="qevCal"></div><input type="hidden" id="qevDate" value="' + esc(v.date) + '"></div>'
      + '<div><div style="font-weight:700;margin-bottom:6px">時間</div><div class="qev-time"><input type="time" id="qevStart" value="' + esc(v.start) + '" aria-label="始まる時間"> 〜 <input type="time" id="qevEnd" value="' + esc(v.end) + '" aria-label="終わる時間"><small>（終わりは空でもよい）</small></div></div>'
      + '<label>会の名前 <input id="qevTitle" maxlength="40" value="' + esc(v.title) + '" placeholder="カフェ会／勉強会 など"></label>'
      + '<label>やること <textarea id="qevWhat" maxlength="400" rows="3" placeholder="例：近況と、最近やってみたことを1人1つずつ話す">' + esc(v.what) + "</textarea></label>"
      + '<div><div style="font-weight:700;margin-bottom:6px">開き方</div><div class="qev-mode" data-mode="' + (v.mode === "online" ? "online" : "real") + '">'
      + '<button type="button" data-qev-mode="real">🏠 リアル（会場）</button><button type="button" data-qev-mode="online">💻 オンライン（URL）</button></div></div>'
      + '<div id="qevRealBox"><label>会場 <input id="qevPlace" maxlength="120" value="' + esc(v.place) + '" placeholder="例：〇〇カフェ（〇〇駅 徒歩3分）"></label>'
      + '<label>会場の地図（任意） <input id="qevMap" maxlength="300" value="' + esc(v.mapUrl) + '" placeholder="https://maps.google.com/…"></label></div>'
      + '<div id="qevOnlineBox" hidden><label>オンラインのURL <input id="qevUrl" maxlength="300" value="' + esc(v.url) + '" placeholder="https://meet.google.com/…（あとからでもよい）"></label></div>'
      + '<label>ひとこと（任意） <input id="qevNote" maxlength="200" value="' + esc(v.note) + '" placeholder="例：飲み物代は各自。初めての人も歓迎"></label>'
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
        + (((d.december && d.december.special) || []).filter((x) => x.date === s.date).map((x) => ' <span style="color:#9A6A2B">🎄 ' + esc(x.name) + "</span>")[0] || "")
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
    if (save) { mountForm(body, null); save.onclick = () => saveForm(null); }
  }
  function readForm() {
    const val = (id) => (document.getElementById(id) || {}).value || "";
    const mode = ((document.querySelector("#questEventsPanel .qev-mode") || {}).dataset || {}).mode === "online" ? "online" : "real";
    return { date: val("qevDate"), start: val("qevStart"), end: val("qevEnd"), title: val("qevTitle").trim() || "会",
      what: val("qevWhat"), mode, place: val("qevPlace"), mapUrl: val("qevMap").trim(), url: val("qevUrl").trim(), note: val("qevNote") };
  }
  function edit(id) {
    const s = (S.data.sessions || []).find((x) => x.id === id);
    if (!s) return;
    S.editing = id;
    render();
    const body = document.getElementById("qevBody");
    body.insertAdjacentHTML("afterbegin", form(s));
    mountForm(body, s);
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
    if (!v.date) { alert("カレンダーで日付を押して選んでください。"); return; }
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
  /* お知らせ（全員のカレンダーに出る）。12月の予定は最初から入っている（サーバーの DEFAULT_SITE_EVENTS） */
  const KIND = { notice: "📢 お知らせ", bonus: "🎁 ボーナス", city: "🏙️ City の催し", x: "🎯 X（抽選など）", event: "✨ イベント" };
  async function loadSite() {
    const box = document.getElementById("qevSite");
    if (!box) return;
    try {
      S.index = await window.questEventsAdminApi("/");
      S.siteEditing = null;
      renderSite();
    } catch (e) { box.innerHTML = '<p class="empty" style="text-align:left">' + esc(errText(e)) + "</p>"; }
  }
  function siteForm(e) {
    const v = e || { date: "", end: "", time: "", kind: "notice", title: "", detail: "" };
    const span = v.end && v.end > v.date ? Math.round((Date.parse(v.end) - Date.parse(v.date)) / 86400000) + 1 : 1;
    return '<div class="qev-form" style="display:grid;gap:10px;background:#faf7f0;border:1px solid #ddd;border-radius:12px;padding:16px;margin:10px 0">'
      + '<b style="font-size:16px">' + (e ? "このお知らせを直す" : "お知らせを足す") + "</b>"
      + '<div><div style="font-weight:700;margin-bottom:6px">日付</div><div class="qev-cal" id="qevSiteCal"></div><input type="hidden" id="qevSiteDate" value="' + esc(v.date) + '"></div>'
      + '<label>何日間（1なら その日だけ） <input type="number" id="qevSiteDays" min="1" max="31" value="' + span + '" style="width:120px"></label>'
      + '<label>時間（任意・例：19:00〜 ／ 23:59まで） <input id="qevSiteTime" maxlength="20" value="' + esc(v.time) + '"></label>'
      + '<label>種類 <select id="qevSiteKind">' + Object.keys(KIND).map((k) => '<option value="' + k + '"' + (v.kind === k ? " selected" : "") + ">" + KIND[k] + "</option>").join("") + "</select></label>"
      + '<label>見出し <input id="qevSiteTitle" maxlength="60" value="' + esc(v.title) + '" placeholder="例：年末の大掃除クエストDay"></label>'
      + '<label>くわしく（任意） <textarea id="qevSiteDetail" maxlength="300" rows="3">' + esc(v.detail) + "</textarea></label>"
      + '<div class="actions"><button class="act ok" id="qevSiteSave">' + (e ? "直して保存" : "足して保存") + "</button>" + (e ? '<button class="act neutral" id="qevSiteCancel">やめる</button>' : "") + "</div></div>";
  }
  function renderSite() {
    const box = document.getElementById("qevSite");
    if (!box || !S.index) return;
    style();
    const list = S.index.siteEvents || [];
    const rows = list.map((e) => '<div class="row" style="align-items:flex-start;gap:10px"><span style="flex:1;min-width:0"><b>'
      + esc(dayLabel(e) + (e.end && e.end !== e.date ? "〜" + dayLabel({ date: e.end }) : "") + " " + (e.time || "") + " " + (KIND[e.kind] || "").split(" ")[0] + " " + e.title) + "</b>"
      + (e.detail ? "<br><small>" + esc(e.detail) + "</small>" : "") + "</span>"
      + '<span style="display:flex;gap:6px"><button class="act neutral" data-qev-sedit="' + esc(e.id) + '">直す</button><button class="act no" data-qev-sdel="' + esc(e.id) + '">消す</button></span></div>').join("");
    const editing = S.siteEditing ? list.find((x) => x.id === S.siteEditing) : null;
    box.innerHTML = (editing ? siteForm(editing) : "") + (rows || '<p class="empty">お知らせはありません。</p>') + (editing ? "" : siteForm(null)) + '<div id="qevSiteMsg" class="empty" style="text-align:left"></div>';
    const marks = {};
    list.forEach((x) => { marks[x.date] = (marks[x.date] || 0) + 1; });
    mountCal(box.querySelector("#qevSiteCal"), box.querySelector("#qevSiteDate"), editing ? editing.date : "",
      (key) => (marks[key] ? { text: "📢 " + marks[key], label: "お知らせ " + marks[key] } : null));
    box.querySelectorAll("[data-qev-sedit]").forEach((b) => { b.onclick = () => { S.siteEditing = b.dataset.qevSedit; renderSite(); }; });
    box.querySelectorAll("[data-qev-sdel]").forEach((b) => { b.onclick = () => { if (confirm("このお知らせを消しますか？")) putSite(list.filter((x) => x.id !== b.dataset.qevSdel), "消しました。"); }; });
    const cancel = document.getElementById("qevSiteCancel");
    if (cancel) cancel.onclick = () => { S.siteEditing = null; renderSite(); };
    document.getElementById("qevSiteSave").onclick = () => {
      const val = (id) => (document.getElementById(id) || {}).value || "";
      const date = val("qevSiteDate");
      if (!date) { alert("カレンダーで日付を押して選んでください。"); return; }
      const n = Math.max(1, Math.min(31, Number(val("qevSiteDays")) || 1));
      const end = n > 1 ? new Date(Date.parse(date + "T12:00:00Z") + (n - 1) * 86400000).toISOString().slice(0, 10) : "";
      const row = { date, end, time: val("qevSiteTime").trim(), kind: val("qevSiteKind"), title: val("qevSiteTitle").trim(), detail: val("qevSiteDetail") };
      if (!row.title) { alert("見出しを入れてください。"); return; }
      const next = editing ? list.map((x) => (x.id === editing.id ? Object.assign({}, x, row) : x)) : list.concat([row]);
      putSite(next, editing ? "直しました。" : "足しました。Emu のカレンダーに出ます。");
    };
  }
  async function putSite(events, okText) {
    try {
      const r = await window.questEventsAdminApi("/site", { method: "PUT", body: { events } });
      S.index.siteEvents = r.events;
      S.siteEditing = null;
      renderSite();
      const m = document.getElementById("qevSiteMsg"); if (m) m.textContent = okText;
    } catch (e) {
      const m = document.getElementById("qevSiteMsg");
      if (m) m.textContent = e && (e.code === "TITLE_REQUIRED") ? "見出しを入れてください。" : errText(e); else alert(errText(e));
    }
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
