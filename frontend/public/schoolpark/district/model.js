/* SchoolParkCity 中央地区のモデル（建築A Folia・建築B Nexus・都市マスタープラン）。

   形・寸法・座標・マテリアル色は Claude Design の「SchoolParkCity 3D.html」（3D Master Model v1.0）が正本。
   ここはその生成コードを関数・定数ごと移したもの（README：関数・定数をそのまま移植してよい）。
   変えたところには「Emu:」と書いてある。描画・歩行・UI・Emu との接続は app.js。
   1 unit = 1 m、Y 上、原点 = Nexus 中心、北 = −Z。Folia の原点 = (220, 0, 230)。 */
import * as THREE from '../vendor/district-three.min.js';

export function buildModel(scene, { lite = false } = {}) {
  const D=Math.PI/180, V3=THREE.Vector3;
  const PAL={cedar:0xB88A59,oak:0xE3C69E,terra:0xB66D4C,stone:0xD8D4CC,glass:0x83BDD7,cosmic:0x142D54,green:0x67865B,amber:0xF2CE91,ivory:0xF4F0E8};
  const FA=new V3(220,0,230); // 建築A Folia 原点
  let seed=20261209;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const pol=(r,b)=>[r*Math.sin(b*D),-r*Math.cos(b*D)]; // b = 方位角（北=0°, 時計回り）

  const std=(color,roughness,x={})=>new THREE.MeshStandardMaterial({color,roughness,metalness:0,side:THREE.DoubleSide,...x});
  const M={
   cedar:std(PAL.cedar,.7),cedarDk:std(0x8E6644,.75),oak:std(PAL.oak,.45),terra:std(PAL.terra,.8),stone:std(PAL.stone,.75),stoneDk:std(0xBEB6A8,.8),
   ivory:std(PAL.ivory,.6),green:std(PAL.green,.9),grass:std(0x93A877,.97),path:std(0xE7DDCB,.8),bark:std(0x6E5139,.9),
   glass:new THREE.MeshStandardMaterial({color:PAL.glass,roughness:.06,metalness:.15,transparent:true,opacity:.3,side:THREE.DoubleSide,emissive:PAL.amber,emissiveIntensity:.05,depthWrite:false}),
   water:std(0x79AFC4,.12,{metalness:.05,transparent:true,opacity:.95}),
   glow:new THREE.MeshStandardMaterial({color:PAL.amber,emissive:PAL.amber,emissiveIntensity:.3}),
   beam:new THREE.MeshStandardMaterial({color:PAL.amber,emissive:PAL.amber,emissiveIntensity:.8,transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide}),
   inst:std(0xffffff,.75),instR:std(0xffffff,.9),
  };
  function canvasTex(sz,rep,draw){const c=document.createElement('canvas');c.width=c.height=sz;const x=c.getContext('2d');draw(x,sz);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}
  function grain(x,s,n,al,planks){x.fillStyle='#fff';x.fillRect(0,0,s,s);for(let i=0;i<n;i++){const y=rnd()*s;x.strokeStyle=`rgba(70,45,20,${al*(.25+rnd()*.75)})`;x.lineWidth=.5+rnd()*2;x.beginPath();x.moveTo(-4,y);for(let k=1;k<=8;k++)x.lineTo(k*s/8,y+Math.sin(k*1.3+i)*1.8);x.stroke();}
   for(let i=0;i<10;i++){x.fillStyle=`rgba(${rnd()<.5?'255,255,255':'60,40,20'},.06)`;x.fillRect(0,rnd()*s,s,4+rnd()*26);}
   if(planks){x.strokeStyle='rgba(50,30,15,.35)';x.lineWidth=2;for(let k=0;k<planks;k++){const y=k*s/planks;x.beginPath();x.moveTo(0,y);x.lineTo(s,y);x.stroke();const e=rnd()*s;x.beginPath();x.moveTo(e,y);x.lineTo(e,y+s/planks);x.stroke();}}}
  function speck(x,s,n,cols,sz){for(let i=0;i<n;i++){x.fillStyle=pick(cols);const w=sz*(.4+rnd());x.fillRect(rnd()*s,rnd()*s,w,w);}}
  const TX={
   cedar:canvasTex(512,.5,(x,s)=>grain(x,s,90,.35,0)),
   oak:canvasTex(512,.5,(x,s)=>grain(x,s,70,.22,8)),
   terra:canvasTex(256,.5,(x,s)=>{x.fillStyle='#fff';x.fillRect(0,0,s,s);speck(x,s,900,['rgba(120,60,30,.10)','rgba(255,255,255,.12)'],3);for(let i=0;i<6;i++){x.fillStyle='rgba(90,40,20,.08)';x.fillRect(0,i*s/6,s,2);}}),
   pave:canvasTex(512,.25,(x,s)=>{x.fillStyle='#fff';x.fillRect(0,0,s,s);speck(x,s,2500,['rgba(0,0,0,.05)','rgba(255,255,255,.2)','rgba(120,100,70,.06)'],3);x.strokeStyle='rgba(60,50,40,.2)';x.lineWidth=2;const u=s/4;for(let j=0;j<8;j++){const y=j*u/2;x.beginPath();x.moveTo(0,y);x.lineTo(s,y);x.stroke();for(let i=0;i<5;i++){const xx=i*u+(j%2)*u/2;x.beginPath();x.moveTo(xx,y);x.lineTo(xx,y+u/2);x.stroke();}}}),
   grass:canvasTex(512,1/8,(x,s)=>{x.fillStyle='#fff';x.fillRect(0,0,s,s);speck(x,s,9000,['rgba(40,70,20,.10)','rgba(255,255,220,.14)','rgba(90,110,40,.10)'],4);for(let i=0;i<40;i++){const px=rnd()*s,py=rnd()*s,rr=20+rnd()*60,g=x.createRadialGradient(px,py,0,px,py,rr);g.addColorStop(0,rnd()<.5?'rgba(60,90,30,.12)':'rgba(255,250,210,.12)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(px-rr,py-rr,rr*2,rr*2);}}),
  };
  TX.lawn=TX.grass.clone();TX.lawn.repeat.set(.25,.25);TX.lawn.needsUpdate=true;
  M.cedar.map=TX.cedar;M.cedarDk.map=TX.cedar;M.oak.map=TX.oak;M.terra.map=TX.terra;M.stone.map=TX.pave;M.stoneDk.map=TX.pave;M.path.map=TX.pave;M.grass.map=TX.grass;M.green.map=TX.lawn;
  M.cedar.color.set(0xC2925E);M.oak.color.set(0xE8CCA4);
  // 星空テクスチャ
  function starTex(){const c=document.createElement('canvas');c.width=2048;c.height=1024;const x=c.getContext('2d');
   const g=x.createLinearGradient(0,0,0,1024);g.addColorStop(0,'#0E2147');g.addColorStop(.6,'#1D4A86');g.addColorStop(1,'#5D93C4');x.fillStyle=g;x.fillRect(0,0,2048,1024);
   for(let i=0;i<14;i++){const px=rnd()*2048,py=rnd()*700,r=120+rnd()*260,gg=x.createRadialGradient(px,py,0,px,py,r);gg.addColorStop(0,pick(['rgba(140,120,220,.35)','rgba(120,190,230,.3)','rgba(242,206,145,.18)']));gg.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=gg;x.fillRect(px-r,py-r,2*r,2*r);}
   for(let i=0;i<2600;i++){const s=rnd();x.fillStyle=s>.97?'#F2CE91':'#fff';x.globalAlpha=.4+rnd()*.6;x.fillRect(rnd()*2048,rnd()*1024,s>.95?3:s>.8?2:1,s>.95?3:s>.8?2:1);}
   x.globalAlpha=.55;x.strokeStyle='#F2CE91';x.lineWidth=1.5;for(let k=0;k<9;k++){let px=rnd()*2048,py=80+rnd()*500;x.beginPath();x.moveTo(px,py);for(let j=0;j<4;j++){px+=(rnd()-.5)*160;py+=(rnd()-.5)*110;x.lineTo(px,py);x.fillStyle='#fff';x.fillRect(px-2,py-2,4,4);}x.stroke();}
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
  const ST=starTex();
  M.dome=new THREE.MeshStandardMaterial({map:ST,emissiveMap:ST,emissive:0xffffff,emissiveIntensity:.45,transparent:true,opacity:.93,side:THREE.DoubleSide,roughness:.15});
  function textTex(a,b,{w=1024,h=256,bg=null,fg='#F4F0E8',size=118}={}){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');if(bg){x.fillStyle=bg;x.fillRect(0,0,w,h);}
   x.fillStyle=fg;x.textAlign='center';x.textBaseline='middle';x.font=`700 ${size}px "Zen Kaku Gothic New"`;x.fillText(a,w/2,b?h*.4:h/2);if(b){x.font=`500 ${size*.42}px "Zen Kaku Gothic New"`;x.fillText(b,w/2,h*.8);}
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}

  const WALK=[],COLL=[],WATER=[];
  function add(p,geo,mat,o={}){const m=new THREE.Mesh(geo,mat);m.castShadow=o.cast!==false&&mat!==M.glass&&mat!==M.water;m.receiveShadow=true;if(o.walk)WALK.push(m);if(o.coll)COLL.push(m);if(o.water)WATER.push(m);p.add(m);return m;}
  function sweep(n,f){const rows=[];for(let i=0;i<=n;i++){const s=f(i/n),sb=Math.sin(s.b*D),cb=-Math.cos(s.b*D);
   rows.push([[s.ri*sb,s.yt,s.ri*cb],[s.ro*sb,s.yt,s.ro*cb],[s.ro*sb,s.yb,s.ro*cb],[s.ri*sb,s.yb,s.ri*cb]]);}
   const p=[],uv=[],ix=[];let v=0;const dist=(A,B)=>Math.hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2]);
   for(let k=0;k<4;k++){const k2=(k+1)%4,base=v;let acc=0;for(let i=0;i<=n;i++){const A=rows[i][k],B=rows[i][k2];if(i)acc+=dist(A,rows[i-1][k]);p.push(...A,...B);uv.push(acc,0,acc,dist(A,B));v+=2;}for(let i=0;i<n;i++){const a=base+i*2;ix.push(a,a+2,a+1,a+1,a+2,a+3);}}
   for(const i of [0,n]){const b=v;rows[i].forEach(q=>{p.push(...q);uv.push(q[0],q[2]);});v+=4;ix.push(b,b+1,b+2,b,b+2,b+3);}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;}
  const ring=(ri,ro,yb,yt,b0=0,b1=360)=>sweep(Math.max(3,Math.ceil(Math.abs(b1-b0)/2)),t=>({b:b0+(b1-b0)*t,ri,ro,yb,yt}));
  const disc=(r,y,seg=96)=>{const g=new THREE.CircleGeometry(r,seg);const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*2*r,u.getY(i)*2*r);g.rotateX(-Math.PI/2);g.translate(0,y,0);return g;};
  function arcs(gaps){if(!gaps.length)return[[0,360]];gaps=[...gaps].sort((a,b)=>a[0]-b[0]);const s=[];for(let i=0;i<gaps.length;i++){const a=gaps[i][1],b=i+1<gaps.length?gaps[i+1][0]:gaps[0][0]+360;if(b>a)s.push([a,b]);}return s;}
  const _q=new THREE.Quaternion(),_e=new THREE.Euler(),_p=new V3(),_s=new V3();
  const m4=(x,y,z,ry=0,sx=1,sy=1,sz=1,rx=0,rz=0)=>{_e.set(rx,ry,rz,'YXZ');_q.setFromEuler(_e);return new THREE.Matrix4().compose(_p.set(x,y,z),_q,_s.set(sx,sy,sz));};
  function inst(p,geo,items,o={}){const im=new THREE.InstancedMesh(geo,o.mat||M.inst,items.length);const col=new THREE.Color();
   items.forEach((it,i)=>{im.setMatrixAt(i,it.m);im.setColorAt(i,col.set(it.c??0xffffff));});im.castShadow=o.cast!==false;im.receiveShadow=true;
   if(o.coll)COLL.push(im);if(o.walk)WALK.push(im);p.add(im);return im;}
  const boxUp=(w,h,d)=>new THREE.BoxGeometry(w,h,d).translate(0,h/2,0);
  const cylUp=(r,seg=10)=>new THREE.CylinderGeometry(r,r,1,seg).translate(0,.5,0);
  function stairArc(p,ri,ro,ba,bb,y0,y1,n){for(let i=0;i<n;i++){const a=ba+(bb-ba)*i/n,b=ba+(bb-ba)*(i+1)/n,y=y0+(y1-y0)*(i+1)/n;add(p,ring(ri,ro,y-.25,y,Math.min(a,b),Math.max(a,b)),M.oak,{walk:1});add(p,ring(ri,ro,y-.04,y,Math.min(a,b),Math.min(a,b)+.25),M.glow,{cast:false});}}
  function rail(p,r,y,b0,b1,h=1.1){add(p,ring(r-.05,r+.05,y,y+h,b0,b1),M.glass,{coll:1});add(p,ring(r-.08,r+.08,y+h,y+h+.07,b0,b1),M.glow,{cast:false});}
  function tubeAlong(p,pts,rad,mat){return add(p,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),Math.max(16,pts.length*2),rad,5),mat,{cast:false});}
  const TREES=[];const GREENS=[0x67865B,0x7A9A5E,0x5C7B52,0x8BA867,0x6F8F55],SAKURA=[0xEBC3CF,0xF0D0DA,0xE2B2C2];
  function tree(x,z,o={}){TREES.push({x,z,y:o.y??0,h:o.h??(5+rnd()*3),r:o.r??(2.4+rnd()*1.4),c:o.c??pick(o.sakura?SAKURA:GREENS)});}
  /* ───────────── 建築B ｜ SchoolPark Nexus（原点 0,0） ───────────── */
  const NX={R:40,atr:22,ramp:[22,26.5],shelf:29.4,BS:200,floors:[0,5,10,15],roof:20,domeTop:32,wings:[{b:315,n:'LEARN',j:'学ぶ',g:'SCHOOL'},{b:45,n:'WORK',j:'つくる',g:'SCHOOL'},{b:135,n:'PLAY',j:'遊ぶ',g:'PARK'},{b:225,n:'CONNECT',j:'つながる',g:'PARK'}]};
  /* Emu: 周辺4棟の札に、新しい3ギルドを添える（LEARN・WORK→SCHOOL、PLAY・CONNECT→PARK。SOCIETY は特定の棟に閉じず中央と4F） */
  const pods=[];let starCol=null;
  function buildNexus(){const g=new THREE.Group();scene.add(g);
   add(g,disc(86,.03),M.stone,{walk:1,cast:false});
   add(g,ring(76,84,.03,.07),M.path,{walk:1,cast:false});
   add(g,disc(40,.08),M.oak,{walk:1,cast:false});
   for(const r of [6.5,9.5]) add(g,ring(r-.1,r+.1,.08,.12),M.glow,{cast:false});
   // 環状スロープ（1回転＝1層, 勾配3.3%）
   const [R0,R1]=NX.ramp,BS=NX.BS;
   for(let f=0;f<3;f++){const base=f*5;
    add(g,sweep(240,t=>{const yt=base+5*t;return{b:BS+360*t,ri:R0,ro:R1,yt,yb:(f===0&&yt<2.6)?0:yt-.55}}),M.oak,{walk:1});
    add(g,sweep(240,t=>{const y=base+5*(3+347*t)/360;return{b:BS+3+347*t,ri:R0-.05,ro:R0+.05,yb:y,yt:y+1.1}}),M.glass,{coll:1});
    const pts=[];for(let i=0;i<=120;i++){const t=i/120,b=BS+3+347*t,[x,z]=pol(R0,b);pts.push(new V3(x,base+5*(3+347*t)/360+1.14,z));}
    tubeAlong(g,pts,.07,M.glow);
    const ptsB=[];for(let i=0;i<=120;i++){const t=i/120,[x,z]=pol(R0+.3,BS+360*t);ptsB.push(new V3(x,base+5*t-.6,z));}
    if(f>0||true) tubeAlong(g,ptsB,.05,M.glow);
   }
   // 各階ギャラリー床
   for(const y of [5,10,15]){add(g,ring(R1,40,y-.6,y),M.oak,{walk:1});
    const gaps=[[192,208]];if(y===5)gaps.push([212,238]);arcs(gaps).forEach(([a,b])=>rail(g,R1,y,a,b));}
   // 外周ガラス（1F：南エントランス＋4棟方向の出入口／4F：空中ブリッジ開口）
   const WB=NX.wings.map(w=>w.b);
   arcs([[166,194],...WB.map(b=>[b-3,b+3])]).forEach(([a,b])=>add(g,ring(39.4,39.6,0,4.4,a,b),M.glass,{coll:1}));
   add(g,ring(39.4,39.6,4.4,14.4),M.glass,{coll:1});
   arcs(WB.map(b=>[b-4.5,b+4.5])).forEach(([a,b])=>add(g,ring(39.4,39.6,14.4,19.4,a,b),M.glass,{coll:1}));
   const mull=[];for(let i=0;i<96;i++){const b=i*3.75;if(b>166&&b<194)continue;const[x,z]=pol(39.5,b);mull.push({m:m4(x,0,z,Math.PI-b*D,1,1,1),c:PAL.oak});}
   inst(g,boxUp(.14,19.4,.3),mull);
   // 頁ルーバー（本のページの外観）
   const fins=[];for(let i=0;i<96;i++){const b=i*3.75+1.875;if(b>163&&b<197)continue;if(WB.some(w=>Math.abs(b-w)<4))continue;
    const d=b-180,ad=Math.abs(d);let yaw=.22*Math.sin(b*3*D);if(ad<44)yaw+=Math.sign(d)*(1-(ad-17)/27)*.55;
    const h=20.4+1.6*Math.sin(b*2*D+.6),[x,z]=pol(41.5,b);fins.push({m:m4(x,0,z,Math.PI-b*D+yaw,1,h,1),c:pick([0xB66D4C,0xC27B58,0xA9603F,0xBE7452])});}
   inst(g,boxUp(.38,1,3),fins,{coll:1});
   for(const s of [-1,1]){const b=180+s*18,[x,z]=pol(45,b);const m=add(g,boxUp(.7,24,10),M.terra,{coll:1});m.position.set(x,0,z);m.rotation.y=Math.PI-b*D-s*.55;}
   add(g,ring(36,47,4.7,5.3,162,198),M.cedar);
   // 柱
   const colI=[],colO=[];for(let i=0;i<16;i++){const b=i*22.5,[x,z]=pol(NX.shelf+.2,b);colI.push({m:m4(x,0,z,0,1,20,1),c:PAL.oak});}
   for(let i=0;i<32;i++){const b=i*11.25+5.6,[x,z]=pol(38.4,b);colO.push({m:m4(x,0,z,0,1,20,1),c:PAL.oak});}
   inst(g,cylUp(.45,14),colI,{coll:1});inst(g,cylUp(.35,12),colO,{coll:1});
   // 360°円形書架（16ベイ×4層）
   const books=[],BC=[0xB88A59,0xB66D4C,0x142D54,0x67865B,0xE3C69E,0xF4F0E8,0xF2CE91,0x8E6644,0x3E5F8A,0xC9A77A];
   for(const y of NX.floors)for(let i=0;i<16;i++){const a=i*22.5+4,b=i*22.5+18.5;
    add(g,ring(NX.shelf-.1,NX.shelf+.3,y,y+3.5,a,b),M.oak,{coll:1});
    add(g,ring(NX.shelf-.6,NX.shelf+.3,y+3.5,y+3.62,a,b),M.cedar);
    for(let k=0;k<5;k++)for(let j=0;j<7;j++){const bb=a+(j+.5)*(b-a)/7,[x,z]=pol(NX.shelf-.32,bb);books.push({m:m4(x,y+.3+k*.64,z,Math.PI-bb*D,1+rnd()*.25,.4+rnd()*.12,1),c:pick(BC)});}}
   inst(g,boxUp(1.15,1,.42),books,{cast:false});
   // 家具（2F読書席・3Fプロジェクト卓・4Fラウンジ）
   const tab=[];for(const y of [5,10,15])for(let i=0;i<24;i++){const b=i*15+7.5;if(b>185&&b<215)continue;const[x,z]=pol(34.5,b);tab.push({m:m4(x,y,z,Math.PI-b*D,y===10?3.2:2.2,1,1.2),c:y===15?PAL.cedar:PAL.oak});}
   inst(g,boxUp(1,.75,1),tab);
   add(g,ring(31,33,0,1.1,140,165),M.cedar); add(g,ring(31,33,0,1.1,250,280),M.cedar);
   // 屋根・放射状木製ルーバー・屋上
   add(g,ring(21.6,43,19.4,20.4),M.stoneDk);add(g,ring(42.8,43.5,19.1,20.7),M.cedar);add(g,ring(30,41.5,20.4,20.55),M.green,{cast:false});
   const beams=[];for(let i=0;i<64;i++){const b=i*5.625,[x,z]=pol(31,b);beams.push({m:m4(x,18.5,z,Math.PI-b*D,1,1,1),c:PAL.cedar});}
   inst(g,boxUp(.35,.9,18),beams);
   // 青いドーム（R=26.17, 中心y=5.83, 頂部32m）
   const DR=26.167,DC=5.833,th=Math.acos((20-DC)/DR);
   add(g,new THREE.SphereGeometry(DR,96,32,0,Math.PI*2,0,th).translate(0,DC,0),M.dome,{cast:false});
   for(let i=0;i<32;i++){const b=i*11.25,pts=[];for(let k=0;k<=20;k++){const a=th*k/20,r=(DR-.15)*Math.sin(a),[x,z]=pol(r,b);pts.push(new V3(x,DC+(DR-.15)*Math.cos(a),z));}tubeAlong(g,pts,.16,M.cedar);}
   for(const [r,y,t] of [[22,20.1,.45],[3,31.85,.3],[13.5,29.0,.2]]){const tg=new THREE.TorusGeometry(r,t,8,128);tg.rotateX(Math.PI/2);tg.translate(0,y,0);add(g,tg,M.cedar);}
   // 知恵の樹
   add(g,ring(4.2,5.4,0,.6),M.oak,{walk:1});add(g,disc(4.2,.55),M.green,{cast:false});
   add(g,new THREE.CylinderGeometry(.9,1.7,11,14).translate(0,6,0),M.bark,{coll:1});
   for(let i=0;i<6;i++){const a=i*60+15,bg=new THREE.CylinderGeometry(.25,.55,6,8).translate(0,3,0);const m=add(g,bg,M.bark);m.position.set(0,9,0);m.rotation.set(0,a*D,.75);}
   const crown=[];for(let i=0;i<14;i++){const a=rnd()*360,r=rnd()*6,[x,z]=pol(r,a);const s=3+rnd()*2.2;crown.push({m:m4(x,13+rnd()*4.5,z,rnd()*6,s,s*.75,s),c:pick(GREENS)});}
   inst(g,new THREE.IcosahedronGeometry(1,1),crown,{mat:M.instR});
   const lp=[];for(let i=0;i<500;i++){const a=rnd()*360,r=Math.sqrt(rnd())*8.5,[x,z]=pol(r,a);lp.push(x,11.5+rnd()*8,z);}
   const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));
   const leaves=new THREE.Points(lg,new THREE.PointsMaterial({color:PAL.amber,size:.32,transparent:true,opacity:.95}));g.add(leaves);
   // 多目的大階段（10段×0.5m, 方位205–245°）
   for(let i=0;i<10;i++){const r=10+1.2*i,y=.5*(i+1);add(g,ring(r,22,0,y,205,245),M.oak,{walk:1});add(g,ring(r-.02,r+.05,y-.07,y-.02,205,245),M.glow,{cast:false});}
   add(g,ring(22,26.5,4.45,5,213,237),M.oak,{walk:1});
   /* Emu: 踊り場の両端の手すり（方位212.6°・237.4°、R22–26.5）はスロープの2周目（2F→3F）を横切ってふさいでいた
     （設計の検証も 1F→2F と 3F→4F だけ）。2周目は踊り場と同じ高さ（+5.2〜5.5m）を通るので落ちる段差は無い。外す */
   // 光の柱・ブリッジ・星空デッキ（SKY層 +24m）
   add(g,ring(15,22.2,14.5,15,195,205),M.oak,{walk:1});
   const [cx,cz]=pol(14,200);const col=add(g,new THREE.CylinderGeometry(1.4,1.4,9.5,32,1,true).translate(cx,19.6,cz),M.beam,{cast:false});starCol={x:cx,z:cz};
   add(g,ring(9,13.6,23.5,24),M.oak,{walk:1});rail(g,13.6,24,0,360);rail(g,9,24,0,360);
   // 浮遊読書ポッド
   const podGeo=new THREE.SphereGeometry(2.3,28,18).scale(1,.8,1),bowl=new THREE.SphereGeometry(2.33,28,10,0,Math.PI*2,Math.PI*.55,Math.PI*.45).scale(1,.8,1),ringG=new THREE.TorusGeometry(2.35,.08,6,48).rotateX(Math.PI/2);
   [[30,17.5],[90,20],[140,18.2],[260,21],[315,18.6],[350,22]].forEach(([b,y],i)=>{const[x,z]=pol(16,b);const p=new THREE.Group();p.position.set(x,y,z);g.add(p);
    add(p,podGeo,M.glass);add(p,bowl,M.cedar);add(p,ringG,M.glow,{cast:false});add(p,new THREE.CylinderGeometry(1.4,1.4,.4,20).translate(0,-.9,0),M.oak);pods.push({o:p,y,ph:i*1.3});});
   // 周辺4棟（LEARN / WORK / PLAY / CONNECT）
   const lou=[],wcol=[];
   const wtab=[];
   for(const w of NX.wings){const b0=w.b-28,b1=w.b+28,HA=[b0+1.5,b0+14],HB=[b1-14,b1-1.5],SR=56.7;
    const wall=(r,y0,y1,gap)=>(gap?[[b0,w.b-3],[w.b+3,b1]]:[[b0,b1]]).forEach(([a,b])=>add(g,ring(r-.1,r+.1,y0,y1,a,b),M.glass,{coll:1}));
    wall(52.3,0,4.5,1);wall(52.3,4.5,14.2);wall(71.7,0,4.5,1);wall(71.7,4.5,14.2);
    for(const b of [b0,b1])add(g,ring(52.3,71.7,0,14.2,b-.12,b+.12),M.glass,{coll:1});
    const slab=(yb,yt,H,mat,ri=52,ro=72)=>{add(g,ring(SR,ro,yb,yt,b0,b1),mat,{walk:1});const lo=H[0]<w.b;add(g,ring(ri,SR,yb,yt,lo?H[1]:b0,lo?b1:H[0]),mat,{walk:1});rail(g,SR+.1,yt+(yt===15?.08:0),H[0],H[1]);};
    slab(4.5,5,HA,M.oak);slab(9.5,10,HB,M.oak);slab(14.2,15,HA,M.cedar,51.5,72.5);
    add(g,ring(SR,71,15,15.08,b0+1,b1-1),M.green,{walk:1,cast:false});add(g,ring(53,SR,15,15.08,HA[1],b1-1),M.green,{walk:1,cast:false});
    stairArc(g,52.6,56.4,b0+2,b0+14,0,5,20);stairArc(g,52.6,56.4,b1-2,b1-14,5,10,20);stairArc(g,52.6,56.4,b0+2,b0+14,10,15,20);
    for(const y of [0,5,10])for(let k=0;k<7;k++){const bb=b0+19+k*3.4;if(Math.abs(bb-w.b)<4)continue;const[x,z]=pol(63,bb);wtab.push({m:m4(x,y,z,Math.PI-bb*D,2.6,1,1.1),c:PAL.oak});}
    rail(g,72.5,15.08,b0,b1);
    [[b0,w.b-4],[w.b+4,b1]].forEach(([a,b])=>rail(g,51.5,15.08,a,b));
    for(let bb=b0;bb<=b1+.01;bb+=1.1){if(Math.abs(bb-w.b)<3)continue;const[x,z]=pol(72.9,bb);lou.push({m:m4(x,0,z,Math.PI-bb*D,1,1,1),c:pick([0xB88A59,0xAE8050,0xC29462])});}
    for(let bb=b0+2;bb<=b1;bb+=4){for(const r of [52,72]){const[x,z]=pol(r,bb);wcol.push({m:m4(x,0,z,0,1,14.2,1),c:PAL.cedar});}}
    const sg=new THREE.PlaneGeometry(12,3.2),sm=new THREE.MeshStandardMaterial({map:textTex(w.n,w.j+' · '+w.g+' Guild',{bg:'#142D54'}),roughness:.6});
    const[x,z]=pol(73.6,w.b);const s=new THREE.Mesh(sg,sm);s.position.set(x,11.6,z);s.rotation.y=Math.PI-w.b*D+Math.PI;s.rotation.y=-w.b*D+Math.PI;g.add(s);
    for(let k=0;k<8;k++){const bb=b0+4+k*6.5;if(Math.abs(bb-w.b)<6)continue;for(const r of [56,68]){if(r===56&&bb<b0+16)continue;const[x2,z2]=pol(r,bb);tree(x2,z2,{y:15.08,h:3.4,r:1.8});}}
   }
   inst(g,boxUp(.12,13.8,.55),lou);inst(g,boxUp(1,.75,1),wtab);inst(g,cylUp(.3,8),wcol,{coll:1});
   // 環状屋上庭園（ギャップ部デッキ）＋ 外周園路
   for(const c of [0,90,180,270]){add(g,ring(56,68,14.2,15,c-17.5,c+17.5),M.cedar,{walk:1});rail(g,56,15,c-17,c+17);if(c===180)rail(g,68,15,c-17,c+17);if(c===90||c===270){rail(g,68,15,c-17,c-5);rail(g,68,15,c+5,c+17);}
    const sp=[];for(let bb=c-14;bb<=c+14;bb+=7)for(const r of [57,67]){const[x,z]=pol(r,bb);sp.push({m:m4(x,0,z,0,1,14.2,1),c:PAL.cedar});}inst(g,cylUp(.5,10),sp);}
   add(g,ring(60.5,63.5,15.06,15.14),M.path,{walk:1,cast:false});
   // 都市展望デッキ（北）
   add(g,ring(68,80,14.4,15,-8,8),M.cedar,{walk:1});for(let i=0;i<3;i++)add(g,ring(72+2*i,80,15,15+.5*(i+1),-7,7),M.oak,{walk:1});rail(g,80,16.5,-8,8);
   [[-8.2,-7.8],[7.8,8.2]].forEach(([a,b])=>add(g,ring(68,80,15,16.1,a,b),M.glass,{coll:1}));
   // 庭園大階段（東西：地上 ↔ +15m）
   const gs=[],gw=[];for(const b of [90,270])for(let i=0;i<60;i++){const rr=68.35+.7*i,top=15*(1-(i+.5)/60),[x,z]=pol(rr,b);gs.push({m:m4(x,0,z,Math.PI-b*D,8,top,.7),c:pick([0xE3C69E,0xDCC096,0xE8CFA8])});
    for(const s of [-4.3,4.3]){const tx=Math.cos(b*D)*s,tz=Math.sin(b*D)*s;gw.push({m:m4(x+tx,0,z+tz,Math.PI-b*D,.5,top+1.1,.7),c:0xC2925E});}}
   inst(g,boxUp(1,1,1),gs,{walk:1});inst(g,boxUp(1,1,1),gw,{coll:1});
   // 空中ブリッジ（4F ↔ 屋上庭園）
   for(const b of WB){const[x,z]=pol(46.5,b),br=new THREE.Group();br.position.set(x,0,z);br.rotation.y=Math.PI-b*D;g.add(br);
    add(br,new THREE.BoxGeometry(6,.6,13).translate(0,14.7,0),M.oak,{walk:1});
    for(const s of [-3,3]){add(br,new THREE.BoxGeometry(.1,1.1,13).translate(s,15.55,0),M.glass,{coll:1});add(br,new THREE.BoxGeometry(.14,.08,13).translate(s,16.13,0),M.glow,{cast:false});}}
   for(let a=0;a<360;a+=8){if([0,90,135,180,270].some(s=>Math.abs(((a-s+540)%360)-180)<10))continue;const[x,z]=pol(94+rnd()*10,a+rnd()*3);tree(x,z);}
   return{leaves};
  }

  /* ───────────── 建築A ｜ SchoolPark Folia（原点 FA） ───────────── */
  function bladeGeo(b,H){const n=30,P=[[53,0],[50,H*.95],[41,H*1.12],[33.5,10.6]];
   const bez=t=>{const u=1-t,k=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];return[0,1].map(j=>k[0]*P[0][j]+k[1]*P[1][j]+k[2]*P[2][j]+k[3]*P[3][j]);};
   const sb=Math.sin(b*D),cb=-Math.cos(b*D),tx=Math.cos(b*D),tz=Math.sin(b*D),pos=[],ix=[],ridge=[];
   for(let i=0;i<=n;i++){const t=i/n,[r,y]=bez(t),[r2,y2]=bez(Math.min(1,t+.01)),[r1,y1]=bez(Math.max(0,t-.01));let dr=r2-r1,dy=y2-y1,L=Math.hypot(dr,dy);const nr=dy/L,ny=-dr/L;
    const w=.7+4.6*Math.pow(Math.sin(Math.PI*t*.86),.85),d=1.5*Math.sin(Math.PI*t);
    const C=[r*sb,y,r*cb],K=[C[0]+sb*nr*d,C[1]+ny*d,C[2]+cb*nr*d];
    pos.push(C[0]-tx*w/2,C[1],C[2]-tz*w/2,...K,C[0]+tx*w/2,C[1],C[2]+tz*w/2);ridge.push(new V3(...K));
    if(i<n){const a=i*3,c=a+3;ix.push(a,c,a+1,a+1,c,c+1,a+1,c+1,a+2,a+2,c+1,c+2);}}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();return{g,ridge};}
  function buildFolia(){const g=new THREE.Group();g.position.copy(FA);scene.add(g);
   add(g,disc(54,.04),M.stone,{walk:1,cast:false});add(g,disc(16.4,.09),M.oak,{walk:1,cast:false});add(g,ring(16.4,44,.04,.09,0,360),M.oak,{walk:1,cast:false});
   // 年輪の書院（リング棟 2層）
   add(g,ring(22,34,4.5,5),M.oak,{walk:1});add(g,ring(16,22,4.5,5,100,416),M.oak,{walk:1});rail(g,22,5,56,98);stairArc(g,17,21.5,58,100,0,5,20);
   add(g,ring(15.5,34.6,9.3,10),M.cedar,{walk:1});add(g,ring(17,33,10,10.1),M.green,{walk:1,cast:false});add(g,ring(23.5,26.5,10.1,10.16),M.path,{walk:1,cast:false});
   arcs([[100,210],[328,342]]).forEach(([a,b])=>rail(g,34.6,10.16,a,b));rail(g,15.5,10.16,0,360);
   arcs([[-8,8],[100,210]]).forEach(([a,b])=>add(g,ring(33.6,33.8,0,4.5,a,b),M.glass,{coll:1}));
   arcs([[100,210]]).forEach(([a,b])=>add(g,ring(33.6,33.8,4.5,9.3,a,b),M.glass,{coll:1}));
   arcs([[170,190]]).forEach(([a,b])=>add(g,ring(16.3,16.5,0,4.5,a,b),M.glass,{coll:1}));add(g,ring(16.3,16.5,4.5,9.3),M.glass);
   const cols=[];for(let b=5;b<360;b+=10){const[x,z]=pol(34.1,b);cols.push({m:m4(x,0,z,0,1,9.3,1),c:PAL.cedar});}for(let b=0;b<360;b+=15){const[x,z]=pol(16,b);cols.push({m:m4(x,0,z,0,1,9.3,1),c:PAL.cedar});}
   inst(g,cylUp(.32,10),cols,{coll:1});
   const st=[];for(const y of [0,5])for(let b=5;b<360;b+=10){if((b>160&&b<200)||b<12||b>348||(b>50&&b<(y?140:108)))continue;const[x,z]=pol(25,b);st.push({m:m4(x,y,z,Math.PI-b*D,1,1,1),c:pick([0xE3C69E,0xD9B98C,0xCFAE80])});}
   inst(g,boxUp(.55,2.3,6.5),st,{coll:1});
   // 杜の中庭：放射状集成材の傘屋根＋オキュラス
   const cb=[],a=Math.atan2(6,11);for(let i=0;i<48;i++){const b=i*7.5,[x,z]=pol(10.5,b);cb.push({m:m4(x,12.6,z,Math.PI-b*D,1,1,1,a),c:pick([0xB88A59,0xC29462])});}
   inst(g,new THREE.BoxGeometry(.32,.7,12.6),cb);
   add(g,new THREE.CylinderGeometry(5,16,6,64,1,true).translate(0,13,0),M.glass);
   add(g,new THREE.TorusGeometry(5,.3,8,64).rotateX(Math.PI/2).translate(0,16,0),M.cedar);
   add(g,ring(2.6,3.4,0,.5),M.oak,{walk:1});tree(0,0,{y:.5,h:8,r:4.2});
   // 頁の大屋根ホール（Page Hall）＋折板木造シェル12枚
   add(g,ring(33.6,44.6,11.4,12,100,210),M.oak);
   arcs([[150,170],[210,460]]).forEach(([a,b])=>{if(b>210&&a>=210)return;add(g,ring(43.9,44.1,0,11.4,a,b),M.glass,{coll:1});});
   for(const b of [100,210])add(g,ring(34,44,0,11.4,b-.15,b+.15),M.glass,{coll:1});
   const fm=[];for(let k=0;k<12;k++){const b=104+k*9.3,H=14+8*Math.sin(Math.PI*(k+.5)/12),{g:bg,ridge}=bladeGeo(b,H);
    const mat=k%2?M.cedar:new THREE.MeshStandardMaterial({color:0xC29462,roughness:.68,side:THREE.DoubleSide});add(g,bg,mat);tubeAlong(g,ridge,.09,M.glow);}
   // 温室ポッド（画像2の硝子パビリオン）
   const[gx,gz]=pol(39,128);add(g,new THREE.CylinderGeometry(3.6,3.6,3,36,1,true).translate(gx,1.5,gz),M.glass);add(g,new THREE.SphereGeometry(3.6,36,12,0,Math.PI*2,0,Math.PI/2).scale(1,.5,1).translate(gx,3,gz),M.glass);add(g,ring(3.5,3.8,0,.3).translate(gx,0,gz),M.cedar);
   // 曲線テラス棟（西）＋サイン
   add(g,ring(40.3,49.7,0,4.6,228,330),M.glass,{coll:1});add(g,ring(39.5,50.5,4.6,5.2,226,332),M.oak,{walk:1});add(g,ring(41,49,5.2,5.28,230,328),M.green,{walk:1,cast:false});
   rail(g,50.5,5.2,226,236);rail(g,50.5,5.2,246,332);rail(g,39.5,5.2,226,236);rail(g,39.5,5.2,246,332);
   const tl=[];for(let b=228;b<=330;b+=1.2){const[x,z]=pol(50.2,b);tl.push({m:m4(x,0,z,Math.PI-b*D,1,1,1),c:pick([0xB88A59,0xAE8050])});}inst(g,boxUp(.12,4.5,.5),tl);
   {const[x,z]=pol(50.9,238);const s=new THREE.Mesh(new THREE.PlaneGeometry(10,2.5),new THREE.MeshStandardMaterial({map:textTex('School Park','LEARN · WORK · PLAY · CONNECT',{bg:'#8E6644',fg:'#F4F0E8'}),roughness:.6}));s.position.set(x,2.2,z);s.rotation.y=-238*D+Math.PI;g.add(s);}
   // 回遊スロープ（地上→テラス屋上→リング屋上庭園）
   add(g,sweep(90,t=>({b:340-100*t,ri:50.5,ro:54.5,yt:5*t+.05,yb:Math.max(0,5*t-.5)})),M.oak,{walk:1});
   add(g,sweep(90,t=>({b:340-100*t,ri:54.45,ro:54.55,yb:5*t+.05,yt:5*t+1.15})),M.glass,{coll:1});
   add(g,sweep(80,t=>({b:240+95*t,ri:34.6,ro:39.4,yt:5.2+4.8*t,yb:4.7+4.8*t})),M.oak,{walk:1});
   add(g,sweep(80,t=>({b:244+91*t,ri:39.35,ro:39.45,yb:5.2+4.8*(4+91*t)/95,yt:6.3+4.8*(4+91*t)/95})),M.glass,{coll:1});
   // 水辺：ラグーン・コンパス広場・水辺階段・アーチ橋
   add(g,ring(56,104,.03,.07,110,250),M.water,{water:1,cast:false});add(g,ring(54,56,0,.25,108,252),M.stone,{walk:1});
   const pz=new THREE.Group();pz.position.set(0,0,74);g.add(pz);
   add(pz,new THREE.CylinderGeometry(13,13.4,.5,72).translate(0,.25,0),M.stone,{walk:1});
   for(const r of [4,8,11.5])add(pz,ring(r-.1,r+.1,.5,.54),M.glow,{cast:false});
   for(let i=0;i<8;i++){const m=add(pz,new THREE.BoxGeometry(.18,.05,i%2?5:8).translate(0,.53,0),M.glow,{cast:false});m.rotation.y=i*Math.PI/4;}
   rail(pz,13.2,.5,20,160);rail(pz,13.2,.5,200,340);
   add(g,new THREE.BoxGeometry(6,.5,10).translate(0,.25,57.5),M.stone,{walk:1});
   for(let i=0;i<5;i++)add(g,ring(48+1.3*i,49.3+1.3*i,0,.9-.18*i,118,148),M.stone,{walk:1});
   const A0=new V3(12.5,0,73),A1=new V3(86,0,58),N=18,bp=[];for(let i=0;i<=N;i++){const t=i/N,p=A0.clone().lerp(A1,t);p.y=.5+3*Math.sin(Math.PI*t);bp.push(p);}
   for(let i=0;i<N;i++){const p=bp[i],q=bp[i+1],mid=p.clone().add(q).multiplyScalar(.5),L=p.distanceTo(q)+.08;const m=add(g,new THREE.BoxGeometry(4.6,.35,L),M.oak,{walk:1});m.position.copy(mid).y-=.17;m.lookAt(q.x,q.y-.17,q.z);}
   for(const s of [-2.3,2.3]){const dir=A1.clone().sub(A0).normalize(),nx=-dir.z*s,nz=dir.x*s;tubeAlong(g,bp.map(p=>new V3(p.x+nx,p.y+1.05,p.z+nz)),.06,M.glow);}
   // 植栽
   for(let b=222;b<=345;b+=8){const[x,z]=pol(52+rnd()*1.5,b);tree(FA.x+x,FA.z+z,{sakura:1,h:4.5,r:3});}
   for(let b=250;b<=320;b+=14){const[x,z]=pol(45,b);tree(FA.x+x,FA.z+z,{y:5.28,h:3,r:2,sakura:b%28<14});}
   for(let b=0;b<360;b+=24){if(b>150&&b<200)continue;const[x,z]=pol(29.5,b+6);tree(FA.x+x,FA.z+z,{y:10.1,h:2.8,r:1.6});}
   for(let b=95;b<=265;b+=6){const[x,z]=pol(110+rnd()*14,b);tree(FA.x+x,FA.z+z,{sakura:rnd()<.35});}
   for(let b=-60;b<=60;b+=9){const[x,z]=pol(60+rnd()*20,b);tree(FA.x+x,FA.z+z,{sakura:rnd()<.3});}
  }

  /* ───────────── 都市 ───────────── */
  function ribbon(pts,w,y,mat,o={}){const cv=new THREE.CatmullRomCurve3(pts.map(p=>new V3(p[0],0,p[1])));const n=Math.max(2,Math.ceil(cv.getLength()/4)),pos=[],ix=[];
   const uv=[],len=cv.getLength();for(let i=0;i<=n;i++){const p=cv.getPointAt(i/n),t=cv.getTangentAt(i/n),nx=-t.z,nz=t.x;pos.push(p.x+nx*w/2,y,p.z+nz*w/2,p.x-nx*w/2,y,p.z-nz*w/2);uv.push(0,i/n*len,w,i/n*len);if(i<n){const a=i*2;ix.push(a,a+2,a+1,a+1,a+2,a+3);}}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return add(scene,g,mat,{cast:false,...o});}
  function groundText(a,b,x,z,w,rot=0,fg='rgba(20,45,84,.75)'){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w/4),new THREE.MeshBasicMaterial({map:textTex(a,b,{fg}),transparent:true,depthWrite:false}));m.rotation.set(-Math.PI/2,0,rot);m.position.set(x,.3,z);scene.add(m);}
  function buildCity(){
   {const pg=new THREE.PlaneGeometry(4000,4000).rotateX(-Math.PI/2),u=pg.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*4000,u.getY(i)*4000);add(scene,pg,M.grass,{walk:1,cast:false});}
   // 学びの並木道（City Gate → Nexus）
   ribbon([[0,84],[0,470]],16,.05,M.path,{walk:1});ribbon([[0,86],[0,452]],1.4,.09,M.water,{water:1});
   for(const x of [-24,24])ribbon([[x,90],[x,460]],6,.05,M.path,{walk:1});
   for(let z=100;z<=450;z+=12)for(const x of [-12,12,-18.5,18.5])tree(x,z,{h:6,r:2.8});
   add(scene,disc(34,.06).translate(0,0,490),M.stone,{walk:1,cast:false});
   for(const s of [-1,1])add(scene,boxUp(1.4,12,1.4).translate(s*10,0,478),M.cedar,{coll:1});
   add(scene,new THREE.BoxGeometry(23,1.8,1.8).translate(0,12.6,478),M.cedar);
   {const s=new THREE.Mesh(new THREE.PlaneGeometry(14,2.2),new THREE.MeshStandardMaterial({map:textTex('SchoolPark City','学校より学べて、公園より楽しく、会社より稼げる場所',{bg:'#142D54',size:96}),roughness:.6}));s.position.set(0,10.2,479);g_add(s);}
   // 東西の学びの通り
   ribbon([[-480,0],[-86,0]],18,.05,M.path,{walk:1});ribbon([[86,0],[360,0]],14,.05,M.path,{walk:1});
   for(let x=-470;x<=-100;x+=14)for(const z of [-11,11])tree(x,z,{h:5.5,r:2.4});
   for(let x=100;x<=350;x+=14)for(const z of [-9,9])tree(x,z,{h:5.5,r:2.4});
   // Nexus → Folia 回遊路（コモンズパーク）
   ribbon([[60,60],[100,120],[150,165],[176,198]],7,.06,M.path,{walk:1});
   ribbon([[24,300],[80,300],[130,280],[166,250]],6,.06,M.path,{walk:1});
   const pond=add(scene,new THREE.CircleGeometry(1,64).scale(34,20,1).rotateX(-Math.PI/2).translate(88,.07,215),M.water,{water:1,cast:false});
   for(let i=0;i<110;i++){const x=30+rnd()*140,z=90+rnd()*250;if(Math.hypot((x-88)/38,(z-215)/24)<1)continue;if(Math.hypot(x-FA.x,z-FA.z)<125)continue;if(Math.abs(z-300)<6&&x<130)continue;tree(x,z,{sakura:rnd()<.18});}
   // 川
   const RV=[[620,-640],[470,-220],[420,40],[405,240],[330,430],[120,540],[-260,580],[-760,620]];
   ribbon(RV,74,.02,M.stone,{walk:1});ribbon(RV,62,.06,M.water,{water:1});
   // 既存街区（西）。Emu: 既存の商店街（公式店舗・THE FIELD STORE・広場）は別の場面なので、ここは街並みの背景。
   // 東西の「学びの通り」の西端（x −110）に City Portal を置き、既存の City へつなぐ（app.js）
   const bl=[];for(let gx=-450;gx<=-170;gx+=70)for(let gz=-230;gz<=250;gz+=70){if(Math.abs(gz)<20)continue;add(scene,new THREE.PlaneGeometry(56,56).rotateX(-Math.PI/2).translate(gx,.04,gz),M.path,{walk:1,cast:false});
    const n=2+Math.floor(rnd()*3);for(let k=0;k<n;k++){const w=12+rnd()*12,d=12+rnd()*12,h=5+rnd()*13;bl.push({m:m4(gx-22+w/2+rnd()*(44-w),0,gz-22+d/2+rnd()*(44-d),0,w,h,d),c:pick([0xF4F0E8,0xD8D4CC,0xE3C69E,0xC98B6B,0xEDE3D1])});}
    tree(gx+30,gz+30,{h:5});tree(gx-30,gz+30,{h:5});}
   inst(scene,boxUp(1,1,1),bl,{coll:1});
   groundText('SchoolPark City 商店街','西の City Portal から公式店舗・広場・屋台へ',-310,-20,150);
   // 将来拡張用地
   add(scene,new THREE.PlaneGeometry(600,320).rotateX(-Math.PI/2).translate(0,.03,-320),std(0xAAB98F,1),{walk:1,cast:false});
   groundText('将来拡張用地 N','Phase 4–5',0,-320,170);groundText('将来拡張用地 E','Phase 5',600,120,150,Math.PI/2);
   const pegs=[];for(let x=-300;x<=300;x+=12){pegs.push({m:m4(x,0,-160,0,6,.5,.6),c:PAL.terra});pegs.push({m:m4(x,0,-480,0,6,.5,.6),c:PAL.terra});}inst(scene,boxUp(1,1,1),pegs,{cast:false});
   // 遠景の丘
   const hills=[];for(let i=0;i<26;i++){const a=i/26*360+rnd()*8,[x,z]=pol(1500+rnd()*500,a);hills.push({m:m4(x,0,z,rnd()*6,260+rnd()*260,80+rnd()*140,260+rnd()*200),c:pick([0x8FA08A,0x95A58E,0x879A86])});}
   inst(scene,new THREE.ConeGeometry(1,1,7).translate(0,.5,0),hills,{cast:false,mat:M.instR});
  }
  function g_add(o){scene.add(o);}
  function buildTrees(){const tr=[],cr=[],col=new THREE.Color();for(const t of TREES){tr.push({m:m4(t.x,t.y,t.z,0,1,t.h*.55,1),c:0x6E5139});const n=t.r>2?4:2;
    for(let k=0;k<n;k++){const a=rnd()*6.28,o=k?t.r*.5:0,s=t.r*(k?.62+rnd()*.15:1);col.set(t.c).offsetHSL((rnd()-.5)*.02,0,(rnd()-.5)*.09+(k?.03:0));
     cr.push({m:m4(t.x+Math.cos(a)*o,t.y+t.h*.55+t.r*.55+(k?t.r*(.15+rnd()*.35):0),t.z+Math.sin(a)*o,rnd()*6,s,s*.8,s),c:col.getHex()});}}
   inst(scene,new THREE.CylinderGeometry(.16,.3,1,6).translate(0,.5,0),tr,{coll:1});/* Emu: 樹冠は約4000個のインスタンス。細分2（320面）だと全体で約130万面になり予算（都市120k）を大きく超えるので、
     通常は細分1（80面）、低画質は細分0（20面）にする */
   inst(scene,new THREE.IcosahedronGeometry(1,lite?0:1),cr,{mat:M.instR});}
  function buildLife(){const ppl=[],heads=[],CL=[0x142D54,0xF4F0E8,0xB66D4C,0x67865B,0xE3C69E,0x3E5F8A,0x8E6644,0xD8D4CC,0xC98B6B,0xF2CE91];
   const person=(x,y,z,sit)=>{const s=.9+rnd()*.18,hh=sit?.6:1;ppl.push({m:m4(x,y,z,rnd()*6,s,s*hh,s),c:pick(CL)});heads.push({m:m4(x,y+(sit?.98:1.5)*s,z,0,s,s,s),c:pick([0xE8C4A0,0xC99A73,0x8A5A3C,0xF0D2B4,0x3A2A20])});};
   for(let i=0;i<110;i++)person((rnd()-.5)*15,.05,100+rnd()*360);
   for(let i=0;i<40;i++)person((rnd()-.5)*56,.03,48+rnd()*36);
   for(let i=0;i<55;i++){const b=rnd()*360,r=7+rnd()*13;if(b>200&&b<250)continue;const[x,z]=pol(r,b);person(x,.08,z);}
   for(let i=0;i<26;i++){const k=Math.floor(rnd()*10),b=207+rnd()*36,[x,z]=pol(10.6+1.2*k,b);person(x,.5*(k+1),z,1);}
   for(const y of [5,10,15])for(let i=0;i<18;i++){const b=rnd()*360,[x,z]=pol(rnd()<.5?27.4+rnd()*1.2:32+rnd()*6,b);person(x,y,z);}
   for(let i=0;i<60;i++){const b=rnd()*360,[x,z]=pol(61+rnd()*3,b);person(x,15.14,z);}
   for(let i=0;i<14;i++){const b=rnd()*14-7,[x,z]=pol(73+rnd()*6,b);person(x,15.5,z,rnd()<.5);}
   for(let i=0;i<50;i++){const b=90+rnd()*190,r=35+rnd()*17,[x,z]=pol(r,b);person(FA.x+x,.04,FA.z+z);}
   for(let i=0;i<18;i++){const[x,z]=pol(rnd()*11,rnd()*360);person(FA.x+x,.5,FA.z+74+z);}
   for(let i=0;i<10;i++){const[x,z]=pol(5+rnd()*10,rnd()*360);person(FA.x+x,.09,FA.z+z,rnd()<.4);}
   for(let i=0;i<14;i++){const[x,z]=pol(23.5+rnd()*3,rnd()*360);person(FA.x+x,10.16,FA.z+z);}
   for(let i=0;i<12;i++){const k=Math.floor(rnd()*5),[x,z]=pol(48.6+1.3*k,120+rnd()*26);person(FA.x+x,.9-.18*k,FA.z+z,1);}
   for(let i=0;i<40;i++){const x=30+rnd()*140,z=90+rnd()*240;if(Math.hypot((x-88)/38,(z-215)/24)<1.1)continue;person(x,0,z,rnd()<.25);}
   for(let i=0;i<40;i++)person(-460+rnd()*370,0,(rnd()-.5)*14);
   for(const s of [-1,1])for(let i=0;i<10;i++)person(s*(75+rnd()*35),15*(1-(rnd()*.9+.05)),(rnd()-.5)*6);
   /* Emu: 人物はプレースホルダ（既存アバターへ置換予定）。約550人分なので形を粗くして面数を抑える */
   inst(scene,new THREE.CapsuleGeometry(.21,.95,2,6).translate(0,.68,0),ppl);inst(scene,new THREE.SphereGeometry(.13,8,5),heads);
   const posts=[],bulbs=[],bench=[];const lamp=(x,z,y=0)=>{posts.push({m:m4(x,y,z,0,1,4,1),c:0x5A4632});bulbs.push({m:m4(x,y+4.1,z,0,1,1,1),c:0xffffff});};
   for(let z=96;z<=460;z+=24){lamp(-8.6,z);lamp(8.6,z);bench.push({m:m4(-6.6,0,z+12,0,.6,.45,2.4),c:PAL.oak});bench.push({m:m4(6.6,0,z+12,0,.6,.45,2.4),c:PAL.oak});}
   for(let a=0;a<360;a+=10){const[x,z]=pol(80,a+5);lamp(x,z);}
   for(let a=0;a<360;a+=12){if(a>108&&a<252)continue;const[x,z]=pol(53,a);lamp(FA.x+x,FA.z+z);}
   for(let x=-470;x<=-100;x+=28){lamp(x,-9.5);lamp(x,9.5);}
   inst(scene,cylUp(.07,6),posts);inst(scene,new THREE.SphereGeometry(.24,8,5),bulbs,{mat:M.glow,cast:false});inst(scene,boxUp(1,1,1),bench);}

  const NXo=buildNexus();buildFolia();buildCity();buildLife();buildTrees();
  scene.traverse(o=>{if(o.material&&'envMapIntensity' in o.material)o.material.envMapIntensity=.45;});
  return { WALK, COLL, WATER, pods, leaves: NXo.leaves, starCol, M, PAL, NX, FA, pol, D, rnd, textTex, add, ring, disc, rail, tubeAlong };
}
