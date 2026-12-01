// ==========================================
// 金魚すくい — ゲームロジック（12/1 City 夜祭り版に作り直し：yatai-kit.js・city-yatai.js）
// ==========================================

// ===== チケット定義 =====
const TICKETS = [
  {
    id: 'normal',
    name: 'ふつうのポイ',
    icon: '🎣',
    desc: 'やぶれやすいけど挑戦！',
    tag: null,
    poiMaxHp: 100,
    poiDrain: 28,      // 1回のすくいで減るHP
    fishSpeed: 1.0,
    timeLimit: 60,
  },
  {
    id: 'strong',
    name: 'つよいポイ',
    icon: '🏆',
    desc: 'やぶれにくい！',
    tag: 'おすすめ',
    poiMaxHp: 100,
    poiDrain: 16,
    fishSpeed: 1.2,
    timeLimit: 60,
  },
  {
    id: 'speed',
    name: 'はやい金魚',
    icon: '⚡',
    desc: 'すばしっこい金魚が泳ぐ',
    tag: '難しい',
    poiMaxHp: 100,
    poiDrain: 22,
    fishSpeed: 2.0,
    timeLimit: 60,
  },
  {
    id: 'bonanza',
    name: '金魚いっぱい',
    icon: '🌊',
    desc: 'たくさん泳いでいるよ！',
    tag: 'NEW',
    poiMaxHp: 100,
    poiDrain: 32,
    fishSpeed: 1.1,
    timeLimit: 60,
    extraFish: true,
  },
];

// ===== 金魚の種類 =====
const FISH_TYPES = [
  { id: 'aka',    label: '赤金魚',   color: '#e82020', colorLight: '#ff8080', pts: 10, size: 1.0, weight: 5 },
  { id: 'shiro',  label: '白金魚',   color: '#d8c8b0', colorLight: '#fff0d8', pts: 20, size: 0.9, weight: 3 },
  { id: 'demekin',label: '出目金',   color: '#181818', colorLight: '#606060', pts: 30, size: 1.1, weight: 2 },
  { id: 'ryukin', label: '琉金',     color: '#e88020', colorLight: '#ffcc60', pts: 50, size: 1.2, weight: 1 },
];

/* ===== 12/1 作り直し（オーナー：「早い金魚が早いのは良いけど、それ以外も同じ速さになってる」「クオリティーが低い」）
   - 速さ：前は、ふちに当たる・ポイから逃げるたびに速くなり、遅くならなかった（どのポイでも最高速にそろう）。
     いまは金魚ごとの「ふだんの速さ」（ポイの種類で決まる）へ毎フレームもどる。逃げるときだけ一時的に速い
   - 向き：前は尾びれのほうへ泳いでいた。頭の向きに泳ぐ
   - 時間で動かす（画面の書きかえの速さ 60/120/144 で速さが変わらない）
   - タッチで2回すくっていた（touchstart と click）→ 1回
   - 見た目：斜め上から見た桶・底の光のゆらぎ・提灯の映りこみ・金魚の影、こまかく描く
   - すくう：ポイが水に入る → 金魚がポイの上で跳ねる → 金魚袋へ飛んでいく。袋の中で泳ぐ ===== */
const K = window.YataiKit;
const Y = () => window.yatai || { sfx() {}, banner() {}, shake() {}, confetti() {} };

let view = null, T = null;
let raf = 0, lastT = 0, clock = 0;
let fish = [], caughtFish = [], flying = [], bagFish = [];
let ripples = K.ripples(), drops = K.drops(), floaters = K.floaters();
let poi = { x: 0, y: 0, dip: 0, dipT: -1, held: null, heldT: 0, shown: false };
let poiHp = 100, gameState = 'idle', timeLeft = 60, timerInterval = null, currentTicket = null, speechTimer = null;
let bag = { x: 0, y: 0, w: 0, h: 0, wob: 0 };

