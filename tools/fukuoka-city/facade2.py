# 外壁の部品（1間×1階）を立体で作り、昼の陰・夜の明かり・向き・ガラスの4枚に焼く。 usage: python facade.py out 名前...
import bpy,sys,math,random
from mathutils import Vector
OUT=sys.argv[1];WHICH=sys.argv[2:]
W=3.6
sc=bpy.context.scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global sc,GL,LI;sc=bpy.context.scene;GL=[];LI=[];M.clear()
M={};GL=[];LI=[]
import os
def pm(n,size,c,name,amp=1.,rough=None,bump=.35,sx=1.,sz=1.):
    """実物を撮った素材。濃淡だけを使い、色は c にそろえる。"""
    k='ph'+name
    if k in M:return M[k]
    m=bpy.data.materials.new(k);m.use_nodes=True;N=m.node_tree.nodes;L=m.node_tree.links;p=next(x for x in N if x.type=='BSDF_PRINCIPLED')
    g=N.new('ShaderNodeNewGeometry');mp=N.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(sx/size,sx/size,sz/size);L.new(g.outputs['Position'],mp.inputs[0])
    i=N.new('ShaderNodeTexImage');i.image=bpy.data.images.load(os.path.abspath(f'ph/t/{n}_d.jpg'));i.projection='BOX';i.projection_blend=.05;L.new(mp.outputs[0],i.inputs[0])
    import numpy as np;px=np.empty(len(i.image.pixels),'f4');i.image.pixels.foreach_get(px);av=px.reshape(-1,4)[:,:3].mean(0);av=np.where(av<=.04045,av/12.92,((av+.055)/1.055)**2.4)
    dv=N.new('ShaderNodeMix');dv.data_type='RGBA';dv.blend_type='DIVIDE';dv.clamp_result=False;dv.inputs[0].default_value=1;L.new(i.outputs[0],dv.inputs[6]);dv.inputs[7].default_value=(*[float(x) for x in av],1)
    a=N.new('ShaderNodeMix');a.data_type='RGBA';a.clamp_result=False;a.inputs[0].default_value=amp;a.inputs[6].default_value=(1,1,1,1);L.new(dv.outputs[2],a.inputs[7])
    # 雨だれ・汚れ
    t=N.new('ShaderNodeTexNoise');q=N.new('ShaderNodeMapping');q.inputs['Scale'].default_value=(3.2,3.2,.35);L.new(g.outputs['Position'],q.inputs[0]);L.new(q.outputs[0],t.inputs['Vector']);t.inputs['Detail'].default_value=7;rr=N.new('ShaderNodeMapRange');rr.inputs[1].default_value=.35;rr.inputs[2].default_value=.7;rr.inputs[3].default_value=1.06;rr.inputs[4].default_value=.80;L.new(t.outputs[0],rr.inputs[0])
    u=N.new('ShaderNodeVectorMath');u.operation='SCALE';L.new(a.outputs[2],u.inputs[0]);L.new(rr.outputs[0],u.inputs['Scale']);w=N.new('ShaderNodeVectorMath');w.operation='MULTIPLY';L.new(u.outputs[0],w.inputs[0]);w.inputs[1].default_value=c;L.new(w.outputs[0],p.inputs['Base Color'])
    b=N.new('ShaderNodeBump');b.inputs['Strength'].default_value=bump;b.inputs['Distance'].default_value=.02;L.new(i.outputs[0],b.inputs['Height']);L.new(b.outputs[0],p.inputs['Normal']);p.inputs['Roughness'].default_value=rough or .75;M[k]=m;return m
