"""Lettura di OpenStreetMap e calcolo del percorso tra i punti di un tracciato.

Il percorso rispetta i sensi unici e scarta le strade private o vietate.
"""
import heapq, math
import xml.etree.ElementTree as ET
from collections import defaultdict

DRIVABLE = {'motorway','trunk','primary','secondary','tertiary','unclassified','residential',
            'living_street','service','motorway_link','trunk_link','primary_link',
            'secondary_link','tertiary_link','road'}
# strade dove si passa solo se serve: pesano di più nel calcolo del percorso
COSTO = {'service': 3.0, 'living_street': 1.5, 'motorway': 0.9, 'trunk': 0.9}


class Proiezione:
    def __init__(self, lat0):
        self.kx = math.cos(math.radians(lat0)) * 111195.0
        self.ky = 111195.0

    def xy(self, lat, lon):
        return (lon * self.kx, lat * self.ky)


def carica(osm_path, proj):
    root = ET.parse(osm_path).getroot()
    nodes, ntags = {}, {}
    for n in root.iter('node'):
        nodes[n.get('id')] = proj.xy(float(n.get('lat')), float(n.get('lon')))
        t = {x.get('k'): x.get('v') for x in n.iter('tag')}
        if t: ntags[n.get('id')] = t
    ways = []
    for w in root.iter('way'):
        t = {x.get('k'): x.get('v') for x in w.iter('tag')}
        refs = [nd.get('ref') for nd in w.iter('nd') if nd.get('ref') in nodes]
        if len(refs) >= 2: ways.append((w.get('id'), t, refs))
    wayref = {wid: refs for wid, t, refs in ways}
    for rel in root.iter('relation'):
        t = {x.get('k'): x.get('v') for x in rel.iter('tag')}
        if t.get('type') != 'multipolygon': continue
        for m in rel.iter('member'):
            if m.get('type') == 'way' and m.get('role') == 'outer' and m.get('ref') in wayref:
                ways.append(('r' + rel.get('id'), t, wayref[m.get('ref')]))
    return root, nodes, ntags, ways


def carrabile(t):
    if t.get('highway') not in DRIVABLE: return False
    for k in ('access', 'motor_vehicle', 'motorcar', 'vehicle'):
        if t.get(k) in ('no', 'private', 'agricultural', 'forestry'): return False
    return True


def senso(t):
    """+1 solo avanti, -1 solo indietro, 0 doppio senso"""
    ow = t.get('oneway')
    if ow in ('yes', 'true', '1'): return 1
    if ow == '-1': return -1
    if ow == 'no': return 0
    if t.get('junction') in ('roundabout', 'circular') or t.get('highway') in ('motorway', 'motorway_link'): return 1
    return 0


def grafo(nodes, ways):
    g = defaultdict(list)
    for wid, t, refs in ways:
        if not carrabile(t): continue
        k = COSTO.get(t['highway'], 1.0); s = senso(t)
        for a, b in zip(refs, refs[1:]):
            d = math.dist(nodes[a], nodes[b])
            if s >= 0: g[a].append((b, d * k))
            if s <= 0: g[b].append((a, d * k))
    return g


def aggancia(p, nodes, g):
    best = None
    for a in g:
        for b, _ in g[a]:
            A, B = nodes[a], nodes[b]
            dx, dy = B[0]-A[0], B[1]-A[1]; L = dx*dx + dy*dy
            t = 0 if L == 0 else max(0, min(1, ((p[0]-A[0])*dx + (p[1]-A[1])*dy) / L))
            dd = math.hypot(p[0]-A[0]-t*dx, p[1]-A[1]-t*dy)
            if best is None or dd < best[0]: best = (dd, a if t < .5 else b)
    return best


