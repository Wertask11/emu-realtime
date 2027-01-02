# 窓の向こうの部屋。正面の一点透視で描き、画面側で奥行きのある部屋として見せる。 usage: rooms.py out 名前...
# 部屋は幅 W・高さ H・奥行 D。カメラは窓の面から D だけ手前に置く（奥の壁がちょうど半分の大きさに写る）
import bpy,sys,math,random,os,glob
from mathutils import Vector,Matrix
OUT=sys.argv[1];WHICH=sys.argv[2:];PH='ph/'
sc=None;M={}
def reset():
    global sc;bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;M.clear();LIB.clear()
def tex(n,size=1.5,tint=(1,1,1),rough=None,gain=1.):
    k=('t',n,size,tint);
    if k in M:return M[k]
    m=bpy.data.materials.new(n);m.use_nodes=True;N=m.node_tree.nodes;L=m.node_tree.links;p=next(x for x in N if x.type=='BSDF_PRINCIPLED')
    g=N.new('ShaderNodeTexCoord');mp=N.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(1/size,)*3;L.new(g.outputs['Object'],mp.inputs[0])
    def im(s,cs):
        i=N.new('ShaderNodeTexImage');i.image=bpy.data.images.load(os.path.abspath(f'{PH}t/{n}_{s}.jpg'));i.image.colorspace_settings.name=cs;i.projection='BOX';i.projection_blend=.1;L.new(mp.outputs[0],i.inputs[0]);return i
    d=im('d','sRGB');mx=N.new('ShaderNodeMix');mx.data_type='RGBA';mx.blend_type='MULTIPLY';mx.inputs[0].default_value=1;L.new(d.outputs[0],mx.inputs[6]);mx.inputs[7].default_value=(*[c*gain for c in tint],1);L.new(mx.outputs[2],p.inputs['Base Color'])
    r=im('r','Non-Color');L.new(r.outputs[0],p.inputs['Roughness']);M[k]=m;return m
def col(c,rough=.6,emit=0,metal=0):
    k=('c',c,rough,emit,metal)
    if k in M:return M[k]
    m=bpy.data.materials.new('c');m.use_nodes=True;p=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    if emit:p.inputs['Emission Color'].default_value=(*c,1);p.inputs['Emission Strength'].default_value=emit
    M[k]=m;return m
def box(x0,x1,y0,y1,z0,z1,m,bev=.004):
    v=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)];f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    me=bpy.data.meshes.new('b');me.from_pydata(v,[],f);me.update();o=bpy.data.objects.new('b',me);sc.collection.objects.link(o);me.materials.append(m)
    if bev:b=o.modifiers.new('b','BEVEL');b.width=min(bev,(x1-x0)*.3,(y1-y0)*.3,(z1-z0)*.3);b.segments=2
    return o
LIB={}
def model(n,x,y,z=0,rot=0,h=None,w=None,sub=None,lay=False):
    """Poly Haven の家具を置く。h=高さをそろえる"""
    if n not in LIB:
        b=set(bpy.data.objects);f=f'{PH}m/{n}/{n}.gltf'
        if not os.path.exists(f):print('無い',n);LIB[n]=None
        else:
            bpy.ops.import_scene.gltf(filepath=os.path.abspath(f));new=[o for o in bpy.data.objects if o not in b and o.type=='MESH'];bpy.context.view_layer.update()
            LIB[n]=[(o.data,o.matrix_world.copy(),o.name) for o in new]
            for o in [o for o in bpy.data.objects if o not in b]:bpy.data.objects.remove(o)
    L=LIB[n]
    if not L:return
    if sub is not None:L=[L[i%len(L)] for i in (sub if isinstance(sub,(list,tuple)) else [sub])]
    P=[mw@Vector(c) for d,mw,_ in L for c in [(min(v.co[0] for v in d.vertices),min(v.co[1] for v in d.vertices),min(v.co[2] for v in d.vertices)),(max(v.co[0] for v in d.vertices),max(v.co[1] for v in d.vertices),max(v.co[2] for v in d.vertices))]] if (n,str(sub)) not in BB else BB[n,str(sub)]
    BB[n,str(sub)]=P;lo=Vector([min(p[i] for p in P) for i in range(3)]);hi=Vector([max(p[i] for p in P) for i in range(3)]);s=1
    if h:s=h/max(1e-3,hi.z-lo.z)
    if w:s=w/max(1e-3,hi.x-lo.x)
    T=Matrix.Translation((x,y,z))@Matrix.Rotation(rot,4,'Z')@Matrix.Scale(s,4)@Matrix.Translation(-Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z)))
    for d,mw,_ in L:o=bpy.data.objects.new(n,d);o.matrix_world=T@mw;sc.collection.objects.link(o)
