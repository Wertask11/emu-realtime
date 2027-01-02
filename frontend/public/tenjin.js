import * as T from './schoolpark/vendor/city-three.min.js'

// PLATEAU Fukuoka 2024. Local metres east, up, south from 130.39935, 33.58765.
export async function start(){
 const [buildings,roads]=await (await fetch('./tenjin.json')).json()
 const el=document.querySelector('#map'),pins=document.querySelectorAll('.pin')
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(49,1,.18,1300)
 const renderer=new T.WebGLRenderer({antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.35))
 scene.background=new T.Color(0xbde6fa)
 scene.fog=new T.Fog(0xc3e2ec,180,640)
 const sun=new T.DirectionalLight(0xfff3dd,1.48)
 sun.position.set(-50,100,48)
 const ambient=new T.HemisphereLight(0xf8feff,0xc5b59f,1.52)
 scene.add(sun,ambient,sun.target)
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=1;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
 sun.position.set(-21,55,-39);sun.target.position.set(-60,0,-65)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:1,far:147})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.025;sun.shadow.bias=-.00065
 const surface=document.createElement('canvas')
 surface.width=surface.height=3072
 const ctx=surface.getContext('2d')
 ctx.translate(1536,1536);ctx.scale(3,3)
 ctx.fillStyle='#ded9c8';ctx.fillRect(-512,-512,1024,1024)
 function path(points,color,width){
  ctx.beginPath()
  points.forEach(([x,z])=>ctx.lineTo(x,z))
  if(width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
  else{ctx.fillStyle=color;ctx.fill()}
 }
 roads.forEach(p=>path(p,'#788691'))
 path([[-53,-108],[15,-130],[84,-37],[-31,-7]],'#9dbf77')
 for(const route of [[[-45,-79],[44,-104]],[[-28,-10],[4,-61],[55,-79]],[[-48,-106],[4,-61],[72,-43]],[[3,-123],[4,-61],[23,-20]]])path(route,'#eee2c9',5)
 ctx.fillStyle='#e9d9b9';ctx.beginPath();ctx.arc(4,-61,21,0,Math.PI*2);ctx.fill()
 const pos=[],colors=[],uv=[]
 const palette=["#cbc6bb","#96a9ac","#dedbd2","#dac9af","#acc5d6","#8e979e"]
 buildings.forEach((b,i)=>{
  const wall=new T.Color(palette[i%palette])
  for(let k=0;k<b.length;k+=9){
   const a=b.slice(k,k+9).map(x=>x/10)
   const nx=(a[4]-a[1])*(a[8]-a[2])-(a[5]-a[2])*(a[7]-a[1])
   const ny=(a[5]-a[2])*(a[6]-a[0])-(a[3]-a[0])*(a[8]-a[2])
   const nz=(a[3]-a[0])*(a[7]-a[1])-(a[4]-a[1])*(a[6]-a[0])
   const roof=Math.abs(ny)>Math.hypot(nx,nz)*.3
   if(roof && a[1]>2)path([0,3,6].map(n=>[a[n]+a[n+1]*.35,a[n+2]-a[n+1]*.2]),'#37445444')
   pos.push(...a)
   for(let n=0;n<9;n+=3){
    colors.push(wall.r,wall.g,wall.b)
    uv.push(...(roof?[.002,.002]:[(Math.abs(nx)>Math.abs(nz)?a[n+2]:a[n])/(i%3===0?16:28),a[n+1]/30]))
   }
  }
 })
 const windowTile=document.createElement('canvas')
 windowTile.width=windowTile.height=1024
 const brush=windowTile.getContext('2d')
 brush.fillStyle='#e7e4dc';brush.fillRect(0,0,1024,1024)
 for(let j=0;j<8;j++)for(let i=0;i<8;i++){
  const x=i*128,y=j*128
  brush.fillStyle='#acaaa6';brush.fillRect(x,y,128,2);brush.fillRect(x,y,1,128)
  brush.fillStyle='#313a42';brush.fillRect(x+4,y+13,120,89)
  const g=brush.createLinearGradient(0,y,0,y+100)
  g.addColorStop(0,'#aec3cc');g.addColorStop(.8,['#48616b','#617883','#455866','#627988'][(j*i+j)%4]);g.addColorStop(1,'#465560')
  brush.fillStyle=g;brush.fillRect(x+7,y+17,114,82)
  brush.fillStyle='#ccd5d877';brush.fillRect(x+8,y+17,110,((i*31+j*17)%6)*8)
  brush.fillStyle='#39454a';for(let a=1;a<3;a++)brush.fillRect(x+4+a*39,y+15,3,85)
  brush.fillRect(x+5,y+38,118,3);brush.fillStyle='#929392';brush.fillRect(x+3,y+102,122,4)
 }
 function texture(canvas){
  const t=new T.CanvasTexture(canvas)
  t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping
  return t
 }
 const geo=new T.PlaneGeometry(),Attribute=geo.attributes.position.constructor
 geo.setIndex(null)
 for(const [name,array,size] of [['position',pos,3],['color',colors,3],['uv',uv,2]])geo.setAttribute(name,new Attribute(new Float32Array(array),size))
 geo.deleteAttribute('normal');geo.computeVertexNormals()
 const blocks=new T.Mesh(geo,new T.MeshStandardMaterial({map:texture(windowTile),vertexColors:true,side:T.DoubleSide}))
 blocks.castShadow=blocks.receiveShadow=true;scene.add(blocks)
 const ground=new T.Mesh(new T.PlaneGeometry(1024,1024),new T.MeshStandardMaterial({map:texture(surface)}))
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
 // Rings along each body segment allow the knees, hips and shoulders to move independently.
 const group=(parent,x=0,y=0,z=0)=>{
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
 }
 const materials=new Map()
 function material(color){
  if(typeof color==='object')return color
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.83}))
  return materials.get(color)
 }
 function mesh(g,m,parent,x,y,z){
  const obj=new T.Mesh(g,material(m))
  obj.castShadow=obj.receiveShadow=true
  obj.position.set(x,y,z);parent.add(obj);return obj
 }
 const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,14,10)
 function box(parent,m,x,y,z,w,h,d){
  const obj=mesh(cube,m,parent,x,y,z);obj.scale.set(w,h,d);return obj
 }
 function oval(parent,m,x,y,z,w,h,d){
  const obj=mesh(sphere,m,parent,x,y,z);obj.scale.set(w,h,d);return obj
 }
 const clothing=new Map()
 function tailor(parent,m,rings){
  const id=JSON.stringify(rings)
  if(!clothing.has(id)){
   const g=new T.PlaneGeometry(1,1,16,rings.length-1)
   const a=g.attributes.position
   rings.forEach(([y,w,d,z=0],j)=>{
    for(let i=0;i<=16;i++){
     const t=i*Math.PI/8
     a.setXYZ(j*17+i,w*Math.sin(t),y,z+d*Math.cos(t))
    }
   })
   g.computeVertexNormals()
   clothing.set(id,g)
  }
  const cloth=material(m);cloth.side=T.DoubleSide
  return mesh(clothing.get(id),cloth,parent,0,0,0)
 }

 function human(parent,coat,pants,hair,hero=false){
  const root=group(parent),hips=group(root,0,.91),top=group(hips)
  const skin=0xc38d6b,shoe=0x241f20
  const shirt=tailor(top,coat,[[.593,.08,.08],[.55,.21,.104],[.5,.224,.119],[.39,.191,.14,-.013],[.23,.166,.122],[.16,.16,.118],[.06,.212,.163],[.01,.225,.174],[-.112,.233,.186],[-.113,.05,.05]])
  oval(top,skin,0,.62,0,.071,.12,.074)
  const head=group(top,0,.728,-.02)
  oval(head,skin,0,0,0,.098,.135,.11)
  oval(head,hair,0,.04,.017,.112,.13,.126)
  oval(head,hair,0,-.012,.082,.105,.101,.075)
  if(hero){
   oval(head,hair,0,.024,.151,.056,.064,.057)
   oval(head,hair,0,-.077,.167,.046,.118,.046)
   oval(head,0x99714c,0,-.001,.158,.048,.015,.051)
   tailor(top,0x433028,[[.607,.084,.084],[.564,.148,.109],[.55,.145,.11]])
   box(top,0x654534,0,.152,.119,.27,.025,.014)
   box(top,0xc19c65,0,.153,.13,.046,.026,.006)
  }
  const limbs=[]
  for(const sign of [-1,1]){
   const leg=group(hips,sign*.096)
   tailor(leg,pants,[[.06,.091,.121],[0,.102,.121,.002],[-.145,.092,.105],[-.34,.085,.093],[-.408,.083,.095,-.006],[-.45,.074,.072]])
   const knee=group(leg,0,-.412)
   tailor(knee,pants,[[.036,.078,.086],[0,.084,.095],[-.12,.081,.093,.01],[-.27,.072,.078],[-.355,.081,.079],[-.38,.078,.085],[-.412,.081,.087]])
   oval(knee,shoe,0,-.426,-.043,.069,.064,.144)
   oval(knee,0x181718,0,-.469,-.05,.07,.026,.146)
   const arm=group(top,sign*.202,.5)
   arm.rotation.z=sign*.09
   tailor(arm,coat,[[.051,.014,.023],[.022,.057,.073],[-.05,.071,.089],[-.235,.059,.062],[-.307,.052,.062]])
   const elbow=group(arm,0,-.284)
   tailor(elbow,coat,[[.026,.055,.063],[-.025,.061,.068],[-.15,.052,.06],[-.247,.049,.054],[-.259,.052,.056]])
   oval(elbow,skin,0,-.317,0,.034,.088,.05)
   limbs.push({leg,knee,arm,elbow,sign})
  }
  function pose(t,power){
   hips.position.y=.92+power*.021*Math.cos(2*t)
   top.rotation.y=.13*Math.sin(t)*power
   top.rotation.x=-power*.065
   for(const {leg,knee,arm,elbow,sign} of limbs){
    const s=t+(sign<0?Math.PI:0)
    leg.rotation.x=(.12+.45*Math.sin(s))*power
    knee.rotation.x=-.03-power*(.12+.76*Math.max(0,Math.cos(s)))
    arm.rotation.x=-.085-.39*Math.sin(s)*power
    elbow.rotation.x=.19+power*(.23-.17*Math.sin(s))
   }
  }
  pose(0,0)
  return {root,pose,shirt}
 }
 const hero=human(scene,new T.MeshStandardMaterial({color:0x945e3c}),0x3c3e46,0x251b19,true)
 const player=hero.root,location=player.position
 const street=group(scene,-62.4,0,-65)
 street.rotation.y=.307
 const world=(x,z)=>street.localToWorld(new T.Vector3(x,0,z))
 const spots=[world(-6.1,1),new T.Vector3(4,0,-61)]
 const luminous=[]
 function lightMap(t){
  const m=new T.MeshStandardMaterial({map:t,emissiveMap:t,emissive:0xffffff,emissiveIntensity:.12})
  luminous.push(m);return m
 }
 function plaque(parent,text,bg,fg,x,y,z,w,h,rot=0,vertical=false){
  const c=document.createElement('canvas')
  c.width=vertical?160:1024;c.height=vertical?1024:192
  const b=c.getContext('2d')
  b.fillStyle=bg;b.fillRect(0,0,c.width,c.height)
  b.fillStyle=fg;b.textAlign='center';b.textBaseline='middle'
  b.font='bold 106px sans-serif'
  if(vertical)[...text].forEach((s,i)=>b.fillText(s,80,512+(i-(text.length-1)/2)*125))
  else b.fillText(text,512,98,975)
  const p=mesh(new T.PlaneGeometry(w,h),lightMap(texture(c)),parent,x,y,z)
  p.rotation.y=rot
  return p
 }
 function paving(road){
  const c=document.createElement('canvas');c.width=c.height=512
  const b=c.getContext('2d')
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
   b.fillStyle=road?'#5c5c5d':'#8a8880';b.fillRect(i*64,j*64,64,64)
   b.fillStyle=road?'#5c5c5d':['#c5c1b6','#c8c6bb','#b6b6ae','#c1bfb8'][(i*7+j*j+3*j)%4]
   b.fillRect(i*64+1,j*64+1,63,63)
  }
  const data=b.getImageData(0,0,512,512)
  for(let i=0;i<data.data.length;i+=4){
   const n=(Math.random()-.5)*(road?41:27)
   for(let j=0;j<3;j++)data.data[i+j]+=n
  }
  b.putImageData(data,0,0)
  return texture(c)
 }
 function pavement(parent,x,z,w,d,road=false){
  const tex=paving(road);tex.repeat.set(w/4,d/4);tex.anisotropy=4
  const floor=mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map:tex}),parent,x,road?.014:.032,z)
  floor.rotation.x=-Math.PI/2;floor.castShadow=false
 }
 pavement(street,0,-4,9.6,106,true)
 pavement(street,7,-4,4.4,106)
 pavement(street,-6.4,-4,3.2,106)
 pavement(scene,4,-61,32,30)
 for(const side of [-1,1]){
  box(street,0xd3cfc3,side*4.82,.06,-4,.22,.11,106)
  box(street,0xe3ded1,side*4.25,.021,-4,.11,.012,106)
  box(street,0xe0b644,side*5.65,.044,-4,.28,.012,106)
 }
 for(let z=-55;z<47;z+=6)box(street,0xf2ead4,0,.022,z,.14,.014,2.9)
 for(const z of [-41,-8,17])for(let i=-5;i<=5;i++)box(street,0xf3f1e7,i*.86,.025,z,.46,.012,3.9)
 const wood=0x705343,steel=0x3d474b
 const signs=[['珈琲と本　六花','#3c4139'],['TENJIN  STUDIO','#283349'],['花と暮らし','#b75c49'],['天神ベーカリー','#843f2b'],['NEIGHBOR','#156658'],['西通り薬局','#23668c'],['鮨  あ  さ  凪','#43342e']]
 signs.forEach(([name,col],i)=>{
  const z=(i-3)*9
  const shop=group(street,-7.45,0,z);shop.rotation.y=Math.PI/2
  box(shop,0x5f5953,0,2,-.81,9,4,1.5)
  box(shop,0x243941,0,1.56,0,8.9,3.1,.15)
  for(let j=-4;j<=4;j++){
   box(shop,wood,j,1.54,.12,.064,3.08,.11)
   box(shop,0xd2a763,j+.32,2.54,.095,.38,.057,.025)
   if(i===3||i===0){
    box(shop,wood,j,.85,.2,1,.07,.32)
    oval(shop,0xd4964b,j,.97,.21,.23,.092,.11)
   }
  }
  box(shop,0xe9dfc9,0,3.6,.05,8.98,1.03,.22)
  plaque(shop,name,col,'#fff6df',0,3.6,.18,8.85,1)
  const canopy=box(shop,col,0,2.98,.64,8.96,.14,1.3);canopy.rotation.x=.13
  if(i%2){
   box(shop,0xf8ecdc,4.08,7.62,1.08,.17,6.7,1.34)
   plaque(shop,name.slice(0,7),'#fff4e3',col,3.978,7.62,1.08,1.28,6.65,-Math.PI/2,true)
  }
 })
 const treeTex=await new T.TextureLoader().loadAsync('./tenjin-tree.webp')
 treeTex.colorSpace=T.SRGBColorSpace
 const leaf=new T.MeshStandardMaterial({map:treeTex,alphaTest:.52,side:T.DoubleSide,roughness:1})
 const treePlane=new T.PlaneGeometry(1,1)
 function tree(parent,x,z,size){
  const obj=group(parent,x,0,z)
  for(let i=0;i<3;i++){
   const b=mesh(treePlane,leaf,obj,0,size/2,0)
   b.scale.set(size*.95,size,1);b.rotation.y=i*Math.PI/3
  }
 }
 for(let i=0;i<10;i++){
  const z=-44+i*9
  tree(street,9.4,z,7+i%3)
  if(i%2===0)tree(street,-5.23,z,6.4)
  if(i%2===1){
   box(street,steel,4.99,3.25,z,.105,6.5,.105)
   box(street,steel,4.28,6.5,z,1.55,.11,.13)
   box(street,0xfff3ba,3.53,6.42,z,.75,.13,.33)
   box(street,steel,5,2.48,z,1.48,1.06,.08)
   plaque(street,'天神二丁目','#1c4665','white',5,2.72,z+.05,1.43,.49)
   plaque(street,'警固公園 →','#186854','white',5,2.23,z+.05,1.43,.44)
  }
 }
 for(const [x,z,dx,dz] of [[-30,-102,6,-2],[14,-115,5,7],[60,-45,-7,2],[-31,-45,2,-6]]){
  for(let i=0;i<10;i++)tree(scene,x+i*dx,z+i*dz,6+i%4)
 }
 for(let i=0;i<7;i++){
  const z=i*11-39
  for(let k=0;k<4;k++)box(street,wood,8.01+k*.13,.48,z,.112,.065,2.4)
  for(const k of [-1,1])box(street,steel,8.22,.24,z+k,.48,.45,.07)
 }
 const pavilion=group(scene,4,0,-62)
 box(pavilion,0xe3e0cb,0,1,-1.4,6,2,.24)
 box(pavilion,0x19594e,0,2.52,0,6.4,.18,3.6)
 for(const x of [-2.9,2.9])box(pavilion,steel,x,1.3,1.7,.09,2.6,.09)
 plaque(pavilion,'警固公園　イベント受付','#12665b','#ffffff',0,2.26,1.82,6,.57)
 box(pavilion,wood,0,.54,1,5,1.08,.66)
 const cars=[]
 for(let j=0;j<6;j++){
  const g=group(street,j%2?2.1:-2.1,0,0)
  const c=[0xece7df,0xb08c36,0x293647,0xf3f2ed,0x828990,0x793732][j]
  const van=j%3===0
  box(g,c,0,.61,0,1.82,.74,4.25)
  box(g,0x253843,0,1.21,van?-.31:-.08,1.69,van?.83:.57,van?3.35:2.51)
  box(g,c,0,van?1.68:1.53,van?-.31:-.08,1.74,.12,van?3.4:2.55)
  for(const a of [-1,1]){
   box(g,c,a*.85,1.21,-.21,.066,.62,.1)
   box(g,0xfff4d3,a*.6,.72,2.13,.49,.18,.05)
   box(g,0xbd342c,a*.61,.69,-2.14,.46,.23,.048)
   for(const k of [-1,1]){
    mesh(new T.CylinderGeometry(.35,.35,.21,16),0x1b1d22,g,a*.86,.36,k*1.39).rotation.z=Math.PI/2
    mesh(new T.CylinderGeometry(.212,.212,.22,12),0x969999,g,a*.88,.36,k*1.39).rotation.z=Math.PI/2
   }
  }
  g.rotation.y=j%2?Math.PI:0
  cars.push(g)
 }
 const people=[]
 for(let i=0;i<11;i++){
  const h=human(street,[0x394456,0xe1d2b7,0x453539,0x637268,0x9a7f69][i%5],i%2?0x22304a:0x4d4844,0x251f1b)
  h.root.scale.setScalar(.91+(i%5)*.03)
  people.push(h)
 }
 const gl=renderer.getContext()
 const dbg=gl.getExtension('WEBGL_debug_renderer_info')
 const lite=!!(dbg&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)))
 if(lite)renderer.setPixelRatio(.85)
 // Only stationary objects contribute to the cached directional shadow.
 const smudge=document.createElement('canvas');smudge.width=smudge.height=64
 const ink=smudge.getContext('2d'),fade=ink.createRadialGradient(32,32,1,32,32,32)
 fade.addColorStop(0,'#11131ba0');fade.addColorStop(1,'#15162700');ink.fillStyle=fade;ink.fillRect(0,0,64,64)
 const shadowMat=new T.MeshBasicMaterial({map:texture(smudge),transparent:true,depthWrite:false})
 for(const obj of [player,...people.map(p=>p.root),...cars]){
  obj.traverse(o=>o.castShadow=false)
  const car=cars.includes(obj)
  const blob=new T.Mesh(new T.PlaneGeometry(car?2.8:.99,car?5.6:1.44),shadowMat)
  blob.rotation.x=-Math.PI/2;blob.position.set(0,.061,0);obj.add(blob)
 }
 const lamps=[]
 for(let i=0;i<5;i++){
  const lamp=new T.PointLight(0xffbf77,0,19,1.5)
  lamp.position.set(i%2?4:-5,4,i*12-26)
  street.add(lamp);lamps.push(lamp)
 }
 for(const z of [-36,-8,20]){
  box(street,steel,4.95,4.6,z,.137,9.2,.137)
  box(street,steel,4.95,8.9,z,1.72,.075,.085)
  for(const x of [4.25,4.9,5.62])box(street,0x343334,x,8.99,z,.026,.03,28)
  box(street,steel,3.15,4.9,z,3.76,.115,.12)
  box(street,0x24282c,1.69,4.61,z,1.16,.43,.28)
  for(let i=0;i<3;i++){
   const lens=new T.MeshBasicMaterial({color:i===0?0x44ffc1:0x493335})
   oval(street,lens,1.33+i*.36,4.62,z+.15,.127,.127,.035)
  }
 }
 for(const g of cars){
  box(g,0xeeeecc,0,.49,2.145,.41,.21,.02)
  box(g,0xddddcd,0,.48,-2.145,.41,.21,.02)
  for(const i of [-1,1]){
   box(g,0x292829,i*.948,1.05,.75,.206,.115,.18)
   box(g,new T.MeshBasicMaterial({color:0xffedd1}),i*.6,.72,2.16,.45,.135,.025)
   box(g,new T.MeshBasicMaterial({color:0xfa3629}),i*.6,.69,-2.17,.41,.14,.025)
  }
 }
 // Public space beside the park
 pavement(street,13,-6,8,87)
 for(let i=0;i<6;i++){
  const z=i*12-37
  box(street,0x99968b,15,.36,z,2.2,.71,9.4)
  for(let j=0;j<9;j++)oval(street,j%2?0x547337:0x496338,15,.89,z-4+j,.99,.54,.79)
  tree(street,15,z,9)
 }
 for(let i=0;i<6;i++){
  const shop=group(street,-7.2,0,9*i-23)
  shop.rotation.y=Math.PI/2
  for(let j=-2;j<=2;j++){
   box(shop,0x727774,j*1.48,1.78,0,1.41,1.88,.015)
   box(shop,0x3b4d51,j*1.48,1.52,.016,1.33,1.23,.018)
   box(shop,0x927555,j*1.48,1.3,.036,1.34,.044,.042)
   for(let k=-2;k<=2;k++)box(shop,[0xc7915e,0xc7a579,0xced5c5][i%3],j*1.48+k*.21,1.43,.04,.13,.22,.07)
   box(shop,0xffda97,j*1.48,2.55,.024,1.28,.062,.036)
  }
 }
 // Batch repeated stationary scenery. Keep rigged and moving meshes separate.
 const batches=new Map(),moving=new Set([player,...people.map(h=>h.root),...cars])
 function collect(obj){
  if(moving.has(obj))return
  if(obj.isMesh && obj.castShadow && [cube,sphere,treePlane].includes(obj.geometry)){
   const id=obj.material.uuid+obj.geometry.uuid
   if(!batches.has(id))batches.set(id,[])
   batches.get(id).push(obj)
  }
  obj.children.forEach(collect)
 }
 scene.updateMatrixWorld(true);collect(scene)
 for(const parts of batches.values()){
  if(parts.length<3)continue
  const first=parts[0],batch=new T.InstancedMesh(first.geometry,first.material,parts.length)
  batch.castShadow=batch.receiveShadow=true
  parts.forEach((part,i)=>{batch.setMatrixAt(i,part.matrixWorld);part.removeFromParent()})
  scene.add(batch)
 }
 const walk=document.querySelector('#walk'),tip=document.querySelector('#tip'),reset=document.querySelector('#reset')
 const canvas=renderer.domElement,keys=new Set(),ray=new T.Raycaster()
 const minimap=document.querySelector('#mini'),pen=minimap.getContext('2d')
 let walking=true,angle=.701,pitch=-.083,night=false,last=0,time=0,dist=218,drag,pace=0,jump=0,paused=false
 const sky=new T.Mesh(new T.SphereGeometry(880,36,20),new T.MeshBasicMaterial({side:T.DoubleSide,fog:false}))
 scene.add(sky)
 const skyMap=document.createElement('canvas');skyMap.width=8;skyMap.height=512
 const skyPen=skyMap.getContext('2d')
 sky.material.map=texture(skyMap)
 function lighting(){
  const grad=skyPen.createLinearGradient(0,0,0,512)
  grad.addColorStop(0,night?'#071123':'#2e689a')
  grad.addColorStop(.39,night?'#172d48':'#8ac0e6')
  grad.addColorStop(.51,night?'#4e5266':'#fdf4da')
  skyPen.fillStyle=grad;skyPen.fillRect(0,0,8,512);sky.material.map.needsUpdate=true
  sun.intensity=night?.22:2.12
  lamps.forEach(l=>l.intensity=night?39:0)
  ambient.intensity=night?.5:1.47
  ambient.color.set(night?0x98b6fa:0xe5efff)
  scene.fog.color.set(night?0x243148:0xe0e7e8)
  scene.fog.near=night?20:80;scene.fog.far=night?250:470
  luminous.forEach(m=>m.emissiveIntensity=night?1.9:.14)
  blocks.material.emissiveMap=blocks.material.map
  blocks.material.emissive.set(night?0xffda9c:0)
  blocks.material.emissiveIntensity=night?.28:0
  blocks.material.needsUpdate=true
  ground.material.color.set(night?0x474e68:0xeeeeee)
  document.querySelector('#night').textContent=night?'☀ 昼にする':'☾ 夜にする'
 }
 document.querySelector('#night').onclick=()=>{night=!night;lighting();render()}
 function map(){
  pen.save();pen.fillStyle='#1e303c';pen.fillRect(0,0,240,240)
  pen.translate(120,120);pen.rotate(angle);pen.translate(-location.x*2,-location.z*2)
  pen.globalAlpha=.75;pen.drawImage(surface,-1024,-1024,2048,2048)
  pen.fillStyle='#162d38'
  for(const b of footprint)pen.fill(b)
  pen.globalAlpha=1;pen.fillStyle='#ffbd65'
  for(const p of spots){pen.beginPath();pen.arc(p.x*2,p.z*2,6,0,7);pen.fill()}
  pen.restore()
  pen.fillStyle='white';pen.beginPath();pen.moveTo(120,103);pen.lineTo(131,133);pen.lineTo(120,127);pen.lineTo(109,133);pen.fill()
 }
 const footprint=[]
 buildings.forEach(b=>{
  const p=new Path2D()
  for(let i=0;i<b.length;i+=9){
   if(b[i+1]<10)continue
   p.moveTo(b[i]/5,b[i+2]/5);p.lineTo(b[i+3]/5,b[i+5]/5);p.lineTo(b[i+6]/5,b[i+8]/5);p.closePath()
  }
  footprint.push(p)
 })
 let lastMap=''
 function render(){
  const r=walking?3.69:dist*.59
  const view=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
  const focus=walking?location.clone().setY(1.17):new T.Vector3(-27,0,-62)
  let reach=r
  if(walking){
   ray.set(focus,view);ray.far=r+.15
   const hit=ray.intersectObject(blocks,false)[0]
   if(hit)reach=Math.max(.38,hit.distance-.22)
  }
  player.visible=reach>.86
  camera.position.copy(focus).addScaledVector(view,reach)
  camera.position.y=walking?1.17+pitch*reach:dist*.8
  camera.lookAt(focus);sky.position.copy(camera.position)
  renderer.render(scene,camera)
  const key=[location.x,location.z,angle].join(',')
  if(walking&&key!==lastMap){map();lastMap=key}
  spots.forEach((spot,i)=>{
   const p=spot.clone().setY(walking?3.9:6).project(camera)
   const pin=pins[i],d=location.distanceTo(spot)
   pin.hidden=p.z>1||p.z<0||Math.abs(p.x)>.94||Math.abs(p.y)>.95||(walking&&d>39)
   pin.style.left=Math.max(14,Math.min(86,50+p.x*50))+'%'
   pin.style.top=Math.max(21,50-p.y*50)+'%'
  })
 }
 function mode(on){
  walking=on;walk.textContent=on?'エリアマップ':'散策に戻る'
  tip.textContent=on?'WASD 移動　・　ドラッグ 視点　・　Shift 走る　・　Space ジャンプ':'目印を選んで仕事体験へ　・　ドラッグで回転'
  player.scale.setScalar(on?1:3)
  document.body.classList.toggle('aerial',!on)
  render()
 }
 function restart(){
  location.copy(world(6.87,11.9));angle=.701;pitch=-.083
  player.rotation.y=angle;mode(true)
 }
 function resize(){
  const w=el.clientWidth,h=el.clientHeight
  if(canvas.style.width===w+"px"&&canvas.style.height===h+"px")return
  renderer.setSize(w,h);camera.aspect=w/h;camera.fov=w<h?63:52;camera.updateProjectionMatrix();render()
 }
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY}}
 canvas.onpointermove=e=>{if(drag){
  angle-=(e.clientX-drag.x)*.006
  pitch=Math.max(-.27,Math.min(.67,pitch+(e.clientY-drag.y)*.004))
  drag.x=e.clientX;drag.y=e.clientY
  if(!walking||paused)render()
 }}
 canvas.onlostpointercapture=()=>drag=null
 canvas.onwheel=e=>{if(!walking){e.preventDefault();dist=Math.max(60,Math.min(340,dist+e.deltaY*.15));render()}}
 const stick=document.querySelector('#stick'),knob=stick.firstElementChild
 let sx=0,sy=0
 function joystick(e){
  const b=stick.getBoundingClientRect()
  sx=(e.clientX-b.left-b.width/2)/34;sy=(e.clientY-b.top-b.height/2)/34
  const l=Math.max(1,Math.hypot(sx,sy));sx/=l;sy/=l
  knob.style.transform='translate('+sx*28+'px,'+sy*28+'px)'
 }
 stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);joystick(e)}
 stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))joystick(e)}
 stick.onlostpointercapture=()=>{sx=sy=0;knob.style.transform=''}
 function leap(){if(!jump&&walking)jump=.001}
 document.querySelector('#jump').onclick=leap
 window.addEventListener('keydown',e=>{
  if(!walking||document.body.classList.contains('jobs'))return
  if(['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','KeyW','KeyA','KeyS','KeyD','ShiftLeft','Space'].includes(e.code)){
   if(e.code==='Space'){if(e.target.tagName==='BUTTON')return;leap()}
   keys.add(e.code);e.preventDefault()
  }
 })
 window.addEventListener('keyup',e=>keys.delete(e.code))
 window.addEventListener('blur',()=>{keys.clear();drag=null})
 function frame(now){
  requestAnimationFrame(frame)
  if(now-last<(lite?84:31))return
  const dt=Math.min(.1,(now-last)/1000);last=now
  if(!walking||paused||document.hidden||document.body.classList.contains("jobs"))return
  time+=dt
  const has=(...names)=>Number(names.some(k=>keys.has(k)))
  const f=has('KeyW','ArrowUp')-has('KeyS','ArrowDown')-sy
  const side=has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')+sx
  const speed=has('ShiftLeft')?4.8:2.15
  if((f||side)&&!document.body.classList.contains('jobs')){
   const theta=angle-Math.atan2(side,f)
   const dir=new T.Vector3(-Math.sin(theta),0,-Math.cos(theta))
   const step=Math.min(1,Math.hypot(f,side))*speed*dt
   const next=location.clone().addScaledVector(dir,step)
   ray.set(location.clone().setY(1),dir);ray.far=.38+step
   if(Math.abs(next.x)<260&&Math.abs(next.z)<260&&!ray.intersectObject(blocks,false).length){
    location.copy(next);pace+=step*4.7
   }
   player.rotation.y=theta
  }
  if(jump){jump+=dt;if(jump>.72)jump=0}
  player.position.y=.04+Math.sin(Math.PI*jump/.72)*.83
  hero.pose(pace,f||side?1:0)
  people.forEach(({root,pose},i)=>{
   const d=i%2?1:-1
   root.position.set(i<8?(i%3===0?-5.65:6.15+(i%3)*.6):11+i,0,d*((time*1.24+i*11.3)%82-41))
   const pedestrian=root.getWorldPosition(new T.Vector3())
   root.visible=pedestrian.distanceTo(camera.position)>3.6&&pedestrian.distanceTo(location)>1.1
   root.rotation.y=d===1?Math.PI:0;pose(time*6+i,.78)
  })
  cars.forEach((g,i)=>g.position.z=(i%2?-1:1)*((time*6.1+16*i+3)%98-49))
  render()
 }
 el.append(canvas);lighting();location.copy(world(6.87,11.9));resize();restart()
 new ResizeObserver(resize).observe(el)
 walk.hidden=reset.hidden=false
 walk.onclick=()=>{if(walking){angle=0;dist=215}mode(!walking)};reset.onclick=restart
 document.querySelector('#pause').onclick=e=>{paused=!paused;e.currentTarget.textContent=paused?'再開':'一時停止'}
 window.town={visit(i){location.copy(spots[i]).add(new T.Vector3(i?0:2,0,5));angle=i?0:.61;pitch=.06;player.rotation.y=angle;mode(true)},wear(color){hero.shirt.material.color.set(color);render()}}
 requestAnimationFrame(frame)
}
