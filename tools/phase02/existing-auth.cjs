'use strict';
// Existing Emu identity and signature implementations, with read operations only.
const { createRequire } = require('node:module');
const requireBackend = createRequire(require('node:path').join(__dirname, '../../backend/package.json'));
const ethers = requireBackend('ethers');
const { createIdentity } = require('../../backend/identity');
const { createEntitlement } = require('../../backend/entitlement');
const { createWalletSignatureVerifier } = require('../../backend/wallet-signature');
const { verifyLineCode } = require('../../backend/line-verify');

function existingAccounts(db, readNft = async () => ({ status: 'unknown' })) {
  const identity = createIdentity({ db, ethers });
  const entitlement = createEntitlement({ db });
  return async function readExisting(uid) {
    const passportId = await identity.findByUid(uid);
    if (!passportId) throw new Error('EXISTING_PASSPORT_REQUIRED');
    const [record, accountDoc, verifiedDoc, addresses] = await Promise.all([
      identity.readIdentity(passportId),
      db.collection('ches_accounts').doc(uid).get(),
      db.collection('ches_verified_accounts').doc(uid).get(),
      identity.addressesForSpid(passportId)
    ]);
    const account = accountDoc.data(), verified = verifiedDoc.data();
    if (!record || record.spid !== passportId || record.status !== 'active' || record.duplicateReview ||
        (account?.spid && account.spid !== passportId) || (verified?.spid && verified.spid !== passportId))
      throw new Error('IDENTITY_REVIEW_REQUIRED');
    for (const addr of [account?.walletAddress, account?.chesAddress, verified?.walletAddress, verified?.chesAddress]) {
      if (typeof addr === 'string' && /^0x[0-9a-fA-F]{40}$/.test(addr) && !addresses.some(x => x.toLowerCase() === addr.toLowerCase())) addresses.push(addr.toLowerCase());
    }
    // Google/LINE custody addresses are shown on Passport and must be included
    // in the read-only on-chain lookup. Zero balance stays unknown.
    const assetWallets = addresses.slice();
    // Reuse the existing operator-maintained paid_users/Passport association.
    // This is not an on-chain ownership assertion, and never creates a qualification.
    identity.forget(passportId);
    const ledger = Promise.all([
      account && entitlement.holdsOfficialPass(uid, account, { live: true }),
      verified && entitlement.holdsOfficialPass(uid, verified, { live: true }),
      identity.holdsOfficialPass(passportId, { live: true })
    ]).then(matches => matches.some(Boolean));
    const onChain = Promise.resolve().then(() => readNft(passportId, assetWallets)).catch(() => null);
    const legacyRecord = await ledger;
    const nft = legacyRecord ? null : await onChain;
    const qualificationStatus = legacyRecord || nft?.status === 'verified' ? 'verified' : 'unknown';
    const providers = [...new Set(identity.publicView(record).links.map(link => link.label).filter(Boolean))];
    return { passportId, addresses, assetWallets, providers, walletAddress: verified?.walletAddress || account?.walletAddress || '',
      chesAddress: verified?.chesAddress || account?.chesAddress || '', legacyRecord, qualificationStatus,
      qualificationSource: 'existing_emu_registry' };
  };
}

// Name and picture exactly as the existing Emu header reads them (user_profiles). Read only.
function profileReader(db, readExisting) {
  return async (uid, passportId) => {
    const owner = await readExisting(uid);
    if (owner.passportId !== passportId) throw new Error('IDENTITY_REVIEW_REQUIRED');
    const ids = [...new Set([owner.walletAddress, owner.chesAddress, ...owner.addresses].filter(a => /^0x[0-9a-f]{40}$/i.test(a || '')).map(a => a.toLowerCase()))];
    for (const id of ids) {
      const d = (await db.collection('user_profiles').doc(id).get()).data();
      if (!d || !(d.displayName || d.avatar)) continue;
      const avatar = typeof d.avatar === 'string' && d.avatar.length <= 300000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(d.avatar) ? d.avatar : '';
      return { name: String(d.displayName || '').trim().slice(0, 30), avatar, mode: ['name', 'avatar'].includes(d.headerIdentityMode) ? d.headerIdentityMode : '' };
    }
    // パスポートをパスキーで発行した人: 名前は発行のときに決めたもの
    if (String(uid).startsWith('passkey:')) return { name: String((await db.collection('ches_accounts').doc(uid).get()).get('displayName') || '').trim().slice(0, 30), avatar: '', mode: 'name' };
    return { name: '', avatar: '', mode: '' };
  };
}

