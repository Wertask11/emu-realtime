'use strict';
// Real Firebase Auth + Firestore emulator. No production project, tokens, users or balances.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('../../backend/node_modules/express');
const admin = require('../../backend/node_modules/firebase-admin');
const { initializeApp, deleteApp } = require('../quest-tests/node_modules/firebase/app');
const { getAuth, connectAuthEmulator, signInAnonymously, EmailAuthProvider, GoogleAuthProvider, signInWithCredential, sendSignInLinkToEmail, linkWithCredential } = require('../quest-tests/node_modules/firebase/auth');
const { createIdentity } = require('../../backend/identity');
const { createOnboardingRouter, STEPS } = require('../../backend/onboarding');
let db, server, auth, client, base, identity;
before(async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST, 'Start the dedicated emulators; production fallback is forbidden.');
  assert.equal(process.env.GCLOUD_PROJECT, 'demo-onboarding');
  admin.initializeApp({ projectId: 'demo-onboarding' }); db = admin.firestore(); identity = createIdentity({ db });
  client = initializeApp({ projectId: 'demo-onboarding', apiKey: 'demo-onboarding-key', authDomain: 'localhost' });
  auth = getAuth(client); connectAuthEmulator(auth, 'http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST, { disableWarnings: true });
  const app = express(); app.use(express.json());
  const requireFirebaseUser = async (req, res, next) => {
    try {
      const decoded = await admin.auth().verifyIdToken(String(req.headers.authorization || '').slice(7));
      const account = (await db.collection('ches_accounts').doc(decoded.uid).get()).data();
      req.identity = { uid: decoded.uid, walletAddress: account.walletAddress, signInProvider: decoded.firebase.identities.email ? 'password' : decoded.firebase.sign_in_provider }; next();
    } catch (_) { res.status(401).json({ error: 'AUTH_REQUIRED' }); }
  };
  app.use(require('../../backend/onboarding-observer').createOnboardingObserver({ db }));
  // Only the external read-only Polygon claim lookup is a fixture. Auth, storage and gift transactions are real emulators.
  app.use('/api/emu/gifts', require('../../backend/emuer-gifts').createGiftsRouter({ db, requireFirebaseUser, requireOwner: (_q, r) => r.sendStatus(403), chain: { claimPaid: async () => 0n } }));
  app.use('/ob', createOnboardingRouter({ db, requireFirebaseUser, requireOwner: (_q, r) => r.sendStatus(403) }).router);
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); base = 'http://127.0.0.1:' + server.address().port + '/ob';
});
after(async () => { server?.close(); await deleteApp(client); await admin.app().delete(); });
async function call(path, user, body) {
  const response = await fetch(path.startsWith('/api/') ? base.slice(0, -3) + path : base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(user ? { authorization: 'Bearer ' + await user.getIdToken(true) } : {}) }, body: body && JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}
