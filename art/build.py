"""Packs the bodies for the game: one topology, many shapes, and for each a table of how far out its surface lies, which armour is fitted to."""
import sys, json, struct, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mh, stance, view, numpy as np
from bodies import BODIES
from mathutils import Vector
from mathutils.bvhtree import BVHTree
T = np.load(os.path.dirname(os.path.abspath(__file__)) + '/topo.npz'); V0, VT, F, U, G = mh.base(); names, b, W = mh.rig(); ix = {n: i for i, n in enumerate(names)}; WG = T['bones']
body = mh.BODY(); FB = [F[i] for i in body]; used = np.array(sorted({i for f in FB for i in f})); PI = np.pi
quad = np.array([f if len(f) == 4 else (*f, f[2]) for f in FB]); ear = lambda n: np.array(sorted({i for f, g in zip(F, G) if g == n for i in f}))
REG = ['head', 'handL', 'trunk', 'feet']
# Lining of the lids and the mouth is never seen.
uv = T['head_uv']; keep = np.array([not (uv[t, 0].mean() < .2 or (uv[t, 1].mean() < .14 and uv[t, 0].mean() > .7)) for t in T['head_t']]); HT = T['head_t'][keep]; left = np.unique(HT); re_ = -np.ones(len(uv), int); re_[left] = np.arange(len(left))
topo = {r: dict(i=T[r + '_i'], w=T[r + '_w'], t=T[r + '_t'], uv=T[r + '_uv']) for r in REG}; topo['head'] = dict(i=T['head_i'][left], w=T['head_w'][left], t=re_[HT], uv=uv[left])
# The face's own page: face, neck and a round for the eye, packed close.
def page(u):
    x, y = u[:, 0], 1 - u[:, 1]; neck = y < .16; o = np.empty_like(u); K = 748 / 512
    o[:, 0] = np.where(neck, .545 + (x - .235) * K, .006 + (x - .637) * K); o[:, 1] = np.where(neck, .008 + (y - .02) * K, .006 + (y - .178) * K); return o
topo['head']['uv'] = page(topo['head']['uv'])

def normals(v):
    n = np.zeros_like(v); q = v[quad]; fn = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1])
    for k in range(4): np.add.at(n, quad[:, k], fn)
    return n / (np.linalg.norm(n, axis=1)[:, None] + 1e-12)
E0 = np.unique(np.sort(np.concatenate([quad[:, [0, 1]], quad[:, [1, 2]], quad[:, [2, 3]], quad[:, [3, 0]]]), 1), axis=0); E0 = E0[E0[:, 0] != E0[:, 1]]
def relax(v, k, n):
    """Cloth lies over a body and does not follow it into every hollow."""
    v = v.copy(); deg = np.zeros(len(v)); np.add.at(deg, E0[:, 0], 1); np.add.at(deg, E0[:, 1], 1); deg[deg == 0] = 1
    for i in range(n):
        for l in (.6, -.62):
            s = np.zeros_like(v); np.add.at(s, E0[:, 0], v[E0[:, 1]]); np.add.at(s, E0[:, 1], v[E0[:, 0]]); v += (s / deg[:, None] - v) * (l * k)[:, None]
    return v

NT, NA = 24, 32; WIGS = {}
def hull(r):
    """Radius of the taut band round a slice."""
    a = np.arange(NA) / NA * 2 * PI; p = np.stack([np.sin(a) * r, np.cos(a) * r], 1); best = np.zeros(NA)
    d = np.linspace(0, 2 * PI, 96, endpoint=False); D = np.stack([np.sin(d), np.cos(d)], 1); sup = (p @ D.T).max(0)
    for i in range(NA): c = D @ np.array([np.sin(a[i]), np.cos(a[i])]); m = c > .05; best[i] = (sup[m] / c[m]).min()
    return best
