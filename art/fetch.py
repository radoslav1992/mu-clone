"""Downloads CC0 models of Poly Haven at their smallest size, only what is needed (shape, colour, occlusion)."""
import json, sys, os, urllib.request, concurrent.futures as cf
OUT=sys.argv[1]; UA={'User-Agent':'model-fetch/1.0'}
def get(u,t=60): return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=t).read()
def one(n):
    try:
        d=os.path.join(OUT,n); 
        if os.path.exists(d+'/ok'): return n,'have'
        j=json.loads(get(f'https://api.polyhaven.com/files/{n}'))['gltf']['1k']['gltf']; os.makedirs(d+'/textures',exist_ok=True); tot=0
        for p,u in [(f'{n}.gltf',j['url'])]+[(k,v['url']) for k,v in j['include'].items()]:
            if not u.startswith('https://dl.polyhaven.org/') or '..' in p: raise ValueError(u)
            b=get(u); tot+=len(b); q=os.path.join(d,p); os.makedirs(os.path.dirname(q),exist_ok=True); open(q,'wb').write(b)
        open(d+'/ok','w').write(''); return n,tot//1024
    except Exception as e: return n,'FAIL '+str(e)[:80]
with cf.ThreadPoolExecutor(12) as ex:
    for r in ex.map(one,sys.argv[2:]): print(*r)
