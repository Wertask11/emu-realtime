/* 受け取りの入り口。

   10/2、完走を2回認めて EMUER を引き当てたのに、受け取れなかった。
   報酬の一覧も受け取りも walletSuccessOverlay の中にあるのに、
   showWalletSuccessModal を呼ぶところがどこにも無かった。
   置いてあるのに、たどり着けない。

   ここが無くなると、また同じことが起きる。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const SRC = fs.readFileSync(path.join(root, 'frontend/public/wallet-success-ui.js'), 'utf8');
const INDEX = fs.readFileSync(path.join(root, 'frontend/public/index.html'), 'utf8');

const ENTRY = SRC.slice(SRC.indexOf('function closeWalletSuccessAndStart(){'),
                        SRC.indexOf('/* 未請求の報酬。'));
assert.ok(ENTRY.indexOf('wsOpenRewards') > 0, '受け取りの入り口が見つかりません');

/* 置き場所。index.html の札が動いたら、ボタンはどこにも出ない。 */
test('ウォレットの札に、ボタンの置き場所がある', () => {
  assert.ok(INDEX.indexOf('eth-wallet-actions') > 0, '置き場所が index.html にありません');
  assert.ok(INDEX.indexOf('id="emuValueProfile"') > 0, '札の囲みが index.html にありません');
  assert.ok(ENTRY.indexOf('#emuValueProfile .eth-wallet-actions') > 0,
    'ボタンを入れる先が、札の中を指していません');
});

function stage(opts) {
  const o = opts || {};
  const seen = { appended: [], opened: [], alerts: [], main: 0, removed: [], texts: {} };
  const node = (id) => ({
    id: id || '',
    set textContent(v) { seen.texts[id || 'x'] = v; },
    get textContent() { return seen.texts[id || 'x']; },
    classList: { remove: (c) => seen.removed.push(c), add: () => {} }
  });
  const box = { appendChild: (b) => seen.appended.push(b) };
  const ctx = vm.createContext({
    String, Number, Boolean,
    wsAccount: () => o.account === undefined ? '0xme' : o.account,
    showWalletSuccessModal: (a) => { seen.opened.push(a); },
    alert: (m) => seen.alerts.push(String(m)),
    window: { goTomainapp: () => { seen.main += 1; } },
    document: {
      getElementById: (id) => {
        if (id === 'wsOpenRewardsBtn') return o.already ? node(id) : null;
        return node(id);
      },
      querySelector: (sel) => {
        if (sel === '#emuValueProfile .eth-wallet-actions') return o.noBox ? null : box;
        return node(sel);
      },
      createElement: () => ({ type: '', id: '', className: '', textContent: '', onclick: null })
    }
  });
  vm.runInContext(ENTRY, ctx);
  return { ctx, seen, box };
}

test('ウォレットの札に、受け取りのボタンを足す', () => {
  const s = stage({});
  s.ctx.wsAddWalletButton();
  assert.equal(s.seen.appended.length, 1, 'ボタンが足されていません');
  const b = s.seen.appended[0];
  assert.equal(b.id, 'wsOpenRewardsBtn');
  assert.equal(b.textContent, '報酬を受け取る');
  assert.equal(typeof b.onclick, 'function', '押せません');
});

test('二度呼んでも、ボタンは増やさない', () => {
  const s = stage({ already: true });
  s.ctx.wsAddWalletButton();
  assert.equal(s.seen.appended.length, 0, 'ボタンが二つになります');
});

test('置き場所が無ければ、黙って何もしない', () => {
  const s = stage({ noBox: true });
  s.ctx.wsAddWalletButton();
  assert.equal(s.seen.appended.length, 0);
});

/* 本題。押したら開くこと。 */
test('押すと、受け取りの画面が開く', () => {
  const s = stage({});
  s.ctx.wsOpenRewards();
  assert.deepEqual(Array.from(s.seen.opened), ['0xme'], '開いていません');
  assert.equal(s.seen.alerts.length, 0);
});

test('ウォレットが繋がっていなければ、理由を出して開かない', () => {
  const s = stage({ account: '' });
  s.ctx.wsOpenRewards();
  assert.equal(s.seen.opened.length, 0, '繋がっていないのに開いています');
  assert.equal(s.seen.alerts.length, 1, '理由を出していません');
  assert.ok(s.seen.alerts[0].indexOf('ウォレット') >= 0);
});

