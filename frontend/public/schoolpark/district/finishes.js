import * as T from '../vendor/city-three.min.js';
import {TAU,polar,HUB,PAVILION} from './layout.js';

// Site paving and planting beds are baked locally. No reference photography is
// used. The architectural silhouette and every occupied floor remain geometry.
function siteTexture(){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=800;
  const ctx=canvas.getContext('2d');let seed=27791;
  const rnd=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
  ctx.fillStyle='#91a677';ctx.fillRect(0,0,1024,800);
  const sx=x=>(x+107)*1024/205,sz=z=>(z-35)*800/159;
  for(let i=0;i<18000;i++){
    ctx.fillStyle=i%2?'rgba(54,79,53,.13)':'rgba(230,213,149,.19)';
    ctx.fillRect(rnd()*1024,rnd()*800,1+rnd()*5,1+rnd()*3);
  }
  for(const [x,z,r] of [[HUB.x,HUB.z,45],[PAVILION.x,PAVILION.z,26],[18,54,9],[-78,74,8]]){
    for(const [part,color] of [[1,'#c1ad8a'],[.98,'#e3d5b7'],[.95,'#bdab8f'],[.94,'#ded4ba']]){
      ctx.beginPath();ctx.arc(sx(x),sz(z),5*r*part,0,TAU);ctx.fillStyle=color;ctx.fill();
    }
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
}
export function finish(k){
  const {hub,pavilion,m,cube,object,beam,wall,tree,table,surface,decks}=k;
  if(typeof document!=='undefined'){
    k.land.material=new T.MeshStandardMaterial({color:'#ede8cf',map:siteTexture(),side:T.DoubleSide,roughness:.9});
  }
  // The width of each page grows toward its cantilevered top. Leave a bay
  // clear on the main and diagonal entrance axes, including the garden doors.
  for(let i=0;i<32;i++){
    if(i%4===0||i%4===3)continue;
    const a=(i+.5)*TAU/32;
    surface(hub,5,12,(u,v)=>{
      const angle=a+(u-.5)*(.014+.085*v)+.038*v*v;
      const radius=40.1+2.4*v*v+.75*Math.sin(Math.PI*u)*v;
      const [x,z]=polar(radius,angle);return [x,19.35*v,z];
    },i%2?m.cedar:m.terra);
  }
  // Fan blades twist as they meet the folded canopy, with a reveal between
  // adjacent blades. The northern door remains open at human height.
  for(let i=0;i<24;i++){
    if(i===0||i===12)continue;
    const a=i*TAU/24;
    surface(pavilion,4,10,(u,v)=>{
      const angle=a+.085*v*v+(u-.5)*(.018+.135*v);
      return [Math.sin(angle)*(18.6+3.5*v),v*(11.1+2.35*u),-Math.cos(angle)*(14.2+3*v)];
    },m.cedar);
  }
  // Shaded upper gallery in A. One half-turn rises to a crescent reading deck.
  const height=a=>4.2*Math.max(0,Math.min(1,(a-.10)/(Math.PI-.20)));
  const path=(a,r)=>[Math.sin(a)*r,-Math.cos(a)*r*.78];
  surface(pavilion,86,1,(u,v)=>{const [x,z]=path(u*Math.PI,12+v*2);return [x,height(u*Math.PI),z];},m.oak,true);
  for(let i=0;i<54;i++){
    const a=i*Math.PI/54,b=(i+1)*Math.PI/54,[x,z]=path(a,12),[ex,ez]=path(b,12);
    beam(pavilion,[x,height(a)+.95,z],[ex,height(b)+.95,ez],.075,.075,m.brass);
  }
  const params=(x,z)=>{
    const dx=x-PAVILION.x,dz=(z-PAVILION.z)/.78;
    return [Math.hypot(dx,dz),(Math.atan2(dx,-dz)+TAU)%TAU];
  };
  decks.push({contains(x,z){const [r,a]=params(x,z);return r>=12&&r<=14&&a<=Math.PI;},
    at(x,z){return height(params(x,z)[1]);}});
  surface(pavilion,64,1,(u,v)=>{const [x,z]=path(Math.PI*(.77+.65*u),12+4.7*v);return [x,4.2,z];},m.oak,true);
  decks.push({height:4.2,contains(x,z){const [r,a]=params(x,z);return a>=Math.PI*.77&&a<=Math.PI*1.42&&r>=12&&r<=16.7;}});
  for(const a of [1.04,1.16,1.28]){
    const [x,z]=path(a*Math.PI,15.1);table(pavilion,x,4.2,z,.62);
  }
  // Downstairs stage, visible beneath the tiers. Recessed screen and tall
  // vertical fins keep it legible across the central space.
  const stage=k.group(HUB.x,HUB.z+9);
  object(stage,cube,m.cedar,4,.23,3.6,9,.46,4.8);
  wall(stage,[-.5,3.5],[8.5,3.5],4.8,0,.46);
  object(stage,cube,m.shade,4,2.15,5.3,8.2,3.25,.14);
  for(let i=0;i<20;i++)object(stage,cube,m.oak,-.35+i*.46,2.05,5.55,.22,3.7,.24);
  for(let j=0;j<16;j++){
    const x=83+(j%3)*4,z=45+j*8;
    tree(k.park,x,0,z,4.6+(j%4)*.59,j);
  }
  // The existing treeline bounds the western forecourt; keep the water edge
  // planted, with shaded benches turned toward the reflecting channel.
  for(let i=0;i<5;i++){
    const z=84+i*8;object(k.park,cube,m.oak,-95,.53,z,1,.15,2.2);
    wall(k.park,[-95,z-.9],[-95,z+.9],.7,0,.62);
  }
  k.flush();
}
