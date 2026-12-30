"""Makes scanned CC0 models light enough for a phone: fewer triangles, one shared picture. usage: pack.py <models dir> <out.bin> <out.webp>"""
import sys, os, json, struct, math, gzip
import bpy, numpy as np
from PIL import Image
SRC, BIN, PIC = sys.argv[1:4]; ONLY = sys.argv[4].split(',') if len(sys.argv) > 4 else None
# name: triangles, how it stands ('' on the ground, 'c' centred), tile sharpness
WANT = dict(bull_head=(3000,'c'),horse_head=(1800,'c'),lion_head=(1300,'c'),moon_rock_02=(260,'c'),moon_rock_04=(260,'c'),moon_rock_06=(260,'c'),boulder_01=(500,''),namaqualand_boulder_03=(500,''),namaqualand_boulder_05=(500,''),rock_07=(400,''),stone_01=(400,''),
 dead_tree_trunk=(1400,''),dead_tree_trunk_02=(1400,''),tree_stump_01=(900,''),tree_stump_02=(900,''),dead_quiver_trunk=(1500,''),wine_barrel_01=(1100,''),wooden_crate_01=(420,''),wooden_crate_02=(420,''),wooden_bucket_01=(460,''),treasure_chest=(1500,''),stone_fire_pit=(900,''),
 wooden_lantern_01=(900,''),large_castle_door=(1600,''),large_iron_gate=(2600,''),gothic_statue=(3000,''),kite_shield=(900,'c'),antique_estoc=(900,'c'),ornate_medieval_dagger=(800,'c'),ornate_medieval_mace=(1300,'c'),ornate_war_hammer=(900,'c'),wooden_axe=(600,'c'),lambis_shell=(800,'c'),fern_02=(700,''),dry_branches_medium_01=(900,''),
 brass_candleholders=(1100,''),wooden_stool_01=(600,''),wooden_table_02=(196,''),rock_face_01=(900,''),rock_moss_set_01=(1800,''),ceramic_pot=(520,''),brass_pot_01=(520,''))
