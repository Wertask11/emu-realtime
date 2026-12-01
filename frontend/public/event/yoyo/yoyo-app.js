// ==========================================
// ヨーヨー釣り — ゲームロジック（12/1 City 夜祭り版に作り直し：yatai-kit.js・city-yatai.js）
// ==========================================

// ===== ホック（チケット）定義 =====
const HOOKS = [
  {
    id: 'normal',
    name: 'ふつうのホック',
    icon: '🪝',
    desc: '紙製だから慎重に！',
    tag: null,
    hookMaxHp: 100,
    hookDrain: 25,
    yoyoSpeed: 0.9,
    timeLimit: 60,
  },
  {
    id: 'strong',
    name: 'つよいホック',
    icon: '🏆',
    desc: '長持ちするホック',
    tag: 'おすすめ',
    hookMaxHp: 100,
    hookDrain: 14,
    yoyoSpeed: 1.1,
    timeLimit: 60,
  },
  {
    id: 'big',
    name: 'おおきいホック',
    icon: '🎯',
    desc: '当たり判定が広い！',
    tag: null,
    hookMaxHp: 100,
    hookDrain: 20,
    yoyoSpeed: 1.0,
    timeLimit: 60,
    bigHook: true,
  },
  {
    id: 'rainbow',
    name: 'レインボー',
    icon: '🌈',
    desc: '虹ヨーヨーが出やすい！',
    tag: 'NEW',
    hookMaxHp: 100,
    hookDrain: 30,
    yoyoSpeed: 1.2,
    timeLimit: 60,
    rainbowBonus: true,
  },
];

// ===== ヨーヨーの種類 =====
const YOYO_TYPES = [
  { id: 'red',     label: '赤',   color: '#e82030', colorLight: '#ff8090', pts: 10, weight: 5, emoji: '🔴' },
  { id: 'blue',    label: '青',   color: '#2050e8', colorLight: '#80a0ff', pts: 10, weight: 5, emoji: '🔵' },
  { id: 'yellow',  label: '黄',   color: '#e8c000', colorLight: '#ffe860', pts: 20, weight: 3, emoji: '🟡' },
  { id: 'green',   label: '緑',   color: '#20a040', colorLight: '#60e080', pts: 20, weight: 3, emoji: '🟢' },
  { id: 'purple',  label: '紫',   color: '#8020c8', colorLight: '#c060ff', pts: 30, weight: 2, emoji: '🟣' },
  { id: 'rainbow', label: '虹',   color: '#e84050', colorLight: '#ffa0b0', pts: 50, weight: 1, emoji: '🌈' },
];


/* ===== 12/1 作り直し（オーナー：「ヨーヨーも釣れたかどうかわからん」「クオリティーが低い」）
   - 釣れたら：ヨーヨーが水から持ち上がり、ゴムでびよんびよん弾んでから、下のひもに並ぶ。
     真ん中に大きく「つれた！」、音、数字がはねる。失敗は「スルッ！」と音
   - ねらえる輪：こよりの先が届く輪は金色に光る（どこをねらえばいいか分かる）
   - ヨーヨーは水に半分しずみ、模様・つや・水面の輪・影。ぶつかり合って重ならない
   - 時間で動かす・指は1回だけ（前はタッチで2回釣っていた）・こまかく描く ===== */
const K = window.YataiKit;
const Y = () => window.yatai || { sfx() {}, banner() {}, shake() {}, confetti() {} };
const PAL = { wall: '#e8577a', wallLight: '#ff8fae', wallDark: '#a52a4c', inner: '#3f9fdc', innerDark: '#1f6aa8', water: '#2b8fd6', waterLight: '#5cc3f2', waterDeep: '#155d9c', rim: '#fff6f8', rimDark: '#f3c9d6', caustic: 0.8 };

let view = null, T = null;
let raf = 0, lastT = 0, clock = 0;
let yoyos = [], caughtYoyos = [], lifting = [], rack = [];
let ripples = K.ripples(), drops = K.drops(), floaters = K.floaters();
let hook = { x: 0, y: 0, dipT: -1 };
let hookHp = 100, gameState = 'idle', timeLeft = 60, timerInterval = null, currentHook = null, speechTimer = null;
let rackY = 0;

