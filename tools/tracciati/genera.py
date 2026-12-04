"""Genera la scena 3D di un tracciato da OpenStreetMap e dalle quote del terreno.

Uso: python3 genera.py <cartella-tracciato>
Legge tracciato.json, osm.xml, dem.json. Scrive il tracciato del gioco in
games/cronoscalata/public/tracciati/<cartella>.json e aggiorna indice.json lì accanto.
"""
import base64, gzip, hashlib, json, math, os, sys
from collections import defaultdict
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from percorso import Proiezione, carica, grafo, percorso, carrabile, tratti_veri, DRIVABLE

D = sys.argv[1]
cfg = json.load(open(os.path.join(D, 'tracciato.json')))
dem = json.load(open(os.path.join(D, 'dem.json')))

CORR = 38      # metri di mondo ai lati del percorso
MARGIN = 45    # margine della griglia attorno al percorso
BLEND = 7      # metri di raccordo tra strada e terreno
FLOOR = 3      # altezza di un piano
LAYER_H = 7    # altezza di un livello di viadotto

# ---------- proiezione e OSM ----------
LAT0 = sum(p[0] for p in cfg['punti']) / len(cfg['punti'])
proj = Proiezione(LAT0)
KX, KY = proj.kx, proj.ky
xy = proj.xy
root, nodes, ntags, ways = carica(os.path.join(D, 'osm.xml'), proj)
FOOT = {'pedestrian','footway','steps','path','cycleway','track'}

# ---------- percorso ----------
graph = grafo(nodes, ways)
route_nodes, snap_d = percorso([xy(*p) for p in cfg['punti']], nodes, graph)
route_edges = tratti_veri(route_nodes)
route = [nodes[n] for n in route_nodes]
print('aggancio punti (m):', snap_d, file=sys.stderr)

# ---------- griglia ----------
X0 = min(p[0] for p in route) - MARGIN; X1 = max(p[0] for p in route) + MARGIN
Y0 = min(p[1] for p in route) - MARGIN; Y1 = max(p[1] for p in route) + MARGIN
W, H = int(X1 - X0) + 1, int(Y1 - Y0) + 1
def px(p): return (p[0] - X0, Y1 - p[1])          # colonna, riga (riga 0 = nord)
print('griglia', W, 'x', H, file=sys.stderr)

# quote: bilineare sulla griglia DEM
Z = np.array(dem['z'], dtype=np.float64).reshape(dem['ny'], dem['nx'])
def dem_at(cols, rows):
    x = X0 + np.asarray(cols, dtype=np.float64) + .5
    y = Y1 - np.asarray(rows, dtype=np.float64) - .5
    fi = (x / KX - dem['lon0']) / dem['dlon']; fj = (y / KY - dem['lat0']) / dem['dlat']
    i0 = np.clip(np.floor(fi).astype(int), 0, dem['nx'] - 2); j0 = np.clip(np.floor(fj).astype(int), 0, dem['ny'] - 2)
    u = np.clip(fi - i0, 0, 1); v = np.clip(fj - j0, 0, 1)
    return (Z[j0, i0] * (1-u) * (1-v) + Z[j0, i0+1] * u * (1-v) + Z[j0+1, i0] * (1-u) * v + Z[j0+1, i0+1] * u * v)
rr, cc = np.mgrid[0:H, 0:W]
ground = dem_at(cc, rr)
dem0 = ground.copy()

def img(mode='L', v=0): return Image.new(mode, (W, H), v)
def arr(im): return np.array(im)

# ---------- materiali ----------
# 1 prato, 2 asfalto, 3 marciapiede, 5 acqua, 6 bosco, 7 selciato, 8 terra, 9 scale, 10 città
M_GRASS, M_ASPH, M_WALK, M_WATER, M_WOOD, M_PAVED, M_DIRT, M_STEPS = 1, 2, 3, 5, 6, 7, 8, 9
mat = np.full((H, W), M_GRASS, np.uint8)

def poly(refs): return [px(nodes[r]) for r in refs]
LAND = {'forest': M_WOOD, 'wood': M_WOOD, 'scrub': M_WOOD,
        'grass': M_GRASS, 'meadow': M_GRASS, 'park': M_GRASS, 'garden': M_GRASS,
        'parking': M_PAVED, 'pitch': M_GRASS, 'playground': M_PAVED, 'school': M_PAVED,
        'cemetery': M_GRASS, 'railway': M_DIRT, 'construction': M_DIRT}
