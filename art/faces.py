"""Paints the page every face and head of hair is cut from. Only MakeHuman's own asset pack is used, all of it CC0."""
import sys, os, glob, numpy as np
from PIL import Image, ImageFilter, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mhload
V, VT, F, U, G = mhload.base(); A = sys.argv[1]; S = 1024; OUT = 512
uvof = {}
for f, u, g in zip(F, U, G):
    if g == 'body':
        for a, b in zip(f, u): uvof.setdefault(a, VT[b])
K = 748 / 512
def page(u): return np.array([.006 + (u[0] - .637) * K, .006 + ((1 - u[1]) - .178) * K])
def load(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
def sample(im, x, y):
    h, w = im.shape[:2]; x = np.clip(x * w - .5, 0, w - 1.001); y = np.clip(y * h - .5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); fx, fy = (x - i)[..., None], (y - j)[..., None]
    return im[j, i] * (1 - fx) * (1 - fy) + im[j, i + 1] * fx * (1 - fy) + im[j + 1, i] * (1 - fx) * fy + im[j + 1, i + 1] * fx * fy
def tris(dst, P, Q, T, im, tint=None):
    """Lays the part of a picture under each triangle Q onto triangle P of the page."""
    for t in T:
        p = P[t] * S; q = Q[t]; x0, y0 = np.floor(p.min(0)).astype(int); x1, y1 = np.ceil(p.max(0)).astype(int); x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, S - 1), min(y1, S - 1)
        if x1 <= x0 or y1 <= y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); a, b, c = p; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        w1 = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / d; w2 = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2; m = (w0 >= -.001) & (w1 >= -.001) & (w2 >= -.001)
        s = sample(im, w0 * q[0, 0] + w1 * q[1, 0] + w2 * q[2, 0], w0 * q[0, 1] + w1 * q[1, 1] + w2 * q[2, 1]); al = (s[..., 3:] * m[..., None]); col = s[..., :3] if tint is None else np.array(tint) * (.55 + .9 * s[..., :3].mean(-1, keepdims=True))
        r = dst[y0:y1 + 1, x0:x1 + 1]; r[..., :3] = r[..., :3] * (1 - al) + col * al
def clothes(folder):
    o = glob.glob(folder + '/*.obj')[0]; vt, f, u = [], [], []
    for l in open(o):
        w = l.split()
        if not w: continue
        if w[0] == 'vt': vt.append((float(w[1]), 1 - float(w[2])))
        if w[0] == 'f': k = [tuple(int(x or 0) for x in s.split('/')[:2]) for s in w[1:]]; f.append([a - 1 for a, _ in k]); u.append([b - 1 for _, b in k])
    rows, on = [], False
    for l in open(glob.glob(folder + '/*.mhclo')[0]):
        w = l.split()
        if not w or w[0].startswith('#'): continue
        if w[0] == 'verts': on = True; continue
        if on:
            try: rows.append([float(x) for x in w])
            except ValueError: on = not rows
    return np.array(vt), f, u, rows
def brows(dst, name, tint):
    d = f'{A}/eyebrows/{name}'; vt, f, u, rows = clothes(d); im = load(glob.glob(d + '/*.png')[0])
    P = np.array([sum(page(uvof[int(r[k])]) * r[3 + k] for k in range(3)) if len(r) > 6 else page(uvof[int(r[0])]) for r in rows])
    for a, b in zip(f, u):
        for k in range(1, len(a) - 1): tris(dst, np.array([P[a[0]], P[a[k]], P[a[k + 1]]]), np.array([vt[b[0]], vt[b[k]], vt[b[k + 1]]]), [[0, 1, 2]], im, tint)
