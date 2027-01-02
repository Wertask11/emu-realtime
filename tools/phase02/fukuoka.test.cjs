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

test('All seven wards have playable jobs and UI outcomes match the server',async()=>{
  const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../../frontend/public/fukuoka.js'),'utf8');
  const jobs=require('node:vm').runInNewContext(src.slice(0,src.indexOf('const done='))+'\njobs');
  assert.equal(new Set(jobs.map(j=>j.place||0)).size,7);
  const saved={};
  const db={collection:()=>({doc:()=>({get:async()=>({data:()=>saved})})}),
    runTransaction:f=>f({get:r=>r.get(),set:(_,d)=>Object.assign(saved,d)})};
  for(const j of jobs){
    let wins=0;
    for(const a of j.a)for(const b of j.b){
      const win=j.result(a,b).every((n,i)=>i%2||n===0);
      const attempt=run(db,'A',{id:j.id,plan:[a,b]},{});
      if(win){await attempt;wins++}
      else await assert.rejects(attempt,{status:400});
    }
    assert.equal(wins,1,j.id);
  }
  assert.deepEqual((await list(db,'A')).map(d=>d.title),Array.from(jobs,j=>j.name));
});
