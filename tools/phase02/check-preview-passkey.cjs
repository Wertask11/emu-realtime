const {chromium} = require('playwright-core');
const assert = require('node:assert/strict'), fs = require('node:fs'), path=require('node:path');
const repo=process.cwd(), port=3487, origin='https://localhost:'+port;
const {createProtectedHandler}=require(repo+'/tools/phase02/protected-preview.cjs');
const {previewPasskeys}=require(repo+'/tools/phase02/preview-passkeys.cjs');
const {createServer}=require('node:https');
(async()=>{
 let passportId='SP-1111-1111-1111-1111';
 const handler=createProtectedHandler({port,password:'temporary-fixture',passkeys:previewPasskeys(':memory:'),
   readExisting:async()=>({passportId,addresses:[],providers:[],qualificationStatus:'unknown'}),
   verifyToken:async()=>({uid:'isolated-test',authTime:Date.now(),expiresAt:Date.now()+60000})});
 const dir=path.resolve('../backups/phase02-cursor-20261215');
 const server=createServer({key:fs.readFileSync(dir+'/preview-key.pem'),cert:fs.readFileSync(dir+'/preview-cert.pem')},handler);
 await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try {
   const ctx=await browser.newContext({ignoreHTTPSErrors:true,httpCredentials:{username:'founder',password:'temporary-fixture',origin}});
   const page=await ctx.newPage(), cdp=await ctx.newCDPSession(page);
   await cdp.send('WebAuthn.enable');
   await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
   await page.goto(origin+'/login');
   async function post(p,d){return page.evaluate(async ([p,d])=>{const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});return {status:r.status,data:await r.json()};},[p,d]);}
   assert.equal((await post('/api/phase02/login',{idToken:'fixture'})).status,200);
   await page.goto(origin+'/passport');
   await page.locator('#passkey-register').click();
   await page.getByText('パスキーを登録しました。',{exact:true}).waitFor({timeout:10000});
   await post('/api/phase02/logout',{});
   await page.goto(origin+'/login');
   const completed=page.waitForRequest(r=>r.url().endsWith('/login/finish'));
   await page.locator('#passkey-login').click();
   const proof=(await completed).postDataJSON();
   await page.waitForURL('**/passport',{timeout:10000});
   assert.equal((await page.request.get(origin+'/api/phase02/me').then(r=>r.json())).passportId,passportId);
   assert.equal((await post('/api/phase02/passkey/login/finish',proof)).status,403);
   assert.equal(await page.request.get(origin+'/city').then(r=>r.status()),403);
   console.log('PASS WebAuthn enrollment, sign-in, same Passport, replay rejection and nonholder City denial on localhost');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e.message.split('\n').slice(0,3).join(' '));process.exitCode=1});