def mat(name,col=(.5,.5,.5),rough=.8,noise=.0,scale=8,brick=None,metal=0,emit=0,stretch=(1,1,1)):
    if name in M:return M[name]
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;p=next(x for x in n if x.type=='BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value=(*col,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    if emit:p.inputs['Emission Color'].default_value=(*col,1);p.inputs['Emission Strength'].default_value=emit
    g=n.new('ShaderNodeNewGeometry');mp=n.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=stretch;l.new(g.outputs['Position'],mp.inputs['Vector']);src=None
    if brick:
        # 位置(x,z)を面に貼る
        sx=n.new('ShaderNodeSeparateXYZ');l.new(g.outputs['Position'],sx.inputs[0]);cb=n.new('ShaderNodeCombineXYZ');l.new(sx.outputs[0],cb.inputs[0]);l.new(sx.outputs[2],cb.inputs[1])
        b=n.new('ShaderNodeTexBrick');l.new(cb.outputs[0],b.inputs['Vector']);b.inputs['Scale'].default_value=1;b.inputs['Brick Width'].default_value=brick[0];b.inputs['Row Height'].default_value=brick[1];b.inputs['Mortar Size'].default_value=brick[2];b.offset=brick[3]
        b.inputs['Color1'].default_value=(*col,1);b.inputs['Color2'].default_value=(*[c*.86 for c in col],1);b.inputs['Mortar'].default_value=(*[c*brick[4] for c in col],1);src=b.outputs['Color'];l.new(src,p.inputs['Base Color'])
        bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=.5;bp.inputs['Distance'].default_value=.01;bp.invert=True;l.new(b.outputs['Fac'],bp.inputs['Height']);l.new(bp.outputs[0],p.inputs['Normal'])
    if noise:
        t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=6;l.new(mp.outputs[0],t.inputs['Vector'])
        r=n.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=1-noise;r.inputs['To Max'].default_value=1+noise*.4;l.new(t.outputs[0],r.inputs[0])
        mx=n.new('ShaderNodeMix');mx.data_type='RGBA';mx.blend_type='MULTIPLY';mx.inputs[0].default_value=1
        if src:l.new(src,mx.inputs[6])
        else:mx.inputs[6].default_value=(*col,1)
        cc=n.new('ShaderNodeCombineColor');[l.new(r.outputs[0],cc.inputs[i]) for i in range(3)];l.new(cc.outputs[0],mx.inputs[7]);l.new(mx.outputs[2],p.inputs['Base Color'])
    M[name]=m;return m
REP=[(i*W,0) for i in(-1,0,1)]
def box(x0,x1,z0,z1,y0,y1,m,rep=True,bev=.006):
    vs=[];fs=[]
    for dx,dz in (REPS if rep else[(0,0)]):
        o=len(vs)
        for x in(x0,x1):
            for y in(y0,y1):
                for z in(z0,z1):vs.append((x+dx,y,z+dz))
        for f in((0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)):fs.append(tuple(o+i for i in f))
    me=bpy.data.meshes.new('b');me.from_pydata(vs,[],fs);me.update();ob=bpy.data.objects.new('b',me);sc.collection.objects.link(ob);me.materials.append(m)
    if bev:
        b=ob.modifiers.new('b','BEVEL');b.width=min(bev,min(abs(x1-x0),abs(y1-y0),abs(z1-z0))*.3);b.segments=1
    return ob
def cyl(x,z,y,r,h,m,axis='z',rep=True,seg=12):
    for dx,dz in (REPS if rep else[(0,0)]):
        bpy.ops.mesh.primitive_cylinder_add(vertices=seg,radius=r,depth=h,location=(x+dx,y,z+dz),rotation={'z':(0,0,0),'x':(0,math.pi/2,0),'y':(math.pi/2,0,0)}[axis]);o=bpy.context.object;o.data.materials.append(m);bpy.ops.object.shade_smooth()
def ball(x,z,y,r,m,sz=1):
    for dx,dz in REPS:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,radius=r,location=(x+dx,y,z+dz));o=bpy.context.object;o.scale.z=sz;o.data.materials.append(m);bpy.ops.object.shade_smooth()
def light(x,z,y,sx,sy,power,col):
    for dx,dz in REPS:
        d=bpy.data.lights.new('l','AREA');d.shape='RECTANGLE';d.size=sx;d.size_y=sy;d.energy=power;d.color=col;o=bpy.data.objects.new('l',d);o.location=(x+dx,y,z+dz);sc.collection.objects.link(o);LI.append(o)
WARM=(1,.66,.34);COOL=(.82,.95,1);NEU=(1,.86,.68)
def room(*a,**k):pass
def _room(h,depth=4,wall=(.72,.68,.6),floor=(.3,.22,.15),col=WARM,power=60,z0=.0,stuff='home',seed=0):
    """壁の向こうの部屋。"""
    r=random.Random(seed);w=mat('rw%s'%(wall,),wall,.9);f=mat('rf%s'%(floor,),floor,.6,.3,3)
    box(0,W,z0,h,depth,depth+.1,w,bev=0);box(0,W,z0-.02,z0+.02,.2,depth,f,bev=0);box(0,W,h-.12,h-.08,.2,depth,w,bev=0);box(-.03,.03,z0,h,.2,depth,w,bev=0)
    if stuff=='office':
        d=mat('desk',(.55,.52,.48));g=mat('dk',(.05,.05,.06))
        for i in range(2):
            x=.4+i*1.6;box(x,x+1.3,z0+.68,z0+.72,1.5,2.2,d);box(x+.35,x+.85,z0+.78,z0+1.12,1.8,1.84,g);box(x+.1,x+.6,z0+.4,z0+1.05,2.5,2.9,g)
        box(2.9,3.4,z0,z0+1.9,3.3,3.9,d)
        for i in(.9,2.7):light(i,h-.14,2,.3,2.6,power/2,col)
        for i in(.9,2.7):box(i-.15,i+.15,h-.135,h-.125,.7,3.3,mat('tube',(1,1,1),emit=6),bev=0)
    else:
        b=mat('bk',(.2,.12,.07));s=mat('sofa',(.25,.3,.28),.9);box(.3,1.5,z0,z0+1.9,3.5,3.9,b);box(2,3.3,z0,z0+.75,2.6,3.4,s)
        for i in range(4):box(.35+i*.27,.58+i*.27,z0+1.05,z0+1.05+.2+r.random()*.15,3.42,3.5,mat('bk%d'%i,(r.random()*.5+.1,r.random()*.4+.1,r.random()*.3+.1)))
        light(1.8,h-.3,2,.5,.5,power,col);cyl(1.8,h-.16,2,.28,.08,mat('lampw',(1,.9,.75),emit=5))
