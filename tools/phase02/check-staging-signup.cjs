const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const port=3477,origin='https://localhost:'+port;
 const repo=process.cwd(), dir=path.resolve('../backups/phase02-cursor-20261215');
 const handler=require(repo+'/tools/phase02/protected-preview.cjs').createProtectedHandler({
    password:'fixture',staging:require(repo+'/tools/phase02/staging-preview.cjs').stagingPreview(port)
 });
 const server=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},handler);
 await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try {
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,httpCredentials:{origin,username:'founder',password:'fixture'}});
  const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
  page.setDefaultTimeout(12000);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
  await page.goto(origin+'/staging/');
  await page.locator('#new-passkey').click();
  await page.locator('#owner').waitFor();
  const me=async()=>(await page.request.get(origin+'/staging/api/setup/me')).json();
  const id=(await me()).schoolParkId;
  assert.match(id,/^SP-/);
  await page.locator('[data-request=purchase]').click();
  await page.getByText('購入希望を保存しました',{exact:true}).waitFor();
  await page.reload();
  assert.equal((await me()).schoolParkId,id);
  await page.getByText('購入希望を取り消す',{exact:true}).click();
  await page.getByText('購入希望を取り消しました',{exact:true}).waitFor();
  await page.goto(origin+'/staging/?billing=mitemiru');
  await page.getByText('支払い履歴はありません。',{exact:true}).waitFor();
  await page.locator('#logout').click();
  await page.locator('#passkey').click();
  await page.locator('#owner').waitFor();
  assert.equal((await me()).schoolParkId,id);
  assert.equal((await page.request.get(origin+'/api/phase02/me')).status(),401);
  assert.equal((await page.request.get(origin+'/city')).status(),403);
  console.log('PASS TLS staging signup by passkey, same Passport after reauthentication, purchase intent resume and cancellation, empty isolated Pay history, separation from real City');
 }finally{await browser.close();server.close();}
})().then(()=>process.exit(),e=>{console.error(e.message.split('\n').slice(0,4).join(' '));process.exit(1)});
