# 人の作り直し: 体(MakeHuman CC0)に、布の計算でしわを付けた服・束の髪・靴・かばんを着せる。 benv/bin/python people2.py 組名...
import sys,os,math,random,json,pickle
SRC=open('people.py').read().split("out=bytearray()")[0];exec(SRC)
import bpy,bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
WHO=sys.argv[1:]
B2=lambda a:np.stack([a[:,0],-a[:,2],a[:,1]],1);U2=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1)
def smooth01(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def mkmesh(n,v,f):
    me=bpy.data.meshes.new(n);me.from_pydata([tuple(x) for x in B2(np.asarray(v))],[],[list(map(int,q)) for q in f]);me.update();o=bpy.data.objects.new(n,me);bpy.context.scene.collection.objects.link(o);return o
def getmesh(o):
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg);m=e.to_mesh();v=np.array([x.co[:] for x in m.vertices]);f=[tuple(p.vertices) for p in m.polygons];e.to_mesh_clear();return U2(v),f
def body(fem):
    s='female' if fem else 'male'
    P=V+tgt(f'asian-{s}-young')+tgt(f'universal-{s}-young-averagemuscle-averageweight')
    if fem:P=P+tgt(f'universal-{s}-young-averagemuscle-minweight',.35)-tgt(f'universal-{s}-young-averagemuscle-averageweight',.35)
    P=P*.1;bi=sorted({i for gr,f in F if gr=='body' for i,_ in f});P[:,1]-=P[bi,1].min();P*=(1.60 if fem else 1.72)/P[bi,1].max()
    return P,{b:head(P,b) for b in BN},bi
def nrm(P,fs):
    N=np.zeros_like(P)
    for q in fs:
        for j in range(1,len(q)-1):
            a=np.cross(P[q[j]]-P[q[0]],P[q[j+1]]-P[q[0]])
            for i in(q[0],q[j],q[j+1]):N[i]+=a
    return N/np.maximum(1e-9,np.linalg.norm(N,axis=1))[:,None]
def simpose(J):
    """布を落ちつかせる姿勢: 腕を下ろして立つ"""
    Q={b:np.eye(3) for b in BN}
    for s,sg in(('_l',1),('_r',-1)):
        u=J['lowerarm'+s]-J['upperarm'+s];f=J['hand'+s]-J['lowerarm'+s];Q['upperarm'+s]=align(u,np.array([sg*.30,-1,.02]));Q['lowerarm'+s]=align(f,np.array([sg*.20,-1,.16]));Q['hand'+s]=Q['lowerarm'+s]
    P={'pelvis':J['pelvis'].copy()}
    for b in BN[1:]:P[b]=P[PA[b]]+Q[PA[b]]@(J[b]-J[PA[b]])
    m=np.zeros((len(BN),3,4))
    for i,b in enumerate(BN):m[i,:,:3]=Q[b];m[i,:,3]=P[b]-Q[b]@J[b]
    return m
def skin(p,w,m):
    M=np.einsum('vb,bij->vij',w,m);return np.einsum('vij,vj->vi',M[:,:,:3],p)+M[:,:,3]
def unskin(p,w,m):
    M=np.einsum('vb,bij->vij',w,m);return np.linalg.solve(M[:,:,:3],(p-M[:,:,3])[:,:,None])[:,:,0]
def norm(w):return w/np.maximum(1e-9,w.sum(1))[:,None]
def sub(v,f,w,extra,lv=1):
    """細かく割る（重みも一緒に）"""
    for _ in range(lv):
        bm={};nv=[*v];nw=[*w];ne=[*extra];nf=[]
        def mid(a,b):
            k=(min(a,b),max(a,b))
            if k not in bm:bm[k]=len(nv);nv.append((v[a]+v[b])/2);nw.append((w[a]+w[b])/2);ne.append((extra[a]+extra[b])/2)
            return bm[k]
        for q in f:
            if len(q)==4:
                e=[mid(q[i],q[(i+1)%4]) for i in range(4)];c=len(nv);nv.append(sum(v[i] for i in q)/4);nw.append(sum(w[i] for i in q)/4);ne.append(sum(extra[i] for i in q)/4)
                for i in range(4):nf.append((q[i],e[i],c,e[i-1]))
            else:
                e=[mid(q[i],q[(i+1)%3]) for i in range(3)];nf+=[(q[0],e[0],e[2]),(q[1],e[1],e[0]),(q[2],e[2],e[1]),(e[0],e[1],e[2])]
        # 角を丸める（輪郭の頂点は動かさない）
        v2=np.array(nv);ad=[set() for _ in nv];cnt={}
        for q in nf:
            for i in range(len(q)):a,b=q[i],q[(i+1)%len(q)];ad[a].add(b);ad[b].add(a);k=(min(a,b),max(a,b));cnt[k]=cnt.get(k,0)+1
        ed={i for k,c in cnt.items() if c==1 for i in k};v3=v2.copy()
        for i in range(len(nv)):
            A=[j for j in ad[i] if i not in ed or (j in ed and cnt.get((min(i,j),max(i,j)))==1)]
            if A:v3[i]=v2[i]*.5+v2[A].mean(0)*.5
        v=v3;w=np.array(nw);extra=np.array(ne);f=nf
    return v,f,w,extra
