'use strict';
/* 本番の入口（ログイン・パスポート発行・City・パスポートの本）。backend/server.js の中で動く。
   - 環境変数 SCHOOLPARK_ENTRY_ORIGIN（例 https://emu-for-schoolpark.vercel.app）を入れるまで何も始めない。消せば元に戻る。
   - 画面と手続きは、確認用の 3443 で試験しているもの（protected-preview.cjs・setup-service.cjs）と同じ。ここは本番の記録へのつなぎだけ。
   - サーバーは資産を動かさない。利用者の鍵を受け取らない・持たない。第二弾の販売は、SCHOOLPARK_PASS2_SALE=hand を入れ、SCHOOLPARK_ENTRY_FROM の時刻になるまで「準備中」。
     hand = 支払いのあと、運営が自分の OpenSea から送る（2026-12-27 創業者「A で行く」）。サーバーは Polygon を読んで届いたことを確かめるだけ。 */
const crypto = require('node:crypto'), path = require('node:path'), fs = require('node:fs');
const PATHS = /^\/(?:entry(?:\/|$)|staging\/|city(?:$|-app\/|-emu\/)|hud\/|login\/?$|(?:passport|wallet|pay|pass-orders)$|pass-orders\.js$|webauthn\.js$|preview-client\.js$|app\.css$|city-shell\.css$|fonts\.css$|js\/(?:city-shell|wallet-balances)\.js$|fonts\/|assets\/(?:brand|ehon)\/|api\/phase02\/|api\/setup\/me$)/;
const SCREENS = require('./emu-test/screens.cjs');

function liveOrigin(env) {
  const raw = String(env.SCHOOLPARK_ENTRY_ORIGIN || '').trim();
  if (!raw) return '';
  const u = new URL(raw), local = u.protocol === 'http:' && u.hostname === 'localhost' && Boolean(env.FIRESTORE_EMULATOR_HOST);   // この PC の試験だけ
  if (u.protocol !== 'https:' && !local || u.pathname !== '/' || u.search || u.hash) throw Error('SCHOOLPARK_ENTRY_ORIGIN_INVALID');
  return u.origin;
}

const WEBHOOK = '/api/phase02/stable-webhook';
function saleFor({ ethers, provider, assets }) {
  const { TREASURY } = require('../../backend/mitemiru');
  return require('./hand-sale.cjs').handSale({ ethers, provider, contract: assets[0].contract, holder: TREASURY, ids: assets.map(a => Number(a.tokenId)).filter(id => id !== 4), held: assets.map(a => Number(a.tokenId)) });   // No.4 は販売済み
}