CUT = dict(bull_head=.33, horse_head=.27, lion_head=.17)
T, N = 256, 8; atlas = Image.new('RGBA', (T*N, T*N), (128,128,128,255)); tiles = 0; head = {}; blob = b''; report = []
def img(p, mode): return Image.open(p).convert(mode) if p and os.path.exists(p) else None
for name, (tri, how) in WANT.items():
    if ONLY and name not in ONLY: continue
    d = os.path.join(SRC, name); gl = json.load(open(f'{d}/{name}.gltf')); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{d}/{name}.gltf')
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']; total = sum(len(o.data.polygons) for o in obs)
    V, NO, UV, TI, F, off = [], [], [], [], [], 0; mats = {}
    for g in gl.get('materials', []):
        p = g.get('pbrMetallicRoughness', {}); tex = lambda k: (f"{d}/{gl['images'][gl['textures'][k['index']]['source']]['uri']}" if k else None)
        c = img(tex(p.get('baseColorTexture')), 'RGBA'); a = img(tex(p.get('metallicRoughnessTexture')), 'RGB')
        if c is None: c = Image.new('RGBA', (T, T), tuple(int(255*x) for x in p.get('baseColorFactor', [.5,.5,.5,1])))
        c = np.asarray(c.resize((T, T), Image.LANCZOS)).astype(float)
        if a is not None: ao = np.asarray(a.resize((T, T), Image.LANCZOS)).astype(float)[..., 0:1]/255; c[..., :3] *= 0.35 + 0.65*ao
        if g.get('alphaMode', 'OPAQUE') == 'OPAQUE': c[..., 3] = 255
        mats[g['name']] = tiles; atlas.paste(Image.fromarray(np.clip(c, 0, 255).astype('uint8'), 'RGBA'), ((tiles % N)*T, (tiles//N)*T)); tiles += 1
    out = 0
    for o in obs:
        bpy.context.view_layer.objects.active = o; o.select_set(True); m = o.data
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0002); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
        k = max(0.0005, min(1, tri * len(m.polygons)/max(1, total) / max(1, len(m.polygons)))) if total > tri else 1
        if k < 1: q = o.modifiers.new('d', 'DECIMATE'); q.ratio = k; q.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
        m = o.data; m.calc_loop_triangles(); bpy.ops.object.shade_smooth()
        try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(48))
        except Exception: pass
        m = o.data; m.calc_loop_triangles(); M = np.array(o.matrix_world); R = np.linalg.inv(M[:3, :3]).T; uv = m.uv_layers.active.data if m.uv_layers.active else None; made = {}; cn = m.corner_normals
        for t in m.loop_triangles:
            mt = m.materials[t.material_index].name.split('.')[0] if m.materials else None; tile = mats.get(m.materials[t.material_index].name if m.materials else '', mats.get(mt, next(iter(mats.values()), 0))); f = []
            for li in t.loops:
                l = m.loops[li]; u = uv[li].uv if uv else (0, 0); nn = cn[li].vector; key = (l.vertex_index, round(u[0], 4), round(u[1], 4), round(nn[0], 1), round(nn[1], 1), round(nn[2], 1), tile)
                if key not in made:
                    p = M[:3, :3] @ np.array(m.vertices[l.vertex_index].co) + M[:3, 3]; q = R @ np.array(nn); made[key] = off + len(made); V.append((p[0], p[2], -p[1])); NO.append((q[0], q[2], -q[1])); UV.append((u[0], 1 - u[1])); TI.append(tile)
                f.append(made[key])
            if len(set(f)) == 3: F.append(f)
        off += len(made)
    if name in CUT:
        V, F = np.array(V), np.array(F); y0 = V[:, 1].min() + CUT[name]*np.ptp(V[:, 1]); F = F[(V[F][:, :, 1].mean(1) > y0)]; use = np.unique(F); re = np.zeros(len(V), int); re[use] = np.arange(len(use)); F = re[F]; V, NO, UV, TI = V[use], np.array(NO)[use], np.array(UV)[use], np.array(TI)[use]
    V, NO, UV, TI, F = np.array(V), np.array(NO), np.array(UV), np.array(TI), np.array(F); lo, hi = V.min(0), V.max(0); c = (lo+hi)/2; V -= [c[0], c[1] if how == 'c' else lo[1], c[2]]; size = hi-lo; NO /= np.linalg.norm(NO, axis=1, keepdims=True) + 1e-9
    wild = float(((UV < -.01) | (UV > 1.01)).mean()); UV = np.where((UV < -.01) | (UV > 1.01), UV % 1, np.clip(UV, 0, 1)); s = np.abs(V).max()
    e = 1.2/T; at = np.stack([((TI % N) + e + UV[:, 0]*(1-2*e))/N, ((TI//N) + e + UV[:, 1]*(1-2*e))/N], 1)
    parts = [(V/s*32767).round().astype('<i2').tobytes(), (NO*127).round().astype('i1').tobytes(), (at*65535).round().astype('<u2').tobytes(), F.astype('<u2').tobytes()]
    head[name] = dict(v=len(V), f=len(F), s=float(s), size=[round(float(x), 3) for x in size], at=len(blob)); 
    for p in parts: blob += p + b'\0'*(-len(p) % 4)
    report.append(f"{name}: v{len(V)} f{len(F)} size {size.round(2).tolist()} tiles {len(mats)} wild {wild:.2f} objs {len(obs)}")
h = json.dumps(head, separators=(',', ':')).encode(); h += b' '*(-len(h) % 4); open(BIN, 'wb').write(gzip.compress(struct.pack('<I', len(h)) + h + blob, 9, mtime=0)); rows = math.ceil(tiles/N)
atlas.save(PIC, 'WEBP', quality=78, method=6, alpha_quality=60); print('\n'.join(report)); print('tiles', tiles, 'tris', sum(x['f'] for x in head.values()), 'bin', os.path.getsize(BIN)//1024, 'KB pic', os.path.getsize(PIC)//1024, 'KB')
