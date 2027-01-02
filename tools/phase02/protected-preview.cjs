'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');
const { createAccess } = require('../../backend/phase02/access');
const { isOperator } = require('../../backend/phase02/hexa-approval');
const { quoteJpyc, planPayOutcome } = require('../../backend/phase02/pay-connector');
const { requestEmbeddedWallet } = require('../../backend/phase02/crossmint-wallet');
const { DECIDED_RETURN_ADDRESS, decidedReturnConfig, reviewPassReturn } = require('../../backend/phase02/return-destination');
const { verifyFirebaseIdToken } = require('../../backend/phase02/firebase-id-token');
const { cityRoute } = require('./city-shell.cjs');
const { serveWeb, serveSound, SOUND } = require('./web-assets.cjs');
const { createTutorialStore } = require('../../backend/phase02/tutorial-store');

const PROJECT_ID = 'emusch-2a111';
const CROSSMINT_KEY_FILE = process.env.CROSSMINT_CLIENT_KEY_FILE
  || '/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215/crossmint-client-key';

function readCrossmintClientKey() {
  const fromEnv = typeof process.env.CROSSMINT_CLIENT_KEY === 'string' ? process.env.CROSSMINT_CLIENT_KEY.trim() : '';
  if (fromEnv) return fromEnv;
  try { return fs.readFileSync(CROSSMINT_KEY_FILE, 'utf8').trim(); }
  catch { return ''; }
}

function readFirebaseWebConfig(html) {
  const at = String(html || '').indexOf(`projectId: "${PROJECT_ID}"`);
  if (at < 0) return null;
  const window = html.slice(Math.max(0, at - 500), at);
  const apiKey = window.match(/apiKey:\s*"([^"]+)"/)?.[1];
  if (!apiKey) return null;
  return { apiKey, authDomain: `${PROJECT_ID}.firebaseapp.com`, projectId: PROJECT_ID };
}

function stringField(doc, name) {
  const value = doc && doc.fields && doc.fields[name] && doc.fields[name].stringValue;
  return typeof value === 'string' ? value : '';
}

