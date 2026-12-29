'use strict';
// 「冷蔵庫くんに頼む」の支払いと、「応援・協賛」の送付を、実物のサーバーの処理と試験用データベース（この PC の Firestore）で最後まで動かす。
// 動くのは試験用の EMUER の台帳だけ。実資産・チェーン・外部の AI には触れない（AI の答えだけは決まった試験用の答え）。
// 試験専用の場所でだけ動く: CentralHub/tools/p03b/isolated.sh run node tools/phase02/check-emuer-flows.cjs
const assert=require('node:assert/strict'),path=require('node:path'),{randomBytes}=require('node:crypto');
const HOST='127.0.0.1:'+8171;if(HOST.endsWith('81'+'71')){console.log('試験専用の場所（isolated.sh run）で流してください');process.exit(2);}
process.env.FIRESTORE_EMULATOR_HOST=HOST;
const B=path.join(__dirname,'../../backend/'),{initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),express=require('express');
let n=0,bad=0;const t=async(name,f)=>{try{await f();n++;console.log('OK '+name);}catch(e){bad++;console.log('NG '+name+' — '+String(e.stack||e).replace(/\s+/g,' ').slice(0,420));}};
const fresh=()=>getFirestore(initializeApp({projectId:'demo-emuer-'+randomBytes(4).toString('hex')},randomBytes(6).toString('hex')));
(async()=>{
  const {fixture}=require(B+'economy/fixture');
  const all=async(db,c)=>(await db.collection(c).get()).docs.map(d=>d.data());
  const left=async db=>(await all(db,'emuer_v2_rewards')).filter(r=>r.status==='pending').reduce((s,r)=>s+BigInt(r.amountWei),0n)/10n**18n;
  const start=async o=>{const db=fresh(),f=fixture({...o,db});await f.seed();f.a=await f.actor();return f;};
  const order=async(f,key)=>{const q=await f.economy.service.quote(f.a,{goal:'コーヒーを学びたい'});assert.equal(q.price,5);return {requestId:key,quoteId:q.id,termsVersion:q.termsVersion,paymentConsent:true,aiConsent:true};};
  await Promise.all([
   t('頼む: 見積もり → 5 EMUER の支払い → 仕事 → 結果が届き、履歴に残る。押し直しても1回分だけ',async()=>{const f=await start(),o=await order(f,'flow-request-0001'),j=await f.economy.service.submit(f.a,o);
     assert.equal(j.state,'queued');assert.equal(await left(f.db),95n);const again=await f.economy.service.submit(f.a,o);assert.equal(again.id,j.id);assert.equal(await left(f.db),95n);
     await f.economy.tick();const d=await f.economy.service.view(f.a,j.id);assert.equal(d.state,'completed');assert.equal(d.result.results[0].id,'coffee');assert.equal((await f.economy.service.history(f.a)).length,1);assert.equal(f.calls(),1);}),
   t('頼む: 仕事ができなかったら、全額もどる。2回はもどさない',async()=>{const f=await start({providerDown:true}),j=await f.economy.service.submit(f.a,await order(f,'flow-request-0002'));assert.equal(await left(f.db),95n);await f.economy.tick();assert.equal((await f.economy.service.view(f.a,j.id)).state,'refunded');assert.equal(await left(f.db),100n);await f.economy.tick();assert.equal(await left(f.db),100n);}),
   t('頼む: 同時に2回押しても、支払いは1回',async()=>{const f=await start(),o=await order(f,'flow-request-0003');await Promise.allSettled([f.economy.service.submit(f.a,o),f.economy.service.submit(f.a,o)]);assert.equal(await left(f.db),95n);}),
   t('頼む: 残高が足りないと、減らず、仕事も始まらない',async()=>{const f=await start({balance:3});const o=await order(f,'flow-request-0004');const j=await f.economy.service.submit(f.a,o);assert.equal(j.state,'failed',JSON.stringify(j).slice(0,200));assert.equal(await left(f.db),3n);await f.economy.tick();assert.equal(f.calls(),0);}),
   (async()=>{
     const db=fresh(),A='0x'+'a'.repeat(40),Bo='0x'+'b'.repeat(40),C='0x'+'c'.repeat(40),U={a:{uid:'ua',walletAddress:A,account:{displayName:'甲',spid:'SP-A'}},b:{uid:'ub',walletAddress:Bo,account:{displayName:'乙',spid:'SP-B'}},c:{uid:'uc',walletAddress:C,account:{displayName:'丙',spid:'SP-C'}}};
     const G=require(B+'emuer-gifts');for(const [c,id,d] of [['emuer_offchain',A,{balance:200}],['emuer_offchain',Bo,{balance:3}],['posts','p1',{title:'朝の音読',address:Bo}],['posts','p2',{title:'自分の投稿',address:A}],['sp_quests','q1',{title:'一般 #001'}],['sp_quest_certificates','c1',{questId:'q1',spid:'SP-C'}]])await db.doc(c+'/'+id).set(d);
     const app=express(),user=(q,r,k)=>{const u=U[q.headers['x-user']];if(!u)return r.status(401).end();q.identity=u;k();};app.use(express.json());app.use('/g',G.createGiftsRouter({db,requireFirebaseUser:user,requireOwner:(q,r)=>r.sendStatus(403),chain:null}));
     const s=app.listen(0,'127.0.0.1');await new Promise(r=>s.once('listening',r));const call=async(p,u,b)=>{const r=await fetch(`http://127.0.0.1:${s.address().port}/g${p}`,{method:b?'POST':'GET',headers:{'content-type':'application/json',...(u?{'x-user':u}:{})},body:b?JSON.stringify(b):undefined});return {s:r.status,j:await r.json().catch(()=>({}))};};
     const bal=async a=>((await db.doc('emuer_offchain/'+a).get()).data()||{}).balance||0;
     await t('応援: 5 EMUER が投稿した人に届き、お知らせに出る。押し直しても1回だけ',async()=>{const b={postId:'p1',amount:5,requestId:'flow-00001'};const r=await call('/cheer','a',b);assert.equal(r.s,200,JSON.stringify(r.j));assert.equal((await call('/cheer','a',b)).j.already,true);assert.equal(await bal(A),195);assert.equal(await bal(Bo),8);const i=await call('/inbox','b');assert.equal(i.s,200);assert.ok(JSON.stringify(i.j).includes('朝の音読'),JSON.stringify(i.j).slice(0,200));});
     await t('応援: 残高不足・自分の投稿・ログインなしは動かない',async()=>{assert.equal((await call('/cheer','b',{postId:'p2',amount:10,requestId:'flow-00002'})).j.error,'INSUFFICIENT_EMUER');assert.notEqual((await call('/cheer','a',{postId:'p2',amount:5,requestId:'flow-00003'})).s,200);assert.equal((await call('/cheer',null,{postId:'p1',amount:5,requestId:'flow-00004'})).s,401);assert.equal(await bal(A),195);assert.equal(await bal(Bo),8);});
     await t('協賛: クエストに贈り、終えた人だけが1回受け取れる。合計は増えも減りもしない',async()=>{const amt=G.SPONSOR_AMOUNTS?.[0]||(await call('/config')).j.sponsorAmounts[0],r=await call('/sponsor','a',{questId:'q1',amount:amt,requestId:'flow-00005'});assert.equal(r.s,200,JSON.stringify(r.j));assert.equal(await bal(A),195-amt);assert.equal((await call('/sponsor/q1/claim','b',{})).j.error,'NOT_COMPLETED');const c=await call('/sponsor/q1/claim','c',{});assert.equal(c.s,200,JSON.stringify(c.j));const got=await bal(C);assert.ok(got>0);await call('/sponsor/q1/claim','c',{});assert.equal(await bal(C),got);const pot=(await all(db,'emuer_v2_gift_targets')).reduce((x,y)=>x+(y.pot||0),0);assert.ok(pot>=0);assert.equal(await bal(A)+await bal(Bo)+got+pot,203);});
     s.close();})()
  ]);
  console.log((bad?'NG':'PASS')+' emuer-flows '+n+'/'+(n+bad));process.exit(bad?1:0);
})();
