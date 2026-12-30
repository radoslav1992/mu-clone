"""Clay renders of meshes, for looking at."""
import bpy, numpy as np, math
def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(c, m=0, r=.6):
    x = bpy.data.materials.new('m'); x.use_nodes = True; n = x.node_tree.nodes['Principled BSDF']; n.inputs['Base Color'].default_value = (*c, 1); n.inputs['Metallic'].default_value = m; n.inputs['Roughness'].default_value = r; return x
def mesh(v, faces, at=(0, 0, 0), c=(.55, .42, .34), m=0, r=.55, turn=0, smooth=True):
    d = bpy.data.meshes.new('x'); v = np.asarray(v); d.from_pydata([(p[0], -p[2], p[1]) for p in v], [], faces); d.update()
    if smooth: d.polygons.foreach_set('use_smooth', [True] * len(d.polygons))
    o = bpy.data.objects.new('x', d); o.location = (at[0], -at[2], at[1]); o.rotation_euler[2] = turn; d.materials.append(mat(c, m, r)); bpy.context.scene.collection.objects.link(o); return o
def shoot(path, at=(0, 1, 0), d=6, az=15, el=6, fov=28, w=1200, h=900, samples=24):
    s = bpy.context.scene; cam = bpy.data.cameras.new('c'); cam.angle = math.radians(fov); o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); s.camera = o
    a, e = math.radians(az), math.radians(el); o.location = (at[0] + d * math.sin(a) * math.cos(e), -at[2] - d * math.cos(a) * math.cos(e), at[1] + d * math.sin(e)); o.rotation_euler = (math.pi / 2 - e, 0, a)
    wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (.35, .4, .5, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = .6
    for p, k, sz in (((-3, -4, 5), 420, 1.5), ((4, 2, 4), 260, 1)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = k; l.size = sz; lo = bpy.data.objects.new('l', l); lo.location = p; from mathutils import Vector; lo.rotation_euler = (Vector((at[0], -at[2], at[1])) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(lo)
    s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.device = 'CPU'; s.render.resolution_x = w; s.render.resolution_y = h; s.render.filepath = path; s.view_settings.view_transform = 'Standard'; s.render.image_settings.file_format = 'JPEG'; bpy.ops.render.render(write_still=True)