BB={}
def area(x,y,z,sx,sy,p,c,rx=0):
    d=bpy.data.lights.new('l','AREA');d.shape='RECTANGLE';d.size=sx;d.size_y=sy;d.energy=p;d.color=c;o=bpy.data.objects.new('l',d);o.location=(x,y,z);o.rotation_euler=(rx,0,0);sc.collection.objects.link(o)
def point(x,y,z,p,c,r=.06):
    d=bpy.data.lights.new('l','POINT');d.energy=p;d.color=c;d.shadow_soft_size=r;o=bpy.data.objects.new('l',d);o.location=(x,y,z);sc.collection.objects.link(o)
WARM=(1,.64,.34);NEU=(1,.84,.66);COOL=(.86,.95,1)
def shell(W,H,D,wall,floor,ceil=None):
    box(0,W,D,D+.1,0,H,wall,0);box(-.1,0,0,D,0,H,wall,0);box(W,W+.1,0,D,0,H,wall,0);box(-.1,W+.1,0,D+.1,-.1,0,floor,0);box(-.1,W+.1,0,D+.1,H,H+.1,ceil or col((.75,.74,.71),.9),0)
def tubes(W,H,ys,c=COOL,p=45,xs=None):
    for y in ys:
        for x in xs or(W*.27,W*.73):box(x-.6,x+.6,y-.07,y+.07,H-.05,H-.02,col((1,1,1),.5,7),0);area(x,y,H-.07,1.2,.14,p,c)
R=random.Random(4)
GOODS=['long_life_food','russian_food_cans_01','multi_cleaner_bottle','all_purpose_cleaner','bleach_bottle','cardboard_box_01','plastic_bottle_gallon']
PAL=[(.5,.06,.05),(.06,.13,.33),(.6,.43,.1),(.08,.25,.13),(.72,.7,.66),(.55,.22,.07),(.2,.1,.24),(.4,.52,.58),(.09,.07,.055),(.6,.36,.38)]
def products(x0,x1,y,z,hmax,r,d=.18):
    x=x0
    while x<x1-.05:
        w=r.uniform(.055,.13);h=r.uniform(.5,.95)*hmax;n=r.randint(2,5);c=PAL[r.randrange(len(PAL))];c2=PAL[r.randrange(len(PAL))];cyl=r.random()<.4
        for k in range(n):
            if x+w>x1:break
            if cyl:
                bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=w*.46,depth=h,location=(x+w/2,y+d/2,z+h/2));o=bpy.context.object;o.data.materials.append(col(c,.25));bpy.ops.object.shade_smooth();box(x+.004,x+w-.004,y+d/2-w*.47,y+d/2-w*.3,z+h*.3,z+h*.62,col(c2,.4),0)
            else:box(x+.003,x+w-.003,y,y+d,z,z+h,col(c,.45));box(x+.012,x+w-.012,y-.002,y,z+h*.45,z+h*.8,col(c2,.5),0)
            x+=w
        x+=.01
def gondola(x0,x1,y,h,r,lv=4):
    m=col((.78,.78,.77),.4)
    box(x0,x1,y+.24,y+.28,0,h,m);[box(x0,x1,y-.02,y+.5,.1+i*(h-.15)/lv,.125+i*(h-.15)/lv,m) for i in range(lv)]
    for i in range(lv):products(x0+.03,x1-.03,y,.13+i*(h-.15)/lv,(h-.15)/lv*.82,r);box(x0,x1,y-.03,y-.02,.085+i*(h-.15)/lv,.125+i*(h-.15)/lv,col((.9,.9,.3) if r.random()<.4 else (.85,.2,.15),.5),0)
