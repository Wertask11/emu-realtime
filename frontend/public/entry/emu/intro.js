/* 既存 Emu for SchoolPark（frontend/public/onboarding/onboarding.js）の演出を tools/p03b/make_emu_intro.py で切り出したもの。手で直さない */
(function () {
  'use strict';
  var d = document, w = window, runController = null;
  var ac = null, bus = null, scheduledSounds = [], voicePlayer = null;
  function stopSceneSounds() { scheduledSounds.splice(0).forEach(function (sound) { try { sound.stop(); } catch (_) {} }); if (voicePlayer) { voicePlayer.pause(); voicePlayer = null; } }
  function audio() {
    if (!ac) {
      var A = w.AudioContext || w.webkitAudioContext; if (!A) return null;
      try { ac = new A(); } catch (e) { return null; }
      var comp = ac.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.25;
      bus = ac.createGain(); bus.gain.value = w.SPSoundNote && !w.SPSoundNote.on() ? 0 : 0.8; w.addEventListener('spsound', function (e) { bus.gain.value = e.detail ? 0.8 : 0; }); bus.connect(comp); comp.connect(ac.destination);
    }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    return ac;
  }
  /* at：音の時計の時刻（秒）。省略で今 */
  /* 12/1 夜 オーナー「本が開くときに SchoolPark の音が鳴ってる」：音が止められている（まだ押していない）ときに予約した音は、
     あとで遅れて鳴ってしまう。止められているときは予約しない。場面が終わったら、その場面の残りの音は切る（stopSceneSounds） */
  function tone(f, at, dur, peak, type, glideTo) {
    var a = audio(); if (!a) return;
    if (a.state !== 'running') return;
    var t = Math.max(a.currentTime, at == null ? a.currentTime : at);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak || 0.12, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    scheduledSounds.push(o); o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  function now0() { var a = audio(); return a ? a.currentTime + (a.baseLatency || 0) : 0; }
  /* 鉄琴のような「ポン」：基音＋2倍音を少し */
  function pon(f, at, peak) { tone(f, at, 0.55, peak || 0.13, 'sine'); tone(f * 2, at, 0.25, (peak || 0.13) * 0.25, 'sine'); }
  var SFX = {
    letter: function (i, at) { pon([523, 587, 659, 784, 880, 988, 1047, 1175, 1319, 1568, 1760][i % 11], at); tone(150, at, 0.12, 0.05, 'sine', 90); },
    jingle: function (at) { at = at == null ? now0() : at; [784, 988, 1175, 1568].forEach(function (f, i) { pon(f, at + i * 0.1, 0.1); }); tone(392, at, 1.2, 0.06); tone(523, at + 0.05, 1.2, 0.05); },
    musicbox: function (at) { at = at == null ? now0() : at; [1568, 1319, 1047, 1319, 1568, 2093].forEach(function (f, i) { pon(f, at + i * 0.2, 0.07); }); },
    thud: function (at) { tone(110, at, 0.3, 0.12, 'sine', 60); },
    harp: function (at) { at = at == null ? now0() : at; [523, 659, 784, 988, 1175, 1319, 1568].forEach(function (f, i) { pon(f, at + i * 0.06, 0.06); }); },
    shine: function (at) { at = at == null ? now0() : at; [1319, 1568, 1976, 2637, 3136].forEach(function (f, i) { tone(f, at + i * 0.08, 1.0, 0.05); }); },
    pad: function (at, len) { at = at == null ? now0() : at; [262, 330, 392, 523].forEach(function (f) { var a = audio(); if (!a) return; if (a.state !== 'running') return; var o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.035, at + (len || 2) * 0.5); g.gain.linearRampToValueAtTime(0, at + (len || 2)); scheduledSounds.push(o); o.connect(g); g.connect(bus); o.start(at); o.stop(at + (len || 2) + 0.1); }); },
    rise: function (at, len) { at = at == null ? now0() : at; tone(220, at, len || 1.5, 0.06, 'sine', 1320); tone(330, at + 0.1, len || 1.5, 0.04, 'sine', 1980); },
    gift: function () { var at = now0(); [659, 784, 988, 1319, 1568].forEach(function (f, i) { pon(f, at + i * 0.08, 0.11); }); }
  };
  function voice() {
    /* 録音が届いたら /onboarding/schoolpark-voice.mp3 を置く（無ければ鳴らさない） */
    try { var a = new Audio('/onboarding/schoolpark-voice.mp3'); voicePlayer = a; a.volume = 0.9; a.play().catch(function () {}); } catch (e) {}
  }

  function cancelled() { return !!(runController && runController.signal.aborted); }
  function checkCancelled(signal) { if (signal ? signal.aborted : cancelled()) throw new Error('ADVENTURE_SKIPPED'); }
  function cancellable(promise, signal) {
    signal = signal || runController && runController.signal;
    if (!signal) return Promise.resolve(promise);
    return new Promise(function (resolve, reject) {
      function abort() { reject(new Error('ADVENTURE_SKIPPED')); }
      if (signal.aborted) { Promise.resolve(promise).catch(function () {}); return abort(); }
      signal.addEventListener('abort', abort, { once: true });
      Promise.resolve(promise).then(resolve, reject).finally(function () { signal.removeEventListener('abort', abort); });
    });
  }
  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  /* ───────── ② SchoolPark ───────── */
  var BRAND = [['S', '#e8453c'], ['c', '#f08a24'], ['h', '#f2c230'], ['o', '#3cb46e'], ['o', '#2fa9c9'], ['l', '#3b6fd8'], [' ', ''], ['P', '#8a5cd0'], ['a', '#e8457f'], ['r', '#f08a24'], ['k', '#3cb46e']];
  function scene(cls) { var s = el('div', 'ob-layer ' + cls); d.body.appendChild(s); return s; }
  function tapOrWait(node, ms) { return new Promise(function (r) { var done = false; var go = function () { if (done) return; done = true; r(); }; node.addEventListener('click', go); node.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') go(); }); if (ms) setTimeout(go, ms); }); }
  /* 12/1 夜 オーナー「もう少しゆっくり」「音がズレてる」：
     文字は LETTER_START + 番号×LETTER_GAP から落ちはじめ、LETTER_FALL の LETTER_LAND（52%）で着地する（onboarding.css の obFall）。
     着地の瞬間の音は、文字を出すのと同じ瞬間に、音の時計へ全部予約する。 */
  var LETTER_START = 300, LETTER_GAP = 150, LETTER_FALL = 1250, LETTER_LAND = 650;
  async function brand() {
    /* 12/1 夜 オーナー「読み込み中→知識を読む→SchoolPark でばらばら。文字が出ずに本のときに出る」：
       先に白い画面でおおってから、文字の書体（Playfair Display）と音の準備を待つ（最大1.5秒）。そろってから落とす */
    bookCss();
    var s = scene('ob-brand'); s.tabIndex = 0; s.setAttribute('aria-label', 'SchoolPark。タップしてつぎへ');
    // Remember the first input even while fonts/audio are still preparing.
    var advance = cancellable(tapOrWait(s, 0)); advance.catch(function () {});
    var a = audio();
    var ready = [sleep(1500).then(function () { return 'late'; })];
    var waits = [];
    if (a && a.state !== 'running') waits.push(Promise.resolve(a.resume()).catch(function () {}));
    try { if (d.fonts && d.fonts.load) waits.push(d.fonts.load('800 100px "Playfair Display"').catch(function () {})); } catch (e) {}
    await cancellable(Promise.race(ready.concat([Promise.all(waits)])));
    var word = el('div', 'ob-brand-word'); word.setAttribute('aria-hidden', 'true');
    var t0 = now0();
    BRAND.forEach(function (c, i) {
      var sp = el('span', c[0] === ' ' ? 'sp' : '', c[0] === ' ' ? '&nbsp;' : c[0]); sp.style.color = c[1];
      sp.style.animationDuration = LETTER_FALL / 1000 + 's';
      sp.style.animationDelay = (LETTER_START + i * LETTER_GAP) / 1000 + 's'; word.appendChild(sp);
      if (c[0] !== ' ') SFX.letter(i, t0 + (LETTER_START + i * LETTER_GAP + LETTER_LAND) / 1000);
    });
    var allLanded = LETTER_START + (BRAND.length - 1) * LETTER_GAP + LETTER_LAND;
    SFX.jingle(t0 + (allLanded + 250) / 1000);
    var wrap = el('div'); wrap.appendChild(word); var sub = el('div', 'ob-brand-sub', 'ようこそ'); sub.style.animationDelay = (allLanded + 300) / 1000 + 's'; wrap.appendChild(sub);
    s.appendChild(wrap);
    var dots = el('div', 'ob-brand-dots');
    for (var i = 0; i < 26; i++) { var dot = el('i'); dot.style.left = (Math.random() * 100) + '%'; dot.style.top = (20 + Math.random() * 60) + '%'; dot.style.background = BRAND[i % BRAND.length][1] || '#f2c230'; dot.style.animationDelay = ((allLanded + 250) / 1000 + Math.random() * 0.5) + 's'; dots.appendChild(dot); }
    s.appendChild(dots); var tap = el('div', 'ob-tap', 'タップしてつぎへ'); tap.style.animationDelay = (allLanded + 900) / 1000 + 's, ' + (allLanded + 1500) / 1000 + 's'; s.appendChild(tap);
    var voiceTimer = setTimeout(voice, allLanded + 250);
    s.focus();
    try { await advance; } finally { clearTimeout(voiceTimer); stopSceneSounds(); }
    /* 12/1 夜 オーナー「SchoolPark 画面と本の間に一瞬 Emu forS の画面が出る」：
       本の画面ができるまで、この白い画面を残す（本の画面ができたら book() が外す）。1.5秒たっても本が出なければ外す */
    s.style.pointerEvents = 'none';
    setTimeout(function () { if (s.parentNode) s.remove(); }, 3000);
  }

  /* ───────── ③ 本（12/1 夜 オーナー）─────────
     「表紙は Emu forS で、音符とかいろいろ飛んでたろ」「扉がゆっくり開いて、吸い込まれるような演出」「めくる音がキモい」：
       1. 閉じた本（表紙「Emu forS」）が机に落ちてくる。まわりを音符がふわふわ飛ぶ。オルゴール
       2. 表紙が開き、紙が数枚めくれる（音なし）
       3. 光があふれ、音符・星・花・電球やロケットの絵が飛び出す（Knowledge Text の絵本の絵）
       4. 光の中から扉が立ち上がり、ゆっくり開く
       5. 扉の向こうへ吸い込まれる（画面ごと扉へ寄っていき、まわりのものも扉へ流れこむ）→ 白い光
     絵と本の形は Knowledge Text と同じ /admin/room1/book-fx.css（表紙・紙・光）と /ehon の絵。タップで飛ばせる。 */
  var BOOK = { land: 0.9, open: 2.4, leaf0: 2.95, glow: 3.9, door: 5.0, opening: 6.0, pull: 8.3, white: 9.5, end: 10.1 };
  var NOTES = ['emu/ehon/common/deco-note-pink.webp', 'emu/ehon/common/deco-note-double.webp', 'emu/ehon/common/deco-note-green.webp'];
  var POPS = NOTES.concat(['emu/ehon/common/deco-star.webp', 'emu/ehon/common/deco-flower.webp', 'emu/ehon/common/deco-leaf.webp',
    'emu/ehon/text/pop-blue-bulb.webp', 'emu/ehon/text/pop-blue-rocket.webp', 'emu/ehon/text/pop-blue-map.webp', 'emu/ehon/text/pop-life-heart.webp', 'emu/ehon/text/pop-money-coin.webp', 'emu/ehon/text/pop-net-letter.webp']);
  var bookCssP = null;
  function bookCss() {
    if (bookCssP) return bookCssP;
    return (bookCssP = new Promise(function (resolve) {
      if (d.getElementById('obBookFxCss')) return resolve();
      var l = d.createElement('link'); l.id = 'obBookFxCss'; l.rel = 'stylesheet'; l.href = 'emu/book-fx.css';
      l.onload = l.onerror = function () { resolve(); }; d.head.appendChild(l);
      setTimeout(resolve, 2500);
    }));
  }
  function f3(n) { return Math.round(n * 1000) / 1000; }
  async function book() {
    await cancellable(bookCss()); checkCancelled();
    var B = BOOK, i, leaves = '', rays = '', parts = '', orbit = '', stream = '';
    for (i = 0; i < 5; i++) {
      leaves += '<div class="bfx-fx__leaf" style="--d:' + f3(B.leaf0 + i * 0.2) + 's;--end:' + (-178 + i * 1.2) + 'deg;--z0:' + (6 - i) + 'px;--z1:' + (2 + i) + 'px;animation-duration:.8s">'
        + '<div class="bfx-fx__lf"><i class="bfx-fx__curl" style="animation-duration:.8s"></i></div><div class="bfx-fx__lf bfx-fx__lf--back"></div></div>';
    }
    for (i = 0; i < 11; i++) rays += '<i class="bfx-fx__ray" style="--a:' + (-75 + i * 15) + 'deg;--len:' + f3(1.1 + (i % 3) * 0.3) + '"></i>';
    /* 飛び出すもの：音符・星・花・葉っぱ・絵本の絵（大きい）＋紙ふぶき */
    for (i = 0; i < 26; i++) {
      var big = i < 14, ang = (-90 + (Math.random() - 0.5) * (big ? 160 : 220)) * Math.PI / 180, dist = big ? 0.9 + Math.random() * 0.6 : 0.6 + Math.random() * 1.1;
      var st = '--x:calc(var(--bw) * ' + f3(Math.cos(ang) * dist * 1.3) + ');--y:calc(var(--bw) * ' + f3(Math.sin(ang) * dist) + ');--s:' + f3(big ? 1.1 + Math.random() * 0.8 : 0.8 + Math.random()) + ';--r:' + Math.round((Math.random() - 0.5) * (big ? 60 : 600)) + 'deg;--d:' + f3(B.glow + 0.1 + (big ? i * 0.06 : Math.random() * 0.4)) + 's;--dur:' + f3(1.6 + Math.random() * 0.5) + 's';
      parts += big ? '<i class="bfx-p bfx-p--e ob-pop" style="' + st + ';background-image:url(' + POPS[i % POPS.length] + ')"></i>'
        : '<i class="bfx-p bfx-p--c" style="' + st + ';background:' + ['#e8453c', '#f2c230', '#3cb46e', '#3b6fd8', '#e8457f'][i % 5] + '"></i>';
    }
    /* 閉じた本のまわりをふわふわ飛ぶ音符 */
    for (i = 0; i < 7; i++) {
      var a2 = i / 7 * Math.PI * 2;
      orbit += '<i style="--ox:' + f3(Math.cos(a2) * 0.95) + ';--oy:' + f3(Math.sin(a2) * 0.75) + ';--od:' + f3(0.7 + i * 0.12) + 's;--ob:' + f3(1.6 + (i % 3) * 0.4) + 's;background-image:url(' + NOTES[i % 3] + ')"></i>';
    }
    /* 吸い込まれるとき、扉へ流れこむもの */
    for (i = 0; i < 24; i++) {
      var a3 = Math.random() * Math.PI * 2, r3 = 55 + Math.random() * 30;
      stream += '<i style="--sx:' + f3(Math.cos(a3) * r3) + 'vmax;--sy:' + f3(Math.sin(a3) * r3) + 'vmax;--sd:' + f3(B.pull - 0.4 + Math.random() * 0.9) + 's;background-image:url(' + POPS[i % POPS.length] + ')"></i>';
    }
    var s = scene('ob-bookfx'); s.setAttribute('aria-label', '本が開いて、扉が現れます。タップで飛ばせます');
    Array.prototype.forEach.call(d.querySelectorAll('.ob-brand'), function (b) { b.remove(); });
    s.innerHTML = '<div class="ob-cam">'
      + '<div class="bfx-fx ob-bfx" data-theme="blue">'
      + '<div class="bfx-fx__bg"></div><div class="bfx-fx__stage"><div class="bfx-fx__drop"><div class="bfx-fx__zoom"><div class="bfx-fx__shift"><div class="bfx-fx__book">'
      + '<div class="bfx-fx__back"></div><div class="bfx-fx__edge-r"></div><div class="bfx-fx__edge-b"></div>'
      + '<div class="bfx-fx__page"></div><div class="bfx-fx__seam"></div>' + leaves
      + '<div class="bfx-fx__cover"><div class="bfx-fx__cf"><span class="bfx-cov" data-theme="blue"><span class="bfx-cov__frame"><span class="bfx-cov__label">ようこそ</span><span class="bfx-cov__title ob-cov-title">Emu forS</span></span></span></div><div class="bfx-fx__cb"></div><div class="bfx-fx__cedge"></div></div>'
      + '</div></div></div></div>'
      + '<div class="ob-orbit">' + orbit + '</div>'
      + '<div class="bfx-fx__rays ob-rays"><i class="bfx-fx__glow"></i>' + rays + '</div>'
      + '<div class="bfx-fx__burst">' + parts + '</div></div></div>'
      + '<div class="ob-door"><div class="ob-door-frame"><div class="ob-door-light"></div><div class="ob-door-panel"></div></div><i class="ob-door-glow"></i></div>'
      + '</div>'
      + '<div class="ob-stream">' + stream + '</div>'
      + '<div class="ob-door-caption">Emu forS</div><div class="ob-white"></div>';
    var root = s.querySelector('.ob-bfx');
    root.style.setProperty('--ob-open', B.open + 's'); root.style.setProperty('--ob-glow', B.glow + 's');
    var door = s.querySelector('.ob-door'), cap = s.querySelector('.ob-door-caption'), white = s.querySelector('.ob-white'), cam = s.querySelector('.ob-cam');
    var skipped = false, timers = [];
    var at = function (sec, fn) { timers.push(setTimeout(fn, sec * 1000)); };
    var t0 = now0();
    /* 音は全部、音の時計に予約（めくる音は鳴らさない） */
    SFX.thud(t0 + B.land * 0.68); SFX.musicbox(t0 + B.land + 0.15); SFX.harp(t0 + B.open); SFX.shine(t0 + B.glow); SFX.pad(t0 + B.door - 0.2, 3.4); SFX.rise(t0 + B.opening + 0.3, 1.6); SFX.rise(t0 + B.pull, 1.4); SFX.shine(t0 + B.white - 0.2);
    at(B.open, function () { s.classList.add('is-open'); });
    at(B.door, function () { door.classList.add('on'); cap.classList.add('on'); });
    at(B.opening, function () { door.classList.add('open'); });
    at(B.pull, function () { s.classList.add('is-pull'); cam.classList.add('pull'); });
    at(B.white, function () { white.classList.add('on'); });
    try { await cancellable(new Promise(function (resolve) {
      at(B.end, resolve);
      s.addEventListener('click', function () { if (skipped) return; skipped = true; timers.forEach(clearTimeout); white.classList.add('on'); setTimeout(resolve, 500); });
    })); } finally { timers.forEach(clearTimeout); s.remove(); stopSceneSounds(); }
  }
  function sleep(ms, independent) { if (!independent) checkCancelled(); var p = new Promise(function (r) { setTimeout(r, ms); }); return independent ? p : cancellable(p); }


  voice = function () {};   // 声の録音（schoolpark-voice.mp3）は Emu にもまだ無い
  w.SPEmuIntro = {
    play: async function () { runController = new AbortController(); var mine = runController; try { await brand(); await book(); return mine === runController; } catch (e) { return false; } },
    stop: function () { if (!runController) return; runController.abort(); runController = null; stopSceneSounds(); d.querySelectorAll('.ob-layer').forEach(function (n) { n.remove(); }); }
  };
})();
