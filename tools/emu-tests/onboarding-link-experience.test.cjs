'use strict';
// Real onboarding + link.js. Firebase/provider/network boundaries are isolated.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const PUB=path.resolve(__dirname,'../../frontend/public');// The host is a fixture; these cases exercise the actual onboarding/link components.
const ROOT='<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/onboarding/onboarding.css"><body></body>';
const STEPS=Object.fromEntries(Array.from({length:12},(_,i)=>['s'+String(i+5).padStart(2,'0'),1]));let browser;
before(async()=>{browser=require('./adventure-on.cjs')(await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']}));});after(async()=>{await browser?.close();});
async function open(width=390,{guest=false,fail='',statusFailures=0,height=740}={}){
 const state={methods:guest?{}:{line:true},fail,statusFailures,linkCalls:[],gifts:0,finishes:0,review:1};
 const context=await browser.newContext({viewport:{width,height}});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==='emu-realtime.onrender.com'){
   let v={},status=200;const p=u.pathname;
   if(p.endsWith('/rollout'))v={rollout:'owner'};
   if(p.endsWith('/onboarding/me'))v={ok:true,guest,linked:Object.values(state.methods).some(Boolean),onboarding:{steps:STEPS,done:true,gifts:{complete300:1},farewellVersion:2,linkReviewVersion:state.review}};
   if(p.endsWith('/identity/me')){
    if(state.statusFailures-->0){status=503;v={error:'IDENTITY_UNAVAILABLE'};}else v={ok:true,status:'active',schoolParkId:'SP-SAME-FIXTURE',links:Object.keys(state.methods).filter(k=>state.methods[k]).map(provider=>({kind:provider==='wallet'?'wallet':'fb',provider}))};
   }
   if(p.endsWith('/test/link')||p.endsWith('/identity/link/line')){const b=route.request().postDataJSON();const method=b.method||'line';assert.equal(b.uid||'same-owner','same-owner');state.linkCalls.push(method);state.methods[method]=true;v={ok:true,schoolParkId:'SP-SAME-FIXTURE'};}
   if(p.endsWith('/gift')){state.gifts++;v={ok:true,created:false};}
   if(p.endsWith('/finish')){state.finishes++;assert.equal(route.request().postDataJSON().linkReviewVersion,2);state.review=2;v={ok:true,onboarding:{farewellVersion:2,linkReviewVersion:2}};}
   return route.fulfill({status,json:v});
  }
  if(u.origin!=='http://link.test')return route.abort();
  if(u.pathname==='/'){
   const initial=JSON.stringify({guest,methods:state.methods,fail:state.fail});
   const boot=`const initial=${initial};window.auth={currentUser:{uid:'same-owner',isAnonymous:initial.guest,providerData:Object.keys(initial.methods).filter(k=>initial.methods[k]&&(k==='google'||k==='email')).map(k=>({providerId:k==='google'?'google.com':'password'})),async getIdToken(){return 'fixture-token';},async reload(){}}};window.connectedAccount='0x'+'a'.repeat(40);window._chesEntered=false;window.SP_OPERATOR_ADDRS=[];window.emuAuthHeaders=async()=>({});window.__sentEmail=null;
async function fixtureLink(method,u){if(initial.fail===method)throw {code:method==='wallet'?4001:'auth/credential-already-in-use',message:'User rejected'};await fetch('https://emu-realtime.onrender.com/test/link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method,uid:u.uid})});if(method==='google'||method==='email'){u.providerData.push({providerId:method==='google'?'google.com':'password'});u.isAnonymous=false;}}
window.fbAuth={GoogleAuthProvider:function(){},async linkWithPopup(u){await fixtureLink('google',u);},async linkWithRedirect(){window.__redirect='google';},async getRedirectResult(){},async sendSignInLinkToEmail(auth,email,o){window.__sentEmail=o.url;},EmailAuthProvider:{credentialWithLink(email,href){return {email,href};}},async linkWithCredential(u,c){await fixtureLink('email',u);}};window.SPID={async linkWallet(){await fixtureLink('wallet',auth.currentUser);}};window.CHES={config:{lineChannelId:'fixture'},startLine(){window.__redirect='line';}};`;
   return route.fulfill({contentType:'text/html',body:ROOT.replace('</body>','<script>'+boot+'</script><script src="/onboarding/link.js"></script><script src="/onboarding/onboarding.js"></script><script src="/onboarding/chapters.js"></script><script src="/onboarding/missions.js"></script></body>')});
  }
  const file=path.resolve(PUB,'.'+u.pathname);if(!file.startsWith(PUB+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});return route.fulfill({contentType:({'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg'})[path.extname(file)]||'text/html',body:fs.readFileSync(file)});
 });
 const page=await context.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://link.test/', {waitUntil:'domcontentloaded'});return {page,context,state,errors};
}
async function resume(page){await page.evaluate(()=>{window._chesEntered=true;EmuOnboarding.run();});await page.locator('.ob-brand').press('Enter',{noWaitAfter:true});await page.waitForFunction(()=>document.querySelector('.ob-bookfx')||document.querySelector('#obCoach:not([hidden])'));if(await page.locator('.ob-bookfx').count()){const box=await page.locator('.ob-bookfx').boundingBox();if(box)await page.mouse.click(box.x+box.width/2,box.y+box.height/2);}await page.locator('#obCoach .text',{hasText:'失くしちゃいけないから、つなげとこう'}).waitFor();await page.locator('#obCoach .primary').click();await Promise.race([page.locator('[data-ob-link]').first().waitFor(),page.getByRole('button',{name:'もう一度読み込む'}).waitFor()]);}
async function complete(page){await page.getByRole('button',{name:'このパスポートで続ける',exact:true}).click();await page.getByRole('button',{name:'説明だけでOK'}).click();await page.getByRole('button',{name:'自由に遊んでみる'}).click();await page.locator('#obCoach').waitFor({state:'hidden'});}
for(const method of ['line','google','email','wallet'])test(`Guest: ${method} has a real direct entry and explanation, then returns to the same Passport`,async()=>{
 const {page,context,state,errors}=await open(390,{guest:true});
 try{
  await resume(page);await page.getByRole('button',{name:method==='line'?'LINEにつなぐ':method==='google'?'Googleにつなぐ':method==='email'?'メールにつなぐ':'ウォレットにつなぐ',exact:true}).click();
  const label={line:'LINE',google:'Google',email:'メール',wallet:'ウォレット'}[method];await page.locator('#obCoach .primary',{hasText:label+'につなぐ'}).click();
  if(method==='line'){
   await page.waitForFunction(()=>window.__redirect==='line');await page.evaluate(()=>EmuObLink.lineReturn('fixture-code','https://fixture.invalid'));await page.reload({waitUntil:'domcontentloaded'});await resume(page);
  }else if(method==='email'){
   await page.getByRole('textbox',{name:'メールアドレス'}).fill('test@example.invalid');await page.getByRole('button',{name:'送る',exact:true}).click();await page.waitForFunction(()=>window.__sentEmail);await page.evaluate(()=>EmuObLink.emailReturn(window.__sentEmail+'&oobCode=fixture'));
   await page.locator('#obCoach .text',{hasText:'同じパスポート'}).waitFor();await page.locator('#obCoach .primary').click();
  }else{await page.locator('#obCoach .text',{hasText:'につながったよ'}).waitFor();await page.locator('#obCoach .primary').click();}
  await page.locator('[data-ob-link="'+method+'"][disabled]').waitFor();assert.equal(await page.evaluate(()=>auth.currentUser.uid),'same-owner');assert.deepEqual(state.linkCalls,[method]);
  await complete(page);assert.equal(state.review,2);assert.equal(state.gifts,0);assert.equal(state.finishes,1);assert.deepEqual(errors,[]);
 }finally{await context.close();}
});
for(const width of [375,390,412,768,1280,1440,1920])test(`${width}px: existing LINE account sees four explained methods and a clear Continue action`,async()=>{
 const {page,context,state,errors}=await open(width);
 try{await resume(page);assert.equal(await page.locator('[data-ob-link]').count(),4);assert.equal(await page.getByRole('button',{name:'LINE（連携済み）'}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Googleにつなぐ',exact:true}).isEnabled(),true);assert.equal(await page.getByRole('button',{name:'メールにつなぐ',exact:true}).isEnabled(),true);assert.equal(await page.getByRole('button',{name:'ウォレットにつなぐ',exact:true}).isEnabled(),true);assert.equal(await page.getByRole('button',{name:'確認した・つぎへ'}).count(),0);
  for(const method of ['line','google','email','wallet'])assert.ok((await page.locator('[data-ob-link="'+method+'"] small').innerText()).length>4);
  if(width===390){fs.mkdirSync('/workspace/outputs/onboarding-link-experience-20261202',{recursive:true});await page.screenshot({path:'/workspace/outputs/onboarding-link-experience-20261202/methods-390.png'});}
  await complete(page);assert.deepEqual(state.linkCalls,[]);assert.equal(state.gifts,0);assert.deepEqual(errors,[]);
 }finally{await context.close();}
});
test('Existing LINE account can add email to its same Firebase UID instead of signing in elsewhere',async()=>{
 const {page,context,state}=await open();try{await resume(page);await page.getByRole('button',{name:'メールにつなぐ',exact:true}).click();await page.locator('#obCoach .primary').click();await page.getByRole('textbox',{name:'メールアドレス'}).fill('test@example.invalid');await page.getByRole('button',{name:'送る',exact:true}).click();await page.waitForFunction(()=>window.__sentEmail);await page.evaluate(()=>EmuObLink.emailReturn(window.__sentEmail+'&oobCode=fixture'));await page.locator('#obCoach .text',{hasText:'につながったよ'}).waitFor();await page.locator('#obCoach .primary').click();await page.locator('[data-ob-link=email][disabled]').waitFor();assert.equal(await page.evaluate(()=>auth.currentUser.uid),'same-owner');await complete(page);assert.deepEqual(state.linkCalls,['email']);}finally{await context.close();}
});
test('Status failure asks to retry without a false linked state or another login',async()=>{
 const {page,context,state}=await open(390,{statusFailures:1});try{await resume(page);await page.getByRole('button',{name:'もう一度読み込む'}).click();await page.getByRole('button',{name:'このパスポートで続ける'}).waitFor();assert.equal(state.finishes,0);assert.deepEqual(state.linkCalls,[]);}finally{await context.close();}
});
test('Rejected wallet signature leaves the method unlinked and does not finish',async()=>{
 const {page,context,state}=await open(390,{fail:'wallet'});try{await resume(page);await page.getByRole('button',{name:'ウォレットにつなぐ',exact:true}).click();await page.locator('#obCoach .primary').click();await page.locator('#obCoach .text',{hasText:'途中でやめた'}).waitFor();assert.equal(await page.locator('[data-ob-link=wallet]').isDisabled(),false);assert.equal(state.finishes,0);assert.deepEqual(state.linkCalls,[]);}finally{await context.close();}
});
test('UID change on the same app address closes the old account guide without linking or finishing',async()=>{
 const {page,context,state}=await open();try{await resume(page);await page.locator('[data-ob-link=email]').waitFor();await page.evaluate(()=>auth.currentUser={...auth.currentUser,uid:'other'});await page.locator('#obCoach').waitFor({state:'hidden'});assert.equal(state.finishes,0);assert.deepEqual(state.linkCalls,[]);}finally{await context.close();}
});

test('390x460: all linking choices remain usable with short mobile browser space',async()=>{
 const {page,context,state}=await open(390,{height:460});try{await resume(page);await page.getByRole('button',{name:'メールにつなぐ',exact:true}).click();await page.getByRole('button',{name:'もどる',exact:true}).click();await page.locator('[data-ob-link]').first().waitFor();await complete(page);assert.equal(state.finishes,1);}finally{await context.close();}
});