def table(bv, a, d, front, L, t0, t1, reach=.4, default=.05):
    out = np.cross(front, d); out = out / np.linalg.norm(out); R = np.zeros((NT, NA)); miss = np.zeros((NT, NA), bool)
    for i in range(NT):
        o = a + d * L * (t0 + (t1 - t0) * i / (NT - 1))
        for k in range(NA):
            th = k / NA * 2 * PI; q = front * np.cos(th) + out * np.sin(th); h = bv.ray_cast(Vector(o + q * reach), Vector(-q), reach)
            if h[0] is None: miss[i, k] = True
            else: R[i, k] = reach - h[3]
    for i in range(NT):
        ok = ~miss[i]
        if ok.sum() >= 3: R[i, ~ok] = np.interp(np.where(~ok)[0], np.r_[np.where(ok)[0] - NA, np.where(ok)[0], np.where(ok)[0] + NA], np.tile(R[i, ok], 3))
        else: R[i] = default
    # Smooth out what a hammer would.
    k = np.array([1, 4, 6, 4, 1]) / 16; S = np.pad(R, ((2, 2), (0, 0)), 'edge'); S = sum(k[j] * S[j:j + NT] for j in range(5)); S = sum(k[j] * np.roll(S, j - 2, 1) for j in range(5)); H = np.array([hull(r) for r in S]); return S, H, out

# ---------------------------------------------------------------- hair
ASSETS = os.environ.get('MH_ASSETS', 'sources/makehuman_system_assets_cc0'); HAIR = {'short02': (8, 850), 'short04': (9, 700), 'long01': (10, 900), 'ponytail01': (11, 1000), 'braid01': (12, 1000), 'bob02': (13, 800), 'short01': (15, 800)}
def wig(name):
    import glob
    vt, f, u, rows, sc, on = [], [], [], [], {}, False
    for l in open(glob.glob(f'{ASSETS}/hair/{name}/*.obj')[0]):
        w = l.split()
        if w and w[0] == 'vt': vt.append((float(w[1]), 1 - float(w[2])))
        if w and w[0] == 'f': k = [tuple(int(x or 0) for x in s.split('/')[:2]) for s in w[1:]]; f.append([a - 1 for a, _ in k]); u.append([c - 1 for _, c in k])
    for l in open(glob.glob(f'{ASSETS}/hair/{name}/*.mhclo')[0]):
        w = l.split()
        if not w or w[0][0] == '#': continue
        if w[0] in ('x_scale', 'y_scale', 'z_scale'): sc['xyz'.index(w[0][0])] = (int(w[1]), int(w[2]), float(w[3]))
        if w[0] == 'verts': on = True; continue
        if on:
            try: rows.append([float(x) for x in w])
            except ValueError: on = not rows
    return np.array(vt), f, u, rows, sc
def seat(rows, sc, v):
    k = np.array([abs(v[sc[i][0], i] - v[sc[i][1], i]) / sc[i][2] for i in range(3)]); return np.array([(sum(v[int(r[j])] * r[3 + j] for j in range(3)) + np.array(r[6:9]) * k) if len(r) > 6 else v[int(r[0])] for r in rows])
def bary(p, a, b_, c):
    v0, v1, v2 = b_ - a, c - a, p - a; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; D = d00 * d11 - d01 * d01 + 1e-18; q = (d11 * d20 - d01 * d21) / D; w = (d00 * d21 - d01 * d20) / D; return np.array([1 - q - w, q, w])