async function makeUser() {
  const user = (await signInAnonymously(auth)).user;
  const address = '0x' + require('node:crypto').createHash('sha256').update(user.uid).digest('hex').slice(0, 40);
  await db.collection('ches_accounts').doc(user.uid).set({ uid: user.uid, provider: 'anonymous', walletAddress: address });
  const p = await identity.resolveForUid(user.uid);
  await db.collection('user_profiles').doc(address).set({ displayName: 'エミュレーターの冒険者', avatar: 'data:image/png;base64,dGVzdA==' });
  return { user, address, p };
}
test('Native Auth: a Google account adds a real email-link credential without changing UID, Passport or saved post', async () => {
  const stamp = Date.now(), email = 'google-' + stamp + '@example.invalid';
  // Unsigned synthetic Google credentials are accepted ONLY by the Auth emulator.
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = encode({ alg: 'none', typ: 'JWT' }) + '.' + encode({ sub: 'google-' + stamp, email, email_verified: true, iat: Math.floor(stamp / 1000), exp: Math.floor(stamp / 1000) + 3600 }) + '.';
  const user = (await signInWithCredential(auth, GoogleAuthProvider.credential(token))).user;
  const uid = user.uid, address = '0x' + require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0, 40);
  await db.collection('ches_accounts').doc(uid).set({ uid, provider: 'google', walletAddress: address });
  const passport = await identity.resolveForUid(uid, { signInProvider: 'google.com' });
  const post = db.collection('posts').doc('email-link-' + uid); await post.set({ address, title: 'メール連携前の投稿', body: '本人の記録' });
  const target = 'email-' + stamp + '@example.invalid';
  await sendSignInLinkToEmail(auth, target, { url: 'http://localhost/?obLink=email', handleCodeInApp: true });
  const response = await fetch('http://' + process.env.FIREBASE_AUTH_EMULATOR_HOST + '/emulator/v1/projects/demo-onboarding/oobCodes');
  assert.equal(response.status, 200);
  const codes = (await response.json()).oobCodes || [], link = codes.find(row => row.email === target && row.requestType === 'EMAIL_SIGNIN');
  assert.ok(link && link.oobLink, 'Use the real emulator-generated email link, never a production email');
  await linkWithCredential(user, EmailAuthProvider.credentialWithLink(target, link.oobLink));
  assert.equal(auth.currentUser.uid, uid);
  assert.ok(auth.currentUser.providerData.some(provider => provider.providerId === 'google.com'));
  assert.ok(auth.currentUser.providerData.some(provider => provider.providerId === 'password'));
  assert.equal(await identity.findByUid(uid), passport.spid);
  assert.equal((await post.get()).data().title, 'メール連携前の投稿');
});
test('Real Auth/Firestore: farewell receipt survives reload, is owner-scoped and never grants EMUER', async () => {
  const { user } = await makeUser();
  await linkWithCredential(user, EmailAuthProvider.credential('farewell-' + user.uid + '@example.invalid', 'Emulator-only-password-123'));
  await db.collection('sp_onboarding').doc(user.uid).set({ steps: Object.fromEntries(STEPS.map(s => [s, 1])), gifts: { complete300: 1 }, done: true });
  const before = await db.collection('emuer_v2_rewards').limit(1000).get();
  assert.equal((await call('/finish', null, { version: 2 })).status, 401);
  const result = await call('/finish', user, { version: 2, linkReviewVersion: 2 });
  assert.equal(result.status, 200); assert.equal(result.body.onboarding.farewellVersion, 2);
  assert.equal(result.body.onboarding.linkReviewVersion, 2);
  assert.equal((await call('/finish', user, { version: 2 })).body.already, true);
  assert.equal((await call('/me?summary=1', user)).body.onboarding.farewellVersion, 2);
  assert.equal((await call('/me?summary=1', user)).body.onboarding.linkReviewVersion, 2);
  const other = await makeUser(); assert.notEqual(other.user.uid, user.uid);
  assert.equal((await call('/finish', other.user, { version: 2 })).status, 409);
  assert.equal((await db.collection('sp_onboarding').doc(user.uid).get()).data().farewellVersion, 2);
  assert.equal((await db.collection('emuer_v2_rewards').limit(1000).get()).size, before.size);
});
test('Actual Auth tokens: anonymous Passport, atomic concurrent gift, same UID after account link, records survive a fresh request', async () => {
  const { user, address, p } = await makeUser(); const uid = user.uid;
  assert.equal((await call('/me', null)).status, 401);
  assert.equal((await call('/step', user, { step: 's05' })).status, 200);
  assert.equal((await call('/step', user, { step: 's07' })).status, 409);
  await db.collection('posts').doc('native-post').set({ address, title: '試験のあいさつ' });
  assert.equal((await call('/step', user, { step: 's06' })).status, 200);
  await db.collection('posts').doc('native-other').set({ address: '0x' + 'c'.repeat(40), goodUsers: [address] });
  assert.equal((await call('/step', user, { step: 's07' })).status, 200);
  const replies = await Promise.all([1, 2, 3].map(() => call('/gift', user, { kind: 'gift100' })));
  assert.ok(replies.every(r => r.status === 200), JSON.stringify(replies.map(r => r.body.error)));
  assert.equal(replies.filter(r => r.body.created).length, 1);
  const gifts = await db.collection('emuer_v2_rewards').where('uid', '==', uid).get();
  assert.equal(gifts.size, 1); assert.equal(gifts.docs[0].data().amountWei, '100000000000000000000');
  assert.equal((await call('/api/emu/gifts/me', user)).body.balance, 100);
  const cheer = { postId: 'native-other', amount: 1, requestId: 'native-onboarding-001' };
  assert.equal((await call('/api/emu/gifts/cheer', user, cheer)).status, 200);
  assert.equal((await call('/api/emu/gifts/cheer', user, cheer)).body.already, true);
  assert.equal((await call('/api/emu/gifts/me', user)).body.balance, 99);
  assert.equal((await call('/progress?step=s08', user)).body.completed, true);
  await db.collection('sp_quests').doc('native-any').set({ series: 'guild', questNumber: 20 });
  await db.collection('sp_quests/native-any/logs').doc('native-log').set({ author: address, kind: 'やってみた', body: '実践した記録' });
  assert.equal((await call('/quest/verify', user, { questId: 'native-any', logId: 'native-log' })).status, 200);
  assert.equal((await call('/missions/try1/claim', user, {})).body.error, 'LINK_REQUIRED');


  await linkWithCredential(user, EmailAuthProvider.credential('adventure-' + uid.toLowerCase() + '@example.test', 'emulator-only-password'));
  assert.equal(auth.currentUser.uid, uid); assert.equal(auth.currentUser.isAnonymous, false);
  assert.equal((await identity.resolveForUid(uid)).spid, p.spid);
  assert.equal((await call('/gift', auth.currentUser, { kind: 'gift100' })).body.created, false);
  assert.ok((await call('/me?summary=1', auth.currentUser)).body.onboarding.steps.s07);
  assert.equal((await db.collection('emuer_v2_rewards').where('uid', '==', uid).get()).size, 1);
});
test('Native transaction cap: simultaneous eligible mission claims cannot exceed the remaining allowance', async () => {
  const { user, address } = await makeUser();
  await linkWithCredential(user, EmailAuthProvider.credential('cap-' + user.uid.toLowerCase() + '@example.test', 'emulator-only-password'));
  await db.collection('sp_onboarding').doc(user.uid).set({ missionEarned: 980 });
  for (let i = 0; i < 5; i++) await db.collection('posts').doc(user.uid + '-' + i).set({ address, title: '投稿' });
  const results = await Promise.all(['post1', 'post5'].map(id => call('/missions/' + id + '/claim', user, {})));
  assert.ok(results.every(r => r.status === 200));
  assert.equal(results.reduce((n, r) => n + r.body.amount, 0), 20);
  const rows = await db.collection('emuer_v2_rewards').where('uid', '==', user.uid).get();
  assert.equal(rows.docs.reduce((n, d) => n + Number(d.data().amount), 0), 20);
  assert.equal((await call('/me', user)).body.earned, 1000);
});

