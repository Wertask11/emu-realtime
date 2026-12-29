/* city-tour.js — SchoolParkCity「冷蔵庫くんの案内」v2
   City の画面の上に重ねる案内。外の部品・通信なし。City を止めない（重ねた窓の外はそのまま操作できる）。
   使い方（詳しくは docs/03_組み込み手順.md）
     CityTour.init({ mascot:'/assets/reizo-official.jpg', targets:{…}, avoid:[…], onRecord:fn });
     CityTour.start();                 // はじめての人：1章から。途中の人：「前回の続きから」の窓
     CityTour.signal('walk', 0.8);     // City 側から「できたこと」を知らせる（歩いた m・まわった度など）
   記録の番号は今までの 1〜14 をそのまま使う（onRecord に {no, status} を渡す）。 */
(function (window, document) {
  'use strict';
  if (window.CityTour) return;

  /* ── 文言（スマホ sp／パソコン pc）。docs/01_ことばの一覧.md と同じ ── */
  var K = function (k) { return '<span class="ct-key">' + k + '</span>'; };
  var CHAPTERS = [
    { id:'welcome', nos:[1,2], title:'ようこそ、SchoolParkCity へ',
      body:{ sp:'冷蔵庫くんだよ。ここは前庭。輪の建物が Sol、本の建物が eS。2つは通路でつながっているよ。',
             pc:'冷蔵庫くんだよ。ここは前庭。輪の建物が Sol、本の建物が eS。2つは通路でつながっているよ。' },
      tip:{ sp:'案内は、いつでも止められるよ。', pc:'案内は、いつでも止められるよ。' } },
    { id:'move', nos:[3,4], title:'歩いて、見回してみよう',
      tasks:[
        { no:3, signal:'walk', need:3, target:{ sp:'joystick', pc:null }, label:{
          sp:'床をタップするか、方向キーで 3m 歩く',
          pc:'床をクリックするか、<span class="ct-keys">' + K('W') + K('A') + K('S') + K('D') + '</span> で 3m 歩く' } },
        { no:4, signal:'turn', need:45, target:{ sp:null, pc:null }, label:{
          sp:'画面をなぞって、ぐるっと見回す',
          pc:'<span class="ct-keys">' + K('←') + K('→') + '</span> かマウスで、ぐるっと見回す' } } ],
      tip:{ sp:'方向キーを外側までぐっと倒すと、走れるよ。', pc:'' } },
    { id:'open', nos:[5], title:'看板の前で「開く」',
      tasks:[ { no:5, signal:'sign-open', target:{ sp:'openBtn', pc:null }, label:{
        sp:'看板の前に立って、下の「開く」を押す', pc:'看板の前に立って、' + K('E') + ' を押す' } } ],
      tip:{ sp:'', pc:'' } },
    { id:'map', nos:[7,8,9], title:'地図で、行きたい場所へ',
      tasks:[
        { no:7, signal:'map-open', target:{ sp:'map', pc:'map' }, label:{ sp:'左上の地図を押す', pc:'左上の地図を押す（' + K('M') + ' でも開く）' } },
        { no:8, signal:'map-move', target:{ sp:'mapMove', pc:'mapMove' }, label:{ sp:'場所を選んで「付近に移動する」', pc:'場所を選んで「付近に移動する」' } },
        { no:9, signal:'map-mark', target:{ sp:'mapMark', pc:'mapMark' }, label:{ sp:'「目印をつける」と、光の道が出る', pc:'「目印をつける」と、光の道が出る' } } ],
      tip:{ sp:'', pc:'' } },
    { id:'bag', nos:[6,10,11,12,13], title:'カバンの中の、パスポート',
      tasks:[
        { no:6, signal:'bag-open', target:{ sp:'bag', pc:'bag' }, label:{ sp:'右上の「カバン」を押す', pc:'右上の「カバン」を押す' } },
        { no:10, signal:'passport-close', pre:'passport-open', target:{ sp:'passport', pc:'passport' }, label:{ sp:'パスポートを開いて、閉じる', pc:'パスポートを開いて、閉じる' } } ],
      tip:{ sp:'カバンには、パスポートとノートが入っているよ。', pc:'カバンには、パスポートとノートが入っているよ。' },
      after:{ nos:[11,12,13], body:'ウォレット・Pay・名前と写真の変更は、どれもパスポートの中のページだよ。',
        pages:[['ウォレット','11'],['Pay','12'],['名前と写真','13']] } },
    { id:'done', nos:[14], title:'準備ができたよ',
      body:{ sp:'あとは自由に探検しよう。案内は、右上の冷蔵庫くんから いつでも見返せるよ。',
             pc:'あとは自由に探検しよう。案内は、右上の冷蔵庫くんから いつでも見返せるよ。' },
      last:true }
  ];
  var ALL_NOS = [1,2,3,4,5,6,7,8,9,10,11,12,13,14];

  var cfg = {
    mascot:'/assets/reizo-official.jpg',
    storageKey:'sp-city-tour-v2',
    device:null,                 // 'sp'|'pc'。null なら指で操作する端末かで決める
    targets:{                    // 押す場所（CSS セレクタ）。City の実際の ID に合わせて渡す
      joystick:'[data-city-ui="joystick"]', openBtn:'[data-city-ui="open"]', map:'[data-city-ui="minimap"]',
      mapMove:'[data-city-ui="map-move"]', mapMark:'[data-city-ui="map-mark"]', bag:'[data-city-ui="bag"]',
      passport:'[data-city-ui="passport"]', reizo:'[data-city-ui="reizo"]' },
    avoid:['[data-city-ui]'],    // 重ねない物（いつも見えている物）
    onRecord:null,               // function ({no, status:'done'|'skipped'|'seen', chapter}) — 記録に使う番号 1〜14
    onEnd:null                   // function ('done'|'skipped'|'paused')
  };

  var st = { status:'not_started', chapter:0, done:{} };
  var run = null;                // { chapter, acc:{walk,turn}, pre:{}, mini:false, cheering:false }
  var ui = null, timer = 0;

  function load() {
    try { var v = JSON.parse(localStorage.getItem(cfg.storageKey) || 'null');
      if (v && typeof v === 'object' && typeof v.chapter === 'number') st = { status:v.status || 'not_started', chapter:Math.max(0, Math.min(CHAPTERS.length - 1, v.chapter)), done:v.done || {} };
    } catch (e) {}
  }
  function save() { try { localStorage.setItem(cfg.storageKey, JSON.stringify(st)); } catch (e) {} }
  function record(no, status) {
    if (status === 'done' || status === 'seen') st.done[no] = true;
    save();
    if (typeof cfg.onRecord === 'function') { try { cfg.onRecord({ no:no, status:status, chapter:CHAPTERS[run ? run.chapter : st.chapter].id }); } catch (e) {} }
  }
  function device() {
    if (cfg.device) return cfg.device;
    return (window.matchMedia && matchMedia('(pointer:coarse)').matches) ? 'sp' : 'pc';
  }
  function still() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function txt(v) { return v == null ? '' : (typeof v === 'string' ? v : (v[device()] != null ? v[device()] : v.sp || '')); }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function btn(label, cls, fn, aria) { var b = el('button', 'ct-btn ' + (cls || ''), label); b.type = 'button'; b.onclick = fn; if (aria) b.setAttribute('aria-label', aria); return b; }

  function mount() {
    if (ui) return;
    var root = el('div', 'ct-root'); root.id = 'ct-root';
    var ring = el('div', 'ct-ring'); ring.hidden = true; ring.setAttribute('aria-hidden', 'true');
    var arrow = el('div', 'ct-arrow'); arrow.hidden = true; arrow.setAttribute('aria-hidden', 'true');
    var card = el('section', 'ct-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'false'); card.setAttribute('aria-labelledby', 'ct-title');
    var live = el('p', 'ct-sr'); live.setAttribute('aria-live', 'polite');
    root.append(ring, arrow, card, live); document.body.append(root);
    ui = { root:root, ring:ring, arrow:arrow, card:card, live:live };
    window.addEventListener('resize', place); window.addEventListener('orientationchange', place);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', place);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && run && !ui.card.hidden && ui.card.contains(document.activeElement)) pause(); });
  }
  function layoutClass() {
    var w = innerWidth, h = innerHeight;
    var mode = (h <= 500 && w > h) ? 'land' : (w <= 760 ? 'port' : (w >= 1600 ? 'xl' : 'pc'));
    ui.root.className = 'ct-root' + (mode === 'land' || mode === 'port' ? ' ct-sp' : '') + (mode === 'land' ? ' ct-land' : '') + (mode === 'xl' ? ' ct-xl' : '') + (still() ? ' ct-still' : '');
    return mode;
  }
  function header(title, nowIndex) {
    var top = el('div', 'ct-top');
    var face = el('div', 'ct-face'); var img = el('img'); img.src = cfg.mascot; img.alt = '冷蔵庫くん'; face.append(img);
    var head = el('div', 'ct-head');
    var brand = el('div', 'ct-brand', '<span>冷蔵庫くんの案内</span>');
    if (nowIndex != null) {
      var dots = el('span', 'ct-dots'); dots.setAttribute('aria-hidden', 'true');
      CHAPTERS.forEach(function (c, i) { var d = el('i'); if (i < nowIndex) d.className = 'on'; if (i === nowIndex) d.className = 'now'; dots.append(d); });
      brand.append(dots, el('span', '', (nowIndex + 1) + ' / ' + CHAPTERS.length));
    }
    var h = el('h2', 'ct-title', title); h.id = 'ct-title';
    head.append(brand, h); top.append(face, head);
    return { top:top, face:face };
  }

  /* ── 章を描く ── */
  function render(animate) {
    mount(); var c = CHAPTERS[run.chapter], card = ui.card;
    card.className = 'ct-card' + (run.mini ? ' ct-mini' : '') + (animate && !still() ? ' ct-in' : '');
    card.replaceChildren();
    var h = header(c.title, run.chapter); card.append(h.top); run.face = h.face;
    var mode = layoutClass();
    if (mode === 'port' || mode === 'land') {
      var fold = btn(run.mini ? 'ひらく' : 'たたむ', 'ct-fold', function () { run.mini = !run.mini; render(false); }, run.mini ? '案内をひらく' : '案内をたたむ');
      fold.className = 'ct-fold'; h.top.append(fold);
    }
    if (c.body) card.append(el('p', 'ct-body', txt(c.body)));
    var pending = null;
    if (c.tasks) {
      var list = el('ul', 'ct-tasks');
      c.tasks.forEach(function (t) {
        var done = !!st.done[t.no];
        if (!done && !pending) pending = t;
        var li = el('li', 'ct-task' + (done ? ' done' : (pending === t ? ' now' : '')));
        li.append(el('span', 'ct-box'), el('span', '', txt(t.label)));
        list.append(li);
      });
      card.append(list);
    }
    var allDone = !pending;
    if (c.after && allDone) {
      card.append(el('p', 'ct-body', c.after.body));
      var pages = el('div', 'ct-pages');
      c.after.pages.forEach(function (p) { pages.append(el('div', 'ct-page', '<b>' + p[0] + '</b>パスポートの中')); });
      card.append(pages);
    }
    var tip = txt(c.tip); if (tip && !(c.after && allDone)) card.append(el('p', 'ct-tip', tip));
    var acts = el('div', 'ct-actions');
    if (c.last) {
      acts.append(btn('もどる', 'ct-ghost', back), el('span', 'ct-sp'), btn('はじめる', 'ct-primary', finish));
    } else {
      acts.append(btn('もどる', 'ct-ghost', back, '前の案内へもどる'), btn('中断', 'ct-ghost', function () { pause(); }, '案内を中断する（あとで続きから）'),
        btn('スキップ', 'ct-ghost', skip, '案内をスキップして終わる'), el('span', 'ct-sp'));
      var waiting = c.tasks && !allDone;
      acts.append(btn('次へ', waiting ? 'ct-soft' : 'ct-primary', next, waiting ? 'この案内をとばして次へ' : '次へ'));
    }
    acts.firstChild.disabled = run.chapter === 0;
    card.append(acts);
    run.pendingTask = pending;
    ui.live.textContent = (run.chapter + 1) + ' / ' + CHAPTERS.length + '。' + c.title + '。' + (pending ? pending.label[device()].replace(/<[^>]+>/g, '') : txt(c.body));
    place();
  }

  /* ── 置き方：いつも見えている物（avoid）と重ねない ── */
  function rectsOf(sel) {
    var out = [];
    try { document.querySelectorAll(sel).forEach(function (n) {
      if (ui.root.contains(n)) return;
      var r = n.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== 'hidden') out.push(r);
    }); } catch (e) {}
    return out;
  }
  function place() {
    if (!ui || ui.card.hidden) return;
    var mode = layoutClass(), w = innerWidth, h = innerHeight, card = ui.card, pad = 12;
    var avoid = []; cfg.avoid.forEach(function (s) { avoid = avoid.concat(rectsOf(s)); });
    var hudBottom = 0; avoid.forEach(function (r) { if (r.top < h * 0.3 && r.bottom < h * 0.5) hudBottom = Math.max(hudBottom, r.bottom); });
    var width, left, top, maxH;
    if (mode === 'port') {
      width = Math.min(w - 2 * pad, 440); left = (w - width) / 2;
      var floor = h - pad; avoid.forEach(function (r) { if (r.top > h * 0.3 && r.right > left && r.left < left + width) floor = Math.min(floor, r.top - 10); });
      card.style.width = width + 'px'; card.style.maxHeight = 'none';
      var ch = card.getBoundingClientRect().height;
      top = floor - ch; maxH = floor - (hudBottom + 8);
      if (top < hudBottom + 8) { top = hudBottom + 8; }
    } else {
      width = mode === 'land' ? Math.min(340, Math.round(w * 0.42)) : (mode === 'xl' ? 392 : 360);
      left = w - width - (mode === 'land' ? pad : 16);
      if (mode === 'land') {
        /* 横向き：下の真ん中の物（方向キー・開く）より右に、上から下まで使える列を取る。狭すぎるときだけ、その上に置く */
        var edge = w * 0.45; avoid.forEach(function (r) { if (r.bottom > h * 0.5 && r.right > w * 0.45 && r.left < w - 60) edge = Math.max(edge, r.right + 10); });
        var colW = Math.min(360, w - pad - edge);
        if (colW >= 240) { width = colW; left = w - pad - width; }
      }
      top = hudBottom + (mode === 'land' ? 8 : 14);
      var bottom = h - pad;
      avoid.forEach(function (r) { if (r.top > top && r.right > left && r.left < left + width) bottom = Math.min(bottom, r.top - 10); });
      maxH = bottom - top;
    }
    card.style.width = width + 'px'; card.style.left = Math.round(left) + 'px'; card.style.top = Math.round(top) + 'px';
    card.style.maxHeight = Math.max(120, Math.round(maxH)) + 'px'; card.style.overflowY = 'auto';
    /* スマホ: 地図やカバンを開いている間は、小さな札にして、その上に置く（閉じたら元に戻す。2026-12-29） */
    var cov = [];
    if (mode === 'port' || mode === 'land') {
      cov = []; (cfg.cover || []).forEach(function (s) { cov = cov.concat(rectsOf(s)); });
      var hit = cov.filter(function (r) { var q = card.getBoundingClientRect(); return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; }).length;
      if (hit && !run.mini && !run.covered) { run.covered = true; run.mini = true; render(false); return; }
      if (!cov.length && run.covered) { run.covered = false; run.mini = false; render(false); return; }
      if (cov.length && run.mini) { var q2 = card.getBoundingClientRect(), y = Math.min.apply(null, cov.map(function (r) { return r.top; })) - q2.height - 4; card.style.left = Math.round((w - q2.width) / 2) + 'px'; card.style.top = Math.max(4, Math.round(y)) + 'px'; }
    }
    if ((mode === 'port' || mode === 'land') && !cov.length && !run.mini && card.getBoundingClientRect().height > maxH + 1 && !run.autoMini) { run.autoMini = true; run.mini = true; render(false); return; }
    /* 押す場所の上に窓が乗ってしまうとき（スマホ）は、窓をたたむ */
    if ((mode === 'port' || mode === 'land') && !cov.length && !run.mini && !run.autoMini && targetRect()) {
      var tr = targetRect(), cr = card.getBoundingClientRect();
      if (tr.left < cr.right && tr.right > cr.left && tr.top < cr.bottom && tr.bottom > cr.top) { run.autoMini = true; run.mini = true; render(false); return; }
    }
    placeRing();
  }
  /* 押す場所: 目印は書いた順に探す（例: 地図が閉じているときは、「目印をつける」の代わりに小さな地図を示す） */
  function targetNode() {
    var t = run && run.pendingTask, key = t && t.target ? t.target[device()] : null, n = null;
    [].concat(key && cfg.targets[key] || []).forEach(function (sel) { if (!n) try { document.querySelectorAll(sel).forEach(function (x) { var q = x.getBoundingClientRect(); if (!n && q.width > 0 && q.height > 0) n = x; }); } catch (e) {} });
    return n;
  }
  function targetRect() { var n = targetNode(); return n && n.getBoundingClientRect(); }
  function placeRing() {
    var n = targetNode();
    if (!n) { ui.ring.hidden = true; ui.arrow.hidden = true; return; }
    var r = n.getBoundingClientRect(), g = 6, round = getComputedStyle(n).borderRadius;
    var wasHidden = ui.ring.hidden;
    ui.ring.hidden = false;
    Object.assign(ui.ring.style, { left:(r.left - g) + 'px', top:(r.top - g) + 'px', width:(r.width + 2 * g) + 'px', height:(r.height + 2 * g) + 'px',
      borderRadius:(/50%|999/.test(round) || Math.abs(r.width - r.height) < 4 && parseFloat(round) >= r.width / 2 - 1) ? '50%' : '16px' });
    if (wasHidden && !still()) { ui.ring.classList.remove('ct-in'); void ui.ring.offsetWidth; ui.ring.classList.add('ct-in'); }
    ui.arrow.hidden = false; ui.arrow.textContent = 'ここ';
    var a = ui.arrow.getBoundingClientRect(), cx = r.left + r.width / 2, side, x, y;
    var cardR = ui.card.getBoundingClientRect();
    if (r.bottom + 14 + a.height < innerHeight * 0.6) { side = 'below'; y = r.bottom + g + 10; }
    else { side = 'above'; y = r.top - g - 10 - a.height; }
    x = Math.max(8, Math.min(innerWidth - a.width - 8, cx - a.width / 2));
    if (y < cardR.bottom && y + a.height > cardR.top && x < cardR.right && x + a.width > cardR.left) { side = r.left > innerWidth / 2 ? 'left' : 'right'; y = r.top + r.height / 2 - a.height / 2; x = side === 'left' ? r.left - g - 12 - a.width : r.right + g + 12; }
    ui.arrow.setAttribute('data-side', side);
    ui.arrow.style.setProperty('--tip', Math.max(12, Math.min(a.width - 12, cx - x)) + 'px');
    ui.arrow.style.left = Math.round(x) + 'px'; ui.arrow.style.top = Math.round(y) + 'px';
  }

  /* ── できた（約1秒） ── */
  function cheer(then) {
    var card = ui.card, old = card.querySelector('.ct-cheer'); if (old) old.remove();
    var c = el('div', 'ct-cheer', 'できた！'); c.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 8; i++) { var s = el('i', 'ct-spark'); s.style.setProperty('--a', (i * 45) + 'deg'); c.append(s); }
    card.append(c); ui.live.textContent = 'できたよ。';
    if (!still()) { c.classList.add('ct-play'); if (run.face) run.face.classList.add('ct-hop'); }
    run.cheering = true;
    setTimeout(function () { if (!run) return; run.cheering = false; if (c.isConnected) c.remove(); then && then(); }, still() ? 700 : 1050);
  }

  /* ── 進み方 ── */
  function enterChapter(i, animate) {
    run.chapter = i; run.acc = { walk:0, turn:0 }; run.pre = {}; run.autoMini = false;
    st.status = 'in_progress'; st.chapter = i; save();
    render(animate);
  }
  function next() {
    if (!run || run.cheering) return;
    var c = CHAPTERS[run.chapter];
    (c.tasks || []).forEach(function (t) { if (!st.done[t.no]) record(t.no, 'skipped'); });
    if (!c.tasks) c.nos.forEach(function (no) { record(no, 'seen'); });
    if (c.after) c.after.nos.forEach(function (no) { record(no, 'seen'); });
    if (run.chapter < CHAPTERS.length - 1) enterChapter(run.chapter + 1, true);
  }
  function back() { if (run && !run.cheering && run.chapter > 0) enterChapter(run.chapter - 1, true); }
  function finish() {
    record(14, 'seen'); st.status = 'done'; save(); end('done');
    toast('自由に探検しよう。案内は、右上の冷蔵庫くんから見返せるよ。');
  }
  function skip() {
    if (!run) return;
    ALL_NOS.forEach(function (no) { if (!st.done[no]) { if (typeof cfg.onRecord === 'function') try { cfg.onRecord({ no:no, status:'skipped', chapter:'skip' }); } catch (e) {} } });
    st.status = 'skipped'; save(); end('skipped');
    toast('案内をスキップしたよ。右上の冷蔵庫くんから、いつでも見られるよ。');
  }
  function pause() {
    if (!run) return; st.status = 'in_progress'; st.chapter = run.chapter; save(); end('paused');
    toast('案内を中断したよ。右上の冷蔵庫くんから、続きを見られるよ。');
  }
  function end(why) {
    run = null; clearInterval(timer); timer = 0;
    if (ui) { ui.card.hidden = true; ui.ring.hidden = true; ui.arrow.hidden = true; }
    if (typeof cfg.onEnd === 'function') try { cfg.onEnd(why); } catch (e) {}
  }
  function toast(text) {
    mount(); var t = el('div', 'ct-card', '<p class="ct-note" style="margin:0;color:#25362d">' + text + '</p>');
    t.setAttribute('role', 'status'); t.style.pointerEvents = 'none';
    var w = Math.min(innerWidth - 24, 420); Object.assign(t.style, { width:w + 'px', left:((innerWidth - w) / 2) + 'px', top:'50%', transform:'translateY(-50%)' });
    ui.root.append(t); setTimeout(function () { t.remove(); }, 3600);
  }
  function begin(chapter) {
    mount(); ui.card.hidden = false;
    run = { chapter:chapter, acc:{ walk:0, turn:0 }, pre:{}, mini:false };
    enterChapter(chapter, true);
    clearInterval(timer); timer = setInterval(function () { if (run) placeRing(); }, 400);   // 方向キーの位置を人が動かしても追う
  }

  /* ── 「前回の続きから」の窓 ── */
  function resumeWindow() {
    mount(); ui.card.hidden = false; run = { chapter:st.chapter, mini:false, acc:{}, pre:{} };
    var c = CHAPTERS[st.chapter], card = ui.card;
    card.className = 'ct-card ct-choice' + (still() ? '' : ' ct-in'); card.replaceChildren();
    var h = header('前回の続きからにする？', null); card.append(h.top);
    card.append(el('p', 'ct-body', '前回は「' + c.title + '」（' + (st.chapter + 1) + ' / ' + CHAPTERS.length + '）で止まったよ。'));
    var acts = el('div', 'ct-actions');
    acts.append(btn('今はしない', 'ct-ghost', function () { end('paused'); }), btn('最初から', '', function () { st.done = {}; begin(0); }), el('span', 'ct-sp'),
      btn('続きから', 'ct-primary', function () { begin(st.chapter); }));
    card.append(acts); run.pendingTask = null; layoutClass(); place();
  }

  window.CityTour = {
    init:function (o) { o = o || {}; Object.keys(o).forEach(function (k) { if (k === 'targets') Object.assign(cfg.targets, o.targets); else cfg[k] = o[k]; }); load(); return this; },
    /* はじめて：1章から。途中：続きからの窓。終わった・スキップした人には自動では出さない（force で出す） */
    start:function (opts) {
      opts = opts || {}; load();
      if (opts.chapter != null) { load(); return begin(Math.max(0, Math.min(CHAPTERS.length - 1, opts.chapter))); }
      if (opts.restart) { st = { status:'not_started', chapter:0, done:{} }; save(); return begin(0); }
      if (st.status === 'in_progress' && st.chapter > 0) return resumeWindow();
      if ((st.status === 'done' || st.status === 'skipped') && !opts.force) return;
      begin(st.status === 'in_progress' ? st.chapter : 0);
    },
    /* City からの知らせ。walk：歩いた m（足していく）／turn：まわった度（足していく）／ほかは起きたら1回 */
    signal:function (name, value) {
      if (!run || !run.pendingTask || run.cheering) return;
      var t = run.pendingTask;
      if (t.pre && name === t.pre) { run.pre[t.pre] = true; return; }
      if (name !== t.signal) return;
      if (t.pre && !run.pre[t.pre]) return;
      if (t.need) { run.acc[name] = (run.acc[name] || 0) + Math.abs(Number(value) || 0); if (run.acc[name] < t.need) return; }
      record(t.no, 'done');
      var c = CHAPTERS[run.chapter], left = c.tasks.some(function (x) { return !st.done[x.no]; });
      render(false);
      cheer(function () { if (!left && !c.after) next(); else render(false); });
    },
    /* City とつなぐための口（2026-12-29）: 記録から続きを作る・置き直す・できたの演出中か・隠す */
    restore:function (done) { st = { status:'not_started', chapter:0, done:{} }; (done || []).forEach(function (n) { st.done[n] = true; });
      if (done && done.length) { st.status = 'in_progress'; for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].nos.some(function (n) { return !st.done[n]; })) { st.chapter = i; break; } } save(); },
    place:function () { if (run) place(); }, busy:function () { return !!(run && run.cheering); }, show:function (on) { if (ui) ui.root.style.visibility = on ? '' : 'hidden'; },
    pause:pause, skip:skip, next:next, back:back,
    isRunning:function () { return !!run; },
    progress:function () { load(); return { status:st.status, chapter:st.chapter, total:CHAPTERS.length, done:Object.keys(st.done).map(Number) }; },
    reset:function () { st = { status:'not_started', chapter:0, done:{} }; save(); },
    chapters:CHAPTERS
  };
})(window, document);
