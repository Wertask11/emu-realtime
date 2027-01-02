from PIL import Image
import numpy as np,json
N=['office_ribbon','office_punch','office_curtain','office_fin','apt_panel','apt_glass','apt_corridor','apt_side','house_a','house_b','house_small','house_door','school','warehouse','blank','hotel','mall','conv','izakaya','cafe','boutique','shutter','lobby','apt_entrance','garage','drug','ramen']
import os
ok=[n for n in N if os.path.exists(f'fac/{n}_g.png')];print(len(ok),set(N)-set(ok))
for S in(512,256):
    D=Image.new('RGB',(S*3,S*9));E=D.copy();V=D.copy()
    for i,n in enumerate(N):
        if n not in ok:continue
        p=(i%3*S,i//3*S);o=lambda k:Image.open(f'fac/{n}_{k}.png').convert('RGB').resize((S,S),Image.LANCZOS)
        D.paste(o('d'),p);E.paste(o('n'),p);v=np.array(o('v'));g=np.array(o('g'));V.paste(Image.fromarray(np.dstack([v[...,0],v[...,2],g[...,0]])),p)
    q=86 if S==512 else 84;D.save(f'out/fd{S}.webp',quality=q,method=6);E.save(f'out/fe{S}.webp',quality=q,method=6);V.save(f'out/fv{S}.webp',quality=90,method=6)
s=Image.new('RGB',(9*220,6*220))
for i,n in enumerate(N):
    for j,k in enumerate('dn'):
        if n in ok:s.paste(Image.open(f'fac/{n}_{k}.png').convert('RGB').resize((220,220)),(i%9*220,(i//9*2+j)*220))
s.save('facs.png')
Image.open('sign/sign.png').convert('RGB').save('out/sign.webp',quality=90)
def t(n,S,q=82):return Image.open(f'tex/{n}').convert('RGB').resize((S,S),Image.LANCZOS)
G=['asphalt_02','concrete_pavement','floor_pavement','granite_tile','brick_pavement_03','grass_ground','gravel_concrete_03','grey_roof_tiles']
for S in(512,):
    A=Image.new('RGB',(S*4,S*2));B=A.copy()
    for i,n in enumerate(G):
        p=(i%4*S,i//4*S);A.paste(t(n+'_Diffuse.jpg',S),p);v=np.array(t(n+'_nor_gl.jpg',S));r=np.array(t(n+'_Rough.jpg',S));B.paste(Image.fromarray(np.dstack([v[...,0],v[...,1],r[...,0]])),p)
    A.save('out/gd.webp',quality=84,method=6);B.save('out/gn.webp',quality=86,method=6)
