"""The CC0 MakeHuman body: shapes it from its published targets and poses it. Numpy only."""
import gzip, json, os, re, functools
import numpy as np
D = os.environ.get('MH_DATA', 'sources/mpfb2')

@functools.lru_cache(None)
def base():
    v, vt, faces, uvs, grp, g = [], [], [], [], [], ''
    for l in open(f'{D}/3dobjs/base.obj'):
        t = l.split()
        if not t: continue
        if t[0] == 'v': v.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt': vt.append([float(x) for x in t[1:3]])
        elif t[0] == 'g': g = t[1]
        elif t[0] == 'f':
            q = [p.split('/') for p in t[1:]]; faces.append([int(p[0]) - 1 for p in q]); uvs.append([int(p[1]) - 1 for p in q]); grp.append(g)
    return np.array(v), np.array(vt), faces, uvs, grp

@functools.lru_cache(None)
def target(path):
    d = np.zeros((19158, 3))
    with gzip.open(f'{D}/targets/{path}.target.gz', 'rt') as f:
        for l in f:
            if l[0] == '#' or not l.strip(): continue
            i, x, y, z = l.split()[:4]; d[int(i)] = float(x), float(y), float(z)
    return d

def ramp(x, a, m, b):
    return {a: max(0, 1 - 2 * x), m: 1 - abs(2 * x - 1), b: max(0, 2 * x - 1)}

def shape(gender=1.0, age=0.5, muscle=0.6, weight=0.5, height=0.5, proportions=0.7, race=(1, 0, 0), cup=0.5, firm=0.7, more=None):
    """Vertices in decimetres, y up, z forward."""
    v = base()[0].copy()
    G = {'female': 1 - gender, 'male': gender}
    A = {'child': max(0, 1 - (age - .1875) / .3125) if age < .5 else 0, 'young': (age - .1875) / .3125 if age < .5 else 2 - 2 * age, 'old': max(0, 2 * age - 1)}
    M, W = ramp(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'), ramp(weight, 'minweight', 'averageweight', 'maxweight')
    R = dict(zip(('caucasian', 'african', 'asian'), race))
    H = {'minheight': max(0, 1 - 2 * height), 'maxheight': max(0, 2 * height - 1)}
    P = {'uncommonproportions': max(0, 1 - 2 * proportions), 'idealproportions': max(0, 2 * proportions - 1)}
    for g, gw in G.items():
        for a, aw in A.items():
            if gw * aw < 1e-4: continue
            for r, rw in R.items():
                if rw: v += gw * aw * rw * target(f'macrodetails/{r}-{g}-{a}')
            for m, mw in M.items():
                for w, ww in W.items():
                    k = gw * aw * mw * ww
                    if k < 1e-4: continue
                    v += k * target(f'macrodetails/universal-{g}-{a}-{m}-{w}')
                    for h, hw in H.items():
                        if hw: v += k * hw * target(f'macrodetails/height/{g}-{a}-{m}-{w}-{h}')
                    for p, pw in P.items():
                        if pw: v += k * pw * target(f'macrodetails/proportions/{g}-{a}-{m}-{w}-{p}')
    for t, k in (more or {}).items():
        for n in ([t.replace('*', 'l'), t.replace('*', 'r')] if '*' in t else [t]): v += k * target(n)
    return v

@functools.lru_cache(None)
def rig(name='game_engine'):
    r = json.load(open(f'{D}/rigs/standard/rig.{name}.json')); w = json.load(open(f'{D}/rigs/standard/weights.{name}.json'))['weights']
    b = r.get('bones', r); names = list(b); W = np.zeros((19158, len(names)))
    for i, n in enumerate(names):
        for vi, k in w.get(n, []): W[vi, i] = k
    s = W.sum(1, keepdims=True); W /= np.where(s > 0, s, 1)
    return names, b, W

def joints(v, name='game_engine'):
    """Head and tail of each bone for this shape."""
    names, b, _ = rig(name); out = {}
    def at(e):
        if e.get('strategy') == 'VERTEX': return v[e['vertex_index']]
        if e.get('strategy') == 'XYZ': return v[e['vertex_indices']].mean(0)
        if 'cube_name' in e and e.get('strategy') == 'CUBE': return cube(v, e['cube_name'])
        return v[e['vertex_indices']].mean(0)
    for n in names: out[n] = (at(b[n]['head']), at(b[n]['tail']))
    return out

@functools.lru_cache(None)
def cubes():
    _, _, F, _, G = base(); c = {}
    for f, g in zip(F, G):
        if g.startswith('joint-'): c.setdefault(g, set()).update(f)
    return {k: sorted(x) for k, x in c.items()}
def cube(v, n): return v[cubes()[n]].mean(0)

def rot(axis, a):
    axis = np.asarray(axis, float); axis /= np.linalg.norm(axis); x, y, z = axis; c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])

def pose(v, turns, name='game_engine'):
    """turns: bone -> 3x3 world-space rotation about its head, applied after its parents'. Returns posed vertices and joints."""
    names, b, W = rig(name); J = joints(v, name); T = {}
    def mat(n):
        if n in T: return T[n]
        p = b[n]['parent']; R0, t0 = mat(p) if p else (np.eye(3), np.zeros(3))
        h = J[n][0]; R = turns.get(n)
        T[n] = (R0, t0) if R is None else (R0 @ R, R0 @ (h - R @ h) + t0)
        return T[n]
    out = np.zeros_like(v)
    for i, n in enumerate(names):
        R, t = mat(n); k = W[:, i:i+1]
        if k.any(): out += k * (v @ R.T + t)
    return out, {n: (T[n][0] @ J[n][0] + T[n][1], T[n][0] @ J[n][1] + T[n][1]) for n in names}
BODY = lambda: [i for i, g in enumerate(base()[4]) if g == 'body']
