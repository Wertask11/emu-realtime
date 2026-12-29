'use strict';
// 今の会員のパスキー（本番）。preview-passkeys.cjs（確認用の SQLite）と同じ決まりを Firestore で行う。残すのは番号・公開鍵・回数だけ
const { createHash } = require('node:crypto');
const webauthn = require('./deps.cjs').dep('@simplewebauthn/server');
const hash = v => createHash('sha256').update(String(v)).digest('hex');
function memberPasskeys(db, now = Date.now) {
  const keys = db.collection('phase02_member_passkeys');
  const mine = passport => keys.where('passport', '==', passport);
  return {
    async registration(session, rpID) {
      const have = (await mine(session.passportId).get()).docs.map(d => ({ id: d.get('id') }));
      if (have.length && !have.some(k => k.id === session.keyId)) throw Error('PASSKEY_REAUTH_REQUIRED');
      return webauthn.generateRegistrationOptions({ rpID, rpName: 'SchoolPark', userName: session.passportId, userID: createHash('sha256').update(session.passportId).digest(), attestationType: 'none',
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, excludeCredentials: have });
    },
    authentication(rpID) { return webauthn.generateAuthenticationOptions({ rpID, userVerification: 'required' }); },
    async register(response, expected, session) {
      const proof = await webauthn.verifyRegistrationResponse({ response, ...expected, requireUserVerification: true });
      if (!proof.verified) throw Error('PASSKEY_INVALID');
      const key = proof.registrationInfo.credential;
      await db.runTransaction(async tx => {
        const have = (await tx.get(mine(session.passportId))).docs.map(d => d.data());
        if (have.length && !have.some(k => k.id === session.keyId && k.uid === session.uid)) throw Error('PASSKEY_REAUTH_REQUIRED');
        tx.create(keys.doc(hash(key.id)), { id: key.id, passport: session.passportId, uid: session.uid, publicKey: Buffer.from(key.publicKey).toString('base64url'), counter: key.counter, createdAt: now() });
      });
    },
    async verify(response, expected) {
      if (typeof response?.id !== 'string') throw Error('PASSKEY_UNKNOWN');
      const ref = keys.doc(hash(response.id));
      return db.runTransaction(async tx => {   // 回数は 1 つの取引の中で確かめて進める（同じ署名の使い回しを防ぐ）
        const key = (await tx.get(ref)).data(); if (!key) throw Error('PASSKEY_UNKNOWN');
        const proof = await webauthn.verifyAuthenticationResponse({ response, ...expected, requireUserVerification: true, credential: { id: key.id, publicKey: Buffer.from(key.publicKey, 'base64url'), counter: key.counter } });
        if (!proof.verified) throw Error('PASSKEY_INVALID');
        tx.update(ref, { counter: proof.authenticationInfo.newCounter });
        return { uid: key.uid, passportId: key.passport, keyId: key.id };
      });
    }
  };
}
module.exports = { memberPasskeys };
