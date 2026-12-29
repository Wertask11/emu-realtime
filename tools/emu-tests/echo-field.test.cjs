'use strict';
/* ECHO FIELD（11/30 オーナーの9つの直し）。
   ① 遊んでいる間は問い合わせの💬を隠す　② 偏り（置ける場所・CPUの手駒・CPUの配置）
   ③ 基本配置の保存（端末に残る・保存したと分かる）　④ わかりやすく（動きの説明）　⑤ 右上の「✕ 遊びを閉じる」と重ならない
   ⑥ 新しい駒 🦅鷹（ななめ）　⑦ ランク（初心者・中級者・上級者）　⑧ もう一度 → 基本配置で開始で CPU の駒が無かった
   ⑨ ほかの不具合（移動＋1・攻撃＋1・疾風の王・共鳴の追加移動・外周で手番が終わらない・前の試合のログ） */
const { listenLocal } = require('./listen-local.cjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '../../frontend/public');
const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const WRAP = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0">
<button id="closeBtn" style="position:fixed;top:14px;right:14px;z-index:9;min-height:40px;padding:0 16px;border-radius:999px;font-size:13px">✕ 遊びを閉じる</button>
<iframe src="/Emu_room2/echo-field.html" style="border:0;width:100vw;height:100vh"></iframe></body>`;
const SPOTS = [[6,3,'本拠地'],[5,1,'拠点'],[5,5,'拠点'],[6,0,'王'],[5,2,'牙'],[4,4,'牙'],[4,2,'歩'],[4,0,'歩'],[5,6,'歩'],[4,6,'鷹']];

let server, base, browser;
before(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/wrap') { res.setHeader('content-type', 'text/html; charset=utf-8'); return res.end(WRAP); }
    const file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8');
    fs.createReadStream(file).pipe(res);
  });
  await listenLocal(server);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { await browser?.close(); server?.close(); });

async function open(ctxOpts) {
  const ctx = await browser.newContext(ctxOpts || { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await page.goto(base + '/wrap');
  const g = page.frameLocator('iframe');
  await g.locator('#titleScreen .btn-primary').waitFor();
  const frame = page.frames().find(f => f.url().includes('echo-field'));
  return { ctx, page, g, frame, errors };
}
async function placeAll(g) {
  await g.locator('#titleScreen .btn-primary').click();
  await g.locator('text=自由配置で開始').click();
  await g.locator('#kingOptions .opt').first().click();
  for (const [r, c, t] of SPOTS) {
    await g.locator(`#pieceList button[title^="${t}："]`).click();
    await g.locator(`[data-r="${r}"][data-c="${c}"]`).click();
  }
}

