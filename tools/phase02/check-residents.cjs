'use strict';
/* 住民の依頼 30 件: 受けただけ・惜しい行動では終わらず、本当にやると終わる。確認用と本番が使う city-actions.cjs を、この PC の試験用データベースで動かす。
   NODE_PATH=backend/node_modules node tools/phase02/check-residents.cjs */
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8171';
// 試験の中の時計: City の部品（city-*.cjs・quest-rules.js）だけが見る。データベースの部品の時計は動かさない
let shift=0;globalThis.__cityDate=class extends Date{constructor(...a){if(a.length)super(...a);else super(Date.now()+shift);}static now(){return Date.now()+shift;}};
{const M=require('node:module'),c=M.prototype._compile;M.prototype._compile=function(src,f){return c.call(this,/\/(?:city-(?:actions|world|books|stage)\.cjs|quest-rules\.js)$/.test(f)?'const Date=globalThis.__cityDate;'+src:src,f);};}
const assert=require('node:assert/strict'),{randomBytes,randomInt}=require('node:crypto'),{initializeApp}=require('firebase-admin/app'),{getFirestore,Timestamp}=require('firebase-admin/firestore');
const db=getFirestore(initializeApp({projectId:'demo-schoolpark-phase02'},'residents')),act=require('./city-actions.cjs'),Q=require('./web/entry/quest-rules.js'),D=require('./web/entry/people/characters.json');
const now=()=>Date.now()+shift;
const DAY=86400000,jst=()=>new Date(now()+9*3600000),clock=h=>{const n=jst();shift+=((h-n.getUTCHours()+24)%24)*3600000;},wait=ms=>new Promise(r=>setTimeout(r,ms));
const A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',four=()=>Array.from({length:4},()=>A[randomInt(32)]).join(''),made=[];
const people=[],person=name=>{const a='0x'+randomBytes(20).toString('hex'),w={spid:'SP-'+[four(),four(),four(),four()].join('-'),uid:'wallet:'+a,addresses:[a],name};people.push(w);return w;};
const run=(w,op,b)=>act.run(db,op,w,b||null),quest=(w,what,id,level)=>run(w,'quest',{what,id,level}),fails=(p,m)=>assert.rejects(p,e=>{assert.equal(e.message,m);return true;});
const post=async(w,x={})=>{const r=await db.collection('posts').add({title:'試験の本',body:'試験',tags:'試験',displayName:w.name,address:w.addresses[0],userId:w.uid,goodUsers:[],goodCount:0,createdAt:Timestamp.fromMillis(now()),...x});made.push(r);return r;};
const seen=async(w,id)=>{for(let i=0;i<80;i++){if((await run(w,'books')).books.some(b=>b.id===id))return;await wait(50);}throw Error('book not listed');};
const other=person('ほかの人'),friend=person('友だち');
const book=async(w,x)=>{const r=await post(w,x);await seen(other,r.id);return r.id;};
const tryIt=async(me,x={})=>{const id=x.id||await book(x.own?me:other,x.book);await wait(3);await run(me,'book-try',{id,k:x.k||'できた',line:x.line||''});return id;};
const good=async(me,own)=>{const r=await post(own?me:other);await r.update({goodUsers:[me.addresses[0]]});};
const cheer=async(me,own)=>{const r=await post(own?me:other);await run(me,'cheer',{id:'post-'+r.id});};
const emuQuest=async(me,approved)=>{const q=await db.collection('sp_quests').add({title:'試験のクエスト'}),c=q.collection('commits').doc(me.addresses[0]);await c.set({approved,approvedRounds:1,lastApprovedAt:Timestamp.fromMillis(now())});made.push(c,q);};
const times=async(n,f)=>{for(let i=0;i<n;i++)await f();},L={line:'やってみた'},gift=async(me,n)=>{await times(n,()=>tryIt(me));};
const find=async me=>{const o=(await db.collection('phase02_member_quests').doc(me.spid).get()).data().on;return Object.values(o)[0].pick;};
// id: [惜しい行動, 本当の行動, 時刻, 先に用意すること]
const T={
  'MC-04:1':[async m=>{await times(2,()=>cheer(m));await cheer(m,true);},m=>cheer(m)],
  'MC-04:2':[m=>tryIt(m),async m=>{for(const id of await find(m))await tryIt(m,{id});}],
  'MC-05:1':[async m=>{await good(m);await good(m,true);},m=>good(m)],
  'MC-05:2':[m=>post(m),m=>cheer(m)],
  'MC-06:1':[async m=>{clock(12);await tryIt(m,L);clock(20);await tryIt(m);},m=>tryIt(m,L),11],
  'MC-06:2':[m=>times(2,()=>good(m)),m=>good(m),22],
  'MC-01:1':[async m=>{await tryIt(m);await tryIt(m,{...L,own:true});},m=>tryIt(m,L)],
  'MC-01:2':[async m=>{const id=await book(m);await tryIt(m,{id});m.book=id;},m=>tryIt(friend,{id:m.book})],
  'MC-02:1':[async m=>{await times(2,()=>tryIt(m,L));await tryIt(m);},m=>tryIt(m,{...L,k:'むずかしかった'})],
  'MC-02:2':[async m=>{await tryIt(m,L);await tryIt(m,{k:'むずかしかった'});},m=>tryIt(m,{...L,k:'むずかしかった'})],
  'MC-03:1':[m=>times(2,()=>tryIt(m,L)),m=>post(m)],
  'MC-03:2':[async m=>{await tryIt(m,L);await tryIt(m,{...L,own:true});},m=>tryIt(m,L)],
  'NPC-13:1':[m=>tryIt(m,{k:'発見があった'}),m=>tryIt(m)],
  'NPC-08:1':[async m=>tryIt(m,{id:(await find(m))[0]}),async m=>tryIt(m,{id:(await find(m))[1]})],
  'NPC-09:1':[m=>cheer(m),m=>tryIt(m),7],
  'NPC-10:1':[async m=>{await post(other);await post(m,{status:'draft'});await post(m,{visibility:'private'});},m=>post(m)],
  'NPC-11:1':[m=>tryIt(m),m=>tryIt(m,L)],
  'NPC-12:1':[m=>cheer(m,true),m=>cheer(m),6],
  'NPC-14:1':[m=>post(m,{tags:'ひとつ, ひとつ'}),m=>post(m,{tags:'ひとつ, ふたつ'})],
  'NPC-15A:1':[m=>good(m,true),m=>good(m)],
  'NPC-15B:1':[m=>tryIt(m,{...L,own:true}),m=>tryIt(m,L)],
  'NPC-16:1':[m=>tryIt(m,L),m=>tryIt(m,L),23],
  'NPC-17:1':[m=>cheer(m),m=>cheer(m)],
  'NPC-06:1':[async()=>{},m=>run(m,'tree-water',{n:3}),0,m=>gift(m,3)],
  'NPC-07:1':[async m=>{await gift(friend,4);await run(friend,'tree-water',{n:4});},m=>run(m,'tree-water',{n:1}),0,m=>gift(m,1)],
  'NPC-02:1':[m=>tryIt(m),m=>tryIt(m,{book:{createdAt:Timestamp.fromMillis(now()-100*DAY)}})],
  'NPC-03:1':[m=>tryIt(m),m=>tryIt(m,{book:{tags:'仕事, 朝'}})],
  'NPC-04:1':[m=>post(m,{body:'あ'.repeat(199)}),m=>post(m,{body:'あ'.repeat(200)})],
  'NPC-05:1':[m=>times(3,()=>tryIt(m,L)),m=>tryIt(m,{...L,k:'発見があった'})],
  'NPC-01:1':[m=>good(m),m=>good(m)]
};
let n=0;const ok=x=>{n++;console.log('OK '+x);};
(async()=>{
  const all=Q.list(D);assert.equal(all.length,30);assert.deepEqual(Object.keys(Q.PROOF).sort(),all.map(q=>q.id).sort());assert.deepEqual(Object.keys(T).sort(),all.map(q=>q.id).sort());ok('37 requests, 37 finish conditions, 37 tests');
  await Promise.all([1,2,3,4].map(i=>book(other,{title:'かくれる本'+i,tags:'場所'})));
  for(const q of all){
    const [near,done,hour,ready]=T[q.id],me=person('依頼の試験');
    try{
      clock(hour||12);if(ready)await ready(me);
      let s=await quest(me,'accept',q.id);assert.ok(s.on[q.id]);assert.ok(!('pick' in s.on[q.id])&&!('base' in s.on[q.id])&&!('used' in s),'server-only values shown');
      const lv=Q.ranged(q)?2:undefined;await fails(quest(me,'finish',q.id,lv),'not_yet');
      await wait(3);await near(me);await fails(quest(me,'finish',q.id,lv),'not_yet');assert.equal((await run(me,'quest')).on[q.id].ok,false);
      await wait(3);await done(me);s=await run(me,'quest');assert.equal(s.on[q.id].ok,true,JSON.stringify(s.on[q.id]));
      if(lv)await fails(quest(me,'finish',q.id,3),'not_yet');
      s=await quest(me,'finish',q.id,lv);const p=Q.prize(D,q,lv);assert.equal(s.done[q.id],p.kind+'×'+p.n);assert.equal(s.tickets,p.tickets);assert.equal(s.pieces.length,p.tickets?0:p.n);await fails(quest(me,'finish',q.id,lv),'already_done');
      n++;console.log('OK '+q.id+' '+q.who.displayName+'「'+q.title+'」 '+s.done[q.id]);
    }catch(e){e.message=q.id+' '+q.who.displayName+': '+e.message;throw e;}
  }
  // 1 つの行動は 1 つの依頼だけ
  clock(12);let m=person('二重');await quest(m,'accept','NPC-13:1');await quest(m,'accept','NPC-11:1');await wait(3);await tryIt(m,L);
  const two=await Promise.allSettled([quest(m,'finish','NPC-13:1'),quest(m,'finish','NPC-11:1')]);assert.deepEqual(two.map(x=>x.status).sort(),['fulfilled','rejected']);await tryIt(m,L);await quest(m,'finish',two[0].status==='rejected'?'NPC-13:1':'NPC-11:1');ok('one action finishes one request, even when both are pressed together');
  m=person('二重の拍手');await quest(m,'accept','NPC-17:1');await quest(m,'accept','MC-04:1');await times(3,()=>cheer(m));await quest(m,'finish','MC-04:1');await fails(quest(m,'finish','NPC-17:1'),'not_yet');await times(2,()=>cheer(m));await quest(m,'finish','NPC-17:1');ok('counted actions (claps, 役に立った, watering) are used up too');
  // 受ける前の行動は数えない・やめて受け直すと最初から・時間帯
  m=person('先にやった');await tryIt(m);await quest(m,'accept','NPC-13:1');await fails(quest(m,'finish','NPC-13:1'),'not_yet');await wait(3);await tryIt(m);await quest(m,'cancel','NPC-13:1');await fails(quest(m,'finish','NPC-13:1'),'not_accepted');await quest(m,'accept','NPC-13:1');await fails(quest(m,'finish','NPC-13:1'),'not_yet');ok('only what was done after accepting counts');
  clock(12);await fails(quest(m,'accept','NPC-12:1'),'wrong_time');await fails(quest(m,'accept','MC-06:2'),'wrong_time');clock(17);assert.match(JSON.stringify(Q.terms('NPC-09:1','night')),/👏/);await quest(m,'accept','NPC-09:1');shift+=14*3600000;assert.equal((await run(m,'quest')).on['NPC-09:1'].time,'night');ok('morning and night requests by Japan time; the daily one keeps the time it was accepted');
  // 画面から報酬・基準・進みを送っても使わない
  m=person('うその申告');await run(m,'quest',{what:'accept',id:'MC-01:2',base:{},at:0,pick:[]});await fails(run(m,'quest',{what:'finish',id:'MC-01:2',proof:true,reward:'住民チケット×99',take:[],spend:{},level:3}),'not_yet');for(const w of ['accept','finish','cancel'])for(const x of ['__proto__','constructor','toString','NPC-99:1',''])await fails(quest(m,w,x),'unknown_quest');ok('claims sent by the browser are ignored');
  console.log('RESIDENTS_DONE '+n);
})().catch(e=>{console.log('NG '+String(e.stack||e).slice(0,900));process.exitCode=1;}).finally(async()=>{
  // この試験の人の記録を全部消し、みんなの木は始める前の数に戻す
  const {createHash}=require('node:crypto'),h=v=>createHash('sha256').update(v).digest('base64url').slice(0,22),gone=async q=>{for(const d of (await q.get()).docs)await d.ref.delete();};let watered=0;
  for(const w of people){await gone(db.collection('phase02_city_log').where('spid','==',w.spid));await gone(db.collection('phase02_city_cheers').where('by','array-contains',w.spid));await db.collection('phase02_member_quests').doc(w.spid).delete();
    const t=h('city-wisdom:'+w.spid),d=db.collection('phase02_city_wisdom').doc(t);watered+=Number((await d.get()).get('gave'))||0;await d.delete();await gone(db.collection('phase02_city_tries').where('by','==',t));}
  for(const r of made)await db.collection('phase02_city_books').doc(r.id).delete().catch(()=>{});
  if(watered)await db.runTransaction(async tx=>{const r=db.collection('phase02_city_tree').doc('main'),n=Number((await tx.get(r)).get('gave'))||0;tx.set(r,{gave:Math.max(0,n-watered)},{merge:true});});
  console.log('CLEANED '+people.length+' people, tree -'+watered);
for(const r of made)await r.delete().catch(()=>{});process.exit(process.exitCode||0);});
