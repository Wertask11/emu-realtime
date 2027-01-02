from common import *
import DracoPy,concurrent.futures as cf
def one(f):
    b=open(f,'rb').read();fj,fb,bj,bb=struct.unpack('<4I',b[12:28]);o=28+fj+fb;B=json.loads(b[o:o+bj]);g=b[28+fj+fb+bj+bb:]
    l=struct.unpack_from('<I',g,12)[0];G=json.loads(g[20:20+l]);bin_=g[28+l:];v=G['bufferViews'][0]
    m=DracoPy.decode(bin_[v.get('byteOffset',0):][:v['byteLength']]);p=flat((m.points[:,[0,2,1]]*[1,-1,1]+G['extensions']['CESIUM_RTC']['center']-org)@rot.T)
    ids=m.get_attribute_by_unique_id(2)['data'].flatten()[m.faces[:,0]].astype(int);od=ids.argsort(kind='stable');F=m.faces[od];lod2=int(f.split('/')[-1][0])<=3
    sa=[json.loads(a) if isinstance(a,str) else a for a in B['attributes']];out=[]
    for blk in np.split(F,1+np.flatnonzero(np.diff(ids[od]))):
        i=int(m.get_attribute_by_unique_id(2)['data'].flatten()[blk[0,0]]);P=p[blk];n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);a=np.linalg.norm(n,axis=1);P=P[(a>1e-3)&(n[:,1]>-.9*np.maximum(a,1e-9))]
        if not len(P):continue
        q=P.reshape(-1,3);lo,hi=q.min(0),q.max(0);cx,cz=(lo[0]+hi[0])/2,(lo[2]+hi[2])/2;ci,cj=math.floor(cx/C),math.floor(cz/C);o=np.array([ci*C+C/2,lo[1],cj*C+C/2])
        w=np.round((q-o)*50).astype(np.int64)
        if np.abs(w).max()>32000:w=np.clip(w,-32000,32000)
        uq,inv=np.unique(w,axis=0,return_inverse=True);T=inv.reshape(-1,3);T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]
        if not len(T) or len(uq)>65000:continue
        st=sa[i].get('bldg:storeysAboveGround') or 0;st=int(st) if 0<int(st)<200 else 0
        us=B['bldg:usage'][i];us=USE.index(us) if us in USE else 13
        out.append(((ci,cj),us,st,lod2,float(lo[1]),float(hi[1]-lo[1]),float(cx),float(cz),uq.astype('<i2').tobytes(),len(uq),T.astype('<u2').tobytes(),len(T)))
    return out
if __name__=='__main__':
    fs=sorted(glob.glob(RAW+'[1-7]-*.b3dm'));A=[];k=int(sys.argv[1]);N=int(sys.argv[2])
    with cf.ProcessPoolExecutor(3) as ex:
        for r in ex.map(one,fs[k::N],chunksize=8):A+=r
    pickle.dump(A,open(f'b{k}.pkl','wb'),5);print(k,len(A),sum(a[11] for a in A))
