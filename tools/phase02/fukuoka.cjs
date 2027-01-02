'use strict';
// Versioned simulations. No spendable rewards or partner endorsements.
const missions = [
  {id:'bakery1', title:'パン屋の仕込み計画', valid:([batch,extra])=>batch===30 && extra===10},
  {id:'park1', title:'警固公園の受付配置', valid:([east,move])=>east===3 && move===2},
  {id:'hotel1', title:'ホテルの客室準備', valid:([a,b])=>a===8 && b===6},
  {id:'cargo1', title:'青果の共同配送', valid:([a,b])=>a===5 && b===3},
  {id:'bus1', title:'駅前の送迎計画', valid:([a,b])=>a===3 && b===2},
  {id:'fish1', title:'鮮魚の仕入れ', valid:([a,b])=>a===6 && b===4},
  {id:'print1', title:'学生向け冊子の印刷', valid:([a,b])=>a===4 && b===50},
  {id:'market1', title:'商店街の出店配置', valid:([a,b])=>a===8 && b===6}
];
function records(db, spid) {
  return db.collection('phase02_fukuoka').doc(spid);
}
async function list(db, spid) {
  const saved=(await records(db,spid).get()).data() || {};
  return missions.filter(m=>saved[m.id]).map(m=>({
    id:m.id,title:m.title,note:'仕事体験シミュレーション',at:saved[m.id].at
  }));
}
async function run(db, spid, body, hook) {
  if(!body) return {done:await list(db,spid)};
  const mission=missions.find(m=>m.id===body.id);
  if(!mission || !Array.isArray(body.plan) || body.plan.length!==2 || !mission.valid(body.plan))
    throw Object.assign(Error('invalid_plan'),{status:400});
  const ref=records(db,spid), key=mission.id;
  const evidence=await db.runTransaction(async tx=>{
    const previous=((await tx.get(ref)).data()||{})[key];
    if(previous) return previous;
    const entry={plan:body.plan,at:Date.now(),simulation:true};
    tx.set(ref,{[key]:entry},{merge:true});
    return entry;
  });
  // Stable key and evidence let players retry after an interrupted write.
  if(!hook.completeQuest) return {proof:'pending'};
  try {
    const result=await hook.completeQuest({spid,questKey:'fukuoka-'+key,evidence});
    return {proof:result?.id?'recorded':result?.kept?'kept':'pending'};
  } catch { return {proof:'pending'}; }
}
module.exports={run,list};