def mask(tri, grow):
    m = Image.new('L', (S, S)); d = ImageDraw.Draw(m)
    for t in tri: d.polygon([tuple(p * S) for p in t], fill=255)
    return np.asarray(m.filter(ImageFilter.MaxFilter(grow) if grow > 0 else ImageFilter.MinFilter(-grow)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32) / 255
HEADMASK = mask([[page(VT[k]) for k in u] for u, g in zip(U, G) if g == 'body' and VT[u, 0].min() > .637 and .15 < VT[u, 1].min() and VT[u, 1].max() < .83 and VT[u, 0].mean() < .985 and not (VT[u, 0].mean() < .70 and abs(VT[u, 1].mean() - .5) > .3)], -5)
rng = np.random.default_rng(5)
def face(skin, eye, brow, tint, stubble=0., sat=1., gain=1., lids=.35, mul=(1, 1, 1), old=False):
    im = load(glob.glob(f'{A}/skins/{skin}.png')[0]); gx, gy = np.meshgrid((np.arange(S) + .5) / S, (np.arange(S) + .5) / S); o = np.zeros((S, S, 4), np.float32); o[..., 3] = 1
    head = gx < .52; sx, sy = (gx - .006) / K + .637, (gy - .006) / K + .178; nx, ny = (gx - .545) / K + .235, (gy - .008) / K + .02
    o[..., :3] = np.where(head[..., None], sample(im, sx, sy)[..., :3], sample(im, nx, ny)[..., :3])
    # The neck has to end in the colour the head ends in.
    a = sample(im, np.full(40, .945), np.linspace(.40, .44, 40))[:, :3].mean(0); n = sample(im, np.linspace(.3, .46, 40), np.full(40, .06))[:, :3].mean(0); o[..., :3] = np.where(head[..., None], o[..., :3], o[..., :3] * (a / n) ** .8)
    lum = o[..., :3].mean(-1, keepdims=True); o[..., :3] = (lum + (o[..., :3] - lum) * sat) * gain * np.array(mul)
    # What no part of the figure uses takes the colour of the nearest skin, so that seams stay closed.
    use = np.where(head, HEADMASK, np.clip((.2 - gy) / .02, 0, 1)) > .5; fill, w = o[..., :3] * use[..., None], use.astype(np.float32)
    acc = o[..., :3].copy(); acc[~use] = o[..., :3][use].mean(0)
    for rad in (90, 40, 18, 8, 4):
        bl = lambda c: np.asarray(Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32) / 255
        wb = bl(w); near = np.stack([bl(fill[..., i]) for i in range(3)], -1) / np.maximum(wb, .02)[..., None]; m = np.clip((wb - .03) * 12, 0, 1)[..., None] * (~use)[..., None]; acc = acc * (1 - m) + near * m
    o[..., :3] = acc
    # Shadow of a beard: chin, lip and jaw, up to the ears. The face lies on its side: the brow to the left, the chin to the right.
    if stubble:
        c = page(np.array([.84, .484]));  X = (gx - .006) / K + .637; Y = (gy - .006) / K + .178; dy = np.abs(Y - .5165); jaw = np.clip((X - (.880 + .012 * np.exp(-(dy / .02) ** 2) - np.clip(dy - .05, 0, 1) * .5)) / .03, 0, 1) * np.clip((1.0 - X) / .08, 0, 1) * np.clip((.135 - dy) / .05, 0, 1); lip = np.exp(-((X - .912) / .008) ** 2 - (dy / .02) ** 4); m = jaw * (1 - lip)
        g = rng.random((S, S)); g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))).astype(np.float32) / 255; dots = np.clip((g - .47) * 7, 0, 1); k = (m * stubble * (.35 + .65 * dots))[..., None] * head[..., None]; o[..., :3] = o[..., :3] * (1 - k) + np.array(tint) * .75 * k
    # Lashes: a dark line round the lids.
    LID = [i for i in LIDS]
    lay = Image.new('L', (S, S)); d = ImageDraw.Draw(lay)
    for loop in LID: P = [tuple(page(VT[i]) * S) for i in loop]; d.line(P + P[:1], fill=255, width=6, joint='curve')
    k = np.asarray(lay.filter(ImageFilter.GaussianBlur(2.2))).astype(np.float32)[..., None] / 255 * lids; o[..., :3] = o[..., :3] * (1 - k) + np.array([.07, .035, .025]) * k
    if brow: brows(o, brow, tint)
    # The eye, looked at head on, sits in the empty corner.
    e = load(f'{A}/eyes/materials/{eye}_eye.png'); r = np.hypot(gx - .77, gy - .62) / .19; w = r < 1.12; ex, ey = EYE[0] + (gx - .77) / .19 * EYE[2], EYE[1] + (gy - .62) / .19 * EYE[2]; s = sample(e, ex, ey)[..., :3]; grey = s.mean(-1, keepdims=True); s = grey + (s - grey) * .55; shade = np.clip(1.12 - .55 * np.clip((r - .35) / .65, 0, 1) ** 2, 0, 1)[..., None]; o[..., :3] = np.where(w[..., None], s * shade * np.array([1, .97, .94]), o[..., :3])
    im = Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((OUT, OUT), Image.LANCZOS); return im
