/* City の夜祭りの屋台（city-yatai.css と組）。旧SchoolPark の屋台を、City の窓で遊びやすく・にぎやかにする。
   12/1 オーナー：「リメイクして使えるようにして」→「クオリティーが低い」「無音で寂しい。演出や音楽、立体感や臨場感を」

   ここでやること（どの屋台でも同じ）
   - 札の「開園祭」→「夜祭り」、屋台の絵は窓いっぱい、Esc で閉じる
   - 遊ぶ・作るあいだは body に yatai-playing（メニューをしまう）
   - 音：祭り囃子（太鼓・鉦・笛・三味線・人のざわめき）と効果音。すべてその場で合成する（音のファイルは読まない）
     右上の 🔊 で消せる（この端末に覚える）。音が出せない端末でも、遊びはそのまま動く
   - 演出：真ん中に出る大きな文字（「すくった！」など）、紙吹雪、画面のゆれ、絵のかたむき（立体感）
   - 食べ物の屋台：作っているあいだの音（削る・揚げる・焼く）、湯気や氷のつぶ、できあがりのキラキラ

   遊びの中身（金魚すくい・ヨーヨー釣り・射的）は各屋台の *-app.js が window.yatai を呼ぶ。 */
(function () {
  'use strict';
  var d = document, w = window;
  d.documentElement.classList.add('city-yatai');
  var STALL = (location.pathname.match(/\/event\/([a-z]+)\//) || [])[1] || '';
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var reduced = false;
  try { reduced = w.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ───────── 音 ───────── */
  var ac = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  var muted = store.get('yatai-sound') === 'off';
  function audio() {
    if (!ac) {
      var AC = w.AudioContext || w.webkitAudioContext;
      if (!AC) return null;
      try { ac = new AC(); } catch (e) { return null; }
      master = ac.createGain(); master.gain.value = muted ? 0 : 1;
      var comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      master.connect(comp); comp.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.gain.value = 0.34; musicBus.connect(master);
      sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      var data = noiseBuf.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      reverbInit();
    }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    return ac;
  }
  /* 夜の広場の響き（短い残響）。音を少し奥に置く */
  var verb = null;
  function reverbInit() {
    var len = Math.floor(ac.sampleRate * 1.4), buf = ac.createBuffer(2, len, ac.sampleRate);
    for (var c = 0; c < 2; c++) { var ch = buf.getChannelData(c); for (var i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    verb = ac.createConvolver(); verb.buffer = buf;
    var g = ac.createGain(); g.gain.value = 0.22; verb.connect(g); g.connect(master);
  }
  function out(node, bus, wet) {
    node.connect(bus || sfxBus);
    if (verb && wet) { var s = ac.createGain(); s.gain.value = wet; node.connect(s); s.connect(verb); }
  }
  function env(g, t, a, peak, dec, sus) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + dec);
  }
  function osc(type, f, t, dur, peak, opt) {
    opt = opt || {};
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.glide || dur));
    if (opt.detune) o.detune.value = opt.detune;
    env(g, t, opt.a || 0.004, peak, dur);
    o.connect(g);
    var last = g;
    if (opt.lp) { var f1 = ac.createBiquadFilter(); f1.type = 'lowpass'; f1.frequency.setValueAtTime(opt.lp, t); if (opt.lpTo) f1.frequency.exponentialRampToValueAtTime(opt.lpTo, t + dur); g.connect(f1); last = f1; }
    out(last, opt.bus, opt.wet);
    o.start(t); o.stop(t + (opt.a || 0.004) + dur + 0.05);
    return o;
  }
  function noise(t, dur, peak, type, f, opt) {
    opt = opt || {};
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var fl = ac.createBiquadFilter(); fl.type = type || 'bandpass'; fl.frequency.setValueAtTime(f || 1000, t);
    if (opt.to) fl.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
    if (opt.q) fl.Q.value = opt.q;
    var g = ac.createGain(); env(g, t, opt.a || 0.003, peak, dur);
    s.connect(fl); fl.connect(g); out(g, opt.bus, opt.wet);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.1);
  }

  /* 楽器（祭り囃子） */
  var I = {
    taiko: function (t, v, bus) {          // 大太鼓「ドン」
      osc('sine', 120, t, 0.55, 0.9 * v, { to: 52, glide: 0.3, bus: bus, wet: 0.5 });
      osc('triangle', 82, t, 0.28, 0.35 * v, { to: 50, bus: bus });
      noise(t, 0.08, 0.25 * v, 'lowpass', 900, { bus: bus });
    },
    ka: function (t, v, bus) {             // 縁を打つ「カッ」
      noise(t, 0.035, 0.35 * v, 'bandpass', 2600, { q: 3, bus: bus });
      osc('square', 820, t, 0.03, 0.08 * v, { bus: bus });
    },
    shime: function (t, v, bus) {          // 締太鼓「テン」
      osc('sine', 340, t, 0.12, 0.35 * v, { to: 280, bus: bus, wet: 0.3 });
      noise(t, 0.05, 0.18 * v, 'bandpass', 1800, { q: 2, bus: bus });
    },
    kane: function (t, v, bus) {           // 鉦「チャン」
      [1240, 1860, 2790, 3570].forEach(function (f, i) { osc('square', f, t, 0.22 - i * 0.03, 0.05 * v / (i + 1), { bus: bus, lp: 6000, wet: 0.35 }); });
      noise(t, 0.12, 0.12 * v, 'highpass', 5000, { bus: bus });
    },
    fue: function (t, f, dur, v, bus) {    // 篠笛（ゆらぎ・息の音）
      var o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2;
      lfo.frequency.value = 5.2; lg.gain.value = f * 0.012; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      var g2 = ac.createGain(); g2.gain.value = 0.12; o2.connect(g2); g2.connect(g); o.connect(g);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * v, t + 0.05);
      g.gain.setValueAtTime(0.16 * v, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      out(g, bus, 0.55);
      [o, o2, lfo].forEach(function (x) { x.start(t); x.stop(t + dur + 0.05); });
      noise(t, Math.min(0.12, dur), 0.03 * v, 'bandpass', f * 1.5, { q: 6, bus: bus });
    },
    shamisen: function (t, f, v, bus) {    // 三味線「ベン」
      osc('sawtooth', f, t, 0.5, 0.16 * v, { lp: 3600, lpTo: 600, bus: bus, wet: 0.3 });
      osc('sawtooth', f * 1.004, t, 0.35, 0.06 * v, { lp: 2400, lpTo: 500, bus: bus });
    }
  };

  /* 祭り囃子：テンポ 104・8分音符で32こまを2つ（64こま）。ヨナ抜き（D・E・G・A・B） */
  var N = { D5: 587.33, E5: 659.26, G5: 783.99, A5: 880, B5: 987.77, D6: 1174.66, E6: 1318.51, D4: 293.66, A3: 220, G3: 196, A4: 440 };
  var MELODY = [
    ['A5', 2], ['B5', 2], ['D6', 4], ['B5', 2], ['A5', 2], ['G5', 4], ['A5', 2], ['G5', 2], ['E5', 4], ['D5', 4], ['E5', 4],
    ['D6', 2], ['E6', 2], ['D6', 2], ['B5', 2], ['A5', 4], ['B5', 2], ['A5', 2], ['G5', 2], ['A5', 2], ['G5', 2], ['E5', 2], ['D5', 8]
  ];
  var melodyAt = {}; (function () { var s = 0; MELODY.forEach(function (m) { melodyAt[s] = m; s += m[1]; }); })();
  var TAIKO = { 0: 1, 3: 0.6, 4: 0.9, 8: 1, 11: 0.6, 12: 0.9, 16: 1, 19: 0.6, 20: 0.9, 24: 1, 26: 0.7, 28: 0.8, 29: 0.6, 30: 0.9, 31: 0.7 };
  var music = { on: false, step: 0, next: 0, timer: 0, gain: null, crowd: null };
  var STEP = 60 / 104 / 2;
  function scheduleMusic() {
    if (!music.on || !ac) return;
    while (music.next < ac.currentTime + 0.25) {
      var s = music.step % 64, b = s % 32, t = music.next, bus = music.gain;
      if (TAIKO[b]) I.taiko(t, TAIKO[b], bus);
      if (b % 4 === 2) I.ka(t, 0.5, bus);
      if (b % 2 === 1) I.shime(t, 0.45, bus);
      if (b % 4 === 0) I.kane(t, 0.9, bus); else if (b % 4 === 3) I.kane(t, 0.4, bus);
      var m = melodyAt[s]; if (m) I.fue(t, N[m[0]], m[1] * STEP * 0.98, 1, bus);
      if (b % 4 === 0) I.shamisen(t, b % 8 === 0 ? N.D4 : N.A3, 0.9, bus);
      if (b % 8 === 6) I.shamisen(t, N.G3 * 2, 0.6, bus);
      music.step++; music.next += STEP;
    }
  }
  /* 人のざわめき（遠くの話し声のような、ゆれるこもった音） */
  function crowdStart() {
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 0.8;
    var f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 1400;
    var g = ac.createGain(); g.gain.value = 0.06;
    var lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.27; lg.gain.value = 0.025; lfo.connect(lg); lg.connect(g.gain);
    var lfo2 = ac.createOscillator(), lg2 = ac.createGain(); lfo2.frequency.value = 1.7; lg2.gain.value = 180; lfo2.connect(lg2); lg2.connect(f.frequency);
    s.connect(f); f.connect(f2); f2.connect(g); g.connect(musicBus);
    s.start(); lfo.start(); lfo2.start();
    return { stop: function () { try { s.stop(); lfo.stop(); lfo2.stop(); } catch (e) {} } };
  }
  function musicStart() {
    if (music.on || muted || !audio()) return;
    music.on = true;
    music.gain = ac.createGain(); music.gain.gain.setValueAtTime(0.0001, ac.currentTime); music.gain.gain.exponentialRampToValueAtTime(1, ac.currentTime + 1.2);
    music.gain.connect(musicBus);
    music.next = ac.currentTime + 0.1; music.step = 0;
    music.crowd = crowdStart();
    music.timer = setInterval(scheduleMusic, 60); scheduleMusic();
  }
  function musicStop() {
    if (!music.on) return;
    music.on = false; clearInterval(music.timer);
    if (music.crowd) music.crowd.stop();
    try { music.gain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.2); } catch (e) {}
  }
  /* 遊んでいるあいだは囃子を少し下げる（効果音を聞こえやすく） */
  function duck(on) { if (musicBus && ac) musicBus.gain.setTargetAtTime(on ? 0.2 : 0.34, ac.currentTime, 0.3); }

  /* 効果音 */
  var PENTA = [587.33, 659.26, 783.99, 880, 987.77, 1174.66, 1318.51, 1567.98, 1760];
  var SFX = {
    select: function (t) { osc('sine', 660, t, 0.12, 0.25, { wet: 0.3 }); osc('sine', 990, t + 0.06, 0.16, 0.2, { wet: 0.3 }); },
    tap: function (t) { osc('sine', 900, t, 0.05, 0.12, { to: 600 }); },
    start: function (t) { I.taiko(t, 1); I.taiko(t + 0.22, 1); I.kane(t + 0.44, 1); I.ka(t + 0.44, 0.8); },
    ready: function (t) { I.taiko(t, 0.9); },
    splash: function (t) { noise(t, 0.32, 0.5, 'lowpass', 2200, { to: 300 }); for (var i = 0; i < 3; i++) osc('sine', 500 + Math.random() * 500, t + 0.03 + i * 0.05, 0.06, 0.08, { to: 1200 }); },
    plip: function (t) { osc('sine', 1300, t, 0.07, 0.18, { to: 380, wet: 0.2 }); noise(t, 0.05, 0.08, 'bandpass', 1500); },
    catch: function (t) {
      SFX.splash(t);
      [0, 2, 4, 7].forEach(function (k, i) { osc('triangle', PENTA[k] * 1.0, t + 0.08 + i * 0.07, 0.35, 0.22, { wet: 0.5 }); });
      osc('sine', 2637, t + 0.36, 0.4, 0.08, { wet: 0.6 });
    },
    big: function (t) { SFX.catch(t); I.kane(t + 0.4, 1); I.kane(t + 0.55, 0.7); osc('triangle', 1760, t + 0.4, 0.6, 0.2, { wet: 0.6 }); },
    miss: function (t) { osc('sine', 520, t, 0.16, 0.18, { to: 240 }); },
    tear: function (t) {
      var s = ac.createBufferSource(); s.buffer = noiseBuf; var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2800; f.Q.value = 1.5;
      var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t);
      for (var i = 0; i < 12; i++) g.gain.setValueAtTime(Math.random() * 0.5, t + i * 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); s.connect(f); f.connect(g); out(g); s.start(t); s.stop(t + 0.35);
      osc('sine', 420, t + 0.2, 0.3, 0.15, { to: 180 });
    },
    boing: function (t) {
      var o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(430, t + 0.12); o.frequency.exponentialRampToValueAtTime(230, t + 0.42);
      l.frequency.value = 14; lg.gain.value = 26; l.connect(lg); lg.connect(o.frequency);
      env(g, t, 0.01, 0.38, 0.45); o.connect(g); out(g, null, 0.3); o.start(t); l.start(t); o.stop(t + 0.5); l.stop(t + 0.5);
    },
    yoyo: function (t) { SFX.boing(t); [2, 4, 7].forEach(function (k, i) { osc('triangle', PENTA[k], t + 0.18 + i * 0.07, 0.3, 0.18, { wet: 0.5 }); }); },
    snap: function (t) { noise(t, 0.06, 0.5, 'highpass', 3000); osc('square', 1800, t, 0.025, 0.1); osc('sine', 300, t + 0.05, 0.25, 0.12, { to: 120 }); },
    shot: function (t) { noise(t, 0.05, 0.55, 'highpass', 900); osc('sine', 160, t, 0.14, 0.5, { to: 55 }); osc('square', 2400, t, 0.012, 0.12); noise(t + 0.02, 0.25, 0.06, 'lowpass', 600); },
    hit: function (t) { noise(t, 0.05, 0.5, 'bandpass', 1900, { q: 4, wet: 0.3 }); osc('triangle', 720, t, 0.09, 0.3, { wet: 0.3 }); osc('triangle', 1080, t + 0.01, 0.06, 0.15); },
    fall: function (t) { osc('sine', 110, t, 0.3, 0.45, { to: 60, wet: 0.3 }); noise(t, 0.15, 0.25, 'lowpass', 700); I.kane(t + 0.12, 0.8); [0, 3, 5, 8].forEach(function (k, i) { osc('triangle', PENTA[k], t + 0.15 + i * 0.07, 0.3, 0.2, { wet: 0.5 }); }); },
    whiz: function (t) { noise(t, 0.12, 0.12, 'bandpass', 3000, { to: 900, q: 3 }); },
    empty: function (t) { osc('square', 1400, t, 0.02, 0.1); osc('square', 900, t + 0.05, 0.02, 0.08); },
    tick: function (t) { osc('sine', 1250, t, 0.05, 0.16); noise(t, 0.02, 0.1, 'bandpass', 3000); },
    whistle: function (t) { var o = osc('sine', 2100, t, 0.5, 0.18, { a: 0.02 }); },
    fanfare: function (t) {
      [0, 2, 4, 5, 7].forEach(function (k, i) { I.shamisen(t + i * 0.11, PENTA[k] / 2, 1); });
      I.taiko(t, 1); I.taiko(t + 0.33, 0.8); I.kane(t + 0.55, 1); I.taiko(t + 0.55, 1);
      [4, 7, 8].forEach(function (k, i) { osc('triangle', PENTA[k], t + 0.55 + i * 0.05, 0.8, 0.14, { wet: 0.7 }); });
    },
    sad: function (t) { osc('triangle', 587, t, 0.25, 0.18, { wet: 0.4 }); osc('triangle', 523, t + 0.22, 0.25, 0.16, { wet: 0.4 }); osc('triangle', 440, t + 0.44, 0.5, 0.16, { wet: 0.4 }); },
    ding: function (t) { [1318.5, 1975.5, 2637].forEach(function (f, i) { osc('sine', f, t, 1.1 - i * 0.2, 0.18 / (i + 1), { wet: 0.6 }); osc('sine', f, t + 0.32, 1.0 - i * 0.2, 0.14 / (i + 1), { wet: 0.6 }); }); },
    step: function (t) { osc('sine', 880, t, 0.08, 0.1, { wet: 0.2 }); },
    pour: function (t) { for (var i = 0; i < 6; i++) osc('sine', 300 + Math.random() * 400, t + i * 0.06, 0.07, 0.08, { to: 700 + Math.random() * 400 }); noise(t, 0.4, 0.1, 'lowpass', 900); }
  };
  function sfx(name) {
    if (muted || !SFX[name] || !audio()) return;
    try { SFX[name](ac.currentTime + 0.01); } catch (e) {}
  }
  /* 鳴りつづける音（揚げる・焼く「ジュー」、氷を削る「シャッシャッ」） */
  var loops = {};
  function loopStart(name) {
    if (muted || loops[name] || !audio()) return;
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ac.createBiquadFilter(), g = ac.createGain(), extra = [];
    if (name === 'shave') {
      f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 0.9; g.gain.value = 0;
      var lfo = ac.createOscillator(), lg = ac.createGain(); lfo.type = 'sawtooth'; lfo.frequency.value = 3.2; lg.gain.value = 0.16;
      var off = ac.createConstantSource ? ac.createConstantSource() : null;
      lfo.connect(lg); lg.connect(g.gain); if (off) { off.offset.value = 0.16; off.connect(g.gain); off.start(); extra.push(off); }
      lfo.start(); extra.push(lfo);
    } else {
      f.type = 'highpass'; f.frequency.value = 2600; g.gain.value = 0.11;
      var crackle = setInterval(function () { if (!ac) return; var t = ac.currentTime; g.gain.setValueAtTime(0.11 + Math.random() * 0.2, t); g.gain.setTargetAtTime(0.1, t + 0.01, 0.03); }, 70);
      extra.push({ stop: function () { clearInterval(crackle); } });
    }
    s.connect(f); f.connect(g); out(g); s.start();
    loops[name] = { stop: function () { try { g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.08); s.stop(ac.currentTime + 0.4); } catch (e) {} extra.forEach(function (x) { try { x.stop(); } catch (e) {} }); } };
  }
  function loopStop(name) { if (loops[name]) { loops[name].stop(); delete loops[name]; } }
  function loopStopAll() { Object.keys(loops).forEach(loopStop); }

  function setMuted(v) {
    muted = !!v; store.set('yatai-sound', muted ? 'off' : 'on');
    var b = d.getElementById('yataiSound');
    if (b) { b.textContent = muted ? '🔇' : '🔊'; b.setAttribute('aria-label', muted ? '音を出す' : '音を消す'); b.setAttribute('aria-pressed', muted ? 'true' : 'false'); }
    if (muted) { musicStop(); loopStopAll(); if (master) master.gain.value = 0; }
    else { if (audio()) master.gain.value = 1; musicStart(); }
  }

  /* ───────── 演出 ───────── */
  function layer() {
    var host = d.querySelector('.stage') || d.body, el = host.querySelector('.yatai-fx');
    if (!el) { el = d.createElement('div'); el.className = 'yatai-fx'; el.setAttribute('aria-hidden', 'true'); host.appendChild(el); }
    return el;
  }
  /* 真ん中に大きく：「すくった！」「つれた！」「ゲット！」 */
  function banner(text, opt) {
    opt = opt || {};
    var el = d.createElement('div'); el.className = 'yatai-banner' + (opt.kind ? ' is-' + opt.kind : '');
    el.innerHTML = '<b></b>' + (opt.sub ? '<small></small>' : '');
    el.querySelector('b').textContent = text; if (opt.sub) el.querySelector('small').textContent = opt.sub;
    if (opt.color) el.style.setProperty('--yb', opt.color);
    layer().appendChild(el);
    setTimeout(function () { el.remove(); }, opt.ms || 1300);
    var live = d.getElementById('yataiLive'); if (live) live.textContent = text + (opt.sub ? ' ' + opt.sub : '');
  }
  function shake(el, power) {
    if (reduced || !el || !el.animate) return;
    var p = power || 6, k = [];
    for (var i = 0; i < 6; i++) k.push({ transform: 'translate(' + ((Math.random() - 0.5) * p) + 'px,' + ((Math.random() - 0.5) * p) + 'px)' });
    k.push({ transform: 'none' });
    el.animate(k, { duration: 260, easing: 'ease-out' });
  }
  /* 紙吹雪（和紙の色）。2.6秒で消える */
  function confetti(amount) {
    if (reduced) return;
    var host = layer(), c = d.createElement('canvas'); c.className = 'yatai-confetti'; host.appendChild(c);
    var r = host.getBoundingClientRect(), dpr = Math.min(2, w.devicePixelRatio || 1);
    c.width = r.width * dpr; c.height = r.height * dpr; var g = c.getContext('2d'); g.scale(dpr, dpr);
    var cols = ['#e8453c', '#f2b84b', '#fff6e6', '#2f9c6a', '#3b6fd8', '#f08fb0'], ps = [];
    for (var i = 0; i < (amount || 90); i++) ps.push({ x: r.width / 2 + (Math.random() - 0.5) * 60, y: r.height * 0.42, vx: (Math.random() - 0.5) * 9, vy: -4 - Math.random() * 7, s: 4 + Math.random() * 5, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: cols[i % cols.length] });
    var t0 = performance.now();
    (function tick(now) {
      var t = (now - t0) / 1000; g.clearRect(0, 0, r.width, r.height);
      ps.forEach(function (p) { p.vy += 0.22; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.va;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(1, Math.abs(Math.cos(p.a * 1.7)) + 0.2); g.fillStyle = p.c; g.globalAlpha = Math.max(0, 1 - t / 2.6); g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66); g.restore(); });
      if (t < 2.6) requestAnimationFrame(tick); else c.remove();
    })(t0);
  }
  /* 指の動きで、カードを少しかたむける（立体感） */
  function tilt(el, max) {
    if (!el || reduced || el._tilt) return; el._tilt = true;
    var m = max || 6;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = 'perspective(900px) rotateY(' + (x * m) + 'deg) rotateX(' + (-y * m) + 'deg)';
    });
    el.addEventListener('pointerleave', function () { el.style.transform = ''; });
  }

  /* 湯気・氷のつぶ・キラキラ（食べ物の屋台の調理の絵の上に重ねる） */
  function particles(host, kind) {
    if (!host || reduced) return { stop: function () {} };
    var c = d.createElement('canvas'); c.className = 'yatai-particles'; host.appendChild(c);
    var r = host.getBoundingClientRect(), dpr = Math.min(2, w.devicePixelRatio || 1);
    c.width = r.width * dpr; c.height = r.height * dpr; var g = c.getContext('2d'); g.scale(dpr, dpr);
    var ps = [], alive = true, last = performance.now();
    function spawn() {
      if (kind === 'steam') ps.push({ x: r.width * (0.3 + Math.random() * 0.4), y: r.height * 0.62, vx: (Math.random() - 0.5) * 6, vy: -18 - Math.random() * 16, s: 10 + Math.random() * 14, life: 0, max: 2 + Math.random() });
      else if (kind === 'ice') ps.push({ x: r.width * (0.38 + Math.random() * 0.24), y: r.height * 0.42, vx: (Math.random() - 0.5) * 30, vy: 10 + Math.random() * 30, s: 1.5 + Math.random() * 2.5, life: 0, max: 1.2 });
      else ps.push({ x: r.width * (0.2 + Math.random() * 0.6), y: r.height * (0.2 + Math.random() * 0.55), vx: 0, vy: -6, s: 2 + Math.random() * 4, life: 0, max: 1 + Math.random() * 0.6 });
    }
    (function tick(now) {
      if (!alive) { c.remove(); return; }
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      for (var k = 0; k < (kind === 'ice' ? 3 : 1); k++) if (Math.random() < (kind === 'sparkle' ? 0.5 : 0.7)) spawn();
      g.clearRect(0, 0, r.width, r.height);
      ps = ps.filter(function (p) { return p.life < p.max; });
      ps.forEach(function (p) {
        p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; var a = 1 - p.life / p.max;
        if (kind === 'steam') { p.s += dt * 14; g.fillStyle = 'rgba(255,255,255,' + (0.16 * a) + ')'; g.beginPath(); g.arc(p.x + Math.sin(p.life * 3) * 6, p.y, p.s, 0, 6.28); g.fill(); }
        else if (kind === 'ice') { p.vy += 60 * dt; g.fillStyle = 'rgba(230,248,255,' + a + ')'; g.fillRect(p.x, p.y, p.s, p.s); }
        else { g.save(); g.translate(p.x, p.y); g.rotate(p.life * 3); g.fillStyle = 'rgba(255,236,150,' + a + ')'; g.beginPath(); for (var i = 0; i < 4; i++) { g.lineTo(0, -p.s * 2); g.rotate(Math.PI / 4); g.lineTo(0, -p.s * 0.5); g.rotate(Math.PI / 4); } g.fill(); g.restore(); }
      });
      requestAnimationFrame(tick);
    })(last);
    return { stop: function () { alive = false; } };
  }

  w.yatai = {
    stall: STALL, sfx: sfx, loop: loopStart, loopStop: loopStop, musicStart: musicStart, musicStop: musicStop, duck: duck,
    banner: banner, shake: shake, confetti: confetti, tilt: tilt, particles: particles,
    get muted() { return muted; }, get reduced() { return reduced; }
  };

  /* ───────── 画面のしたく ───────── */
  function setup() {
    d.title = d.title.replace('SchoolPark 開園祭', 'SchoolPark City 夜祭り');
    Array.prototype.forEach.call(d.querySelectorAll('.badge'), function (b) { if (/開園祭/.test(b.textContent)) b.textContent = '夜祭り'; });
    var svg = d.querySelector('.stage > svg');
    if (svg) svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    /* 音のボタン（× の左） */
    var close = d.getElementById('closeBtn');
    if (close && !d.getElementById('yataiSound')) {
      var b = d.createElement('button'); b.type = 'button'; b.id = 'yataiSound'; b.className = 'yatai-sound';
      b.addEventListener('click', function (e) { e.stopPropagation(); setMuted(!muted); });
      close.parentNode.insertBefore(b, close);
      var live = d.createElement('div'); live.id = 'yataiLive'; live.className = 'yatai-live'; live.setAttribute('aria-live', 'polite'); d.body.appendChild(live);
    }
    setMuted(muted);
    /* 音は、屋台の中で最初に触ったときから（ブラウザの決まり）。City から開いた窓は、許されていればすぐ鳴る */
    var kick = function () { if (!muted) musicStart(); };
    d.addEventListener('pointerdown', kick, { capture: true });
    d.addEventListener('keydown', kick, { capture: true });
    setTimeout(kick, 60);
    /* 選ぶ音・カードのかたむき */
    d.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.menu-card,.ticket-card,.hook-card,.gun-card')) sfx('select');
      else if (e.target.closest && e.target.closest('.btn')) sfx('tap');
    }, true);
    /* 屋台の絵：指の動きに合わせて、奥と手前が少しずれる（立体感） */
    var stage = d.querySelector('.stage');
    if (stage && svg && !reduced) {
      stage.addEventListener('pointermove', function (e) {
        if (d.body.classList.contains('yatai-playing')) return;
        var r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        svg.style.transform = 'scale(1.05) translate(' + (-x * 10) + 'px,' + (-y * 6) + 'px)';
      });
      stage.addEventListener('pointerleave', function () { svg.style.transform = ''; });
    }
    /* 遊ぶ・作るあいだ */
    var overlay = d.querySelector('.game-overlay, .cook-overlay');
    var cookFx = null;
    function sync() {
      var on = !!overlay && overlay.classList.contains('show');
      if (d.body.classList.contains('yatai-playing') === on) return;
      d.body.classList.toggle('yatai-playing', on);
      duck(on);
      if (overlay && overlay.classList.contains('cook-overlay')) cooking(on);
    }
    /* 食べ物の屋台：作りはじめ → 音と湯気、できあがり → チン！とキラキラ */
    var LOOP = { kakigori: 'shave', karaage: 'sizzle', takoyaki: 'sizzle' }, PART = { kakigori: 'ice', karaage: 'steam', takoyaki: 'steam' };
    function cooking(on) {
      var stageEl = d.getElementById('cookStage');
      if (cookFx) { cookFx.stop(); cookFx = null; }
      if (on) { loopStart(LOOP[STALL] || 'sizzle'); cookFx = particles(stageEl, PART[STALL] || 'steam'); tilt(d.querySelector('.cook-card'), 5); }
      else loopStopAll();
    }
    if (overlay && typeof MutationObserver === 'function') new MutationObserver(sync).observe(overlay, { attributes: true, attributeFilter: ['class'] });
    var actions = d.getElementById('cookActions');
    if (actions && d.querySelector('.cook-overlay') && typeof MutationObserver === 'function') {
      new MutationObserver(function () {
        if (actions.style.display === 'none') return;
        loopStopAll(); if (cookFx) { cookFx.stop(); cookFx = null; }
        sfx('ding'); cookFx = particles(d.getElementById('cookStage'), 'sparkle');
        banner('おまちどおさま！', { kind: 'food' });
      }).observe(actions, { attributes: true, attributeFilter: ['style'] });
      var step = d.getElementById('cookStep');
      if (step) new MutationObserver(function () { if (d.body.classList.contains('yatai-playing') && actions.style.display === 'none') sfx(STALL === 'kakigori' && /シロップ|かけ/.test(step.textContent) ? 'pour' : 'step'); }).observe(step, { childList: true, characterData: true, subtree: true });
    }
    sync();
    d.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var btn = d.getElementById('closeBtn');
      if (btn) { e.preventDefault(); btn.click(); }
    });
    /* 閉じるとき・隠れたときは音を止める */
    d.addEventListener('visibilitychange', function () { if (d.hidden) { musicStop(); loopStopAll(); } else if (!muted) musicStart(); });
    w.addEventListener('pagehide', function () { musicStop(); loopStopAll(); });
    if (close) close.addEventListener('click', function () { musicStop(); loopStopAll(); });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', setup); else setup();
})();
