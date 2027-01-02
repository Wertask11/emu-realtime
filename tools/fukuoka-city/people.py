import gzip,json,math,struct,numpy as np,glob
from PIL import Image
M='mh/a/anny/data/mpfb2/';T=M+'targets/macrodetails/'
V=[];VT=[];F=[];g=''
for l in open(M+'3dobjs/base.obj'):
    p=l.split()
    if not p:continue
    if p[0]=='v':V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt':VT.append([float(x) for x in p[1:3]])
    elif p[0]=='g':g=p[1]
    elif p[0]=='f':F.append((g,[tuple(int(y or 0)-1 for y in (x+'/0').split('/')[:2]) for x in p[1:]]))
V=np.array(V);VT=np.array(VT)
def tgt(n,w=1):
    f=glob.glob(T+n+'.target*')[0];d=np.zeros_like(V);o=gzip.open if f.endswith('gz') else open
    for l in o(f,'rt'):
        p=l.split()
        if len(p)==4 and p[0][0]!='#':d[int(p[0])]+=[float(x) for x in p[1:]]
    return d*w
W=json.load(open(M+'rigs/standard/weights.game_engine.json'))['weights'];R=json.load(open(M+'rigs/standard/rig.game_engine.json'));R=R.get('bones',R)
BN=['pelvis','spine_01','spine_02','spine_03','neck_01','head']+[a+s for s in('_l','_r') for a in('clavicle','upperarm','lowerarm','hand','thigh','calf','foot','ball')]
PA={'spine_01':'pelvis','spine_02':'spine_01','spine_03':'spine_02','neck_01':'spine_03','head':'neck_01'}
for s in('_l','_r'):PA.update({'clavicle'+s:'spine_03','upperarm'+s:'clavicle'+s,'lowerarm'+s:'upperarm'+s,'hand'+s:'lowerarm'+s,'thigh'+s:'pelvis','calf'+s:'thigh'+s,'foot'+s:'calf'+s,'ball'+s:'foot'+s})
BI={n:i for i,n in enumerate(BN)};WT=np.zeros((len(V),len(BN)))
for b,l in W.items():
    k=b
    if k not in BI:k='hand'+b[-2:] if b[-2:] in('_l','_r') else 'pelvis'
    for i,w in l:WT[i,BI[k]]+=w
lips=np.array(Image.open(M+'textures/mpfb_lips.jpg').convert('L'))/255.
JV={}
for gr,f in F:
    if gr.startswith('joint'):JV.setdefault(gr,set()).update(i for i,_ in f)
def head(P,b):
    c=R[b]['head'];n=c.get('cube_name')
    if n in JV:return P[list(JV[n])].mean(0)
    if 'vertex_index' in c:return P[c['vertex_index']]
    if 'vertex_indices' in c:return P[c['vertex_indices']].mean(0)
    print('??',b,c);return np.array(c['default_position'])
