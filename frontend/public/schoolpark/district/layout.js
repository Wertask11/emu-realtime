// Local geometry uses metres. Angles start at the north entrance, increasing clockwise.
export const HUB={x:18,z:113}, PAVILION={x:-78,z:106};
export const TAU=2*Math.PI, RAMP_IN=22, RAMP_OUT=26.5;
export const polar=(r,a)=>[r*Math.sin(a),-r*Math.cos(a)];
export const wings=['LEARN','WORK','PLAY','CONNECT'].map((name,i)=>{
  const angle=(-.25+i*.5)*Math.PI;
  const [x,z]=polar(61,angle);
  return {name,angle,x:HUB.x+x,z:HUB.z+z};
});
export function rampHeight(angle){
  // Flat landings align with floor plates at 0°, 120°, 240° and 360°.
  const phase=Math.min(3,Math.max(0,angle/TAU*3)), level=Math.floor(phase);
  return 5*(level+Math.max(0,Math.min(1,(phase-level-.055)/.89)));
}
export const deckRadius=61, podStart=40, podEnd=68;
export const skyHeight=z=>15+Math.max(0,Math.min(1,(z-podStart)/(podEnd-podStart)))*6;
export function floorCandidates(x,z){
  const dx=x-HUB.x,dz=z-HUB.z,r=Math.hypot(dx,dz);
  const floors=[0];
  if(r>=RAMP_IN && r<=RAMP_OUT+.03){
    const a=(Math.atan2(dx,-dz)+TAU)%TAU;
    floors.push(rampHeight(a));
    if(a<.035||a>TAU-.035)floors.push(0,15);
  }
  if(r>=RAMP_OUT-.03 && r<=40) floors.push(5,10,15);
  if(Math.abs(dx)<=5 && dz>=-18 && dz<=2) floors.push(Math.floor((dz+18)/.62)*.15);
  if(Math.abs(dx)<=5 && dz>2 && dz<=4) floors.push(4.8);
  if(Math.abs(dx)<=2.5 && dz>=39 && dz<=podEnd) floors.push(skyHeight(dz));
  if(Math.hypot(dx,dz-podEnd)<=5) floors.push(21);
  return floors;
}
export function inDistrict(x,z){
  return (z>=21&&z<=36&&x>=5&&x<=13)||(z>=35&&z<=194&&x>=-107&&x<=98);
}
export function nearestFloor(x,z,previous,extra=[]){
  let best=null,distance=.32;
  for(const h of [...floorCandidates(x,z),...extra]){
    if(h===0)continue;
    const d=Math.abs(h-previous);
    if(d<distance){best=h;distance=d;}
  }
  return best??(Math.abs(previous)<.32?0:null);
}
export const destinations={
  avenue:['並木道',18,0,48,18,111,10],
  pavilion:['木の葉の館',-78,0,75,-78,106,7],
  hall:['Nexus 中央広場',5,0,101,20,115,7],
  ramp:['環状スロープ',18,0,88.8,35,90,3],
  discovery:['2F 探究回廊',45,5,116,16,112,7],
  creation:['3F 共創回廊',-10,10,115,19,113,9],
  horizon:['4F 展望ラウンジ',18,15,82,16,113,13],
  garden:['屋上庭園',wings[0].x,15,wings[0].z,wings[1].x,wings[1].z,17],
  sky:['浮遊読書室',18,21,181,18,113,15]
};