def thin(name, v, goal):
    import bpy, bmesh
    vt, f, u, rows, sc = wig(name); P0 = seat(rows, sc, v); me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in P0], [], f); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    uvl = me.uv_layers.new(name='uv'); uvl.data.foreach_set('uv', np.array([vt[k] for q in u for k in q], np.float32).ravel()); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); n0 = len(me.polygons)
    mod = o.modifiers.new('d', 'DECIMATE'); mod.ratio = min(1, goal / n0); mod.use_collapse_triangulate = True; d = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); tri = np.array([(q[0], q[a], q[a + 1]) for q in f for a in range(1, len(q) - 1)]); bv = BVHTree.FromPolygons([Vector(p) for p in P0], tri.tolist())
    lu = np.zeros(len(d.loops) * 2, np.float32); d.uv_layers['uv'].data.foreach_get('uv', lu); lu = lu.reshape(-1, 2); key, T_, I, W_, uv = {}, [], [], [], []
    for p in d.polygons:
        row = []
        for li, k in zip(p.loop_indices, p.vertices):
            kk = (k, int(round(lu[li][0] * 300)), int(round(lu[li][1] * 300)))
            if kk not in key:
                key[kk] = len(I); c = np.array(d.vertices[k].co[:]); q, _, t, _ = bv.find_nearest(Vector(c)); w = np.clip(bary(np.array(q), *P0[tri[t]]), 0, 1); I.append(tri[t]); W_.append(w / w.sum()); uv.append(lu[li])
            row.append(key[kk])
        T_.append(row)
    return dict(i=np.array(I), w=np.array(W_), t=np.array(T_), uv=np.array(uv), rows=rows, sc=sc, n0=n0)

def seam(p, m, t):
    """The lining of lids and lips is gone, so what is left there must not shade as if it still turned inwards."""
    _, k = np.unique(np.round(p, 5), axis=0, return_inverse=True); k = k.ravel(); q = k[t]; E = np.sort(np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 0]]]), 1); u, c = np.unique(E, axis=0, return_counts=True); rim = np.zeros(k.max() + 1); y = np.zeros(k.max() + 1); np.maximum.at(y, k, p[:, 1]); rim[u[c == 1].ravel()] = 1; rim[y < p[:, 1].min() + .1] = 0
    for s in (.6, .3):
        o = rim.copy(); np.maximum.at(o, E[:, 0], rim[E[:, 1]] * s); np.maximum.at(o, E[:, 1], rim[E[:, 0]] * s); rim = np.maximum(rim, o)
    fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); g = np.zeros((k.max() + 1, 3)); [np.add.at(g, q[:, i], fn) for i in range(3)]; g /= np.linalg.norm(g, axis=1)[:, None] + 1e-12; w = rim[k][:, None]; o = m * (1 - w) + g[k] * w; return p, o / np.linalg.norm(o, axis=1)[:, None]