test('札から開いたときは、閉じるボタンの文字を変える', () => {
  const s = stage({});
  s.ctx.wsOpenRewards();
  assert.equal(s.seen.texts['#walletSuccessCard .ws-close'], '閉じる');
  assert.equal(s.seen.texts['#walletSuccessCard h2'], 'EMUERの受け取り');
});

/* 閉じたあと。札から開いたのに本編へ飛ばされると、見ていた場所を失う。 */
test('札から開いて閉じたら、その場に戻す', () => {
  const s = stage({});
  s.ctx.wsOpenRewards();
  s.ctx.closeWalletSuccessAndStart();
  assert.equal(s.seen.main, 0, '本編へ飛ばしています');
  assert.ok(s.seen.removed.indexOf('active') >= 0, '閉じていません');
});

test('ログインから開いて閉じたら、これまでどおり本編へ送る', () => {
  const s = stage({});
  s.ctx.closeWalletSuccessAndStart();
  assert.equal(s.seen.main, 1, '本編へ送っていません');
});

test('札から閉じた次にログインから閉じたら、本編へ送る', () => {
  const s = stage({});
  s.ctx.wsOpenRewards();
  s.ctx.closeWalletSuccessAndStart();
  s.ctx.closeWalletSuccessAndStart();
  assert.equal(s.seen.main, 1, '一度きりの印が残っています');
});

/* 外から呼べること。札が描き直されたときに押し直せる。 */
test('入り口は、外からも呼べる形で置く', () => {
  assert.ok(SRC.indexOf('window.wsOpenRewards=wsOpenRewards;') >= 0,
    '外から呼べません');
});

/* v2 が動いているときに、ボタンを足すこと。 */
test('EMUER v2 が動いていたら、読み込みのときにボタンを足す', () => {
  const load = SRC.slice(SRC.indexOf('window.addEventListener("load"'));
  const i = load.indexOf('emuerV2Config=c;');
  assert.ok(i > 0, '設定を読むところが見つかりません');
  assert.ok(load.slice(i, i + 120).indexOf('wsAddWalletButton()') >= 0,
    '設定を読んだあとにボタンを足していません');
  assert.ok(load.slice(0, i).indexOf('!c.enabled') >= 0,
    'v2 が止まっていてもボタンを足しています');
});

/* 何も出ないのは、壊れているのと見分けがつかない。 */
/* wsDone の宣言から取る。const は VM の場では外から見えないので、
   使う側と同じ塊ごと動かす。 */
const REWARDS = SRC.slice(SRC.indexOf('const wsDone=new Set();'),
                          SRC.indexOf('async function wsClaim(row){'));

function rewards(opts) {
  const o = opts || {};
  const seen = { hidden: false, why: null, label: null };
  const ctx = vm.createContext({
    EMUER_V2_API: 'https://x', Number, Array, String, Set, encodeURIComponent,
    wsCanSign: () => true, wsOpenShop: () => {},
    wsAccount: () => '0xme',
    wsHeaders: async () => { if (o.throws) throw new Error(o.throws); return {}; },
    wsBtn: () => ({ set hidden(v) { seen.hidden = v; } }),
    wsHideClaim: (why) => { seen.hidden = true; seen.why = why; },
    wsClaimLabel: (t) => { seen.label = t; },
    wsClaim: () => {},
    document: { getElementById: () => null },
    fetch: async () => ({ ok: o.ok !== false, status: o.status || 200,
      json: async () => o.body === undefined ? { rewards: o.rows || [] } : o.body })
  });
  vm.runInContext(REWARDS, ctx);
  return { run: () => ctx.wsRewards(), seen };
}

test('受け取るものが無ければ、そう出す', async () => {
  const s = rewards({ rows: [] });
  await s.run();
  assert.equal(s.seen.hidden, true);
  assert.ok(String(s.seen.why).indexOf('ありません') >= 0, '理由を出していません：' + s.seen.why);
});

test('読めなければ、理由を出す', async () => {
  const s = rewards({ ok: false, status: 409, body: { error: 'EMUER_V2_NOT_ACTIVE' } });
  await s.run();
  assert.equal(s.seen.hidden, true);
  assert.ok(String(s.seen.why).indexOf('EMUER_V2_NOT_ACTIVE') >= 0,
    'サーバーの理由を出していません：' + s.seen.why);
});

