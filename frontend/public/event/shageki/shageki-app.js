/* =============================================================
   射的 — shageki-app.js
   12/1 City 夜祭り版に作り直し（オーナー：「クオリティーが低い」「演出や音楽、立体感や臨場感」）
   - 屋台の中：紅白幕・奥行きのある2段の棚・裸電球。景品（キャラメル・ラムネ・こけし・だるま・くま・ロボット・まねきねこ・ゲーム機）
   - コルク銃：ねらいに向く・撃つと反動とけむり。コルクは奥へ小さくなりながら飛ぶ
   - 当たると景品がゆれ、倒れると後ろへ落ちる。上のほうに当てると倒れやすい（本物の射的と同じ）
   - 音（ポン！・カツン・ゴトッ）・「ゲット！」・紙吹雪は city-yatai.js
============================================================= */

/* ---------- 銃の定義 ---------- */
/* ---------- 銃の定義 ---------- */
const GUN_TYPES = [
  {
    id: 'normal',
    icon: '🔫',
    name: 'ふつうの銃',
    desc: '弾10発・標準精度',
    ammo: 10,
    power: 1,        // 的HP減少量
    speed: 0.72,     // 弾速 (0〜1 比率/frame)
    spread: 0.018,   // ブレ幅（正規化座標）
    tag: null,
  },
  {
    id: 'heavy',
    icon: '💥',
    name: 'つよい銃',
    desc: '弾7発・貫通力高い',
    ammo: 7,
    power: 2,
    speed: 0.80,
    spread: 0.022,
    tag: 'パワー',
  },
  {
    id: 'rapid',
    icon: '⚡',
    name: '連射銃',
    desc: '弾14発・連射可能',
    ammo: 14,
    power: 1,
    speed: 0.88,
    spread: 0.028,
    tag: 'オススメ',
  },
  {
    id: 'sniper',
    icon: '🎯',
    name: 'スナイパー',
    desc: '弾5発・超精密',
    ammo: 5,
    power: 3,
    speed: 0.95,
    spread: 0.004,
    tag: null,
  },
];


/* ---------- 景品（奥の段は小さく見える。強いものほど倒れにくい） ---------- */
const PRIZES = [
  { id: 'caramel', name: 'キャラメル', emoji: '🍬', pts: 10, hp: 1, shelf: 1, w: 0.55, h: 0.7 },
  { id: 'ramune', name: 'ラムネ', emoji: '🧃', pts: 10, hp: 1, shelf: 1, w: 0.36, h: 0.95 },
  { id: 'kokeshi', name: 'こけし', emoji: '🪆', pts: 20, hp: 2, shelf: 1, w: 0.4, h: 1.0 },
  { id: 'daruma', name: 'だるま', emoji: '🔴', pts: 30, hp: 2, shelf: 1, w: 0.62, h: 0.72 },
  { id: 'bear', name: 'くまのぬいぐるみ', emoji: '🧸', pts: 30, hp: 3, shelf: 0, w: 0.7, h: 0.85 },
  { id: 'robot', name: 'ロボット', emoji: '🤖', pts: 40, hp: 3, shelf: 0, w: 0.5, h: 0.95 },
  { id: 'neko', name: 'まねきねこ', emoji: '🐱', pts: 50, hp: 3, shelf: 0, w: 0.62, h: 0.9 },
  { id: 'game', name: 'ゲーム機', emoji: '🎮', pts: 50, hp: 4, shelf: 0, w: 0.78, h: 0.55 },
];
const IDLE_MSGS = ['「狙いを定めて！」', '「上のほうを狙うと倒れやすいよ！」', '「まねきねこは50点！」', '「目標に集中！」', '「腕前を見せてみい！」'];

const K = window.YataiKit;
const Y = () => window.yatai || { sfx() {}, banner() {}, shake() {}, confetti() {} };
let currentGun = null, view = null, raf = 0, lastT = 0, clock = 0;
let prizes = [], corks = [], smoke = [], chips = [], floaters = K.floaters();
let ammoLeft = 0, totalScore = 0, hitCount = 0, got = [], gameRunning = false, ending = false;
let aim = { x: 0, y: 0 }, recoil = 0, flash = 0, idleTimer = null, msgTimer = null, L = null;

