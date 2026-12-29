'use strict';
// 依頼の完走を、パスポートの証明に渡す所。渡せなくても依頼は止めない・つながっていなければ何もしない
const test=require('node:test'),assert=require('node:assert');
const act=require('./city-actions.cjs');
const db=done=>({collection:()=>({doc:()=>({get:async()=>({exists:true,data:()=>({on:{},done,pieces:[],tickets:0})})}),where(){return this;},orderBy(){return this;},limit(){return this;},get:async()=>({docs:[],forEach(){},size:0,empty:true})})});
const view=(who,done)=>act.run(db(done),'quest',{spid:who,addresses:[]},null).then(async r=>{await new Promise(s=>setTimeout(s,20));return r;});
test('finished quests are handed over once, retried after a failure, and never stop the quest view',async t=>{
  t.after(()=>{act.hook.completeQuest=null;});
  assert.equal(act.hook.completeQuest,null);
  assert.ok(await view('SP-A',{q1:'ticket×1'}));                       // つながっていない
  const got=[];let fail=true;t.mock.method(console,'error',()=>{});
  act.hook.completeQuest=async x=>{if(fail)throw Object.assign(Error('x'),{http:503});got.push(x);};
  assert.ok(await view('SP-A',{q1:'ticket×1'}));assert.equal(got.length,0);   // 渡せなくても、依頼は見られる
  fail=false;
  await view('SP-A',{q1:'ticket×1'});await view('SP-A',{q1:'ticket×1'});
  assert.deepEqual(got,[{spid:'SP-A',questKey:'city-q1',evidence:{id:'q1',reward:'ticket×1'}}]);
  await view('SP-B',{q1:'ticket×1'});assert.equal(got.length,2);          // 別の人は別の証明
  await view('SP-C',{});assert.equal(got.length,2);                     // 終えていなければ渡さない
});
