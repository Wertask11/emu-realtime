import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../frontend/public/schoolpark/vendor/city-three.min.js';
import {createDistrict} from '../../frontend/public/schoolpark/district/structure.js';
import {gardenWalk} from '../../frontend/public/schoolpark/district/walk.js';
import {relations} from '../../frontend/public/schoolpark/district/activity.js';
test('walk from inside A through its door, across the plaza, up the helix to the wing roof',()=>{
  const d=createDistrict(new T.Scene(),{time:'day',season:'',woodMap:null});
  const [start,...points]=gardenWalk();let [x,z]=start,h=0;
  for(const [tx,tz] of points){
    const dx=tx-x,dz=tz-z,n=Math.ceil(Math.hypot(dx,dz)/.09);
    for(let i=0;i<n;i++){
      x+=dx/n;z+=dz/n;
      const next=d.floor(x,z,h);
      assert.ok(next!==null&&d.inDistrict(x,z)&&!d.blocked(x,z,next),'blocked or missing support at '+[x,h,z]);
      h=next;
    }
  }
  assert.equal(h,15);
});
test('constellations connect shared fields only',()=>{
  assert.deepEqual(relations([{fields:['law']},{fields:[]},{fields:['law','health']}]),[[0,2]]);
});
