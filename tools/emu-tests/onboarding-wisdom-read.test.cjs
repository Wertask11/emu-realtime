'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,readHtml}=require('../year-goals-tests/extract.cjs');
const src=readHtml('frontend/public/index.html');
for(const fresh of [undefined,true])test(`real wisdom loader: ${fresh?'manual retry refreshes the shared list':'normal display keeps the shared cache'}`,async()=>{
 const reads=[],states=[];
 const api=build(src,['spDaoLoadWisdom'],{window:{db:{},fbLib:{}},_spAllWisdom:async force=>{reads.push(force);return [];},spPassportLoad:async()=>({addr:'0xfixture'}),_spPrefetchNames:async()=>{},_spLogImagesFill:()=>{}});
 await api.spDaoLoadWisdom({setState:s=>states.push(s)},fresh);
 assert.deepEqual(reads,[fresh===true]);assert.equal(states.length,1);assert.equal(states[0].noWisdom,true);
});
test('real wisdom loader: failed reads preserve the previous cards instead of claiming an empty library',async()=>{
 const states=[];
 const api=build(src,['spDaoLoadWisdom'],{window:{db:{},fbLib:{}},_spAllWisdom:async()=>null});
 await api.spDaoLoadWisdom({setState:s=>states.push(s)},true);assert.equal(states.length,0);
});