im = img(); dr = ImageDraw.Draw(im)
for wid, t, refs in ways:
    k = t.get('landuse') or t.get('natural') or t.get('leisure') or t.get('amenity')
    if k in LAND and refs[0] == refs[-1] and len(refs) >= 4 and 'building' not in t:
        dr.polygon(poly(refs), fill=LAND[k])
la = arr(im); mat[la > 0] = la[la > 0]

# acqua
im = img(); dr = ImageDraw.Draw(im)
for wid, t, refs in ways:
    if t.get('waterway') in ('stream', 'river', 'canal', 'ditch') and not t.get('tunnel') and t.get('layer', '0')[:1] != '-':
        dr.line(poly(refs), fill=1, width=6 if t['waterway'] == 'river' else 3, joint='curve')
    if t.get('natural') == 'water' and refs[0] == refs[-1]:
        dr.polygon(poly(refs), fill=1)
water = arr(im) > 0

# ---------- strade: quota lungo l'asse e raccordo col terreno ----------
WIDTH = {'primary': 8, 'secondary': 7, 'tertiary': 6, 'unclassified': 5, 'residential': 5,
         'living_street': 4, 'service': 3.5, 'pedestrian': 4, 'footway': 2, 'path': 1.5,
         'steps': 2, 'cycleway': 2, 'track': 3}
def width_of(t):
    try: return float(t['width'])
    except Exception: pass
    try: return int(t['lanes']) * 3.0
    except Exception: pass
    return WIDTH.get(t.get('highway'), 4)

def layer(t):
    try: return int(float(t.get('layer', '0').split(';')[0]))
    except Exception: return 0
def is_tunnel(t): return t.get('tunnel') in ('yes', 'building_passage', 'culvert') or layer(t) < 0
def is_bridge(t): return (t.get('bridge') not in (None, 'no')) or (layer(t) > 0 and not t.get('tunnel'))

# nodi che toccano terra: appartengono a una strada né ponte né galleria
ground_nodes = set()
for wid, t, refs in ways:
    if t.get('highway') and not is_tunnel(t) and not is_bridge(t): ground_nodes.update(refs)

def node_dem(n):
    c, r_ = px(nodes[n]); return float(dem_at([c], [r_])[0])

roads = []
for wid, t, refs in ways:
    hw = t.get('highway')
    if hw not in DRIVABLE and hw not in FOOT: continue
    tunnel, bridge = is_tunnel(t), is_bridge(t)
    if (tunnel or bridge) and hw not in DRIVABLE: continue
    if hw in DRIVABLE and not carrabile(t) and not any(frozenset(e) in route_edges for e in zip(refs, refs[1:])):
        pass  # strade private: si disegnano comunque, ma non entrano nel percorso
    pts = [nodes[r] for r in refs]
    # punti ogni ~2 m
    dense = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.dist(a, b) / 2))
        dense += [(a[0] + (b[0]-a[0]) * k / n, a[1] + (b[1]-a[1]) * k / n) for k in range(1, n + 1)]
    P = np.array([px(p) for p in dense])
    z = dem_at(P[:, 0], P[:, 1])
    # lisciatura lungo la strada, estremi fissi (così le strade si incontrano alla stessa quota)
    if tunnel or bridge:
        # quota dei nodi: a terra dove toccano una strada normale, altrimenti interpolata
        # (galleria) o sopra il terreno (viadotto senza appoggi)
        known = {}
        for k, r in enumerate(refs):
            if r in ground_nodes: known[k] = node_dem(r)
        if not known:
            known = {0: node_dem(refs[0]) + (LAYER_H * max(1, layer(t)) if bridge else 0),
                     len(refs) - 1: node_dem(refs[-1]) + (LAYER_H * max(1, layer(t)) if bridge else 0)}
        elif bridge:
            for k in (0, len(refs) - 1):
                if k not in known: known[k] = node_dem(refs[k]) + LAYER_H * max(1, layer(t))
        ks = sorted(known)
        nz = np.interp(range(len(refs)), ks, [known[k] for k in ks])
        # distanza lungo la via di ogni nodo e di ogni punto denso, per interpolare
        cum_n = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(pts, pts[1:])])])
        cum_d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
        z = np.interp(cum_d, cum_n, nz)
    elif len(z) > 4:
        k = 6
        zp = np.pad(z, k, mode='edge'); zs = np.convolve(zp, np.ones(2*k+1) / (2*k+1), mode='valid')
        ramp = np.minimum(np.arange(len(z)), np.arange(len(z))[::-1]) / k
        a = np.clip(ramp, 0, 1); z = z * (1 - a) + zs * a
    on_route = any(frozenset(e) in route_edges for e in zip(refs, refs[1:]))
    roads.append({'P': P, 'z': z, 'w': width_of(t), 'hw': hw, 'route': on_route,
                  'foot': hw in FOOT, 'steps': hw == 'steps',
                  'walk': t.get('sidewalk') in ('both', 'left', 'right') and hw in DRIVABLE,
                  'bridge': bridge, 'tunnel': tunnel})
