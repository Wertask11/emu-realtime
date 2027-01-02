import pickle,os,sys
SRC=open('people.py').read();exec(SRC.split("def build(name,fem)")[0])
def pack(D,tag):
    vp,n,w0,ix=D['v'],D['n'],D['w'],D['t'];o=np.argsort(-w0,axis=1)[:,:4];w=np.take_along_axis(w0,o,1);w=w/np.maximum(w.sum(1),1e-9)[:,None];w=np.round(w*255).astype(int);w[:,0]=255-w[:,1:].sum(1);assert len(vp)<65536
    cp=vp[D['pt']==2];sk=np.where((D['pt']==0)&(vp[:,1]>cp[:,1].min()))[0];D=dict(D,sh=D['sh'].copy())
    for q in np.array_split(sk,max(1,len(sk)//2000)):
        if len(q):D['sh'][q]=np.where(np.sqrt(((vp[q][:,None]-cp[None])**2).sum(2)).min(1)<(.009 if tag==0 else .02),.2,D['sh'][q])
    sh=np.where(D['pt']==8,D['sh']*.8,D['sh']);uv=np.clip(D['uv'],0,1)
    return {'n':len(vp),'t':len(ix),'pos':put(np.concatenate([np.round(vp*10000),np.zeros((len(vp),1))],1).astype('<i2')),'nor':put(np.concatenate([np.round(n*127),np.zeros((len(vp),1))],1).astype('i1')),'part':put(np.stack([D['pt'],np.clip(np.round(sh*255),0,255),np.round(uv[:,0]*255),np.round(uv[:,1]*255)],1).astype('u1')),'bi':put(o.astype('u1')),'bw':put(w.astype('u1')),'ix':put(ix.astype('<u2'))}
for name in('m1','m2','f1','f2'):
    f=f'out/p_{name}.pkl'
    if not os.path.exists(f):print('まだ',name);continue
    d=pickle.load(open(f,'rb'));J,fem=d['J'],d['fem'];S={f'l{i}':pack(L,i) for i,L in enumerate(d['L'])}
    L=d['L'][1];fe=L['pt']==5;vp,vw=L['v'][fe],L['w'][fe];A=np.zeros((len(CL)*NF,len(BN)*3,4),'f4')
    for ci,cl in enumerate(CL):
        ys=[]
        for i in range(NF):
            Q,PP=pose(J,cl,i,fem);mats=np.zeros((len(BN),3,4))
            for bi,b in enumerate(BN):mats[bi,:,:3]=Q[b];mats[bi,:,3]=PP[b]-Q[b]@J[b]
            ys.append(np.einsum('vb,bij,vj->vi',vw,mats,np.concatenate([vp,np.ones((len(vp),1))],1))[:,1].min());A[ci*NF+i]=mats.reshape(-1,4)
        ys=np.array(ys)
        if cl=='run':ys=np.full(NF,ys.min())
        for i in range(NF):A[ci*NF+i,1::3,3]-=ys[i]
    S['anim']=put(A.astype('<f2'));S['hand']=[float(x) for x in pose(J,'umb',0,fem)[1]['hand_r']];meta['sets'][name]=S;print(name,[S[k]['t'] for k in('l0','l1','l2')])
[meta['sets'].__setitem__(k,meta['sets'][b]) for k,b in(('m2','m1'),('f1','m1'),('f2','f1')) if k not in meta['sets']]
h=json.dumps(meta,separators=(',',':')).encode();h+=b' '*(-len(h)%4)
open('out/people.bin','wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(out),9,mtime=0));print(os.path.getsize('out/people.bin')/1e3,'KB')
