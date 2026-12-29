'use strict';
// 本番の backend/server.js（変更なしの実物）で、City の中の機能の受け口を確かめる。つなぐのは この PC の試験用データベースだけ。
// NODE_PATH=backend/node_modules node tools/phase02/check-server-city.cjs
const assert=require('node:assert/strict'),path=require('node:path'),{fork}=require('node:child_process'),{randomBytes}=require('node:crypto');
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8171';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const {initializeApp}=require('firebase-admin/app'),{getFirestore,Timestamp}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
const PROJECT='demo-schoolpark-phase02',port=3497,base='http://127.0.0.1:'+port,app=initializeApp({projectId:PROJECT},'server-city'),db=getFirestore(app);
let n=0;const ok=x=>{n++;console.log('OK '+x);},made=[];
(async()=>{
  const ethers=require('ethers'),identity=require('../../backend/identity').createIdentity({db,ethers}),owner=ethers.Wallet.createRandom().address.toLowerCase();
  const server=fork(path.join(__dirname,'emu-test/backend.cjs'),[],{env:{PATH:process.env.PATH,HOME:'/nonexistent',NODE_ENV:'test',APP_ENV:'staging',FIREBASE_PROJECT_ID:PROJECT,GCLOUD_PROJECT:PROJECT,PORT:String(port),SP_OWNER_ADDRESS:owner,
    FIRESTORE_EMULATOR_HOST:'127.0.0.1:8171',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'},stdio:['ignore','ignore','pipe','ipc']});
  let err='';server.stderr.on('data',d=>{err+=d;});
  const call=async(token,u,b,h={})=>{const r=await fetch(base+'/api/phase02'+u,{method:b?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(b?{'content-type':'application/json'}:{}),...h},body:b?JSON.stringify(b):undefined});return {s:r.status,j:await r.json().catch(()=>null)};};
  const person=async(address,pass,name)=>{
    const uid='wallet:'+address;await db.collection('ches_accounts').doc(uid).set({uid,walletAddress:address,provider:'wallet',createdAt:Timestamp.now()});made.push(['ches_accounts',uid]);
    if(pass){await db.collection('paid_users').doc(address).set({address,test:true});made.push(['paid_users',address]);}
    if(name){await db.collection('user_profiles').doc(address).set({displayName:name});made.push(['user_profiles',address]);}
    const {spid}=await identity.resolveForUid(uid,{provider:'wallet',providerSub:address,signInProvider:'custom'});
    const custom=await getAuth(app).createCustomToken(uid,{provider:'wallet'});
    const r=await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:custom,returnSecureToken:true})})).json();
    assert.ok(r.idToken,JSON.stringify(r).slice(0,200));return {token:r.idToken,spid,uid,address};
  };
  try{
    for(let i=0;i<80;i++){try{await fetch(base+'/');break;}catch{await new Promise(r=>setTimeout(r,250));}}
    const rnd=()=>'0x'+randomBytes(20).toString('hex');
    const [host,member,none]=await Promise.all([person(owner,true,'運営の試験'),person(rnd(),true,'会員の試験'),person(rnd(),false,'')]);
    for(const u of ['/city/feed','/city/stage','/city/books']) assert.equal((await call('',u)).s,401,u);ok('not logged in: refused');
    let r=await call(none.token,'/city/books');assert.ok([403,503].includes(r.s),JSON.stringify(r));ok('no official pass: refused ('+r.s+' '+r.j.error+')');
    r=await call(member.token,'/city/feed');assert.equal(r.s,200,JSON.stringify(r)+err.slice(-400));assert.equal(r.j.items.find(i=>i.mine&&i.kind==='in').name,'会員の試験');ok('log: works on the production server, with the display name');
    r=await call(member.token,'/city/stage');assert.equal(r.j.canOpen,false);r=await call(member.token,'/city/stage',{what:'open',title:'x',owner:true});assert.deepEqual([r.s,r.j.error],[403,'owner_only']);ok('stage: an ordinary member cannot open an event');
    r=await call(host.token,'/city/stage');assert.equal(r.s,200);assert.equal(r.j.canOpen,true);ok('stage: the operator wallet can');
    const post=await db.collection('posts').add({title:'本番サーバーの試験',body:'試験',tags:'経験',displayName:'運営の試験',address:host.address,userId:host.uid,goodUsers:[],goodCount:0,createdAt:Timestamp.now(),updatedAt:Timestamp.now()});made.push(['posts',post.id]);
    r=await call(member.token,'/city/books');const b=r.j.books.find(x=>x.id===post.id);assert.ok(b&&!b.mine&&b.name==='運営の試験');
    r=await call(member.token,'/city/books/try',{id:post.id,k:'できた'});assert.equal(r.s,200,JSON.stringify(r));assert.equal(r.j.wisdom,1);
    r=await call(member.token,'/city/tree',{n:9});assert.equal(r.j.watered,1);assert.equal((await call(member.token,'/city/tree',{n:1})).s,409);
    r=await call(host.token,'/city/books');assert.equal(r.j.books.find(x=>x.id===post.id).tries,1);assert.equal(r.j.wisdom,0);ok('books: one person\'s "やってみた" is seen by another, the wisdom stays with its owner');
    // 今の Emu の知恵カード（sp_wisdom）: 全部が City に並び、書いた人の知恵に数える
    const c0=r.j.totals.cards,card=await db.collection('sp_wisdom').add({fromPostId:post.id,fromPostTitle:'本番サーバーの試験',knowledge:'元の知識',experiment:'通した経験',insight:'気づき',authorName:'会員の試験',author:member.address,createdAt:Timestamp.now()});made.push(['sp_wisdom',card.id]);
    for(let i=0;i<40;i++){r=await call(host.token,'/city/books');if(r.j.totals.cards===c0+1)break;await new Promise(x=>setTimeout(x,250));}
    const wc=r.j.cards.find(x=>x.card&&x.from===post.id);assert.equal(r.j.totals.cards,c0+1);assert.ok(wc&&wc.line==='気づき'&&wc.experiment==='通した経験'&&!wc.mine);assert.equal(r.j.totals.books,r.j.books.length);
    const m2=await call(member.token,'/city/books');assert.equal(m2.j.wisdom,2);assert.equal(m2.j.cards.find(x=>x.card&&x.from===post.id).mine,true);ok('wisdom cards of the existing Emu are in the City and count for their author');
    assert.ok(!/SP-[0-9A-Z]{4}-|0x[0-9a-f]{40}|wallet:/.test(JSON.stringify(r.j)));ok('no IDs, addresses or uids in the answer');
    r=await call(member.token,'/quests',{});assert.equal(r.s,200);assert.equal((await call(member.token,'/quest',{what:'accept',id:'MC-01:1'})).s,200);assert.equal((await call(member.token,'/quest',{what:'finish',id:'MC-01:1'})).j.error,'not_yet');
    const b2=await db.collection('posts').add({title:'依頼の本',body:'試験',tags:'経験',address:host.address,userId:host.uid,goodUsers:[],createdAt:Timestamp.now()});made.push(['posts',b2.id]);for(let i=0;i<40&&(await call(member.token,'/city/books/try',{id:b2.id,k:'できた',line:'報告'})).s!==200;i++)await new Promise(x=>setTimeout(x,250));
    r=await call(member.token,'/quest',{what:'finish',id:'MC-01:1'});assert.equal(r.s,200,JSON.stringify(r));assert.equal(r.j.state.done['MC-01:1'],'ひらめきの欠片×2');ok('requests: accepted, refused by the button alone, finished by the real action, on the production server');
    assert.equal((await fetch(base+'/')).status,200);ok('the existing Emu page still answers');
    console.log('SERVER_CITY_DONE '+n);
  }catch(e){console.log('NG '+String(e.stack||e).slice(0,700)+'\n'+err.slice(-600));process.exitCode=1;}
  finally{for(const [c,id] of made) await db.collection(c).doc(id).delete().catch(()=>{});server.disconnect();setTimeout(()=>process.exit(process.exitCode||0),300);}
})();
