/* ♪ ボタン（2026-12-26 創業者指示「音符ボタン追加して、効果音オンオフの切り替えできるようにして」）。
   City の設定の「効果音」と同じ場所（この端末の sp_city_look の se）に覚えるので、入口で消せば City でも消えている。
   入口の画面ではメイン BGM、City に入ったら効果音だけ（2026-12-26 創業者指示）。♪ は、いまいる場所の音を消す・鳴らす。
   上の帯がある画面では「問い合わせ」の左、帯の無い画面（ロゴ・はじめから／つづきから・ログイン）では右上に出す */
(function () {
  'use strict';
  var KEY = 'sp_city_look', fixed = null, want = false, snd = null, ctx = null, vol = null;
  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function on() { return String(read().se) !== '0'; }
  function draw() { document.querySelectorAll('.snd-note').forEach(function (b) { var v = on(); b.setAttribute('aria-pressed', String(v)); b.setAttribute('aria-label', v ? '音楽と効果音: 鳴る（押すと消えます）' : '音楽と効果音: 消えている（押すと鳴ります）'); b.title = v ? '音を消す' : '音を鳴らす'; }); }
  function flip(e) {
    e.preventDefault(); e.stopPropagation(); var l = read(); if (on()) { l.sb = l.se || '2'; l.se = '0'; } else l.se = l.sb && l.sb !== '0' ? l.sb : '2';
    try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (x) { /* 保存できない端末 */ } draw(); tune(); window.dispatchEvent(new CustomEvent('spsound', { detail: on() }));
  }
  /* メイン BGM（City と同じ曲）。録音が小さめなので、鳴らすときだけ大きくする。ブラウザの決まりで、最初に画面を押すまでは鳴らない */
  function play() { return want && on() && !document.hidden && window.top === window; }   // City の中に開いたパスポートの本では鳴らさない
  function level() { var t = snd.currentTime, d = snd.duration || 1e9; return play() ? 1.4 * Math.max(0, Math.min(1, t / 2 + .05, (d - t) / 3)) : 0; }
  function tune() {
    if (!play()) { if (snd) { vol.gain.setTargetAtTime(0, ctx.currentTime, .1); snd.pause(); } return; }
    if (!snd) { if (!(navigator.userActivation && navigator.userActivation.hasBeenActive)) return; var A = window.AudioContext || window.webkitAudioContext; if (!A) return; snd = new Audio(); snd.loop = true; snd.src = window.SP_REAL ? '/hud/city-bgm.a721ecb5f6.m4a' : 'hud/city-bgm.a721ecb5f6.m4a'; ctx = new A(); vol = ctx.createGain(); vol.gain.value = 0; ctx.createMediaElementSource(snd).connect(vol); vol.connect(ctx.destination); snd.ontimeupdate = function () { vol.gain.setTargetAtTime(level(), ctx.currentTime, .15); }; }
    if (ctx.state !== 'running') ctx.resume().catch(function () { }); if (snd.paused) { var p = snd.play(); if (p) p.catch(function () { /* 次に押したときに鳴らす */ }); }
  }
  ['pointerup', 'touchend', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { setTimeout(tune, 0); }, true); }); document.addEventListener('visibilitychange', tune);
  /* 入口を出たら、曲のファイルを手放す（つかんだままだと、City の設定で同じ曲を流すとき、読み込みを待たされる） */
  function drop() { if (!snd) return; var s = snd, c = ctx; vol.gain.setTargetAtTime(0, c.currentTime, .1); snd = ctx = vol = null; s.ontimeupdate = null; setTimeout(function () { s.pause(); s.removeAttribute('src'); s.load(); c.close(); }, 400); }
  function make(c) { var b = document.createElement('button'); b.type = 'button'; b.className = 'snd-note' + c; b.textContent = '♪'; b.addEventListener('click', flip); return b; }
  window.SPSoundNote = { on: on, bgm: function (v) { want = !!v; if (want) tune(); else drop(); }, state: function () { return { want: want, on: !!snd && !snd.paused && ctx.state === 'running', gain: vol ? vol.gain.value : 0 }; }, after: function (id) {
    var bar = document.querySelector('#app .topbar'); if (bar && !bar.querySelector('.snd-note')) { var h = bar.querySelector('.sp'); h ? h.after(make('')) : bar.appendChild(make('')); }
    if (!fixed) { fixed = make(' is-fixed'); document.body.appendChild(fixed); } fixed.hidden = !!bar || ['01', '08'].indexOf(id) < 0; draw();
  } };
})();
