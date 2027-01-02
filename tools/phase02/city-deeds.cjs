'use strict';
/* 実績（2026-12-31 創業者「SchoolPark 内の実績（1〜7・イベントなど全て）」）。City で終えた依頼と、パスポートに届いた証明を、場所ごとにまとめる。読むだけ。
   数えられないものは 0 とせず null（「取得できません」）にする。 */
const KIND={program_completed:'最後まで完走',quest_completed:'依頼を完走',participated:'参加した',tested:'試した',retried:'もう一度試した',question:'問いを立てた',observed:'観察した',revised:'見直した',reflected:'ふり返った',teacher_checked:'先生が確認',partner_responded:'協力先から返答'};
const kept=new Map();
async function view(db,who,proofs) {
  const old=kept.get(who.spid); if(old&&old.until>Date.now()) return old.v;
  const data=require('./web/entry/people/characters.json'), rules=require('./web/entry/quest-rules.js');
  const [fukuoka,quests,mine]=await Promise.all([
    require('./fukuoka.cjs').list(db,who.spid).catch(()=>null),
    db.collection('phase02_member_quests').doc(who.spid).get().then(d=>Object.keys((d.data()||{}).done||{}).map(id=>{let q;try{q=rules.find(data,id);}catch{return null;}const c=data.characters.find(x=>id.startsWith(x.id+':'));return {title:String(q.title||''),note:c?c.displayName+'の依頼':'住民の依頼'};}).filter(Boolean),()=>null),
    proofs?proofs(who.spid).catch(()=>null):Promise.resolve(null)
  ]);
  const by=src=>mine&&mine.records.filter(r=>r.source===src&&r.code!=='quest_completed').map(r=>({title:KIND[r.code]||'記録',note:'パスポートに届いた証明',at:r.receivedAt,chain:!!r.chain}));
  const certs=mine&&mine.certificates.map(c=>({title:c.title||'クエスト',note:'クエストの証明書',at:c.receivedAt}));
  const both=(a,b)=>a===null&&b===null?null:[...(a||[]),...(b||[])];
  // emu ＝ Emu forS（City・Sol と eS）。old ＝ 今までの Emu のクエスト（創業者「Emu forS は今作ってる。今までの Emu がない」）
  const v={fukuoka,emu:both(quests,by('emu')),old:certs,inquiry:by('inquiry'),event:by('bridge'),partial:fukuoka===null||quests===null||mine===null};
  if(kept.size>2000) kept.clear(); if(!v.partial) kept.set(who.spid,{v,until:Date.now()+30000});
  return v;
}
const forget=spid=>kept.delete(spid);   // 証明が増えたとき
module.exports={view,forget,KIND};