function firestoreDocument(projectId, collection, id) {
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collection}/${encodeURIComponent(id)}`;
}

function createLiveReaders(fetchImpl = fetch) {
  return {
    async readAccount(idToken, uid) {
      const res = await fetchImpl(firestoreDocument(PROJECT_ID, 'ches_verified_accounts', uid), {
        headers: { authorization: `Bearer ${idToken}` }
      });
      if (res.status === 403 || res.status === 404) return null;
      if (!res.ok) throw new Error('account_unreadable');
      const doc = await res.json();
      const passportId = stringField(doc, 'spid');
      if (!/^SP-[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(passportId)) return null;
      // Never treat the legacy copy as the canonical Passport record.
      const canonicalRes = await fetchImpl(firestoreDocument(PROJECT_ID, 'sp_identities', passportId), {
        headers: { authorization: `Bearer ${idToken}` }
      });
      if (!canonicalRes.ok) throw new Error('passport_unreadable');
      const canonical = await canonicalRes.json();
      const duplicate = canonical.fields?.duplicateReview;
      if (stringField(canonical, 'spid') !== passportId || stringField(canonical, 'status') !== 'active' ||
          (duplicate && duplicate.booleanValue !== false && !Object.hasOwn(duplicate, 'nullValue'))) return null;
      return {
        passportId,
        walletAddress: stringField(doc, 'walletAddress'),
        chesAddress: stringField(doc, 'chesAddress')
      };
    },
    async readLegacy(idToken, addresses) {
      for (const address of addresses) {
        const key = String(address || '').toLowerCase();
        if (!/^0x[0-9a-f]{40}$/.test(key)) continue;
        const res = await fetchImpl(firestoreDocument(PROJECT_ID, 'paid_users', key), {
          headers: { authorization: `Bearer ${idToken}` }
        });
        if (res.status === 200) return true;
      }
      return false;
    }
  };
}

const loginError = (error, fallback) => ['EXISTING_PASSPORT_REQUIRED','IDENTITY_REVIEW_REQUIRED'].includes(error.message) ? error.message : fallback;

// server.js の運営ウォレットと同じ（大階段で催しを始められる人。確認用の画面だけで使う）
/* 運営のウォレット。今の Emu の運営の一覧（backend/server.js の SP_OWNER_ADDRESSES）と同じ 4 つ。
   2026-12-29 創業者の確認 P3: PC の運営ウォレットが抜けていて「送る公式パス」が出なかった */
const OWNER_ADDRESSES = ['0x66a676fdb1d45914472d3e0b53c75c8d0cfd2a98', '0x8ab838ebb2e3bf160bc61b7182d348a8500b35f7',
  '0xdcc687c05f130e57597a8525771299a4efb6edf7', '0x195f4478ee3865ee1dd360b79e121c638bdd42ac'];
function createProtectedHandler(deps) {
  const sourceFiles = ['protected-preview.cjs', 'existing-auth.cjs', 'web/preview-client.js', '../../backend/phase02/confirmed-pass-registry.json', '../../backend/phase02/chain-reader.js'];
  const sourceDigest = crypto.createHash('sha256');
  for (const file of sourceFiles) sourceDigest.update(fs.readFileSync(path.join(__dirname, file)));
  const runningSource = sourceDigest.digest('hex');
  let runningCommit = process.env.RENDER_GIT_COMMIT || '';
  if (!runningCommit) try { runningCommit = require('node:child_process').execFileSync('git', ['rev-parse', 'HEAD'], { cwd: __dirname, encoding: 'utf8' }).trim(); }
    catch (error) { if (!deps.live) throw error; }   // 本番では git が無いことがある
  // 本番の入口（live.cjs）: 合言葉の門は無く、ログインと手続きの途中は phase02_auth_state に残す（サーバーが眠っても続けられる）
  const store = deps.live ? deps.live.store : null;
  const sessions = new Map();
  // 本番はログインを 7 日覚える（2026-12-29 創業者「何回もログインになる」。スマホは画面がよく読み直される）。確認環境は今までどおり 30 分
  const STAY = deps.live ? 7 * 86400000 : 30 * 60000, until = verified => deps.live ? Date.now() + STAY : Math.min(verified.expiresAt, Date.now() + STAY);
  const challenges = new Map();
  const tutorials = createTutorialStore();
  const authorize = createAccess({
    currentSession: async (req) => {
      const session = sessionFrom(req);
      if (!session) return null;
      return { uid: session.uid, passportId: session.passportId, expiresAt: session.expiresAt };
    },
    currentPass: async (passportId, uid) => {
      // 隔離環境で新しく発行した人: パスの保有は、入場のたびにテスト用の網で確かめ直す（キャッシュしない）
      if (String(uid).startsWith('staging:')) {
        if (!deps.staging?.city) return null;
        try { const p = await deps.staging.city('pass', { spid: passportId }); return p && p.passportId === passportId ? { passportId, status: p.status, checkedAt: p.checkedAt, expiresAt: p.expiresAt } : null; } catch { return null; }
      }
      if (deps.readExisting) {
        const account = await deps.readExisting(uid);
        if (account.passportId !== passportId) return null;
        return { passportId, status: account.qualificationStatus || (account.legacyRecord ? 'verified' : 'unknown'), checkedAt: Date.now(), expiresAt: Date.now() + 60000 };
      }
      return null;
    },
    currentKyc: async () => null
  });
  // 本番の City の中の機能（何秒かおきに読む）: 公式パスの確認は 1 分だけ覚える
  const passes = new Map();
  const cityGate = createAccess({
    currentSession: async req => { const s = sessionFrom(req); return s ? { uid: s.uid, passportId: s.passportId, expiresAt: s.expiresAt } : null; },
    currentPass: async (passportId, uid) => {
      const key = uid + '|' + passportId, kept = passes.get(key); if (kept && kept.expiresAt > Date.now()) return kept;
      const account = await deps.readExisting(uid); if (account.passportId !== passportId) return null;
      const pass = { passportId, status: account.qualificationStatus, checkedAt: Date.now(), expiresAt: Date.now() + 60000 };
      if (passes.size > 5000) passes.clear(); if (pass.status === 'verified') passes.set(key, pass); return pass;
    },
    currentKyc: async () => null
  });

  // 「はじめから」で発行した人の uid は、セッションの中では staging: を付けて区別している。今の Emu・依頼・本には、もとの uid で渡す
  const uidOf = s => s.staging ? s.uid.slice('staging:'.length) : s.uid;
  const personOf = s => { const uid = uidOf(s), provider = /^(wallet|line|passkey):/.exec(uid)?.[1] || 'google'; return { uid, spid: s.passportId, provider, address: provider === 'wallet' ? uid.slice(7) : undefined }; };
  const walletOf = uid => /^wallet:(0x[0-9a-f]{40})$/.exec(String(uid || ''))?.[1] || '';
  /* 送る公式パス・いま持っている人の一覧（お客さんの名前と送り先が出る）は、運営のウォレットの署名で今回ログインした人だけ（2026-12-28 第1回監査 A1-005）。
     同じパスポートでも、LINE・Google・パスキーで入ったときは開けない */
  const ownerSigned = s => isOwner(s) && s.addresses.some(a => String(a || '').toLowerCase() === s.signedWallet) && (deps.ownerAddresses || OWNER_ADDRESSES).includes(s.signedWallet);
  const ownerGate = s => !isOwner(s) ? 'owner_only' : ownerSigned(s) && Date.now() - s.authTime < 1800000 ? '' : 'owner_wallet_login';
  const isOwner = s => !!s && !s.staging && s.addresses.some(a => (deps.ownerAddresses || OWNER_ADDRESSES).includes(String(a || '').toLowerCase()));   // 運営（第二弾を送る人）
  // 失敗の理由を記録に残す（人・番号・中身は書かない）
  const note = (where, error) => { const m = String(error?.code || error?.message || error); console.error(new Date().toISOString(), where, /^[\w /.:-]{1,80}$/.test(m) && !/SP-|0x|@|passkey|line:/.test(m) ? m : 'error'); };
  const sessionId = req => { const m = String(req.headers.cookie || '').match(/(?:^|; )p02preview=([^;]+)/); try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; } };
  const plain = v => JSON.parse(JSON.stringify(v));   // Firestore は undefined を受け取らない
  async function hydrate(req) {
    const id = sessionId(req); if (!store || !id || sessions.has(id)) return;
    if (sessions.size > 5000) sessions.clear();
    const kept = await store.read('entry-session', id); if (kept && !sessions.has(id)) sessions.set(id, kept);
  }
  async function keep(id, session) { sessions.set(id, session); if (store) await store.create('entry-session', id, plain({ ...session, expires: session.expiresAt })); }
  async function forget(req) { const id = sessionId(req); sessions.delete(id); if (store && id) await store.remove('entry-session', id); }

  function sessionFrom(req) {
    const match = String(req.headers.cookie || '').match(/(?:^|; )p02preview=([^;]+)/);
    if (!match) return null;
    let id;
    try { id = decodeURIComponent(match[1]); } catch { return null; }
    const session = sessions.get(id);
    if (!session || session.expiresAt <= Date.now()) { sessions.delete(id); return null; }
    return session;
  }

  // After one Basic login, a 30-day HttpOnly cookie made from the same password lets this browser in
  // without asking again (browsers forget Basic logins when they close). A changed password invalidates it.
  const gate = () => crypto.createHmac('sha256', String(deps.password || '')).update('p02gate-v1').digest('base64url');
  function remembered(req) {
    const v = /(?:^|; *)p02gate=([A-Za-z0-9_-]{43})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    return !!(v && deps.password) && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(gate()));
  }
  function authorized(req) {
    const header = String(req.headers.authorization || '');
    if (!header.startsWith('Basic ') || !deps.password) return false;
    const given = Buffer.from(header.slice(6), 'base64');
    const expected = Buffer.from(`founder:${deps.password}`);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  }

  function json(res, status, body, extra) {
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(extra || {}) };
    res.writeHead(status, headers);
    res.end(JSON.stringify(body));
  }

  async function readBody(req, limit) {
    if (deps.live && req.body !== undefined) {   // server.js has already parsed the body
      if (!req.body || typeof req.body !== 'object' || JSON.stringify(req.body).length > limit) throw new Error('too_large');
      return req.body;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw new Error('too_large');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }

  // signed: 今回のログインで、そのウォレットの署名を確かめたときだけ、そのアドレス（注文の一覧を開ける運営かどうかに使う）
  async function establish(req, res, verified, account, signed = '') {
    await forget(req);
    for (const [key, value] of sessions) if (value.expiresAt <= Date.now()) sessions.delete(key);
    const id = crypto.randomBytes(24).toString('base64url');
    const addresses = account.addresses || [account.walletAddress, account.chesAddress];
    await keep(id, { authTime: verified.authTime || 0, keyId: verified.keyId, uid: verified.uid, email: verified.email || '', passportId: account.passportId,
      addresses, signedWallet: walletOf(signed), chesAddress: account.chesAddress, operator: !deps.live && isOperator(addresses),
      legacyRecord: account.legacyRecord === true, qualificationSource: account.qualificationSource || 'preview-local',
      expiresAt: until(verified) });
    return json(res, 200, { passportLinked: true, passportId: account.passportId }, {
      'Set-Cookie': `p02preview=${id}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${STAY / 1000}`
    });
  }
  async function challenge(req, res, data) {   // data: 値、または nonce から値を作る関数
    for (const [key, value] of challenges) if (value.expiresAt <= Date.now()) challenges.delete(key);
    if (!store && challenges.size >= 500) throw new Error('AUTH_BUSY');
    const nonce = crypto.randomBytes(24).toString('base64url');
    const browser = crypto.randomBytes(24).toString('base64url');
    const value = { ...(typeof data === 'function' ? data(nonce) : data), browser, expiresAt: Date.now() + 300000 };
    if (store) await store.create('entry-challenge', nonce, plain({ ...value, expires: value.expiresAt })); else challenges.set(nonce, value);
    res.setHeader('Set-Cookie', `p02challenge=${browser}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=300`);
    return nonce;
  }
  async function consume(req, nonce, kind) {
    const value = store ? await store.consume('entry-challenge', nonce) : challenges.get(nonce);
    challenges.delete(nonce);
    const browser = /(?:^|; *)p02challenge=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    if (!value || value.kind !== kind || value.browser !== browser || value.expiresAt <= Date.now()) throw new Error('CHALLENGE_EXPIRED');
    return value;
  }
  // A verified account with no existing Passport may belong to a Passport issued in the isolated
  // environment. Existing members keep the read-only login; nothing is written to production here.
  async function memberOrProof(req, res, body, verified, provider) {
    const bind = typeof body.bind === 'string' && /^[0-9a-f]{64}$/.test(body.bind) ? body.bind : null;
    const link = body.link === true;
    if (link && !bind) throw new Error('CHALLENGE_EXPIRED');
    let account = null, member = false;
    try { account = await deps.readExisting(verified.uid); member = true; }
    catch (error) {
      if (link && error.message === 'IDENTITY_REVIEW_REQUIRED') member = true;
      else if (error.message !== 'EXISTING_PASSPORT_REQUIRED' || !bind || !deps.staging?.prove) throw error;
    }
    if (!link && account) return establish(req, res, verified, account, provider === 'wallet' ? verified.uid : '');
    return json(res, 200, { proof: await deps.staging.prove({ uid: verified.uid, provider, bind, member, spid: account?.passportId || null }) });
  }
  return async function handler(req, res) {
    if (deps.live) {
      await hydrate(req);
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    } else if (authorized(req)) {
      if (!remembered(req)) {
        // Keep the remembered-login cookie alongside any cookie the response sets later.
        const mine = `p02gate=${gate()}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`;
        const add = v => [].concat(v, mine), isCookie = k => /^set-cookie$/i.test(k);
        const setHeader = res.setHeader.bind(res), writeHead = res.writeHead.bind(res);
        res.setHeader = (k, v) => setHeader(k, isCookie(k) ? add(v) : v);
        res.writeHead = (status, ...rest) => {
          const h = rest.find(x => x && typeof x === 'object' && !Array.isArray(x));
          if (h) for (const k of Object.keys(h)) if (isCookie(k)) h[k] = add(h[k]);
          return writeHead(status, ...rest);
        };
        setHeader('Set-Cookie', mine);
      }
    } else if (!remembered(req) && deps.formGate) {
      // 確認専用の公開入口だけ: AI のブラウザは「名前・パスワード」の小窓に入力できないことがあるので、普通の入力欄で合言葉を受ける
      const page = (msg) => { res.writeHead(msg ? 401 : 200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" });
        res.end(`<!doctype html><html lang="ja"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SchoolPark 確認用</title><body style="font-family:sans-serif;background:#f6ecd8;display:grid;place-items:center;min-height:90vh"><form method="post" action="/__gate" style="background:#fffaf0;border:2px solid #3a2a1a;border-radius:14px;padding:24px;max-width:340px;width:90%"><h1 style="font-size:1.2rem">SchoolPark 確認用サイト</h1><p style="font-size:.9rem">確認用の合言葉を入れてください。本物のお金・公式パスは動きません。</p>${msg ? `<p role="alert" style="color:#a33">${msg}</p>` : ''}<label>合言葉<br><input name="password" type="password" autocomplete="current-password" required style="width:100%;font-size:1rem;padding:8px;margin:6px 0 14px"></label><button style="width:100%;padding:10px;font-size:1rem;background:#a5401f;color:#fff;border:0;border-radius:20px">入る</button></form></body></html>`); };
      if (req.method === 'POST' && req.url === '/__gate') {
        let body = ''; for await (const c of req) { body += c; if (body.length > 2000) break; }
        await new Promise(r => setTimeout(r, 800));   // 総当たりを遅くする
        const given = Buffer.from(String(new URLSearchParams(body).get('password') || '').trim()), want = Buffer.from(String(deps.password || ''));
        if (!deps.password || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return page('合言葉が違います。');
        res.writeHead(303, { 'Set-Cookie': `p02gate=${gate()}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=86400`, Location: '/entry/', 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (req.method === 'GET' && !req.url.startsWith('/api/') && !req.url.startsWith('/staging/api/')) return page('');
      return json(res, 401, { error: 'gate_required' });
    } else if (!remembered(req)) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="SchoolPark Preview"', 'Cache-Control': 'no-store' });
      res.end('認証が必要です');
      return;
    }
    const url = req.url.split('?')[0];
    if (deps.formGate && url === '/__gate') {   // もう入れている人が合言葉をもう一度送った（2度押し・戻る・再読み込み）: 中身は見ずに、そのまま入口へ
      req.resume(); res.writeHead(303, { Location: '/entry/', 'Cache-Control': 'no-store' }); return res.end();
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      const origin = req.headers.origin;
      if (req.headers['sec-fetch-site'] === 'cross-site' ||
          (deps.live ? origin !== deps.publicOrigin : origin && origin !== `https://${req.headers.host}`) ||
          !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
        return json(res, 403, { error: 'untrusted_request' });
      }
    }
    if (deps.staging && url.startsWith('/staging/')) { if (deps.library && /\/setup\/quests?$/.test(url)) await deps.library().then(l => deps.staging.mirror(l)).catch(() => {}); return deps.staging(req,res); }
    if (url === '/api/phase02/logout' && req.method === 'POST') {
      await forget(req);
      return json(res, 200, { loggedOut: true }, {
        'Set-Cookie': 'p02preview=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
      });
    }
    // Only City shell dependencies; review/sample screens stay inaccessible.
    if (req.method === 'GET' && ['/app.css', '/city-shell.css', '/js/city-shell.js', '/js/wallet-balances.js', '/assets/mascot.jpg'].includes(url) || req.method === 'GET' && /^\/hud\/(?:[a-z-]+\.(?:js|css|html|jpg)|hub\/[a-z]+\.webp)$/.test(url)) {
      return serveWeb(url, res);
    }
    // City BGM and sound effects (byte ranges for iPhone).
    if (serveSound(req, res)) return;
    if (req.method === 'GET' && SOUND.test(url)) return json(res, 404, { error: 'unknown_route' });
    // The existing starfield page, unchanged. It has inline handlers and no network calls; counts come from the Passport page.
    if (req.method === 'GET' && /^\/(?:Emu_room2\/[a-z0-9-]+\.(?:html|js|css)|actionhub\.js|knowledge-lab\/star-activity\.js)$/.test(url)) {
      const file = path.join(__dirname, 'web', url), kind = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' }[url.split('.').pop()];
      if (!fs.existsSync(file)) return json(res, 404, { error: 'unknown_route' });
      res.writeHead(200, { 'Content-Type': kind, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'none'" });
      return res.end(fs.readFileSync(file));
    }
    if (url === '/api/phase02/build') return json(res, 200, { commit: runningCommit, sourceSha256: runningSource, unityBuild: deps.integrationBuild?.id, unityManifestSha256: deps.integrationBuild?.manifestSha256 });
    if (url === '/api/phase02/auth-config' || url === '/api/phase02/line/start') deps.wakeLine?.();
    if (url === '/api/phase02/auth-config') return json(res, 200, {
      wallet: Boolean(deps.readExisting), line: Boolean(deps.readExisting && deps.lineReady), googleLink: Boolean(deps.googleLink), sale: Boolean(deps.sale) || Boolean(await deps.saleTo?.(req, sessionFrom(req)?.passportId)), ...(deps.saleIn > 0 ? { saleIn: deps.saleIn } : {}),
      missing: [...(deps.readExisting ? [] : ['GOOGLE_APPLICATION_CREDENTIALS (or FIREBASE_SERVICE_ACCOUNT)']), ...(deps.missingLine || [])]
    });
    if (url === '/webauthn.js' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/javascript', 'X-Content-Type-Options': 'nosniff' });
      return res.end(fs.readFileSync(require('./deps.cjs').file('@simplewebauthn/browser').replace(/([\\/]@simplewebauthn[\\/]browser)[\\/].*$/, '$1/dist/bundle/index.umd.min.js')));
    }
    const passkeyRoute = /^\/api\/phase02\/passkey\/(register|login)\/(options|finish)$/.exec(url);
    if (passkeyRoute && req.method === 'POST') {
      const origin = req.headers.origin;
      const port = deps.port || 3443;
      if ((deps.live || origin !== `https://localhost:${port}`) && !(deps.publicOrigin && origin === deps.publicOrigin))
        return json(res, 403, {error:'UNTRUSTED_ORIGIN'});
      if (!deps.passkeys || !deps.readExisting) return json(res, 503, {error:'PASSKEY_UNAVAILABLE'});
      try {
        const register = passkeyRoute[1] === 'register';
        const session = sessionFrom(req);
        const rpID = new URL(origin).hostname;
        if (register && (!session || !session.authTime || Date.now() - session.authTime > 300000))
          return json(res, 401, {error:'RECENT_LOGIN_REQUIRED'});
        if (passkeyRoute[2] === 'options') {
          const options = register ? await deps.passkeys.registration(session,rpID) : await deps.passkeys.authentication(rpID);
          const ticket = await challenge(req,res,{kind:passkeyRoute[1], origin, sid:sessionFrom(req)?sessionId(req):'', expected:options.challenge});
          return json(res,200,{ticket,options});
        }
        const body = await readBody(req, 32768);
        const issued = await consume(req,body.ticket,passkeyRoute[1]);
        if (issued.origin !== origin || issued.sid !== (session?sessionId(req):'')) throw Error('CHALLENGE_EXPIRED');
        const expected = {expectedChallenge:issued.expected,expectedOrigin:origin,expectedRPID:rpID};
        if (register) {
          const account = await deps.readExisting(session.uid);
          if (account.passportId !== session.passportId || sessionFrom(req) !== session) throw Error('IDENTITY_CHANGED');
          await deps.passkeys.register(body.response,expected,session);
          return json(res,200,{registered:true});
        }
        const owner = await deps.passkeys.verify(body.response,expected);
        const account = await deps.readExisting(owner.uid);
        if (account.passportId !== owner.passportId || sessionFrom(req) !== session) throw Error('IDENTITY_CHANGED');
        return establish(req,res,{...owner,authTime:Date.now(),expiresAt:Date.now()+1800000},account);
      } catch (err) {
        return json(res,403,{error:err.message==='PASSKEY_REAUTH_REQUIRED'?err.message:'PASSKEY_VERIFICATION_FAILED'});
      }
    }
    if (url === '/api/phase02/wallet/nonce' && req.method === 'POST') {
      if (!deps.readExisting) return json(res, 503, { error: 'READONLY_FIREBASE_REQUIRED' });
      try {
        const body = await readBody(req, 2048);
        const address = String(body.address || '').toLowerCase();
        if (!/^0x[0-9a-f]{40}$/.test(address)) return json(res, 400, { error: 'INVALID_ADDRESS' });
        const message = nonce => `SchoolPark / Emu ${deps.live ? '' : 'Preview '}にログインします。\n署名のみ。送金・Passport新規発行は行いません。\ndomain: ${deps.live ? new URL(deps.publicOrigin).host : req.headers.host}\nchainId: 137\naddress: ${address}\nnonce: ${nonce}`;
        const nonce = await challenge(req, res, nonce => ({ kind: 'wallet', address, message: message(nonce) }));
        return json(res, 200, { nonce, message: message(nonce) });
      } catch { return json(res, 400, { error: 'CHALLENGE_FAILED' }); }
    }
    if (url === '/api/phase02/wallet/login' && req.method === 'POST') {
      if (!deps.readExisting) return json(res, 503, { error: 'READONLY_FIREBASE_REQUIRED' });
      try {
        const body = await readBody(req, 16384);
        const issued = await consume(req, body.nonce, 'wallet');
        if (issued.address !== String(body.address || '').toLowerCase()) throw new Error('ADDRESS_MISMATCH');
        const result = await deps.verifyWallet(issued.address, issued.message, body.signature);
        if (!result.ok) return json(res, 401, { error: result.code });
        const uid = 'wallet:' + issued.address;
        // 今の Emu の会員でなければ、「はじめから」の人がつないだウォレットかもしれない: Google・LINE と同じく 1 回だけの証明を渡す
        return await memberOrProof(req, res, { bind: body.bind }, { uid, authTime: Date.now(), expiresAt: Date.now() + 1800000 }, 'wallet');
      } catch (error) {
        return json(res, 403, { error: loginError(error, 'WALLET_LOGIN_FAILED') });
      }
    }
    if (url === '/api/phase02/line/start' && req.method === 'POST') {
      if (!deps.readExisting || !deps.lineReady) return json(res, 503, { error: 'LINE_NOT_CONFIGURED' });
      const state = await challenge(req, res, { kind: 'line' });
      const query = new URLSearchParams({ response_type: 'code', client_id: deps.lineChannelId,
        redirect_uri: deps.lineRedirectUri, state, scope: 'openid profile' });
      return json(res, 200, { url: 'https://access.line.me/oauth2/v2.1/authorize?' + query });
    }
    if (url === '/api/phase02/line/login' && req.method === 'POST') {
      if (!deps.readExisting || !deps.lineReady) return json(res, 503, { error: 'LINE_NOT_CONFIGURED' });
      try {
        const body = await readBody(req, 4096);
        await consume(req, body.state, 'line');
        const profile = await deps.verifyLine({ code: body.code, redirectUri: deps.lineRedirectUri });
        const uid = 'line:' + profile.sub;
        return await memberOrProof(req, res, body, { uid, authTime: Date.now(), expiresAt: Date.now() + 1800000 }, 'line');
      } catch (error) { console.error('LINE_LOGIN', /^[A-Z_]{3,40}$/.test(error.message) ? error.message : error.name, error.status || ''); return json(res, 403, { error: loginError(error, 'LINE_LOGIN_FAILED') }); }
    }
    if (url === '/api/phase02/login' && req.method === 'POST') {
      try {
        const body = await readBody(req, 8192);
        const verified = await deps.verifyToken(body.idToken);
        if (body.bind && deps.googleLink && deps.readExisting && verified.provider === 'google.com')
          return await memberOrProof(req, res, body, verified, 'google.com');
        if (body.link) throw new Error('LOGIN_FAILED');
        const account = deps.readExisting ? await deps.readExisting(verified.uid) : await deps.readAccount(body.idToken, verified.uid);
        if (!account || !/^SP-[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(account.passportId)) {
          return json(res, 403, { account: 'production-firebase', passportLinked: false });
        }
        if (!deps.readExisting) account.legacyRecord = await deps.readLegacy(body.idToken, [account.walletAddress, account.chesAddress]);
        return establish(req, res, verified, account);   // Emu の合言葉（idToken）は、パスキーで入った City からも作れるので、ウォレットの署名とは数えない
      } catch (error) {
        return json(res, 401, { account: 'production-firebase', passportLinked: false, error: loginError(error, 'LOGIN_FAILED') });
      }
    }
    if (url === '/api/phase02/firebase-config') {
      return json(res, deps.firebaseConfig ? 200 : 503, deps.firebaseConfig || { ready: false });
    }
    const authAssets = {
      '/wallet-choice.js': ['wallet-choice.js', 'text/javascript; charset=utf-8'],
      '/vendor/walletconnect/ethereum-provider-2.26.0.js': ['vendor/walletconnect/ethereum-provider-2.26.0.js', 'text/javascript; charset=utf-8']
    };
    if (req.method === 'GET' && Object.hasOwn(authAssets, url)) {
      const [file, type] = authAssets[url];
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(fs.readFileSync(path.join(__dirname, '../../frontend/public', file)));
    }
    if (url === '/preview-client.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(fs.readFileSync(path.join(__dirname, 'web/preview-client.js')));
      return;
    }
    if (req.method === 'GET' && url === '/' && deps.entry) { res.writeHead(303, { Location: '/entry/', 'Cache-Control': 'no-store' }); return res.end(); }
    if (req.method === 'GET' && url.startsWith('/entry/') && deps.entry && require('./entry.cjs').serveEntry(url, res, html, Boolean(deps.live))) return;
    if (req.method === 'GET' && url === '/') return serveWeb('/start.html', res);
    if (req.method === 'GET' && (/^\/atlas\/(index\.json|roads\.webp|-?\d+_-?\d+\.bin)$/.test(url) || ['/fukuoka.html','/fukuoka.js','/tenjin.js','/atlas.js','/tenjin.webp','/tenjin-tree.webp','/tenjin-road.webp','/tenjin-road-n.webp','/tenjin-walk.webp','/tenjin-walk-n.webp','/tenjin-sky.webp','/tenjin-road-small.webp','/tenjin-road-n-small.webp','/tenjin-sky-small.webp','/tenjin-walk-small.webp','/tenjin-walk-n-small.webp','/schoolpark/vendor/city-three.min.js','/start.js','/sp-start-select.css','/sp-start-select.js','/js/core.js','/js/pass-data.js','/js/screens-entry.js','/fonts.css'].includes(url) || /^\/(assets|ehon|fonts)\/[a-zA-Z0-9_./-]+$/.test(url)) && serveWeb(url,res)) return;
    if (url === '/login' || url === '/login/') return html(res, loginPage(/[?&]code=/.test(req.url) && /[?&]state=/.test(req.url), !!deps.live));
    if (url === '/api/phase02/wallet/balances' && req.method === 'GET') {
      const session = sessionFrom(req);
      if (!session) return json(res, 401, { error: 'login_required' });
      try {
        const owner = await deps.readExisting(session.uid);
        if (owner.passportId !== session.passportId) return json(res, 403, { error: 'IDENTITY_REVIEW_REQUIRED' });
        const result = await deps.readBalances(owner.assetWallets);
        if (sessionFrom(req) !== session) return json(res, 401, { error: 'session_changed' });
        return json(res, 200, result);
      } catch { return json(res, 503, { error: 'BALANCES_UNAVAILABLE' }); }
    }
    if (url === '/api/phase02/profile' && req.method === 'GET') {
      const session = sessionFrom(req);
      if (!session) return json(res, 401, { error: 'login_required' });
      if (!session.staging && !deps.readProfile) return json(res, 503, { error: 'PROFILE_UNAVAILABLE' });
      try {
        const profile = session.staging ? await deps.staging.city('profile', { spid: session.passportId, uid: session.uid.slice('staging:'.length) }) : await deps.readProfile(session.uid, session.passportId);
        if (!profile) throw Error('PROFILE_UNAVAILABLE');
        if (sessionFrom(req) !== session) return json(res, 401, { error: 'session_changed' });
        return json(res, 200, { ...profile, owner: isOwner(session), key: crypto.createHash('sha256').update('city-profile:' + session.passportId).digest('hex').slice(0, 24) });
      } catch { return json(res, 503, { error: 'PROFILE_UNAVAILABLE' }); }
    }
    // Passport records, value profile and starfield counts. Read only (existing-records.cjs).
    if (url === '/api/phase02/records' && req.method === 'GET') {
      const session = sessionFrom(req);
      if (!session) return json(res, 401, { error: 'login_required' });
      if (!deps.readRecords) return json(res, 503, { error: 'RECORDS_UNAVAILABLE' });
      try {
        const records = await deps.readRecords(session.uid, session.passportId);
        if (sessionFrom(req) !== session) return json(res, 401, { error: 'session_changed' });
        return json(res, 200, { ...records, passportId: session.passportId });   // だれの記録かを画面で確かめる
      } catch { return json(res, 503, { error: 'RECORDS_UNAVAILABLE' }); }
    }
    if (url === '/api/setup/me' && req.method === 'GET') {
      const session = sessionFrom(req);
      if (!session) return json(res, 401, { error: 'login_required' });
      return json(res, 200, { schoolParkId: session.passportId,
        wallet: { addresses: session.addresses.filter(a => a && a !== session.chesAddress) },
        store: 'preview-local' });
    }
    // 公式パス第二弾: 運営が OpenSea から送る注文の一覧（2026-12-27 創業者「A で行く」）。見られるのは運営のウォレットでログインした人だけ
    if (url === '/api/phase02/pass-orders' && (req.method === 'GET' || req.method === 'POST')) {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { error: 'login_required' });
      if (ownerGate(session)) return json(res, 403, { error: ownerGate(session) });
      if (!deps.staging?.city) return json(res, 503, { error: 'STAGING_UNAVAILABLE' });
      let send = '', delay = null;
      if (req.method === 'POST') {   // delay = 遅れる理由のお知らせ（本番でも使う）。send = 「送ったことにする」（試験だけ）
        let b = {}; try { b = await readBody(req, 4096); } catch { }
        if (b.delay && /^[A-Za-z0-9_-]{8,80}$/.test(b.delay.id || '') && typeof b.delay.text === 'string') delay = { id: b.delay.id, text: b.delay.text };
        else if (deps.live || !/^[a-f0-9]{40}$/.test(send = b.send || '')) return json(res, 400, { error: 'invalid_request' });
      }
      try { return json(res, 200, await deps.staging.city('pass-orders', { send, delay })); }
      catch (error) { const st = [404, 409].includes(error.status) ? error.status : 503; if (st === 503) note('pass-orders', error); return json(res, st, { error: st === 503 ? 'STAGING_UNAVAILABLE' : error.message }); }
    }
    // 公式パスを「いま持っている人」の一覧（2026-12-27 創業者「持ってる人だけ」）。HEXA の分はチェーンで読めないので、手放した人を運営が外す
    if (url === '/api/phase02/pass-holders' && (req.method === 'GET' || req.method === 'POST')) {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { error: 'login_required' });
      if (ownerGate(session)) return json(res, 403, { error: ownerGate(session) });
      if (!deps.staging?.city) return json(res, 503, { error: 'STAGING_UNAVAILABLE' });
      const ask = {};
      if (req.method === 'POST') {
        if (req.headers.origin !== (deps.publicOrigin || `https://${req.headers.host}`)) return json(res, 403, { error: 'wrong_origin' });
        let b = {}; try { b = await readBody(req, 1024); } catch { }
        const adr = v => /^0x[0-9a-fA-F]{40}$/.test(v || ''), k = b.figures && adr(b.figures.address) && Array.isArray(b.figures.skins) ? 'figures' : ['release', 'restore'].find(x => adr(b[x])); if (!k) return json(res, 400, { error: 'invalid_request' });
        ask[k] = b[k]; ask.by = session.passportId;
      }
      try { return json(res, 200, await deps.staging.city('pass-holders', ask)); }
      catch (error) { const st = [400, 404].includes(error.status) ? error.status : 503; if (st === 503) note('pass-holders', error); return json(res, st, { error: st === 503 ? 'STAGING_UNAVAILABLE' : error.message }); }
    }
    if (req.method === 'GET' && url === '/pass-orders.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); return res.end(fs.readFileSync(path.join(__dirname, 'web/pass-orders.js'))); }
    if (req.method === 'GET' && url === '/pass-orders') return html(res, PASS_ORDERS_PAGE);
    // City の中の機能（依頼・ログ・大階段・本と知恵）。中身は本番と同じ city-actions.cjs。記録はこの PC の試験用データベースだけ
    const cityOp = { 'POST /api/phase02/quests': 'quest', 'POST /api/phase02/quest': 'quest', 'GET /api/phase02/city/feed': 'feed', 'POST /api/phase02/city/cheer': 'cheer', 'GET /api/phase02/city/stage': 'stage', 'POST /api/phase02/city/stage': 'stage',
      'GET /api/phase02/city/books': 'books', 'POST /api/phase02/city/books/try': 'book-try', 'POST /api/phase02/city/tree': 'tree-water', 'POST /api/phase02/city/note': 'note', 'POST /api/phase02/city/meet': 'meet', 'POST /api/phase02/city/avatar': 'avatar',
      'GET /api/phase02/city/fukuoka':'fukuoka', 'POST /api/phase02/city/fukuoka':'fukuoka',
      'GET /api/phase02/city/chat': 'chat', 'POST /api/phase02/city/chat': 'chat', 'GET /api/phase02/city/deeds': 'deeds' }[req.method + ' ' + url];
    if (cityOp) {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { error: 'login_required' });
      if (!deps.staging?.quest) return json(res, 503, { error: 'STAGING_UNAVAILABLE' });
      if (deps.live && cityOp !== 'deeds') { const g = await cityGate(req, 'city');   // 実績は、自分の記録を読むだけなので、公式パスがない人も開ける（メイン画面）
        if (!g.allowed) return json(res, g.reason === 'login_required' || g.reason === 'session_changed' ? 401 : g.reason === 'verification_unavailable' ? 503 : 403, { error: g.reason }); }
      let body = null;
      if (req.method === 'POST' && url !== '/api/phase02/quests') { try { body = await readBody(req, 4096); } catch { return json(res, 400, { error: 'invalid_request' }); } if (!body || typeof body !== 'object') return json(res, 400, { error: 'invalid_request' }); }
      if (session.cityName === undefined) {   // ログに出す表示名（2026-12-25 創業者「ログに出しても良い」）。読めないときは名前なし
        try { session.cityName = String((session.staging ? await deps.staging.city('profile', { spid: session.passportId, uid: session.uid.slice('staging:'.length) }) : await deps.readProfile?.(session.uid, session.passportId))?.name || '').slice(0, 30) || null; } catch { session.cityName = null; }
      }
      const owner = session.addresses.some(a => (deps.ownerAddresses || OWNER_ADDRESSES).includes(String(a || '').toLowerCase()));
      const op = cityOp === 'stage' && !body && /[?&]watch=1(?:&|$)/.test(req.url) ? 'stage-watch' : cityOp;
      try {
        if (deps.library && /^(books|book-try|tree-water)$/.test(op)) await deps.staging.mirror(await deps.library());
        if (deps.library && op === 'quest') await deps.library().then(l => deps.staging.mirror(l)).catch(() => {});   // 依頼の確かめに本の一覧を使う。読めないときは、ほかの記録だけで続ける
        const { state } = await deps.staging.quest(session.passportId, body, { uid: uidOf(session), addresses: session.addresses, name: session.cityName, owner }, op, new URL(req.url, 'https://x').searchParams.get('v')); return json(res, 200, cityOp === 'quest' ? { state } : state); }
      catch (error) { const st = [400, 403, 404, 409, 429].includes(error.status) ? error.status : 503; if (st === 503) note('city/' + op, error); return json(res, st, { error: st === 503 ? 'STAGING_UNAVAILABLE' : error.message }); }
    }
    // 冷蔵庫くん in the City: the existing /api/reizo/chat of server.js on 3444 (emu-test/gateway.cjs), as this person. Conversation only.
    // 冷蔵庫くんに頼む（1回 5 EMUER）: 今の Emu の /api/economy を、この人として使う（見積もり・承認・実行・結果。決めるのは今の Emu のサーバー）
    if (url === '/api/phase02/city/reizo/economy' && req.method === 'POST') {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { error: 'AUTH_REQUIRED' });
      if (!deps.emuTest?.ask) return json(res, 503, { error: 'ECONOMY_UNAVAILABLE' });
      let body; try { body = await readBody(req, 8000); } catch { return json(res, 400, { error: 'INVALID_REQUEST' }); }
      const method = body?.method === 'GET' ? 'GET' : body?.method === 'POST' ? 'POST' : '', path = typeof body?.path === 'string' ? body.path : '';
      if (!method || !/^\/(me|quotes|jobs|jobs\/[A-Za-z0-9_-]{1,80})$/.test(path)) return json(res, 400, { error: 'INVALID_REQUEST' });
      const person = personOf(session);
      try { const r = await deps.emuTest.ask(person, { economy: { method, path, body: method === 'POST' && body.body && typeof body.body === 'object' ? body.body : undefined } }); return json(res, r.status >= 200 && r.status < 600 ? r.status : 503, r.body || {}); }
      catch { return json(res, 503, { error: 'ECONOMY_UNAVAILABLE' }); }
    }
    if (url === '/api/phase02/city/reizo' && (req.method === 'GET' || req.method === 'POST')) {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { error: 'login_required' });
      if (!deps.emuTest?.ask) return json(res, 503, { category: 'unavailable' });
      const person = personOf(session);
      if (req.method === 'GET') { try { const r = await deps.emuTest.ask(person, 'config'); return json(res, 200, { enabled: r.body?.enabled === true }); } catch { return json(res, 200, { enabled: false }); } }
      let body;
      try { body = await readBody(req, 12000); } catch { return json(res, 400, { category: 'invalid_request' }); }
      const message = typeof body?.message === 'string' ? body.message.trim() : '';
      const history = Array.isArray(body?.history) ? body.history.slice(-6).filter(t => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string').map(t => ({ role: t.role, text: t.text.slice(0, 500) })) : [];
      if (!message || message.length > 1000) return json(res, 400, { category: 'invalid_request' });
      try {
        const r = await deps.emuTest.ask(person, { message, history, currentPage: '' });
        return json(res, r.status === 200 ? 200 : r.status >= 400 && r.status < 600 ? r.status : 503, r.body || {});
      } catch { return json(res, 503, { category: 'unavailable' }); }
    }
    if (url === '/api/phase02/me') {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { account: 'production-firebase' });
      let pass = null;
      if (session.staging) { try { const p = await deps.staging.city('pass', { spid: session.passportId }); pass = { status: p?.status || 'unknown' }; } catch { return json(res, 503, { error: 'IDENTITY_UNAVAILABLE' }); } }
      else if (deps.readExisting) {
        try {
          const account = await deps.readExisting(session.uid);
          if (account.passportId !== session.passportId) return json(res, 403, { error: 'IDENTITY_REVIEW_REQUIRED' });
          session.addresses = account.addresses;
          session.providers = account.providers || [];
          session.legacyRecord = account.legacyRecord;
          pass = { status: account.qualificationStatus || (account.legacyRecord ? 'verified' : 'unknown') };
        } catch (error) { note('me', error); return json(res, 503, { error: 'IDENTITY_UNAVAILABLE' }); }
      }
      const embedded = await deps.embeddedLinks?.get(session.passportId);
      return json(res, 200, {
        account: 'production-firebase',
        qualificationStore: session.qualificationSource,
        passportId: session.passportId,
        legacyRecord: session.legacyRecord === true,
        operator: session.operator === true,
        owner: isOwner(session),
        issued: session.staging === true,
        admission: pass ? pass.status : 'unknown',
        walletAddresses: session.addresses.filter(a => a && a !== session.chesAddress),
        providers: session.providers || [],
        ...(deps.passportWallet ? await deps.passportWallet(session.uid, session.passportId, session.addresses).catch(() => ({})) : {}),
        permanent: false,
        embeddedAddress: embedded?.address || null,
        embeddedStore: embedded?.address ? 'crossmint-staging' : null
      });
    }
    /* 前からの会員が、同じ SchoolPark ID のまま、第二弾の購入とパスポートのウォレットへ進むための 1 回だけの券（2026-12-30）。
       人はセッションからだけ決める。使えるのは、受け取りを始めた同じブラウザ（bind）だけ。ログインから 30 分を過ぎた人には、ウォレットを足すときにもう一度ログインを求める（issued） */
    if (url === '/api/phase02/member/passport' && req.method === 'POST') {
      const session = sessionFrom(req);
      if (!session) return json(res, 401, { error: 'login_required' });
      if (!deps.live || session.staging || !deps.readExisting || !deps.staging?.prove) return json(res, 503, { error: 'STAGING_UNAVAILABLE' });
      let body; try { body = await readBody(req, 1024); } catch { return json(res, 400, { error: 'bad_request' }); }
      if (typeof body?.bind !== 'string' || !/^[0-9a-f]{64}$/.test(body.bind)) return json(res, 400, { error: 'bad_request' });
      try {
        const account = await deps.readExisting(session.uid);
        if (account.passportId !== session.passportId || sessionFrom(req) !== session) throw Error('IDENTITY_REVIEW_REQUIRED');
        const at = Number(session.authTime) || 0, now = Date.now();
        return json(res, 200, { proof: await deps.staging.prove({ uid: session.uid, provider: 'member', bind: body.bind, member: true, self: true, spid: session.passportId, issued: at <= now && now - at < 1800000 ? now : Math.min(at, now) }) });
      } catch (error) { note('member/passport', error); return json(res, 503, { error: 'IDENTITY_UNAVAILABLE' }); }
    }
    // The existing Emu screens on the test database (emu-test/gateway.cjs). The browser names a screen, never a person.
    if (url === '/api/phase02/emu/open' && req.method === 'POST') {
      const session = sessionFrom(req);
      if (!session) return json(res, 401, { error: 'login_required' });
      if (!deps.emuTest) return json(res, 503, { error: 'EMU_TEST_UNAVAILABLE' });
      try {
        const { screen } = await readBody(req, 256), owner = session.staging ? await deps.staging.city('pass', { spid: session.passportId }) : await deps.readExisting(session.uid);
        if (owner?.passportId !== session.passportId || sessionFrom(req) !== session) return json(res, 403, { error: 'IDENTITY_REVIEW_REQUIRED' });
        let who = {};   // 確認用の写しにだけ使う名前と写真。読めなければ付けない
        if (deps.emuTest.port) try { const p = session.staging ? await deps.staging.city('profile', { spid: session.passportId, uid: uidOf(session) }) : await deps.readProfile?.(session.uid, session.passportId); who = { name: String(p?.name || '').slice(0, 40), avatar: String(p?.avatar || '').slice(0, 500) }; } catch { }
        return json(res, 200, { url: await deps.emuTest.open({ ...personOf(session), ...who }, screen) });
      } catch (error) { if (/^(?:pass_required|check_failed)$/.test(error.message)) return json(res, error.status, { error: error.message }); note('emu/open', error); return json(res, error.message === 'BAD_SCREEN' ? 400 : 503, { error: 'EMU_TEST_UNAVAILABLE' }); }
    }
    // 入口の「Emuを開く」を出すかどうか（本番だけ）。null ＝ 確かめられなかった
    if (url === '/api/phase02/emu/access' && req.method === 'GET' && deps.emuTest?.access) {
      const session = sessionFrom(req); if (!session) return json(res, 401, { error: 'login_required' });
      return json(res, 200, { usable: await deps.emuTest.access(uidOf(session)).catch(() => null) });
    }
    if (url === '/api/phase02/pass/approve' && req.method === 'POST') {
      return json(res, 403, { error: 'EXISTING_QUALIFICATIONS_READONLY' });
    }
    if (url === '/api/phase02/wallet/firebase-token' && req.method === 'POST') {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { error: 'login_required' });
      if (!deps.createCustomToken || !deps.readExisting) return json(res, 503, { error: 'READONLY_FIREBASE_REQUIRED' });
      try {
        const current = await deps.readExisting(session.uid);
        if (current.passportId !== session.passportId || sessionFrom(req) !== session)
          return json(res, 403, { error: 'IDENTITY_REVIEW_REQUIRED' });
        return json(res, 200, { customToken: await deps.createCustomToken(session.uid) });
      } catch {
        return json(res, 503, { error: 'FIREBASE_TOKEN_UNAVAILABLE' });
      }
    }
    if (url === '/api/phase02/pay/history' && req.method === 'GET') {
      const gate = await authorize(req, 'pay');
      if (!gate.allowed) return json(res, 403, { error: gate.reason || 'login_required' });
      if (!deps.readOrders) return json(res, 503, { error: 'history_unavailable', orders: [] });
      try {
        const session = sessionFrom(req);
        const orders = await deps.readOrders(session.uid, session.passportId);
        const latest = await authorize(req, 'pay');
        if (!latest.allowed || sessionFrom(req) !== session) return json(res, 403, { error: 'session_changed' });
        return json(res, 200, { orders, store: 'existing-emu-readonly' });
      } catch {
        return json(res, 503, { error: 'history_unavailable', orders: [] });
      }
    }
    if (url === '/api/phase02/wallet/embedded' && req.method === 'POST') {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { connected: false });
      try {
        const body = await readBody(req, 8192);
        const verified = await deps.verifyToken(body.idToken);
        if (verified.uid !== session.uid) return json(res, 403, { connected: false, reason: 'session_changed' });
        const current = await deps.readExisting(verified.uid);
        const recoveryEmail = typeof verified.email === 'string' && verified.email.includes('@') ? verified.email
          : (typeof body.recoveryEmail === 'string' ? body.recoveryEmail.trim() : '');
        if (current.passportId !== session.passportId || sessionFrom(req) !== session || !recoveryEmail.includes('@'))
          return json(res, 403, { connected: false, reason: recoveryEmail.includes('@') ? 'owner_verification_required' : 'email_required' });
        if (deps.live && !deps.embeddedLinks) return json(res, 503, { connected: false, reason: 'wallet_unavailable' });
        if (!await deps.embeddedLinks?.reserve(session.passportId, verified.uid))
          return json(res, 409, { connected: false, reason: 'original_login_required' });
        const wallet = await requestEmbeddedWallet({
          clientKey: deps.readClientKey ? deps.readClientKey() : readCrossmintClientKey(),
          userJwt: body.idToken,
          email: recoveryEmail, passportId: session.passportId,
          uid: verified.uid,
          fetchImpl: deps.fetchImpl || fetch
        });
        if (wallet.address && !await deps.embeddedLinks.attach(session.passportId, verified.uid, wallet.address))
          return json(res, 409, { connected: false, reason: 'link_conflict' });
        if (sessionFrom(req) !== session) return json(res, 401, { connected: false });
        return json(res, wallet.connected ? 200 : 409, {
          ...wallet,
          passportId: wallet.address ? session.passportId : undefined,
          linked: Boolean(wallet.address),
          store: 'preview-local'
        });
      } catch (error) {
        return json(res, 403, { connected: false, reason: error.message === 'server_key_forbidden' ? 'server_key_forbidden' : 'wallet_unavailable' });
      }
    }
    if (url === '/api/phase02/return' && req.method === 'GET') {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { transfer: false });
      const review = reviewPassReturn({
        reauthenticated: true, signed: false, custody: 'hexa', otherHolding: 'unknown', serverConfig: decidedReturnConfig()
      });
      return json(res, 200, { transfer: review.transfer, address: DECIDED_RETURN_ADDRESS, reason: 'signature_required', unlinkCompletesTransfer: false });
    }
    if (url === '/api/phase02/pay/quote' && req.method === 'POST') {
      const session = sessionFrom(req);
      if (!session || session.expiresAt <= Date.now()) return json(res, 401, { execute: false });
      try {
        const body = await readBody(req, 1024);
        if (body.productKind === 'official_pass_nft' && body.rail === 'stripe') {
          return json(res, 403, planPayOutcome({ productKind: 'official_pass_nft', rail: 'stripe', paymentVerdict: 'matched' }));
        }
        const from = String(body.from || '').toLowerCase();
        if (!session.addresses.map((item) => String(item || '').toLowerCase()).includes(from)) return json(res, 403, { execute: false, reason: 'wallet_not_linked' });
        const quote = quoteJpyc({ orderId: body.orderId, amount: BigInt(body.amount), from, to: body.to, expiresAt: body.expiresAt });
        return json(res, 200, { ...quote, amount: quote.amount.toString(), outcome: planPayOutcome({ paymentVerdict: 'unconfirmed' }) });
      } catch {
        return json(res, 400, { execute: false });
      }
    }
    // 隔離環境で新しく発行した人を City へ（1 回だけの券。券は隔離環境のパスキーのセッションからしか出ない）
    if (url === '/api/phase02/city/enter-new' && req.method === 'POST') {
      if (!deps.staging?.city) return json(res, 503, { error: 'STAGING_UNAVAILABLE' });
      let body; try { body = await readBody(req, 1024); } catch { return json(res, 400, { error: 'bad_request' }); }
      let who = null; try { who = await deps.staging.city('redeem', { ticket: String(body?.ticket || '') }); } catch { return json(res, 503, { error: 'STAGING_UNAVAILABLE' }); }
      if (!who) return json(res, 403, { error: 'invalid_ticket' });
      let pass = null; try { pass = await deps.staging.city('pass', { spid: who.spid }); } catch { /* 下で unknown */ }
      if (deps.live) {   // 本番: 発行した人も同じ会員の記録で確かめる（パスは /city が毎回確かめる）
        try { const account = await deps.readExisting(who.uid); if (account.passportId !== who.spid) throw Error('IDENTITY_REVIEW_REQUIRED');
          return await establish(req, res, { uid: who.uid, authTime: Date.now(), expiresAt: Date.now() + 1800000 }, account, who.via || ''); } catch (error) { return json(res, 403, { error: loginError(error, 'invalid_ticket') }); }
      }
      await forget(req);
      const id = crypto.randomBytes(24).toString('base64url'), addresses = pass?.addresses || [];
      await keep(id, { authTime: Date.now(), uid: 'staging:' + who.uid, email: '', passportId: who.spid, addresses, operator: false, staging: true,
        legacyRecord: false, qualificationSource: 'staging-test-network', expiresAt: Date.now() + 30 * 60 * 1000 });
      return json(res, 200, { ok: true, pass: pass?.status || 'unknown' }, { 'Set-Cookie': `p02preview=${id}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=1800` });
    }
    if ((url === '/city' || url === '/api/phase02/city/session' || url.startsWith('/city-app/')) && req.method === 'GET') {
      return cityRoute(req, res, authorize, {
        integrationBuild: deps.integrationBuild, emuPort: deps.emuTest?.port, emuOrigin: deps.emuTest?.origin, live: Boolean(deps.live), liveUrl: deps.cityLiveUrl || '',
        tutorialInfo: async (passportId) => {
          const info = deps.live ? await deps.live.tutorials.view(passportId) : tutorials.view(passportId);
          return { firstVisit: info.firstVisit, step: info.tutorialStep };
        },
        developerRole: async () => false
      });
    }
    if (url === '/api/phase02/city/tutorial' && req.method === 'POST') {
      const gate = await authorize(req, 'city');
      if (!gate.allowed) return json(res, 403, { saved: false });
      try {
        const body = await readBody(req, 2048);
        const result = await (deps.live ? deps.live.tutorials : tutorials).apply(gate.passportId, body);
        return json(res, result.saved ? 200 : 400, { saved: result.saved, store: 'preview-local' });
      } catch {
        return json(res, 400, { saved: false });
      }
    }
    if (url === '/passport' || url === '/wallet' || url === '/pay' || url === '/') return html(res, homePage(url));
    json(res, 404, { error: 'unknown_route' });
  };
}

