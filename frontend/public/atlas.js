// Local PLATEAU coordinates, metres east and south of the Tenjin origin.
const wards=['東区','博多区','中央区','南区','西区','城南区','早良区']
const cache=new Map()
async function download(path){
 const r=await fetch('./atlas/'+path)
 if(!r.ok)throw Error('atlas '+r.status)
 return r
}
async function tile(name){
 if(cache.has(name))return cache.get(name)
 const task=(async()=>{
  const stream=(await download(name+'.bin')).body.pipeThrough(new DecompressionStream('gzip'))
  const data=new DataView(await new Response(stream).arrayBuffer())
  const end=4+data.getUint32(0,true),buildings=[],roads=[]
  let k=4
  const short=()=>{k+=2;return data.getInt16(k-2,true)}
  const count=()=>{k+=2;return data.getUint16(k-2,true)}
  const [x,z]=name.split('_').map(n=>Number(n)*8000)
  while(k<end){
   const n=count(),faces=count()
   const vertices=new Int32Array(n*3)
   for(let i=0;i<n*3;i+=3){
    vertices[i]=x+short();vertices[i+1]=short();vertices[i+2]=z+short()
   }
   const indices=n<=256?new Uint8Array(data.buffer,k,faces*3):new Uint16Array(data.buffer.slice(k,k+faces*6))
   k+=indices.byteLength
   buildings.push({vertices,indices})
  }
  while(k<data.byteLength){
   const n=count(),p=[]
   for(let i=0;i<n;i++)p.push([(x+short())/10,(z+short())/10])
   roads.push(p)
  }
  return {buildings,roads}
 })()
 cache.set(name,task)
 if(cache.size>22)cache.delete(cache.keys().next().value)
 try{return await task}catch(e){cache.delete(name);throw e}
}
function inside(points,x,y){
 let hit=false
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [a,b]=points[i],[c,d]=points[j]
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit
 }
 return hit
}
export async function createAtlas(){
 const index=await (await download('index.json')).json()
 const available=new Set(index.tiles)
 const areas=index.wards.map(polys=>polys.map(points=>{
  const path=new Path2D()
  for(const p of points)path.lineTo(...p)
  path.closePath()
  return {points,path}
 }))
 function district(x,z){
  return wards[areas.findIndex(polys=>polys.some(p=>inside(p.points,x,z)))]
 }
 function keys(x,z,r){
  const names=[]
  for(let a=Math.floor((x-r+400)/800);a<=Math.floor((x+r+400)/800);a++)
   for(let b=Math.floor((z-r+400)/800);b<=Math.floor((z+r+400)/800);b++){
    const name=a+'_'+b
    if(available.has(name))names.push(name)
   }
  return names
 }
 async function load(x,z,r=410){
  const names=keys(x,z,r)
  const chunks=await Promise.all(names.map(tile))
  const buildings=[],roads=[]
  for(const part of chunks){
   for(const {vertices:v,indices} of part.buildings){
    if(Math.max(Math.abs(v[0]/10-x),Math.abs(v[2]/10-z))>r+75)continue
    const b=new Int32Array(indices.length*3)
    let k=0
    for(const i of indices){b[k++]=v[3*i];b[k++]=v[3*i+1];b[k++]=v[3*i+2]}
    buildings.push(b)
   }
   for(const road of part.roads)if(road.some(([a,b])=>Math.abs(a-x)<r+120&&Math.abs(b-z)<r+120))roads.push(road)
  }
  return {x,z,buildings,roads}
 }
 async function nearest(x,z){
  if(!district(x,z))throw Error('福岡市内の陸地を選んでください')
  const parts=await Promise.all(keys(x,z,530).map(tile))
  let best=530,point
  for(const part of parts)for(const p of part.roads){
   for(let i=0;i<p.length;i++){
    const [a,b]=p[i],[c,d]=p[(i+1)%p.length],l=Math.hypot(c-a,d-b)
    if(l<2)continue
    const t=Math.min(.96,Math.max(.04,((x-a)*(c-a)+(z-b)*(d-b))/(l*l)))
    const u=a+(c-a)*t,v=b+(d-b)*t,dist=Math.hypot(u-x,v-z)
    if(dist>=best)continue
    for(const side of [1,-1]){
     const px=u+(d-b)*side*1.2/l,pz=v-(c-a)*side*1.2/l
     if(inside(p,px,pz)){best=dist;point={x:px,z:pz,angle:Math.atan2(a-c,b-d)};break}
    }
   }
  }
  if(!point)throw Error('近くの道路が見つかりません。市街地か別の地点を選んでください')
  return point
 }
 const dialog=document.querySelector('#atlas'),view=dialog.querySelector('canvas'),ctx=view.getContext('2d')
 const msg=dialog.querySelector('output'),places=dialog.querySelector('.places')
 const roads=new Image()
 let local,travel,zoom=1,cx=-4200,cz=1400,scale=1,drag,locked=false,labels=[]
 function draw(){
  const w=view.width=Math.max(1,view.clientWidth*2),h=view.height=Math.max(1,view.clientHeight*2)
  scale=Math.min(w/33000,h/37000)*zoom
  ctx.fillStyle='#12364c';ctx.fillRect(0,0,w,h)
  ctx.save();ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.translate(-cx,-cz)
  areas.forEach((polys,i)=>{
   ctx.fillStyle=['#38706b','#805851','#966e38','#555d7d','#396254','#705771','#405c73'][i]
   ctx.strokeStyle='#badad880';ctx.lineWidth=1.4/scale
   for(const {path} of polys){ctx.fill(path);ctx.stroke(path)}
  })
  if(roads.naturalWidth){
   ctx.globalCompositeOperation='screen';ctx.globalAlpha=.65
   ctx.drawImage(roads,-35000,-33000,51200,51200)
  }
  ctx.restore()
  const xy=(x,z)=>[(x-cx)*scale+w/2,(z-cz)*scale+h/2]
  labels=[]
  index.places.forEach(([name,id,x,z],i)=>{
   const anchors=[[4950,-7900],[5100,1450],[-1510,-300],[1400,5900],[-12500,1200],[-3500,4170],[-5600,9000]]
   const [u,v]=zoom<1.7?xy(...anchors[id-1]):xy(x,z)
   if(i>6&&zoom<1.7)return
   ctx.font='bold 22px system-ui'
   const label=zoom<1.7?wards[id-1]:name
   const width=ctx.measureText(label).width+24
   if(labels.some(t=>Math.abs(t.u-u)<(width+t.width)/2+3&&Math.abs(t.v-v)<52))return
   labels.push({u,v,width,i})
   ctx.fillStyle='#ffcd81';ctx.beginPath();ctx.arc(u,v,7,0,7);ctx.fill()
   ctx.fillStyle='#091d2ee8';ctx.beginPath();ctx.roundRect(u-width/2,v+9,width,40,8);ctx.fill()
   ctx.fillStyle='#fff7df';ctx.textAlign='center';ctx.fillText(label,u,v+37)
  })
  const [a,b]=xy(local.x,local.z)
  ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.beginPath();ctx.arc(a,b,12,0,7);ctx.stroke()
 }
 async function go(x,z,label='',center=false){
  if(locked)return
  locked=true;msg.textContent='周辺の建物と道路を読み込んでいます…'
  try{
   const dest=center?null:await nearest(x,z)
   await travel(dest,label)
   dialog.close();return true
  }catch(e){msg.textContent=e.message.startsWith('近く')||e.message.startsWith('福岡')?e.message:'読み込めませんでした。もう一度選んでください'}
  finally{locked=false}
 }
 function choose(i){const [name,id,x,z]=index.places[i];return go(x,z,wards[id-1]+' ・ '+name,i===0)}
 index.places.forEach(([name,id],i)=>{
  const b=document.createElement('button');b.textContent=wards[id-1]+'　'+name
  b.onclick=()=>choose(i);places.append(b)
 })
 function adjust(f){zoom=Math.max(.46,Math.min(32,zoom*f));draw()}
 view.onwheel=e=>{e.preventDefault();adjust(e.deltaY>0?.75:1.35)}
 dialog.querySelector('#plus').onclick=()=>adjust(1.65)
 dialog.querySelector('#minus').onclick=()=>adjust(.61)
 dialog.querySelector('#whole').onclick=()=>{zoom=.47;cx=-12500;cz=-7200;draw()}
 dialog.querySelector('#near').onclick=()=>{zoom=5;cx=local.x;cz=local.z;draw()}
 dialog.querySelector('#closeMap').onclick=()=>{if(!locked)dialog.close()}
 dialog.oncancel=e=>{if(locked)e.preventDefault()}
 view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cx,cz}}
 view.onpointermove=e=>{
  if(!drag)return
  cx=drag.cx-2*(e.clientX-drag.x)/scale;cz=drag.cz-2*(e.clientY-drag.y)/scale;draw()
 }
 view.onpointercancel=()=>drag=null
 view.onpointerup=e=>{
  if(!drag)return
  const d=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);drag=null
  if(d>5)return
  const r=view.getBoundingClientRect(),u=2*(e.clientX-r.left),v=2*(e.clientY-r.top)
  const hit=labels.find(t=>Math.abs(t.u-u)<t.width/2&&v>t.v-10&&v<t.v+52)
  if(hit)choose(hit.i)
  else go(cx+(u-view.width/2)/scale,cz+(v-view.height/2)/scale)
 }
 window.addEventListener('resize',()=>{if(dialog.open)draw()})
 function attach(loc,move){
  local=loc;travel=move
  document.querySelector('#cityMap').onclick=()=>{
   if(!roads.src){roads.onload=draw;roads.src='./atlas/roads.webp'}
   msg.textContent='地図をドラッグして移動。地点を押すと近くの道路から歩けます。'
   dialog.showModal();draw()
  }
 }
 function paint(ctx,x,z){
  ctx.fillStyle="#508598";ctx.fillRect(x-512,z-512,1024,1024)
  ctx.fillStyle="#d6cebb";for(const polys of areas)for(const p of polys)ctx.fill(p.path)
 }
 return {choose,load,attach,district,dialog,paint}
}
