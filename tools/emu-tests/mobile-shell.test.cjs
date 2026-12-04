'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {grab}=require('../year-goals-tests/extract.cjs');
const PUB=path.resolve(__dirname,'../../frontend/public');
const SOURCE=fs.readFileSync(path.join(PUB,'index.html'),'utf8');
const ROOT=SOURCE.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const OUT='/workspace/outputs/mobile-navigation-20261204';
const PHOTO='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const names=['toggleAccountMenu','closeAccountMenu','_emuKnowledgeSideProfile','accountGo','emuShortAddr','openSettingsSheet','closeSettingsSheet','openPassportIdentityEditor','openMeSheet','closeMeSheet','paintMeAvatar','shrinkImage','emuProfileSaved','_emuSafeAvatar','openSpPassport','closeSpPassport','_sppRow','_sppRowHtml','_sppDate','_sppProviderLabel','_spShortAddr','_sppIdentityHtml','_sppLinkLabel','_sppNoticeHtml','_sppSyncNav','_sppPageEls','_sppCurrentPage','_sppUpdateMore','_sppCancelTurn','sppLinkLogin'];
const native=names.map(n=>grab(SOURCE,n)).join('\n')+'\n'+SOURCE.match(/function escapeHtml\(s\) \{[\s\S]*?^\}/m)[0];
const listeners=SOURCE.slice(SOURCE.indexOf("document.addEventListener('change', async (e) =>"),SOURCE.indexOf('/* ───────── 名前と写真を、表示しているところへ届ける'));
function boot(){
  window.__calls=[];window.__profile={displayName:'冒険者'};
  window.connectedAccount='0x'+'a'.repeat(40);window.auth={currentUser:{uid:'fixture'}};
  localStorage.setItem('ches_name','冒険者');
  window.emuAuthHeaders=async()=>({});window._emuAddress=()=>window.connectedAccount;
  window.emuProfileOf=async()=>window.__profile;
  window._emuProfilePatch=(addr,patch)=>Object.assign(window.__profile,patch);
  window.emuSyncMyProfile=()=>{};window.emuPaintHeaderIdentity=()=>{};window.emuSideNavSync=()=>{};
  window.openLegal=(kind,what)=>window.__calls.push(what);
  window.openEmuFeedback=()=>window.__calls.push('feedback');window.toggleContactPanel=()=>window.__calls.push('contact');
  window.emuOpenKnowledgeLibrary=()=>window.__calls.push('history');
  window.spCalendarOpen=()=>window.__calls.push('calendar');window.EmuMissions={open:()=>window.__calls.push('missions')};
  window.spLogout=()=>window.__calls.push('logout');window.ReizoTourAsk=()=>window.__calls.push('reizo');
  window.openSpPanel=id=>{const panel=document.getElementById(id);panel.style.display='flex';panel.classList.add('open');};
  window.closeSpPanel=id=>{const panel=document.getElementById(id);panel.style.display='none';panel.classList.remove('open');};
  window._spPassport={uid:'fixture',spid:'SP-SAME-PASSPORT',name:'冒険者',addr:window.connectedAccount,provider:'line',createdAt:1,tierLabel:'Emu for SchoolPark pro',spLinks:[]};
  window.spPassportLoad=async()=>window._spPassport;
  window.fbLib={doc:()=>({}),getDoc:async()=>({exists:()=>false})};
  window._sppBindSwipe=()=>{};window._spReadAll=()=>new Promise(()=>{});
  window.spGuildDefs=async()=>[];window.spCompletedQuests=async()=>null;
  document.body.className='emu-unified emu-knowledge-open';
  document.querySelector('#mainApp').style.display='block';
  document.querySelector('#walletScreen').style.display='none';document.querySelector('#logoScreen').style.display='none';
  const account=document.querySelector('#sharedAccountControls');document.body.appendChild(account);account.style.display='contents';
  document.querySelector('#emuAccountMenu .emu-account-head').prepend(document.querySelector('#walletAddressButton'));
}
let browser;
before(async()=>{browser=await chromium.launch({args:['--no-sandbox']});fs.mkdirSync(OUT,{recursive:true});});
after(async()=>browser.close());
async function open(width,height=800){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:width<=760,reducedMotion:'reduce'});
  const requests=[],profile={displayName:'冒険者'};
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.host==='emu-realtime.onrender.com'){
      requests.push({path:u.pathname,method:route.request().method(),body:route.request().postDataJSON()});
      if(u.pathname.endsWith('/setname'))Object.assign(profile,route.request().postDataJSON());
      return route.fulfill({json:u.pathname.includes('/name/')?profile:{ok:true}});
    }
    if(u.origin!=='https://shell.test')return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:ROOT.replace('</body>',`<script>(${boot.toString()})();let _emuProfileAnchor=null,meAvatar=null,meReturnToPassport=false;const ME_MAX_PX=256;const SPP_PAGES=[{id:'sppPage1',label:'私は誰なのか'},{id:'sppPage2',label:'記録'},{id:'sppPage3',label:'価値'}];let _sppTurning=false,_sppTurnTimers=[];const SPP_TURN_CLASSES=[];${native}\n${listeners}</script></body>`)});
    const file=path.resolve(PUB,'.'+u.pathname);
    if(!file.startsWith(PUB+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});
    return route.fulfill({contentType:({'.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'})[path.extname(file)]||'text/html',body:fs.readFileSync(file)});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  await page.goto('https://shell.test/',{waitUntil:'domcontentloaded'});
  return{page,context,requests,errors};
}
for(const width of [320,375,390,412,760])test(`${width}px: balanced header, exact menu order, short tabs and working existing actions`,async()=>{
  const{page,context,requests,errors}=await open(width);
  try{
    const profile=await page.locator('#emuHeaderProfile').boundingBox(),name=await page.locator('header .service-heading').boundingBox(),reizo=await page.locator('#emuHeaderReizo').boundingBox();
    assert.ok(profile.x<name.x&&name.x+name.width<=reizo.x);
    assert.ok(Math.abs(name.x+name.width/2-width/2)<2,JSON.stringify({width,profile,name,reizo}));
    assert.ok(reizo.x+reizo.width<=width&&name.height<45);
    if(width===390){
      for(const classes of ['emu-requests-open','emu-practice-open','emu-workspace-open sp-dao-open']){
        await page.evaluate(classes=>document.body.className='emu-unified '+classes,classes);
        assert.equal(await page.locator('#emuHeaderProfile').isVisible(),true);
        const center=await page.locator('header .service-heading').boundingBox();
        assert.ok(Math.abs(center.x+center.width/2-width/2)<2);
      }
      await page.evaluate(()=>document.body.className='emu-unified emu-knowledge-open');
    }
    assert.equal(await page.locator('#emuHeaderTasks,#sideTasks').count(),0);
    assert.deepEqual(await page.locator('#emuBottomNav button').allTextContents(),['📙読む','🔎探す','🧭試す','📚知恵','🏙️City']);
    await page.locator('#emuHeaderReizo').tap();assert.deepEqual(await page.evaluate(()=>window.__calls),['reizo']);
    await page.locator('#emuHeaderProfile').tap();
    const menu=page.locator('#emuAccountMenu');
    assert.deepEqual(await menu.locator('[role=menuitem]').allTextContents(),['SchoolParkパスポート','サブスクリプション','カレンダー','ミッション','履歴','設定','応援する','お問い合わせ']);
    const r=await menu.boundingBox();assert.ok(r.x>=0&&r.x+r.width<=width+1&&r.y+r.height<=801);
    if(width===390)await page.screenshot({path:path.join(OUT,'menu-390.png')});
    if(width===390){await page.setViewportSize({width,height:460});await page.evaluate(()=>closeAccountMenu());}
    for(const [label,call]of[['サブスクリプション','plan'],['カレンダー','calendar'],['ミッション','missions'],['履歴','history'],['応援する','feedback'],['お問い合わせ','contact']]){
      if(!(await menu.isVisible()))await page.locator('#emuHeaderProfile').tap();
      if(width===390){const short=await menu.boundingBox();assert.ok(short.y+short.height<=461);}
      await menu.getByRole('menuitem',{name:label,exact:true}).tap();
      assert.equal(await page.evaluate(()=>window.__calls.at(-1)),call);
    }
    await page.locator('#emuHeaderProfile').tap();await menu.getByRole('menuitem',{name:'設定',exact:true}).tap();
    await page.locator('#spSettingsPanel button[onclick="spLogout()"]').click();
    assert.equal(await page.evaluate(()=>window.__calls.at(-1)),'logout');
    assert.deepEqual(requests,[],'menu actions need no profile writes');assert.deepEqual(errors,[]);
  }finally{await context.close();}
});
test('the native passport name/photo open the existing editor and saving returns to that same passport',async()=>{
  const{page,context,requests,errors}=await open(390);
  try{
    await page.locator('#emuHeaderProfile').tap();await page.getByRole('menuitem',{name:'SchoolParkパスポート',exact:true}).tap();
    await page.getByRole('button',{name:'パスポートの名前を変更',exact:true}).click();
    await page.locator('#emuMeName').fill('変更した名前');await page.locator('#emuMeSave').click();
    await page.locator('#spPassport .spp-name-edit',{hasText:'変更した名前'}).waitFor();
    assert.equal(await page.locator('.spp-num-val').innerText(),'SP-SAME-PASSPORT');
    const writes=requests.filter(r=>r.method==='POST');assert.equal(writes.length,1);assert.equal(writes[0].body.displayName,'変更した名前');
    await page.getByRole('button',{name:'パスポートの写真を変更',exact:true}).click();
    await page.locator('#emuMeFile').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:Buffer.from(PHOTO.split(',')[1],'base64')});
    await page.waitForFunction(()=>meAvatar&&meAvatar.startsWith('data:image/jpeg'));
    await page.locator('#emuMeSave').click();
    await page.locator('#sppPhoto img').waitFor();
    assert.equal(await page.locator('#spPassport .spp-name-edit').innerText(),'変更した名前');
    assert.equal(await page.locator('.spp-num-val').innerText(),'SP-SAME-PASSPORT');assert.deepEqual(errors,[]);
  }finally{await context.close();}
});