def glass(x0,x1,z0,z1,y):GL.append(box(x0,x1,z0,z1,y,y+.006,mat('GLASS',(1,1,1)),bev=0))
def wall(h,holes,m,t=.2,z0=0):
    """穴のある壁。holes=[(x0,x1,z0,z1)]"""
    xs=sorted({0,W,*[v for a in holes for v in a[:2]]});zs=sorted({z0,h,*[v for a in holes for v in a[2:]]})
    for a,b in zip(xs,xs[1:]):
        for c,d in zip(zs,zs[1:]):
            if not any(p<=a and b<=q and r<=c and d<=s for p,q,r,s in holes):box(a,b,c,d,0,t,m,bev=0)
def window(x0,x1,z0,z1,y,fm,n=2,mid=None,fw=.045):
    box(x0,x1,z0,z0+fw,y-.02,y+.05,fm);box(x0,x1,z1-fw,z1,y-.02,y+.05,fm)
    for i in range(n+1):
        x=x0+(x1-x0)*i/n;q=fw if 0<i<n else fw/1.2;box(max(x0,x-q/2),min(x1,x+q/2)+(.0),z0,z1,y-.02+(.012 if i%2 else 0),y+.05,fm)
    if mid:box(x0,x1,mid,mid+fw*.8,y-.02,y+.05,fm)
    glass(x0+.02,x1-.02,z0+.02,z1-.02,y+.02)
def curtain(*a,**k):pass
def _curtain(x0,x1,z0,z1,y,col,a=1.,name='c'):
    m=mat('cur%s%s'%(name,col),col,.95);b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
    if 'Transmission Weight' in b.inputs:b.inputs['Transmission Weight'].default_value=0
    n=m.node_tree.nodes;l=m.node_tree.links;tr=n.new('ShaderNodeBsdfTranslucent');tr.inputs[0].default_value=(*col,1);mx=n.new('ShaderNodeMixShader');mx.inputs[0].default_value=.6;out=next(x for x in n if x.type=='OUTPUT_MATERIAL');l.new(b.outputs[0],mx.inputs[1]);l.new(tr.outputs[0],mx.inputs[2]);l.new(mx.outputs[0],out.inputs[0])
    N=int((x1-x0)/.035)+2;vs=[];fs=[]
    for dx,dz in REPS:
        o=len(vs)
        for i in range(N):
            x=x0+(x1-x0)*i/(N-1);yy=y+.03*math.sin(i*1.05)
            vs+=[(x+dx,yy,z0+dz),(x+dx,yy,z1+dz)]
        fs+=[(o+2*i,o+2*i+2,o+2*i+3,o+2*i+1) for i in range(N-1)]
    me=bpy.data.meshes.new('c');me.from_pydata(vs,[],fs);me.update();ob=bpy.data.objects.new('c',me);sc.collection.objects.link(ob);me.materials.append(m)
AL=lambda:mat('alu',(.42,.43,.44),.4,metal=.6);DK=lambda:mat('darkal',(.035,.033,.032),.45,metal=.3);BR=lambda:mat('bronze',(.09,.06,.04),.45,metal=.4)
TILE=lambda c,n:pm('rectangular_facade_tiles',2.4,c,'tile'+n,1.,.45,.6)
CONC=lambda c=(.42,.41,.39),n='':pm('brushed_concrete',2.4,c,'conc'+n,.75,.9,.3)
def ac(x,z,y):
    w=mat('acw',(.62,.61,.57),.6,.2,4);box(x,x+.78,z,z+.58,y-.32,y,w);cyl(x+.3,z+.29,y-.325,.22,.01,mat('acf',(.1,.1,.1)),'y')
def sill(x0,x1,z,m):box(x0-.04,x1+.04,z-.05,z,-.07,.06,m)
def ground():box(-W*2,W*3,-.2,0,-6,0,mat('pave',(.3,.29,.28),.9,.2,3),rep=False,bev=0)
def sign_lightbox(z0,z1,col,y=-.14):
    box(.0,W,z0,z1,y,0,mat('sb%s'%(col,),col,.5),bev=.0)
