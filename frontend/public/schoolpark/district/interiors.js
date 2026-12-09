import {TAU,polar} from './layout.js';

// Timber fins, books, seats and tree crowns are actual solids in the shared scene.
export function furnish(k){
  const {object,beam,ring,wall,cube,pole,sphere,m,hub,pavilion,surface}=k;
  function tree(g,x,y,z,size,seed=1){
    const trunk=(a,b,w)=>beam(g,a,b,w,w,m.bark,pole);
    const h=size;
    trunk([x,y,z],[x+.12*h,y+.52*h,z],h*.105);
    for(let i=0;i<9;i++){
      const a=i*2.4+seed,r=(.2+.18*Math.sin(i*13+seed)**2)*h;
      const tip=[x+Math.sin(a)*r,y+h*(.68+.19*Math.cos(i*1.7)),z+Math.cos(a)*r];
      const fork=[x+.1*h+Math.sin(a)*r*.28,y+h*(.44+i*.016),z+Math.cos(a)*r*.28];
      trunk([x+.08*h,y+h*.35,z],fork,h*.052);
      trunk(fork,tip,h*.03);
      for(let j=0;j<3;j++){
        const dir=a+j*2.1,spread=h*.14;
        const end=[tip[0]+Math.sin(dir)*spread,tip[1]+h*.1,tip[2]+Math.cos(dir)*spread];
        trunk(tip,end,h*.014);
        object(g,sphere,j===1?m.leaf:m.green,...end,h*.165,h*.081,h*.14,dir);
        if(j===1)object(g,sphere,m.leaf,end[0]+h*.07,end[1]+h*.065,end[2],h*.11,h*.06,h*.12,dir);
      }
    }
    wall(g,[x,z],[x,z],h*.1,y,y+h*.45);
  }
  function table(g,x,y,z,r=1){
    object(g,pole,m.oak,x,y+.78,z,r*2,.095,r*2);
    object(g,pole,m.brass,x,y+.37,z,.16,.74,.16);
    for(let j=0;j<3;j++){
      const a=j*TAU/3,ex=x+Math.sin(a)*(r+.43),ez=z+Math.cos(a)*(r+.43);
      object(g,pole,m.terra,ex,y+.44,ez,.6,.12,.6);
      object(g,pole,m.brass,ex,y+.21,ez,.13,.42,.13);
    }
    wall(g,[x,z],[x,z],r*2,y,y+.86);
  }
  function bookcase(g,x,y,z,bay,angle,height=2.65){
    const along=d=>[x+d*Math.cos(angle),z-d*Math.sin(angle)];
    for(let j=0;j<=4;j++)object(g,cube,m.oak,x,y+.17+j*(height-.22)/4,z,bay,.095,.57,angle);
    for(const sign of [-1,1]){
      const [ex,ez]=along(sign*bay/2);object(g,cube,m.cedar,ex,y+height/2,ez,.12,height,.64,angle);
    }
    const colors=[m.terra,m.green,m.shade,m.ivory,m.blueBook];
    for(let row=0;row<4;row++)for(let b=0;b<14;b++){
      const [ex,ez]=along((b-6.7)*bay/16),h=.32+.18*(.5+.5*Math.sin(b*7.9+row*4+x));
      object(g,cube,colors[(b+row*2)%colors.length],ex,y+.225+row*(height-.22)/4+h/2,ez,bay/18,h,.34,angle);
    }
    wall(g,along(-bay/2),along(bay/2),.58,y,y+height);
  }
  tree(hub,-4,0,6,13);tree(pavilion,2,0,1,8.6);
  for(const [g,r] of [[hub,3.2],[pavilion,2.25]]){
    const x=g===hub?-4:2,z=g===hub?6:1;
    object(g,pole,m.stone,x,.19,z,2*r,.38,2*r);
    object(g,pole,m.green,x,.4,z,r*1.8,.08,r*1.8);
  }
  for(let i=0;i<32;i++){
    const a=(i+.5)*TAU/32,at=(r,h)=>{const [x,z]=polar(r,a);return [x,h,z];};
    // Three radii follow the curved soffit, like bent laminated rafters.
    for(let j=0;j<5;j++){
      const r=2+j*4.4,r2=r+4.4;
      beam(hub,at(r,32-9*(r/24)**2-.26),at(r2,32-9*(r2/24)**2-.26),.19,.36,m.cedar);
    }
    const front=i%8===0||i%8===7;
    if(!front){
      const inner=at(39.6,0),outer=at(41.8,18.2);
      const sway=1.9*Math.sin(a);
      beam(hub,inner,[outer[0]+sway,outer[1],outer[2]],.55,1.08,m.terra);
      for(let level=0;level<4;level++){
        const [x,z]=polar(37.5,a);
        bookcase(hub,x,level*5,z,5.45,-a);
      }
    }
    if(i%4===1){
      const [x,z]=polar(31.6,a);
      for(let level=0;level<4;level++)table(hub,x,5*level,z,.8);
    }
    if(i%2===0){
      for(let level=1;level<=3;level++){
        const h=level*5,[x,z]=polar(26.75,a);
        // Openings in the balustrade face each landing.
        if(Math.abs(Math.sin(1.5*a))<.19)continue;
        const [ex,ez]=polar(26.75,a+TAU/16);
        beam(hub,[x,h+1.05,z],[ex,h+1.05,ez],.08,.08,m.brass,pole);
        beam(hub,[x,h,z],[x,h+1.05,z],.065,.065,m.brass,pole);
      }
    }
  }
  // The outer band shades the glass; warm reveals trace each sill at night.
  for(const y of [4.75,9.75,14.75,19.15]){
    ring(hub,38.5,41.4,y,m.cedar);
    surface(hub,96,1,(u,v)=>{const [x,z]=polar(41.35,u*TAU);return [x,y-v*.14,z];},m.amber);
  }
  surface(hub,96,4,(u,v)=>{const [x,z]=polar(23.9+16*v,u*TAU);return [x,23-3.65*v,z];},m.oak);
  for(let i=0;i<24;i++){
    const a=(i+.5)*TAU/24;
    for(let j=0;j<3;j++){
      const dir=a+(j-1)*.029, foot=[Math.sin(a)*17.8,0,-Math.cos(a)*13.9];
      const mid=[Math.sin(dir)*19.1,6.4,-Math.cos(dir)*14.8];
      const tip=[Math.sin(dir)*22,12.8,-Math.cos(dir)*17];
      beam(pavilion,foot,mid,.19,.4,m.cedar);beam(pavilion,mid,tip,.22,.5,m.oak);
      beam(pavilion,tip,[Math.sin(dir)*7,14.8,-Math.cos(dir)*6],.16,.28,m.cedar);
    }
    if(i%3===1){
      const x=Math.sin(a)*15,z=-Math.cos(a)*10.8;
      bookcase(pavilion,x,0,z,3.05,-a);
      table(pavilion,x*.72,0,z*.72,.78);
    }
  }
  for(let j=0;j<5;j++){
    const y=2+j*2.05;
    surface(pavilion,72,1,(u,v)=>[19*Math.sin(TAU*u),y+.08*v,-14.5*Math.cos(TAU*u)],m.brass);
  }
  for(let j=0;j<33;j++){
    const z=-18+j*.62;
    object(hub,cube,m.amber,0,j*.15-.035,z+.025,9.95,.045,.065);
  }
  k.flush();
  return {tree,bookcase,table};
}
