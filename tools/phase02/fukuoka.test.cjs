const test=require('node:test'), assert=require('node:assert/strict');
const {run,list}=require('./fukuoka.cjs');
test('Only valid simulations count, isolated by passport. Proof retry uses original evidence.',async()=>{
  const data={};
  const db={collection:()=>({doc:key=>({key,get:async()=>({data:()=>data[key]})})}),
    runTransaction:f=>f({get:r=>r.get(),set:(r,d)=>data[r.key]={...data[r.key],...d}})};
  for(const body of [{id:'fake',plan:[30,10]},{id:'park1',plan:[1,2]},{id:'bakery1',plan:[40,0]},{id:'bakery1',plan:['30',10]}])
    await assert.rejects(run(db,'A',body,{}),{status:400});
  const job={id:'bakery1',plan:[30,10],spid:'B'};
  const calls=[];
  const hook={completeQuest:async p=>{calls.push(p);if(calls.length===1)throw Error();return {id:123}}};
  assert.equal((await run(db,'A',job,hook)).proof,'pending');
  assert.equal((await run(db,'A',job,hook)).proof,'recorded');
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(calls[0].spid,'A');
  assert.equal((await list(db,'A')).length,1);
  assert.deepEqual(await list(db,'B'),[]);
  await run(db,'A',{id:'park1',plan:[3,2]},hook);
  assert.equal((await list(db,'A')).length,2);
});
