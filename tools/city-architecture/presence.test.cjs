const test=require('node:test'),assert=require('node:assert/strict');
const relay=require('../../frontend/api/city-preview-presence.js');
function call(method,body,origin='https://preview.example'){
  let code=200,data;
  const res={setHeader(){},status(n){code=n;return this;},json(d){data=d;},end(){}};
  relay({method,body,headers:{host:'preview.example',origin,'content-type':'application/json'}},res);
  return {code,data};
}
test('presence requires Preview and same origin, filters proximity and blocks both directions',()=>{
  const env=process.env.VERCEL_ENV,local=process.env.CITY_LOCAL_PREVIEW;
  delete process.env.CITY_LOCAL_PREVIEW;
  const pose={x:2,z:10,height:0,yaw:0};
  try{
    process.env.VERCEL_ENV='production';assert.equal(call('GET').code,404);
    process.env.VERCEL_ENV='preview';
    assert.equal(call('POST',{action:'join',pose},'https://elsewhere.example').code,403);
    assert.equal(call('POST',{action:'join',pose:{...pose,height:300}}).code,400);
    const a=call('POST',{action:'join',pose}).data,b=call('POST',{action:'join',pose}).data;
    assert.deepEqual(b.peers,[{id:a.id,...pose}]);
    const far=call('POST',{action:'join',pose:{...pose,x:72}}).data;
    assert.deepEqual(far.peers,[]);
    assert.equal(call('POST',{action:'block',token:a.token,peer:b.id}).code,204);
    return new Promise(resolve=>setTimeout(resolve,320)).then(()=>{
      for(const token of [a.token,b.token])assert.deepEqual(call('POST',{action:'move',pose,token}).data.peers,[]);
      for(const token of [a.token,b.token,far.token])assert.equal(call('POST',{action:'leave',token}).code,204);
      assert.equal(call('POST',{action:'move',pose,token:a.token}).code,410);
    }).finally(()=>{if(env===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=env;if(local!==undefined)process.env.CITY_LOCAL_PREVIEW=local;});
  }catch(e){if(env===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=env;throw e;}
});
