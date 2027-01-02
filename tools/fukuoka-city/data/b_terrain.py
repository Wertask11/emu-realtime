from common import *
from scipy import ndimage as nd
P=[];[P.extend((a[6],a[7],a[4]) for a in pickle.load(open(f,'rb'))) for f in glob.glob('b?.pkl')];P=np.array(P)
S=25;x0,z0=np.floor(P[:,:2].min(0)/C)*C-C;nx,nz=((np.ceil(P[:,:2].max(0)/C)*C+C-[x0,z0])/S).astype(int)+1;print('grid',nx,nz,len(P),'標高',np.percentile(P[:,2],[0,1,5,25,50,75,95,99,100]).round(1))
i=np.round((P[:,0]-x0)/S).astype(int);j=np.round((P[:,1]-z0)/S).astype(int);H=np.zeros((nz,nx));W=np.zeros((nz,nx));np.add.at(H,(j,i),P[:,2]);np.add.at(W,(j,i),1)
# 近くの建物ほど効かせて、段々に広げる
out=np.zeros_like(H);have=np.zeros_like(H)
for sg in(1.0,2.2,5,12,30,80):
    w=nd.gaussian_filter(W,sg,mode='constant',truncate=3);h=nd.gaussian_filter(H,sg,mode='constant',truncate=3);v=np.divide(h,w,out=np.zeros_like(h),where=w>1e-9);a=np.clip(w*sg*sg*6.28/1.2,0,1)*(1-have);out+=v*a;have+=a
out=out/np.maximum(have,1e-6);out=nd.gaussian_filter(out,.8)
np.savez('terrain.npz',h=out.astype('f4'),x0=x0,z0=z0,S=S);r=out[j,i]-P[:,2];print('建物の足元との差(m)',np.percentile(np.abs(r),[50,90,99]).round(2))
