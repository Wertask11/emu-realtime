import * as T from '../vendor/city-three.min.js';
import {HUB} from './layout.js';

// All coordinates are local to Nexus. Physical lecterns are selectable and the
// same action is available by proximity for touch and keyboard navigation.
export const stations=[
  ['welcome','総合案内',-9,0,-16],['region','地域のスポット',10,0,-15],
  ['stage','大階段',0,0,-17],['books','生きた書架',30,5,2],
  ['work','共創デスク',-30,10,2],['society','展望ラウンジ',0,15,-32],
  ['stars','知識の星座',0,21,67],['tree','知恵の樹',-4,0,4]
];
export function placeStations(k){
  for(const [id,,x,y,z] of stations){
    if(id==='stage'||id==='tree')continue;
    k.object(k.hub,k.pole,k.m.brass,x,y+.56,z,.24,1.12,.24);
    const book=new T.Mesh(new T.BoxGeometry(1.08,.17,.70),k.m.oak);
    book.rotation.x=.23;book.position.set(x,y+1.16,z);book.userData.productId='district:'+id;k.hub.add(book);
    for(const sign of [-1,1])k.object(k.hub,k.cube,k.m.ivory,x+sign*.25,y+1.28,z,.47,.035,.56);
  }
  k.flush();
}
export function nearbyStation(x,y,z){
  const match=stations.find(([id,,lx,h,lz])=>id==='stage'?
    Math.abs(x-HUB.x)<5&&z-HUB.z>=-18&&z-HUB.z<2&&Math.abs(y-Math.floor((z-HUB.z+18)/.62)*.15)<.3:
    Math.abs(y-h)<1.1&&Math.hypot(x-HUB.x-lx,z-HUB.z-lz)<4.6);
  return match?.[0];
}
export async function publishedBooks(signal){
  const response=await fetch('/api/knowledge-lab/search?mode=lexical&sort=new&limit=12',{credentials:'omit',signal});
  if(!response.ok)throw Error('LAB_UNAVAILABLE');
  const data=await response.json();
  if(!Array.isArray(data.items))throw Error('LAB_UNAVAILABLE');
  return data.items.filter(p=>typeof p.id==='string'&&typeof p.title==='string'&&(!p.visibility||p.visibility==='public'))
    .slice(0,12).map(p=>({id:p.id,title:p.title,fields:Array.isArray(p.facets?.field)?p.facets.field:[]}));
}
