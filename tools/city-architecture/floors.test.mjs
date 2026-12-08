import test from 'node:test';
import assert from 'node:assert/strict';
import {HUB,TAU,rampHeight,nearestFloor,polar} from '../../frontend/public/schoolpark/district/layout.js';
test('the entire helix joins the floor on foot at each landing and descends continuously',()=>{
  let previous=0;
  for(const direction of [1,-1])for(let i=0;i<=1800;i++){
    const angle=(direction===1?i:1800-i)/1800*TAU;
    const [x,z]=polar(24,angle),h=nearestFloor(HUB.x+x,HUB.z+z,previous);
    assert.ok(h!==null&&Math.abs(h-previous)<.05);
    assert.ok(Math.abs(h-rampHeight(angle))<.001);
    if(i%600===0){
      const [ex,ez]=polar(27,angle);
      assert.equal(nearestFloor(HUB.x+ex,HUB.z+ez,h),h);
    }
    previous=h;
  }
});
test('upper floors stop at the atrium edge',()=>{
  assert.equal(nearestFloor(HUB.x+21,HUB.z,10),null);
});
