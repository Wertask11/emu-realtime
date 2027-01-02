'use strict';
/* City の中の機能（ログ・大階段・依頼・本と知恵）。確認用（3443 の試験用データベース）と本番の server.js が、同じこの 1 枚を使う。
   who は、呼ぶ側のサーバーが確かめた本人（spid・uid・addresses・name・owner）。ブラウザや Unity の申告は使わない。 */
const world=require('./city-world.cjs'), stage=require('./city-stage.cjs'), books=require('./city-books.cjs'), people=require('./city-people.cjs'), peers=require('./city-peers.cjs'), chat=require('./city-chat.cjs'), deeds=require('./city-deeds.cjs');
const OPS=['fukuoka','quest','feed','cheer','stage','stage-watch','books','book-try','tree-water','note','meet','avatar','chat','deeds'];
// 朝・夜の依頼は日本時間で決める（本番のサーバーの時計は世界標準時）
const japan=()=>{const h=new Date(Date.now()+9*3600000).getUTCHours();return {getHours:()=>h};};
// 終えた依頼を、パスポートの「完走」の証明に残す。渡すのは server.js（旗が無いとき・確認用は null のまま）。何度呼んでも1件。
// 残せなかった分は、次に依頼を見たときに残す。証明が残せなくても、依頼と報酬は止めない
const hook={completeQuest:null,recordTest:null,proofs:null},   // proofs = その人のパスポートに届いた証明の一覧（実績で使う）
   proved=new Set();
async function prove(who,state) {
  if(!hook.completeQuest) return;
  for(const id of Object.keys(state.done||{})) {
    const key=who.spid+'|'+id; if(proved.has(key)) continue;
    try { await hook.completeQuest({spid:who.spid,questKey:'city-'+id,evidence:{id,reward:state.done[id]}}); if(proved.size>20000) proved.clear(); proved.add(key); deeds.forget(who.spid); }
    catch(e) { console.error('完走の証明:',e.http||e.code||e.name); return; }
  }
}
/* 本を「やってみた」記録のうち、ひとこと（10文字以上）を書いたものを「試した」の証明に残す。気持ちのボタンだけ・自分の本は、知恵にはなるが証明にはしない。1日3つまで（日本時間） */
const jstDay=t=>new Date(t+9*3600000).toISOString().slice(0,10);
function testsOf(f) {
  const days={};
  return f.tried.filter(t=>[...t.line].length>=10&&!f.isMine(t.book)).filter(t=>(days[jstDay(t.at)]=(days[jstDay(t.at)]||0)+1)<=3);
}
async function proveTests(db,who,mirror) {
  if(!hook.recordTest) return;
  try {
    for(const t of testsOf(await books.facts(db,who,{mirror}))) {
      const key=who.spid+'|book|'+t.id; if(proved.has(key)) continue;
      const r=await hook.recordTest({spid:who.spid,testKey:'city-book-'+t.id,evidence:{book:t.id,k:t.k,line:t.line,at:t.at}});
      if(r&&r.off) return;
      if(proved.size>20000) proved.clear(); proved.add(key); deeds.forget(who.spid);
    }
  } catch(e) { console.error('試した証明:',e.http||e.code||e.name); }
}
async function quest(db,who,body,mirror) {
  const rules=require('./web/entry/quest-rules.js'), data=require('./web/entry/people/characters.json'), ref=db.collection('phase02_member_quests').doc(who.spid);
  if(!body) { const now=(await ref.get()).data()||rules.empty(); void prove(who,now); return world.progress(db,rules,now,who,mirror); }
  const what=String(body.what), id=String(body.id);
  // 終わったかは、サーバーに残る記録だけで決める（ボタンだけで達成・報酬にしない）。確認用と本番で同じ
  const level=Math.trunc(Number(body.level))||0, proof=await world.proof(db,rules,(await ref.get()).data(),what,id,who,{time:rules.timeOfDay(japan()),level,mirror});
  const state=await db.runTransaction(async tx=>{const next=rules.act(data,(await tx.get(ref)).data(),what,id,level,japan(),proof);tx.set(ref,next);return next;});
  if(what==='finish') await world.logQuest(db,who,rules.find(data,id)).catch(()=>{});
  if(what==='finish') await prove(who,state);
  return world.progress(db,rules,state,who,mirror);
}
// 本人のウォレットは、毎回サーバーの記録で足す。発行したばかりの人は、入ったあとで今の Emu がウォレットを作るので、ログインのときの控えだけでは自分の投稿を見分けられない（2026-12-25）
const wallets=new Map();
async function withWallets(db,who) {
  if(!who||!who.uid) return who;
  let kept=wallets.get(who.uid);
  if(!kept||kept.spid!==who.spid||kept.until<Date.now()) {
    const d=(await db.collection('ches_verified_accounts').doc(who.uid).get()).data();
    const list=d&&d.spid===who.spid?[d.walletAddress,d.chesAddress].filter(a=>/^0x[0-9a-fA-F]{40}$/.test(String(a||''))):[];
    kept={spid:who.spid,list,until:Date.now()+600000};
    if(wallets.size>2000) wallets.clear();
    if(list.length) wallets.set(who.uid,kept);   // まだ無い人は覚えない（作られたらすぐ使う）
  }
  return {...who,addresses:[...new Set([...(who.addresses||[]),...kept.list])]};
}
async function run(db,op,who,body,{mirror=null,v=''}={}) {
  if(op==='fukuoka') {
    const result=await require('./fukuoka.cjs').run(db,who.spid,body,hook);
    if(body) deeds.forget(who.spid);
    return result;
  }
  who=await withWallets(db,who);
  if(op==='quest') return quest(db,who,body,mirror);
  if(op==='feed') { const here=people.here(who), [f,meet]=await Promise.all([world.feed(db,who),people.meeting(db,who)]); return {...f,here,meet,phrases:people.PHRASES}; }
  if(op==='note') return people.note(db,who,body);
  if(op==='chat') return body?chat.act(db,who,body):chat.view(db,who,v);
  if(op==='deeds') { await proveTests(db,who,mirror); return deeds.view(db,who,hook.proofs); }
  if(op==='avatar') return peers.avatar(db,who,body);
  if(op==='meet') return people.setMeeting(db,who,body);
  if(op==='cheer') return world.cheer(db,who,body&&body.id);
  if(op==='stage') return body?stage.act(db,who,body):stage.view(db,who);
  if(op==='stage-watch') return stage.view(db,who,{watch:true});
  if(op==='books') return books.view(db,who,{mirror,v});
  if(op==='book-try') { const r=await books.tryIt(db,who,body,{mirror}); await proveTests(db,who,mirror); return r; }
  if(op==='tree-water') { const r=await books.water(db,who,body,{mirror}); await people.logWater(db,who,r.watered).catch(()=>{}); return r; }
  throw Object.assign(Error('bad_action'),{status:400});
}
module.exports={run,OPS,hook};