/* ===== チケット描画 ===== */
function renderTickets() {
  const grid = document.getElementById('ticketGrid');
  grid.innerHTML = TICKETS.map(t => `
    <div class="ticket-card" data-id="${t.id}" role="button" tabindex="0">
      ${t.tag ? `<span class="tc-tag">${t.tag}</span>` : ''}
      <div class="tc-icon">${t.icon}</div>
      <div class="tc-name">${t.name}</div>
      <div class="tc-desc">${t.desc}</div>
    </div>
  `).join('');
  grid.querySelectorAll('.ticket-card').forEach(card => {
    const go = () => { const t = TICKETS.find(x => x.id === card.dataset.id); if (t) startGame(t); };
    card.addEventListener('click', go);
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
}

/* ===== ゲーム開始 ===== */
function startGame(ticket) {
  currentTicket = ticket;
  fish = []; caughtFish = []; flying = []; bagFish = [];
  ripples = K.ripples(); drops = K.drops(); floaters = K.floaters();
  poiHp = ticket.poiMaxHp; timeLeft = ticket.timeLimit; gameState = 'ready';
  poi = { x: 0, y: 0, dip: 0, dipT: -1, held: null, heldT: 0, shown: false };

  const overlay = document.getElementById('gameOverlay');
  overlay.classList.add('show');
  document.getElementById('gameCard').style.display = '';
  document.getElementById('resultScreen').classList.remove('show');
  document.getElementById('gameActions').style.display = 'none';
  document.getElementById('gameTitle').textContent = `${ticket.icon} ${ticket.name}`;
  setMsg(matchMedia('(pointer: coarse)').matches ? '金魚をタップしてすくおう！' : '金魚をクリックしてすくおう！');
  const tv = document.getElementById('timerVal'); tv.textContent = timeLeft; tv.classList.remove('is-hurry');
  document.getElementById('caughtVal').textContent = '0匹';
  updatePoiBar();

  const canvas = document.getElementById('gameCanvas');
  view = K.canvas(canvas, layout);
  spawnFish(ticket.extraFish ? 14 : 10, ticket.fishSpeed);
  K.input(canvas, view, {
    move(p) { poi.x = p.x; poi.y = p.y; poi.shown = true; },
    down(p) { tryScoopAt(p.x, p.y); }
  });
  poi.x = view.W / 2; poi.y = T.wcy;

  clearInterval(timerInterval);
  setSpeechPlaying();
  cancelAnimationFrame(raf); lastT = performance.now(); raf = requestAnimationFrame(loop);
  K.countdown(() => {
    if (gameState !== 'ready') return;
    gameState = 'playing';
    timerInterval = setInterval(tickTimer, 1000);
  });
}
function tickTimer() {
  if (gameState !== 'playing') { clearInterval(timerInterval); return; }
  timeLeft--;
  const tv = document.getElementById('timerVal'); tv.textContent = timeLeft;
  if (timeLeft <= 10) { tv.classList.add('is-hurry'); Y().sfx('tick'); }
  if (timeLeft <= 0) { Y().sfx('whistle'); Y().banner('そこまで！', { kind: 'end' }); gameState = 'over'; clearInterval(timerInterval); setTimeout(() => endGame('time'), 900); }
}

/* 画面の大きさが決まったら、桶と金魚袋の場所を決める */
function layout(st) {
  T = K.tub(st.W, st.H, { squash: 0.7, room: 0.74 });
  const bw = Math.min(st.W * 0.2, 86);
  bag = { x: st.W - bw * 0.62 - 8, y: st.H - bw * 1.15 - 12, w: bw, h: bw * 1.15, wob: bag.wob || 0 };
}

/* ===== 金魚 ===== */
function spawnFish(count, speedMul) {
  for (let i = 0; i < count; i++) {
    const type = weightedRandom(FISH_TYPES);
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.7;
    const base = K.rand(0.15, 0.22) * speedMul;            // ふだんの速さ（桶の半径/秒）
    fish.push({
      id: i + 1, type, u: Math.cos(a) * r, v: Math.sin(a) * r,
      heading: Math.random() * Math.PI * 2, turn: 0, base, speed: base,
      phase: Math.random() * 10, scared: 0, caught: 0, gone: false,
      patch: Math.random() * Math.PI * 2
    });
  }
}
function updateFish(dt) {
  fish.forEach(f => {
    if (f.caught) return;
    /* 曲がる：ゆっくり向きを変え、ふちが近いとまん中へ */
    f.turn += (Math.random() - 0.5) * dt * 4;
    f.turn = Math.max(-1.3, Math.min(1.3, f.turn * (1 - dt * 0.6)));
    const r = Math.hypot(f.u, f.v);
    let want = null, k = 0;
    if (r > 0.66) { want = Math.atan2(-f.v, -f.u); k = Math.min(1, (r - 0.66) * 6); }
    if (f.scared > 0) {
      f.scared -= dt;
      const pu = K.toTub(T, poi.x, poi.y);
      want = Math.atan2(f.v - pu.v, f.u - pu.u); k = 1;
      if (r > 0.7) want = K.lerpAngle(want, Math.atan2(-f.v, -f.u), 0.6);
    }
    f.heading += f.turn * dt;
    if (want != null) f.heading = K.lerpAngle(f.heading, want, Math.min(1, dt * (f.scared > 0 ? 7 : 2.5) * (k || 1)));
    /* 速さ：ふだんの速さへもどる（逃げるときだけ速い） */
    const target = f.base * (f.scared > 0 ? 2.6 : 1) * (1 + Math.sin(clock * 0.9 + f.phase) * 0.22);
    f.speed += (target - f.speed) * Math.min(1, dt * 3);
    f.u += Math.cos(f.heading) * f.speed * dt;
    f.v += Math.sin(f.heading) * f.speed * dt;
    const rr = Math.hypot(f.u, f.v);
    if (rr > 0.84) { f.u *= 0.84 / rr; f.v *= 0.84 / rr; f.heading = K.lerpAngle(f.heading, Math.atan2(-f.v, -f.u), 0.5); }
    f.phase += dt * (6 + f.speed * 30);
  });
  /* 重なりすぎないように、少しだけ離す */
  for (let i = 0; i < fish.length; i++) for (let j = i + 1; j < fish.length; j++) {
    const a = fish[i], b = fish[j]; if (a.caught || b.caught) continue;
    const du = a.u - b.u, dv = a.v - b.v, d = Math.hypot(du, dv);
    if (d > 0 && d < 0.12) { const p = (0.12 - d) * 0.5; a.u += du / d * p; a.v += dv / d * p; b.u -= du / d * p; b.v -= dv / d * p; }
  }
}

/* 金魚を1匹描く（頭が +x）。L は体の長さ */
function drawFishShape(g, f, L, swim, alpha) {
  const t = f.type, tail = Math.sin(f.phase) * 0.42 * swim;
  g.globalAlpha = alpha == null ? 1 : alpha;
  /* 尾びれ（琉金は長くひらひら） */
  const tl = t.id === 'ryukin' ? 0.95 : t.id === 'demekin' ? 0.75 : 0.62;
  g.save(); g.translate(-L * 0.42, 0); g.rotate(tail);
  g.fillStyle = t.id === 'shiro' ? 'rgba(255,246,236,0.75)' : K.shade(t.color, 1.15).replace('rgb', 'rgba').replace(')', ',0.78)');
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(-L * tl * 0.4, s * L * 0.12, -L * tl * 0.9, s * L * 0.42, -L * tl, s * L * 0.3 + Math.sin(f.phase * 1.3) * L * 0.04);
    g.bezierCurveTo(-L * tl * 0.75, s * L * 0.1, -L * tl * 0.5, s * L * 0.02, 0, 0); g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 0.8;
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(-L * tl * 0.9, i * L * 0.09); g.stroke(); }
  g.restore();
  /* 胸びれ（ぱたぱた） */
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (const s of [-1, 1]) { g.save(); g.translate(L * 0.12, s * L * 0.16); g.rotate(s * (0.6 + Math.sin(f.phase * 1.7) * 0.3)); g.beginPath(); g.ellipse(-L * 0.06, s * L * 0.05, L * 0.11, L * 0.05, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
  /* 体（上から見たしずく形。背中が明るい） */
  const bodyW = t.id === 'ryukin' ? 0.3 : 0.22;
  g.beginPath();
  g.moveTo(L * 0.5, 0);
  g.bezierCurveTo(L * 0.45, -L * bodyW, -L * 0.15, -L * bodyW * 1.05, -L * 0.45, -L * 0.04);
  g.lineTo(-L * 0.45, L * 0.04);
  g.bezierCurveTo(-L * 0.15, L * bodyW * 1.05, L * 0.45, L * bodyW, L * 0.5, 0);
  const bg = g.createLinearGradient(0, -L * bodyW, 0, L * bodyW);
  bg.addColorStop(0, K.shade(t.color, 0.78)); bg.addColorStop(0.45, t.colorLight); bg.addColorStop(1, K.shade(t.color, 0.8));
  g.fillStyle = bg; g.fill();
  if (t.id === 'shiro') { g.save(); g.clip(); g.fillStyle = 'rgba(226,60,40,0.85)'; g.beginPath(); g.ellipse(Math.cos(f.patch) * L * 0.12, Math.sin(f.patch) * L * 0.06, L * 0.2, L * 0.12, f.patch, 0, Math.PI * 2); g.fill(); g.restore(); }
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.8; g.stroke();
  /* 背中の光・背びれ */
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = L * 0.035; g.lineCap = 'round';
  g.beginPath(); g.moveTo(L * 0.3, 0); g.quadraticCurveTo(0, Math.sin(f.phase) * L * 0.02, -L * 0.3, 0); g.stroke();
  /* 目（出目金は飛び出す） */
  const ex = L * 0.32, ey = t.id === 'demekin' ? L * 0.2 : L * 0.12, er = t.id === 'demekin' ? L * 0.085 : L * 0.05;
  for (const s of [-1, 1]) {
    g.fillStyle = t.id === 'demekin' ? '#2a2a2a' : '#fff'; g.beginPath(); g.arc(ex, s * ey, er, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0b0b0b'; g.beginPath(); g.arc(ex + er * 0.15, s * ey, er * 0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + er * 0.3, s * ey - er * 0.3, er * 0.25, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}

/* ===== メインループ ===== */
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; clock += dt;
  const g = view.g, W = view.W, H = view.H;
  if (gameState === 'playing' || gameState === 'ready' || gameState === 'over' || gameState === 'broken') updateFish(gameState === 'ready' ? dt * 0.6 : dt);
  g.clearRect(0, 0, W, H);
  K.drawTable(g, W, H, clock);
  K.drawTub(g, T, clock, null, inWater, onSurface);
  drawBag(g, dt);
  drawFlying(g, dt);
  drops.draw(g, dt);
  drawPoi(g, dt);
  floaters.draw(g, dt);
}
/* 水の中：影（底）→ 金魚 */
function inWater(g) {
  const list = fish.filter(f => !f.caught).map(f => ({ f, p: K.fromTub(T, f.u, f.v) })).sort((a, b) => a.p.y - b.p.y);
  list.forEach(({ f, p }) => {
    const L = T.rx * 0.2 * f.type.size * p.k, sx = Math.cos(f.heading) * T.wx, sy = Math.sin(f.heading) * T.wy;
    g.save(); g.translate(p.x + L * 0.12, p.y + L * 0.32); g.rotate(Math.atan2(sy, sx)); g.scale(1, 0.8);
    g.fillStyle = 'rgba(0,15,40,0.32)'; g.beginPath(); g.ellipse(0, 0, L * 0.55, L * 0.2, 0, 0, Math.PI * 2); g.fill(); g.restore();
  });
  list.forEach(({ f, p }) => {
    const L = T.rx * 0.2 * f.type.size * p.k, sx = Math.cos(f.heading) * T.wx, sy = Math.sin(f.heading) * T.wy;
    g.save(); g.translate(p.x, p.y); g.rotate(Math.atan2(sy, sx)); g.scale(1, 0.82 + 0.18 * p.k);
    drawFishShape(g, f, L, 0.5 + Math.min(1, f.speed * 3));
    g.restore();
  });
}
function onSurface(g) { ripples.draw(g, T, Math.min(0.05, 1 / 60)); }

/* ===== ポイ ===== */
function drawPoi(g, dt) {
  if (gameState !== 'playing' && gameState !== 'ready' && poi.dipT < 0 && !poi.held) return;
  const r = T.rx * 0.2;
  if (poi.dipT >= 0) { poi.dipT += dt; poi.dip = Math.sin(Math.min(1, poi.dipT / 0.42) * Math.PI); if (poi.dipT > 0.42) { poi.dipT = -1; poi.dip = 0; } }
  const lift = (1 - poi.dip) * 10, x = poi.x, y = poi.y - lift;
  /* 水に落ちる影 */
  g.fillStyle = 'rgba(0,10,30,' + (0.28 * (1 - poi.dip)) + ')'; g.beginPath(); g.ellipse(poi.x + 6, poi.y + 8, r, r * 0.7, 0, 0, Math.PI * 2); g.fill();
  /* 柄 */
  g.save(); g.lineCap = 'round';
  g.strokeStyle = '#6b3d18'; g.lineWidth = r * 0.22; g.beginPath(); g.moveTo(x + r * 0.62, y + r * 0.5); g.lineTo(x + r * 1.9, y + r * 1.9); g.stroke();
  g.strokeStyle = 'rgba(255,200,140,0.5)'; g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(x + r * 0.66, y + r * 0.45); g.lineTo(x + r * 1.86, y + r * 1.8); g.stroke();
  /* 枠と紙（ぬれるほど透け、やぶれると穴） */
  const hp = Math.max(0, poiHp) / 100;
  g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(250,248,238,' + (0.22 + hp * 0.5 - poi.dip * 0.12) + ')'; g.fill();
  if (hp < 0.75) {
    g.save(); g.clip(); g.strokeStyle = 'rgba(120,90,50,' + ((1 - hp) * 0.6) + ')'; g.lineWidth = 1;
    for (let c = 0; c < Math.floor((1 - hp) * 9); c++) { const a = c * 0.8 + 0.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * (0.5 + (c % 3) * 0.18), y + Math.sin(a) * r * 0.8 * (0.5 + (c % 3) * 0.18)); g.stroke(); }
    g.restore();
  }
  if (hp <= 0) { g.fillStyle = 'rgba(0,30,60,0.75)'; g.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, rr = r * (0.45 + (i % 2) * 0.22); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.86); } g.fill(); }
  g.lineWidth = r * 0.12; g.strokeStyle = hp > 0.5 ? '#e9e2cf' : hp > 0.25 ? '#e8b060' : '#e86050';
  g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI * 2); g.stroke();
  g.lineWidth = r * 0.04; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(x, y - 1, r * 0.98, r * 0.84, 0, Math.PI * 1.1, Math.PI * 1.8); g.stroke();
  /* すくった金魚がポイの上で跳ねる */
  if (poi.held) {
    poi.heldT += dt; const f = poi.held, L = T.rx * 0.2 * f.type.size;
    g.save(); g.translate(x, y - Math.abs(Math.sin(poi.heldT * 18)) * 6); g.rotate(Math.sin(poi.heldT * 20) * 0.5);
    f.phase += dt * 30; drawFishShape(g, f, L, 1.6); g.restore();
    if (poi.heldT > 0.38) { flying.push({ f, x, y, t: 0 }); poi.held = null; }
  }
  g.restore();
}

/* すくった金魚が袋へ飛ぶ */
function drawFlying(g, dt) {
  flying = flying.filter(fl => {
    fl.t += dt / 0.55; const k = Math.min(1, fl.t), ease = 1 - Math.pow(1 - k, 2);
    const tx = bag.x, ty = bag.y + bag.h * 0.25;
    const x = fl.x + (tx - fl.x) * ease, y = fl.y + (ty - fl.y) * ease - Math.sin(k * Math.PI) * 70;
    const L = T.rx * 0.2 * fl.f.type.size * (1 - k * 0.55);
    g.save(); g.translate(x, y); g.rotate(k * 6); fl.f.phase += dt * 25; drawFishShape(g, fl.f, L, 1.5); g.restore();
    if (k >= 1) { bagFish.push({ f: fl.f, a: Math.random() * 6, r: Math.random() }); bag.wob = 1; drops.burst(tx, ty, 8, null, 90); Y().sfx('plip'); return false; }
    return true;
  });
}
/* 金魚袋（すくった金魚が中で泳ぐ） */
function drawBag(g, dt) {
  if (!bag.w) return;
  bag.wob = Math.max(0, bag.wob - dt * 1.6);
  const { x, y, w, h } = bag, sw = Math.sin(clock * 9) * bag.wob * 0.12;
  g.save(); g.translate(x, y + h); g.rotate(sw); g.translate(-x, -(y + h));
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(x, y + h + 3, w * 0.5, w * 0.12, 0, 0, Math.PI * 2); g.fill();
  const path = () => { g.beginPath(); g.moveTo(x - w * 0.12, y); g.bezierCurveTo(x - w * 0.55, y + h * 0.35, x - w * 0.6, y + h, x, y + h); g.bezierCurveTo(x + w * 0.6, y + h, x + w * 0.55, y + h * 0.35, x + w * 0.12, y); g.closePath(); };
  path(); g.fillStyle = 'rgba(200,230,255,0.12)'; g.fill();
  g.save(); path(); g.clip();
  const wg = g.createLinearGradient(0, y + h * 0.3, 0, y + h); wg.addColorStop(0, 'rgba(90,180,240,0.55)'); wg.addColorStop(1, 'rgba(40,120,200,0.75)');
  g.fillStyle = wg; g.fillRect(x - w, y + h * 0.32 + Math.sin(clock * 3) * 2, w * 2, h);
  bagFish.forEach((b, i) => { b.a += dt * (1.4 + b.r); b.f.phase += dt * 8; const bx = x + Math.cos(b.a) * w * 0.22, by = y + h * (0.6 + (i % 3) * 0.1) + Math.sin(b.a * 1.3) * h * 0.05;
    g.save(); g.translate(bx, by); g.rotate(Math.cos(b.a) > 0 ? Math.PI / 2 + 0.3 : Math.PI / 2 - 0.3); g.scale(Math.cos(b.a + Math.PI / 2) > 0 ? 1 : -1, 1); g.rotate(-Math.PI / 2); drawFishShape(g, b.f, w * 0.24 * b.f.type.size, 1); g.restore(); });
  g.restore();
  path(); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.4; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - w * 0.3, y + h * 0.4); g.quadraticCurveTo(x - w * 0.38, y + h * 0.7, x - w * 0.2, y + h * 0.9); g.stroke();
  g.fillStyle = '#e04848'; g.fillRect(x - w * 0.16, y - 4, w * 0.32, 6);
  g.strokeStyle = '#e04848'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 2); g.quadraticCurveTo(x + w * 0.3, y - h * 0.25, x + w * 0.05, y - h * 0.32); g.stroke();
  g.restore();
}