tunnels = [r for r in roads if r['tunnel']]
bridges = [r for r in roads if r['bridge'] and not r['tunnel']]
roads = [r for r in roads if not r['tunnel'] and not r['bridge']]
roads.sort(key=lambda r: (r['route'], not r['foot'], r['w']))  # il percorso disegnato per ultimo

dist = np.full((H, W), 255, np.uint8)
rh = np.zeros((H, W), np.float32)
rkind = np.zeros((H, W), np.uint8)  # 1 carrabile, 2 pedonale, 3 scale, 4 percorso
for k in range(BLEND, -1, -1):
    hi = img('F'); mk = img(); dh = ImageDraw.Draw(hi); dm = ImageDraw.Draw(mk)
    for r in roads:
        w = r['w'] + 2 * k
        kind = 4 if r['route'] else 3 if r['steps'] else 2 if r['foot'] else 1
        for i in range(len(r['P']) - 1):
            a, b = tuple(r['P'][i]), tuple(r['P'][i+1]); h = float((r['z'][i] + r['z'][i+1]) / 2)
            dh.line([a, b], fill=h, width=max(1, int(round(w))))
            dm.line([a, b], fill=kind, width=max(1, int(round(w))))
            rad = w / 2
            dh.ellipse((b[0]-rad, b[1]-rad, b[0]+rad, b[1]+rad), fill=h)
            dm.ellipse((b[0]-rad, b[1]-rad, b[0]+rad, b[1]+rad), fill=kind)
    m = arr(mk) > 0
    dist[m] = k; rh[m] = arr(hi)[m]
    if k == 0: rkind[m] = arr(mk)[m]

# marciapiedi: fascia di 1.5 m oltre il bordo delle strade che li hanno (o del percorso in zona edificata)
im = img(); dr = ImageDraw.Draw(im)
for r in roads:
    if r['walk']:
        for i in range(len(r['P']) - 1):
            dr.line([tuple(r['P'][i]), tuple(r['P'][i+1])], fill=1, width=int(round(r['w'] + 3)))
walk = (arr(im) > 0) & (dist > 0)

road = dist == 0
mat[road & np.isin(rkind, (1, 4))] = M_ASPH
mat[road & (rkind == 2)] = M_PAVED
mat[road & (rkind == 3)] = M_STEPS
mat[walk] = M_WALK
mat[water & ~road] = M_WATER

# ---------- palazzi ----------
PALETTE = ['#d9a441', '#d98c7a', '#e8cf8a', '#e0a383', '#efe3c8', '#c9b68f', '#b5543c', '#ece8e0', '#e6b98a', '#c97f5f']
NAMED = {'white': '#ece8e0', 'yellow': '#e8cf8a', 'orange': '#e0a050', 'red': '#b5543c', 'pink': '#e0a0a0',
         'grey': '#a8a8a8', 'gray': '#a8a8a8', 'beige': '#e6d3b0', 'brown': '#8a5a3a', 'cream': '#efe3c8'}
ROOFS = ['#5d6066', '#6b6e74', '#a4553a', '#5d6066']
def hval(s, n): return int(hashlib.md5(s.encode()).hexdigest(), 16) % n

blds = []
for wid, t, refs in ways:
    if 'building' not in t or refs[0] != refs[-1] or len(refs) < 4: continue
    if t.get('building') in ('roof', 'carport') or t.get('layer', '0').startswith('-'): continue
    pl = poly(refs)
    xs = [p[0] for p in pl]; ys = [p[1] for p in pl]
    if max(xs) < 0 or min(xs) > W or max(ys) < 0 or min(ys) > H: continue
    area = 0.5 * abs(sum(a[0]*b[1] - b[0]*a[1] for a, b in zip(pl, pl[1:])))
    bt = t.get('building')
    if t.get('height'):
        try: hgt = float(t['height'].split()[0])
        except Exception: hgt = None
    else: hgt = None
    if hgt is None:
        try: lv = int(float(t['building:levels']))
        except Exception:
            if bt in ('garage', 'garages', 'shed', 'hut', 'kiosk'): lv = 1
            elif bt in ('industrial', 'warehouse', 'retail'): lv = 2
            elif area < 60: lv = 2
            elif area < 180: lv = 3 + hval(wid, 2)
            elif area < 500: lv = 4 + hval(wid, 2)
            else: lv = 5 + hval(wid, 2)
        hgt = lv * FLOOR + (6 if bt in ('church', 'chapel') or t.get('amenity') == 'place_of_worship' else 0)
    col = t.get('building:colour', '').lower()
    col = col if col.startswith('#') and len(col) == 7 else NAMED.get(col, PALETTE[hval(wid, len(PALETTE))])
    roof = t.get('roof:colour', '').lower()
    roof = roof if roof.startswith('#') and len(roof) == 7 else NAMED.get(roof, ROOFS[hval(wid + 'r', len(ROOFS))])
    blds.append({'id': wid, 'h': int(round(hgt)), 'c': col, 'r': roof, 'poly': pl,
                 'st': hval(wid + 's', 4),
                 'name': t.get('name') or ' '.join(filter(None, [t.get('addr:street'), t.get('addr:housenumber')]))})
