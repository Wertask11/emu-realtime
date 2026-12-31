/* City の上に重ねるボタン（天気・プロフィール・Emu・冷蔵庫くん・カバン）と、その中の画面。動きは既存の Emu forS と同じ（出典: index.html の openMeSheet・shrinkImage・_emuPaintIdentityButton・spReizoSend、tour/reizo-tour-pages.js の ReizoTourAsk）。
   ・画像と名前は、この親ページの中だけで扱う。Unity には渡さない（Unity からは、空けてある場所の位置だけを読む）
   ・P02_03 の通信には項目を足していない */
(function () {
  'use strict';
  var h = document.getElementById('spCityHud'); if (h) return;
  var MAX = 256, frame = null, opt = null, me = { name: '', avatar: '', mode: '' }, edit = null, broken = '', seen = '', M = '/hud/mascot.jpg', HELP = 'sp-cityview';
  var SE = window.SPCitySound;
  var $ = function (id) { return document.getElementById(id); };
  function add(html) { var d = document.createElement('div'); d.innerHTML = html; var n = d.firstElementChild; document.body.appendChild(n); return n; }
  var WX = [['clear', '☀️', '晴れ'], ['cloud', '☁️', '曇り'], ['rain', '🌧️', '雨'], ['storm', '⛈️', '雷雨'], ['snow', '❄️', '雪'], ['fog', '🌫️', '霧']], TM = [['morning', '朝'], ['day', '昼'], ['golden', '夕'], ['night', '夜']], PL = [['Fukuoka', '福岡'], ['Osaka', '大阪'], ['Kanazawa', '金沢']];   // リアルタイムの場所は既存の Emu と同じ 3 か所（2026-12-20 創業者指示）
  function pick(name, label, list) { return '<p class="emu-me-label" id="' + name + 'L">' + label + '</p><div class="emu-set-choices city-set-row" role="radiogroup" aria-labelledby="' + name + 'L">' + list.map(function (x) { return '<label class="emu-set-choice"><input type="radio" name="' + name + '" value="' + x[0] + '">' + x[1] + '</label>'; }).join('') + '</div>'; }
  h = add('<div id="spCityHud" hidden><i data-tour="city-map"></i><i data-tour="city-menu"></i>' +
    '<button type="button" class="service-tool" id="cityWeather" data-tour="city-weather" aria-label="天気と時間" aria-haspopup="dialog" aria-expanded="false">☀️</button>' +
    '<button type="button" class="service-tool" id="cityEmu" data-tour="city-emu" aria-label="Emu forS に切り替える" title="Emu forS に切り替える">Emu</button>' +
    '<button type="button" class="service-tool service-profile" id="cityProfile" data-tour="city-profile" aria-label="プロフィール" aria-haspopup="menu" aria-expanded="false">👤</button>' +
    '<button type="button" class="service-tool" id="cityNoteSnd">♪</button>' +
    '<button type="button" class="service-tool" id="cityReizo" data-tour="city-reizo" aria-label="冷蔵庫くんのガイド・聞く・頼む" title="冷蔵庫くんのガイド・聞く・頼む"><img src="' + M + '" alt=""></button><button type="button" class="service-tool" id="cityBag" data-tour="city-bag" aria-label="カバンを開く" aria-haspopup="dialog">カバン</button>' +
    '<div class="emu-account-menu" id="cityMenu" role="menu" aria-label="プロフィール"><div class="emu-account-head"><b id="cityName"></b></div>' + [['passport', 'SchoolParkパスポート'], ['effort', '探究・活動の記録'], ['calendar', 'カレンダー'], ['mission', 'ミッション'], ['library', '履歴'], ['mine', '自分が書いた知識'], ['set', '設定'], 0, ['cheer', '応援する'], ['contact', 'お問い合わせ']].map(function (x) { return x ? '<button type="button" role="menuitem" data-hud="' + x[0] + '"' + '>' + x[1] + '</button>' : '<div class="emu-account-sep"></div>'; }).join('') + '</div><div class="city-weather-panel" id="cityWeatherPanel" role="dialog" aria-label="天気と時間"><div class="cw-mode" role="group" aria-label="合わせ方"><button type="button" data-wx-mode="auto">リアルタイム</button><button type="button" data-wx-mode="own">カスタマイズ</button></div><div class="cw-place" role="group" aria-label="天気の場所">' + PL.map(function (p) { return '<button type="button" data-pl="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>' +
    '<div class="cw-emoji" role="group" aria-label="天気">' + WX.map(function (w) { return '<button type="button" data-wx="' + w[0] + '" aria-label="' + w[2] + '" title="' + w[2] + '">' + w[1] + '</button>'; }).join('') + '</div><div class="cw-time" role="group" aria-label="時間">' + TM.map(function (t) { return '<button type="button" data-tm="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><p class="cw-note" id="cityWeatherNote" role="status"></p></div></div>');
  var sec = function (t, b) { return '<section class="sp-panel-section"><h3 class="sp-panel-section-title">' + t + '</h3>' + b + '</section>'; }, pb = function (k, t, c) { return '<button type="button" class="sp-panel-btn secondary' + (c || '') + '" data-hud="' + k + '">' + t + '</button>'; }, cu = function (k, t) { return '<button type="button" class="sp-panel-btn secondary" data-ui="' + k + '">' + t + '</button>'; }, pn = function (t) { return '<p class="sp-set-text">' + t + '</p>'; };
  add('<div id="citySetSheet" class="emu-me-sheet sp-set" role="dialog" aria-modal="true" aria-labelledby="citySetTitle"><div class="sp-panel open"><div class="sp-panel-header"><h2 class="sp-panel-title" id="citySetTitle">⚙️ SchoolPark・Emu 設定</h2><button type="button" class="sp-panel-close" data-hud="close">✕ 閉じる</button></div><div class="sp-panel-body">' +
    '<section class="sp-panel-section"><p class="emu-me-label" id="emuHeadModeLabel">プロフィールボタンの表示</p><div class="emu-set-choices" role="radiogroup" aria-labelledby="emuHeadModeLabel"><label class="emu-set-choice"><input type="radio" name="emuHeadMode" value="name">名前</label><label class="emu-set-choice"><input type="radio" name="emuHeadMode" value="avatar">プロフィール画像</label></div>' +
    '<p class="emu-me-note" id="emuSettingsNoAvatar">プロフィール画像がまだ無いあいだは、名前を表示します。画像と名前はパスポートから変更できます。</p><p class="emu-me-msg" id="emuSettingsMsg" role="status"></p>' + pb('passport', 'パスポートで名前と写真を変更する') + '</section>' +
    sec('🏞️ SchoolParkCity', pick('cityQ', '画質', [['a', '自動'], ['0', '軽量'], ['1', '標準'], ['2', '高画質']]) + pick('citySp', '歩く速度', [['0.6', 'ゆっくり'], ['1', 'ふつう'], ['1.35', 'はやい']]) + pick('cityPad', '画面の方向キー', [['l', '左下'], ['c', '真ん中'], ['r', '右下'], ['off', '出さない']]) + '<p class="emu-me-note">方向キーを長押しすると、好きな場所へ動かせます。</p>' + pick('cityBg', 'BGM', [['0', 'なし'], ['1', '小さめ'], ['2', 'ふつう'], ['3', '大きめ']]) + pick('citySe', '効果音', [['0', 'なし'], ['1', '小さめ'], ['2', 'ふつう'], ['3', '大きめ']]) + '<p class="emu-me-label">その他</p>' + cu('city', '目的から探す') + cu('help', '操作方法') + cu('sit', '座る・立つ') + pb('full', '全画面にする・戻す') + cu('hide', 'ボタンを隠す') + cu('tutor', 'チュートリアル')) +
    sec('🔗 招待リンク', '<div class="sp-setting-row"><div><div class="sp-setting-label">SchoolParkを、誰かに届ける</div><div class="sp-setting-sub">このリンクから入った人がパスポートを作ると、一般クエスト #005 の完走になります</div></div><button type="button" class="sp-set-mini" data-hud="invite">リンクを出す</button></div>') +
    sec('🪪 SchoolPark ID', pn('あなた自身につく番号です。ログイン方法（LINE / Google / メール / ウォレット）を変えても、増やしても、この番号は変わりません。') + '<div class="sp-set-id" id="spSettingSpid"></div>' + pb('copyid', '📋 番号をコピー') + pb('passport', '🪪 パスポートを開く')) +
    sec('🧭 はじめての冒険', pn('スキップした冒険は、保存された続きから体験できます。') + pb('adventure', '冒険を続きから体験する')) +
    sec('🗑️ SchoolPark キャッシュ', pn('この端末に残した City の設定（天気・画質・歩く速度）と、冷蔵庫くんが案内した場所の記録を消します。名前・写真・ノート・EMUER残高・ウォレットは消えません。') + pb('cache', '🗑️ キャッシュをクリア')) +
    sec('🎟️ 交換履歴・チケット', pn('みてみるで交換・購入したものと、受け取りに使うチケット（QR）を確かめられます。') + pb('orders', '🎟️ 交換履歴とチケットを見る') + pb('guarantee', '「語り合える一人」保証')) +
    sec('📄 規約・法務', SPLegal.DOCS.map(function (d) { return '<button type="button" class="sp-panel-btn secondary" data-hud="legal" data-doc="' + d[0] + '">' + d[1] + '</button>'; }).join('')) +
    sec('👤 アカウント', pn('ログアウトすると入場ゲートに戻り、別のアカウント（LINE / Google など）で入り直せます。') + pb('logout', '🚪 ログアウト', ' danger')) +
    '<button type="button" class="sp-panel-btn" data-hud="close">✅ 閉じる</button></div></div></div>');
  add('<div id="cityLegal" class="emu-me-sheet" role="dialog" aria-modal="true" aria-labelledby="cityLegalTitle"><div class="lg-card"><div class="lg-head"><b id="cityLegalTitle">規約・法務</b><button type="button" data-hud="close">閉じる</button></div><div class="lg-tabs" role="group" aria-label="文書">' + SPLegal.DOCS.map(function (d) { return '<button type="button" data-legal="' + d[0] + '">' + d[1] + '</button>'; }).join('') + '</div><div class="lg-body" id="cityLegalBody" tabindex="0"></div></div></div>');
  function legal(name) { $('cityLegal').querySelectorAll('.lg-tabs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.legal === name)); }); SPLegal.show($('cityLegalBody'), name); }
  $('cityLegal').addEventListener('click', function (e) { var b = e.target.closest('[data-legal]'); if (b) legal(b.dataset.legal); });
  add('<div id="emuMeSheet" class="emu-me-sheet" role="dialog" aria-modal="true" aria-labelledby="emuMeTitle"><div class="emu-me-card"><div class="emu-me-head"><b id="emuMeTitle">パスポートの名前と写真</b><button type="button" class="emu-me-close" data-hud="close" aria-label="閉じる">✕</button></div>' +
    '<div class="emu-me-avatar-row"><div class="emu-me-avatar" id="emuMeAvatar"></div><div class="emu-me-avatar-btns"><label class="emu-me-file">写真を選ぶ<input type="file" id="emuMeFile" accept="image/*"></label><button type="button" class="emu-me-clear" id="emuMeClear">写真を消す</button></div></div>' +
    '<label class="emu-me-label" for="emuMeName">ニックネーム</label><input id="emuMeName" maxlength="30" placeholder="例）あさか" autocomplete="off"><p class="emu-me-note" id="emuMeNote"></p><button type="button" class="emu-me-save" id="emuMeSave">保存する</button><p class="emu-me-msg" id="emuMeMsg" role="status"></p></div></div>');
  add('<div id="spReizoPanel" class="sp-reizo-panel" role="dialog" aria-label="冷蔵庫くんに聞く"><div class="sp-reizo-header"><button type="button" class="sp-reizo-mode" id="spReizoMode" aria-haspopup="menu" aria-expanded="false"><img src="' + M + '" alt=""><span class="sp-reizo-header-title">冷蔵庫くん<span class="sp-reizo-mode-now" id="spReizoNow">聞く</span></span></button><div class="sp-reizo-mode-menu" id="spReizoModes" role="menu" hidden></div><button type="button" class="sp-reizo-close" aria-label="閉じる">✕</button></div>' +
    '<div class="sp-reizo-msgs" id="spReizoMessages" aria-live="polite"></div><div class="sp-reizo-input-area"><input id="spReizoInput" type="text" placeholder="冷蔵庫くんに聞く…" aria-label="冷蔵庫くんに聞く" maxlength="1000" autocomplete="off"><button type="button" class="sp-reizo-send" aria-label="送信">↑</button></div></div>');

  /* ---- カバン（パスポート・ノート） ---- */
  var sheet = function (id, t, b, c) { add('<div id="' + id + '" class="emu-me-sheet' + (c || '') + '" role="dialog" aria-modal="true" aria-labelledby="' + id + 'T"><div class="emu-me-card"><div class="emu-me-head"><b id="' + id + 'T">' + t + '</b><button type="button" class="emu-me-close" data-hud="close" aria-label="閉じる">✕</button></div>' + b + '</div></div>'); };
  sheet('cityBagSheet', 'カバン', '<div class="bag-items">' + [['passport', '🛂', 'パスポート', '名前・番号・記録を見る'], ['effort', '🧾', '探究・活動の記録', '受取コードを出す・記録を受け取る'], ['note', '📓', 'ノート', '知識を書いて届ける']].map(function (x) { return '<button type="button" data-hud="' + x[0] + '"><i aria-hidden="true">' + x[1] + '</i><b>' + x[2] + '</b><small>' + x[3] + '</small></button>'; }).join('') + '</div>');
  sheet('cityRingSheet', '指輪（Heartoo）', '<p class="emu-me-note" id="ringNote"></p><div class="ring-slots" id="ringSlots"></div><div class="ring-list" id="ringList"></div>');
  sheet('cityWallSheet', '', '<p class="emu-me-note" id="wallNote"></p><div class="wall-list" id="wallList"></div>');
  sheet('cityTreeSheet', '知恵の木', '<p class="emu-me-note">本に書いてあることを、City の中や現実でやってみたら、本を開いて「やってみた」を押すだけで知恵になります。知恵1つで1回、水をやれます。水をやっても知恵は減りません。</p><dl class="tree-n"><div><dt>水をやれる回数</dt><dd id="treeHave"></dd></div><div><dt>水をやった回数</dt><dd id="treeGave"></dd></div></dl><button type="button" class="emu-me-save" id="treeOne">水をやる</button><button type="button" class="emu-me-save tree-all" id="treeAll">まとめて水をやる</button><div class="tree-mine" id="treeMine"></div><p class="emu-me-msg" id="treeMsg" role="status"></p>');
  add('<div id="cityBook" class="emu-me-sheet city-note" role="dialog" aria-modal="true" aria-labelledby="bookTitle"><div class="note-book"><div class="note-cover" aria-hidden="true"><span>📖</span><b id="bookCover"></b></div><article class="note-page" tabindex="-1"><div class="emu-me-head"><small id="bookTheme"></small><button type="button" class="emu-me-close" data-hud="close" aria-label="本を棚に戻す">✕</button></div><h2 id="bookTitle"></h2><div id="bookBody"></div><p id="bookTags"></p><p class="emu-me-note" id="bookNote"></p><div class="book-try" id="bookTry"><b>やってみた？</b><small>City の中でも、現実でもOK。押すだけで知恵になります。</small><div class="try-chips"><button type="button" data-try="できた">できた</button><button type="button" data-try="むずかしかった">むずかしかった</button><button type="button" data-try="発見があった">発見があった</button></div><input id="tryLine" maxlength="80" placeholder="ひとこと（書かなくてもOK）" aria-label="ひとこと（書かなくてもOK）"><p class="emu-me-msg" id="tryMsg" role="status"></p></div><button type="button" class="emu-me-save" data-hud="close">棚に戻す</button></article></div></div>');
  /* 2026-12-22 創業者「（案内カードの）開くはなんでできない？」: City の場所の「開く」は、今の Emu の同じ画面をそのまま開く。
     Emu に無い・まだつないでいない場所は、そう書く（押して何も起きない、にしない） */
  sheet('cityStSheet', '', '<p class="emu-me-note" id="stNote"></p><div class="st-acts" id="stActs"></div>');
  var ST = [
    [/^B-PL-01$/, 'games'], [/^B-PL-02$/, 'adventure'], [/^B-1F-01$/, 'board'], [/^(B-2F-0[23]|B-3F-01|B-LN-01|B-WK-01)$/, 'quest'], [/^B-(1F-G|3F-P)1$/, 'guild-learn'], [/^B-(1F-G|3F-P)2$/, 'guild-work'], [/^B-(1F-G|3F-P)3$/, 'guild-play'], [/^B-(1F-G|3F-P)4$/, 'guild-connect'], [/^A1-02$/, 'requests'], [/^B-2F-0[14]$/, 'wisdom'],
    [/^(A-3F-|A-4F-0[1-5]|A-1F-0[34]|A4-01)/, 'lab'], [/^(A1-0[34]|A3-)/, 'post'], [/^(A-GH-|A2-0|A-2F-05|A1-01)/, 'home'], [/^A-2F-0[1-4]$/, 'text'],
    [/^(HUB-03|B-1F-03)$/, 'calendar'], [/^(A-DM-01|A-4F-06)$/, 'stars'], [/^HUB-20$/, 'shop'], [/^HUB-21$/, 'room'], [/^B-4F-05$/, 'services'], [/^A5-02$/, 'paper'],
    [/^B-4F-01$/, 'contact'], [/^B-CN-01$/, 'tamariba'], [/^A5-01$/, 'story'], [/^A5-03$/, 'yeargoals'],   /* 2026-12-22 創業者: DAO 円卓→お問い合わせ、たまり場・物語・理念は今の Emu の画面 */
    [/^(B-3F-02|B-4F-04)$/, 'profile'], [/^(HUB-02|HUB-3[01]|B-WK-02)$/, 'reizo']
  ];
  /* 2026-12-22 創業者「（City でできた知恵を知恵ライブラリにも）並べる」: Sol 2F の知恵ライブラリでは、City の知恵を並べ、今の Emu の知恵ライブラリへも進める */
  function wisdomShelf() {
    var acts = $('stActs'); acts.innerHTML = ''; $('cityStSheetT').textContent = '知恵ライブラリ'; if (shared) { wisdomCards(); return; } var c = cards().slice().reverse();
    $('stNote').textContent = c.length ? 'City でやってみて生まれた知恵（' + c.length + '）' : 'City の知恵はまだありません。本を開いて「やってみた」を押すと、ここに並びます。';
    c.slice(0, 30).forEach(function (x) { var a = node('div', 'wis-card'); a.appendChild(node('b', '', String(x.title || ''))); a.appendChild(node('span', 'wis-k', x.tried.k)); if (x.tried.line) a.appendChild(node('p', '', x.tried.line)); acts.appendChild(a); });
    if (opt && opt.emu) { var b = document.createElement('button'); b.type = 'button'; b.className = 'emu-me-save'; b.textContent = 'Emu の知恵ライブラリも見る'; b.onclick = function () { emuOpen('wisdom', null); }; acts.appendChild(b); }
    open('cityStSheet', null);
  }
  var GAMES = [['ringo', '🍎 林檎の方程式'], ['gods', '🃏 日常の神々'], ['echo', '🎧 ECHO FIELD'], ['elevator', '🛗 エレベーターの学び（しくみ・訓練・クイズ）']];
  /* 2026-12-25 創業者「知恵カードは 43 ある。それも City にないとおかしい」: 今の Emu の知恵カードを全部と、City で「やってみた」を押した知恵を並べる */
  function wisdomCards() {
    var acts = $('stActs'), c = shared.cards; $('stNote').textContent = '知恵カード ' + shared.totals.cards + ' 枚' + (c.length > shared.totals.cards ? 'と、City でやってみて生まれた知恵 ' + (c.length - shared.totals.cards) + ' つ' : '') + 'が並んでいます。新しい順です。';
    c.forEach(function (x) {
      var a = node('article', 'wall-card'); a.appendChild(node('small', 'wis-kind', x.card ? '知恵カード' : 'City の知恵・' + x.k)); a.appendChild(node('b', 'wis-line', x.line || x.title));
      if (x.card) [['元の知識', x.knowledge || x.title], ['通した経験', x.experiment]].forEach(function (r) { if (r[1]) a.appendChild(node('p', 'wis-row', r[0] + '：' + r[1])); }); else if (x.line) a.appendChild(node('p', 'wis-row', '元の本：' + x.title));
      a.appendChild(node('p', 'wall-state', (x.mine ? 'あなた' : x.name ? x.name + ' さん' : 'SchoolPark の住民') + '　' + new Date(x.at).toLocaleDateString('ja-JP')));
      var bk0 = x.from && notes().filter(function (n) { return n.post === x.from; })[0]; if (bk0) { var o = node('button', 'wis-book', '元の本を開く'); o.type = 'button'; o.onclick = function () { readBook(bk0.id, null); }; a.appendChild(o); }
      acts.appendChild(a);
    });
    if (opt && opt.emu) { var b = node('button', 'emu-me-save', 'Emu の知恵ライブラリも見る'); b.type = 'button'; b.onclick = function () { emuOpen('wisdom', null); }; acts.insertBefore(b, acts.firstChild); }
    open('cityStSheet', null);
  }
  /* 依頼ボード: パスポートの画面と同じ窓（開け閉めは今までどおり Unity の open）で、住民の依頼の一覧を出す。閉じた直後は、City が動けるようになるのを待つ */
  function whenFree(f) { var n = 0, ok = 0; (function look() { var m = {}; try { m = JSON.parse(frame.contentDocument.documentElement.getAttribute('data-hub-hud')) || {}; } catch (e) { } var p = document.getElementById('city-panel'); ok = m.on === 1 && !m.who && (!p || p.hidden) ? ok + 1 : 0; if (ok >= 3) return f(); if (++n < 60) setTimeout(look, 150); })(); }
  function openBoard() { menu(false); help(false); whenFree(function () { want = { page: 1, act: '', who: 'BOARD' }; try { frame.contentWindow.hubHudOpen('passport'); } catch (e) { want = null; console.warn('HUD_BOARD_FAILED'); } }); }
  function station(id) {
    var k = (ST.find(function (r) { return r[0].test(id); }) || [])[1];
    if (k === 'reizo') { $('cityReizo').click(); return; }
    if (k === 'contact') { help(true); return; }
    if (k === 'board') { openBoard(); return; }   // 2026-12-30: 依頼ボードは City の中の窓で開く（今の Emu の画面には移らない）
    if (k === 'wisdom') { wisdomShelf(); if (opt && opt.books) { var v0 = shared && shared.v; pullShared().then(function () { if (shared && shared.v !== v0 && $('cityStSheet').classList.contains('open')) wisdomShelf(); }); } return; }
    if (k && k !== 'games' && opt && opt.emu) { emuOpen(k, null); return; }
    var acts = $('stActs'); acts.innerHTML = '';
    $('cityStSheetT').textContent = k === 'games' ? 'どれで遊ぶ？' : 'この場所';
    if (!k) $('stNote').textContent = 'ここは、まだ City からは開けません。公開のあとに、今の Emu とつなぐ予定です。';
    else if (!(opt && opt.emu)) $('stNote').textContent = 'この見本では、今の Emu の画面は開きません。確認用の City（3443）では、ここから開けます。';
    else {
      $('stNote').textContent = '遊べるかどうか（公式パス・回数）は、今の Emu と同じ決まりです。';
      GAMES.forEach(function (g) { var b = document.createElement('button'); b.type = 'button'; b.className = 'emu-me-save'; b.textContent = g[1]; b.onclick = function () { emuOpen(g[0], null); }; acts.appendChild(b); });
    }
    open('cityStSheet', null);
  }
  sheet('cityGoSheet', '', '<p class="emu-me-note" id="goNote"></p><a class="emu-me-save go-link" id="goLink" target="_blank" rel="noopener">Emu forS へ進む</a>');
  var THEMES = ['経験', '失敗', '本', '出会い'], TPL = { four: ['【何があった？】', '【何をした？】', '【どうなった？】', '【次の人へひとこと】'], three: ['【どうしたの？（事実）】', '【どうしたいの？（願望）】', '【どうしようか？（行動）】'] };   // 既存の Emu の知識投稿（knowledge.html）と同じ
  add('<div id="cityNote" class="emu-me-sheet city-note" role="dialog" aria-modal="true" aria-labelledby="noteTitle"><div class="note-book"><div class="note-cover" aria-hidden="true"><span>📓</span><b>ノート</b></div><form class="note-page" id="noteForm" novalidate><div class="emu-me-head"><b id="noteTitle">体験を、誰かの知識へ。</b><button type="button" class="emu-me-close" data-hud="close" aria-label="閉じる">✕</button></div>' +
    '<p class="emu-me-label" id="noteThemeL">テーマ</p><div class="note-themes" role="radiogroup" aria-labelledby="noteThemeL">' + THEMES.map(function (t, i) { return '<label><input type="radio" name="noteTheme" value="' + t + '"' + (i ? '' : ' checked') + '><span>' + t + '</span></label>'; }).join('') + '</div>' +
    '<label class="emu-me-label" for="noteHead">タイトル</label><input id="noteHead" maxlength="160" placeholder="何を知識として届けますか？" autocomplete="off"><label class="emu-me-label" for="noteBody">本文</label><textarea id="noteBody" maxlength="5000" rows="9" placeholder="状況、試したこと、分かったこと、注意点を書いてください"></textarea>' +
    '<div class="note-tpl" role="group" aria-label="書き方のテンプレート（押すと切り替わります）"><span>テンプレート</span><button type="button" data-tpl="four" aria-pressed="false">① 何があった→何をした→どうなった→次の人へ</button><button type="button" data-tpl="three" aria-pressed="false">② どうしたの？→どうしたいの？→どうしようか？</button></div>' +
    '<label class="emu-me-label" for="noteTags">タグ</label><input id="noteTags" maxlength="500" placeholder="習慣, 朝時間, 小さく始める" autocomplete="off"><label class="emu-me-file note-img">＋ 画像を追加<input type="file" id="noteFile" accept="image/*"></label><img id="notePic" class="note-pic" alt="選択した画像のプレビュー" hidden>' +
    '<p class="emu-me-note">確認用の画面です。まだ Emu には投稿されません。書いた知識は、この端末の City の本棚にだけ、本になって現れます（画像は残りません）。</p><button type="button" class="emu-me-clear" id="notePost" data-hud="post" hidden>Emu の投稿画面で書く</button><p class="emu-me-msg" id="noteMsg" role="status"></p><button type="submit" class="emu-me-save" id="noteSend">知識を届ける</button></form></div><div class="note-plane" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M2 30 62 4 44 58 28 40z" fill="#fffdf6"/><path d="M62 4 28 40 26 58 34 46z" fill="#e3d9c3"/><path d="M2 30 62 4 28 40z" fill="#f6efdf"/></svg></div><p class="note-done" role="status"></p></div>');
  /* ---- お問い合わせ（既存の Emu の「SchoolPark サポート」と同じ窓。項目の文言は index.html の FORMS の写し） ---- */
  var FORMS = { general: { label: '💬 一般的なご質問', fields: [ { id:'name', label:'お名前', type:'text', placeholder:'山田 太郎', required: true }, { id:'email', label:'メールアドレス', type:'email', placeholder:'hello@example.com', required: true }, { id:'message', label:'お問い合わせ内容', type:'textarea', placeholder:'ご質問・ご意見をご記入ください', required: true }, ] }, account: { label: '🔑 アカウント・ログイン', fields: [ { id:'email', label:'ご連絡先メールアドレス', type:'email', placeholder:'hello@example.com', required: true }, { id:'login_method', label:'ふだんの入り方', type:'select', options:['','LINE','Google','メールアドレス','ウォレット（MetaMask など）','まだ入れていない'] }, { id:'message', label:'お困りの内容', type:'textarea', placeholder:'例）メールのリンクを開いてもログインできない', required: true }, ] }, bug: { label: '🐛 不具合の報告', fields: [ { id:'email', label:'ご連絡先メールアドレス', type:'email', placeholder:'hello@example.com', required: true }, { id:'place', label:'どの画面で起きましたか', type:'select', options:['','Emu（知識・議論など）','Knowledge Text（学習教材・旧Room1）', 'SchoolPark（クエスト・ギルド・知恵ライブラリなど）', 'SchoolPark パスポート','お支払い', 'ログイン・入場画面','その他・わからない'] }, { id:'device', label:'ご利用の端末とブラウザ', type:'text', placeholder:'例）iPhone / Safari、Android / Chrome、Windows / Edge', required: false }, { id:'message', label:'起きたこと', type:'textarea', placeholder:'何をしたときに、どうなったかを書いてください。うまく書けなくても構いません', required: true }, ] }, membership: { label: '💳 お支払い・返金', fields: [ { id:'name', label:'お名前', type:'text', placeholder:'山田 太郎', required: true }, { id:'email', label:'ご登録のメールアドレス', type:'email', placeholder:'hello@example.com', required: true }, { id:'topic', label:'ご用件', type:'select', options:['','お支払いができない・確認したい','解約したい','返金について','その他'] }, { id:'message', label:'ご相談内容', type:'textarea', placeholder:'ご記入ください', required: true }, ] }, event: { label: '🎪 イベント申込', fields: [ { id:'name', label:'お名前', type:'text', placeholder:'山田 太郎', required: true }, { id:'email', label:'メールアドレス', type:'email', placeholder:'hello@example.com', required: true }, { id:'child_age', label:'お子様の年齢', type:'select', options:['','未就学児','小学生（低学年）','小学生（高学年）','中学生','高校生','子どもなし（大人のみ）'] }, { id:'participants', label:'参加人数', type:'select', options:['','1名','2名（親子）','3〜5名','6名以上（団体）'] }, { id:'message', label:'ご要望・ご質問', type:'textarea', placeholder:'希望日程・配慮事項など', required: false }, ] }, media: { label: '📰 取材・メディア', fields: [ { id:'company', label:'会社名・媒体名', type:'text', placeholder:'〇〇新聞社', required: true }, { id:'name', label:'担当者名', type:'text', placeholder:'山田 太郎', required: true }, { id:'email', label:'メールアドレス', type:'email', placeholder:'press@example.com', required: true }, { id:'message', label:'取材・掲載内容', type:'textarea', placeholder:'取材の趣旨・掲載媒体・希望日程など', required: true }, ] }, nft: { label: '🎟️ 公式パス・NFT', fields: [ { id:'email', label:'ご連絡先メールアドレス', type:'email', placeholder:'hello@example.com', required: true }, { id:'topic', label:'ご用件', type:'select', options:['','公式パスを持っているのに区分が変わらない','購入したい・入手方法を知りたい','受け取れない・表示されない','その他'] }, { id:'message', label:'ご質問内容', type:'textarea', placeholder:'お手元の状況を書いてください', required: true }, ] }, investor: { label: '💰 投資家・提携', fields: [ { id:'company', label:'会社名・ファンド名', type:'text', placeholder:'〇〇 Ventures', required: true }, { id:'name', label:'お名前・役職', type:'text', placeholder:'山田 太郎（Partner）', required: true }, { id:'email', label:'メールアドレス', type:'email', placeholder:'invest@example.com', required: true }, { id:'scale', label:'投資規模・関心領域', type:'select', options:['','〜100万円（グラント）','100〜500万円（シード）','500万〜1000万円','1000万円以上','業務提携のみ'] }, { id:'message', label:'メッセージ', type:'textarea', placeholder:'ご関心の背景をお聞かせください', required: true }, ] } };
  add('<div id="emu-contact-panel" role="dialog" aria-label="SchoolPark サポート"><div class="w-header"><div class="w-header-top"><div class="w-logo"><div class="w-logo-dot"></div><div class="w-logo-text">SchoolPark サポート</div></div><button type="button" class="w-close" data-c="close" aria-label="閉じる">✕</button></div><div class="w-progress" id="w-progress"><div class="w-prog-dot"></div><div class="w-prog-dot"></div><div class="w-prog-dot"></div></div></div>' +
    '<div class="w-tab-bar"><button type="button" class="w-tab" data-c="tab0">📬 お問い合わせ</button><button type="button" class="w-tab" data-c="tab1">📖 チュートリアル</button></div><div class="w-body" id="w-body"></div><div class="w-tutorial-body" id="w-tutorial-body"><p>今の画面を見ながら、使い方を確認できます。投稿・参加・購入をしなくても案内は完了できます。</p><button type="button" class="w-cat-btn" data-c="guide">📖 この画面のガイド</button><button type="button" class="w-cat-btn" data-c="tutor">🧭 City のチュートリアル</button></div>' +
    '<div class="w-footer" id="w-footer"><button type="button" class="w-btn-back" data-c="back">← 戻る</button><button type="button" class="w-btn-next" id="w-next" data-c="next"></button></div></div>');

  /* ---- 自分の画像（無ければ名前、名前も無ければ 👤） ---- */
  function safe(v) { return typeof v === 'string' && v.length <= 300000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/]+=*$/.test(v) ? v : ''; }
  function paint() {
    var b = $('cityProfile'), img = me.avatar && me.avatar !== broken && me.mode !== 'name' ? me.avatar : ''; b.textContent = '';
    if (img) { var i = document.createElement('img'); i.className = 'emu-head-avatar'; i.alt = ''; i.onerror = function () { broken = img; paint(); }; i.src = img; b.appendChild(i); } else b.textContent = me.name || '👤';
    b.classList.toggle('emu-head-has-avatar', !!img); b.classList.toggle('is-name', !img && !!me.name); b.title = me.name ? 'プロフィール：' + me.name : 'プロフィール'; $('cityName').textContent = me.name || 'プロフィール';
  }
  function photo(v) { var b = $('emuMeAvatar'); b.style.backgroundImage = v ? 'url(' + v + ')' : ''; b.textContent = v ? '' : '👤'; }
  function shrink(file) {   // 正方形に切り出して 256px の JPEG にする（既存と同じ）
    return new Promise(function (ok, ng) {
      var r = new FileReader(); r.onerror = function () { ng(Error('READ_FAILED')); };
      r.onload = function () {
        var im = new Image(); im.onerror = function () { ng(Error('DECODE_FAILED')); };
        im.onload = function () { var s = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = MAX; c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, MAX, MAX); ok(c.toDataURL('image/jpeg', .82)); };
        im.src = r.result;
      }; r.readAsDataURL(file);
    });
  }
  function msg(id, t, k) { $(id).textContent = t; $(id).className = 'emu-me-msg' + (k ? ' ' + k : ''); }
  function menu(on) { sky(false); modes(false); if (on) { help(false); $('spReizoPanel').classList.remove('open'); placeMenu(); }   /* 聞く窓がメニューに重ならないように */ $('cityMenu').classList.toggle('open', on); $('cityProfile').setAttribute('aria-expanded', String(on)); }
  function placeMenu() { var b = $('cityProfile'), m = $('cityMenu'); m.style.left = Math.max(8, Math.min(b.offsetLeft, h.clientWidth - 218)) + 'px'; m.style.top = b.offsetTop + b.offsetHeight + 8 + 'px'; }
  function shut(back) { document.querySelectorAll('.emu-me-sheet.open').forEach(function (s) { s.classList.remove('open', 'is-fly'); }); if (back) { if (opener && opener.isConnected && opener.offsetParent) opener.focus(); else try { frame.contentWindow.focus(); } catch (e) { } } }
  var opener = null; function open(id, from) { shut(false); opener = from || opener; $(id).classList.add('open'); var f = $(id).querySelector('[data-hud=close]'); if (f) f.focus(); }
  function heads(has, pic) { $('emuSettingsNoAvatar').hidden = has; document.getElementsByName('emuHeadMode').forEach(function (r) { r.checked = r.value === (has && pic ? 'avatar' : 'name'); r.disabled = !has; }); }
  /* パスポート・ウォレット・Pay は、Unity を通して開く（City の操作が止まり、閉じると元の場所へ戻る） */
  var VIEW = { passport: ['passport', 1, ''], wallet: ['wallet', 4, ''], pay: ['pay', 5, ''], library: ['passport', 3, 'library'] }, want = null;
  function go(k) { want = { page: VIEW[k][1], act: VIEW[k][2] }; try { frame.contentWindow.hubHudOpen(VIEW[k][0]); } catch (e) { want = null; console.warn('HUD_OPEN_FAILED'); } }
  var meDone = null;
  async function editMe(field, done) {   // パスポートの写真・名前を押したとき（既存の openPassportIdentityEditor と同じ）
    if (!opt) return false; if (!frame) { var v = await opt.load(); me = { name: String(v.name || '').slice(0, 30), avatar: safe(v.avatar), mode: v.mode === 'name' || v.mode === 'avatar' ? v.mode : '' }; }
    meDone = done || null; opener = null; edit = null; msg('emuMeMsg', ''); $('emuMeName').value = me.name; photo(me.avatar); $('emuMeNote').textContent = opt.note; $('emuMeSheet').classList.add('open'); (field === 'name' ? $('emuMeName') : $('emuMeFile')).focus(); return true;
  }
  async function keep(next) { await opt.save(next); me = next; broken = ''; paint(); }
  $('cityProfile').onclick = function () { menu(!$('cityMenu').classList.contains('open')); };
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('#cityMenu,#cityProfile,#cityWeather,#cityWeatherPanel,#spReizoMode,#spReizoModes')) menu(false); });
  addEventListener('blur', function () { if (document.activeElement === frame) menu(false); });   // City を押したら閉じる
  document.addEventListener('click', function (e) {
    var u = e.target.closest('[data-ui]'); if (u) { shut(false); try { frame.contentWindow.hubHudSet('ui', u.dataset.ui); frame.contentWindow.focus(); } catch (x) { console.warn('HUD_UI_FAILED'); } return; }
    var b = e.target.closest('[data-hud]'); if (b) { menu(false); var k = b.dataset.hud; if (k !== 'close' && k !== 'copyid') shut(false); if (k === 'set') openSet(); else if (k === 'note') { if (!(opt && opt.emuPost && emuOpen('post', $('cityBag')))) openNote(); }   /* Emu で保存できる所（3443）だけ、Emu の投稿の窓。見本は City のノート */ else if (k === 'ring') openRing(); else if (k === 'mine') openWall(true); else if (VIEW[k]) go(k); else if (k === 'legal') { open('cityLegal', $('cityProfile')); legal(b.dataset.doc); } else if (k === 'contact') help(true); else if (EMU[k]) toEmu(k); else if (k === 'logout') opt.logout(); else if (k === 'copyid') copyId(b); else if (k === 'adventure') { if (!emuOpen('adventure', null)) ui('tutor'); } else if (k === 'cache') clearCache(); else if (k === 'full') full(); else shut(true); }
    else if (e.target.classList.contains('emu-me-sheet') && e.target.id !== 'cityNote') shut(true);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return; if (document.querySelector('.emu-me-sheet.open')) { e.stopPropagation(); shut(true); } else if (!$('spReizoModes').hidden) modes(false); else if ($('spReizoPanel').classList.contains('open')) chat(false); else if ($('emu-contact-panel').classList.contains('open')) help(false); else menu(false);
  });
  function ui(v) { try { frame.contentWindow.hubHudSet('ui', v); if (v !== 'bag') frame.contentWindow.focus(); } catch (e) { console.warn('HUD_UI_FAILED'); } }
  /* 既存の Emu の中にあるもの。Emu の最初の画面を開くと先に伝える（2026-12-31 創業者指示: サブスクリプションは City から外した） */
  var HOME = 'https://emu-for-schoolpark.vercel.app/', EMU = { calendar: ['カレンダー', '', 0], mission: ['ミッション', '', 0], cheer: ['応援する', '', 0], invite: ['招待リンク', '', 0], orders: ['交換履歴とチケット', '', 0], guarantee: ['「語り合える一人」保証', '', 0], post: ['知識の投稿', '', 0], effort: ['探究・活動の記録', '', 0] };
  function toEmu(k) { if (({ calendar: 1, mission: 1, cheer: 1, post: 1, effort: 1 })[k] && emuOpen(k, $('cityProfile'))) return; var x = EMU[k]; $('cityGoSheetT').textContent = x[0]; $('goNote').textContent = x[2] || '「' + x[0] + '」は、Emu forS の中にあります。City からは、まだ直接開けません。新しいタブで Emu の最初の画面を開きます。'; $('goLink').href = HOME + x[1]; open('cityGoSheet', k === 'invite' ? null : $('cityProfile')); }
  $('goLink').onclick = function () { shut(false); };
  var spid = ''; function copyId(b) { if (!spid) return; navigator.clipboard.writeText(spid).then(function () { b.textContent = 'コピーしました'; }, function () { b.textContent = 'コピーできませんでした'; }); setTimeout(function () { b.textContent = '📋 番号をコピー'; }, 1800); }
  function full() { var d = document; if (window.SPCityTurn) SPCityTurn.full(); else if (d.fullscreenElement) d.exitFullscreen(); else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(function () { }); try { frame.contentWindow.focus(); } catch (e) { } }
  function clearCache() { if (!confirm('この端末に残した City の設定と、冷蔵庫くんが案内した場所の記録を消します。よろしいですか？')) return openSet(); try { localStorage.removeItem(LOOK); localStorage.removeItem(RING); localStorage.removeItem('sp_city_reizo_visit_v1'); } catch (e) { } look = {}; sent = {}; live = null; asked = 0; push(); ask4(); openSet(); msg('emuSettingsMsg', '消しました。', 'ok'); }

  /* ---- カバンを開く ---- */
  $('cityBag').onclick = function () { menu(false); help(false); $('spReizoPanel').classList.remove('open'); open('cityBagSheet', this); ui('bag'); };
  /* 指輪（Heartoo）: 一覧から、自分がすぐに使いたい場所を最大 4 つ記憶する。押すと、そこへ移動する */
  var RING = 'sp_city_heartoo', slot = -1, OFFMENU = /^(Sol|eS)( 前庭（| トイレ（|｜(水辺の広場・噴水|大階段（座れる階段）|水の庭・橋|ページシェル・ガラスホール|SchoolPark棟|段々棟|水辺の段々テラス|西の池)$)/;   // 2026-12-25 創業者指示: 行き先の一覧から外す 12 か所（HubNames.InMenu と同じ。3D と案内は残す）
  function ringOf() { try { var v = JSON.parse(localStorage.getItem(RING)); return Array.isArray(v) ? v.slice(0, 4).map(function (x) { return typeof x === 'string' ? x : ''; }) : []; } catch (e) { return []; } }
  function places() { try { var v = JSON.parse(frame.contentDocument.documentElement.getAttribute('data-hub-places')); return Array.isArray(v) ? v.map(String) : []; } catch (e) { return []; } }
  function openRing() { slot = -1; drawRing(); open('cityRingSheet', $('cityBag')); }
  function node(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; if (tag === 'button') n.type = 'button'; return n; }
  function drawRing() {
    var r = ringOf(), P = places(), S = $('ringSlots'), L = $('ringList'); S.textContent = L.textContent = ''; $('ringNote').textContent = slot < 0 ? '記憶した場所を押すと、すぐに移動します。場所は4つまで記憶できます。' : (slot + 1) + 'つ目に記憶する場所を選んでください。'; S.hidden = slot >= 0; L.hidden = slot < 0;
    if (slot < 0) for (var i = 0; i < 4; i++) (function (i) {
      var d = node('div', 'ring-slot'), on = r[i] && P.indexOf(r[i]) >= 0, b = node('button', 'ring-go' + (on ? '' : ' is-empty'), on ? r[i] : '＋ 場所を記憶する'); if (on) b.setAttribute('aria-label', r[i] + 'へ移動する');
      b.onclick = function () { if (!on) { slot = i; drawRing(); L.querySelector('button').focus(); return; } shut(false); try { frame.contentWindow.hubHudSet('go', String(P.indexOf(r[i]))); frame.contentWindow.focus(); } catch (e) { console.warn('HUD_GO_FAILED'); } }; d.appendChild(b);
      if (on) { var c = node('button', 'ring-edit', '変える'); c.setAttribute('aria-label', r[i] + 'を別の場所に変える'); c.onclick = function () { slot = i; drawRing(); L.querySelector('button').focus(); }; d.appendChild(c); } S.appendChild(d);
    })(i);
    else {
      var back = node('button', 'ring-back', '← 戻る'); back.onclick = function () { slot = -1; drawRing(); S.querySelector('button').focus(); }; L.appendChild(back);
      [['Sol', /^Sol/], ['eS', /^eS/], ['そのほか', /^(?!Sol|eS)/]].forEach(function (g) { var list = P.filter(function (p, i) { return p && !OFFMENU.test(p) && g[1].test(p) && P.indexOf(p) === i; }); if (!list.length) return; L.appendChild(node('p', 'emu-me-label', g[0])); var box = node('div', 'ring-grid'); L.appendChild(box);
        list.forEach(function (p) { var b = node('button', '', p.replace(/^(Sol|eS)｜/, '')), used = r.indexOf(p) >= 0 && r.indexOf(p) !== slot; b.disabled = used; b.setAttribute('aria-pressed', String(r[slot] === p)); if (used) b.title = 'もう記憶しています'; b.onclick = function () { r = ringOf(); while (r.length < 4) r.push(''); r[slot] = p; try { localStorage.setItem(RING, JSON.stringify(r)); } catch (e) { } slot = -1; drawRing(); S.querySelector('button').focus(); }; box.appendChild(b); }); });
      if (r[slot]) { var del = node('button', 'emu-me-clear', 'この記憶を消す'); del.onclick = function () { r[slot] = ''; try { localStorage.setItem(RING, JSON.stringify(r)); } catch (e) { } slot = -1; drawRing(); S.querySelector('button').focus(); }; L.appendChild(del); }
      if (!P.length) L.appendChild(node('p', 'emu-me-note', 'いまは場所の一覧を取得できません。'));
    }
  }
  /* ノート: 開く → 知識を書く → 紙飛行機になって飛ぶ。まだ投稿はしない（この端末に残すだけ） */
  var NOTES = 'sp_city_notes', calm = function () { return matchMedia('(prefers-reduced-motion: reduce)').matches; };
  /* 2026-12-25 創業者「本と知恵を本番に共有して良い」: サーバーにつながる City では、本 = Emu に届けられた公開の知識、知恵と水やりもサーバーの記録（みんなで共有）。
     見本の画面では、これまでどおりこの端末だけ。番号（slot・seed）はサーバーが決めるので、だれが見ても同じ棚にある */
  var shared = null, sharedAt = 0;
  function takeShared(v) { if (!v || !Array.isArray(v.books)) return false; shared = v; sharedAt = Date.now(); shared.list = v.books.map(function (b) { return { id: b.slot, seed: b.seed, post: b.id, at: new Date(b.at).toISOString(), theme: String(b.tags || '').split(',')[0].trim(), title: b.title, body: b.body, tags: b.tags, name: b.name, mine: b.mine, tries: b.tries, days: b.days || {}, tried: b.tried, emu: 1 }; }).reverse(); shelve(); return true; }
  var sharedBad = false;   // 本の一覧を読めなかった
  function pullShared() { if (!(opt && opt.books)) return Promise.resolve(false); sharedBad = false; return Promise.resolve().then(function () { return opt.books(shared ? shared.v : ''); }).then(function (v) { if (v && v.same) { sharedAt = Date.now(); return true; } return takeShared(v); }).catch(function () { sharedBad = true; return false; }); }
  function notes() { if (shared) return shared.list; if (opt && opt.books) return []; try { var v = JSON.parse(localStorage.getItem(NOTES)); return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; } catch (e) { return []; } }
  function keepNotes(v) { try { localStorage.setItem(NOTES, JSON.stringify(v)); return true; } catch (e) { return false; } }
  (function () { var v = notes(), n = 0, ch = false; v.forEach(function (x) { if (x.id >= 1) n = Math.max(n, x.id); }); v.forEach(function (x) { if (!(x.id >= 1)) { x.id = ++n; x.seed = Math.floor(Math.random() * 1000); ch = true; } }); if (ch) keepNotes(v); })();   // 前に書いたノートも本にする
  /* 知識の本: 紙飛行機で飛んだあと、どこかの本棚に本として現れる。Unity に渡すのは、番号と場所を決める数だけ（題名・本文は渡さない）。
     2026-12-22 創業者「知恵は既存 Emu と同じ（自分や誰かの本を City の中や現実で経験・試す → 知恵）」「心理的・行動的ハードルを下げて」:
     本を開いて「やってみた」の気持ちを 1 つ押すだけで知恵になる（ひとことは書かなくてよい。クエストを受ける・3 つの報告は要らない）。自分の本でもよい。
     1 冊につき知恵 1 つ（押し直すと気持ちが変わるだけ）。水やり: 知恵 1 つで 1 回。水をやっても知恵は減らない（創業者了承）。
     いまはこの端末だけに残す（本と同じ）。本番の知恵カードに入れるのは、既存 Emu の決まりを変えることになるので許可をもらってから */
  var TREE = 'sp_city_tree';
  function gave() { if (shared) return shared.gave; if (opt && opt.books) return 0; var n = 0; try { n = parseInt(localStorage.getItem(TREE), 10) || 0; } catch (e) { } return Math.max(0, Math.min(999, n)); }
  function wise(x) { return x && x.tried && x.tried.k ? 1 : 0; }
  function cards() { return notes().filter(wise); }
  function wisdoms() { return shared ? shared.wisdom : cards().length; }
  function have() { return Math.max(0, wisdoms() - gave()); }
  var put = {};   // この City に置いた本
  function shelve() { if (!frame || h.hidden) return; notes().slice(-999).forEach(function (x) { if (!x.id || put[x.id]) return; try { frame.contentWindow.hubHudSet('book', x.id + '.' + x.seed); put[x.id] = 1; } catch (e) { } }); var t = String(shared ? shared.tree : gave()); if (put.tree !== t) try { frame.contentWindow.hubHudSet('tree', t); put.tree = t; } catch (e) { } wall3d(); }
  function readBook(id, from) {
    var x = notes().filter(function (n) { return n.id === id; })[0]; if (!x) return; var b = $('cityBook'); $('bookCover').textContent = $('bookTitle').textContent = String(x.title || ''); $('bookTheme').textContent = String(x.theme || ''); $('bookTags').textContent = String(x.tags || '').split(/[,、]/).map(function (t) { return t.trim(); }).filter(Boolean).map(function (t) { return '#' + t; }).join(' ');
    var d = $('bookBody'); d.textContent = ''; String(x.body || '').split(/\n{2,}/).forEach(function (t) { var l = t.split('\n'), hd = TPL.four.concat(TPL.three).indexOf(l[0]) >= 0; if (hd) d.appendChild(node('h3', '', l.shift())); if (l.join('').trim()) d.appendChild(node('p', '', l.join('\n'))); });
    $('bookNote').textContent = x.post ? (x.mine ? 'あなたが届けた知識です。' : (x.name ? x.name + ' さん' : 'SchoolPark の住民') + 'が届けた知識です。') + (x.tries ? 'やってみた人 ' + x.tries + ' 人' : '') : x.emu ? 'Emu に届けた知識です。' : 'あなたが書いた本です。'; reading = id; drawTry(x); b.classList.remove('is-open'); open('cityBook', from || null); b.querySelector('.note-page').scrollTop = 0; void b.offsetWidth; b.classList.add('is-open'); SE.play('page'); setTimeout(function () { if (b.classList.contains('is-open')) SE.play('leaf'); }, 900);
  }
  var reading = 0;
  function drawTry(x) { var k = x.tried && x.tried.k; document.querySelectorAll('[data-try]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.try === k)); }); $('tryLine').value = k ? String(x.tried.line || '') : ''; msg('tryMsg', k ? '知恵になっています（' + k + '）。押し直すと変えられます。' : ''); }
  document.querySelectorAll('[data-try]').forEach(function (b) { b.onclick = function () {
    var a = notes(), first = false, x = a.filter(function (n) { return n.id === reading; })[0]; if (!x) return; first = !wise(x);
    if (x.post) { var all = document.querySelectorAll('[data-try]'), feel = b.dataset.try, lock = function (on) { all.forEach(function (t) { t.disabled = on; }); }; lock(true); msg('tryMsg', '残しています…');
      Promise.resolve().then(function () { return opt.tryBook({ id: x.post, k: feel, line: $('tryLine').value.trim().slice(0, 80) }); }).then(function (v) { lock(false); takeShared(v); var y = notes().filter(function (n) { return n.post === x.post; })[0]; if (!y || reading !== x.id) return; drawTry(y); msg('tryMsg', v.first ? '知恵になりました！ eS の知恵の木に、水をやれます（水をやれる回数 ' + have() + '）。' : '「' + feel + '」に変えました。', 'ok'); if (v.first) SE.play('leaf'); }, function (e) { lock(false); msg('tryMsg', e && e.code === 'no_book' ? 'この知識は、Emu で消されたか非公開になりました。' : 'いまは残せませんでした。少し待ってから、もう一度押してください。', 'err'); });
      return; }
    x.tried = { k: b.dataset.try, line: $('tryLine').value.trim().slice(0, 80), at: new Date().toISOString() }; if (!keepNotes(a)) return msg('tryMsg', 'この端末に残せませんでした。', 'err');
    drawTry(x); msg('tryMsg', first ? '知恵になりました！ eS の知恵の木に、水をやれます（水をやれる回数 ' + have() + '）。' : '「' + x.tried.k + '」に変えました。', 'ok'); if (first) SE.play('leaf');
  }; });
  var mineOnly = false;
  function openWall(mine) { mineOnly = mine; if (opt && opt.books) pullShared().then(function () { if ($('cityWallSheet').classList.contains('open') && mineOnly === mine) drawWall(); }); drawWall(); open('cityWallSheet', mine ? $('cityProfile') : null); }
  /* 2026-12-22 創業者「価値の波及ウォールは、本をまとめて読むのと、証券会社みたいな価値のグラフ」:
     知識の価値 = 本 1 冊で 1、だれかが「やってみた」で +3（仮の決め方）。いまはこの端末の本だけ。30 日の線グラフと前日比 */
  function worth(x, t) { if (x.post) { var d0 = new Date(t + 9 * 36e5).toISOString().slice(0, 10), late = 0; Object.keys(x.days).forEach(function (k) { if (k > d0) late += x.days[k]; }); return (Date.parse(x.at) <= t ? 1 : 0) + 3 * Math.max(0, x.tries - late); } var v = 0; if (Date.parse(x.at || 0) <= t) v += 1; if (x.tried && Date.parse(x.tried.at || 0) <= t) v += 3; return v; }
  function points(v) {
    var day = 864e5, end = Date.now(), N = 30, pts = [], i; for (i = N; i >= 0; i--) { var t = end - i * day; pts.push(v.reduce(function (n, x) { return n + worth(x, t); }, 0) + (shared ? 3 * shared.cards.filter(function (c) { return c.card && c.at <= t; }).length : 0)); }
    return pts;
  }
  var wallSent = '';
  function wall3d() {   // 2026-12-27 創業者「画面でも見れるようにして」: eS 1F の大きな画面にも同じ数を映す（題名・名前は渡さない）
    if (!frame || h.hidden || opt && opt.books && !shared) return; var v = notes(), cap = function (n) { return Math.max(0, Math.min(99999, Math.round(n))); }, m = points(v).map(function (n, i) { return i + '.' + cap(n); });
    m.push('b.' + cap(v.length), 't.' + cap(v.reduce(function (n, x) { return n + (x.post ? x.tries : x.tried ? 1 : 0); }, 0)), 'show'); var key = m.join(); if (key === wallSent) return;
    try { m.forEach(function (x) { frame.contentWindow.hubHudSet('wall', x); }); wallSent = key; } catch (e) { }
  }
  function drawChart(v) {
    var pts = points(v), N = 30;
    var last = pts[N], prev = pts[N - 1], d = last - prev, max = Math.max(4, Math.max.apply(null, pts)), W = 320, Hh = 120;
    var xy = pts.map(function (p, k) { return [(k / N * W).toFixed(1), (Hh - 8 - p / max * (Hh - 20)).toFixed(1)]; }), line = xy.map(function (q) { return q.join(','); }).join(' ');
    var w = node('div', 'wall-chart'), up = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
    w.innerHTML = '<div class="wc-head"><small>SchoolPark 知識の価値</small><b>' + last + '</b><span class="wc-' + up + '">' + (d > 0 ? '▲ +' + d : d < 0 ? '▼ ' + d : '± 0') + '（前日比）</span></div>'
      + '<svg viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="この30日の知識の価値の動き。いま ' + last + '"><defs><linearGradient id="wcG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6f5c" stop-opacity=".35"/><stop offset="1" stop-color="#1f6f5c" stop-opacity="0"/></linearGradient></defs>'
      + [0, .5, 1].map(function (g) { var y = (Hh - 8 - g * (Hh - 20)).toFixed(1); return '<line x1="0" x2="' + W + '" y1="' + y + '" y2="' + y + '" class="wc-grid"/>'; }).join('')
      + '<polygon points="0,' + (Hh - 8) + ' ' + line + ' ' + W + ',' + (Hh - 8) + '" fill="url(#wcG)"/><polyline points="' + line + '" class="wc-line"/><circle cx="' + xy[N][0] + '" cy="' + xy[N][1] + '" r="3.5" class="wc-dot"/></svg>'
      + '<p class="wc-foot">30日前 〜 きょう　本 1冊で 1、「やってみた」で +3。' + (shared ? '全部の本と知恵カードの合計' : 'いまはこの端末の本だけ') + '</p>';
    return w;
  }
  function drawWall() {
    var v = notes().slice().reverse(), L = $('wallList'); if (shared && mineOnly) v = v.filter(function (x) { return x.mine; }); L.textContent = ''; $('cityWallSheetT').textContent = mineOnly ? '自分が書いた知識' : '価値の波及ウォール'; $('wallNote').textContent = mineOnly ? (v.length ? v.length + '冊を書きました。知恵は' + wisdoms() + 'つです。本を開いて「やってみた」を押すと知恵になります。' : 'まだ書いていません。カバンのノートから書けます。') : v.length ? shared ? 'Emu forS に届いた知識 ' + v.length + ' 冊が、全部ここと City の本棚に並んでいます。' : '本棚に届いた知識を、ここでまとめて読めます。いまは、この端末で書いた本だけが並びます。' : 'まだ本はありません。ノートに知識を書くと、ここにも並びます。';
    if (opt && opt.books && !shared) {   // みんなの本をまだ読めていない: 「本がない」とは言わない
      $('wallNote').textContent = sharedBad ? 'いまは本を読み込めませんでした。本はなくなっていません。' : '本を読み込んでいます…';
      if (sharedBad) { var again = node('button', 'wall-open', 'もう一度読み込む'); again.type = 'button'; again.onclick = function () { openWall(mineOnly); }; L.appendChild(again); }
      if (!v.length) return;
    }
    if (!mineOnly && v.length) L.appendChild(drawChart(v));
    if (shared && v.length > 12) { var f = node('input', 'wall-find'); f.type = 'search'; f.placeholder = '本をさがす（題名・本文・タグ・名前）'; f.setAttribute('aria-label', '本をさがす'); f.oninput = function () { var q = f.value.trim().toLowerCase(); L.querySelectorAll('.wall-card').forEach(function (c, i) { var x = v[i]; c.hidden = !!q && [x.title, x.body, x.tags, x.name].join(' ').toLowerCase().indexOf(q) < 0; }); }; L.appendChild(f); }
    v.forEach(function (x) {
      var c = node('article', 'wall-card'), o = node('button', 'wall-open'); o.appendChild(node('small', '', String(x.theme || ''))); o.appendChild(node('b', '', String(x.title || ''))); o.onclick = function () { readBook(x.id, mineOnly ? $('cityProfile') : null); }; c.appendChild(o);
      c.appendChild(node('p', 'wall-state', (wise(x) ? 'やってみた：' + x.tried.k + (x.tried.line ? '「' + x.tried.line + '」' : '') + '　知恵 1' : 'まだ、やってみていません') + (x.post && x.tries ? '　やってみた人 ' + x.tries : '')));
      L.appendChild(c);
    });
  }
  function drawTree() { $('treeHave').textContent = have(); $('treeGave').textContent = gave(); $('treeOne').disabled = $('treeAll').disabled = !have(); msg('treeMsg', have() ? '' : wisdoms() ? 'いまの知恵の分は、全部水をやりました。' : 'まだ知恵がありません。本を開いて「やってみた」を押すと知恵になります。');
    var L = $('treeMine'); L.textContent = ''; var c = cards().slice(-5).reverse(); if (c.length) { L.appendChild(node('small', '', 'あなたの知恵（' + wisdoms() + '）')); c.forEach(function (x) { L.appendChild(node('p', '', '「' + String(x.title || '') + '」 ' + x.tried.k + (x.tried.line ? '：' + x.tried.line : ''))); }); } }
  function give(n) { n = Math.min(n, have()); if (!n) return;
    if (shared) { $('treeOne').disabled = $('treeAll').disabled = true; Promise.resolve().then(function () { return opt.water(n); }).then(function (v) { takeShared(v); drawTree(); msg('treeMsg', '知恵' + v.watered + 'つ分の水をやりました。みんなの木が大きくなります。', 'ok'); SE.play('water'); setTimeout(function () { if ($('cityTreeSheet').classList.contains('open')) shut(true); }, 1500); }, function () { drawTree(); msg('treeMsg', 'いまは水をやれませんでした。少し待ってから、もう一度お試しください。', 'err'); }); return; } try { localStorage.setItem(TREE, String(gave() + n)); } catch (e) { return msg('treeMsg', 'この端末に残せませんでした。', 'err'); } drawTree(); msg('treeMsg', '知恵' + n + 'つ分の水をやりました。木が大きくなります。', 'ok'); SE.play('water'); shelve(); setTimeout(function () { if ($('cityTreeSheet').classList.contains('open')) shut(true); }, 1500); }   // 閉じて、育つところを見せる
  $('treeOne').onclick = function () { give(1); }; $('treeAll').onclick = function () { give(999); };
  function tell(v) { var m = /^(wall|tree|stage|st-[A-Z0-9-]{2,16}|\d{1,3})\.\d+$/.exec(v || ''); if (!m) return; menu(false); help(false); $('spReizoPanel').classList.remove('open'); if (m[1].indexOf('st-') === 0) station(m[1].slice(3)); else if (m[1] === 'stage') { if (window.SPCityStage) window.SPCityStage.open(); } else if (m[1] === 'wall') openWall(false); else if (m[1] === 'tree') { drawTree(); open('cityTreeSheet', null); if (opt && opt.books) pullShared().then(function () { if ($('cityTreeSheet').classList.contains('open')) drawTree(); }); } else readBook(+m[1], null); }   // City で本を手に取った・ウォールや木を開いた
  function openNote() { var n = $('cityNote'); n.classList.remove('is-fly', 'is-done', 'is-open'); msg('noteMsg', ''); $('notePost').hidden = !(opt && opt.emu); $('noteSend').disabled = false; open('cityNote', $('cityBag')); n.querySelector('.note-page').scrollTop = 0; void n.offsetWidth; n.classList.add('is-open'); SE.play('page'); }
  function tplOf(v) { var k = Object.keys(TPL).filter(function (n) { return TPL[n].some(function (h) { return v.indexOf(h) >= 0; }); }); return k.length === 1 ? k[0] : ''; }
  function markTpl() { var k = tplOf($('noteBody').value); document.querySelectorAll('[data-tpl]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tpl === k)); }); }
  document.querySelectorAll('[data-tpl]').forEach(function (b) { b.onclick = function () {   // 書いた中身は消さず、新しい見出しの下へ順に移す（既存と同じ）
    var t = $('noteBody'), heads = TPL[b.dataset.tpl]; if (tplOf(t.value) !== b.dataset.tpl) { var parts = [], rest = t.value, all = TPL.four.concat(TPL.three); all.forEach(function (h) { rest = rest.split(h).join('\u0000'); }); parts = rest.split('\u0000').map(function (x) { return x.trim(); }).filter(Boolean); t.value = heads.map(function (h, i) { return h + '\n' + (i < heads.length - 1 ? parts[i] || '' : parts.slice(i).join('\n')); }).join('\n\n'); }
    markTpl(); var pos = t.value.indexOf('\n') + 1; t.focus(); t.setSelectionRange(pos, pos);
  }; });
  $('noteBody').oninput = markTpl; $('noteFile').onchange = function () { var f = this.files && this.files[0], p = $('notePic'); if (!f) return; var r = new FileReader(); r.onload = function () { p.src = r.result; p.hidden = false; }; r.readAsDataURL(f); };
  $('noteForm').onsubmit = function (e) {
    e.preventDefault(); var t = $('noteHead').value.trim(), b = $('noteBody').value.trim(), bare = b; TPL.four.concat(TPL.three).forEach(function (h) { bare = bare.split(h).join(''); });
    if (!t) { msg('noteMsg', 'タイトルを書いてください。', 'err'); return $('noteHead').focus(); } if (!bare.trim()) { msg('noteMsg', b ? '型の中に、あなたの体験を書いてください。' : '本文を書いてください。', 'err'); return $('noteBody').focus(); }
    var v = notes(), last = v.reduce(function (n, x) { return Math.max(n, x.id); }, 0); if (last >= 999) return msg('noteMsg', 'この端末では、これ以上書けません。', 'err'); var mine = { id: last + 1, seed: Math.floor(Math.random() * 1000) }; v.push({ id: mine.id, seed: mine.seed, at: new Date().toISOString(), theme: (document.querySelector('[name=noteTheme]:checked') || {}).value, title: t, body: b, tags: $('noteTags').value.trim() }); if (!keepNotes(v)) { return msg('noteMsg', 'この端末に残せませんでした。書いた内容は消えていません。', 'err'); }
    var n = $('cityNote'); $('noteSend').disabled = true; n.querySelector('.note-done').textContent = '紙飛行機が、どこかの本棚へ飛んでいきました。本になって待っています。探してみてください。'; n.classList.add('is-fly'); SE.play('tear'); setTimeout(function () { if (n.classList.contains('is-fly')) SE.play('plane'); }, calm() ? 100 : 900);
    setTimeout(function () { if (!n.classList.contains('is-fly')) return; n.classList.add('is-done'); $('noteForm').reset(); $('notePic').hidden = true; markTpl(); setTimeout(function () { if (n.classList.contains('is-fly')) shut(true); try { frame.contentWindow.hubHudSet('plane', mine.id + '.' + mine.seed); put[mine.id] = 1; } catch (x) { } shelve(); }, 1200);   /* 2026-12-21: 書き終わったら、City の中で 3D の紙飛行機が本棚へ飛ぶ */ }, calm() ? 300 : 2900);
  };

  /* ---- お問い合わせ: 種別 → 入力 → 確認。まだ送らない ---- */
  var ct = { step: 1, type: '', data: {}, tab: 0, err: '' };
  function help(on) { var p = $('emu-contact-panel'); if (on) { $('spReizoPanel').classList.remove('open'); sky(false); ct.tab = 0; drawHelp(); p.classList.add('open'); p.querySelector('.w-close').focus(); } else if (p.classList.contains('open')) { p.classList.remove('open'); if (p.contains(document.activeElement)) $('cityProfile').focus(); } }
  function drawHelp() {
    var p = $('emu-contact-panel'), b = $('w-body'), F = FORMS[ct.type], q = function (c) { return p.querySelector(c); }; p.querySelectorAll('.w-tab').forEach(function (t, i) { t.classList.toggle('active', i === ct.tab); }); p.classList.toggle('is-tutorial', !!ct.tab); $('w-tutorial-body').classList.toggle('active', !!ct.tab);
    p.querySelectorAll('.w-prog-dot').forEach(function (d, i) { d.className = 'w-prog-dot' + (i + 1 < ct.step ? ' done' : i + 1 === ct.step ? ' active' : ''); }); q('.w-btn-back').hidden = ct.step === 1; var n = $('w-next'); n.disabled = !ct.type; n.textContent = ct.step === 1 ? ct.type ? '次へ →' : '種別を選んでください' : ct.step === 2 ? '確認する →' : '送信する ✓'; b.textContent = ''; b.scrollTop = 0;
    var s = node('div', 'w-step active'), T = function (t, u) { s.appendChild(node('div', 'w-step-title', t)); s.appendChild(node('div', 'w-step-sub', u)); }; b.appendChild(s);
    if (ct.step === 1) {
      T('どのようなご用件ですか？', '種別を選ぶと、必要な項目だけが表示されます。'); if (ct.done) { var dn = node('p', 'w-step-sub', '✓ お問い合わせを送りました。ご記入のメールアドレスへ、運営から返信します。'); dn.setAttribute('role', 'status'); s.appendChild(dn); } var a = node('a', 'w-hp-link'); a.href = 'https://school-park-homepage.vercel.app/'; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = '<span>🌐</span><div class="w-hp-link-info"><strong>SchoolParkのホームページ</strong><small>FAQ・詳細情報はこちら</small></div><span class="w-arrow">→</span>'; s.appendChild(a);
      var g = node('div', 'w-categories'); ['general', 'account', 'bug', 'membership', 'nft', 'event', 'media', 'investor'].forEach(function (k) { var l = FORMS[k].label, c = node('button', 'w-cat-btn' + (ct.type === k ? ' selected' : '')); c.dataset.type = k; c.setAttribute('aria-pressed', String(ct.type === k)); c.appendChild(node('span', 'w-cat-icon', l.slice(0, l.indexOf(' ')))); c.appendChild(document.createTextNode(l.slice(l.indexOf(' ') + 1))); g.appendChild(c); }); s.appendChild(g);
    } else if (ct.step === 2) {
      T(F.label, '必要事項をご入力ください。'); F.fields.forEach(function (f) {
        var d = node('div', 'w-field'), l = node('label', 'w-label', f.label), i = node(f.type === 'textarea' ? 'textarea' : f.type === 'select' ? 'select' : 'input', f.type === 'textarea' ? 'w-textarea' : f.type === 'select' ? 'w-select' : 'w-input'); l.htmlFor = i.id = 'wf-' + f.id; if (f.required) { l.appendChild(node('span', 'w-required', '*')); i.setAttribute('aria-required', 'true'); }
        if (f.options) f.options.forEach(function (o) { var x = node('option', '', o || '選択してください'); x.value = o; i.appendChild(x); }); else { i.placeholder = f.placeholder; i.maxLength = f.type === 'textarea' ? 5000 : 200; if (f.type !== 'textarea') i.type = f.type; } i.value = ct.data[f.id] || (f.id === 'name' ? me.name : ''); var er = node('div', 'w-error', 'この項目は必須です'); er.id = 'we-' + f.id; i.setAttribute('aria-describedby', er.id); d.appendChild(l); d.appendChild(i); d.appendChild(er); s.appendChild(d); });
    } else {
      T('内容の確認', '以下の内容で送信します。'); F.fields.forEach(function (f) { if (!ct.data[f.id]) return; var d = node('div', 'w-check'); d.appendChild(node('small', '', f.label)); d.appendChild(node('p', '', ct.data[f.id])); s.appendChild(d); }); if (ct.err) { var e = node('p', 'w-ng', ct.err); e.setAttribute('role', 'alert'); s.appendChild(e); e.scrollIntoView({ block: 'nearest' }); }
    }
  }
  function takeHelp(check) { var ok = true; FORMS[ct.type].fields.forEach(function (f) { var i = $('wf-' + f.id), v = i.value.trim(), bad = check && (f.required && !v || f.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)), er = $('we-' + f.id); ct.data[f.id] = i.value; i.classList.toggle('error', !!bad); er.textContent = v ? '有効なメールアドレスを入力してください' : 'この項目は必須です'; er.classList.toggle('show', !!bad); if (bad && ok) { ok = false; i.focus(); } }); return ok; }
  $('emu-contact-panel').onclick = function (e) {
    var c = e.target.closest('[data-type]'); if (c) { ct.type = c.dataset.type; $('w-body').querySelectorAll('[data-type]').forEach(function (x) { x.classList.toggle('selected', x === c); x.setAttribute('aria-pressed', String(x === c)); }); $('w-next').disabled = false; $('w-next').textContent = '次へ →'; return; }
    var b = e.target.closest('[data-c]'); if (!b) return; var k = b.dataset.c;
    if (k === 'close') return help(false); if (k === 'guide') { help(false); return window.ReizoTour.navigate(HELP, false, $('cityReizo')); } if (k === 'tutor') { help(false); return ui('tutor'); }
    if (k === 'tab0' || k === 'tab1') { if (ct.step === 2) takeHelp(false); ct.tab = +k[3]; return drawHelp(); }
    if (k === 'back') { if (ct.step === 2) takeHelp(false); ct.err = ''; ct.step--; } else if (ct.step === 1) ct.step = 2; else if (ct.step === 2) { if (!takeHelp(true)) return; ct.step = 3; } else if (!opt || !opt.contact) ct.err = '確認用の画面なので、まだ送信できません。どこにも送られていません。書いた内容は消えていません。';
    else { var nb = $('w-next'); if (nb.disabled) return; nb.disabled = true; nb.textContent = '送っています…'; opt.contact(Object.assign({}, ct.data, { type: ct.type })).then(function () { ct.type = ''; ct.data = {}; ct.step = 1; ct.err = ''; ct.done = true; drawHelp(); ct.done = false; }, function () { ct.err = '送れませんでした。時間をおいて、もう一度お試しください。書いた内容は消えていません。'; drawHelp(); }); return; }
    drawHelp();
  };
  $('emuMeFile').onchange = async function () { var f = this.files && this.files[0]; if (!f) return; try { edit = await shrink(f); photo(edit); msg('emuMeMsg', ''); } catch (e) { msg('emuMeMsg', 'この画像は読み込めませんでした。別の画像でお試しください。', 'err'); } this.value = ''; };
  $('emuMeClear').onclick = function () { edit = ''; photo(''); };
  $('emuMeSave').onclick = async function () {
    var b = this, name = $('emuMeName').value.trim(); if (!name) return msg('emuMeMsg', 'ニックネームを入れてください。', 'err');
    b.disabled = true; msg('emuMeMsg', '保存しています…');
    try { await keep({ name: name, avatar: edit === null ? me.avatar : edit, mode: edit === null ? me.mode : edit ? 'avatar' : '' }); msg('emuMeMsg', '保存しました。', 'ok'); setTimeout(function () { shut(false); if (meDone) { var f = meDone; meDone = null; f(); } }, 700); }   // 画像を選んだら、ボタンもその画像にする
    catch (e) { msg('emuMeMsg', '保存できませんでした。', 'err'); } finally { b.disabled = false; }
  };

  /* ---- 設定（既存の Emu の設定と同じ「プロフィールボタンの表示」に、City の画質と歩く速度を足した。選ぶとすぐ反映） ---- */
  var LOOK = 'sp_city_look', look = {}, sent = {}, live = null, now = { wx: 'clear', tm: 'day' };
  try { look = JSON.parse(localStorage.getItem(LOOK)) || {}; } catch (e) { look = {}; }
  function keepLook() { try { localStorage.setItem(LOOK, JSON.stringify(look)); } catch (e) { /* 保存できなくても、この画面では効く */ } push(); }
  function has(list, v) { return list.some(function (x) { return x[0] === v; }); }
  /* 2026-12-25 創業者「遅すぎる」: 画質を自分で選んでいない人は、この端末の速さに合わせる（内蔵グラフィックは軽い設定から始め、28 コマ/秒より遅ければさらに下げる）。上げ戻しはしない */
  var TIER = [['1', 1], ['0', 1], ['0', .85], ['0', .7], ['0', .5]], tier = 0, weak = false, slow = 0, base = window.devicePixelRatio || 1;
  try { var gl = document.createElement('canvas').getContext('webgl'), gx = gl.getExtension('WEBGL_debug_renderer_info'), gn = String(gl.getParameter(gx ? gx.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); weak = /Intel|SwiftShader|llvmpipe|Mali|Adreno|PowerVR|Basic Render/i.test(gn) && !/Intel.*Arc/i.test(gn); gl.getExtension('WEBGL_lose_context').loseContext(); } catch (e) { }
  tier = weak ? 2 : Math.min(screen.width, screen.height) < 760 ? 1 : 0;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1) base = Math.min(base, 2);   // iPhone・iPad は 3 倍の細かさで描くとメモリが足りずに落ちやすい（2 倍までにする）
  function sharp() {   // 3D の細かさ（文字や窓はそのまま）
    var k = base * (look.qm ? 1 : TIER[tier][1]);
    try { var w = frame.contentWindow, m = Math.min(w.innerWidth, w.innerHeight); if (!/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) && m * base >= 705) k = Math.max(k, 705 / m);   /* 700 より小さいと City がスマホの配置（操作パッド）に切り替わる */
      if (w === window || w.devicePixelRatio === k) return; w.Object.defineProperty(w, 'devicePixelRatio', { value: k, configurable: true }); w.dispatchEvent(new w.Event('resize')); } catch (e) { }
  }
  function watch() {
    var n = 0, t0 = performance.now(), f = frame; sharp(); if (!f || !live2 || document.hidden || !EV.hidden) { slow = 0; return setTimeout(watch, 3000); }
    (function k() { n++; if (performance.now() - t0 < 3000) return requestAnimationFrame(k); var fps = n * 1000 / (performance.now() - t0); if (f !== frame || document.hidden || !EV.hidden) slow = 0; else slow = fps < 28 ? slow + 1 : 0; if (slow > 1 && !look.qm && tier < 4) { tier++; slow = 0; push(); sharp(); } setTimeout(watch, 2000); })();
  }
  setTimeout(watch, 3000);
  /* 画面の方向キー（スティック）の場所: c 真ん中・l 左下・r 右下・off 出さない・「512.190」は長押しで動かした所（左下から千分のいくつ）。決めていなければ、スマホは左下（2026-12-31 創業者「写真がデフォルト」）、パソコンは出さない */
  function pad() { var v = String(look.pad || ''); return /^(c|l|r|off|\d{1,3}\.\d{1,3})$/.test(v) ? v : matchMedia('(pointer: coarse)').matches ? 'l' : 'off'; }
  function push() {   // Unity に渡すのは、天気・時間・画質・速さ・方向キーの場所だけ
    var v = { weather: own() ? look.wx : live ? live.wx : 'clear', time: own() ? look.tm : 'auto', quality: look.qm ? look.q : TIER[tier][0], speed: look.sp, pad: pad() };
    for (var k in v) if (v[k] && v[k] !== sent[k]) { try { frame.contentWindow.hubHudSet(k, v[k]); sent[k] = v[k]; } catch (e) { return; } }
  }
  function openSet() {
    msg('emuSettingsMsg', ''); heads(!!me.avatar, me.mode !== 'name'); [['cityQ', look.qm ? look.q : 'a'], ['citySp', look.sp || now.sp], ['cityPad', pad()], ['cityBg', look.bg || '0'], ['citySe', look.se || '2']].forEach(function (x) { document.getElementsByName(x[0]).forEach(function (r) { r.checked = r.value === String(x[1]); }); });
    $('spSettingSpid').textContent = spid || 'パスポートを開くと確認できます'; $('citySetSheet').querySelector('[data-hud=copyid]').disabled = !spid; open('citySetSheet', $('cityProfile')); $('citySetSheet').querySelector('.sp-panel').scrollTop = 0;
  }
  /* ♪: 効果音を 1 回で消す・鳴らす（2026-12-26 創業者指示）。設定の「効果音」と同じ値。BGM は設定のまま */
  function drawNote() { var v = String(look.se) !== '0', b = $('cityNoteSnd'); b.setAttribute('aria-pressed', String(v)); b.setAttribute('aria-label', v ? '効果音: 鳴る（押すと消えます）' : '効果音: 消えている（押すと鳴ります）'); b.title = v ? '効果音を消す' : '効果音を鳴らす'; }
  $('cityNoteSnd').onclick = function () { menu(false); if (String(look.se) !== '0') { look.sb = look.se || '2'; look.se = '0'; if (window.speechSynthesis) window.speechSynthesis.cancel(); if (window.CityElevatorEmu) window.CityElevatorEmu.bgm(false); } else look.se = look.sb && look.sb !== '0' ? look.sb : '2'; SE.level(+look.se); SE.play('page'); keepLook(); drawNote(); };
  window.addEventListener('spsound', function () { try { var l = JSON.parse(localStorage.getItem(LOOK)) || {}; look.se = l.se; look.sb = l.sb; } catch (e) { } SE.level(+(look.se || 2)); drawNote(); });
  function putNote(d, c) {   // 顔のボタンの右。入らない幅（スマホ）では、カバンのすぐ下（2026-12-28 創業者「配置がズレてる」）
    var b = $('cityNoteSnd'), p = d.profile, z = Math.round(p[2] * c.width), x = c.left + p[0] * c.width + z + 6, y = c.top + p[1] * c.height, g = d.menu, e = d.emu;
    if (e && x + z + 6 > c.left + e[0] * c.width && g) { x = c.left + (g[0] + g[2]) * c.width - z; y = c.top + (g[1] + g[3]) * c.height + 8; }
    b.style.left = Math.round(x) + 'px'; b.style.top = Math.round(y) + 'px'; b.style.width = b.style.height = z + 'px'; drawNote();
  }
  $('citySetSheet').addEventListener('change', async function (e) {
    var r = e.target; if (r.name === 'cityQ') { if (r.value === 'a') { look.qm = 0; look.q = ''; } else { look.qm = 1; look.q = r.value; } sharp(); } else if (r.name === 'citySp') look.sp = r.value; else if (r.name === 'cityPad') look.pad = r.value; else if (r.name === 'cityBg') { look.bg = r.value; bgmTry(); } else if (r.name === 'citySe') { look.se = r.value; SE.level(+look.se); SE.play('page'); drawNote(); }
    else { try { await keep({ name: me.name, avatar: me.avatar, mode: r.value }); } catch (x) { heads(!!me.avatar, me.mode !== 'name'); return msg('emuSettingsMsg', '保存できませんでした。', 'err'); } return msg('emuSettingsMsg', '保存しました。', 'ok'); }
    keepLook(); msg('emuSettingsMsg', '反映しました。', 'ok');
  });

  /* ---- メイン BGM（創業者提供 2026-12-20。音は加工していない。録音が小さめなので、鳴らすときだけ大きくする） ----
     ・City に入って最初に押したときから鳴る（ブラウザは、押す前に音を出せない） ・終わりは小さくして頭へ戻る ・画面を隠しているあいだは止まる */
  var BGM = '/hud/city-bgm.a721ecb5f6.m4a', GAIN = { 0: 0, 1: .7, 2: 1.4, 3: 2.6 }, snd = null, ctx = null, vol = null, live2 = false;
  function bgmOn() { return live2 && EV.hidden && !document.hidden && has([['1'], ['2'], ['3']], look.bg || '0'); }
  function bgmLevel() { var t = snd.currentTime, d = snd.duration || 1e9; return GAIN[look.bg || '0'] * Math.max(0, Math.min(1, t / 2 + .05, (d - t) / 3)); }
  function bgmSet() { if (ctx && snd) vol.gain.setTargetAtTime(bgmOn() ? bgmLevel() : 0, ctx.currentTime, .15); }
  function bgmTry() {   // 押したとき・画面に戻ったとき・設定を変えたとき
    if (!bgmOn()) { if (snd) { bgmSet(); snd.pause(); } return; }
    if (!snd) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return; snd = new Audio(); snd.preload = 'auto'; snd.loop = true; snd.src = BGM; ctx = new A(); vol = ctx.createGain(); vol.gain.value = 0; ctx.createMediaElementSource(snd).connect(vol); vol.connect(ctx.destination); snd.ontimeupdate = bgmSet; }
    if (ctx.state !== 'running') ctx.resume().catch(function () { }); if (snd.paused) { var p = snd.play(); if (p) p.catch(function () { /* まだ押されていない。次に押したときに鳴らす */ }); }
  }
  function bgmHear(d) { ['pointerup', 'keydown', 'touchend'].forEach(function (t) { d.addEventListener(t, function () { if (live2 && (!snd || snd.paused || ctx.state !== 'running')) bgmTry(); }, true); }); }
  bgmHear(document); document.addEventListener('visibilitychange', function () { if (snd || live2) bgmTry(); });

  /* ---- 天気と時間。リアルタイム = いまの天気（既存の Emu と同じ wttr.in）と、この端末の時刻 ---- */
  function own() { return look.mode === 'own' && has(WX, look.wx) && has(TM, look.tm); }
  function kind(c) { c = +c; if ([200, 386, 389, 392, 395].indexOf(c) >= 0) return 'storm'; if (c === 113 || c === 116) return 'clear'; if (c === 119 || c === 122) return 'cloud'; if (c === 143 || c === 248 || c === 260) return 'fog'; if ([179, 182, 227, 230, 317, 320, 323, 326, 329, 332, 335, 338, 350, 362, 365, 368, 371, 374, 377].indexOf(c) >= 0) return 'snow'; return c > 113 ? 'rain' : ''; }
  var asked = 0, why = '';
  function place() { return has(PL, look.pl) ? look.pl : 'Fukuoka'; }
  async function ask4() {   // 10 分に 1 回まで。送るのは街の名前だけ（いる場所や名前は使わない）
    if (own() || Date.now() - asked < 6e5) return; asked = Date.now(); why = live ? why : 'いまの天気を確かめています…'; drawSky();
    var at = place(), t = new AbortController(), o = setTimeout(function () { t.abort(); }, 12000);
    try { var r = await fetch('https://wttr.in/' + at + '?format=j1', { signal: t.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }), j = await r.json(), c = j.current_condition[0], w = kind(c.weatherCode); if (at !== place()) return; if (!w) throw Error('code'); live = { wx: w, c: parseInt(c.temp_C, 10) }; why = ''; }
    catch (e) { if (at !== place()) return; why = 'いまの天気を取得できません。' + (live ? '前に取得した天気のままです。' : '晴れで表示しています。'); asked = Date.now() - 48e4; } finally { clearTimeout(o); }
    push(); drawSky();
  }
  function drawSky() {
    var o = own(), w = o ? look.wx : live ? live.wx : 'clear', t = o ? look.tm : now.tm, e = WX.filter(function (x) { return x[0] === w; })[0], b = $('cityWeather'), icon = w === 'clear' && t === 'night' ? '🌙' : e[1];
    if (b.textContent !== icon) b.textContent = icon; b.title = '天気と時間：' + e[2] + '・' + (TM.filter(function (x) { return x[0] === t; })[0] || ['', '昼'])[1];
    h.querySelectorAll('[data-wx-mode]').forEach(function (x) { x.setAttribute('aria-pressed', String((x.dataset.wxMode === 'own') === o)); });
    h.querySelectorAll('[data-wx]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.wx === w)); }); h.querySelectorAll('[data-tm]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.tm === t)); });
    h.querySelectorAll('[data-pl]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.pl === place())); }); h.querySelectorAll('[data-wx],[data-tm]').forEach(function (x) { x.disabled = !o; }); h.querySelector('.cw-place').hidden = o; $('cityWeatherPanel').classList.toggle('is-auto', !o); $('cityWeatherNote').textContent = o ? '選んだ天気と時間を、この端末に保存しています。' : why || PL.filter(function (x) { return x[0] === place(); })[0][1] + 'のいまの天気と、時刻に合わせています。' + (live && !isNaN(live.c) ? live.c + '℃' : '');
  }
  function sky(on) { var b = $('cityWeather'), p = $('cityWeatherPanel'); if (on) { menu(false); $('spReizoPanel').classList.remove('open'); p.style.left = Math.max(8, Math.min(b.offsetLeft, h.clientWidth - 264)) + 'px'; p.style.top = b.offsetTop + b.offsetHeight + 8 + 'px'; drawSky(); } p.classList.toggle('open', on); b.setAttribute('aria-expanded', String(on)); }
  $('cityWeather').onclick = function () { sky(!$('cityWeatherPanel').classList.contains('open')); };
  $('cityWeatherPanel').onclick = function (e) {
    var b = e.target.closest('button'); if (!b) return; var cur = { wx: own() ? look.wx : live ? live.wx : 'clear', tm: own() ? look.tm : now.tm };
    if (b.dataset.pl) { if (b.dataset.pl !== place()) { look.pl = b.dataset.pl; live = null; asked = 0; } } else if (b.dataset.wxMode === 'auto') look.mode = 'auto'; else { look.mode = 'own'; look.wx = b.dataset.wx || (has(WX, look.wx) ? look.wx : cur.wx); look.tm = b.dataset.tm || (has(TM, look.tm) ? look.tm : cur.tm); }
    keepLook(); drawSky(); ask4();
  };
  /* ---- Emu forS への切り替え（既存の Emu はそのまま開く） ---- */
  $('cityEmu').onclick = function () { if (!emuOpen('home', this)) location.assign('https://emu-for-schoolpark.vercel.app/'); };
  /* ---- 今の Emu forS の画面を City の上に開く（opt.emu(画面名) が開くアドレスを返すときだけ）。City は裏で待っていて、もどると同じ場所から続く
     2026-12-21 創業者「ミッション・カレンダー・パスポートは City の上にそのまま」「Emu のボタンはロゴからでなく知識を読むから」「ノートの投稿は Emu と同じに」:
     ・窓だけの画面（PANEL）は、Emu の窓だけを City の上に出す（周りは City が見える）。Emu ボタンなどは、今までどおり全面に出す
     ・一度開いた Emu は消さずに裏で待たせ、次からは画面の名前だけを送って切り替える（ロゴも読み込みも、くり返さない） */
  var PANEL = { calendar: 1, mission: 1, reward: 1, passport: 1, post: 1, effort: 1 };
  var EV = add('<div id="cityEmuView" role="dialog" aria-modal="true" aria-label="Emu forS" hidden><header><button type="button" class="ev-back">← City へもどる</button><small></small></header><div class="ev-body"><p role="status"></p></div></div>'), evKey = '', evAsk = '', evFrom = null, evTimer = 0, evUrl = '', evReady = false;
  function evSay(t) { EV.querySelector('p').textContent = t; EV.querySelector('p').hidden = !t; }
  function evFrame() { return EV.querySelector('iframe'); }
  function emuShut() { if (EV.hidden) return; clearTimeout(evTimer); if (!EV.classList.contains('ev-panel')) { emuDrop(); emuWarm(1500); } EV.hidden = true; EV.classList.remove('ev-panel'); evKey = ''; evSay(''); SE.level(+(look.se || 2)); bgmTry(); if (evFrom && evFrom.offsetParent) evFrom.focus(); else try { frame.contentWindow.focus(); } catch (e) { } }
  /* 2026-12-27 創業者「切り替えたときはすぐメイン画面」: City に入って落ち着いたら、Emu を裏で「知識を読む」まで用意しておく。全面で使ってもどったあとも用意し直す。
     メモリの少ないスマホ・タブレットでは City が落ちるおそれがあるので、押したときに読む */
  var evWarm = 0, evTry = 0; function roomy() { return !matchMedia('(pointer: coarse)').matches && !(navigator.deviceMemory && navigator.deviceMemory < 4); }
  function emuWarm(ms) { clearTimeout(evWarm); if (!opt || !opt.emu || !roomy()) return; evWarm = setTimeout(function () { if (!opt || !frame || evFrame() || !EV.hidden) return; if (h.hidden || document.hidden) return emuWarm(3000); if (evTry++ > 40) return; emuLoad('home', true); }, ms); }
  function emuLoad(k, quiet) {
    emuDrop(); var no = ++evNo;
    Promise.resolve().then(function () { return opt.emu(k); }).then(function (u) {
      if (no !== evNo || !quiet && evKey !== k) return; u = new URL(u, location.href).href; evUrl = u; var f = document.createElement('iframe'); f.title = 'Emu forS'; f.name = 'city-emu'; f.allow = 'clipboard-write; fullscreen'; f.setAttribute('allowtransparency', 'true'); f.src = u; EV.querySelector('.ev-body').appendChild(f);
    }).catch(function () { if (no === evNo && evKey) evFail('いまは開けませんでした。少し待ってから、もう一度お試しください。'); });
  }
  /* 開けなかったとき: 窓だけの画面には「City へもどる」の帯が無く、City が押せないままになっていた（2026-12-28 創業者のスマホ「固まる」） */
  function evFail(t) { evSay(t); if (!EV.classList.contains('ev-panel')) return; var b = node('button', 'ev-ok', 'とじる'); b.type = 'button'; b.onclick = emuShut; EV.querySelector('p').appendChild(b); b.focus(); }
  var evNo = 0;
  function emuDrop() { var i = evFrame(); if (i) i.remove(); evReady = false; evUrl = ''; }   // 次は最初から開き直す（全面で使ったあとは、中で開いた窓が残るので必ず）
  function emuOpen(k, from) {
    if (!opt || !opt.emu) return false; menu(false); help(false); $('spReizoPanel').classList.remove('open'); shut(false);
    var panel = !!PANEL[k]; evFrom = from || null; evKey = k; EV.hidden = false; EV.classList.toggle('ev-panel', panel); EV.querySelector('small').textContent = opt.emuNote || '';
    evSay(panel ? '開いています…' : 'Emu forS を開いています'); (panel ? EV.querySelector('.ev-body') : EV.querySelector('.ev-back')).focus(); SE.level(panel ? +(look.se || 2) : 0); bgmTry();
    var i = evFrame(); evAsk = '';
    if (i && evReady && k !== 'adventure') { evAsk = k; i.classList.remove('is-ready'); try { i.contentWindow.postMessage({ cityOpen: k }, new URL(evUrl).origin); } catch (e) { emuDrop(); return emuOpen(k, from); } }
    else if (i && i.dataset.ask) evSay(''); else if (!(i && k !== 'adventure')) emuLoad(k, false);   // 裏で用意している途中なら、できしだい出す
    clearTimeout(evTimer); evTimer = setTimeout(function () { var f = evFrame(); if (evKey === k && !(f && f.classList.contains('is-ready'))) evFail('時間がかかっています。もう少しお待ちください。開かないときは、とじて、もう一度押してください。'); }, 20000);
    return true;
  }
  addEventListener('message', function (e) {
    var i = evFrame(); if (!i || e.source !== i.contentWindow || !evUrl || e.origin !== new URL(evUrl).origin || !e.data || typeof e.data.cityEmu !== 'string') return;
    var s = e.data.cityEmu;
    if (s === 'failed') { evFail('うまく開けませんでした。もう一度お試しください。'); emuDrop(); return; }
    if (s === 'ask') { i.dataset.ask = '1'; i.classList.add('is-ready'); evSay(''); return; }   // 本番で、この端末の Emu に別の人が入っているとき: 切り替えてよいかを本人に聞く画面を見せる
    if (s === 'closed') { if (EV.classList.contains('ev-panel') || i.dataset.ask) { if (i.dataset.ask) emuDrop(); emuShut(); } return; }   // 切り替えずに戻る、も同じ
    if (s === 'posted') { emuShut(); flyKnowledge(String(e.data.title || '')); return; }
    evReady = true; if (evKey && s !== evKey && evAsk !== evKey) { evAsk = evKey; try { i.contentWindow.postMessage({ cityOpen: evKey }, new URL(evUrl).origin); } catch (x) { } }   /* 裏で用意している途中に、別の画面を押していた */
    if (evKey && s === evKey) { i.classList.add('is-ready'); evSay(''); }
  });
  EV.querySelector('.ev-back').onclick = emuShut;
  /* Emu に知識を届けたら、City の中で紙飛行機を飛ばす。本はどこかの本棚に現れる（この端末に題名だけ残す。本文は Emu にある） */
  function flyKnowledge(note) {
    if (opt && opt.books) {   // 共有の本棚: いま届けた自分の知識が本になるのを待って、その棚へ飛ばす
      var had = {}, left = 12; notes().forEach(function (x) { had[x.post] = 1; }); SE.play('tear'); setTimeout(function () { SE.play('plane'); }, 250); if (window.SPCityLog) { window.SPCityLog.mine('紙飛行機を飛ばしました。知識は本棚に届きます'); setTimeout(window.SPCityLog.pull, 1500); }
      var hold = shelve; shelve = function () { }; (function look() { pullShared().then(function () { var x = notes().filter(function (n) { return n.mine && !had[n.post]; }).pop(); if (!x && --left > 0) return setTimeout(look, 1200); shelve = hold; if (x) try { frame.contentWindow.hubHudSet('plane', x.id + '.' + x.seed); put[x.id] = 1; frame.contentWindow.focus(); } catch (e) { } shelve(); }); })(); return;
    }
    var v = notes(), id = v.reduce(function (n, x) { return Math.max(n, x.id); }, 0) + 1, seed = Math.floor(Math.random() * 1000); if (id > 999) return;
    v.push({ id: id, seed: seed, at: new Date().toISOString(), theme: 'Emu', title: 'Emu に届けた知識', body: note || '知識を公開しました。中身は Emu forS の「知識を読む」で読めます。', tags: '', emu: 1 }); keepNotes(v);
    SE.play('tear'); setTimeout(function () { SE.play('plane'); }, 250); if (window.SPCityLog) { window.SPCityLog.mine('紙飛行機を飛ばしました。知識は本棚に届きます'); setTimeout(window.SPCityLog.pull, 1500); }
    try { frame.contentWindow.hubHudSet('plane', id + '.' + seed); put[id] = 1; frame.contentWindow.focus(); } catch (x) { shelve(); }
  }

  /* ---- 冷蔵庫くん: ガイド・聞く・頼む（選ぶ窓と答えは既存の部品そのもの） ---- */
  function say(text, mine) {
    var d = document.createElement('div'), b = document.createElement('div'); d.className = 'sp-reizo-msg ' + (mine ? 'sp-reizo-msg-user' : 'sp-reizo-msg-bot');
    if (!mine) { var i = document.createElement('img'); i.src = M; i.alt = ''; d.appendChild(i); }
    b.className = 'sp-reizo-bubble'; b.textContent = text; d.appendChild(b); $('spReizoMessages').appendChild(d); d.parentNode.scrollTop = d.parentNode.scrollHeight; return b;
  }
  var MODES = [['ask', '💬', '聞く', '使い方や質問に答えてくれるよ！'], ['request', '📋', '頼む', '冷蔵庫くんにタスクをふろう。あなたの代わりに動いてくれるよ！'], ['guide', '📖', 'この画面のガイド', '開いている画面の見方を説明してくれるよ！']].concat(window.SPCityTour ? [['tour', '🧭', 'City の歩き方', '歩く・地図・カバンを、いっしょに試せるよ！']] : []), mode = 'ask';
  function chat(on) { modes(false); $('spReizoPanel').classList.toggle('open', on); if (on) { help(false); $('spReizoMode').focus(); } else $('cityReizo').focus(); }   // 入力欄には置かない（スマホでキーボードが勝手に出ない。既存と同じ）
  function modes(on) { var m = $('spReizoModes'); if (on) { m.textContent = ''; MODES.forEach(function (x) { var b = node('button', 'sp-reizo-mode-item'); b.setAttribute('role', 'menuitem'); b.dataset.mode = x[0]; b.appendChild(node('span', 'ic', x[1])); var t = node('span'); t.appendChild(node('b', '', x[2])); t.appendChild(node('small', '', x[3])); b.appendChild(t); if (x[0] === mode) b.appendChild(node('span', 'ok', '✓')); b.onclick = function () { setMode(x[0]); }; m.appendChild(b); }); } m.hidden = !on; $('spReizoMode').setAttribute('aria-expanded', String(on)); if (on) m.firstChild.focus(); }
  function setMode(k) {
    modes(false); if (k === 'tour') { $('spReizoPanel').classList.remove('open'); window.SPCityTour.open(); try { frame.contentWindow.focus(); } catch (e) { } return; } if (k === 'guide') { $('spReizoPanel').classList.remove('open'); window.ReizoTour.navigate(HELP, false, $('cityReizo')); return; } if (k === mode) return; mode = k; var rq = k === 'request'; $('spReizoNow').textContent = rq ? '頼む' : '聞く'; $('spReizoInput').placeholder = rq ? '頼みたいことを書く…（例：星が見える場所に連れて行って）' : '冷蔵庫くんに聞く…'; $('spReizoInput').setAttribute('aria-label', rq ? '冷蔵庫くんに頼む' : '冷蔵庫くんに聞く');
    if (rq) { var rb = say('頼むは、今の Emu と同じで 1回 5 EMUER だよ🧊（うまくいかなかったら全額戻るよ）\n' + (opt && opt.economy ? '頼みたいことを書いてね。払う前に、やることと料金を見せるよ。' : NOASK)); if (opt && opt.economy) paidMe(rb); }
    else if (AG) agentMenu(say('何でも聞いてね🧊\nCity の中の案内は無料だよ。行きたい所や、見てきてほしいことを選んでね。\n依頼を受ける・払う・投稿する・知恵を使う、のように決めることは、最後にあなたが押してね。')); else say('何でも聞いてね🧊'); $('spReizoMode').focus();
  }
  var NOASK = 'この見本の画面からは、まだ頼めません（確認用の City では頼めます）。';
  /* 2026-12-22 創業者「City の頼むも、今の Emu と同じように 1回 5 EMUER」: 今の Emu の頼む（見積もり → 「承認して実行」→ 実行 → 結果）をそのまま使う。
     払うかどうか・残高・返金は今の Emu のサーバーが決める（City は決めない）。City の中の案内（連れて行く・見てくる）は「聞く」から無料 */
  var PE = { AUTH_REQUIRED: 'ログインしてから頼んでね🧊', PASSPORT_REQUIRED: 'SchoolParkパスポートの連携を確かめてね🧊', SERVICE_DISABLED: 'いまは「頼む」を止めているよ🧊（EMUER は減らないよ）\n使い方の質問と、City の中の案内は「聞く」で無料だよ。', SERVICE_NOT_ELIGIBLE: '頼むは Plus・Pro の人が使えるよ🧊（Free・Light では使えないんだ）', INSUFFICIENT_EMUER: '使えるEMUERが足りないみたい🧊（1回 5 EMUER）', AI_DAILY_LIMIT: '今日はもう頼めないみたい（1日3回まで）🧊 また明日ね。', AI_BUDGET_LIMIT: '今日のAIの受付はおしまいみたい🧊 また明日ね。', SENSITIVE_INPUT: '名前や連絡先などは書かずに、やってほしいことだけ書いてね🧊' };
  var PLAB = { '': '探して持ってくる', knowledge_draft: '知識投稿の下書きを作る', quest_plan: 'クエスト挑戦の準備をする', guild_plan: 'ギルド活動の計画を作る', city_comparison: 'Cityで使えるものを比べる', wil_plan: '探究の計画を作る' }, PACT = ['awaiting_payment', 'awaiting_wallet_payment', 'queued', 'running', 'result_saved', 'refund_pending'];
  function pTask(g, av) { var t = String(g || ''), can = function (i) { return av.indexOf(i) >= 0; }; if (/持ってき|探して|さがして|教えて|見せて|知りたい|どこ|一覧|ある[？?]|ない[？?]/.test(t) && !/作って|つくって|準備|計画|下書き|まとめて|書いて|考えて|整理/.test(t)) return ''; var P = [['knowledge_draft', /投稿|知識にしたい|知識に|下書き|記事/], ['quest_plan', /クエスト/], ['guild_plan', /ギルド|LEARN|WORK|PLAY|CONNECT|WEB3/i], ['city_comparison', /City|シティ|ショップ|交換|商品|お店/i], ['wil_plan', /探究|WIL|研究/i]]; for (var i = 0; i < P.length; i++) if (P[i][1].test(t) && can(P[i][0])) return P[i][0]; return ''; }
  function pAvail(me) { var t = (me && me.service && me.service.workflow && me.service.workflow.enabled && me.service.workflow.tasks) || []; return t.filter(function (x) { return x.available; }).map(function (x) { return x.id; }); }
  function pBtn(b, label, cls, f) { var x = node('button', 'sp-reizo-quick-btn ' + cls, label); x.type = 'button'; x.onclick = f; b.appendChild(x); return x; }
  async function paidMe(b) { try { var me = await opt.economy('GET', '/me'); b.appendChild(node('small', 'rq-note', me.eligibility && me.eligibility.eligible === false ? (PE[me.eligibility.reason] || 'いまの条件では頼めないみたい🧊') : '使えるEMUER：' + (me.balances && me.balances.spendable != null ? me.balances.spendable + ' EMUER' : '取得できません'))); } catch (e) { b.appendChild(node('small', 'rq-note', PE[e.message] || '使えるEMUER：取得できません')); } }
  async function paid(goal) {
    var w = say('確かめているよ…'), q = null, tt = '';
    try {
      var me = await opt.economy('GET', '/me'); if (me.eligibility && me.eligibility.eligible === false) throw Error(me.eligibility.reason || 'SERVICE_NOT_ELIGIBLE');
      tt = pTask(goal, pAvail(me)); var qa = function (t) { return opt.economy('POST', '/quotes', { goal: goal, method: 'emuer_ledger', taskType: t || undefined, balanceConsent: false, achievementsConsent: false }); }, d;
      try { d = await qa(tt); } catch (e) { if (!tt || ['WORK_MATERIAL_UNAVAILABLE', 'WORK_SOURCE_DISABLED', 'WORKFLOW_DISABLED', 'INVALID_WORK_TYPE'].indexOf(e.message) < 0) throw e; tt = ''; d = await qa(''); }
      q = d.quote;
    } catch (e) { w.textContent = PE[e.message] || 'うまく確かめられなかったよ🧊 少し待って、もう一度頼んでね（まだ払っていないよ）。'; return; }
    var plan = (q.executionPlan || []).slice(0, 5).map(function (p, i) { return (i + 1) + '. ' + p; }).join('\n');
    w.textContent = '「' + goal + '」をやるね。\nやること：' + (PLAB[q.taskType || tt] || PLAB['']) + (plan ? '\n' + plan : '') + '\n\n料金：5 EMUER（うまくいかなかったら全額戻るよ）';
    var row = node('div', 'sp-reizo-quick-wrap'); w.appendChild(row);
    pBtn(row, '✅ 承認して実行（5 EMUER）', 'rq-go', function () { row.remove(); w.appendChild(node('small', 'rq-note', '使えるEMUERから5 EMUERを払い、目的の種類と公開資料をGoogle Geminiへ送るよ（入力した文そのものや残高は送らないよ）。')); paidGo(q); });
    pBtn(row, 'やめる', 'rq-sub', function () { row.remove(); say('やめたよ。料金はかかっていないよ🧊'); });
  }
  async function paidGo(q) {
    var w = say('🧊 動き始めたよ。そのまま待っていてね（もう一度頼まなくて大丈夫）。'), job = null;
    try {
      job = (await opt.economy('POST', '/jobs', { method: q.method || 'emuer_ledger', paymentTermsVersion: q.paymentTermsVersion || undefined, quoteId: q.id, termsVersion: q.termsVersion, requestId: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2), paymentConsent: true, aiConsent: true, searchConsentVersion: q.searchProfile ? q.searchProfile.version : undefined, workConsentVersion: q.workConsentVersion || undefined, balanceConsent: false, achievementsConsent: false })).job;
      for (var until = Date.now() + 18e4; job && PACT.indexOf(job.state) >= 0 && Date.now() < until;) { await new Promise(function (r) { setTimeout(r, 4000); }); job = (await opt.economy('GET', '/jobs/' + encodeURIComponent(job.id))).job; }
    } catch (e) { w.textContent = PE[e.message] || 'うまく受け付けられなかったよ🧊 二重に払うことはないから、今の Emu の「これまでの依頼」で確かめてね。'; return; }
    if (!job) return;
    if (PACT.indexOf(job.state) >= 0) { w.textContent = 'まだ動いているよ🧊 終わったら、今の Emu の「これまでの依頼」に出るよ。'; return; }
    if (job.state === 'refunded' || (job.payment && job.payment.refunded)) { w.textContent = 'うまくいかなかったので、5 EMUERは全額戻したよ🧊 言い方を変えて、もう一度頼んでみてね。'; return; }
    if (job.state !== 'completed') { w.textContent = PE[job.error] || 'うまくいかなかったみたい🧊 今の Emu の「これまでの依頼」で確かめてね。'; return; }
    if (job.artifactId) { w.textContent = 'できたよ🧊 下書き・計画を保存したよ。今の Emu の「これまでの依頼」から開けるよ。'; return; }
    var it = ((job.result || {}).results || []).slice(0, 5); if (!it.length) { w.textContent = '見つからなかったよ🧊（作り話の候補は出さないよ）言い方を変えて、もう一度頼んでみてね。'; return; }
    w.textContent = it.length + 'つ持ってきたよ🧊'; it.forEach(function (r) { var c = node('div', 'rq-card'); c.appendChild(node('b', '', String(r.title || ''))); if (r.summary) c.appendChild(node('div', 'rq-why', String(r.summary).slice(0, 90))); w.appendChild(c); });
    var ch = AG && AG.chips(it.map(function (r) { return r.title; }).join(' ')); if (ch) w.appendChild(ch);
  }
  /* 2026-12-21 創業者「冷蔵庫くんに話しておすすめのスポットを教えてもらったり、頼む画面で自分の代わりに City を移動して能動的に作業してくれる AI エージェントに」「3443 に冷蔵庫くんをつないで良い（既存 Emu と同じ）」
     聞く = 今の Emu と同じ AI（opt.reizo があるときだけ。見本は既存のよくある質問の答え）、頼む = reizo-agent.js が City の中を移動して作業する */
  var AG = window.SPReizoAgent, aiOn = null, hist = [];
  function card(title) {
    var b = say(''), box = node('div', 'ra-card'), list = node('ol', 'ra-steps'), stop = node('button', 'sp-reizo-quick-btn ra-stop', 'やめる'); b.classList.add('ra-bubble');
    box.appendChild(node('b', 'ra-title', '🧊 ' + title)); box.appendChild(list); box.appendChild(stop); b.appendChild(box);
    return { box: box, list: list, stop: stop, scroll: function () { var m = $('spReizoMessages'); m.scrollTop = m.scrollHeight; } };
  }
  if (AG) AG.use({
    places: function () { return frame ? places() : []; }, say: say, card: card, wisdom: function () { return have(); },
    go: function (i) { try { frame.contentWindow.hubHudSet('go', String(i)); } catch (e) { console.warn('HUD_GO_FAILED'); } },
    tree: function () { $('spReizoPanel').classList.remove('open'); drawTree(); open('cityTreeSheet', $('cityReizo')); },
    emu: function (k) { if (opt && opt.emu) emuOpen(k, $('cityReizo')); else $('cityEmu').click(); },
    sky: function () { return { wx: now.wx || '', tm: now.tm || '' }; },
    log: async function () { if (!window.SPCityLog || !window.SPCityLog.list) return null; await window.SPCityLog.pull(); return window.SPCityLog.list(); }
  });
  function agentMenu(b) { if (!AG) return; var w = node('div', 'sp-reizo-quick-wrap'); AG.menu(w); b.appendChild(w); }
  async function aiReady() { if (aiOn !== null) return aiOn; if (!opt || !opt.reizo) return aiOn = false; try { aiOn = !!(await opt.reizo()).enabled; } catch (e) { aiOn = false; } return aiOn; }
  async function aiAsk(q, b) {
    try {
      var r = await opt.reizo({ message: AG ? AG.context(q) : q, history: hist.slice(-6) }), a = String(r.reply || '').trim(); if (!a) throw Error('EMPTY');
      hist.push({ role: 'user', text: q.slice(0, 500) }, { role: 'assistant', text: a.slice(0, 500) }); hist = hist.slice(-6); b.textContent = a; return a;
    } catch (e) {
      var K = window.ReizoKnowledge, l = K.answer(q);
      b.textContent = e.category === 'rate_limited' ? 'いまは話しかけてくれる人が多いみたい🧊\n少し待ってから、もう一度聞いてね。' : l !== null ? l : 'いまはAIの会話を使えないみたい🧊\n画面の案内や、いつもの質問には答えられるよ。'; return '';
    }
  }
  $('spReizoMode').onclick = function () { modes($('spReizoModes').hidden); };
  async function ask(q) {
    q = q.trim(); if (!q) return; var o = $('spReizoOpening'); if (o) o.remove(); say(q, true);
    if (AG && AG.people(q)) { say(AG.people(q)); return; }   // 住民の依頼: AI にも有料の「頼む」にも回さず、その場で案内する
    if (mode === 'request') { if (opt && opt.economy) paid(q); else say(NOASK); return; }
    if (AG && /連れて|行って|行きたい|案内して|見てきて|探してきて|水やりの準備|水をやりに|まとめて/.test(q) && AG.request(q)) return;   // City の中の案内（連れて行く・見てくる）は無料。ふつうの質問は AI に聞く
    if (AG && /おすすめ|どこ(に|へ)?行|行くといい|スポット/.test(q)) { var r = AG.recommend(3); if (r.length) { var rb = say('いまのおすすめは、ここだよ🧊\n' + r.map(function (x) { return '・' + x.name; }).join('\n') + '\n「へ行く」を押すと、ぼくが連れて行くよ。'); var rc = AG.chips(r.map(function (x) { return x.name; }).join(' ')); if (rc) rb.appendChild(rc); return; } }
    var K = window.ReizoKnowledge, a2 = K.confident(q);
    if (a2 === null && await aiReady()) { var b = say('考えているよ…'), t = await aiAsk(q, b), c2 = AG && AG.chips(q + t); if (c2) b.appendChild(c2); return; }
    if (a2 === null) a2 = K.answer(q);
    var b2 = say(a2 !== null ? a2 : 'いまはAIの会話を使えないみたい🧊\n画面の案内や、いつもの質問には答えられるよ。'), c3 = AG && AG.chips(q); if (c3) b2.appendChild(c3);   // 既存で AI につながらないときの答え方
  }
  (function () {
    var b = say('こんにちは！ぼくは冷蔵庫くん🧊\nSchoolParkのことなら、僕に任せて！\n何が知りたい？'), w = document.createElement('div'); w.className = 'sp-reizo-quick-wrap'; w.id = 'spReizoOpening';
    [['🗺️', 'おすすめの場所は？'], ['🏞️', 'ここは何をする場所？'], ['🎯', 'クエストって何？'], ['💎', 'EMUERはどうやって貯める？']].forEach(function (x) { var q = document.createElement('button'); q.type = 'button'; q.className = 'sp-reizo-quick-btn'; q.textContent = x[0] + ' ' + x[1]; q.onclick = function () { ask(x[1]); }; w.appendChild(q); }); b.appendChild(w);
  })();
  function send() { var i = $('spReizoInput'), q = i.value; i.value = ''; ask(q); }
  $('spReizoPanel').querySelector('.sp-reizo-send').onclick = send; $('spReizoPanel').querySelector('.sp-reizo-close').onclick = function () { chat(false); };
  $('spReizoInput').onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); } };
  $('cityReizo').onclick = function () { var on = !$('spReizoPanel').classList.contains('open'); menu(false); chat(on); };
  function guide() {
    window.ReizoTour.register(HELP, [
      { target: '[data-tour=city-map]', label: '歩く・小さな地図', text: '行きたい床を押すと、白い輪の所まで歩きます。パソコンはWASDで移動、矢印キーで見回せます。左上の地図を押すと大きい地図が開き、行きたい場所を選べます。' },
      { target: '[data-tour=city-weather]', label: '天気と時間', text: 'いまの天気と時刻に合わせるか、好きな天気と、朝・昼・夕・夜を選べます。' },
      { target: '[data-tour=city-profile]', label: 'プロフィール', text: '自分で選んだ画像が出ます。押すと、パスポート・履歴・設定・お問い合わせを開けます。画質と歩く速度は「設定」の中です。' },
      { target: '[data-tour=city-emu]', label: 'Emu', text: '押すと、Emu forS に切り替わります。' },
      { target: '[data-tour=city-reizo]', label: '冷蔵庫くん', text: '画面のガイド・質問・依頼は、いつでもここから開けます。' },
      { target: '[data-tour=city-bag]', label: 'カバン', text: 'パスポートとノートが入っています。ノートに書いた知識は、どこかの本棚に本になって現れます。' }
    ], { label: 'SchoolParkCity', brand: 'SchoolPark', auto: false });
  }
  var was = '';   // 見終わったときの案内だけ、City の入口の名前に合わせる
  window.ReizoTour.subscribe(function () { var s = window.ReizoTour.progress(HELP).state; if (s === 'done' && was !== 'done') setTimeout(function () { window.ReizoTour.announce('この画面のガイドを見終わりました。冷蔵庫くんのボタンからいつでも見返せます。'); }, 0); was = s; });

  /* ---- Unity が空けている場所に合わせる（data-hub-hud は位置と表示の有無だけ） ---- */
  function box(el, r, c, square) { var w = r[2] * c.width, s = { left: c.left + r[0] * c.width, top: c.top + r[1] * c.height, width: w, height: square ? w : r[3] * c.height }; for (var k in s) { var v = Math.round(s[k]) + 'px'; if (el.style[k] !== v) el.style[k] = v; } }
  var bk = '', padSeen = '';
  var tour = null;
  function follow() { follow1(); if (window.SPCityTour && tour) window.SPCityTour.poll(tour[0], tour[1], tour[2]); }   // 冷蔵庫くんの案内
  function follow1() {
    if (!frame) return; var v = '', d = null, c = null;
    try { v = frame.contentDocument.documentElement.getAttribute('data-hub-hud') || ''; var u = frame.contentDocument.querySelector('canvas').getBoundingClientRect(); c = { left: u.left, top: u.top, width: u.width, height: u.height }; } catch (e) { /* 読み込み中 */ }
    var key = v + (c ? [c.left, c.top, c.width, c.height].join() : ''); if (key === seen) return; seen = key;
    try { d = JSON.parse(v); } catch (e) { /* まだ無い */ }
    var on = !!(d && d.on && c && d.profile && d.reizo); if (h.hidden === on) h.hidden = !on; tour = [d, c, on];
    if (on && !live2) { live2 = true; SE.level(+(look.se || 2)); SE.start(frame); try { bgmHear(frame.contentDocument); } catch (e) { } bgmTry(); }
    if (!on && c && !live2 && sent.pad !== pad()) try { frame.contentWindow.hubHudSet('pad', pad()); sent.pad = pad(); } catch (e) { /* まだ受け取れない */ }   // 方向キーは、街が見える前から決めた場所に出す
    if (!on && !live2 && (live || own())) push();   // 入る前に、空を先に合わせておく
    if (!on) { document.documentElement.classList.toggle('city-unity-panel', !!(d && d.pn)); menu(false); if (d && d.panel) { help(false); $('spReizoPanel').classList.remove('open'); window.EmuReizoFloat.closeRequest(); } return; }
    document.documentElement.classList.toggle('city-unity-panel', !!d.pn);   /* 2026-12-22 創業者「ログ被ってる」: City の地図・メニューなどが開いている間は、ログを出さない */
    box($('cityProfile'), d.profile, c, true); box($('cityReizo'), d.reizo, c, true); $('cityProfile').style.opacity = d.a; putNote(d, c);
    if (d.weather) box($('cityWeather'), d.weather, c, true); if (d.emu) { box($('cityEmu'), d.emu, c); $('cityEmu').style.height = $('cityReizo').style.height; } SE.sky(d.wx, d.tm, d.air); now = { wx: d.wx, tm: d.tm, q: d.q, sp: d.sp }; if (!d.pad) padSeen = ''; else if (d.pad !== padSeen) { padSeen = d.pad; look.pad = sent.pad = d.pad; keepLook(); } push(); shelve(); ask4(); drawSky(); if (d.bk && d.bk !== bk) { bk = d.bk; tell(bk); }
    if (d.menu) { box($('cityBag'), d.menu, c); $('cityBag').style.height = $('cityReizo').style.height; } $('cityBag').classList.toggle('is-next', !!d.hl); ['map', 'menu'].forEach(function (k) { if (d[k]) box(h.querySelector('[data-tour=city-' + k + ']'), d[k], c); });
    if ($('cityMenu').classList.contains('open')) placeMenu();
  }
  var timer = 0, tick = 0;
  window.SPCityHud = {
    take: function () { var m = {}; try { m = JSON.parse(frame.contentDocument.documentElement.getAttribute('data-hub-hud')) || {}; } catch (e) { } if (!want && /^(MC|NPC)-\d\d[AB]?$/.test(m.who || '')) return { page: 1, act: '', who: m.who };   /* City で話しかけた住民 */ var w = want || { page: 1, act: '' }; want = null; return w; },   // 次に開くページ
    /* 本のパスポートから、名前と写真を変える（同じ場所の親ページ、または City の中の iframe から呼ぶ） */
    openBoard: openBoard, hasPlace: function (n) { return !!n && places().indexOf(n) >= 0; },
    goPlace: function (n) { whenFree(function () { var i = places().indexOf(n); if (i >= 0) try { frame.contentWindow.hubHudSet('go', String(i)); frame.contentWindow.focus(); } catch (e) { console.warn('HUD_GO_FAILED'); } }); },
    openCity: function (k) { menu(false); help(false); if (k === 'contact') help(true); else if (k === 'log') { if (window.SPCityLog && window.SPCityLog.show) window.SPCityLog.show(); } else if (k === 'tree') { drawTree(); open('cityTreeSheet', null); } else openWall(k === 'mybooks'); },   /* 住民の依頼から開く */
    can: function () { return !!opt; }, openEmu: function (k, from) { return !!(opt && opt.emu) && emuOpen(k, from || null) !== false; }, effort: function () { return !!(opt && opt.emu); }, id: function (v) { spid = String(v || '').slice(0, 60); }, editMe: editMe, use: function (o) { opt = o; }, owner: function (on) { var L = $('cityBagSheet').querySelector('.bag-items'), a = L.querySelector('[data-owner]'); if (!on) { if (a) a.remove(); return; } if (a) return; a = node('a', ''); a.dataset.owner = '1'; a.href = '/pass-orders'; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = '<i aria-hidden="true">📮</i><b>送る公式パス</b><small>売れたパスを送る（運営だけに出ます）</small>'; L.appendChild(a); },
    /* o: { load(): {name,avatar,mode}, save(next), logout(), note } */
    start: function (f, o) { frame = f; opt = o; tour = null; if (window.SPCityTour) window.SPCityTour.start(f); shared = null; pullShared(); if (window.SPCityStage) window.SPCityStage.attach(f, o); if (window.SPCityPeers && o && o.stage) window.SPCityPeers.attach(f); seen = ''; sent = {}; put = {}; wallSent = ''; try { bk = JSON.parse(f.contentDocument.documentElement.getAttribute('data-hub-hud')).bk || ''; } catch (e) { bk = ''; } guide(); paint(); ask4(); /* 読み込み中に天気を聞いておき、入った後に空が急に変わらないようにする */ clearInterval(timer); timer = setInterval(follow, 100); evTry = 0; emuWarm(9000); clearInterval(tick); tick = setInterval(function () { if (frame && !h.hidden) { ask4(); if (!document.hidden && Date.now() - sharedAt > 55e3) pullShared(); } }, 6e4); Promise.resolve().then(o.load).then(function (v) { v = v || {}; me = { name: String(v.name || '').slice(0, 30), avatar: safe(v.avatar), mode: v.mode === 'name' || v.mode === 'avatar' ? v.mode : '' }; spid = String(v.id || o.id && o.id() || '').slice(0, 60); paint(); }).catch(function () { /* 読めないときは 👤 のまま */ }); },
    bgm: function () { return { on: !!snd && !snd.paused && ctx.state === 'running', t: snd ? snd.currentTime : 0, d: snd ? snd.duration : 0, gain: vol ? vol.gain.value : 0 }; },
    stop: function () { if (window.SPCityTour) window.SPCityTour.stop(); tour = null; if (window.SPCityStage) window.SPCityStage.detach(); if (window.SPCityPeers) window.SPCityPeers.detach(); emuShut(); live2 = false; bgmTry(); SE.stop(); clearInterval(timer); clearInterval(tick); frame = null; h.hidden = true; menu(false); help(false); shut(false); $('spReizoPanel').classList.remove('open'); if (window.ReizoTour) window.ReizoTour.enter(null); if (window.EmuReizoFloat) window.EmuReizoFloat.closeRequest(); }
  };
})();