def downlights(z,y=-.5,col=WARM,p=14):
    for i in(.6,1.8,3.0):light(i,z,y,.1,.1,p,col);cyl(i,z+.012,y,.06,.01,mat('dl',(1,.85,.6),emit=12))
# ---- 部品 ----
H=3.2;G=3.8
def office_ribbon(lit=COOL,s=0):
    room(H,5,(.75,.76,.76),(.28,.29,.3),lit,110,stuff='office',seed=s);wall(H,[(0,W,.95,2.75)],CONC((.52,.51,.48),'r'));window(0,W,.95,2.75,.1,AL(),3);box(0,W,.0,.03,-.01,.02,mat('gap',(.1,.1,.1)))
    b=mat('blind',(.75,.74,.7));[box(.05,1.15,2.68-i*.055,2.69-i*.055,.24,.27,b,bev=0) for i in range(18)]
def office_punch():
    room(H,5,(.75,.74,.72),(.3,.28,.26),NEU,90,stuff='office');h=[(.35,1.6,.9,2.6),(2.0,3.25,.9,2.6)];wall(H,h,TILE((.45,.34,.25),'o'),.28)
    for a in h:window(*a,.16,BR(),2);sill(a[0],a[1],a[2],AL())
def office_curtain():
    room(H,6,(.7,.73,.76),(.25,.27,.3),COOL,130,stuff='office');box(0,W,0,.55,.0,.12,mat('spand',(.06,.085,.1),.12,metal=.5));window(0,W,.55,H,.03,DK(),3,2.55,.05);glass(0,W,.02,.53,-.004)
    for x in(0,1.2,2.4):box(x-.03,x+.03,0,H,-.12,.03,AL())
def office_fin():
    room(H,5,(.72,.7,.66),(.3,.25,.2),NEU,100,stuff='office');wall(H,[(.3,3.3,.5,2.85)],pm('long_white_tiles',2.0,(.58,.56,.51),'pan',.8,.5,.4));window(.3,3.3,.5,2.85,.12,DK(),4)
    for x in(0,.9,1.8,2.7):box(x-.05,x+.05,0,H,-.34,0,mat('fin',(.66,.64,.6),.5))
def apt_balcony(rail='panel',s=0):
    room(H,4.5,(.75,.68,.58),(.35,.24,.15),WARM if s%2==0 else NEU,70,seed=s);w=TILE((.55,.47,.37),'a');wall(H,[(.3,2.7,.05,2.15)],w,.15);window(.3,2.7,.05,2.15,.06,AL(),2)
    curtain(.34,1.35,.08,2.1,.28,(.8,.72,.58),name='a');curtain(2.25,2.68,.08,2.1,.28,(.8,.72,.58),name='a')
    c=CONC((.6,.57,.52),'b');box(0,W,-.2,0,-1.35,0,c);box(-.06,.06,0,H,-1.35,0,c)
    if rail=='panel':box(.06,W-.06,0,1.05,-1.35,-1.25,c);box(.06,W-.06,1.1,1.15,-1.36,-1.28,AL())
    else:
        box(.06,W-.06,0,.12,-1.35,-1.25,c);box(.06,W-.06,1.1,1.15,-1.36,-1.28,AL());g=mat('frost',(.33,.42,.42),.35);box(.1,W-.1,.16,1.06,-1.33,-1.315,g);[cyl(x,.6,-1.32,.02,1.1,AL()) for x in(.1,1.2,2.4)]
    ac(2.78,.02,-.1);p=AL();cyl(1.8,1.75,-.95,.016,W,p,'x')
    if s==1:
        pass
def apt_corridor():
    w=CONC((.62,.59,.53),'c');wall(H,[(.5,1.35,.0,2.05),(2.1,2.9,1.0,2.0)],w,.15);box(.5,1.35,0,2.05,.06,.1,mat('door',(.13,.19,.2),.4));box(1.2,1.26,.95,1.1,.02,.06,AL());window(2.1,2.9,1.,2.,.08,AL(),2);[box(2.12+i*.1,2.14+i*.1,.95,2.05,-.06,-.04,AL(),bev=0) for i in range(8)]
    room(H,3,(.6,.5,.4),(.3,.2,.1),WARM,26);box(0,W,-.2,0,-1.3,0,w);box(0,W,0,1.1,-1.3,-1.2,w);light(1.7,2.9,-.5,.5,.12,26,NEU);box(1.45,1.95,2.92,2.97,-.56,-.44,mat('tb',(1,.95,.85),emit=9));box(1.45,1.7,1.3,2.,-.02,0,mat('meter',(.5,.5,.5)))