def person(x,y,rot=0,c=(.1,.12,.16),h=1.68,leg=(.05,.05,.06),doll=False):
    """店の中の人影（形は簡単。窓の奥で小さく写る）"""
    import numpy as np,json,gzip,struct
    if 'P' not in LIB:
        b=gzip.decompress(open('out/people.bin','rb').read());n=struct.unpack('<I',b[:4])[0];J=json.loads(b[4:4+n]);B=b[4+n:];S=J['sets']['f' if R.random()<.0 else 'm'];d=S['l0'];nb=J['bones'];A=np.frombuffer(B,'<f2',5*32*nb*3*4,S['anim']).reshape(5*32,nb,3,4).astype(float)[2*32+3]
        p=np.frombuffer(B,'<i2',d['n']*4,d['pos']).reshape(-1,4)[:,:3]/1e4;bi=np.frombuffer(B,'u1',d['n']*4,d['bi']).reshape(-1,4);bw=np.frombuffer(B,'u1',d['n']*4,d['bw']).reshape(-1,4)/255.;pt=np.frombuffer(B,'u1',d['n']*4,d['part']).reshape(-1,4)[:,0];ix=np.frombuffer(B,'<u2',d['t']*3,d['ix']).reshape(-1,3)
        q=np.einsum('vk,vkij,vj->vi',bw,A[bi],np.concatenate([p,np.ones((len(p),1))],1));LIB['P']=(q,pt,ix)
    q,pt,ix=LIB['P'];me=bpy.data.meshes.new('p');me.from_pydata([(a[0],-a[2],a[1]) for a in q],[],ix.tolist());me.update()
    for c_ in((.8,.79,.77) if doll else(.62,.4,.28),(.8,.79,.77) if doll else(.7,.7,.7),(.8,.79,.77) if doll else(.02,.016,.013),c,leg,(.03,.03,.03),c):me.materials.append(col(tuple(c_),.8))
    for f in me.polygons:f.material_index=int(pt[f.vertices[0]]);f.use_smooth=True
    o=bpy.data.objects.new('p',me);o.location=(x,y,0);o.rotation_euler=(0,0,rot);o.scale=(h/1.72,)*3;sc.collection.objects.link(o)
def papers(W,D,H,r,n=5):
    for i in range(n):
        x=r.uniform(.3,W-.5);z=r.uniform(1.2,H-.7);w=r.uniform(.2,.4);box(x,x+w,D-.01,D,z,z+w*1.4,col(PAL[r.randrange(len(PAL))] if r.random()<.5 else (.85,.84,.8),.7),0)
# ---- 部屋
def office(s,W,H,D):
    r=random.Random(s);shell(W,H,D,col([(.72,.72,.7),(.66,.67,.68),(.7,.68,.64)][s%3],.9),tex('polar_fleece',.8,(.42,.45,.5) if s%2 else (.5,.45,.4)));tubes(W,H,[D*(i+.5)/3 for i in range(3)],COOL if s%2 else NEU,26+D*3)
    for j in range(2):
        y=1.3+j*2.3
        for i in range(2):
            x=.95+i*1.75;box(x-.8,x+.8,y-.35,y+.35,.70,.73,col((.8,.79,.76),.4));[box(x+a-.02,x+a+.02,y-.3,y+.3,0,.7,col((.3,.3,.31),.4,metal=.7)) for a in(-.76,.76)]
            for k in(-.38,.3):
                box(x+k-.27,x+k+.27,y+.05,y+.07,.86,1.2,col((.03,.03,.035),.3));box(x+k-.25,x+k+.25,y+.046,y+.05,.88,1.18,col((.45,.62,.85) if r.random()<.6 else (.8,.82,.84),.5,.9),0);box(x+k-.02,x+k+.02,y+.07,y+.1,.73,.9,col((.05,.05,.05)))
            box(x-.25,x+.25,y-.95,y-.5,.42,.5,col((.05,.055,.065),.9),.03);box(x-.22,x+.22,y-.98,y-.92,.55,1.05,col((.05,.055,.065),.9),.03);box(x-.03,x+.03,y-.75,y-.69,.05,.42,col((.2,.2,.2),.3,metal=.8))
            if r.random()<.45:person(x,y-.68,math.pi,PAL[8] if r.random()<.5 else (.5,.52,.56),1.38)
            products(x-.75,x-.5,y-.25,.73,.26,r,.24)
    model('steel_frame_shelves_01',W-.55,D-.4,0,0,1.9);model('wooden_bookshelf_worn',.7,D-.3,0,0,1.9);model('potted_plant_04',W-.45,.6,0,0,1.15) if s%3 else None;papers(W,D,H,r)