def rx(a):c,s=math.cos(a),math.sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a):c,s=math.cos(a),math.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a):c,s=math.cos(a),math.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def align(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
D=math.radians;NF=32;CL=['walk','umb','idle','idleu','run']
def bump(p,c,w):
    d=(p-c+.5)%1-.5;return math.exp(-(d/w)**2)
def pose(J,clip,i,fem):
    p=i/NF;Q={};run=clip=='run';idle=clip.startswith('idle');umb=clip in('umb','idleu')
    A=0 if idle else (1.55 if run else 1);br=math.sin(p*2*math.pi)
    c=math.cos(2*math.pi*p)
    Q['pelvis']=ry(D(-5*A*c))@rz(D((2.6 if fem else 1.6)*A*math.sin(2*math.pi*p)))@rx(D(8 if run else 1))
    tw=ry(D(4*A*c));Q['spine_01']=rx(D(10 if run else 2));Q['spine_02']=tw@rx(D(11 if run else 3+.5*br*(idle)));Q['spine_03']=ry(D(6*A*c))@rx(D(12 if run else 4+.8*br*idle));Q['neck_01']=rx(D(5));Q['head']=rx(D(3 if not idle else 3+1.5*br))@ry(D(6*br if idle else 0))
    for s,o,sg in(('_l',0,1),('_r',.5,-1)):
        q=(p+o)%1;h=math.cos(2*math.pi*q)
        if idle:th,kn,an=(2 if sg>0 else -1),(3 if sg>0 else 5),0
        elif run:th=12+38*math.cos(2*math.pi*(q-.02));kn=22+22*bump(q,.12,.1)+78*bump(q,.68,.15);an=12*bump(q,.45,.12)-8*bump(q,.1,.1)
        else:th=8+21*math.cos(2*math.pi*(q-.015))-3*bump(q,.55,.1);kn=4+14*bump(q,.14,.075)+56*bump(q,.72,.115);an=18*bump(q,.6,.07)-7*bump(q,.42,.12)-4*bump(q,.95,.1)
        side=J['thigh'+s][0];zz=rz(D(-sg*(1.5 if not fem else 3))) # 足をそろえる
        Q['thigh'+s]=ry(D(-4*A*c*.5))@rx(D(-th))@zz;Q['calf'+s]=rx(D(-th+kn))@zz;Q['foot'+s]=rx(D(-th+kn+an))@ry(D(sg*6));bt=35*bump(q,.57,.07)*(not idle);Q['ball'+s]=rx(D(-th+kn+an-bt))@ry(D(sg*6))
        sw=(0 if idle else (40 if run else 19))*-h;el=(8 if idle else (88 if run else 9+6*max(0,-h)))
        u=J['lowerarm'+s]-J['upperarm'+s];f=J['hand'+s]-J['lowerarm'+s]
        Q['clavicle'+s]=Q['spine_03'];a1=align(u,np.array([sg*.13,-1,0.]));a2=align(f,np.array([sg*.03,-1,0.]))
        if umb and s=='_r':Q['upperarm'+s]=rx(D(-18+1.5*h*(not idle)))@a1;Q['lowerarm'+s]=rx(D(-122))@ry(D(18))@a2;Q['hand'+s]=rx(D(-112))@ry(D(18))@a2
        else:Q['upperarm'+s]=rx(D(sw+2))@a1;Q['lowerarm'+s]=rx(D(sw-el))@a2;Q['hand'+s]=rx(D(sw-el-6))@a2
    P={'pelvis':J['pelvis'].copy()}
    for b in BN[1:]:P[b]=P[PA[b]]+Q[PA[b]]@(J[b]-J[PA[b]])
    return Q,P
out=bytearray();meta={'bones':len(BN),'frames':NF,'clips':CL,'sets':{}}
def put(a):
    while len(out)%4:out.append(0)
    o=len(out);out.extend(a.tobytes());return o
def build(name,fem):
    s='female' if fem else 'male'
    P=V+tgt(f'asian-{s}-young')+tgt(f'universal-{s}-young-averagemuscle-averageweight')+0
    if fem:P=P+tgt(f'universal-{s}-young-averagemuscle-minweight',.35)-tgt(f'universal-{s}-young-averagemuscle-averageweight',.35)
    P=P*.1;foot=P[[i for gr,f in F if gr=='body' for i,_ in f]][:,1].min();P[:,1]-=foot;hgt=P[[i for gr,f in F if gr=='body' for i,_ in f]][:,1].max();k=(1.60 if fem else 1.72)/hgt;P*=k
    J={b:head(P,b) for b in BN};print(name,'背丈',hgt,{b:J[b].round(2).tolist() for b in('head','hand_l','foot_l','pelvis')})
    dom=WT.argmax(1);eyeL=P[list({i for gr,f in F if gr=='helper-l-eye' for i,_ in f})].mean(0);eyeR=eyeL*[-1,1,1];top=hgt*k
    # 面の法線から頂点の法線
    def normals(P,fs):
        N=np.zeros_like(P)
        for q in fs:
            a=np.cross(P[q[1]]-P[q[0]],P[q[2]]-P[q[0]])+(np.cross(P[q[2]]-P[q[0]],P[q[3]]-P[q[0]]) if len(q)>3 else 0)
            for i in q:N[i]+=a
        return N/np.maximum(1e-9,np.linalg.norm(N,axis=1))[:,None]
    allf=[[i for i,_ in f] for gr,f in F if gr in('body','helper-tights','helper-skirt','helper-hair','helper-l-eye','helper-r-eye')];N=normals(P,allf)
    # 上着の型: 体の線をならして、布らしくする
    tf=[[i for i,_ in f] for gr,f in F if gr=='helper-tights'];nb={}
    for q in tf:
        for j in range(len(q)):nb.setdefault(q[j],set()).update((q[j-1],q[(j+1)%len(q)]))
    CP=P.copy();tor=[i for i in nb if abs(P[i][0])<.19 and P[i][1]<J['neck_01'][1]-.05 and not BN[dom[i]].startswith(('upper','lower','hand'))]
    for _ in range(26 if fem else 12):
        new={i:CP[list(nb[i])].mean(0) for i in tor}
        for i in tor:CP[i]=CP[i]*.45+new[i]*.55
    for i in tor:
        c=np.array([0,0,J['spine_02'][2]+.012]);r=CP[i]-c;r[1]=0;l=np.linalg.norm(r);a=math.atan2(r[2],r[0]);t2=max(0,min(1,(J['spine_03'][1]+.04-P[i][1])/(J['spine_03'][1]+.04-J['thigh_l'][1])));wx=(.126 if fem else .146)+(.022 if fem else .008)*t2;wz=(.088 if fem else .097)+(.016 if fem else .008)*t2;e=1/math.sqrt((math.cos(a)/wx)**2+(math.sin(a)/wz)**2);k2=max(1,e/max(l,1e-4)) if t2>0.02 else 1;CP[i]=np.array([c[0]+r[0]*k2,P[i][1],c[2]+r[2]*k2])
    X=P.copy();hipy=J['thigh_l'][1];kney=J['calf_l'][1];wr=J['hand_l']
    parts=[] # (part,[idx],uv)
    lim={'hand':.35}
    for gr,f in F:
        q=[i for i,_ in f];y=P[q][:,1];d=[BN[dom[i]] for i in q]
        if gr=='body':
            hd=all(x in('head','neck_01') for x in d) or (y.min()>J['neck_01'][1]-.02 and abs(P[q][:,0]).max()<.09)
            hn=all(x.startswith('hand') for x in d) or (any(x.startswith('hand') for x in d) and all(x.startswith(('hand','lowerarm')) for x in d))
            ft=all(x.startswith(('foot','ball')) for x in d) and y.max()<.11
            if hd or hn:parts.append((0,f))
            if hd:
                c=P[q].mean(0);zf=eyeL[2];fr=c[2]-J['head'][2] # 生えぎわ: 前は額の上、横は耳の上、後ろは首すじまで
                back=(zf-c[2])/.17;line=eyeL[1]+.062-(.062+(.085 if fem else .04))*max(0,min(1,(back-.12)/.38))
                ear=abs(c[0])>.066 and c[1]<eyeL[1]+.012 and back<.62 and not fem
                if c[1]>line and not ear:parts.append((2,f))
            elif ft:parts.append((5,f))
        elif gr=='helper-l-eye' or gr=='helper-r-eye':parts.append((1,f))
        elif gr=='helper-tights':
            if y.min()>J['neck_01'][1]+.03 or y.max()<.055:continue
            leg=all(x.startswith(('thigh','calf','foot','ball','pelvis')) for x in d)
            if y.max()<hipy+.06 and leg:parts.append((4,f))
            if not leg or y.max()>hipy-.045:
                if y.max()>hipy-.045 and not any(x.startswith('hand') for x in d):parts.append((3,f))
        elif gr=='helper-skirt' and fem:
            parts.append((6,f))
    # 部位ごとに頂点を作る
    key={};vp=[];vn=[];pt=[];sh=[];vw=[];idx=[]
    for part,f in parts:
        ids=[]
        for i,t in f:
            kk=(part,i)
            if kk not in key:
                p=P[i].copy();n=N[i];o={0:0,1:0,2:.004,3:.024,4:.013,5:.012,6:.012}[part];shd=1.
                if part==4: # ズボン: すねを太く、まっすぐに
                    for s in('_l','_r'):
                        if (p[0]>0)==(s=='_l') and p[1]<hipy-.05:
                            a,b=J['thigh'+s],J['foot'+s];t2=(a[1]-p[1])/(a[1]-b[1]);c=a+(b-a)*t2;r=p-c;r[1]=0;l=np.linalg.norm(r);want=(.088-.03*min(1,t2))*(.9 if fem else 1.06);r*=max(1,want/max(l,1e-4));p=c*[1,0,1]+[0,p[1],0]+r
                if part==3 and i in nb:p=CP[i].copy()
                if part==3: # 上着: 腰のくびれをなくし、すそを広げる
                    if abs(p[0])<.2 and p[1]<J['spine_03'][1] and not BN[dom[i]].startswith(('upper','lower')):
                        t2=(J['spine_03'][1]-p[1])/(J['spine_03'][1]-hipy);o+=.004+(.030 if fem else .014)*t2
                    elif BN[dom[i]].startswith('lowerarm'):o+=.004
                if part==2:
                    tp=max(0,min(1,(p[1]-eyeL[1])/.1));o=.010+.012*tp+(.010 if fem else 0);shd=.75+.25*math.sin(p[0]*900+p[2]*300)
                    if fem and p[1]<eyeL[1]+.01:p[1]-=.07*max(0,min(1,(eyeL[1]+.01-p[1])/.06));o+=.012
                p=p+n*o
                if part==3 and p[1]<hipy-.045 and abs(p[0])<.24 and not BN[dom[i]].startswith(('upper','lower','hand')):p[1]=hipy-(.10 if not fem else .085)
                if part==0:
                    uvx=VT[t];l=lips[min(lips.shape[0]-1,int((1-uvx[1])*lips.shape[0])),min(lips.shape[1]-1,int(uvx[0]*lips.shape[1]))]
                    if l>.5 and BN[dom[i]]=='head' and p[1]<eyeL[1]-.03:shd=.45 # くちびる
                    for e in(eyeL,eyeR):
                        dx,dy=p[0]-e[0],p[1]-e[1]
                        if abs(dx)<.021 and .014+(-abs(dx)*.15)<dy<.023 and p[2]>e[2]:shd=.1 # まゆ
                        if abs(dx)<.016 and .003<dy<.0075 and p[2]>e[2]+.006:shd=.18
                if part==1:
                    e=eyeL if p[0]>0 else eyeR;rr=math.hypot(p[0]-e[0],p[1]-e[1]);shd=.06 if rr<.0062 and n[2]>0 else .8
                key[kk]=len(vp);vp.append(p);vn.append(n);pt.append(part);sh.append(shd)
                w=WT[i].copy()
                if w.sum()<1e-6:
                    if part in(2,1):w[BI['head']]=1
                    else:w[BI['pelvis']]=1
                if part==2:w[:]=0;w[BI['head']]=1
                if part==1:w[:]=0;w[BI['head']]=1
                if part==6: # すそは両足の動きの間
                    t2=max(0,min(1,(hipy-p[1])/(hipy-kney)*.8));a=.5+.5*max(-1,min(1,p[0]/.09));w[:]=0;w[BI['pelvis']]=1-t2;w[BI['thigh_l']]=t2*a;w[BI['thigh_r']]=t2*(1-a)
                vw.append(w)
            ids.append(key[kk])
        for j in range(1,len(ids)-1):idx.append([ids[0],ids[j],ids[j+1]])
    vp=np.array(vp);pt=np.array(pt);sh=np.array(sh);vw=np.array(vw);idx=np.array(idx)
    def pack(vp,pt,sh,vw,idx,tag):
        n=np.zeros_like(vp);a=np.cross(vp[idx[:,1]]-vp[idx[:,0]],vp[idx[:,2]]-vp[idx[:,0]])
        for j in range(3):np.add.at(n,idx[:,j],a)
        n/=np.maximum(1e-9,np.linalg.norm(n,axis=1))[:,None]
        o=np.argsort(-vw,axis=1)[:,:4];w=np.take_along_axis(vw,o,1);w/=w.sum(1)[:,None];w=np.round(w*255).astype('u1');w[:,0]=255-w[:,1:].sum(1)
        m={'n':len(vp),'t':len(idx),'pos':put(np.concatenate([np.round(vp*10000),np.zeros((len(vp),1))],1).astype('<i2')),'nor':put(np.concatenate([np.round(n*127),np.zeros((len(vp),1))],1).astype('i1')),'part':put(np.stack([pt,np.round(sh*255),pt*0,pt*0],1).astype('u1')),'bi':put(o.astype('u1')),'bw':put(w),'ix':put(idx.astype('<u2'))}
        print(' ',tag,len(vp),'点',len(idx),'面',{int(k):int((pt[idx[:,0]]==k).sum()) for k in set(pt)});return m
    S={'l0':pack(vp,pt,sh,vw,idx,'近')}
    for tag,c in(('l1',.035),('l2',.075)):
        cc=np.where(pt==0,c*.6,c);q=np.concatenate([np.round(vp/cc[:,None]),pt[:,None]],1).astype(int);_,inv=np.unique(q,axis=0,return_inverse=True);inv=inv.ravel();m=inv.max()+1;cnt=np.bincount(inv,minlength=m)
        av=lambda a:np.stack([np.bincount(inv,a[:,j],m)/cnt for j in range(a.shape[1])],1);p2=av(vp);w2=av(vw);s2=np.bincount(inv,sh,m)/cnt;pt2=np.zeros(m,int);pt2[inv]=pt;i2=inv[idx];i2=i2[(i2[:,0]!=i2[:,1])&(i2[:,1]!=i2[:,2])&(i2[:,0]!=i2[:,2])];_,u=np.unique(np.sort(i2,1),axis=0,return_index=True);S[tag]=pack(p2,pt2,s2,w2,i2[np.sort(u)],tag)
    # 動き
    A=np.zeros((len(CL)*NF,len(BN)*3,4),'f4');feet=[i for i in range(len(vp)) if pt[i]==5]
    for ci,cl in enumerate(CL):
        ys=[]
        for i in range(NF):
            Q,PP=pose(J,cl,i,fem);mats=[]
            for b in BN:m=np.zeros((3,4));m[:,:3]=Q[b];m[:,3]=PP[b]-Q[b]@J[b];mats.append(m)
            mats=np.array(mats);hv=np.concatenate([vp[feet],np.ones((len(feet),1))],1);w=vw[feet]/vw[feet].sum(1)[:,None];lo=np.einsum('vb,bij,vj->vi',w,mats,hv)[:,1].min();ys.append(lo)
            A[ci*NF+i]=mats.reshape(-1,4)
        ys=np.array(ys)
        if cl=='run':ys=np.full(NF,ys.min())+0*ys
        for i in range(NF):A[ci*NF+i,1::3,3]-=ys[i]
    S['anim']=put(A.astype('<f2'));S['hand']=[float(x) for x in pose(J,'umb',0,fem)[1]['hand_r']];meta['sets'][name]=S
build('m',False);build('f',True)
h=json.dumps(meta,separators=(',',':')).encode();h+=b' '*(-len(h)%4)
open('out/people.bin','wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(out),9,mtime=0));import os;print(os.path.getsize('out/people.bin')/1e3,'KB')
