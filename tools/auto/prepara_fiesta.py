"""Fiesta ST 2013 (Ddiaz Design, CC BY-NC-SA 4.0) per il gioco.

Uso: python3 -I tools/auto/prepara_fiesta.py <2013_ford_fiesta_st.glb da Sketchfab> client-babylon/public/auto/fiesta.glb

- Il volante nel modello è fuso nel pezzo dell'interno, ma è un gruppo di triangoli staccato dal resto: lo si trova
  (davanti al posto di guida, grande meno di 70 cm), si cerca il piano della corona e si mettono corona, razze e
  mozzo in un pezzo suo, 'fiesta_volante', che il gioco fa girare con lo sterzo. Il piantone resta nell'interno.
- La carrozzeria diventa blu notte (sRGB #1f2d4d, come il Deep Impact Blue della Ford).
"""
import copy, json, os, struct, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glbtool as T

LUNGHEZZA = 3.98   # metri: per misurare in metri un modello in scala qualsiasi
SLAB = 0.07        # spessore della corona lungo l'asse del piantone
VERNICE, BLU_NOTTE = 'fiestaphong3SG1', (0x1f, 0x2d, 0x4d)


def isole(P, I):
    """etichetta di gruppo collegato per ogni vertice (vertici nella stessa posizione contano come uno)"""
    key = np.round(P / 1e-4).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    par = np.arange(inv.max() + 1)
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in I.reshape(-1, 3):
        a = f(inv[t[0]]); par[f(inv[t[1]])] = a; par[f(inv[t[2]])] = a
    root = np.array([f(x) for x in range(len(par))])
    return root[inv]


def asse_corona(q):
    """la direzione del piantone: quella per cui la fetta in fondo al volante contiene più punti lontani dal centro"""
    bd, bs = None, -1
    for th in np.linspace(0, np.pi / 2, 46):
        for ph in np.linspace(0, 2 * np.pi, 120, endpoint=False):
            for d in (1, -1):
                d = d * np.array([np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)])
                t = q @ d; s_ = q[t > t.max() - SLAB]
                if len(s_) < 10: continue
                e = s_ - s_.mean(0); r = np.linalg.norm(e - np.outer(e @ d, d), axis=1)
                score = (r > 0.13).sum()
                if score > bs: bs, bd = score, d
    return bd


def main(src, out):
    g, buf = T.load(src)
    ms = T.meshes(g, buf)
    allp = np.vstack([m[3] for m in ms]); lo0, hi0 = allp.min(0), allp.max(0)
    k = LUNGHEZZA / (hi0 - lo0).max(); c = (lo0 + hi0) / 2
    name, node, _, P, prim = next(m for m in ms if 'Interior' in m[0])
    I = T.acc(g, buf, prim['indices']).ravel(); lab = isole(P, I); Q = (P - c) * k
    cand = []
    for l in np.unique(lab):
        q = Q[lab == l]; lo, hi = q.min(0), q.max(0); m = (lo + hi) / 2
        if len(q) > 30 and abs(abs(m[0]) - 0.36) < 0.15 and -0.1 < m[2] < 0.9 and (hi - lo).max() < 0.7: cand.append(l)
    if len(cand) != 1: sys.exit(f'volante non trovato con certezza ({len(cand)} candidati)')
    sel = lab == cand[0]; ax = asse_corona(Q[sel])
    rim = sel & (Q @ ax > (Q[sel] @ ax).max() - SLAB)
    tri = I.reshape(-1, 3); keep = rim[tri].all(1)
    print(f'volante: {sel.sum()} vertici, corona {rim.sum()}, {keep.sum()} triangoli, asse {ax.round(2)}', file=sys.stderr)

    def add_indices(idx):
        while len(buf) % 4: buf.append(0)
        off = len(buf); data = np.asarray(idx, np.uint32).ravel(); buf.extend(data.tobytes())
        g['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': data.nbytes, 'target': 34963})
        g['accessors'].append({'bufferView': len(g['bufferViews']) - 1, 'componentType': 5125, 'count': int(data.size),
                               'type': 'SCALAR', 'min': [int(data.min())], 'max': [int(data.max())]})
        return len(g['accessors']) - 1

    def add_attr(i_acc, used):
        # una copia dell'attributo con i soli vertici del volante: se il pezzo usasse la lista di tutto
        # l'interno, il gioco ne conterebbe tutti i vertici e sbaglierebbe centro e asse del volante
        a = g['accessors'][i_acc]; data = T.acc(g, buf, i_acc)[used]
        while len(buf) % 4: buf.append(0)
        off = len(buf); buf.extend(np.ascontiguousarray(data).tobytes())
        g['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': data.nbytes, 'target': 34962})
        na = {k_: v for k_, v in a.items() if k_ in ('componentType', 'type', 'normalized')}
        na.update(bufferView=len(g['bufferViews']) - 1, count=int(len(data)))
        if a['type'] == 'VEC3' and 'min' in a:
            na['min'] = data.min(0).astype(float).tolist(); na['max'] = data.max(0).astype(float).tolist()
        g['accessors'].append(na)
        return len(g['accessors']) - 1

    wtri = tri[keep]; used = np.unique(wtri); remap = np.full(int(tri.max()) + 1, -1); remap[used] = np.arange(len(used))
    wprim = copy.deepcopy(prim)
    wprim['attributes'] = {name_: add_attr(i_acc, used) for name_, i_acc in prim['attributes'].items()}
    prim['indices'] = add_indices(tri[~keep]); wprim['indices'] = add_indices(remap[wtri])
    g['meshes'].append({'name': 'fiesta_volante', 'primitives': [wprim]})
    wnode = {k_: v for k_, v in g['nodes'][node].items() if k_ in ('matrix', 'translation', 'rotation', 'scale')}
    wnode.update(name='fiesta_volante', mesh=len(g['meshes']) - 1)
    g['nodes'].append(wnode)
    par = next(i for i, n in enumerate(g['nodes']) if node in n.get('children', []))
    g['nodes'][par]['children'].append(len(g['nodes']) - 1)

    lin = lambda v: (v / 255) / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4
    paint = next(m for m in g['materials'] if m['name'] == VERNICE)
    paint['pbrMetallicRoughness']['baseColorFactor'] = [round(lin(v), 5) for v in BLU_NOTTE] + [1.0]

    while len(buf) % 4: buf.append(0)
    g['buffers'][0]['byteLength'] = len(buf)
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(bytes(buf))
    print('scritto', out, file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