const gameOverlay = document.getElementById('gameOverlay');
const gameCard = document.getElementById('gameCard');
const resultScreen = document.getElementById('resultScreen');
const hudScore = document.getElementById('hudScore');
const hudHit = document.getElementById('hudHit');
const ammoPips = document.getElementById('ammoPips');
const gameMsg = document.getElementById('gameMsg');
const playPanel = document.getElementById('playPanel');
const gunGrid = document.getElementById('gunGrid');
const speech = document.getElementById('speech');

document.addEventListener('DOMContentLoaded', () => { buildGunCards(); bindButtons(); startIdleSpeech(); });

function buildGunCards() {
  gunGrid.innerHTML = '';
  GUN_TYPES.forEach(g => {
    const card = document.createElement('div');
    card.className = 'gun-card'; card.setAttribute('role', 'button'); card.tabIndex = 0;
    card.innerHTML = `${g.tag ? `<div class="gc-tag">${g.tag}</div>` : ''}<div class="gc-icon">${g.icon}</div><div class="gc-name">${g.name}</div><div class="gc-desc">${g.desc}</div>`;
    card.addEventListener('click', () => startGame(g));
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startGame(g); } });
    gunGrid.appendChild(card);
  });
}
function bindButtons() {
  document.getElementById('closeBtn').addEventListener('click', closeStall);
  document.getElementById('btnClose2').addEventListener('click', () => { stopGame(); speech.textContent = '「また来てな！」'; });
  document.getElementById('btnRetry').addEventListener('click', () => { if (currentGun) startGame(currentGun); });
}

/* ===== ゲーム開始 ===== */
function startGame(gun) {
  currentGun = gun;
  resultScreen.classList.remove('show'); gameCard.style.display = '';
  gameOverlay.classList.add('show');
  ammoLeft = gun.ammo; totalScore = 0; hitCount = 0; got = []; corks = []; smoke = []; chips = []; floaters = K.floaters();
  recoil = 0; flash = 0; ending = false; gameRunning = false;
  const canvas = document.getElementById('gameCanvas');
  view = K.canvas(canvas, layout);
  buildPrizes(); layout(view);
  aim = { x: view.W / 2, y: view.H * 0.42 };
  K.input(canvas, view, { move(p) { aim.x = p.x; aim.y = p.y; }, down(p) { aim.x = p.x; aim.y = p.y; shoot(); } });
  updateAmmoUI(); updateHUD();
  setMsg(matchMedia('(pointer: coarse)').matches ? '景品をねらってタップ！' : '景品をねらってクリック！', true);
  cancelAnimationFrame(raf); lastT = performance.now(); raf = requestAnimationFrame(loop);
  K.countdown(() => { gameRunning = true; });
}
function buildPrizes() {
  const top = PRIZES.filter(p => p.shelf === 1), bottom = PRIZES.filter(p => p.shelf === 0);
  prizes = [];
  [[top, 1], [bottom, 0]].forEach(([list, shelf]) => list.forEach((p, i) => prizes.push({ ...p, slot: i, n: list.length, life: p.hp, wob: 0, fall: 0, down: false, gone: false })));
}
/* 画面の大きさ → 棚と景品の場所 */
function layout(st) {
  const W = st.W, H = st.H;
  L = { W, H, curtain: H * 0.13, back: H * 0.72, shelves: [{ y: H * 0.64, s: 1.0, x0: W * 0.07, x1: W * 0.93 }, { y: H * 0.38, s: 0.78, x0: W * 0.14, x1: W * 0.86 }], unit: Math.min(W / 4.6, H / 3.6) };
  prizes.forEach(p => {
    const sh = L.shelves[p.shelf], span = sh.x1 - sh.x0;
    p.x = sh.x0 + span * (p.slot + 0.5) / p.n; p.y = sh.y; p.s = sh.s;
    p.pw = p.w * L.unit * sh.s; p.ph = p.h * L.unit * sh.s;
  });
}

