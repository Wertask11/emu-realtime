'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),express=require('express');
const {createCityApi,ROUTES}=require('./city-api'),{OPS}=require('../../tools/phase02/city-actions.cjs'),{MIGRATION_START,migrationPhase}=require('./founder-policy');
async function server(over={}) {
  const seen=[]; let gate={allowed:true,passportId:'SP-1',uid:'u1'}, reads=0;
  const app=express(); app.use(express.json());
  app.use('/api/phase02',createCityApi({db:{},log:{error(){}},authorize:async(q,t)=>{assert.equal(t,'city');return gate;},person:async()=>{reads++;return {addresses:['0xa'],name:'なまえ',owner:false};},
    load:()=>({run:async(db,op,who,body,o)=>{seen.push({op,who,body,o});if(body&&body.fail) throw Object.assign(Error(body.fail),body.status?{status:body.status}:{});return {ok:op};}}),...over}));
  app.get('/after',(q,r)=>r.end('emu'));
  const s=await new Promise(r=>{const x=app.listen(0,'127.0.0.1',()=>r(x));}), base='http://127.0.0.1:'+s.address().port;
  return {seen,close:()=>s.close(),set:g=>{gate=g;},reads:()=>reads,get:p=>fetch(base+p),post:(p,b,h={'content-type':'application/json'})=>fetch(base+p,{method:'POST',headers:h,body:JSON.stringify(b)})};
}
test('only people admitted to the City; identity never comes from the body',async()=>{
  const s=await server(); try {
    s.set({allowed:false,reason:'login_required'}); assert.equal((await s.get('/api/phase02/city/feed')).status,401);
    s.set({allowed:false,reason:'pass_absent'}); assert.equal((await s.get('/api/phase02/city/books')).status,403);
    s.set({allowed:false,reason:'verification_unavailable'}); assert.equal((await s.get('/api/phase02/city/books')).status,503); assert.equal(s.seen.length,0);
    s.set({allowed:true,passportId:'SP-1',uid:'u1'}); const r=await s.post('/api/phase02/city/books/try',{id:'p',k:'できた',spid:'SP-EVIL',owner:true}); assert.equal(r.status,200); assert.equal(r.headers.get('cache-control'),'no-store');
    assert.deepEqual([s.seen[0].op,s.seen[0].who.spid,s.seen[0].who.owner,s.seen[0].o.strict],['book-try','SP-1',false,true]);
    await s.get('/api/phase02/city/stage?watch=1'); assert.equal(s.seen[1].op,'stage-watch'); assert.equal(s.reads(),1);
    assert.equal((await s.post('/api/phase02/city/tree',{n:1},{'content-type':'text/plain'})).status,400);
    assert.equal((await s.post('/api/phase02/city/cheer',{fail:'x',status:400})).status,400);
    const q=await s.post('/api/phase02/quest',{fail:'not_yet'}); assert.equal(q.status,409); assert.equal((await q.json()).error,'not_yet');
    const e=await s.post('/api/phase02/city/tree',{fail:'7 PERMISSION_DENIED secret detail'}); assert.equal(e.status,503); assert.deepEqual(await e.json(),{error:'CITY_UNAVAILABLE'});
  } finally {s.close();}
});
test('a broken City never stops the rest of Emu',async()=>{
  const s=await server({load:()=>{throw Error('missing');}}); try { assert.equal((await s.get('/api/phase02/city/feed')).status,503); assert.equal((await s.get('/after')).status,200); } finally {s.close();}
});
test('every route has an action; migration opens on 2027-01-01 JST for 30 days',()=>{
  for(const op of Object.values(ROUTES)) assert.ok(OPS.includes(op));
  assert.equal(MIGRATION_START,Date.parse('2027-01-01T00:00:00+09:00')); assert.equal(migrationPhase(MIGRATION_START-1,MIGRATION_START),'before_opening'); assert.equal(migrationPhase(Date.parse('2027-01-30T23:59:59+09:00'),MIGRATION_START),'open'); assert.equal(migrationPhase(Date.parse('2027-01-31T00:00:00+09:00'),MIGRATION_START),'late');
});