def apt_side():
    wall(H,[(1.4,2.1,1.2,2.1)],TILE((.6,.52,.42),'s'),.2);room(H,3,(.7,.65,.6),(.3,.2,.1),WARM,30);window(1.4,2.1,1.2,2.1,.1,AL(),1);sill(1.4,2.1,1.2,AL());cyl(3.2,1.6,-.06,.05,H,mat('pipe',(.55,.5,.44),.6));box(2.6,2.85,2.3,2.5,-.1,0,AL())
def house_window(c=(.62,.58,.5),s=0):
    m=pm('exterior_wall_cladding_03' if s==0 else 'exterior_wall_cladding_02',2.2 if s==0 else 2.9,c,'sid%s'%(c,),1.,.7,.6);room(2.9,4,(.78,.7,.6),(.38,.26,.16),WARM,55,seed=s);h=(.9,2.7,.1 if s else .85,2.1);wall(2.9,[h],m,.16);window(*h,.04,BR() if s else AL(),2);curtain(.95,1.75,h[2]+.05,2.05,.22,(.85,.78,.62),name='h');curtain(2.2,2.66,h[2]+.05,2.05,.22,(.85,.78,.62),name='h')
    box(.8,2.8,2.1,2.42,-.16,0,mat('shut',(.55,.53,.5),.5));box(0,W,2.84,2.9,-.03,.0,BR());(ac(2.75,.05,-.03) if s else None)
def house_small():
    m=pm('white_plaster_rough_01',2.4,(.66,.61,.53),'stuc',.45,.95,.5);room(2.9,3,(.7,.6,.5),(.3,.2,.1),WARM,26);wall(2.9,[(.7,1.3,1.3,2.1),(2.3,2.7,1.5,2.1)],m,.16);window(.7,1.3,1.3,2.1,.06,AL(),1);window(2.3,2.7,1.5,2.1,.06,AL(),1);cyl(3.3,1.45,-.05,.04,2.9,mat('pipe2',(.3,.26,.22)))
def house_door():
    m=pm('white_plaster_rough_01',2.4,(.5,.44,.36),'stuc2',.45,.95,.5);wall(2.9,[(1.1,2.1,0,2.2)],m,.16);ground();d=pm('wood_floor',1.6,(.2,.1,.05),'wd',1.,.45,.2);box(1.1,2.1,0,2.2,.08,.12,d);box(1.2,1.25,.7,1.5,.03,.08,AL());box(.8,2.4,2.4,2.5,-1.,0,BR());box(.6,2.6,0,.15,-1,0,CONC());light(2.45,1.9,-.18,.1,.1,10,WARM);box(2.38,2.5,1.78,2.02,-.16,0,mat('pl',(1,.8,.5),emit=10));box(.5,.85,1.05,1.3,-.1,0,BR())
def conv():
    ground();room(G-.9,7,(.85,.87,.87),(.62,.62,.6),COOL,420,stuff='none');wall(G,[(0,W,.25,2.75)],mat('cvw',(.7,.7,.68),.5));window(0,W,.25,2.75,.08,AL(),2,2.3)
    e=mat('cvs',(.9,.95,.92),emit=3.2);box(0,W,2.9,3.6,-.22,0,e);box(0,W,3.05,3.15,-.226,-.21,mat('st1',(.05,.4,.3),emit=1.2));box(0,W,3.3,3.45,-.226,-.21,mat('st2',(.05,.25,.55),emit=1.4));light(1.8,2.86,-.5,3,.3,90,COOL)
def izakaya():
    ground();w=pm('wood_floor',1.5,(.15,.08,.042),'wood',1.,.55,.3);room(G-.8,5,(.5,.32,.18),(.2,.12,.07),WARM,120);wall(G,[(.3,2.1,.0,2.3),(2.4,3.35,.95,2.3)],w,.2)
    window(.3,2.1,0,2.3,.08,w,2,1.9,.07);[box(2.4+i*.085,2.43+i*.085,.95,2.3,.02,.06,w,bev=0) for i in range(12)];glass(2.4,3.35,.95,2.3,.1)
    for i in range(4):box(.32+i*.45,.74+i*.45,1.62,2.28,-.1,-.085,mat('nor',(.05,.09,.22),.95))
    box(0,W,2.5,2.62,-.75,0,w);box(0,W,2.75,3.55,-.12,0,pm('wood_floor',1.9,(.3,.18,.09),'ks',1.,.55,.3));downlights(2.49,-.45)
    for x in(.15,2.25,3.45):ball(x,2.0,-.35,.17,mat('cho',(1,.09,.03),emit=5),1.35);light(x,2.0,-.56,.12,.12,9,(1,.25,.1))
    [box(2.5,3.25,.02+j*.3,.28+j*.3,-.5,-.1,mat('cr%d'%j,[(.35,.05,.03),(.06,.10,.06)][j%2],.6)) for j in range(2)];[ball(2.66+i*.12,.66,-.3,.05,mat('bt',(.05,.12,.04),.2),1.6) for i in range(5)]
