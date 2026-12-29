// 表示速度の計測（隔離環境・このPCの中）: 入口、発行、購入、City の操作ボタンが出るまで。1 回目（キャッシュなし）と 2 回目以降
// NODE_PATH=/home/aa/emu-check/node_modules:backend/node_modules node tools/phase02/measure-speed.cjs [pc|mobile] [出力先.json]
const {chromium}=require('playwright-core'),fs=require('node:fs'),ethers=require('ethers');
const mobile=process.argv[2]==='mobile',port=mobile?3489:3488,origin='https://localhost:'+port,dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215';
(async()=>{
 const out={at:new Date().toISOString(),view:mobile?'390x844':'1366x768',ms:{}},T=out.ms,time=async(k,f)=>{const t=Date.now(),r=await f();(T[k]=T[k]||[]).push(Date.now()-t);return r;};
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',staging:require('./staging-preview.cjs').stagingPreview(port),passkeys:require('./preview-passkeys.cjs').previewPasskeys(':memory:'),readExisting:async()=>{throw Error('EXISTING_PASSPORT_REQUIRED');},verifyToken:async()=>{throw Error('LOGIN_FAILED');},integrationBuild:require('./official-embed.cjs').loadPreviewEmbed()});
 const server=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},handler);await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-angle=gl','--ignore-gpu-blocklist']});
 try{
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,httpCredentials:{username:'founder',password:'fixture'}}),page=await ctx.newPage();page.setDefaultTimeout(120000);
  const cdp=await ctx.newCDPSession(page);await cdp.send('WebAuthn.enable');await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,hasPrf:true}});
  const on=s=>page.waitForFunction(s=>document.body&&(document.body.getAttribute('data-screen')||'').startsWith(s),s);
  await time('entry_first',async()=>{await page.goto(origin+'/entry/');await on('01');});
  for(let i=0;i<2;i++)await time('entry_again',async()=>{await page.goto('about:blank');await page.goto(origin+'/entry/');await on('01');});
  await page.evaluate(()=>SP.goto('32/form'));await on('32/form');await page.locator('#ppName').fill('確認さん');await time('issue_passport',async()=>{await page.locator('#ppGo').click();await on('32/issued');});
  await page.evaluate(()=>SP.goto('04/p2'));await on('04/p2');await page.waitForTimeout(1500);const id=await page.$$eval('[data-p2]',b=>b.find(x=>!x.disabled).dataset.p2);
  await page.evaluate(id=>{SP.p2order.item=+id;SP.p2order.how='jpyc';SP.goto('06/pay');},id);await page.getByRole('button',{name:'確認用の JPYC を受け取る'}).click();const pay=page.getByRole('button',{name:'2,000 JPYC を支払う（テスト用の網）'});await pay.waitFor();
  await time('buy_pass_jpyc',async()=>{await pay.click();await on('06/received');});
  const city=async k=>{await page.evaluate(()=>SP.goto('11/checking'));const t=Date.now();await page.waitForURL('**/city');(T[k+'_to_city_page']=T[k+'_to_city_page']||[]).push(Date.now()-t);await page.locator('#cityBag').waitFor({state:'visible'});(T[k+'_to_city_ready']=T[k+'_to_city_ready']||[]).push(Date.now()-t);};
  await city('first');
  for(let i=0;i<2;i++){await page.goto(origin+'/entry/?bare=1#/33');await on('33');await page.waitForFunction(()=>SP.real.who==='new');await city('again');}
  // 今の Emu の会員の公式パスの確かめ（本物の Polygon・読むだけ・運営の公開アドレス）
  const reader=require('../../backend/phase02/chain-reader').chainReader(ethers,new ethers.providers.JsonRpcProvider({url:'https://polygon-bor-rpc.publicnode.com',timeout:12000}),require('../../backend/phase02/confirmed-pass-registry.json'));
  for(let i=0;i<5;i++)await time('member_pass_check_polygon',()=>reader.ownership('SP-MEASURE',[require('../../backend/mitemiru').TREASURY])).catch(e=>{(out.errors=out.errors||[]).push(e.message);});
  console.log(JSON.stringify(out,null,1));if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(out,null,2)+'\n');console.log('PASS speed');
 }catch(e){console.log('NG',String(e.message).slice(0,400),JSON.stringify(out));process.exitCode=1;}finally{await browser.close();process.exit();}
})();