def cloth(v,f,pin,col,frames,o):
    bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.frame_start=1;sc.frame_end=frames+2
    for cv,cf,t in col:
        c=mkmesh('c',cv,cf);bpy.context.view_layer.objects.active=c;c.modifiers.new('co','COLLISION');c.collision.thickness_outer=t;c.collision.cloth_friction=12;c.collision.damping=.8
    g=mkmesh('g',v,f);vg=g.vertex_groups.new(name='pin')
    for i,p in enumerate(pin):
        if p>0:vg.add([i],float(p),'REPLACE')
    m=g.modifiers.new('cl','CLOTH');s=m.settings;s.quality=o.get('q',7);s.mass=o.get('mass',.3);s.tension_stiffness=s.compression_stiffness=o.get('ten',14);s.shear_stiffness=o.get('sh',5);s.bending_stiffness=o.get('bend',.25);s.tension_damping=s.compression_damping=8;s.bending_damping=.6;s.air_damping=2.5;s.vertex_group_mass='pin';s.pin_stiffness=1
    s.shrink_min=o.get('shrink',-.05);m.collision_settings.distance_min=.004;m.collision_settings.collision_quality=3;m.collision_settings.use_self_collision=o.get('self',True);m.collision_settings.self_distance_min=.003;m.point_cache.frame_end=frames+2
    for k in range(1,frames+1):sc.frame_set(k)
    r,_=getmesh(g);return r
def decim(v,f,ratio):
    bpy.ops.wm.read_factory_settings(use_empty=True);o=mkmesh('d',v,f);t=o.modifiers.new('t','TRIANGULATE');m=o.modifiers.new('d','DECIMATE');m.ratio=ratio;return getmesh(o)
def near(src,q):
    from mathutils.kdtree import KDTree
    k=KDTree(len(src));[k.insert(tuple(p),i) for i,p in enumerate(src)];k.balance();return np.array([k.find(tuple(p))[1] for p in q])
