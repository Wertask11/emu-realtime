'use strict';

// verifyToken is a server-side verifier, with revocation checking enabled.
// The caller supplies the existing createIdentity() instance (read methods only).
function parseCookie(req, name) {
  const raw = String((req && req.headers && req.headers.cookie) || '');
  if (!raw) return '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try { return decodeURIComponent(part.slice(idx + 1).trim()); }
      catch { return part.slice(idx + 1).trim(); }
    }
  }
  return '';
}

function sessionReader({
  verifyToken,
  identity,
  authState = null,
  passkeysCollection = null,
  getUser = null,
  cookieName = 'sp_p02_session',
  now = Date.now
}) {
  return async request => {
    const time = now();
    const token = /^Bearer ([^\s]+)$/.exec(request?.headers?.authorization || '');
    if (token) {
      const claims = await verifyToken(token[1], true);
      if (!claims?.uid || !Number.isSafeInteger(claims.exp) || claims.exp * 1000 <= time ||
          String(claims.uid).startsWith('writer:') ||
          claims.firebase?.sign_in_provider === 'anonymous' || !claims.firebase?.sign_in_provider) {
        return null;
      }
      const passportId = await identity.findByUid(claims.uid);
      if (!passportId) return null;
      const record = await identity.readIdentity(passportId);
      if (!record || record.spid !== passportId || record.duplicateReview || record.status !== 'active') return null;
      const authTimeMs = Number.isSafeInteger(claims.auth_time) ? claims.auth_time * 1000 : null;
      return {
        uid: claims.uid,
        passportId,
        expiresAt: claims.exp * 1000,
        authTimeMs,
        provider: claims.firebase.sign_in_provider === 'custom'
          ? String(claims.provider || 'custom')
          : claims.firebase.sign_in_provider
      };
    }

    if (!authState) return null;
    const cookieToken = parseCookie(request, cookieName);
    if (!cookieToken) return null;
    const stored = await authState.read('session', cookieToken);
    if (!stored || !stored.uid || !stored.spid || !Number.isSafeInteger(stored.expires) || stored.expires <= time) {
      return null;
    }
    if (String(stored.uid).startsWith('writer:') || stored.provider === 'anonymous' || stored.provider === 'writer') {
      return null;
    }
    if (typeof getUser === 'function') {
      const user = await getUser(stored.uid);
      if (!user || user.disabled) return null;
      // Token refresh / cookie creation must not make an old authentication fresh.
      if (!Number.isSafeInteger(stored.authTimeMs) || stored.authTimeMs > time) return null;
      if (user.tokensValidAfterTime && Date.parse(user.tokensValidAfterTime) > stored.authTimeMs) return null;
    }
    if ((await identity.findByUid(stored.uid)) !== stored.spid) return null;
    const record = await identity.readIdentity(stored.spid);
    if (!record || record.spid !== stored.spid || record.duplicateReview || record.status !== 'active') return null;
    if (stored.keyId && !passkeysCollection) return null;
    if (stored.keyId && passkeysCollection) {
      const keySnap = await passkeysCollection.doc(stored.keyId).get();
      if (!keySnap.exists || keySnap.data()?.uid !== stored.uid || keySnap.data()?.spid !== stored.spid) return null;
    }
    return {
      uid: stored.uid,
      passportId: stored.spid,
      expiresAt: stored.expires,
      issued: stored.issued,
      authTimeMs: stored.authTimeMs,
      keyId: stored.keyId || null,
      provider: stored.provider || null
    };
  };
}

module.exports = { sessionReader, parseCookie };
