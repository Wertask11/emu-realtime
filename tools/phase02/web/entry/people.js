/* 36 住民ひとりのページ（City の中で話しかけたときだけ開く）・38 欠片とチケット。一覧の画面は作らない（2026-12-20 創業者指示: 住民は City の中だけ）。
   元は people/characters.json（名前・依頼名・★・内容・報酬は変えない）。人間の住民に台詞や AI の応答を言わせない。正面の絵がまだ無い7人は、顔の代わりに名前を出す */
(function (SP) {
  'use strict';
  var D = SP.peopleData, Q = window.SPQuests, WHO = Q.shown(D), ALL = Q.list(D), T = { morning: '朝', day: '昼', night: '夜' }, SIDE = { Sol: 'Sol側', eS: 'eS側' };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var K = SP.people = { from: '14/idle', who: WHO[0].id, s: null, off: '', busy: false, note: null, f: 'all', qf: 'all', seq: 0 };
  var MSG = { wrong_time: 'この依頼は、いまの時間帯では受けられません。', already_done: 'この依頼は、もう終わっています。', not_accepted: '先に依頼を受けてください。', not_enough_pieces: '欠片が4つそろうと、チケットにできます。', level_required: '上げた知恵カードの枚数を選んでください。', no_hiding: 'いまは、かくれられる本がありません。本が届いてから、もう一度受けてください。', not_yet: 'まだ終わっていません。「終わりの条件」をすませてから、もう一度押してください。' };
  /* 見本: この画面を開いている間だけ覚える。第二工程の作業用ブランチでは real.js が本物のサーバーに差し替える */
  var X = Q.empty(); K.src = { load: async function () { return { state: X }; }, act: async function (w, id, n) { X = Q.act(D, X, w, id, n, new Date(), w === 'finish' ? true : undefined); return { state: X }; } };

  function pic(c) {   // variantImage の 6 枚は別の人物（2026-12-20 創業者）。ここでは使わない
    var img = c.image;
    if (!img) return '<div class="pe-pic pe-none"><b>' + esc(c.displayName) + '</b><small>正面の絵を準備中</small></div>';
    return '<div class="pe-pic' + (c.id === 'NPC-15A' ? ' pe-left' : c.id === 'NPC-15B' ? ' pe-right' : '') + '"><img src="people/' + img + '" alt="' + esc(c.displayName) + '（' + esc(c.role) + '）" loading="lazy"></div>';
  }
  var bar = function (c) { var v = D.colors[c.colorToken]; return v ? ' style="--pe:' + v + '"' : ''; };
  var tabs = function (n) { return '<nav class="pe-tabs" aria-label="住民とクエスト">' + [['36/' + K.who, '依頼'], ['38', '欠片とチケット']].map(function (t, i) { return '<button type="button" data-go="' + t[0] + '"' + (i === n ? ' aria-current="page"' : '') + '>' + t[1] + '</button>'; }).join('') + '</nav>'; };

  /* City の中で話しかけたとき（?talk=1）: City の 3D を見せたまま、横（スマホは下）の小窓に出す。上の帯は出さない */
  var TALK = /[?&]talk=1/.test(location.search), talk = function () { return TALK || document.body.classList.contains('w-talk'); };
  var page = function (h) { if (talk()) return '<div class="scr pe-talk" data-screen-root><main class="page" id="main"><div class="stack-lg pe">' + h + '<p class="tiny pe-foot" id="peFoot"></p>' + (window.parent === window ? '<button type="button" class="btn pe-close" data-go="' + K.from + '">閉じる</button>' : '') + '</div></main></div>'; return SP.page('<div class="stack-lg pe">' + h + '<p class="tiny pe-foot" id="peFoot"></p></div>', { back: K.from, backLabel: 'City に戻る' }); };
  var msg = function () { return '<div class="pe-msg" role="status">' + (K.note ? SP.status(K.note.ok ? 'ok' : 'warn', K.note.t, '') : '') + '</div>'; };

  /* ---- 依頼 ---- */
  function quest(q, full) {
    var s = K.s, st = !s ? '' : s.done[q.id] ? 'done' : s.on[q.id] ? 'on' : '', now = Q.timeOfDay(), shut = q.only && q.only !== now, b = '';
    if (K.off) b = '';
    else if (!s) b = '<span class="small">確かめています…</span>';
    else if (st === 'done') b = SP.chip('ok', '終わりました') + '<span class="small">受け取った報酬　' + esc(s.done[q.id]) + '</span>';
    else if (st === 'on') b = (Q.ranged(q) ? '' + [1, 2, 3].map(function (n) { return pb('finish:' + q.id + ':' + n, '★' + n + 'で受け取る（' + Q.OPEN.levels[n - 1] + '回から）', 'sm', wet(q, n)); }).join('') : pb('finish:' + q.id, fin(q), 'primary sm')) + pb('cancel:' + q.id, 'やめる', 'ghost sm');
    else b = pb('accept:' + q.id, shut ? T[q.only] + 'になると受けられます' : 'この依頼を受ける', 'primary sm', shut);
    return '<article class="pe-quest" data-q="' + q.id + '" data-st="' + st + '" data-only="' + q.only + '" data-piece="' + (/チケット/.test(q.reward) ? 'ticket' : '') + '"' + bar(q.who) + '>' + (full ? '' : '<button type="button" class="pe-who" data-go="36/' + q.who.id + '" aria-label="' + esc(q.who.displayName) + 'のページを開く">' + pic(q.who) + '</button>') +
      '<div class="pe-body">' + (full ? '' : '<p class="small">' + esc(q.who.displayName) + '　' + esc(q.who.role) + '</p>') + '<h3>' + esc(q.title) + '</h3><p class="pe-meta"><span class="pe-star" aria-label="難しさ ' + esc(q.stars) + '">' + esc(q.stars) + '</span>' + (q.only ? SP.chip('plain', T[q.only] + '限定') : '') + '</p><p>' + esc(q.description) + '</p>' + how(q, st) + '<p class="pe-reward">報酬　<b>' + esc(q.reward) + '</b></p><div class="pe-do">' + b + '</div></div></article>';
  }
  /* 終わりの条件（quest-rules の PROOF）と、いまの進みぐあい。見つける依頼の手がかりは、受けたあとにサーバーから届く */
  var terms = function (q) { var on = K.s && K.s.on[q.id]; return Q.terms(q.id, on && on.time || Q.timeOfDay()); };
  function how(q, st) {
    if (st === 'done') return '';
    var on = st === 'on' ? K.s.on[q.id] : null, h = '<p class="pe-how"><b>終わりの条件</b>　' + esc(terms(q).how) + '</p>';
    if (on && on.hints) h += '<p class="pe-how pe-hint"><b>手がかり</b>　' + on.hints.map(esc).join('<br>') + '</p>';
    if (on && on.steps) h += '<p class="pe-prog"' + (on.ok ? ' data-ok="1"' : '') + '>' + (on.ok ? 'できています。下のボタンで報酬を受け取れます。' : 'いま　' + on.steps.map(function (x) { return x.have + '／' + x.need; }).join('　・　')) + '</p>';
    return h;
  }
  /* その場から、することのある画面を開く */
  var GO = { post: ['post', 'Emu で知識を書く'], good: ['home', 'Emu で投稿を読みにいく'], emu: ['quest', 'Emu のクエストを見る'], try: ['books', '本をさがす'], find: ['books', '本をさがす'], back: ['mybooks', '自分の本を見る'], water: ['tree', '知恵の木を開く'], tree: ['tree', '知恵の木を開く'], cheer: ['log', 'City のログを開く'] };
  function goes(q) { var seen = {}; return hud() ? terms(q).need.map(function (n) { var g = GO[n.kind]; if (!g || seen[g[0]]) return null; seen[g[0]] = 1; return g; }).filter(Boolean) : []; }
  var hud = function () { var h = null; try { h = window.SPCityHud || (parent !== window && parent.SPCityHud); } catch (e) { } return h && h.openEmu && h.can() ? h : null; };
  var fin = function () { return window.SP_REAL ? '終わったか確かめる' : '終えたことにする（見本）'; };
  var wet = function (q, n) { var on = K.s.on[q.id]; return !!window.SP_REAL && (on && on.level || 0) < n; };   // 水やりの回数がまだ足りない★は押せない
  var pb = function (a, t, cls, off) { return '<button type="button" class="btn ' + (cls || '') + '" data-pe="do:' + a + '"' + (off || K.busy ? ' disabled' : '') + '>' + t + '</button>'; };
  var off = function () { return K.off ? SP.status('info', K.off, '') : ''; };
  function one(id) {
    var c = WHO.find(function (x) { return x.id === id; }), twin = { 'NPC-15A': 'NPC-15B', 'NPC-15B': 'NPC-15A' }[id], t = twin && WHO.find(function (x) { return x.id === twin; }); K.who = id;
    return tabs(0) + '<div class="pe-one"' + bar(c) + '><div>' + pic(c) + '</div><div class="stack"><div class="stack-sm"><h1 class="h1">' + esc(c.displayName) + '</h1><p class="lead">' + esc(c.role) + '</p>' + (c.isAIStaff ? '<p>' + SP.chip('plain', 'AIスタッフ') + '</p>' : '') + '</div>' +
      SP.rows([['陣営', SIDE[c.side]], ['領域', c.domain.map(esc).join('・')]].concat(c.pack ? [['パック', 'SchoolPark×第一弾キャラクターパック『' + esc(c.pack) + '』']] : [])) + '<h2 class="h2">依頼</h2>' + off() + msg() + ALL.filter(function (q) { return q.who === c; }).map(function (q) { return quest(q, true); }).join('') + '</div></div>' + (t ? '<div class="center">' + SP.btn(esc(t.displayName) + 'の依頼を見る', '36/' + twin, '') + '</div>' : '');
  }
  /* ---- City の中で話しかけたとき: 下に出る吹き出しで進む・選ぶ（2026-12-21 創業者「吹き出しで進んだり選んだり、モンハンを意識して」）
     住民の台詞は作らない（決定: 決まっている文だけ）。1つ目は名前と役目、2つ目からは依頼名を本人のことばとして出し、内容・報酬は依頼の札に出す */
  var line = function (c, st) { var L = (window.SP_LINES || {})[c.id]; return L ? '<p class="pe-line">「' + esc(L[st === 'done' ? 2 : st === 'on' ? 1 : 0]) + '」</p>' : ''; };
  function chat(c) {
    var qs = ALL.filter(function (q) { return q.who === c; }), b = K.b, s = K.s, twin = { 'NPC-15A': 'NPC-15B', 'NPC-15B': 'NPC-15A' }[c.id], t = twin && WHO.find(function (x) { return x.id === twin; });
    var ch = function (attr, t, off, cls) { return '<li><button type="button" class="pe-ch' + (cls ? ' ' + cls : '') + '" ' + attr + (off || K.busy ? ' disabled' : '') + '>' + t + '</button></li>'; };
    var bye = ch('data-go="' + K.from + '"', 'またね', false, 'pe-close'), say = '', card = '', list = '';
    if (c.id === 'NPC-17' && b.step >= 2) { var gd = guide(c, ch, bye); say = gd.say; card = gd.card; list = gd.list; }
    else if (b.step === 0) {
      say = '<p class="pe-say pe-hello"><b>' + esc(c.displayName) + '</b><span>' + esc(c.role) + '</span>' + (c.isAIStaff ? SP.chip('plain', 'AIスタッフ') : '') + '</p>' + line(c, '');
      list = ch('data-pe="b:quest:0"', '依頼を聞く' + (qs.length > 1 ? '（' + qs.length + '件）' : '')) + (t ? ch('data-go="36/' + twin + '"', esc(t.displayName) + 'の依頼を聞く') : '') + ch('data-go="38"', '欠片とチケット') + bye;
    } else {
      var q = qs[b.i % qs.length], st = !s ? '' : s.done[q.id] ? 'done' : s.on[q.id] ? 'on' : '', shut = q.only && q.only !== Q.timeOfDay(), other = qs.length > 1 ? ch('data-pe="b:quest:' + ((b.i + 1) % qs.length) + '"', 'ほかの依頼') : ''; other += (t ? ch('data-go="36/' + twin + '"', esc(t.displayName) + 'の依頼を聞く') : '') + (c.id === 'NPC-17' ? ch('data-pe="g:menu"', '総合案内にもどる') : '') + ch('data-go="38"', '欠片とチケット');
      say = '<p class="pe-role">' + esc(c.role) + (c.isAIStaff ? '・AIスタッフ' : '') + '</p>' + line(c, st) + '<p class="pe-say">' + esc(q.title) + '</p>';
      card = '<div class="pe-card2" data-q="' + q.id + '" data-st="' + st + '"><p class="pe-meta"><span class="pe-star" aria-label="難しさ ' + esc(q.stars) + '">' + esc(q.stars) + '</span>' + (q.only ? SP.chip('plain', T[q.only] + '限定') : '') + (st === 'on' ? SP.chip('wait', '受けている依頼') : st === 'done' ? SP.chip('ok', '終わりました') : '') + '</p><p>' + esc(q.description) + '</p><p class="pe-reward">報酬　<b>' + esc(q.reward) + '</b></p>' + how(q, st) + msg() + '</div>';
      if (K.off) list = other + bye;
      else if (!s) list = '<li class="small">確かめています…</li>' + bye;
      else if (st === 'done') list = other + bye;
      else if (st === 'on') list = goes(q).map(function (g) { return ch('data-pe="open:' + g[0] + '"', g[1], false, 'pe-go'); }).join('') + (Q.ranged(q) ? [1, 2, 3].map(function (n) { return ch('data-pe="do:finish:' + q.id + ':' + n + '"', '★' + n + 'で受け取る（' + Q.OPEN.levels[n - 1] + '回から）', wet(q, n)); }).join('') : ch('data-pe="do:finish:' + q.id + '"', fin(q))) + ch('data-pe="do:cancel:' + q.id + '"', 'この依頼をやめる') + other + bye;
      else list = ch('data-pe="do:accept:' + q.id + '"', shut ? T[q.only] + 'になると受けられます' : '依頼を受ける', shut, 'pe-go') + other + bye;
    }
    var mark = K.fx && K.fx.at > Date.now() - 1500 ? '<div class="pe-stamp ' + K.fx.k + '" aria-hidden="true">' + (K.fx.k === 'go' ? '受注' : '達成') + '</div>' : '';
    return '<div class="pe-mh"' + bar(c) + '><div class="pe-face">' + pic(c) + '</div><div class="pe-bub"><p class="pe-name">' + esc(c.displayName) + '</p>' + say + card + mark + '</div><ol class="pe-chs" aria-label="えらぶ">' + list + '</ol></div>' + (K.off ? off() : '');
  }
  /* ---- 依頼ボード（2026-12-30 創業者「今日のクエストじゃなくて依頼ボードにして、NPC の依頼をすべてここでも受けたり確認できたりする処理にして」）
     依頼・条件・報酬・受け方は、住民に話しかけたときと同じ（同じ依頼、同じ記録）。見た目は Claude Design の設計待ち（P03B_41）。いまは今ある部品だけで組む */
  var BF = [['open', '受けられる'], ['on', '受けている'], ['done', '終わった'], ['all', 'すべて']];
  var stOf = function (q) { var s = K.s; return !s ? '' : s.done[q.id] ? 'done' : s.on[q.id] ? 'on' : 'open'; };
  function board(f) {
    var n = { open: 0, on: 0, done: 0, all: ALL.length }, ok = K.s && !K.off; if (ok) ALL.forEach(function (q) { n[stOf(q)]++; }); if (!ok) f = 'all';
    var L = ALL.filter(function (q) { return f === 'all' || stOf(q) === f; }), none = { open: 'いま受けられる依頼はありません。', on: '受けている依頼はありません。「受けられる」から選べます。', done: 'まだ終わった依頼はありません。' };
    return '<div class="pe-board"><div class="stack-sm"><h1 class="h1">依頼ボード</h1><p class="lead">『双陽のプレリュード』と、City の住民からの依頼です。ここで受けても、住民に話しかけて受けても、同じ依頼です。</p></div>' +
      '<nav class="pe-tabs pe-tabs4" aria-label="依頼をしぼる">' + BF.map(function (t) { return '<button type="button" data-go="37/' + t[0] + '"' + (t[0] === f ? ' aria-current="page"' : '') + (ok || t[0] === 'all' ? '' : ' disabled') + '>' + t[1] + (ok || t[0] === 'all' ? '（' + n[t[0]] + '）' : '') + '</button>'; }).join('') + '</nav>' + off() + msg() +
      (L.length ? '<div class="pe-quests">' + L.map(function (q) { return quest(q, false); }).join('') + '</div>' : '<p>' + none[f] + '</p>') + '<div class="center">' + SP.btn('欠片とチケットを見る', '38', '') + '</div></div>';
  }
  /* ---- 総合案内: 案内ロボのテンポに聞く（2026-12-30 創業者「NPC に話しかけたら色々教えてくれる感じにして」）。事実の説明だけを出す。[聞くこと, 答え, 行き先（City の場所の名前）, City の中で開く物] */
  var GUIDE = [
    ['依頼を受けたい', '住民に話しかけるか、Sol 1F の「依頼ボード」で受けられます。終わったら、同じ場所で報酬を受け取ります。', '', '37/open', '依頼ボードを開く'],
    ['知識の本を読みたい', '本棚に立ててある本が、みんなの届けた知識です。近づいて「手に取る」と読めます。eS 2F の本の回廊と、Sol 2F の知恵ライブラリにあります。', 'eS｜2F 本の回廊', 'books', '本の一覧を開く'],
    ['知識を書きたい', '「カバン」を開いてノートに書くと、City の本棚に本になって並びます。', '', '', ''],
    ['知恵の木を育てたい', '本を読んで「やってみた」を押すと、知恵になります。知恵の分だけ、eS 1F の知恵の木に水をやれます。', 'eS｜1F 知恵の樹アトリウム', 'tree', '知恵の木を開く'],
    ['遊びたい', 'PLAY 棟のドームに、ゲームの台があります。', 'Sol｜PLAY ドーム', '', ''],
    ['場所をさがしたい', '左上の地図を押して、場所を選びます。「付近に移動する」でその近くへ行き、「目印をつける」で光の道が案内します。', '', '', ''],
    ['困っている', 'お問い合わせの窓から、SchoolPark に伝えられます。', '', 'contact', 'お問い合わせを開く']
  ];
  function guide(c, ch, bye) {
    var i = K.b.i, g = K.b.step === 3 ? GUIDE[i] : null;
    var say = '<p class="pe-role">' + esc(c.role) + '</p>' + (g ? '<p class="pe-say">' + esc(g[0]) + '</p>' : line(c, '') + '<p class="pe-say">総合案内。聞きたいことをえらんでください。</p>');
    if (!g) return { say: say, card: '', list: GUIDE.map(function (x, n) { return ch('data-pe="g:' + n + '"', x[0]); }).join('') + ch('data-pe="b:quest:0"', '依頼を聞く') + bye };
    var h = hud(), can = h && h.goPlace && h.hasPlace(g[2]);
    return { say: say, card: '<div class="pe-card2"><p>' + esc(g[1]) + '</p></div>', list: (g[2] && can ? ch('data-pe="go:' + i + '"', 'そこへ行く', false, 'pe-go') : '') + (g[3] && (h || /^37/.test(g[3])) ? ch(/^37/.test(g[3]) ? 'data-pe="board"' : 'data-pe="open:' + g[3] + '"', g[4], false, 'pe-go') : '') + ch('data-pe="g:menu"', 'ほかのことを聞く') + bye };
  }
  /* ---- 欠片とチケット ---- */
  function pieces() {
    var s = K.s || Q.empty(), need = D.rewards.fragmentsPerTicket, have = s.pieces.slice(0, need), h = '';
    for (var i = 0; i < need; i++) h += '<div class="pe-piece p' + i + (have[i] ? ' on' : '') + '"><span>' + (have[i] ? esc(have[i]) : 'まだありません') + '</span></div>';
    return tabs(1) + '<div class="stack-sm"><h1 class="h1">欠片とチケット</h1><p class="lead">欠片が4つそろうと、1枚の絵になり、住民チケット1枚になります。種類は混ぜて使えます。</p></div>' + off() + msg() +
      '<div class="pe-two"><div class="stack-sm"><div class="pe-puzzle" aria-label="欠片 ' + have.length + '／' + need + '">' + h + '</div>' + (K.off ? '' : pb('exchange', '4つあわせて住民チケットにする', 'primary block', s.pieces.length < need)) + '</div>' +
      '<div class="stack">' + SP.rows(D.rewards.fragments.map(function (f) { return [esc(f), '<b>' + s.pieces.filter(function (x) { return x === f; }).length + '</b> 個']; }).concat([[esc(D.rewards.ticket), '<b id="peTickets">' + s.tickets + '</b> 枚']])) +
      '<h2 class="h2">住民チケットの使い道</h2><ul class="pe-uses">' + D.rewards.ticketUses.map(function (u) { return '<li><span>' + esc(u) + '</span>' + SP.chip('wait', '準備中') + '</li>'; }).join('') + '</ul></div></div>';
  }

  SP.def('36', '住民（City で話しかけた人）', '住民とクエスト', WHO.map(function (c) { return { k: c.id, l: c.displayName }; }), function (st) { if (talk()) { K.who = st; return '<div class="scr pe-talk pe-talk-mh" data-screen-root><main class="page" id="main"><div class="pe">' + chat(WHO.find(function (x) { return x.id === st; })) + '<p class="tiny pe-foot" id="peFoot"></p></div></main></div>'; } return page(one(st)); });
  SP.def('37', '依頼ボード', '住民とクエスト', BF.map(function (t) { return { k: t[0], l: t[1] }; }), function (st) { return page(board(st)); });
  SP.def('38', '欠片とチケット', '住民とクエスト', [{ k: 'box', l: '持っているもの' }], function () { return page(pieces()); });


  var app, now = {}; K.b = { step: 0, i: 0 };
  function chFocus() { var f = app && app.querySelector('.pe-chs button:not([disabled])'); if (f) f.focus({ preventScroll: true }); }
  function paint() { var y = scrollY, f = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.pe; app.innerHTML = SP.screens[now.id].render(now.st); document.body.classList.toggle('w-mh', talk() && now.id === '36'); if (TALK) document.body.classList.toggle('w-talk', now.id === '36'); foot(); if (f) { var b = app.querySelector('[data-pe="' + f + '"]'); if (b) b.focus({ preventScroll: true }); } scrollTo(0, y); }
  function foot() { var r = app.querySelector('.sample-ribbon'); if (r && window.SP_REAL) r.remove(); var f = app.querySelector('#peFoot'); if (f && !K.off) f.textContent = window.SP_LIVE ? '受けた依頼と欠片は、あなたのパスポートに記録されます。' : window.SP_REAL ? '確認用の環境です。欠片とチケットは、この PC の中だけの記録です。' : '見本の画面です。受けた依頼は保存されません。'; }
  async function load() { var id = ++K.seq; try { var r = await K.src.load(); if (id !== K.seq) return; K.off = r.off || ''; K.s = r.state || null; } catch (e) { if (id !== K.seq) return; K.s = null; K.off = 'いまは依頼の記録を取得できません。住民と依頼の内容は見られます。'; } if (mine()) paint(); }
  var mine = function () { return ['36', '37', '38'].indexOf(now.id) >= 0; };
  K.after = function (c, a) {
    app = a; var was = now; now = c;
    if (mine()) { if (was.id !== c.id || was.st !== c.st) { K.note = null; K.b = { step: talk() ? c.st === 'NPC-17' ? 2 : 1 : 0, i: 0 }; K.fx = null; paint(); chFocus(); } else foot(); load(); return; }
    K.seq++; document.body.classList.remove('w-mh'); if (TALK) document.body.classList.remove('w-talk');
  };
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-go="14/idle"]'); if (b && mine() && SP.book.out) { e.preventDefault(); e.stopImmediatePropagation(); SP.book.out(); } }, true);   // /city のパネルの中では、閉じるのは City 側
  /* 受けたとき・終えたときの音（City の効果音と、Emu forS の音だけを使う。音量は City の設定どおり） */
  function cue(k) { try { var w = window.SPCitySound ? window : window.parent; if (!w.SPCitySound) return; if (k === 'finish' && w.CityElevatorEmu && w.SPCitySound.state().level) { w.CityElevatorEmu.playRevealChime(); return; } w.SPCitySound.play(k === 'accept' ? 'knock' : 'page'); } catch (e) { } }
  document.addEventListener('click', function (e) {
    var g = e.target.closest && e.target.closest('[data-pe]'); if (!g || !mine()) return; var v = g.dataset.pe.split(':');
    if (v[0] === 'open') { var h = hud(); if (h) { var bye = document.querySelector('.pe-close'); if (bye) bye.click(); if (h.openCity && ['books', 'mybooks', 'tree', 'log', 'contact'].indexOf(v[1]) >= 0) h.openCity(v[1]); else h.openEmu(v[1]); } return; }
    if (v[0] === 'g') { K.b = v[1] === 'menu' ? { step: 2, i: 0 } : { step: 3, i: +v[1] || 0 }; paint(); chFocus(); cue('page'); return; }
    if (v[0] === 'go') { var hg = hud(), pl = GUIDE[+v[1]][2], cl = document.querySelector('.pe-close'); if (hg && cl) { cl.click(); hg.goPlace(pl); } return; }
    if (v[0] === 'board') { var hb = hud(), cb = document.querySelector('.pe-close'); if (hb && hb.openBoard && cb) { cb.click(); hb.openBoard(); } else SP.goto('37/open'); return; }
    if (v[0] === 'b') { K.b = { step: 1, i: +v[2] || 0 }; K.note = null; K.fx = null; paint(); chFocus(); cue('page'); return; }
    if (v[0] === 'do' && !K.busy) {
      var what = v[1], id = v[2] ? v[2] + ':' + v[3] : ''; K.busy = true; K.seq++; K.note = null; paint();
      K.src.act(what, id, v[4] ? +v[4] : undefined).then(function (r) { K.s = r.state; if (what === 'accept' || what === 'finish') { K.fx = { k: what === 'accept' ? 'go' : 'ok', at: Date.now() }; cue(what); var lq = ALL.find(function (x) { return x.id === id; }); if (lq && window.SPCityLog) window.SPCityLog[what === 'accept' ? 'mine' : 'pull'](what === 'accept' ? lq.who.displayName + 'の依頼「' + lq.title + '」を受けました' : undefined); } K.note = { ok: 1, t: what === 'accept' ? '依頼を受けました。' : what === 'cancel' ? '依頼をやめました。' : what === 'exchange' ? '住民チケットを1枚受け取りました。' : '報酬を受け取りました。　' + r.state.done[id] }; }, function (x) { K.note = { t: MSG[x.message] || 'うまくいきませんでした。もう一度お試しください。' }; }).then(function () { K.busy = false; if (mine()) { paint(); var m = app.querySelector('.pe-msg'); if (m && what !== 'cancel') { var q = m.getBoundingClientRect(); if (q.top < 70 || q.bottom > innerHeight) m.scrollIntoView({ block: 'center' }); } } });
    }
  });
})(window.SP);
