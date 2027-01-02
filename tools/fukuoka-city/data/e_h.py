from common import *
import gzip
from scipy import ndimage as nd
T=np.load('terrain.npz');h=nd.gaussian_filter(T['h'],1)[::2,::2];print(h.shape)
q=np.round(h*10).astype('<i4');d=np.diff(q,axis=1,prepend=0);d=np.diff(d,axis=0,prepend=0);b=struct.pack('<iiHH',int(T['x0']),int(T['z0']),*h.shape[::-1])+d.clip(-32000,32000).astype('<i2').tobytes();z=gzip.compress(b,9,mtime=0);open('../atlas2/height.bin','wb').write(z);print(len(z)/1e3,'KB',np.abs(d).max())
