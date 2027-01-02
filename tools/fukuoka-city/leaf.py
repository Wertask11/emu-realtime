# 本物の木の枝先を切り出して、葉の束の絵（色・すき間・向き）を作る
import bpy,sys,os,random,math,numpy as np
from mathutils import Vector
OUT='leaf';os.makedirs(OUT,exist_ok=True);n,R0,ks=sys.argv[1],float(sys.argv[2]),[int(k) for k in sys.argv[3].split(',')]
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.abspath(f'ph/m/{n}/{n}.gltf'));bpy.context.view_layer.update()
for o in bpy.data.objects:
    if o.type=='MESH':
        p=np.empty(len(o.data.vertices)*3,'f4');o.data.vertices.foreach_get('co',p);p=p.reshape(-1,3);M=np.array(o.matrix_world);w=p@M[:3,:3].T+M[:3,3];print(o.name,len(p),w.min(0).round(2),w.max(0).round(2),[(m.name) for m in o.data.materials],flush=True)
if ks==[-1]:sys.exit()
obs=[o for o in bpy.data.objects if o.type=='MESH'];obs=[max(obs,key=lambda o:len(o.data.vertices))]
o=obs[0]
for q in bpy.data.objects:
    if q.type=='MESH' and q!=o:q.hide_render=True
p=np.empty(len(o.data.vertices)*3,'f4');o.data.vertices.foreach_get('co',p);M=np.array(o.matrix_world);w=p.reshape(-1,3)@M[:3,:3].T+M[:3,3]
lm=[i for i,m in enumerate(o.data.materials) if 'lea' in m.name.lower() or 'twig' in m.name.lower()] or list(range(len(o.data.materials)))
mi=np.empty(len(o.data.polygons),'i4');o.data.polygons.foreach_get('material_index',mi);ls=np.empty(len(o.data.polygons),'i4');o.data.polygons.foreach_get('loop_start',ls);vi=np.empty(len(o.data.loops),'i4');o.data.loops.foreach_get('vertex_index',vi)
L=w[vi[ls[np.isin(mi,lm)]]];c=L.mean(0);rng=np.random.default_rng(3)
sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=False;sc.render.film_transparent=True;sc.render.threads_mode='FIXED';sc.render.threads=2;sc.render.resolution_x=sc.render.resolution_y=512;sc.view_settings.view_transform='Raw';sc.cycles.transparent_max_bounces=24
for m in o.data.materials:
    t=m.node_tree;b=next((x for x in t.nodes if x.type=='BSDF_PRINCIPLED'),None)
    if not b:continue
    e=t.nodes.new('ShaderNodeEmission');i=b.inputs['Base Color'];(t.links.new(i.links[0].from_socket,e.inputs[0]) if i.links else None);a=b.inputs['Alpha'];ou=next(x for x in t.nodes if x.type=='OUTPUT_MATERIAL')
    g=t.nodes.new('ShaderNodeNewGeometry');vt=t.nodes.new('ShaderNodeVectorTransform');vt.vector_type='NORMAL';vt.convert_from='WORLD';vt.convert_to='CAMERA';t.links.new(g.outputs['Normal'],vt.inputs[0]);ma=t.nodes.new('ShaderNodeVectorMath');ma.operation='MULTIPLY_ADD';ma.inputs[1].default_value=(.5,.5,-.5);ma.inputs[2].default_value=(.5,.5,.5);t.links.new(vt.outputs[0],ma.inputs[0])
    sw=t.nodes.new('ShaderNodeMix');sw.data_type='RGBA';sw.name='SW';(t.links.new(i.links[0].from_socket,sw.inputs[6]) if i.links else None);t.links.new(ma.outputs[0],sw.inputs[7]);sw.inputs[0].default_value=0;t.links.new(sw.outputs[2],e.inputs[0])
    tr=t.nodes.new('ShaderNodeBsdfTransparent');mx=t.nodes.new('ShaderNodeMixShader');(t.links.new(a.links[0].from_socket,mx.inputs[0]) if a.links else setattr(mx.inputs[0],'default_value',1));t.links.new(tr.outputs[0],mx.inputs[1]);t.links.new(e.outputs[0],mx.inputs[2]);t.links.new(mx.outputs[0],ou.inputs[0])
cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co;cam.type='ORTHO';cam.ortho_scale=R0*2
d=np.linalg.norm((L-c)/L.std(0),axis=1);E=L[d>np.percentile(d,80)]
for k in ks:
    rng=np.random.default_rng(k);q=E[rng.integers(len(E))];dr=(q-c)/np.linalg.norm(q-c);t=Vector(q-dr*R0*.55);v=Vector(np.cross(dr,[0,0,1])).normalized();v=(v*1+Vector((0,0,.25))).normalized();co.location=t+v*3;co.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler();cam.clip_start=3-R0*.55;cam.clip_end=3+R0*.55
    for s,f in((0,'d'),(1,'n')):
        for m in o.data.materials:
            x=m.node_tree.nodes.get('SW')
            if x:x.inputs[0].default_value=s
        sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.filepath=os.path.abspath(f'{OUT}/{n}_{k}_{f}.png');bpy.ops.render.render(write_still=True)
print('OK',n)