def conv(s,W,H,D):
    r=random.Random(s);shell(W,H,D,col((.85,.86,.86),.5),tex('terrazzo_tiles',1.2,(1.3,1.3,1.3)));tubes(W,H,[.7,2.2,3.7,5.2],COOL,50)
    for x0,x1,y,h in((.1,1.65,1.25,1.3),(2.0,3.5,1.25,1.3),(.1,1.65,2.9,1.5),(2.0,3.5,2.9,1.5)):gondola(x0,x1,y,h,r)
    for i in range(4):
        x=.05+i*.9;box(x,x+.86,D-.7,D,0,2.1,col((.75,.77,.78),.3));box(x+.04,x+.82,D-.72,D-.7,.15,2.0,col((.8,.92,1),.3,1.2),0)
        for z in(.2,.65,1.1,1.55):products(x+.06,x+.8,D-.78,z,.3,r,.1)
    box(0,W,.35,.75,0,.3,col((.8,.8,.8)));products(.05,1.7,.35,.3,.3,r,.3);products(1.9,3.5,.35,.3,.3,r,.3);person(1.82,2.3,2.6,(.1,.3,.25));(person(2.9,.95,.5,(.3,.25,.2)) if s%2 else None)
    box(0,W,D-.05,D,2.2,2.75,col((.1,.45,.3) if s%2 else (.1,.25,.6),.5,.6),0)
def cafe(s,W,H,D):
    r=random.Random(s);shell(W,H,D,col((.66,.58,.47),.9) if s%2 else tex('dark_paneled_wood',1.6,(1.2,1.1,1)),tex('wood_floor',1.6),col((.13,.11,.1),.9))
    for x,y in((.85,1.1),(2.6,1.3),(.95,3.0),(2.75,3.3)):
        model('round_wooden_table_01' if (x<2)==(s%2==0) else 'wooden_table_02',x,y,0,r.random(),.72);[model('dining_chair_02',x+a,y+r.uniform(-.1,.1),0,b,.85) for a,b in((-.72,math.pi/2),(.72,-math.pi/2))]
        point(x,y,1.95,34,WARM,.05);o=box(x-.006,x+.006,y-.006,y+.006,2.1,H,col((.02,.02,.02)),0);bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,radius=.085,location=(x,y,2.02));bpy.context.object.data.materials.append(col((1,.72,.4),.5,9))
        if r.random()<.6:person(x-.62,y,math.pi/2,PAL[r.randrange(10)],1.36)
        model('tea_set_01',x,y,.72,r.random()*3,.12)
    box(.2,W-.2,D-1.5,D-.9,0,1.05,tex('dark_paneled_wood',1.2));box(.15,W-.15,D-1.55,D-.85,1.05,1.1,tex('wood_floor',1.2));model('CashRegister_01',.7,D-1.2,1.1,math.pi,.4);person(2.1,D-.6,0,(.05,.05,.05));box(.5,1.9,D-.03,D-.01,1.45,2.35,col((.03,.035,.03),.9));[box(.6,.6+r.uniform(.5,1.1),D-.035,D-.03,1.55+i*.13,1.58+i*.13,col((.75,.73,.68)),0) for i in range(6)]
    for z in(1.5,1.95):box(2.1,W-.2,D-.25,D,z,z+.03,tex('wood_floor',1));products(2.15,W-.25,D-.2,z+.03,.3,r,.12)
    model('pachira_aquatica_01',W-.45,.55,0,0,1.5);area(W/2,D-1,H-.1,2,.3,40,WARM)
