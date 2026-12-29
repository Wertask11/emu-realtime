'use strict';
// "今の Emu" for the City on 3443: the existing screens and the existing server, on the test database only.
// Opened with a one-time ticket made by the 3443 server (over IPC), so a browser cannot choose a person.
const {fork}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),https=require('node:https');
const {PROJECT,text,index,knowledge,sdk}=require('./transform.cjs');
const ROOT=path.resolve(__dirname,'../../..'),PUBLIC=path.join(ROOT,'frontend/public');
const ENV={NODE_PATH:path.join(ROOT,'backend/node_modules'),FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8171',GCLOUD_PROJECT:PROJECT};
const TYPES={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',
  svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',ico:'image/x-icon',woff2:'font/woff2',woff:'font/woff',mp3:'audio/mpeg',m4a:'audio/mp4',mp4:'video/mp4',txt:'text/plain; charset=utf-8',webmanifest:'application/manifest+json',wasm:'application/wasm',glb:'model/gltf-binary'};
// Only this origin and read-only balance nodes may be contacted: no analytics, no production server, no WalletConnect.
const CSP=`default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://www.gstatic.com https://cdn.jsdelivr.net https://cdn.socket.io; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' data: blob: https://polygon-bor-rpc.publicnode.com https://polygon.drpc.org https://polygon-rpc.com https://1rpc.io; frame-src 'self' blob:; frame-ancestors 'self' ${process.env.EMU_CITY||'https://localhost:3443'}; form-action 'self'; object-src 'none'; base-uri 'self'`;
const SCREENS=require('./screens.cjs');

// Parent side, used by protected-preview.cjs.
// publicOrigin / cityOrigin: 確認専用の公開入口（demo-preview.cjs）だけが使う。ふだんは localhost どうし
function emuTest({certFile,keyFile,port=3444,cityPort=3443,reizo=true,publicOrigin='',cityOrigin=''}){
  for(const o of [publicOrigin,cityOrigin])if(o&&!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(o))throw Error('EMU_PUBLIC_ORIGIN');
  const child=fork(__filename,['serve'],{env:{...ENV,PATH:process.env.PATH,EMU_CERT:certFile,EMU_KEY:keyFile,EMU_PORT:String(port),EMU_CITY:cityOrigin||'https://localhost:'+cityPort,EMU_PUBLIC:publicOrigin,...(reizo?{}:{REIZO_OFF:'1'})},stdio:['ignore','inherit','inherit','ipc']});
  const waiting=new Map();let ok=false;
  const ready=new Promise(r=>{child.on('message',m=>{if(m==='ready'){ok=true;r(true);}else if(m?.answered)waiting.get(m.answered)?.(m);else waiting.get(m?.kept)?.();});child.once('exit',()=>{ok=false;r(false);});child.once('error',()=>r(false));});
  return {port,origin:publicOrigin||`https://localhost:${port}`,ready,async open(person,screen){
    if(!SCREENS.has(screen))throw Error('BAD_SCREEN');
    if(!await Promise.race([ready,new Promise(r=>setTimeout(()=>r(false),20000))])||!ok||!child.connected)throw Error('EMU_TEST_UNAVAILABLE');
    const code=randomBytes(32).toString('base64url');
    await new Promise((res,rej)=>{const t=setTimeout(()=>{waiting.delete(code);rej(Error('EMU_TEST_UNAVAILABLE'));},5000);waiting.set(code,()=>{clearTimeout(t);waiting.delete(code);res();});child.send({code,person});});
    return `${this.origin}/__city/enter?t=${code}&open=${screen}`;
  },
  // 冷蔵庫くん (the existing /api/reizo/chat of server.js) for a City person. The browser never names a person.
  async ask(person,body){
    if(!await Promise.race([ready,new Promise(r=>setTimeout(()=>r(false),20000))])||!ok||!child.connected)throw Error('EMU_TEST_UNAVAILABLE');
    const id=randomBytes(12).toString('base64url');
    return await new Promise((res,rej)=>{const t=setTimeout(()=>{waiting.delete(id);rej(Error('EMU_TEST_UNAVAILABLE'));},40000);waiting.set(id,m=>{clearTimeout(t);waiting.delete(id);res(m);});child.send({ask:{id,person,body}});});
  }};
}

async function seedPerson(db,{uid,spid,provider,address,name,avatar}){
  const {linkIdFor}=require(path.join(ROOT,'backend/identity.js'));
  const linkId=linkIdFor('fb',uid),now=Date.now(),link=db.collection('sp_auth_links').doc(linkId),id=db.collection('sp_identities').doc(spid);
  await db.runTransaction(async tx=>{
    const [l,i]=[await tx.get(link),await tx.get(id)];
    if(l.exists){if(l.data().spid!==spid)throw Error('IDENTITY_CONFLICT');return;}
    const links=[...(i.exists?i.data().links||[]:[]),{linkId,kind:'fb',provider,label:provider,subject:uid,linkedAt:now,linkedBy:'city-test'}];
    tx.create(link,{linkId,kind:'fb',provider,subject:uid,spid,linkedAt:new Date(),linkedBy:'city-test'});
    tx.set(id,{spid,version:1,status:'active',primaryUid:i.exists?i.data().primaryUid:uid,links,addresses:i.exists?i.data().addresses||[]:[],createdAt:i.exists?i.data().createdAt:now,updatedAt:now},{merge:true});
  });
  // The person's own name and picture (what the City shows), only while this copy has none. A name set in this copy stays.
  if(name){const a=db.collection('ches_accounts').doc(uid),had=(await a.get()).data();if(!had?.displayName)await a.set({displayName:name},{merge:true});
    if(address){const ref=db.collection('user_profiles').doc(address.toLowerCase()),p=(await ref.get()).data();if(!p?.displayName)await ref.set({displayName:name,...(/^(https:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(avatar||'')&&avatar.length<=200000?{avatar}:{})},{merge:true});}}
  // Posting needs a plan in the live Emu. A City person gets one in the test database, so every screen can be tried without a purchase.
  await db.collection('entitlements').doc(uid).create({plan:'pro',source:'city-test'}).catch(e=>{if(e.code!==6)throw e;});
}

// The Gemini key for 冷蔵庫くん: a file the founder puts on this computer (owner-only). Read here, handed to server.js, never printed or logged.
const REIZO_NAMES=['GEMINI_API_KEY','REIZO_GEMINI_ENABLED','GEMINI_FREE_TIER_CONFIRMED','GEMINI_MODEL','REIZO_GEMINI_MODEL'];
function reizoEnv(){
  if(process.env.REIZO_OFF==='1')return {};   // checks never use the founder's key
  const file=process.env.REIZO_ENV_FILE||path.join(require('node:os').homedir(),'.config/schoolpark-p03b/reizo.env');
  try{
    const st=fs.statSync(file);if(!st.isFile()||(st.mode&0o077)||st.uid!==process.getuid()){console.error('emu-test reizo: key file must be a file readable by its owner only (chmod 600)');return {};}
    const out={};for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){const m=/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);if(m&&REIZO_NAMES.includes(m[1]))out[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');}
    if(!out.GEMINI_API_KEY)return {};
    return {...out,REIZO_LINK:'gemini'};
  }catch{return {};}
}

async function serve(){
  const port=Number(process.env.EMU_PORT),PUB=process.env.EMU_PUBLIC||'',base=PUB||`https://localhost:${port}`,CITY=process.env.EMU_CITY,apiPort=port+1;
  const {initializeApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth'),{getFirestore}=require('firebase-admin/firestore');
  const app=initializeApp({projectId:PROJECT},'emu-test'),db=getFirestore(app);
  const tickets=new Map(),sessions=new Map();
  process.on('disconnect',()=>process.exit(0));
  process.on('message',({code,person,ask}={})=>{
    if(ask){reizoAsk(ask.person,ask.body).then(r=>process.send({answered:ask.id,...r}),()=>process.send({answered:ask.id,status:503,body:{category:'unavailable'}}));return;}
    for(const [k,v] of tickets)if(v.expires<Date.now())tickets.delete(k);if(code&&tickets.size<200){tickets.set(code,{person,expires:Date.now()+60000});process.send({kept:code});}});
  // Same request the existing Emu makes (frontend/public/reizo/chat.js), with the person's own test-database sign-in.
  const idTokens=new Map();
  async function idTokenFor({uid,provider,address}){
    const c=idTokens.get(uid);if(c&&c.exp>Date.now())return c.token;
    const custom=await getAuth(app).createCustomToken(uid,provider==='wallet'?{provider,address}:{provider});
    const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=city-test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:custom,returnSecureToken:true})});
    const j=await r.json();if(!r.ok||!j.idToken)throw Error('SIGNIN_FAILED');
    idTokens.set(uid,{token:j.idToken,exp:Date.now()+45*60000});return j.idToken;
  }
  async function reizoAsk(person,body){
    if(body==='config'){const r=await fetch(`http://127.0.0.1:${apiPort}/api/reizo/config`);return {status:r.status,body:await r.json().catch(()=>({}))};}
    // 2026-12-22 創業者「City の頼むも今の Emu と同じように 1回 5 EMUER」: 今の Emu の頼む（/api/economy の見積もり → 承認 → 実行）を、この人としてそのまま使う。道は4つだけ
    if(body&&body.economy){const e=body.economy,ok=(e.method==='GET'&&(e.path==='/me'||/^\/jobs\/[A-Za-z0-9_-]{1,80}$/.test(e.path)))||(e.method==='POST'&&(e.path==='/quotes'||e.path==='/jobs'));if(!ok)return {status:400,body:{error:'INVALID_REQUEST'}};
      await seedPerson(db,person);const r=await fetch(`http://127.0.0.1:${apiPort}/api/economy${e.path}`,{method:e.method,headers:{'content-type':'application/json',authorization:'Bearer '+await idTokenFor(person)},body:e.method==='POST'?JSON.stringify(e.body||{}):undefined,signal:AbortSignal.timeout(35000)});
      return {status:r.status,body:await r.json().catch(()=>({}))};}
    await seedPerson(db,person);
    const r=await fetch(`http://127.0.0.1:${apiPort}/api/reizo/chat`,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+await idTokenFor(person)},body:JSON.stringify(body),signal:AbortSignal.timeout(35000)});
    const j=await r.json().catch(()=>({}));
    return {status:r.status,body:r.ok?{reply:String(j.reply||'').slice(0,700)}:{category:String(j.category||'unavailable').slice(0,40)}};
  }
  // The browser uses the real rules of this branch, not admin access.
  const rules=fs.readFileSync(path.join(ROOT,'firestore.rules'),'utf8');
  const put=await fetch(`http://127.0.0.1:8171/emulator/v1/projects/${PROJECT}:securityRules`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({rules:{files:[{name:'security.rules',content:rules}]}})});
  if(!put.ok)throw Error('RULES_REFUSED '+(await put.text()).slice(0,300));
  // Knowledge Lab needs its categories and search index once. Same functions an operator runs; test database only.
  const lab=require(path.join(ROOT,'backend/knowledge-lab/service.js')).createService({db,isOwner:()=>false});
  if((await db.collection('knowledge_lab_system').doc('index').get()).data()?.state!=='ready'){await lab.init({owner:true});await lab.rebuild({owner:true});await lab.waitForRebuild();}
  const reizo=reizoEnv();console.log('emu-test reizo:',reizo.REIZO_LINK?'on (Gemini, key file present)':'off (no key file)');
  const backend=fork(path.join(__dirname,'backend.cjs'),[],{env:{...ENV,...reizo,PATH:process.env.PATH,APP_ENV:'staging',FIREBASE_PROJECT_ID:PROJECT,PORT:String(apiPort),CORS_EXTRA_ORIGINS:base,
    POLYGON_RPC_URL:'http://127.0.0.1:9',EMUER_V2_ENABLED:'true',EMUER_V2_LAUNCH_HOLD:'false',KNOWLEDGE_LAB_ENABLED:'true',ADMIN_SECRET_KEY:randomBytes(24).toString('hex')},stdio:['ignore','pipe','pipe','ipc']});
  const log=fs.createWriteStream(process.env.EMU_LOG||path.join(require('node:os').tmpdir(),'emu-test-backend.log'));backend.stdout.pipe(log);backend.stderr.pipe(log);
  const proxy=(req,res,toPort)=>{
    const headers={...req.headers,host:'127.0.0.1:'+toPort};delete headers.cookie;if(toPort===apiPort)delete headers['accept-encoding'];
    // "Bearer owner" switches the Firestore emulator to admin. Only a signed-in person's own token may pass.
    if(/^\s*bearer\s+owner\s*$/i.test(headers.authorization||'')||/authorization[^&]*owner/i.test(decodeURIComponent(req.url.replace(/%(?![0-9a-f]{2})/gi,'%25')))){res.writeHead(403);return res.end();}
    const up=http.request({host:'127.0.0.1',port:toPort,path:req.url,method:req.method,headers,agent:false},r=>{
      // Test goods were stored with the address https://localhost/ (no port). Show the same pictures from this copy.
      if(toPort===apiPort&&req.url.startsWith('/api/mitemiru/')&&/json/.test(r.headers['content-type']||'')){let b=[];r.on('data',c=>b.push(c));r.on('end',()=>{b=Buffer.from(Buffer.concat(b).toString('utf8').replaceAll('"https://localhost/','"'+base+'/'));const h={...r.headers,'content-length':b.length};delete h.etag;delete h['transfer-encoding'];res.writeHead(r.statusCode,h);res.end(b);});return;}
      res.writeHead(r.statusCode,r.headers);r.pipe(res);});
    up.on('error',()=>{if(!res.headersSent)res.writeHead(503,{'content-type':'application/json'});res.end('{"error":"TEST_SERVICE_UNAVAILABLE"}');});
    res.on('close',()=>up.destroy());req.pipe(up);
  };
  const send=(res,code,type,body,extra={})=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra});res.end(body);};
  const handler=async(req,res)=>{
    const url=new URL(req.url,base),p=decodeURIComponent(url.pathname);
    if(req.headers.host!==new URL(base).host)return send(res,421,'text/plain','');
    if(p==='/__city/enter'){
      const t=tickets.get(url.searchParams.get('t'));tickets.delete(url.searchParams.get('t'));
      if(!t||t.expires<Date.now())return send(res,403,TYPES.html,'<!doctype html><meta charset="utf-8"><p>この入口は期限切れです。City に戻って、もう一度開いてください。</p>');
      const open=SCREENS.has(url.searchParams.get('open'))?url.searchParams.get('open'):'home',{uid,spid,provider,address}=t.person;
      await seedPerson(db,t.person);const name=String((await db.collection('ches_accounts').doc(uid).get()).get('displayName')||'').slice(0,40);
      const token=await getAuth(app).createCustomToken(uid,provider==='wallet'?{provider,address}:{provider});
      const id=randomBytes(32).toString('base64url');for(const [k,v] of sessions)if(v<Date.now())sessions.delete(k);sessions.set(id,Date.now()+12*3600000);
      const data=JSON.stringify({token,uid,provider,open,name}).replace(/</g,'\\u003c');
      return send(res,200,TYPES.html,`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Emu forS</title><body style="margin:0;background:#FBF5E9;color:#3B2417;font:16px sans-serif;display:grid;place-items:center;min-height:100vh"><p id="m">Emu forS を開いています</p><script id="d" type="application/json">${data}</script><script type="module" src="/__city/enter.js"></script>`,
        {'Set-Cookie':`p02emu=${id}; HttpOnly; Secure; ${PUB?'SameSite=None; Partitioned':'SameSite=Lax'}; Path=/; Max-Age=43200`,'Referrer-Policy':'no-referrer','Content-Security-Policy':CSP});
    }
    const sid=/(?:^|; )p02emu=([^;]+)/.exec(req.headers.cookie||'')?.[1];
    if(!sid||!(sessions.get(sid)>Date.now()))return send(res,403,TYPES.html,'<!doctype html><meta charset="utf-8"><p>SchoolParkCity から開いてください。</p>');
    const own=/^\/__city\/(open|enter|knowledge)\.js$/.exec(p);if(own)return send(res,200,TYPES.js,fs.readFileSync(path.join(__dirname,own[1]+'.client.js'),'utf8').replace('__CITY_ORIGIN__',CITY));
    const lib=/^\/__city\/firebase\/(\d+\.\d+\.\d+)\/(firebase-[a-z]+\.js)$/.exec(p);if(lib&&sdk[lib[2]])return send(res,200,TYPES.js,sdk[lib[2]](lib[1]));
    if(p.startsWith('/google.firestore.v1.Firestore/')||p.startsWith('/v1/projects/'))return proxy(req,res,8171);
    if(p.startsWith('/identitytoolkit.googleapis.com/')||p.startsWith('/securetoken.googleapis.com/'))return proxy(req,res,9099);
    if(/^\/(?:api|emuer-cycle|socket\.io)(?:\/|$)/.test(p))return proxy(req,res,apiPort);
    if(p==='/maintenance.json')return send(res,200,TYPES.json,'{}');   // the live maintenance notice does not apply to the test copy
    if(!['GET','HEAD'].includes(req.method))return send(res,405,'text/plain','');
    let file=path.join(PUBLIC,p);if(file!==PUBLIC&&!file.startsWith(PUBLIC+path.sep))return send(res,404,'text/plain','');
    if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
    if(!fs.existsSync(file))return send(res,404,'text/plain','Not found');
    const ext=file.split('.').pop().toLowerCase(),type=TYPES[ext]||'application/octet-stream';
const extra={'Content-Security-Policy':CSP};
    if(['html','js','mjs'].includes(ext)){const body=fs.readFileSync(file,'utf8');return send(res,200,type,file===path.join(PUBLIC,'index.html')?index(body,base):file===path.join(PUBLIC,'knowledge.html')?knowledge(body,base):text(body,base),extra);}
    const size=fs.statSync(file).size,m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||''),from=m?+m[1]:0,to=m&&m[2]?Math.min(+m[2],size-1):size-1;
    if(from>to&&size)return send(res,416,'text/plain','');
    res.writeHead(m?206:200,{'Content-Type':type,'Content-Length':size?to-from+1:0,'Accept-Ranges':'bytes','Cache-Control':'private, max-age=3600',...(m?{'Content-Range':`bytes ${from}-${to}/${size}`}:{})});
    size?fs.createReadStream(file,{start:from,end:to}).pipe(res):res.end();
  };
  const server=https.createServer({key:fs.readFileSync(process.env.EMU_KEY),cert:fs.readFileSync(process.env.EMU_CERT)},(q,s)=>handler(q,s).catch(e=>{console.error('emu-test',e.message);if(!s.headersSent)s.writeHead(500);s.end();}));
  server.on('error',e=>{console.error('emu-test',e.message);process.exit(1);});
  for(let i=0;i<80;i++){try{await fetch(`http://127.0.0.1:${apiPort}/api/auth/status`);break;}catch{await new Promise(r=>setTimeout(r,250));}}
  server.listen(port,'127.0.0.1',()=>process.send?.('ready'));
}
if(require.main===module&&process.argv[2]==='serve')serve().catch(e=>{console.error('emu-test',e.message);process.exit(1);});
module.exports={emuTest,SCREENS};
