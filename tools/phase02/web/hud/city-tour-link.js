/* 冷蔵庫くんの案内（city-tour.js・Claude Design 2026-12-29）を、City とつなぐ。
   City（Unity）は「始める合図」と「できたこと」の数だけを data-hub-hud に出す。記録は今までどおり City から tutorial として送る（番号 1〜14・通信仕様は変えない）。
   サーバーは番号を 1 つずつ順に受け取る。案内の順は 7・8・9 → 6 なので、「1 からとぎれずに済んだ所の次」だけを送る。 */
(function () {
  'use strict';
  var T = window.CityTour, frame = null, asked = '', last = null, sent = 0, done = {}, wait = [], key = '', closed = false, on = false, opened = 0, known = false, way = false, spots = {};
  if (!T) return;
  ['move', 'mark', 'panel', 'map', 'pad', 'open'].forEach(function (k) { var i = document.createElement('i'); i.className = 'ct-spot'; i.dataset.spot = k; i.hidden = true; i.setAttribute('aria-hidden', 'true'); document.body.appendChild(i); spots[k] = i; });
  function set(v) { try { frame.contentWindow.hubHudSet('tour', v); return true; } catch (e) { return false; } }
  function step() { var n = 1; while (done[n] && n < 14) n++; return n; }   // いま居る番号
  function tell() { var n = step(); while (sent < n && !closed) set('p' + (++sent)); }
  function run(v) { if (on !== v) { on = v; last = null; wait = []; set(v ? 'on' : 'off'); } }
  T.chapters.forEach(function (c) { if (c.id === 'open') c.tip = { sp: '光の道の先に、看板があるよ。', pc: '光の道の先に、看板があるよ。' }; });   // 入口の案内機を外したので、いちばん近い看板まで道を出す（下の sign）
  T.init({
    mascot: '/hud/mascot.jpg',
    targets: { joystick: '.ct-spot[data-spot=pad]', openBtn: '.ct-spot[data-spot=open]', map: '.ct-spot[data-spot=map]', mapMove: ['.ct-spot[data-spot=move]', '.ct-spot[data-spot=map]'], mapMark: ['.ct-spot[data-spot=mark]', '.ct-spot[data-spot=map]'],
      bag: '#cityBag', passport: ['#cityBagSheet.open [data-hud=passport]', '#cityBag'], reizo: '#cityReizo' },
    avoid: ['.ct-spot[data-spot=panel]', '.ct-spot[data-spot=map]', '.ct-spot[data-spot=pad]', '.ct-spot[data-spot=open]', '#cityWeather', '#cityProfile', '#cityHome', '#cityReizo', '#cityBag', '#cityNoteSnd', '#cityLog .lg-pill', '.cs-pill'],
    cover: ['.ct-spot[data-spot=panel]', '#cityBagSheet.open > div'],   // 開いている地図・カバンの上には、大きい窓を乗せない
    onRecord: function (r) { if (r.chapter === 'skip') return; done[r.no] = 1; tell(); },
    onEnd: function (why) {
      run(false); if (closed) return;
      if (why === 'done') { for (var i = 1; i <= 14; i++) done[i] = 1; tell(); set('f14'); closed = true; } else if (why === 'skipped') { set('s' + Math.max(1, sent)); closed = true; }
    }
  });
  function begin(kind, n) {
    if (kind === 'first') { done = {}; sent = 0; T.restore([]); T.start(); tell(); }
    else if (kind === 'resume') { var d = []; done = {}; for (var i = 1; i < n; i++) { d.push(i); done[i] = 1; } sent = n; T.restore(d); T.start(); }
    else if (kind === 'menu') { var p = T.progress(); if (T.isRunning()) return; if (p.status === 'in_progress') T.start(); else T.start({ restart: true }); }   // 見直し
    if (T.isRunning()) run(true);
  }
  function spot(k, r, c) { var e = spots[k]; e.hidden = !r; if (r) { e.style.left = c.left + r[0] * c.width + 'px'; e.style.top = c.top + r[1] * c.height + 'px'; e.style.width = r[2] * c.width + 'px'; e.style.height = r[3] * c.height + 'px'; } }
  function busy() {   // ほかの窓を開いている間は、案内を出さない（カバンだけは、次に押す所があるので残す）
    if (document.querySelector('.emu-me-sheet.open:not(#cityBagSheet),#spReizoPanel.open,#emu-contact-panel.open,#cityMenu.open,.city-stage:not([hidden]),.city-elev-call')) return true;
    var v = document.getElementById('cityEmuView'), p = document.getElementById('city-panel'); return !!(v && !v.hidden || p && !p.hidden);
  }
  /* 毎回の知らせ（city-hud.js の follow から）: d = data-hub-hud, c = City の画面の場所, live = City が見えているか */
  window.SPCityTour = {
    start: function (f) { frame = f; asked = ''; last = null; wait = []; key = ''; on = false; closed = false; opened = 0; known = false; way = false; if (T.isRunning()) T.show(false); },
    stop: function () { if (T.isRunning()) T.pause(); frame = null; T.show(false); },
    open: function () { T.show(true); begin('menu', 0); },
    poll: function (d, c, live) {
      if (!frame || !d) { if (T.isRunning()) T.show(false); return; }
      if (!d.tq) { if (T.isRunning()) T.show(false); if (!known && Date.now() - opened > 1500) { opened = Date.now(); set('page'); } return; }   // 名乗る（City が答えるまで）
      known = true;
      if (d.tq !== asked && live) { var a = d.tq.split(':'); asked = d.tq; if (a[0] !== '0') begin(a[1], +a[2] || 1); }
      var w0 = T.isRunning() && (T.chapters[T.progress().chapter] || {}).id === 'open' && T.progress().status === 'in_progress'; if (w0 !== way && (w0 ? live : true)) { way = w0; set(way ? 'sign' : 'signoff'); }   // 「看板の前で開く」の間は、いちばん近い看板まで光の道
      if (!T.isRunning()) return;
      var see = d.pn ? !!d.t_move : live;   // City の地図は案内の続きなので残す。看板の説明などが開いている間は、重なるので隠す
      T.show(see && !busy());
      spot('map', c && d.map, c); spot('pad', c && d.t_pad, c); spot('open', c && d.t_open, c); spot('move', c && d.t_move, c); spot('mark', c && d.t_mark, c); spot('panel', c && d.t_move && d.t_panel, c);
      if (d.tr) {
        var l = last || d.tr; last = d.tr; if (d.tr[0] > l[0]) wait.push(['walk', d.tr[0] - l[0]]); if (d.tr[1] > l[1]) wait.push(['turn', d.tr[1] - l[1]]);
        [[2, 'sign-open'], [3, 'map-open'], [4, 'map-move'], [5, 'map-mark']].forEach(function (x) { if (d.tr[x[0]] > l[x[0]]) wait.push([x[1]]); }); if (d.tr[6] > l[6]) wait.push(['passport-open'], ['passport-close']);
      }
      if (document.querySelector('#cityBagSheet.open')) { if (!this.bag) wait.push(['bag-open']); this.bag = true; } else this.bag = false;
      while (wait.length && !T.busy()) { var w = wait.shift(); T.signal(w[0], w[1]); }   // 「できた！」の間に起きたことは、終わってから伝える
      var k = [innerWidth, innerHeight, see, this.bag, d.map, d.t_pad, d.t_open, d.t_move, d.t_panel].join('|'); if (k !== key) { key = k; T.place(); }
    }
  };
  // 窓のボタンを押したあとも、W・A・S・D がそのまま City に届くように（キーボードで押した人の場所は動かさない）
  document.addEventListener('click', function (e) { if (e.detail && frame && e.target.closest && e.target.closest('.ct-root')) try { frame.contentWindow.focus(); } catch (x) { } }, true);   // 先に受ける（押したボタンは、描き直しで消える）
})();
