/* City の左下のログ（2026-12-21 創業者「誰が何をしたか、新しく入ってきたか、リアクションできるように」）。
   出すもの: City に来た人、Emu に届いた知識、終わった依頼、自分のしたこと。場所（誰がどこにいるか）は出さない・送らない（通信仕様の追加になるため、別に報告）。
   記録はこの PC の確認用データベースだけ。住民の台詞は作らない（ここに出す文は City のお知らせ） */
(function () {
  'use strict';
  if (window.SPCityLog) return;
  var box, list, pill, items = [], local = [], open = false, seen = 0, timer = 0, busy = false, off = false;
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var narrow = function () { return matchMedia('(max-width:700px), (pointer:coarse) and (max-height:520px)').matches; };
  var who = function (i) { return i.mine ? 'あなた' : (i.name ? i.name + ' さん' : 'SchoolPark の住民'); };
  function text(i) {
    if (i.kind === 'in') return i.mine ? 'あなたが City に来ました' : who(i) + 'が City に来ました';
    if (i.kind === 'post') return who(i) + 'が Emu に知識「' + i.title + '」を届けました';
    if (i.kind === 'quest') return who(i) + 'が' + i.resident + 'の依頼「' + i.title + '」を終えました';
    return i.text || '';
  }
  function ago(t) { var s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? 'いま' : s < 3600 ? Math.floor(s / 60) + '分前' : s < 86400 ? Math.floor(s / 3600) + '時間前' : Math.floor(s / 86400) + '日前'; }
  function all() { return items.concat(local).sort(function (a, b) { return b.at - a.at; }).slice(0, 20); }
  function draw() {
    if (!box) return; var v = all(), fresh = v.filter(function (i) { return i.at > seen && !i.mine; }).length;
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
      try { var r = await fetch('/api/phase02/city/feed', { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) { items = ((await r.json()).items || []).filter(function (i) { return i && i.id && i.at; }); off = false; } else if (r.status === 401 || r.status === 404) off = true; } catch (e) { }
      busy = false; draw();
    }
    timer = setTimeout(pull, 20000);
  }
  function make() {
    box = document.createElement('section'); box.id = 'cityLog'; box.className = 'city-log'; box.setAttribute('aria-label', 'City のログ'); box.hidden = true;
    box.innerHTML = '<button type="button" class="lg-pill" aria-expanded="false" aria-controls="cityLogList">ログ<b aria-label="新しいお知らせ"></b></button><ol id="cityLogList" class="lg-list" aria-live="polite"></ol><p class="lg-note">場所は表示しません。City に来た人の表示名が出ます。</p>';
    document.body.appendChild(box); list = box.querySelector('ol'); pill = box.querySelector('.lg-pill');
    pill.onclick = function () { open = !open; draw(); };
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
    show: function () { open = true; pull(); draw(); if (pill) pill.focus(); },
    /* 冷蔵庫くん（reizo-agent.js）が読む。記録が読めない所では null */
    list: function () { return off ? null : all().map(function (i) { return Object.assign({}, i); }); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', make); else make();
})();