def izakaya(s,W,H,D):
    r=random.Random(s);w=tex('dark_paneled_wood',1.4,(1.3,1.05,.85));shell(W,H,D,tex('japanese_wooden_wall',2,(1,.85,.7)) if s%2 else tex('beige_wall_001',2,(.9,.72,.5)),tex('wood_floor',1.6,(.6,.5,.42)),w)
    box(.25,W-.25,2.2,2.75,0,.98,w);box(.2,W-.2,2.1,2.85,.98,1.04,tex('wood_floor',1.1,(1.1,.9,.7)))
    for i in range(4):model('wooden_stool_01',.6+i*.82,1.75,0,0,.66)
    for i in range(4):
        if r.random()<.75:person(.6+i*.82,1.75,math.pi,PAL[8] if i%2 else (.12,.13,.17),1.48)
    person(1.3,3.4,0,(.06,.07,.12));person(2.6,3.5,0,(.6,.58,.55)) if s%2 else None
    for z in(1.35,1.75,2.15):box(.3,W-.3,D-.35,D,z,z+.035,w);products(.35,W-.35,D-.28,z+.035,.28,r,.12)
    for i in range(9):box(.3+i*.35,.5+i*.35,2.88,2.89,H-.75,H-.25,col((.85,.78,.6),.8),0);[box(.36+i*.35,.44+i*.35,2.875,2.88,H-.7+k*.12,H-.63+k*.12,col((.05,.04,.03)),0) for k in range(4)]
    for i in range(3):point(.7+i*1.1,2.3,2.0,26,WARM);bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,radius=.13,location=(.7+i*1.1,2.3,2.12));bpy.context.object.data.materials.append(col((1,.5,.2),.6,5))
    model('wine_bottles_01',.9,2.5,1.04,0,.3);area(W/2,D-.9,H-.15,2.5,.3,45,WARM)
def ramen(s,W,H,D):
    izakaya(s,W,H,D);box(0,W,D-.03,D-.02,2.3,H-.15,col((.55,.04,.02),.6),0);tubes(W,H,[1.2],NEU,55)
def boutique(s,W,H,D):
    r=random.Random(s);shell(W,H,D,col((.78,.76,.72),.9),tex('wood_floor',1.8,(1.2,1.15,1.05)) if s%2 else tex('large_grey_tiles',2.4,(1.2,1.2,1.2)),col((.8,.79,.77),.9))
    def rack(x0,x1,y,z=1.55):
        box(x0,x1,y-.012,y+.012,z,z+.024,col((.05,.05,.05),.3,metal=.8));[box(a-.012,a+.012,y-.012,y+.012,0,z,col((.05,.05,.05),.3,metal=.8)) for a in(x0,x1)];x=x0+.06
        while x<x1-.05:c=[(.05,.06,.09),(.5,.45,.38),(.7,.68,.63),(.25,.06,.06),(.2,.24,.2),(.35,.4,.5),(.08,.08,.08)][r.randrange(7)];l=r.uniform(.6,1.05);box(x,x+.035,y-.22,y+.22,z-.06-l,z-.06,tex('cotton_jersey',.5,c,gain=1.6) if r.random()<.6 else col(c,.9),.012);x+=.055
    rack(.25,1.5,D-.5);rack(2.0,3.35,D-.5);rack(.3,1.3,2.5,1.35);box(1.8,3.2,2.1,2.9,0,.8,tex('wood_floor',1.2));[box(1.9+i*.33,2.17+i*.33,2.25+j*.3,2.5+j*.3,.8,.8+r.uniform(.05,.16),tex('knitted_fleece',.4,PAL[r.randrange(10)] if r.random()<.3 else (.5,.47,.42)),.02) for i in range(4) for j in range(2)]
    for x,c in((.65,(.35,.3,.22)),(1.35,(.05,.06,.08)),(2.85,(.42,.06,.06))):person(x,.75,r.uniform(-.3,.3),c,1.75,(.06,.07,.1),True);box(x-.3,x+.3,.45,1.05,0,.12,col((.85,.84,.82)))
    for x in(.6,1.5,2.4,3.1):
        for y in(.7,2.4,D-1.2):point(x,y,H-.12,15,NEU,.05);box(x-.06,x+.06,y-.06,y+.06,H-.02,H-.01,col((1,.9,.75),.5,8),0)
    person(1.75,3.5,.4,(.06,.06,.07)) if s%2 else model('potted_plant_02',1.75,3.6,0,0,1.2)
