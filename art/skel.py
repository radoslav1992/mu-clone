"""Fits the realistic skeleton of the Blender Studio base meshes (CC0) to the joints of one of the bodies, thins it out, and closes its hands."""
import sys, os, json, struct
import bpy, numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
src, figs, who, dst = sys.argv[1:5]
b = open(figs, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; F = json.loads(b[4:4 + n])['bodies'][who]; J = [np.array(x[1:]) for x in F['bones']]
bpy.ops.wm.open_mainfile(filepath=src)
col = bpy.data.collections['Skeleton - Realistic']; objs = {o.name.replace('GEO-skeletion.', ''): o for o in col.objects if o.type == 'MESH'}
sc = bpy.context.scene
if col.name not in [c.name for c in sc.collection.children_recursive]: sc.collection.children.link(col)
X0 = -7.4105; game = lambda p: np.stack([p[:, 0] - X0, p[:, 2], -p[:, 1]], 1)
def goal(k):
    """Triangles for each piece: what is seen gets them."""
    if k == 'skull': return 2900
    if k == 'ripcage': return 2700
    if k == 'hip': return 640
    if k == 'sacral': return 260
    if k.startswith('spine_cervical'): return 60
    if k.startswith('spine'): return 0 if k.endswith('.5') else 92
    if 'scapula' in k: return 170
    if 'humerus' in k or 'femur' in k: return 130
    if 'tibula' in k: return 110
    if 'radius' in k or 'ulna' in k: return 72
    if 'fibula' in k: return 44
    if 'clavicle' in k: return 40
    if 'patella' in k: return 26
    if 'hand_center' in k: return 90
    if 'foot' in k: return 70
    if 'metacarpal' in k: return 26
    if 'metatarsal' in k: return 28
    if 'proximal' in k: return 20
    if 'middle' in k: return 16
    if 'distal' in k: return 14
    return 24
def piece(k, o):
    for m in o.modifiers:
        if m.type == 'SUBSURF': m.show_viewport = k not in ('skull',); m.levels = 1
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg); hi = e.to_mesh(); M = np.array(o.matrix_world); HV = np.array([v.co[:] for v in hi.vertices]); HN = np.array([v.normal[:] for v in hi.vertices]); HV = HV @ M[:3, :3].T + M[:3, 3]; HN = HN @ np.linalg.inv(M[:3, :3]); HN /= np.linalg.norm(HN, axis=1)[:, None] + 1e-9
    kd = KDTree(len(HV)); [kd.insert(Vector(p), i) for i, p in enumerate(HV)]; kd.balance(); nt = sum(len(p.vertices) - 2 for p in hi.polygons); e.to_mesh_clear()
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, goal(k) / nt); d.use_collapse_triangulate = True
    dg.update(); e = o.evaluated_get(dg); lo = e.to_mesh(); V = np.array([v.co[:] for v in lo.vertices]) @ M[:3, :3].T + M[:3, 3]; T = np.array([p.vertices[:] for p in lo.polygons if len(p.vertices) == 3]); N = np.array([np.mean([HN[i] for _, i, _ in kd.find_n(Vector(p), 4)], 0) for p in V]); e.to_mesh_clear()
    if np.linalg.det(M[:3, :3]) < 0: T = T[:, ::-1]
    N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9; G = game(V); GN = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
    # Faces must look the way the normals do.
    fn = np.cross(G[T[:, 1]] - G[T[:, 0]], G[T[:, 2]] - G[T[:, 0]]); s = np.sign((fn * GN[T].sum(1)).sum(1)); 
    if (s < 0).mean() > .5: T = T[:, ::-1]
    return G, GN, T
P = {k: piece(k, o) for k, o in objs.items() if goal(k)}
c = lambda k, lo=0, hi=1, ax=1: (lambda v: v[(v[:, ax] >= np.quantile(v[:, ax], lo)) & (v[:, ax] <= np.quantile(v[:, ax], hi))].mean(0))(P[k][0])
# Close the hands round whatever is held.
def turn(p, n, o, a):
    k, s = np.cos(a), np.sin(a); R = np.array([[k, -s, 0], [s, k, 0], [0, 0, 1]]); return (p - o) @ R.T + o, n @ R.T
