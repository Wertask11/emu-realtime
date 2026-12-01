/* 夜祭りの屋台の「遊ぶ」画面の共通部品（金魚すくい・ヨーヨー釣り）。12/1 オーナー：「クオリティーが低い」「立体感や臨場感」
   - 画面のこまかさ：端末の画素の細かさ（devicePixelRatio）で描く（前はぼやけていた）
   - 桶を斜め上から見た形で描く：木の台の上に、外側の壁・ふち・内側の壁・水面・底の光のゆらぎ・提灯の映りこみ
   - 遊びの位置は「桶の中」の座標（u, v：まん中が 0、ふちが 1）で持つ。画面の大きさが変わっても同じ遊び
   - 指・マウスは pointer で1回だけ受ける（前はタッチで2回すくっていた） */
(function () {
  'use strict';
  var K = {};

  /* 画素の細かさに合わせたキャンバス。親の大きさが変わったら描き直す */
  K.canvas = function (canvas, onResize) {
    var g = canvas.getContext('2d'), st = { canvas: canvas, g: g, W: 0, H: 0, dpr: 1 };
    st.resize = function () {
      var r = canvas.parentElement.getBoundingClientRect();
      st.dpr = Math.min(2.5, window.devicePixelRatio || 1);
      st.W = Math.max(10, r.width); st.H = Math.max(10, r.height);
      canvas.width = Math.round(st.W * st.dpr); canvas.height = Math.round(st.H * st.dpr);
      canvas.style.width = st.W + 'px'; canvas.style.height = st.H + 'px';
      g.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      if (onResize) onResize(st);
    };
    if (!canvas._kitRO && typeof ResizeObserver === 'function') {
      canvas._kitRO = new ResizeObserver(function () { st.resize(); });
      canvas._kitRO.observe(canvas.parentElement);
    }
    st.resize();
    return st;
  };

  /* 桶の形（斜め上から見る）。下に「袋・景品を置く台」の余白を残す */
  K.tub = function (W, H, opt) {
    opt = opt || {};
    var squash = opt.squash || 0.7, wallK = 0.2, room = opt.room || 0.78;
    var rx = Math.min(W * 0.465, (H * room) / (2 * squash + wallK));
    var ry = rx * squash, wall = rx * wallK;
    var cy = opt.top != null ? opt.top + ry + 6 : H * 0.47 - wall / 2;
    return { cx: W / 2, cy: cy, rx: rx, ry: ry, wall: wall,
      wx: rx * 0.9, wy: ry * 0.9, wcy: cy + wall * 0.18 };   // 水面の楕円（ふちより少し下・内側）
  };
  K.toTub = function (T, x, y) { return { u: (x - T.cx) / T.wx, v: (y - T.wcy) / T.wy }; };
  K.fromTub = function (T, u, v) { return { x: T.cx + u * T.wx, y: T.wcy + v * T.wy, k: 0.86 + (v + 1) * 0.12 }; };

  /* 木の台と、上からの提灯の明かり */
  K.drawTable = function (g, W, H, t) {
    var bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#3d2415'); bg.addColorStop(0.55, '#2e1a0f'); bg.addColorStop(1, '#170d07');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1;
    for (var i = 0, y = 8; y < H; i++) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); y += 18 + i * 5; }
    g.strokeStyle = 'rgba(255,200,140,0.05)';
    for (var j = 0, y2 = 9; y2 < H; j++) { g.beginPath(); g.moveTo(0, y2); g.lineTo(W, y2); g.stroke(); y2 += 18 + j * 5; }
    var flick = 0.92 + Math.sin(t * 7.3) * 0.03 + Math.sin(t * 2.1) * 0.03;
    var lg = g.createRadialGradient(W * 0.5, -H * 0.15, 10, W * 0.5, H * 0.2, H * 0.95);
    lg.addColorStop(0, 'rgba(255,190,110,' + (0.42 * flick) + ')'); lg.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
    var vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  };

  /* 底の光のゆらぎ（コースティクス）の模様。一度だけ作る */
  var caustic = null;
  function causticTile() {
    if (caustic) return caustic;
    var c = document.createElement('canvas'); c.width = c.height = 256; var g = c.getContext('2d');
    var seed = 7; var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.2; g.lineJoin = 'round';
    try { g.filter = 'blur(1.2px)'; } catch (e) {}
    for (var i = 0; i < 46; i++) {
      var x = rnd() * 256, y = rnd() * 256, r = 14 + rnd() * 26, n = 7;
      for (var ox = -256; ox <= 256; ox += 256) for (var oy = -256; oy <= 256; oy += 256) {
        g.beginPath();
        for (var k = 0; k <= n; k++) { var a = k / n * Math.PI * 2, rr = r * (0.7 + 0.3 * Math.sin(k * 2.3 + i)); var px = x + ox + Math.cos(a) * rr, py = y + oy + Math.sin(a) * rr; if (k) g.lineTo(px, py); else g.moveTo(px, py); }
        g.stroke();
      }
    }
    caustic = c; return c;
  }

  /* 桶：外の壁 → ふち → 内側の壁 → 水（底の色・光のゆらぎ）。水の中の物は drawInWater で描く */
  K.drawTub = function (g, T, t, pal, drawInWater, drawOnSurface) {
    pal = pal || {};
    var cx = T.cx, cy = T.cy, rx = T.rx, ry = T.ry, wall = T.wall;
    /* 台への影 */
    var sh = g.createRadialGradient(cx, cy + wall + ry * 0.2, rx * 0.4, cx, cy + wall + ry * 0.2, rx * 1.15);
    sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.beginPath(); g.ellipse(cx, cy + wall + ry * 0.15, rx * 1.12, ry * 0.75, 0, 0, Math.PI * 2); g.fill();
    /* 外の壁（手前の半分が見える） */
    var wg = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
    wg.addColorStop(0, pal.wallDark || '#1b4f86'); wg.addColorStop(0.32, pal.wall || '#3f8fd8'); wg.addColorStop(0.5, pal.wallLight || '#6fb4ee'); wg.addColorStop(0.75, pal.wall || '#3f8fd8'); wg.addColorStop(1, pal.wallDark || '#1b4f86');
    g.fillStyle = wg; g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false);
    g.lineTo(cx - rx, cy + wall * 0.2);
    g.ellipse(cx, cy + wall, rx * 0.985, ry * 0.985, 0, Math.PI, 0, true);
    g.closePath(); g.fill();
    /* 内側の壁（奥が見える） */
    var ig = g.createLinearGradient(0, cy - ry, 0, cy + ry);
    ig.addColorStop(0, pal.innerDark || '#164a7c'); ig.addColorStop(0.5, pal.inner || '#2b74b8'); ig.addColorStop(1, pal.inner || '#2b74b8');
    g.fillStyle = ig; g.beginPath(); g.ellipse(cx, cy, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2); g.fill();
    /* 水（クリップの中） */
    g.save();
    g.beginPath(); g.ellipse(cx, T.wcy, T.wx, T.wy, 0, 0, Math.PI * 2); g.clip();
    var water = g.createRadialGradient(cx, T.wcy + T.wy * 0.15, T.wx * 0.1, cx, T.wcy, T.wx * 1.05);
    water.addColorStop(0, pal.waterLight || '#3aa6e6'); water.addColorStop(0.65, pal.water || '#1f78bd'); water.addColorStop(1, pal.waterDeep || '#0c3f6e');
    g.fillStyle = water; g.fillRect(cx - T.wx, T.wcy - T.wy, T.wx * 2, T.wy * 2);
    /* 底の光のゆらぎ（2枚を逆に流す） */
    var tile = causticTile();
    [[1, 0.16, 9, 5], [-1, 0.1, -6, 7]].forEach(function (L) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = L[1] * (pal.caustic || 1);
      g.translate(cx, T.wcy); g.scale(1, T.wy / T.wx);
      var ox = (t * L[2]) % 256, oy = (t * L[3]) % 256;
      g.translate(ox * L[0], oy);
      var pat = g.createPattern(tile, 'repeat'); g.fillStyle = pat;
      g.fillRect(-T.wx - 300, -T.wx - 300, T.wx * 2 + 600, T.wx * 2 + 600);
      g.restore();
    });
    /* 奥の壁が水に落とす影 */
    var top = g.createLinearGradient(0, T.wcy - T.wy, 0, T.wcy - T.wy * 0.4);
    top.addColorStop(0, 'rgba(0,20,50,0.45)'); top.addColorStop(1, 'rgba(0,20,50,0)');
    g.fillStyle = top; g.fillRect(cx - T.wx, T.wcy - T.wy, T.wx * 2, T.wy);
    if (drawInWater) drawInWater(g);
    /* 水面：提灯の映りこみ・きらめき */
    g.globalCompositeOperation = 'screen';
    [[-0.38, -0.5, 1.0], [0.42, -0.58, 0.8], [0.05, -0.68, 0.6]].forEach(function (p, i) {
      var x = cx + p[0] * T.wx + Math.sin(t * 1.3 + i) * 4, y = T.wcy + p[1] * T.wy + Math.cos(t * 1.7 + i * 2) * 2;
      var rg = g.createRadialGradient(x, y, 1, x, y, T.wx * 0.22);
      rg.addColorStop(0, 'rgba(255,190,110,' + (0.42 * p[2]) + ')'); rg.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = rg; g.beginPath(); g.ellipse(x, y, T.wx * 0.22, T.wy * 0.12, 0, 0, Math.PI * 2); g.fill();
    });
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1.2;
    for (var i = 0; i < 6; i++) {
      var yy = T.wcy - T.wy * 0.7 + i * T.wy * 0.28 + Math.sin(t * 0.9 + i) * 3;
      g.beginPath(); g.moveTo(cx - T.wx, yy); g.bezierCurveTo(cx - T.wx * 0.3, yy - 6, cx + T.wx * 0.3, yy + 6, cx + T.wx, yy); g.stroke();
    }
    if (drawOnSurface) drawOnSurface(g);
    g.restore();
    /* ふち（丸みのある厚いふち。手前は明るく） */
    g.lineWidth = rx * 0.07;
    var rg2 = g.createLinearGradient(0, cy - ry, 0, cy + ry);
    rg2.addColorStop(0, pal.rimDark || '#c9d9e8'); rg2.addColorStop(1, pal.rim || '#f4f8fb');
    g.strokeStyle = rg2; g.beginPath(); g.ellipse(cx, cy, rx * 0.965, ry * 0.965, 0, 0, Math.PI * 2); g.stroke();
    g.lineWidth = rx * 0.016; g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.beginPath(); g.ellipse(cx, cy - rx * 0.012, rx * 0.965, ry * 0.965, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(cx, cy, rx * 1.0, ry * 1.0, 0, 0, Math.PI); g.stroke();
  };

  /* 波紋（水面の上で広がる輪。桶の傾きに合わせてつぶす） */
  K.ripples = function () {
    var list = [];
    return {
      add: function (x, y, size) { list.push({ x: x, y: y, r: 2, max: size || 40, a: 0.6 }); },
      draw: function (g, T, dt) {
        list = list.filter(function (r) { return r.a > 0.02; });
        list.forEach(function (r) {
          r.r += dt * 70; r.a -= dt * 0.9;
          g.strokeStyle = 'rgba(210,240,255,' + r.a + ')'; g.lineWidth = 1.8;
          g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * (T.wy / T.wx), 0, 0, Math.PI * 2); g.stroke();
          if (r.r > 10) { g.strokeStyle = 'rgba(210,240,255,' + (r.a * 0.45) + ')'; g.beginPath(); g.ellipse(r.x, r.y, r.r * 0.6, r.r * 0.6 * (T.wy / T.wx), 0, 0, Math.PI * 2); g.stroke(); }
        });
      }
    };
  };

  /* しずく・水しぶき（重力つき） */
  K.drops = function () {
    var list = [];
    return {
      burst: function (x, y, n, color, power) {
        for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, s = (power || 120) * (0.4 + Math.random() * 0.8);
          list.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 1.5 + Math.random() * 2.5, life: 0, max: 0.5 + Math.random() * 0.4, c: color || 'rgba(220,245,255,' }); }
      },
      draw: function (g, dt) {
        list = list.filter(function (p) { return p.life < p.max; });
        list.forEach(function (p) {
          p.life += dt; p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          g.fillStyle = p.c + (1 - p.life / p.max) + ')'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
        });
      }
    };
  };

  /* 浮かぶ文字（+10 など） */
  K.floaters = function () {
    var list = [];
    return {
      add: function (x, y, text, color) { list.push({ x: x, y: y, text: text, c: color || '#ffe270', life: 0 }); },
      draw: function (g, dt) {
        list = list.filter(function (f) { return f.life < 1.1; });
        list.forEach(function (f) {
          f.life += dt; var a = 1 - f.life / 1.1, s = 1 + Math.min(1, f.life * 6) * 0.25;
          g.save(); g.translate(f.x, f.y - f.life * 46); g.scale(s, s); g.globalAlpha = a;
          g.font = '900 20px "Hiragino Maru Gothic ProN","Noto Sans JP",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = 4; g.strokeStyle = 'rgba(40,16,8,0.85)'; g.strokeText(f.text, 0, 0); g.fillStyle = f.c; g.fillText(f.text, 0, 0);
          g.restore();
        });
      }
    };
  };

  /* 指・マウス（1回だけ受ける）。move は位置だけ、down で「すくう／釣る」 */
  K.input = function (canvas, st, h) {
    if (canvas._kitInput) { canvas._kitInput.h = h; return; }
    var box = { h: h }; canvas._kitInput = box;
    canvas.style.touchAction = 'none';
    function pos(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (st.W / r.width), y: (e.clientY - r.top) * (st.H / r.height) }; }
    canvas.addEventListener('pointermove', function (e) { if (box.h.move) box.h.move(pos(e)); });
    canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); if (box.h.move) box.h.move(pos(e)); if (box.h.down) box.h.down(pos(e), e.pointerType); });
  };

  /* 「よーい…」「はじめ！」 */
  K.countdown = function (go) {
    var Y = window.yatai;
    if (Y) { Y.banner('よーい…', { ms: 700, kind: 'ready' }); Y.sfx('ready'); }
    setTimeout(function () { if (Y) { Y.banner('はじめ！', { ms: 800, kind: 'go' }); Y.sfx('start'); } go(); }, 750);
  };

  K.rand = function (a, b) { return a + Math.random() * (b - a); };
  K.lerpAngle = function (a, b, k) { var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * k; };
  K.shade = function (hex, k) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
    var f = function (c) { return Math.max(0, Math.min(255, Math.round(k < 1 ? c * k : c + (255 - c) * (k - 1)))); };
    return 'rgb(' + f(r) + ',' + f(gg) + ',' + f(b) + ')';
  };
  window.YataiKit = K;
})();