def drug(s,W,H,D):
    r=random.Random(s);shell(W,H,D,col((.86,.86,.82),.5),col((.72,.72,.7),.25));tubes(W,H,[.6,1.9,3.2,4.5],COOL,55)
    for i in range(3):
        for j in range(3):gondola(.08+i*1.18,1.16+i*1.18,.6+j*1.75,1.2+.25*j,r,4+j//2)
    for i in range(6):box(.1+i*.58,.6+i*.58,1.5,1.51,H-.75,H-.35,col(PAL[(i*3+s)%10],.6,.5),0)
    gondola(.1,W-.1,D-.35,2.2,r,6);person(1.18,2.0,.3,(.85,.85,.86));person(2.38,1.9,2.5,(.25,.27,.33))
def lobby(s,W,H,D):
    shell(W,H,D,tex('granite_tile_03',1.8,(1.1,1.05,1)) if s%2 else tex('dark_paneled_wood',1.8,(1.5,1.3,1.1)),tex('granite_tile_03',1.6,(.9,.88,.85)));box(1.0,2.6,D-1.3,D-.7,0,1.1,tex('dark_paneled_wood',1.4,(1.3,1.1,1)));box(.95,2.65,D-1.35,D-.65,1.1,1.14,col((.1,.1,.1),.2));person(1.8,D-.45,0,(.04,.05,.09))
    model('modern_arm_chair_01',.7,1.8,0,.5,.8);model('modern_arm_chair_01',.7,3.0,0,2.2,.8);model('modern_coffee_table_01',1.1,2.4,0,0,.38);model('potted_plant_01',W-.5,1.0,0,0,1.5);model('potted_plant_02',W-.5,D-1.0,0,0,1.6)
    for x in(.6,1.8,3.0):
        for y in(.7,2.3,3.9):area(x,y,H-.03,.18,.18,26,NEU);box(x-.09,x+.09,y-.09,y+.09,H-.012,H-.005,col((1,.92,.8),.5,10),0)
    area(W/2,D-.15,H-.1,3.2,.1,40,WARM)
def living(s,W,H,D):
    r=random.Random(s);shell(W,H,D,col([(.74,.71,.65),(.7,.68,.64),(.66,.6,.52),(.72,.73,.72)][s%4],.9),tex('wood_floor',1.8,(1.3,1.2,1.1)))
    model(['sofa_03','modern_arm_chair_01','mid_century_lounge_chair'][s%3],1.1,D-.9,0,0,.8);model('modern_coffee_table_01',1.3,1.5,0,0,.38);model(['modern_wooden_cabinet','wooden_bookshelf_worn','drawer_cabinet'][s%3],2.9,D-.35,0,0,[.8,1.9,1.1][s%3]);model('hanging_picture_frame_01',1.3,D-.03,1.5,0,.55);model('potted_plant_01',.4,D-.5,0,0,1.2);model('Television_01' if s%4==0 else 'standing_picture_frame_01',2.9,D-.35,[.8,1.9,1.1][s%3],0,.35);model('throw_pillows_01',1.0,1.2,0,0,.3)
    c=(WARM,NEU,WARM,COOL)[s%4];box(1.5,2.1,D/2-.3,D/2+.3,H-.1,H-.03,col((1,.88,.7) if c!=COOL else (.95,.98,1),.5,6),.03);area(1.8,D/2,H-.12,.6,.6,95,c);(person(2.4,2.6,1,(.4,.38,.36),1.66) if s%3==1 else None)
def classroom(s,W,H,D):
    r=random.Random(s);shell(W,H,D,col((.75,.73,.66),.9),tex('wood_floor',1.6,(1.1,1,.85)));tubes(W,H,[1,3,5],COOL,50);box(.2,W-.2,D-.03,D-.01,.95,2.2,col((.04,.12,.09),.8));[model('SchoolDesk_01',.6+i*1.15,1+j*1.3,0,0,.75) for i in range(3) for j in range(3)];[model('SchoolChair_01',.6+i*1.15,.55+j*1.3,0,0,.85) for i in range(3) for j in range(3)];papers(W,D,H,r,3)
def hotel(s,W,H,D):
    shell(W,H,D,tex('beige_wall_001',2.4,(1,.88,.72)),tex('polar_fleece',.8,(.35,.27,.22)));box(.5,2.5,1.5,3.4,.0,.5,col((.25,.18,.13),.7),.02);box(.5,2.5,1.5,3.4,.5,.68,col((.82,.8,.76),.9),.05);box(.5,2.5,1.45,2.1,.68,.73,col((.3,.12,.1),.9),.02);[box(.7+i*.9,1.4+i*.9,2.95,3.3,.68,.85,col((.85,.84,.8),.9),.06) for i in(0,1)];box(.4,2.6,D-.1,D,.3,1.4,tex('dark_paneled_wood',1.3));point(.25,3.3,1.2,30,WARM);point(2.85,3.3,1.2,30,WARM);model('side_table_01',2.95,3.2,0,0,.6);model('hanging_picture_frame_02',1.5,D-.03,1.6,0,.5);model('mid_century_lounge_chair',2.9,1.2,0,2.4,.8)
ROOMS=[('office',1),('office',2),('office',3),('office',4),('living',0),('living',1),('living',2),('living',3),('conv',1),('conv',2),('drug',1),('cafe',1),('cafe',2),('izakaya',1),('izakaya',2),('ramen',1),('boutique',1),('boutique',2),('lobby',1),('lobby',2),('hotel',1),('classroom',1),('living',5),('office',6)]
DIM={'office':(3.6,2.8,6),'living':(3.6,2.6,4),'hotel':(3.6,2.6,4),'classroom':(3.6,3,6.2)}
if __name__=='__main__':
    for i in(map(int,WHICH) if WHICH else range(len(ROOMS))):
        n,s=ROOMS[i];W,H,D=DIM.get(n,(3.6,3.,6));reset();globals()[n](s,W,H,D)
        cam=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',cam);o.location=(W/2,-D,H/2);o.rotation_euler=(math.pi/2,0,0);sc.collection.objects.link(o);sc.camera=o
        # 窓の面（幅W×高さH）がちょうど画面いっぱい
        sc.render.resolution_x=int(os.environ.get('S',512));sc.render.resolution_y=sc.render.resolution_x;sc.render.pixel_aspect_x=W/H if W>H else 1;cam.sensor_fit='HORIZONTAL';cam.sensor_width=36;cam.lens=36*D/W;cam.clip_start=D*.995
        wd=bpy.data.worlds.new('w');sc.world=wd;wd.use_nodes=True;next(n for n in wd.node_tree.nodes if n.type=='BACKGROUND').inputs[1].default_value=.02
        sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.render.threads_mode='FIXED';sc.render.threads=int(os.environ.get('TH',1));sc.cycles.samples=int(os.environ.get('SP',64));sc.cycles.use_denoising=True;sc.cycles.max_bounces=5;sc.cycles.sample_clamp_indirect=4
        sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.render.image_settings.file_format='PNG';sc.render.filepath=os.path.abspath(f'{OUT}/r{i:02d}.png');sc.view_settings.exposure={'conv':-1.25,'drug':-1.4,'cafe':2.1,'izakaya':2.3,'ramen':.9,'living':1.7,'hotel':1.0,'boutique':-.7,'classroom':-.6,'lobby':.6,'office':-.1}[n];bpy.ops.render.render(write_still=True);print('OK',i,n,flush=True)