function html(res, body) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' https://www.gstatic.com https://apis.google.com https://verify.walletconnect.org https://verify.walletconnect.com; connect-src 'self' https://firestore.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://identitytoolkit.googleapis.com https://apis.google.com https://accounts.google.com https://emusch-2a111.firebaseapp.com https://walletconnect.com https://walletconnect.org https://*.walletconnect.com https://*.walletconnect.org https://api.web3modal.org https://*.web3modal.org https://reown.com https://*.reown.com https://polygon-bor-rpc.publicnode.com https://echo.walletconnect.com wss://walletconnect.com wss://walletconnect.org wss://*.walletconnect.com wss://*.walletconnect.org wss://relay.walletconnect.com wss://relay.walletconnect.org; img-src 'self' data: https://asset.hexanft.com https://walletconnect.com https://walletconnect.org https://*.walletconnect.com https://*.walletconnect.org https://api.web3modal.org https://*.web3modal.org https://reown.com https://*.reown.com; frame-src 'self' https://accounts.google.com https://apis.google.com https://emusch-2a111.firebaseapp.com https://*.google.com https://*.firebaseapp.com https://verify.walletconnect.org https://verify.walletconnect.com https://secure.walletconnect.org https://secure.walletconnect.com https://secure-mobile.walletconnect.org https://secure-mobile.walletconnect.com; font-src 'self' https://fonts.reown.com; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; base-uri 'none'; object-src 'none'" });
  res.end(body);
}