def hair(name):
    vt, _, u, _ = clothes(f'{A}/hair/{name}'); seen = np.asarray(Image.fromarray((mask([vt[k] for k in u], 9) * 255).astype(np.uint8)).resize((OUT, OUT), Image.LANCZOS)).astype(np.float32) / 255
    im = Image.open(glob.glob(f'{A}/hair/{name}/*_diffuse.png')[0]).convert('RGBA').resize((OUT, OUT), Image.LANCZOS); a = np.asarray(im).astype(np.float32) / 255; al = a[..., 3] * np.clip(seen * 1.5, 0, 1); g = a[..., :3].mean(-1); m = (g * al).sum() / al.sum(); sd = np.sqrt((((g - m) ** 2) * al).sum() / al.sum()); g = np.clip(.56 + (g - m) / max(sd, .02) * .17, .12, 1)
    # Colour bleeds past the edge of every strand, so that small copies of the page do not grow dark hems.
    o = np.zeros((OUT, OUT, 4), np.float32); fill = np.where(al > .3, g, 0); wt = (al > .3).astype(np.float32)
    F2 = np.asarray(Image.fromarray((fill * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32); W2 = np.asarray(Image.fromarray((wt * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32); g = np.where(al > .3, g, np.where(W2 > 2, F2 / np.maximum(W2, 1), .5)); o[..., :3] = g[..., None]; o[..., 3] = al; return Image.fromarray((o * 255).astype(np.uint8), 'RGBA')
def strands():
    """Locks for beards, brushes and tails: roots at the top, thinning to points."""
    n = OUT * 2; g = Image.new('L', (n, n), 120); a = Image.new('L', (n, n), 0); dg, da = ImageDraw.Draw(g), ImageDraw.Draw(a)
    for i in range(900):
        x = rng.random() * n; l = n * (.45 + .53 * rng.random() ** .6); w = rng.uniform(3, 9); bend = rng.normal(0, 26); tone = int(np.clip(rng.normal(142, 34), 40, 250)); k = 22; P = [(x + bend * (t / k) ** 2 + 6 * np.sin(t * .4 + i), l * t / k) for t in range(k + 1)]
        for t in range(k): ww = max(1, int(w * (1 - (t / k) ** 1.6))); dg.line([P[t], P[t + 1]], fill=tone, width=ww + 1); da.line([P[t], P[t + 1]], fill=255, width=ww)
    g, a = g.resize((OUT, OUT), Image.LANCZOS), a.resize((OUT, OUT), Image.LANCZOS); return Image.merge('RGBA', (g, g, g, a))
LIDS, EYE = mhload.lids(F, G, U, VT), (float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]))
if __name__ == '__main__':
    P = Image.new('RGBA', (2048, 2048)); W = 'middleage_caucasian_male/middleage_lightskinned_male_diffuse'
    faces = [face('middleage_caucasian_male/*', 'grey', 'eyebrow009', (.17, .10, .065), .6), face('young_caucasian_male/*', 'blue', 'eyebrow001', (.24, .16, .10), .25), face('old_caucasian_male/*', 'ice', 'eyebrow012', (.55, .53, .50), .3, sat=.8, gain=.95), face('young_caucasian_female/*', 'green', 'eyebrow002', (.26, .13, .07), 0, lids=.75),
             face('middleage_african_male/*', 'brown', 'eyebrow008', (.05, .035, .03), .5, gain=1.15), face('old_caucasian_female/*', 'brown', 'eyebrow010', (.5, .47, .43), 0, sat=.85), face('middleage_caucasian_female/*', 'brown', 'eyebrow003', (.12, .075, .05), 0, lids=.6), face('old_caucasian_male/*', 'ice', None, (0, 0, 0), 0, sat=.0, gain=1.0, lids=.95)]
    tiles = faces + [hair('short02'), hair('short04'), hair('long01'), hair('ponytail01'), hair('braid01'), hair('bob02'), strands(), hair('short01')]
    for i, t in enumerate(tiles): P.paste(t, (i % 4 * 512, i // 4 * 512))
    P.save(sys.argv[2], quality=82, method=6, exact=True, alpha_quality=80); print(os.path.getsize(sys.argv[2]))