test('途中で転んでも、理由を出す', async () => {
  const s = rewards({ throws: '再ログインしてください。' });
  await s.run();
  assert.equal(s.seen.hidden, true);
  assert.ok(String(s.seen.why).indexOf('再ログイン') >= 0, '理由を出していません');
});

test('受け取るものがあれば、これまでどおり額を出す', async () => {
  const s = rewards({ rows: [{ claimId: 'a', amount: 100 }, { claimId: 'b', amount: 100 }] });
  await s.run();
  assert.ok(String(s.seen.label).indexOf('200 EMUER') >= 0, '額が出ていません：' + s.seen.label);
  assert.ok(String(s.seen.label).indexOf('2件') >= 0, '件数が出ていません');
});

/* 受け取ったあと。

   10/2、1件目は受け取れたのに、裏のウォレットの札は「使えるEMUER 0」の
   ままだった。modal の残高だけ直して、ページの数字を直していなかった。
   そして2件目を押したら estimateGas で落ちた。サーバーの一覧に
   受け取り済みのぶんが残っていて、同じ claimId をもう一度送っていた。 */
const CLAIM = SRC.slice(SRC.indexOf('async function wsClaim(row){'),
                        SRC.indexOf('async function claimEmuV2LoginReward'));
assert.ok(CLAIM.length > 400, '受け取るところが見つかりません');

test('受け取れたら、ページの数字も書き替える', () => {
  assert.ok(CLAIM.indexOf('window.emuerV2RefreshBalance') > 0,
    'ページの数字を書き替えていません');
  const i = CLAIM.indexOf('window.emuerV2RefreshBalance');
  assert.ok(CLAIM.slice(0, i).indexOf('.wait()') > 0,
    '鎖に乗る前に書き替えています');
});

test('書き替える口は、v2 の側から外に出してある', () => {
  const COPY = fs.readFileSync(path.join(root, 'frontend/public/emuer-v2-public-copy.js'), 'utf8');
  assert.ok(COPY.indexOf('window.emuerV2RefreshBalance = refreshBalance;') > 0,
    '外から呼べません');
  const i = COPY.indexOf('window.emuerV2RefreshBalance = refreshBalance;');
  assert.ok(COPY.slice(0, i).lastIndexOf('config = next;') > 0,
    'v2 が止まっていても外へ出しています');
});

test('書き替えに失敗しても、受け取りは成功のまま', () => {
  const i = CLAIM.indexOf('window.emuerV2RefreshBalance');
  const seg = CLAIM.slice(i - 60, i + 160);
  assert.ok(seg.indexOf('try{') >= 0 && seg.indexOf('catch(_)') >= 0,
    '書き替えで転ぶと、受け取れたのに失敗に見えます');
});

test('この画面で受け取ったものは、覚えておいて一覧から外す', () => {
  assert.ok(SRC.indexOf('const wsDone=new Set();') > 0, '覚えていません');
  assert.ok(CLAIM.indexOf('wsDone.add(') > 0, '受け取ったものを足していません');
  const REW = SRC.slice(SRC.indexOf('async function wsRewards(){'),
                        SRC.indexOf('async function wsClaim(row){'));
  assert.ok(REW.indexOf('wsDone.has(') > 0, '一覧から外していません');
});

test('覚えているぶんを外した結果が空なら、無いと出す', async () => {
  /* サーバーの読みが追いつかず、受け取り済みのぶんだけが返ったとき。
     そのまま押せると、また estimateGas で落ちる。 */
  const SEG = SRC.slice(SRC.indexOf('const wsDone=new Set();'),
                        SRC.indexOf('async function wsClaim(row){'));
  const seen = { hidden: false, why: null, label: null };
  const ctx = vm.createContext({
    EMUER_V2_API: 'https://x', Number, Array, String, Set, encodeURIComponent,
    wsCanSign: () => true, wsOpenShop: () => {},
    wsAccount: () => '0xme',
    wsHeaders: async () => ({}),
    wsBtn: () => ({ set hidden(v) { seen.hidden = v; } }),
    wsHideClaim: (why) => { seen.hidden = true; seen.why = why; },
    wsClaimLabel: (t) => { seen.label = t; },
    wsClaim: () => {},
    document: { getElementById: () => null },
    fetch: async () => ({ ok: true, status: 200,
      json: async () => ({ rewards: [{ claimId: '0xa', amount: 100 }] }) })
  });
  vm.runInContext(SEG + '\nglobalThis.__wsDone = wsDone;', ctx);
  ctx.__wsDone.add('0xa');
  await ctx.wsRewards();
  assert.equal(seen.hidden, true, '受け取り済みのものを押せてしまいます');
  assert.ok(String(seen.why).indexOf('ありません') >= 0);
  assert.equal(seen.label, null);
});

