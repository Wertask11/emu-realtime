import os,struct,shutil,json
S='dist/d/';D='dist/p/';shutil.rmtree(D,ignore_errors=True);os.makedirs(D)
def pack(out,items):
    h=struct.pack('<I',len(items));off=4+12*len(items);b=b''
    for i,j,f in items:
        a=open(S+f,'rb').read();h+=struct.pack('<hhII',i,j,off+len(b),len(a));b+=a
    open(D+out,'wb').write(h+b)
G={};far=[]
for f in sorted(os.listdir(S)):
    n=f[:-4]
    if f.startswith('far_'):i,j=map(int,n[4:].split('_'));far.append((i,j,f))
    elif f[0] in '-0123456789':i,j=map(int,n.split('_'));G.setdefault(((i+4)>>3,(j+4)>>3),[]).append((i,j,f))
    else:shutil.copy(S+f,D+f)
pack('far.bin',far)
for (a,b),v in G.items():pack(f't_{a}_{b}.bin',v)
L=[os.path.getsize(D+f) for f in os.listdir(D)];print(len(L),'files',sum(L)/1e6,'MB max',max(L)/1e6)
