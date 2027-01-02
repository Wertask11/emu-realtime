# 作った人を、画面に入れる前にざっと見る
import bpy,pickle,sys,numpy as np,math,os
n,l=sys.argv[1],int(sys.argv[2]);D=pickle.load(open(f'out/p_{n}.pkl','rb'))['L'][l];bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
v=D['v'];me=bpy.data.meshes.new('p');t=D['t'];pt=D['pt']
me.from_pydata([(a[0],-a[2],a[1]) for a in v],[],t.tolist());me.update()
uv=me.uv_layers.new();li=np.empty(len(me.loops),'i4');me.loops.foreach_get('vertex_index',li);uv.data.foreach_set('uv',np.stack([D['uv'][li][:,0],1-D['uv'][li][:,1]],1).ravel().astype('f4'))
C=[(.62,.42,.31),(.8,.8,.8),(.03,.022,.018),(.20,.24,.30),(.05,.06,.09),(.5,.5,.48),(.2,.1,.08),(.03,.03,.035),(.03,.022,.018)]
for i,c in enumerate(C):
    m=bpy.data.materials.new(str(i));m.use_nodes=True;p=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=.6
    if i==8:
        im=m.node_tree.nodes.new('ShaderNodeTexImage');im.image=bpy.data.images.load(os.path.abspath('out/hair.webp'));im.image.colorspace_settings.name='Non-Color';s=m.node_tree.nodes.new('ShaderNodeSeparateColor');m.node_tree.links.new(im.outputs[0],s.inputs[0]);g=m.node_tree.nodes.new('ShaderNodeMath');g.operation='GREATER_THAN';g.inputs[1].default_value=.38;m.node_tree.links.new(s.outputs[0],g.inputs[0]);m.node_tree.links.new(g.outputs[0],p.inputs['Alpha'])
    me.materials.append(m)
me.polygons.foreach_set('material_index',pt[t[:,0]].astype('i4'));me.polygons.foreach_set('use_smooth',np.ones(len(t),bool));o=bpy.data.objects.new('p',me);sc.collection.objects.link(o)
for y,r in(((-.0),0),):pass
o2=o.copy();o2.location=(1.1,0,0);o2.rotation_euler=(0,0,math.pi);sc.collection.objects.link(o2);o3=o.copy();o3.location=(2.05,0,0);o3.rotation_euler=(0,0,-1.0);sc.collection.objects.link(o3);o4=o.copy();o4.scale=(3.2,)*3;o4.location=(3.3,0,-4.05);o4.rotation_euler=(0,0,-.5);sc.collection.objects.link(o4)
for loc,e,s in(((-3,-4,5),500,2),((5,-3,3),150,2),((2,4,4),300,2)):
    d=bpy.data.lights.new('l','AREA');d.energy=e;d.size=s;q=bpy.data.objects.new('l',d);q.location=loc;q.rotation_euler=(np.array([1.2,0,.9])-np.array(loc)).tolist() and __import__('mathutils').Vector((1.2-loc[0],-loc[1],.9-loc[2])).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(q)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;next(x for x in w.node_tree.nodes if x.type=='BACKGROUND').inputs[0].default_value=(.3,.34,.4,1)
c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=4.9;q=bpy.data.objects.new('c',c);q.location=(1.85,-9,.95);q.rotation_euler=(math.pi/2,0,0);sc.collection.objects.link(q);sc.camera=q;sc.render.engine='CYCLES';sc.cycles.samples=14;sc.cycles.use_denoising=True;sc.render.resolution_x=1470;sc.render.resolution_y=600;sc.render.filepath=os.path.abspath(f'out/pv_{n}{l}.png');sc.view_settings.view_transform='AgX';bpy.ops.render.render(write_still=True)
