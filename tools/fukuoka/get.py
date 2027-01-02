import json,subprocess,concurrent.futures,pathlib
ds=json.loads(pathlib.Path(__file__).with_name('sources.json').read_text())
def fetch(arg):
 path,url=arg
 if pathlib.Path(path).exists():return
 tmp=path+'.tmp'
 subprocess.run(['curl','--max-time','90','--retry','2','-fsSL',url,'-o',tmp],check=True)
 pathlib.Path(tmp).replace(path)
def enumerateTiles(t):
 if not t.get('children'):yield t['content']['uri']
 for k in t.get('children',[]):yield from enumerateTiles(k)
if __name__=='__main__':
 tiles=[]
 for i in range(1,8):
  u=ds[f'4013{i}_bldg_lod{2 if i<=3 else 1}']
  fetch((f'{i}.json',u))
  paths=list(enumerateTiles(json.load(open(f'{i}.json'))['root']))
  print(i,len(paths),paths[:2],flush=True)
  tiles.extend([(str(i)+'-'+p.split('/')[-1],u.rsplit('/',1)[0]+'/'+p) for p in paths])
 with concurrent.futures.ThreadPoolExecutor(6) as pool:list(pool.map(fetch,tiles))