function loadExistingAuth(env = process.env) {
  const configPath = env.PREVIEW_AUTH_CONFIG_FILE;
  if (configPath) {
    const saved = JSON.parse(require('node:fs').readFileSync(configPath, 'utf8'));
    const allowed = ['GOOGLE_APPLICATION_CREDENTIALS', 'FIREBASE_SERVICE_ACCOUNT', 'LINE_CHANNEL_ID', 'LINE_CHANNEL_SECRET', 'PREVIEW_LINE_REDIRECT_URI', 'POLYGON_RPC_URL'];
    env = { ...Object.fromEntries(allowed.filter(k => typeof saved[k] === 'string').map(k => [k, saved[k]])), ...env };
  }
  const { callback, verifyEmuLine, wakeEmu } = require('./emu-line.cjs');
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../frontend/public/index.html'), 'utf8');
  const emuChannel = /window\.CHES_CONFIG\s*=\s*\{\s*lineChannelId:\s*"(\d+)"/.exec(html)?.[1];
  const lineChannelId = env.LINE_CHANNEL_ID || emuChannel;
  const lineRedirectUri = env.PREVIEW_LINE_REDIRECT_URI || callback;
  const useEmu = Boolean(emuChannel && lineChannelId === emuChannel && lineRedirectUri === callback);
  const lineReady = Boolean(lineChannelId && lineRedirectUri && (env.LINE_CHANNEL_SECRET || useEmu));
  const options = { lineChannelId, lineRedirectUri, lineReady,
    verifyLine: env.LINE_CHANNEL_SECRET ?
      input => verifyLineCode({ ...input, channelId: lineChannelId, channelSecret: env.LINE_CHANNEL_SECRET }) : verifyEmuLine,
    wakeLine: env.LINE_CHANNEL_SECRET || !useEmu ? null : wakeEmu,
    missingLine: lineReady ? [] : [!lineChannelId && 'LINE_CHANNEL_ID', !env.LINE_CHANNEL_SECRET && 'LINE_CHANNEL_SECRET'].filter(Boolean),
    verifyWallet: createWalletSignatureVerifier({ ethers, provider: new ethers.providers.StaticJsonRpcProvider(
      env.POLYGON_RPC_URL || 'https://polygon-bor-rpc.publicnode.com', { name: 'matic', chainId: 137 }) }) };
  if (!env.FIREBASE_SERVICE_ACCOUNT && !env.GOOGLE_APPLICATION_CREDENTIALS) return options;
  const fs = require('node:fs');
  const serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT || fs.readFileSync(env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
  if (serviceAccount.project_id !== 'emusch-2a111') throw new Error('PREVIEW_FIREBASE_PROJECT_MISMATCH');
  const admin = requireBackend('firebase-admin');
  const app = admin.initializeApp({ credential: admin.credential.cert(serviceAccount), projectId: serviceAccount.project_id }, 'phase02-existing-readonly');
  // 通信の切り替わり（USB の抜き差し・Wi-Fi の変更）で切れた接続を、気づかないまま待ち続けない（2026-12-27 City が「接続できません」で止まった）
  // 気づくまで 95 秒かかるので、返事が遅いときは新しい接続に取り替える（2026-12-28 創業者の PC: USB の LAN が一瞬抜けた直後、公式パスの確認が「通信エラー」）
  const { db, renew } = renewable(() => new admin.firestore.Firestore({ projectId: serviceAccount.project_id,
    credentials: { client_email: serviceAccount.client_email, private_key: serviceAccount.private_key }, 'grpc.keepalive_time_ms': 90000, 'grpc.keepalive_timeout_ms': 5000 }));
  return memberAdapters({ db, auth: app.auth(), env, options, renew });
}
// 中身の接続だけを取り替えられる読み取り口。古い接続は、使いかけの確認が終わるころに閉じる
function renewable(make, wait = 20000) {
  let now = make(), at = 0;
  return { db: new Proxy({}, { get: (_, k) => { const v = now[k]; return typeof v === 'function' ? v.bind(now) : v; } }),
    renew() { if (Date.now() - at < 5000) return; at = Date.now(); const old = now; now = make(); setTimeout(() => Promise.resolve(old.terminate?.()).catch(() => {}), wait).unref(); } };
}
// soft ミリ秒 返事が無い（または通信で失敗した）ときは、新しい接続でもう 1 回確かめる。先に答えた方を使い、hard で終える。資格の答え（会員でない など）はやり直さない
const DEFINITE = /^(EXISTING_PASSPORT_REQUIRED|IDENTITY_REVIEW_REQUIRED)$/;
function again(read, renew, soft = 5000, hard = 15000) {
  return new Promise((ok, no) => {
    let second = false, open = 1, last; const end = f => v => { clearTimeout(a); clearTimeout(b); f(v); };
    const failed = e => { last = e; if (DEFINITE.test(e?.message)) return end(no)(e); open--; if (!second) return retry(); if (!open) end(no)(last); };
    const run = () => Promise.resolve().then(read).then(end(ok), failed);
    const retry = () => { if (second) return; second = true; clearTimeout(a); if (!renew) { if (!open) end(no)(last); return; } renew(); open++; run(); };
    const a = setTimeout(retry, soft), b = setTimeout(() => end(no)(new Error('IDENTITY_TIMEOUT')), hard); run();
  });
}
// 今の Emu の会員の読み取り。3443 と本番の入口（live.cjs）が同じものを使う
function memberAdapters({ db, auth, env, options = {}, provider = null, renew = null }) {
  provider = provider || new ethers.providers.JsonRpcProvider({ url: env.POLYGON_RPC_URL || 'https://polygon-bor-rpc.publicnode.com', timeout: 12000 });
  const { chainReader } = require('../../backend/phase02/chain-reader');
  const registry = require('../../backend/phase02/confirmed-pass-registry.json');
  const reader = chainReader(ethers, provider, registry);
  options.readBalances = require('./balances.cjs').balanceReader(ethers, provider);
  const read = existingAccounts(db, (id, addresses) => reader.ownership(id, addresses));
  const readOnce = async uid => {
    const user = await auth.getUser(uid).catch(error => {
      // Only a definite answer means "no member"; outages stay a generic failure.
      throw error.code === 'auth/user-not-found' ? new Error('EXISTING_PASSPORT_REQUIRED') : error;
    });
    if (user.disabled) throw new Error('IDENTITY_REVIEW_REQUIRED');
    return read(uid);
  };
  // 1 回の確認は 15 秒まで。返事が無いときは「確認できない」として返し、City の側が確かめ直す。同じ人の確認が重なったら 1 つにまとめる
  const reading = new Map();
  options.readExisting = uid => {
    if (reading.has(uid)) return reading.get(uid);
    const p = again(() => readOnce(uid), renew).finally(() => reading.delete(uid));
    reading.set(uid, p); return p;
  };
  options.readProfile = profileReader(db, uid => options.readExisting(uid));
  options.library = require('./city-books.cjs').createLibrary(db);   // 今の Emu の公開の知識と知恵カード。読むだけ
  const { recordsReader, ticketReader } = require('./existing-records.cjs');
  options.readRecords = recordsReader(db, uid => options.readExisting(uid), { tickets: ticketReader(ethers, provider, '0x4418d5250Dae4b1125ADFCD5C0779B1412E4a964') });
  options.verifyToken = async token => {
    const decoded = await auth.verifyIdToken(token, true);
    if (!decoded.firebase?.sign_in_provider || decoded.firebase.sign_in_provider === 'anonymous' || decoded.uid.startsWith('writer:')) throw new Error('PERMANENT_ACCOUNT_REQUIRED');
  if (decoded.firebase?.sign_in_provider === 'password') throw new Error('PASSWORD_MIGRATION_REQUIRED');
    return { uid: decoded.uid, provider: decoded.firebase.sign_in_provider, authTime: decoded.auth_time * 1000, email: decoded.email_verified === true ? decoded.email : '', expiresAt: decoded.exp * 1000 };
  };
  // Custom tokens let an already verified Preview session obtain a Firebase JWT.
  // This does not create a Passport, write Firestore, or move assets.
  options.createCustomToken = uid => auth.createCustomToken(uid, { provider: 'preview-session' });
  options.readOrders = async (uid, passportId) => {
    const rows = await db.collection('mitemiru_orders').where('uid', '==', uid).limit(200).get();
    return rows.docs.map(doc => doc.data() || {}).filter(order => !order.passportId || order.passportId === passportId)
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)).slice(0, 50)
      .map(order => ({ product: order.productName || '商品', status: order.status, method: order.method }));
  };
  return options;
}
module.exports = { again, renewable, memberAdapters, existingAccounts, profileReader, loadExistingAuth };