def cafe():
    ground();room(G-.8,5,(.6,.45,.3),(.25,.15,.09),WARM,170);p=pm('wood_floor',2.2,(.05,.10,.085),'grn',.8,.45,.35);wall(G,[(.25,2.35,.5,2.7),(2.55,3.4,.0,2.7)],p,.18);window(.25,2.35,.5,2.7,.06,DK(),3);window(2.55,3.4,0,2.7,.06,DK(),1,2.2)
    o=box(0,W,2.72,2.78,-1.1,0,mat('awn',(.5,.42,.32),.9));box(0,W,2.5,2.74,-1.1,-1.08,mat('awn',(.5,.42,.32)));box(0,W,2.95,3.6,-.08,0,p);downlights(2.94,-.16,WARM,7);box(.3,2.2,0,.42,-.45,-.1,mat('pl2',(.3,.25,.2)));[ball(.45+i*.24,.55,-.28,.17,mat('lf%d'%(i%2),(.05,.13,.04),.9)) for i in range(8)]
def boutique():
    ground();room(G-.5,5,(.8,.78,.74),(.5,.48,.45),NEU,330,stuff='none');m=pm('granite_tile_03',1.8,(.5,.48,.44),'stone',.9,.3,.3);wall(G,[(.2,3.4,.15,3.1)],m,.25);window(.2,3.4,.15,3.1,.1,DK(),2,None,.035)
    box(0,W,3.25,3.65,-.05,0,m)
def shutter():
    ground();s=pm('painted_metal_shutter',1.6,(.36,.37,.37),'shu',.8,.5,.1);wall(G,[(.12,3.48,0,2.75)],CONC((.5,.48,.43),'sh'),.2)
    for i in range(32):box(.12,3.48,i*.086,i*.086+.078,.08+.012*(i%2),.1+.012*(i%2),s,bev=.004)
    box(.1,3.5,2.75,3.1,-.2,0,s);box(0,W,3.15,3.7,-.1,0,mat('sbd',(.4,.33,.22),.6,.3,2));light(1.8,3.0,-.5,.3,.1,5,COOL)
def lobby():
    ground();room(G,7,(.7,.66,.6),(.35,.33,.31),NEU,260,stuff='none');m=pm('granite_tile_03',2.4,(.15,.14,.14),'grn2',1.,.2,.2);wall(G,[(.3,3.3,0,3.)],m,.3);window(.3,3.3,0,3.,.2,DK(),3,2.3);box(0,W,3.1,3.25,-1.2,0,AL());downlights(3.08,-.6,NEU,22)
def apt_entrance():
    ground();room(G,4,(.6,.5,.4),(.3,.28,.26),WARM,130,stuff='none');m=TILE((.3,.22,.17),'e');wall(G,[(1.,2.7,0,2.4)],m,.3);window(1.,2.7,0,2.4,.2,DK(),2);box(.7,3.,2.55,2.7,-1.3,0,CONC((.6,.58,.54),'e'));downlights(2.54,-.6,WARM,10);[box(.12+i*.2,.3+i*.2,1,1.6,-.02,0,AL()) for i in range(4)];[ball(3.05+i*.16,.35,-.3,.2,mat('lf0',(.05,.13,.04),.9)) for i in range(3)]
def garage():
    ground();w=CONC((.45,.44,.42),'g');wall(G,[(.2,3.4,0,2.5)],w,.3);box(0,W,0,2.5,5,5.1,w);box(0,W,2.5,2.6,.2,5,w);light(1.8,2.45,2.5,1.2,.1,40,COOL);box(1.3,2.3,2.47,2.5,2.45,2.55,mat('t2',(1,1,1),emit=8));c=mat('car',(.5,.52,.55),.2,metal=.5);box(.8,2.8,.25,.9,1.5,5,c,bev=.1);box(1.,2.6,.9,1.4,2.,4.5,mat('cg',(.03,.03,.04),.1),bev=.1);[box(.95+i*1.35,1.3+i*1.35,.6,.75,1.48,1.5,mat('tl',(.5,.02,.01))) for i in(0,1)];box(.2,3.4,2.5,2.75,-.03,0,mat('yel',(.7,.5,.03)))
def school():
    room(H,6,(.75,.74,.68),(.45,.3,.17),COOL,120,stuff='office');wall(H,[(.12,3.48,.9,2.8)],CONC((.66,.62,.54),'k'));window(.12,3.48,.9,2.8,.08,AL(),4,2.2);curtain(.15,.5,.95,2.15,.25,(.75,.7,.55),name='k');box(0,W,-.1,.06,-.35,0,CONC((.66,.62,.54),'k'));[cyl(1.8,z,-.3,.02,W,AL(),'x') for z in(.95,)]
