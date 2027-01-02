import * as T from 'three'
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const U={uLM:{value:null},uWin:{value:new T.Vector4()},uNight:{value:1},uWet:{value:1},uTime:{value:0},uSun:{value:V(.45,.72,-.5).normalize()},uSunC:{value:V()},uSkyA:{value:V()},uSkyB:{value:V()},uGnd:{value:V()},uFog:{value:V()},uFogD:{value:.002},uShM:{value:new T.Matrix4()},uSh:{value:null},uShOn:{value:0},uClip:{value:-1e4},uRefl:{value:null},uReflM:{value:new T.Matrix4()},uReflOn:{value:0},uReflY:{value:0},uHL:{value:Array.from({length:8},()=>new T.Vector4(0,-999,0,0))},uCam:{value:V()},uFd:{value:null},uFe:{value:null},uFv:{value:null},uGd:{value:null},uGn:{value:null},uSign:{value:null},uRes:{value:new T.Vector2(1,1)}}
export const LIB=`
precision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;
uniform sampler2D uLM;uniform vec4 uWin;uniform float uNight,uWet,uTime,uFogD,uShOn,uClip;uniform vec3 uSun,uSunC,uSkyA,uSkyB,uGnd,uFog,uCam;uniform mat4 uShM;uniform sampler2DShadow uSh;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3)*.08;}
vec3 lmap(vec2 p){vec2 e=smoothstep(vec2(0),vec2(30),p-uWin.xy)*smoothstep(vec2(0),vec2(30),uWin.zw-p);vec3 c=texture(uLM,p/1600.).rgb;return c*c*9.5*e.x*e.y*uNight;}
float shadow(vec3 p,float nl){if(uShOn<.5)return 1.;vec4 q=uShM*vec4(p,1);if(any(greaterThan(abs(q.xyz-.5),vec3(.495))))return 1.;float s=0.,b=.0006+.0012*(1.-nl);for(int i=0;i<4;i++)s+=texture(uSh,vec3(q.xy+(vec2(i&1,i>>1)-.5)*.0009,q.z-b));return s*.25;}
vec3 amb(vec3 n){return mix(uGnd,mix(uSkyA,uSkyB*.75,uNight>.5?.25:.55),n.y*.5+.5);}
vec3 sky(vec3 d){float h=max(d.y,0.);vec3 c=mix(uSkyB,uSkyA,pow(h,.45));if(uNight<.5){float cl=fbm(d.xz/(h+.14)*1.3+uTime*.004);c=mix(c,vec3(.98,.98,1.)*1.05,smoothstep(.48,.78,cl)*smoothstep(.02,.25,h)*.75);c+=uSunC*.35*pow(max(dot(d,uSun),0.),180.);}else{float cl=fbm(d.xz/(h+.2)*1.1+uTime*.006);c*=.72+.65*cl;}return c;}
vec3 fogv(vec3 c,vec3 wp){vec3 d=wp-uCam;float l=length(d),f=1.-exp(-pow(l*uFogD,1.25));vec3 fc=uFog;if(uNight>.5)fc*=.75+.9*exp(-max(wp.y-uCam.y+4.,0.)*.018);return mix(c,fc,clamp(f,0.,.985));}
vec3 envr(vec3 wp,vec3 r){vec3 s=sky(vec3(r.x,abs(r.y),r.z));if(uNight>.5)s+=(lmap(wp.xz+r.xz*9.)*.5+lmap(wp.xz+r.xz*22.)*.4)*exp(-abs(r.y)*2.6)*.55;else s=mix(mix(uGnd,uSkyB,.35)*.8,s,smoothstep(-.05,.3,r.y));return s;}
`
export const sh=(vs,fs,o={})=>new T.ShaderMaterial({glslVersion:T.GLSL3,uniforms:{...U,...(o.u||{})},vertexShader:LIB+vs,fragmentShader:'layout(location=0) out vec4 o;\n'+LIB+fs,side:o.side??T.FrontSide,transparent:!!o.tr,depthWrite:o.dw??true,blending:o.bl??T.NormalBlending,polygonOffset:!!o.po,polygonOffsetFactor:-2,polygonOffsetUnits:-4,defines:o.d||{}})
// ---- 建物
export const bldg=()=>sh(`
in vec4 dA,dB;in vec3 uvh;out vec3 wp,wn;out vec3 vu;flat out vec4 a,b;
void main(){vec4 p=modelMatrix*vec4(position,1);wp=p.xyz;wn=normal;vu=uvh;a=dA;b=dB;gl_Position=projectionMatrix*viewMatrix*p;}`,`
uniform sampler2DArray uFd,uFe,uFv;uniform sampler2D uGd,uGn;in vec3 wp,wn;in vec3 vu;flat in vec4 a,b;
const float LIT[27]=float[27](.42,.38,.5,.44,.52,.55,1.,.35,.5,.5,.4,1.,.12,0.,0.,.42,0.,1.,1.,1.,1.,1.,1.,1.,1.,1.,1.);
vec3 tone(float t,float s,bool house){vec3 k=house?mix(vec3(1.,.985,.95),vec3(.94,.90,.84),fract(s*7.3)):mix(vec3(1),vec3(.93,.95,.97),fract(s*3.1));int i=int(t)&7;if(i==1)k*=vec3(.86,.78,.70);if(i==2)k*=vec3(.74,.75,.78);if(i==3)k*=vec3(.95,.88,.78);if(i==4)k*=vec3(.70,.62,.57);if(i==6)k*=vec3(.84,.86,.82);return k;}
void main(){if(wp.y<uClip)discard;vec3 N=normalize(wn),I=normalize(wp-uCam);float dist=length(wp-uCam);
 float seed=a.z/255.,night=uNight;int up=int(a.x+.5),gr=int(a.y+.5),tb=int(a.w+.5);bool house=(tb&16)!=0,mixed=(tb&8)!=0;
 vec3 lmw,alb,em=vec3(0);float gls=0.,rough=.8;
 if(up==30){ // 屋根
  float l=a.y;bool tile=gr==7;vec2 q=abs(N.y)>.985?wp.xz:vec2(dot(wp.xz,normalize(vec2(-N.z,N.x))),wp.y/max(.2,length(N.xz)));
  vec2 t=fract(q*(tile?.42:.16)),c=tile?vec2(3,0):vec2(2,0);vec2 uu=(c+mix(vec2(.006),vec2(.994),t))/vec2(4,2);
  alb=textureGrad(uGd,uu,dFdx(q)*.1,dFdy(q)*.1).rgb;alb*=alb;if(tile){vec3 rc=seed<.35?vec3(.35,.37,.42):seed<.6?vec3(.45,.33,.27):seed<.8?vec3(.30,.32,.36):vec3(.38,.42,.40);alb=mix(vec3(dot(alb,vec3(.33)))*3.2,vec3(1),.25)*rc*.55;}else alb=mix(alb*1.7,vec3(.34,.35,.34),.5)*(.75+.5*seed);
  float e=fbm(wp.xz*.4);alb*=.8+.4*e;rough=.5;
  float nl=max(dot(N,uSun),0.);vec3 c0=alb*(amb(N)+uSunC*nl*shadow(wp,nl));if(night>.5)c0+=alb*lmap(wp.xz)*.05+envr(wp,reflect(I,N))*.10*uWet;o=vec4(fogv(c0,wp),1);return;}
 float y=vu.y,top=vu.z,G0=b.x/20.,fh=max(2.4,b.y/40.);float mod_=floor(vu.x);vec2 uv=vec2(fract(vu.x),0);float ly=float(up),fl=0.;bool ground=b.w>.5&&b.w<1.5;
 vec2 du=dFdx(vu.xy),dv=dFdy(vu.xy);float vs=1./fh;
 if(ground&&y<G0){ly=float(gr);uv.y=clamp(y/max(G0,1.),0.,1.);vs=1./max(G0,1.);if(y<0.){ly=14.;uv.y=.5;}
  if(mixed&&ly!=14.){float h=fract(abs(sin((mod_+1.)*12.9898+a.z*78.233)*43758.5453));int k=int(h*10.);int S[10]=int[10](gr,18,19,20,21,25,26,17,19,18);ly=float(S[k]);}}
 else{float yy=ground?y-G0:y;fl=floor(yy/fh);uv.y=fract(yy/fh);if(y>top-max(.55,0.)&&!(top<G0+fh*.5)){ly=14.;uv.y=.55;}if(yy+fh*(1.-uv.y)>top-(ground?G0:0.)+.25&&uv.y<.999&&!(house&&fl<1.)){if(top-y<fh*.96&&(floor(yy/fh)+1.)*fh>top-(ground?G0:0.)+.3)ly=14.;}}
 vec2 gx=vec2(du.x,du.y*vs),gy=vec2(dv.x,dv.y*vs);vec3 uvl=vec3(uv,ly);
 vec3 D=textureGrad(uFd,uvl,gx,gy).rgb,M=textureGrad(uFv,uvl,gx,gy).rgb;gls=M.b;bool shop=ly>=17.;
 D*=D;vec3 tc=tone(float(tb&7),seed,house);alb=D*(shop?vec3(1):tc*tc);
 float dirt=fbm(vec2(vu.x*3.7+seed*50.,y*.35));alb*=mix(1.,.72+.5*dirt,.75*(1.-gls));if(ground)alb*=.72+.28*smoothstep(0.,1.2,y);
 // 窓のへこみなどの凹凸
 vec3 tx=normalize(vec3(-N.z,0,N.x)),n2=normalize(N+(tx*(M.r-.5)+vec3(0,1,0)*(M.g-.5))*1.5*(1.-gls));
 float nl=max(dot(n2,uSun),0.);float ao=shop?.85:1.;
 vec3 c=alb*(amb(n2)*ao+uSunC*nl*shadow(wp+N*.05,nl));
 float yg=ground?y:y+14.;vec2 q=wp.xz+N.xz*1.6;
 if(night>.5){vec3 L=lmap(q);float fall=exp(-max(yg-2.5,0.)*.16);c+=alb*L*(fall*.95+.05)*(.75+.5*dot(n2,normalize(vec3(N.x,-.4+.05*yg,N.z))));
  vec3 rnd=h3(vec2(mod_*1.7+fl*37.,a.z+fl*11.+float(up)));float p=LIT[int(ly)];if(!shop&&ly<14.5&&up!=6){float flr=h1(vec2(fl,a.z*3.));if(up<4||up==2)p=flr<.35?.9:flr<.6?.45:.08;}
  float on=step(rnd.x,p);vec3 E=textureGrad(uFe,uvl,gx,gy).rgb;E*=E;if(!shop)E*=mix(vec3(1.05,.93,.78),vec3(.88,.97,1.08),step(.72,rnd.y))*(.35+1.1*rnd.z);else E*=.8;if(ly==14.)on=1.;em=E*on*1.25;if(shop){c*=.62;em/=1.+.45*max(em.r,em.g);}c+=em;}
 if(gls>.02){vec3 nn=normalize(N+tx*(h1(vec2(mod_,fl+a.z))-.5)*.035+vec3(0,(h1(vec2(fl,mod_+a.z))-.5)*.03,0));vec3 r=reflect(I,nn);float f=.05+.95*pow(1.-max(dot(-I,nn),0.),5.);vec3 e=envr(wp,r);c=mix(c,e,gls*clamp(f*(night>.5?1.1:1.)+(night>.5?.05:.18),0.,.9));}
 else if(uWet>.5){float f=pow(1.-max(dot(-I,N),0.),4.);c+=envr(wp,reflect(I,n2))*f*.14*(1.-gls);}
 o=vec4(fogv(c,wp),1);}`)
