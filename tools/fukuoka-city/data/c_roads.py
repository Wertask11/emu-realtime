from common import *
import mapbox_vector_tile,shapely as sh,concurrent.futures as cf
Z=14;N=1<<Z
def lonlat(i,j):return i*360/N-180,math.degrees(math.atan(math.sinh(math.pi*(1-2*j/N))))
def frame(name,ext):
    i,j=map(int,name.split('_'));a,b=lonlat(i,j+1);c,d=lonlat(i+1,j);A,B,D,E=ll([a,c,a,c],[b,b,d,d])
    def f(q):
        q=np.asarray(q,float)/ext;x=q[:,:1];y=q[:,1:2];return A*(1-x)*(1-y)+B*x*(1-y)+D*(1-x)*y+E*x*y
    return f
def polys(path,layer):
    r=mapbox_vector_tile.decode(open(path,'rb').read())
    if layer not in r:return
    r=r[layer];e=r['extent'];f=frame(os.path.basename(path)[:-4],e);bx=(0,0,e,e)
    for ft in r['features']:
        g=ft['geometry']
        for c in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates'] if g['type']=='MultiPolygon' else []):
            p=sh.Polygon(c[0],[h for h in c[1:] if len(h)>3]) if len(c[0])>3 else None
            if p is None:continue
            x0,y0,x1,y1=p.bounds
            if x1<=0 or y1<=0 or x0>=e or y0>=e:continue
            if x0<0 or y0<0 or x1>e or y1>e:p=sh.clip_by_rect(p if p.is_valid else p.buffer(0),*bx)
            for q in sh.get_parts(p):
                if q.geom_type=='Polygon' and len(q.exterior.coords)>3:yield ft['properties'],sh.Polygon(f(q.exterior.coords),[f(h.coords) for h in q.interiors])
def resample(ch,n):
    l=sh.LineString(ch);return np.array([p.coords[0] for p in sh.line_interpolate_point(l,np.linspace(0,1,n),normalized=True)])
def work(path):
    nm=os.path.basename(path)[:-4];R=[];ti=hash(nm)&0xffff;i,j=map(int,nm.split('_'));tid=((i-14080)<<8|(j-6500)&255)&0xffff
    for pr,p in polys(path,'Road'):
        t=pr.get('uro_RoadStructureAttribute_uro_sectionType') or '';fn=pr.get('tran_function') or ''
        p=p.simplify(.12)
        if not p.is_valid:p=p.buffer(0)
        for q in sh.get_parts(p):
            if q.geom_type=='Polygon' and q.area>2:R.append((1 if '交差' in t else 2 if '橋梁' in t else 3 if '高架' in t else 4 if 'トンネル' in t else 0,3 if '高速' in fn else 2 if '国道' in fn else 1 if '県道' in fn else 0,q))
    if not R:return nm,[],[],[]
    G=[r[2] for r in R];T=sh.STRtree(G);seg=[];wd={}
    for k,(ty,fn,g) in enumerate(R):
        if ty==1:continue
        ring=np.array(g.exterior.coords)[:-1];n=len(ring);mid=(ring+np.roll(ring,-1,0))/2;ln=np.linalg.norm(np.roll(ring,-1,0)-ring,axis=1);pt=sh.points(mid);own=np.full(n,-1)
        for m in T.query(g,predicate='dwithin',distance=.25):
            if m==k:continue
            own[sh.distance(pt,G[m])<.25]=m
        end=own>=0
        # 継ぎ目（地図の区切り）で切れた端も「端」とみなす
        e0=frame(nm,1);bb=sh.LinearRing(e0([[0,0],[1,0],[1,1],[0,1]]));end|=sh.distance(pt,bb)<.2
        if end.all() or not end.any():continue
        st=next(a for a in range(n) if not end[a] and end[a-1]);runs=[]
        for a in range(n):
            q=(st+a)%n
            if runs and runs[-1][0]==end[q]:runs[-1][1].append(q)
            else:runs.append((end[q],[q]))
        ends=[r[1] for r in runs if r[0]]
        # 小さな接点は無視して、いちばん長い2つを端にする
        L=[ln[r].sum() for r in ends]
        if len(ends)<2:continue
        od=sorted(np.argsort(L)[-2:]);A,B=ends[od[0]],ends[od[1]]
        c1=ring[[(A[-1]+1+a)%n for a in range((B[0]-A[-1]-1)%n+1)]];c2=ring[[(B[-1]+1+a)%n for a in range((A[0]-B[-1]-1)%n+1)]][::-1]
        if len(c1)<2 or len(c2)<2:continue
        l1,l2=sh.LineString(c1).length,sh.LineString(c2).length
        if min(l1,l2)<4 or max(l1,l2)>1.7*min(l1,l2)+6:continue
        w=g.area/((l1+l2)/2)
        if w<2.2 or w>70:continue
        K=max(2,min(60,int((l1+l2)/2/7)+2));a,b=resample(c1,K),resample(c2,K)
        ids=[]
        for Q in(A,B):
            o=[x for x in own[Q] if x>=0];o=max(set(o),key=o.count) if o else -1;ids.append(-1 if o<0 else int(o)|(0x8000 if R[o][0]==1 else 0))
        seg.append((ty,fn,float(w),a,b,ids[0],ids[1],tid));wd[k]=float(w)
        for o in ids:
            if o>=0:wd[o&0x7fff]=max(wd.get(o&0x7fff,0),float(w))
    PO=[(ty,fn,wd.get(k,min(40,2*g.area/max(1,g.length))),g) for k,(ty,fn,g) in enumerate(R)]
    LU_=[]
    f2=RAW+'luse/'+nm+'.mvt'
    if os.path.exists(f2):
        for pr,p in polys(f2,'luse'):
            c=lu(pr['luse_class'])
            if c in(11,):continue
            p=p.simplify(.4)
            if p.area>20:LU_.append((c,p))
    return nm,PO,seg,LU_
if __name__=='__main__':
    fs=sorted(glob.glob(RAW+'*.mvt'));k,NN=int(sys.argv[1]),int(sys.argv[2])
    with cf.ProcessPoolExecutor(3) as ex:r=list(ex.map(work,fs[k::NN]))
    pickle.dump(r,open(f'r{k}.pkl','wb'),5);print(k,'道',sum(len(a[1]) for a in r),'区間',sum(len(a[2]) for a in r),'土地',sum(len(a[3]) for a in r))
