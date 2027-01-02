from PIL import Image,ImageDraw,ImageFilter,ImageEnhance;import numpy as np,random,math,glob
r=random.Random(5);S=512;At=Image.new('RGBA',(S*2,S*2),(0,0,0,0))
src={'i':[Image.open(f).convert('RGBA') for f in sorted(glob.glob('leaf/island_tree_02_*_d.png'))],'t':[Image.open(f).convert('RGBA') for f in sorted(glob.glob('leaf/tree_small_02_*_d.png'))]}
def crops(k,R):
    o=[]
    for im in src[k]:
        a=np.array(im)
        g=(a[...,1].astype(int)>a[...,0]*1.08)&(a[...,3]>128)
        for _ in range(400):
            x,y=r.randrange(R,512-R),r.randrange(R,512-R);d=g[y-R:y+R,x-R:x+R].mean()
            if d>(.42 if k=='t' else .20):
                c=a[y-R:y+R,x-R:x+R].copy();yy,xx=np.mgrid[-R:R,-R:R];an=np.arctan2(yy,xx);lim=R*(.80+.14*np.sin(an*5+r.random()*6)+.06*np.sin(an*13+r.random()*6));br=(a[y-R:y+R,x-R:x+R,0].astype(int)>a[y-R:y+R,x-R:x+R,1]*1.0);c[...,3]=np.where((np.hypot(xx,yy)<lim)&(c[...,3]>110),255,0);o.append(Image.fromarray(c))
            if len(o)>80:return o
    return o
for ci,(k,R,n) in enumerate([('i',70,40),('i',80,34),('t',58,26),('i',64,44)]):
    C=crops(k,R);print(k,len(C));im=Image.new('RGBA',(S,S),(0,0,0,0));d=ImageDraw.Draw(im)
    for i in range(9):
        a=r.uniform(-2.9,-.2);x,y=S/2,S*.86
        for s in range(9):
            nx,ny=x+math.cos(a)*23,y+math.sin(a)*23;d.line([(x,y),(nx,ny)],fill=(52,41,32,255),width=max(2,8-s));x,y=nx,ny;a+=r.uniform(-.25,.25)
    L=sorted([(math.sqrt(r.random()),r.random()*6.283) for _ in range(n)],key=lambda q:-q[0])
    for j,(q,a) in enumerate(L):
        c=r.choice(C).rotate(r.random()*360,Image.BICUBIC,expand=True);f=.62+.62*j/n+r.uniform(-.1,.1);b=np.array(c).astype(float);b[...,:3]=np.clip(b[...,:3]*f*(2.3 if k=='i' else 1.9)+[6,9,2],0,255);b[...,3]=np.where(b[...,3]>120,255,0);c=Image.fromarray(b.astype('u1'));rr=(S/2-R*1.02)*q;im.alpha_composite(c,(int(max(0,min(S-c.width,S/2+math.cos(a)*rr-c.width/2))),int(max(0,min(S-c.height,S/2+math.sin(a)*rr*.92-c.height/2)))))
    At.paste(im,(ci%2*S,ci//2*S))
# すき間の色を葉の色で埋める（遠くで白くならない）
a=np.array(At).astype(float);al=a[...,3:]/255;pm=Image.fromarray((a[...,:3]*al).astype('u1')).filter(ImageFilter.GaussianBlur(14));wm=Image.fromarray((al[...,0]*255).astype('u1')).filter(ImageFilter.GaussianBlur(14));fl=np.array(pm)/np.maximum(np.array(wm)[...,None]/255,.02);a[...,:3]=a[...,:3]*al+np.clip(fl,0,255)*(1-al)
Image.fromarray(np.clip(a,0,255).astype('u1')).save('out/leaf.webp',quality=84,method=6,exact=True)
v=Image.new('RGB',(1024,1024),(150,170,200));v.paste(Image.open('out/leaf.webp'),(0,0),Image.open('out/leaf.webp'));v.resize((700,700)).save('leaf/v.jpg')
import os;print(os.path.getsize('out/leaf.webp')//1000)