def warehouse():
    s=pm('worn_corrugated_iron',6,(.38,.41,.42),'cor',.45,.5,.05);box(0,W,0,H,.05,.1,s)
    for i in range(24):box(i*.15,i*.15+.075,0,H,0,.06,s,bev=.015)
def blank():wall(H,[],CONC((.5,.48,.44),'bl'));box(0,W,-.01,.015,-.006,0,mat('jt',(.18,.17,.16)));cyl(.35,1.6,-.06,.045,H,mat('pipe3',(.4,.38,.34)));box(1.9,2.3,2.2,2.45,-.12,0,AL())
def hotel():
    room(H,4,(.7,.58,.45),(.3,.2,.14),WARM,70);wall(H,[(.9,2.7,.55,2.6)],pm('granite_tile_03',1.2,(.34,.31,.28),'ht',.9,.5,.3),.25);window(.9,2.7,.55,2.6,.15,DK(),1);curtain(.92,1.3,.58,2.58,.3,(.6,.5,.38),name='t');curtain(2.3,2.68,.58,2.58,.3,(.6,.5,.38),name='t');box(0,.1,0,H,-.08,0,mat('ht2',(.5,.46,.4)))
def mall():
    p=pm('concrete_tile_facade',3.2,(.6,.585,.55),'mp',1.,.4,.6);wall(H,[],p);box(0,W,H-.1,H,-.04,0,AL());light(1.8,.05,-.18,3.4,.05,16,NEU);box(0,W,0,.04,-.2,0,AL())
def drug():
    ground();room(G-.9,7,(.85,.85,.82),(.6,.6,.58),COOL,380,stuff='none');wall(G,[(0,W,0,2.7)],mat('cvw',(.7,.7,.68)));window(0,W,0,2.7,.5,AL(),3)
    r=random.Random(5)
    for i in range(3):
        x=.1+i*1.2;box(x,x+1.05,0,.3,-.6,.3,mat('sh',(.75,.75,.75)))
        for z,y in((.3,-.55),(.62,-.25),(.94,.05)):
            for k in range(7):box(x+.02+k*.145,x+.15+k*.145,z,z+.28,y,y+.25,mat('g%d'%(k%9),[(.8,.1,.1),(.1,.3,.7),(.9,.7,.1),(.1,.5,.25),(.85,.85,.85),(.9,.4,.1),(.3,.15,.5),(.6,.8,.9),(.2,.1,.05)][r.randrange(9)]),bev=0)
    box(0,W,2.8,3.65,-.25,0,mat('dgs',(.95,.75,.1),emit=2.2));box(0,W,2.95,3.5,-.256,-.24,mat('dgr',(.75,.04,.05),emit=2));light(1.8,2.76,-.5,3,.3,120,COOL)
def ramen():
    ground();room(G-.8,4,(.65,.5,.33),(.3,.2,.13),WARM,190);r=mat('red',(.42,.035,.02),.5);wall(G,[(.3,1.6,0,2.2),(1.9,3.4,.9,2.2)],mat('wht',(.55,.47,.36),.8,.3,2),.2);window(.3,1.6,0,2.2,.08,DK(),2);window(1.9,3.4,.9,2.2,.08,DK(),3);box(0,W,2.6,3.65,-.3,0,mat('rs',(.95,.12,.04),emit=1.6));box(.1,3.5,2.72,3.5,-.306,-.29,mat('ry',(1,.8,.35),emit=1.2));[box(.32+i*.32,.62+i*.32,1.65,2.18,-.08,-.07,r) for i in range(4)];downlights(2.58,-.4,WARM,12);box(2.,3.3,.1,.5,-.5,-.15,mat('bench',(.25,.14,.07)))