test('覚えていないぶんは、これまでどおり出す', async () => {
  const SEG = SRC.slice(SRC.indexOf('const wsDone=new Set();'),
                        SRC.indexOf('async function wsClaim(row){'));
  const seen = { label: null };
  const ctx = vm.createContext({
    EMUER_V2_API: 'https://x', Number, Array, String, Set, encodeURIComponent,
    wsCanSign: () => true, wsOpenShop: () => {},
    wsAccount: () => '0xme',
    wsHeaders: async () => ({}),
    wsBtn: () => ({ set hidden(v) {} }),
    wsHideClaim: () => {},
    wsClaimLabel: (t) => { seen.label = t; },
    wsClaim: () => {},
    document: { getElementById: () => null },
    fetch: async () => ({ ok: true, status: 200,
      json: async () => ({ rewards: [{ claimId: '0xa', amount: 100 }, { claimId: '0xb', amount: 100 }] }) })
  });
  vm.runInContext(SEG + '\nglobalThis.__wsDone = wsDone;', ctx);
  ctx.__wsDone.add('0xa');
  await ctx.wsRewards();
  assert.ok(String(seen.label).indexOf('100 EMUER') >= 0, '残りの額が違います：' + seen.label);
  assert.ok(String(seen.label).indexOf('件') < 0, '1件なのに件数を出しています');
});

/* ───────── 毎日のぶん（+1 EMUER） ─────────

   10/5、一度受け取ったあと二度目が受け取れなかった。
   受け取りの modal は「受け取り待ちの報酬はありません。」と出る。
   これは嘘ではない。活動でたまる報酬（/rewards）は本当に空だった。

   毎日のぶんは別の作りで、押したときに作られる。押す前は一覧に出ない。
   そしてその「押す場所」が、どこにも無かった。

     emuLoginBonusBtn を読むところ … 5か所
     id="emuLoginBonusBtn" を作るところ … 0か所

   読むだけで作っていないので、毎日のぶんは画面から永久に受け取れない。
   実在する modal の中（#wsLogin）へ移した。 */

test('毎日のぶんのボタンが、modal の中に置いてある', () => {
  assert.ok(SRC.indexOf('id="wsLogin"') > 0, 'modal に #wsLogin がありません');
  /* 一覧のボタン（#wsClaim）より前に出す。活動の報酬が空でも、
     毎日のぶんは受け取れることが先に目に入るように。 */
  assert.ok(SRC.indexOf('id="wsLogin"') < SRC.indexOf('id="wsClaim"'),
    '毎日のぶんが、一覧のボタンより後ろにあります');
});

test('毎日のぶんの行き先が、作られていない id を指していない', () => {
  const line = SRC.slice(SRC.indexOf('const wsLoginBtn='),
                         SRC.indexOf('\n', SRC.indexOf('const wsLoginBtn=')));
  assert.ok(line.indexOf('wsLogin') > 0, '#wsLogin を指していません');
  assert.ok(line.indexOf('emuLoginBonusBtn') < 0,
    '作られていない id（emuLoginBonusBtn）に戻っています');
});

test('どのファイルも、作られていない id を新しく掴みにいかない', () => {
  /* この id を作る側が1つも無いことを、まず確かめる。
     作られたなら、この試験は役目を終えるので書き直してよい。 */
  const files = ['frontend/public/index.html', 'frontend/public/wallet-success-ui.js',
                 'frontend/public/emuer-v2-public-copy.js'];
  const made = files.some(f =>
    fs.readFileSync(path.join(root, f), 'utf8').indexOf('id="emuLoginBonusBtn"') >= 0);
  assert.equal(made, false, 'id が作られました。この試験を書き直してください');
  /* 作られていないのだから、modal の毎日のぶんがそれを掴んではいけない。 */
  assert.ok(SRC.indexOf('wsLoginBtn=()=>document.getElementById("wsLogin")') > 0);
});