test('Native carry: concurrent retries apply progress once to the same authenticated Passport; no rewards or cross-Passport reuse', async () => {
  const source = await makeUser();
  assert.equal((await call('/step', source.user, { step: 's05' })).status, 200);
  const ticket = (await call('/carry/ticket', source.user, {})).body.ticket;
  assert.match(ticket, /^[0-9a-f]{32}$/);
  await linkWithCredential(source.user, EmailAuthProvider.credential('carry-source-' + source.user.uid.toLowerCase() + '@example.test', 'emulator-only-password'));
  const target = await makeUser();
  await linkWithCredential(target.user, EmailAuthProvider.credential('carry-target-' + target.user.uid.toLowerCase() + '@example.test', 'emulator-only-password'));
  assert.notEqual(source.p.spid, target.p.spid);
  const before = (await db.collection('emuer_v2_rewards').get()).size;
  const results = await Promise.all([1, 2, 3].map(() => call('/carry', target.user, { ticket })));
  assert.ok(results.every(r => r.status === 200));
  assert.equal(results.filter(r => !r.body.reused).length, 1);
  assert.ok((await call('/me', target.user)).body.onboarding.steps.s05);
  assert.equal((await call('/carry', source.user, { ticket })).body.error, 'TICKET_INVALID');
  assert.equal((await db.collection('emuer_v2_rewards').get()).size, before);
});

test('Firestore Rules: browser credentials cannot forge progress, receipts, Passport totals or rewards', async () => {
  const { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, terminate } = require('../quest-tests/node_modules/firebase/firestore');
  const { user } = await makeUser();
  const database = getFirestore(client);
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  connectFirestoreEmulator(database, host, Number(port));
  try {
    for (const [collection, id] of [['sp_onboarding', user.uid], ['sp_onboarding_actions', user.uid + '__s10'], ['sp_onboarding_passports', 'SP-FORGED'], ['emuer_v2_rewards', 'forged']]) {
      await assert.rejects(setDoc(doc(database, collection, id), { done: true, amount: '1000' }), error => error.code === 'permission-denied');
      await assert.rejects(getDoc(doc(database, collection, id)), error => error.code === 'permission-denied');
    }
    assert.equal((await call('/me?summary=1', user)).body.onboarding.done, false);
  } finally { await terminate(database); }
});
