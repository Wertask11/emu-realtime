'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { verifyEmuLine, callback } = require('../../tools/phase02/emu-line.cjs');

test('existing LINE exchange accepts only project-signed LINE identities from the fixed callback', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const issuer = 'test@emusch-2a111.iam.gserviceaccount.com';
  const sub = 'U' + '1'.repeat(32);
  const iat = Math.floor(Date.now()/1000);
  const claims = { iss: issuer, sub: issuer, uid: 'line:'+sub, claims: {provider:'line'}, iat, exp: iat+3600,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit' };
  const encode = data => Buffer.from(JSON.stringify(data)).toString('base64url');
  let corrupt = false;
  async function transport(url, options) {
    assert.equal(options.redirect,'error');
    if (url === 'https://emu-realtime.onrender.com/api/auth/line') {
      assert.deepEqual(JSON.parse(options.body),{code:'test',redirectUri:callback});
      const data=encode({alg:'RS256'})+'.'+encode(claims);
      const signature=crypto.sign('RSA-SHA256',Buffer.from(data),privateKey);
      if(corrupt) signature[0]^=1;
      return {ok:true,json:async()=>({firebaseToken:data+'.'+signature.toString('base64url')})};
    }
    assert.equal(url,'https://www.googleapis.com/robot/v1/metadata/x509/'+encodeURIComponent(issuer));
    return {ok:true,json:async()=>({test:publicKey.export({type:'spki',format:'pem'})})};
  }
  const input={code:'test',redirectUri:callback};
  assert.deepEqual(await verifyEmuLine(input,transport),{sub});
  corrupt=true;
  await assert.rejects(verifyEmuLine(input,transport));
  corrupt=false;
  claims.exp=iat-1;
  await assert.rejects(verifyEmuLine(input,transport));
  await assert.rejects(verifyEmuLine({...input,redirectUri:'https://example.org/'},transport));
});