/* ===== ホック選び ===== */
function renderHooks() {
  const grid = document.getElementById('hookGrid');
  grid.innerHTML = HOOKS.map(h => `
    <div class="hook-card" data-id="${h.id}" role="button" tabindex="0">
      ${h.tag ? `<span class="hc-tag">${h.tag}</span>` : ''}
      <div class="hc-icon">${h.icon}</div>
      <div class="hc-name">${h.name}</div>
      <div class="hc-desc">${h.desc}</div>
    </div>
  `).join('');
  grid.querySelectorAll('.hook-card').forEach(card => {
    const go = () => { const h = HOOKS.find(x => x.id === card.dataset.id); if (h) startGame(h); };
    card.addEventListener('click', go);
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
}

/* ===== ゲーム開始 ===== */
function startGame(h) {
  currentHook = h;
  yoyos = []; caughtYoyos = []; lifting = []; rack = [];
  ripples = K.ripples(); drops = K.drops(); floaters = K.floaters();
  hookHp = h.hookMaxHp; timeLeft = h.timeLimit; gameState = 'ready';
  hook = { x: 0, y: 0, dipT: -1 };
  document.getElementById('gameOverlay').classList.add('show');
  document.getElementById('gameCard').style.display = '';
  document.getElementById('resultScreen').classList.remove('show');
  document.getElementById('gameActions').style.display = 'none';
  document.getElementById('gameTitle').textContent = `${h.icon} ${h.name}`;
  setMsg('金色に光る「輪」をねらって釣ろう！');
  const tv = document.getElementById('timerVal'); tv.textContent = timeLeft; tv.classList.remove('is-hurry');
  document.getElementById('caughtVal').textContent = '0個';
  updateHookBar();
  const canvas = document.getElementById('gameCanvas');
  view = K.canvas(canvas, layout);
  spawnYoyos(h.rainbowBonus ? 12 : 10, h.yoyoSpeed, h.rainbowBonus);
  K.input(canvas, view, { move(p) { hook.x = p.x; hook.y = p.y; }, down(p) { tryHookAt(p.x, p.y); } });
  hook.x = view.W / 2; hook.y = T.wcy;
  clearInterval(timerInterval);
  setSpeechPlaying();
  cancelAnimationFrame(raf); lastT = performance.now(); raf = requestAnimationFrame(loop);
  K.countdown(() => { if (gameState !== 'ready') return; gameState = 'playing'; timerInterval = setInterval(tickTimer, 1000); });
}
function tickTimer() {
  if (gameState !== 'playing') { clearInterval(timerInterval); return; }
  timeLeft--;
  const tv = document.getElementById('timerVal'); tv.textContent = timeLeft;
  if (timeLeft <= 10) { tv.classList.add('is-hurry'); Y().sfx('tick'); }
  if (timeLeft <= 0) { Y().sfx('whistle'); Y().banner('そこまで！', { kind: 'end' }); gameState = 'over'; clearInterval(timerInterval); setTimeout(() => endGame('time'), 900); }
}
function layout(st) {
  T = K.tub(st.W, st.H, { squash: 0.68, room: 0.72 });
  rackY = Math.min(st.H - 30, T.cy + T.ry + T.wall + (st.H - (T.cy + T.ry + T.wall)) * 0.35);
}

/* ===== ヨーヨー ===== */
const BALL = 0.15;     // 桶の中の半径（u,v）
function spawnYoyos(count, speedMul, rainbowBonus) {
  for (let i = 0; i < count; i++) {
    const type = rainbowBonus && i === 0 ? YOYO_TYPES.find(t => t.id === 'rainbow') : weightedRandom(YOYO_TYPES);
    let u, v, tries = 0;
    do { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.68; u = Math.cos(a) * r; v = Math.sin(a) * r; tries++; }
    while (tries < 40 && yoyos.some(o => Math.hypot(o.u - u, o.v - v) < BALL * 2.1));
    const a = Math.random() * Math.PI * 2, sp = K.rand(0.03, 0.05) * speedMul;
    yoyos.push({ id: i + 1, type, u, v, vu: Math.cos(a) * sp, vv: Math.sin(a) * sp, bob: Math.random() * 6, ringA: Math.random() * Math.PI * 2, spin: K.rand(-0.25, 0.25),
      stripe: Math.random() * 6, caught: false, wob: 0 });
  }
}
function ringPos(o) {
  const p = K.fromTub(T, o.u, o.v), r = T.rx * 0.13 * p.k, len = r * 1.55;
  return { x: p.x + Math.cos(o.ringA) * len, y: p.y + Math.sin(o.ringA) * len * 0.72 + Math.sin(o.bob) * 1.5, r: r * 0.36, bx: p.x, by: p.y, br: r, k: p.k };
}
function reach() { return (currentHook && currentHook.bigHook ? 0.075 : 0.052) * T.rx; }
function updateYoyos(dt) {
  yoyos.forEach(o => {
    if (o.caught) return;
    o.bob += dt * 2.2; o.ringA += o.spin * dt; o.wob = Math.max(0, o.wob - dt * 2);
    o.u += o.vu * dt; o.v += o.vv * dt;
    const r = Math.hypot(o.u, o.v);
    if (r > 0.74) { const nu = o.u / r, nv = o.v / r, dot = o.vu * nu + o.vv * nv; if (dot > 0) { o.vu -= 2 * dot * nu; o.vv -= 2 * dot * nv; } o.u = nu * 0.74; o.v = nv * 0.74; }
  });
  /* ぶつかり合い（ゆっくり押し合う） */
  for (let i = 0; i < yoyos.length; i++) for (let j = i + 1; j < yoyos.length; j++) {
    const a = yoyos[i], b = yoyos[j]; if (a.caught || b.caught) continue;
    const du = a.u - b.u, dv = a.v - b.v, d = Math.hypot(du, dv), min = BALL * 2;
    if (d > 0 && d < min) {
      const nu = du / d, nv = dv / d, push = (min - d) * 0.5;
      a.u += nu * push; a.v += nv * push; b.u -= nu * push; b.v -= nv * push;
      const rel = (a.vu - b.vu) * nu + (a.vv - b.vv) * nv;
      if (rel < 0) { a.vu -= rel * nu; a.vv -= rel * nv; b.vu += rel * nu; b.vv += rel * nv; a.wob = b.wob = 0.6; }
    }
  }
}

/* ヨーヨーの玉（半分水にしずむ。模様・つや） */
function drawBall(g, o, x, y, r, inWater) {
  const t = o.type;
  if (inWater) { g.fillStyle = 'rgba(0,20,50,0.28)'; g.beginPath(); g.ellipse(x + r * 0.15, y + r * 0.55, r * 1.05, r * 0.42, 0, 0, Math.PI * 2); g.fill(); }
  const sq = 1 + Math.sin(clock * 14) * o.wob * 0.06;
  g.save(); g.translate(x, y); g.scale(sq, 1 / sq);
  const grd = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.18, t.colorLight); grd.addColorStop(0.65, t.color); grd.addColorStop(1, K.shade(t.color, 0.45));
  g.fillStyle = grd; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  /* 模様（くねくね線） */
  g.save(); g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip();
  if (t.id === 'rainbow') {
    ['#ff4b4b', '#ff9b2b', '#ffe23b', '#45d06a', '#3f8cff', '#a65cf0'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = r * 0.16; g.beginPath(); for (let k = -1; k <= 1.01; k += 0.1) { const xx = k * r, yy = -r * 0.7 + i * r * 0.28 + Math.sin(k * 4 + o.stripe) * r * 0.08; if (k === -1) g.moveTo(xx, yy); else g.lineTo(xx, yy); } g.stroke(); });
  } else {
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = r * 0.09;
    for (let s = 0; s < 3; s++) { g.beginPath(); for (let k = -1; k <= 1.01; k += 0.08) { const xx = k * r, yy = (s - 1) * r * 0.42 + Math.sin(k * 6 + o.stripe + s) * r * 0.12; if (k === -1) g.moveTo(xx, yy); else g.lineTo(xx, yy); } g.stroke(); }
    g.strokeStyle = K.shade(t.color, 0.55); g.lineWidth = r * 0.05;
    g.beginPath(); for (let k = -1; k <= 1.01; k += 0.08) { const xx = k * r, yy = r * 0.15 + Math.sin(k * 7 + o.stripe) * r * 0.1; if (k === -1) g.moveTo(xx, yy); else g.lineTo(xx, yy); } g.stroke();
  }
  /* 水にしずんだ下の部分 */
  if (inWater) { g.fillStyle = 'rgba(30,120,200,0.45)'; g.beginPath(); g.ellipse(0, r * 0.55, r * 1.2, r * 0.6, 0, 0, Math.PI * 2); g.fill(); }
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(-r * 0.36, -r * 0.42, r * 0.26, r * 0.14, -0.6, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
  if (inWater) { g.strokeStyle = 'rgba(220,245,255,0.75)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, r * 0.18, r * 1.02, r * 0.3, 0, 0.15, Math.PI - 0.15); g.stroke(); }
  /* ゴムの結び目 */
  g.fillStyle = '#f7f2e8'; g.beginPath(); g.arc(0, -r * 0.96, r * 0.1, 0, Math.PI * 2); g.fill();
  g.restore();
}
/* ゴムと輪。ねらえる輪は金色に光る */
function drawBand(g, o, rp, hot) {
  g.strokeStyle = 'rgba(250,246,236,0.95)'; g.lineWidth = Math.max(1.4, rp.br * 0.07);
  g.beginPath(); g.moveTo(rp.bx, rp.by - rp.br * 0.9);
  g.quadraticCurveTo((rp.bx + rp.x) / 2, Math.min(rp.by - rp.br * 0.9, rp.y) - rp.br * 0.35, rp.x, rp.y - rp.r * 0.6); g.stroke();
  if (hot) {
    const pulse = 0.6 + Math.sin(clock * 10) * 0.25, gl = g.createRadialGradient(rp.x, rp.y, 1, rp.x, rp.y, rp.r * 3.2);
    gl.addColorStop(0, `rgba(255,220,90,${0.75 * pulse})`); gl.addColorStop(1, 'rgba(255,200,60,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(rp.x, rp.y, rp.r * 3.2, 0, Math.PI * 2); g.fill();
  }
  g.lineWidth = Math.max(2, rp.br * 0.1); g.strokeStyle = hot ? '#ffd84a' : 'rgba(255,252,244,0.98)';
  g.beginPath(); g.ellipse(rp.x, rp.y, rp.r, rp.r * 0.62, 0, 0, Math.PI * 2); g.stroke();
}

/* ===== メインループ ===== */
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; clock += dt;
  const g = view.g, W = view.W, H = view.H;
  if (gameState !== 'done' && gameState !== 'idle') updateYoyos(dt);
  g.clearRect(0, 0, W, H);
  K.drawTable(g, W, H, clock);
  drawRack(g, dt);
  const target = gameState === 'playing' ? hotRing() : null;
  K.drawTub(g, T, clock, PAL, null, g2 => {
    ripples.draw(g2, T, dt);
    const list = yoyos.filter(o => !o.caught).map(o => ({ o, rp: ringPos(o) })).sort((a, b) => a.rp.by - b.rp.by);
    list.forEach(({ o, rp }) => { drawBall(g2, o, rp.bx, rp.by + Math.sin(o.bob) * 1.5, rp.br, true); });
    list.forEach(({ o, rp }) => drawBand(g2, o, rp, target === o));
  });
  drawLifting(g, dt);
  drops.draw(g, dt);
  drawHook(g, dt, target);
  floaters.draw(g, dt);
}
function hotRing() {
  let best = null, bd = Infinity; const R = reach();
  yoyos.forEach(o => { if (o.caught) return; const rp = ringPos(o), d = Math.hypot(rp.x - hook.x, rp.y - hook.y); if (d < rp.r + R && d < bd) { bd = d; best = o; } });
  return best;
}

/* こより（上から垂れる紙のひも）と金属のホック */
function drawHook(g, dt, target) {
  if (gameState !== 'playing' && gameState !== 'ready' && hook.dipT < 0) return;
  let dip = 0;
  if (hook.dipT >= 0) { hook.dipT += dt; dip = Math.sin(Math.min(1, hook.dipT / 0.38) * Math.PI); if (hook.dipT > 0.38) hook.dipT = -1; }
  const x = hook.x, y = hook.y + dip * 6, R = reach(), hp = Math.max(0, hookHp) / 100;
  g.fillStyle = 'rgba(0,10,30,0.25)'; g.beginPath(); g.ellipse(x + 8, y + 10, R * 0.9, R * 0.5, 0, 0, Math.PI * 2); g.fill();
  /* こより（ぬれると色が濃くなり、切れそうになると細く） */
  g.strokeStyle = hp > 0.5 ? '#f3ead6' : hp > 0.25 ? '#d8c8a8' : '#b89a78'; g.lineWidth = 2 + hp * 1.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x + 40, -10); g.quadraticCurveTo(x + 24, y * 0.5, x, y - R * 0.9); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 39, -10); g.quadraticCurveTo(x + 23, y * 0.5, x - 1, y - R * 0.9); g.stroke();
  /* ホック（J字） */
  g.strokeStyle = target ? '#ffd84a' : '#d9dde2'; g.lineWidth = Math.max(2.5, R * 0.13);
  g.beginPath(); g.moveTo(x, y - R * 0.9); g.lineTo(x, y + R * 0.15); g.arc(x - R * 0.32, y + R * 0.15, R * 0.32, 0, Math.PI * 0.95); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 1, y - R * 0.85); g.lineTo(x - 1, y + R * 0.1); g.stroke();
  /* とどく範囲 */
  g.strokeStyle = target ? 'rgba(255,216,74,0.9)' : 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.setLineDash([4, 4]);
  g.beginPath(); g.ellipse(x, y, R, R * 0.7, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
}