/* ===== ポイバー ===== */
function updatePoiBar() {
  const bar = document.getElementById('poiBar');
  if (!bar) return;
  const hp = Math.max(0, poiHp);
  bar.style.width = hp + '%';
  bar.style.background = hp > 50 ? 'linear-gradient(90deg,#e8a030,#ffe270)' : hp > 25 ? 'linear-gradient(90deg,#e87030,#ffb040)' : 'linear-gradient(90deg,#e83030,#ff6060)';
}

/* ===== すくう ===== */
function tryScoopAt(x, y) {
  if (gameState !== 'playing' || poiHp <= 0 || poi.dipT >= 0 || poi.held) return;
  poi.x = x; poi.y = y; poi.dipT = 0;
  const p = K.toTub(T, x, y);
  if (p.u * p.u + p.v * p.v > 1.05) { setMsg('桶の中をねらってね'); poi.dipT = -1; return; }
  ripples.add(x, y, 44); Y().sfx('splash');
  /* 近くの金魚はびっくりして逃げる */
  fish.forEach(f => { if (!f.caught && Math.hypot(f.u - p.u, f.v - p.v) < 0.5) f.scared = 0.9; });
  poiHp = Math.max(0, poiHp - currentTicket.poiDrain);
  updatePoiBar();
  setTimeout(() => judge(p, x, y), 160);
}
function judge(p, x, y) {
  if (gameState !== 'playing') return;
  const reach = 0.24;
  let closest = null, cd = Infinity;
  fish.forEach(f => { if (f.caught) return; const d = Math.hypot(f.u - p.u, (f.v - p.v) * 0.9); if (d < reach && d < cd) { cd = d; closest = f; } });
  if (closest) {
    const chance = 0.55 + (1 - cd / reach) * 0.35 - (1 - poiHp / 100) * 0.15;
    if (Math.random() < chance) {
      closest.caught = 1; caughtFish.push(closest.type);
      poi.held = closest; poi.heldT = 0;
      drops.burst(x, y, 16, null, 160);
      floaters.add(x, y - 24, '+' + closest.type.pts);
      const big = closest.type.pts >= 30;
      Y().sfx(big ? 'big' : 'catch');
      Y().banner(big ? 'やった！' : 'すくった！', { sub: `${closest.type.label} +${closest.type.pts}`, kind: big ? 'big' : 'catch', color: closest.type.colorLight });
      if (big) Y().shake(document.querySelector('.basin-wrap'), 6);
      document.getElementById('caughtVal').textContent = caughtFish.length + '匹';
      bump('caughtVal');
      setMsg(`✨ ${closest.type.label}をすくった！ +${closest.type.pts}点`);
      setSpeechCatch(closest.type);
      setTimeout(() => { fish = fish.filter(f => f !== closest); }, 50);
    } else {
      drops.burst(x, y, 8, null, 110); Y().sfx('miss'); floaters.add(x, y - 20, 'にげられた！', '#bfe6ff');
      setMsg('あ〜おしい！逃げられた');
    }
  } else { Y().sfx('miss'); setMsg('空振り…金魚の近くをねらって！'); }
  if (poiHp <= 0) {
    Y().sfx('tear'); Y().banner('ポイがやぶれた！', { kind: 'end' }); Y().shake(document.querySelector('.basin-wrap'), 8);
    setMsg('💥 ポイがやぶれた！'); setSpeechBroken();
    gameState = 'broken'; clearInterval(timerInterval);
    setTimeout(() => endGame('broken'), 1400);
  }
}
function bump(id) { const el = document.getElementById(id); if (el && el.animate) el.animate([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.34,1.56,.64,1)' }); }

/* ===== ゲーム終了 ===== */
function endGame(reason) {
  gameState = 'done';
  clearInterval(timerInterval);
  cancelAnimationFrame(raf);
  const totalScore = caughtFish.reduce((s, f) => s + f.pts, 0);
  document.getElementById('gameCard').style.display = 'none';
  document.getElementById('resultScreen').classList.add('show');
  const title = document.getElementById('resultTitle'), sub = document.getElementById('resultSub'), list = document.getElementById('resultFishList'), score = document.getElementById('resultScore');
  if (reason === 'time') title.textContent = caughtFish.length >= 5 ? '🎉 すごい！' : caughtFish.length >= 2 ? '😊 上手！' : '⏰ 時間切れ！';
  else title.textContent = '💥 ポイがやぶれた！';
  sub.textContent = caughtFish.length > 0 ? `すくえた金魚 ${caughtFish.length}匹` : '今回は0匹…また挑戦してみてね！';
  if (caughtFish.length > 0) {
    const counts = {};
    caughtFish.forEach(f => { counts[f.id] = counts[f.id] || { type: f, count: 0 }; counts[f.id].count++; });
    list.innerHTML = Object.values(counts).map(fc =>
      `<div class="result-fish-item" title="${fc.type.label} ×${fc.count}"><i class="rf-dot" style="background:${fc.type.color}"></i><span>${fc.type.label}</span><b>×${fc.count}</b></div>`).join('');
  } else list.innerHTML = '<span style="font-size:32px">😢</span>';
  score.textContent = totalScore + '点';
  if (caughtFish.length >= 2) { Y().sfx('fanfare'); Y().confetti(caughtFish.length >= 5 ? 140 : 80); } else if (caughtFish.length === 1) Y().sfx('fanfare'); else Y().sfx('sad');
  setSpeechResult(caughtFish.length);
}

/* ===== メッセージ ===== */
function setMsg(txt) { const el = document.getElementById('gameMsg'); if (el) el.textContent = txt; }
function setSpeech(txt) {
  const el = document.getElementById('speech');
  if (el) { el.textContent = txt; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = 'popIn .5s cubic-bezier(.34,1.56,.64,1) both, wiggle 4s ease-in-out 1s infinite'; }
}
function setSpeechPlaying() {
  const phrases = ['がんばれ〜！', 'ほらほら！', 'そっと入れるのがコツだよ', 'もう一匹！'];
  setSpeech(phrases[0]); clearInterval(speechTimer); let i = 1;
  speechTimer = setInterval(() => { if (gameState !== 'playing' && gameState !== 'ready') { clearInterval(speechTimer); return; } setSpeech(phrases[i % phrases.length]); i++; }, 4500);
}
function setSpeechCatch(type) {
  const msgs = { aka: 'やったー！赤金魚！🎉', shiro: 'おお！白金魚だ！✨', demekin: 'うわっ出目金！すごい！', ryukin: '！！琉金！！やるね！！' };
  setSpeech(msgs[type.id] || 'よし！すくった！');
}
function setSpeechBroken() { setSpeech('あらら〜やぶれちゃった💦'); }
function setSpeechResult(count) {
  if (count >= 5) setSpeech('すごい腕前だ！🏆'); else if (count >= 2) setSpeech('なかなかやるね！😄'); else if (count === 1) setSpeech('1匹ゲット！えらい！'); else setSpeech('また来てね〜！😊');
}

/* ===== ユーティリティ ===== */
function weightedRandom(arr) {
  const total = arr.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const x of arr) { r -= x.weight; if (r <= 0) return x; }
  return arr[arr.length - 1];
}
function stopPlay(say) {
  document.getElementById('gameOverlay').classList.remove('show');
  clearInterval(timerInterval); cancelAnimationFrame(raf); gameState = 'idle';
  setSpeech(say);
}

/* ===== ボタン ===== */
function bindButtons() {
  document.getElementById('btnAgain').addEventListener('click', () => { if (currentTicket) startGame(currentTicket); });
  document.getElementById('btnDone').addEventListener('click', () => stopPlay('金魚すくい、やってみる？🐟'));
  document.getElementById('btnResultAgain').addEventListener('click', () => { if (currentTicket) startGame(currentTicket); });
  document.getElementById('btnResultClose').addEventListener('click', () => stopPlay('また遊んでね〜🐟'));
}

/* ===== 起動 ===== */
document.addEventListener('DOMContentLoaded', () => {
  renderTickets();
  bindButtons();
  const idlePhrases = ['金魚すくい、やってみる？🐟', 'どれにする？😊', 'ポイを選んでね！', '何匹すくえるかな？'];
  let idleIdx = 0;
  setInterval(() => { if (gameState !== 'idle') return; idleIdx = (idleIdx + 1) % idlePhrases.length; setSpeech(idlePhrases[idleIdx]); }, 4500);
});
/* テスト用：金魚の速さ（ふだんの速さ／いまの速さ）を見る */
window.__kingyo = { get fish() { return fish; }, get flying() { return flying.length; }, get bag() { return bagFish.length; }, get state() { return gameState; }, get tub() { return T; }, scoop: (x, y) => tryScoopAt(x, y) };