for side, sg in (('L', 1), ('R', -1)):
    for f in ('index', 'middle', 'ring', 'little'):
        chain = [f'{x}.{f}.{side}' for x in ('proximal', 'middle', 'distal')]
        for i, a in enumerate((62, 88, 52)):
            v = P[chain[i]][0]; o = v[v[:, 1] >= np.quantile(v[:, 1], .85)].mean(0)
            for k in chain[i:]: q, m, t = P[k]; q, m = turn(q, m, o, -sg * np.radians(a)); P[k] = (q, m, t)
    for i, k in enumerate(('proximal', 'distal')):
        v = P[f'{k}.thumb.{side}'][0]; o = v[v[:, 1] >= np.quantile(v[:, 1], .85)].mean(0)
        for kk in ('proximal', 'distal')[i:]: q, m, t = P[f'{kk}.thumb.{side}']; q, m = turn(q, m, o, -sg * np.radians((38, 40)[i])); P[f'{kk}.thumb.{side}'] = (q, m, t)
# Joints of the skeleton itself.
S = {}
for side, sg in (('L', 1), ('R', -1)):
    h = P[f'arm_humerus.{side}'][0]; top = h[(h[:, 1] > np.quantile(h[:, 1], .8)) & (h[:, 0] * sg < np.quantile(h[:, 0] * sg, .5))]; S['sh' + side] = top.mean(0); S['el' + side] = c(f'arm_humerus.{side}', 0, .12); S['wr' + side] = c(f'hand_center.{side}', .6, 1)
    f = P[f'leg_femur.{side}'][0]; top = f[(f[:, 1] > np.quantile(f[:, 1], .8)) & (f[:, 0] * sg < np.quantile(f[:, 0] * sg, .3))]; S['hi' + side] = top.mean(0); S['kn' + side] = c(f'leg_femur.{side}', 0, .15); S['an' + side] = c(f'foot_talus.{side}', .3, 1); S['gr' + side] = np.mean([P[f'{x}.{f}.{side}'][0].mean(0) for f in ('middle', 'ring') for x in ('metacarpal', 'proximal', 'middle', 'distal')], 0)
print({k: v.round(3).tolist() for k, v in S.items() if k.endswith('L')})
sk = P['skull'][0]; print('skull', sk.min(0).round(3), sk.max(0).round(3))
def basis(a, e, w=1, front=(0, 0, 1)):
    y = e - a; L = np.linalg.norm(y); y = y / L; z = np.array(front, float); z -= y * (z @ y); z /= np.linalg.norm(z); x = np.cross(y, z); M = np.eye(4); M[:3, 0] = x * w; M[:3, 1] = y * L; M[:3, 2] = z * w; M[:3, 3] = a; return M
K = F['top'] / 1.775
def limb(a0, e0, a1, e1, w=K): return basis(a1, e1, w) @ np.linalg.inv(basis(a0, e0))
def about(o, p, s=K): M = np.eye(4) * s; M[3, 3] = 1; M[:3, 3] = p - o * s; return M
hy, HY = (S['hiL'][1] + S['hiR'][1]) / 2, J[7][1]; sy, SY = (S['shL'][1] + S['shR'][1]) / 2, J[3][1]; ny, NY = c('spine_cervical_c1')[1], F['chin'][1] + .012
wr = np.array(F['wrist']); an = np.array(F['ankle']); mr = lambda p: np.array([-p[0], p[1], p[2]])
ey, ez = F['eye'][1], F['eye'][2]; skull = about(np.array([0, 1.6745, .118]), np.array([0, ey, ez - .012]), (F['top'] - ey + .004) / (sk[:, 1].max() - 1.6745))
def spine(p):
    """Neck, chest and hips stay where the body has them."""
    y = p[:, 1]; ys = [0, hy, sy, ny, 3]; Y = [HY - hy * K, HY, SY - .012, NY, NY + (3 - ny) * K]; q = p * K; q[:, 1] = np.interp(y, ys, Y); q[:, 2] -= .012 * K; 
    # Shoulders come out to meet the arms.
    a = np.clip((abs(p[:, 0]) - .05) / (abs(S['shL'][0]) - .05), 0, 1.2) * np.clip((y - (sy - .12)) / .08, 0, 1); q[:, 0] += np.sign(p[:, 0]) * a * (J[3][0] - abs(S['shL'][0]) * K); q[:, 2] += a * (J[3][2] - S['shL'][2] * K + .012 * K); return q
