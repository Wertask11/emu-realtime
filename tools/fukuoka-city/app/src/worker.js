// 区画の組み立て。画面を止めないよう、別スレッドで動く。
const C=400
let H=null,hx0,hz0,hw,hh,M=1000,base=''
const gunzip=async r=>new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
// 通信は画面側がする
const WT=new Map();let wn=0;const ask=p=>new Promise((ok,ng)=>{WT.set(++wn,[ok,ng]);postMessage({ask:p,n:wn})})
const PK=new Map();async function tile(i,j){const k=((i+4)>>3)+'_'+((j+4)>>3);let p=PK.get(k);if(!p){p=ask('t_'+k+'.bin').then(b=>{const d=new DataView(b),n=d.getUint32(0,true),m=new Map();for(let a=0;a<n;a++){const q=4+a*12;m.set(d.getInt16(q,true)+'_'+d.getInt16(q+2,true),new Uint8Array(b,d.getUint32(q+4,true),d.getUint32(q+8,true)))}return m});PK.set(k,p);p.catch(()=>PK.delete(k));if(PK.size>4)PK.delete(PK.keys().next().value)}const a=(await p).get(i+'_'+j);if(!a)throw Error('no '+i+'_'+j);return gunzip(new Response(a))}
const grab=async p=>{return gunzip(new Response(await ask(p)))}
export function ht(x,z){const u=Math.max(0,Math.min(hw-1.001,(x-hx0)/50)),v=Math.max(0,Math.min(hh-1.001,(z-hz0)/50)),i=u|0,j=v|0,a=u-i,b=v-j,k=j*hw+i;return(H[k]*(1-a)+H[k+1]*a)*(1-b)+(H[k+hw]*(1-a)+H[k+hw+1]*a)*b}
const rnd=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
// 外壁の部品番号（画像の並び順）
const F={ribbon:0,punch:1,curtain:2,fin:3,aptP:4,aptG:5,aptC:6,aptS:7,houA:8,houB:9,houS:10,houD:11,school:12,ware:13,blank:14,hotel:15,mall:16,conv:17,iza:18,cafe:19,bout:20,shut:21,lobby:22,aptE:23,gar:24,drug:25,ramen:26,roof:30}
// 店先からこぼれる光の色と強さ
const GLOW={17:[.85,1,1.05,1.5],18:[1,.55,.26,.9],19:[1,.72,.42,.7],20:[1,.86,.66,1.1],22:[1,.85,.66,.55],23:[1,.72,.45,.4],24:[.8,.95,1,.18],25:[1,.95,.86,1.5],26:[1,.62,.3,1.15],11:[1,.66,.36,.14],21:[.8,.9,1,.06],16:[1,.9,.75,.2]}
class Buf{constructor(T,n){this.a=new T(n);this.n=0;this.T=T}need(k){if(this.n+k>this.a.length){const b=new this.T(Math.max(this.a.length*2,this.n+k));b.set(this.a);this.a=b}}push(...v){this.need(v.length);for(const x of v)this.a[this.n++]=x}done(){return this.a.slice(0,this.n)}}
function fill(G,N,rings,ox,oz,s,val){ // 偶奇規則の塗りつぶし
  let lo=1e9,hi=-1e9;for(const r of rings)for(let i=1;i<r.length;i+=2){if(r[i]<lo)lo=r[i];if(r[i]>hi)hi=r[i]}
  const a=Math.max(0,Math.ceil((lo-oz)*s-.5)),b=Math.min(N-1,Math.floor((hi-oz)*s-.5)),X=[]
  for(let y=a;y<=b;y++){const z=(y+.5)/s+oz;X.length=0
    for(const r of rings){const n=r.length;for(let i=0,j=n-2;i<n;j=i,i+=2){const z0=r[j+1],z1=r[i+1];if((z0>z)!==(z1>z))X.push(r[j]+(r[i]-r[j])*(z-z0)/(z1-z0))}}
    X.sort((p,q)=>p-q)
    for(let i=0;i+1<X.length;i+=2){const x0=Math.max(0,Math.ceil((X[i]-ox)*s-.5)),x1=Math.min(N-1,Math.floor((X[i+1]-ox)*s-.5));if(x1>=x0)G.fill(val,y*N+x0,y*N+x1+1)}}}
function tri(G,N,x0,z0,x1,z1,x2,z2,ox,oz,s){fill(G,N,[[x0,z0,x1,z1,x2,z2]],ox,oz,s,1)}
function dist(src,N,inv,cap){ // 近似の距離変換（5-7-11の代わりに 1,√2）
  const D=new Float32Array(N*N);for(let i=0;i<N*N;i++)D[i]=(src[i]?1:0)^inv?0:cap
  const q=1.41421
  for(let y=1;y<N;y++){let k=y*N+1;for(let x=1;x<N-1;x++,k++){let d=D[k];if(d===0)continue;const a=D[k-1]+1,b=D[k-N]+1,c=D[k-N-1]+q,e=D[k-N+1]+q;if(a<d)d=a;if(b<d)d=b;if(c<d)d=c;if(e<d)d=e;D[k]=d}}
  for(let y=N-2;y>=0;y--){let k=y*N+N-2;for(let x=N-2;x>0;x--,k--){let d=D[k];if(d===0)continue;const a=D[k+1]+1,b=D[k+N]+1,c=D[k+N+1]+q,e=D[k+N-1]+q;if(a<d)d=a;if(b<d)d=b;if(c<d)d=c;if(e<d)d=e;D[k]=d}}
  return D}
