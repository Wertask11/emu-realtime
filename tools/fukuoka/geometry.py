import glob,json,struct,numpy as np
def read(f):
 d=open(f,'rb').read();o=28+sum(struct.unpack_from('<4I',d,12));l=struct.unpack_from('<I',d,o+12)[0]
 return json.loads(d[o+20:o+20+l]),d[o+28+l:]
import DracoPy,pyproj
lng,lat=130.39935,33.58765
org=pyproj.Transformer.from_crs(4979,4978,always_xy=True).transform(lng,lat,0)
s,t=np.sin(np.radians([lng,lat]));c,u=np.cos(np.radians([lng,lat]))
rot=np.array([[-s,c,0],[u*c,u*s,t],[t*c,t*s,-u]])
def get(f):
 g,b=read(f);v=g['bufferViews'][0];mesh=DracoPy.decode(b[v.get('byteOffset',0):][:v['byteLength']])
 p=mesh.points[:,[0,2,1]]*[1,-1,1]
 return (p+g['extensions']['CESIUM_RTC']['center']-org)@rot.T,mesh