pos, nor, idx, bone, wt = [], [], [], [], []; base = 0
for k, (v, m, t) in P.items():
    side = 0 if k.endswith('.L') else 1 if k.endswith('.R') else None; s = 'LR'[side or 0]; mm = (lambda p: p) if not side else mr; w2 = np.zeros((len(v), 17))
    if side is not None and not any(z in k for z in ('scapula', 'clavicle')):
        if 'humerus' in k: M, B = limb(S['sh' + s], S['el' + s], J[3 + 2 * side], J[4 + 2 * side]), 3 + 2 * side
        elif 'radius' in k or 'ulna' in k: M, B = limb(S['el' + s], S['wr' + s], J[4 + 2 * side], mm(wr) - np.array([0, .012, 0])), 4 + 2 * side
        elif 'femur' in k: M, B = limb(S['hi' + s], S['kn' + s], J[7 + 2 * side], J[8 + 2 * side]), 7 + 2 * side
        elif any(z in k for z in ('tibula', 'fibula')): M, B = limb(S['kn' + s], S['an' + s], J[8 + 2 * side], mm(an) + np.array([0, .004, 0])), 8 + 2 * side
        elif 'patella' in k: M, B = about(S['kn' + s], J[8 + 2 * side] + np.array([0, 0, .004])), 8 + 2 * side
        elif 'foot' in k or 'metatarsal' in k or k.split('.')[1] in '12345': M, B = about(np.array([S['an' + s][0], .005, S['an' + s][2]]), np.array([mm(an)[0], .012, an[2]]), K * 1.02), 8 + 2 * side
        else: g = J[11 if side else 12]; M, B = limb(S['wr' + s], S['gr' + s], mm(wr), g, K * 1.06), 4 + 2 * side
        q = np.c_[v, np.ones(len(v))] @ M.T; q = q[:, :3]; w2[:, B] = 1; nm = m @ np.linalg.inv(M[:3, :3])
    elif k == 'skull': q = (np.c_[v, np.ones(len(v))] @ skull.T)[:, :3]; w2[:, 2] = 1; nm = m
    else:
        q = spine(v); nm = m; y = q[:, 1]; h = np.clip((y - (HY + .02)) / .1, 0, 1) if 'lumbar' in k else (np.zeros(len(v)) if k in ('hip', 'sacral', 'coccygeal') else np.ones(len(v))); hd = np.clip((v[:, 1] - 1.53) / .08, 0, 1) if 'cervical' in k else np.zeros(len(v)); w2[:, 0] = 1 - h; w2[:, 1] = h * (1 - hd); w2[:, 2] = h * hd
    nm = nm / (np.linalg.norm(nm, axis=1)[:, None] + 1e-9); pos.append(q); nor.append(nm); idx.append(t + base); od = np.argsort(-w2, 1)[:, :4]; bone.append(od); wt.append(np.take_along_axis(w2, od, 1)); base += len(v)
pos, nor, idx, bone, wt = map(np.concatenate, (pos, nor, idx, bone, wt)); print(len(pos), len(idx), pos.min(0), pos.max(0), 'joints', J[3], J[12]); np.savez(dst, pos=pos, nor=nor, idx=idx, bone=bone, w=wt)
