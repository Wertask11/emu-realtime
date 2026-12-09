import {HUB,PAVILION,TAU,polar,wings,skyHeight} from './layout.js';
export function connectDistrict(k,season){
  const {group,object,beam,surface,tree,table,m,cube,pole,sphere,wall,decks}=k;
  const park=group(0,0),hub=k.hub;
  // Surfaces that can be tapped use the very same extents as the movement solver.
  function strip(g,x1,z1,x2,z2,width,first,last,material,rails=false){
    const dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz),nx=dz/len,nz=-dx/len;
    surface(g,1,1,(u,v)=>[x1+dx*u+nx*width*(v-.5),first+(last-first)*u,z1+dz*u+nz*width*(v-.5)],material,true);
    if(rails)for(const sign of [-1,1]){
      const a=[x1+nx*width*sign/2,first+1,z1+nz*width*sign/2],b=[x2+nx*width*sign/2,last+1,z2+nz*width*sign/2];
      beam(g,a,b,.1,.1,m.brass,pole);
      for(let i=0;i<len;i+=3){const t=i/len,x=a[0]+dx*t,z=a[2]+dz*t,y=first+(last-first)*t;
        beam(g,[x,y,z],[x,y+1,z],.075,.075,m.brass,pole);}
    }
    if(first===last&&first>0)decks.push({height:first,contains(x,z){
      const px=x-g.position.x-x1,pz=z-g.position.z-z1,t=(px*dx+pz*dz)/len;
      return t>=-.04&&t<=len+.04&&Math.abs(px*nx+pz*nz)<=width/2;
    }});
  }
  k.park=park;
  strip(park,9,20,9,37,8,0,0,m.stone);
  k.land=surface(park,1,1,(u,v)=>[-107+205*u,-.08,35+159*v],m.green,true);
  strip(park,9,35,18,54,8,.008,.008,m.stone);
  strip(park,18,51,18,75,8,.01,.01,m.stone);
  strip(park,18,54,-30,50,7,.015,.015,m.stone);
  strip(park,-30,50,-78,73,7,.015,.015,m.stone);
  strip(park,-78,70,-78,93,7,.02,.02,m.stone);
  for(let i=0;i<12;i++){
    const t=(i+.5)/12;
    const z=t<.5?54-8*t:50+46*(t-.5);
    for(const sign of [-1,1])tree(park,18-96*t,0,z+sign*6.5,4.7+.6*Math.sin(i*1.7),i);
  }
  strip(park,-98,79,-90,129,5,.02,.02,m.water);
  for(let i=0;i<7;i++){
    tree(park,-91-i%2*3,0,80+i*7,5.8,i+3);
    if(i%2===0)table(park,-88,0,80+i*7,.68);
  }
  for(const w of wings){
    const g=group(w.x,w.z),radius=12;
    for(const h of [0,7.5,15]){
      surface(g,64,1,(u,v)=>[radius*v*Math.sin(TAU*u),h,-radius*v*Math.cos(TAU*u)],h===15?m.green:m.stone,true);
      surface(g,64,1,(u,v)=>[radius*Math.sin(TAU*u),h-.32*v,-radius*Math.cos(TAU*u)],m.cedar);
      if(h)decks.push({height:h,contains:(x,z)=>Math.hypot(x-w.x,z-w.z)<=radius+.03});
    }
    for(let j=0;j<16;j++){
      const a=j/16*TAU,[x,z]=polar(11.6,a);
      beam(g,[x,0,z],[x,15,z],.37,.5,m.cedar);
      if(j%4!==0){
        const q=polar(11.6,a+TAU/16);
        surface(g,3,1,(u,v)=>{const [xx,zz]=polar(11.6,a+TAU*u/16);return [xx,14.6*v,zz];},m.glass);
        wall(g,[x,z],q,.13,0,14.7);
      }
    }
    for(const [x,z] of [[5,3],[-6,-2]]){tree(g,x,15,z,3.9,x);table(g,x,0,z,.86);}
    const [x1,z1]=polar(38,w.angle),[x2,z2]=polar(52,w.angle);
    strip(hub,x1,z1,x2,z2,5.5,15,15,m.oak,true);
    // Open staircase to the mezzanine, accessible from the ground floor.
    for(let i=0;i<40;i++){
      const h=i*.1875,z=-8+i*.4;
      surface(g,1,1,(u,v)=>[2.5+u*3,h,z+v*.401],m.oak,true);
      decks.push({height:h,contains:(x,pz)=>x>=w.x+2.5&&x<=w.x+5.5&&pz>=w.z+z&&pz<=w.z+z+.401});
    }
    // Arc around the central hall instead of crossing another building.
    const a0=w.angle,step=TAU/32;
    for(let i=1;i<=8;i++){
      const a=polar(61,a0+(i-1)*step),b=polar(61,a0+i*step);

      strip(hub,...a,...b,4.8,15,15,m.oak,true);
    }
  }
  strip(hub,0,39,0,40,5,15,15,m.cedar);
  strip(hub,0,40,0,68,5,skyHeight(40),21,m.cedar,true);
  for(const side of [-1,1])strip(hub,0,68,side*10,66,2.6,21,21,m.oak,true);
  for(const [cx,z,r,h] of [[0,68,5,21],[-12,66,3.3,21],[12,66,3.3,21]]){
    decks.push({height:h,contains:(x,pz)=>Math.hypot(x-HUB.x-cx,pz-HUB.z-z)<=r});
    surface(hub,64,1,(u,v)=>[cx+r*v*Math.sin(u*TAU),h,z-r*v*Math.cos(u*TAU)],m.oak,true);
    for(let i=0;i<12;i++){
      const a=i*TAU/12,x=Math.sin(a)*r,ez=z-Math.cos(a)*r;
      beam(hub,[cx+x,h,ez],[cx+x*.82,h+2.9,z+(ez-z)*.82],.11,.11,m.brass,pole);
    }
    surface(hub,64,8,(u,v)=>[cx+r*Math.sin(u*TAU)*v,h+4.2-1.5*v*v,z-r*Math.cos(u*TAU)*v],m.glass);
    table(hub,cx+1,h,z,Math.min(.8,r/5));
  }
  if(season==='xmas'||season==='newyear'){
    for(const w of wings)for(let i=0;i<18;i++){
      const [x,z]=polar(10,i*TAU/18);object(park,sphere,m.amber,w.x+x,15.45,w.z+z,.09,.09,.09);
    }
  }
  k.flush();
}
