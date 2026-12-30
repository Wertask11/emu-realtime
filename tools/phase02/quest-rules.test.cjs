'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),R=require('./web/entry/quest-rules.js'),D=require('./web/entry/people/characters.json');
test('受けている依頼をもう一度受けても、進み具合は戻らない',()=>{
  const now=new Date(2027,0,1,12),a=R.act(D,null,'accept','MC-04:1',0,now,{base:{cheer:0},at:1}),b=R.act(D,a,'accept','MC-04:1',0,now,{base:{cheer:1},at:2});
  assert.deepEqual(b.on['MC-04:1'],{base:{cheer:0},at:1});
  const c=R.act(D,R.act(D,b,'cancel','MC-04:1',0,now),'accept','MC-04:1',0,now,{base:{cheer:1},at:3});assert.equal(c.on['MC-04:1'].at,3);   // やめて受け直したら、新しく数える
  const old=R.act(D,{on:{'MC-04:1':true},done:{},pieces:[],tickets:0},'accept','MC-04:1',0,now,{base:{cheer:2},at:4});assert.equal(old.on['MC-04:1'].at,4);   // 数え始めの無い昔の記録は、ここで付く
});
