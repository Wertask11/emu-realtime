from PIL import Image,ImageFilter;import numpy as np,os,random,math,sys
N=['office_ribbon','office_punch','office_curtain','office_fin','apt_panel','apt_glass','apt_corridor','apt_side','house_a','house_b','house_small','house_door','school','warehouse','blank','hotel','mall','conv','izakaya','cafe','boutique','shutter','lobby','apt_entrance','garage','drug','ramen']
mis=[n for n in N if not os.path.exists(f'fac2/{n}_g.png')];print('まだ',mis);ZM=[]
src=lambda n:'fac2' if n not in mis else 'fac'
Z=Image.new('L',(768,2304))
for S in(512,256):
    D=Image.new('RGB',(S*3,S*9));E=D.copy();V=D.copy()
    for i,n in enumerate(N):
        p=(i%3*S,i//3*S);o=lambda k:Image.open(f'{src(n)}/{n}_{k}.png').convert('RGB').resize((S,S),Image.LANCZOS)
        D.paste(o('d'),p);E.paste(o('n'),p);v=np.array(o('v'));g=np.array(o('g'));V.paste(Image.fromarray(np.dstack([v[...,0],v[...,2],g[...,0]])),p)
        if S==512:
            z=Image.open(f'{src(n)}/{n}_z.png').convert('L').resize((256,256),Image.BILINEAR) if n not in mis else Image.new('L',(256,256),168);a=np.array(z);a=np.maximum(a,139) if i in(18,19,21,22,25,26) else a;z=Image.fromarray(a);ZM.append(round(float(np.percentile(a,.5))/255,4));Z.paste(z,(i%3*256,i//3*256))
    D.save(f'out/fd{S}.webp',quality=86,method=6);E.save(f'out/fe{S}.webp',quality=84,method=6);V.save(f'out/fv{S}.webp',quality=90,method=6)
    R=Image.new('RGB',(S*4,S*6))
    for i in range(24):
        f=f'rm/r{i:02d}.png';f=f if os.path.exists(f) else f'rm0/r{i:02d}.png'
        if os.path.exists(f):R.paste(Image.open(f).convert('RGB').resize((S,S),Image.LANCZOS),(i%4*S,i//4*S))
        else:print('部屋なし',i)
    R.save(f'out/rm{S}.webp',quality=82,method=6)
Z.save('out/fz.webp',lossless=True);open('app/src/parts.js','w').write('export const ZM='+str([f'{z:.4f}' for z in ZM]).replace("'",'"')+'\n')
# 布の織り目（濃淡）
F=Image.new('RGB',(1024,256))
for i,n in enumerate(['cotton_jersey','denim_fabric_03','polar_fleece','fabric_leather_02']):
    a=np.array(Image.open(f'ph/t/{n}_d.jpg').convert('L').crop((0,0,512,512) if n!='fabric_leather_02' else (0,0,1024,1024)).resize((256,256),Image.LANCZOS)).astype(float);nz=np.array(Image.open(f'ph/t/{n}_n.jpg').convert('RGB').crop((0,0,512,512)).resize((256,256))).astype(float)[...,1];a=(a-a.mean())/max(a.std(),1e-3)*22+(nz-nz.mean())/max(nz.std(),1e-3)*22+128;F.paste(Image.fromarray(np.clip(a,0,255).astype('u1')).convert('RGB'),(i*256,0))
F.save('out/fab.webp',quality=90)
# 髪の束（R: すき間、G: 1本ごとの明るさ）
r=random.Random(3);S=4;H=np.zeros((256*S//2,256*S,2),'f4');h,w=H.shape[:2]
for c in range(4):
    x0=c*w/4
    for k in range(46):
        a=r.uniform(.06,.94);b=.5+(a-.5)*r.uniform(.25,1.0);e=r.uniform(.62,1.0);wd=r.uniform(3.2,7.5);br=r.uniform(.35,1);ph=r.random()*6
        for y in range(int(h*e)):
            t=y/h;x=x0+w/4*(a+(b-a)*t**1.5+.012*math.sin(t*7+ph));ww=wd*(1-(t/e)**4*.85);i0,i1=int(max(x0+2,x-ww/2)),int(min(x0+w/4-2,x+ww/2))
            if i1>i0:H[y,i0:i1+1,0]=1;H[y,i0:i1+1,1]=br
im=Image.fromarray((np.dstack([H[...,0],H[...,1],H[...,0]*0])*255).astype('u1')).resize((512,256),Image.LANCZOS);im.save('out/hair.webp',quality=92)
for f in sorted(os.listdir('out')):
    if f.endswith('.webp'):print(f,os.path.getsize('out/'+f)//1000,end='KB ')
