'use strict';
/* LINE の認可コードを確かめて、LINE の利用者（sub）を返す（12/1 はじめての冒険の「LINE をつなぐ」で使う）。
   やっていることは /api/auth/line の 1・2 と同じ（コード → トークン → ID トークンの検証）。
   /api/auth/line そのものは変えない。ここはログインの証（custom token）を出さない。 */
async function verifyLineCode({ code, redirectUri, fetchImpl, channelId, channelSecret }) {
  const f = fetchImpl || fetch;
  const CHANNEL_ID = channelId || process.env.LINE_CHANNEL_ID;
  const CHANNEL_SECRET = channelSecret || process.env.LINE_CHANNEL_SECRET;
  if (!code || !redirectUri) { const e = new Error('MISSING_CODE'); e.status = 400; throw e; }
  if (!CHANNEL_ID || !CHANNEL_SECRET) { const e = new Error('LINE_NOT_CONFIGURED'); e.status = 500; throw e; }
  const tokenRes = await f('https://api.line.me/oauth2/v2.1/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: CHANNEL_ID, client_secret: CHANNEL_SECRET }).toString()
  });
  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.id_token) { const e = new Error('LINE_AUTH_FAILED'); e.status = 401; throw e; }
  const verifyRes = await f('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: tokenData.id_token, client_id: CHANNEL_ID }).toString()
  });
  const profile = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok || !profile.sub) { const e = new Error('LINE_AUTH_FAILED'); e.status = 401; throw e; }
  return { sub: String(profile.sub), name: profile.name || '', picture: profile.picture || '' };
}

module.exports = { verifyLineCode };
