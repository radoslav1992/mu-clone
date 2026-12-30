"""The base mesh, and the loops of points along the edges of its eyelids."""
import numpy as np
from mh import base
def lids(F, G, U, VT):
    cnt = {}
    for f, u, g in zip(F, U, G):
        if g != 'body': continue
        for k in range(len(u)): a, b = u[k], u[(k + 1) % len(u)]; cnt.setdefault((min(a, b), max(a, b)), []).append((a, b, f[k], f[(k + 1) % len(f)]))
    nxt = {}
    for e in cnt.values():
        if len(e) == 1: a, b, i, j = e[0]; nxt.setdefault(a, []).append((b, i))
    out, seen = [], set()
    for s in list(nxt):
        if s in seen: continue
        loop, c = [], s
        while c in nxt and c not in seen: seen.add(c); b, i = nxt[c][0]; loop.append((i, c)); c = b
        p = VT[[k for _, k in loop]]; m = p.mean(0)
        if len(loop) > 10 and .76 < m[0] < .9 and (p.max(0) - p.min(0)).max() < .07: out.append([k for _, k in loop]); print('loop', len(loop), m.round(3), (p.max(0) - p.min(0)).round(3))
    return out