def pack(name, spec):
    v = mh.shape(**spec['shape']); q, J, s = stance.stand(v, tall=spec['tall']); qo, Jo, _ = stance.stand(v, tall=spec['tall'], fist=(0, 0), scale=s); n = normals(q)
    if spec.get('warp'): q, qo = spec['warp'](q, J), spec['warp'](qo, J)
    armw = WG[:, 3:7].sum(1); torso = WG[:, 0] + WG[:, 1]; cl = relax(q, np.clip(torso * 1.0 + armw * .35 + WG[:, 7:].sum(1) * .3, 0, 1), 26); cn = normals(cl); no = normals(qo)
    out = {}
    def take(r, v_, n_):
        t = topo[r]; p = (v_[t['i']] * t['w'][:, :, None]).sum(1); m = (n_[t['i']] * t['w'][:, :, None]).sum(1); return p, m / np.linalg.norm(m, axis=1)[:, None]
    out['head'] = seam(*take('head', q, n), topo['head']['t']); out['fist'] = take('handL', q, n); out['palm'] = take('handL', qo, no); out['trunk'] = take('trunk', cl, cn); out['bare'] = take('trunk', q, n); out['feet'] = take('feet', q, n)
    top_ = used[WG[used, 2] > .95]; shift = (q[top_] - v[top_] * s).mean(0)
    for h in spec['hair']:
        t = WIGS[h]; P0 = seat(t['rows'], t['sc'], v) * s + shift; p = (P0[t['i']] * t['w'][:, :, None]).sum(1); m = np.zeros_like(p); fn = np.cross(p[t['t'][:, 1]] - p[t['t'][:, 0]], p[t['t'][:, 2]] - p[t['t'][:, 0]])
        for k in range(3): np.add.at(m, t['t'][:, k], fn)
        c = q[top_].mean(0); o_ = p - np.array([0, 0, c[2]]) - np.array([0, 1, 0]) * np.minimum(p[:, 1:2], c[1]); o_ /= np.linalg.norm(o_, axis=1)[:, None]; m /= np.linalg.norm(m, axis=1)[:, None] + 1e-9; m *= np.sign((m * o_).sum(1, keepdims=True) + 1e-9); m = m * .55 + o_ * .45; out['hair:' + h] = (p, m / np.linalg.norm(m, axis=1)[:, None])
    # Joints, in the game's order.
    j = lambda k, e=0: J[k][e]; hip, el = j('thigh_l'), j('lowerarm_l'); kn = j('middle_01_l'); grip = kn + np.array([-.034, .012, 0]); wa = j('spine_01'); nk = j('head')
    zc = lambda y, sgn: max((q[used][(abs(q[used][:, 1] - y) < .03) & (abs(q[used][:, 0]) < .08)][:, 2] * sgn).max(), .05) * sgn
    up = j('upperarm_l'); R = lambda p: [round(float(x), 4) for x in p]; m_ = lambda p: [-p[0], p[1], p[2]]; hy = hip[1]
    bones = [[-1, 0, hy, 0], [0, 0, hy + .07, 0], [1, 0, nk[1] - .035, nk[2] - .02], [1, *up], [3, *el], [1, *m_(up)], [5, *m_(el)], [0, *hip], [7, *j('calf_l')], [0, *m_(hip)], [9, *m_(j('calf_l'))], [6, *m_(grip)], [4, *grip], [1, 0, up[1] + .03, zc(up[1], -1) - .02], [0, 0, hy + .02, 0], [13, 0, hy + .08, zc(hy + .08, -1) - .08], [15, 0, hy * .67, zc(hy, -1) - .1]]
    # Fitting tables.
    full = [f for f in FB]; aw = np.array([armw[f].mean() for f in FB]); hw = np.array([WG[f, 2].mean() for f in FB]); fw = np.array([W[f][:, [ix['foot_l'], ix['ball_l'], ix['foot_r'], ix['ball_r']]].sum(1).mean() for f in FB]); side = np.array([q[f][:, 0].mean() for f in FB]); hand = np.array([W[f][:, [i for i, k in enumerate(names) if k.endswith('_l') and any(z in k for z in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1).mean() for f in FB]); lw = np.array([WG[f][:, 7:9].sum(1).mean() for f in FB])
    pts = [Vector(p) for p in cl]; tree = lambda m: BVHTree.FromPolygons(pts, [FB[i] for i in np.where(m)[0]])
    seg, tab = {}, []
    def add(k, tr, a, e, t0, t1, front=(0, 0, 1), **kw):
        a, e = np.array(a, float), np.array(e, float); L = np.linalg.norm(e - a); d = (e - a) / L; f = np.array(front, float); f = f - d * (f @ d); f /= np.linalg.norm(f); S, H, o = table(tr, a, d, f, L, t0, t1, **kw)
        if o[0] < 0 and k != 'foot': raise SystemExit(k + ' faces the wrong way')
        seg[k] = dict(a=R(a), d=R(d), f=R(f), o=R(o), L=round(float(L), 4), t0=t0, t1=t1); tab.extend([S, H])
    nb = j('neck_01'); mid = lambda y: (zc(y, 1) + zc(y, -1)) / 2
    add('torso', tree(aw < .5), [0, nb[1] + .02, mid(nb[1] - .1) * .8], [0, hy - .06, mid(hy)], 0, 1)
    add('arm', tree((aw > .3) & (side > 0)), up, el, -.35, 1.1); wr = j('hand_l'); add('fore', tree((aw > .3) & (side > 0) & (hand < .6)), el, wr, -.25, 1.05)
    ank = j('foot_l'); add('thigh', tree((lw > .4) & (side > 0)), hip, j('calf_l'), -.05, 1.15); add('shin', tree((lw > .4) & (side > 0) & (fw < .5)), j('calf_l'), ank, -.2, 1.0)
    add('neck', tree((hw > .2) | (aw < .1)), [0, nk[1] + .03, nk[2] - .005], [0, nb[1] - .02, nb[2] - .005], 0, 1, reach=.25)
    hd = q[used][WG[used, 2] > .9]; hc = np.array([0, (hd[:, 1].max() + nk[1]) / 2 + .02, (hd[:, 2].max() + hd[:, 2].min()) / 2]); add('head', tree(hw > .5), [0, hd[:, 1].max() + .002, hc[2]], [0, nk[1] - .07, hc[2]], 0, 1, reach=.3)
    toe = q[used][(q[used][:, 0] > 0) & (q[used][:, 1] < .12)]; heel, tip = toe[:, 2].min(), toe[:, 2].max(); add('foot', tree((fw > .2) & (side > 0)), [ank[0], .045, heel], [ank[0] + .02, .035, tip], 0, 1, front=(0, 1, 0), reach=.2)
    eyes = []
    for g in ('helper-l-eye',):
        e = q[ear(g)]; c = (e.max(0) + e.min(0)) / 2; eyes = [*R(c), round(float((e[:, 1].max() - e[:, 1].min()) / 2), 4)]
    lipv = q[sorted({i for f, u in zip(F, U) for i, k in zip(f, u) if False} | {i for i in used if abs(q[i, 0]) < .012 and abs(q[i, 1] - (eyes[1] - .070)) < .012})]; k_ = lipv[:, 2].argmax(); mouth = R([0, eyes[1] - .0715, lipv[k_, 2]])
    top = float(hd[:, 1].max()); return out, dict(bones=[[int(x[0]), *R(x[1:])] for x in bones], seg=seg, eye=eyes, top=round(top, 4), ankle=R(ank), wrist=R(wr), chin=R(nk), mouth=mouth), np.array(tab), s, v

if __name__ == '__main__':
    dst = sys.argv[1]; meta = dict(regions={}, bodies={}, nt=NT, na=NA); blob = bytearray()
    def put(a, dt):
        a = np.asarray(a).astype(dt); 
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(a.tobytes()); return o
    for r in REG:
        t = topo[r]; w = (WG[t['i']] * t['w'][:, :, None]).sum(1); od = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, od, 1); ww = np.round(ww / ww.sum(1, keepdims=True) * 255)
        meta['regions'][r] = dict(n=len(t['i']), f=len(t['t']), idx=put(t['t'], np.uint16), uv=put(np.clip(t['uv'], 0, 1) * 65535, np.uint16), bone=put(od, np.uint8), weight=put(ww, np.uint8))
    view_ = mh.shape(**BODIES['knight']['shape'])
    for h, (tile, goal) in HAIR.items():
        t = WIGS[h] = thin(h, view_, goal); print(h, t['n0'], '->', len(t['t']), len(t['i'])); meta['regions']['hair:' + h] = dict(n=len(t['i']), f=len(t['t']), tile=tile, idx=put(t['t'], np.uint16), uv=put(np.clip(t['uv'], 0, 1) * 65535, np.uint16))
    for k, spec in BODIES.items():
        out, info, tab, s, v = pack(k, spec); info['parts'] = {}
        for p, (pos, nor) in out.items(): info['parts'][p] = [put((pos + 1.5) / 3.5 * 65535, np.uint16), put(np.round(nor * 127), np.int8)]
        info['fit'] = put(np.clip(tab, 0, .6) / .6 * 65535, np.uint16); meta['bodies'][k] = info; np.savez(f'{os.path.dirname(os.path.abspath(__file__))}/body-{k}.npz', v=v, s=s); print(k, info['bones'][3], info['eye'], info['top'])
    h = json.dumps(meta, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); os.makedirs(os.path.dirname(dst), exist_ok=True); open(dst, 'wb').write(struct.pack('<I', len(h)) + h + bytes(blob)); print(len(h), len(blob))