// ---- 地面
export const GCOM=`
uniform sampler2D uGd,uGn,uMask,uWat;uniform sampler2D uRefl;uniform mat4 uReflM;uniform float uReflOn,uReflY;uniform vec4 uHL[8];uniform vec4 uOrg;
vec3 gt(float i,vec2 q,float s,out vec3 nr){vec2 t=q*s,uu=(vec2(mod(i,4.),1.-floor(i/4.))+mix(vec2(.004),vec2(.996),fract(t)))/vec2(4,2);vec2 a=dFdx(t)/vec2(4,2),b=dFdy(t)/vec2(4,2);nr=textureGrad(uGn,uu,a,b).rgb;vec3 c=textureGrad(uGd,uu,a,b).rgb;return c*c;}
vec3 head(vec3 p){vec3 s=vec3(0);if(uNight<.5)return s;for(int i=0;i<8;i++){vec2 d=p.xz-uHL[i].xz;float l=length(d);if(l>40.||uHL[i].y<-900.)continue;vec2 f=vec2(sin(uHL[i].w),cos(uHL[i].w));float c=dot(d/max(l,.1),f);s+=vec3(1.,.95,.85)*smoothstep(.72,.99,c)*9./(6.+l*l*.16)*smoothstep(.2,2.,l);}return s;}
vec3 wetlit(vec3 wp,vec3 N,vec3 I,vec3 alb,float rough,float pud,vec3 L){
 float nl=max(dot(N,uSun),0.);vec3 c=alb*(amb(N)+uSunC*nl*shadow(wp,nl)+L+head(wp));
 float ndv=max(dot(-I,N),0.),f=.025+.975*pow(1.-ndv,5.);vec3 r=reflect(I,N);vec3 e=envr(wp,r);
 if(uReflOn>.5&&uWet>.5){vec4 q=uReflM*vec4(wp.x,uReflY+(wp.y-uReflY)*.5,wp.z,1);vec2 s=q.xy/q.w;float d=length(wp-uCam);vec2 j=N.xz*vec2(.5,1.1)*min(1.,9./d);float bl=mix(.045,.004,pud)*(1.+rough);vec3 m=vec3(0);float w=0.;float dz=h1(gl_FragCoord.xy+fract(uTime)*17.)-.5;for(int i=-3;i<=3;i++){float k=float(i)+dz;float g=exp(-k*k*.16);m+=min(texture(uRefl,s+j+vec2((h1(gl_FragCoord.yx+k*3.)-.5)*bl*.35,k*bl)).rgb,vec3(7))*g;w+=g;}e=mix(e,m/w,smoothstep(120.,70.,d));}
 float k=uWet>.5?mix(.55,1.,pud):.06;if(uWet<.5)e=sky(vec3(r.x,abs(r.y),r.z));
 return c*(1.-f*k)+e*clamp(f*k*1.25+(uWet>.5?mix(.035,.07,pud):0.),0.,1.);}
vec2 ripple(vec2 p){vec2 s=vec2(0);for(int i=0;i<2;i++){vec2 g=p*(2.3+float(i)*1.1)+float(i)*19.,c=floor(g),f=fract(g)-.5;vec3 h=h3(c);float t=fract(uTime*(1.1+h.z*.5)+h.x);vec2 d=f-(h.xy-.5)*.5;float l=length(d),w=l-t*.5;s+=d/max(l,.02)*sin(w*42.)*exp(-abs(w)*16.)*(1.-t)*step(h.y,.8);}return s;}
`
export const ground=(u)=>sh(`out vec3 wp,wn;void main(){vec4 p=modelMatrix*vec4(position,1);wp=p.xyz;wn=normal;gl_Position=projectionMatrix*viewMatrix*p;}`,GCOM+`in vec3 wp,wn;
void main(){vec3 I=normalize(wp-uCam);float d=length(wp-uCam);vec2 q=wp.xz,mu=(q-uOrg.xy)*uOrg.z;vec4 m=texture(uMask,mu/uOrg.w);ivec2 ip=clamp(ivec2(mu),ivec2(0),ivec2(int(uOrg.w)-1));vec4 mf=texelFetch(uMask,ip,0);
 float rd=m.r*16.-8.,bd=m.g*6.,sw=mf.a*5.1;int cl=int(mf.b*255.+.5);vec3 nr,alb;float rough=.7,paved=1.,hgt=0.;float big=fbm(q*.035),mid=fbm(q*.31);
 bool sidew=false;vec3 N=normalize(wn);
 float ws=texture(uWat,mu/uOrg.w).r*16.-8.;
 if(ws>-7.9&&ws>0.&&rd<=.0){ // 川・海: 岸から1段下がった水面
  vec2 sl=I.xz/max(.04,-I.y);float D=2.6;vec2 pw=q+sl*D;float w2=texture(uWat,(pw-uOrg.xy)*uOrg.z/uOrg.w).r*16.-8.,lo=0.,hi=1.;
  if(w2<=0.){for(int i=0;i<7;i++){float m_=(lo+hi)*.5;float k=texture(uWat,(q+sl*D*m_-uOrg.xy)*uOrg.z/uOrg.w).r*16.-8.;if(k>0.)lo=m_;else hi=m_;}float dp=lo*D;vec2 pb=q+sl*dp;vec2 bb=vec2(pb.x+pb.y,dp);vec3 a=vec3(.24,.235,.22)*(.55+.6*fbm(bb*vec2(1.2,2.)))*(fract(bb.y*1.6)<.06||fract(bb.x*.55+floor(bb.y*1.6)*.5)<.03?.55:1.);a*=mix(1.,.4,smoothstep(1.7,2.5,dp));o=vec4(fogv(a*(amb(vec3(0,.2,0))+uSunC*.18+lmap(pb)*.5),wp),1);return;}
  float wd=length(vec3(pw.x,wp.y-D,pw.y)-uCam);vec2 w=vec2(vn(pw*.5+uTime*.4)-.5+(vn(pw*1.9-uTime*.7)-.5)*.5,vn(pw*.5+40.-uTime*.35)-.5+(vn(pw*1.7+uTime*.6)-.5)*.5)*.13*min(1.,60./wd+.12);N=normalize(vec3(w.x,1,w.y));vec3 c=wetlit(wp,N,I,mix(vec3(.02,.045,.05),vec3(.035,.085,.095),1.-uNight),.2,1.,lmap(pw)*.1);o=vec4(fogv(c,vec3(pw.x,wp.y-D,pw.y)),1);return;}
 if(cl==1)cl=9;
 if(rd>-3.&&sw>.05&&rd<sw&&cl!=20&&(rd>.05||cl==7||cl==8||cl==9||cl==11||cl==13||cl==5)){ // 歩道
  sidew=true;float kind=h1(floor(q/220.)+3.);alb=gt(kind<.5?2.:kind<.8?1.:4.,q,kind<.5?.42:.33,nr);alb=mix(alb,vec3(dot(alb,vec3(.33))),.45)*1.05;rough=.55;
  float tac=abs(rd-sw*.5);if(sw>2.7&&tac<.15){alb=vec3(.62,.44,.07)*(.75+.5*mid);vec2 t=fract(q*6.6)-.5;alb*=.8+.35*step(.22,length(t));}
  float cb=sw-rd;if(cb<.16){alb=vec3(.30,.30,.29)*(.8+.5*mid);}if(cb<.02)alb*=.5;}
 else if(rd>0.||cl==20){ // 車道・路地
  bool al=sw<.05;alb=gt(al&&h1(floor(q/90.))<.25?6.:0.,q,.27,nr);alb=mix(alb,vec3(dot(alb,vec3(.33)))*vec3(.96,1.,1.05),.6)*(al?1.02:.82);alb*=.72+.6*big;
  float cut=vn(floor(q*vec2(.11,.16))+.5);alb*=cut>.72?.78:1.;
  float mh=length(fract(q/vec2(31.,23.)+.37)*vec2(31.,23.)-vec2(15.,11.)-4.*h3(floor(q/vec2(31.,23.)+.37)).xy);if(mh<.33&&rd>1.2){alb=vec3(.09,.09,.095)*(mh>.29?.4:1.);vec2 t=fract(q*11.);nr=vec3(step(.5,t.x)*.4+.3,step(.5,t.y)*.4+.3,.3);}
  if(!al&&rd-sw<.5){alb=vec3(.20,.20,.195)*(.8+.4*mid);if(rd-sw<.07)alb*=.35;}else if(al&&rd<.34){alb=vec3(.24,.24,.235)*(.75+.5*mid);if(abs(rd-.32)<.03||fract((q.x+q.y)*.71)<.02)alb*=.45;}
  rough=.5;}
 else if(cl==2||cl==3||cl==4||cl==6){paved=0.;alb=gt(5.,q,.3,nr);alb=mix(alb,vec3(.16,.20,.07),.35)*(.6+.8*big);if(cl==4)alb=mix(alb,vec3(.16,.11,.07),.6);if(cl==6)alb=mix(alb,vec3(.36,.31,.22),smoothstep(.35,.6,mid));if(cl==2&&(vn(q*.055)>.56||bd<1.6)){alb=gt(1.,q,.3,nr)*1.1;paved=1.;}rough=.9;}
 else{float z=h1(floor(q/37.)+float(cl));alb=gt(cl==5?0.:z<.5?6.:z<.75?1.:2.,q,.3,nr);alb=mix(alb,vec3(dot(alb,vec3(.33))),.5)*(cl==8?1.12:.95)*(.78+.45*big);if(cl==5){vec2 t=fract(q/vec2(2.5,5.4));if(t.x<.045&&t.y>.12)alb=vec3(.5);}rough=.6;}
 if(ws>-.55&&rd<=.05){alb=vec3(.34,.33,.31)*(.8+.4*mid)*(ws>-.06?.6:1.);paved=1.;}
 alb*=.80+.35*mid;float ao=.62+.38*smoothstep(0.,1.3,bd);alb*=mix(1.,ao,step(rd,sw+.01));
 float fl=smoothstep(60.,12.,d);vec2 nn=(nr.xy-.5)*mix(.25,.75,fl)*(uWet>.5?.55:1.);
 float pud=0.;if(uWet>.5){float w=fbm(q*.23+5.)*.75+vn(q*1.3)*.13;float gut=!sidew&&rd>0.?smoothstep(1.3,.1,abs(rd-sw-.35)):0.;pud=smoothstep(.50,.60,w+gut*.13)*paved*(sidew?.75:1.);alb*=mix(.74,.52,pud);nn*=1.-.93*pud;nn+=ripple(q)*.10*pud*smoothstep(28.,6.,d);}
 N=normalize(wn+vec3(nn.x,0,-nn.y)*.55);vec3 L=lmap(q);vec3 c=wetlit(wp,N,I,alb,rough,pud*paved+(1.-paved)*0.,L);if(paved<.5)c=alb*(amb(N)+uSunC*max(dot(N,uSun),0.)*shadow(wp,.8)+L+head(wp));
 o=vec4(fogv(c,wp),1);}`,{u})
