import * as T from './schoolpark/vendor/city-three.min.js'

// PLATEAU Fukuoka 2024. Local metres east, up, south from 130.39935, 33.58765.
export async function start(){
 const [buildings,roads]=await (await fetch('./tenjin.json')).json()
 const el=document.querySelector('#map'),pins=document.querySelectorAll('.pin')
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(49,1,.18,1300)
 const renderer=new T.WebGLRenderer({antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
 scene.background=new T.Color(0xbde6fa)
 scene.fog=new T.Fog(0xc3e2ec,180,640)
 const sun=new T.DirectionalLight(0xfff3dd,1.48)
 sun.position.set(-50,100,48)
 scene.add(sun,new T.HemisphereLight(0xf8feff,0xc5b59f,1.52))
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
 const palette=['#d4c3a7','#a6b7bb','#dfd8cc','#e8dbc6','#b2c4d0','#b6bec2']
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
    uv.push(...(roof?[.02,.02]:[(Math.abs(nx)>Math.abs(nz)?a[n+2]:a[n])/3,a[n+1]/3.6]))
   }
  }
 })
 const windowTile=document.createElement('canvas')
 windowTile.width=windowTile.height=64
 const brush=windowTile.getContext('2d')
 brush.fillStyle='white';brush.fillRect(0,0,64,64)
 brush.fillStyle='#658598';brush.fillRect(6,14,52,36)
 brush.fillStyle='#86a4af';brush.fillRect(8,16,48,12)
 brush.fillStyle='#bbc8cc';brush.fillRect(31,14,2,36)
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
 scene.add(blocks)
 const ground=new T.Mesh(new T.PlaneGeometry(1024,1024),new T.MeshBasicMaterial({map:texture(surface)}))
 ground.rotation.x=-Math.PI/2;scene.add(ground)
 function add(geometry,color,x,y,z,group=scene){
  const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color}));m.position.set(x,y,z);group.add(m);return m
 }
 const ball=(r,...args)=>add(new T.SphereGeometry(r,10,8),...args)
 const box=(w,h,d,...args)=>add(new T.BoxGeometry(w,h,d),...args)
 for(const [x,z,dx,dz,n] of [[-49,-102,2,7,13],[-42,-105,7,-2,9],[18,-120,5,7,12],[72,-41,-7,2,14],[-30,-72,3,-2,6]]){
  for(let i=0;i<n;i++){
   const a=x+dx*i,b=z+dz*i
   box(.45,4,.45,0x765342,a,2,b)
   ball(2.6+i%3*.5,[0x408663,0x659956,0x86af5c][i%3],a,5,b)
  }
 }
 const player=new T.Group();scene.add(player)
 const shirt=box(.72,.81,.42,0xf5a923,0,.88,0,player)
 ball(.41,0xffc38d,0,1.57,0,player);ball(.43,0x493228,0,1.72,.08,player)
 const legs=[-.2,.2].map(x=>box(.24,.58,.28,0x24384c,x,.31,0,player))
 const spots=[[-58,-65],[4,-61]]
 for(const [i,[x,z]] of spots.entries()){
  add(new T.CylinderGeometry(3,3,.16,30),i?0x11776a:0xf19645,x,.13,z)
  if(!i){
   box(6,3,3,0xf5cf93,x,1.5,z-3)
   for(let n=0;n<10;n++)box(.6,.4,2,n%2?0xfff6cd:0xda5836,x-2.7+n*.6,3,z-1)
  }
 }
 let angle=-.27,dist=244,walking=false,drag=null,last=0
 const location=player.position,ray=new T.Raycaster(),keys=new Set()
 const tip=document.querySelector('#tip'),walk=document.querySelector('#walk')
 const target=new T.Vector3()
 function render(){
  const h=walking?2.7:dist*.77,r=walking?7:dist*.64
  target.copy(location);target.y=walking?2.05:0
  camera.position.set(target.x+Math.sin(angle)*r,h,target.z+Math.cos(angle)*r)
  camera.lookAt(target)
  renderer.render(scene,camera)
  spots.forEach(([x,z],i)=>{
   const p=new T.Vector3(x,5,z).project(camera),pin=pins[i]
   pin.hidden=p.z>1||p.z<0||Math.abs(p.x)>1||Math.abs(p.y)>.95
   pin.style.left=Math.max(17,Math.min(83,50+p.x*50))+'%'
   pin.style.top=Math.max(27,50-p.y*50)+'%'
  })
 }
 function mode(on){
  walking=on;walk.textContent=on?'上空から見る':'散策する'
  tip.textContent=on?'長押しで前進・左右ドラッグで方向転換 ｜ WASD':'ドラッグで回転・ホイールで拡大'
  player.scale.setScalar(on?1:3)
  render()
 }
 function reset(){location.set(0,0,-48);dist=244;angle=-.27;mode(false)}
 function resize(){
  const w=el.clientWidth,h=el.clientHeight
  renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();render()
 }
 const canvas=renderer.domElement
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,t:performance.now()}}
 canvas.onpointermove=e=>{if(drag){angle-=(e.clientX-drag.x)*.009;drag.x=e.clientX;render()}}
 canvas.onlostpointercapture=()=>drag=null
 canvas.onwheel=e=>{if(!walking){e.preventDefault();dist=Math.max(60,Math.min(320,dist+e.deltaY*.15));render()}}
 window.addEventListener('keydown',e=>{if(walking && /^(Arrow(Up|Down|Left|Right)|[wasd])$/.test(e.key)){keys.add(e.key);e.preventDefault()}})
 window.addEventListener('keyup',e=>keys.delete(e.key))
 window.addEventListener('blur',()=>{keys.clear();drag=null})
 function frame(now){
  const dt=Math.min(.08,(now-last)/1000);last=now
  if(walking&&(keys.size||drag)){
   const has=(a,b)=>Number(keys.has(a)||keys.has(b))
   angle+=(has('a','ArrowLeft')-has('d','ArrowRight'))*dt*2
   const move=(drag&&now-drag.t>200?1:has('w','ArrowUp')-has('s','ArrowDown'))*dt*7
   player.rotation.y=angle
   const dir=new T.Vector3(-Math.sin(angle),0,-Math.cos(angle)).multiplyScalar(Math.sign(move))
   const next=location.clone().addScaledVector(dir,Math.abs(move))
   ray.set(location.clone().setY(1),dir);ray.far=1.2
   if(move&&Math.abs(next.x)<260&&Math.abs(next.z)<260&&!ray.intersectObject(blocks,false).length)location.copy(next)
   legs.forEach((l,i)=>l.rotation.x=move?Math.sin(now*.014+i*Math.PI)*.65:0)
   render()
  }
  requestAnimationFrame(frame)
 }
 reset();resize();el.append(canvas)
 new ResizeObserver(resize).observe(el)
 walk.hidden=false;walk.onclick=()=>mode(!walking)
 const back=document.querySelector('#reset');back.hidden=false;back.onclick=reset
 window.town={visit(i){const [x,z]=spots[i];location.set(x,0,z+4);dist=78;angle=0;mode(false)},wear(color){shirt.material.color.set(color);render()}}
 requestAnimationFrame(frame)
}
