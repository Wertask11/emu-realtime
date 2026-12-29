'use strict';

const express = require('express');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const path = require('node:path');
const { authState } = require('./auth-state');
const { sessionReader, parseCookie } = require('./session');
const { applications } = require('./applications');

const SESSION_COOKIE = 'sp_p02_session';
const CHALLENGE_COOKIE = 'sp_p02_challenge';
const LINE_BIND_COOKIE = 'sp_p02_line_bind';
const SESSION_TTL_MS = 30 * 60 * 1000;
const CHALLENGE_TTL_MS = 2 * 60 * 1000;
const NONCE_TTL_MS = 5 * 60 * 1000;
const FRESH_AUTH_MS = 5 * 60 * 1000;
const TICKET_WINDOW_MS = 10 * 60 * 1000;
const TICKET_WINDOW_MAX = 5;
const MAX_LOGIN_LINKS = 8;

function sha256(value) {
  return createHash('sha256').update(String(value || '')).digest('hex');
}

function defaultWebAuthn() {
  const resolved = require.resolve('@simplewebauthn/server', {
    paths: [
      __dirname,
      path.join(__dirname, '..'),
      path.join(__dirname, '..', '..', 'tools', 'phase02')
    ]
  });
  return require(resolved);
}

function isProductionEnv(env) {
  return String((env || {}).APP_ENV || (env || {}).NODE_ENV || '').toLowerCase() === 'production';
}

function buildAllowedOrigins(deps, env) {
  const set = new Set();
  const candidates = [];
  if (Array.isArray(deps.allowedOrigins)) candidates.push(...deps.allowedOrigins);
  if (typeof env.PHASE02_ALLOWED_ORIGINS === 'string') {
    candidates.push(...env.PHASE02_ALLOWED_ORIGINS.split(','));
  }
  if (typeof env.PUBLIC_SITE_ORIGIN === 'string') {
    candidates.push(env.PUBLIC_SITE_ORIGIN);
  }
  for (const raw of candidates) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    try {
      const u = new URL(trimmed);
      if (u.protocol === 'https:' || (!isProductionEnv(env) && u.protocol === 'http:')) {
        set.add(u.origin);
      }
    } catch { /* ignore invalid origin */ }
  }
  return set;
}

function isLocalhostHost(host) {
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(String(host || '').trim());
}

function resolveOrigin(req, allowedOrigins, env) {
  const originHeader = String((req.headers && req.headers.origin) || '').trim();
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      if (allowedOrigins.has(parsed.origin)) return parsed.origin;
      if (!isProductionEnv(env) && allowedOrigins.size === 0 && parsed.protocol === 'http:' && isLocalhostHost(parsed.host)) {
        return parsed.origin;
      }
    } catch { /* reject */ }
    return null;
  }
  const host = String((req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '').trim().split(',')[0].trim();
  if (!host) return null;
  const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const candidate = `${proto}://${host}`;
  if (allowedOrigins.has(candidate)) return candidate;
  if (!isProductionEnv(env) && allowedOrigins.size === 0 && isLocalhostHost(host)) return candidate;
  return null;
}

function cookieString(name, value, maxAgeSec, secure) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function isSecureRequest(req) {
  return !!(req && (req.secure || req.headers['x-forwarded-proto'] === 'https'));
}

function deriveProvider(uid, decoded) {
  const u = String(uid || '');
  if (u.startsWith('writer:')) return 'writer';
  if (u.startsWith('line:')) return 'line';
  if (u.startsWith('wallet:')) return 'wallet';
  const s = String(decoded?.firebase?.sign_in_provider || '').toLowerCase();
  if (s === 'anonymous') return 'anonymous';
  if (s === 'google.com' || s.includes('google')) return 'google';
  if (s === 'password' || s.includes('email')) return 'email';
  if (s === 'custom') {
    const p = String(decoded?.provider || '').toLowerCase();
    if (p === 'line' || p === 'wallet') return p;
  }
  return s || 'unknown';
}