OPT={'m1':dict(fem=False,top='hood',leg=(.094,.070),bag=1,hair='short'),'m2':dict(fem=False,top='coat',len=.50,leg=(.086,.056),bag=0,hair='side'),'f1':dict(fem=True,top='coat',len=.56,leg=(.074,.046),bag=0,hair='long'),'f2':dict(fem=True,top='knit',leg=None,bag=0,hair='bob')}
def build(name):
    O=OPT[name];fem=O['fem'];P,J,bi=body(fem);rng=random.Random(7+len(name)+ord(name[-1]));m=simpose(J);dom=WT.argmax(1);hip=J['thigh_l'][1];knee=J['calf_l'][1];neck=J['neck_01'][1];parts=[]
    fb=[[i for i,_ in f] for gr,f in F if gr=='body'];ft=[[i for i,_ in f] for gr,f in F if gr=='helper-tights'];NB=nrm(P,fb);NT=nrm(P,ft);WN=norm(WT+1e-12)
    eyeL=P[list({i for gr,f in F if gr=='helper-l-eye' for i,_ in f})].mean(0);eyeR=eyeL*[-1,1,1]
    bw=WN[:len(P)];Pb=skin(P,bw,m);bodyc=(Pb,fb,.006)
    def put(part,v,f,w,sh,uv=None,lod=True):parts.append(dict(part=part,v=np.asarray(v,float),f=f,w=norm(np.asarray(w,float)),sh=np.asarray(sh,float),uv=np.zeros((len(v),2)) if uv is None else np.asarray(uv,float)))
    def pickf(fs):
        k={};ix=[];ff=[]
        for q in fs:
            g=[]
            for i in q:
                if i not in k:k[i]=len(ix);ix.append(i)
                g.append(k[i])
            ff.append(tuple(g))
        return np.array(ix),ff
    # ---- はだ
    hd=[q for q in fb if all(BN[dom[i]] in('head','neck_01') for i in q) or (P[q][:,1].min()>neck-.05 and abs(P[q][:,0]).max()<.09)]
    hn=[q for q in fb if any(BN[dom[i]].startswith('hand') for i in q) and all(BN[dom[i]].startswith(('hand','lowerarm')) for i in q)]
    lg=[q for q in fb if P[q][:,1].max()<hip-.1 and P[q][:,1].min()>.05] if O['leg'] is None else []
    ids,ff=pickf(hd+hn);uvt={}
    for gr,f in F:
        if gr=='body':
            for i,t in f:uvt.setdefault(i,t)
    sh=[]
    for i in ids:
        p=P[i];s=1.
        if BN[dom[i]]=='head' and i in uvt:
            u=VT[uvt[i]];l=lips[min(lips.shape[0]-1,int((1-u[1])*lips.shape[0])),min(lips.shape[1]-1,int(u[0]*lips.shape[1]))]
            if l>.5 and p[1]<eyeL[1]-.03:s=.45
            for e in(eyeL,eyeR):
                dx,dy=p[0]-e[0],p[1]-e[1]
                if abs(dx)<.021 and .014-abs(dx)*.15<dy<.023 and p[2]>e[2]:s=.1
                if abs(dx)<.016 and .003<dy<.0075 and p[2]>e[2]+.006:s=.18
        sh.append(s)
    put(0,P[ids],ff,WN[ids],sh)
    if lg:ids,ff=pickf(lg);put(4,P[ids]+NB[ids]*.0015,ff,WN[ids],np.ones(len(ids))) # タイツ
    for g,e in(('helper-l-eye',eyeL),('helper-r-eye',eyeR)):
        ids,ff=pickf([[i for i,_ in f] for gr,f in F if gr==g]);w=np.zeros((len(ids),len(BN)));w[:,BI['head']]=1;N=nrm(P,[[i for i,_ in f] for gr,f in F if gr==g]);put(1,P[ids],ff,w,[.06 if math.hypot(P[i][0]-e[0],P[i][1]-e[1])<.0062 and N[i][2]>0 else .8 for i in ids])
    # ---- 服の型
    dn=[BN[d] for d in dom]
    def base(fs,off,lv):
        ids,ff=pickf(fs);v=P[ids].copy();ex=np.array([1. if dn[i].startswith(('upper','lower','hand')) else 0. for i in ids])[:,None];v=v+NT[ids]*off(ids)[:,None];return sub(v,ff,WN[ids],ex,lv)
    lo=O.get('len',0);hemy=hip-(.02 if lo else .085)
    tq=[q for q in ft if P[q][:,1].min()>hip-.015 and P[q][:,1].max()<neck+.055 and not any(dn[i].startswith('hand') for i in q)]
    def toff(ids):
        r=[]
        for i in ids:
            y=P[i][1]
            if dn[i].startswith('lowerarm'):r.append(.020 if name!='f2' else .012)
            elif dn[i].startswith('upperarm'):r.append(.021 if name!='f2' else .014)
            else:r.append((.030 if O['top']!='knit' else .018)*smooth01(neck+.03,neck-.10,y)+.008)
        return np.array(r)
    v,f,w,ex=base(tq,toff,2);arm=ex[:,0]
    # 胴は筒にして、体の線を出しすぎない
    c=np.array([0,0,J['spine_02'][2]+.01]);a=np.arctan2(v[:,2]-c[2],v[:,0]);r=np.hypot(v[:,0],v[:,2]-c[2]);k=smooth01(J['spine_03'][1]+.06,J['spine_02'][1],v[:,1])*(1-smooth01(.25,.6,arm));wx=(.150 if fem else .178);wz=(.112 if fem else .128);e=1/np.sqrt((np.cos(a)/wx)**2+(np.sin(a)/wz)**2);s=np.where(r<e,1+(e/np.maximum(r,1e-4)-1)*k,1);v[:,0]*=s;v[:,2]=c[2]+(v[:,2]-c[2])*s
    bdy={};[bdy.__setitem__((min(q[i],q[(i+1)%len(q)]),max(q[i],q[(i+1)%len(q)])),bdy.get((min(q[i],q[(i+1)%len(q)]),max(q[i],q[(i+1)%len(q)])),0)+1) for q in f for i in range(len(q))]
    edge=sorted({i for kk,n in bdy.items() if n==1 for i in kk});hem=[i for i in edge if v[i][1]<hip+.05 and arm[i]<.5]
    if lo: # コート: すそを下へのばす
        hs=set(hem);nb={i:[] for i in hem}
        for (i0,i1),k in bdy.items():
            if k==1 and i0 in hs and i1 in hs:nb[i0].append(i1);nb[i1].append(i0)
        lp=[hem[0]];seen={hem[0]}
        while True:
            nx=[i for i in nb[lp[-1]] if i not in seen]
            if not nx:break
            lp.append(nx[0]);seen.add(nx[0])
        print(name,'すそ',len(hem),'->',len(lp));hem=lp;n=len(hem);an=np.unwrap([math.atan2(v[i][2]-c[2],v[i][0]) for i in hem]);sg=1 if an[-1]>an[0] else -1;rd=np.array([np.hypot(v[i][0],v[i][2]-c[2]) for i in hem]);kk=np.arange(n);u=sg*(an-an[0]);u2=np.concatenate([u-2*math.pi,u,u+2*math.pi]);ke=np.ones(9)/9;us=np.convolve(u2,ke,'same')[n:2*n];us=np.maximum.accumulate(us+kk*1e-4);rs=np.convolve(np.concatenate([rd]*3),ke,'same')[n:2*n]
        for j,i in enumerate(hem):aa=an[0]+sg*us[j];v[i]=[rs[j]*math.cos(aa),hemy,c[2]+rs[j]*math.sin(aa)]
        rows=int(lo/.022);pv=hem;V2=[*v];W2=[*w];A2=[*arm];f=list(f)
        for rr in range(1,rows+1):
            t=rr/rows;cur=[]
            for i in hem:
                p=v[i].copy();fl=1+.16*t;p[0]*=fl;p[2]=c[2]+(p[2]-c[2])*fl;p[1]=hemy-lo*t;q=np.zeros(len(BN));y01=min(1,t*lo/(hip-knee)*.9);l=.5+.5*max(-1,min(1,p[0]/.10));q[BI['pelvis']]=1-y01*.8;q[BI['thigh_l']]=.8*y01*l;q[BI['thigh_r']]=.8*y01*(1-l);cur.append(len(V2));V2.append(p);W2.append(q);A2.append(0)
            gap=max(range(n),key=lambda j:0) # 前あき
            for j in range(n):
                j2=(j+1)%n;ang=math.atan2(v[hem[j]][2]-c[2],v[hem[j]][0])
                if abs(wrapa(ang-math.pi/2))<.05 and rr>3:continue
                f.append((pv[j],cur[j],cur[j2],pv[j2]))
            pv=cur
        v=np.array(V2);w=np.array(W2);arm=np.array(A2)
    else:
        v[hem,1]=hemy;v[hem,0]*=.965;v[hem,2]=c[2]+(v[hem,2]-c[2])*.965
    pin=np.where(arm<.5,smooth01(neck-.035,neck+.0,v[:,1]),0);wrist=np.array([max(0,1-np.linalg.norm(p-J['hand'+('_l' if p[0]>0 else '_r')])/.05) for p in v]);pin=np.maximum(pin,(wrist>.1)*.35)
    if not lo and O['top']=='hood':pin=np.maximum(pin,(v[:,1]<hemy+.012)*(arm<.5)*.5)
    T_=(v,f,w,pin);under=[bodyc]
    # ---- ズボン / スカート
    if O['leg']:
        pq=[q for q in ft if P[q][:,1].max()<hip+.10 and P[q][:,1].min()>.035 and not any(dn[i].startswith(('hand','upper','lower')) for i in q)]
        v,f,w,ex=base(pq,lambda ids:np.full(len(ids),.008),2)
        for s in('_l','_r'):
            A,B=J['thigh'+s],J['foot'+s];sel=((v[:,0]>0)==(s=='_l'))&(v[:,1]<hip-.06);t=np.clip((A[1]-v[sel][:,1])/(A[1]-B[1]),0,1);cc=A+(B-A)*t[:,None];cc[:,2]+=.004;d=v[sel]-cc;d[:,1]=0;l=np.linalg.norm(d,axis=1);want=O['leg'][0]+(O['leg'][1]-O['leg'][0])*t;k=np.maximum(1,want/np.maximum(l,1e-4));q=cc+d*k[:,None];q[:,1]=v[sel][:,1];v[sel]=q
        pin=smooth01(hip+.02,hip+.06,v[:,1]);ank=v[:,1]<.07;pin=np.maximum(pin,ank*.25)
        v=unskinfix(v,w,m,lambda q:cloth(q,f,pin,[bodyc],24,dict(bend=.3,shrink=-.07,mass=.35)));put(4,v,f,w,np.ones(len(v)));under=[(skin(v,norm(w),m),f,.007)]+under
    else:
        n=96;rows=30;V2=[];W2=[];f=[];R0=(.128,.105)
        for rr in range(rows+1):
            t=rr/rows
            for j in range(n):
                an=j/n*2*math.pi;fl=1+.55*t+.06*t*math.cos(an*16);y=hip+.07-.50*t;V2.append([math.cos(an)*R0[0]*fl,y,J['pelvis'][2]+.0+math.sin(an)*R0[1]*fl]);y01=max(0,min(1,(hip-y)/(hip-knee)*.9));l=.5+.5*max(-1,min(1,V2[-1][0]/.10));q=np.zeros(len(BN));q[BI['pelvis']]=1-y01*.8;q[BI['thigh_l']]=.8*y01*l;q[BI['thigh_r']]=.8*y01*(1-l);W2.append(q)
            if rr:
                for j in range(n):j2=(j+1)%n;f.append(((rr-1)*n+j,(rr-1)*n+j2,rr*n+j2,rr*n+j))
        v=np.array(V2);w=np.array(W2);pin=smooth01(hip+.03,hip+.06,v[:,1]);v=unskinfix(v,w,m,lambda q:cloth(q,f,pin,[bodyc],26,dict(bend=.2,shrink=0,mass=.3)));put(6,v,f,w,np.ones(len(v)));under=[(skin(v,norm(w),m),f,.006)]+under
    v,f,w,pin=T_
    v=unskinfix(v,w,m,lambda q:cloth(q,f,pin,under,26,dict(bend=.35 if O['top']!='knit' else .15,shrink=-.085 if O['top']=='hood' else -.05,mass=.35)))
    top=(v,f,w);put(3,v,f,w,np.ones(len(v)))
    # ---- 靴: 足の形から型を作る
    for s in('_l','_r'):
        an=J['foot'+s];tb=J['ball'+s];d=tb-an;d[1]=0;d/=np.linalg.norm(d);sd=np.array([d[2],0,-d[0]]);fv=P[[i for i in bi if dn[i] in('foot'+s,'ball'+s) and P[i][1]<.09]];al=(fv-an)@d;a0,a1=al.min()-.012,al.max()+.014;n=28;V2=[];f=[];sh=[];W2=[];Lc=(a0+a1)/2
        mid_=((fv-an)@sd);rows=[(-.000,1.0,.0),(.002,1.04,.0),(.022,1.05,.0),(.027,1.0,.35),(.034,.985,.45),(.05,.95,.5),(.066,.84,.55),(.082,.62,.6),(.10,.50,.65),(.115,.46,.65)]
        for ri,(y,k,g) in enumerate(rows):
            for j in range(n):
                t=j/n*2*math.pi;ct,st=math.cos(t),math.sin(t);u=(abs(ct)**.8)*math.copysign(1,ct);hw=(.046 if fem else .052)*(1+.10*u-.16*max(0,-u));la=(a1-a0)/2*k;
                if ri>=5:al2=(a0+.045+(.045 if ri<8 else .04)*u) if ri>=8 else (Lc-(ri-4)*.016+la*u*(1-.07*(ri-4)))
                else:al2=Lc+la*u
                yy=y*(1 if ri<5 else 1);top_=.050+.045*max(0,min(1,(Lc+.02-al2)/.09));yy=min(yy,top_) if ri<8 else yy
                p=an+d*al2+sd*(mid_.mean()*max(0,min(1,(al2+.02)/.1))+hw*k*(abs(st)**.85)*math.copysign(1,st));p[1]=yy+.002;V2.append(p);sh.append(1. if ri<3 else .0);q=np.zeros(len(BN));b=float(smooth01(-.02,.02,np.array((p-tb)@d)));q[BI['ball'+s]]=b;q[BI['foot'+s]]=1-b;W2.append(q)
            if ri:
                for j in range(n):j2=(j+1)%n;f.append(((ri-1)*n+j,ri*n+j,ri*n+j2,(ri-1)*n+j2))
        put(5,V2,f,W2,sh)
    # ---- フード・えり・かばん
    sp=np.zeros(len(BN));sp[BI['spine_03']]=1
    if O['top']=='hood':
        n=40;mm=14;V2=[];f=[]
        for i in range(n+1):
            t=(i/n*2-1);an=-math.pi/2+t*2.45;bk=math.cos(t*1.25)**2;rx,rz=.080+.018*bk,.078+.034*bk
            for j in range(mm):
                b=j/mm*2*math.pi;ww=.020+.026*bk;hh=.030+.030*bk;dr=math.cos(b)*ww*(1+.15*math.sin(5*t+3*b));dy=math.sin(b)*hh-.030*bk*(1-math.cos(b))*.5-.006*math.sin(9*t)*bk;V2.append([(rx+dr)*math.cos(an)*1.0,neck+.035-.045*(1-bk)+dy-.01*bk,J['neck_01'][2]-.012+(rz+dr)*math.sin(an)])
            if i:
                for j in range(mm):j2=(j+1)%mm;f.append(((i-1)*mm+j,(i-1)*mm+j2,i*mm+j2,i*mm+j))
        put(3,V2,f,[sp]*len(V2),[.9]*len(V2))
    elif O['top']=='coat':
        n=40;V2=[];f=[];pr=[(.0,-.018),(.008,.022),(.016,.030),(.028,.018),(.040,-.028)]
        for i in range(n+1):
            t=(i/n*2-1);an=-math.pi/2+t*2.75
            for dr,dy in pr:V2.append([(.070+dr)*math.cos(an)*(1.04 if not fem else .9),neck+.028+dy-.05*abs(t)**3,J['neck_01'][2]+.002+(.072+dr)*math.sin(an)*(1 if not fem else .9)])
            if i:
                for j in range(4):q=(i-1)*5+j;f.append((q,q+1,q+6,q+5))
        put(3,V2,f,[sp]*len(V2),[.8]*len(V2))
    if O['bag']:
        sv=top[0];zb=sv[(abs(sv[:,0])<.1)&(sv[:,1]>J['spine_02'][1])&(sv[:,1]<neck-.06)][:,2].min()
        def rbox(cx,cy,cz,sx,sy,sz,rd,bulge=0,sh_=1.):
            bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.scale=(sx,sz,sy);bpy.ops.object.transform_apply(scale=True);b=o.modifiers.new('b','BEVEL');b.width=rd;b.segments=4;s_=o.modifiers.new('s','SUBSURF');s_.subdivision_type='SIMPLE';s_.levels=2;v,f=getmesh(o);x,y,z=v.T;k=bulge*np.cos(np.clip(x/sx,-.5,.5)*math.pi)*np.cos(np.clip(y/sy,-.5,.5)*math.pi);v[:,2]+=np.where(z<0,-k,0)+.004*np.sin(y*55+x*20)*(z<0)
            v+=np.array([cx,cy,cz]);return v,f
        cy=(neck-.06+J['spine_01'][1])/2+.02;w2=np.zeros(len(BN));w2[BI['spine_03']]=.65;w2[BI['spine_02']]=.35
        for a_,s_ in(((0,cy,zb-.070,.285,.42,.13,.045,.028),1.),((0,cy-.085,zb-.150,.235,.20,.05,.022,.02),.85)):v,f=rbox(*a_);put(7,v,f,[w2]*len(v),[s_]*len(v))
        # 肩ひも: 上着の面にそわせる
        bv=BVHTree.FromPolygons([tuple(p) for p in top[0]],[list(q) for q in top[1]])
        for sg in(1,-1):
            pts=[]
            for t in np.linspace(0,1,26):
                an=-1.25+t*3.5;o=Vector((sg*(.085+.028*math.sin(t*math.pi)),J['spine_03'][1]+.015,J['spine_03'][2]));dr=Vector((sg*.10*math.sin(t*math.pi),math.sin(an+.9) if False else math.sin(math.pi*t*1.18-.1),-math.cos(math.pi*t*1.18-.1))).normalized();h=bv.ray_cast(o+dr*.5,-dr,.6);pts.append(np.array(h[0] if h[0] else o+dr*.15)+np.array(dr)*.010)
            V2=[];f=[]
            for i,p in enumerate(pts):
                T_=pts[min(i+1,25)]-pts[max(i-1,0)];T_/=np.linalg.norm(T_)+1e-9;X=np.array([1.,0,0]);X=X-T_*(X@T_);X/=np.linalg.norm(X);Nn=np.cross(X,T_);Nn*=(1 if Nn@(p-np.array([0,J['spine_03'][1],J['spine_03'][2]]))>0 else -1)
                for a_,b_ in((-.026,-.004),(-.024,.006),(.024,.006),(.026,-.004)):V2.append(p+X*a_+Nn*b_)
                if i:
                    for j in range(3):q=(i-1)*4+j;f.append((q,q+1,q+5,q+4))
            put(7,V2,f,[w2]*len(V2),[.7]*len(V2))
    # ---- 髪: 束を1枚ずつ植える
    hdv=[i for i in bi if dn[i] in('head','neck_01')];cen=np.array([0,eyeL[1]+.035,J['head'][2]+.005]);cap=[]
    for q in fb:
        if not all(dn[i]=='head' for i in q):continue
        cc=P[q].mean(0);back=(eyeL[2]-cc[2])/.17;line=eyeL[1]+.060-(.060+(.07 if fem else .045))*max(0,min(1,(back-.12)/.38));ear=abs(cc[0])>.066 and cc[1]<eyeL[1]+.010 and back<.60
        if cc[1]>line and not (ear and not fem):cap.append(q)
    ids,ff=pickf(cap);hw=np.zeros((len(ids),len(BN)));hw[:,BI['head']]=1;put(2,P[ids]+NB[ids]*.003,ff,hw,[.5]*len(ids))
    bb=BVHTree.FromPolygons([tuple(p) for p in P[:max(bi)+1]],fb);top_=BVHTree.FromPolygons([tuple(p) for p in top[0]],[list(q) for q in top[1]])
    ar=np.array([np.linalg.norm(np.cross(P[q[1]]-P[q[0]],P[q[2]]-P[q[0]])) for q in cap]);cum=np.cumsum(ar)/ar.sum();crown=np.array([.012,P[bi,1].max()-.012,J['head'][2]-.055]);V2=[];f=[];W2=[];sh=[];uv=[];H=O['hair'];cnt={'short':620,'side':620,'long':520,'bob':560}[H]
    for s_ in range(cnt):
        q=cap[int(np.searchsorted(cum,rng.random()))];a_=[rng.random() for _ in q];p=sum(P[i]*x for i,x in zip(q,a_))/sum(a_);nn=sum(NB[i] for i in q);nn/=np.linalg.norm(nn);up=max(0,min(1,(p[1]-eyeL[1]-.02)/.07));front=max(0,min(1,(p[2]-J['head'][2]-.02)/.06))
        if H in('short','side'):L=.024+.050*up+.016*front*up+rng.random()*.014;wd=.011+.006*up
        elif H=='bob':L=.15+.09*up+rng.random()*.02;wd=.018
        else:L=.245+.08*up+rng.random()*.03;wd=.019
        if fem and front>.2 and abs(p[0])<.045:L=.075+.02*rng.random()
        g=p-crown;
        if H=='side':g=np.array([1. if p[0]>-.03 else -1.,-.1,.1]) if up>.3 else np.array([0,-1,-.4])
        elif H=='short':g=g+np.array([rng.uniform(-.05,.05),-.03*(1-up),.07*up])
        else:g=np.array([p[0]-crown[0]+(.02 if p[0]>0 else -.02),-.03,(p[2]-crown[2])*.6])
        g=g-nn*(g@nn);g/=np.linalg.norm(g)+1e-9;n=5 if L<.12 else 11;st=L/n;x=p+nn*.003;dr=g*(1)+nn*(.55 if L<.12 else .25);layer=rng.random();rid=int(rng.random()*4);tone=.75+.5*rng.random();pv=None
        for k in range(n+1):
            t=k/n;sdv=np.cross(dr,nn);sdv/=np.linalg.norm(sdv)+1e-9;hw_=wd*(1-.55*t if L<.12 else 1-.35*t*t);ww=np.zeros(len(BN));sp2=float(smooth01(neck+.05,neck-.10,np.array(x[1])));ww[BI['head']]=1-.8*sp2;ww[BI['spine_03']]=.8*sp2
            for e_ in(-1,1):V2.append(x+sdv*hw_*e_);W2.append(ww);sh.append(tone*(.62+.38*min(1,t*1.5)));uv.append([(rid+(.5+.5*e_)*.98+.01)/4,t])
            if k:b=len(V2)-4;f.append((b,b+1,b+3,b+2))
            x=x+dr/np.linalg.norm(dr)*st
            lo_,nl,_,dd=bb.find_nearest(Vector(x));want=.006+.012*(1-(1-t)**2)*(.5+.5*layer)*(1 if L<.12 else 1.4)
            if lo_ is not None:
                nl=np.array(nl);lo_=np.array(lo_);sd_=(x-lo_)@nl
                if sd_<want:x=lo_+nl*want
                nn=nl
            if L>.12 and x[1]<neck+.03:
                lo_,nl,_,dd=top_.find_nearest(Vector(x))
                if lo_ is not None:
                    nl=np.array(nl);nl=nl*(1 if nl@(np.array(lo_)-np.array([0,lo_[1],J['spine_03'][2]]))>0 else -1);sd_=(x-np.array(lo_))@nl
                    if sd_<.008:x=np.array(lo_)+nl*(.008+.008*layer)
            if L>.12:
                ax_=np.array([0,0,J['head'][2]-.005]);h_=x-ax_;h_[1]=0;rr=np.linalg.norm(h_)+1e-6;lim=(.088+.014*layer) if x[1]>neck+.05 else .104
                if rr>lim and x[1]>neck-.06:x=x-h_/rr*(rr-lim)*.75
                if x[2]>J['head'][2]+.035 and x[1]<eyeL[1]+.035 and abs(x[0])<.066:x[0]=(.066+.006*layer)*(1 if p[0]>0 else -1);x[2]-=.012
            dr=dr/np.linalg.norm(dr)*.72+np.array([0,-1,0])*(.10 if L<.12 and up>.3 else .42 if L<.12 else 1.0)+(g*.2 if L<.12 else 0);dr=dr-nn*min(0,dr@nn)
    put(8,V2,f,W2,sh,uv)
    # ---- 段階
    def lod(rt,drophair):
        r=[]
        for p in parts:
            if p['part']==8:
                k=[i for i in range(len(p['f']))]
                if drophair<1:
                    keep=int(len(p['f'])*drophair);F2=p['f'][:keep]
                else:F2=p['f']
                u=sorted({i for q in F2 for i in q});mp={i:j for j,i in enumerate(u)};r.append(dict(part=8,v=p['v'][u],f=[tuple(mp[i] for i in q) for q in F2],w=p['w'][u],sh=p['sh'][u],uv=p['uv'][u]));continue
            R=rt.get(p['part'],rt[None])
            if R>=1:r.append(p);continue
            v,f=decim(p['v'],p['f'],R);n=near(p['v'],v);r.append(dict(part=p['part'],v=v,f=f,w=p['w'][n],sh=p['sh'][n],uv=p['uv'][n]))
        return r
    def flat(ps):
        v=[];t=[];w=[];sh=[];uv=[];pt=[];nr=[];o=0
        for p in ps:
            v.append(p['v']);w.append(p['w']);sh.append(p['sh']);uv.append(p['uv']);pt.append(np.full(len(p['v']),p['part']));n=nrm(p['v'],p['f'])
            if p['part']==8: # 髪の面は、頭の丸みの向きにする
                n=p['v']-cen;n/=np.linalg.norm(n,axis=1)[:,None]
            nr.append(n)
            for q in p['f']:
                for j in range(1,len(q)-1):t.append((o+q[0],o+q[j],o+q[j+1]))
            o+=len(p['v'])
        return dict(v=np.concatenate(v),n=np.concatenate(nr),w=np.concatenate(w),sh=np.concatenate(sh),uv=np.concatenate(uv),pt=np.concatenate(pt),t=np.array(t))
    L=[flat(lod({None:1,3:.42,4:.38,6:.6,7:.5},1)),flat(lod({None:.35,0:.22,3:.11,4:.11,5:.3,6:.14,7:.15,2:.5},.5)),flat(lod({None:.10,0:.05,3:.022,4:.022,5:.09,6:.04,7:.04,2:.25,1:.05},.10))]
    for l in L:print(name,len(l['v']),'点',len(l['t']),'面',{int(k):int((l['pt'][l['t'][:,0]]==k).sum()) for k in set(l['pt'])})
    pickle.dump(dict(L=L,J=J,fem=fem),open(f'out/p_{name}.pkl','wb'))
def wrapa(a):return math.atan2(math.sin(a),math.cos(a))
def unskinfix(v,w,m,fn):
    w=norm(w);return unskin(fn(skin(v,w,m)),w,m)
for n in WHO:build(n);print('OK',n,flush=True)
