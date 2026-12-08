import * as T from '../vendor/city-three.min.js';
import {HUB,TAU,wings} from './layout.js';

// No inferred links: two publications share a line only for an actual common field.
export function relations(books){
  const pairs=[];
  books.forEach((a,i)=>books.slice(0,i).forEach((b,j)=>{
    if(a.fields.some(field=>b.fields.includes(field)))pairs.push([j,i]);
  }));
  return pairs;
}
export function createActivity(k){
  const group=new T.Group();k.hub.add(group);
  const dot=new T.SphereGeometry(1,8,6), rod=new T.CylinderGeometry(.5,.5,1,6);
  const trail=new T.Group();k.hub.add(trail);
  const leafMaterial=k.m.amber,up=new T.Vector3(0,1,0);
  function node(parent,point,scale,material){
    const m=new T.Mesh(dot,material);m.position.copy(point);m.scale.set(...scale);parent.add(m);return m;
  }
  function publicBooks(books){
    group.clear();
    const points=books.map((_,i)=>{
      const a=i/Math.max(books.length,1)*TAU;
      return new T.Vector3(3.45*Math.sin(a),22.7+.65*Math.sin(3*a),68-3.45*Math.cos(a));
    });
    books.forEach((b,i)=>{
      const a=i*2.4;
      node(group,new T.Vector3(-4+3.2*Math.cos(a),8+i%4*.9,6+3.2*Math.sin(a)),[.34,.11,.19],leafMaterial);
      const star=node(group,points[i],[.18,.18,.18],leafMaterial);star.userData.productId='publication:'+b.id;
    });
    for(const [i,j] of relations(books)){
      const a=points[i],b=points[j],direction=b.clone().sub(a);
      const edge=new T.Mesh(rod,k.m.brass);edge.position.copy(a).lerp(b,.5);
      edge.scale.set(.034,direction.length(),.034);edge.quaternion.setFromUnitVectors(up,direction.normalize());
      edge.raycast=()=>{};group.add(edge);
    }
  }
  function questTrail(guild){
    trail.clear();
    const target=wings.find(w=>w.name.toLowerCase()===guild);
    if(!target)return false;
    // Signed route out of the north entrance, around the shell, then into the wing.
    const east=target.x>HUB.x?1:-1,far=target.z>HUB.z;
    const coords=[[-9,-16],[-9,-26],[0,-30],[0,-43],[east*42,-48]];
    if(far)coords.push([east*56,-48],[east*56,42]);
    coords.push([target.x-HUB.x,target.z-HUB.z]);
    for(let j=1;j<coords.length;j++){
      const [x,z]=coords[j-1],[ex,ez]=coords[j],n=Math.ceil(Math.hypot(ex-x,ez-z)/1.7);
      for(let i=0;i<n;i++)node(trail,new T.Vector3(x+(ex-x)*i/n,.055,z+(ez-z)*i/n),[.19,.035,.19],leafMaterial).raycast=()=>{};
    }
    return true;
  }
  // Keep the shared primitives reachable for normal teardown even with empty groups.
  return {publicBooks,questTrail,dispose(){dot.dispose();rod.dispose();}};
}
