/* 起動画面（01）。既存の Emu の宇宙ロゴ画面の写し（tools/p03b/mk_logo.py で作る）。
   時間の区切りは quest-rules.js の 1 か所（朝 4–9:59・昼 10–15:59・夜 16–3:59）。?splash=morning|day|night で確かめられる */
(function () {
  'use strict';
  var SP = window.SP, HTML = '  <canvas id="logoStarCanvas"></canvas><div class="sp-sky sp-sky-morning" aria-hidden="true"><div class="sp-horizon"></div><div class="sp-horizon-breathe"></div><div class="sp-stars"></div><div class="sp-shoot"></div></div><div class="sp-sky sp-sky-day" aria-hidden="true"><div class="sp-sun"></div><div class="sp-sun-pulse"></div><div class="sp-cloud" style="top:90px;width:260px;height:80px;--a:.9;--d:95s"></div><div class="sp-cloud" style="top:200px;width:380px;height:110px;--a:.85;--d:120s"></div><div class="sp-cloud" style="top:470px;width:520px;height:150px;--a:.95;--d:70s"></div><div class="sp-cloud" style="top:560px;width:340px;height:100px;--a:.9;--d:85s"></div><div class="sp-cloud" style="top:130px;width:180px;height:60px;--a:.7;--d:140s"></div><div class="sp-cloud" style="top:610px;width:440px;height:120px;--a:.9;--d:75s"></div></div><div class="logo-wordmark-wrap"><img id="logoImg" src="emu/logo/logo-2026.jpg" alt="SchoolPark ロゴ" /></div><div class="tap-to-start-text">tap to start</div>';
  var asked = /[?&]splash=(morning|day|night)\b/.exec(location.search), now = asked ? asked[1] : window.SPQuests.timeOfDay();
  document.documentElement.setAttribute('data-sp-time', now);
  SP.sky = function () { return now; };
  var old = SP.screens['01'].render;
  SP.screens['01'].render = function (st) {
    if (st === 'book') return old(st);
    var m = st === 'reduced' ? 'night' : st;
    return '<div id="logoScreen" class="' + (m === 'night' ? '' : 'sp-splash-' + m) + '" data-screen-root data-sky="' + m + '" data-go="' + (st === 'reduced' ? '02' : '01/book') + '" role="button" tabindex="0" aria-label="SchoolPark をはじめる">' + HTML + '</div>';
  };
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'logoScreen') { e.preventDefault(); e.target.click(); } });
  SP.logoDraw = function () {
    var el = document.getElementById('logoScreen'); if (!el || el.dataset.on) return; el.dataset.on = '1';
    var mode = el.dataset.sky, still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion');
    var img = document.getElementById('logoImg'), shown = function () { img.classList.add('loaded'); };
    img.addEventListener('load', shown); if (img.complete) shown();   /* 2026-12-26 創業者の新しいロゴ。朝・昼・夜とも同じ絵（空は今までどおり時間で変わる） */
    if (mode === 'night') stars(still); else sky(el, mode);
  };
  function sky(el, mode) {
  if (mode === 'morning') {
    /* 星70個。上のほうに寄せ、下にいくほど薄くする（夜明けで消えかけ）。 */
    var box = el.querySelector('.sp-sky-morning .sp-stars');
    var html = '';
    for (var i = 0; i < 70; i++) {
      var y = Math.pow(Math.random(), 1.6) * 55;
      var r = 1 + Math.random() * 1.6;
      var o = (1 - y / 60) * (0.5 + Math.random() * 0.5);
      var t = 3 + Math.random() * 5;
      html += '<i class="sp-star" style="left:' + (Math.random() * 100).toFixed(2) + '%;top:' + y.toFixed(2) + '%;width:' + r.toFixed(2)
        + 'px;height:' + r.toFixed(2) + 'px;--o:' + o.toFixed(3) + ';--t:' + t.toFixed(2) + 's;animation-delay:-' + (Math.random() * t).toFixed(2) + 's"></i>';
    }
    if (box) box.innerHTML = html;
  } else {
    /* 雲は、それぞれ途中の位置から流し始める */
    el.querySelectorAll('.sp-sky-day .sp-cloud').forEach(function (c) {
      var d = parseFloat(c.style.getPropertyValue('--d')) || 90;
      c.style.animationDelay = '-' + (Math.random() * d).toFixed(1) + 's';
    });
  }
  }
  function stars(still) {
  const canvas = document.getElementById('logoStarCanvas');
  const ctx    = canvas.getContext('2d');

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  /* 星の生成 */
  const STAR_COUNT = 200;
  const stars = Array.from({ length: STAR_COUNT }, () => ({
    x:     Math.random(),
    y:     Math.random(),
    r:     Math.random() * 1.4 + 0.3,
    alpha: Math.random() * 0.6 + 0.2,
    speed: Math.random() * 0.006 + 0.002,   /* きらめき速度 */
    phase: Math.random() * Math.PI * 2,
  }));

  /* 流れ星 */
  const shoots = [];
  function spawnShoot() {
    shoots.push({
      x:  Math.random() * canvas.width,
      y:  Math.random() * canvas.height * 0.5,
      vx: 2.8 + Math.random() * 2,
      vy: 1.2 + Math.random() * 1.2,
      len: 60 + Math.random() * 60,
      alpha: 1,
    });
    if (canvas.isConnected) setTimeout(spawnShoot, 2500 + Math.random() * 4000);
  }
  if (!still) setTimeout(spawnShoot, 1200);

  let t = 0;
  function draw() {
    if (!canvas.isConnected) { window.removeEventListener('resize', resize); return; }   // 画面が替わったら止める
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    t += 0.016;

    /* 星 */
    stars.forEach(s => {
      const a = s.alpha * (0.55 + 0.45 * Math.sin(t * s.speed * 60 + s.phase));
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200,215,255,${a})`;
      ctx.fill();
    });

    /* 流れ星 */
    for (let i = shoots.length - 1; i >= 0; i--) {
      const sh = shoots[i];
      ctx.save();
      const grad = ctx.createLinearGradient(
        sh.x - sh.vx * sh.len / sh.vx, sh.y - sh.vy * sh.len / sh.vx,
        sh.x, sh.y
      );
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, `rgba(200,220,255,${sh.alpha})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth   = 1.5;
      ctx.beginPath();
      ctx.moveTo(sh.x - sh.vx * 20, sh.y - sh.vy * 20);
      ctx.lineTo(sh.x, sh.y);
      ctx.stroke();
      ctx.restore();
      sh.x += sh.vx;
      sh.y += sh.vy;
      sh.alpha -= 0.018;
      if (sh.alpha <= 0 || sh.x > W || sh.y > H) shoots.splice(i, 1);
    }

    if (!still) requestAnimationFrame(draw);
  }
  draw();
  }
})();