// 道の境目を、ます目ではなく線そのものからの距離で求める（ふちが波打たない）
function exact(road,N,rings,ox,oz,s,capI,capO,at){
  const sg=[];for(const r of rings){const n=r.length;for(let i=0,j=n-2;i<n;j=i,i+=2){const ax=r[j],az=r[j+1],bx=r[i],bz=r[i+1],l=Math.hypot(bx-ax,bz-az);if(l<.02)continue;const nx=-(bz-az)/l*.45,nz=(bx-ax)/l*.45,m=Math.max(1,Math.ceil(l/1.2));let on=-1;for(let k=0;k<=m;k++){let y=false;if(k<m){const t=(k+.5)/m,x=ax+(bx-ax)*t,z=az+(bz-az)*t,p=at(x+nx,z+nz),q=at(x-nx,z-nz);y=p>=0&&q>=0&&road[p]!==road[q]}if(y&&on<0)on=k;if(!y&&on>=0){sg.push((ax+(bx-ax)*on/m-ox)*s-.5,(az+(bz-az)*on/m-oz)*s-.5,(ax+(bx-ax)*k/m-ox)*s-.5,(az+(bz-az)*k/m-oz)*s-.5);on=-1}}}}
  const S=new Float32Array(sg),id=new Int32Array(N*N).fill(-1),D=new Float32Array(N*N).fill(1e9)
  const ds=(k,x,y)=>{const a=S[k],b=S[k+1],u=S[k+2]-a,v=S[k+3]-b;let t=((x-a)*u+(y-b)*v)/(u*u+v*v);t=t<0?0:t>1?1:t;const p=x-a-u*t,q=y-b-v*t;return p*p+q*q}
  for(let k=0;k<S.length;k+=4){const l=Math.hypot(S[k+2]-S[k],S[k+3]-S[k+1]),m=Math.max(1,Math.ceil(l));for(let i=0;i<=m;i++){const x=Math.floor(S[k]+(S[k+2]-S[k])*i/m),y=Math.floor(S[k+1]+(S[k+3]-S[k+1])*i/m);for(let b=y;b<y+2;b++)for(let a=x;a<x+2;a++){if(a<0||b<0||a>=N||b>=N)continue;const o=b*N+a;if(id[o]===k)continue;const d=ds(k,a,b);if(d<D[o]){D[o]=d;id[o]=k}}}}
  const cap=Math.max(capI,capO)**2,tr=(o,q,x,y)=>{const k=id[q];if(k>=0&&k!==id[o]){const d=ds(k,x,y);if(d<D[o]&&d<cap){D[o]=d;id[o]=k}}}
  for(let y=1;y<N;y++){for(let x=1;x<N-1;x++){const o=y*N+x;tr(o,o-1,x,y);tr(o,o-N,x,y);tr(o,o-N-1,x,y);tr(o,o-N+1,x,y)}for(let x=N-2;x>=0;x--){const o=y*N+x;tr(o,o+1,x,y)}}
  for(let y=N-2;y>=0;y--){for(let x=N-2;x>0;x--){const o=y*N+x;tr(o,o+1,x,y);tr(o,o+N,x,y);tr(o,o+N+1,x,y);tr(o,o+N-1,x,y)}for(let x=1;x<N;x++){const o=y*N+x;tr(o,o-1,x,y)}}
  const I=new Float32Array(N*N),O=new Float32Array(N*N);for(let i=0;i<N*N;i++){const d=Math.sqrt(D[i]);if(road[i])I[i]=Math.min(capI,d);else O[i]=Math.min(capO,d)}return[I,O]}
