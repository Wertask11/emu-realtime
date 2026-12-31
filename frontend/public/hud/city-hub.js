/* メイン画面（2026-12-31 創業者の手書きの図）: 左に地球儀、右に SchoolParkパスポート、左下に 設定・コメント・実績。
   地球儀の場所を押すと、そのまま入る（「スタートは、やっぱいらない」）。入ってよいかは /city のサーバーが先に確かめていて、街を開くときにもう一度確かめる。
   街（約 41MB）は、この画面を見ている間に先に受け取る */
window.SPCityHub = (function () {
  'use strict';
  var INQ = 'https://emu-inquiry-os.onrender.com/', hub = null, globe = null, pass = null, H = null, clock = 0, tip = 0, back = null, shutTell = null;
  var PINS = [
    { k: 'city', name: 'Emu forS', sub: '押して入る', lat: 9, lon: 160, cls: 'is-go is-big' },
    { k: 'inquiry', name: 'Emu Inquiry OS', sub: '探究ノートをひらく', lat: -19, lon: 143, cls: 'is-go' },
    { k: 'fukuoka', name: '国土省の福岡', lat: 33.6, lon: 130.4, cls: 'is-left' },
    { k: 'wa', name: '和', lat: 45, lon: 143 },
    { k: 'chu', name: '中', lat: 6, lon: 101, cls: 'is-left' },
    { k: 'yo', name: '洋', lat: 47, lon: 8 }
  ];
  var ICON = {
    set: '<path d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Z"/><path d="m19.4 13.6 1.6 1.2-1.9 3.3-1.9-.7a7.6 7.6 0 0 1-2 1.2l-.3 2h-3.8l-.3-2a7.6 7.6 0 0 1-2-1.2l-1.9.7L5 14.8l1.6-1.2a7.7 7.7 0 0 1 0-3.2L5 9.2l1.9-3.3 1.9.7a7.6 7.6 0 0 1 2-1.2l.3-2h3.8l.3 2a7.6 7.6 0 0 1 2 1.2l1.9-.7L21 9.2l-1.6 1.2a7.7 7.7 0 0 1 0 3.2Z" transform="translate(-1 0)"/>',
    chat: '<path d="M4 5h16v11H11l-4.5 3.6V16H4Z"/><path d="M8 9.2h8M8 12.2h5"/>', deeds: '<path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 5.5H4c0 3 1.2 4.6 3.4 5M17 5.5h3c0 3-1.2 4.6-3.4 5M12 14v3.5M8.5 20h7M10 17.5h4"/>'
  };
  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }
  function n(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  var q = function (s) { return hub.querySelector(s); };

  /* ---- 街のファイルを先に受け取る。置き場所と形は、街の読み込み役（city-app/index.html の sp-city）と同じ。だめでも街が自分で読む ---- */
  var SIZE = { 'framework.js': [69730, 4.95], wasm: [7512953, 5.17], data: [33688267, 3.37] };   // サーバーが大きさを知らせないときの大きさと、ほどいたときの割合
  function warm() {
    var w = { all: 0, bytes: 0, end: false, pct: function () { return w.all ? Math.min(99, Math.floor(100 * w.bytes / w.all)) : 0; } };
    if (!window.caches || navigator.connection && navigator.connection.saveData) { w.end = true; w.done = Promise.resolve(); return w; }
    w.done = caches.open('sp-city').then(function (box) {
      return Promise.all(Object.keys(SIZE).map(async function (k) {
        var url = location.origin + '/city-app/Build/web_city_embed.' + k + '.unityweb', old = await box.match(url), tag = old && old.headers.get('ETag');
        var r = await fetch(url, tag ? { headers: { 'If-None-Match': tag } } : {}); if (r.status !== 200 || !r.body || !r.headers.get('ETag')) return;
        var zip = !!r.headers.get('Content-Encoding') || !r.headers.get('Content-Length'), len = +r.headers.get('Content-Length') || SIZE[k][0]; w.all += zip ? len * SIZE[k][1] : len;
        var h = new Headers(); ['ETag', 'Content-Type', 'Content-Length', 'Content-Encoding'].forEach(function (x) { var v = r.headers.get(x); if (v) h.set(x, v); });
        await box.put(url, new Response(r.body.pipeThrough(new TransformStream({ transform: function (b, c) { w.bytes += b.length; c.enqueue(b); } })), { headers: h }));
      }));
    }).catch(function () { }).then(function () { w.end = true; });
    return w;
  }

  function say(t) { var p = q('.hub-tip'); p.textContent = t; p.classList.add('is-say'); clearTimeout(tip); tip = setTimeout(function () { if (hub) { p.textContent = p.dataset.t; p.classList.remove('is-say'); } }, 4500); }
  function card() {
    var m = H.me(), a = q('.hub-face'); q('.hub-name').textContent = m.name || '名前はまだありません'; a.textContent = m.avatar ? '' : [...(m.name || '人')][0]; a.style.backgroundImage = m.avatar ? 'url("' + m.avatar + '")' : '';
  }
  /* ---- パスポート（入口・街と同じ本） ---- */
  function passport(page, act) {
    if (pass) return; pass = el('<div class="hub-pass" role="dialog" aria-modal="true" aria-label="SchoolParkパスポート"><button type="button" class="hub-back">とじる</button></div>'); pass.firstElementChild.onclick = shutPass;
    var f = document.createElement('iframe'); f.title = 'SchoolParkパスポート'; f.src = '/entry/?bare=1&panel=' + (act || '') + '#/35/p' + (page || 1);
    f.addEventListener('load', function () { try { var b = f.contentDocument.body, own = function () { if (pass) pass.classList.toggle('is-book', b.classList.contains('sp-passport-open')); }; own(); new MutationObserver(own).observe(b, { attributes: true, attributeFilter: ['class'] }); f.focus(); } catch (e) { } });
    pass.insertBefore(f, pass.firstChild); hub.appendChild(pass);
  }
  function shutPass() { if (!pass) return; pass.remove(); pass = null; card(); var b = q('.hub-card'); if (b) b.focus(); }
  function heard(e) { if (pass && e.origin === location.origin && e.source === pass.querySelector('iframe').contentWindow && e.data && e.data.type === 'sp-panel-close') shutPass(); }

  /* ---- Emu Inquiry OS は別のタブで開く。あちらの「パスポートで入る」は、この端末の Emu のログインを使うので、同じ人のままログインを済ませてから進む（live.cjs の inquiry）。だめでも、そのまま開く ---- */
  function inquiry(opt) {
    var t = window.open('', '_blank'); say(t ? '別のタブで開きます。はじめは1分ほどかかることがあります' : '新しいタブを開けませんでした。ブラウザの設定を確かめてください'); if (!t) return;
    try { t.opener = null; t.document.title = 'Emu Inquiry OS'; t.document.body.textContent = 'Emu Inquiry OS を開いています…'; } catch (e) { }
    Promise.resolve().then(function () { return opt.emu('inquiry'); }).catch(function () { return INQ; }).then(function (u) { t.location.replace(u); });
  }

  /* ---- 実績 ---- */
  function day(t) { return t ? new Date(t).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }) : ''; }
  function block(name, list, none) {
    var s = n('section'), h = n('h3', '', name); s.appendChild(h);
    if (list === undefined) { h.appendChild(n('small', '', '準備中')); s.className = 'is-soon'; return s; }
    if (list === null) { h.appendChild(n('small', '', '取得できません')); return s; }
    h.appendChild(n('small', '', list.length + '件')); if (!list.length) { s.appendChild(n('p', '', none)); return s; }
    var u = n('ul'); list.forEach(function (x) { var l = n('li'); l.appendChild(n('b', '', x.title)); l.appendChild(n('span', '', [x.note, day(x.at), x.chain ? 'ブロックチェーンに記録' : ''].filter(Boolean).join('　'))); u.appendChild(l); }); s.appendChild(u); return s;
  }
  function deeds(from) {
    back = from; var w = el('<div class="oc-win hub-deeds" role="dialog" aria-modal="true" aria-label="実績"><div class="oc-card"><header><b>実績</b><small>SchoolPark の中で、あなたがしたこと</small><button type="button" class="oc-x" aria-label="閉じる">×</button></header><div class="hub-list"><p role="status">読み込んでいます…</p></div><footer><button type="button">証明をひらく・受け取る</button></footer></div></div>'), box = w.querySelector('.hub-list');
    var close = function () { w.remove(); if (back) back.focus(); }; w.querySelector('.oc-x').onclick = close; w.onclick = function (e) { if (e.target === w) close(); }; w.onkeydown = function (e) { if (e.key === 'Escape') close(); };
    w.querySelector('footer button').onclick = function () { close(); H.openEmu('effort', back); };
    hub.appendChild(w); w.querySelector('.oc-x').focus();
    (function read() {
      fetch('/api/phase02/city/deeds', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw Error('x'); return r.json(); }).then(function (d) {
        box.textContent = '';
        [['Emu forS', d.emu, '住民の依頼を終えると、ここに残ります。'], ['Emu Inquiry OS', d.inquiry, '探究を最後まで終えて受け取ると、ここに残ります。'], ['イベント・SchoolPark Bridge', d.event, 'イベントや協力先の探究に参加すると、ここに残ります。'], ['国土省の福岡'], ['和'], ['洋'], ['中']].forEach(function (x) { box.appendChild(block(x[0], x[1], x[2])); });
      }, function () { box.textContent = ''; box.appendChild(n('p', '', '読み込めませんでした。')); var b = n('button', '', 'もう一度読み込む'); b.type = 'button'; b.onclick = function () { box.innerHTML = '<p role="status">読み込んでいます…</p>'; read(); }; box.appendChild(b); });
    })();
  }

  function draw(w) {
    hub = el('<main id="city-hub"><canvas aria-hidden="true"></canvas><div class="hub-ball"></div><nav class="hub-pins" aria-label="地球儀の場所"></nav>' +
      '<h1>SchoolPark</h1><p class="hub-tip" role="status"></p>' +
      '<button type="button" class="hub-card"><span class="hub-kick">SCHOOLPARK PASSPORT</span><span class="hub-who"><i class="hub-face" aria-hidden="true"></i><span><b class="hub-name">読み込んでいます…</b></span></span><small class="hub-id"></small><span class="hub-pass-ok">公式パス 確認済み</span><span class="hub-open">パスポートをひらく</span></button>' +
      '<div class="hub-btns">' + [['set', '設定'], ['chat', 'コメント'], ['deeds', '実績']].map(function (x) { return '<button type="button" data-hub="' + x[0] + '"><i><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[x[0]] + '</svg><em hidden></em></i>' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="hub-turn"><button type="button" aria-label="地球儀を左へ回す">‹</button><button type="button" aria-label="地球儀を右へ回す">›</button></div></main>');
    var t = q('.hub-tip'); t.dataset.t = t.textContent = '地球儀を回して、行きたい場所を押してください';
    PINS.forEach(function (p) {
      var a = document.createElement('button'); a.type = 'button';
      a.className = 'hub-pin ' + (p.cls || ''); a.dataset.pin = p.k; a.innerHTML = '<i></i><span><b>' + p.name + '</b><small>' + (p.sub || '準備中') + '</small></span>'; p.el = a; q('.hub-pins').appendChild(a);
    });
    document.body.appendChild(hub); document.documentElement.classList.add('hub-on');
    globe = window.SPGlobe(q('canvas'), q('.hub-ball'), PINS, [141, 14]);
    var turns = hub.querySelectorAll('.hub-turn button'); turns[0].onclick = function () { globe.spin(-60, 0); }; turns[1].onclick = function () { globe.spin(60, 0); };
    q('.hub-card').onclick = function () { passport(1, ''); };
    q('[data-hub=set]').onclick = function () { H.set(this); }; q('[data-hub=chat]').onclick = function () { this.querySelector('em').hidden = true; window.SPCityChat.open(this); }; q('[data-hub=deeds]').onclick = function () { deeds(this); };
    addEventListener('message', heard);
    fetch('/api/setup/me', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (v) { if (hub && v.schoolParkId) { q('.hub-id').textContent = v.schoolParkId; H.id(v.schoolParkId); } }, function () { });
    var look = function () { if (document.hidden || !hub) return; window.SPCityChat.fresh().then(function (c) { if (!hub) return; var e = q('[data-hub=chat] em'); e.hidden = !c || document.body.classList.contains('oc-open'); e.textContent = c > 99 ? '99+' : c; }); };
    look(); var slow = setInterval(look, 30000);
    var go = q('[data-pin=city] small'); clock = setInterval(function () { var s = w.end || !w.all ? PINS[0].sub : '読み込み ' + w.pct() + '%'; if (go.textContent !== s) go.textContent = s; }, 250);
    shutTell = function () { clearInterval(slow); clearInterval(clock); clearTimeout(tip); removeEventListener('message', heard); };
  }
  function end() { if (!hub) return; shutTell(); globe.end(); window.SPCityChat.close(); hub.remove(); hub = globe = pass = null; document.documentElement.classList.remove('hub-on'); }

  return {
    /* 街に入る場所が押されるまで待つ。戻り値は、先に受け取っている街のファイルの進み具合 */
    open: function (opt) {
      H = window.SPCityHud; opt.passport = passport; var w = warm(); draw(w);
      H.hub(opt).then(function () { if (hub) card(); }, function () { if (hub) q('.hub-name').textContent = '名前を読み込めませんでした'; });
      return new Promise(function (ok) {
        q('.hub-pins').addEventListener('click', function (e) {
          var b = e.target.closest('.hub-pin'); if (!b) return; if (e.detail && globe.dragged()) { e.preventDefault(); return; }   // 回したときは、押したことにしない
          var p = PINS.find(function (x) { return x.k === b.dataset.pin; });
          if (p.k === 'city') { end(); ok(w); } else if (p.k === 'inquiry') inquiry(opt); else { globe.to(p.lon, p.lat); say(p.name + ' は準備中です'); }
        });
      });
    }, end: end
  };
})();
