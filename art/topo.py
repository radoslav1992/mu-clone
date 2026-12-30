"""Thins the body to what the game can afford, once, in a way that carries every shape of it along."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import mh, stance, view, bpy, bmesh, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
V, VT, F, U, G = mh.base(); names, b, W = mh.rig(); ix = {n: i for i, n in enumerate(names)}
ref = mh.shape(gender=.8, muscle=.8, weight=.5, height=.6, proportions=.8); posed, J, s = stance.stand(ref, tall=1.9)
body = [i for i in mh.BODY()]
wsum = lambda ns: sum(W[:, ix[n]] for n in ns)
hand = {s_: wsum([n for n in names if n.endswith('_' + s_) and any(k in n for k in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]) for s_ in 'lr'}
headw = wsum(['head', 'neck_01']); foot = wsum(['foot_l', 'foot_r', 'ball_l', 'ball_r'])
# What can be seen from outside at all: rays leave each face in all directions.
tri = BVHTree.FromPolygons([Vector(p) for p in posed], [F[i] for i in body]); rng = np.random.default_rng(1)
dirs = rng.normal(size=(40, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]
def open_(f):
    p = posed[F[f]]; c = p.mean(0); n = np.cross(p[2] - p[0], p[3 % len(p)] - p[1]); n /= np.linalg.norm(n) + 1e-12; k = 0
    for d in dirs:
        if d @ n < 0: d = -d
        if tri.ray_cast(Vector(c + n * 2e-3), Vector(d))[0] is None: k += 1
    return k / len(dirs)
eyeC = [posed[sorted({i for f, g in zip(F, G) if g == e for i in f})].mean(0) for e in ('helper-l-eye', 'helper-r-eye')]
near = [i for i in body if posed[F[i], 1].mean() > J['head'][0][1] - .02]
hid = {i for i in near if open_(i) < .05}
REG = {}
for i in body:
    f = F[i]; c = posed[f].mean(0)
    if i in hid: continue
    if headw[f].mean() > .5 or (c[1] > J['neck_01'][0][1] - .05 and abs(c[0]) < .11): REG.setdefault('head', []).append(i)
    if hand['l'][f].mean() > .5: REG.setdefault('handL', []).append(i)
    elif hand['r'][f].mean() > .5: REG.setdefault('handR', []).append(i)
    elif foot[f].mean() > .55: REG.setdefault('feet', []).append(i)
    if headw[f].mean() < .5 and hand['l'][f].mean() < .7 and hand['r'][f].mean() < .7 and foot[f].mean() < .7: REG.setdefault('trunk', []).append(i)
print({k: len(v) for k, v in REG.items()}, 'hidden', len(hid))
GOAL = {'head': 3300, 'handL': 900, 'trunk': 4600, 'feet': 700}
# The game's bones.
GB = ['hips', 'torso', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR']
M = np.zeros((len(names), 11))
def m(n, **k):
    for g, w in k.items(): M[ix[n], GB.index(g)] = w
m('Root', hips=1); m('pelvis', hips=1); m('spine_01', hips=.55, torso=.45); m('spine_02', torso=.95, hips=.05); m('spine_03', torso=1); m('neck_01', torso=.45, head=.55); m('head', head=1)
for a, z in (('l', 'L'), ('r', 'R')):
    m('clavicle_' + a, **{'torso': .82, 'arm' + z: .18}); m('upperarm_' + a, **{'arm' + z: 1})
    for n in names:
        if n.endswith('_' + a) and (n.startswith('lowerarm') or any(k in n for k in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))): m(n, **{'fore' + z: 1})
    m('thigh_' + a, **{'leg' + z: 1}); m('calf_' + a, **{'shin' + z: 1}); m('foot_' + a, **{'shin' + z: 1}); m('ball_' + a, **{'shin' + z: 1})
WG = W @ M
def bary(p, a, b_, c):
    v0, v1, v2 = b_ - a, c - a, p - a; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; D = d00 * d11 - d01 * d01 + 1e-18; v = (d11 * d20 - d01 * d21) / D; w = (d00 * d21 - d01 * d20) / D; return np.array([1 - v - w, v, w])
out = {}
for r, goal in GOAL.items():
    fs = REG[r]; used = sorted({i for f in fs for i in F[f]}); at = {v: i for i, v in enumerate(used)}
    view.fresh(); me = bpy.data.meshes.new(r); me.from_pydata([tuple(posed[i]) for i in used], [], [[at[i] for i in F[f]] for f in fs]); me.update(); o = bpy.data.objects.new(r, me); bpy.context.scene.collection.objects.link(o)
    uvl = me.uv_layers.new(name='uv'); uvl.data.foreach_set('uv', np.array([VT[k] for f in fs for k in U[f]], np.float32).ravel()); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); n0 = len(me.polygons)
    g = o.vertex_groups.new(name='k')
    for i, v in enumerate(used):
        p = posed[v]; k = .5
        if r == 'head':
            e = min(np.linalg.norm(p - c) for c in eyeC); front = p[2] > J['head'][0][2] + .02 and p[1] > J['head'][0][1] - .03
            mo = np.linalg.norm((p - np.array([0, (eyeC[0][1]) - .068, eyeC[0][2] + .02])) / [1.5, 1, 1.4]); ear = abs(p[0]) > .072 and J['head'][0][1] - .03 < p[1] < eyeC[0][1] + .04
            k = 1.0 if e < .028 else .95 if mo < .026 else .78 if front and abs(p[0]) < .05 else .6 if front or ear else .42 if p[1] > J['head'][0][1] else .3
        g.add([i], k, 'REPLACE')
    mod = o.modifiers.new('d', 'DECIMATE'); mod.ratio = min(1, goal / n0); mod.use_symmetry = r in ('head', 'trunk', 'feet'); mod.symmetry_axis = 'X'; mod.use_collapse_triangulate = True
    if r == 'head': mod.vertex_group = 'k'; mod.vertex_group_factor = .55; mod.invert_vertex_group = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); d = ev.to_mesh(); P = np.array([v.co[:] for v in d.vertices]); T = np.array([p.vertices[:] for p in d.polygons]); print(r, n0, '->', len(T), len(P))
    # Where each remaining corner lies on the full body.
    tris, tuv = [], []
    for f in fs:
        q, u = F[f], U[f]
        for a in range(1, len(q) - 1): tris.append((q[0], q[a], q[a + 1])); tuv.append((u[0], u[a], u[a + 1]))
    tris, tuv = np.array(tris), np.array(tuv); bv = BVHTree.FromPolygons([Vector(p) for p in posed], tris.tolist())
    vi, vw = [], []
    for p in P:
        q, _, t, _ = bv.find_nearest(Vector(p)); w = np.clip(bary(np.array(q), *posed[tris[t]]), 0, 1); vi.append(tris[t]); vw.append(w / w.sum())
    vi, vw = np.array(vi), np.array(vw)
    # The thinning keeps texture seams, so the coordinates come straight out of it.
    lu = np.zeros(len(d.loops) * 2, np.float32); d.uv_layers['uv'].data.foreach_get('uv', lu); lu = lu.reshape(-1, 2); key, newT, src, uv = {}, [], [], []
    for p in d.polygons:
        row = []
        for li, k in zip(p.loop_indices, p.vertices):
            x = lu[li]; kk = (k, int(round(x[0] * 200)), int(round(x[1] * 200)))
            if kk not in key: key[kk] = len(src); src.append(k); uv.append(x)
            row.append(key[kk])
        newT.append(row)
    src = np.array(src); out[r + '_i'], out[r + '_w'], out[r + '_t'], out[r + '_uv'] = vi[src], vw[src], np.array(newT), np.array(uv); out[r + '_same'] = src
    print('  corners', len(src))
np.savez(HERE + '/topo.npz', bones=WG, **out)
