/* メイン画面（2026-12-31 創業者の手書きの図）: 左に地球儀、右に開いた SchoolParkパスポート、左下に 設定・コメント・実績。
   ログインした人なら、公式パスがなくても開ける（Emu Inquiry OS は公式パスがいらないため）。Emu forS の街だけは、公式パスのある人が入れる。
   地球儀の場所を押すと、地球儀がそこを正面に回し、吹き出しで軽く説明する。吹き出しのボタンで入る（2027-01-01 創業者「各場所を押したら吹き出しで軽く説明して、入るようにして」）。入ってよいかは /city のサーバーが先に確かめていて、街を開くときにもう一度確かめる。
   街（約 41MB）は、この画面を見ている間に先に受け取る */
window.SPCityHub = (function () {
  'use strict';
  var INQ = 'https://emu-inquiry-os.onrender.com/', PASS = '/entry/#/04/p2', BRIDGE = 'https://schoolpark-bridge-fukuoka.hellrdfin.chatgpt.site/', HOME = 'https://school-park-homepage.vercel.app/';
  var guest = '', hub = null, globe = null, pass = null, H = null, clock = 0, tip = 0, back = null, shutTell = null, load = null, asking = false;
  var PINS = [
    { k: 'city', name: 'Emu forS', sub: 'City・Sol と eS', lat: 0, lon: 160, cls: 'is-go is-big', text: '3D の街を歩いて、住民の依頼を受けたり、みんなと話したりできます。入るには公式パスが必要です。', go: '入る' },
    { k: 'inquiry', name: 'Emu Inquiry OS', sub: '探究ノート', lat: -19, lon: 143, cls: 'is-go', text: '気になったことを問いにして、試して、考え直すまでを残せる探究ノートです。公式パスがなくても使えます。', go: 'ひらく' },
    { k: 'emu', name: 'Emu', sub: '今までの Emu', lat: 20, lon: 162, cls: 'is-go', text: '知識を読む、探す、試す。今までの Emu を、いまのログインのまま開きます。', go: 'ひらく' },
    { k: 'bridge', name: 'SchoolPark Bridge', sub: '学校と地域をつなぐ', lat: -38, lon: 153, cls: 'is-go', text: '先生と、地域のお店や企業をつなぐ場所です。学校の探究に協力してくれる相手を探せます。', go: 'ひらく' },
    { k: 'fukuoka', name: 'FukuokaCity', lat: 33.6, lon: 130.4, cls: 'is-left is-go', sub: '天神で仕事体験', text: '天神の街で、パン屋やイベント運営の仕事に挑戦。公式パスがあると体験を記録できます。', go: '街を歩く' },
    { k: 'wa', name: '和', lat: 45, lon: 143, text: '和風の場所です。いま作っています。' },
    { k: 'chu', name: '中', lat: 6, lon: 101, text: '中国風の場所です。いま作っています。' },
    { k: 'yo', name: '洋', lat: 47, lon: 8, text: '洋風の場所です。いま作っています。' }
  ];
  var ICON = {
    set: '<path d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Z"/><path d="m19.4 13.6 1.6 1.2-1.9 3.3-1.9-.7a7.6 7.6 0 0 1-2 1.2l-.3 2h-3.8l-.3-2a7.6 7.6 0 0 1-2-1.2l-1.9.7L5 14.8l1.6-1.2a7.7 7.7 0 0 1 0-3.2L5 9.2l1.9-3.3 1.9.7a7.6 7.6 0 0 1 2-1.2l.3-2h3.8l.3 2a7.6 7.6 0 0 1 2 1.2l1.9-.7L21 9.2l-1.6 1.2a7.7 7.7 0 0 1 0 3.2Z" transform="translate(-1 0)"/>',
    home: '<path d="m4 11 8-6.5 8 6.5"/><path d="M6 9.8V19h12V9.8M10 19v-5h4v5"/>', ask: '<path d="M4 6h16v12H4Z"/><path d="m4.5 6.6 7.5 6 7.5-6"/>',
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
  var turning = false, seat = null;
  function inside() { try { return pass && pass.contentWindow.SP && pass.contentWindow.SP.book && pass.contentWindow.SP.book.begin ? pass.contentWindow.SP.book : null; } catch (e) { return null; } }
  function lay() {
    if (pass || !hub) return; var f = pass = document.createElement('iframe'); f.title = 'SchoolParkパスポート'; f.tabIndex = -1; f.src = '/entry/?bare=1&panel=&card=1#/35/p1';
    f.addEventListener('load', function () { try { var b = f.contentDocument.body, own = function () { if (pass === f && hub) { var book = b.classList.contains('sp-passport-open'); q('.hub-book').classList.toggle('is-full', !book || !!b.querySelector('.bk-over')); q('.hub-back').hidden = book; fit(); } }; new MutationObserver(own).observe(b, { attributes: true, attributeFilter: ['class'], childList: true }); } catch (e) { } });
    q('.hub-book').insertBefore(f, q('.hub-back')); fit();
  }
  /* 本の中身は、画面の大きさにかかわらず同じ見開き（幅 880）を縮めて見せる。スマホのように小さい本では縮めず、中身のほうが小さな本の形になる（entry/walk.css の 640px 以下） */
  function fit() {
    if (!pass || !hub) return; var k = q('.hub-book'), w = k.clientWidth, h = k.clientHeight, z = k.classList.contains('is-full') || w < 560 ? 1 : Math.min(1, w / 880), s = pass.style; s.width = z < 1 ? w / z + 'px' : ''; s.height = z < 1 ? h / z + 'px' : ''; s.transform = z < 1 ? 'scale(' + z + ')' : '';
  }
  async function passport(page, act, b) {
    var k = q('.hub-book'); if (turning || !hub || k.classList.contains('is-open')) return; turning = true; seat = document.activeElement; bubble(null); lay(); if (b) b.classList.add('is-busy');
    for (var i = 0; hub && !inside() && i < 200; i++) await new Promise(function (r) { setTimeout(r, 100); });   // 本がまだ届いていないとき。20 秒待っても来なければ、もくじのまま
    if (!hub) return; var o = inside(); if (!o) { turning = false; if (b) b.classList.remove('is-busy'); pass.remove(); pass = null; return say('パスポートを開けませんでした。もう一度お試しください'); }
    if (b) setTimeout(function () { b.classList.remove('is-busy'); }, 900);
    o.card = q('.hub-card'); o.onturn = function () { k.classList.add('is-open'); if (pass) pass.tabIndex = 0; }; await o.begin(page || 1, act || ''); turning = false; if (hub && pass && k.classList.contains('is-open')) pass.focus();
  }
  function shutPass() {
    var k = q('.hub-book'); if (!k.classList.contains('is-open')) return; k.classList.remove('is-open', 'is-full'); if (pass) pass.tabIndex = -1; fit(); card(); if (seat && seat.isConnected && hub.contains(seat)) seat.focus();
  }
  function drop() { if (pass) pass.remove(); pass = null; q('.hub-back').hidden = true; shutPass(); }   // 本から別の画面へ進んだあとに戻るとき。次は新しく読む
  /* もくじも、スワイプでめくれる */
  function swipe(c) {
    var at = null; c.addEventListener('pointerdown', function (e) { at = e.isPrimary ? { x: e.clientX, y: e.clientY, t: Date.now() } : null; var o = inside(); if (o && o.ready) o.ready(); });
    c.addEventListener('pointerup', function (e) { var s = at; at = null; if (!s) return; var dx = e.clientX - s.x, dy = e.clientY - s.y; if (dx > -44 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - s.t > 900) return; c.addEventListener('click', function (x) { x.stopPropagation(); }, { capture: true, once: true }); passport(1, ''); });
    c.addEventListener('pointercancel', function () { at = null; });
  }
  function heard(e) { if (pass && e.origin === location.origin && e.source === pass.contentWindow && e.data && e.data.type === 'sp-panel-close') shutPass(); }
  function copyId(b) { var t = q('.hub-id').textContent; if (!t) return; navigator.clipboard.writeText(t).then(function () { return 'コピーしました'; }, function () { return 'コピーできません'; }).then(function (m) { b.textContent = m; setTimeout(function () { b.textContent = 'コピー'; }, 1800); }); }

  /* 開いた本の左のページ。だれか・公式パスがあるかは、サーバーの答えだけを出す */
  function facts() {
    var put = function (k, t, c) { var e = hub && q('[data-f=' + k + ']'); if (e) { e.textContent = t; e.className = c || ''; } };
    var passed = function (v) { put('pass', v === 'verified' ? '確認済み' : v === 'wait' ? 'お届け待ち' : guest === 'unsure' ? '確かめられません' : 'まだありません', v === 'verified' ? 'is-ok' : 'is-no'); };
    passed(guest ? '' : 'verified');
    fetch('/api/phase02/me', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw Error('me'); return r.json(); }).then(function (v) {
      if (!hub) return; q('.hub-id').textContent = v.passportId || ''; if (v.passportId) H.id(v.passportId);
      put('way', (v.providers || []).filter(function (x) { return !/ウォレット/.test(x); }).join('・') || ((v.walletAddresses || []).length ? 'MetaMask など' : '記録なし'));
    }, function () { put('way', '取得できません'); });
    if (guest) fetch('/staging/api/setup/sale-info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (v) { if (hub && guest && (v.cardOrder || v.stableOrder && v.stableOrder.status === 'paid')) passed('wait'); }, function () { });
  }

  /* ---- ほかの場所は、同じタブで開く。ブラウザの「戻る」でも、行き先の「SchoolParkに戻る」でも、ここへ帰ってこられる（2027-01-01 創業者「Emu Inquiry OS を開くと戻れない」）。
     スマホでは、この画面は枠の中にあるので、画面全体を進める ---- */
  function leave(url) { (window.SPCityTurn ? parent : window).location.href = url; }

  /* ---- 場所の吹き出し ---- */
  var open1 = null;
  function bubble(p) {
    var o = q('.hub-say'); if (o) o.remove(); hub.classList.toggle('is-saying', !!p); if (!p) { if (open1 && small()) globe.to(view()[0], view()[1]); open1 = null; return; }
    var w = el('<div class="hub-say" role="dialog"><b></b><p></p><span></span></div>'); w.setAttribute('aria-label', p.name); w.querySelector('b').textContent = p.name; w.querySelector('p').textContent = p.text; var f = w.querySelector('span');
    if (p.go) { var g = n('button', '', p.go); g.type = 'button'; g.onclick = function () { start(p, g); }; f.appendChild(g); } else f.appendChild(n('em', '', '準備中'));
    var x = n('button', 'is-x', '×'); x.type = 'button'; x.setAttribute('aria-label', '閉じる'); x.onclick = function () { p.el.focus({ preventScroll: true }); bubble(null); }; f.appendChild(x); w.onkeydown = function (e) { if (e.key === 'Escape') x.click(); };
    q('.hub-ball').appendChild(w); open1 = p; globe.to(p.lon, p.lat); (w.querySelector('button')).focus({ preventScroll: true });
  }
  var start = function () { };
  /* はじめの向き。スマホは本がすぐ右にあるので、名札が本の下に隠れないように、場所を少し左へ寄せる */
  function small() { return matchMedia('(pointer:coarse) and (max-height:520px)').matches; }
  function view() { return small() ? [176, 4] : [150, 8]; }

  /* ---- メイン BGM（2026-12-26 創業者「メイン画面は BGM、City に入ったら効果音だけ」）。入口と同じ曲・同じ大きさ。♪ は、入口・City と同じ場所（sp_city_look の se）に覚える。ブラウザの決まりで、最初に画面を押すまでは鳴らないことがある ---- */
  var KEY = 'sp_city_look', snd = null, ctx = null, vol = null;
  function look1() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function loud() { return String(look1().se) !== '0'; }
  function level() { var t = snd.currentTime, d = snd.duration || 1e9; return 1.4 * Math.max(0, Math.min(1, t / 2 + .05, (d - t) / 3)); }
  function tune() {
    var b = hub && q('.hub-note'), v = loud(); if (b) { b.setAttribute('aria-pressed', String(v)); b.setAttribute('aria-label', v ? '音楽: 鳴る（押すと消えます）' : '音楽: 消えている（押すと鳴ります）'); }
    if (!hub || !v || document.hidden) { if (snd) { vol.gain.setTargetAtTime(0, ctx.currentTime, .1); snd.pause(); } return; }
    if (!snd) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return; snd = new Audio(); snd.loop = true; snd.src = '/hud/city-bgm.a721ecb5f6.m4a'; ctx = new A(); vol = ctx.createGain(); vol.gain.value = 0; ctx.createMediaElementSource(snd).connect(vol); vol.connect(ctx.destination); snd.ontimeupdate = function () { if (snd) vol.gain.setTargetAtTime(level(), ctx.currentTime, .15); }; }
    if (ctx.state !== 'running') ctx.resume().catch(function () { }); if (snd.paused) { var p = snd.play(); if (p) p.catch(function () { /* 次に押したときに鳴らす */ }); }
  }
  function touch() { setTimeout(function () { if (hub && (!snd || snd.paused || ctx.state !== 'running')) tune(); }, 0); }
  function note(e) { e.stopPropagation(); var l = look1(); if (loud()) { l.sb = l.se || '2'; l.se = '0'; } else l.se = l.sb && l.sb !== '0' ? l.sb : '2'; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (x) { /* 保存できない端末 */ } window.dispatchEvent(new CustomEvent('spsound', { detail: loud() })); tune(); }
  function hush() { if (!snd) return; var s = snd, c = ctx; vol.gain.setTargetAtTime(0, c.currentTime, .1); s.ontimeupdate = null; snd = ctx = vol = null; setTimeout(function () { s.pause(); s.removeAttribute('src'); s.load(); c.close(); }, 400); }

  /* ---- 公式パスがない人が Emu forS を押したとき。もう一度サーバーに聞き、それでも入れなければ、次にできることを出す ---- */
  function door(state) {
    bubble(null); var from = q('[data-pin=city]'), no = state === 'none', w = el('<div class="oc-win" role="dialog" aria-modal="true" aria-label="Emu forS に入るには"><div class="oc-card hub-door"><header><b>' + (no ? 'Emu forS に入るには、公式パスが必要です' : '公式パスを確かめられませんでした') + '</b><button type="button" class="oc-x" aria-label="閉じる">×</button></header><p>' + (no ? 'もう持っている方は、買ったときの方法でログインしてください。買い直す必要はありません。Emu Inquiry OS は、公式パスがなくても使えます。' : '少し待ってから、もう一度 Emu forS を押してください。') + '</p><footer>' + (no ? '<a href="' + PASS + '">公式パスを見る</a><a class="is-sub" href="/entry/#/08/more">別の方法でログイン</a>' : '<button type="button">閉じる</button>') + '</footer></div></div>');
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
        [['Emu forS', d.emu, '街の住民の依頼を終えると、ここに残ります。'], ['Emu', d.old || null, '今までの Emu のクエストを終えると、ここに残ります。'], ['Emu Inquiry OS', d.inquiry, '探究を最後まで終えて受け取ると、ここに残ります。'], ['イベント・SchoolPark Bridge', d.event, 'イベントや協力先の探究に参加すると、ここに残ります。'], ['FukuokaCity', d.fukuoka, '天神での仕事体験がここに残ります。'], ['和'], ['洋'], ['中']].forEach(function (x) { box.appendChild(block(x[0], x[1], x[2])); });
      }, function () { box.textContent = ''; box.appendChild(n('p', '', '読み込めませんでした。')); var b = n('button', '', 'もう一度読み込む'); b.type = 'button'; b.onclick = function () { box.innerHTML = '<p role="status">読み込んでいます…</p>'; read(); }; box.appendChild(b); });
    })();
  }

  function draw() {
    hub = el('<main id="city-hub"><canvas aria-hidden="true"></canvas><div class="hub-ball"></div><nav class="hub-pins" aria-label="地球儀の場所"></nav>' +
      '<div class="hub-head"><h1>SchoolPark</h1><button type="button" class="hub-reizo" aria-label="冷蔵庫くんに聞く"><img src="/entry/emu/ehon/common/reizo-wave.webp" alt="" width="240" height="240"></button></div><button type="button" class="hub-note">♪</button><p class="hub-tip" role="status"></p>' +
      '<div class="hub-book"><section class="hub-card" aria-label="SchoolParkパスポート"><div class="hub-l"><span class="hub-top"><b class="hub-kick">私は誰なのか</b><button type="button" data-page="1">くわしく</button></span><span class="hub-who"><i class="hub-face" aria-hidden="true"></i><b class="hub-name">読み込んでいます…</b></span><span class="hub-no"><span><small>SCHOOLPARK ID</small><button type="button" data-copy aria-label="SchoolPark ID をコピー">コピー</button></span><b class="hub-id"></b></span>' +
      '<span class="hub-f">入り方<b data-f="way">…</b></span><span class="hub-f">公式パス<b data-f="pass">…</b></span></div>' +
      '<div class="hub-r"><b class="hub-kick">SchoolParkパスポート</b>' + ['私は何をしてきたのか', '私はどんな価値を渡してきたのか', '私の持ちもの', '私の支払い'].map(function (t, i) { return '<button type="button" data-page="' + (i + 2) + '"><i>' + (i + 2) + '</i>' + t + '</button>'; }).join('') + (guest ? '<a href="' + PASS + '">公式パスを見る</a>' : '') + '</div></section><button type="button" class="hub-back" hidden>もくじに戻る</button></div>' +
      '<div class="hub-btns">' + [['set', '設定'], ['chat', 'コメント'], ['deeds', '実績'], ['home', 'ホームページ'], ['ask', '問い合わせ']].map(function (x) { return '<button type="button" data-hub="' + x[0] + '"><i><svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[x[0]] + '</svg><em hidden></em></i>' + x[1] + '</button>'; }).join('') + '</div></main>');
    PINS.forEach(function (p) {
      var a = document.createElement('button'); a.type = 'button';
      a.className = 'hub-pin ' + (p.cls || ''); a.dataset.pin = p.k; a.innerHTML = '<i></i><span><b>' + p.name + '</b><small>' + (p.sub || '準備中') + '</small></span>'; p.el = a; q('.hub-pins').appendChild(a);
    });
    document.body.appendChild(hub); document.documentElement.classList.add('hub-on');
    globe = window.SPGlobe(q('canvas'), q('.hub-ball'), PINS, view());
    q('.hub-card').onclick = function (e) { var b = e.target.closest('[data-page]'); if (b) return passport(+b.dataset.page, '', b); if (b = e.target.closest('[data-copy]')) copyId(b); }; q('.hub-back').onclick = drop; setTimeout(lay, 600); swipe(q('.hub-card')); hub.querySelectorAll('.hub-card [data-page]').forEach(function (b) { b.addEventListener('pointerenter', function () { var o = inside(); if (o && o.ready) o.ready(); }); });   // 押す少し前から中身を読み始め、めくったときに白いページを見せない
    new ResizeObserver(fit).observe(q('.hub-book'));
    facts(); fetch(INQ + 'icon.svg', { mode: 'no-cors', cache: 'no-store' }).catch(function () { });   // 絵の形で読むと、起きるまでページの読み込みが終わらない。 Emu Inquiry OS を先に起こしておく。サーバーどうしの合図では起きなかった（2026-12-31 22:20 の記録）ので、ブラウザから
    q('[data-hub=set]').onclick = function () { H.set(this); }; q('[data-hub=chat]').onclick = function () { if (guest) return say('コメントは、公式パスを持っている人が使えます'); this.querySelector('em').hidden = true; window.SPCityChat.open(this); }; q('[data-hub=deeds]').onclick = function () { deeds(this); }; q('[data-hub=home]').onclick = function () { leave(HOME); }; q('[data-hub=ask]').onclick = function () { H.contact(this); }; q('.hub-reizo').onclick = function () { H.reizo(this); }; q('.hub-note').onclick = note;
    hub.addEventListener('pointerdown', function (e) { if (open1 && !e.target.closest('.hub-say,.hub-pin')) bubble(null); });
    var ears = ['pointerup', 'touchend', 'keydown']; ears.forEach(function (t) { document.addEventListener(t, touch, true); }); document.addEventListener('visibilitychange', tune); addEventListener('pageshow', tune); addEventListener('pagehide', hush); tune();
    addEventListener('message', heard);
    var look = function () { if (document.hidden || !hub || guest) return; window.SPCityChat.fresh().then(function (c) { if (!hub) return; var e = q('[data-hub=chat] em'); e.hidden = !c || document.body.classList.contains('oc-open'); e.textContent = c > 99 ? '99+' : c; }); };
    look(); var slow = setInterval(look, 30000);
    var go = q('[data-pin=city] small'); clock = setInterval(function () { var w = load, s = asking ? '確かめています…' : !w || w.end || !w.all ? PINS[0].sub : '読み込み ' + w.pct() + '%'; if (go.textContent !== s) go.textContent = s; }, 250);
    shutTell = function () { clearInterval(slow); clearInterval(clock); clearTimeout(tip); removeEventListener('message', heard); ears.forEach(function (t) { document.removeEventListener(t, touch, true); }); document.removeEventListener('visibilitychange', tune); removeEventListener('pageshow', tune); removeEventListener('pagehide', hush); hush(); H.quiet(); };
  }
  function end() { if (!hub) return; shutTell(); globe.end(); window.SPCityChat.close(); hub.remove(); hub = globe = pass = open1 = null; document.documentElement.classList.remove('hub-on'); }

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
        start = function (p) { if (p.k === 'city') enter(); else if (p.k === 'fukuoka') leave('/fukuoka.html'); else leave(p.k === 'bridge' ? BRIDGE : '/entry/inquiry.html' + (p.k === 'emu' ? '?to=emu' : '')); };
        q('.hub-pins').addEventListener('click', function (e) {
          var b = e.target.closest('.hub-pin'); if (!b) return; if (e.detail && globe.dragged()) { e.preventDefault(); return; }   // 回したときは、押したことにしない
          var p = PINS.find(function (x) { return x.k === b.dataset.pin; });
          if (open1 === p) return bubble(null); bubble(p);
        });
      });
    }, end: end
  };
})();