test('②⑥ 駒は下3列だけに置ける。駒は10個（🦅鷹を含む）。置くときに動きの説明が出る', async () => {
  const { ctx, g, frame, errors } = await open();
  try {
    await g.locator('#titleScreen .btn-primary').click();
    await g.locator('text=自由配置で開始').click();
    await g.locator('#kingOptions .opt').first().click();
    assert.equal(await g.locator('#pieceList .cnt').evaluateAll(els => els.reduce((n, e) => n + Number(e.textContent), 0)), 10);
    await g.locator('#pieceList button[title^="鷹："]').click();
    assert.match(await g.locator('#pieceHint').innerText(), /鷹：ななめに1〜2マス/);
    assert.equal(await g.locator('.cell.pl').count(), 21, '置ける（光る）のは下3列の21マスだけ');
    await g.locator('[data-r="2"][data-c="2"]').click();
    assert.equal(await frame.evaluate(() => board[2][2]), null, '上の段には置けない');
    assert.match(await g.locator('#phaseLabel').innerText(), /下3列/);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('③⑧ 保存すると「保存しました」と出て端末に残る。もう一度 → 基本配置で開始で、CPU の駒も10個置かれ、前のログは消える', async () => {
  const { ctx, page, g, frame, errors } = await open();
  try {
    await placeAll(g);
    await g.locator('#btnSaveLayout').click();
    assert.equal(await g.locator('#btnSaveLayout').innerText(), '✓ 保存しました');
    assert.match(await g.locator('#toast').innerText(), /基本配置を保存しました/);
    await g.locator('#btnStartGame').click();
    assert.equal(await frame.evaluate(() => countBoard('cpu')), 10);
    await frame.evaluate(() => { addLog('前の試合', ''); endGame('player', 'テスト'); });
    await g.locator('text=もう一度').click();
    await g.locator('#btnUseSaved').click();
    await g.locator('#kingOptions .opt').first().click();
    const s = await frame.evaluate(() => ({ cpu: countBoard('cpu'), me: countBoard('player'), phase, logs: document.getElementById('logEntries').children.length }));
    assert.deepEqual(s, { cpu: 10, me: 10, phase: 'game', logs: 0 }, '前は CPU の駒が0個だった');
    /* 開き直しても残る */
    await page.reload();
    const f2 = page.frames().find(f => f.url().includes('echo-field'));
    await f2.waitForFunction(() => typeof savedLayout !== 'undefined');
    assert.equal(await f2.evaluate(() => layoutComplete(savedLayout)), true);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test('③ 鷹が増える前の保存（9個）は、合う駒だけ置いて、足りない駒を置く画面へ', async () => {
  const { ctx, g, frame } = await open();
  try {
    await frame.evaluate(() => {
      localStorage.setItem('echoField.layout.v2', JSON.stringify([[6,3,'castle'],[5,1,'fort'],[5,5,'fort'],[6,0,'king'],[5,2,'fang'],[4,4,'fang'],[4,2,'foot'],[4,0,'foot'],[5,6,'foot']].map(([r,c,type]) => ({ r, c, type }))));
      savedLayout = loadSavedLayout();
    });
    await g.locator('#titleScreen .btn-primary').click();
    assert.match(await g.locator('#savedNote').innerText(), /新しい駒（🦅鷹）/);
    await g.locator('#btnUseSaved').click();
    await g.locator('#kingOptions .opt').first().click();
    assert.deepEqual(await frame.evaluate(() => ({ phase, left: toPlace.slice(), me: countBoard('player') })), { phase: 'placement', left: ['hawk'], me: 9 });
  } finally { await ctx.close(); }
});

test('⑥ 鷹：ななめ1〜2マス（途中の駒で止まる）。攻めると牙・歩に勝ち王に負ける。攻められると負ける', async () => {
  const { ctx, frame } = await open();
  try {
    const r = await frame.evaluate(() => {
      initGameState();
      const P = (t, o) => mkPiece(t, o);
      board[3][3] = P('hawk', 'player'); board[1][1] = P('foot', 'cpu'); board[2][4] = P('fang', 'player');
      const reach = getReach(3, 3, 'player').map(m => m.r + ',' + m.c).sort();
      const h = P('hawk', 'player');
      return {
        reach,
        vsFoot: baseCombat(h, P('foot', 'cpu')), vsFang: baseCombat(h, P('fang', 'cpu')), vsKing: baseCombat(h, P('king', 'cpu')),
        footAttacksHawk: baseCombat(P('foot', 'cpu'), h), kingAttacksHawk: baseCombat(P('king', 'cpu'), h)
      };
    });
    assert.deepEqual(r.reach, ['1,1', '2,2', '4,2', '4,4', '5,1', '5,5'].sort(), '右上は味方の牙で止まる。左上2マス先は相手の歩（攻撃できる）');
    assert.deepEqual([r.vsFoot, r.vsFang, r.vsKing, r.footAttacksHawk, r.kingAttacksHawk], ['atk', 'atk', 'def', 'atk', 'atk']);
  } finally { await ctx.close(); }
});

test('② CPU の手駒は自分の陣地（上3列）だけに置く。CPU の配置は上3列で10個', async () => {
  const { ctx, frame } = await open();
  try {
    const r = await frame.evaluate(() => {
      const rows = [];
      for (let i = 0; i < 20; i++) {
        initGameState(); cpuAutoPlace();
        for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) if (board[r][c]?.owner === 'cpu') rows.push(r);
      }
      initGameState(); phase = 'game'; rank = 'hard'; cHand = ['fang'];
      board[0][3] = mkPiece('king', 'cpu');
      const places = [];
      for (let i = 0; i < 30; i++) gatherCpuActions().filter(a => a.kind === 'place').forEach(a => places.push(a.tr));
      return { maxRow: Math.max(...rows), count: rows.length / 20, placeMax: Math.max(...places) };
    });
    assert.equal(r.count, 10);
    assert.ok(r.maxRow <= 2, 'CPU の配置は上3列');
    assert.ok(r.placeMax <= 2, '前は盤のどこにでも置けた');
  } finally { await ctx.close(); }
});

test('⑦ ランクを選ぶと覚えておき、帯に出る。上級者は取られる場所に動かない・王を狙う駒を取る', async () => {
  const { ctx, page, g, frame } = await open();
  try {
    await g.locator('#titleScreen .btn-primary').click();
    await g.locator('#rankRow [data-rank="hard"]').click();
    assert.equal(await g.locator('#rankRow [data-rank="hard"]').getAttribute('aria-pressed'), 'true');
    await g.locator('text=自由配置で開始').click();
    await g.locator('#kingOptions .opt').first().click();
    assert.match(await g.locator('#sRank').innerText(), /上級者/);
    await page.reload();
    const f2 = page.frames().find(f => f.url().includes('echo-field'));
    await f2.waitForFunction(() => typeof rank !== 'undefined');
    assert.equal(await f2.evaluate(() => rank), 'hard');
    /* 上級者：王のとなりの相手の歩（王に勝つ）を、牙で取る */
    const best = await f2.evaluate(() => {
      initGameState(); phase = 'game'; rank = 'hard'; cKingPower = 'guard';
      board[1][3] = mkPiece('king', 'cpu'); board[2][3] = mkPiece('foot', 'player'); board[2][1] = mkPiece('fang', 'cpu');
      board[6][3] = mkPiece('king', 'player');
      const a = pickCpuAction(gatherCpuActions());
      return [a.kind, a.tr, a.tc];
    });
    assert.deepEqual(best, ['attack', 2, 3]);
  } finally { await ctx.close(); }
});

test('⑨ ECHO の「移動＋1」でもう一度動ける・「攻撃＋1」で負けが相打ちに・疾風の王はアクションを使わない', async () => {
  const { ctx, frame } = await open();
  try {
    const r = await frame.evaluate(() => {
      buildBoardUI(); initGameState(); phase = 'game'; curTurn = 'player'; actionsLeft = 2;
      const f = mkPiece('fang', 'player'); board[4][3] = f;
      applyEchoEffect('step', 4, 3, f); spendAction(f.id);
      const canMoveAgain = !actedIds.has(f.id);
      const k = mkPiece('fang', 'player'); k.echoPower = true;
      const powered = resolveCombat(k, mkPiece('king', 'cpu'), 0, 0, 0, 1);
      initGameState(); phase = 'game'; curTurn = 'player'; actionsLeft = 2; pKingPower = 'gale'; pGaleLeft = 2; galeArmed = true;
      const g = mkPiece('foot', 'player'); board[5][3] = g; spendAction(g.id);
      return { canMoveAgain, powered, actionsLeft, pGaleLeft };
    });
    assert.equal(r.canMoveAgain, true, '前は直後に「動いた」に戻されて動けなかった');
    assert.equal(r.powered, 'tie', '牙は王に負けるが、攻撃＋1で相打ち');
    assert.deepEqual([r.actionsLeft, r.pGaleLeft], [2, 1], '疾風：アクションは減らず、回数が1つ減る');
  } finally { await ctx.close(); }
});

test('⑨ 共鳴の「追加移動」：駒 → 移動先 の順で動く（前は移動先を押しても動かなかった）', async () => {
  const { ctx, g, frame } = await open();
  try {
    await placeAll(g);
    await g.locator('#btnStartGame').click();
    await frame.evaluate(() => { pEnergy = 1; renderEchoPanel(); });
    await g.locator('[data-reso="move"]').click();
    await g.locator('[data-r="4"][data-c="2"]').click();
    await g.locator('[data-r="3"][data-c="2"]').click();
    const r = await frame.evaluate(() => ({ moved: board[3][2]?.type, from: board[4][2], energy: pEnergy }));
    assert.deepEqual(r, { moved: 'foot', from: null, energy: 0 });
  } finally { await ctx.close(); }
});

test('⑨ 終盤：外周に残った駒は落ちて相手の手駒になり、手番は止まらずに進む（前は外周の駒が動けないと止まった）', async () => {
  const { ctx, frame } = await open();
  try {
    const r = await frame.evaluate(() => {
      buildBoardUI(); initGameState(); phase = 'game'; curTurn = 'player'; turnCount = 36; actionsLeft = 0;
      board[5][3] = mkPiece('king', 'player'); board[3][3] = mkPiece('fang', 'player');
      board[1][3] = mkPiece('king', 'cpu'); board[2][3] = mkPiece('foot', 'cpu');
      board[6][0] = mkPiece('foot', 'player');
      endTurn();
      const first = { left: board[6][0], cHand: cHand.slice(), curTurn, over: gameOver };
      /* 王が外周に残っていたら負け */
      gameOver = false; curTurn = 'player'; actionsLeft = 0; board[5][3] = null; board[6][3] = mkPiece('king', 'player');
      endTurn();
      return { first, kingOuter: { over: gameOver, title: document.getElementById('modalTitle').textContent } };
    });
    assert.equal(r.first.left, null);
    assert.deepEqual(r.first.cHand, ['foot']);
    assert.equal(r.first.curTurn, 'cpu', '手番が進む');
    assert.equal(r.first.over, false);
    assert.deepEqual(r.kingOuter, { over: true, title: '敗北…' });
  } finally { await ctx.close(); }
});

test('⑤ Emu の中で開いたとき、右上の「✕ 遊びを閉じる」と上の帯の文字が重ならない（PC・スマホ）', async () => {
  for (const opts of [{ viewport: { width: 1280, height: 800 } }, devices['Pixel 7']]) {
    const { ctx, page, g } = await open(opts);
    try {
      await placeAll(g);
      await g.locator('#btnStartGame').click();
      const btn = await page.locator('#closeBtn').boundingBox();
      const iframeBox = await page.locator('iframe').boundingBox();
      const boxes = await g.locator('#statusBar .stat-val, #statusBar .stat-label, #turnIndicator, #battleLog, #placementPanel').evaluateAll(els =>
        els.filter(e => e.offsetParent).map(e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }));
      const hit = boxes.filter(b => b.l + iframeBox.x < btn.x + btn.width && b.r + iframeBox.x > btn.x && b.t + iframeBox.y < btn.y + btn.height && b.b + iframeBox.y > btn.y);
      assert.deepEqual(hit, [], JSON.stringify(opts.viewport));
    } finally { await ctx.close(); }
  }
});

test('① 遊んでいる間は問い合わせの💬を隠す（星空と同じ room2-open。閉じたら戻す）', () => {
  const fn = INDEX.slice(INDEX.indexOf('function openEchoFieldDirect()'), INDEX.indexOf('function openEchoFieldDirect()') + 1200);
  assert.match(fn, /document\.body\.classList\.add\('room2-open'\)/);
  assert.match(INDEX, /body\.room2-open #emu-contact-btn,\s*body\.room2-open #emu-contact-label/);
  const at = INDEX.indexOf('function closePopup() {\n  window.EmuDialogue');
  assert.ok(at > 0);
  const close = INDEX.slice(at, at + 1500);
  assert.match(close, /classList\.remove\('room2-open'\)/);
});

test('ゲームを最後まで遊べる（初心者・中級者・上級者。でたらめに打つ相手で、エラーなく決着する）', async () => {
  for (const rk of ['easy', 'normal', 'hard']) {
    const { ctx, g, frame, errors } = await open();
    try {
      await g.locator('#titleScreen .btn-primary').click();
      await g.locator(`#rankRow [data-rank="${rk}"]`).click();
      await g.locator('text=自由配置で開始').click();
      await g.locator('#kingOptions .opt').first().click();
      for (const [r, c, t] of SPOTS) {
        await g.locator(`#pieceList button[title^="${t}："]`).click();
        await g.locator(`[data-r="${r}"][data-c="${c}"]`).click();
      }
      await g.locator('#btnStartGame').click();
      const res = await frame.evaluate(async () => {
        const sleep = ms => new Promise(r => setTimeout(r, ms));
        for (let i = 0; i < 600 && !gameOver; i++) {
          if (pendingEcho) { chooseEcho(['step', 'power', 'back', 'chain'][i % 4]); await sleep(10); continue; }
          if (curTurn !== 'player') { await sleep(40); continue; }
          const opts = [];
          for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) { const q = board[r][c]; if (q && q.owner === 'player' && !FIXED.has(q.type) && !actedIds.has(q.id)) getReach(r, c, 'player').forEach(m => opts.push([r, c, m.r, m.c])); }
          if (!opts.length) { endTurn(); await sleep(10); continue; }
          const [r, c, tr, tc] = opts[Math.floor(Math.random() * opts.length)];
          if (board[tr][tc]) attackPiece(r, c, tr, tc); else movePiece(r, c, tr, tc);
          await sleep(10);
        }
        return { gameOver, title: document.getElementById('modalTitle').textContent };
      });
      assert.equal(res.gameOver, true, rk);
      assert.match(res.title, /勝利|敗北|引き分け/);
      assert.deepEqual(errors, [], rk);
    } finally { await ctx.close(); }
  }
});