function loginPage(returning, live) {
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Emu forS</title>
<link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/app.css">
<main class="page stack" data-screen-root${live ? ' data-live="1"' : ''}>
<header class="topbar"><a class="brand" href="/"><img class="mark" src="/assets/brand/schoolpark-logo.jpg" alt="">SchoolPark</a></header>
${returning ? '<section class="card cream stack" id="returning" role="status"><h1 class="h1">LINE の確認をしています</h1><p>そのままお待ちください。1分ほどかかることがあります。</p></section>' : ''}
<section class="card cream stack" id="login-choices"${returning ? ' hidden' : ''}><h1 class="h1">つづきから</h1>
<p>既存のPassportに連携した方法でログインしてください。</p>
<div class="grid2"><button class="btn" id="metamask">MetaMask</button><button class="btn" id="hashport">HashPort Wallet</button>
<button class="btn" id="line">LINE</button><button class="btn" id="go">Google</button><button class="btn" id="passkey-login">パスキー</button></div>
<p>HashPortは、スマホのカメラではなくHashPortアプリ内のQR読み取りを使います。カメラで読むと何も起きません。</p>
<div id="hashport-link" hidden>
<p>HashPortの「リンクを入力して接続」に、次の文字列を貼ってください。</p>
<textarea id="hashport-uri" readonly rows="4" style="width:100%"></textarea>
<button class="btn" type="button" id="hashport-copy">リンクをコピー</button>
</div>
<p id="msg" role="status"></p></section>
<script src="/webauthn.js"></script><script src="/wallet-choice.js"></script>
<script type="module" src="/preview-client.js"></script></main>`;
}

const PASS_ORDERS_PAGE = `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>送る公式パス</title>
<link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/app.css">
<main class="page stack" data-screen-root>
<header class="topbar"><a class="brand" href="/entry/"><img class="mark" src="/assets/brand/schoolpark-logo.jpg" alt="">SchoolPark</a></header>
<h1 class="h1">送る公式パス</h1>
<p id="say" role="status">読んでいます…</p>
<div id="list" class="stack"></div>
<div class="row"><button class="btn" id="again" type="button">届いたか確かめる</button></div>
<details id="holders" class="card white stack"><summary>公式パスをいま持っている人</summary><p class="small">City に入れるのは、いま持っている人だけです。第二弾は Polygon で確かめて、手放した人を自動で外します。HEXA のパスは自動で確かめられないので、手放した人をここで外してください。第一弾・第三弾の姿は、ここで登録した人だけが City で使えます。</p><p id="hsay" role="status"></p><div id="hlist" class="stack"></div></details>
<script src="/pass-orders.js"></script></main></html>`;

function homePage(url) {
  const title = { '/passport': 'SchoolPark Passport', '/wallet': 'SchoolPark Wallet', '/pay': 'SchoolPark Pay' }[url];
  return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/app.css">
<main class="page stack" data-screen-root>
<header class="topbar"><a class="brand" href="/"><img class="mark" src="/assets/brand/schoolpark-logo.jpg" alt="">SchoolPark</a></header>
<nav class="sheet-tabs" aria-label="本人メニュー"><a class="btn" href="/passport">Passport</a><a class="btn" href="/wallet">Wallet</a><a class="btn" href="/pay">Pay</a></nav>
<div class="panel-head navy"><h1 class="ttl">${title}</h1></div>
<section class="card cream stack" style="white-space:pre-line" id="out" aria-live="polite"></section>
${url === '/passport' ? '<button class="btn" id="passkey-register" hidden>この端末でパスキーを登録</button><p id="passkey-status" role="status"></p>' : ''}
<section id="balances" aria-live="polite"></section>
<nav class="row"><a class="btn sm" href="/login">ログイン</a><button class="btn sm" id="logout">ログアウト・アカウント切替</button></nav>
<script src="/webauthn.js"></script><script src="/js/wallet-balances.js"></script><script type="module" src="/preview-client.js"></script></main></html>`;
}