function createPhase02AuthRouter(deps = {}) {
  const db = deps.db;
  const env = deps.env || process.env;
  const now = deps.now || Date.now;
  const identity = deps.identity;
  const firebaseAdmin = deps.firebaseAdmin || null;
  const ensureVerifiedAccount = deps.ensureVerifiedAccount;
  const verifyWalletSignature = deps.verifyWalletSignature ||
    require('../wallet-signature').createWalletSignatureVerifier({ ethers: deps.ethers || require('ethers'), provider: null });
  const verifyLineCode = deps.verifyLineCode || require('../line-verify').verifyLineCode;
  const webauthn = deps.webauthn || defaultWebAuthn();
  const allowedOrigins = buildAllowedOrigins(deps, env);
  const allowedLineRedirects = new Set(
    (Array.isArray(deps.allowedLineRedirects) ? deps.allowedLineRedirects : String(env.LINE_ALLOWED_REDIRECT_URIS || '').split(','))
      .map((s) => String(s || '').trim())
      .filter(Boolean)
  );
  const state = db ? authState(db, now) : null;
  const passkeys = db ? db.collection('phase02_passkeys') : null;
  const passkeyOwners = db ? db.collection('phase02_passkey_owners') : null;
  const apps = db ? applications(db, { now, migrationStart: require('./founder-policy').MIGRATION_START }) : null;

  const verifyToken = deps.verifyToken || (firebaseAdmin
    ? (token, checkRevoked = true) => firebaseAdmin.auth().verifyIdToken(token, checkRevoked)
    : null);
  const getUser = deps.getUser || (firebaseAdmin
    ? (uid) => firebaseAdmin.auth().getUser(uid)
    : null);

  const readSession = sessionReader({
    verifyToken,
    identity,
    authState: state,
    passkeysCollection: passkeys,
    getUser,
    cookieName: SESSION_COOKIE,
    now
  });

  const limitWrite = deps.rateLimit
    ? deps.rateLimit({ windowMs: 60_000, max: 20, key: 'phase02-auth-write' })
    : (req, res, next) => next();
  const limitRead = deps.rateLimit
    ? deps.rateLimit({ windowMs: 60_000, max: 60, key: 'phase02-auth-read' })
    : (req, res, next) => next();

  const router = express.Router();

  // Cookie-authenticated writes, including login, require our browser origin.
  router.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.headers['sec-fetch-site'] === 'cross-site' || !resolveOrigin(req, allowedOrigins, env)) {
      return res.status(403).json({ ok: false, error: 'UNTRUSTED_ORIGIN' });
    }
    next();
  });

  function setNoStore(res) {
    res.set('Cache-Control', 'no-store, max-age=0');
  }

  function unavailable(res) {
    setNoStore(res);
    return res.status(503).json({ ok: false, error: 'AUTH_UNAVAILABLE' });
  }

  function isFresh(session) {
    const anchor = session.authTimeMs;
    const age = now() - anchor;
    return Number.isSafeInteger(anchor) && age >= 0 && age <= FRESH_AUTH_MS;
  }

  async function establishSession(req, res, { uid, spid, provider, authTimeMs, keyId = null, connector = null }) {
    const token = randomBytes(32).toString('base64url');
    const issued = now();
    const expires = issued + SESSION_TTL_MS;
    await state.create('session', token, {
      uid, spid, provider,
      authTimeMs: Number.isSafeInteger(authTimeMs) ? authTimeMs : null,
      issued, expires,
      keyId: keyId || null,
      connector: connector || null
    });
    const oldToken = parseCookie(req, SESSION_COOKIE);
    if (oldToken) await state.remove('session', oldToken).catch(() => {});
    const secure = isSecureRequest(req);
    res.setHeader('Set-Cookie', [
      cookieString(SESSION_COOKIE, token, SESSION_TTL_MS / 1000, secure),
      cookieString(CHALLENGE_COOKIE, '', 0, secure)
    ]);
    return { token, issued, expires };
  }

  function resolveRpAndOrigin(req) {
    const origin = resolveOrigin(req, allowedOrigins, env);
    if (!origin) return null;
    const rpID = deps.rpId || env.PHASE02_RP_ID || new URL(origin).hostname;
    return { origin, rpID };
  }

  function isAllowedLineRedirect(uri) {
    let parsed;
    try { parsed = new URL(String(uri || '').trim()); }
    catch { return false; }
    if (allowedLineRedirects.size > 0) return allowedLineRedirects.has(parsed.href);
    if (allowedOrigins.has(parsed.origin)) return true;
    return !isProductionEnv(env) && allowedOrigins.size === 0 && parsed.protocol === 'http:' && isLocalhostHost(parsed.host);
  }

  async function requireSession(req, res) {
    if (!db || !identity || !state) { unavailable(res); return null; }
    try {
      const s = await readSession(req);
      if (!s) {
        setNoStore(res);
        res.status(401).json({ ok: false, error: 'login_required' });
        return null;
      }
      return s;
    } catch {
      setNoStore(res);
      res.status(401).json({ ok: false, error: 'login_required' });
      return null;
    }
  }

  /* ───────── 1. Firebase ID Token ログイン ───────── */
  router.post('/auth/firebase', limitWrite, async (req, res) => {
    setNoStore(res);
    if (!db || !identity || !state || !verifyToken) return unavailable(res);
    const idToken = String((req.body && req.body.idToken) || '').trim();
    if (!idToken) return res.status(400).json({ ok: false, error: 'MISSING_TOKEN' });
    let decoded;
    try {
      decoded = await verifyToken(idToken, true);
    } catch {
      return res.status(401).json({ ok: false, error: 'INVALID_AUTH_TOKEN' });
    }
    const uid = String(decoded && decoded.uid || '');
    const signInProvider = String(decoded?.firebase?.sign_in_provider || '');
    if (!uid || !signInProvider || signInProvider === 'anonymous' || uid.startsWith('writer:')) {
      return res.status(403).json({ ok: false, error: 'PERMANENT_ACCOUNT_REQUIRED' });
    }
    const provider = deriveProvider(uid, decoded);
    if (!['google', 'email', 'line', 'wallet'].includes(provider)) {
      return res.status(403).json({ ok: false, error: 'UNSUPPORTED_PROVIDER' });
    }
    try {
      if (typeof ensureVerifiedAccount === 'function') {
        await ensureVerifiedAccount(db, decoded);
      }
      const resolved = await identity.resolveForUid(uid, {
        signInProvider,
        linkedBy: 'phase02-login',
        strict: true
      });
      const authTimeMs = Number.isSafeInteger(decoded.auth_time) ? decoded.auth_time * 1000 : null;
      await establishSession(req, res, { uid, spid: resolved.spid, provider, authTimeMs });
      return res.json({
        ok: true,
        schoolParkId: resolved.spid,
        provider,
        emailVerified: decoded.email_verified === true
      });
    } catch (e) {
      const code = String(e && e.message || '');
      if (code === 'IDENTITY_REVIEW_REQUIRED') return res.status(403).json({ ok: false, error: 'IDENTITY_REVIEW_REQUIRED' });
      if (code === 'CORRUPT_AUTH_LINK') return res.status(503).json({ ok: false, error: 'IDENTITY_UNAVAILABLE' });
      return res.status(500).json({ ok: false, error: 'LOGIN_FAILED' });
    }
  });

  /* ───────── 2. LINE 認証（state 単回消費 + ブラウザ束縛 + allowlist + verifyLineCode 再利用） ───────── */
  router.post('/auth/line/start', limitWrite, async (req, res) => {
    setNoStore(res);
    if (!db || !state) return unavailable(res);
    const redirectUri = String((req.body && req.body.redirectUri) || '').trim();
    const mode = req.body && req.body.mode === 'link' ? 'link' : 'login';
    if (!isAllowedLineRedirect(redirectUri)) {
      return res.status(400).json({ ok: false, error: 'INVALID_REDIRECT_URI' });
    }
    let session = null;
    if (mode === 'link') {
      session = await requireSession(req, res);
      if (!session) return;
      if (!isFresh(session)) return res.status(401).json({ ok: false, error: 'recent_login_required' });
    }
    const lineState = randomBytes(24).toString('base64url');
    const bindSecret = randomBytes(24).toString('base64url');
    await state.create('line_state', lineState, {
      redirectUri,
      mode,
      uid: session ? session.uid : null,
      spid: session ? session.passportId : null,
      bindHash: sha256(bindSecret),
      expires: now() + 10 * 60 * 1000
    });
    res.setHeader('Set-Cookie', cookieString(LINE_BIND_COOKIE, bindSecret, 600, isSecureRequest(req)));
    return res.json({ ok: true, state: lineState, redirectUri, mode });
  });

  router.post('/auth/line/callback', limitWrite, async (req, res) => {
    setNoStore(res);
    if (!db || !identity || !state) return unavailable(res);
    const code = String((req.body && req.body.code) || '').trim();
    const lineState = String((req.body && req.body.state) || '').trim();
    const redirectUri = String((req.body && req.body.redirectUri) || '').trim();
    const bindSecret = parseCookie(req, LINE_BIND_COOKIE);
    const clearBind = cookieString(LINE_BIND_COOKIE, '', 0, isSecureRequest(req));
    if (!code || !lineState || !redirectUri) {
      res.setHeader('Set-Cookie', clearBind);
      return res.status(400).json({ ok: false, error: 'MISSING_PARAMS' });
    }
    const stored = await state.consume('line_state', lineState);
    if (!stored || !bindSecret || stored.bindHash !== sha256(bindSecret) || stored.redirectUri !== redirectUri) {
      res.setHeader('Set-Cookie', clearBind);
      return res.status(401).json({ ok: false, error: 'INVALID_LINE_STATE' });
    }
    let profile;
    try {
      profile = await verifyLineCode({ code, redirectUri });
    } catch (e) {
      res.setHeader('Set-Cookie', clearBind);
      return res.status(e.status === 500 ? 500 : 401).json({
        ok: false,
        error: e.message === 'LINE_NOT_CONFIGURED' ? 'LINE_NOT_CONFIGURED' : 'LINE_AUTH_FAILED'
      });
    }
    const lineUid = 'line:' + profile.sub;
    try {
      if (stored.mode === 'link') {
        const session = await readSession(req);
        if (!session || session.uid !== stored.uid || session.passportId !== stored.spid) {
          res.setHeader('Set-Cookie', clearBind);
          return res.status(401).json({ ok: false, error: 'session_changed' });
        }
        const ticket = await identity.issueLinkTicket(session.passportId, session.uid, { enforceLimit: true });
        const linked = await identity.completeLinkWithTicket(ticket.ticket, lineUid, { signInProvider: 'custom' });
        res.setHeader('Set-Cookie', clearBind);
        return res.json({ ok: true, linked: true, already: !!linked.already, schoolParkId: linked.spid });
      }

      const decodedLine = {
        uid: lineUid,
        provider: 'line',
        name: profile.name || '',
        picture: profile.picture || '',
        firebase: { sign_in_provider: 'custom' }
      };
      if (typeof ensureVerifiedAccount === 'function') {
        await ensureVerifiedAccount(db, decodedLine);
      }
      const resolved = await identity.resolveForUid(lineUid, {
        signInProvider: 'custom',
        linkedBy: 'phase02-line',
        strict: true
      });
      const sess = await establishSession(req, res, {
        uid: lineUid,
        spid: resolved.spid,
        provider: 'line',
        authTimeMs: now()
      });
      const currentCookies = res.getHeader('Set-Cookie');
      const nextCookies = Array.isArray(currentCookies) ? [...currentCookies, clearBind] : [clearBind];
      res.setHeader('Set-Cookie', nextCookies);
      const firebaseToken = firebaseAdmin
        ? await firebaseAdmin.auth().createCustomToken(lineUid, { provider: 'line', name: profile.name || '', picture: profile.picture || '' })
        : null;
      return res.json({
        ok: true,
        schoolParkId: resolved.spid,
        provider: 'line',
        expiresAt: sess.expires,
        ...(firebaseToken ? { firebaseToken } : {})
      });
    } catch (e) {
      res.setHeader('Set-Cookie', clearBind);
      const code2 = String(e && e.message || '');
      if (code2 === 'AUTH_LINKED_TO_OTHER') return res.status(409).json({ ok: false, error: 'AUTH_LINKED_TO_OTHER' });
      if (code2 === 'LINK_LIMIT_REACHED') return res.status(409).json({ ok: false, error: 'LINK_LIMIT_REACHED' });
      if (code2 === 'IDENTITY_REVIEW_REQUIRED') return res.status(403).json({ ok: false, error: 'IDENTITY_REVIEW_REQUIRED' });
      return res.status(500).json({ ok: false, error: 'LINE_LOGIN_FAILED' });
    }
  });

  /* ───────── 3. 外部 Wallet 認証・連携（ドメイン・チェーン・mode 束縛） ───────── */
  router.get('/auth/wallet/nonce', limitRead, async (req, res) => {
    setNoStore(res);
    if (!db || !state) return unavailable(res);
    const mode = req.query.mode === 'link' ? 'link' : req.query.mode === 'login' ? 'login' : '';
    if (!mode) return res.status(400).json({ ok: false, error: 'INVALID_MODE' });
    const rp = resolveRpAndOrigin(req);
    if (!rp) return res.status(403).json({ ok: false, error: 'UNTRUSTED_ORIGIN' });
    const ethers = deps.ethers || require('ethers');
    let address;
    try { address = ethers.utils.getAddress(String(req.query.address || '').trim()); }
    catch { return res.status(400).json({ ok: false, error: 'INVALID_ADDRESS' }); }

    let session = null;
    if (mode === 'link') {
      session = await requireSession(req, res);
      if (!session) return;
      if (!isFresh(session)) return res.status(401).json({ ok: false, error: 'recent_login_required' });
    }

    const nonce = randomUUID();
    const issuedAt = new Date(now()).toISOString();
    const domain = new URL(rp.origin).host;
    const message = [
      mode === 'link'
        ? 'SchoolPark Passport にこのウォレットを連携します。'
        : 'SchoolPark にこのウォレットでログインします。',
      'このメッセージへの署名では送金しません（手数料はかかりません）。',
      '',
      `domain: ${domain}`,
      'chainId: 137',
      `mode: ${mode}`,
      ...(session ? [`passportId: ${session.passportId}`] : []),
      `address: ${address}`,
      `nonce: ${nonce}`,
      `issuedAt: ${issuedAt}`
    ].join('\n');

    await state.create('wallet_nonce', nonce, {
      mode,
      address,
      domain,
      origin: rp.origin,
      chainId: 137,
      message,
      uid: session ? session.uid : null,
      spid: session ? session.passportId : null,
      expires: now() + NONCE_TTL_MS
    });
    return res.json({ ok: true, nonce, message, domain, chainId: 137, mode, issuedAt, expiresInMs: NONCE_TTL_MS });
  });

  router.post('/auth/wallet/verify', limitWrite, async (req, res) => {
    setNoStore(res);
    if (!db || !identity || !state) return unavailable(res);
    const rp = resolveRpAndOrigin(req);
    if (!rp) return res.status(403).json({ ok: false, error: 'UNTRUSTED_ORIGIN' });
    const body = req.body || {};
    const nonce = String(body.nonce || '').trim();
    const mode = body.mode === 'link' ? 'link' : body.mode === 'login' ? 'login' : '';
    const signature = String(body.signature || '');
    if (!nonce || !mode || !body.address || !signature) {
      return res.status(400).json({ ok: false, error: 'MISSING_PARAMS' });
    }
    if (body.chainId !== undefined && Number(body.chainId) !== 137) {
      return res.status(400).json({ ok: false, error: 'WRONG_CHAIN' });
    }

    const issued = await state.consume('wallet_nonce', nonce);
    if (!issued) return res.status(401).json({ ok: false, error: 'NONCE_EXPIRED' });
    if (issued.mode !== mode) return res.status(401).json({ ok: false, error: 'NONCE_MODE_MISMATCH' });
    if (issued.origin !== rp.origin) return res.status(403).json({ ok: false, error: 'ORIGIN_MISMATCH' });

    const ethers = deps.ethers || require('ethers');
    let checksummed;
    try { checksummed = ethers.utils.getAddress(String(body.address).trim()); }
    catch { return res.status(400).json({ ok: false, error: 'INVALID_ADDRESS' }); }
    if (checksummed !== issued.address) return res.status(401).json({ ok: false, error: 'ADDRESS_MISMATCH' });

    const verified = await verifyWalletSignature(checksummed, issued.message, signature);
    if (!verified.ok) {
      return res.status(verified.code === 'SIGNATURE_CHECK_UNAVAILABLE' ? 503 : 401).json({ ok: false, error: verified.code });
    }

    // HashPort / WalletConnect ラベルの整合性（WalletConnect 実接続証跡があるときのみ hashport/walletconnect として扱う）
    let connector = 'metamask';
    if (body.connector === 'walletconnect' || body.connector === 'hashport') {
      const peerName = String(body.walletConnectPeer?.name || '').trim();
      if (peerName) {
        connector = /hashport/i.test(peerName) || body.connector === 'hashport' ? 'hashport' : 'walletconnect';
      } else if (body.connector === 'walletconnect') {
        connector = 'walletconnect';
      }
    }

    try {
      if (mode === 'link') {
        const session = await readSession(req);
        if (!session || session.uid !== issued.uid || session.passportId !== issued.spid) {
          return res.status(403).json({ ok: false, error: 'NONCE_OWNER_MISMATCH' });
        }
        await identity.registerWalletLink(session.passportId, checksummed.toLowerCase(), {
          source: `phase02-${connector}`
        });
        return res.json({
          ok: true,
          linked: true,
          schoolParkId: session.passportId,
          address: checksummed,
          connector
        });
      }

      const uid = 'wallet:' + checksummed.toLowerCase();
      const decodedWallet = {
        uid,
        provider: 'wallet',
        address: checksummed,
        firebase: { sign_in_provider: 'custom' }
      };
      if (typeof ensureVerifiedAccount === 'function') {
        await ensureVerifiedAccount(db, decodedWallet);
      }
      const resolved = await identity.resolveForUid(uid, {
        signInProvider: 'custom',
        linkedBy: `phase02-${connector}`,
        strict: true
      });
      await establishSession(req, res, {
        uid,
        spid: resolved.spid,
        provider: 'wallet',
        authTimeMs: now(),
        connector
      });
      const firebaseToken = firebaseAdmin
        ? await firebaseAdmin.auth().createCustomToken(uid, { provider: 'wallet', address: checksummed })
        : null;
      return res.json({
        ok: true,
        schoolParkId: resolved.spid,
        provider: 'wallet',
        connector,
        address: checksummed,
        ...(firebaseToken ? { firebaseToken } : {})
      });
    } catch (e) {
      const code = String(e && e.message || '');
      if (code === 'WALLET_LINKED_TO_OTHER') return res.status(409).json({ ok: false, error: 'WALLET_LINKED_TO_OTHER' });
      if (code === 'IDENTITY_REVIEW_REQUIRED') return res.status(403).json({ ok: false, error: 'IDENTITY_REVIEW_REQUIRED' });
      return res.status(500).json({ ok: false, error: 'WALLET_VERIFY_FAILED' });
    }
  });

  /* ───────── 4. パスキー（WebAuthn・Firestore永続化・付け替え/孤児防止） ───────── */
  router.post('/auth/passkey/register-options', limitWrite, async (req, res) => {
    setNoStore(res);
    const session = await requireSession(req, res);
    if (!session) return;
    if (!isFresh(session)) return res.status(401).json({ ok: false, error: 'recent_login_required' });
    const rp = resolveRpAndOrigin(req);
    if (!rp) return res.status(403).json({ ok: false, error: 'UNTRUSTED_ORIGIN' });

    const existing = await passkeys.where('uid', '==', session.uid).get();
    if (existing.docs.length > 0 && !session.keyId) {
      return res.status(403).json({ ok: false, error: 'passkey_reauthentication_required' });
    }
    const options = await webauthn.generateRegistrationOptions({
      rpName: 'SchoolPark',
      rpID: rp.rpID,
      userID: Buffer.from(sha256(session.uid), 'hex'),
      userName: session.passportId,
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      excludeCredentials: existing.docs.map((d) => ({ id: d.data().id }))
    });
    const ticket = randomBytes(32).toString('base64url');
    const oldChallenge = parseCookie(req, CHALLENGE_COOKIE);
    if (oldChallenge) await state.remove('challenge', oldChallenge).catch(() => {});
    const sessionCookie = parseCookie(req, SESSION_COOKIE);
    await state.create('challenge', ticket, {
      kind: 'register',
      challenge: options.challenge,
      uid: session.uid,
      spid: session.passportId,
      sessionHash: sessionCookie ? sha256(sessionCookie) : sha256(session.uid),
      origin: rp.origin,
      rpID: rp.rpID,
      expires: now() + CHALLENGE_TTL_MS
    });
    res.setHeader('Set-Cookie', cookieString(CHALLENGE_COOKIE, ticket, CHALLENGE_TTL_MS / 1000, isSecureRequest(req)));
    return res.json(options);
  });

  router.post('/auth/passkey/register-finish', limitWrite, async (req, res) => {
    setNoStore(res);
    const session = await requireSession(req, res);
    if (!session) return;
    if (!isFresh(session)) return res.status(401).json({ ok: false, error: 'recent_login_required' });
    const rp = resolveRpAndOrigin(req);
    if (!rp) return res.status(403).json({ ok: false, error: 'UNTRUSTED_ORIGIN' });

    const ticket = parseCookie(req, CHALLENGE_COOKIE);
    const clearChallenge = cookieString(CHALLENGE_COOKIE, '', 0, isSecureRequest(req));
    const challengeDoc = await state.consume('challenge', ticket);
    const sessionCookie = parseCookie(req, SESSION_COOKIE);
    const expectedHash = sessionCookie ? sha256(sessionCookie) : sha256(session.uid);
    if (!challengeDoc || challengeDoc.kind !== 'register' || challengeDoc.uid !== session.uid ||
        challengeDoc.spid !== session.passportId || challengeDoc.sessionHash !== expectedHash ||
        challengeDoc.origin !== rp.origin || !req.body || typeof req.body.id !== 'string') {
      res.setHeader('Set-Cookie', clearChallenge);
      return res.status(400).json({ ok: false, error: 'invalid_ceremony' });
    }

    let proof;
    try {
      proof = await webauthn.verifyRegistrationResponse({
        response: req.body,
        expectedChallenge: challengeDoc.challenge,
        expectedOrigin: rp.origin,
        expectedRPID: rp.rpID,
        requireUserVerification: true
      });
    } catch {
      res.setHeader('Set-Cookie', clearChallenge);
      return res.status(400).json({ ok: false, error: 'invalid_registration' });
    }
    if (!proof || !proof.verified || !proof.registrationInfo) {
      res.setHeader('Set-Cookie', clearChallenge);
      return res.status(400).json({ ok: false, error: 'invalid_registration' });
    }

    const cred = proof.registrationInfo.credential;
    const keyHash = sha256(cred.id);
    const keyRef = passkeys.doc(keyHash);
    const ownerRef = passkeyOwners.doc(session.uid);

    try {
      await db.runTransaction(async (tx) => {
        const [kSnap, oSnap] = await Promise.all([tx.get(keyRef), tx.get(ownerRef)]);
        if (kSnap.exists) {
          const err = new Error('passkey_already_registered');
          err.status = 409;
          throw err;
        }
        const ownedIds = oSnap.exists && Array.isArray(oSnap.data().keyIds) ? oSnap.data().keyIds : [];
        if (ownedIds.length > 0 && !session.keyId) {
          const err = new Error('passkey_reauthentication_required');
          err.status = 403;
          throw err;
        }
        if (session.keyId) {
          const authKeySnap = await tx.get(passkeys.doc(session.keyId));
          if (!authKeySnap.exists || authKeySnap.data().uid !== session.uid) {
            const err = new Error('key_revoked');
            err.status = 401;
            throw err;
          }
        }
        tx.create(keyRef, {
          uid: session.uid,
          spid: session.passportId,
          id: cred.id,
          publicKey: Buffer.from(cred.publicKey).toString('base64url'),
          counter: cred.counter,
          createdAt: now()
        });
        tx.set(ownerRef, {
          uid: session.uid,
          spid: session.passportId,
          keyIds: [...new Set([...ownedIds, keyHash])],
          updatedAt: now()
        }, { merge: true });
      });
      res.setHeader('Set-Cookie', clearChallenge);
      return res.json({ ok: true, keyId: keyHash });
    } catch (e) {
      res.setHeader('Set-Cookie', clearChallenge);
      return res.status(e.status || 500).json({ ok: false, error: e.message || 'registration_failed' });
    }
  });

  router.post('/auth/passkey/login-options', limitWrite, async (req, res) => {
    setNoStore(res);
    if (!db || !state) return unavailable(res);
    const rp = resolveRpAndOrigin(req);
    if (!rp) return res.status(403).json({ ok: false, error: 'UNTRUSTED_ORIGIN' });

    const options = await webauthn.generateAuthenticationOptions({
      rpID: rp.rpID,
      userVerification: 'required'
    });
    const ticket = randomBytes(32).toString('base64url');
    const oldChallenge = parseCookie(req, CHALLENGE_COOKIE);
    if (oldChallenge) await state.remove('challenge', oldChallenge).catch(() => {});
    await state.create('challenge', ticket, {
      kind: 'login',
      challenge: options.challenge,
      origin: rp.origin,
      rpID: rp.rpID,
      expires: now() + CHALLENGE_TTL_MS
    });
    res.setHeader('Set-Cookie', cookieString(CHALLENGE_COOKIE, ticket, CHALLENGE_TTL_MS / 1000, isSecureRequest(req)));
    return res.json(options);
  });

  router.post('/auth/passkey/login-finish', limitWrite, async (req, res) => {
    setNoStore(res);
    if (!db || !identity || !state) return unavailable(res);
    const rp = resolveRpAndOrigin(req);
    if (!rp) return res.status(403).json({ ok: false, error: 'UNTRUSTED_ORIGIN' });

    const ticket = parseCookie(req, CHALLENGE_COOKIE);
    const clearChallenge = cookieString(CHALLENGE_COOKIE, '', 0, isSecureRequest(req));
    const challengeDoc = await state.consume('challenge', ticket);
    if (!challengeDoc || challengeDoc.kind !== 'login' || challengeDoc.origin !== rp.origin ||
        !req.body || typeof req.body.id !== 'string') {
      res.setHeader('Set-Cookie', clearChallenge);
      return res.status(400).json({ ok: false, error: 'invalid_ceremony' });
    }

    const keyHash = sha256(req.body.id);
    const keyRef = passkeys.doc(keyHash);
    const savedAt = now();
    let keyData;
    try {
      keyData = await db.runTransaction(async (tx) => {
        const snap = await tx.get(keyRef);
        const k = snap.exists ? snap.data() : null;
        if (!k) {
          const err = new Error('unknown_key');
          err.status = 403;
          throw err;
        }
        const proof = await webauthn.verifyAuthenticationResponse({
          response: req.body,
          expectedChallenge: challengeDoc.challenge,
          expectedOrigin: rp.origin,
          expectedRPID: rp.rpID,
          requireUserVerification: true,
          credential: {
            id: k.id,
            counter: k.counter,
            publicKey: Buffer.from(k.publicKey, 'base64url')
          }
        });
        if (!proof || !proof.verified) {
          const err = new Error('invalid_assertion');
          err.status = 403;
          throw err;
        }
        tx.set(keyRef, { counter: proof.authenticationInfo.newCounter, lastUsedAt: savedAt }, { merge: true });
        return k;
      });

      if (String(keyData.uid).startsWith('writer:')) {
        res.setHeader('Set-Cookie', clearChallenge);
        return res.status(403).json({ ok: false, error: 'identity_changed' });
      }
      if (typeof getUser === 'function') {
        const user = await getUser(keyData.uid);
        if (!user || user.disabled || (user.tokensValidAfterTime && Date.parse(user.tokensValidAfterTime) > savedAt)) {
          res.setHeader('Set-Cookie', clearChallenge);
          return res.status(403).json({ ok: false, error: 'identity_changed' });
        }
      }
      const resolvedSpid = await identity.findByUid(keyData.uid);
      const record = await identity.readIdentity(keyData.spid);
      if (resolvedSpid !== keyData.spid || !record || record.status !== 'active' || record.duplicateReview) {
        res.setHeader('Set-Cookie', clearChallenge);
        return res.status(403).json({ ok: false, error: 'identity_changed' });
      }
      await establishSession(req, res, {
        uid: keyData.uid,
        spid: keyData.spid,
        provider: 'passkey',
        authTimeMs: savedAt,
        keyId: keyHash
      });
      return res.json({ ok: true, schoolParkId: keyData.spid, provider: 'passkey' });
    } catch (e) {
      res.setHeader('Set-Cookie', clearChallenge);
      return res.status(e.status || 403).json({ ok: false, error: e.message || 'invalid_assertion' });
    }
  });

  router.post('/auth/passkey/remove', limitWrite, async (req, res) => {
    setNoStore(res);
    const session = await requireSession(req, res);
    if (!session) return;
    if (!isFresh(session)) return res.status(401).json({ ok: false, error: 'recent_login_required' });
    if (!session.keyId) return res.status(403).json({ ok: false, error: 'passkey_reauthentication_required' });
    const credId = String((req.body && req.body.id) || '').trim();
    if (!credId) return res.status(400).json({ ok: false, error: 'invalid_key' });

    const targetHash = sha256(credId);
    const targetRef = passkeys.doc(targetHash);
    const ownerRef = passkeyOwners.doc(session.uid);
    try {
      await db.runTransaction(async (tx) => {
        const [tSnap, oSnap] = await Promise.all([tx.get(targetRef), tx.get(ownerRef)]);
        const data = tSnap.exists ? tSnap.data() : null;
        if (!data || data.uid !== session.uid || data.spid !== session.passportId) {
          const err = new Error('not_owner');
          err.status = 403;
          throw err;
        }
        tx.delete(targetRef);
        const ownedIds = oSnap.exists && Array.isArray(oSnap.data().keyIds) ? oSnap.data().keyIds : [];
        tx.set(ownerRef, {
          keyIds: ownedIds.filter((id) => id !== targetHash),
          updatedAt: now()
        }, { merge: true });
      });
      return res.json({ ok: true });
    } catch (e) {
      return res.status(e.status || 500).json({ ok: false, error: e.message || 'remove_failed' });
    }
  });

  /* ───────── 5. ログアウト・セッション照会 ───────── */
  router.post('/auth/logout', async (req, res) => {
    setNoStore(res);
    if (state) {
      const sessToken = parseCookie(req, SESSION_COOKIE);
      const chToken = parseCookie(req, CHALLENGE_COOKIE);
      const lineToken = parseCookie(req, LINE_BIND_COOKIE);
      if (sessToken) await state.remove('session', sessToken).catch(() => {});
      if (chToken) await state.remove('challenge', chToken).catch(() => {});
      if (lineToken) await state.remove('line_state', lineToken).catch(() => {});
    }
    const secure = isSecureRequest(req);
    res.setHeader('Set-Cookie', [
      cookieString(SESSION_COOKIE, '', 0, secure),
      cookieString(CHALLENGE_COOKIE, '', 0, secure),
      cookieString(LINE_BIND_COOKIE, '', 0, secure)
    ]);
    return res.json({ ok: true });
  });

  router.get('/auth/me', limitRead, async (req, res) => {
    setNoStore(res);
    const session = await requireSession(req, res);
    if (!session) return;
    const keysSnap = await passkeys.where('uid', '==', session.uid).get();
    return res.json({
      ok: true,
      authenticated: true,
      uid: session.uid,
      schoolParkId: session.passportId,
      provider: session.provider,
      recentAuth: isFresh(session),
      passkeyAuthenticated: Boolean(session.keyId),
      passkeys: keysSnap.docs.map((d) => ({ id: d.data().id, createdAt: d.data().createdAt }))
    });
  });

  /* ───────── 6. 連携引換券（再認証・レート制限・上限8・writer/匿名拒否） ───────── */
  router.post('/passport/link/ticket', limitWrite, async (req, res) => {
    setNoStore(res);
    const session = await requireSession(req, res);
    if (!session) return;
    if (String(session.uid).startsWith('writer:') || session.provider === 'anonymous' || session.provider === 'writer') {
      return res.status(403).json({ ok: false, error: 'PERMANENT_ACCOUNT_REQUIRED' });
    }
    if (!isFresh(session)) {
      return res.status(401).json({ ok: false, error: 'recent_login_required' });
    }

    const rateRef = db.collection('phase02_auth_state').doc('ticket_rate_' + sha256(session.passportId));
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(rateRef);
        const t = now();
        const times = snap.exists && Array.isArray(snap.data().at)
          ? snap.data().at.filter((ms) => t - ms < TICKET_WINDOW_MS)
          : [];
        if (times.length >= TICKET_WINDOW_MAX) {
          const err = new Error('RATE_LIMITED');
          err.status = 429;
          throw err;
        }
        times.push(t);
        tx.set(rateRef, { at: times, expires: t + TICKET_WINDOW_MS });
      });
      const ticket = await identity.issueLinkTicket(session.passportId, session.uid, { enforceLimit: true });
      return res.json({ ok: true, ...ticket });
    } catch (e) {
      const code = String(e && e.message || '');
      if (e.status === 429 || code === 'RATE_LIMITED') return res.status(429).json({ ok: false, error: 'RATE_LIMITED' });
      if (code === 'LINK_LIMIT_REACHED') return res.status(409).json({ ok: false, error: 'LINK_LIMIT_REACHED' });
      if (code === 'IDENTITY_REVIEW_REQUIRED') return res.status(403).json({ ok: false, error: 'IDENTITY_REVIEW_REQUIRED' });
      return res.status(500).json({ ok: false, error: 'TICKET_FAILED' });
    }
  });

  router.post('/passport/link/complete', limitWrite, async (req, res) => {
    setNoStore(res);
    if (!db || !identity || !state || !verifyToken) return unavailable(res);
    const ticket = String((req.body && req.body.ticket) || '').trim();
    if (!ticket) return res.status(400).json({ ok: false, error: 'MISSING_TICKET' });
    const bearer = /^Bearer ([^\s]+)$/.exec(String(req.headers.authorization || ''));
    const rawToken = bearer ? bearer[1] : String((req.body && req.body.idToken) || '').trim();
    if (!rawToken) return res.status(401).json({ ok: false, error: 'AUTH_REQUIRED' });

    let decoded;
    try {
      decoded = await verifyToken(rawToken, true);
    } catch {
      return res.status(401).json({ ok: false, error: 'INVALID_AUTH_TOKEN' });
    }
    const uid = String(decoded && decoded.uid || '');
    const signInProvider = String(decoded?.firebase?.sign_in_provider || '');
    if (!uid || !signInProvider || signInProvider === 'anonymous' || uid.startsWith('writer:')) {
      return res.status(403).json({ ok: false, error: 'PERMANENT_ACCOUNT_REQUIRED' });
    }

    try {
      if (typeof ensureVerifiedAccount === 'function') {
        await ensureVerifiedAccount(db, decoded);
      }
      const out = await identity.completeLinkWithTicket(ticket, uid, { signInProvider });
      return res.json({
        ok: true,
        schoolParkId: out.spid,
        already: !!out.already,
        passport: identity.publicView(out.identity)
      });
    } catch (e) {
      const code = String(e && e.message || '');
      if (code === 'LINK_LIMIT_REACHED') return res.status(409).json({ ok: false, error: 'LINK_LIMIT_REACHED' });
      if (code === 'AUTH_LINKED_TO_OTHER') return res.status(409).json({ ok: false, error: 'AUTH_LINKED_TO_OTHER' });
      if (code === 'IDENTITY_REVIEW_REQUIRED') return res.status(403).json({ ok: false, error: 'IDENTITY_REVIEW_REQUIRED' });
      if (['TICKET_NOT_FOUND', 'TICKET_USED', 'TICKET_EXPIRED', 'TICKET_BROKEN'].includes(code)) {
        return res.status(400).json({ ok: false, error: code });
      }
      return res.status(500).json({ ok: false, error: 'LINK_FAILED' });
    }
  });

  /* ───────── 7. Passport 正本表示（見本なし・実台帳のみ） ───────── */
  router.get('/passport', limitRead, async (req, res) => {
    setNoStore(res);
    const session = await requireSession(req, res);
    if (!session) return;
    const spid = session.passportId;
    const record = await identity.readIdentity(spid);
    if (!record || record.status !== 'active' || record.duplicateReview) {
      return res.status(403).json({ ok: false, error: 'IDENTITY_REVIEW_REQUIRED' });
    }
    const view = identity.publicView(record);
    const verifiedWallets = typeof identity.addressesForSpid === 'function'
      ? await identity.addressesForSpid(spid)
      : [];
    const [accountSnap, onboardingSnap, keysSnap, kycState, requestsList] = await Promise.all([
      db.collection('ches_accounts').doc(session.uid).get().catch(() => null),
      db.collection('sp_onboarding').doc(session.uid).get().catch(() => null),
      passkeys.where('spid', '==', spid).get().catch(() => null),
      apps.currentKyc(spid).catch(() => null),
      apps.read(spid).catch(() => [])
    ]);

    let trust = { status: 'unavailable' };
    try {
      const accountData = accountSnap && accountSnap.exists ? (accountSnap.data() || {}) : {};
      const trustKeys = [...new Set([
        ...verifiedWallets,
        String(accountData.chesAddress || '').toLowerCase(),
        String(accountData.walletAddress || '').toLowerCase()
      ].filter((a) => /^0x[0-9a-f]{40}$/.test(a)))];
      let trusted = false;
      let wisdomCount = 0;
      for (const addr of trustKeys) {
        const tSnap = await db.collection('sp_trust').doc(addr).get();
        if (tSnap.exists) trusted = true;
        const wSnap = await db.collection('sp_wisdom').where('author', '==', addr).get();
        wisdomCount += wSnap.size || 0;
      }
      trust = { status: 'ok', trusted, wisdomCount };
    } catch {
      trust = { status: 'unavailable' };
    }

    const migrationReq = (requestsList || []).find((r) => r && r.kind === 'migration') || { status: 'not_started' };
    return res.json({
      ok: true,
      schoolParkId: spid,
      createdAt: view.createdAt,
      status: view.status,
      displayName: accountSnap && accountSnap.exists ? (accountSnap.data().displayName || '') : '',
      currentProvider: session.provider,
      links: view.links,
      verifiedWallets,
      passkeys: keysSnap ? keysSnap.docs.map((d) => ({ id: d.data().id, createdAt: d.data().createdAt })) : [],
      maxLoginLinks: MAX_LOGIN_LINKS,
      kyc: kycState || { passportId: spid, status: 'not_checked' },
      adventure: onboardingSnap && onboardingSnap.exists ? { done: onboardingSnap.data().done === true } : null,
      trust,
      migration: migrationReq
    });
  });

  return { router, readSession, establishSession, isFresh };
}

module.exports = { createPhase02AuthRouter, SESSION_COOKIE, CHALLENGE_COOKIE, LINE_BIND_COOKIE };
