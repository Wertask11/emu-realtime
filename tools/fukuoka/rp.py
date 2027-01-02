from roads import *
from geometry import *
import collections,mapbox_vector_tile,struct
from pathlib import Path
from PIL import Image,ImageDraw
proj=pyproj.Transformer.from_crs(4979,4978,always_xy=True)
def convert(x,y):
 return ((np.array(proj.transform(x,y,np.zeros_like(x))).T-org)@rot.T)[:,[0,2]]
def local(points):
 x,y=np.asarray(points).T
 return np.round(convert(x,y)).astype(int).tolist()
Path('rds').mkdir(exist_ok=True)
wards=[]
for w in boundaries():
 wards.append([local(list(p.exterior.coords)) for p in sh.get_parts(w) if p.area>1e-9])
json.dump(wards,open('wards.json','w'),separators=(',',':'))
out=collections.defaultdict(bytearray)
image=Image.new('L',(4096,4096));pen=ImageDraw.Draw(image)
for idx,name in enumerate(sorted(glob.glob('*.mvt'))):
 i,j=map(int,name[:-4].split('_'));r=mapbox_vector_tile.decode(open(name,'rb').read())['Road']
 scale=r['extent']
 a,b=lonlat(i,j+1);c,d=lonlat(i+1,j)
 A,B,C=convert([a,c,a],[b,b,d]);dx=(B-A)/scale;dy=(C-A)/scale
 for ft in r['features']:
  g=ft['geometry']
  if g['type'] not in ('Polygon','MultiPolygon'):continue
  for poly in [g['coordinates']] if g['type']=='Polygon' else g['coordinates']:
   pts=poly[0]
   if len(pts)<4:continue
   xy=np.asarray(pts)
   if np.any(xy.max(0)<0) or np.any(xy.min(0)>scale):continue
   points=A+xy[:,0:1]*dx+xy[:,1:2]*dy
   pen.polygon([tuple(v) for v in ((points+[35000,33000])*.08).astype(int)],fill=255)
   ring=sh.LineString(points).simplify(.32,preserve_topology=False)
   coords=np.asarray(ring.coords)
   if len(coords)<4:continue
   key=tuple(np.floor((coords.mean(0)+400)/800).astype(int))
   data=np.round((coords[:-1]-np.array(key)*800)*10).astype('<i2')
   out[key]+=struct.pack('<H',len(data))+data.tobytes()
 if idx%20==0:print(idx,flush=True)
image.save('atlas/roads.webp',lossless=True)
for key,chunk in out.items():Path('rds/%s_%s'%key).write_bytes(chunk)
