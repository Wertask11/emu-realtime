/* はじめての冒険 ⑥〜⑰（12/1 オーナー。docs/plans/09-onboarding-and-missions.md）。
   本物の画面を開いて、押すところを光らせ（枠の中の画面も）、押されたら次へ。
   投稿・役に立った・応援はサーバーの数で確かめる。見つからない・うまく動かないときは、しばらくして「つぎへ」が出る（止まらない）。 */
(function () {
  'use strict';
  var OB = window.EmuOnboarding;
  if (!OB) return;
  var T = OB.tools, w = window, d = document;

  /* ── 枠（iframe）の中も含めて探す ── */
  function docs() {
    var out = [d];
    (function walk(doc) {
      Array.prototype.forEach.call(doc.querySelectorAll('iframe'), function (f) {
        try { var cd = f.contentDocument; if (cd && cd.body && isShown(f)) { out.push(cd); walk(cd); } } catch (e) {}
      });
    })(d);
    return out;
  }
  function isShown(el) { var r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; }
  /* q: CSS の選び方（文字列）か { sel, text:RegExp } */
  function find(q) {
    var list = Array.isArray(q) ? q : [q];
    var ds = docs();
    for (var i = 0; i < list.length; i++) {
      var it = typeof list[i] === 'string' ? { sel: list[i] } : list[i];
      for (var j = ds.length - 1; j >= 0; j--) {
        var els = ds[j].querySelectorAll(it.sel || 'button,a,[role=button],[role=tab]');
        for (var k = 0; k < els.length; k++) {
          var e = els[k];
          if (!isShown(e)) continue;
          if (it.text && !it.text.test((e.textContent || '') + ' ' + (e.getAttribute('aria-label') || ''))) continue;
          if (it.enabled && e.disabled) continue;
          return e;
        }
      }
    }
    return null;
  }
  /* 光らせる場所（枠の中の要素は、枠の位置を足す） */
  function rectProxy(target) {
    return { getBoundingClientRect: function () {
      var r = target.getBoundingClientRect(), x = r.left, y = r.top, win = target.ownerDocument.defaultView;
      while (win && win.frameElement) { var fr = win.frameElement.getBoundingClientRect(); x += fr.left; y += fr.top; win = win.parent; }
      return { left: x, top: y, width: r.width, height: r.height };
    } };
  }
  /* 押されるのを待つ（どの枠でも。target の中を押したら） */
  function clicked(getTarget) {
    return new Promise(function (resolve) {
      var hooked = new Set(), done = false;
      function hook(doc) {
        if (hooked.has(doc)) return; hooked.add(doc);
        doc.addEventListener('click', function (e) { if (done) return; var t = getTarget(); if (t && e.target && t.contains && t.contains(e.target)) { done = true; setTimeout(function () { resolve(true); }, 250); } }, true);
      }
      (function poll() { if (done) return; docs().forEach(hook); setTimeout(poll, 700); })();
    });
  }
  /* 1つの手順：言う → 光らせる → 押す／できた を待つ。escapeMs たったら「つぎへ」を出す */
  async function guide(o) {
    /* 押されるのを待つのは最初から（画面を開いているあいだに押されても取りこぼさない） */
    var clickP = o.find && o.until !== 'signal' ? clicked(function () { return find(o.find); }) : null;
    if (o.open) { try { o.open(); } catch (e) {} await T.sleep(o.openWait || 900); }
    var target = null;
    var foundWait = T.waitFor(function () { target = find(o.find); return target; }, 15000);
    var escape = new Promise(function (r) { setTimeout(function () { r('escape'); }, o.escapeMs || 40000); });
    var helpNow = false;
    /* 押してもらうときは、冷蔵庫くんは小さく・押すところのそばへ（12/1 夜 オーナー「ガイドの時みたいに」） */
    var says = T.say({ step: o.step, text: o.text, mode: 'guide', actions: [], wait: (async function () {
      var t = o.find ? await foundWait : null;
      if (t) T.point(rectProxy(t));
      var signals = [];
      if (clickP) signals.push(clickP);
      if (o.signal) signals.push(T.waitFor(o.signal, 0));
      if (!signals.length) return 0;
      var r = await Promise.race(signals.concat([escape.then(function () { helpNow = true; return new Promise(function () {}); })]));
      return r;
    })() });
    /* 「うまくいかない？」を出す */
    var esc = escape.then(function () {
      if (!helpNow) return;
      var box = d.querySelector('#obCoach .ob-actions'); if (!box || box.querySelector('[data-ob-escape]')) return;
      var b = d.createElement('button'); b.type = 'button'; b.setAttribute('data-ob-escape', ''); b.textContent = 'うまくいかないときは、つぎへ ›';
      b.onclick = function () { escaped = true; };
      box.appendChild(b);
    });
    var escaped = false;
    await Promise.race([says, T.waitFor(function () { return escaped; }, 0)]);
    T.point(null);
    return !escaped;
  }
  /* サーバーの数（ミッションの n）が増えたら */
  async function countOf(id) { try { var m = await T.api('/me'); var x = (m.missions || []).find(function (v) { return v.id === id; }); return x ? x.n : 0; } catch (e) { return -1; } }
  function grew(id, base) { var last = 0; return function () { if (Date.now() - last < 4000) return false; last = Date.now(); countOf(id).then(function (n) { if (n > base) grew['_' + id] = true; }); return !!grew['_' + id]; }; }
  function call(name) { var f = w[name]; if (typeof f === 'function') { var a = [].slice.call(arguments, 1); return f.apply(w, a); } }
  async function nice(text) { await T.say({ step: '', text: text, actions: [{ label: 'つぎへ ›', primary: true }] }); }
  function giftBox(amount, line) {
    return new Promise(function (resolve) {
      T.sfx.gift();
      var g = d.createElement('div'); g.className = 'ob-gift'; g.setAttribute('role', 'dialog');
      g.innerHTML = '<div class="box"><div style="font-size:42px">🎁</div><div style="font-weight:700;margin:6px 0">冷蔵庫くんからプレゼント</div><div class="big">+' + amount + ' EMUER</div><p style="margin:8px 0 14px;color:#6b5a48">' + line + '</p><div class="ob-actions" style="justify-content:center"><button class="primary" type="button">ありがとう！</button></div></div>';
      d.body.appendChild(g); g.querySelector('button').onclick = function () { g.remove(); resolve(); };
    });
  }
  function isPhone() { return matchMedia('(max-width: 760px)').matches; }

  var CH = OB.chapters;

  /* ⑥ 投稿：「冷蔵庫くんと話して書く」を使ってもらう（12/1 オーナー）。
     先に「知識を読む」を出して、読み込み終わるのを待つ（前は真っ白のまま話しはじめていた） */
  async function feedReady() {
    call('showEmuFeed');
    await T.waitFor(function () { var f = d.getElementById('emuKnowledgeFrame'); return !f || f.dataset.ready === 'true'; }, 10000);
    await T.sleep(600);
  }
  CH.push({ step: 's06', run: async function () {
    await feedReady();
    var base = await countOf('post1');
    await T.say({ step: '⑥ 知識を届ける', text: 'ここが<b>知識を読む</b>。<br>みんなの「やってみた」が並んでいるよ。' });
    await T.say({ step: '⑥ 知識を届ける', text: 'きみも、ひとつ届けてみよう。<br>大きな話じゃなくていいよ。あいさつでも、最近やってみたことでも。' });
    await guide({ step: '⑥ 知識を届ける', text: '<b>「＋ 知識を届ける」</b>を押してみて。', open: feedReady, openWait: 200, find: ['[data-compose]'], escapeMs: 40000 });
    await guide({ step: '⑥ ぼくと話して書く', text: '書くのがむずかしかったら、ぼくと話しながら書けるよ。<br><b>「冷蔵庫くんと話して書く」</b>を押して、話しかけてみて。話したことを、投稿の形にまとめるね。',
      find: [{ text: /話して書く/ }], escapeMs: 40000 });
    await guide({ step: '⑥ 届ける', text: 'まとまったら、<b>「知識を届ける」</b>で送ってね。', until: 'signal', signal: grew('post1', base), escapeMs: 150000 });
    await nice('とどいたよ！<br>きみの言葉が、だれかの「やってみよう」になるかもしれないね。');
  } });

  /* ⑦ 役に立った */
  CH.push({ step: 's07', run: async function () {
    await guide({ step: '⑦ 役に立った', text: 'つぎは、だれかの投稿に<b>🫶「役に立った」</b>をおくってみよう。<br>読んで「いいな」と思ったら押す。書いた人にちゃんと届くよ。', open: function () { call('showEmuFeed'); },
      find: [{ sel: '[data-react="good"]', enabled: true }] });
    await nice('おくれた！🫶 「役に立った」は、書いた人の大きな元気になるんだ。');
  } });

  /* ⑧ 応援（EMUER が無い → 冷蔵庫くんから 100 → 応援してみる） */
  CH.push({ step: 's08', run: async function () {
    await T.say({ step: '⑧ 応援', text: 'もう1つ。投稿に<b>💐「応援」</b>もできるよ。EMUER（この街のお金）を書いた人に贈るんだ。<br>……あれ？きみ、まだ EMUER を持っていないね。' });
    var gave = true;
    try { await T.api('/gift', { kind: 'gift100' }); } catch (e) { if (e && e.status === 429) gave = false; }
    if (!gave) {
      /* ゲストのプレゼントは、同じ回線から1日に3回まで（作り直してもらい直すのを防ぐ） */
      await T.say({ step: '⑧ 応援', text: 'ごめんね、きょうはプレゼントを配りすぎちゃった…。<br>応援は、EMUER がたまったら<b>💐</b>からできるよ。つぎへ行こう！' });
      return;
    }
    await giftBox(100, 'とくべつに、ぼくから 100 EMUER をあげる！<br>これで応援してみよう。');
    try { if (typeof w.emuerV2RefreshBalance === 'function') w.emuerV2RefreshBalance(); } catch (e) {}
    var base = await countOf('cheer3');
    await guide({ step: '⑧ 応援してみよう', text: '光っている<b>💐「応援」</b>を押して、贈る数を選んでね（1 EMUER からでOK）。', open: function () { call('showEmuFeed'); },
      find: ['[data-cheer]'], until: 'signal', signal: grew('cheer3', base), escapeMs: 70000 });
    await nice('とどいた！💐 応援は、知識を書いた人への「ありがとう」のしるしだよ。');
  } });

  /* ⑨ ナレッジラボ：分野 → 知識を探す → 研究に使う → くらべる */
  CH.push({ step: 's09', run: async function () {
    await T.say({ step: '⑨ ナレッジラボ', text: 'つぎは<b>Knowledge Lab（ナレッジラボ）</b>。<br>ちがう人の経験を2〜3こ重ねると、自分だけの答えが見えてくる研究所だよ。' });
    await guide({ step: '⑨ 分野を選ぶ', text: '好きな分野・気になる分野を<b>2〜3こ</b>選んで、<b>「関連する知識を探す」</b>を押してね。', open: function () { call('openEmuKnowledgeLab', 'research'); }, openWait: 1800,
      find: [{ sel: '#researchFind button[type=submit]' }] });
    await guide({ step: '⑨ 研究に使う', text: '出てきた知識を読んで、気になったものの<b>「研究に使う」</b>を押そう（2つ以上）。', find: [{ sel: '[data-source]', text: /研究に使う/ }], escapeMs: 50000 });
    await guide({ step: '⑨ 研究してみる', text: '選べたら<b>「選んだ知識を比較する」</b>を押してみよう。共通点とちがいが並ぶよ。それが研究のはじまり！', find: ['#compareSources'],
      until: 'signal', signal: function () { var c = find('#comparison'); return c && !c.hidden; }, escapeMs: 50000 });
    await nice('いい研究！🔬 ちがう経験をくらべると、ひとりでは気づけないことが見えるんだ。');
  } });

  /* ⑩ ナレッジラボ：かけ合わせる */
  CH.push({ step: 's10', run: async function () {
    await guide({ step: '⑩ かけ合わせる', text: 'ナレッジラボには<b>「掛け合わせる」</b>もあるよ。<br>スイッチをオンにして、知識を枠に入れて<b>「混ぜる ⚗️」</b>。新しい発見が生まれるかも！', open: function () { call('openEmuKnowledgeLab', 'mix'); }, openWait: 1800,
      find: [{ sel: '#mixGo', enabled: true }, { sel: '[data-tour="mix-toggle"]' }], escapeMs: 60000 });
    await nice('混ざった！⚗️ 知識は、かけ合わせるほど強くなる。');
  } });

  /* ⑪ ナレッジテキスト：選んで「役に立った」 */
  CH.push({ step: 's11', run: async function () {
    await guide({ step: '⑪ ナレッジテキスト', text: 'こっちは<b>Knowledge Text</b>。学校では教わらない「生きる知識」の教科書だよ。<br>どれか1つ選んで読んで、<b>🫶「役に立った」</b>を押してみよう。', open: function () { call('openSpRoom', '/admin/room1/index.html', 'Knowledge Text'); }, openWait: 1800,
      find: [{ sel: '#r1Helpful', enabled: true }], until: 'signal', signal: function () { var b = find('#r1Helpful'); return b && /押しました/.test(b.textContent); }, escapeMs: 70000 });
    await nice('ありがとう！📘 読んで役に立ったら、こうして伝えてね。');
  } });

  /* ⑫ 知識を試す：ギルドホール → LEARN → #001 → やってみる */
  CH.push({ step: 's12', run: async function () {
    await T.say({ step: '⑫ 知識を試す', text: '知識は、読むだけじゃなくて<b>試してこそ</b>！<br><b>ギルドホール</b>に行ってみよう。' });
    await guide({ step: '⑫ ギルドホール', text: '光っている<b>「ギルド」</b>から入ってね。', open: function () { call('showEmuPractice'); },
      find: [{ sel: '[data-tour="guild-entry"] button' }, { sel: '[data-tour="guild-entry"]' }], escapeMs: 30000 });
    await guide({ step: '⑫ LEARN', text: '<b>LEARN</b>（学ぶギルド）を押そう。', find: [{ text: /LEARN/ }], escapeMs: 30000 });
    await guide({ step: '⑫ #001', text: '<b>#001 Emu の知識</b>を開いて、<b>「やってみる」</b>を押してみよう。', find: [{ text: /^\s*やってみる\s*$/ }, { text: /#001/ }], escapeMs: 60000 });
    await nice('挑戦スタート！🧪 やってみたことは、知恵になって残るよ。');
  } });

  /* ⑬ 知恵ライブラリ */
  CH.push({ step: 's13', run: async function () {
    await guide({ step: '⑬ 知恵ライブラリ', text: 'ここが<b>知恵ライブラリ</b>。きみがやってみて「わかったこと」が、知恵として本棚に並ぶ場所だよ。<br><b>自分が出したもの</b>を見てみよう。', open: function () { call('showEmuWisdom'); }, openWait: 1500,
      find: [{ text: /自分|わたし|マイ|あなた/ }], escapeMs: 25000 });
    await nice('ここに、きみの知恵がたまっていく。📚 たくさん育てようね。');
  } });

  /* ⑭ SchoolPark City：歩く・操作・見方 */
  CH.push({ step: 's14', run: async function () {
    var moved = 0, hooked = new Set();
    function count(e) { if (e.type === 'keydown' && !/^(Arrow|w|a|s|d|W|A|S|D)/.test(e.key)) return; moved++; }
    var watch = setInterval(function () { docs().forEach(function (doc) { if (hooked.has(doc)) return; hooked.add(doc); doc.addEventListener('keydown', count, true); doc.addEventListener('pointerdown', function (e) { if (e.target && e.target.tagName === 'CANVAS') count(e); }, true); }); }, 600);
    await guide({ step: '⑭ SchoolPark City', text: 'さいごの場所、<b>SchoolPark City</b>！街を歩いてみよう。<br><b>「3Dの街へ入る」</b>を押してね。', open: function () { call('showEmuCity'); }, openWait: 1600,
      find: [{ text: /3Dの街へ入る/ }], escapeMs: 30000 });
    await guide({ step: '⑭ 歩く・見る', text: isPhone()
      ? '<b>左下のスティック</b>で歩くよ。<b>画面をなぞる</b>と見まわせる。お店や屋台に近づくと、ボタンが出るよ。少し歩いてみよう！'
      : '<b>W A S D（または矢印キー）</b>で歩く、<b>ドラッグ</b>で見まわす。<b>床をクリック</b>するとそこまで歩くよ。お店や屋台に近づくとボタンが出る。少し歩いてみよう！',
      until: 'signal', signal: function () { return moved >= 4; }, escapeMs: 45000 });
    clearInterval(watch);
    await nice('じょうず！🏙️ 夜は縁日の屋台、12月はイルミネーションも見られるよ。');
  } });

  /* ⑮ 冷蔵庫くんのステッカー・マイCity */
  CH.push({ step: 's15', run: async function () {
    await T.say({ step: '⑮ マイCity', text: 'City には<b>マイCity</b>（きみの部屋）もあるんだ。<br>公式ショップで<b>冷蔵庫くんのステッカー</b>や置物を買って、部屋にかざれるよ。EMUER は、さっきのプレゼントや毎日のログインでたまる。' });
    await guide({ step: '⑮ マイCity', text: 'メニューの<b>「マイCity」</b>（部屋）をのぞいてみよう。', find: [{ text: /マイCity|マイシティ|部屋/ }], escapeMs: 30000 });
    await nice('自分だけの部屋を、少しずつ育てていこう。🏠');
  } });

  /* ⑯ 冷蔵庫くんに聞く */
  CH.push({ step: 's16', run: async function () {
    await guide({ step: '⑯ 冷蔵庫くんに聞く', text: 'こまったら、いつでも<b>ぼくに聞いて</b>！<br>「冷蔵庫くん」を開いて<b>「聞く」</b>から、なにか1つ質問してみよう（例：「EMUERってなに？」）。', open: function () { call('spReizoOpen'); }, openWait: 1200,
      find: [{ text: /^\s*(送る|聞く|質問する|送信)\s*$/ }, { text: /聞く/ }], escapeMs: 60000 });
    await nice('いい質問！🧊 わからないことは、なんでも聞いてね。');
  } });

  /* ⑰ ぜんぶ終わり → 300 EMUER ＋ ミッション帳 */
  OB.finale = async function () {
    T.point(null);
    /* ゲストのパスポートは、さいごに「失くさないように」つなぐ（12/1 夜 オーナー）。つながないと 300 は受け取れない */
    var L = w.EmuObLink;
    if (L && L.pending) { await Promise.race([L.pending, T.sleep(20000)]); }
    var me = null; try { me = await T.load(); } catch (e) {}
    if ((me && me.guest && !me.linked) || (L && L.result())) {
      var ok = await T.connect();
      if (!ok) { T.quiet(); return false; }
      try { me = await T.load(); } catch (e) {}
    }
    try { await T.api('/gift', { kind: 'complete300' }); } catch (e) { if (e && e.body && e.body.error === 'LINK_REQUIRED') { T.quiet(); return false; } }
    await giftBox(300, 'ぜんぶ回ってくれてありがとう！<br>はじめての冒険、クリア！🎉');
    try { if (typeof w.emuerV2RefreshBalance === 'function') w.emuerV2RefreshBalance(); } catch (e) {}
    await T.say({ step: '⑰ クリア', text: 'これからは<b>ミッション</b>に挑戦してね。<br>3日つづけてログイン、知識を投稿… クリアすると EMUER がもらえるよ。<b>メニューの「📜 ミッション」</b>からいつでも見られる。', actions: [{ label: 'ミッションを見る', primary: true }, { label: 'あとで' }] })
      .then(function (i) { if (i === 0 && w.EmuMissions) w.EmuMissions.open(); });
    T.quiet();
    return true;
  };
})();
