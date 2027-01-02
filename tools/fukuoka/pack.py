from get import *
from geometry import *
import math,gzip,collections,time
from roads import *
from pathlib import Path
import mapbox_vector_tile
def leaf(t):
 if not t.get('children'):yield t['content']['uri']
 for k in t.get('children',[]):yield from leaf(k)
Path('bld').mkdir(exist_ok=True)
Path('atlas').mkdir(exist_ok=True)
chunks=collections.defaultdict(bytearray)
counts=collections.Counter()
def index(x,z):return (math.floor((x+400)/800),math.floor((z+400)/800))
for ward in range(1,8):
 for path in leaf(json.load(open(str(ward)+'.json'))['root']):
  f=str(ward)+'-'+path.split('/')[-1]
  p,m=get(f)
  ids=m.get_attribute_by_unique_id(2)['data'].flatten()[m.faces[:,0]]
  order=ids.argsort(kind='stable');faces=m.faces[order]
  xyz=np.round(p*10).astype(np.int32)
  for block in np.split(faces,1+np.flatnonzero(np.diff(ids[order]))):
   pts=xyz[block.flatten()]
   lo=pts.min(0);hi=pts.max(0)
   x,y,z=(lo+hi)/20
   i,j=index(x,z)
   pts-=np.array([8000*i,lo[1],8000*j],np.int32)
   vertices={};ind=[vertices.setdefault(v,len(vertices)) for v in pts.astype('<i2').view('S6').flatten().tolist()]
   assert len(ind)%3==0 and len(vertices)<=65535
   chunks[i,j]+=struct.pack('<HH',len(vertices),len(ind)//3)+b''.join(v.ljust(6,b'\0') for v in vertices)+np.array(ind,dtype='u1' if len(vertices)<=256 else '<u2').tobytes()
   counts[ward]+=1
 print(ward,counts,flush=True)
for key,chunk in chunks.items():
 (Path('bld')/('%s_%s'%key)).write_bytes(chunk)