/* ===== 撃つ ===== */
function shoot() {
  if (!gameRunning || ending) return;
  if (ammoLeft <= 0) { Y().sfx('empty'); return; }
  ammoLeft--; updateAmmoUI();
  const sp = currentGun.spread * Math.min(view.W, view.H) * 1.6;
  const tx = aim.x + (Math.random() - 0.5) * 2 * sp, ty = aim.y + (Math.random() - 0.5) * 2 * sp;
  const m = muzzle();
  corks.push({ x0: m.x, y0: m.y, tx, ty, t: 0, dur: 0.16 + (1 - currentGun.speed) * 0.25 });
  recoil = 1; flash = 1;
  for (let i = 0; i < 6; i++) smoke.push({ x: m.x, y: m.y, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, r: 6 + Math.random() * 8, life: 0 });
  Y().sfx('shot');
  Y().shake(document.getElementById('rangeWrap'), 3);
  if (ammoLeft <= 0) setTimeout(finish, 1100);
}
function muzzle() {
  const gx = L.W / 2, gy = L.H + 6, ang = Math.atan2(aim.y - gy, aim.x - gx), len = Math.min(L.H * 0.34, 150) - recoil * 14;
  return { x: gx + Math.cos(ang) * len, y: gy + Math.sin(ang) * len, ang };
}
function land(c) {
  /* 当たり：コルクの着いた点が景品の形の中 */
  const hit = prizes.filter(p => !p.down).find(p => c.tx > p.x - p.pw / 2 && c.tx < p.x + p.pw / 2 && c.ty > p.y - p.ph && c.ty < p.y);
  if (!hit) {
    Y().sfx('whiz');
    chips.push({ x: c.tx, y: c.ty, vx: (Math.random() - 0.5) * 60, vy: -30, life: 0, cork: true });
    setMsg('はずれ…');
    return;
  }
  const high = (hit.y - c.ty) / hit.ph > 0.62;        // 上のほうに当たると倒れやすい
  const dmg = currentGun.power * (high ? 1.5 : 1);
  hit.life -= dmg; hit.wob = 1; hit.side = c.tx < hit.x ? -1 : 1;
  for (let i = 0; i < 8; i++) chips.push({ x: c.tx, y: c.ty, vx: (Math.random() - 0.5) * 140, vy: -60 - Math.random() * 80, life: 0 });
  Y().sfx('hit');
  if (high) floaters.add(c.tx, c.ty - 14, 'ナイス角度！', '#ffd76a');
  if (hit.life <= 0) {
    hit.down = true; hit.fall = 0; totalScore += hit.pts; hitCount++; got.push(hit);
    setTimeout(() => {
      Y().sfx('fall');
      Y().banner('ゲット！', { sub: `${hit.name} +${hit.pts}`, kind: hit.pts >= 40 ? 'big' : 'catch', color: '#ffd27a' });
      if (hit.pts >= 40) Y().confetti(60);
      floaters.add(hit.x, hit.y - hit.ph - 10, '+' + hit.pts);
      speech.textContent = hit.pts >= 40 ? '「うわっ、それ倒すか！」' : '「お見事！」';
    }, 260);
    updateHUD();
  } else setMsg(high ? 'ぐらっ…！もう少し！' : 'カツン！上のほうを狙うと倒れやすいよ');
}
function finish() {
  if (ending) return;
  const wait = () => corks.length || prizes.some(p => p.down && p.fall < 1);
  if (wait()) { setTimeout(finish, 200); return; }
  ending = true; gameRunning = false;
  Y().sfx('whistle'); Y().banner('おしまい！', { kind: 'end' });
  setTimeout(showResult, 900);
}