function listenProtectedPreview(options) {
  const handler = createProtectedHandler(options);
  const server = https.createServer({ key: options.key, cert: options.cert }, handler);
  server.listen(options.port, options.host || '127.0.0.1');
  return server;
}

if (require.main === module) {
  const root = path.resolve(__dirname, '../../..');
  const secretPath = path.join(root, 'backups/phase02-cursor-20261215/preview-access.txt');
  const password = process.env.PREVIEW_ACCESS_PASSWORD || fs.readFileSync(secretPath, 'utf8').trim();
  const html = fs.readFileSync(path.join(__dirname, '../../frontend/public/index.html'), 'utf8');
  const readers = createLiveReaders();
  const { loadPreviewEmbed } = require('./official-embed.cjs');
  const existing = require('./existing-auth.cjs').loadExistingAuth();
  // 本の一覧は最初の 1 回が遅いので、起動のときに読んでおく。読めない理由は記録に残す
  if (existing.library) { const t0 = Date.now(); existing.library().then(l => console.error('library ready', l.posts.length, l.wisdom.length, Date.now() - t0 + 'ms', Math.round(process.memoryUsage().rss / 1048576) + 'MB'), e => console.error('library failed', String(e.code || e.message).slice(0, 60))); }
  listenProtectedPreview({
    password,
    firebaseConfig: readFirebaseWebConfig(html),
    verifyToken: (token) => verifyFirebaseIdToken(token, { projectId: PROJECT_ID, fetchImpl: fetch }),
    readAccount: readers.readAccount,
    readLegacy: readers.readLegacy,
    ...existing,
    entry: true,
    googleLink: process.env.PREVIEW_GOOGLE_LINK === '1', // founder approved 2026-12-19; set by start-protected-preview.sh
    staging: require('./staging-preview.cjs').stagingPreview(),
    emuTest: require('./emu-test/gateway.cjs').emuTest({ certFile: process.env.PREVIEW_TLS_CERT, keyFile: process.env.PREVIEW_TLS_KEY }),
    passkeys: require('./preview-passkeys.cjs').previewPasskeys(path.join(path.dirname(secretPath), 'preview-passkeys.sqlite')),
    embeddedLinks: require('./embedded-links.cjs').embeddedLinks(path.join(path.dirname(secretPath), 'crossmint-staging-links.sqlite')),
    integrationBuild: loadPreviewEmbed(),
    key: fs.readFileSync(process.env.PREVIEW_TLS_KEY),
    cert: fs.readFileSync(process.env.PREVIEW_TLS_CERT),
    port: Number(process.env.PREVIEW_PORT || 3443),
    host: process.env.PREVIEW_HOST || '0.0.0.0'
  });
}

module.exports = { PROJECT_ID, OWNER_ADDRESSES, readFirebaseWebConfig, createLiveReaders, createProtectedHandler, listenProtectedPreview };
