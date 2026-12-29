'use strict';
const crypto = require('node:crypto');

const callback = 'https://127.0.0.1:3443/login/';
const endpoint = 'https://emu-realtime.onrender.com/api/auth/line';
const audience = 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';

// Consume only the token returned by the existing server-to-server code exchange.
// The Preview never sends it to a browser or exchanges it to create a Firebase user.
async function verifyEmuLine({ code, redirectUri }, fetchImpl = fetch) {
  if (redirectUri !== callback || typeof code !== 'string' || !code || code.length > 2048) throw Error('LINE_AUTH_FAILED');
  const res = await fetchImpl(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(75000),
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, redirectUri })
  });
  if (!res.ok) throw Error('LINE_AUTH_FAILED');
  const { firebaseToken } = await res.json();
  if (typeof firebaseToken !== 'string' || firebaseToken.length > 10000) throw Error('LINE_AUTH_FAILED');
  const parts = firebaseToken.split('.');
  if (parts.length !== 3) throw Error('LINE_AUTH_FAILED');
  const decode = part => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  const header = decode(parts[0]), claims = decode(parts[1]);
  const now = Math.floor(Date.now() / 1000);
  if (header.alg !== 'RS256' || claims.iss !== claims.sub ||
      !/^[a-z0-9-]+@emusch-2a111\.iam\.gserviceaccount\.com$/.test(claims.iss) ||
      claims.aud !== audience || !Number.isSafeInteger(claims.exp) || claims.exp <= now ||
      !Number.isSafeInteger(claims.iat) || claims.iat > now + 60 || claims.exp - claims.iat > 3600 ||
      claims.claims?.provider !== 'line' || !/^line:U[0-9a-f]{32}$/i.test(claims.uid)) throw Error('LINE_AUTH_FAILED');
  const certs = await fetchImpl('https://www.googleapis.com/robot/v1/metadata/x509/' + encodeURIComponent(claims.iss),
    { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!certs.ok) throw Error('LINE_AUTH_FAILED');
  const keys = await certs.json();
  const valid = Object.values(keys).some(cert => crypto.verify('RSA-SHA256',
    Buffer.from(parts[0] + '.' + parts[1]), cert, Buffer.from(parts[2], 'base64url')));
  if (!valid) throw Error('LINE_AUTH_FAILED');
  return { sub: claims.uid.slice(5) };
}
// 本番のサーバーは、しばらく使われないと眠る（起きるまで 30〜60 秒）。LINE の画面で許可を押している間に起こしておく（読むだけ・中身は使わない）
let woke = 0;
function wakeEmu(fetchImpl = fetch, now = Date.now()) {
  if (now - woke < 300000) return false; woke = now;
  fetchImpl(new URL('/', endpoint), { redirect: 'manual', signal: AbortSignal.timeout(75000) }).then(r => r.body?.cancel(), () => { woke = 0; });
  return true;
}
module.exports = { callback, verifyEmuLine, wakeEmu };