MODS={'office_ribbon':(office_ribbon,H),'office_punch':(office_punch,H),'office_curtain':(office_curtain,H),'office_fin':(office_fin,H),'apt_panel':(lambda:apt_balcony('panel',0),H),'apt_glass':(lambda:apt_balcony('glass',1),H),'apt_corridor':(apt_corridor,H),'apt_side':(apt_side,H),
'house_a':(lambda:house_window((.62,.58,.5),0),2.9),'house_b':(lambda:house_window((.3,.27,.25),1),2.9),'house_small':(house_small,2.9),'house_door':(house_door,2.9),'school':(school,H),'warehouse':(warehouse,H),'blank':(blank,H),'hotel':(hotel,H),'mall':(mall,H),
'conv':(conv,G),'izakaya':(izakaya,G),'cafe':(cafe,G),'boutique':(boutique,G),'shutter':(shutter,G),'lobby':(lobby,G),'apt_entrance':(apt_entrance,G),'garage':(garage,G),'drug':(drug,G),'ramen':(ramen,G)}
def render(path,samples,raw=True):
    sc.cycles.samples=samples;sc.render.filepath=path;bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    for name in WHICH or MODS:
        f,h=MODS[name];reset();REPS=[(i*W,j*h) for i in(-1,0,1) for j in((-1,0,1) if h!=G and name!='house_door' else (0,))];globals()['REPS']=REPS
        f()
        sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.render.threads_mode='FIXED';sc.render.threads=1;sc.cycles.use_denoising=True;sc.cycles.max_bounces=5;sc.cycles.sample_clamp_indirect=4
        sc.render.resolution_x=sc.render.resolution_y=512;sc.render.image_settings.file_format='PNG';sc.view_settings.view_transform='Standard'
        cam=bpy.data.cameras.new('c');cam.type='ORTHO';cam.ortho_scale=max(W,h);o=bpy.data.objects.new('c',cam);o.location=(W/2,-12,h/2);o.rotation_euler=(math.pi/2,0,0);sc.collection.objects.link(o);sc.camera=o;sc.render.pixel_aspect_x=1;sc.render.pixel_aspect_y=1
        # 縦横の比を合わせて、1間×1階をちょうど写す
        if W>=h:sc.render.pixel_aspect_y=1;sc.render.resolution_y=512;sc.render.resolution_x=512;
        sc.render.pixel_aspect_x=W/h if W>h else 1;sc.render.pixel_aspect_y=h/W if h>W else 1;cam.ortho_scale=max(W,h)
        for g in GL:g.data.materials.clear();g.data.materials.append(mat('BLK',(.004,.004,.005),.9))
        wd=bpy.data.worlds.new('w');sc.world=wd;wd.use_nodes=True;bg=next(n for n in wd.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(1,1,1,1)
        em=[(n,n.inputs['Emission Strength'].default_value) for m in M.values() for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED']
        for l in LI:l.hide_render=True
        for n,v in em:n.inputs['Emission Strength'].default_value=0
        bg.inputs[1].default_value=1.0;render(f'{OUT}/{name}_d.png',48)
        for l in LI:l.hide_render=False
        for n,v in em:n.inputs['Emission Strength'].default_value=v
        bg.inputs[1].default_value=0;render(f'{OUT}/{name}_n.png',72)
        sc.cycles.use_denoising=False;sc.view_settings.view_transform='Raw'
        # 奥行き: 手前 -1.45m = 0、奥 +.75m = 1
        dm=bpy.data.materials.new('dm');dm.use_nodes=True;t=dm.node_tree;t.nodes.clear();g=t.nodes.new('ShaderNodeNewGeometry');x=t.nodes.new('ShaderNodeSeparateXYZ');a=t.nodes.new('ShaderNodeMath');a.operation='MULTIPLY_ADD';a.inputs[1].default_value=1/2.2;a.inputs[2].default_value=1.45/2.2;e=t.nodes.new('ShaderNodeEmission');ou=t.nodes.new('ShaderNodeOutputMaterial');t.links.new(g.outputs['Position'],x.inputs[0]);t.links.new(x.outputs[1],a.inputs[0]);t.links.new(a.outputs[0],e.inputs[0]);t.links.new(e.outputs[0],ou.inputs[0]);sc.view_layers[0].material_override=dm;render(f'{OUT}/{name}_z.png',1)
        nm=bpy.data.materials.new('nm');nm.use_nodes=True;t=nm.node_tree;t.nodes.clear();g=t.nodes.new('ShaderNodeNewGeometry');a=t.nodes.new('ShaderNodeVectorMath');a.operation='MULTIPLY_ADD';a.inputs[1].default_value=(.5,-.5,.5);a.inputs[2].default_value=(.5,.5,.5);e=t.nodes.new('ShaderNodeEmission');ou=t.nodes.new('ShaderNodeOutputMaterial');t.links.new(g.outputs['Normal'],a.inputs[0]);t.links.new(a.outputs[0],e.inputs[0]);t.links.new(e.outputs[0],ou.inputs[0])
        for gg in GL:gg.hide_render=False
        sc.view_layers[0].material_override=nm;render(f'{OUT}/{name}_v.png',8)
        # ガラス: 白、ほか: 黒
        sc.view_layers[0].material_override=None;em0=bpy.data.materials.new('k');em0.use_nodes=True;nt=em0.node_tree;nt.nodes.clear();e=nt.nodes.new('ShaderNodeEmission');e.inputs[0].default_value=(0,0,0,1);ou=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(e.outputs[0],ou.inputs[0]);em1=em0.copy();next(n for n in em1.node_tree.nodes if n.type=='EMISSION').inputs[0].default_value=(1,1,1,1)
        for ob in sc.objects:
            if ob.type=='MESH':ob.data.materials.clear();ob.data.materials.append(em1 if ob in GL else em0)
        for l in LI:l.hide_render=True
        render(f'{OUT}/{name}_g.png',8);print('OK',name,flush=True)
