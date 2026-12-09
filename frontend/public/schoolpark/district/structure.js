import {finish} from './finishes.js';
import {connectDistrict} from './landscape.js';
import { furnish } from './interiors.js';
import * as T from '../vendor/city-three.min.js';
import {HUB,PAVILION,TAU,RAMP_IN,RAMP_OUT,rampHeight,polar,nearestFloor,inDistrict} from './layout.js';

// Repeated members share geometry and material per building. Structural surfaces
// and pick targets retain ray tests; small purely ornamental instances skip them.
export function createDistrict(scene,{woodMap,time,season,day}) {
  const root=new T.Group();scene.add(root);
  const night=time==='night';
  const color=(c,more={})=>new T.MeshStandardMaterial({color:c,roughness:.7,side:T.DoubleSide,...more});
  const m={
    cedar:color('#b88a59',{map:woodMap}), oak:color('#e3c69e',{map:woodMap}),
    terra:color('#b66d4c'), stone:color('#d8d4cc'), ivory:color('#f4f0e8'),
    brass:color('#856947',{roughness:.35,metalness:.5}),
    glass:color('#83bdd7',{transparent:true,opacity:.20,depthWrite:false,roughness:.1}),
    blueBook:color('#425674'),blue:color('#325483',{transparent:true,opacity:.65,depthWrite:false}),
    green:color('#537049'), leaf:color(({3:'#88a568',4:'#93b574',9:'#a38d54',10:'#bc7951',11:'#a6875b',12:'#708659'})[Number(day?.slice(5,7))]||'#819e67'), bark:color('#745239'),
    amber:color('#f2ce91',{emissive:'#ffbd60',emissiveIntensity:night?1.1:.24}),
    shade:color('#504035'),water:color('#669aa1',{roughness:.18,metalness:.25})
  };
  const cube=new T.BoxGeometry(1,1,1), sphere=new T.SphereGeometry(1,12,8), pole=new T.CylinderGeometry(.5,.5,1,10);
  const details=[];
  const walls=new Map(), decks=[], batches=new Map(), dummy=new T.Object3D(), up=new T.Vector3(0,1,0);
  function group(x,z){const g=new T.Group();g.position.set(x,0,z);root.add(g);return g;}
  function object(g,geo,mat,x,y,z,w,h,d,yaw=0){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,yaw,0);dummy.updateMatrix();
    instance(g,geo,mat);
  }
  function instance(g,geo,mat){
    let list=batches.get(g);if(!list)batches.set(g,list=new Map());
    const small=Math.max(dummy.scale.x,dummy.scale.y,dummy.scale.z)<1.35;
    const zone=small?[Math.floor(dummy.position.x/14),Math.floor(dummy.position.y/6),Math.floor(dummy.position.z/14)].join('/'):'';
    const key=geo.uuid+mat.uuid+zone;let spec=list.get(key);
    if(!spec)list.set(key,spec={geo,mat,small,matrices:[]});
    spec.matrices.push(dummy.matrix.clone());
  }
  function beam(g,a,b,width,depth,mat,geo=cube){
    const direction=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    dummy.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    dummy.scale.set(width,direction.length(),depth);dummy.quaternion.setFromUnitVectors(up,direction.normalize());dummy.updateMatrix();instance(g,geo,mat);
  }
  function surface(g,nu,nv,fn,mat,walk=false){
    const geometry=new T.PlaneGeometry(1,1,nu,nv),pos=geometry.attributes.position;
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)pos.setXYZ(j*(nu+1)+i,...fn(i/nu,j/nv));
    geometry.computeVertexNormals();geometry.computeBoundingSphere();
    const mesh=new T.Mesh(geometry,mat);mesh.userData.walkable=walk;mesh.receiveShadow=true;mesh.castShadow=!walk&&!mat.transparent;g.add(mesh);return mesh;
  }
  const ring=(g,inner,outer,y,mat,walk=false)=>surface(g,96,1,(u,v)=>{
    const [x,z]=polar(inner+(outer-inner)*v,u*TAU);return [x,y,z];},mat,walk);
  function wall(g,a,b,width,bottom,top){
    const x=a[0]+g.position.x,z=a[1]+g.position.z,ex=b[0]+g.position.x,ez=b[1]+g.position.z;
    const item={x,z,dx:ex-x,dz:ez-z,width,bottom,top};
    for(let i=Math.floor((Math.min(x,ex)-width-1)/5);i<=Math.floor((Math.max(x,ex)+width+1)/5);i++)
      for(let j=Math.floor((Math.min(z,ez)-width-1)/5);j<=Math.floor((Math.max(z,ez)+width+1)/5);j++){
        const key=i+','+j;if(!walls.has(key))walls.set(key,[]);walls.get(key).push(item);
      }
  }
  function blocked(x,z,h){
    for(const b of walls.get(Math.floor(x/5)+','+Math.floor(z/5))||[]){
      if(h+1.5<b.bottom||h>=b.top-.04)continue;
      const t=Math.max(0,Math.min(1,((x-b.x)*b.dx+(z-b.z)*b.dz)/(b.dx*b.dx+b.dz*b.dz||1)));
      if(Math.hypot(x-b.x-t*b.dx,z-b.z-t*b.dz)<.24+b.width/2)return true;
    }
    return false;
  }
  function floor(x,z,h){return nearestFloor(x,z,h,decks.filter(d=>d.contains(x,z)).map(d=>d.at?d.at(x,z):d.height));}
  function flush(){
    for(const [g,list] of batches)for(const {geo,mat,small,matrices} of list.values()){
      const mesh=new T.InstancedMesh(geo,mat,matrices.length);
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));mesh.computeBoundingSphere();
      mesh.castShadow=!small;mesh.receiveShadow=!small;mesh.raycast=()=>{};g.add(mesh);
      if(small)details.push({mesh,center:mesh.boundingSphere.center.clone().add(g.position)});
    }
    batches.clear();
  }
  const kit={group,object,beam,surface,ring,wall,decks,m,cube,pole,sphere,flush,root};
  const hub=group(HUB.x,HUB.z), pavilion=group(PAVILION.x,PAVILION.z);
  ring(hub,.01,40,0,m.stone,true);
  for(let level=1;level<=3;level++){
    const y=level*5;
    ring(hub,RAMP_OUT,40,y,m.oak,true);
    surface(hub,96,1,(u,v)=>{const [x,z]=polar(RAMP_OUT,u*TAU);return [x,y-v*.36,z];},m.ivory);
  }
  surface(hub,180,1,(u,v)=>{const [x,z]=polar(RAMP_IN+v*(RAMP_OUT-RAMP_IN),u*TAU);return [x,rampHeight(u*TAU),z];},m.cedar,true);
  for(let i=0;i<120;i++){
    const a=i/120*TAU,b=(i+1)/120*TAU,[x,z]=polar(RAMP_IN,a),[ex,ez]=polar(RAMP_IN,b),h=rampHeight(a);
    beam(hub,[x,h+1.05,z],[ex,rampHeight(b)+1.05,ez],.09,.09,m.brass,pole);
    if(i%2===0)beam(hub,[x,h,z],[x,h+1.05,z],.07,.07,m.brass,pole);
  }
  for(let i=0;i<32;i++){
    const a=(i+.5)*TAU/32,[x,z]=polar(39.3,a),[tx,tz]=polar(22.5,a);
    beam(hub,[x,0,z],[x*.96,19.5,z*.96],.62,.84,m.cedar);
    beam(hub,[x*.96,19.5,z*.96],[tx,23,tz],.45,.75,m.cedar);
    wall(hub,[x,z],[x,z],.7,0,19);
    if(i%4!==0 && i%4!==3){
      const p=polar(40,i*TAU/32),q=polar(40,(i+1)*TAU/32);
      surface(hub,4,1,(u,v)=>{const [xx,zz]=polar(40,(i+u)*TAU/32);return [xx,19*v,zz];},m.glass);
      wall(hub,p,q,.16,0,19);
    }
  }
  surface(hub,96,14,(u,v)=>{const r=.01+24*v,[x,z]=polar(r,u*TAU);return [x,32-9*v*v,z];},m.blue);
  for(let i=0;i<33;i++){
    const z=-18+i*.62,y=i*.15;
    surface(hub,1,1,(u,v)=>[(u-.5)*10,y,z+v*.62],m.oak,true);
    object(hub,cube,m.cedar,0,y/2-.04,z+.31,10,Math.max(.08,y),.62);
  }
  // Pavilion A: the fold follows an elliptical oculus, widening toward the eaves.
  function fold(u,v){
    const a=u*TAU,ripple=(1-Math.cos(a*24))*.5;
    const rx=7+15*v,rz=6+11*v;
    return [Math.sin(a)*rx,15-4*v+2.4*ripple*v,-Math.cos(a)*rz];
  }
  surface(pavilion,144,8,fold,m.cedar);
  surface(pavilion,72,8,(u,v)=>[Math.sin(u*TAU)*7*v,15+2*(1-v*v),-Math.cos(u*TAU)*6*v],m.blue);
  surface(pavilion,96,1,(u,v)=>[Math.sin(u*TAU)*22*v,.015,-Math.cos(u*TAU)*17*v],m.oak,true);
  for(let i=0;i<24;i++){
    const a=i/24*TAU,[x,y,z]=fold(i/24,1),[tx,ty,tz]=fold(i/24,0);
    const foot=[x*.86,0,z*.86];
    beam(pavilion,foot,[x,y,z],.48,.76,m.cedar);
    beam(pavilion,[x,y-.22,z],[tx,ty-.22,tz],.32,.5,m.oak);
    wall(pavilion,[foot[0],foot[2]],[foot[0],foot[2]],.65,0,y);
    if(i!==0&&i!==23&&i!==11&&i!==12){
      const pt=t=>[Math.sin(t)*19,-Math.cos(t)*14.5];
      const p=pt(a),q=pt(a+TAU/24);
      surface(pavilion,3,1,(u,v)=>{const [xx,zz]=pt(a+u*TAU/24);return [xx,11*v,zz];},m.glass);
      wall(pavilion,p,q,.13,0,11);
    }
  }
  flush();
  let lastX=Infinity,lastY=Infinity,lastZ=Infinity,lastQuality='';
  function updateDetail(at,quality){
    if(quality===lastQuality&&Math.abs(at.x-lastX)+Math.abs(at.y-lastY)+Math.abs(at.z-lastZ)<1)return;
    lastX=at.x;lastY=at.y;lastZ=at.z;lastQuality=quality;
    const distance={low:19,medium:34,high:65}[quality];
    for(const d of details)d.mesh.visible=d.center.distanceToSquared(at)<distance*distance;
  }
  const district={...kit,hub,pavilion,blocked,floor,inDistrict,updateDetail};
  Object.assign(district,furnish(district));
  connectDistrict(district,season);finish(district);
  return district;
}