/* 釣れたヨーヨー：持ち上がって弾む → 下のひもへ */
function drawLifting(g, dt) {
  lifting = lifting.filter(L => {
    L.t += dt;
    const o = L.o, phase1 = 0.95;
    let x, y, r;
    if (L.t < phase1) {
      const k = L.t / phase1, up = 1 - Math.pow(1 - Math.min(1, k * 1.6), 3);
      const spring = Math.sin(L.t * 16) * Math.exp(-L.t * 4) * 22;
      x = L.x0 + Math.sin(L.t * 9) * 3; y = L.y0 - up * L.lift + spring; r = L.r * (1 + up * 0.45);
      if (Math.random() < 0.5 && L.t < 0.6) drops.burst(x, y + r * 0.9, 1, null, 40);
      /* ゴムとホック（ゴムがのびちぢみ） */
      g.strokeStyle = 'rgba(250,246,236,0.95)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - r); g.lineTo(L.hx, y - r - 26 - spring * 0.4); g.stroke();
      g.strokeStyle = '#ffd84a'; g.lineWidth = 3; g.beginPath(); g.ellipse(L.hx, y - r - 26 - spring * 0.4, 6, 4, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(L.x0, L.y0 + L.r * 0.5, L.r * (1 - up * 0.4), L.r * 0.35 * (1 - up * 0.4), 0, 0, Math.PI * 2); g.fill();
    } else {
      const k = Math.min(1, (L.t - phase1) / 0.5), e = k * k * (3 - 2 * k);
      const sx = L.x0, sy = L.y0 - L.lift, tx = L.slotX, ty = rackY + L.r * 0.9;
      x = sx + (tx - sx) * e; y = sy + (ty - sy) * e - Math.sin(k * Math.PI) * 40; r = L.r * (1.45 - e * 0.85);
      if (k >= 1) { rack.push({ o, x: tx, sw: 1 }); Y().sfx('plip'); return false; }
    }
    drawBall(g, o, x, y, r, false);
    return true;
  });
}
/* 下のひも：釣れたヨーヨーがぶら下がる */
function drawRack(g, dt) {
  if (!T) return;
  const W = view.W, n = Math.max(1, rack.length);
  g.strokeStyle = 'rgba(255,230,190,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(16, rackY); g.quadraticCurveTo(W / 2, rackY + 10, W - 16, rackY); g.stroke();
  rack.forEach(it => {
    it.sw = Math.max(0, it.sw - dt * 0.8);
    const ang = Math.sin(clock * 4 + it.x) * 0.25 * it.sw, r = T.rx * 0.075;
    g.save(); g.translate(it.x, rackY + 4); g.rotate(ang);
    g.strokeStyle = 'rgba(250,246,236,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, r * 0.9); g.stroke();
    drawBall(g, it.o, 0, r * 1.9, r, false); g.restore();
  });
}
function nextSlot() { const W = view.W, step = Math.min(34, (W - 60) / Math.max(6, caughtYoyos.length + 1)); return 30 + (caughtYoyos.length - 1) * step; }

/* ===== HPバー ===== */
function updateHookBar() {
  const bar = document.getElementById('hookBar');
  if (!bar) return;
  const hp = Math.max(0, hookHp);
  bar.style.width = hp + '%';
  bar.style.background = hp > 50 ? 'linear-gradient(90deg,#f5c600,#fff380)' : hp > 25 ? 'linear-gradient(90deg,#f07020,#ffb040)' : 'linear-gradient(90deg,#e83030,#ff6060)';
}

/* ===== 釣る ===== */
function tryHookAt(x, y) {
  if (gameState !== 'playing' || hookHp <= 0 || hook.dipT >= 0) return;
  hook.x = x; hook.y = y; hook.dipT = 0;
  const target = hotRing();
  ripples.add(x, y, 30); Y().sfx('plip');
  hookHp = Math.max(0, hookHp - currentHook.hookDrain);
  updateHookBar();
  if (target) {
    const rp = ringPos(target), d = Math.hypot(rp.x - x, rp.y - y), max = rp.r + reach();
    const chance = 0.5 + (1 - d / max) * 0.38 - (1 - hookHp / 100) * 0.12;
    if (Math.random() < chance) catchYoyo(target, rp);
    else {
      target.wob = 1; target.vu += (Math.random() - 0.5) * 0.08; target.vv += (Math.random() - 0.5) * 0.08;
      drops.burst(rp.x, rp.y, 6, null, 90); floaters.add(rp.x, rp.y - 16, 'スルッ！', '#bfe6ff'); Y().sfx('miss');
      setMsg('おしい！輪からはずれた…');
    }
  } else { Y().sfx('miss'); setMsg('空振り…金色に光る輪をねらって！'); }
  if (hookHp <= 0) {
    Y().sfx('snap'); Y().banner('こよりが切れた！', { kind: 'end' }); Y().shake(document.querySelector('.basin-wrap'), 7);
    setMsg('💥 こよりが切れた！'); setSpeechBroken();
    gameState = 'broken'; clearInterval(timerInterval);
    setTimeout(() => endGame('broken'), 1600);
  }
}
function catchYoyo(o, rp) {
  o.caught = true; caughtYoyos.push(o.type);
  const big = o.type.pts >= 30;
  lifting.push({ o, t: 0, x0: rp.bx, y0: rp.by, r: rp.br, lift: T.ry * 0.55, hx: rp.x, slotX: nextSlot() });
  ripples.add(rp.bx, rp.by, 60); ripples.add(rp.bx, rp.by, 36); drops.burst(rp.bx, rp.by, 18, null, 170);
  floaters.add(rp.bx, rp.by - rp.br * 2, '+' + o.type.pts);
  Y().sfx(big ? 'big' : 'yoyo');
  Y().banner(big ? 'やった！' : 'つれた！', { sub: `${o.type.label}ヨーヨー +${o.type.pts}`, kind: big ? 'big' : 'catch', color: o.type.colorLight });
  if (big) Y().shake(document.querySelector('.basin-wrap'), 6);
  document.getElementById('caughtVal').textContent = caughtYoyos.length + '個';
  bump('caughtVal');
  setMsg(`✨ ${o.type.label}ヨーヨーがつれた！ +${o.type.pts}点`);
  setSpeechCatch(o.type);
  setTimeout(() => { yoyos = yoyos.filter(y => y !== o); }, 30);
}
function bump(id) { const el = document.getElementById(id); if (el && el.animate) el.animate([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.34,1.56,.64,1)' }); }

/* ===== ゲーム終了 ===== */
function endGame(reason) {
  gameState = 'done';
  clearInterval(timerInterval);
  cancelAnimationFrame(raf);
  const totalScore = caughtYoyos.reduce((s, t) => s + t.pts, 0);
  document.getElementById('gameCard').style.display = 'none';
  document.getElementById('resultScreen').classList.add('show');
  document.getElementById('resultTitle').textContent = reason === 'time'
    ? (caughtYoyos.length >= 5 ? '🎉 すごい！' : caughtYoyos.length >= 2 ? '😄 上手！' : '⏰ 時間切れ！')
    : '💥 こよりが切れちゃった！';
  document.getElementById('resultSub').textContent = caughtYoyos.length > 0 ? `釣れたヨーヨー ${caughtYoyos.length}個` : '今回は0個… また挑戦してみてね！';
  const list = document.getElementById('resultYoyoList');
  if (caughtYoyos.length > 0) {
    const counts = {};
    caughtYoyos.forEach(t => { counts[t.id] = counts[t.id] || { type: t, n: 0 }; counts[t.id].n++; });
    list.innerHTML = Object.values(counts).map(c => `<div class="result-fish-item" title="${c.type.label}×${c.n}"><i class="rf-dot" style="background:${c.type.color}"></i><span>${c.type.label}</span><b>×${c.n}</b></div>`).join('');
  } else list.innerHTML = '<span style="font-size:32px">😢</span>';
  document.getElementById('resultScore').textContent = totalScore + '点';
  if (caughtYoyos.length >= 2) { Y().sfx('fanfare'); Y().confetti(caughtYoyos.length >= 5 ? 140 : 80); } else if (caughtYoyos.length === 1) Y().sfx('fanfare'); else Y().sfx('sad');
  setSpeechResult(caughtYoyos.length);
}

/* ===== 吹き出し制御 ===== */
function setMsg(txt) { const el = document.getElementById('gameMsg'); if (el) el.textContent = txt; }
function setSpeech(txt) {
  const el = document.getElementById('speech');
  if (el) { el.textContent = txt; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = 'popIn .5s cubic-bezier(.34,1.56,.64,1) both, wiggle 4s ease-in-out 1s infinite'; }
}
function setSpeechPlaying() {
  const phrases = ['がんばれ〜！', '輪っかをねらってね！', 'そーっと引き上げて！', 'もう一個！'];
  setSpeech(phrases[0]); clearInterval(speechTimer); let i = 1;
  speechTimer = setInterval(() => { if (gameState !== 'playing' && gameState !== 'ready') { clearInterval(speechTimer); return; } setSpeech(phrases[i % phrases.length]); i++; }, 4500);
}
function setSpeechCatch(type) {
  const msgs = { red: 'やったー！赤ヨーヨー！🎉', blue: '青ヨーヨー、きれいだね！', yellow: '黄色ゲット！✨', green: 'みどり！いいね！', purple: '紫は珍しいよ！', rainbow: '！！虹ヨーヨー！！すごい！！' };
  setSpeech(msgs[type.id] || 'よし！つれた！');
}
function setSpeechBroken() { setSpeech('あらら〜切れちゃった💦'); }
function setSpeechResult(n) {
  if (n >= 5) setSpeech('すごい腕前だ！🏆'); else if (n >= 2) setSpeech('なかなかやるね！😄'); else if (n === 1) setSpeech('1個ゲット！えらい！'); else setSpeech('また来てね〜！😊');
}

/* ===== ユーティリティ ===== */
function weightedRandom(arr) {
  const total = arr.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const x of arr) { r -= x.weight; if (r <= 0) return x; }
  return arr[arr.length - 1];
}

/* ===== ボタン ===== */
function bindButtons() {
  function resetOverlay() {
    document.getElementById('gameOverlay').classList.remove('show');
    clearInterval(timerInterval); cancelAnimationFrame(raf); gameState = 'idle';
  }
  document.getElementById('btnAgain').addEventListener('click', () => { if (currentHook) startGame(currentHook); });
  document.getElementById('btnDone').addEventListener('click', () => { resetOverlay(); setSpeech('ヨーヨー釣り、やってみる？🎈'); });
  document.getElementById('btnResultAgain').addEventListener('click', () => { if (currentHook) startGame(currentHook); });
  document.getElementById('btnResultClose').addEventListener('click', () => { resetOverlay(); setSpeech('またね〜！🎈'); });
}

/* ===== 起動 ===== */
document.addEventListener('DOMContentLoaded', () => {
  renderHooks();
  bindButtons();
  const idlePhrases = ['ヨーヨー釣り、やってみる？🎈', 'ホックを選んでね！😊', '何個釣れるかな？', '輪っかを狙うのがコツだよ！'];
  let idleIdx = 0;
  setInterval(() => { if (gameState !== 'idle') return; idleIdx = (idleIdx + 1) % idlePhrases.length; setSpeech(idlePhrases[idleIdx]); }, 4500);
});
window.__yoyo = { get yoyos() { return yoyos; }, get state() { return gameState; }, ringOf: o => ringPos(o), hook: (x, y) => tryHookAt(x, y), get caught() { return caughtYoyos.length; } };