test('modal を開いたら、毎日のぶんも読む', () => {
  const open = SRC.slice(SRC.indexOf('async function showWalletSuccessModal'),
                         SRC.indexOf('function closeWalletSuccessAndStart'));
  assert.ok(open.indexOf('wsDaily()') > 0, '毎日のぶんを読んでいません');
  assert.ok(open.indexOf('wsRewards()') > 0, '活動の報酬を読んでいません');
});

test('サーバーが返す欄の名前（claimedToday）を見ている', () => {
  /* サーバーは claimedToday を返す。claimed を見ていたので、
     受け取り済みでも「受け取れます」と出ていた。 */
  const daily = SRC.slice(SRC.indexOf('async function wsDaily()'),
                          SRC.indexOf('async function wsRewards()'));
  assert.ok(daily.indexOf('d.claimedToday') > 0, 'claimedToday を見ていません');
  assert.ok(daily.indexOf('d.claimed)') < 0, '古い欄名（claimed）が残っています');

  /* 写しのほう（emuer-v2-public-copy.js）にも同じ処理があったが、
     旧ログボを消したときに一緒に消した。読むのはここ1か所だけ。 */
  const copy = fs.readFileSync(path.join(root, 'frontend/public/emuer-v2-public-copy.js'), 'utf8');
  assert.ok(copy.indexOf('daily/login/status') < 0, '読むところが2か所に戻っています');

  const api = fs.readFileSync(path.join(root, 'backend/emuer-v2/router.js'), 'utf8');
  assert.match(api, /claimedToday: reward\.exists/, 'サーバーの返す欄が変わっています');
});

test('毎日のぶんを受け取ったら、一覧から外す', () => {
  /* 受け取ると、そのぶんが「待っている報酬」として一覧に出る。
     外さないと、すぐ下に同じものが出て、押すと鎖が ClaimUnavailable を返す。 */
  const claim = SRC.slice(SRC.indexOf('async function claimEmuV2LoginReward()'));
  assert.ok(claim.indexOf('wsDone.add(') > 0, '受け取ったぶんを外していません');
  assert.ok(claim.indexOf('emuerV2RefreshBalance') > 0, 'ページの残高を直していません');
  assert.ok(claim.indexOf('wsBalance(') > 0, 'modal の残高を直していません');
});

test('活動の報酬が空でも、毎日のぶんがあるなら言い切らない', () => {
  const list = SRC.slice(SRC.indexOf('async function wsRewards()'),
                         SRC.indexOf('async function wsClaim('));
  assert.ok(list.indexOf('活動でたまった報酬は、いまはありません。') > 0,
    '毎日のぶんがあるときの言い方がありません');
  assert.ok(list.indexOf('受け取り待ちの報酬はありません。') > 0,
    '本当に何も無いときの言い方が消えています');
});

test('サーバーは、中の鍵を外に出さない', () => {
  /* date に key.split(":") を使っていた。鍵は JSON の配列でコロンを含まず、
     切れずに鍵がまるごと返っていた。 */
  const api = fs.readFileSync(path.join(root, 'backend/emuer-v2/router.js'), 'utf8');
  assert.ok(api.indexOf('key.split(":").pop()') < 0, '鍵がそのまま返っています');
  /* 11/28 挑戦納めカレンダーで、今日の日付を today に入れてから返す形にした（額も同じ日で引くため）。返すのは日付だけなのは同じ */
  /* 12/1：12月は、あいだで今月の受け取り日数・連続日数（month）を数えてから返す。返すのは日付と数だけ（鍵は返さない） */
  assert.match(api, /const today = policy\.dayKey\(Date\.now\(\)\);[\s\S]{0,1400}?return res\.json\(\{ claimedToday: reward\.exists, date: today,/);
  assert.match(api, /month = \{ claimedDays: [^}]*streak, earned: [^}]*max: 1000 \}/);
});

/* ───────── 旧ログインボーナスを消したこと ─────────

   オフチェーンの +0.5 EMUER と、その前の v1 コントラクト版。
   どちらも押す場所（ボタンの要素）が作られていなかったので、
   一度も動いていない。2026-10-05、オーナーの指示で全部消した。

   台帳（emuer_offchain）の loginBalance は消していない。
   受け取った方の残高なので、そのまま残す。 */

