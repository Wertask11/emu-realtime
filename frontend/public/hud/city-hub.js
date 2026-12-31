/* メイン画面（2026-12-31 創業者の手書きの図）: 左に地球儀、右に開いた SchoolParkパスポート、左下に 設定・コメント・実績。
   ログインした人なら、公式パスがなくても開ける（Emu Inquiry OS は公式パスがいらないため）。Emu forS の街だけは、公式パスのある人が入れる。
   地球儀の場所を押すと、そのまま入る（「スタートは、やっぱいらない」）。入ってよいかは /city のサーバーが先に確かめていて、街を開くときにもう一度確かめる。
   街（約 41MB）は、この画面を見ている間に先に受け取る */
window.SPCityHub = (function () {
  'use strict';
  var INQ = 'https://emu-inquiry-os.onrender.com/', PASS = '/entry/#/04/p2';
  var guest = '', hub = null, globe = null, pass = null, H = null, clock = 0, tip = 0, back = null, shutTell = null, load = null, asking = false;
  var PINS = [
    { k: 'city', name: 'Emu forS', sub: 'City・Sol と eS', lat: 4, lon: 160, cls: 'is-go is-big' },
    { k: 'inquiry', name: 'Emu Inquiry OS', sub: '探究ノートをひらく', lat: -19, lon: 143, cls: 'is-go' },
    { k: 'emu', name: 'Emu', sub: '今までの Emu', lat: 26, lon: 162, cls: 'is-go' },
    { k: 'fukuoka', name: 'FukuokaCity', lat: 33.6, lon: 130.4, cls: 'is-left' },
    { k: 'wa', name: '和', lat: 45, lon: 143 },
    { k: 'chu', name: '中', lat: 6, lon: 101 },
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

  function say(t) { var p = q('.hub-tip'); p.textContent = t; clearTimeout(tip); tip = setTimeout(function () { if (hub) p.textContent = ''; }, 4500); }
  function card() {
    var m = H.me(), a = q('.hub-face'); q('.hub-name').textContent = m.name || '名前はまだありません'; a.textContent = m.avatar ? '' : [...(m.name || '人')][0]; a.style.backgroundImage = m.avatar ? 'url("' + m.avatar + '")' : '';
  }
  /* ---- パスポート。別の窓を開かず、この画面の本をその場でめくる（2026-12-31 創業者「いちいち開かせずにこの画面でめくるように表示して」）。
     もくじ（この本の最初の見開き）の下に、入口・街と同じ本を card の形で入れておく。本人の記録は、めくったときに初めて読む ---- */
  var PAPER = matchMedia('(prefers-reduced-motion: reduce)'), nap = function (t) { return new Promise(function (r) { setTimeout(r, PAPER.matches ? 0 : t); }); }, turning = false, seat = null;
  function inside() { try { return pass && pass.contentWindow.SP && pass.contentWindow.SP.book && pass.contentWindow.SP.book.begin ? pass.contentWindow.SP.book : null; } catch (e) { return null; } }
  function lay() {
    if (pass || !hub) return; var f = pass = document.createElement('iframe'); f.title = 'SchoolParkパスポート'; f.tabIndex = -1; f.src = '/entry/?bare=1&panel=&card=1#/35/p1';
    f.addEventListener('load', function () { try { var b = f.contentDocument.body, own = function () { if (pass === f && hub) { var book = b.classList.contains('sp-passport-open'); q('.hub-book').classList.toggle('is-full', !book || !!b.querySelector('.bk-over')); q('.hub-back').hidden = book; } }; new MutationObserver(own).observe(b, { attributes: true, attributeFilter: ['class'], childList: true }); } catch (e) { } });
    q('.hub-book').insertBefore(f, q('.hub-back'));
  }
  async function passport(page, act) {
    if (turning || !hub || q('.hub-book').classList.contains('is-open')) return; turning = true; seat = document.activeElement; lay();
    var k = q('.hub-book'), c = q('.hub-card'), was = k.getBoundingClientRect(); c.classList.add('is-out'); await nap(400); if (!hub) return;
    k.classList.add('is-open'); if (was.width < 860) { k.classList.add('is-wide'); var now = k.getBoundingClientRect(); if (k.animate && !PAPER.matches) k.animate([{ transformOrigin: '100% 50%', transform: 'scale(' + was.width / now.width + ',' + was.height / now.height + ')' }, { transformOrigin: '100% 50%', transform: 'none' }], { duration: 300, easing: 'ease-out' }); }
    for (var i = 0; hub && !inside() && i < 200; i++) await new Promise(function (r) { setTimeout(r, 100); });   // 本がまだ届いていないとき。20 秒待っても来なければ、もくじに戻す
    if (!hub) return; turning = false; c.classList.remove('is-out'); var o = inside(); if (!o) { drop(); return say('パスポートを開けませんでした。もう一度お試しください'); }
    k.classList.add('is-ready'); pass.tabIndex = 0; o.begin(page || 1, act || ''); pass.focus();
  }
  function shutPass() {
    var k = q('.hub-book'); if (!k.classList.contains('is-open')) return; k.classList.remove('is-open', 'is-wide', 'is-full', 'is-ready'); if (pass) pass.tabIndex = -1; card();
    var c = q('.hub-card'); c.classList.add('is-in'); nap(420).then(function () { c.classList.remove('is-in'); }); if (seat && seat.isConnected && hub.contains(seat)) seat.focus();
  }
  function drop() { if (pass) pass.remove(); pass = null; q('.hub-back').hidden = true; shutPass(); }   // 本から別の画面へ進んだあとに戻るとき。次は新しく読む
  function heard(e) { if (pass && e.origin === location.origin && e.source === pass.contentWindow && e.data && e.data.type === 'sp-panel-close') shutPass(); }
  function copyId(b) { var t = q('.hub-id').textContent; if (!t) return; navigator.clipboard.writeText(t).then(function () { return 'コピーしました'; }, function () { return 'コピーできません'; }).then(function (m) { b.textContent = m; setTimeout(function () { b.textContent = 'コピー'; }, 1800); }); }

  /* 開いた本の左のページ。だれか・公式パスがあるかは、サーバーの答えだけを出す */
  function facts() {
    var put = function (k, t, c) { var e = hub && q('[data-f=' + k + ']'); if (e) { e.textContent = t; e.className = c || ''; } };
    var passed = function (v) { put('pass', v === 'verified' ? '確認済み' : v === 'wait' ? 'お届け待ち' : guest === 'unsure' ? '確かめられません' : 'まだありません', v === 'verified' ? 'is-ok' : 'is-no'); };
    passed(guest ? '' : 'verified');
    fetch('/api/phase02/me', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw Error('me'); return r.json(); }).then(function (v) {
      if (!hub) return; q('.hub-id').textContent = v.passportId || ''; if (v.passportId) H.id(v.passportId);
      put('way', (v.providers || []).filter(function (x) { return !/ウォレット/.test(x); }).join('・') || ((v.walletAddresses || []).length ? 'アプリ' : '記録なし'));
    }, function () { put('way', '取得できません'); });
    if (guest) fetch('/staging/api/setup/sale-info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (v) { if (hub && guest && (v.cardOrder || v.stableOrder && v.stableOrder.status === 'paid')) passed('wait'); }, function () { });
  }

  /* ---- Emu Inquiry OS と、今までの Emu は別のタブで開く。開いたタブ（/entry/inquiry.html）が、眠っているサーバーが起きるのを待ち、同じ人のままログインを済ませてから進む ---- */
  function tab(url) { if (!window.open(url, '_blank')) say('新しいタブを開けませんでした。ブラウザの設定を確かめてください'); }

  /* ---- 公式パスがない人が Emu forS を押したとき。もう一度サーバーに聞き、それでも入れなければ、次にできることを出す ---- */
  function door(state) {
    var from = q('[data-pin=city]'), no = state === 'none', w = el('<div class="oc-win" role="dialog" aria-modal="true" aria-label="Emu forS に入るには"><div class="oc-card hub-door"><header><b>' + (no ? 'Emu forS に入るには、公式パスが必要です' : '公式パスを確かめられませんでした') + '</b><button type="button" class="oc-x" aria-label="閉じる">×</button></header><p>' + (no ? 'もう持っている方は、買ったときの方法でログインしてください。買い直す必要はありません。Emu Inquiry OS は、公式パスがなくても使えます。' : '少し待ってから、もう一度 Emu forS を押してください。') + '</p><footer>' + (no ? '<a href="' + PASS + '">公式パスを見る</a><a class="is-sub" href="/entry/#/08/more">別の方法でログイン</a>' : '<button type="button">閉じる</button>') + '</footer></div></div>');
    var close = function () { w.remove(); from.focus(); }; w.onclick = function (e) { if (e.target === w || e.target.tagName === 'BUTTON') close(); }; w.onkeydown = function (e) { if (e.key === 'Escape') close(); };
    hub.appendChild(w); w.querySelector('.oc-x').focus();
  }

  /* ---- 実績 ---- */
  function day(t) { return t ? new Date(t).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' }) : ''; }
  function block(name, list, none) {
    var s = n('section'), h = n('h3', '', name); s.appendChild(h);
    if (list === undefined) { h.appendChild(n('small', '', '準備中')); s.className = 'is-soon'; return s; }
    if (list === null) { h.appendChild(n('small', '', '取得できません')); return s; }
    h.appendChild(n('small', '', list.length + '件')); if (!list.length) { s.appendChild(n('p', '', none)); return s; }
    var u = n('ul'); list.forEach(function (x) { var l = n('li'); l.appendChild(n('b', '', x.title)); l.appendChild(n('span', '', [x.note, day(x.at), x.chain ? '消えない記録' : ''].filter(Boolean).join('　'))); u.appendChild(l); }); s.appendChild(u); return s;
  }
  function deeds(from) {
    back = from; var w = el('<div class="oc-win hub-deeds" role="dialog" aria-modal="true" aria-label="実績"><div class="oc-card"><header><b>実績</b><small>SchoolPark の中で、あなたがしたこと</small><button type="button" class="oc-x" aria-label="閉じる">×</button></header><div class="hub-list"><p role="status">読み込んでいます…</p></div><footer><button type="button">証明をひらく・受け取る</button></footer></div></div>'), box = w.querySelector('.hub-list');
    var close = function () { w.remove(); if (back) back.focus(); }; w.querySelector('.oc-x').onclick = close; w.onclick = function (e) { if (e.target === w) close(); }; w.onkeydown = function (e) { if (e.key === 'Escape') close(); };
    w.querySelector('footer button').onclick = function () { close(); H.openEmu('effort', back); };
    hub.appendChild(w); w.querySelector('.oc-x').focus();
    (function read() {
      fetch('/api/phase02/city/deeds', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw Error('x'); return r.json(); }).then(function (d) {
        box.textContent = '';
        [['Emu forS', d.emu, '街の住民の依頼を終えると、ここに残ります。'], ['Emu', d.old || null, '今までの Emu のクエストを終えると、ここに残ります。'], ['Emu Inquiry OS', d.inquiry, '探究を最後まで終えて受け取ると、ここに残ります。'], ['イベント・SchoolPark Bridge', d.event, 'イベントや協力先の探究に参加すると、ここに残ります。'], ['FukuokaCity'], ['和'], ['洋'], ['中']].forEach(function (x) { box.appendChild(block(x[0], x[1], x[2])); });
      }, function () { box.textContent = ''; box.appendChild(n('p', '', '読み込めませんでした。')); var b = n('button', '', 'もう一度読み込む'); b.type = 'button'; b.onclick = function () { box.innerHTML = '<p role="status">読み込んでいます…</p>'; read(); }; box.appendChild(b); });
    })();
  }

  function draw() {
    hub = el('<main id="city-hub"><canvas aria-hidden="true"></canvas><div class="hub-ball"></div><nav class="hub-pins" aria-label="地球儀の場所"></nav>' +
      '<h1>SchoolPark</h1><p class="hub-tip" role="status"></p>' +
      '<div class="hub-book"><p class="hub-wait" role="status">読み込んでいます…</p><section class="hub-card" aria-label="SchoolParkパスポート"><div class="hub-l"><span class="hub-top"><b class="hub-kick">私は誰なのか</b><button type="button" data-page="1">くわしく</button></span><span class="hub-who"><i class="hub-face" aria-hidden="true"></i><b class="hub-name">読み込んでいます…</b></span><span class="hub-no"><span><small>SCHOOLPARK ID</small><button type="button" data-copy aria-label="SchoolPark ID をコピー">コピー</button></span><b class="hub-id"></b></span>' +
      '<span class="hub-f">入り方<b data-f="way">…</b></span><span class="hub-f">公式パス<b data-f="pass">…</b></span></div>' +
      '<div class="hub-r"><b class="hub-kick">SchoolParkパスポート</b>' + ['私は何をしてきたのか', '私はどんな価値を渡してきたのか', '私の持ちもの', '私の支払い'].map(function (t, i) { return '<button type="button" data-page="' + (i + 2) + '"><i>' + (i + 2) + '</i>' + t + '</button>'; }).join('') + (guest ? '<a href="' + PASS + '">公式パスを見る</a>' : '') + '</div></section><button type="button" class="hub-back" hidden>もくじに戻る</button></div>' +
      '<div class="hub-btns">' + [['set', '設定'], ['chat', 'コメント'], ['deeds', '実績']].map(function (x) { return '<button type="button" data-hub="' + x[0] + '"><i><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[x[0]] + '</svg><em hidden></em></i>' + x[1] + '</button>'; }).join('') + '</div></main>');
    PINS.forEach(function (p) {
      var a = document.createElement('button'); a.type = 'button';
      a.className = 'hub-pin ' + (p.cls || ''); a.dataset.pin = p.k; a.innerHTML = '<i></i><span><b>' + p.name + '</b><small>' + (p.sub || '準備中') + '</small></span>'; p.el = a; q('.hub-pins').appendChild(a);
    });
    document.body.appendChild(hub); document.documentElement.classList.add('hub-on');
    globe = window.SPGlobe(q('canvas'), q('.hub-ball'), PINS, [150, 8]);
    q('.hub-card').onclick = function (e) { var b = e.target.closest('[data-page]'); if (b) return passport(+b.dataset.page, ''); if (b = e.target.closest('[data-copy]')) copyId(b); }; q('.hub-back').onclick = drop; setTimeout(lay, 1500);
    facts(); fetch(INQ + 'icon.svg', { mode: 'no-cors', cache: 'no-store' }).catch(function () { });   // 絵の形で読むと、起きるまでページの読み込みが終わらない。 Emu Inquiry OS を先に起こしておく。サーバーどうしの合図では起きなかった（2026-12-31 22:20 の記録）ので、ブラウザから
    q('[data-hub=set]').onclick = function () { H.set(this); }; q('[data-hub=chat]').onclick = function () { if (guest) return say('コメントは、公式パスを持っている人が使えます'); this.querySelector('em').hidden = true; window.SPCityChat.open(this); }; q('[data-hub=deeds]').onclick = function () { deeds(this); };
    addEventListener('message', heard);
    var look = function () { if (document.hidden || !hub || guest) return; window.SPCityChat.fresh().then(function (c) { if (!hub) return; var e = q('[data-hub=chat] em'); e.hidden = !c || document.body.classList.contains('oc-open'); e.textContent = c > 99 ? '99+' : c; }); };
    look(); var slow = setInterval(look, 30000);
    var go = q('[data-pin=city] small'); clock = setInterval(function () { var w = load, s = asking ? '確かめています…' : !w || w.end || !w.all ? PINS[0].sub : '読み込み ' + w.pct() + '%'; if (go.textContent !== s) go.textContent = s; }, 250);
    shutTell = function () { clearInterval(slow); clearInterval(clock); clearTimeout(tip); removeEventListener('message', heard); };
  }
  function end() { if (!hub) return; shutTell(); globe.end(); window.SPCityChat.close(); hub.remove(); hub = globe = pass = null; document.documentElement.classList.remove('hub-on'); }

  return {
    /* 街に入る場所が押され、入ってよいと分かるまで待つ。戻り値は、先に受け取っている街のファイルの進み具合。
       opt.guest: '' ＝ 入れる人、'none' ＝ 公式パスがない人、'unsure' ＝ 公式パスを確かめられなかった人 */
    open: function (opt) {
      H = window.SPCityHud; opt.passport = passport; guest = opt.guest || ''; asking = false; load = guest ? null : warm(); draw();
      H.hub(opt).then(function () { if (hub) card(); }, function () { if (hub) q('.hub-name').textContent = '名前を読み込めませんでした'; });
      return new Promise(function (ok) {
        async function enter() {
          if (guest) { if (asking) return; asking = true; var s = await opt.again(); asking = false; if (!hub) return; if (s) return door(s); guest = opt.guest = ''; load = warm(); }
          var w = load; end(); ok(w);
        }
        q('.hub-pins').addEventListener('click', function (e) {
          var b = e.target.closest('.hub-pin'); if (!b) return; if (e.detail && globe.dragged()) { e.preventDefault(); return; }   // 回したときは、押したことにしない
          var p = PINS.find(function (x) { return x.k === b.dataset.pin; });
          if (p.k === 'city') enter(); else if (p.k === 'inquiry') tab('/entry/inquiry.html'); else if (p.k === 'emu') tab('/entry/inquiry.html?to=emu'); else { globe.to(p.lon, p.lat); say(p.name + ' は準備中です'); }
        });
      });
    }, end: end
  };
})();
