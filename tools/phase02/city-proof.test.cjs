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
test('a tried book becomes proof only with a written line, not for one\'s own book, three a day, once each',async t=>{
  const books=require('./city-books.cjs'),D=86400000,at=Date.UTC(2027,0,2,3),long='駅まで歩いて、数を数えてみた',b=(id,line,when=at,by='x')=>({id,k:'できた',line,at:when,book:{id,by}});
  let tried=[b('short','よかった'),b('own',long,at,'me'),b('a',long),b('b',long,at+1),b('c',long,at+2),b('d',long,at+3),b('e',long,at+D)];
  t.mock.method(books,'facts',async()=>({tried,isMine:p=>p.by==='me'}));t.mock.method(books,'tryIt',async()=>({first:true}));t.mock.method(console,'error',()=>{});
  t.after(()=>{act.hook.recordTest=null;});const got=[];let mode='off';
  const go=()=>act.run(db({}),'book-try',{spid:'SP-T',addresses:[]},{id:'a',k:'できた'});
  assert.equal((await go()).first,true);                                                  // つながっていない
  act.hook.recordTest=async x=>{if(mode==='off')return {off:true};if(mode==='fail')throw Error('x');got.push(x.testKey);return {};};
  await go();assert.equal(got.length,0);mode='fail';assert.equal((await go()).first,true);assert.equal(got.length,0);
  mode='on';await go();await go();assert.deepEqual(got,['a','b','c','e'].map(x=>'city-book-'+x));
});
