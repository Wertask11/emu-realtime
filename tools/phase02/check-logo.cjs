'use strict';
// ロゴ画面（時間で変わる空）が、今の Emu と同じかを、朝・昼・夜の 3 つの時刻で比べる。今の Emu はこのブランチの frontend/public をそのまま配る。外へは通信しない
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),out=process.argv[2]||'/tmp',dir='/home/aa/Projects/emu-realtime/backups/phase02-cursor-20261215',port=3486,origin='https://localhost:'+port,PUB=path.join(__dirname,'../../frontend/public');
(async()=>{
 const handler=require('./protected-preview.cjs').createProtectedHandler({port,entry:true,password:'fixture',readExisting:async()=>{throw Error('x');}});
 const s1=require('node:https').createServer({cert:fs.readFileSync(dir+'/preview-cert.pem'),key:fs.readFileSync(dir+'/preview-key.pem')},handler);await new Promise(r=>s1.listen(port,'127.0.0.1',r));
 const T={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',json:'application/json'};
 const s2=http.createServer((q,r)=>{const f=path.join(PUB,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));if(!f.startsWith(PUB)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});await new Promise(r=>s2.listen(port+1,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'});let n=0;fs.mkdirSync(out,{recursive:true});
 try{
  await Promise.all([['朝',7],['昼',13],['夜',22]].flatMap(([name,h])=>[[1366,768],[390,844]].map(async([w,ht])=>{
   const at=new Date(2026,11,25,h,0,0),look=async(url,tag)=>{
    const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:w,height:ht},timezoneId:'Asia/Tokyo',reducedMotion:'reduce',httpCredentials:{username:'founder',password:'fixture'}});await ctx.route('**/*',x=>/^(localhost|127\.0\.0\.1)$/.test(new URL(x.request().url()).hostname)?x.continue():x.abort());
    const p=await ctx.newPage();await p.clock.setFixedTime(at);await p.goto(url,{waitUntil:'domcontentloaded'});await p.waitForSelector('#logoScreen',{state:'visible',timeout:20000});await p.waitForFunction(()=>{const i=document.getElementById('logoImg');return i&&i.complete&&i.naturalWidth>0&&Number(getComputedStyle(i).opacity)>.98;},null,{timeout:20000});
    const r=await p.evaluate(()=>{const l=document.getElementById('logoScreen'),c=getComputedStyle(l),kids=[...l.querySelectorAll('*')].filter(e=>e.id&&!/contact|inquiry|toiawase/i.test(e.id));const im=document.getElementById('logoImg'),ib=im.getBoundingClientRect();return {img:[im.naturalWidth,im.naturalHeight,Math.round(ib.width),Math.round(ib.left),Math.round(ib.top)].join(),pic:im.currentSrc,cls:[...l.classList].sort().join(' '),bg:c.backgroundImage+'|'+c.backgroundColor,ids:kids.map(e=>e.id).sort(),kidBg:kids.map(e=>{const s=getComputedStyle(e);return e.id+':'+s.backgroundImage.replace(/url\([^)]*\)/g,'url')+':'+s.color+':'+s.display;}).sort()};});
    await p.screenshot({path:path.join(out,tag+'_'+h+'_'+w+'.jpg'),type:'jpeg',quality:80});await ctx.close();return r;};
   const [a,b]=await Promise.all([look('http://127.0.0.1:'+(port+1)+'/index.html','emu'),look(origin+'/entry/','city')]);
   const miss=a.kidBg.filter(x=>!b.kidBg.includes(x));
   const same=(await Promise.all([a.pic,b.pic].map(async u=>{const c=await browser.newContext({ignoreHTTPSErrors:true,httpCredentials:{username:'founder',password:'fixture'}});const r=await c.request.get(u);const h=require('node:crypto').createHash('sha256').update(await r.body()).digest('hex');await c.close();return h;})));
   const LOGO=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname,'web/assets/brand/schoolpark-logo.jpg'))).digest('hex'),box=x=>x.img.split(',').slice(2).join();   // 2026-12-26: 絵だけ創業者の新しいロゴ。表示の大きさ・位置・空は今の Emu と同じ
   if(same[1]===LOGO&&same[0]!==LOGO&&box(a)===box(b)&&a.cls===b.cls&&a.bg===b.bg&&!miss.length){n++;console.log('OK '+name+' '+w+': 同じ（絵は新しいロゴ、大きさ・位置・空 '+a.bg.slice(0,60)+'、部品 '+a.ids.length+'）');}else console.log('NG '+name+' '+w+' '+JSON.stringify({a:a.cls,b:b.cls,img:[a.img,b.img],pic:same[1]===LOGO,bg:a.bg===b.bg,miss:miss.slice(0,6)}).slice(0,600));
  })));
  console.log((n===6?'PASS':'NG')+' logo '+n+'/6');if(n!==6)process.exitCode=1;
 }catch(e){console.log('NG '+String(e.stack||e).slice(0,600));process.exitCode=1;}
 finally{await browser.close();s1.close();s2.close();setTimeout(()=>process.exit(process.exitCode||0),300);}
})();
