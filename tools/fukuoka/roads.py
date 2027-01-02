from get import *
import shapely as sh,math
def tile(x,y):return (x+180)/360*16384,(1-math.asinh(math.tan(math.radians(y)))/math.pi)*8192
def lonlat(i,j):return i*360/16384-180, math.degrees(math.atan(math.sinh(math.pi*(1-j/8192))))
def boundaries():
 for i in range(1,8):
  name=f'ward{i}.json'
  fetch((name,f'https://raw.githubusercontent.com/niiyz/JapanCityGeoJson/master/geojson/40/4013{i}.json'))
  yield sh.union_all([sh.Polygon(r).buffer(0) for t in json.load(open(name))['features'] for g in sh.get_parts(sh.geometry.shape(t['geometry'])) for r in sh.get_rings(g)]).simplify(.00005)
if __name__=='__main__':
 areas=list(boundaries())
 city=sh.GeometryCollection(areas)
 a,b,c,d=city.bounds
 x,y=map(int,tile(a,d));X,Y=map(int,tile(c,b))
 ts=[(f'{i}_{j}.mvt',ds['40130_tran_lod1'].format(x=i,y=j,z=14)) for i in range(x,X+1) for j in range(y,Y+1) if city.intersects(sh.box(*lonlat(i,j),*lonlat(i+1,j+1)))]
 print(city.bounds,len(ts),flush=True)
 def safe(arg):
  try:fetch(arg)
  except subprocess.CalledProcessError as exc:
   if exc.returncode!=22:raise
   print('missing',arg[0])
 with concurrent.futures.ThreadPoolExecutor(5) as pool:list(pool.map(safe,ts))