export const decal=(u)=>sh(`in vec3 aux;out vec3 wp,ax;void main(){vec4 p=modelMatrix*vec4(position,1);wp=p.xyz;ax=aux;gl_Position=projectionMatrix*viewMatrix*p;}`,GCOM+`uniform sampler2D uSign;in vec3 wp,ax;
void main(){vec3 I=normalize(wp-uCam);vec2 q=wp.xz;float w=fbm(q*5.)*.6+vn(q*19.)*.4,a=.9*smoothstep(.22,.42,w);vec3 alb=ax.x>.5&&ax.x<1.5?vec3(.62,.42,.07):vec3(.60,.61,.60);if(ax.x>1.5){a*=texture(uSign,vec2(ax.y,1.-ax.z)).r;}
 if(a<.02)discard;float pud=uWet>.5?smoothstep(.50,.60,fbm(q*.23+5.)*.75+vn(q*1.3)*.13):0.;alb*=uWet>.5?.62:.95;vec3 c=wetlit(wp,normalize(vec3((vn(q*40.)-.5)*.08,1,(vn(q*40.+9.)-.5)*.08)),I,alb,.5,pud*.7,lmap(q));o=vec4(fogv(c,wp),a*mix(1.,.55,pud));}`,{u,tr:1,dw:false,po:1})