test('旧ログインボーナスの処理が、画面から消えている', () => {
  ['claimEmuLoginBonus', 'updateEmuLoginBonusUI', 'refreshEmuLoginBonusStatus',
   'emuLoginBonusClaimedToday', 'EMU_LOGIN_BONUS_AMOUNT', '_emuLbAddr', '_emuLbUid',
   'handleLoginBonus', 'checkNextBonusTime', 'updateBonusCountdown'].forEach(name => {
    /* 説明のコメントに名前が出るのはよい。関数として書いてあるのが困る。 */
    assert.doesNotMatch(INDEX, new RegExp('function\\s+' + name + '\\s*\\('),
      name + ' が残っています');
    assert.doesNotMatch(INDEX, new RegExp('\\b' + name + '\\s*\\(\\)\\s*;'),
      name + ' を呼ぶところが残っています');
  });
});

test('旧ログインボーナスの窓口が、サーバーから消えている', () => {
  const api = fs.readFileSync(path.join(root, 'backend/server.js'), 'utf8');
  assert.doesNotMatch(api, /app\.(get|post)\("\/api\/emuer\/login-bonus/,
    '窓口が残っています');
  assert.doesNotMatch(api, /const EMU_LOGIN_BONUS\s*=/, '額の定数が残っています');
});

test('受け取った方の残高（loginBalance）は消していない', () => {
  /* 配るのをやめただけ。すでに積まれているぶんは、照合バッチが
     これまでどおり読んで balance に足すこと。 */
  const api = fs.readFileSync(path.join(root, 'backend/server.js'), 'utf8');
  assert.match(api, /const loginBalance = Number\(ex\.loginBalance\) \|\| 0;/,
    '台帳から読むところが消えています');
  /* 応援・協賛・投票（11/10）で、受け取った分（giftIn）と使った分（giftOut）が式に加わった。 */
  assert.match(api, /const balance = bountyBalance \+ reactionBalance \+ loginBalance \+ giftIn - spentBounty - giftOut;/,
    'balance の計算から loginBalance が外れています');
});

test('まだ換えていない分の表示は残っている', () => {
  /* 旧ログボと同じ場所に書いてあったが別物。「EMUERに変換」の入口として要る。 */
  assert.match(INDEX, /function updateEmuOffchainNote\(balance\)/, '関数が消えています');
  assert.match(INDEX, /updateEmuOffchainNote\(pair\.unconverted\)/, '呼ぶところが消えています');
  const i18n = fs.readFileSync(path.join(root, 'frontend/public/emu-i18n.js'), 'utf8');
  assert.match(i18n, /"lb\.unconverted":/, '言葉が消えています');
});

test('使わなくなった言葉は、辞書からも消えている', () => {
  const i18n = fs.readFileSync(path.join(root, 'frontend/public/emu-i18n.js'), 'utf8');
  ['lb.title', 'lb.note', 'lb.claim', 'lb.claimed', 'lb.tomorrow',
   'lb.claimedElsewhere', 'lb.toastGot', 'lb.toastAlready',
   'lb.needWallet', 'lb.failed'].forEach(k => {
    assert.ok(i18n.indexOf('"' + k + '"') < 0, k + ' が辞書に残っています');
    assert.ok(INDEX.indexOf(k) < 0, k + ' を画面がまだ指しています');
  });
});

test('ウォレットの札の見張りが、死んだ行で止まらない', () => {
  /* もとは emuLoginBonusRow を先に見張っていて、その行が無いので
     関数がそこで抜け、下のウォレットの見張りまで動いていなかった。 */
  const copy = fs.readFileSync(path.join(root, 'frontend/public/emuer-v2-public-copy.js'), 'utf8');
  const fn = copy.slice(copy.indexOf('function observeLegacyWrites()'),
                        copy.indexOf('async function start()'));
  assert.ok(fn, 'observeLegacyWrites が見つかりません');
  assert.ok(fn.indexOf('emuLoginBonusRow') < 0, '死んだ行をまだ見張っています');
  assert.ok(fn.indexOf('#emuValueProfile .eth-wallet-card') > 0,
    'ウォレットの札の見張りが消えています');
});
