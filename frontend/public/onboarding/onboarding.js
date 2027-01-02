/* はじめての冒険（12/1 オーナー。docs/plans/09-onboarding-and-missions.md）。
   ①ロゴ（今のまま）→ ②SchoolPark の演出 → ③本と扉 → ④Emu の見本 → ⑤冷蔵庫くんとパスポート → ⑥〜⑰（続きの段で足す）。

   - 既存の画面・ログイン・ガイド（reizo-tour）は変えない。上にかぶせて「話す・指す・待つ」だけ。
   - 進み具合はサーバー（/api/emu/onboarding）。LINE・Google のログインで画面が移っても続きから。
   - 全員に出す（サーバーの rollout。運営が 'owner' にすると運営と ?onboarding=1 だけ）。スキップは完了と区別し、設定から続きへ戻れる。
   - 音：②は効果音だけ（声は録音が届いたら /onboarding/schoolpark-voice.mp3 を置けば鳴る）。 */
(function () {
  'use strict';
  if (window.EmuOnboarding) return;
  var API = 'https://emu-realtime.onrender.com/api/emu/onboarding';
  var d = document, w = window;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var K = { done: 'emuOb.done', stage: 'emuOb.stage', intro: 'emuOb.intro', force: 'emuOb.force', carry: 'emuOb.carry' };
  try { if (/[?&]onboarding=1\b/.test(location.search)) store.set(K.force, '1'); if (/[?&]onboarding=0\b/.test(location.search)) store.del(K.force); } catch (e) {}
  /* サーバーに聞けたときだけ全員に出す（聞けない・古いサーバーのときは今までどおり） */
  var rollout = 'owner';
  var rolloutReady = fetch(API + '/rollout', { signal: AbortSignal.timeout(8000) }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) { rollout = v && v.rollout === 'all' ? 'all' : 'owner'; }).catch(function () {});
  function isOwner() {
    var a = String(w.connectedAccount || store.get('emuWallet') || '').toLowerCase();
    var list = (w.SP_OPERATOR_ADDRS || []).map(function (x) { return String(x).toLowerCase(); });
    return !!a && list.indexOf(a) >= 0;
  }
  function maintenanceActive() { return d.body && d.body.classList.contains('emu-maintenance-open'); }
  function operatorLogin() { try { return !!sessionStorage.getItem('emu.opLogin') && !isOwner(); } catch (_) { return false; } }
  /* 2027-01-02 創業者「初めての冒険はいらない」: だれにも出さない（運営・途中の人・?onboarding=1 も同じ）。記録と、ミッション帳・パスポートをつなぐ道具はそのまま残す。
     試験だけが、ページを読む前に __emuAdventure を置いて動かす */
  var ADVENTURE = w.__emuAdventure === true;
  function active() { if (!ADVENTURE || maintenanceActive() || operatorLogin()) return false; return rollout === 'all' || store.get(K.force) === '1' || !!carryPending() || isOwner(); }
  /* 本人の別のパスポートで入り直して、冒険の進みを引きつぐ途中（引きつぎ券は60分） */
  function carryPending() { try { var c = JSON.parse(store.get(K.carry) || 'null'); if (c && c.ticket && Date.now() - c.at < 3600000) return c; } catch (e) {} store.del(K.carry); return null; }

  /* ───────── 音（効果音だけ。声は差し替え用のファイルがあれば鳴らす） ─────────
     12/1 夜 オーナー「音がズレてる・割れてる・少し止まってる」：
     - 割れ：音を全部ひとつの出口（コンプレッサー）に通し、重なっても割れないようにする。立ち上がりもなめらかに。
     - ズレ・止まり：setTimeout ではなく、音の時計（AudioContext の時刻）に先に全部予約する。画面が忙しくても遅れない。 */
  var ac = null, bus = null, scheduledSounds = [], voicePlayer = null;
  function stopSceneSounds() { scheduledSounds.splice(0).forEach(function (sound) { try { sound.stop(); } catch (_) {} }); if (voicePlayer) { voicePlayer.pause(); voicePlayer = null; } }
  function audio() {
    if (!ac) {
      var A = w.AudioContext || w.webkitAudioContext; if (!A) return null;
      try { ac = new A(); } catch (e) { return null; }
      var comp = ac.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.25;
      bus = ac.createGain(); bus.gain.value = 0.8; bus.connect(comp); comp.connect(ac.destination);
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

  /* ───────── 冷蔵庫くん（12/1 オーナー「冷蔵庫くんは勝手に変えないで」：いつもの冷蔵庫くんの絵 /assets/mascot.jpg をそのまま使う） ───────── */
  var FRIDGE = '<img class="ob-fridge" src="/assets/mascot.jpg" alt="冷蔵庫くん">';

  /* ───────── 話す・指す・待つ（⑥〜⑰でも使う） ─────────
     12/1 夜 オーナー：冷蔵庫くんは「まん中で大きく」。ボタンを押してもらうときだけ、ガイドのように
     押すところのそばへ小さくよけて、邪魔にならないようにする。
       話すとき（mode:'talk'）：まん中に大きく。うしろを少し暗くする。
       押してもらうとき（mode:'guide'）：押すところを光らせ、吹き出しはそのそば（上か下か横）へ。うしろは暗くしない。 */
  var runController = null, skipButton = null, skipSaving = Promise.resolve();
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
  function skipKey() { return 'emuOb.skip.' + String(w.auth && w.auth.currentUser && w.auth.currentUser.uid || w.connectedAccount || 'beforeLogin'); }
  function showSkip() {
    if (!skipButton) {
      skipButton = el('button', 'ob-skip', '冒険をスキップ'); skipButton.id = 'obSkip'; skipButton.type = 'button';
      skipButton.onclick = skipAdventure; d.body.appendChild(skipButton);
    }
    skipButton.hidden = false;
  }
  function stopAdventure() {
    if (runController) runController.abort();
    if (!introComplete) introPromise = null;
    currentStep = ''; quiet(); hidePreview(); stopSceneSounds();
    if (skipButton) skipButton.hidden = true;
    d.documentElement.classList.remove('ob-logo-hold');
    d.querySelectorAll('.ob-layer,.ob-gift').forEach(function (node) { node.remove(); });
    if (w.SpPassportWelcome) w.SpPassportWelcome.close();
  }
  function dismissEntry() { var logo = d.getElementById('logoScreen'); if (logo) logo.style.display = 'none'; d.documentElement.classList.remove('ob-logo-hold'); }
  function skipAdventure() {
    var key = skipKey(), loggedIn = entered();
    store.set(key, '1'); stopAdventure();
    if (loggedIn) {
      skipSaving = api('/skip', {}, true).then(function (result) { if (result.ok && result.onboarding.skipped) store.del(key); }).catch(function () {});
      w.showEmuFeed?.();
      if (w.auth && w.auth.currentUser) w.dispatchEvent(new CustomEvent('emu-onboarding-finished', { detail: { uid: w.auth.currentUser.uid } }));
    } else {
      var wallet = d.getElementById('walletScreen'); if (wallet) wallet.style.display = 'flex';
    }
  }
  async function resumeAdventure() {
    if (running || entryPending) return;
    try {
      await skipSaving;
      var result = await api('/resume', {}, true);
      if (!result.ok || result.onboarding.skipped) throw new Error('RESUME_UNCONFIRMED');
      store.del(skipKey()); store.del('emuOb.skip.beforeLogin');
      if (typeof w.closeSpPanel === 'function') w.closeSpPanel('spSettingsPanel');
      runController = null; return run();
    } catch (_) { w.alert('冒険を再開できませんでした。通信を確かめて、もう一度押してください。'); }
  }

  var coach = null, dim = null, spot = null, spotTarget = null, spotRaf = 0, spotShades = [];
  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ensureCoach() {
    if (coach) return coach;
    dim = el('div', 'ob-dim'); dim.hidden = true; d.body.appendChild(dim);
    coach = el('div', 'ob-coach ob-talk'); coach.id = 'obCoach'; coach.hidden = true;
    coach.innerHTML = FRIDGE + '<div class="ob-bubble" role="dialog" aria-live="polite"><div class="who">冷蔵庫くん</div><div class="step"></div><div class="text"></div><div class="ob-extra"></div><div class="ob-actions"></div></div>';
    d.body.appendChild(coach);
    return coach;
  }
  function setMode(mode) {
    ensureCoach();
    var guide = mode === 'guide';
    coach.classList.toggle('ob-guide', guide); coach.classList.toggle('ob-talk', !guide);
    dim.hidden = guide || coach.hidden;
    if (!guide) { coach.style.left = ''; coach.style.top = ''; }
  }
  /* say({ text, step, mode, actions:[{label, primary, cls, onClick}], extra(node), wait }) → 押されたボタンの番号（Promise） */
  function say(o) {
    checkCancelled();
    ensureCoach(); coach.hidden = false; setMode(o.mode || (spotTarget ? 'guide' : 'talk'));
    var b = coach.querySelector('.ob-bubble'), nb = b.cloneNode(true); b.replaceWith(nb); b = nb;
    b.querySelector('.text').innerHTML = o.text || '';
    b.querySelector('.step').textContent = o.step || '';
    var extra = b.querySelector('.ob-extra'); extra.innerHTML = ''; if (o.extra) o.extra(extra);
    var box = b.querySelector('.ob-actions'); box.innerHTML = '';
    /* ボタンを押すたびの音は鳴らさない（12/1 オーナー「ボタン押すときの効果音はいらん」） */
    return cancellable(new Promise(function (resolve) {
      (o.actions || [{ label: 'つぎへ ›', primary: true }]).forEach(function (a, i) {
        var btn = el('button', (a.primary ? 'primary ' : '') + (a.cls || ''), a.label); btn.type = 'button';
        btn.onclick = function () { if (a.onClick) { var r = a.onClick(btn); if (r && typeof r.then === 'function') { r.then(function (ok) { if (ok !== false) resolve(i); }).catch(function () { btn.disabled = false; }); return; } if (r === false) return; } resolve(i); };
        box.appendChild(btn);
      });
      if (o.wait) o.wait.then(function (v) { resolve(v == null ? -1 : v); }, function () { resolve('failed'); });
    }));
  }
  function quiet() { if (coach) coach.hidden = true; if (dim) dim.hidden = true; point(null); }
  function hideSpot() {
    if (spot) spot.hidden = true;
    spotShades.forEach(function (shade) { shade.hidden = true; });
  }
  function point(target) {
    spotTarget = target || null;
    if (!spot) {
      spot = el('div', 'ob-spot'); spot.hidden = true; d.body.appendChild(spot);
      for (var i = 0; i < 4; i++) { var shade = el('div', 'ob-spot-shade'); shade.hidden = true; shade.setAttribute('aria-hidden', 'true'); d.body.appendChild(shade); spotShades.push(shade); }
    }
    cancelAnimationFrame(spotRaf);
    if (!spotTarget) { hideSpot(); if (coach && coach.classList.contains('ob-guide')) setMode('talk'); return; }
    setMode('guide');
    (function follow() {
      // A replaced frame/card must never leave a stale or zero-sized spotlight.
      var t = null, r = null;
      try { t = typeof spotTarget === 'function' ? spotTarget() : spotTarget; if (t && t.isConnected !== false && t.getBoundingClientRect) r = t.getBoundingClientRect(); } catch (_) {}
      if (r && [r.left, r.top, r.width, r.height].every(Number.isFinite) && r.width > 2 && r.height > 2 && r.left < innerWidth && r.top < innerHeight && r.left + r.width > 0 && r.top + r.height > 0) {
        var l = Math.max(0, r.left - 6), top = Math.max(0, r.top - 6), right = Math.min(innerWidth, r.left + r.width + 6), bottom = Math.min(innerHeight, r.top + r.height + 6);
        spot.hidden = false; spot.style.left = l + 'px'; spot.style.top = top + 'px'; spot.style.width = (right - l) + 'px'; spot.style.height = (bottom - top) + 'px';
        // Four rectangles keep the hole rectangular, even on very large screens.
        [[0, 0, innerWidth, top], [0, bottom, innerWidth, innerHeight - bottom], [0, top, l, bottom - top], [right, top, innerWidth - right, bottom - top]].forEach(function (box, i) {
          var shade = spotShades[i]; shade.hidden = false; shade.style.left = box[0] + 'px'; shade.style.top = box[1] + 'px'; shade.style.width = box[2] + 'px'; shade.style.height = box[3] + 'px';
        });
        if (coach && !coach.hidden) place({ left: l, top: top, width: right - l, height: bottom - top });
      } else {
        hideSpot();
        if (coach) { coach.style.left = ''; coach.style.top = ''; }
      }
      spotRaf = requestAnimationFrame(follow);
    })();
  }
  /* 吹き出しを、光らせたところのそば（重ならないところ）へ */
  function place(r) {
    // The mobile keyboard/browser bars can leave a smaller visible viewport.
    // Use content height, not the previous frame's constrained height. Otherwise
    // a short note can oscillate between the compact and full layout each frame.
    var vv = w.visualViewport, vx = vv ? vv.offsetLeft : 0, vy = vv ? vv.offsetTop : 0;
    var bubble = coach.querySelector('.ob-bubble'), cap = Math.min((vv ? vv.height : innerHeight) * .55, 420);
    var cw = coach.offsetWidth, ch = Math.max(56, Math.min(bubble.scrollHeight + bubble.offsetHeight - bubble.clientHeight, cap)), W = vx + (vv ? vv.width : innerWidth), H = vy + (vv ? vv.height : innerHeight), g = 14, m = 8, left, top;
    coach.style.setProperty('--ob-guide-room', cap + 'px');
    var cx = Math.min(Math.max(r.left + r.width / 2 - cw / 2, vx + m), W - cw - m);
    /* 12/1 夜 オーナー「被ってる」：横に置ける広さがあれば、まず横（つぎに入れる欄や、開いた選択肢にかぶらない） */
    if (W - (r.left + r.width) - g >= cw + m) { left = r.left + r.width + g; top = Math.min(Math.max(r.top, vy + m), H - ch - m); }
    else if (r.left - vx - g >= cw + m) { left = r.left - g - cw; top = Math.min(Math.max(r.top, vy + m), H - ch - m); }
    else if (H - (r.top + r.height) - g >= ch + m) { top = r.top + r.height + g; left = cx; }
    else if (r.top - vy - g >= ch + m) { top = r.top - g - ch; left = cx; }
    else {
      var above = r.top - vy - g - m, below = H - (r.top + r.height) - g - m;
      var room = Math.max(above, below);
      if (room >= 64) {
        coach.style.setProperty('--ob-guide-room', Math.floor(room) + 'px');
        ch = Math.min(ch, Math.floor(room));
        top = above >= below ? r.top - g - ch : r.top + r.height + g;
      } else top = r.top > (vy + H) / 2 ? vy + m : H - ch - m;
      left = cx;
    }
    coach.style.left = Math.round(left) + 'px'; coach.style.top = Math.round(top) + 'px';
  }
  /* 押してもらったあと（理由を選ぶ窓などが開く）：光とまわりの暗さを消して、吹き出しは右下へよける（12/1 夜「グレーになってわかりにくい」） */
  function release() {
    spotTarget = null; cancelAnimationFrame(spotRaf);
    hideSpot();
    if (!coach || coach.hidden) return;
    setMode('guide');
    /* 12/1 夜（本番で通して確認）：右下に置くと、開いた窓の「Goodを届ける」などのボタンにかぶっていた。
       開いている窓があれば、四すみのうち窓にいちばんかぶらないところへ置く */
    var cw = coach.offsetWidth, ch = coach.offsetHeight, W = innerWidth, H = innerHeight, m = 12;
    var corners = [[W - cw - m, H - ch - m], [W - cw - m, m], [m, H - ch - m], [m, m]];
    var boxes = [].slice.call(d.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open]')).map(function (x) {
      var card = x.querySelector('.emu-sheet-card, .modal-content, [class*="card"]') || x, r = card.getBoundingClientRect();
      return r.width > 40 && r.height > 40 && r.width < W - 8 ? r : null;
    }).filter(Boolean);
    var best = corners[0], bestHit = Infinity;
    corners.forEach(function (c) {
      var hit = boxes.reduce(function (s, r) { var w = Math.max(0, Math.min(c[0] + cw, r.right) - Math.max(c[0], r.left)), h = Math.max(0, Math.min(c[1] + ch, r.bottom) - Math.max(c[1], r.top)); return s + w * h; }, 0);
      if (hit < bestHit) { bestHit = hit; best = c; }
    });
    coach.style.left = Math.max(8, best[0]) + 'px';
    coach.style.top = Math.max(8, best[1]) + 'px';
  }
  function waitFor(test, ms, signal, independent) {
    if (!independent) checkCancelled();
    var runSignal = !independent && runController && runController.signal;
    var waiting = new Promise(function (resolve) {
      var t0 = Date.now(), timer, stopped = false;
      function done(value) { if (stopped) return; stopped = true; clearTimeout(timer); if (signal) signal.removeEventListener('abort', abort); if (runSignal) runSignal.removeEventListener('abort', abort); resolve(value); }
      function abort() { done(null); }
      if (runSignal) runSignal.addEventListener('abort', abort, { once: true });
      if (signal) { if (signal.aborted) return done(null); signal.addEventListener('abort', abort, { once: true }); }
      (async function poll() {
        var value;
        try { value = await test(); } catch (e) { done(null); return; }
        if (stopped) return;
        if (value) return done(value);
        if (ms && Date.now() - t0 >= ms) return done(null);
        timer = setTimeout(poll, 500);
      })();
    });
    return independent ? waiting : cancellable(waiting);
  }

  /* ───────── サーバー ───────── */
  async function headers() { return typeof w.emuAuthHeaders === 'function' ? await w.emuAuthHeaders(false) : {}; }
  async function api(path, body, independent) {
    var runSignal = runController && runController.signal;
    if (!independent) checkCancelled(runSignal);
    if (sessionChanged()) throw new Error('ACCOUNT_CHANGED');
    var account = String(w.connectedAccount || ''), ownerUid = w.auth && w.auth.currentUser && w.auth.currentUser.uid;
    var h = Object.assign({ 'Content-Type': 'application/json' }, await headers());
    if (sessionChanged() || account !== String(w.connectedAccount || '') || ownerUid !== (w.auth && w.auth.currentUser && w.auth.currentUser.uid)) throw new Error('ACCOUNT_CHANGED');
    if (!independent) checkCancelled(runSignal);
    var r = await fetch(API + path, body ? { method: 'POST', headers: h, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) } : { headers: h, signal: AbortSignal.timeout(15000) });
    if (!independent) checkCancelled(runSignal);
    if (account !== String(w.connectedAccount || '') || ownerUid !== (w.auth && w.auth.currentUser && w.auth.currentUser.uid)) throw new Error('ACCOUNT_CHANGED');
    var v = await r.json().catch(function () { return {}; });
    if (!r.ok) { var e = new Error(v.error || ('HTTP ' + r.status)); e.status = r.status; e.body = v; throw e; }
    return v;
  }
  var me = null;
  async function load() { me = await api('/me?summary=1'); return me; }
  async function mark(step) {
    checkCancelled();
    point(null);
    var write = api('/step', { step: step, evidence: TOOLS.evidence || {} });
    var result = await Promise.all([write, say({ step: '進み具合を保存', text: 'この体験を保存しているよ…', actions: [], wait: write })]);
    if (me) me.onboarding = result[0].onboarding;
  }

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
  var NOTES = ['/ehon/common/deco-note-pink.webp', '/ehon/common/deco-note-double.webp', '/ehon/common/deco-note-green.webp'];
  var POPS = NOTES.concat(['/ehon/common/deco-star.webp', '/ehon/common/deco-flower.webp', '/ehon/common/deco-leaf.webp',
    '/ehon/text/pop-blue-bulb.webp', '/ehon/text/pop-blue-rocket.webp', '/ehon/text/pop-blue-map.webp', '/ehon/text/pop-life-heart.webp', '/ehon/text/pop-money-coin.webp', '/ehon/text/pop-net-letter.webp']);
  var bookCssP = null;
  function bookCss() {
    if (bookCssP) return bookCssP;
    return (bookCssP = new Promise(function (resolve) {
      if (d.getElementById('obBookFxCss')) return resolve();
      var l = d.createElement('link'); l.id = 'obBookFxCss'; l.rel = 'stylesheet'; l.href = '/admin/room1/book-fx.css';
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
      + '<div class="ob-door"><div class="frame"><div class="light"></div><div class="panel"></div></div><i class="ob-door-glow"></i></div>'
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

  /* ───────── ④ Emu の見本（知識を読む）─────────
     知識を読む（knowledge.html）は、投稿を親の画面から受け取って並べる。ログイン前の見本では、ここで
     公開の投稿（だれでも読める posts）を新しい順に12件読んで渡す（12/1 オーナー「読み込めてないの」） */
  var preview = null;
  function showPreview() {
    if (preview) return preview;
    preview = scene('ob-preview');
    var f = d.createElement('iframe'); f.src = '/knowledge.html'; f.title = '知識を読む（見本）'; f.setAttribute('tabindex', '-1');
    preview.appendChild(f); preview.appendChild(el('div', 'veil'));
    var onMsg = function (e) {
      if (!preview || e.source !== f.contentWindow || !e.data || e.data.type !== 'emu-knowledge-ready') return;
      previewPosts().then(function (posts) {
        try { f.contentWindow.postMessage({ type: 'emu-knowledge-posts', posts: posts, append: false, hasMore: false, totalCount: posts.length, account: '', isOwner: false,
          monthlyTheme: String(w.currentTheme || 'ふりかえる'), monthlyCopy: String(w.currentThemeCopy || ''), drafts: [], scheduledCount: 0, helpedCount: 0 }, location.origin); } catch (err) {}
      });
    };
    w.addEventListener('message', onMsg);
    preview._off = function () { w.removeEventListener('message', onMsg); };
    return preview;
  }
  async function previewPosts() {
    try {
      var opt = (w.db && w.db.app && w.db.app.options) || {};
      if (!opt.projectId || !opt.apiKey || typeof w._spRestFields !== 'function') return [];
      var r = await fetch('https://firestore.googleapis.com/v1/projects/' + opt.projectId + '/databases/(default)/documents:runQuery?key=' + encodeURIComponent(opt.apiKey), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'posts' }], orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }], limit: 16 } }) });
      var rows = await r.json();
      return (Array.isArray(rows) ? rows : []).filter(function (x) { return x.document; }).map(function (x) {
        var v = w._spRestFields(x.document.fields || {}), id = decodeURIComponent(String(x.document.name).split('/').pop());
        if (v.knowledgeLab && v.knowledgeLab.tombstone) return null;
        if (v.deleted || v.status === 'draft' || v.questOnly) return null;
        return { id: id, title: v.title || '', body: v.body || '', tags: v.tags || '', address: v.address || '', displayName: v.displayName || '',
          userType: v.userType || 'free', imageUrl: v.imageUrl || '', goodCount: Number(v.goodCount) || 0, changeCount: Number(v.changeCount) || 0, acceptedChangeCount: Number(v.acceptedChangeCount) || 0,
          goodUsers: [], changeUsers: [], facets: [], quotePostId: '', createdAt: v.createdAt || x.document.createTime || '' };
      }).filter(Boolean).slice(0, 12);
    } catch (e) { return []; }
  }
  function hidePreview() { if (preview) { if (preview._off) preview._off(); preview.remove(); preview = null; } }

  /* ───────── ⑤ 冷蔵庫くん：はじめまして → パスポート ─────────
     12/1 夜 オーナー：「この街の案内係だよ → SchoolParkの頼れる相棒さ！」、ほかの言い方も直す。
     パスポートは、LINE などを使わずにその場で作る（ゲストのパスポート）。本物の SchoolPark パスポートの画面を開いて、
     ID・名前・写真・入った日を1つずつ説明しながら作る。LINE・Google・メール・ウォレットは、さいごに「失くさないように」つなぐ。 */
  async function welcome() {
    showPreview();
    await sleep(900);
    var carrying = carryPending(), returningLogin = store.get(K.stage) === 'existing-login';
    // The ordinary login owns authentication. Do not cover it with another
    // "log in again" dialog while its session is still being restored.
    if (carrying || returningLogin) {
      if (entered()) return;
      quiet(); hidePreview();
      if (w.CHES && typeof w.CHES.whenAuthStateResolved === 'function') await w.CHES.whenAuthStateResolved();
      if (entered()) return;
      var busy = function () { return !!(w._chesBusy || (typeof w.emuWalletLoginInProgress === 'function' && w.emuWalletLoginInProgress())); };
      var alreadyLoggingIn = busy();
      if (alreadyLoggingIn) await waitFor(function () { return entered() || !busy(); }, 0);
      if (entered()) return;
      var cws = d.getElementById('walletScreen'); if (cws) cws.style.display = 'flex';
      // The wallet was already chosen before the handoff. Reuse that provider,
      // but never silently sign in as a different currently selected account.
      if (!alreadyLoggingIn && carrying && carrying.method === 'wallet' && carrying.walletKind !== 'walletconnect' && w.ethereum && typeof w.emuStartWalletLogin === 'function') {
        var accounts = [];
        try { accounts = await w.ethereum.request({ method: 'eth_accounts' }); } catch (e) {}
        if (accounts && accounts[0] && (!carrying.address || String(accounts[0]).toLowerCase() === String(carrying.address).toLowerCase())) {
          await w.emuStartWalletLogin('metamask');
        }
      }
      await waitFor(entered, 0); return;
    }
    await say({ step: '⑤ はじめまして', text: 'やあ、はじめまして！ぼくは<b>冷蔵庫くん</b>。<br><b>SchoolPark の頼れる相棒</b>さ！' });
    await say({ step: '⑤ はじめまして', text: 'ここは <b>Emu forS</b>。<br>みんなが経験したことや気づいたことを、<b>知識</b>として届け合う街なんだ。' });
    await say({ step: '⑤ パスポート', text: 'まずは、きみの <b>SchoolPark パスポート</b>を作ろう。<br>名前と顔が入った、世界にひとつだけのパスポート。<br>これを持っていると、街のみんなに「きみ」だって分かってもらえるんだ。' });
    var used = await say({ step: '⑤ パスポート', text: 'その前に、ひとつだけ。<br>前に SchoolPark や Emu を使ったことはある？',
      actions: [{ label: 'はじめて！', primary: true }, { label: '使ったことがある' }] });
    // Keep this choice across LINE/Google/email redirects. Returning people
    // authenticate normally, then join the same saved adventure as new people.
    store.set(K.stage, used === 0 ? 'after-login' : 'existing-login');
    if (used === 0) {
      var made = false;
      await say({ step: '⑤ パスポート', text: 'じゃあ、作っていくね！<br><span class="ob-msg" style="color:#8a7764">パスポートを用意しています…</span>', actions: [],
        /* 12/1 夜 オーナー「遅い」：ログインの後処理（一覧の読み込みなど）が全部終わるのは待たない。入場できた時点で次へ */
        wait: new Promise(function (resolve) {
          var failed = false;
          if (!(w.CHES && typeof w.CHES.startGuest === 'function')) return resolve(0);
          w.CHES.startGuest().then(function (ok) { if (!ok) failed = true; }, function () { failed = true; });
          waitFor(function () { return entered() || failed; }, 0).then(function () { made = entered(); if (made) w._obFreshGuest = true; resolve(0); });
        }) });
      if (made && entered()) return;
      await say({ step: '⑤ パスポート', text: 'ごめんね、いまはここで作れなかったみたい。<br><b>LINE</b> か <b>Google</b> で作ろう。' });
    }
    /* 12/1 オーナー「ウォレットで入ろうとしたけど邪魔だ」：ログインは今のログイン画面（LINE・Google・メール・ウォレット）でしてもらう。
       冷蔵庫くんは、ひとこと言ってから引っこむ（ログイン画面にかぶらない）。入れたら続きから */
    await say({
      step: '⑤ パスポート', text: used === 0 ? '<b>LINE・Google・メール・ウォレット</b>のどれかで作ろう。' : 'おかえり！<br>前と同じ方法で入ってね。きみのパスポートに戻れるよ。',
      actions: [{ label: 'ログイン画面へ', primary: true }],
      wait: waitFor(entered, 0)
    });
    if (entered()) return;
    quiet(); hidePreview();
    var ws = d.getElementById('walletScreen'); if (ws) ws.style.display = 'flex';
    await waitFor(entered, 0);
  }
  function entered() { return !!(w._chesEntered || (w.connectedAccount && w.emuAuth)); }
  function isGuest() { var u = w.auth && w.auth.currentUser; return !!(u && u.isAnonymous); }

  /* 本物のパスポートの中を探す */
  function pp(sel) { var root = d.getElementById('spPassport'); return root ? root.querySelector(sel) : null; }
  function ppRow(label) { var root = d.getElementById('spPassport'); if (!root) return null; var rows = root.querySelectorAll('.spp-row'); for (var i = 0; i < rows.length; i++) { var dt = rows[i].querySelector('dt'); if (dt && dt.textContent.trim() === label) return rows[i]; } return null; }
  var prePassport = null;
  async function openPassport(identityOnly) {
    if (typeof w.openSpPassport !== 'function') return false;
    // The native renderer paints identity first, then loads optional journey
    // records. Do not wait for votes/guilds/stars before guiding the ready page.
    try { var opening = w.openSpPassport(); if (identityOnly) Promise.resolve(opening).catch(function () {}); else await opening; } catch (e) {}
    return !!(await waitFor(function () { var v = pp('.spp-num-val'); return v && /^SP-/.test(v.textContent.trim()); }, 15000));
  }
  async function closePassport() { try { if (typeof w.closeSpPassport === 'function') w.closeSpPassport(); } catch (e) {} }
  function clearLinkPassport() {
    var root = d.getElementById('spPassport'); if (!root) return;
    root.classList.remove('ob-passport-links');
    var bar = root.querySelector('.ob-passport-return'); if (bar) bar.remove();
  }
  function linkPassportBar() {
    var root = d.getElementById('spPassport'), card = root && root.querySelector('.spp-card'); if (!card) return;
    root.classList.add('ob-passport-links');
    if (card.querySelector('.ob-passport-return')) return;
    var bar = el('div', 'ob-passport-return'), label = el('span'), button = el('button');
    label.textContent = 'パスポートの連携'; button.type = 'button'; button.textContent = '冒険にもどる';
    button.onclick = function () { closePassport(); };
    bar.appendChild(label); bar.appendChild(button); card.insertBefore(bar, card.firstChild);
  }
  async function openLinkPassport() {
    linkPassportBar();
    var opening = openPassport(true);
    var dismissed = waitFor(function () { return sessionChanged() || !d.body.classList.contains('sp-passport-open'); }, 0);
    var ready = await Promise.race([opening, dismissed.then(function () { return true; })]);
    if (sessionChanged() || !d.body.classList.contains('sp-passport-open')) return true;
    if (!ready) { await closePassport(); clearLinkPassport(); return false; }
    linkPassportBar();
    var page = pp('#sppPage1'), row = ppRow('連携ログイン方法');
    if (page && row) {
      // Scroll only the actual page. scrollIntoView can move outer containers
      // and lose the header/exit on a mobile full-screen Passport.
      page.scrollTop += row.getBoundingClientRect().top - page.getBoundingClientRect().top - 12;
    }
    var button = pp('.ob-passport-return button'); if (button) button.focus({ preventScroll: true });
    return true;
  }
  /* 指して話す（つぎへ を押すまで） */
  async function explain(target, step, text, o) {
    point(target || null);
    var r = await say(Object.assign({ step: step, text: text, mode: target ? 'guide' : 'talk' }, o || {}));
    return r;
  }

  /* ⑤ パスポート：本物の SchoolPark パスポートを開いて、ひとつずつ */
  async function passport() {
    hidePreview();
    if (w.SpPassportWelcome) w.SpPassportWelcome.close();
    var addr = String(w.connectedAccount || '').toLowerCase();
    /* 12/1 夜：新しいゲストの名前の欄に、前にこの端末で入っていた人の名前が入っていた。ゲストは空から */
    var name = isGuest() ? '' : (store.get('ches_name') || '').trim();
    /* 12/1 夜 オーナー「遅い」：名前の確認とパスポートを開くのを同時に（ゲストは名前がまだ無いので聞かない） */
    var both = await Promise.all([
      isGuest() || typeof w.emuProfileOf !== 'function' ? null : Promise.resolve(w.emuProfileOf(addr)).catch(function () { return null; }),
      prePassport || openPassport()
    ]);
    prePassport = null;
    var known = both[0], opened = both[1];
    if (!opened) {
      /* パスポートの画面が開けないとき：吹き出しの中で作る（止まらない） */
      throw new Error('PASSPORT_SCREEN_UNAVAILABLE');
    }
    var STEP = '⑤ パスポート';
    if (known && known.displayName) {
      await explain(pp('[data-tour="pp-id"]'), STEP, 'おかえり！きみの <b>SchoolPark パスポート</b>は、もうできているね。<br>今日は、この街をひとまわり案内させてね。');
      point(null); await closePassport(); await mark('s05'); return;
    }
    await explain(pp('[data-tour="pp-id"]'), STEP, 'これが、きみの <b>SchoolPark パスポート</b>！<br>ここにあるのが <b>SchoolPark ID</b>。世界にひとつだけの番号だよ。<br>投稿も、EMUER も、街での思い出も、ぜんぶこの番号につくんだ。');
    /* 名前 */
    var input;
    await explain(ppRow('名前') || pp('[data-tour="pp-id"]'), '⑤ 名前', 'ここは<b>名前</b>。この街で呼ばれる名前だよ。<br>あとから変えられるから、気軽にね。', {
      extra: function (x) { var f = el('div', 'ob-field'); input = el('input'); input.type = 'text'; input.maxLength = 20; input.value = name; input.placeholder = 'ニックネーム'; input.setAttribute('aria-label', 'ニックネーム'); f.appendChild(input); f.appendChild(el('div', 'ob-msg')); x.appendChild(f); setTimeout(function () { input.focus(); }, 50); },
      actions: [{ label: 'これにする', primary: true, onClick: function (btn) {
        var v = input.value.trim(), msg = btn.closest('.ob-bubble').querySelector('.ob-msg');
        if (!v) { msg.textContent = '名前を入れてね'; return false; }
        btn.disabled = true; msg.textContent = '保存しています…';
        return saveProfile(addr, v, null).then(function () { name = v; return true; }, function (e) { btn.disabled = false; msg.textContent = e.message || '保存できませんでした'; return false; });
      } }]
    });
    await openPassport();
    /* 写真 */
    var picked = null, presets = avatarPresets(name);
    await explain(pp('#sppPhoto') || pp('[data-tour="pp-id"]'), '⑤ 写真', 'つぎは<b>写真</b>。パスポートの顔になるよ。<br>好きなのを選んでね。自分の写真でもいいよ。', {
      extra: function (x) {
        var row = el('div', 'ob-avatar-pick');
        presets.forEach(function (src, i) { var b = el('button'); b.type = 'button'; b.setAttribute('aria-label', '画像 ' + (i + 1)); b.setAttribute('aria-pressed', 'false'); b.innerHTML = '<img alt="" src="' + src + '">'; b.onclick = function () { row.querySelectorAll('button').forEach(function (z) { z.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true'); picked = src; }; row.appendChild(b); });
        var up = el('button'); up.type = 'button'; up.setAttribute('aria-label', '自分の写真をのせる'); up.innerHTML = '<span style="font-size:22px">📷</span>';
        var file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
        up.onclick = function () { file.click(); };
        file.onchange = async function () { var f = file.files && file.files[0]; if (!f) return; try { var s = typeof w.shrinkImage === 'function' ? await w.shrinkImage(f) : null; if (s) { picked = s; up.innerHTML = '<img alt="" src="' + s + '">'; row.querySelectorAll('button').forEach(function (z) { z.setAttribute('aria-pressed', 'false'); }); up.setAttribute('aria-pressed', 'true'); } } catch (e) {} };
        row.appendChild(up); x.appendChild(row); x.appendChild(file); x.appendChild(el('div', 'ob-msg'));
      },
      actions: [{ label: 'これにする', primary: true, onClick: function (btn) {
        var msg = btn.closest('.ob-bubble').querySelector('.ob-msg');
        if (!picked) { msg.textContent = 'どれか選んでね'; return false; }
        btn.disabled = true; msg.textContent = '保存しています…';
        return saveProfile(addr, name, picked).then(function () { return true; }, function (e) { btn.disabled = false; msg.textContent = e.message || '保存できませんでした'; return false; });
      } }]
    });
    await openPassport();
    await explain(ppRow('入った日'), '⑤ 入った日', 'ここは、きみがこの街に来た日。<br>今日が、きみの記念日だね。');
    await explain(pp('.spp-stamp') || pp('[data-tour="pp-id"]'), '⑤ スタンプ', '<b>入門のスタンプ</b>も押してあるよ。<br>これで、きみも SchoolPark の仲間！');
    if (isGuest()) await explain(ppRow('入り方'), '⑤ 入り方', 'いまは、まだ<b>この端末の中だけ</b>のパスポート。<br>街をひとまわりしたら、失くさないように<b>つなげておこう</b>ね。');
    point(null);
    SFX.gift();
    await say({ step: '⑤ パスポート完成', text: 'できた！これがきみの <b>SchoolPark パスポート</b>。<br>じゃあ、いっしょに街をまわろう！' });
    await closePassport();
    await mark('s05');
  }
  /* ───────── さいご：パスポートを失くさないように、つなぐ（12/1 夜 オーナー） ─────────
     「体験とか終わって最後に、失くしちゃいけないから繋げとこう！でラインかグーグルかメールかウォレット追加させて」
     つないだら true。LINE・スマホの Google・メールはページを移るので、戻ってきたら（次の run で）結果を見て続ける。 */
  var LINK_LABEL = { line: 'LINE', google: 'Google', email: 'メール', wallet: 'ウォレット' };
  var LINK_ERR = { IN_USE: 'は、もう別のパスポートで使われているみたい。ほかの方法を選んでね。', CANCELLED: 'は、途中でやめたみたい。もう一度か、ほかの方法を選んでね。', NO_WALLET: 'が、この端末で見つからなかったよ。ほかの方法を選んでね。', NOT_READY: 'は、いま使えないみたい。ほかの方法を選んでね。', WALLET_PENDING: 'に、確認待ちの画面が残っているみたい。ウォレットを開いて、その画面を閉じてから、もう一度押してね。', STATE_MISMATCH: 'から戻ったことを確認できなかったよ。もう一度この画面からつないでね。', FAILED: 'でつなげなかったよ。もう一度か、ほかの方法を選んでね。', BAD_EMAIL: 'アドレスの形がちがうみたい。', STORAGE_UNAVAILABLE: 'の続きをこの端末に保存できなかったよ。ブラウザーの保存設定を確かめてね。' };
  async function connect(intro) {
    var L = w.EmuObLink; if (!L) throw new Error('LINK_UNAVAILABLE');
    point(null);
    var prev = L.result(), note = '';
    if (prev) {
      L.clearResult();
      if (prev.ok) return connected(prev.method);
      if (prev.error === 'IN_USE' && await offerSwitch(prev.method, prev)) return new Promise(function () {});
      note = '<span class="ob-msg">' + (LINK_LABEL[prev.method] || '') + (LINK_ERR[prev.error] || LINK_ERR.FAILED) + '</span><br>';
    } else {
      if (intro) await say({ step: 'つなげよう', text: intro });
      else await say({ step: '⑰ つなげよう', text: 'さいごに、大事なこと。<br>きみのパスポートは、まだ<b>この端末の中だけ</b>にあるんだ。<br>失くしちゃいけないから、<b>LINE・Google・メール・ウォレット</b>のどれかに<b>つなげとこう！</b><br>同じパスポートのまま、ほかの端末からも入れるようになるよ。' });
    }
    for (;;) {
      var picked = await say({ step: '⑰ つなげよう', text: note + 'どれでつなぐ？<br>つないでおけば、ほかのスマホやパソコンからでも、同じパスポートで入れるよ。',
        actions: [{ label: 'LINE', cls: 'line' }, { label: 'Google', primary: true }, { label: 'メール' }, { label: 'ウォレット' }, { label: 'あとでつなぐ', cls: 'quiet' }] });
      var method = ['line', 'google', 'email', 'wallet', 'later'][picked];
      if (method === 'later') {
        await say({ step: '⑰ つなげよう', text: 'わかった。<b>パスポート</b>の「連携ログイン方法」から、いつでもつなげるよ。<br>つないだら、ぼくからの<b>さいごのプレゼント</b>を渡すね。' });
        return false;
      }
      var r;
      if (method === 'email') r = await connectEmail();
      else {
        await say({ step: '⑰ つなげよう', text: LINK_LABEL[method] + ' につないでいます…', actions: [], wait: (async function () { r = await L[method](); return 0; })() });
      }
      if (r && r.error === 'REDIRECT') return new Promise(function () {});   // ページを移る。戻ったら続き
      if (r && r.ok) return connected(method);
      if (r && r.error === 'BACK') { note = ''; continue; }
      if (r && r.error === 'IN_USE') { if (await offerSwitch(method, r)) return new Promise(function () {}); note = ''; continue; }
      note = '<span class="ob-msg">' + (method === 'email' && r && r.error === 'BAD_EMAIL' ? LINK_ERR.BAD_EMAIL : walletNote(method, r) || LINK_LABEL[method] + (LINK_ERR[(r && r.error) || 'FAILED'] || LINK_ERR.FAILED)) + '</span><br>';
    }
  }
  // The adventure ends by protecting this Passport, not by asking the person
  // to confirm an unseen settings page. All four entry points stay here.
  async function protectPassport() {
    var L = w.EmuObLink; if (!L || !L.status) throw new Error('LINK_UNAVAILABLE');
    var sourceUid = w.auth && w.auth.currentUser && w.auth.currentUser.uid;
    async function speak(options) {
      var timer;
      try { return await Promise.race([say(options), new Promise(function (_, reject) { timer = setInterval(function () { if (sessionChanged()) reject(new Error('ACCOUNT_CHANGED')); }, 200); })]); }
      finally { clearInterval(timer); }
    }
    point(null);
    await speak({ step: '⑰ なくさないように', text: 'きみの名前も、届けた知識も、EMUER も、このパスポートにつまっているよ。<br>ゲストのまま端末をなくしたり、ブラウザーのデータを消したりすると、戻れなくなることがあるんだ。<br><b>失くしちゃいけないから、つなげとこう！</b>' });
    async function readStatus() {
      for (;;) {
        var state = null, error = null, timer;
        var reading = Promise.resolve(L.returning && L.pending ? L.pending : null).then(function () { if (sessionChanged()) throw new Error('ACCOUNT_CHANGED'); return L.status(); });
        await speak({ step: '⑰ つなげよう', text: 'いまのパスポートのつながりを読み込んでいるよ…', actions: [], wait: Promise.race([reading, new Promise(function (_, reject) { timer = setTimeout(function () { reject(new Error('LINK_TIMEOUT')); }, 15000); })]).then(function (v) { state = v; return 0; }, function (e) { error = e; return 0; }).finally(function () { clearTimeout(timer); }) });
        if (sessionChanged() || (error && error.message === 'ACCOUNT_CHANGED')) throw new Error('ACCOUNT_CHANGED');
        if (!error && state && state.ok && state.schoolParkId && state.methods) return state;
        await speak({ step: '⑰ つながりを読み込めなかったよ', text: '通信を確かめて、もう一度読み込もう。<br>入り直したり、新しいパスポートを作ったりする必要はないよ。', actions: [{ label: 'もう一度読み込む', primary: true }] });
      }
    }
    var status = await readStatus(), passportId = status.schoolParkId, note = '';
    var previous = L.result(); if (previous) { L.clearResult(); note = previous.ok && status.methods[previous.method] ? LINK_LABEL[previous.method] + ' につながったよ！' : LINK_LABEL[previous.method] + (LINK_ERR[previous.error] || LINK_ERR.FAILED); }
    var details = { line: 'LINEアプリで本人確認', google: 'Googleアカウントで本人確認', email: '届いたリンクをこの端末で開く', wallet: '持ち主を確かめる署名・手数料なし' };
    for (;;) {
      if (sessionChanged()) throw new Error('ACCOUNT_CHANGED');
      var hasLink = Object.keys(status.methods).some(function (key) { return status.methods[key]; }), choose;
      var chosen = new Promise(function (resolve) { choose = resolve; });
      var picked = await speak({ step: '⑰ つなげよう', text: (note ? '<span class="ob-msg">' + esc(note) + '</span><br>' : '') + 'どれでつなぐ？<br><b>同じパスポートのまま</b>、次からも戻ってこられるよ。',
        extra: function (extra) {
          var grid = el('div', 'ob-link-methods');
          ['line', 'google', 'email', 'wallet'].forEach(function (method) {
            var linked = !!status.methods[method], button = el('button', linked ? 'is-linked' : ''); button.type = 'button'; button.disabled = linked; button.dataset.obLink = method;
            button.setAttribute('aria-label', LINK_LABEL[method] + (linked ? '（連携済み）' : 'につなぐ'));
            button.appendChild(el('b', '', LINK_LABEL[method])); button.appendChild(el('span', '', linked ? 'つながっているよ' : 'つなぐ')); button.appendChild(el('small', '', details[method]));
            button.onclick = function () { choose(method); }; grid.appendChild(button);
          }); extra.appendChild(grid);
        },
        actions: [{ label: hasLink ? 'このパスポートで続ける' : 'あとでつなぐ', primary: hasLink }, { label: 'パスポートを見る', cls: 'quiet' }], wait: chosen });
      if (sessionChanged()) throw new Error('ACCOUNT_CHANGED');
      if (picked === 0) {
        if (hasLink) { await freshToken(); return true; }
        await speak({ step: '⑰ 続きはここから', text: 'つなぐところは、次に開いたときにも案内するね。<br>さいごの300 EMUERは、パスポートをつないでから受け取れるよ。' }); return false;
      }
      if (picked === 1) {
        quiet();
        if (await openLinkPassport()) { try { await waitFor(function () { return sessionChanged() || !d.body.classList.contains('sp-passport-open'); }, 0); } finally { clearLinkPassport(); if (sessionChanged()) await closePassport(); } }
        status = await readStatus(); if (status.schoolParkId !== passportId) throw new Error('PASSPORT_CHANGED'); continue;
      }
      var method = picked; if (!Object.prototype.hasOwnProperty.call(LINK_LABEL, method)) continue;
      var explanation = { line: 'LINEを開いて本人確認するよ。戻ったら、このパスポートにLINEをつなぐよ。', google: '使いたいGoogleアカウントを選んで本人確認するよ。投稿もEMUERも、同じパスポートに残るよ。', email: 'メールにログイン用のリンクを送るよ。この端末で開くと、いまのパスポートにメールをつなげられるよ。', wallet: '使うウォレットを選んで、持ち主であることを署名で確かめるよ。送金や購入ではなく、手数料はかからないよ。' };
      if (await speak({ step: '⑰ ' + LINK_LABEL[method], text: explanation[method], actions: [{ label: LINK_LABEL[method] + 'につなぐ', primary: true }, { label: 'もどる' }] }) !== 0) continue;
      if (sessionChanged()) throw new Error('ACCOUNT_CHANGED');
      var result;
      if (method === 'email') result = await connectEmail(speak, sourceUid);
      else await speak({ step: '⑰ ' + LINK_LABEL[method], text: LINK_LABEL[method] + ' につないでいます…', actions: [], wait: Promise.resolve().then(function () { return L[method](sourceUid); }).then(function (r) { result = r; return 0; }, function () { result = { ok: false, error: 'FAILED' }; return 0; }) });
      if (result && result.error === 'REDIRECT') return new Promise(function () {});
      if (sessionChanged()) throw new Error('ACCOUNT_CHANGED');
      L.clearResult();
      if (result && result.ok) {
        await freshToken(); status = await readStatus();
        if (status.schoolParkId !== passportId) throw new Error('PASSPORT_CHANGED');
        if (status.methods[method]) { await speak({ step: '⑰ つながった！', text: '<b>' + LINK_LABEL[method] + '</b> につながったよ！<br>次は ' + LINK_LABEL[method] + ' で、<b>同じパスポート</b>に戻ってこられるよ。名前も投稿もEMUERも、そのままだよ。' }); note = ''; }
        else note = LINK_LABEL[method] + ' のつながりは、まだ確認できなかったよ。もう一度確かめてから進もう。';
      } else if (result && result.error === 'IN_USE' && !hasLink && isGuest()) {
        if (await offerSwitch(method, result)) return new Promise(function () {}); note = '';
      } else note = method === 'email' && result && result.error === 'BACK' ? '' : walletNote(method, result) || LINK_LABEL[method] + (LINK_ERR[result && result.error] || LINK_ERR.FAILED);
    }
  }
  /* 12/1 夜 オーナー「俺なんだけど」「ウォレット以外のログインというか連携もちゃんとして」：
     つなごうとした方法が、もう別のパスポート（たいていは本人が前から使っているもの）のものだったら、
     そのパスポートで入りなおせるようにする。ここまでの冒険の進みは「引きつぎ券」でそのパスポートへ（EMUER・投稿は動かさない）。
     入りなおす＝いったんログアウトして、いつものログイン画面でその方法を選ぶ。true ならログアウトへ進んだ */
  async function offerSwitch(method, r) {
    var label = LINK_LABEL[method] || '';
    var a = r && /^0x[0-9a-fA-F]{40}$/.test(r.address || '') ? r.address.slice(0, 6) + '…' + r.address.slice(-4) : '';
    var which = method === 'wallet' ? 'このウォレット' + (a ? '（' + a + '）' : '') : 'この ' + label;
    var i = await say({ step: '⑰ つなげよう', text: which + ' は、もう<b>別のパスポート</b>につながっているよ。<br>それが<b>きみのパスポート</b>なら、そっちで入りなおそう。ここまでの<b>冒険の進み</b>は、そのパスポートに引きつぐよ。<br><small>ゲストで書いた投稿やもらった EMUER は、ゲストのパスポートに残るよ。</small>' + (method === 'wallet' ? '<br><small>このゲストのパスポートにつなぎたいときは、ウォレットで<b>別のアカウント</b>に切り替えてね。</small>' : ''),
      actions: [{ label: 'そのパスポートで入る', primary: true }, { label: 'ほかの方法を選ぶ' }] });
    if (i !== 0) return false;
    var t = null;
    try { t = await api('/carry/ticket', {}); } catch (e) { t = null; }
    if (!t || !t.ticket) { await say({ step: '⑰ つなげよう', text: 'ごめんね、引きつぎの準備ができなかったよ。<br>通信を確かめて、もう一度ためすか、ほかの方法を選んでね。' }); return false; }
    store.set(K.carry, JSON.stringify({ ticket: t.ticket, method: method, at: Date.now(),
      walletKind: method === 'wallet' && typeof w.emuWalletIsWalletConnect === 'function' && w.emuWalletIsWalletConnect() ? 'walletconnect' : 'metamask',
      address: method === 'wallet' && r && /^0x[0-9a-fA-F]{40}$/.test(r.address || '') ? r.address : '' }));
    quiet();
    if (w.CHES && typeof w.CHES.logout === 'function') w.CHES.logout({ carry: true }); else location.reload();
    return true;
  }
  /* 入りなおしたあと：引きつぎ券を使って、冒険の進みをこのパスポートに足す */
  async function carryIn() {
    var c = carryPending(); if (!c) return;
    if (isGuest()) return;   // まだゲストのまま（別のゲストで入った）。券は60分のあいだ残す
    var refreshed = false;
    for (;;) {
      try {
        await api('/carry', { ticket: c.ticket });
        await load();
        // Keep the ticket until both the acknowledgement and refreshed progress
        // arrive. A lost response is retried against the same target Passport.
        store.del(K.carry); return;
      } catch (e) {
        if (sessionChanged()) throw e;
        var code = e && e.body && e.body.error;
        if (code === 'SAME_PASSPORT' || code === 'TICKET_INVALID' || code === 'BAD_TICKET') {
          // Also recover progress committed by an older server whose successful
          // response was lost; never repeat it based on the pre-carry snapshot.
          await load();
          store.del(K.carry);
          await say({ step: '⑰ 進みの確認', text: code === 'SAME_PASSPORT' ? 'このパスポートで、そのまま続けられるよ。' : '引きつぎ券の期限が切れたか、使えませんでした。<br>いま入っているパスポートの保存済みの続きから進めるよ。', actions: [{ label: '続きへ', primary: true }] });
          return;
        }
        if (e && e.status === 401 && !refreshed) { refreshed = true; await freshToken(); continue; }
        await say({ step: '⑰ 進みの確認', text: 'ログインはできているよ。冒険の進みの保存を確認できなかったので、<b>入り直さずに</b>もう一度確認しよう。', actions: [{ label: '進みをもう一度確認する', primary: true }] });
      }
    }
  }
  /* ウォレットで断られたとき：どのウォレット（アドレス）かを見せて、別のアカウントに切り替えればつなげることを言う */
  function walletNote(method, r) {
    if (method !== 'wallet' || !r) return '';
    var a = /^0x[0-9a-fA-F]{40}$/.test(r.address || '') ? r.address.slice(0, 6) + '…' + r.address.slice(-4) : '';
    if (r.error === 'IN_USE') return 'このウォレット' + (a ? '（' + a + '）' : '') + 'は、もう別のパスポートのものだよ。<br>ウォレットで<b>別のアカウント</b>に切り替えるか、ほかの方法を選んでね。';
    if (r.error === 'FAILED' && r.detail) return 'ウォレットでつなげなかったよ（' + r.detail.replace(/[<>&"']/g, '') + '）。もう一度か、ほかの方法を選んでね。';
    return '';
  }
  async function connectEmail(speaker, expectedUid) {
    var L = w.EmuObLink, input, speak = speaker || say;
    var i = await speak({ step: '⑰ メール', text: 'メールアドレスを入れてね。<b>ログイン用のリンク</b>を送るよ。<br>届いたリンクを、<b>この端末</b>で開くとつながるよ。',
      extra: function (x) { var f = el('div', 'ob-field'); input = el('input'); input.type = 'email'; input.placeholder = 'example@mail.com'; input.setAttribute('aria-label', 'メールアドレス'); f.appendChild(input); f.appendChild(el('div', 'ob-msg')); x.appendChild(f); setTimeout(function () { input.focus(); }, 50); },
      actions: [{ label: '送る', primary: true, onClick: function (btn) {
        if (sessionChanged()) return true;
        var msg = btn.closest('.ob-bubble').querySelector('.ob-msg'); btn.disabled = true; msg.textContent = '送っています…';
        return L.email(input.value, expectedUid).then(function (r) { if (r.ok) return true; btn.disabled = false; msg.textContent = r.error === 'BAD_EMAIL' ? LINK_ERR.BAD_EMAIL : 'メール' + LINK_ERR.FAILED; return false; });
      } }, { label: 'もどる' }] });
    if (sessionChanged()) throw new Error('ACCOUNT_CHANGED');
    if (i === 1) return { ok: false, error: 'BACK' };
    /* リンクが開かれる（同じ端末の別のタブでもよい）まで待つ */
    var back = false;
    await speak({ step: '⑰ メール', text: 'メールを送ったよ！📮<br>届いたリンクを開いてね。つながったら、ここも先へ進むよ。',
      actions: [{ label: 'ほかの方法にする', onClick: function () { back = true; return true; } }],
      wait: waitFor(function () { var v = L.result(); return v && v.method === 'email' ? 1 : null; }, 0) });
    if (back) return { ok: false, error: 'BACK' };
    var res = L.result(); L.clearResult();
    return res && res.ok ? { ok: true } : { ok: false, error: (res && res.error) || 'FAILED' };
  }
  /* つないだあとのトークンを取り直す（メールのリンクを別のタブで開いたときも、この画面のトークンにつないだ入り方が入るように） */
  async function freshToken() {
    try { var u = w.auth && w.auth.currentUser; if (u) { if (typeof u.reload === 'function') await u.reload(); if (typeof u.getIdToken === 'function') await u.getIdToken(true); } } catch (e) {}
  }
  async function connected(method) {
    await freshToken();
    SFX.gift();
    try { if (typeof w.spPassportLoad === 'function') await w.spPassportLoad(true); } catch (e) {}
    await say({ step: '⑰ つながった', text: '<b>' + (LINK_LABEL[method] || '') + '</b> につながった！これでもう安心。<br>ほかの端末からでも、' + (LINK_LABEL[method] || 'つないだ方法') + ' で入れば、このパスポートに戻ってこられるよ。' });
    return true;
  }

  /* 名前と画像の保存（いつもの「名前と写真」と同じ /api/user/setname） */
  async function saveProfile(addr, name, avatar) {
    var h = typeof w.emuAuthHeaders === 'function' ? await w.emuAuthHeaders(true) : {};
    var body = { address: addr, displayName: name }; if (avatar != null) body.avatar = avatar;
    var r = await fetch('https://emu-realtime.onrender.com/api/user/setname', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}), body: JSON.stringify(body) });
    if (!r.ok) { var v = await r.json().catch(function () { return {}; }); throw new Error(v.error === 'AVATAR_TOO_LARGE' ? '画像が大きすぎます' : v.error === 'AVATAR_FORMAT' ? '使えない画像です' : '保存できませんでした'); }
    store.set('ches_name', name); if (avatar) store.set('ches_avatar', avatar);
    try { if (typeof w.emuProfileSaved === 'function') w.emuProfileSaved(addr, name, avatar == null ? null : avatar); } catch (e) {}
  }
  /* 選べる画像（その場で描く PNG：色の丸に、冷蔵庫くん・動物・頭文字） */
  function avatarPresets(name) {
    var marks = ['🧊', '🐱', '🐶', '🦊', '🐼', (name || 'E').slice(0, 1)], cols = ['#e0322b', '#f2b84b', '#3cb46e', '#3b6fd8', '#8a5cd0', '#e8457f'];
    return marks.map(function (m, i) {
      var c = d.createElement('canvas'); c.width = c.height = 160; var g = c.getContext('2d');
      var gr = g.createRadialGradient(56, 50, 10, 80, 80, 90); gr.addColorStop(0, '#fff'); gr.addColorStop(0.15, cols[i]); gr.addColorStop(1, cols[i]);
      g.fillStyle = gr; g.fillRect(0, 0, 160, 160);
      g.font = (i === 5 ? '800 84px' : '88px') + ' "Zen Kaku Gothic New","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      g.fillText(m, 80, 88);
      return c.toDataURL('image/png');
    });
  }

  /* ───────── 段取り ───────── */
  var running = false, currentStep = '', entryPending = false, introPromise = null, introComplete = false, runOwner = '', runOwnerUid = '';
  function sessionChanged() { return !!runOwner && (runOwner !== String(w.connectedAccount || '') || (runOwnerUid && runOwnerUid !== (w.auth && w.auth.currentUser && w.auth.currentUser.uid))); }
  var CHAPTERS = [];
  function introduction() {
    if (!introPromise) introPromise = (async function () {
      quiet(); hidePreview();
      if (w.SpPassportWelcome) w.SpPassportWelcome.close();
      var logo = d.getElementById('logoScreen'); if (logo) logo.style.display = 'none';
      d.documentElement.classList.remove('ob-logo-hold');
      await brand(); await book(); introComplete = true;
    })();
    return introPromise;
  }
  function retryReason(error) {
    // Only our fixed labels/statuses enter the UI; never echo response bodies,
    // credentials, personal text or raw exception messages into HTML.
    if (error && error.status === 429 || error && error.message === 'RESOURCE_EXHAUSTED') return 'いま利用が集中しています。少し待ってからためしてください。';
    if (error && (error.status === 401 || error.status === 403)) return 'ログインと、このパスポートの状態を確認してください。';
    if (error && error.status >= 500) return '保存先が応答できませんでした。完了した操作はくり返さず、保存を確認します。';
    if (error && error.message === 'TEXT_NOT_READY') return 'Knowledge Textを読み込めませんでした。もう一度開いてください。';
    if (error && error.message === 'FEED_NOT_READY') return '知識の一覧を読み込めませんでした。もう一度開いてください。';
    return '画面の切り替えを確認できませんでした。同じ体験からやり直せます。';
  }
  async function run() {
    if (running) return;
    running = true; runController = null;
    try {
      // Read an already signed-in Passport before showing a guide it skipped.
      if (entered()) {
        var localSkip = skipKey(), pendingSkip = store.get(localSkip) || store.get('emuOb.skip.beforeLogin');
        if (pendingSkip) {
          try { var savedSkip = await api('/skip', {}, true); if (savedSkip.ok) { store.del(localSkip); store.del('emuOb.skip.beforeLogin'); } } catch (_) {}
          dismissEntry(); return;
        }
        await load();
        if (me.onboarding.skipped) { dismissEntry(); return; }
      } else if (store.get('emuOb.skip.beforeLogin')) {
        var login = d.getElementById('walletScreen'); if (login) login.style.display = 'flex';
        var logo = d.getElementById('logoScreen'); if (logo) logo.style.display = 'none';
        d.documentElement.classList.remove('ob-logo-hold');
        return;
      }
      runController = new AbortController(); showSkip();
      await introduction();
      // Let the existing authenticated wallet finish its single restoration
      // before deciding that this person needs the login screen again.
      if (w.emuWalletRestoreReady) await w.emuWalletRestoreReady;
      if (store.get(K.stage) === 'existing-login' && w.CHES && typeof w.CHES.whenAuthStateResolved === 'function') await w.CHES.whenAuthStateResolved();
      if (!entered()) {
        await welcome();
        if (!entered()) return;
      }
      hidePreview();
      if (w.SpPassportWelcome) w.SpPassportWelcome.close();
      if (!await waitFor(function () { return w.connectedAccount && typeof w.emuAuthHeaders === 'function'; }, 20000)) throw new Error('LOGIN_NOT_READY');
      runOwner = String(w.connectedAccount || '');
      runOwnerUid = w.auth && w.auth.currentUser && w.auth.currentUser.uid || '';
      /* 12/1 夜 オーナー「遅い」：作ったばかりのゲストは、進み具合を読むのと同時にパスポートを開きはじめる */
      if (isGuest() && w._obFreshGuest) { w._obFreshGuest = false; prePassport = openPassport(); }
      await load();
      await carryIn();
      store.del(K.stage);
      if (store.get('emuOb.skip.beforeLogin') || store.get(skipKey())) { skipAdventure(); return; }
      if (me.onboarding.skipped) return;
      // A legacy done flag alone must not skip chapters that have no saved
      // completion. Both login choices use the same chapter list and progress.
      if (STEP_ALL.every(function (s) { return me.onboarding.steps[s]; }) && !needsFinale()) { quiet(); announceDecember(); return; }
      if (!me.onboarding.steps.s05) await passport();
      var retries = {};
      for (var i = 0; i < CHAPTERS.length; i++) {
        var ch = CHAPTERS[i];
        if (me.onboarding.steps[ch.step]) continue;
        currentStep = ch.step;
        var experienced = false;
        for (;;) {
          hidePreview(); point(null);
          try { if (!experienced) { await cancellable(ch.run(TOOLS)); checkCancelled(); experienced = true; } await mark(ch.step); break; }
          catch (error) {
            if (cancelled()) throw error;
            try { console.warn('[はじめての冒険]', ch.step, error && (error.message || error)); } catch (e) {}
            if (sessionChanged()) throw error;
            if (maintenanceActive()) { quiet(); await waitFor(function () { return !maintenanceActive(); }, 0); continue; }
            /* 12/1 夜 オーナー「何故か進行不能になる」：画面がいっしゅん変わった（読み込み直し・ログインの更新）だけなら、
               「完了を確認できなかった」で止めずに、その場面をもう一度いっしょにやる */
            /* 12/1 夜 オーナー「なんでなん。ちゃんとして」：体験の途中で思わぬことが起きても、まず「もう一度いっしょに」で続ける（3回まで）。
               それでもだめなときだけ下の「確認できなかった」を出し、理由を小さく見せる（スクショで原因が分かるように） */
            if (!experienced && (retries[ch.step] = (retries[ch.step] || 0) + 1) <= 3) {
              point(null); await say({ step: '', text: 'あれ、画面が変わったみたい。<br>もう一度、いっしょにやろう！', actions: [{ label: 'つづける', primary: true }] }); continue;
            }
            point(null);
            await say({ step: '続きは保存されています', text: 'まだ完了を確認できなかったよ。<br>通信や画面を確かめて、もう一度やってみよう。プレゼントも、確認できてから渡すね。<br><small>（' + ch.step + '）' + retryReason(error) + '</small>', actions: [{ label: experienced ? '保存をもう一度確認する' : 'この体験をやり直す', primary: true }] });
          }
        }
      }
      if (STEP_ALL.every(function (s) { return me.onboarding.steps[s]; }) && w.EmuOnboarding.finale) await w.EmuOnboarding.finale();
      quiet();
    } catch (e) {
      if (cancelled()) return;
      if (sessionChanged()) { me = null; runOwner = ''; quiet(); return; }
      point(null);
      await say({ step: '続きから再開できます', text: '画面か保存を確認できなかったよ。<br>通信を確かめて、もう一度開こう。完了していない体験は、そのまま残してあるよ。', actions: [{ label: 'もう一度開く', primary: true }] });
      queueMicrotask(function () { run(); });
      return;
    } finally { running = false; runOwner = ''; runOwnerUid = ''; currentStep = ''; if (skipButton) skipButton.hidden = true; if (me && me.onboarding.skipped || store.get(skipKey())) { var logo = d.getElementById('logoScreen'); if (logo) logo.style.display = 'none'; d.documentElement.classList.remove('ob-logo-hold'); } }
  }
  function announceDecember() {
    if (!sessionChanged() && runOwnerUid) w.dispatchEvent(new CustomEvent('emu-onboarding-finished', { detail: { uid: runOwnerUid } }));
  }
  function needsFinale() { return !!me && (!(me.onboarding.gifts || {}).complete300 || Number(me.onboarding.farewellVersion || 0) < 2 || Number(me.onboarding.linkReviewVersion || 0) < 2); }
  var STEP_ALL = ['s05', 's06', 's07', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15', 's16'];
  var TOOLS = { get signal() { return runController && runController.signal; }, cancelled: cancelled, cancellable: cancellable, announceDecember: announceDecember, esc: esc, release: release, maintenanceActive: maintenanceActive, evidence: {}, sessionChanged: sessionChanged, say: say, point: point, quiet: quiet, waitFor: waitFor, sleep: sleep, api: api, mark: mark, sfx: SFX, load: load, connect: connect, protectPassport: protectPassport, openPassport: openPassport, openLinkPassport: openLinkPassport, clearLinkPassport: clearLinkPassport, freshToken: freshToken, isGuest: isGuest, get me() { return me; } };

  /* 入口はひとつ。ロゴの連打・認証復帰が重なっても演出と案内を二重に開始しない。 */
  d.addEventListener('click', function (e) {
    var logo = d.getElementById('logoScreen');
    if (!ADVENTURE || !logo || !e.target || !logo.contains(e.target) || logo.dataset.obPassed) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (entryPending || running) return;
    entryPending = true; audio();
    rolloutReady.then(function () {
      entryPending = false;
      if (!active()) { logo.dataset.obPassed = '1'; logo.click(); return; }
      return run();
    });
  }, true);
  async function afterEnter() {
    if (!ADVENTURE) return;
    /* 12/1 夜 オーナー「ロゴ→読み込み中→知識を読む→SchoolPark でばらばら」：
       ログインしたことのある端末は、入場（一覧の読み込み）を待たずに、すぐ SchoolPark →本・扉 でおおう */
    var hadSession = false;
    try { hadSession = !!(localStorage.getItem('ches_uid') || localStorage.getItem('emuWallet')); } catch (e) {}
    await Promise.race([rolloutReady, sleep(2500, true)]);
    /* 12/1 夜 オーナー「ロゴ画面クリック（タップ）で SchoolPark 画面にして。あと音出ない」：
       自動で始めると、ブラウザが音を止める（押すまで音を出せない決まり）。読み込みのあいだはロゴ画面を前に出したままにして、
       押したら SchoolPark →本・扉（音あり）。押されるまでは読み込み・知識を読むの画面を見せない */
    if (hadSession && active() && !entryPending && !running) d.documentElement.classList.add('ob-logo-hold');
    await rolloutReady;
    if (!await waitFor(entered, 0, null, true) || !active()) return;
    // 端末の共通 done/introSession は使わない。毎回の入場演出のあと、本人のサーバー記録から再開する。
    await sleep(500, true);
    if (d.documentElement.classList.contains('ob-logo-hold')) return;   // ロゴが押されたら、そこから始まる
    if (!entryPending) run();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', afterEnter); else afterEnter();

  /* 12/1 夜 オーナー「なんとかして」：無料の人（9/1 から投稿・役に立ったは light 以上）でも、
     冒険の ⑥ の投稿1件・⑦ の「役に立った」1回だけはサーバー（/trial/post・/trial/good）が本人の名義で書く */
  function trial(kind) {
    if (!(running || entryPending)) return false;
    if (currentStep !== (kind === 'post' ? 's06' : 's07')) return false;
    return !(typeof w.emuHasPlan === 'function' && w.emuHasPlan('light'));
  }
  /* 12/1 夜：ゲストのお試し（投稿・役に立った）は、つないでいないと同じ回線から1日3回まで。
     止まって見えないように、理由を言って、パスポートをつなげばそのまま続けられるようにする */
  async function trialCall(path, body) {
    try { return await api(path, body); }
    catch (e) {
      if (!(e && e.body && e.body.error === 'TRIAL_LIMIT')) throw e;
      var label = path === '/trial/post' ? '投稿' : '「役に立った」';
      await say({ step: path === '/trial/post' ? '⑥ 投稿' : '⑦ 役に立った', text: 'この回線からの、ゲストのお試しの' + label + 'は、今日は3回分になったよ。<br>パスポートを <b>LINE・Google・メール・ウォレット</b>のどれかにつなぐと、このまま続けられるよ。',
        actions: [{ label: 'このパスポートをつなぐ', primary: true }] });
      if (!await connect('きみのパスポートは、まだ<b>この端末の中だけ</b>にあるんだ。<br>ここで<b>つなげとこう！</b>')) throw e;
      return api(path, body);
    }
  }
  async function trialPost(data) { return trialCall('/trial/post', data); }
  async function trialGood(postId, reasons, note) { return trialCall('/trial/good', { postId: postId, reasons: reasons || [], note: note || '' }); }
  w.EmuOnboarding = { skip: skipAdventure, resume: resumeAdventure, trial: trial, trialPost: trialPost, trialGood: trialGood, run: run, chapters: CHAPTERS, tools: TOOLS, active: active, isRunning: function () { return running || entryPending; }, finale: null, connect: connect, _brand: brand, _book: book, _welcome: welcome, _passport: passport };
})();