def dijkstra(g, s, t):
    D = {s: 0}; prev = {}; pq = [(0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == t: break
        if d > D[u]: continue
        for v, w in g[u]:
            if d + w < D.get(v, 1e18): D[v] = d + w; prev[v] = u; heapq.heappush(pq, (d + w, v))
    if t not in D: raise SystemExit(f'Nessun percorso carrabile da {s} a {t}: controlla sensi unici e punti')
    p = [t]
    while p[-1] != s: p.append(prev[p[-1]])
    return p[::-1]


VIRTUALI = {}   # nodo virtuale (punto agganciato a metà strada) -> (a, b) del tratto vero


def candidati(p, nodes, g, extra=12.0, k=8):
    """proiezioni del punto sui tratti vicini: la più vicina e quelle entro `extra` metri in più"""
    best = []; seen = set()
    for a in g:
        for b, w in g[a]:
            key = frozenset((a, b))
            if key in seen: continue
            seen.add(key)
            A, B = nodes[a], nodes[b]
            dx, dy = B[0]-A[0], B[1]-A[1]; L = dx*dx + dy*dy
            t = 0 if L == 0 else max(0, min(1, ((p[0]-A[0])*dx + (p[1]-A[1])*dy) / L))
            q = (A[0] + t*dx, A[1] + t*dy)
            best.append((math.dist(p, q), a, b, t, q))
    best.sort(key=lambda x: x[0])
    d0 = best[0][0]
    return [c for c in best[:k] if c[0] <= d0 + extra]


def dijkstra_tutti(g, s):
    D = {s: 0}; prev = {}; pq = [(0, s)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > D[u]: continue
        for v, w in g[u]:
            if d + w < D.get(v, 1e18): D[v] = d + w; prev[v] = u; heapq.heappush(pq, (d + w, v))
    return D, prev


def percorso(punti_xy, nodes, g):
    """Aggancia ogni punto alla strada (anche a metà di un tratto) scegliendo, tra i tratti vicini,
    la combinazione che rende il percorso più corto: così non si finisce sulla carreggiata sbagliata."""
    g2 = defaultdict(list, {k: list(v) for k, v in g.items()})
    cands = []
    for i, p in enumerate(punti_xy):
        cs = {}
        for j, (d, a, b, t, q) in enumerate(candidati(p, nodes, g)):
            v = f'v{i}_{j}'; nodes[v] = q; VIRTUALI[v] = (a, b)
            for x, y, frac in ((a, b, t), (b, a, 1 - t)):
                for n, (yy, w) in enumerate(g[x]):
                    if yy == y:
                        g2[x].append((v, w * frac)); g2[v].append((y, w * (1 - frac)))
            cs[v] = d
        cands.append(cs)
    cost = {n: d * 3 for n, d in cands[0].items()}   # allontanarsi dal punto costa
    back, trees = [], {}
    for i in range(1, len(cands)):
        new, bk = {}, {}
        for a in cost:
            if a not in trees: trees[a] = dijkstra_tutti(g2, a)
            D, _ = trees[a]
            for b, db in cands[i].items():
                if b not in D: continue
                c = cost[a] + D[b] + db * 3
                if c < new.get(b, 1e18): new[b] = c; bk[b] = a
        if not new: raise SystemExit(f'Nessun percorso carrabile verso il punto {i + 1}: controlla sensi unici e punti')
        cost = new; back.append(bk)
    keys = [min(cost, key=cost.get)]
    for bk in reversed(back): keys.append(bk[keys[-1]])
    keys.reverse()
    rn = [keys[0]]
    for a, b in zip(keys, keys[1:]):
        _, prev = trees[a]
        p = [b]
        while p[-1] != a: p.append(prev[p[-1]])
        rn += p[::-1][1:]
    snaps = [round(math.dist(nodes[k], q), 1) for k, q in zip(keys, punti_xy)]
    return rn, snaps


def tratti_veri(rn):
    """coppie di nodi OSM percorse (i nodi virtuali sono sostituiti dal tratto che li contiene)"""
    out = set()
    for a, b in zip(rn, rn[1:]):
        if a in VIRTUALI and b in VIRTUALI: out.add(frozenset(VIRTUALI[a]))
        elif a in VIRTUALI: out.add(frozenset(VIRTUALI[a]))
        elif b in VIRTUALI: out.add(frozenset(VIRTUALI[b]))
        else: out.add(frozenset((a, b)))
    return out
