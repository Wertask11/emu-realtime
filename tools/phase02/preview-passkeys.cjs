'use strict';
const { DatabaseSync } = require('node:sqlite');
const { createHash } = require('node:crypto');
const webauthn = require('./deps.cjs').dep('@simplewebauthn/server');

// Only credential IDs, public keys and verification counters are stored locally.
function previewPasskeys(file) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS credentials (
    id TEXT PRIMARY KEY, passport TEXT NOT NULL, uid TEXT NOT NULL,
    publicKey BLOB NOT NULL, counter INTEGER NOT NULL
  )`);
  const byPassport = db.prepare('SELECT id FROM credentials WHERE passport = ?');
  const byId = db.prepare('SELECT * FROM credentials WHERE id = ?');
  const insert = db.prepare(`INSERT INTO credentials SELECT ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM credentials WHERE passport = ?)
       OR EXISTS (SELECT 1 FROM credentials WHERE id = ? AND passport = ? AND uid = ?)`);
  return {
    registration(session, rpID) {
      const keys = byPassport.all(session.passportId);
      if (keys.length && !keys.some(k => k.id === session.keyId)) throw Error('PASSKEY_REAUTH_REQUIRED');
      return webauthn.generateRegistrationOptions({ rpID, rpName: 'SchoolPark', userName: session.passportId,
        userID: createHash('sha256').update(session.passportId).digest(), attestationType: 'none',
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        excludeCredentials: keys });
    },
    authentication(rpID) { return webauthn.generateAuthenticationOptions({rpID, userVerification:'required'}); },
    async register(response, expected, session) {
      const proof = await webauthn.verifyRegistrationResponse({response, ...expected, requireUserVerification:true});
      if (!proof.verified) throw Error('PASSKEY_INVALID');
      const key = proof.registrationInfo.credential;
      const result = insert.run(key.id, session.passportId, session.uid, Buffer.from(key.publicKey), key.counter,
        session.passportId, session.keyId || '', session.passportId, session.uid);
      if (result.changes !== 1) throw Error('PASSKEY_REAUTH_REQUIRED');
    },
    async verify(response, expected) {
      const key = byId.get(response.id);
      if (!key) throw Error('PASSKEY_UNKNOWN');
      const proof = await webauthn.verifyAuthenticationResponse({response, ...expected, requireUserVerification:true,
        credential:{id:key.id, publicKey:key.publicKey, counter:key.counter}});
      if (!proof.verified) throw Error('PASSKEY_INVALID');
      const result = db.prepare('UPDATE credentials SET counter = ? WHERE id = ? AND counter = ?')
        .run(proof.authenticationInfo.newCounter,key.id,key.counter);
      if (result.changes !== 1) throw Error('PASSKEY_CHANGED');
      return {uid:key.uid, passportId:key.passport, keyId:key.id};
    }
  };
}
module.exports = { previewPasskeys };