/* ===== 描く ===== */
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; clock += dt;
  const g = view.g;
  drawBooth(g);
  drawShelf(g, L.shelves[1]); drawPrizes(g, 1, dt);
  drawShelf(g, L.shelves[0]); drawPrizes(g, 0, dt);
  drawChips(g, dt);
  drawCorks(g, dt);
  drawGun(g, dt);
  drawSmoke(g, dt);
  if (gameRunning && !ending) drawSight(g);
  floaters.draw(g, dt);
}
function drawBooth(g) {
  const { W, H } = L;
  const wall = g.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#2a120c'); wall.addColorStop(0.7, '#3a1c10'); wall.addColorStop(1, '#1a0c06');
  g.fillStyle = wall; g.fillRect(0, 0, W, H);
  /* 板壁 */
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
  for (let x = 0; x < W; x += 26) { g.beginPath(); g.moveTo(x, L.curtain); g.lineTo(x, L.back); g.stroke(); }
  /* 裸電球の明かり */
  [[0.25, 0], [0.75, 1]].forEach(([fx, i]) => {
    const fl = 0.9 + Math.sin(clock * 6 + i * 2) * 0.05 + Math.sin(clock * 17 + i) * 0.03;
    const lg = g.createRadialGradient(W * fx, L.curtain + 10, 4, W * fx, L.curtain + 40, H * 0.75);
    lg.addColorStop(0, `rgba(255,214,150,${0.5 * fl})`); lg.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffe9b8'; g.shadowColor = '#ffcc66'; g.shadowBlur = 18; g.beginPath(); g.arc(W * fx, L.curtain + 12, 6, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = '#222'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(W * fx, 0); g.lineTo(W * fx, L.curtain + 6); g.stroke();
  });
  /* 紅白幕（ひだつき） */
  const n = Math.ceil(W / 22);
  for (let i = 0; i < n; i++) {
    const x = i * 22, sway = Math.sin(clock * 1.4 + i * 0.7) * 1.5;
    const gr = g.createLinearGradient(x, 0, x + 22, 0);
    const base = i % 2 ? ['#f6efe6', '#ffffff', '#d9cfc2'] : ['#b21f1f', '#e2423a', '#8c1414'];
    gr.addColorStop(0, base[2]); gr.addColorStop(0.45, base[1]); gr.addColorStop(1, base[2]);
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 22, 0); g.lineTo(x + 22 + sway, L.curtain); g.quadraticCurveTo(x + 11, L.curtain + 6, x + sway, L.curtain); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, L.curtain, W, 4);
  /* 手前のカウンター */
  const cy = H * 0.84;
  const ct = g.createLinearGradient(0, cy, 0, H);
  ct.addColorStop(0, '#9b6a3e'); ct.addColorStop(0.12, '#7a4e2a'); ct.addColorStop(1, '#3b2312');
  g.fillStyle = ct; g.fillRect(0, cy, W, H - cy);
  g.fillStyle = 'rgba(255,230,190,0.25)'; g.fillRect(0, cy, W, 2);
  const vg = g.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H * 0.45, Math.max(W, H) * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
}
function drawShelf(g, sh) {
  const d = 14 * sh.s;
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(sh.x0, sh.y + d, sh.x1 - sh.x0, 10 * sh.s);
  const top = g.createLinearGradient(0, sh.y - d * 0.4, 0, sh.y);
  top.addColorStop(0, '#6b4528'); top.addColorStop(1, '#a8743f');
  g.fillStyle = top; g.beginPath(); g.moveTo(sh.x0 + d, sh.y - d * 0.5); g.lineTo(sh.x1 - d, sh.y - d * 0.5); g.lineTo(sh.x1, sh.y); g.lineTo(sh.x0, sh.y); g.fill();
  const front = g.createLinearGradient(0, sh.y, 0, sh.y + d);
  front.addColorStop(0, '#c48a4c'); front.addColorStop(1, '#7d5129');
  g.fillStyle = front; g.fillRect(sh.x0, sh.y, sh.x1 - sh.x0, d);
  g.fillStyle = '#d23a2a'; g.fillRect(sh.x0, sh.y + d * 0.35, sh.x1 - sh.x0, d * 0.22);
}
function drawPrizes(g, shelf, dt) {
  prizes.filter(p => p.shelf === shelf && !p.gone).forEach(p => {
    p.wob = Math.max(0, p.wob - dt * 2.2);
    let ang = Math.sin(clock * 26) * 0.12 * p.wob * (p.side || 1), sy = 1, lift = 0;
    if (p.down) {
      p.fall = Math.min(1, p.fall + dt * 1.8);
      const f = p.fall; ang = (p.side || 1) * f * 0.5; sy = Math.max(0.05, Math.cos(f * Math.PI / 2)); lift = -Math.sin(f * Math.PI) * 6;
      if (f >= 1) { p.gone = true; return; }
    }
    /* 棚の上の影 */
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(p.x, p.y - 2, p.pw * 0.55, 4 * p.s, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(p.x, p.y + lift); g.rotate(ang); g.scale(1, sy);
    drawPrize(g, p);
    if (!p.down && p.hp > 1) { const bw = p.pw * 0.8; g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(-bw / 2, -p.ph - 10, bw, 4); g.fillStyle = p.life / p.hp > 0.5 ? '#7be38a' : '#ff7a6a'; g.fillRect(-bw / 2, -p.ph - 10, bw * Math.max(0, p.life / p.hp), 4); }
    g.restore();
  });
}
/* 景品の絵（下のまん中が原点。上へ -ph） */
function drawPrize(g, p) {
  const w = p.pw, h = p.ph;
  const box = (x, y, bw, bh, c1, c2, label) => {
    g.fillStyle = c2; g.beginPath(); g.moveTo(x + bw, y); g.lineTo(x + bw + bw * 0.12, y - bh * 0.1); g.lineTo(x + bw + bw * 0.12, y - bh - bh * 0.1); g.lineTo(x + bw, y - bh); g.fill();
    g.fillStyle = K.shade(c1, 1.25); g.beginPath(); g.moveTo(x, y - bh); g.lineTo(x + bw, y - bh); g.lineTo(x + bw + bw * 0.12, y - bh - bh * 0.1); g.lineTo(x + bw * 0.12, y - bh - bh * 0.1); g.fill();
    g.fillStyle = c1; g.fillRect(x, y - bh, bw, bh);
    if (label) { g.fillStyle = '#fff'; g.font = `900 ${Math.max(8, bh * 0.22)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + bw / 2, y - bh / 2); }
  };
  const ball = (x, y, r, c) => { const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); gr.addColorStop(0, K.shade(c, 1.45)); gr.addColorStop(1, K.shade(c, 0.7)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  switch (p.id) {
    case 'caramel': box(-w / 2, 0, w, h, '#f2c230', '#b8901c', 'キャラメル'); g.fillStyle = '#c0392b'; g.fillRect(-w / 2, -h * 0.25, w, h * 0.08); break;
    case 'ramune': {
      const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0); gr.addColorStop(0, 'rgba(90,170,230,0.75)'); gr.addColorStop(0.5, 'rgba(200,240,255,0.9)'); gr.addColorStop(1, 'rgba(60,140,210,0.75)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -h * 0.55); g.quadraticCurveTo(-w / 2, -h * 0.7, -w * 0.22, -h * 0.75); g.lineTo(-w * 0.22, -h * 0.95); g.lineTo(w * 0.22, -h * 0.95); g.lineTo(w * 0.22, -h * 0.75); g.quadraticCurveTo(w / 2, -h * 0.7, w / 2, -h * 0.55); g.lineTo(w / 2, 0); g.fill();
      ball(0, -h * 0.72, w * 0.14, '#8fd8ff'); g.fillStyle = '#e8453c'; g.fillRect(-w * 0.24, -h, w * 0.48, h * 0.07); break;
    }
    case 'kokeshi': {
      g.fillStyle = '#e9c18a'; g.beginPath(); g.ellipse(0, -h * 0.32, w * 0.36, h * 0.34, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c0392b'; g.beginPath(); g.ellipse(0, -h * 0.32, w * 0.36, h * 0.12, 0, 0, Math.PI * 2); g.fill();
      ball(0, -h * 0.78, w * 0.42, '#f7e4c8'); g.fillStyle = '#1c1c1c'; g.beginPath(); g.ellipse(0, -h * 0.88, w * 0.44, h * 0.13, 0, Math.PI, Math.PI * 2); g.fill();
      g.fillStyle = '#1c1c1c'; g.fillRect(-w * 0.16, -h * 0.78, w * 0.08, 2); g.fillRect(w * 0.08, -h * 0.78, w * 0.08, 2); g.fillStyle = '#e8453c'; g.fillRect(-w * 0.04, -h * 0.7, w * 0.08, 2); break;
    }
    case 'daruma': {
      ball(0, -h * 0.5, Math.min(w, h) * 0.55, '#d8261c');
      g.fillStyle = '#f7e4c8'; g.beginPath(); g.ellipse(0, -h * 0.58, w * 0.3, h * 0.22, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(-w * 0.12, -h * 0.6, w * 0.06, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1.5; g.beginPath(); g.arc(w * 0.12, -h * 0.6, w * 0.06, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#f2b84b'; g.font = `900 ${h * 0.18}px serif`; g.textAlign = 'center'; g.fillText('福', 0, -h * 0.18); break;
    }
    case 'bear': {
      const c = '#a8703e'; ball(0, -h * 0.32, w * 0.42, c); ball(-w * 0.3, -h * 0.82, w * 0.14, c); ball(w * 0.3, -h * 0.82, w * 0.14, c); ball(0, -h * 0.68, w * 0.34, c);
      g.fillStyle = '#e9c9a0'; g.beginPath(); g.ellipse(0, -h * 0.6, w * 0.15, h * 0.09, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1a1a1a'; [[-0.12, -0.72], [0.12, -0.72], [0, -0.63]].forEach(([a, b], i) => { g.beginPath(); g.arc(w * a, h * b, w * (i === 2 ? 0.045 : 0.035), 0, Math.PI * 2); g.fill(); });
      g.fillStyle = '#e8453c'; g.beginPath(); g.moveTo(-w * 0.16, -h * 0.5); g.lineTo(0, -h * 0.45); g.lineTo(w * 0.16, -h * 0.5); g.lineTo(w * 0.16, -h * 0.38); g.lineTo(0, -h * 0.45); g.lineTo(-w * 0.16, -h * 0.38); g.fill(); break;
    }
    case 'robot': {
      box(-w * 0.42, 0, w * 0.84, h * 0.5, '#9aa6b5', '#6b7684'); box(-w * 0.34, -h * 0.52, w * 0.68, h * 0.38, '#b9c4d2', '#7d8896');
      g.fillStyle = '#5fe0ff'; g.fillRect(-w * 0.22, -h * 0.78, w * 0.14, h * 0.07); g.fillRect(w * 0.08, -h * 0.78, w * 0.14, h * 0.07);
      g.strokeStyle = '#555'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -h * 0.9); g.lineTo(0, -h); g.stroke(); ball(0, -h, w * 0.06, '#ff4b4b');
      g.fillStyle = '#f2b84b'; g.fillRect(-w * 0.2, -h * 0.32, w * 0.4, h * 0.06); break;
    }
    case 'neko': {
      ball(0, -h * 0.3, w * 0.42, '#f6f1e8'); ball(0, -h * 0.68, w * 0.36, '#f6f1e8');
      g.fillStyle = '#f6f1e8'; [-1, 1].forEach(s => { g.beginPath(); g.moveTo(s * w * 0.32, -h * 0.82); g.lineTo(s * w * 0.18, -h * 1.0); g.lineTo(s * w * 0.06, -h * 0.9); g.fill(); });
      g.save(); g.translate(w * 0.36, -h * 0.62); g.rotate(-0.3 + Math.sin(clock * 3) * 0.25); ball(0, -h * 0.12, w * 0.12, '#f6f1e8'); g.restore();
      g.fillStyle = '#d8261c'; g.fillRect(-w * 0.3, -h * 0.48, w * 0.6, h * 0.06); ball(0, -h * 0.4, w * 0.08, '#f2b84b');
      g.fillStyle = '#222'; [-1, 1].forEach(s => { g.beginPath(); g.arc(s * w * 0.12, -h * 0.7, w * 0.035, 0, Math.PI * 2); g.fill(); });
      g.fillStyle = '#f2b84b'; g.beginPath(); g.ellipse(0, -h * 0.2, w * 0.18, h * 0.1, 0, 0, Math.PI * 2); g.fill(); break;
    }
    case 'game': box(-w / 2, 0, w, h, '#2f4fd1', '#1d318a', 'GAME'); g.fillStyle = '#ffde59'; g.fillRect(-w * 0.4, -h * 0.85, w * 0.25, h * 0.14); break;
  }
}
function drawCorks(g, dt) {
  corks = corks.filter(c => {
    c.t += dt / c.dur; const k = Math.min(1, c.t), e = 1 - Math.pow(1 - k, 2);
    const x = c.x0 + (c.tx - c.x0) * e, y = c.y0 + (c.ty - c.y0) * e - Math.sin(k * Math.PI) * 18, r = 7 * (1 - k * 0.6);
    g.fillStyle = 'rgba(255,220,160,0.25)'; g.beginPath(); g.arc(x, y, r * 2.2, 0, Math.PI * 2); g.fill();
    const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r); gr.addColorStop(0, '#f3d6a0'); gr.addColorStop(1, '#b07a3c');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.85, 0, 0, Math.PI * 2); g.fill();
    if (k >= 1) { land(c); return false; }
    return true;
  });
}
function drawChips(g, dt) {
  chips = chips.filter(p => p.life < 0.8);
  chips.forEach(p => { p.life += dt; p.vy += 600 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    g.fillStyle = p.cork ? `rgba(200,150,90,${1 - p.life / 0.8})` : `rgba(255,230,150,${1 - p.life / 0.8})`; g.fillRect(p.x, p.y, p.cork ? 5 : 3, p.cork ? 4 : 3); });
}
function drawSmoke(g, dt) {
  smoke = smoke.filter(s => s.life < 1);
  smoke.forEach(s => { s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r += dt * 18; g.fillStyle = `rgba(235,230,220,${0.35 * (1 - s.life)})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill(); });
}
/* コルク銃（手前の下から、ねらいへ向く） */
function drawGun(g, dt) {
  recoil = Math.max(0, recoil - dt * 6); flash = Math.max(0, flash - dt * 9);
  const m = muzzle(), gx = L.W / 2, gy = L.H + 6, len = Math.hypot(m.x - gx, m.y - gy);
  g.save(); g.translate(gx, gy); g.rotate(m.ang + Math.PI / 2);
  const st = g.createLinearGradient(-22, 0, 22, 0); st.addColorStop(0, '#5a3418'); st.addColorStop(0.5, '#a5672f'); st.addColorStop(1, '#4a2a12');
  g.fillStyle = st; g.beginPath(); g.moveTo(-26, 40); g.lineTo(-16, -len * 0.45); g.lineTo(16, -len * 0.45); g.lineTo(26, 40); g.fill();
  const br = g.createLinearGradient(-8, 0, 8, 0); br.addColorStop(0, '#2b2b2b'); br.addColorStop(0.5, '#8c8c8c'); br.addColorStop(1, '#2b2b2b');
  g.fillStyle = br; g.fillRect(-7, -len, 14, len * 0.6);
  g.fillStyle = '#c9a26a'; g.fillRect(-8, -len - 2, 16, 6);
  if (flash > 0) { const fg = g.createRadialGradient(0, -len - 6, 1, 0, -len - 6, 34 * flash); fg.addColorStop(0, `rgba(255,250,210,${flash})`); fg.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = fg; g.beginPath(); g.arc(0, -len - 6, 34 * flash, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
function drawSight(g) {
  const { x, y } = aim, onPrize = prizes.some(p => !p.down && x > p.x - p.pw / 2 && x < p.x + p.pw / 2 && y > p.y - p.ph && y < p.y), r = 15;
  g.strokeStyle = onPrize ? 'rgba(255,214,90,0.95)' : 'rgba(255,110,90,0.9)'; g.lineWidth = 2;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(x - r * 1.6, y); g.lineTo(x - r * 0.45, y); g.moveTo(x + r * 0.45, y); g.lineTo(x + r * 1.6, y); g.moveTo(x, y - r * 1.6); g.lineTo(x, y - r * 0.45); g.moveTo(x, y + r * 0.45); g.lineTo(x, y + r * 1.6); g.stroke();
  g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill();
}

/* ===== 結果 ===== */
function showResult() {
  cancelAnimationFrame(raf);
  gameCard.style.display = 'none'; resultScreen.classList.add('show');
  const max = PRIZES.length;
  let rank, sub;
  if (hitCount >= max) { rank = '🏆 ぜんぶ倒した！射的の名人！'; sub = '屋台のおじさんもびっくり！'; }
  else if (hitCount >= 3) { rank = '🥇 すごい！3つ以上ゲット！'; sub = 'センスあり！'; }
  else if (hitCount >= 1) { rank = '🎯 ナイスショット！'; sub = 'もう一回、上のほうを狙ってみよう！'; }
  else { rank = '😅 惜しい…次は倒せる！'; sub = '景品の上のほうを狙うのがコツ！'; }
  document.getElementById('resultTitle').textContent = 'ゲーム終了！';
  document.getElementById('resultPrizes').innerHTML = got.length ? got.map(p => `<span title="${p.name}">${p.emoji}</span>`).join('') : '💨';
  document.getElementById('resultScore').textContent = `${totalScore} pt`;
  document.getElementById('resultRank').textContent = rank;
  document.getElementById('resultSub').textContent = got.length ? `${got.map(p => p.name).join('・')}をゲット！ ${sub}` : sub;
  if (hitCount >= 2) { Y().sfx('fanfare'); Y().confetti(hitCount >= 4 ? 140 : 80); } else if (hitCount === 1) Y().sfx('fanfare'); else Y().sfx('sad');
  speech.textContent = hitCount >= 3 ? '「やるねえ！」' : hitCount ? '「また来てな！」' : '「次はいけるよ！」';
}

function updateHUD() { hudScore.textContent = totalScore; hudHit.textContent = hitCount; if (hudScore.animate) hudScore.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 350 }); }
function updateAmmoUI() {
  ammoPips.innerHTML = '';
  for (let i = 0; i < currentGun.ammo; i++) { const pip = document.createElement('div'); pip.className = 'ammo-pip' + (i >= ammoLeft ? ' used' : ''); ammoPips.appendChild(pip); }
}
function setMsg(text, keep) { gameMsg.textContent = text; clearTimeout(msgTimer); if (!keep) msgTimer = setTimeout(() => { gameMsg.textContent = ''; }, 2000); }
function startIdleSpeech() {
  let idx = 0;
  (function rotate() { if (!gameOverlay.classList.contains('show')) speech.textContent = IDLE_MSGS[idx++ % IDLE_MSGS.length]; idleTimer = setTimeout(rotate, 3500); })();
}
function stopGame() {
  gameRunning = false; ending = true; cancelAnimationFrame(raf);
  corks = []; smoke = []; chips = [];
  gameOverlay.classList.remove('show');
}
function closeStall() {
  stopGame(); clearTimeout(idleTimer);
  window.parent.postMessage({ type: 'closeShageki' }, '*');
}
window.__shageki = { get prizes() { return prizes; }, get ammo() { return ammoLeft; }, get score() { return totalScore; }, get running() { return gameRunning; } };
