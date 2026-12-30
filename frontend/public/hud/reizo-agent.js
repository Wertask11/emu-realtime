/* 冷蔵庫くんのエージェント（2026-12-21 創業者「冷蔵庫くんに話しておすすめのスポットを教えてもらったり、頼む画面で自分の代わりに City を移動して能動的に作業してくれる AI エージェントにして」）。
   ・聞く: 今の Emu と同じ AI（/api/reizo/chat、3443 は 3444 の今の Emu サーバー経由）。City の場所の一覧を参考として添え、答えに出た場所は「ここへ行く」で移動できる
   ・頼む: 冷蔵庫くんが City の中を移動しながら、実際に見て・調べて、結果を持ち帰る。移動は City の「場所へ移動」（指輪と同じ仕組み）
   ・本人の代わりに決めないこと: 依頼を受ける・終える、支払い、投稿、知恵を使う水やり は、最後のボタンを本人が押す（冷蔵庫くんは画面を開いて待つだけ）
   ・場所の説明は interact_v2_1.json（設計の展示・設備の一覧）から。住民の台詞は作らない（ここは冷蔵庫くんの言葉。既存 Emu の冷蔵庫くんと同じ話し方） */
(function () {
  'use strict';
  if (window.SPReizoAgent) return;
  /* City の場所（指輪と同じ「場所の名前」に合うものだけを使う）。text は設計の一覧にある「できること」 */
  var SPOTS = [
    { k: 'stage', re: /^Sol｜大階段/, name: 'Sol の大階段', text: '発表・イベント・討論の場所だよ。催しのときは大きなスクリーンが降りてくるんだ', words: /大階段|ステージ|発表|イベント|セミナー|催し|討論/ },
    { k: 'solhall', re: /^Sol｜1F 大ホール/, name: 'Sol の 1F 大ホール', text: '依頼ボード（住民の依頼）・総合案内・イベントの掲示（カレンダー）があるよ', words: /依頼ボード|クエスト壁|総合案内|掲示|カレンダー|ポータル|Portal|大ホール|入口/ },
    { k: 'tree', re: /^eS｜1F 知恵の樹/, name: 'eS の知恵の樹', text: '本に書いてあることをやってみて「やってみた」を押すと知恵になって、この木に水をやれるよ', words: /知恵の樹|知恵の木|水やり|水をや/ },
    { k: 'books', re: /^eS｜2F 本の回廊/, name: 'eS の本の回廊', text: 'みんなが届けた知識が、本になって並ぶ本棚だよ', words: /本棚|本の回廊|回廊|本を/ },
    { k: 'glass', re: /^eS｜ページシェル・ガラスホール/, name: 'eS のガラスホール', text: '新着・おすすめ・今月のテーマの知識を、まとめて読めるホールだよ', words: /ガラスホール|新着|おすすめの書架/ },
    { k: 'read', re: /^eS｜読書棟/, name: 'eS の読書棟', text: '書き手のプロフィールや、募集の掲示板があるよ', words: /読書棟|書き手|募集/ },
    { k: 'story', re: /^eS｜SchoolPark棟/, name: 'eS の SchoolPark棟', text: 'SchoolPark の物語が始まる場所（Quest #000）だよ', words: /SchoolPark棟|物語|Quest ?#?000/ },
    { k: 'sky', re: /^Sol｜SKYデッキ/, name: 'Sol の SKY デッキ・星のドーム', text: '星空を見上げられる、いちばん上の場所だよ', words: /星|SKY|スカイ|ドーム|空/ },
    { k: 'roof', re: /^Sol｜屋上庭園/, name: 'Sol の屋上庭園', text: '屋上の庭。City を見わたせるよ', words: /屋上|庭園|見わた|景色/ },
    { k: 'play', re: /^Sol｜PLAY/, name: 'Sol の PLAY ドーム', text: 'ゲームの台がある棟だよ', words: /PLAY|ゲーム|遊/ },
    { k: 'connect', re: /^Sol｜CONNECT/, name: 'Sol の CONNECT カフェ', text: 'たまり場がある棟だよ', words: /CONNECT|カフェ|たまり場|対話|話せる/ },
    { k: 'fountain', re: /^Sol｜水辺の広場/, name: 'Sol の水辺の広場', text: '噴水のある広場だよ', words: /噴水|広場|水辺/ },
    { k: 'pond', re: /^eS｜西の池/, name: 'eS の西の池', text: '池のほとりの静かな場所だよ', words: /池|静か/ }
  ];
  var VISIT = 'sp_city_reizo_visit_v1';
  function visits() { try { return JSON.parse(localStorage.getItem(VISIT)) || {}; } catch (e) { return {}; } }
  function visited(k) { var v = visits(); v[k] = Date.now(); try { localStorage.setItem(VISIT, JSON.stringify(v)); } catch (e) { } }
  var U = null;   // city-hud.js が渡す道具: places() say(text,mine) card() go(i) tree() emu(k) sky() ai(body) log()
  function spotIndex(s) { var P = U.places(); for (var i = 0; i < P.length; i++) if (s.re.test(P[i])) return i; return -1; }
  function known() { return SPOTS.filter(function (s) { return spotIndex(s) >= 0; }); }
  function find(text) { return known().filter(function (s) { return s.words.test(text) || text.indexOf(s.name.replace(/^(Sol|eS) の/, '')) >= 0; }); }
  /* おすすめ: まだ連れて行っていない場所を先に。夜は星、雨や嵐は屋内、朝は外の広場 */
  function recommend(n) {
    var sky = U.sky(), v = visits(), L = known();
    function score(s) { var x = v[s.k] ? -Math.min(5, (Date.now() - v[s.k]) / 864e5) : 3; if (sky.tm === 'night' && s.k === 'sky') x += 3; if ((sky.wx === 'rain' || sky.wx === 'storm' || sky.wx === 'snow') && /fountain|pond|roof/.test(s.k)) x -= 4; if (sky.tm === 'morning' && /fountain|roof/.test(s.k)) x += 1; if (/stage|tree|books/.test(s.k)) x += 1; return x; }
    return L.map(function (s, i) { return { s: s, x: score(s) + i * 1e-3 }; }).sort(function (a, b) { return b.x - a.x; }).slice(0, n || 3).map(function (o) { return o.s; });
  }
  /* 答えの下に「ここへ行く」 */
  function chips(list) {
    if (!list.length) return null; var w = document.createElement('div'); w.className = 'sp-reizo-quick-wrap';
    list.slice(0, 4).forEach(function (s) { var b = document.createElement('button'); b.type = 'button'; b.className = 'sp-reizo-quick-btn'; b.textContent = '🚶 ' + s.name + ' へ行く'; b.onclick = function () { run('go', s); }; w.appendChild(b); });
    return w;
  }
  /* ---- 頼む: 作業カード（何をしているかを 1 行ずつ。本当にしたことだけを書く） ---- */
  var job = null;
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function Job(title) {
    var c = U.card(title), me = { c: c, off: false, step: function (t) { if (me.off) throw Error('STOP'); var li = document.createElement('li'); li.textContent = t; c.list.appendChild(li); c.scroll(); if (me.last) me.last.classList.add('done'); me.last = li; return sleep(650); }, done: function (t) { if (me.last) me.last.classList.add('done'); me.last = null; c.stop.remove(); var p = document.createElement('p'); p.className = 'ra-out'; p.textContent = t; c.box.appendChild(p); c.scroll(); job = null; return p; } };
    c.stop.onclick = function () { me.off = true; c.stop.remove(); var p = document.createElement('p'); p.className = 'ra-out'; p.textContent = 'わかった、ここでやめるね。'; c.box.appendChild(p); job = null; };
    if (job) job.off = true; job = me; return me;
  }
  function act(box, label, fn) { var b = document.createElement('button'); b.type = 'button'; b.className = 'sp-reizo-quick-btn ra-act'; b.textContent = label; b.onclick = fn; box.appendChild(b); return b; }
  async function moveTo(j, s) {
    var i = spotIndex(s); if (i < 0) throw Error('NO_SPOT');
    await j.step(s.name + ' へ向かっているよ…'); U.go(i); visited(s.k); await sleep(900); await j.step(s.name + ' に着いたよ。' + s.text + '。');
  }
  var TASKS = {
    /* おすすめの場所を 3 つ選んで、1 つ目へ連れて行く */
    tour: async function () {
      var j = Job('おすすめの場所へ案内'), r = recommend(3); if (!r.length) return j.done('いまは City の場所の一覧が読めないみたい。少し待ってから、もう一度頼んでね。');
      await j.step('City の場所と、天気・時間を見ているよ…'); await j.step('おすすめは ' + r.map(function (s) { return s.name; }).join('、') + ' だよ。');
      await moveTo(j, r[0]); var out = j.done('ほかの場所にも行けるよ。'); var w = document.createElement('div'); w.className = 'sp-reizo-quick-wrap'; r.slice(1).forEach(function (s) { act(w, '🚶 ' + s.name + ' へ行く', function () { run('go', s); }); }); out.appendChild(w);
    },
    /* 指定の場所へ */
    go: async function (s) { var j = Job(s.name + ' へ'); await moveTo(j, s); j.done('ほかにも頼みたいことがあったら言ってね。'); },
    /* 新しい知識を探す: ガラスホールへ行き、City のログ（Emu に届いた知識）を見て、読む画面を開けるようにする */
    knowledge: async function () {
      var j = Job('新しい知識を探す'), g = SPOTS.filter(function (s) { return s.k === 'glass'; })[0]; if (spotIndex(g) >= 0) await moveTo(j, g);
      await j.step('Emu に届いた新しい知識を調べているよ…'); var L = await U.log(); if (L === null) return j.done('この見本の画面では、届いた知識の記録が読めないんだ。3443 の確認用の画面なら調べられるよ。');
      var P = L.filter(function (i) { return i.kind === 'post'; }).slice(0, 3); if (!P.length) return j.done('いまは新しく届いた知識が見つからなかったよ。');
      var out = j.done('新しく届いた知識が ' + P.length + ' つあったよ。\n' + P.map(function (i) { return '・「' + i.title + '」（' + (i.mine ? 'あなた' : i.name ? i.name + ' さん' : 'SchoolPark の住民') + '）'; }).join('\n'));
      var w = document.createElement('div'); w.className = 'sp-reizo-quick-wrap'; out.appendChild(w); if (U.emu) act(w, '📖 Emu の「知識を読む」を開く', function () { U.emu('home'); });
    },
    /* 知恵の樹へ行き、水やりの画面を開いて待つ（知恵を使うのは本人） */
    water: async function () {
      var j = Job('知恵の樹の水やり'), t = SPOTS.filter(function (s) { return s.k === 'tree'; })[0]; if (spotIndex(t) >= 0) await moveTo(j, t);
      await j.step('手元の知恵を数えているよ…'); var n = U.wisdom(); var out = j.done(n ? '水をやれる知恵が ' + n + ' つあるよ。水をやるかどうかは、あなたが決めてね。' : 'いま水をやれる知恵はないみたい。本を開いて、やってみたことに「やってみた」を押すと知恵になるよ。');
      var w = document.createElement('div'); w.className = 'sp-reizo-quick-wrap'; out.appendChild(w); act(w, '🌳 水やりの画面を開く', function () { U.tree(); });
    },
    /* 大階段の様子 */
    stage: async function () {
      var j = Job('大階段の様子を見る'), s = SPOTS.filter(function (x) { return x.k === 'stage'; })[0]; if (spotIndex(s) >= 0) await moveTo(j, s);
      await j.step('いまの催しを確かめているよ…'); var S = window.SPCityStage, e = S && S.state() && S.state().event, on = e && e.state === 'live';
      var out = j.done(on ? 'いま「' + e.title + '」をやっているよ。👀 ' + S.state().viewers + ' 人が見ているよ。' : 'いまは開いている催しはないよ。あなたが催しを始めることもできるよ。');
      if (S) { var w = document.createElement('div'); w.className = 'sp-reizo-quick-wrap'; out.appendChild(w); act(w, on ? '🎤 ステージを見る' : '🎤 ステージの窓を開く', function () { S.open(); }); }
    },
    /* City のログをまとめる */
    log: async function () {
      var j = Job('City の様子をまとめる'); await j.step('左下のログを読んでいるよ…'); var L = await U.log(); if (L === null) return j.done('この見本の画面では、ログが読めないんだ。');
      var c = { in: 0, post: 0, quest: 0 }; L.forEach(function (i) { if (c[i.kind] !== undefined && !i.mine) c[i.kind]++; });
      j.done('最近の City は、来た人 ' + c.in + ' 人・届いた知識 ' + c.post + ' つ・終わった依頼 ' + c.quest + ' つだよ。' + (c.post ? '\n知識は「新しい知識を探す」で一緒に見に行けるよ。' : ''));
    }
  };
  var MENU = [['tour', '🗺️ おすすめの場所に連れて行って'], ['knowledge', '📚 新しい知識を探してきて'], ['water', '🌳 知恵の樹で水やりの準備をして'], ['stage', '🎤 大階段の様子を見てきて'], ['log', '📝 City の様子をまとめて']];
  function run(k, arg) { var f = TASKS[k]; if (!f) return; f(arg).catch(function (e) { if (e && e.message === 'STOP') return; if (job) job.done('うまくできなかったよ。もう一度頼んでみてね。'); }); }
  /* 頼む: 書いた言葉から、できる作業を選ぶ。合わないときは AI に聞いて、出てきた場所へ行けるようにする */
  function route(q) {
    var f0 = find(q); if (f0.length && /行|連れ|移動|向か|案内/.test(q) && !/様子|見てきて/.test(q)) return ['go', f0[0]];
    if (/おすすめ|案内|どこ.*(行|いい)|連れて|散歩|まわ/.test(q) && !f0.length) return ['tour'];
    if (/水やり|水をや|知恵の(樹|木)/.test(q)) return ['water'];
    if (/知識|投稿|新着|本を探/.test(q)) return ['knowledge'];
    if (/大階段|ステージ|催し|イベント|セミナー/.test(q)) return ['stage'];
    if (/ログ|様子|だれ|誰|みんな/.test(q)) return ['log'];
    if (f0.length && /見て/.test(q)) return ['go', f0[0]];
    return null;
  }
  /* 2026-12-25 創業者「冷蔵庫くんの情報が古い」: 住民（NPC）の依頼は、今の Emu のクエストとは別のもの。どこにだれがいるかは言わない */
  function people(q) {
    if (!/(NPC|ＮＰＣ|住民|キャラ|住人)/i.test(q) || !/(依頼|クエスト|頼み|たのみ|話|受け|報酬|欠片|チケット)/.test(q)) return '';
    return '住民の依頼は、City にいる住民から直接受けられるよ🧊\n\n1. 住民に近づいて「話しかける」を押す（PC は E キー、スマホはボタンを押す）\n2. 「依頼を受ける」を押す\n3. 「終わりの条件」のとおりにやってみる（知識を届ける・本の「やってみた」・水やり・ログの👏など）\n4. もう一度話しかけて「終わったか確かめる」を押すと、報酬がもらえるよ\n\n依頼は全部で30件。報酬は欠片か住民チケット。欠片は4つで住民チケット1枚になるよ。朝だけ・夜だけの依頼もあるよ。\n今の Emu の「クエスト」とは別のものだよ。';
  }
  /* City の場所を参考に添えて、今の Emu と同じ AI に聞く（1000 字まで） */
  var FLOORS = '【eS】ガラスホール:知識を読む（新着・おすすめ・今月のテーマ・役に立った）／1F:知恵の樹（水やり）・価値の波及ウォール（本と価値のグラフ）・ガラス共創室（Knowledge Lab）／2F:Knowledge Text の本棚・閲覧席／3F:分類の書架（Knowledge Lab）／4F:掛け合わせ卓・研究成果ギャラリー・星空ドーム／読書の塔:書き手のプロフィール・書き手になる窓口・募集の掲示板・回答の机／星見の館:特集展示・テーマ展示の回廊・季節の特集／段々の庭:知識を届ける窓口・書き物の机／水辺の工房:分野別展示／SchoolPark棟:SchoolPark 物語(Quest000)・EMUER 論文・理念と年内目標／本の回廊／外:西の池\n【Sol】1F WELCOME:依頼ボード(住民の依頼)・総合案内(テンポ)・ギルドの門(LEARN/WORK/PLAY/CONNECT)・イベントの掲示／大階段:ステージ(発表・イベント・討論)／2F DISCOVERY:知恵ライブラリ・探究ラボ・探究の展示ケース／3F CREATION:WIL 職業体験ブース・共同プロジェクト室・成果発表室／4F HORIZON:DAO 円卓（お問い合わせ）／LEARN棟:段床教室／WORK棟:制作の工房・冷蔵庫くんに頼む窓口／PLAY ドーム:ゲームの台・冒険のスタート門／CONNECT棟:たまり場／CONNECT カフェ／SKY デッキ・星のドーム／屋上庭園／外:水辺の広場';
  function context(q) {
    var L = known(); if (!L.length) return q.slice(0, 1000);
    /* 2026-12-22 創業者「冷蔵庫くんの情報が古い」: 今の Emu の答えの元には、前の City（お店に入る・上の「遊ぶ」から開く）が残っている。
       新しい City のことは、ここに書いたことだけを使うように頼む（既存の答えの元は変えない） */
    var c = '【参考：いまは新しい SchoolParkCity（3Dの街。Sol と eS の2つの建物）の中にいます。City のことは、この参考だけを使って答えてください。前の City の説明（公式店舗・THE FIELD STORE に歩いて入る、上の「遊ぶ」から開く など）は今の City には当てはまりません。ゲームは Sol の PLAY ドームの「ゲームの台」から開きます。住民の依頼は、City にいる住民に話しかけて受けます（30件。今の Emu のクエストとは別）。知恵は本の「やってみた」で増えます。行ける場所】' + L.map(function (s) { return s.name + '（' + s.text.replace(/だよ|よ$|んだ$/g, '') + '）'; }).join('／');
    /* 2026-12-22 創業者「なんか少なない？」: 歩いて行ける場所（13か所）だけでなく、建物・階ごとの施設を渡す。
       今の Emu の冷蔵庫くんは1回の質問が 1000 字までなので（通信は変えない）、施設や階を聞かれたときだけ、この短い一覧に差し替える */
    if (/一覧|施設|全部|すべて|フロア|[0-9０-９一二三四]階|[1-4]F|何がある|なにがある|どんな場所|どこに/.test(q)) c = '【参考：いまは新しい SchoolParkCity（Sol と eS の2つの建物）の中にいます。City のことはこの参考だけを使ってください（前の City の公式店舗などは今はありません）。施設や階を聞かれたら、建物と階ごとに短く全部挙げてください】' + FLOORS;
    /* 質問は最後まで必ず送る（1000 字まで入力できるのに、401 字目から届いていなかった。2026-12-28 監査 A1-011）。参考は、残りの字数に収まる分だけ添える */
    q = q.slice(0, 1000); var rest = 1000 - q.length - 6;
    return rest < 120 ? q : c.slice(0, rest) + '\n【質問】' + q;
  }
  window.SPReizoAgent = {
    use: function (u) { U = u; },
    menu: function (box) { MENU.forEach(function (m) { act(box, m[1], function () { run(m[0]); }); }); },
    request: function (q) { var r = route(q); if (r) { run(r[0], r[1]); return true; } return false; },
    people: people, context: context, chips: function (text) { return chips(find(text)); }, recommend: recommend, run: run,
    busy: function () { return !!job; },
    /* 集まりの場所（city-log.js）へ移る。City にその場所が無いときは false */
    goSpot: function (k) { var s = SPOTS.filter(function (x) { return x.k === k; })[0]; if (!U || !s || spotIndex(s) < 0) return false; U.go(spotIndex(s)); visited(k); return true; },
    goStage: function () { var s = SPOTS.filter(function (x) { return x.k === 'stage'; })[0]; if (U && spotIndex(s) >= 0) { U.go(spotIndex(s)); visited('stage'); } }
  };
})();
