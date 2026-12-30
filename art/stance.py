"""Stands the MakeHuman body the way the game's figures rest: arms down, elbows hinging forward, fists round a grip that points ahead."""
import numpy as np, mh
def unit(a): a = np.asarray(a, float); return a / np.linalg.norm(a)
def frame(d, s):
    d = unit(d); s = unit(s - d * np.dot(s, d)); return np.stack([d, s, np.cross(d, s)], 1)
def align(d0, s0, d1, s1): return frame(d1, s1) @ frame(d0, s0).T
AXIS = lambda a, ang: mh.rot(a, np.radians(ang))

def stand(v, fist=(1, 1), spread=9, scale=None, tall=1.92, feet=0.13):
    names, b, W = mh.rig(); J = mh.joints(v); G = {}
    for s, side in ((1, 'l'), (-1, 'r')):
        j = lambda n, e=0: J[f'{n}_{side}'][e]
        # Collar bones sink a little when the arms come down.
        G[f'clavicle_{side}'] = AXIS([0, 0, 1], -7 * s)
        up, fo = unit(j('lowerarm') - j('upperarm')), unit(j('hand') - j('lowerarm'))
        hinge = np.cross(up, fo); a = np.radians(spread)
        down = unit([s * np.sin(a), -np.cos(a), -0.05]); G[f'upperarm_{side}'] = align(up, hinge, down, np.array([-1, 0, 0]) )
        fdown = unit([s * 0.07, -1, 0.17]); G[f'lowerarm_{side}'] = align(fo, hinge, fdown, np.array([-1, 0, 0]))
        # Hand: fingers down, palm to the thigh, so that a grip runs front to back.
        knuckle = (j('index_01') + j('pinky_01')) / 2; hd = unit(knuckle - j('hand')); across = j('index_01') - j('pinky_01')
        hdown = unit([s * 0.02, -1, 0.10]); H = align(hd, across, hdown, np.array([-s * 0.12, 0, 1])); G[f'hand_{side}'] = H
        palm0 = np.cross(hd, unit(across)) * s; palm = H @ palm0  # out of the palm, or its opposite: settled below
        if palm[0] * s > 0: palm0 = -palm0; palm = -palm
        k = fist[0 if s > 0 else 1]
        for f, (a1, a2, a3), fan in (('index', (74, 88, 52), 3), ('middle', (78, 90, 54), 1), ('ring', (82, 90, 54), -2), ('pinky', (86, 88, 52), -6)):
            fd = unit(j(f'{f}_02') - j(f'{f}_01')); d = H @ fd; hx = unit(np.cross(d, palm)); acc = 0
            for bone, ang, loose in ((f'{f}_01', a1, 20), (f'{f}_02', a2, 32), (f'{f}_03', a3, 18)):
                acc += loose + (ang - loose) * k; G[f'{bone}_{side}'] = AXIS(hx, acc) @ AXIS(palm, 0) @ H
        def lean(bone, nxt, tight, loose):
            d0 = H @ unit(j(nxt, 1) - j(nxt) if bone == nxt else j(nxt) - j(bone)); to = unit((np.array(loose) * (1 - k) + np.array(tight) * k) * [s, 1, 1]); ax = np.cross(d0, to); n = np.linalg.norm(ax)
            return (mh.rot(ax, np.arctan2(n, d0 @ to)) if n > 1e-6 else np.eye(3)) @ H
        G[f'thumb_01_{side}'] = lean('thumb_01', 'thumb_02', (-.62, -.62, .50), (-.30, -.80, .55)); G[f'thumb_02_{side}'] = lean('thumb_02', 'thumb_03', (-.80, -.58, .05), (-.15, -.92, .30)); G[f'thumb_03_{side}'] = lean('thumb_03', 'thumb_03', (-.42, -.86, -.30), (-.10, -.98, .12))
        # Legs straight below the hips, a little apart.
        th, sh = unit(j('calf') - j('thigh')), unit(j('foot') - j('calf')); ld = unit([s * 0.045, -1, 0.0]); G[f'thigh_{side}'] = align(th, np.array([0, 0, 1.]), ld, np.array([s * 0.10, 0, 1])); G[f'calf_{side}'] = align(sh, np.array([0, 0, 1.]), unit([s * 0.045, -1, -0.03]), np.array([s * 0.12, 0, 1])); G[f'foot_{side}'] = AXIS([0, 1, 0], 8 * s)
    T = {}
    def tr(n):
        if n in T: return T[n]
        p = b[n]['parent']; h = J[n][0]
        if not p: T[n] = (G.get(n, np.eye(3)), h - G.get(n, np.eye(3)) @ h); return T[n]
        Rp, tp = tr(p); R = G.get(n, Rp); h1 = Rp @ h + tp; T[n] = (R, h1 - R @ h); return T[n]
    out = np.zeros_like(v)
    for i, n in enumerate(names):
        k = W[:, i:i + 1]
        if not k.any(): continue
        R, t = tr(n)
        if n.startswith('lowerarm'):
            # The wrist's turn is shared along the forearm.
            side = n[-1]; h, e = J[n][0], J[f'hand_{side}'][0]; ax = R @ unit(e - h); Rh = tr(f'hand_{side}')[0]; rel = Rh @ R.T; ang = np.arctan2(np.dot(ax, np.array([rel[2, 1] - rel[1, 2], rel[0, 2] - rel[2, 0], rel[1, 0] - rel[0, 1]])), np.trace(rel) - 1 + 1e-9) if True else 0
            q = v @ R.T + t; h1 = R @ h + t; u = np.clip(((q - h1) @ ax) / np.linalg.norm(e - h), 0, 1); d = q - h1; al = ang * u
            c, s_ = np.cos(al)[:, None], np.sin(al)[:, None]; q = h1 + d * c + np.cross(ax, d) * s_ + ax * (d @ ax)[:, None] * (1 - c); out += k * q
        else: out += k * (v @ R.T + t)
    Jn = {n: (tr(n)[0] @ J[n][0] + tr(n)[1], tr(n)[0] @ J[n][1] + tr(n)[1]) for n in names}
    body = sorted({i for f in mh.BODY() for i in mh.base()[2][f]}); lo = out[body, 1].min(); hi = out[body, 1].max(); s = scale or tall / (hi - lo)
    f = lambda p: (p - np.array([0, lo, 0])) * s
    return f(out), {n: (f(a), f(c)) for n, (a, c) in Jn.items()}, s
