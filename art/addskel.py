"""Adds the fitted skeleton to the body file, as one more part of the body it was fitted to."""
import sys, json, struct, gzip, numpy as np
src, who, skel, dst = sys.argv[1:5]; z = np.load(skel); b = open(src, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; meta = json.loads(b[4:4 + n]); blob = bytearray(b[4 + n:])
if 'skeleton' in meta['regions']: raise SystemExit('already there')
def put(a, dt):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(np.asarray(a).astype(dt).tobytes()); return o
w = np.round(z['w'] / z['w'].sum(1, keepdims=True) * 255); N = len(z['pos'])
meta['regions']['skeleton'] = dict(n=N, f=len(z['idx']), idx=put(z['idx'], np.uint16), uv=put(np.zeros((N, 2)), np.uint16), bone=put(z['bone'], np.uint8), weight=put(w, np.uint8))
meta['bodies'][who]['parts']['skeleton'] = [put((z['pos'] + 1.5) / 3.5 * 65535, np.uint16), put(np.round(z['nor'] * 127), np.int8)]
h = json.dumps(meta, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(dst, 'wb').write(gzip.compress(struct.pack('<I', len(h)) + h + bytes(blob), 9, mtime=0)); print(len(h), len(blob))
