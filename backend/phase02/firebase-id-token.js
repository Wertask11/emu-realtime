'use strict';

const crypto = require('node:crypto');

const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function readPart(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

// Firebase の ID トークンを、Google が公開している証明書で検証する。
// サービスアカウントは使わない。トークンの中身は戻り値に載せない。
async function verifyFirebaseIdToken(token, options) {
  const projectId = options && options.projectId;
  if (typeof projectId !== 'string' || !projectId) throw new Error('project');
  if (typeof token !== 'string' || token.split('.').length !== 3) throw new Error('malformed');
  const [encodedHeader, encodedPayload, encodedSignature] = token.split('.');
  const header = readPart(encodedHeader);
  const payload = readPart(encodedPayload);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('alg');
  const certs = options.certs || await (await options.fetchImpl(CERTS_URL)).json();
  const pem = certs[header.kid];
  if (typeof pem !== 'string') throw new Error('kid');
  const signed = Buffer.from(`${encodedHeader}.${encodedPayload}`);
  if (!crypto.verify('RSA-SHA256', signed, pem, Buffer.from(encodedSignature, 'base64url'))) throw new Error('signature');
  const time = Math.floor((options.now ? options.now() : Date.now()) / 1000);
  if (payload.aud !== projectId) throw new Error('aud');
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('iss');
  if (!Number.isSafeInteger(payload.exp) || payload.exp <= time) throw new Error('exp');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('sub');
  if (payload.sub.startsWith('writer:') || payload.firebase?.sign_in_provider === 'anonymous') throw new Error('permanent_account_required');
  if (payload.firebase?.sign_in_provider === 'password') throw new Error('PASSWORD_MIGRATION_REQUIRED');
  const verified = { uid: payload.sub, expiresAt: payload.exp * 1000 };
  if (typeof payload.email === 'string' && payload.email.includes('@')) verified.email = payload.email;
  return verified;
}

module.exports = { CERTS_URL, verifyFirebaseIdToken };
