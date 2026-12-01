/* はじめての冒険（12/1 オーナー。docs/plans/09-onboarding-and-missions.md）。
   ①ロゴ（今のまま）→ ②SchoolPark の演出 → ③本と扉 → ④Emu の見本 → ⑤冷蔵庫くんとパスポート → ⑥〜⑰（続きの段で足す）。

   - 既存の画面・ログイン・ガイド（reizo-tour）は変えない。上にかぶせて「話す・指す・待つ」だけ。
   - 進み具合はサーバー（/api/emu/onboarding）。LINE・Google のログインで画面が移っても続きから。
   - 全員に出す（サーバーの rollout。運営が 'owner' にすると運営と ?onboarding=1 だけ）。スキップはできない。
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
  var K = { done: 'emuOb.done', stage: 'emuOb.stage', intro: 'emuOb.intro', force: 'emuOb.force' };
  try { if (/[?&]onboarding=1\b/.test(location.search)) store.set(K.force, '1'); if (/[?&]onboarding=0\b/.test(location.search)) store.del(K.force); } catch (e) {}
  /* サーバーに聞けたときだけ全員に出す（聞けない・古いサーバーのときは今までどおり） */
  var rollout = 'owner';
  var rolloutReady = fetch(API + '/rollout').then(function (r) { return r.ok ? r.json() : null; }).then(function (v) { rollout = v && v.rollout === 'all' ? 'all' : 'owner'; }).catch(function () {});
  function isOwner() {
    var a = String(w.connectedAccount || store.get('emuWallet') || '').toLowerCase();
    var list = (w.SP_OPERATOR_ADDRS || []).map(function (x) { return String(x).toLowerCase(); });
    return !!a && list.indexOf(a) >= 0;
  }
  function active() { return rollout === 'all' || store.get(K.force) === '1' || isOwner(); }

  /* ───────── 音（効果音だけ。声は差し替え用のファイルがあれば鳴らす） ───────── */
  var ac = null;
  function audio() { if (!ac) { var A = w.AudioContext || w.webkitAudioContext; if (!A) return null; try { ac = new A(); } catch (e) { return null; } } if (ac.state === 'suspended') ac.resume(); return ac; }
  function tone(f, t, dur, peak, type) {
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(); o.type = type || 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, a.currentTime + t); g.gain.exponentialRampToValueAtTime(peak || 0.2, a.currentTime + t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + dur);
    o.connect(g); g.connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + dur + 0.05);
  }
  var SFX = {
    letter: function (i) { tone([523, 587, 659, 784, 880, 988, 1047, 1175, 1319, 1568][i % 10], 0, 0.18, 0.16); },
    jingle: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, i * 0.09, 0.5, 0.16); }); tone(392, 0, 0.8, 0.1, 'sine'); },
    page: function () { var a = audio(); if (!a) return; var b = a.createBuffer(1, a.sampleRate * 0.12, a.sampleRate), c = b.getChannelData(0); for (var i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / c.length, 2); var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); f.type = 'bandpass'; f.frequency.value = 2400; g.gain.value = 0.25; s.buffer = b; s.connect(f); f.connect(g); g.connect(a.destination); s.start(); },
    shine: function () { [1319, 1568, 1976, 2637].forEach(function (f, i) { tone(f, i * 0.07, 0.9, 0.08, 'sine'); }); },
    door: function () { tone(110, 0, 0.6, 0.18, 'sine'); tone(220, 0.15, 0.7, 0.08, 'sine'); },
    pop: function () { tone(880, 0, 0.1, 0.12); tone(1320, 0.05, 0.12, 0.1); },
    gift: function () { [659, 784, 988, 1319, 1568].forEach(function (f, i) { tone(f, i * 0.08, 0.6, 0.15); }); }
  };
  function voice() {
    /* 録音が届いたら /onboarding/schoolpark-voice.mp3 を置く（無ければ鳴らさない） */
    try { var a = new Audio('/onboarding/schoolpark-voice.mp3'); a.volume = 0.9; a.play().catch(function () {}); } catch (e) {}
  }

  /* ───────── 冷蔵庫くん（City の冷蔵庫くんと同じ：赤い箱・つんつん髪・にっこり） ───────── */
  var FRIDGE = '<svg class="ob-fridge" viewBox="0 0 92 112" aria-hidden="true">'
    + '<g fill="#2a1d17"><path d="M30 18 L36 2 L42 18Z"/><path d="M42 16 L48 0 L54 16Z"/><path d="M54 18 L62 4 L64 19Z"/></g>'
    + '<path d="M70 30 Q90 60 78 98 L64 96Z" fill="#2f63c8"/>'
    + '<rect x="14" y="16" width="64" height="86" rx="8" fill="#e0322b"/><rect x="14" y="16" width="64" height="86" rx="8" fill="url(#obShade)"/>'
    + '<defs><linearGradient id="obShade" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient></defs>'
    + '<rect x="14" y="58" width="64" height="2" fill="#a8231d"/><rect x="22" y="30" width="4" height="16" rx="2" fill="#d9dde2"/><rect x="22" y="66" width="4" height="12" rx="2" fill="#d9dde2"/>'
    + '<ellipse cx="38" cy="38" rx="6" ry="7.5" fill="#1d1715"/><ellipse cx="58" cy="38" rx="6" ry="7.5" fill="#1d1715"/><circle cx="40" cy="35" r="2" fill="#fff"/><circle cx="60" cy="35" r="2" fill="#fff"/>'
    + '<circle cx="31" cy="48" r="4" fill="#ff8a8a" opacity=".8"/><circle cx="65" cy="48" r="4" fill="#ff8a8a" opacity=".8"/>'
    + '<path class="mouth" d="M40 47 Q48 56 56 47" stroke="#1d1715" stroke-width="3" fill="none" stroke-linecap="round"/>'
    + '<rect x="28" y="102" width="8" height="8" rx="2" fill="#3b2a22"/><rect x="56" y="102" width="8" height="8" rx="2" fill="#3b2a22"/></svg>';

  /* ───────── 話す・指す・待つ（⑥〜⑰でも使う） ───────── */
  var coach = null, spot = null, spotTarget = null, spotRaf = 0;
  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ensureCoach() {
    if (coach) return coach;
    coach = el('div', 'ob-coach'); coach.id = 'obCoach'; coach.hidden = true;
    coach.innerHTML = FRIDGE + '<div class="ob-bubble" role="dialog" aria-live="polite"><div class="who">冷蔵庫くん</div><div class="step"></div><div class="text"></div><div class="ob-extra"></div><div class="ob-actions"></div></div>';
    d.body.appendChild(coach);
    return coach;
  }
  /* say({ text, step, actions:[{label, primary, cls, onClick}], extra(node) }) → 押されたボタンの番号（Promise） */
  function say(o) {
    ensureCoach(); coach.hidden = false;
    var b = coach.querySelector('.ob-bubble'), nb = b.cloneNode(true); b.replaceWith(nb); b = nb;
    b.querySelector('.text').innerHTML = o.text || '';
    b.querySelector('.step').textContent = o.step || '';
    var extra = b.querySelector('.ob-extra'); extra.innerHTML = ''; if (o.extra) o.extra(extra);
    var box = b.querySelector('.ob-actions'); box.innerHTML = '';
    var f = coach.querySelector('.ob-fridge'); f.classList.add('talk'); setTimeout(function () { f.classList.remove('talk'); }, Math.min(2600, 40 * (o.text || '').length + 300));
    SFX.pop();
    return new Promise(function (resolve) {
      (o.actions || [{ label: 'つぎへ ›', primary: true }]).forEach(function (a, i) {
        var btn = el('button', (a.primary ? 'primary ' : '') + (a.cls || ''), a.label); btn.type = 'button';
        btn.onclick = function () { if (a.onClick) { var r = a.onClick(btn); if (r && typeof r.then === 'function') { r.then(function (ok) { if (ok !== false) resolve(i); }); return; } if (r === false) return; } resolve(i); };
        box.appendChild(btn);
      });
      if (o.wait) o.wait.then(function (v) { resolve(v == null ? -1 : v); });
    });
  }
  function quiet() { if (coach) coach.hidden = true; point(null); }
  function point(target) {
    spotTarget = target || null;
    if (!spot) { spot = el('div', 'ob-spot'); spot.hidden = true; d.body.appendChild(spot); }
    cancelAnimationFrame(spotRaf);
    if (!spotTarget) { spot.hidden = true; return; }
    spot.hidden = false;
    (function follow() {
      var t = typeof spotTarget === 'function' ? spotTarget() : spotTarget;
      if (t && t.getBoundingClientRect) {
        var r = t.getBoundingClientRect();
        spot.style.left = (r.left - 6) + 'px'; spot.style.top = (r.top - 6) + 'px'; spot.style.width = (r.width + 12) + 'px'; spot.style.height = (r.height + 12) + 'px';
      }
      spotRaf = requestAnimationFrame(follow);
    })();
  }
  function waitFor(test, ms) {
    return new Promise(function (resolve) {
      var t0 = Date.now();
      (function poll() { var v; try { v = test(); } catch (e) {} if (v) return resolve(v); if (ms && Date.now() - t0 > ms) return resolve(null); setTimeout(poll, 400); })();
    });
  }

  /* ───────── サーバー ───────── */
  async function headers() { return typeof w.emuAuthHeaders === 'function' ? await w.emuAuthHeaders(false) : {}; }
  async function api(path, body) {
    var h = Object.assign({ 'Content-Type': 'application/json' }, await headers());
    var r = await fetch(API + path, body ? { method: 'POST', headers: h, body: JSON.stringify(body) } : { headers: h });
    var v = await r.json().catch(function () { return {}; });
    if (!r.ok) { var e = new Error(v.error || ('HTTP ' + r.status)); e.status = r.status; e.body = v; throw e; }
    return v;
  }
  var me = null;
  async function load() { me = await api('/me'); return me; }
  async function mark(step) { try { var v = await api('/step', { step: step }); if (me) me.onboarding = v.onboarding; } catch (e) {} }

  /* ───────── ② SchoolPark ───────── */
  var BRAND = [['S', '#e8453c'], ['c', '#f08a24'], ['h', '#f2c230'], ['o', '#3cb46e'], ['o', '#2fa9c9'], ['l', '#3b6fd8'], [' ', ''], ['P', '#8a5cd0'], ['a', '#e8457f'], ['r', '#f08a24'], ['k', '#3cb46e']];
  function scene(cls) { var s = el('div', 'ob-layer ' + cls); d.body.appendChild(s); return s; }
  function tapOrWait(node, ms) { return new Promise(function (r) { var done = false; var go = function () { if (done) return; done = true; r(); }; node.addEventListener('click', go); node.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') go(); }); if (ms) setTimeout(go, ms); }); }
  async function brand() {
    var s = scene('ob-brand'); s.tabIndex = 0; s.setAttribute('aria-label', 'SchoolPark。タップしてつぎへ');
    var word = el('div', 'ob-brand-word'); word.setAttribute('aria-hidden', 'true');
    BRAND.forEach(function (c, i) { var sp = el('span', c[0] === ' ' ? 'sp' : '', c[0] === ' ' ? '&nbsp;' : c[0]); sp.style.color = c[1]; sp.style.animationDelay = (0.15 + i * 0.09) + 's'; word.appendChild(sp); setTimeout(function () { if (c[0] !== ' ') SFX.letter(i); }, 150 + i * 90 + 500); });
    var wrap = el('div'); wrap.appendChild(word); wrap.appendChild(el('div', 'ob-brand-sub', 'ようこそ、知恵の街へ'));
    s.appendChild(wrap);
    var dots = el('div', 'ob-brand-dots');
    for (var i = 0; i < 26; i++) { var dot = el('i'); dot.style.left = (Math.random() * 100) + '%'; dot.style.top = (20 + Math.random() * 60) + '%'; dot.style.background = BRAND[i % BRAND.length][1] || '#f2c230'; dot.style.animationDelay = (1.2 + Math.random() * 0.8) + 's'; dots.appendChild(dot); }
    s.appendChild(dots); s.appendChild(el('div', 'ob-tap', 'tap to continue'));
    setTimeout(function () { SFX.jingle(); voice(); }, 1400);
    s.focus();
    await tapOrWait(s, 0);
    s.remove();
  }
  /* ───────── ③ 本がめくれて、光って、扉が開く ───────── */
  async function book() {
    var s = scene('ob-book'); s.setAttribute('aria-label', '本が開いて、扉が現れます');
    var tome = el('div', 'ob-tome');
    tome.innerHTML = '<div class="cover-l"></div><div class="cover-r"></div><div class="paper l"></div><div class="paper r"></div>';
    var n = 14;
    for (var i = 0; i < n; i++) { var lf = el('div', 'leaf'); lf.style.zIndex = String(n - i); tome.appendChild(lf); }
    s.appendChild(tome);
    var glow = el('div', 'ob-glow'), door = el('div', 'ob-door'), cap = el('div', 'ob-door-caption', 'Emu for SchoolPark'), white = el('div', 'ob-white');
    door.innerHTML = '<div class="frame"><div class="light"></div><div class="panel"></div></div>';
    s.appendChild(glow); s.appendChild(door); s.appendChild(cap); s.appendChild(white);
    var skip = false; s.addEventListener('click', function () { skip = true; });
    var leaves = tome.querySelectorAll('.leaf');
    /* 左からパラパラ。だんだんゆっくりになって、まん中あたりで止まる */
    for (var k = 0; k < n - 4; k++) {
      var dur = 0.18 + k * 0.035;
      leaves[k].style.setProperty('--d', dur + 's'); leaves[k].classList.add('turn'); SFX.page();
      await sleep(skip ? 20 : dur * 520);
    }
    await sleep(skip ? 50 : 500);
    glow.classList.add('on'); SFX.shine();
    await sleep(skip ? 100 : 900);
    door.classList.add('on'); cap.classList.add('on');
    await sleep(skip ? 150 : 900);
    door.classList.add('open'); SFX.door();
    await sleep(skip ? 150 : 1000);
    white.classList.add('on');
    await sleep(700);
    s.remove();
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  /* ───────── ④ Emu の見本（知識を読む） ───────── */
  var preview = null;
  function showPreview() {
    if (preview) return preview;
    preview = scene('ob-preview');
    var f = d.createElement('iframe'); f.src = '/knowledge.html'; f.title = '知識を読む（見本）'; f.setAttribute('tabindex', '-1');
    preview.appendChild(f); preview.appendChild(el('div', 'veil'));
    return preview;
  }
  function hidePreview() { if (preview) { preview.remove(); preview = null; } }

  /* ───────── ⑤ 冷蔵庫くん：パスポートの説明 → ログイン ───────── */
  async function welcome() {
    showPreview();
    await sleep(900);
    await say({ step: '⑤ はじめまして', text: 'やあ！ぼく、<b>冷蔵庫くん</b>。<br>ここは <b>Emu for SchoolPark</b>。みんなの「やってみた」と知恵が集まる街だよ。' });
    await say({ step: '⑤ パスポート', text: 'この街で遊ぶには、<b>SchoolPark パスポート</b>がいるんだ。<br>きみの名前と写真、ためた <b>EMUER</b>（この街のお金）や知恵が入る、通行証だよ。' });
    await say({ step: '⑤ パスポート', text: '作るのはかんたん。いつもの <b>LINE</b> か <b>Google</b> とつなぐだけ。<br>パスワードはいらないよ。勝手に投稿したりもしないから安心してね。' });
    store.set(K.stage, 'after-login');
    await say({
      step: '⑤ パスポートを作る', text: 'どれでつなぐ？',
      actions: [
        { label: 'LINEでつなぐ', cls: 'line', onClick: function () { if (w.CHES && w.CHES.startLine) w.CHES.startLine(); return false; } },
        { label: 'Googleでつなぐ', primary: true, onClick: function () { if (w.CHES && w.CHES.startGoogle) w.CHES.startGoogle(); return false; } },
        { label: 'メールなど', onClick: function () { quiet(); hidePreview(); var ws = d.getElementById('walletScreen'); if (ws) ws.style.display = 'flex'; return true; } }
      ],
      wait: waitFor(entered, 0)
    });
  }
  function entered() { return !!(w._chesEntered || (w.connectedAccount && w.emuAuth)); }

  /* ⑤ ログインのあと：名前 → 写真 → パスポートの完成 */
  async function passport() {
    hidePreview();
    var addr = String(w.connectedAccount || '').toLowerCase();
    var name = (store.get('ches_name') || '').trim();
    /* すでにパスポートのある人（前から使っている人）：名前と画像は聞き直さない */
    var known = null;
    try { known = typeof w.emuProfileOf === 'function' ? await w.emuProfileOf(addr) : null; } catch (e) {}
    if (known && known.displayName) {
      var pic = known.avatar || store.get('ches_avatar') || '';
      await say({ step: '⑤ パスポート', text: 'おかえり！きみの <b>SchoolPark パスポート</b>はもうできているね。<br>今日は、この街の歩き方をいっしょにおさらいしよう。5〜10分くらいだよ。',
        extra: function (x) { var p = el('div', 'ob-passport'); p.innerHTML = '<div class="pic">' + (pic ? '<img alt="" src="' + esc(pic) + '">' : esc(known.displayName.slice(0, 1))) + '</div><div><small>SCHOOLPARK PASSPORT</small><b>' + esc(known.displayName) + '</b></div>'; x.appendChild(p); } });
      await mark('s05');
      return;
    }
    await say({ step: '⑤ パスポート', text: 'つながったよ！ありがとう。<br>さあ、きみのパスポートを作ろう。一つずつ、いっしょに決めていくね。' });
    /* 名前 */
    var input;
    await say({
      step: '⑤ 名前を決めよう', text: 'まずは<b>名前</b>を決めよう！<br>この街で呼ばれる名前だよ（あとで変えられる）。',
      extra: function (x) { var f = el('div', 'ob-field'); input = el('input'); input.type = 'text'; input.maxLength = 20; input.value = name; input.placeholder = 'ニックネーム'; input.setAttribute('aria-label', 'ニックネーム'); f.appendChild(input); f.appendChild(el('div', 'ob-msg')); x.appendChild(f); setTimeout(function () { input.focus(); }, 50); },
      actions: [{ label: 'これにする', primary: true, onClick: function (btn) {
        var v = input.value.trim(), msg = btn.closest('.ob-bubble').querySelector('.ob-msg');
        if (!v) { msg.textContent = '名前を入れてね'; return false; }
        btn.disabled = true; msg.textContent = '保存しています…';
        return saveProfile(addr, v, null).then(function () { name = v; return true; }, function (e) { btn.disabled = false; msg.textContent = e.message || '保存できませんでした'; return false; });
      } }]
    });
    /* 写真 */
    var picked = null, presets = avatarPresets(name);
    await say({
      step: '⑤ 画像を決めよう', text: 'つぎは<b>画像</b>！<br>好きなのを選ぶか、自分の写真をのせてね。',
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
    /* 完成 */
    SFX.gift();
    await say({
      step: '⑤ パスポート完成', text: 'できた！これがきみの <b>SchoolPark パスポート</b>だよ。',
      extra: function (x) { var p = el('div', 'ob-passport'); p.innerHTML = '<div class="pic">' + (picked ? '<img alt="" src="' + picked + '">' : esc(name.slice(0, 1))) + '</div><div><small>SCHOOLPARK PASSPORT</small><b>' + esc(name) + '</b><br><span style="font-size:11px;opacity:.8">' + esc(addr.slice(0, 6) + '…' + addr.slice(-4)) + '</span></div>'; x.appendChild(p); }
    });
    await mark('s05');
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
  var running = false;
  var CHAPTERS = [];   // ⑥〜⑰：{ step:'s06', run: async function(api){} } を続きの段で足す
  async function run() {
    if (running) return; running = true;
    try {
      if (!entered()) {
        if (store.get(K.intro) !== '1') { await brand(); await book(); store.set(K.intro, '1'); }
        await welcome();
        if (!entered()) { running = false; return; }   // メールなどへ進んだ。戻ったら続き
      }
      await waitFor(function () { return w.connectedAccount && typeof w.emuAuthHeaders === 'function'; }, 20000);
      await load();
      if (me.onboarding.done) { store.set(K.done, '1'); store.del(K.stage); quiet(); running = false; return; }
      if (store.get(K.intro) !== '1') { await brand(); await book(); store.set(K.intro, '1'); }
      if (!me.onboarding.steps.s05) await passport();
      for (var i = 0; i < CHAPTERS.length; i++) {
        var ch = CHAPTERS[i];
        if (me.onboarding.steps[ch.step]) continue;
        await ch.run(TOOLS);
        await mark(ch.step);
      }
      if (STEP_ALL.every(function (s) { return me.onboarding.steps[s]; }) && w.EmuOnboarding.finale) {
        await w.EmuOnboarding.finale();
        store.set(K.done, '1'); store.del(K.stage);
      }
      quiet();
    } catch (e) {
      quiet();
    } finally { running = false; }
  }
  var STEP_ALL = ['s05', 's06', 's07', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15', 's16'];
  var TOOLS = { say: say, point: point, quiet: quiet, waitFor: waitFor, sleep: sleep, api: api, mark: mark, sfx: SFX, load: load, get me() { return me; } };

  /* ① ロゴをタップしたとき（ログイン前）：今の「ログイン画面」へ行く前に、②〜⑤ を出す */
  d.addEventListener('click', function (e) {
    var logo = d.getElementById('logoScreen');
    if (!logo || !e.target || !logo.contains(e.target)) return;
    if (store.get(K.done) === '1' || logo.dataset.obPassed) return;
    e.stopImmediatePropagation(); e.preventDefault();
    audio();
    /* 出すかどうかが分かるまで待つ。出さないときは、今までのロゴの動き（ログイン画面へ）をそのまま */
    rolloutReady.then(function () {
      if (active()) { logo.style.display = 'none'; run(); return; }
      logo.dataset.obPassed = '1';
      logo.click();
    });
  }, true);
  /* ログインのあと（LINE・Google から戻ったとき・すでにログインしていて開いたとき） */
  async function afterEnter() {
    await rolloutReady;
    var ok = await waitFor(entered, 0);
    if (!ok || !active() || store.get(K.done) === '1') return;
    await sleep(1200);
    run();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', afterEnter); else afterEnter();

  w.EmuOnboarding = { run: run, chapters: CHAPTERS, tools: TOOLS, active: active, finale: null, _brand: brand, _book: book, _welcome: welcome };
})();
