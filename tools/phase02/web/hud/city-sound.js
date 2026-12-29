/* City の効果音（2026-12-20 創業者指示: 足音・雨・風・鳥。虫・カフェ・カップ・紙を折る・宝箱・鐘は「いらない」・紙・扉・宝箱・水やり・鐘）。
   ・創業者が用意した録音を、City 専用の 1 つのファイル hud/city-se.<版>.bin にまとめて使う（録音 → make_se.py → pack_audio.py）。録音が無い 紙飛行機・水やり だけ、ここで作る仮の音
   ・ファイルの出どころ: 効果音ラボ（商用可・表記不要・アプリの音として組み込み可・直リンク禁止・音だけの再配布禁止）
   ・環境音は、天気・時刻・屋内外・カフェとの近さで大きさを変える。同時に鳴らす 1 回の音は 14 個まで */
(function () {
  'use strict';
  if (window.SPCitySound) return;
  var PACK = /*SE_PACK*/{"url":"/hud/city-se.2b1f1f37ff.bin","size":5278398,"files":{"bird":[2204310,512000],"door":[174287,16718],"gale-2":[2716310,640731],"gale-4":[890247,352757],"hato":[240323,31346],"knock":[135836,10031],"leaf":[191005,24659],"page":[159659,14628],"rain-1":[1243004,480653],"rain-2":[1723657,480653],"rainstart":[377830,192679],"run-g-1":[32604,2821],"run-g-2":[35425,2821],"run-g-3":[38246,2821],"run-g-4":[0,2508],"run-g-5":[41067,2821],"run-s-1":[2508,2508],"run-s-2":[5016,2508],"run-s-3":[43888,2821],"run-s-4":[7524,2508],"run-s-5":[10032,2508],"run-w-1":[46709,2821],"run-w-2":[49530,2821],"run-w-3":[12540,2508],"run-w-4":[77740,3135],"run-w-5":[15048,2508],"step-a-1":[97490,4075],"step-a-2":[107207,6896],"step-a-3":[114103,6896],"step-a-4":[101565,5642],"step-a-5":[120999,6896],"step-g-1":[52351,2821],"step-g-2":[55172,2821],"step-g-3":[17556,2508],"step-g-4":[57993,2821],"step-g-5":[80875,3135],"step-w-1":[84010,3135],"step-w-2":[93728,3762],"step-w-3":[90280,3448],"step-w-4":[60814,2821],"step-w-5":[87145,3135],"storm":[3997772,1280626],"tear":[145867,13792],"tonbi":[271669,106161],"uguisu":[215664,24659],"washi":[127895,7941],"wet-s-1":[63635,2821],"wet-s-2":[66456,2821],"wet-s-3":[69277,2821],"wet-s-4":[72098,2821],"wet-s-5":[74919,2821],"wetrun-s-1":[20064,2508],"wetrun-s-2":[22572,2508],"wetrun-s-3":[25080,2508],"wetrun-s-4":[27588,2508],"wetrun-s-5":[30096,2508],"wind-1":[3357041,640731],"wind-3":[570509,319738]}}/*END*/, FILES = Object.keys(PACK.files), A = window.AudioContext || window.webkitAudioContext, ctx = null, out = null, run = false, lv = 2, LV = [0, .45, 1, 1.7], buf = {}, air = {}, cnt = {}, busy = 0, frame = null, sky = { wx: '', tm: '', air: '10' }, bird = 0;
  var P2 = Math.PI * 2, SR = 24000;
  function make(sec, f, loop) {   // f(t, n, r) → 音。loop は終わりを頭に重ねて、つなぎ目を消す
    var x = loop ? 1 : 0, n = Math.round((sec + x) * SR), m = Math.round(sec * SR), d = new Float32Array(n), s = { a: 0, b: 0, c: 0 }, seed = 7; function r() { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }
    for (var i = 0; i < n; i++) d[i] = f(i / SR, r(), s); var b = ctx.createBuffer(1, m, SR), o = b.getChannelData(0); for (i = 0; i < m; i++) o[i] = d[i]; if (x) for (i = 0; i < SR; i++) { var k = i / SR; o[i] = d[i] * Math.sqrt(k) + d[m + i] * Math.sqrt(1 - k); } return b;
  }
  function lp(s, k, v, c) { s[k] += (v - s[k]) * c; return s[k]; }
  function e(t, at, de) { return t < 0 ? 0 : Math.min(1, t / at) * Math.exp(-t / de); }
  function sin(f, t) { return Math.sin(P2 * f * t); }
  function chirp(list) { return function (t) { var v = 0; for (var i = 0; i < list.length; i++) { var c = list[i], u = t - c[0]; if (u > 0 && u < c[1]) v += c[4] * Math.sin(P2 * (c[2] * u + (c[3] - c[2]) * u * u / (2 * c[1]))) * Math.pow(Math.sin(Math.PI * u / c[1]), 2); } return v; }; }
  /* 1 回の音: [仮の音, 大きさ] */
  var ONE = {
    'step.w': [function () { return make(.22, function (t, n, s) { return .9 * lp(s, 'a', n, .09) * e(t, .002, .035) * 3 + .35 * sin(105 - t * 120, t) * e(t, .002, .05) + .3 * lp(s, 'b', n, .3) * e(t - .07, .004, .02); }); }, .5],
    'step.s': [function () { return make(.18, function (t, n, s) { var l = lp(s, 'a', n, .25); return (n - l) * .22 * e(t, .001, .012) + l * .8 * e(t, .001, .03) + .4 * lp(s, 'b', n, .4) * e(t - .06, .002, .018); }); }, .5],
    'step.g': [function () { return make(.3, function (t, n, s) { var l = lp(s, 'a', n, .35); return l * (.5 + .5 * Math.abs(lp(s, 'b', n, .02)) * 9) * e(t, .02, .07) * .9; }); }, .5],
    'run.w': [null, .55], 'run.s': [null, .5], 'run.g': [null, .55], 'step.a': [null, .55], 'run.a': [null, .7], 'wet.s': [null, .5], 'wetrun.s': [null, .55],
    uguisu: [null, .5], tonbi: [null, .35], hato: [null, .6], washi: [null, .3], knock: [null, .7], leaf: [null, .6], tear: [null, .7], rainstart: [null, .8],
    page: [function () { return make(.5, function (t, n, s) { var l = lp(s, 'a', n, .5 - t * .5); return (n - l) * .3 * Math.pow(Math.sin(Math.PI * Math.min(1, t / .45)), 1.5) * (.6 + .4 * sin(17, t)); }); }, .6],
    plane: [function () { return make(1.9, function (t, n, s) { var c = .04 + .22 * Math.sin(Math.PI * t / 1.9), l = lp(s, 'a', n, c); lp(s, 'b', l, c * .4); return (l - s.b) * 1.7 * Math.pow(Math.sin(Math.PI * t / 1.9), 1.4); }); }, .7],
    door: [function () { return make(1.1, function (t, n, s) { var l = lp(s, 'a', n, .2); return l * 1.6 * e(t, .001, .018) + .5 * sin(190, t) * e(t, .001, .03) + l * 1.1 * e(t - .11, .001, .02) + .1 * sin(240 + 90 * t + 14 * sin(9, t), t) * e(t - .2, .15, .3) + .7 * lp(s, 'b', n, .05) * e(t - .25, .2, .25); }); }, .5],
    water: [function () { var L = []; for (var i = 0; i < 70; i++) L.push([.1 + i * .031 + (i * 7 % 5) * .009, .05 + (i % 4) * .015, 500 + i * 137 % 900, 900 + i * 211 % 1300, .13]); var c = chirp(L); return make(2.8, function (t, n, s) { return c(t) + lp(s, 'a', n, .4) * .16 * Math.min(1, t * 5) * Math.max(0, Math.min(1, (2.7 - t) * 2)); }); }, .8]
  };
  /* 流れ続ける音: [仮の音, 大きさ（天気 w・時刻 m・屋外 o・カフェ c）] */
  var AIR = {
    bird: [null, function (w, m, o) { return (w === 'clear' || w === 'cloud') && (m === 'morning' || m === 'day') ? (m === 'morning' ? .7 : .3) * (o ? 1 : 0) : 0; }],
    storm: [null, function (w, m, o) { return w === 'storm' ? .75 * (o ? 1 : .35) : 0; }],
    gale: [null, function (w, m, o) { return (w === 'storm' ? .5 : w === 'snow' ? .4 : 0) * (o ? 1 : 0); }],
    rain: [function () { return make(6, function (t, n, s) { var l = lp(s, 'a', n, .45); return (n - l) * .16 + lp(s, 'b', n, .12) * .35 + (Math.abs(n) > .9985 ? n * .5 : 0); }, 1); }, function (w, m, o) { return (w === 'rain' ? .9 : 0) * (o ? 1 : .3); }],
    wind: [function () { return make(9, function (t, n, s) { return lp(s, 'b', lp(s, 'a', n, .05), .08) * 3 * (.55 + .3 * sin(1 / 9 * 2, t) + .15 * sin(1 / 9 * 5, t)); }, 1); }, function (w, m, o) { return ({ storm: 0, snow: 0, fog: .35, cloud: .45, rain: .3 }[w] || .25) * (o ? 1 : 0); }]
  };
  var ALT = { 'run.a': 'step.a', 'step.s': 'run.s', 'wet.w': 'step.w', 'run.g': 'step.g' };   // 録音が無いとき、代わりに使う音（石畳を歩く音は、アスファルトを走る録音の 1 歩を小さく鳴らす）
  function files(k) { var n = k.replace('.', '-'); return FILES.filter(function (f) { return f === n || f.indexOf(n + '-') === 0 && /^\d$/.test(f.slice(n.length + 1)); }); }
  /* 効果音は 1 つのファイル。短い音が先に入っていて、届いた分から使う。中身は 0x5A で反転してある（tools/p03b/pack_audio.py） */
  var got = null, have = 0, asks = [], going = false, again = 0;
  function cut(p) { var a = got.slice(p[0], p[0] + p[1]); for (var i = 0; i < a.length; i++) a[i] ^= 0x5A; return a.buffer; }
  function tell() { asks = asks.filter(function (q) { if (have < q[0][0] + q[0][1]) return true; q[1](cut(q[0])); return false; }); }
  function pull() {
    if (going) return; going = true; have = 0;
    fetch(PACK.url).then(function (r) {
      if (!r.ok) throw Error('HTTP_' + r.status); got = new Uint8Array(PACK.size);
      var put = function (v) { if (have + v.length > PACK.size) throw Error('SE_SIZE'); got.set(v, have); have += v.length; tell(); }, end = function () { if (have !== PACK.size) throw Error('SE_SHORT'); };
      if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { put(new Uint8Array(b)); end(); });
      var rd = r.body.getReader(); return (function next() { return rd.read().then(function (x) { if (x.done) return end(); put(x.value); return next(); }); })();
    }).catch(function (e) { going = false; got = null; have = 0; again = Date.now() + 10000; asks.splice(0).forEach(function (q) { q[2](e); }); });
  }
  function bytes(f) { return new Promise(function (ok, ng) { var p = PACK.files[f]; if (got && have >= p[0] + p[1]) return ok(cut(p)); if (!going && Date.now() < again) return ng(Error('SE_WAIT')); asks.push([p, ok, ng]); pull(); }); }
  function load(f, loop) {
    return buf[f] || (buf[f] = bytes(f).then(function (b) { return new Promise(function (ok, ng) { ctx.decodeAudioData(b, ok, ng); }); }).then(function (b) { return loop ? seam(b) : b; }).catch(function (e) { delete buf[f]; fail[f] = 1; throw e; }));
  }
  function seam(b) {   // 流し続ける録音: 終わりの 1.5 秒を頭に重ねて、つなぎ目を消す
    var R = b.sampleRate, c = Math.round(.1 * R), x = Math.round(1.5 * R), m = b.length - 2 * c - x, o = ctx.createBuffer(b.numberOfChannels, m, R); if (m < x) return b;
    for (var h = 0; h < b.numberOfChannels; h++) { var s = b.getChannelData(h), d = o.getChannelData(h); d.set(s.subarray(c, c + m)); for (var i = 0; i < x; i++) { var k = i / x; d[i] = s[c + i] * Math.sqrt(k) + s[c + m + i] * Math.sqrt(1 - k); } } return o;
  }
  function get(k, f, loop) {   // 録音 → 無ければ近い録音 → 仮の音
    var L = files(k); if (!L.length && !f && ALT[k] || !L.length && k === 'step.s') { var a = ALT[k]; L = files(a); f = f || (ONE[a] && ONE[a][0]); k = L.length ? k : a; }
    var syn = function () { return f ? buf['~' + k] || (buf['~' + k] = Promise.resolve(f())) : Promise.reject(Error('NO_SOUND')); }; if (!L.length) return syn();
    var n = Math.floor(Math.random() * L.length); if (L.length > 1 && L[n] === was[k]) n = (n + 1) % L.length; was[k] = L[n]; return load(L[n], loop).catch(syn);
  }
  var was = {}, fail = {};
  function wake() { if (!A || !lv) return false; if (!ctx) { ctx = new A(); out = ctx.createGain(); out.gain.value = LV[lv]; out.connect(ctx.destination); } if (ctx.state !== 'running') ctx.resume().catch(function () { }); return true; }
  function play(k) {
    if (sky.air[0] === '1' && /^(step|run)\.s$/.test(k) && (sky.wx === 'rain' || sky.wx === 'storm')) k = k[0] === 's' ? 'wet.s' : 'wetrun.s';   // 雨の日の屋外は、濡れた道の足音
    var o = ONE[k]; if (!o || !lv || document.hidden || !ctx || ctx.state !== 'running' || busy >= 14) return; cnt[k] = (cnt[k] || 0) + 1; busy++;
    get(k, o[0]).then(function (b) { var s = ctx.createBufferSource(), g = ctx.createGain(), st = /^(step|run|wet|wetrun)\./.test(k); s.buffer = b; g.gain.value = o[1] * (st ? .8 + Math.random() * .3 : 1); s.playbackRate.value = st ? .93 + Math.random() * .14 : 1; s.connect(g); g.connect(out); s.onended = function () { busy--; }; s.start(); }, function () { busy--; });
  }
  function mix() {
    if (!run || !ctx || ctx.state !== 'running') return; var o = sky.air[0] === '1', c = +sky.air[1] / 9 || 0;
    for (var k in AIR) (function (k) {
      var v = AIR[k][1](sky.wx, sky.tm, o, c), a = air[k]; if (!a && v > .01) { a = air[k] = { g: ctx.createGain(), v: 0 }; a.g.gain.value = 0; a.g.connect(out); get(k, AIR[k][0], true).then(function (b) { if (air[k] !== a) return; a.s = ctx.createBufferSource(); a.s.buffer = b; a.s.loop = true; a.s.connect(a.g); a.s.start(); }, function () { }); }
      if (a && a.v !== v) { a.v = v; a.g.gain.setTargetAtTime(v, ctx.currentTime, .8); }
      if (a && v <= .01 && !a.t) a.t = setTimeout(function () { a.t = 0; if (a.v > .01 || air[k] !== a) return; if (a.s) a.s.stop(); a.g.disconnect(); delete air[k]; }, 5000);
    })(k);
    if (Date.now() > bird) {   // 鳥: 晴れ・くもりの朝と昼、屋外だけ。時々 1 羽（朝はウグイス、昼はトンビが多め）
      if (bird && o && (sky.wx === 'clear' || sky.wx === 'cloud') && (sky.tm === 'morning' || sky.tm === 'day')) { var B = sky.tm === 'morning' ? ['uguisu', 'uguisu', 'hato'] : ['tonbi', 'tonbi', 'hato', 'washi']; play(B[Math.floor(Math.random() * B.length)]); }
      bird = Date.now() + (bird ? 14000 + Math.random() * 22000 : 6000);
    }
  }
  function tap() { if (!run && !ctx) return; if (wake()) { mix(); first = 0; } } var first = 0;
  function hear(d) { ['pointerup', 'touchend', 'keydown'].forEach(function (t) { d.addEventListener(t, tap, true); }); }
  hear(document); document.addEventListener('visibilitychange', function () { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (run || ctx) ctx.resume().then(mix, function () { }); });
  setInterval(mix, 500);
  window.SPCitySound = {
    play: play,
    start: function (f) { frame = f; run = true; first = 1; sky.tm = ''; try { hear(f.contentDocument); f.contentWindow.hubHudSfx = function (n) { if (/^elev\./.test(n)) { if (window.SPCityElevator) window.SPCityElevator.on(n.slice(5)); return; } play(n); }; } catch (x) { } if (navigator.userActivation && navigator.userActivation.hasBeenActive) tap(); },
    stop: function () { run = false; first = 0; for (var k in air) { if (air[k].s) air[k].s.stop(); air[k].g.disconnect(); } air = {}; },
    sky: function (w, m, a) { if (!/^[01]\d$/.test(a || '')) a = '10'; var was = sky.tm, w0 = sky.wx; if (w === sky.wx && m === was && a === sky.air) return; sky = { wx: w, tm: m, air: a }; if (run && w0 && (w === 'rain' || w === 'storm') && w0 !== 'rain' && w0 !== 'storm' && sky.air[0] === '1') play('rainstart'); mix(); },
    level: function (v) { lv = v === 0 || v === 1 || v === 3 ? v : 2; if (lv) wake(); if (out) out.gain.setTargetAtTime(LV[lv], ctx.currentTime, .05); },
    state: function () { var a = {}; for (var k in air) if (air[k].s) a[k] = +air[k].g.gain.value.toFixed(2); return { run: !!ctx && ctx.state === 'running' && run, level: lv, files: FILES.length, failed: Object.keys(fail), air: a, count: Object.assign({}, cnt), sky: sky }; },
    _all: { files: FILES, one: ONE, air: AIR, ctx: function () { wake(); return ctx; } }
  };
})();
