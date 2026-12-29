/* City のエレベーター: 2026-12-21 創業者「エレベーターの音声は、Emu forS で使っているエレベーターの音声をすべて使って」。
   音・読み上げ（日本語のあとに英語）・エレベーター音楽・インターホンの会話は、今の Emu のもの（city-elevator-emu.js に一字一句写したもの）をそのまま使う。
   Unity は「何が起きたか」だけを知らせる: beep・open・close・arrive.4F・call（非常）・release・in/out（かごに乗った・降りた）。
   非常ボタンは演出。現実の緊急通報にはつながらないことを、窓に必ず書く。 */
(function () {
  'use strict';
  var E = function () { return window.CityElevatorEmu; }, box = null, quiet = function () { var s = window.SPCitySound; return s && s.state().level === 0; };
  function floorName(l) { var e = E(); return [e.FLOOR_NAMES[l] || l.replace(/F$/, 'かい'), e.FLOOR_NAMES_EN[l] || 'floor ' + l.replace(/F$/, '')]; }
  function call() {
    var e = E(); if (!e) return; if (!box) build(); if (window.speechSynthesis) window.speechSynthesis.cancel();
    [].forEach.call(document.querySelectorAll('iframe'), function (fr) { try { if (fr.contentDocument && fr.contentDocument.pointerLockElement) fr.contentDocument.exitPointerLock(); } catch (x) { } }); if (document.pointerLockElement) document.exitPointerLock();   // 3D の中でマウスが固定されていても、窓を押せるように
    box.hidden = false; box.querySelector('.call-transcript').textContent = ''; box.querySelector('.call-choices').textContent = ''; box.querySelector('.call-end-btn').focus();
    if (!quiet()) e.playRingTone();
    setTimeout(function () {
      var g = 'はい、SchoolPark管理室です。どうしましたか？', gEN = 'Hello, this is the SchoolPark control room. How can I help you?';   // 今の Emu の通常の通話と同じ
      bubble('op', g, gEN); say('op', g, gEN); topics();
    }, 1400);
  }
  function say(who, jp, en) { if (quiet()) return; var e = E(); if (who === 'op') e.speakOperator(jp, en); else e.speakCaller(jp, en); }
  function bubble(who, jp, en) {
    var t = box.querySelector('.call-transcript'), b = document.createElement('div'); b.className = 'call-bubble ' + (who === 'op' ? 'op' : 'me'); b.textContent = jp;
    if (en) { var s = document.createElement('span'); s.className = 'call-bubble-en'; s.textContent = '🌐 ' + en; b.appendChild(s); }
    t.appendChild(b); t.scrollTop = t.scrollHeight;
  }
  function choices(list, pick) { var c = box.querySelector('.call-choices'); c.textContent = ''; list.forEach(function (r) { var b = document.createElement('button'); b.type = 'button'; b.className = 'call-choice-btn'; b.textContent = r.label; b.onclick = function () { pick(r); }; c.appendChild(b); }); var f = c.querySelector('button'); if (f) f.focus(); }
  function topics() { choices(E().CALL_TOPICS, function (topic) { step(topic, function () { choices(topic.reactions, function (r) { step(r, function () { choices([{ label: '💬 べつのことをはなす' }], topics); }); }); }); }); }
  function step(r, next) { box.querySelector('.call-choices').textContent = ''; bubble('me', r.label, r.labelEN); say('me', r.label, r.labelEN); setTimeout(function () { bubble('op', r.op, r.opEN); say('op', r.op, r.opEN); setTimeout(next, 900); }, 1000); }
  function end() { if (window.speechSynthesis) window.speechSynthesis.cancel(); if (box) box.hidden = true; }
  function build() {
    box = document.createElement('div'); box.id = 'cityElevCall'; box.className = 'city-elev-call'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'インターホン（演出）');
    box.innerHTML = '<div class="call-box"><div class="call-header"><span class="call-status-dot"></span>SchoolPark管理室とつながっています（演出）</div>' +
      '<p class="call-note">これは City の中の演出です。現実の緊急通報や、本物の係員にはつながりません。</p>' +
      '<div class="call-transcript" aria-live="polite"></div><div class="call-choices"></div><button type="button" class="call-end-btn">通話をおわる</button></div>';
    box.querySelector('.call-end-btn').onclick = end; box.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') end(); });
    (document.getElementById('spCityHud') || document.body).appendChild(box);
  }
  /* 乗っている間だけ、今の Emu の「南棟エレベーター」（しくみ・地震と火災の訓練・各階・クイズ）を開くボタンを出す（2026-12-26） */
  var tip = null;
  function learn(on) {
    var h = window.SPCityHud; if (!on || !h || !h.openEmu || !h.can()) { if (tip) tip.hidden = true; return; }
    if (!tip) { tip = document.createElement('button'); tip.type = 'button'; tip.id = 'cityElevLearn'; tip.textContent = '🛗 エレベーターの学び'; tip.onclick = function () { if (window.speechSynthesis) window.speechSynthesis.cancel(); E().bgm(false); h.openEmu('elevator'); }; (document.getElementById('spCityHud') || document.body).appendChild(tip); }
    tip.hidden = false;
  }
  window.SPCityElevator = {
    on: function (n) {
      var e = E(); if (!e) return;
      if (n === 'call') return call();
      if (n === 'release') return end();
      if (n === 'in' || n === 'out') { e.bgm(n === 'in' && !quiet()); learn(n === 'in'); return; }
      if (quiet()) return;
      if (n === 'beep') e.playButtonBeep();
      else if (n === 'open') e.playDoorSound(false);
      else if (n === 'close') { e.playDoorSound(true); e.elevSpeak('ドアが閉まります。', 'The doors are closing.'); }   // 今の Emu と同じ言葉
      else if (/^arrive\.\w+$/.test(n)) { var f = floorName(n.slice(7)); e.elevArriveAnnounce(f[0], f[1]); setTimeout(function () { e.playDoorSound(false); e.playRevealChime(); }, 1100); }
    },
    end: end,
    _open: function () { return !!box && !box.hidden; }
  };
})();
