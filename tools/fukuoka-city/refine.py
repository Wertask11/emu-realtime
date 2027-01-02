import json,struct,glob,subprocess,concurrent.futures as cf,os,collections
ds=json.load(open('raw/sources.json'));os.makedirs('raw/par',exist_ok=True);jobs=[];ref=collections.Counter()
for i in range(1,8):
    u=ds[f'4013{i}_bldg_lod{2 if i<=3 else 1}'];t=json.load(open(f'raw/{i}.json'));ref[i,t['root'].get('refine')]+=1
    def w(n):
        if n.get('children') and n.get('content'):jobs.append((f"raw/par/{i}-{(n['content'].get('uri') or n['content'].get('url')).split('/')[-1]}",u.rsplit('/',1)[0]+'/'+(n['content'].get('uri') or n['content'].get('url'))))
        for k in n.get('children',[]):ref[i,k.get('refine')]+=1;w(k)
    w(t['root'])
print(ref,len(jobs))
def g(a):
    if not os.path.exists(a[0]):subprocess.run(['curl','-fsS','-m','60','--retry','2','-o',a[0],a[1]])
with cf.ThreadPoolExecutor(6) as e:list(e.map(g,jobs))
def ids(f):
    b=open(f,'rb').read();fj,fb,bj,bb=struct.unpack('<4I',b[12:28]);B=json.loads(b[28+fj+fb:28+fj+fb+bj]);return B['gml_id'],[json.loads(a).get('bldg:measuredHeight') if isinstance(a,str) else a.get('bldg:measuredHeight') for a in B['attributes']]
for i in range(1,8):
    L=set();[L.update(ids(f)[0]) for f in glob.glob(f'raw/{i}-*.b3dm')];P={}
    for f in glob.glob(f'raw/par/{i}-*.b3dm'):P.update(zip(*ids(f)))
    m=[h for g,h in P.items() if g not in L];print(i,'末端',len(L),'親',len(P),'親だけにある',len(m),'最高',sorted([float(x or 0) for x in m])[-5:])
