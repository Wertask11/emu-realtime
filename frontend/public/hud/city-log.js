/* City の左下のログ（2026-12-21 創業者「誰が何をしたか、新しく入ってきたか、リアクションできるように」）。
   出すもの: City に来た人、Emu に届いた知識、終わった依頼、水やり、ひとこと、自分のしたこと。場所（誰がどこにいるか）は出さない・送らない。
   2026-12-30 創業者「全部入れる」: いま City にいる人（人数と表示名）、ひとこと（決まった言葉から選ぶ。1 日 1 つ）、集まる時間（決めるのは運営だけ）。どれもログと同じ 1 本の読み取りに乗せる（通信を増やさない）。
   記録はこの PC の確認用データベースだけ。住民の台詞は作らない（ここに出す文は City のお知らせ） */
(function () {
  'use strict';
  if (window.SPCityLog) return;
  var box, list, pill, items = [], local = [], open = false, seen = 0, timer = 0, busy = false, off = false, here = null, meet = null, phrases = [], skew = 0, form = '', bar = null, places = null;
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var narrow = function () { return matchMedia('(max-width:700px), (pointer:coarse) and (max-height:520px)').matches; };
  var who = function (i) { return i.mine ? 'あなた' : (i.name ? i.name + ' さん' : 'SchoolPark の住民'); };
  function text(i) {
    if (i.kind === 'in') return i.mine ? 'あなたが City に来ました' : who(i) + 'が City に来ました';
    if (i.kind === 'post') return who(i) + 'が Emu に知識「' + i.title + '」を届けました';
    if (i.kind === 'quest') return who(i) + 'が' + i.resident + 'の依頼「' + i.title + '」を終えました';
    if (i.kind === 'water') return who(i) + 'が知恵の樹に水をあげました' + (i.n > 1 ? '（' + i.n + ' 回）' : '');
    if (i.kind === 'note') return who(i) + '「' + i.text + '」';
    return i.text || '';
  }
  /* 集まる時間（日本時間で出す。端末の時計がずれていても、サーバーの時刻で数える） */
  var WD = ['日', '月', '火', '水', '木', '金', '土'];
  function clock() { return Date.now() + skew; }
  function jst(t) { var d = new Date(t + 9 * 36e5), p = function (n) { return (n < 10 ? '0' : '') + n; }; return { day: (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '（' + WD[d.getUTCDay()] + '）', time: p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()), key: d.toISOString().slice(0, 10) }; }
  function when(n) { var s = jst(n.start), now = clock(); return n.start <= now ? 'いま集まっています（' + jst(n.end).time + ' まで）' : (s.key === jst(now).key ? '今日' : s.key === jst(now + 864e5).key ? '明日' : s.day) + ' ' + s.time + '〜' + jst(n.end).time; }
  function cur() { var n = meet && meet.next; return n && n.end > clock() ? n : null; }
  function goMeet() { var n = cur(); if (!n) return; if (open) { open = false; draw(); } if (!window.SPReizoAgent || !window.SPReizoAgent.goSpot || !window.SPReizoAgent.goSpot(n.place)) say('いまは移動できません。指輪の「場所へ移動」から行けます。'); }
  function say(t) { var m = box && box.querySelector('.lg-msg'); if (m) { m.textContent = t || ''; m.hidden = !t; } }
  /* 30 分前から終わりまで、画面の上に出す（大階段のライブの知らせが出ている間は、そちらを先に） */
  function drawBar() {
    var n = cur(), left = n ? n.start - clock() : 0, hud = document.getElementById('spCityHud'), live = document.querySelector('.cs-pill:not(.lg-bar):not([hidden])'), on = !!(n && left <= 18e5 && !live && !open && hud && !hud.hidden);
    if (!bar) { if (!on) return; bar = document.createElement('button'); bar.type = 'button'; bar.className = 'cs-pill lg-bar'; bar.onclick = goMeet; hud.appendChild(bar); }
    bar.hidden = !on; if (on) { var t = left > 0 ? '⏰ あと' + Math.max(1, Math.ceil(left / 6e4)) + '分で「' + n.title + '」　' + n.placeName + 'へ行く' : '🎉 いま「' + n.title + '」　' + n.placeName + 'へ行く'; if (bar.textContent !== t) bar.textContent = t; }
  }
  function drawTop() {
    var q = function (s) { return box.querySelector(s); }, n = cur(), others = here ? here.n - 1 : 0;
    q('.lg-n').textContent = others > 0 ? 'いま' + here.n + '人' : '';
    q('.lg-here').textContent = !here ? '' : others > 0 ? 'いま City に ' + here.n + ' 人います。あなたと、' + here.names.slice(0, 8).map(function (x) { return x ? x + ' さん' : 'SchoolPark の住民'; }).join('、') + (others > Math.min(8, here.names.length) ? ' ほか' : '') : 'いま City にいるのは、あなただけです。';
    q('.lg-meet').hidden = !n; if (n) { q('.lg-meet span').textContent = (n.start <= clock() ? '' : '次の集まり：') + when(n) + '「' + n.title + '」' + n.placeName; q('.lg-go').hidden = n.start - clock() > 18e5; }
    q('.lg-say').hidden = !phrases.length; q('.lg-set').hidden = !(meet && meet.places);
    q('.lg-forms').hidden = !form; var P = window.SPCityPeers && window.SPCityPeers.on(); q('.lg-me').hidden = !P; q('.lg-note').textContent = P ? '近くの人には、おたがいの姿と表示名が見えます。「わたしの姿」で隠せます。' : 'どこにいるかは表示しません。City に来た人の表示名が出ます。';
  }
  function openForm(k) {
    form = form === k ? '' : k; say(''); var f = box.querySelector('.lg-forms'); f.textContent = '';
    if (form === 'me' && window.SPCityPeers) window.SPCityPeers.form(f, function (t) { say(t); });
    if (form === 'say') { f.innerHTML = '<p>ひとこと（1日1つ。選び直すと入れ替わります）</p><div class="lg-words">' + phrases.map(function (t, i) { return '<button type="button" data-k="' + i + '">' + esc(t) + '</button>'; }).join('') + '</div>'; }
    if (form === 'set') {
      var s = meet.setting || { title: '', place: 'stage', weekday: 6, date: '', time: '21:00', minutes: 60 }, opt = function (v, t, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(t) + '</option>'; };
      f.innerHTML = '<form class="lg-meetform"><label>題名<input name="title" maxlength="30" required value="' + esc(s.title) + '" placeholder="土曜の集まり"></label><label>場所<select name="place">' + Object.keys(meet.places).map(function (k2) { return opt(k2, meet.places[k2], k2 === s.place); }).join('') + '</select></label><label>くり返し<select name="weekday">' + WD.map(function (d, i) { return opt(i, '毎週 ' + d + '曜', !s.date && i === s.weekday); }).join('') + opt('date', '1回だけ（日にちを決める）', !!s.date) + '</select></label><label class="lg-date">日にち<input name="date" type="date" value="' + esc(s.date || jst(clock()).key) + '"></label><label>始まり（日本時間）<input name="time" type="time" required value="' + esc(s.time) + '"></label><label>長さ<select name="minutes">' + [30, 60, 90, 120, 180].map(function (m) { return opt(m, m + '分', m === s.minutes); }).join('') + '</select></label><div><button>この時間にする</button>' + (s.on ? '<button type="button" class="lg-stop">集まりをやめる</button>' : '') + '</div></form>';
      var w = f.querySelector('[name=weekday]'), date = f.querySelector('.lg-date'); (w.onchange = function () { date.hidden = w.value !== 'date'; })();
    }
    draw();
  }
  var NG = { need_title: '題名を書いてください。', bad_time: '日にちと時間を確かめてください。', past_time: 'その時間は、もう過ぎています。', bad_place: '場所を選んでください。', too_fast: '少し待ってから、もう一度お試しください。' };
  async function post(path, body, done) {
    if (posting) return; posting = true; say('');
    try {
      var r = await fetch('/api/phase02/city/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw Error(j.error || ''); if (path === 'meet') meet = j; form = ''; box.querySelector('.lg-forms').textContent = ''; await pull(); draw(); say(done);
    } catch (e) { say(NG[e.message] || 'うまくいきませんでした。少し待ってから、もう一度お試しください。'); }
    posting = false;
  }
  var posting = false;
  function ago(t) { var s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? 'いま' : s < 3600 ? Math.floor(s / 60) + '分前' : s < 86400 ? Math.floor(s / 3600) + '時間前' : Math.floor(s / 86400) + '日前'; }
  function all() { return items.concat(local).sort(function (a, b) { return b.at - a.at; }).slice(0, 20); }
  function draw() {
    drawBar(); if (!box) return; drawTop(); var v = all(), fresh = v.filter(function (i) { return i.at > seen && !i.mine; }).length;
    box.classList.toggle('open', open); var ld = document.getElementById('city-first'), wait = !!ld && !ld.hidden; box.hidden = wait || off || !v.length && !open; if (wait) setTimeout(draw, 1000);   // City を読み込んでいる間は出さない
    pill.querySelector('b').textContent = fresh ? String(fresh) : ''; pill.setAttribute('aria-expanded', String(open));
    list.innerHTML = v.slice(0, open ? 20 : narrow() ? 0 : 4).map(function (i) {
      return '<li class="' + (i.mine ? 'mine ' : '') + 'k-' + esc(i.kind) + '"><p>' + esc(text(i)) + '<small>' + ago(i.at) + '</small></p>' +
        (i.local ? '' : '<button type="button" class="lg-cheer" data-id="' + esc(i.id) + '" aria-pressed="' + !!i.cheered + '" aria-label="拍手（' + (i.cheers || 0) + '）">👏<span>' + (i.cheers || '') + '</span></button>') + '</li>';
    }).join('') || '<li class="lg-none"><p>まだありません</p></li>';
    if (open) seen = Math.max(seen, v.length ? v[0].at : 0);
  }
  async function pull() {
    clearTimeout(timer); var hud = document.getElementById('spCityHud');
    if (!document.hidden && hud && !hud.hidden && !busy) {
      busy = true;
      try { var r = await fetch('/api/phase02/city/feed', { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) { var j = await r.json(), sent = Date.parse(r.headers.get('date') || ''); if (sent && Math.abs(sent - Date.now()) > 6e4) skew = sent - Date.now(); else skew = 0; items = (j.items || []).filter(function (i) { return i && i.id && i.at; }); here = j.here || null; meet = j.meet || null; phrases = j.phrases || []; off = false; } else if (r.status === 401 || r.status === 404) off = true; } catch (e) { }
      busy = false; draw();
    }
    timer = setTimeout(pull, hud && !hud.hidden ? 20000 : 1500);   // City に入る前は、入ったかどうかだけを見る（通信はしない）
  }
  function make() {
    box = document.createElement('section'); box.id = 'cityLog'; box.className = 'city-log'; box.setAttribute('aria-label', 'City のログ'); box.hidden = true;
    box.innerHTML = '<button type="button" class="lg-pill" aria-expanded="false" aria-controls="cityLogList">ログ<span class="lg-n"></span><b aria-label="新しいお知らせ"></b></button><div class="lg-top"><p class="lg-here"></p><p class="lg-meet" hidden><span></span><button type="button" class="lg-go">ここへ行く</button></p><div class="lg-acts"><button type="button" class="lg-chat">オープンチャット</button><button type="button" class="lg-say" hidden>ひとことを残す</button><button type="button" class="lg-me" hidden>わたしの姿</button><button type="button" class="lg-set" hidden>集まる時間を決める</button></div><p class="lg-msg" role="status" hidden></p><div class="lg-forms" hidden></div></div><ol id="cityLogList" class="lg-list" aria-live="polite"></ol><p class="lg-note">どこにいるかは表示しません。City に来た人の表示名が出ます。</p>';
    document.body.appendChild(box); list = box.querySelector('ol'); pill = box.querySelector('.lg-pill');
    pill.onclick = function () { open = !open; if (open) pull(); draw(); };
    box.querySelector('.lg-go').onclick = goMeet; if (window.SPCityChat) box.querySelector('.lg-chat').onclick = function () { window.SPCityChat.open(this); }; else box.querySelector('.lg-chat').remove(); box.querySelector('.lg-me').onclick = function () { openForm('me'); }; box.querySelector('.lg-say').onclick = function () { openForm('say'); }; box.querySelector('.lg-set').onclick = function () { openForm('set'); };
    var forms = box.querySelector('.lg-forms');
    forms.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (b) post('note', { k: +b.dataset.k }, 'ひとことを残しました。'); else if (e.target.closest('.lg-stop') && confirm('集まりをやめます。よろしいですか？')) post('meet', { on: false }, '集まりをやめました。'); });
    forms.addEventListener('submit', function (e) { e.preventDefault(); var f = e.target.elements, d = f.weekday.value === 'date'; post('meet', { title: f.title.value, place: f.place.value, weekday: d ? null : +f.weekday.value, date: d ? f.date.value : '', time: f.time.value, minutes: +f.minutes.value }, '集まる時間を決めました。みんなの City に出ます。'); });
    box.addEventListener('keydown', function (e) { e.stopPropagation(); });   // 題名を書いている間に、City が歩かないように
    setInterval(drawBar, 15000);
    list.addEventListener('click', async function (e) {
      var b = e.target.closest('.lg-cheer'); if (!b || b.disabled) return; b.disabled = true;
      try {
        var r = await fetch('/api/phase02/city/cheer', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: b.dataset.id }) });
        if (r.ok) { var j = await r.json(); items.forEach(function (i) { if (i.id === j.id) { i.cheers = j.cheers; i.cheered = j.cheered; } }); if (j.cheered && window.SPCitySound) window.SPCitySound.play('page'); }
      } catch (x) { }
      draw(); var n = list.querySelector('.lg-cheer[data-id="' + CSS.escape(b.dataset.id) + '"]'); if (n) n.focus();
    });
    open = false; draw(); pull();   // はじめは半透明の短い表示（2026-12-24 創業者「これがデフォルトで良い」）
    document.addEventListener('visibilitychange', function () { if (!document.hidden) pull(); });
  }
  window.SPCityLog = {
    /* 自分のしたこと（この画面の中だけ。サーバーには送らない） */
    mine: function (t) { local.push({ id: 'l' + Date.now() + local.length, kind: 'me', mine: true, local: true, text: String(t).slice(0, 80), at: Date.now() }); local = local.slice(-10); draw(); },
    pull: pull,
    me: function () { open = true; if (form !== 'me') openForm('me'); draw(); },   // 「わたしの姿」を開く（city-peers.js から）
    draw: draw,
    show: function () { open = true; pull(); draw(); if (pill) pill.focus(); },
    /* 冷蔵庫くん（reizo-agent.js）が読む。記録が読めない所では null */
    list: function () { return off ? null : all().map(function (i) { return Object.assign({}, i); }); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', make); else make();
})();