// ---- 置いてある物（街灯・電柱・信号・自販機など）と車
export const prop=(o={})=>sh(`
in vec4 col;in vec4 iP,iQ;in float kd;out vec3 wp,wn;out vec4 vc;flat out float vk;flat out vec4 vq;out vec3 lp;
void main(){float s=sin(iP.w),c=cos(iP.w);vec3 p=position*(iQ.x==0.?1.:iQ.x),n=normal;p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);wp=p+iP.xyz;wn=n;vc=col;vk=kd;vq=iQ;lp=position;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1);}`,`
in vec3 wp,wn;in vec4 vc;flat in float vk;flat in vec4 vq;in vec3 lp;
void main(){if(wp.y<uClip)discard;vec3 N=normalize(wn),I=normalize(wp-uCam);if(!gl_FrontFacing)N=-N;vec3 alb=vc.rgb,em=vec3(0);float gl=.1;
 #ifdef CAR
 float par=vk;if(par<.5){float t=vq.y;alb=t<.5?vec3(.75):t<1.5?vec3(.018,.02,.024):t<2.5?vec3(.30,.31,.33):t<3.5?vec3(.03,.06,.16):t<4.5?vec3(.25,.02,.03):t<5.5?vec3(.62,.60,.54):t<6.5?vec3(.03,.10,.07):t<7.5?vec3(.55,.40,.05):vec3(.75);gl=.5;if(abs(lp.x)>.55&&lp.y<1.06&&lp.y>.3){float d_=min(min(abs(lp.z-.98),abs(lp.z+.12)),abs(lp.z+1.12));if(d_<.011)alb*=.18;if(abs(lp.y-.86)<.018&&(abs(lp.z-.06)<.09||abs(lp.z+.98)<.09))alb*=.35;}if(lp.y<.3)alb=vec3(.015);}
 else if(par<1.5){alb=vec3(.008);gl=.95;if(uNight<.5)alb=vec3(.02,.024,.026);}
 else if(par>6.5){float z=lp.z+5.2,u_=fract(z/1.48),hi=step(1.28,lp.y)*step(lp.y,2.42);bool side=abs(lp.x)>1.0,win=side?(hi>.5&&u_>.045&&u_<.955):(lp.y>1.22&&lp.y<2.5&&abs(lp.x)<1.06);if(side&&lp.x<0.&&(abs(lp.z-4.1)<.55||abs(lp.z+.2)<.75))win=lp.y<2.42&&lp.y>.62&&abs(fract(lp.z*1.4)-.5)<.46;if(win){alb=vec3(.02);gl=.9;em=vec3(1.,.93,.8)*(uNight>.5?.30+.5*smoothstep(1.3,2.4,lp.y):.02)*(side||lp.z<0.?1.:.25);if(side&&lp.y<1.75&&fract(z/1.0)>.3&&fract(z/1.0)<.78)em*=.25;}else{float b_=step(.98,lp.y)*step(lp.y,1.14);alb=mix(vec3(.72,.73,.72),vec3(.55,.05,.04),b_);gl=.35;if(side&&lp.y<.9&&abs(fract(z/1.48)-.5)>.49)alb*=.5;}}else if(par<2.5){em=vec3(1.,.95,.86)*(uNight>.5?9.:.6);}else if(par<3.5){em=vec3(1.,.03,.02)*(uNight>.5?(vq.z>.5?6.:1.6):(vq.z>.5?1.:.12));}else if(par<4.5){gl=.05;}else if(par<5.5){em=vec3(.35,1.,.55)*(uNight>.5?2.:.4);}else if(par<6.5){em=alb*(uNight>.5?1.5:0.);gl=.4;}
 #else
 float e=vc.a;if(vk>.5&&vk<3.5){float ax=step(.7,abs(sin(iAx())));}
 em=alb*e*(uNight>.5?1.:.12);
 #endif
 float nl=max(dot(N,uSun),0.);vec3 L=lmap(wp.xz+N.xz*.6)*(.55+.45*max(N.y,0.))*exp(-max(wp.y-vq.w-3.,0.)*.13);
 vec3 c=alb*(amb(N)+uSunC*nl*shadow(wp,nl)+L)+em;float f=.04+.96*pow(1.-max(dot(-I,N),0.),5.);c=mix(c,envr(wp,reflect(I,N)),clamp(f*gl*1.3+gl*gl*.06,0.,.85));o=vec4(fogv(c,wp),1);}`.replace(/ float e=vc\.a;if\(vk.*\n/,` float e=vc.a;if(vk>.5&&vk<6.5){float t=mod(uTime+vq.y*9.,60.);int st=t<26.?0:t<29.?1:2;if(vq.z>.5)st=t<31.?2:t<57.?0:t<60.?1:2;int k=int(vk+.5);bool on=k==1?st==0:k==2?st==1:k==3?st==2:k==4?(st==2&&t>1.):st!=2;if(k==5&&false)on=false;e=on?e:0.;if(!on)alb*=.12;}\n`),{side:T.DoubleSide,...o})
export const signm=()=>sh(`in vec4 iP,iQ,iR;out vec3 wp,wn,lo;flat out vec4 sq;void main(){vec3 p=position*vec3(iQ.x,iQ.y,iQ.z),n=normal;float s=sin(iQ.w),c=cos(iQ.w);lo=position;sq=iR;p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);wn=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);wp=p+iP.xyz;if(abs(normal.z)<.5)lo.x=9.;else if(normal.z<0.)lo.x=-lo.x;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1);}`,`uniform sampler2D uSign;in vec3 wp,wn,lo;flat in vec4 sq;
void main(){if(wp.y<uClip)discard;vec3 I=normalize(wp-uCam),c;float i=sq.x;vec2 u=clamp(lo.xy+.5,.0,1.);if(lo.x>2.)c=vec3(.12);else{vec2 r=i<31.5?vec2((mod(i,16.)+mix(.015,.985,u.x))*128.,(floor(i/16.)+1.-u.y)*512.):vec2((mod(i-32.,4.)+mix(.01,.99,u.x))*512.,1024.+(floor((i-32.)/4.)+mix(.985,.015,u.y))*128.);c=texture(uSign,vec2(r.x,2048.-r.y)/2048.).rgb;c*=c;}
 float off=step(h1(vec2(i,floor(sq.y*99.))),.06);vec3 e=c*(uNight>.5?mix(1.5,.05,off):0.);float nl=max(dot(wn,uSun),0.);o=vec4(fogv(c*(amb(wn)+uSunC*nl*shadow(wp+wn*.1,nl))+e+lmap(wp.xz)*c*.1,wp),1);}`,{side:T.DoubleSide})
export const tree=(u,leaf)=>sh(`in vec4 iP,iQ;in vec2 cu;in float kd;out vec3 wp,wn;out vec2 u;flat out float k;void main(){float s=sin(iP.w),c=cos(iP.w);vec3 p=position*iQ.x,n=normal;p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);wp=p+iP.xyz;wp.xz+=sin(uTime*1.3+wp.xz*.4+p.y)*.03*max(p.y-2.,0.)*.5;wn=n;u=cu;k=kd;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1);}`,`uniform sampler2D uLeaf;in vec3 wp,wn;in vec2 u;flat in float k;void main(){if(wp.y<uClip)discard;vec3 N=normalize(wn),alb=vec3(.10,.075,.055);float a=1.;if(k>.5){vec4 t=texture(uLeaf,u);a=t.a;if(a<.42)discard;alb=t.rgb*t.rgb*vec3(.62,.42,.50)*(.50+.55*fract(k*7.7));}
 float nl=max(dot(N,uSun),0.)*.7+.3*step(.5,k);vec3 L=lmap(wp.xz);vec3 c=alb*(amb(N)*(k>.5?.9:1.)+uSunC*nl*shadow(wp,.5)+L*(.55-.45*N.y)*.8);if(uWet>.5&&k<.5)c*=.7;o=vec4(fogv(c,wp),1);}`,{u,side:T.DoubleSide})
// ---- 人
export const person=(u)=>sh(`
uniform sampler2D uBone;in vec4 bi,bw;in vec4 pt;in vec4 iP,iA,iC;out vec3 wp,wn;out vec2 sh_;flat out vec4 cc;flat out float part,sk;
vec4 row(float b,float r,float f){return texelFetch(uBone,ivec2(int(b*3.+r),int(f)),0);}
void main(){part=pt.x;sk=iA.w;vec3 p=position,n=normal;bool hide=(part>5.5&&iA.w<.5);mat3x4 m=mat3x4(0.);float f0=iA.x+floor(iA.y),f1=iA.x+mod(floor(iA.y)+1.,32.),t=fract(iA.y);
 for(int i=0;i<4;i++){float w=bw[i];if(w<.004)continue;for(int r=0;r<3;r++)m[r]+=w*mix(row(bi[i]*255.,float(r),f0),row(bi[i]*255.,float(r),f1),t);}
 vec4 q=vec4(p,1);p=vec3(dot(m[0],q),dot(m[1],q),dot(m[2],q));n=vec3(dot(m[0].xyz,n),dot(m[1].xyz,n),dot(m[2].xyz,n));p*=iA.z;float s=sin(iP.w),c=cos(iP.w);p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);wp=p+iP.xyz;wn=n;sh_=vec2(pt.y,position.y);cc=iC;if(hide)wp=vec3(0,-99,0);gl_Position=projectionMatrix*viewMatrix*vec4(wp,1);}`,`
in vec3 wp,wn;in vec2 sh_;flat in vec4 cc;flat in float part,sk;vec3 up(float f){return vec3(floor(f/65536.),mod(floor(f/256.),256.),mod(f,256.))/255.;}
void main(){if(wp.y<uClip)discard;int k=int(part+.5);if(k==4&&sk>.5&&sh_.y>.46)discard;vec3 N=normalize(wn),I=normalize(wp-uCam);vec3 a=k==0?up(cc.x):k==1?vec3(.75):k==2?up(cc.y):k==3?up(cc.z):k==5?vec3(.16,.14,.13):up(cc.w);a*=a;float v=sh_.x;if(k==0){if(v>.3&&v<.7)a=mix(a,vec3(.42,.10,.09),.65);else if(v<.3)a=up(cc.y)*up(cc.y)*.6+.005;}else if(k==1)a=vec3(v*v);
 if(k==3){if(abs(sh_.y-.98)<.006)a*=.55;if(v<.5)a*=.5;}if(k==2)a*=.55+.6*v;if(k==4&&sk>.5)a=vec3(.022,.02,.02);
 float nl=max(dot(N,uSun),0.),wr=k==0?.35:.15;vec3 L=lmap(wp.xz+N.xz*1.1);float ndl=(N.y*.5+.5);vec3 c=a*(amb(N)*(uNight>.5?1.7:1.)+uSunC*max((dot(N,uSun)+wr)/(1.+wr),0.)*shadow(wp,nl)+L*(.35+.65*ndl));
 float f=pow(1.-max(dot(-I,N),0.),4.);c+=envr(wp,reflect(I,N))*f*(k==2?.30:k==5?.35:k==0?.12:.16);if(k==2){float s=pow(max(dot(N,normalize(vec3(0,1,0)-I)),0.),22.);c+=(L*.12+uSunC*.03)*s*.4;}
 o=vec4(fogv(c,wp),1);}`,{u,side:T.DoubleSide})
export const umb=()=>sh(`in vec4 iP,iQ;in float kd;out vec3 wp,wn;flat out vec2 k;void main(){float s=sin(iP.w),c=cos(iP.w);vec3 p=position,n=normal;p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);wp=p+iP.xyz;wn=n;k=vec2(kd,iQ.x);gl_Position=projectionMatrix*viewMatrix*vec4(wp,1);}`,`in vec3 wp,wn;flat in vec2 k;vec3 up(float f){return vec3(floor(f/65536.),mod(floor(f/256.),256.),mod(f,256.))/255.;}
void main(){if(wp.y<uClip)discard;vec3 N=normalize(wn),I=normalize(wp-uCam);if(dot(N,I)>0.)N=-N;bool vinyl=k.y<0.;vec3 a=vinyl?vec3(.5):up(k.y);a*=a;float al=1.;if(k.x<.5){if(vinyl)al=.16;}else a=vec3(.25);float f=.04+.96*pow(1.-max(dot(-I,N),0.),4.);vec3 L=lmap(wp.xz);vec3 c=a*(amb(N)+uSunC*.4+L*.7)+envr(wp,reflect(I,N))*(f*.9+.03)+(vinyl&&k.x<.5?L*.10*step(.93,vn(wp.xz*60.)):vec3(0));if(vinyl&&k.x<.5)al=clamp(al+f*.6,0.,.9);o=vec4(fogv(c,wp),al);}`,{side:T.DoubleSide,tr:1})
export const blob=()=>sh(`in vec4 iP,iQ;out vec2 u;out float s_;void main(){u=position.xz*2.;float s=sin(iP.w),c=cos(iP.w);vec3 p=position*vec3(iQ.x,1,iQ.y);p=vec3(c*p.x+s*p.z,0,-s*p.x+c*p.z)+iP.xyz;s_=iQ.z;gl_Position=projectionMatrix*viewMatrix*vec4(p,1);}`,`in vec2 u;in float s_;void main(){float r=s_>1.5?max(abs(u.x),abs(u.y)):length(u);o=vec4(0,0,0,.62*smoothstep(1.,s_>1.5?.72:.1,r));}`,{tr:1,dw:false,po:1})
export const far=()=>sh(`in vec4 iP,iQ;out vec3 wp,wn,lo;flat out vec4 q;void main(){float s=sin(iP.w),c=cos(iP.w);vec3 p=position*iQ.xyz,n=normal;lo=abs(normal.y)>.5?vec3(-9):vec3(abs(normal.x)>.5?p.z:p.x,p.y+iQ.y*.5,normal.x);p=vec3(c*p.x-s*p.z,p.y+iQ.y*.5,s*p.x+c*p.z);wn=vec3(c*n.x-s*n.z,n.y,s*n.x+c*n.z);wp=p+iP.xyz;q=iQ;vec2 m=iP.xz;if(m.x>uWin.x&&m.y>uWin.y&&m.x<uWin.z&&m.y<uWin.w)wp.y=-999.;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1);}`,`in vec3 wp,wn,lo;flat in vec4 q;void main(){if(wp.y<uClip)discard;vec3 a=vec3(.42,.42,.43)*(.7+.5*fract(q.x*3.7));vec3 em=vec3(0);if(lo.x>-8.){vec2 g=vec2(lo.x/3.4+50.,lo.y/3.4),c=floor(g),f=fract(g);float w=step(.14,f.x)*step(f.x,.86)*step(.3,f.y)*step(f.y,.85);float px=length(fwidth(g));w=mix(w,.45,smoothstep(.4,1.2,px));a=mix(a,vec3(.07,.09,.12),w*.8);vec3 h=h3(c+floor(q.x*9.)+q.z);float on=mix(step(h.x,.38),.38,smoothstep(.4,1.2,px));em=mix(vec3(1.,.72,.42),vec3(.85,.95,1.),step(.6,h.y))*w*on*(.3+h.z)*.55*uNight;}
 float nl=max(dot(wn,uSun),0.);vec3 c=a*(amb(wn)+uSunC*nl)+em;if(uNight>.5&&q.w>.5&&lo.y>q.y-2.5)c+=vec3(1.5,.04,.03)*step(.5,fract(uTime*.5+q.x))*step(fract(lo.x*.1),.06);o=vec4(fogv(c,wp),1);}`)
export const fterr=()=>sh(`out vec3 wp,wn;out float w;void main(){vec3 p=position;wp=p;w=p.y;wn=normal;gl_Position=projectionMatrix*viewMatrix*vec4(p,1);}`,`in vec3 wp,wn;in float w;void main(){if(wp.x>uWin.x+4.&&wp.z>uWin.y+4.&&wp.x<uWin.z-4.&&wp.z<uWin.w-4.)discard;if(wp.y<uClip)discard;vec3 I=normalize(wp-uCam),N=normalize(wn);vec3 a=w>28.?vec3(.045,.075,.03):vec3(.14,.14,.13);a*=.7+.6*fbm(wp.xz*.02);vec3 c=a*(amb(N)+uSunC*max(dot(N,uSun),0.));if(w<.35){vec3 r=reflect(I,vec3(0,1,0));float f=.03+.97*pow(1.-max(-I.y,0.),5.);c=mix(vec3(.015,.05,.07)*(uNight>.5?.1:1.),sky(r),f*.8);}else if(uNight>.5&&w<28.){vec2 g=floor(wp.xz/26.);vec3 h=h3(g);float d=length(fract(wp.xz/26.)-.5-(h.xy-.5)*.6);c+=mix(vec3(1.,.7,.4),vec3(.8,.9,1.),h.z)*smoothstep(.09,.0,d)*.8*step(.35,h.x);}o=vec4(fogv(c,wp),1);}`)
