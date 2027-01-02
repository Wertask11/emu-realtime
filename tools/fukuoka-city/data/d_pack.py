from common import *
import gzip,collections,shapely as sh,shutil,concurrent.futures as cf
OUT=sys.argv[1];TR=np.load('terrain.npz');H,X0,Z0,S=TR['h'],float(TR['x0']),float(TR['z0']),25
def terr(ci,cj):
    i=int(round((ci*C-X0)/S));j=int(round((cj*C-Z0)/S));g=np.zeros((17,17),'f4')
    a=H[max(0,j):j+17,max(0,i):i+17];g[:a.shape[0],:a.shape[1]]=a;return g
def rings(p,cx,cz):
    b=b'';rs=[p.exterior]+[h for h in p.interiors if sh.Polygon(h).area>4][:255-1]
    for r in rs:
        q=np.round((np.array(r.coords)[:-1]-[cx,cz])*50).clip(-32000,32000).astype('<i2');b+=struct.pack('<H',len(q))+q.tobytes()
    return len(rs),b
def main():
    os.makedirs(OUT,exist_ok=True);bl=collections.defaultdict(list);far=collections.defaultdict(list)
    for f in sorted(glob.glob('b?.pkl')):
        for a in pickle.load(open(f,'rb')):
            bl[a[0]].append(struct.pack('<BBBBhHH',a[1],a[2],a[3],0,int(round(a[4]*10)),a[9],a[11])+a[8]+(np.frombuffer(a[10],'<u2').astype('u1').tobytes() if a[9]<=256 else a[10]))
            if a[5]>17:
                v=np.frombuffer(a[8],'<i2').reshape(-1,3)/50.;q=v[v[:,1]>a[5]*.55][:,[0,2]]
                r=sh.MultiPoint(q).minimum_rotated_rectangle
                if r.geom_type!='Polygon':continue
                k=np.array(r.exterior.coords);e=k[1]-k[0];w,d=np.linalg.norm(e),np.linalg.norm(k[2]-k[1])
                if w<4 or d<4 or w>240 or d>240:continue
                m=k[:4].mean(0)+[a[0][0]*C+C/2,a[0][1]*C+C/2];far[math.floor(m[0]/3200),math.floor(m[1]/3200)].append(struct.pack('<hhhhhhBB',int((m[0]%3200-1600)*10),int((m[1]%3200-1600)*10),int(w*10),int(d*10),int(math.atan2(e[1],e[0])*10000),int(a[5]*10),a[1],max(0,min(255,int(a[4]+5)))))
    po=collections.defaultdict(list);sg=collections.defaultdict(list);M=9.;nn=0
    for f in sorted(glob.glob('r?.pkl')):
        for nm,PO,SE,LU in pickle.load(open(f,'rb')):
            for kind,w,fn,p in [(c+16,0,0,p) for c,p in LU]+[(ty,w,fn,g) for ty,fn,w,g in PO]:
                x0,z0,x1,z1=p.bounds
                for ci in range(math.floor((x0-M)/C),math.floor((x1+M)/C)+1):
                    for cj in range(math.floor((z0-M)/C),math.floor((z1+M)/C)+1):
                        q=p;bx=(ci*C-M,cj*C-M,ci*C+C+M,cj*C+C+M)
                        if x0<bx[0] or z0<bx[1] or x1>bx[2] or z1>bx[3]:
                            try:q=sh.clip_by_rect(p,*bx)
                            except Exception:q=p.buffer(0).intersection(sh.box(*bx))
                        for g in sh.get_parts(q):
                            if g.geom_type!='Polygon' or g.area<1:continue
                            n,b=rings(g,ci*C+C/2,cj*C+C/2);po[ci,cj].append(struct.pack('<BBBB',kind,min(255,int(w*4)),fn,n)+b)
            for ty,fn,w,a,b,i0,i1,tid in SE:
                m=(a[len(a)//2]+b[len(b)//2])/2;ci,cj=math.floor(m[0]/C),math.floor(m[1]/C);o=[ci*C+C/2,cj*C+C/2];A,B=(a-o)*50,(b-o)*50
                if max(np.abs(A).max(),np.abs(B).max())>32000:continue
                f=lambda i:-1 if i<0 else (tid<<16|i)
                sg[ci,cj].append(struct.pack('<BBHBBII',ty,fn,min(65535,int(w*100)),len(a),0,f(i0)&0xffffffff,f(i1)&0xffffffff)+np.round(A).astype('<i2').tobytes()+np.round(B).astype('<i2').tobytes());nn+=1
    keys=sorted(set(bl)|set(po));tot=0
    def wr(k):
        b=struct.pack('<H',2)+np.round(terr(*k)*10).astype('<i2').tobytes()+struct.pack('<H',len(bl[k]))+b''.join(bl[k])+struct.pack('<H',len(po[k]))+b''.join(po[k])+struct.pack('<H',len(sg[k]))+b''.join(sg[k])
        z=gzip.compress(b,9,mtime=0);open(f'{OUT}/{k[0]}_{k[1]}.bin','wb').write(z);return len(z)
    with cf.ThreadPoolExecutor(4) as ex:L=list(ex.map(wr,keys))
    for k,v in far.items():open(f'{OUT}/far_{k[0]}_{k[1]}.bin','wb').write(gzip.compress(b''.join(v),9,mtime=0))
    J=json.load(open('../../fuk/frontend/public/atlas/index.json'));json.dump({'tiles':['%d_%d'%k for k in keys],'far':['%d_%d'%k for k in far],'wards':J['wards'],'places':J['places']},open(f'{OUT}/index.json','w'),ensure_ascii=False,separators=(',',':'))
    print(len(keys),'区画',sum(L)/1e6,'MB 最大',max(L)/1e3,'KB 中央値',sorted(L)[len(L)//2]/1e3,'区間',nn,'遠景',sum(map(len,far.values())))
main()