# ---------- scena "realistica": dati vettoriali ----------
# terreno: la strada è una striscia a parte, quindi il terreno sta un filo sotto la strada
# e resta in piano per 2 m oltre il bordo, poi si raccorda.
tt_ = np.clip((dist.astype(np.float32) - 2) / (BLEND - 1), 0, 1)
gs = np.where(dist <= BLEND, rh * (1 - tt_) + dem0 * tt_, dem0)
gs = np.where(dist == 0, rh - 0.3, np.where(dist <= 2, rh - 0.06, gs))
SB = math.floor(float(gs.min())) - 1
STEP = 2
hs = gs[::STEP, ::STEP]; ms = mat[::STEP, ::STEP]
allb = img(); dr = ImageDraw.Draw(allb)
for b in blds: dr.polygon(b['poly'], fill=1)
allb = arr(allb) > 0
# in città il suolo non è un prato: dove i palazzi sono fitti e OSM non dice altro, è pavimentato
def box_mean(a, r):
    c = np.pad(a.astype(np.float32), ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    H_, W_ = a.shape
    y0 = np.clip(np.arange(H_) - r, 0, H_); y1 = np.clip(np.arange(H_) + r + 1, 0, H_)
    x0 = np.clip(np.arange(W_) - r, 0, W_); x1 = np.clip(np.arange(W_) + r + 1, 0, W_)
    S_ = c[y1][:, x1] - c[y0][:, x1] - c[y1][:, x0] + c[y0][:, x0]
    return S_ / ((y1 - y0)[:, None] * (x1 - x0)[None, :])
M_URBAN = 10
urban = (box_mean(allb, 18) > 0.17) & (la == 0) & (mat == M_GRASS)
mat[urban] = M_URBAN
ms = mat[::STEP, ::STEP]

def side_flags(r):
    """per ogni punto della strada: c'è un palazzo vicino a sinistra / a destra?"""
    P = r['P']; out = []
    for i in range(len(P)):
        a = P[max(0, i-1)]; b = P[min(len(P)-1, i+1)]
        dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1
        nx_, ny_ = -dy / L, dx / L
        f = []
        for sgn in (1, -1):
            hit = False
            for d in (1.5, 3, 4.5, 6):
                o = r['w'] / 2 + d
                c = int(P[i][0] + sgn * nx_ * o); rr_ = int(P[i][1] + sgn * ny_ * o)
                if 0 <= c < W and 0 <= rr_ < H and allb[rr_, c]: hit = True; break
            f.append(hit)
        out.append(f)
    # tolgo i pezzetti isolati
    for k in (0, 1):
        v = [o[k] for o in out]
        for i in range(len(v)):
            win = v[max(0, i-3): i+4]
            out[i][k] = sum(win) >= 3
    return out

sroads = []
for r in roads + tunnels + bridges:
    kind = 'route' if r['route'] else 'steps' if r['steps'] else 'foot' if r['foot'] else 'car'
    fl = side_flags(r) if kind in ('route', 'car') and r['w'] >= 4 and not r['tunnel'] and not r['bridge'] else None
    sroads.append({'k': kind, 'w': r['w'],
                   'p': [[round(float(x), 2), round(float(y), 2), round(float(z) - SB, 2)] for (x, y), z in zip(r['P'], r['z'])],
                   'sw': [[int(a), int(b)] for a, b in fl] if fl else None, 'tn': int(r['tunnel']), 'br': int(r['bridge'])})

# buco nel terreno dove passano le gallerie (lo copre il tunnel)
im = img(); dr = ImageDraw.Draw(im)
for r in tunnels:
    dr.line([tuple(q) for q in r['P']], fill=1, width=int(round(r['w'] + 3)))
hole = (arr(im) > 0)[::STEP, ::STEP]

swater = []
for wid, t, refs in ways:
    if t.get('waterway') in ('stream', 'river', 'canal', 'ditch') and not t.get('tunnel') and t.get('layer', '0')[:1] != '-':
        swater.append({'w': 6 if t['waterway'] == 'river' else 2.5, 'p': [[round(x, 2), round(y, 2)] for x, y in poly(refs)]})

rng2 = np.random.default_rng(11)
stree = []
for nid, t in ntags.items():
    if t.get('natural') == 'tree':
        c, r_ = px(nodes[nid])
        if 0 <= c < W and 0 <= r_ < H: stree.append([round(c, 1), round(r_, 1)])
free = (dist > 2) & ~allb & ~water
for m_, dens in (((mat == M_WOOD) & free, 1 / 28), ((mat == M_GRASS) & free & (dist > 4), 1 / 260)):
    cand = np.argwhere(m_)
    pick = cand[rng2.random(len(cand)) < dens]
    stree += [[int(c) + round(float(rng2.random()), 2), int(r_) + round(float(rng2.random()), 2)] for r_, c in pick]

# quota del percorso: dalla strada (anche in galleria), non dal terreno
RR = [r for r in roads + tunnels + bridges if r['route']]
RP = np.concatenate([r['P'] for r in RR]); RZ = np.concatenate([r['z'] for r in RR])
RW = np.concatenate([np.full(len(r['P']), r['w']) for r in RR])
sroute = []
for p in route:
    c, r_ = px(p)
    k = int(np.argmin((RP[:, 0] - c) ** 2 + (RP[:, 1] - r_) ** 2))
    sroute.append([round(c, 2), round(r_, 2), round(float(RZ[k]) - SB, 2), float(RW[k])])

def pack16(a): return base64.b64encode(gzip.compress(a.tobytes(), 9)).decode()
scena = {
    'nome': cfg['nome'], 'citta': cfg.get('citta', ''), 'W': W, 'H': H, 'base': SB, 'step': STEP,
    'nx': hs.shape[1], 'ny': hs.shape[0],
    'hgt': pack16(np.round((hs - SB) * 10).astype(np.int16)), 'surf': pack16(ms.astype(np.uint8)), 'hole': pack16(hole.astype(np.uint8)),
    'roads': sroads, 'water': swater, 'trees': stree, 'route': sroute,
    'buildings': [{'p': [[round(x, 2), round(y, 2)] for x, y in b['poly']], 'h': b['h'], 'c': b['c'], 'r': b['r'], 'st': b['st']} for b in blds],
    'lunghezza': round(sum(math.dist(a, b) for a, b in zip(route, route[1:]))),
    'dislivello': round(sroute[-1][2] - sroute[0][2]),
    'crediti': '© contributori OpenStreetMap (ODbL) · quote EU-DEM 25 m Copernicus',
}
# ---------- uscita: il tracciato per il gioco e l'indice dei tracciati ----------
TID = os.path.basename(os.path.normpath(D))
GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'games', 'cronoscalata', 'public', 'tracciati')
os.makedirs(GAME, exist_ok=True)
out = os.path.join(GAME, TID + '.json')
with open(out, 'w') as f: json.dump(scena, f, separators=(',', ':'))

