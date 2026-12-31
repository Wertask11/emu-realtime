'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const chat=require('./city-chat.cjs'),deeds=require('./city-deeds.cjs');
// 小さなデータベースのまね（使う形だけ）
function fake(){
  const data={},of=c=>data[c]||(data[c]=new Map()),doc=(id,v)=>({id,exists:!!v,data:()=>v});
  const list=(c,f)=>({orderBy:()=>list(c,f),limit:()=>list(c,f),where:(k,op,x)=>list(c,v=>v[k]>x),get:async()=>({docs:[...of(c)].filter(([,v])=>!f||f(v)).sort((a,b)=>a[1].at-b[1].at).map(([id,v])=>doc(id,v))})});
  return {data,reads:0,collection:c=>({...list(c),doc:id=>({set:async v=>{of(c).set(id,{...v});},update:async v=>{Object.assign(of(c).get(id),v);},delete:async()=>{of(c).delete(id);},get:async()=>doc(id,of(c).get(id))})})};
}
const who=(n,x={})=>({spid:'SP-'+n,name:n,...x});
test('自由に書けて、みんなに見える。ID は返さない。リンク・連絡先・ひどい言葉は送れない',async()=>{
  const db=fake(),a=who('A1'),b=who('B1');
  const v=await chat.act(db,a,{text:' こんにちは！\n今日は図書館で 1984 を読みました 2026/12/31 18:00 '});
  assert.equal(v.list[0].mine,true);const s=await chat.view(db,b);
  assert.deepEqual([s.list.length,s.list[0].name,s.list[0].mine],[1,'A1',undefined]);assert.ok(!JSON.stringify(s).includes('SP-'));
  assert.equal((await chat.view(db,b,s.rev)).same,true);
  for(const [t,e] of [['','empty'],['あ'.repeat(201),'too_long'],['見て https://x.test','no_contact'],['example.com だよ','no_contact'],['a@b.jp','no_contact'],['090-1234-5678','no_contact'],['０９０１２３４５６７８','no_contact'],['SP-AAAA-BBBB-CCCC-DDDD','no_contact'],['死 ね','no_rude']]) await assert.rejects(chat.act(db,b,{text:t}),{message:e});
  for(const t of ['楽しみですね','3月12日 10:30 に集まろう','おいしねー','必死になって走った']) assert.ok(chat.check(t));
});
test('続けて送れるのは 3 秒に 1 回',async()=>{const db=fake(),a=who('A2');await chat.act(db,a,{text:'1'});await assert.rejects(chat.act(db,a,{text:'2'}),{message:'too_fast',status:429});});
test('自分の文は消せる・人の文は消せない・2 人の報告で隠れ、運営が戻せる',async()=>{
  const db=fake(),a=who('A3'),b=who('B3'),c=who('C3'),o=who('O3',{owner:true}),id=(await chat.act(db,a,{text:'文'})).list[0].id;
  await assert.rejects(chat.act(db,b,{remove:id}),{status:403});await assert.rejects(chat.act(db,a,{report:id}),{message:'own_message'});
  await chat.act(db,b,{report:id});await chat.act(db,b,{report:id});assert.equal((await chat.view(db,c)).list.length,1);   // 同じ人が 2 回押しても 1 人
  await chat.act(db,c,{report:id});assert.equal((await chat.view(db,b)).list.length,0);assert.equal((await chat.view(db,a)).list[0].hidden,true);assert.equal((await chat.view(db,o)).list[0].reports,2);
  await assert.rejects(chat.act(db,b,{restore:id}),{message:'owner_only'});await chat.act(db,o,{restore:id});await chat.act(db,who('D3'),{report:id});assert.equal((await chat.view(db,b)).list.length,1);
  await chat.act(db,o,{stop:id});await assert.rejects(chat.act(db,a,{text:'もう一度'}),{message:'stopped',status:403});assert.equal((await chat.view(db,a)).stopped,true);await chat.act(db,o,{unstop:id});assert.equal((await chat.view(db,a)).stopped,false);
  await chat.act(db,a,{remove:id});assert.equal((await chat.view(db,o)).list.length,0);assert.equal(db.data[chat.CHAT].size,0);await assert.rejects(chat.act(db,b,{report:id}),{status:404});
});
test('実績: 場所ごとにまとめる。読めないときは 0 と言わない',async()=>{
  const db=fake();await db.collection('phase02_member_quests').doc('SP-Q').set({at:0,done:{'MC-04:1':1}});
  const rec=(source,code,chain)=>({source,code,receivedAt:5,chain});
  const v=await deeds.view(db,who('Q'),async()=>({records:[rec('inquiry','program_completed',{tokenId:'1'}),rec('bridge','participated',null)],certificates:[{title:'証明書',receivedAt:3}]}));
  assert.deepEqual([v.emu.length,v.old[0].title,v.inquiry[0].title,v.inquiry[0].chain,v.event[0].title,v.partial],[1,'証明書','最後まで完走',true,'参加した',false]);
  const w=await deeds.view(db,who('Z'),async()=>{throw Error('x');});assert.deepEqual([w.emu,w.old,w.inquiry,w.event,w.partial],[[],null,null,null,true]);
});
