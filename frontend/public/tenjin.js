import {createAtlas} from './atlas.js'
import * as T from './schoolpark/vendor/city-three.min.js'

// PLATEAU Fukuoka 2024. Local metres east, up, south from 130.39935, 33.58765.
export async function start(){
 const city=await createAtlas()
 const initial=await city.load(0,0,325)
 const el=document.querySelector('#map'),pins=document.querySelectorAll('.pin')
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(49,1,.18,1300)
 const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.25))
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
 sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.025;sun.shadow.bias=-.00065
 const footprint=[]
 const surface=document.createElement('canvas')
 surface.width=surface.height=2048
 const ctx=surface.getContext('2d')
 function compile({x,z,buildings,roads}){
 footprint.length=0
 ctx.setTransform(2,0,0,2,1024-2*x,1024-2*z)
 ctx.fillStyle='#ded9c8';ctx.fillRect(x-512,z-512,1024,1024)
 function path(points,color,width){
  ctx.beginPath()
  points.forEach(([x,z])=>ctx.lineTo(x,z))
  if(width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
  else{ctx.fillStyle=color;ctx.fill()}
 }
 city.paint(ctx,x,z)
 for(const road of roads){
  path(road,'#60656a')
  if(road.length>3)path([...road,road[0]],'#adaeac',.42)
 }
 path([[-53,-108],[15,-130],[84,-37],[-31,-7]],'#9dbf77')
 for(const route of [[[-45,-79],[44,-104]],[[-28,-10],[4,-61],[55,-79]],[[-48,-106],[4,-61],[72,-43]],[[3,-123],[4,-61],[23,-20]]])path(route,'#eee2c9',5)
 ctx.fillStyle='#e9d9b9';ctx.beginPath();ctx.arc(4,-61,21,0,Math.PI*2);ctx.fill()
 const tiles=new Map()
 const palette=["#cbc6bb","#96a9ac","#dedbd2","#dac9af","#acc5d6","#8e979e"]
 buildings.forEach((b,i)=>{
  const id=Math.floor(b[0]/520)+':'+Math.floor(b[2]/520)
  if(!tiles.has(id))tiles.set(id,{pos:[],colors:[],uv:[],bounds:[Infinity,Infinity,-Infinity,-Infinity]})
  const {pos,colors,uv,bounds}=tiles.get(id)
  const seed=Math.abs(b[0]+b[2])
  const wall=new T.Color(palette[seed%palette.length])
  const shadow=new Path2D()
  for(let k=0;k<b.length;k+=9){
   const a=[];for(let m=k;m<k+9;m++)a.push(b[m]/10)
   const nx=(a[4]-a[1])*(a[8]-a[2])-(a[5]-a[2])*(a[7]-a[1])
   const ny=(a[5]-a[2])*(a[6]-a[0])-(a[3]-a[0])*(a[8]-a[2])
   const nz=(a[3]-a[0])*(a[7]-a[1])-(a[4]-a[1])*(a[6]-a[0])
   const roof=Math.abs(ny)>Math.hypot(nx,nz)*.3
   if(roof && a[1]>2)path([0,3,6].map(n=>[a[n]+a[n+1]*.35,a[n+2]-a[n+1]*.2]),'#37445444')
   if(roof&&a[1]>1){
    shadow.moveTo(a[0]*2,a[2]*2);shadow.lineTo(a[3]*2,a[5]*2);shadow.lineTo(a[6]*2,a[8]*2);shadow.closePath()
   }
   pos.push(...a)
   for(let n=0;n<9;n+=3){
    bounds[0]=Math.min(bounds[0],a[n]-6);bounds[1]=Math.min(bounds[1],a[n+2]-6)
    bounds[2]=Math.max(bounds[2],a[n]+6);bounds[3]=Math.max(bounds[3],a[n+2]+6)
    const shade=.71+.29*Math.min(1,a[n+1]/10)
    colors.push(wall.r*shade,wall.g*shade,wall.b*shade)
    uv.push(...(roof?[.002,.002]:[(Math.abs(nx)>Math.abs(nz)?a[n+2]:a[n])/([16,24,29,38][seed%4]),a[n+1]/(26+seed%8)]))
   }
  }
  footprint.push(shadow)
 })
 for(const cell of tiles.values()){
 const {pos,colors,uv}=cell
 const geo=new T.PlaneGeometry(),Attribute=geo.attributes.position.constructor
 geo.setIndex(null)
 for(const [name,array,size] of [['position',pos,3],['color',colors,3],['uv',uv,2]])geo.setAttribute(name,new Attribute(new Float32Array(array),size))
 geo.deleteAttribute('normal');geo.computeVertexNormals()
 geo.computeBoundingSphere()
 cell.geometry=geo
 }
 return tiles
 }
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
 const geo=compile(initial)
 const blocks=new T.Group()
 const facade=new T.MeshStandardMaterial({map:texture(windowTile),vertexColors:true,side:T.DoubleSide})
 const collisionCells=new Map()
 function installBlocks(tiles){
  for(const child of blocks.children)child.geometry.dispose()
  collisionCells.clear()
  blocks.clear()
  for(const [id,{geometry,bounds}] of tiles){
   const m=new T.Mesh(geometry,facade)
   m.castShadow=m.receiveShadow=true
   m.userData.bounds=bounds
   blocks.add(m)
   const [x1,z1,x2,z2]=bounds
   for(let x=Math.floor(x1/32);x<=Math.floor(x2/32);x++)for(let z=Math.floor(z1/32);z<=Math.floor(z2/32);z++){
    const key=x+':'+z
    if(!collisionCells.has(key))collisionCells.set(key,[])
    collisionCells.get(key).push(m)
   }
  }
 }
 function nearestWall(){
  const {x,z}=ray.ray.origin
  const candidates=collisionCells.get(Math.floor(x/32)+':'+Math.floor(z/32))
  return candidates&&ray.intersectObjects(candidates,false)[0]
 }
 function cullBuildings(){
  const distance=walking?(lite?155:355):640
  for(const child of blocks.children){
   const [x1,z1,x2,z2]=child.userData.bounds
   const x=camera.position.x,z=camera.position.z
   const d=Math.max(x1-x,x-x2,z1-z,z-z2,0)
   child.visible=d<distance
   child.renderOrder=1+Math.floor(d/30)
  }
 }
 installBlocks(geo)
 scene.add(blocks)
 const ground=new T.Mesh(new T.PlaneGeometry(1024,1024),new T.MeshStandardMaterial({map:texture(surface)}))
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
 initial.buildings.length=0;initial.roads.length=0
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
 const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,10,7)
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
  for(const sign of [-1,1]){
   oval(head,skin,.092*sign,-.013,0,.019,.031,.017)
   oval(head,0x382623,.037*sign,-.014,-.104,.012,.005,.005)
   oval(head,hair,.037*sign,.003,-.106,.023,.004,.004)
  }
  oval(head,skin,0,-.037,-.109,.015,.024,.016)
  oval(head,0x864436,0,-.069,-.093,.024,.004,.006)
  if(hero){
   // Canvas rucksack with piping, a zip, stitched straps and a leather badge.
   const pack=group(top,0,.315,.143)
   const canvasBag=new T.MeshStandardMaterial({color:0x273938,roughness:.94})
   for(const side of [-1,1]){
    const strap=box(top,0x252d2c,side*.137,.375,.106,.047,.395,.034)
    strap.rotation.z=side*.12
    oval(top,0x252d2c,side*.135,.536,0,.03,.049,.127)
    box(top,0x887656,side*.139,.226,.126,.054,.052,.018)
   }
   tailor(pack,canvasBag,[[.216,.045,.041],[.204,.132,.068],[.155,.159,.087],[.04,.167,.096],[-.145,.166,.106],[-.199,.147,.083],[-.211,.068,.048]])
   box(pack,0x1b2220,0,.145,.085,.24,.012,.014)
   box(pack,0xb49f77,.093,.127,.092,.012,.041,.01)
   oval(pack,0x192724,0,-.084,.086,.141,.094,.042)
   box(pack,0x76604d,0,-.047,.128,.21,.009,.009)
   box(pack,0xb69064,0,.068,.101,.067,.047,.008)
   for(let i=0;i<3;i++)box(pack,0x3d3731,0,.076-i*.008,.106,.044-i*.01,.003,.004)
   const loop=mesh(new T.TorusGeometry(.041,.008,6,16),0x242927,pack,0,.207,0)
   loop.scale.y=.7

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
  // Pre-sample the hem at fixed phases. The player owns this geometry.
  let hem
  if(hero){
   shirt.geometry=shirt.geometry.clone()
   const points=shirt.geometry.attributes.position
   hem=Array.from({length:32},(_,i)=>{
    const coords=[]
    for(let k=7*17;k<points.count;k++){
     const phase=i*Math.PI/16+points.getX(k)*4
     coords.push(points.getZ(k)+.012*Math.sin(phase)+.005*Math.sin(3*phase))
    }
    return coords
   })
  }
  function pose(t,power){
   if(hero){
    const points=shirt.geometry.attributes.position
    const phase=t*16/Math.PI
    const i=Math.floor(phase)%32,r=phase%1
    hem[i].forEach((z,k)=>points.setZ(k+119,z+(hem[(i+1)%32][k]-z)*r))
    points.needsUpdate=true
   }
   hips.position.y=.92+power*.021*Math.cos(2*t)
   head.rotation.z=.022*power*Math.sin(t)
   hips.rotation.z=.035*power*Math.cos(t)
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
 const hero=human(scene,new T.MeshStandardMaterial({color:0x875738}),0x3c3e46,0x251b19,true)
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
 const loader=new T.TextureLoader()
 const sources=[
  './tenjin-road.webp','./tenjin-road-n.webp','./tenjin-walk.webp','./tenjin-walk-n.webp','./tenjin-sky.webp'
 ]
 const [asphalt,asphaltN,stone,stoneN,clouds]=await Promise.all(sources.map(url=>loader.loadAsync(url.replace('.webp','-small.webp'))))
 const surfaces=[asphalt,asphaltN,stone,stoneN,clouds]
 const textureCopies=surfaces.map(t=>[t])
 function enhance(){
  sources.forEach((url,i)=>loader.load(url,high=>{
   for(const copy of textureCopies[i]){copy.image=high.image;copy.needsUpdate=true}
   high.dispose()
  }))
 }
 for(const t of [asphalt,stone,clouds])t.colorSpace=T.SRGBColorSpace
 const floors=[ground]
 const mirror=new T.WebGLRenderTarget(512,320)
 const reflected=new T.PerspectiveCamera()
 const screenSize=new T.Vector2()
 const water={value:1},darkness={value:0}
 let reflectionKey='',nextReflection=0
 function reflect(focus){
  if(!walking||!water.value)return
  const key=[angle,pitch,night,location.x,location.z,canvas.width,canvas.height].join('|')
  if((lite||key===reflectionKey)&&reflectionKey&&time<nextReflection)return
  reflectionKey=key;nextReflection=time+(lite?.28:.066)
  renderer.getDrawingBufferSize(screenSize)
  const scale=Math.min(.56,(lite?248:848)/Math.max(screenSize.x,screenSize.y))
  mirror.setSize(Math.max(1,Math.floor(screenSize.x*scale)),Math.max(1,Math.floor(screenSize.y*scale)))
  reflected.copy(camera)
  reflected.position.y=.048-camera.position.y
  reflected.lookAt(focus.x,.048-focus.y,focus.z)
  floors.forEach(m=>m.visible=false)
  renderer.setRenderTarget(mirror)
  renderer.render(scene,reflected)
  renderer.setRenderTarget(null)
  floors.forEach(m=>m.visible=true)
 }
 function pavement(parent,x,z,w,d,road=false){
  const tile=road?6:4
  function repeat(source){
   const t=source.clone();textureCopies[surfaces.indexOf(source)].push(t);t.wrapS=t.wrapT=T.RepeatWrapping
   t.repeat.set(w/tile,d/tile);t.anisotropy=4;t.needsUpdate=true;return t
  }
  const mat=new T.MeshStandardMaterial({map:repeat(road?asphalt:stone),normalMap:repeat(road?asphaltN:stoneN),
   color:road?0xbdbdc4:0xfff9e9,roughness:.65,normalScale:new T.Vector2(.56,.56)})
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{wet:water,reflections:{value:mirror.texture},pixels:{value:screenSize},late:darkness})
   shader.fragmentShader='uniform sampler2D reflections;uniform vec2 pixels;uniform float wet,late;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(wet>.0){
     vec2 screen=gl_FragCoord.xy/max(pixels,vec2(1.));
     screen.y=1.-screen.y;
     vec2 grain=texture2D(normalMap,vNormalMapUv).xy-.5;
     float patchiness=smoothstep(.12,.6,texture2D(map,vMapUv*.37).r*2.8);
     vec2 jitter=grain*vec2(.034,.095);
     vec3 reflected=texture2D(reflections,screen+jitter).rgb*.5+
      texture2D(reflections,screen+jitter*.66+vec2(0.,.008)).rgb*.25+
      texture2D(reflections,screen+jitter*.55-vec2(0.,.008)).rgb*.25;
     float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
     float film=wet*(.16+.51*grazing)*(.44+.56*patchiness);
     outgoingLight=mix(outgoingLight*.72,reflected*(.78+late*.46),film);
    }
    #include <opaque_fragment>`)
  }
  const floor=mesh(new T.PlaneGeometry(w,d),mat,parent,x,road?.014:.032,z)
  floor.rotation.x=-Math.PI/2;floor.castShadow=false;floors.push(floor)
 }
 // Approximate reflected sky and the uneven lighting of occupied office floors.
 facade.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{late:darkness,skyImage:{value:clouds}})
  shader.fragmentShader='uniform float late; uniform sampler2D skyImage;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 cell=fract(vMapUv*8.);
   vec2 id=floor(vMapUv*8.);
   float rand=fract(sin(dot(id,vec2(123.1,219.7)))*4375.12);
   if(cell.x>.055 && cell.x<.94 && cell.y>.23 && cell.y<.86 && cell.x<.917){
    vec3 dir=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    vec2 coord=vec2(atan(dir.z,dir.x)/6.283+.5,asin(dir.y)/3.142+.5);
    vec3 env=texture2D(skyImage,coord).rgb;
    outgoingLight=mix(outgoingLight,env*vec3(.44,.55,.59)*(1.-late*.91),.34);
    if(rand>.74) outgoingLight+=late*vec3(.83,.57,.28)*(.45+.55*rand);
   }
   #include <opaque_fragment>`)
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
  const paint=new T.MeshStandardMaterial({color:c,metalness:.36,roughness:.28})
  const glass=new T.MeshStandardMaterial({color:0x38505b,metalness:.22,roughness:.14})
  // Cross-sections along the wheelbase, with sloped bonnets and windscreens.
  function shell(m,profile){
   const geo=new T.PlaneGeometry(1,1,8,profile.length-1),attr=geo.attributes.position
   profile.forEach(([z,w,b,h],row)=>{
    const section=[[-w*.86,b],[-w,b+.095],[-w*.986,h-.083],[-w*.84,h],[w*.84,h],[w*.986,h-.083],[w,b+.095],[w*.86,b],[-w*.86,b]]
    section.forEach(([x,y],j)=>attr.setXYZ(row*9+j,x,y,z))
   })
   geo.computeVertexNormals();m.side=T.DoubleSide;mesh(geo,m,g,0,0,0)
  }
  shell(paint,[[-2.14,.01,.44,.76],[-2.12,.83,.33,.91],[-1.94,.92,.28,1.03],[-1.3,.95,.26,1.04],[.89,.94,.26,.99],[1.84,.92,.29,.88],[2.13,.846,.33,.79],[2.15,.01,.4,.74]])
  const roofH=van?1.83:1.53
  shell(glass,[[-1.99,.02,.91,1.07],[-1.91,.82,.88,1.08],[van?-1.78:-1.07,.785,.93,roofH],[-.4,.79,.9,roofH],[.48,.78,.9,roofH-.035],[1.31,.861,.83,1.01],[1.4,.01,.85,.97]])
  box(g,paint,0,roofH-.011,van?-.649:-.31,1.41,.06,van?2.22:1.48)
  box(g,0x23262a,0,.553,2.15,.84,.19,.014)
  box(g,0x272928,0,.341,2.132,1.59,.058,.043)
  box(g,0x28272b,0,.349,-2.127,1.6,.066,.054)
  box(g,0x717376,0,.67,-2.13,1.24,.035,.025)
  for(const s of [-1,1]){
   for(const z of [-.94,.21])box(g,0xb9b9ad,s*.938,.861,z,.035,.042,.19)
   box(g,0x1e2426,s*.81,1.203,-.19,.057,.51,.088)
   box(g,paint,s*.919,.33,0,.044,.08,2.2)
  }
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
 if(lite){
  renderer.setPixelRatio(.71)
  renderer.shadowMap.enabled=false
 }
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
  if(lite&&i%2)lamp.visible=false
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
 // Illuminated shop displays sit behind the mullions.
 for(const [i,[name,col]] of signs.entries()){
  const shop=group(street,-7.35,0,(i-3)*9)
  shop.rotation.y=Math.PI/2
  const c=document.createElement('canvas');c.width=1024;c.height=320
  const b=c.getContext('2d'),gradient=b.createLinearGradient(0,0,0,320)
  gradient.addColorStop(0,col);gradient.addColorStop(.6,i%2?'#ab8057':'#647074');gradient.addColorStop(1,'#302723')
  b.fillStyle=gradient;b.fillRect(0,0,1024,320)
  for(let k=0;k<8;k++){
   const x=128*k
   b.fillStyle='#2e2622';b.fillRect(x+4,12,1,48)
   b.fillStyle='#fee4ac';b.beginPath();b.arc(x+5,58,9,0,7);b.fill()
   b.fillStyle='#ffffe3';b.fillRect(x+15,8,78,3)
   for(let row=0;row<3;row++){
    const y=166+row*42
    for(let n=0;n<10;n++){
     const h=8+(i*9+n*7+k*3)%24
     b.fillStyle=['#e8c080','#e9a56a','#f4deaa','#947359','#593221','#d4c7a3'][(k+i+n+row)%6]
     if(i===3){
      b.beginPath();b.ellipse(x+n*13,y-6,6,4,0,0,7);b.fill()
     }else b.fillRect(x+n*12,y-h,10,h)
    }
    b.fillStyle='#362e2a';b.fillRect(x,y,128,6)
   }
  }
  b.fillStyle='#262629';b.fillRect(456,48,112,272)
  b.fillStyle='#a78150';b.fillRect(459,53,106,225)
  b.fillStyle='#fff0c5';b.font='bold 23px sans-serif';b.textAlign='center';b.fillText('OPEN',512,142)
  b.fillStyle='#181d2480';b.fillRect(0,0,1024,320)
  const display=mesh(new T.PlaneGeometry(8.9,2.8),lightMap(texture(c)),shop,0,1.42,.008)
  display.castShadow=false
  if(i%2===1){
   const board=group(shop,-2.8,0,1)
   board.rotation.y=-.6
   box(board,wood,0,.56,0,.72,1.06,.09)
   plaque(board,['','PHOTO','','BAKERY','','薬局'][i],'#263431','#ffddad',0,.81,.05,.65,.26)
   for(let j=0;j<5;j++)box(board,0xdfcb9f,0,.58-j*.076,.052,.38-j%2*.09,.009,.002)
  }
 }
 const glowing=[]
 const lctx=document.createElement('canvas');lctx.width=lctx.height=128
 const lightPen=lctx.getContext('2d'),falloff=lightPen.createRadialGradient(64,64,0,64,64,64)
 for(const [offset,col] of [[0,'#ffffffff'],[.07,'#ffecb7de'],[.21,'#ffdb8755'],[1,'#ff944900']])falloff.addColorStop(offset,col)
 lightPen.fillStyle=falloff;lightPen.fillRect(0,0,128,128)
 const glow=new T.MeshBasicMaterial({map:texture(lctx),transparent:true,depthWrite:false,side:T.DoubleSide})
 function halo(parent,x,y,z,w,h){
  const p=mesh(new T.PlaneGeometry(w,h),glow,parent,x,y,z)
  p.castShadow=false;glowing.push(p)
 }
 for(let i=1;i<10;i+=2)halo(street,3.53,6.32,-44+i*9,4.4,3.3)
 for(const car of cars)for(const sign of [-1,1])halo(car,.6*sign,.72,2.19,1.74,.86)
 const obstacles=[]
 for(let i=0;i<7;i++)obstacles.push([8.22,i*11-39,.57,1.53])
 for(let i=0;i<10;i++){
  const z=i*9-44
  obstacles.push([9.4,z,.55,.55],[i%2?4.99:-5.23,z,.45,.45])
 }
 for(let i=0;i<6;i++)obstacles.push([15,i*12-37,1.5,4.97])
 obstacles.push([-7.8,0,1.03,31.7])
 function blocked(point){
  const {x,z}=street.worldToLocal(point.clone())
  if(obstacles.some(([u,v,w,h])=>Math.abs(x-u)<w&&Math.abs(z-v)<h))return true
  if(Math.abs(point.x-4)<3.2&&Math.abs(point.z+61.5)<1.7)return true
  const q=(avenueInfo?avenue:street).worldToLocal(point.clone())
  return cars.some(({position:p,visible})=>visible&&Math.abs(q.x-p.x)<1.26&&Math.abs(q.z-p.z)<2.58)
 }
 cars.forEach((g,i)=>{
  g.userData.speed=5.8
  g.position.z=(i%2?-1:1)*(16*i-46)
 })
 function traffic(dt){
  const pedestrian=(avenueInfo?avenue:street).worldToLocal(location.clone())
  const range=avenueInfo?avenueInfo.length-1:49
  cars.forEach((g,i)=>{
   if(!g.visible)return
   const direction=i%2?-1:1,p=g.position
   let distance=98
   if(Math.abs(pedestrian.x-p.x)<2.4){
    const ahead=(pedestrian.z-p.z)*direction
    if(ahead>0)distance=Math.min(distance,ahead-2.85)
   }
   for(const other of cars){
    if(!other.visible||other===g||other.position.x!==p.x)continue
    distance=Math.min(distance,((other.position.z-p.z)*direction+2*range)%(2*range)-5.5)
   }
   const desired=Math.min(6.5,Math.sqrt(7*Math.max(0,distance)))
   g.userData.speed+=Math.max(-5*dt,Math.min(2.6*dt,desired-g.userData.speed))
   p.z+=direction*Math.max(0,Math.min(distance,g.userData.speed*dt))
   if(p.z*direction>range&&Math.abs(pedestrian.z+direction*range)>4)p.z=-range*direction
  })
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
 // Use the local road polygons to fit the playable street to the available width.
 // The mask is in metres. Reject routes that run through a building footprint.
 function streetAt(data){
  const c=document.createElement('canvas')
  c.width=c.height=320
  const b=c.getContext('2d')
  b.translate(160-data.x,160-data.z)
  b.fillStyle='white'
  for(const road of data.roads){
   b.beginPath();for(const [x,z] of road)b.lineTo(x,z)
   b.fill()
  }
  b.fillStyle='black';b.scale(.5,.5)
  for(const p of footprint)b.fill(p)
  const mask=b.getImageData(0,0,320,320).data
  const free=(x,z)=>mask[(320*Math.round(z+160)+Math.round(x+160))*4]>120
  let best=null,score=-1e6
  for(let x=-62;x<=62;x+=3)for(let z=-62;z<=62;z+=3){
   if(!free(x,z))continue
   const distance=Math.hypot(x,z)
   for(let j=0;j<32;j++){
    const a=j*Math.PI/32,s=Math.sin(a),c=Math.cos(a)
    const hit=(u,v)=>free(x+c*u+s*v,z-s*u+c*v)
    if(!hit(0,4)||!hit(0,-4))continue
    for(const width of [16,12,9,6,3]){
     const w=width/2-.65
     if(!hit(-w,0)||!hit(w,0))continue
     let length=0
     for(let k=3;k<=57;k+=3){
      if(!hit(w,k)||!hit(-w,k)||!hit(w,-k)||!hit(-w,-k)||!hit(0,k)||!hit(0,-k))break
      length=k
     }
     if(length<6)continue
     const quality=Math.min(length,51)+width*3.45-distance*.76
     if(quality>score){score=quality;best={x:data.x+x,z:data.z+z,a,width,length}}
    }
   }
  }
  return best
 }
 const avenue=group(scene),avenueDeck=group(avenue)
 const daySign=group(avenue)
 const laneLights=[]
 for(const x of [-1,1]){
  pavement(avenueDeck,x*6,0,3.1,100)
  box(avenueDeck,0xd3d1c8,x*4.5,.055,0,.23,.1,100)
  box(avenueDeck,0xe5dfcc,x*4.12,.024,0,.105,.012,100)
  box(avenueDeck,0xe4b74e,x*5.5,.045,0,.26,.014,100)
 }
 pavement(avenueDeck,0,0,9,100,true)
 for(let i=-8;i<=8;i++)box(avenueDeck,0xf3eddc,0,.022,i*6,.135,.012,3)
 for(let k=-5;k<=5;k++)box(avenueDeck,0xeee8d9,k*.79,.029,-10,.41,.014,3.8)
 for(let i=0;i<12;i++){
  const holder=group(avenue)
  tree(holder,0,0,5.9+i%4)
  if(i%2){
   box(holder,steel,0,2.7,1.1,.1,5.4,.1)
   box(holder,steel,-.66,5.4,1.1,1.38,.08,.14)
   box(holder,0xffedb5,-1.32,5.32,1.1,.66,.1,.34)
   halo(holder,-1.32,5.2,1.1,3,2.5)
  }
  laneLights.push(holder)
 }
 // Fictional local businesses. Reuse the poles and release the ward-specific artwork on travel.
 const districtArt={
  '東区':['#b15626','青果市場','港の食堂'],
  '博多区':['#683635','旅の宿','博多織'],
  '中央区':['#235451','珈琲焙煎','本と花'],
  '南区':['#574675','駅前送迎','朝の市'],
  '西区':['#126274','鮮魚直売','浜の台所'],
  '城南区':['#984353','活版印刷','学生書房'],
  '早良区':['#906314','商店街','青空市場']
 }
 const flags=[]
 for(const side of [-1,1])for(let k=0;k<4;k++){
  const pole=group(avenue)
  box(pole,steel,0,1.84,0,.055,3.68,.055)
  box(pole,steel,-side*.32,3.6,0,.73,.044,.044)
  flags.push({pole,side,z:3-k*11+(side<0?4:0),k})
 }
 let avenueInfo=null
 function configure(data){
  const away=Math.hypot(data.x+62,data.z+65)>156
  const match=away?streetAt(data):null
  avenueInfo=match
  avenue.visible=!!match
  const parent=match?avenue:street
  for(const g of [...cars,...people.map(h=>h.root),...lamps])parent.add(g)
  if(!match){
   cars.forEach(g=>g.visible=true)
   return null
  }
  const {width,length,x,z,a}=match
  avenue.position.set(x,0,z);avenue.rotation.y=a
  avenueDeck.scale.set(width/15,1,length/50)
  laneLights.forEach((m,i)=>{
   m.position.set((i%2?1:-1)*(width/2-.35),0,Math.floor(i/2)*15-38)
   m.visible=Math.abs(m.position.z)<length&&width>=9
  })
  for(const child of [...daySign.children]){
   daySign.remove(child)
   const id=luminous.indexOf(child.material)
   if(id!==-1)luminous.splice(id,1)
   child.geometry.dispose();child.material.map.dispose();child.material.dispose()
  }
  for(const {pole} of flags)pole.visible=false
  if(width>=9){
   const district=city.district(x,z)||'福岡市'
   const [bg,...shops]=districtArt[district]||districtArt['中央区']
   for(const {pole,side,z:offset,k} of flags){
    const edge=side*(width/2-.16)
    pole.position.set(edge,0,offset)
    pole.visible=Math.abs(offset)<length-1
    if(!pole.visible)continue
    const flag=plaque(daySign,shops[k%2],bg,'#fff4dc',edge-side*.33,2.62,offset,.54,1.9,0,true)
    flag.material.side=T.DoubleSide
    flag.material.emissiveIntensity=night ? .65 : .08
   }
   const sign=plaque(daySign,district+'　市街地','#174066','#fffaf0',width/2-1,2.96,-Math.min(10,length*.78),2.1,.58)
   sign.material.emissiveIntensity=night?1.9:.14
  }
  cars.forEach((g,i)=>{
   g.visible=width>=9&&length>=21&&i<Math.floor(length/10)
   g.position.set((i%2?1:-1)*width*.143,0,(i%2?-1:1)*(-length*.83+i*16))
  })
  avenue.updateMatrixWorld(true)
  return {point:avenue.localToWorld(new T.Vector3(width*.36,0,Math.min(8,length*.43))),angle:a+.22}
 }
 // Hysteresis keeps the two meshes from switching repeatedly at a boundary.
 function addProxy(root,vehicle){
  const detail=[...root.children],proxy=group(root)
  if(vehicle){
   box(proxy,0x929598,0,.63,0,1.83,.84,4.22)
   box(proxy,0x374551,0,1.2,-.08,1.65,.58,2.7)
   box(proxy,0x191d20,0,.25,0,1.77,.41,3.26)
  }else{
   box(proxy,0x323745,0,.45,0,.34,.88,.26)
   box(proxy,0x68564c,0,1.15,0,.46,.68,.31)
   box(proxy,0x453333,0,1.62,0,.24,.28,.23)
  }
  proxy.visible=false
  root.userData.lod=distance=>{
   const limit=lite?(vehicle?18:13):(vehicle?37:27)
   const far=distance>(proxy.visible?limit-3:limit+3)
   if(proxy.visible!==far){proxy.visible=far;for(const m of detail)m.visible=!far}
   return far
  }
 }
 for(const h of people)addProxy(h.root,false)
 for(const g of cars)addProxy(g,true)
 const walk=document.querySelector('#walk'),tip=document.querySelector('#tip'),reset=document.querySelector('#reset')
 const canvas=renderer.domElement,keys=new Set(),ray=new T.Raycaster()
 const minimap=document.querySelector('#mini'),pen=minimap.getContext('2d')
 let blend=0,walking=true,angle=.64,pitch=-.067,night=false,last=0,time=0,dist=218,drag,pace=0,jump=0,paused=false
 const sky=new T.Mesh(new T.SphereGeometry(880,20,12),new T.MeshBasicMaterial({side:T.DoubleSide,fog:false}))
 scene.add(sky)
 const skyMap=document.createElement('canvas');skyMap.width=8;skyMap.height=512
 const skyPen=skyMap.getContext('2d')
 const nightSky=texture(skyMap)
 function lighting(){
  darkness.value=night?1:0
  const grad=skyPen.createLinearGradient(0,0,0,512)
  grad.addColorStop(0,night?'#071123':'#2e689a')
  grad.addColorStop(.39,night?'#172d48':'#8ac0e6')
  grad.addColorStop(.51,night?'#4e5266':'#fdf4da')
  skyPen.fillStyle=grad;skyPen.fillRect(0,0,8,512);nightSky.needsUpdate=true;sky.material.map=night?nightSky:clouds
  sun.intensity=night?.24:2.28
  glow.opacity=night?.88:.04
  lamps.forEach(l=>l.intensity=night?47:0)
  ambient.intensity=night?.5:1.47
  ambient.color.set(night?0x98b6fa:0xe5efff)
  scene.fog.color.set(night?0x243148:0xe0e7e8)
  scene.fog.near=night?20:80;scene.fog.far=lite?170:night?250:390
  luminous.forEach(m=>m.emissiveIntensity=night?1.9:.14)
  facade.emissiveMap=facade.map
  facade.emissive.set(night?0xffda9c:0)
  facade.emissiveIntensity=night?.035:0
  facade.needsUpdate=true
  ground.material.color.set(night?0x474e68:0xeeeeee)
  document.querySelector('#night').textContent=night?'☀ 昼にする':'☾ 夜にする'
 }
 let wet=true
 const weather=document.querySelector('#weather')
 weather.onclick=()=>{
  wet=!wet;water.value=walking&&wet?1:0;reflectionKey=''
  weather.textContent=wet?'路面　雨上がり':'路面　乾燥'
  render()
 }
 document.querySelector('#night').onclick=()=>{night=!night;lighting();render()}
 function map(){
  pen.save();pen.fillStyle='#1e303c';pen.fillRect(0,0,240,240)
  pen.translate(120,120);pen.rotate(angle);pen.translate(-location.x*2,-location.z*2)
  pen.globalAlpha=.75;pen.drawImage(surface,centerX*2-1024,centerZ*2-1024,2048,2048)
  pen.fillStyle='#162d38'
  for(const b of footprint)pen.fill(b)
  pen.globalAlpha=1;pen.fillStyle='#ffbd65'
  for(const p of spots){pen.beginPath();pen.arc(p.x*2,p.z*2,6,0,7);pen.fill()}
  pen.restore()
  pen.fillStyle='white';pen.beginPath();pen.moveTo(120,103);pen.lineTo(131,133);pen.lineTo(120,127);pen.lineTo(109,133);pen.fill()
 }
 const title=document.querySelector('#district')
 const startPoint=world(6.87,11.9)
 let centerX=0,centerZ=0,version=0,swapping=false,marker=startPoint.clone(),markerAngle=.64
 function replace(data){
  centerX=data.x;centerZ=data.z
  const next=compile(data)
  installBlocks(next)
  ground.position.set(centerX,0,centerZ);ground.material.map.needsUpdate=true
  sun.target.position.set(centerX,0,centerZ);sun.position.set(centerX+39,55,centerZ+26)
  renderer.shadowMap.needsUpdate=true;lastMap='';reflectionKey=''
 }
 async function travel(dest,label){
  const id=++version
  swapping=true
  try{
   const pos=dest?new T.Vector3(dest.x,0,dest.z):startPoint
   const data=await city.load(pos.x,pos.z,390)
   if(id!==version)return
   replace(data)
   const arrival=configure(data)
   marker=arrival?.point||pos.clone();markerAngle=arrival?.angle??dest?.angle??.64
   title.textContent=label||city.district(pos.x,pos.z)||'福岡市'
   restart()
  }finally{if(id===version)swapping=false}
 }
 function stream(){
  if(swapping||Math.hypot(location.x-centerX,location.z-centerZ)<142)return
  const id=++version
  swapping=true
  city.load(location.x,location.z,390).then(data=>{
   if(id!==version)return
   replace(data);configure(data)
   title.textContent=city.district(location.x,location.z)||'福岡市'
   tip.textContent='周辺を読み込みました'
  }).catch(()=>{if(id===version)tip.textContent='周辺の読み込みに失敗しました。再試行します'}).finally(()=>{if(id===version)setTimeout(()=>{if(id===version)swapping=false},900)})
 }
 city.attach(location,travel)
 // Half-pixel-budget scene pass followed by a clipped history resolve. Skip the
 // extra passes under software WebGL. Never re-use history across jumps or cuts.
 const scenePass=new T.WebGLRenderTarget(1,1)
 const history=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false}))
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,2),post=new T.Scene()
 const uniforms={nowTex:{value:null},oldTex:{value:null},px:{value:new T.Vector2()},keep:{value:0}}
 const resolve=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D nowTex,oldTex;uniform vec2 px;uniform float keep;varying vec2 coord;
   void main(){
    vec3 cur=texture2D(nowTex,coord).rgb,lo=cur,hi=cur;
    for(int n=0;n<4;n++){
     vec2 off=n==0?vec2(1,0):n==1?vec2(-1,0):n==2?vec2(0,1):vec2(0,-1);
     vec3 s=texture2D(nowTex,coord+off*px).rgb;
     lo=min(lo,s);hi=max(hi,s);
    }
    vec3 last=clamp(texture2D(oldTex,coord).rgb,lo,hi);
    gl_FragColor=vec4(mix(cur,last,keep*max(0.,1.-length(last-cur)*2.)),1.);
   }`})
 const present=new T.MeshBasicMaterial({map:history[0].texture,depthTest:false,depthWrite:false})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),resolve);quad.frustumCulled=false;post.add(quad)
 let historyFrame=0,prior=''
 const offsets=[[-.375,-.125],[.125,-.375],[.375,.125],[-.125,.375]]
 function drawFrame(){
  if(lite){renderer.render(scene,camera);return}
  const w=canvas.width,h=canvas.height
  const a=Math.ceil(w*.7071),b=Math.ceil(h*.7071)
  scenePass.setSize(a,b)
  history.forEach(t=>t.setSize(w,h))
  const id=[w,h,walking,night,wet,centerX,centerZ].join()
  const [j,k]=offsets[historyFrame%4]
  const prev=history[historyFrame%2],next=history[1-historyFrame%2]
  screenSize.set(a,b)
  camera.setViewOffset(a,b,j,k,a,b)
  renderer.setRenderTarget(scenePass);renderer.render(scene,camera)
  camera.clearViewOffset()
  uniforms.nowTex.value=scenePass.texture;uniforms.oldTex.value=prev.texture
  uniforms.px.value.set(1/a,1/b)
  uniforms.keep.value=prior!==id||drag?0:blend>.05?.22:.68
  quad.material=resolve;renderer.setRenderTarget(next);renderer.render(post,ortho)
  present.map=next.texture;quad.material=present;renderer.setRenderTarget(null);renderer.render(post,ortho)
  historyFrame++;prior=id
 }
 let lastMap=''
 function render(){
  const r=walking?3.31:dist*.59
  const view=new T.Vector3(Math.sin(angle),0,Math.cos(angle))
  const focus=walking?location.clone().setY(1.19+.024*blend*Math.sin(2*pace)):(Math.hypot(location.x,location.z)<130?new T.Vector3(-27,0,-62):location.clone().setY(0))
  let reach=r
  if(walking){
   ray.set(focus,view);ray.far=r+.15
   const hit=nearestWall()
   if(hit)reach=Math.max(.38,hit.distance-.22)
  }
  player.visible=reach>.86
  camera.position.copy(focus).addScaledVector(view,reach)
  camera.position.y=walking?1.19+pitch*reach+.015*blend*Math.sin(2*pace):dist*.8
  camera.lookAt(focus);sky.position.copy(camera.position)
  for(const light of glowing)light.lookAt(camera.position)
  cullBuildings()
  reflect(focus)
  drawFrame()
  const key=[Math.round(location.x*2),Math.round(location.z*2),Math.round(angle*25)].join(',')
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
  walking=on;water.value=walking&&wet?1:0;walk.textContent=on?'エリアマップ':'散策に戻る'
  tip.textContent=on?'WASD 移動　・　ドラッグ 視点　・　Shift 走る　・　Space ジャンプ':'目印を選んで仕事体験へ　・　ドラッグで回転'
  player.scale.setScalar(on?1:3)
  document.body.classList.toggle('aerial',!on)
  render()
 }
 function restart(){
  location.copy(marker);angle=markerAngle;pitch=-.067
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
  if(city.dialog.open||!walking||document.body.classList.contains('jobs'))return
  if(['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','KeyW','KeyA','KeyS','KeyD','ShiftLeft','Space'].includes(e.code)){
   if(e.code==='Space'){if(e.target.tagName==='BUTTON')return;leap()}
   keys.add(e.code);e.preventDefault()
  }
 })
 window.addEventListener('keyup',e=>keys.delete(e.code))
 window.addEventListener('blur',()=>{keys.clear();drag=null})
 function frame(now){
  requestAnimationFrame(frame)
  if(now-last<(lite?84:16))return
  const dt=Math.min(.1,(now-last)/1000);last=now
  if(city.dialog.open||!walking||paused||document.hidden||document.body.classList.contains("jobs")){keys.clear();return}
  time+=dt
  const has=(...names)=>Number(names.some(k=>keys.has(k)))
  const f=has('KeyW','ArrowUp')-has('KeyS','ArrowDown')-sy
  const side=has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')+sx
  const speed=has('ShiftLeft')?4.65:1.68
  let moved=0
  if((f||side)&&!document.body.classList.contains('jobs')){
   const theta=angle-Math.atan2(side,f)
   const dir=new T.Vector3(-Math.sin(theta),0,-Math.cos(theta))
   const step=Math.min(1,Math.hypot(f,side))*speed*dt
   const next=location.clone().addScaledVector(dir,step)
   ray.set(location.clone().setY(1),dir);ray.far=.38+step
   if(Math.hypot(next.x-centerX,next.z-centerZ)<325&&city.district(next.x,next.z)&&!blocked(next)&&!nearestWall()){
    location.copy(next);pace+=step*(speed>3?2.72:4.44);moved=1
   }
   player.rotation.y+=Math.atan2(Math.sin(theta-player.rotation.y),Math.cos(theta-player.rotation.y))*(1-Math.exp(-14*dt))
  }
  if(jump){jump+=dt;if(jump>.72)jump=0}
  player.position.y=.04+Math.sin(Math.PI*jump/.72)*.83
  blend+=(moved-blend)*(1-Math.exp(-13*dt));hero.pose(pace,blend)
  people.forEach(({root,pose},i)=>{
   const d=i%2?1:-1
   if(avenueInfo){
    const {length:L,width:W}=avenueInfo
    if(i>Math.floor(L/6)){root.visible=false;return}
    root.position.set((i%2?1:-1)*W*.378,0,d*((time*1.24+i*10.9)%(2*L)-L))
   }else root.position.set(i<8?(i%3===0?-5.65:6.15+(i%3)*.6):11+i,0,d*((time*1.24+i*11.3)%82-41))
   const pedestrian=root.getWorldPosition(new T.Vector3())
   root.visible=pedestrian.distanceTo(camera.position)>3.6&&pedestrian.distanceTo(location)>1.1
   root.rotation.y=d===1?Math.PI:0
   if(root.visible&&!root.userData.lod(camera.position.distanceTo(pedestrian)))pose(time*6+i,.78)
  })
  traffic(dt);stream()
  for(const g of cars)if(g.visible)g.userData.lod(camera.position.distanceTo(g.getWorldPosition(new T.Vector3())))
  render()
 }
 el.append(canvas);lighting();location.copy(world(6.87,11.9));resize();restart()
 new ResizeObserver(resize).observe(el)
 walk.hidden=reset.hidden=false
 walk.onclick=()=>{if(walking){angle=0;dist=215}mode(!walking)};reset.onclick=restart
 document.querySelector('#pause').onclick=e=>{paused=!paused;e.currentTarget.textContent=paused?'再開':'一時停止'}
 document.querySelector('#cityMap').disabled=false
 window.town={async visit(i,place){
  if(place){
   if(await city.choose(place))mode(true)
   else tip.textContent='移動できませんでした。市内移動から再試行できます'
   return
  }
  if(Math.hypot(centerX,centerZ)>165)try{await travel(null,'中央区 ・ 天神')}catch{tip.textContent='天神への移動に失敗しました。仕事体験は続けられます';return}
  location.copy(spots[i]).add(new T.Vector3(i?0:2,0,5));angle=i?0:.61;pitch=.06;player.rotation.y=angle;mode(true)},wear(color){hero.shirt.material.color.set(color);render()}}
 requestAnimationFrame(frame)
 setTimeout(enhance,1800)
}
