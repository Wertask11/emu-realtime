'use strict';
/* Emu の 33 機能: City から開ける今の Emu の画面を、同じ人のまま全部開き、見える中身・再読み込み・エラーを確かめる。
   つなぐのは この PC の試験用データベースだけ。本物の backend/server.js と 今の frontend/public を、確認用の入口（gateway.cjs）で使う。
   node tools/phase02/check-emu33.cjs [pc|mobile] [写真の置き場所] [いくつめ/全体 例 1/2] */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{fork}=require('node:child_process');
const mobile=process.argv[2]==='mobile',out=process.argv[3],[part,parts]=(process.argv[4]||'1/1').split('/').map(Number),port=3500+(mobile?40:0)+part*4,EMU=port+1,origin='https://localhost:'+port,PROJECT='demo-schoolpark-phase02',dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8171';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const {chromium}=require('playwright-core'),{randomInt}=require('node:crypto'),ethers=require('ethers'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join('');
// 番号は公式の台帳 FUNCTION_SPACE_MAP（33項目）。want は、開いた画面で見えるはずの言葉
const LIST=[['home',4,/知識|読む/],['adventure',1,/冒険|SchoolPark|はじめ/],['library',9,/履歴|下書き|ライブラリ/],['text',5,/Knowledge Text|教材|Room/i],['lab',6,/Knowledge Lab|研究|掛け合わせ/],['search',6,/検索|探す/],
 ['guild',10,/ギルド/],['yeargoals',10,/全体像/],['quest',12,/#0\d\d/],['passport',13,/パスポート|PASSPORT/i],['profile',13,/プロフィール|価値/],['wisdom',28,/知恵/],['stars',14,/./],['ringo',14,/./],['gods',14,/./],['echo',14,/./],
 ['reward',17,/EMUER|報酬/],['room',19,/City|部屋|CITY/i],['shop',20,/公式ショップ[\s\S]*EMUER/],['orders',31,/交換履歴/],['tamariba',21,/CONNECT|たまり場|ギルド/i],['plan',22,/プラン|サブスクリプション|会員/],['calendar',23,/カレンダー|月/],['mission',23,/ミッション/],
 ['guild-learn',10,/LEARN/,'learn'],['guild-work',10,/WORK/,'work'],['guild-play',10,/PLAY/,'play'],['guild-connect',10,/CONNECT/,'connect'],['requests',6,/知識を探しています[\s\S]*(募集|困りごと)/],
 ['settings',26,/設定/],['cheer',29,/応援|ひとこと|送/],['guarantee',30,/保証|語り合える/],['elevator',33,/エレベーター/],['paper',32,/EMUER|論文/],['story',32,/SchoolParkは何のために存在するのか/],['services',18,/サービス|事業/],['post',4,/知識|投稿|届ける/]];
(async()=>{
  const mineList=LIST.filter((_,i)=>i%parts===part-1),wallet=ethers.Wallet.createRandom(),address=wallet.address.toLowerCase(),uid='wallet:'+address,spid='SP-'+[four(),four(),four(),four()].join('-'),tls={certFile:dir+'/preview-cert.pem',keyFile:dir+'/preview-key.pem'};let browser,bad=0;
  try{
    const gate=require('./emu-test/gateway.cjs').emuTest({...tls,port:EMU,cityPort:port,reizo:false});assert.equal(await gate.ready,true);
    const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',verifyWallet:require('../../backend/wallet-signature').createWalletSignatureVerifier({ethers}),staging:require('./staging-preview.cjs').stagingPreview(port),emuTest:gate,readProfile:async()=>({name:'33の試験',avatar:'',mode:'name'}),
      readExisting:async u=>{if(u!==uid)throw Error('EXISTING_PASSPORT_REQUIRED');return {passportId:spid,addresses:[address],assetWallets:[],providers:['連携ウォレット'],qualificationStatus:'verified',legacyRecord:true};}});
    // City の役（/city）: 枠だけのページ。3D の City から開くのは check-city-emu.cjs で確かめる
    await new Promise(r=>require('node:https').createServer({cert:fs.readFileSync(tls.certFile),key:fs.readFileSync(tls.keyFile)},(q,a)=>{if(q.url!=='/city')return handler(q,a);a.setHeader('content-type','text/html');a.end('<!doctype html><title>City</title><body style="margin:0;background:#9cc"><script>window.got=[];addEventListener("message",e=>{if(e.data&&e.data.cityEmu)got.push(e.data.cityEmu)})</script>');}).listen(port,'127.0.0.1',r));
    browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--mute-audio']});
    const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile,httpCredentials:{username:'founder',password:'fixture',origin}}),page=await ctx.newPage(),sent=new Set();
    ctx.on('request',r=>{if(/emusch-2a111|onrender\.com|emu-for-schoolpark|schoolpark-emu/.test(r.url()+(r.postData()||'')))sent.add(r.url().slice(0,100));});
    await page.goto(origin+'/login');page.on('dialog',d=>d.accept());
    const post=(p,b)=>page.evaluate(async([p,b])=>{const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});return {s:r.status,...await r.json()};},[p,b]);
    const c=await post('/api/phase02/wallet/nonce',{address:wallet.address});assert.equal((await post('/api/phase02/wallet/login',{address:wallet.address,nonce:c.nonce,signature:await wallet.signMessage(c.message)})).s,200);
    let errs=[];page.on('pageerror',e=>errs.push(e.message.slice(0,120)));page.on('response',r=>{if(r.status()>=500||r.status()===404)errs.push(r.status()+' '+r.url().replace(/https:\/\/localhost:\d+/,'').slice(0,90));});
    for(const [key,no,want,guild] of mineList){
      errs=[];const t0=Date.now();let state='',why='';
      try{
        for(const again of [0,1]){   // 2 回目は再読み込み
          await page.goto(origin+'/city');const {url}=await post('/api/phase02/emu/open',{screen:key});assert.ok(url,'no url');
          await page.evaluate(u=>{const f=document.createElement('iframe');f.name='city-emu';f.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;border:0';f.src=u;document.body.appendChild(f);},url);
          await page.waitForFunction(()=>got.length,null,{timeout:30000});state=await page.evaluate(()=>got[got.length-1]);assert.notEqual(state,'failed');
          const seen=async()=>{let t='';for(const f of page.frames().slice(1)){try{t+=' '+await f.evaluate(()=>document.body?document.body.innerText:'');}catch{}}return t;};
          let t='';for(let i=0;i<24;i++){t=await seen();if(want.test(t)&&(key==='home'||t.trim().length>2))break;await wait(500);}
          assert.ok(want.test(t),'expected words not shown: '+t.replace(/\s+/g,' ').slice(0,120));
          if(guild){const f=page.frames().find(x=>x.name()==='city-emu'),now=()=>f.evaluate(()=>{const a=window.spDaoAppSafe&&window.spDaoAppSafe();return a&&a.state.screen==='guild'&&a.state.curGuild?String(a.state.curGuild.id||''):'';});let g='';for(let i=0;i<30&&!(g=await now());i++)await wait(500);assert.equal(g,guild,'opened guild');}
          if(key==='requests'){const f=page.frames().find(x=>x.name()==='city-emu');assert.equal(await f.evaluate(()=>document.querySelector('#emuRequestsPage .emu-knowledge-pair').getBoundingClientRect().height),0);assert.ok(await f.evaluate(()=>document.getElementById('emuRequestList').getBoundingClientRect().top<innerHeight));}   // 一覧ではなく、その名前のギルドそのもの
          if(!again){const who=await page.frames()[1].evaluate(()=>localStorage.getItem('ches_uid'));assert.equal(who,uid);await wait(1200);if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,String(no).padStart(2,'0')+'_'+key+'.jpg'),type:'jpeg',quality:75});}}
        }
      }catch(e){why=e.message.split('\n')[0].slice(0,200);bad++;if(out)await page.screenshot({path:path.join(out,'NG_'+key+'.jpg'),type:'jpeg',quality:75}).catch(()=>{});if(bad>=3&&bad===mineList.indexOf(mineList.find(x=>x[0]===key))+1)throw Error('first screens all failed: '+why);}
      const x=[...new Set(errs)].filter(e=>!/firestore|net::/i.test(e));
      console.log((why?'NG ':'OK ')+no+' '+key+' '+((Date.now()-t0)/1000).toFixed(1)+'s '+state+(why?' | '+why:'')+(x.length?' | '+x.slice(0,4).join(' ; '):''));
    }
    assert.deepEqual([...sent],[],'production was contacted');console.log('NO_PRODUCTION_REQUEST');console.log('EMU33_DONE part '+part+'/'+parts+' ok='+(mineList.length-bad)+'/'+mineList.length);if(bad)process.exitCode=1;
  }catch(e){console.log('NG '+String(e.stack).slice(0,900));process.exitCode=1;}
  finally{if(browser)await browser.close();process.exit(process.exitCode||0);}
})();