const sideW=w=>w>=20?4:w>=14?3.2:w>=10?2.2:w>=7.6?1.5:0
async function build(key){
  const t0=performance.now(),[ci,cj]=key.split('_').map(Number),cx=ci*C+200,cz=cj*C+200,buf=await tile(ci,cj),t1=performance.now()
  const d=new DataView(buf.buffer);let k=2+289*2
  const PAD=6,s=M/C,N=Math.round(M+2*PAD*s),ox=cx-200-PAD,oz=cz-200-PAD
  // --- 読み取り
  const nb=d.getUint16(k,true);k+=2;const B=[]
  for(let b=0;b<nb;b++){const use=buf[k],st=buf[k+1],l2=buf[k+2],by=d.getInt16(k+4,true)/10,nv=d.getUint16(k+6,true),nf=d.getUint16(k+8,true);k+=10
    const v=new Int16Array(buf.slice(k,k+nv*6).buffer);k+=nv*6;let ix;if(nv<=256){ix=buf.subarray(k,k+nf*3);k+=nf*3}else{ix=new Uint16Array(buf.slice(k,k+nf*6).buffer);k+=nf*6}B.push({use,st,l2,by,v,ix,nf})}
  const np=d.getUint16(k,true);k+=2;const cls=new Uint8Array(N*N),road=new Uint8Array(N*N),sw=new Uint8Array(N*N),decks=[],RR=[],cross=[]
  for(let p=0;p<np;p++){const kind=buf[k],wc=buf[k+1],fn=buf[k+2],nr=buf[k+3];k+=4;const R=[]
    for(let r=0;r<nr;r++){const n=d.getUint16(k,true);k+=2;const a=new Float32Array(n*2);for(let i=0;i<n;i++){a[i*2]=cx+d.getInt16(k,true)/50;a[i*2+1]=cz+d.getInt16(k+2,true)/50;k+=4}R.push(a)}
    if(kind>=16)fill(cls,N,R,ox,oz,s,kind-16)
    else if(kind===3||(kind===2&&fn===3)||fn===3)decks.push(R)
    else if(kind!==4){RR.push(...R);fill(road,N,R,ox,oz,s,1);fill(sw,N,R,ox,oz,s,Math.round(sideW(wc/4)*50));if(kind===2)fill(cls,N,R,ox,oz,s,20)}}
  const ns=d.getUint16(k,true);k+=2;const S=[]
  for(let i=0;i<ns;i++){const ty=buf[k],fn=buf[k+1],w=d.getUint16(k+2,true)/100,n=buf[k+4],e0=d.getInt32(k+6,true),e1=d.getInt32(k+10,true);k+=14;const P=new Float32Array(n*4);for(let j=0;j<n*2;j++){P[j*2]=cx+d.getInt16(k,true)/50;P[j*2+1]=cz+d.getInt16(k+2,true)/50;k+=4}S.push({ty,fn,w,n,e0,e1,P})}
  // --- 建物の足元
  const bg=new Uint8Array(N*N)
  for(const b of B){const v=b.v,I=b.ix;for(let f=0;f<b.nf*3;f+=3){const a=I[f]*3,c=I[f+1]*3,e=I[f+2]*3,ux=v[c]-v[a],uy=v[c+1]-v[a+1],uz=v[c+2]-v[a+2],wx=v[e]-v[a],wy=v[e+1]-v[a+1],wz=v[e+2]-v[a+2],nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;if(Math.abs(ny)>.3*Math.hypot(nx,ny,nz))tri(bg,N,cx+v[a]/50,cz+v[a+2]/50,cx+v[c]/50,cz+v[c+2]/50,cx+v[e]/50,cz+v[e+2]/50,ox,oz,s)}}
  for(let i=0;i<N*N;i++)if(road[i])bg[i]=0
  const at=(x,z)=>{const i=Math.floor((x-ox)*s),j=Math.floor((z-oz)*s);return i<0||j<0||i>=N||j>=N?-1:j*N+i}
  const[dIn,dOut]=exact(road,N,RR,ox,oz,s,8*s,24*s,at),dB=dist(bg,N,0,6*s)
  const roadD=(x,z)=>{const q=at(x,z);return q<0?99:road[q]?-dIn[q]/s:dOut[q]/s}
  const sd=new Float32Array(N*N),tp=new Float32Array(N*N);for(let i=0;i<N*N;i++)sd[i]=road[i]?dIn[i]:-dOut[i]
  const soft=(D,w)=>{for(let y=0;y<N;y++){const o=y*N;let a=0;for(let x=-w;x<=w;x++)a+=D[o+Math.max(0,x)];for(let x=0;x<N;x++){tp[o+x]=a/(2*w+1);a+=D[o+Math.min(N-1,x+w+1)]-D[o+Math.max(0,x-w)]}}for(let x=0;x<N;x++){let a=0;for(let y=-w;y<=w;y++)a+=tp[Math.max(0,y)*N+x];for(let y=0;y<N;y++){D[y*N+x]=a/(2*w+1);a+=tp[Math.min(N-1,y+w+1)*N+x]-tp[Math.max(0,y-w)*N+x]}}};soft(sd,Math.round(.5*s));soft(sd,Math.round(.5*s));soft(sd,1)
  const K=Math.round(3.4*s);for(let y=K;y<N-K;y++)for(let x=K;x<N-K;x++){const i=y*N+x;if(sw[i]||sd[i]<=-3.3*s||(road[i]&&dIn[i]>1.1*s))continue;let m=0;const k9=road[i]?Math.round(1.2*s):K;for(let r=1;r<=k9&&!m;r++)m=sw[i-r]||sw[i+r]||sw[i-r*N]||sw[i+r*N];sw[i]=m}
  for(let k=0;k<4;k++){const c0=cls.slice();for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=y*N+x;if(c0[i]||(road[i]&&dIn[i]>1.3*s))continue;const f=v=>v&&v!==20&&v!==1?v:0;cls[i]=f(c0[i-1])||f(c0[i+1])||f(c0[i-N])||f(c0[i+N])}}
  const mask=new Uint8Array(N*N*4)
  for(let i=0;i<N*N;i++){const r=sd[i]/s;mask[i*4]=Math.max(0,Math.min(255,(r+8)*15.9375));mask[i*4+1]=bg[i]?0:Math.max(1,Math.min(255,dB[i]/s*42.5));mask[i*4+2]=cls[i];mask[i*4+3]=sw[i]}
  const t2=performance.now()
  let wat=null;{let n=0;const W=new Uint8Array(N*N);for(let i=0;i<N*N;i++)if(cls[i]===1&&!road[i]){W[i]=1;n++}if(n>60){const a=dist(W,N,1,10*s),b=dist(W,N,0,10*s);for(let i=0;i<N*N;i++)a[i]=W[i]?a[i]-.5:.5-b[i];soft(a,Math.round(.9*s));soft(a,Math.round(.9*s));const h=N>>1;wat=new Uint8Array(h*h);for(let y=0;y<h;y++)for(let x=0;x<h;x++)wat[y*h+x]=Math.max(0,Math.min(255,(a[y*2*N+x*2]/s+8)*15.9375))}}
  // --- 光の地図（1mごと）。街灯と店の光を先に足し込んでおく
  const L=new Float32Array(C*C*3),light=(x,z,h,r,g,b,p)=>{const R=Math.min(26,Math.ceil(h*3.2+4)),i0=Math.floor(x-cx+200),j0=Math.floor(z-cz+200);for(let j=Math.max(0,j0-R);j<=Math.min(C-1,j0+R);j++)for(let i=Math.max(0,i0-R);i<=Math.min(C-1,i0+R);i++){const a=i+cx-200+.5-x,c=j+cz-200+.5-z,q=a*a+c*c;if(q>R*R)continue;const f=1-q/(R*R),v=p/h*Math.pow(h*h/(h*h+q),2.3)*f*1.15,o=(j*C+i)*3;L[o]+=r*v;L[o+1]+=g*v;L[o+2]+=b*v}}
  // --- 建物
  const pos=new Buf(Int16Array,1<<17),uv=new Buf(Float32Array,1<<16),dat=new Buf(Uint8Array,1<<17),nor=new Buf(Int8Array,1<<17),idx=new Buf(Uint32Array,1<<17),signs=[],prop={lamp:[],pole:[],tree:[],sig:[],vend:[],bike:[],rail:[],bush:[]},wires=new Buf(Float32Array,4096)
  let vn=0
  const quad=(pts,us,u8,n)=>{ // pts:[x,y,z]*k (m)
    for(let i=0;i<pts.length;i+=3){pos.push(Math.round((pts[i]-cx)*50),Math.round(pts[i+1]*50),Math.round((pts[i+2]-cz)*50),0);uv.push(us[i/3*3],us[i/3*3+1],us[i/3*3+2]);dat.push(...u8);nor.push(n[0]*127,n[1]*127,n[2]*127,0)}
    const m=pts.length/3;for(let i=1;i+1<m;i++)idx.push(vn,vn+i,vn+i+1);vn+=m}
  for(let bi=0;bi<B.length;bi++){const b=B[bi],v=b.v,I=b.ix,R=rnd(ci*7919+cj*104729+bi*31),nv=v.length/3
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,hm=0;for(let i=0;i<v.length;i+=3){x0=Math.min(x0,v[i]);x1=Math.max(x1,v[i]);z0=Math.min(z0,v[i+2]);z1=Math.max(z1,v[i+2]);hm=Math.max(hm,v[i+1])}
    x0/=50;x1/=50;z0/=50;z1/=50;const HH=hm/50,bw=Math.max(x1-x0,z1-z0),foot=(x1-x0)*(z1-z0),by=b.by,seed=Math.floor(R()*255);let use=b.use
    if((use===0||use===15)&&(foot>420||bw>38))use=HH>9?1:9
    if(use===13)use=HH>9&&foot>90?5:foot<30?17:HH<9?0:1
    const house=use===0||use===3||use===15,small=HH<4||foot<22
    // 壁を面ごとにまとめる
    const W=new Map(),roofs=[]
    for(let f=0;f<b.nf*3;f+=3){const a=I[f]*3,c=I[f+1]*3,e=I[f+2]*3,ux=v[c]-v[a],uy=v[c+1]-v[a+1],uz=v[c+2]-v[a+2],wx=v[e]-v[a],wy=v[e+1]-v[a+1],wz=v[e+2]-v[a+2];let nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;const l=Math.hypot(nx,ny,nz);if(!l)continue;nx/=l;ny/=l;nz/=l
      if(Math.abs(ny)<.3){const q=Math.hypot(nx,nz),ang=Math.round(Math.atan2(nz,nx)/.06),off=(v[a]*nx+v[a+2]*nz)/q/50,key=ang+'|'+Math.round(off/.35);let w=W.get(key);if(!w)W.set(key,w={nx:nx/q,nz:nz/q,t:[],lo:1e9,hi:-1e9,y0:1e9,y1:-1e9,A:0});w.A+=l;w.t.push(a,c,e);for(const p of[a,c,e]){const t=(-v[p]*w.nz+v[p+2]*w.nx)/50;if(t<w.lo)w.lo=t;if(t>w.hi)w.hi=t;const y=v[p+1]/50;if(y<w.y0)w.y0=y;if(y>w.y1)w.y1=y}}
      else roofs.push(a,c,e,nx,ny,nz)}
    const walls=[...W.values()];for(const w of walls){w.w=w.hi-w.lo;const p=w.t[0],m=(w.lo+w.hi)/2,o=(v[p]*w.nx+v[p+2]*w.nz)/50;w.mx=cx-m*w.nz+o*w.nx;w.mz=cz+m*w.nx+o*w.nz;const rd=roadD(w.mx+w.nx*2.2,w.mz+w.nz*2.2);w.rd=rd;const q=at(w.mx+w.nx*(2.2+Math.max(0,rd)+.6),w.mz+w.nz*(2.2+Math.max(0,rd)+.6));w.big=q>=0?sw[q]/50:0;const q2=at(w.mx+w.nx*.9,w.mz+w.nz*.9);w.block=q2>=0&&bg[q2]}
    const cand=walls.filter(w=>w.y0<1.2&&w.w>2&&!w.block).sort((p,q)=>(q.w-q.rd*1.4+q.big*3)-(p.w-p.rd*1.4+p.big*3)),front=cand[0]
    const fl=b.st>0?b.st:Math.max(1,Math.round((HH-.4)/3.2)),shopU=use===2||use===3||use===4||use===14||(use===5&&R()<.5)||use===8,gh=shopU||use===1||use===5?Math.min(HH,3.9):Math.min(HH,3),nu=Math.max(0,Math.min(60,(()=>{const f=(HH-.5-gh)/Math.max(1,fl-1);return f>2.5&&f<4.6?fl-1:Math.round((HH-.5-gh)/3.2)})())),fh=nu?(HH-.5-gh)/nu:3.2
    const r1=R(),tint=Math.floor(R()*8)
    const upF=use===0||use===3||use===15?(r1<.6?F.houA:F.houB):use===1||use===2?(r1<.55?F.aptP:F.aptG):use===4?(HH>22?(r1<.5?F.fin:F.mall):r1<.35?F.ribbon:r1<.6?F.punch:r1<.8?F.fin:F.mall):use===14?F.mall:use===5?(HH>30?(r1<.55?F.curtain:F.fin):r1<.4?F.ribbon:r1<.75?F.punch:F.curtain):use===6?(HH>25?F.punch:F.school):use===7?F.punch:use===8?F.hotel:use===9||use===10||use===11||use===12?(HH>14&&b.st>3?F.ribbon:F.ware):use===17?(foot>300?F.ware:F.punch):F.punch
    const shops=[F.conv,F.iza,F.cafe,F.bout,F.drug,F.ramen,F.shut,F.lobby,F.iza,F.cafe]
    for(const w of walls){const ground=w.y0<1.2,face=w===front||(ground&&w.big>1&&w.rd<7&&w.w>4),n=Math.max(1,Math.round(w.w/3.6));let up=upF
      if(!ground&&w.y1-w.y0<3.2)up=F.blank;else if(w.w<1.7)up=F.blank
      else if(house)up=w===front?upF:R()<.35?upF:F.houS
      else if(use===1||use===2)up=w===front||w.w>bw*.72?(w===front?upF:cand.indexOf(w)>0&&w.nx*front?.nx+w.nz*front?.nz<-.8?F.aptC:upF):F.aptS
      else if(!face&&w.w<12&&R()<.5)up=w.w>3?(R()<.7?F.aptS:F.mall):F.blank
      if(w.block&&(house||w.w<4))up=house?F.houS:F.blank
      let gr=up;const wy=ground?ht(w.mx+w.nx*.6,w.mz+w.nz*.6):by
      if(ground&&w.w>1.7&&!w.block&&!small){if(face&&w.rd<14){gr=shopU?(R()<(w.big>1?.9:.72)?shops[Math.floor(R()*(use===3?6:10))]:F.shut):use===1?F.aptE:use===5?F.lobby:use===8?F.lobby:use===0?F.houD:use===9||use===10?F.shut:use===7||use===6?F.lobby:gr}else if(use===1||use===2)gr=w.w>10?F.gar:F.aptS;else if(shopU||use===5)gr=w.rd<14&&w.w>3.4?(R()<.5?F.shut:F.lobby):w.w>3?F.aptS:F.blank}
      const G0=ground?Math.min(gh,w.y1):0,gi=Math.round(G0*20),fi=Math.round(fh*40),mixed=face&&shopU&&n>2?1:0,base0=vn,nn=[w.nx,0,w.nz]
      const cache=new Map()
      for(const p of w.t){let id=cache.get(p);if(id===undefined){id=vn++;cache.set(p,id);let y=by+v[p+1]/50;if(v[p+1]/50<.12)y=Math.min(y,wy)-2.5;const t=(-v[p]*w.nz+v[p+2]*w.nx)/50;pos.push(v[p],Math.round(y*50),v[p+2],0);uv.push((t-w.lo)/Math.max(.1,w.w)*n,ground?y-wy:y-by,(by+w.y1)-(ground?wy:by));dat.push(up,gr,seed,tint|(mixed<<3)|(house?16:0),gi,fi,n>255?255:n,ground?1:0);nor.push(nn[0]*127,0,nn[2]*127,0)}idx.push(id)}
      // 店先の光・看板
      if(ground&&face&&w.w>2&&!w.block){const tx=-w.nz,tz=w.nx
        for(let i=0;i<n;i++){let g=gr;if(mixed){const h=Math.abs(Math.sin((i+1)*12.9898+seed*78.233)*43758.5453)%1;g=[gr,18,19,20,21,25,26,17,19,18][Math.floor(h*10)]}const q=GLOW[g];if(q)light(w.mx+tx*((i+.5)/n-.5)*w.w+w.nx*1.3,w.mz+tz*((i+.5)/n-.5)*w.w+w.nz*1.3,2,q[0],q[1],q[2],q[3]*.95)}
        if(shopU&&HH>8&&w.big+(w.rd<6?1:0)>0&&R()<.85){const m=Math.min(3,1+Math.floor(HH/14)),e=R()<.5?-1:1;for(let i=0;i<m;i++){const y=wy+4.6+i*4.4;if(y+3.8>by+HH)break;const sx=w.mx+tx*e*(w.w/2-.35),sz=w.mz+tz*e*(w.w/2-.35);signs.push([sx+w.nx*.75,y+1.9,sz+w.nz*.75,1.05,3.7,.28,Math.atan2(w.nx,w.nz)+Math.PI/2,Math.floor(R()*24)]);light(sx+w.nx*1.4,sz+w.nz*1.4,y-wy+1.5,1,.8,.65,.5)}}
        if((gr===18||gr===19||gr===20||gr===22||gr===16)&&use!==5&&w.w>3.4&&R()<.85)signs.push([w.mx+w.nx*.1,wy+3.3,w.mz+w.nz*.1,Math.min(4.6,w.w*.7),.82,.16,Math.atan2(w.nx,w.nz),32+Math.floor(R()*24)])
        if(R()<.16&&w.rd<7&&w.w>4){const e=(R()-.5)*(w.w-2);prop.vend.push([w.mx+tx*e+w.nx*.5,wy,w.mz+tz*e+w.nz*.5,Math.atan2(w.nx,w.nz),Math.floor(R()*3)]);light(w.mx+tx*e+w.nx*1.6,w.mz+tz*e+w.nz*1.6,1.3,.85,.95,1.1,.8)}
        if(R()<.16&&w.rd<6&&w.w>6)for(let i=0;i<3+R()*5;i++)prop.bike.push([w.mx+tx*((i*.62)-w.w*.35)+w.nx*.8,wy,w.mz+tz*((i*.62)-w.w*.35)+w.nz*.8,Math.atan2(w.nx,w.nz)+.1*(R()-.5),Math.floor(R()*6)])}}
    // 屋根
    const hip=house&&!b.l2&&HH<12&&HH>3.5&&foot>30&&foot<400
    const sl=[F.roof,house?7:6,seed,tint,0,40,1,2]
    for(let i=0;i<roofs.length;i+=6){let nx=roofs[i+3],ny=roofs[i+4],nz=roofs[i+5];if(ny<0){nx=-nx;ny=-ny;nz=-nz}for(let j=0;j<3;j++){const p=roofs[i+j];pos.push(v[p],Math.round((by+v[p+1]/50)*50),v[p+2],0);uv.push(0,99,0);dat.push(F.roof,(house&&ny<.985)||(house&&hip)?7:6,seed,tint,0,40,1,2);nor.push(nx*127,ny*127,nz*127,0);idx.push(vn++)}}
    if(hip&&walls.length<9){ // 平らに切れている家に、寄棟屋根をかける
      const w=walls.slice().sort((p,q)=>q.w-p.w)[0],tx=-w.nz,tz=w.nx;let a0=1e9,a1=-1e9,c0=1e9,c1=-1e9;for(let i=0;i<v.length;i+=3){const X=v[i]/50,Z=v[i+2]/50,a=X*tx+Z*tz,c=X*w.nx+Z*w.nz;a0=Math.min(a0,a);a1=Math.max(a1,a);c0=Math.min(c0,c);c1=Math.max(c1,c)}
      let ar=0;for(let i=0;i<roofs.length;i+=6){const p=roofs[i],q=roofs[i+1],r=roofs[i+2];ar+=Math.abs((v[q]-v[p])*(v[r+2]-v[p+2])-(v[r]-v[p])*(v[q+2]-v[p+2]))/5000}
      if(ar>(a1-a0)*(c1-c0)*.72){const e=.45;a0-=e;a1+=e;c0-=e;c1+=e;const lw=Math.min(a1-a0,c1-c0),rh=Math.min(2.6,lw*.24),long=a1-a0>=c1-c0,y=by+HH-.05,Pt=(a,c,yy)=>[cx+a*tx+c*w.nx,yy,cz+a*tz+c*w.nz],in_=lw*.5*(R()<.5?1:.25),mc=(c0+c1)/2,ma=(a0+a1)/2,r1_=long?Pt(a0+in_,mc,y+rh):Pt(ma,c0+in_,y+rh),r2_=long?Pt(a1-in_,mc,y+rh):Pt(ma,c1-in_,y+rh),A=Pt(a0,c0,y),B_=Pt(a1,c0,y),C_=Pt(a1,c1,y),D_=Pt(a0,c1,y)
        const face=(...q)=>{const a=q[0],b2=q[1],c=q[2];let nx=(b2[1]-a[1])*(c[2]-a[2])-(b2[2]-a[2])*(c[1]-a[1]),ny=(b2[2]-a[2])*(c[0]-a[0])-(b2[0]-a[0])*(c[2]-a[2]),nz=(b2[0]-a[0])*(c[1]-a[1])-(b2[1]-a[1])*(c[0]-a[0]);const l=Math.hypot(nx,ny,nz)*(ny<0?-1:1);quad(q.flat(),q.flatMap(()=>[0,99,0]),sl,[nx/l,ny/l,nz/l])}
        if(long){face(A,B_,r2_,r1_);face(C_,D_,r1_,r2_);face(B_,C_,r2_);face(D_,A,r1_)}else{face(B_,C_,r2_,r1_);face(D_,A,r1_,r2_);face(A,B_,r1_);face(C_,D_,r2_)}}}
  }
  const t3=performance.now()
  // --- 道の線・横断歩道・街灯・電柱・木・信号
  const dp=new Buf(Float32Array,1<<15),di=new Buf(Uint32Array,1<<14);let dn=0
  const dec=(a,b,c,e,ty,u0=0,v0=0,u1=1,v1=1)=>{dp.push(a[0],a[1],ty,u0,v0, b[0],b[1],ty,u1,v0, c[0],c[1],ty,u1,v1, e[0],e[1],ty,u0,v1);di.push(dn,dn+1,dn+2,dn,dn+2,dn+3);dn+=4}
  const paths=[]
  for(let si=0;si<S.length;si++){const g=S[si],R=rnd(ci*331+cj*7727+si*13),n=g.n,P=g.P,len=[0];for(let i=1;i<n;i++){const ax=(P[i*2]+P[(n+i)*2])/2-(P[i*2-2]+P[(n+i)*2-2])/2,az=(P[i*2+1]+P[(n+i)*2+1])/2-(P[i*2-1]+P[(n+i)*2-1])/2;len.push(len[i-1]+Math.hypot(ax,az))}
    const T=len[n-1],w=g.w,side=sideW(w),dw=w-2*side
    const pt=(t,o)=>{ // t:はじめからのm, o:左端からのm
      let i=1;while(i<n-1&&len[i]<t)i++;const f=(t-len[i-1])/Math.max(.01,len[i]-len[i-1]),j=i-1,ax=P[j*2]+(P[i*2]-P[j*2])*f,az=P[j*2+1]+(P[i*2+1]-P[j*2+1])*f,bx=P[(n+j)*2]+(P[(n+i)*2]-P[(n+j)*2])*f,bz=P[(n+j)*2+1]+(P[(n+i)*2+1]-P[(n+j)*2+1])*f,l=Math.hypot(bx-ax,bz-az)||1,q=o<0?(l+o)/l:o/l;return[ax+(bx-ax)*q,az+(bz-az)*q]}
    const line=(t0,t1,o,th,ty)=>{const m=Math.max(1,Math.ceil((t1-t0)/6));for(let i=0;i<m;i++){const a=t0+(t1-t0)*i/m,b=t0+(t1-t0)*(i+1)/m;dec(pt(a,o-th/2),pt(a,o+th/2),pt(b,o+th/2),pt(b,o-th/2),ty)}}
    if(g.fn===3)continue
    const wl=pt(0,0),wr=pt(0,w);const x0c=(g.e0&0x8000)&&g.e0!==-1,x1c=(g.e1&0x8000)&&g.e1!==-1,cw=w>=6.2&&T>14
    let a=.4,b=T-.4
    for(const[c,dir,t]of[[x0c,1,0],[x1c,-1,T]])if(c&&cw){const c0=t+dir*.9,c1=c0+dir*(w>11?4:3);cross.push(...pt((c0+c1)/2,side),...pt((c0+c1)/2,w-side));for(let o=side+.25;o<w-side-.3;o+=.92)dec(pt(c0,o),pt(c0,Math.min(o+.46,w-side)),pt(c1,Math.min(o+.46,w-side)),pt(c1,o),0);const sl=c1+dir*2;if(dir>0){a=sl;dec(pt(sl,w/2+.1),pt(sl,w-side-.3),pt(sl+.4,w-side-.3),pt(sl+.4,w/2+.1),0)}else{b=sl;dec(pt(sl,side+.3),pt(sl,w/2-.1),pt(sl-.4,w/2-.1),pt(sl-.4,side+.3),0)}}
      else if(c&&w<6.2&&T>12&&R()<.4){const c0=t+dir*1.2;dec(pt(c0,w*.25),pt(c0,w*.75),pt(c0+dir*.35,w*.75),pt(c0+dir*.35,w*.25),0);const u=[.5,.25,.625,.5],o0=dir>0?w*.5+.1:w*.5-1.9,o1=o0+1.8,A=pt(c0+dir*1.2,o0),B_=pt(c0+dir*1.2,o1),C_=pt(c0+dir*5.4,o1),D_=pt(c0+dir*5.4,o0);dir>0?dec(A,B_,C_,D_,2,u[2],u[3],u[0],u[1]):dec(B_,A,D_,C_,2,u[2],u[3],u[0],u[1])}
    if(b-a>5){
      if(dw>=12.4){line(a,b,w/2-.14,.13,g.fn?1:0);line(a,b,w/2+.14,.13,g.fn?1:0);for(const o of[side+(dw/2)/2,w-side-(dw/2)/2])for(let t=a+1;t<b-5;t+=10)line(t,t+5,o,.14,0)}
      else if(dw>=5.4){if(g.fn||w>11)line(a,b,w/2,.14,g.fn?1:0);else for(let t=a+1;t<b-5;t+=10)line(t,t+5,w/2,.14,0)}
      if(dw>=5.4){line(a,b,side+.55,.14,0);line(a,b,w-side-.55,.14,0)}else if(w>3.8&&!side){line(a,b,.72,.13,0);line(a,b,w-.72,.13,0)}}
    const near=q=>roadD(q[0],q[1])
    if(side&&T>10){const st=w>14?26:32;for(const o of[.55,-.55])for(let t=6+R()*4+(o<0?st/2:0);t<T-4;t+=st){const p=pt(t,o),c=pt(t,w/2),y=ht(p[0],p[1]);prop.lamp.push([p[0],y,p[1],Math.atan2(c[0]-p[0],c[1]-p[1]),w>14?1.25:1]);light(p[0]+(c[0]-p[0])/w*3.2,p[1]+(c[1]-p[1])/w*3.2,w>14?7.6:6.4,1,.86,.66,w>14?8.5:6.5)
        if(w>=13)for(const dt of[8.5,17]){const q=pt(t+dt,o<0?-1.0:1.0);if(t+dt<T-7)prop.tree.push([q[0],ht(q[0],q[1]),q[1],R()*6.28,.75+R()*.45])}}
      if(w>=10)for(const o of[side-.12,-(side-.12)])for(let t=(x0c?8:3);t<T-(x1c?8:3)-3;t+=3){if(R()<.06)continue;const p=pt(t,o),q=pt(t+3,o);if(w>14)prop.rail.push([(p[0]+q[0])/2,ht((p[0]+q[0])/2,(p[1]+q[1])/2),(p[1]+q[1])/2,Math.atan2(q[0]-p[0],q[1]-p[1]),1])}}
    else if(T>14&&w<7.6){let pv=null;const o=R()<.5?.3:-.3;for(let t=3+R()*6;t<T-2;t+=27){const p=pt(t,o),c=pt(t,w/2),y=ht(p[0],p[1]),an=Math.atan2(c[0]-p[0],c[1]-p[1]);prop.pole.push([p[0],y,p[1],an,R()<.45?1:0]);light(p[0]+Math.sin(an)*1.1,p[1]+Math.cos(an)*1.1,4.6,.92,.97,1,3.4)
        if(pv)for(const[dx,hh]of[[-.55,9.2],[0,9.2],[.55,9.2],[0,7.3],[.12,6.7]])wires.push(pv[0]+Math.sin(pv[3])*dx,pv[1]+hh,pv[2]+Math.cos(pv[3])*dx,p[0]+Math.sin(an)*dx,y+hh,p[1]+Math.cos(an)*dx)
        pv=[p[0],y,p[1],an]}}
    if(w>=8.5)for(const[c,dir,t]of[[x0c,1,1],[x1c,-1,T-1]])if(c){const o=dir>0?.5:-.5,p=pt(t,o),q=pt(t,w/2),f=pt(t+dir*8,w/2);prop.sig.push([p[0],ht(p[0],p[1]),p[1],Math.atan2(f[0]-q[0],f[1]-q[1]),Math.atan2(q[0]-p[0],q[1]-p[1]),g.e0&7])}
    const mid=new Float32Array(n*2);for(let i=0;i<n*2;i++)mid[i]=(P[i]+P[n*2+i])/2
    paths.push({w,side,T,e0:g.e0,e1:g.e1,mid,P,fn:g.fn})}
  // 歩道と車道の境目の縁石（立体）
  const kp=new Buf(Float32Array,1<<15),kn=new Buf(Int8Array,1<<15),ki=new Buf(Uint32Array,1<<15);{let m=0;const st=2,f=i=>sd[i]-sw[i]/50*s,gr=(x,y)=>{const i=Math.min(N-4,Math.max(3,Math.round(x))),j=Math.min(N-4,Math.max(3,Math.round(y))),o=j*N+i,a=sd[o+2]-sd[o-2],b=sd[o+2*N]-sd[o-2*N],l=Math.hypot(a,b)||1;return[a/l,b/l]}
    const PR=[[.0,-.02,1,0],[.015,.115,.7,.7],[-.15,.125,-.3,.95],[-.165,-.02,-1,0]]
    for(let y=Math.ceil(PAD*s);y<N-PAD*s-st;y+=st)for(let x=Math.ceil(PAD*s);x<N-PAD*s-st;x+=st){const a=y*N+x,b=a+st,c=b+st*N,e=a+st*N,w0=sw[a];if(w0<40||sw[b]!==w0||sw[c]!==w0||sw[e]!==w0||!road[a]||!road[b]||!road[c]||!road[e]||cls[a]===20)continue;const v=[f(a),f(b),f(c),f(e)],X=[[x,y],[x+st,y],[x+st,y+st],[x,y+st]],P=[];for(let k=0;k<4;k++){const q=(k+1)%4;if((v[k]>0)!==(v[q]>0)){const t=v[k]/(v[k]-v[q]);P.push([X[k][0]+(X[q][0]-X[k][0])*t,X[k][1]+(X[q][1]-X[k][1])*t])}}
      if(P.length!==2)continue;const wx=(P[0][0]+.5)/s+ox,wz=(P[0][1]+.5)/s+oz;let sk=Math.abs(Math.sin(Math.floor(wx/7)*12.9898+Math.floor(wz/7)*78.233)*43758.5453)%1<.10;for(let k=0;k<cross.length&&!sk;k+=2)sk=Math.hypot(cross[k]-wx,cross[k+1]-wz)<2.5;if(sk)continue
      const G=P.map(p=>gr(p[0],p[1]));if((P[1][0]-P[0][0])*G[0][1]-(P[1][1]-P[0][1])*G[0][0]<0){P.reverse();G.reverse()}
      for(let k=0;k<2;k++){const g=G[k],px=(P[k][0]+.5)/s+ox,pz=(P[k][1]+.5)/s+oz,yy=ht(px,pz);for(const[o,h,n,u]of PR){kp.push(px+g[0]*o-cx,yy+h,pz+g[1]*o-cz);kn.push(g[0]*n*127,u*127,g[1]*n*127,0)}}
      for(let k=0;k<3;k++)ki.push(m+k,m+k+1,m+k+5,m+k,m+k+5,m+k+4);m+=8}}
  // 公園・緑地の木、駐車場の車止めなど
  const Rg=rnd(ci*17+cj*9176);for(let i=0;i<2600;i++){const x=cx-200+Rg()*400,z=cz-200+Rg()*400,q=at(x,z);if(q<0||bg[q]||road[q])continue;const c=cls[q],ds=dB[q]/s,dr=dOut[q]/s;if(ds>2.4&&dr>1.2&&((c===2&&Rg()<.2)||(c===3&&Rg()<.75)||(c===9&&Rg()<.05)||(c===6&&Rg()<.05)))prop.tree.push([x,ht(x,z),z,Rg()*6.28,.7+Rg()*.7]);else if(c===2&&dr<1.4&&dr>.4&&ds>1)prop.bush.push([x,ht(x,z),z,Rg()*6.28,.6+Rg()*.5]);if(c===2&&Rg()<.02&&ds>3&&dr>3){prop.lamp.push([x,ht(x,z),z,Rg()*6.28,.62]);light(x,z,4,1,.85,.64,1.5)}if(c===5&&Rg()<.02){light(x,z,5,.9,.96,1,1.1)}}
  const lm=new Uint8Array(C*C*4);for(let i=0;i<C*C;i++){for(let j=0;j<3;j++)lm[i*4+j]=Math.min(255,Math.sqrt(Math.min(1,L[i*3+j]/6))*255);lm[i*4+3]=255}
  const deckT=new Buf(Float32Array,256);for(const R of decks)for(const r of R.slice(0,1))deckT.push(r.length/2,...r)
  const out={key,ci,cj,N,PAD,wat,mask,lm,b:{pos:pos.done(),uv:uv.done(),dat:dat.done(),nor:nor.done(),idx:idx.done()},dec:{p:dp.done(),i:di.done()},signs,prop,wires:wires.done(),paths,decks:deckT.done(),kerb:{p:kp.done(),n:kn.done(),i:ki.done()},nb,ms:[t1-t0,t2-t1,t3-t2,performance.now()-t3].map(Math.round)}
  postMessage(out,[...(wat?[wat.buffer]:[]),mask.buffer,lm.buffer,out.b.pos.buffer,out.b.uv.buffer,out.b.dat.buffer,out.b.nor.buffer,out.b.idx.buffer,out.dec.p.buffer,out.dec.i.buffer,out.wires.buffer,out.decks.buffer,out.kerb.p.buffer,out.kerb.n.buffer,out.kerb.i.buffer])}
async function init(m){base=m.base;M=m.M;const a=await grab('height.bin'),d=new DataView(a.buffer);hx0=d.getInt32(0,true);hz0=d.getInt32(4,true);hw=d.getUint16(8,true);hh=d.getUint16(10,true);H=new Float32Array(hw*hh);const q=new Int32Array(hw*hh);for(let j=0;j<hh;j++){for(let i=0;i<hw;i++){const k=j*hw+i;q[k]=d.getInt16(12+k*2,true)+(j?q[k-hw]:0)}}for(let j=0;j<hh;j++){let s=0;for(let i=0;i<hw;i++){s+=q[j*hw+i];H[j*hw+i]=s/10}}
  postMessage({ready:1,H:m.give?H.slice():null,hx0,hz0,hw,hh})}
if(typeof self!=='undefined'&&typeof window==='undefined')self.onmessage=e=>{const m=e.data;if(m.n){const w=WT.get(m.n);WT.delete(m.n);m.buf?w[0](m.buf):w[1](Error(m.err));return};(m.init?init(m):build(m.key)).catch(err=>postMessage({key:m.key,error:String(err&&err.stack||err)}))}