function createLive({ db, firebaseAdmin, identity, ethers, env = process.env, ownerAddresses, rateLimit, integrationBuild, shop, access = async () => ({ usable: null }) }) {
  const origin = liveOrigin(env); if (!origin) return null;
  const auth = firebaseAdmin.auth(), emulator = Boolean(env.FIRESTORE_EMULATOR_HOST);
  const { createProtectedHandler, readFirebaseWebConfig, OWNER_ADDRESSES } = require('./protected-preview.cjs');
  const { memberAdapters } = require('./existing-auth.cjs');
  const store = require('../../backend/phase02/auth-state').authState(db);
  // この PC の試験用データベースのときだけ、Polygon の読み取り口とすてぶるペイを代役に替えられる（emu-test/live-sale.cjs）
  const provider = emulator && createLive.testProvider ? createLive.testProvider(ethers) : new ethers.providers.StaticJsonRpcProvider({ url: env.POLYGON_RPC_URL || 'https://polygon-bor-rpc.publicnode.com', timeout: 12000 }, { name: 'matic', chainId: 137 });
  const member = memberAdapters({ db, auth, env, provider });
  const firebaseConfig = readFirebaseWebConfig(fs.readFileSync(path.join(__dirname, '../../frontend/public/index.html'), 'utf8'));
  const lineChannelId = env.LINE_CHANNEL_ID, lineRedirectUri = env.SCHOOLPARK_LINE_REDIRECT_URI || '';   // LINE Developers に登録したものだけ。未設定なら LINE は「準備中」
  const { verifyLineCode } = require('../../backend/line-verify');
  const walletCheck = require('../../backend/wallet-signature').createWalletSignatureVerifier({ ethers, provider });

  // 新しく発行する人
  const proofs = { take: code => store.consume('entry-proof', code) };
  const { chainReader } = require('../../backend/phase02/chain-reader');
  const chain = chainReader(ethers, provider, require('../../backend/phase02/confirmed-pass-registry.json'));
  const requests = require('../../backend/phase02/applications').applications(db, { migrationStart: require('../../backend/phase02/founder-policy').MIGRATION_START });
  const stablePay = require('./stable-pay.cjs'), pass2 = require('../../backend/phase02/confirmed-pass-registry.json').assets.filter(a => /^second-/.test(a.id));
  const sale = env.SCHOOLPARK_PASS2_SALE === 'hand' ? saleFor({ ethers, provider, assets: pass2 }) : null;
  /* 第二弾を売ってよい時刻か（注文のたびに見るので、再起動は要らない）。SCHOOLPARK_ENTRY_FROM が無い・読めないときは売らない（/ の切り替えの「無ければすぐ」とは違う） */
  const now = emulator && createLive.testNow || Date.now, saleFrom = require('../../frontend/entry-rules.cjs').when(env.SCHOOLPARK_ENTRY_FROM), saleOpen = spid => Boolean(sale) && Number.isFinite(saleFrom) && (now() >= saleFrom || early.has(spid || buyer.getStore() || ''));
  /* 公開の前に、運営が自分で買って確かめるための人（2026-12-30 創業者「公式パスを買えるか、今日確認する」）。SCHOOLPARK_PASS2_EARLY に SchoolPark ID を入れた人だけ。入れなければ誰もいない。本物のお支払いになる */
  const early = new Set(String(env.SCHOOLPARK_PASS2_EARLY || '').split(/[\s,]+/).filter(v => /^SP-[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/.test(v))), buyer = new (require('node:async_hooks').AsyncLocalStorage)();
  if (sale && !Number.isFinite(saleFrom)) console.error('SCHOOLPARK_ENTRY_FROM が無いか読めないので、第二弾は売りません。2027-01-01T14:12:00+09:00 の形で入れてください');
  const setup = require('./setup-service.cjs').createSetup({ auth, db, identity, requests, chain, readBalances: member.readBalances, proofs, sale, live: { origin, saleOpen, stable: !sale ? null : emulator ? createLive.testStable || null : stablePay.liveClient(env) } });
  const shopRouter = shop ? shop(async (req, res, next) => {
    try {
      const s = await setup.session(req), { addresses } = await require('../../backend/phase02/owner-wallets').ownerWallets(identity, s.spid);
      const preferred = (await db.collection('phase02_preferences').doc(s.spid).get()).get('paymentSource');
      req.identity = { uid: s.uid, walletAddress: addresses.includes(preferred) ? preferred : '', account: {} }; next();
    } catch { res.status(401).json({ error: 'login_required' }); }
  }, saleOpen) : null;
  const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
  async function staging(req, res) {
    const full = req.url, tail = full.slice('/staging'.length), p = tail.split('?')[0];
    if (/^\/api\/setup\/[a-z-]+$/.test(p)) { req.url = p; try { return await setup.http(req, res); } finally { req.url = full; } }
    if (p === '/api/phase02/emu/access' && req.method === 'GET' || p === '/api/phase02/emu/open' && req.method === 'POST') {   // 新しく発行した人の分。前からの会員の分は protected-preview.cjs
      try {
        if (req.method === 'POST' && req.headers.origin !== origin) return send(res, 403, { error: 'wrong_origin' });
        const who = await setup.session(req);
        if (req.method === 'GET') return send(res, 200, { usable: await emu.access(who.uid) });
        return send(res, 200, { url: await emu.open(personOfUid(who.uid, who.spid), String(req.body?.screen || '')) });
      } catch (e) { return send(res, e.message === 'BAD_SCREEN' ? 400 : e.status || 503, { error: e.status ? e.message : 'check_failed' }); }
    }
    const s = /^\/api\/phase02\/shop(\/(?:orders|products|orders\/[a-f0-9]{40}\/(?:confirm|cancel)))$/.exec(p);
    if (s) {
      if (req.body?.productId !== undefined && typeof req.body.productId !== 'string') return send(res, 400, { error: 'bad_request' });
      if (!shopRouter) return send(res, 503, { error: 'shop_unavailable' });
      const spid = early.size && now() < saleFrom ? await setup.session(req).then(v => v.spid, () => '') : '';
      if (s[1] === '/orders' && req.method === 'POST' && /pass2-no-/.test(String(req.body?.productId || '')) && !saleOpen(spid)) return send(res, 409, { error: 'SALE_NOT_OPEN' });
      const item = s[1] === '/orders' && req.method === 'POST' && /^pass2-no-(\d{1,2})$/.exec(String(req.body?.productId || ''));
      if (item) { try { if (req.headers.origin !== origin) return send(res, 403, { error: 'wrong_origin' }); await setup.canBuy(req, Number(item[1])); } catch (e) { return send(res, e.status || 503, { error: e.status ? e.message : 'shop_unavailable' }); } }
      req.url = s[1]; res.setHeader('Cache-Control', 'no-store');
      return buyer.run(spid, () => shopRouter(req, res, () => { if (!res.headersSent) send(res, 404, { error: 'unknown_route' }); }));
    }
    return send(res, 404, { error: 'unknown_route' });
  }
  Object.assign(staging, {
    async prove(v) { const code = crypto.randomBytes(32).toString('base64url'); await store.create('entry-proof', code, { uid: v.uid, provider: v.provider, bind: v.bind, member: v.member === true, ...(v.self === true ? { self: true, issued: v.issued } : {}), spid: v.spid || null, expires: Date.now() + 120000 }); return code; },
    async city(op, data) { if (op === 'redeem') return setup.redeemCityTicket(data.ticket); if (op === 'pass') return setup.passOf(data.spid); if (op === 'pass-orders') return setup.passOrders('', data.delay); if (op === 'pass-holders') return setup.passHolders(data); throw Error('bad_city_op'); },
    async quest(spid, body, who, op, v) {
      try { return { state: await require('./city-actions.cjs').run(db, op, { ...who, spid }, body, { v: String(v || '').slice(0, 40) }) }; }
      catch (e) { throw e.status || !/^[a-z_]{3,40}$/.test(e.message || '') ? e : Object.assign(e, { status: 409 }); }   // 決まりで断ったもの
    }
  });

  /* 今の Emu を開けるのは、公式パスのある人だけ（閉める日時の前は、ログインした人みんな）。証明（passport・effort）・契約の管理（billing）・Emu Inquiry OS（inquiry）は、パスポートのある人みんな */
  const FREE_SCREENS = new Set(['passport', 'effort', 'billing', 'inquiry']), personOfUid = (uid, spid) => { const provider = /^(wallet|line|passkey):/.exec(uid)?.[1] || 'google'; return { uid, spid, provider, address: provider === 'wallet' ? uid.slice(7) : undefined }; };
  async function mayOpen(uid, screen) {
    if (FREE_SCREENS.has(screen)) return;
    const { usable } = await access(uid); if (usable === true) return;
    throw usable === null ? Object.assign(Error('check_failed'), { status: 503 }) : Object.assign(Error('pass_required'), { status: 403 });
  }
  // 今の Emu を City の中で、同じ人のまま開く。券は 1 回だけ・60 秒
  const custom = p => auth.createCustomToken(p.uid, p.provider === 'wallet' ? { provider: 'wallet', address: p.address } : { provider: p.provider });
  const tokens = new Map();
  async function idToken(p) {
    const kept = tokens.get(p.uid); if (kept && kept.exp > Date.now()) return kept.token;
    const base = emulator ? 'http://127.0.0.1:9099/identitytoolkit.googleapis.com' : 'https://identitytoolkit.googleapis.com';
    const r = await fetch(`${base}/v1/accounts:signInWithCustomToken?key=${encodeURIComponent(firebaseConfig.apiKey)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: await custom(p), returnSecureToken: true }), signal: AbortSignal.timeout(15000) });
    const j = await r.json(); if (!r.ok || !j.idToken) throw Error('SIGNIN_FAILED');
    if (tokens.size > 2000) tokens.clear(); tokens.set(p.uid, { token: j.idToken, exp: Date.now() + 45 * 60000 }); return j.idToken;
  }
  const emu = {
    access: async uid => (await access(uid)).usable,
    awake: () => fetch('https://emu-inquiry-os.onrender.com/healthz', { signal: AbortSignal.timeout(25000), redirect: 'error' }).then(r => r.ok, () => false),   // Emu Inquiry OS が起きているか。眠っていれば、これで起きる
    async open(person, screen) {
      if (!SCREENS.has(screen) && !FREE_SCREENS.has(screen)) throw Error('BAD_SCREEN');
      await mayOpen(person.uid, screen);
      const code = crypto.randomBytes(32).toString('base64url');
      await store.create('entry-emu', code, { uid: person.uid, provider: person.provider, address: person.address || '', spid: person.spid || '', screen, expires: Date.now() + 60000 });
      return `${origin}/city-emu/enter?t=${code}&open=${screen}`;
    },
    // 冷蔵庫くんの会話と「頼む」: このサーバーの今の受け口（/api/reizo・/api/economy）を、本人として呼ぶ。決めるのは今の Emu のサーバー
    async ask(person, body) {
      const self = `http://127.0.0.1:${env.PORT || 3000}`, e = body && body.economy;
      const target = body === 'config' ? ['GET', '/api/reizo/config'] : e ? [e.method, '/api/economy' + e.path, e.body] : ['POST', '/api/reizo/chat', body];
      const r = await fetch(self + target[1], { method: target[0], headers: { 'content-type': 'application/json', ...(body === 'config' ? {} : { authorization: 'Bearer ' + await idToken(person) }) }, body: target[0] === 'POST' ? JSON.stringify(target[2] || {}) : undefined, signal: AbortSignal.timeout(35000) });
      const j = await r.json().catch(() => ({}));
      return { status: r.status, body: body === 'config' || e ? j : r.ok ? { reply: String(j.reply || '').slice(0, 700) } : { category: String(j.category || 'unavailable').slice(0, 40) } };
    }
  };
  async function emuPage(req, res, url) {
    if (req.method !== 'GET') return send(res, 405, { error: 'method' });
    const js = { '/city-emu/enter.js': 'enter.live.js' }[url.pathname];
    if (js) { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); return res.end(fs.readFileSync(path.join(__dirname, 'emu-test', js))); }
    const page = (status, data, text) => { res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; script-src 'self' https://www.gstatic.com; style-src 'unsafe-inline'; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com" + (emulator ? ' http://127.0.0.1:9099' : '') + "; frame-ancestors 'self'; base-uri 'none'; form-action 'none'" });
      res.end(`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Emu forS</title><body style="margin:0;background:#FBF5E9;color:#3B2417;font:16px sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center"><div><p id="m" style="padding:0 16px">${text}</p><div id="b" hidden style="padding:0 16px 16px"><dl style="margin:0 auto 18px;max-width:440px;text-align:left;line-height:1.7;overflow-wrap:anywhere"><dt style="font-size:13px">いま Emu forS に入っている人</dt><dd id="was" style="margin:0 0 10px;font-weight:700"></dd><dt style="font-size:13px">これから開くパスポート</dt><dd id="next" style="margin:0;font-weight:700"></dd></dl><button id="yes" style="font:inherit;padding:10px 18px;min-height:44px">このパスポートの人に切り替えて開く</button><p style="margin:12px 0 0"><button id="no" style="font:inherit;padding:10px 18px;min-height:44px">切り替えずに戻る</button></p></div></div>${data ? `<script id="d" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script type="module" src="/city-emu/enter.js"></script>` : ''}</body></html>`); };
    const config = { ...firebaseConfig, emulator };
    if (url.pathname === '/city-emu/leave') return page(200, { leave: true, config }, 'ログアウトしています…');
    if (url.pathname !== '/city-emu/enter') return send(res, 404, { error: 'unknown_route' });
    const p = await store.consume('entry-emu', url.searchParams.get('t')); if (!p) return page(403, null, 'この入口は期限切れです。City に戻って、もう一度開いてください。');
    return page(200, { token: await custom(p), uid: p.uid, spid: p.spid || '', provider: p.provider, open: p.screen, ...(p.screen === 'billing' ? { go: '/membership.html#plan' } : p.screen === 'inquiry' ? { go: 'https://emu-inquiry-os.onrender.com/' } : {}), config }, '開いています…');
  }

  const tutorial = require('../../backend/phase02/tutorial').tutorialStore(db);
  /* City のアバター。SCHOOLPARK_CITY_AVATARS=on のときだけ。1 秒ごとの通信なので、Vercel を通さず、このサーバーへ直接つなぐ */
  const direct = env.RENDER_EXTERNAL_URL || (emulator ? `http://localhost:${env.PORT || 3000}` : ''), avatars = env.SCHOOLPARK_CITY_AVATARS === 'on' && /^https?:\/\/[\w.:-]+$/.test(direct), cityLiveUrl = avatars ? direct.replace(/^http/, 'ws') + '/city-live' : '';
  require('./city-peers.cjs').configure({ on: avatars, url: cityLiveUrl, origin, holding: createLive.testHolding || (sale ? a => sale.holding(a) : null) });
  const handler = createProtectedHandler({
    cityLiveUrl,
    /* パスポートの中のウォレット（住所だけ）と、鍵の無い住所（LINE・Google・パスキーの番号から計算しただけのもの。ここへ送ると取り出せない） */
    async passportWallet(uid, spid, addresses) {
      const low = a => String(a || '').toLowerCase(), own = (addresses || []).map(low), record = await identity.readIdentity(spid);
      const inner = low((await db.collection('phase02_preferences').doc(spid).get()).get('innerWallet')), { deriveAddress } = require('../../backend/verified-platform');
      const signed = new Set((record?.links || []).filter(l => l?.kind === 'wallet').map(l => low(l.subject)));
      const keyless = (record?.links || []).filter(l => l?.kind === 'fb' && l.subject && !/^wallet:/.test(l.subject)).map(l => low(deriveAddress(l.subject))).filter(a => !signed.has(a));
      return { innerWallet: inner && signed.has(inner) && !keyless.includes(inner) ? inner : null, keyless: own.filter(a => keyless.includes(a)) };
    },
    ...member, readExisting: member.readExisting, firebaseConfig, publicOrigin: origin, entry: true, googleLink: true, staging, get sale() { return saleOpen(); }, saleTo: async (req, spid) => early.size > 0 && (saleOpen(spid) || await setup.session(req).then(v => saleOpen(v.spid), () => false)), get saleIn() { return sale && Number.isFinite(saleFrom) ? Math.max(0, saleFrom - now()) : null; }, emuTest: emu, get integrationBuild() { return integrationBuild(); },
    library: null, ownerAddresses: ownerAddresses || OWNER_ADDRESSES,
    lineChannelId, lineRedirectUri, lineReady: Boolean(lineChannelId && lineRedirectUri && env.LINE_CHANNEL_SECRET),
    missingLine: lineRedirectUri ? [] : ['SCHOOLPARK_LINE_REDIRECT_URI'],
    verifyLine: input => verifyLineCode({ ...input, channelId: lineChannelId, channelSecret: env.LINE_CHANNEL_SECRET }), verifyWallet: walletCheck,
    passkeys: require('./member-passkeys.cjs').memberPasskeys(db),
    live: { origin, store, tutorials: { async view(id) { const t = await tutorial.read(id); return { firstVisit: t.firstVisit, tutorialStep: t.step }; }, async apply(id, m) { return { saved: await tutorial.save(id, m) }; } } }
  });
  /* 回数の上限は 1 人ごと（2026-12-29）。画面は Vercel を通って来るので、req.ip だけだと、大勢が同じ住所に見えて 14:12 にまとめて止まる。
     はじめの住所は書きかえて送れるので、つないで来た住所ごとの大きな上限も重ねる。1 回のログインは 3〜5 回分 */
  const first = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim().slice(0, 45);
  const limit = (key, each, all) => { if (!rateLimit) return (q, r, n) => n(); const a = rateLimit({ windowMs: 60000, max: all, key: key + '-all', by: req => 'ip:' + req.ip }), b = rateLimit({ windowMs: 60000, max: each, key, by: first }); return (q, r, n) => a(q, r, () => b(q, r, n)); };
  const writes = limit('entry-write', 60, 1200), signin = limit('entry-signin', 30, 600);
  return function live(req, res, next) {
    if (req.path === WEBHOOK) {   // すてぶるペイのお知らせ。生の本文で署名を確かめる（server.js は、ここだけ JSON にしない）
      if (req.method !== 'POST' || !sale) return send(res, 404, { error: 'unknown_route' });
      const parts = []; let size = 0; req.on('data', c => { size += c.length; if (size <= 65536) parts.push(c); });
      req.on('error', () => {}); req.on('end', () => (size > 65536 ? Promise.resolve(413) : stablePay.webhook({ raw: Buffer.concat(parts), header: req.headers['stbl-pay-signature'], secret: String(env.SCHOOLPARK_STBLPAY_WEBHOOK_SECRET || '').trim(), notified: setup.stableNotified })).then(st => send(res, st, { ok: st === 200 }), () => send(res, 503, { ok: false })));
      return;
    }
    if (!PATHS.test(req.path)) return next();
    const run = () => {
      const url = new URL(req.originalUrl, origin); req.url = url.pathname + url.search;
      if (req.path === '/entry') return res.redirect(302, '/entry/');
      if (req.path === '/entry/' && !/^(?:iframe|frame|empty)$/.test(req.headers['sec-fetch-dest'] || '') && !url.searchParams.has('panel')) res.setHeader('Set-Cookie', require('../../frontend/entry-rules.cjs').CLEAR);   // 入口に来たら「Emuを開く」のしるしを消す
      Promise.resolve(url.pathname.startsWith('/city-emu/') ? emuPage(req, res, url) : handler(req, res)).catch(error => { console.error('入口:', url.pathname, error.message); if (!res.headersSent) send(res, 503, { error: 'ENTRY_UNAVAILABLE' }); else res.end(); });
    };
    if (req.method === 'GET' || req.method === 'HEAD') return run();
    return (/(?:login|nonce|start|options|finish|embedded|firebase-token)$/.test(req.path) ? signin : writes)(req, res, run);
  };
}
module.exports = { createLive, liveOrigin, PATHS, WEBHOOK };