def simplify(pts, tol):
    """Douglas-Peucker: la traccia per la mappa sulla TV"""
    if len(pts) < 3: return pts
    a, b = np.array(pts[0]), np.array(pts[-1]); ab = b - a; L = np.hypot(*ab) or 1
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L for p in pts]
    k = int(np.argmax(d))
    if d[k] <= tol: return [pts[0], pts[-1]]
    return simplify(pts[:k + 1], tol)[:-1] + simplify(pts[k:], tol)

idx_path = os.path.join(GAME, 'indice.json')
idx = json.load(open(idx_path)) if os.path.exists(idx_path) else []
idx = [t for t in idx if t['id'] != TID]
idx.append({'id': TID, 'nome': cfg['nome'], 'citta': cfg.get('citta', ''), 'lunghezza': scena['lunghezza'],
            'dislivello': scena['dislivello'],
            'traccia': [[round(x, 1), round(y, 1)] for x, y in simplify([p[:2] for p in sroute], 2.0)]})
idx.sort(key=lambda t: t['lunghezza'])
with open(idx_path, 'w') as f: json.dump(idx, f, ensure_ascii=False, indent=1)
print(f"{TID}: {scena['lunghezza']} m, {scena['dislivello']} m di dislivello, strade {len(sroads)}, palazzi {len(blds)}, "
      f"alberi {len(stree)}, file {os.path.getsize(out) // 1024} KB", file=sys.stderr)

