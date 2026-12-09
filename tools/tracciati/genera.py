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
from lidar import Lidar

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
    dense = [pts[0]]; ki = [0]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.dist(a, b) / 2))
        dense += [(a[0] + (b[0]-a[0]) * k / n, a[1] + (b[1]-a[1]) * k / n) for k in range(1, n + 1)]
        ki.append(len(dense) - 1)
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
    roads.append({'P': P, 'z': z, 'refs': refs, 'ki': ki, 'w': width_of(t), 'hw': hw, 'route': on_route,
                  'foot': hw in FOOT, 'steps': hw == 'steps',
                  'walk': t.get('sidewalk') in ('both', 'left', 'right') and hw in DRIVABLE,
                  'bridge': bridge, 'tunnel': tunnel})
# Ogni strada è lisciata da sola: dove due strade si incontrano il nodo comune avrebbe due quote,
# e con un modello del terreno dettagliato la differenza diventa uno scalino. Una quota sola per nodo:
# quella di ponti e gallerie, se ci sono, poi quella del percorso, altrimenti la media; ogni strada
# si corregge interpolando la differenza tra i suoi incroci.
uses = defaultdict(list)
for r in roads:
    for k, n_ in enumerate(r['refs']): uses[n_].append((r, k))
target = {}
for n_, us in uses.items():
    if len(us) < 2: continue
    rank = lambda u: 2 if (u[0]['tunnel'] or u[0]['bridge']) else 1 if u[0]['route'] else 0
    best = max(rank(u) for u in us)
    vals = [float(u[0]['z'][u[0]['ki'][u[1]]]) for u in us if rank(u) == best]
    target[n_] = sum(vals) / len(vals)
for r in roads:
    ks = [k for k, n_ in enumerate(r['refs']) if n_ in target]
    if not ks: continue
    at = [r['ki'][k] for k in ks]; dz_ = [target[r['refs'][k]] - float(r['z'][r['ki'][k]]) for k in ks]
    r['z'] = r['z'] + np.interp(np.arange(len(r['z'])), at, dz_)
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

# ---------- LiDAR a 1 m (lidar.py): altezze vere dei palazzi e alberi veri ----------
# Dove ci sono i riquadri del rilievo laser, la superficie (tetti, chiome) meno il terreno dà l'altezza
# di ogni palazzo e la posizione e l'altezza di ogni albero. Il rilievo è del 2008-2010: un palazzo che
# lì non c'è (più basso di 2,5 m) tiene l'altezza stimata.
LID = Lidar()
chm = None; lidar_ok = np.zeros((H, W), bool); n_lidar = 0
if LID:
    rows_, cols_ = np.mgrid[0:H, 0:W]
    LAT = (Y1 - rows_ - .5) / KY; LON = (X0 + cols_ + .5) / KX
    dtm_px = LID.quote('DTM', LAT, LON); dsm_px = LID.quote('DSMFIRST', LAT, LON)
    del rows_, cols_, LAT, LON
    lidar_ok = ~np.isnan(dtm_px) & ~np.isnan(dsm_px)
    chm = np.where(lidar_ok, dsm_px - dtm_px, np.nan)
    if lidar_ok.any():
        lab = Image.new('I', (W, H), 0); dl = ImageDraw.Draw(lab)
        for k, b in enumerate(blds): dl.polygon(b['poly'], fill=k + 1)
        lab = np.array(lab)
        inner = (lab > 0) & lidar_ok
        for dy_, dx_ in ((1, 0), (-1, 0), (0, 1), (0, -1)):   # lontano dal bordo: niente grondaie e alberi vicini
            inner &= np.roll(lab, (dy_, dx_), (0, 1)) == lab
        idx_ = np.flatnonzero(inner); lk = lab.ravel()[idx_]; order = np.argsort(lk, kind='stable')
        idx_, lk = idx_[order], lk[order]
        starts = np.searchsorted(lk, np.arange(1, len(blds) + 2))
        dsm_flat = dsm_px.ravel()
        for k, b in enumerate(blds):
            a_, z_ = starts[k], starts[k + 1]
            if z_ - a_ < 6: continue
            roof = float(np.percentile(dsm_flat[idx_[a_:z_]], 50))
            P_ = np.array(b['poly'], dtype=np.float64)
            g_ = LID.quote('DTM', (Y1 - P_[:, 1]) / KY, (X0 + P_[:, 0]) / KX)
            if np.isnan(g_).any(): continue
            ref_ = (g_.max() + np.median(g_)) / 2   # come in world.ts / scena.js: la cima sta h sopra questa quota
            area_ = 0.5 * abs(sum(a[0]*c[1] - c[0]*a[1] for a, c in zip(b['poly'], b['poly'][1:])))
            perim_ = sum(math.dist(a, c) for a, c in zip(b['poly'], b['poly'][1:])) or 1
            rise_ = (4 * area_ / perim_) / 2 * 0.42     # il tetto a padiglione che il client aggiunge sopra
            hh = roof - ref_ - 0.4 * rise_
            if 2.5 <= hh <= 90: b['h'] = int(round(hh)); n_lidar += 1
    print(f'LiDAR: palazzi con altezza misurata {n_lidar} su {len(blds)}, riquadri coperti {100*lidar_ok.mean():.0f}%', file=sys.stderr)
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

# ---------- muri a mezza costa ----------
# Dove il terreno di fianco alla strada è molto più alto (o più basso) della carreggiata, a Genova c'è un
# muro: la strada è un ripiano scavato nel pendio. Qui la carreggiata resta in piano fino al muro e il
# pendio riparte subito dietro, invece della rampa erbosa di BLEND metri. I muri vanno nel file strada
# ('walls'): una linea con, per ogni punto, x, z, piede e cima. 'su' = sostiene il monte, 'giu' = la strada.
WALL_UP, WALL_DOWN, WALL_MAX = 1.2, 1.5, 9.0
TRENCH = 2.9   # oltre il muro il terreno resta al piano della strada per una cella e mezza della griglia (2 m)
walls = []
def onpix(p):
    c, r_ = int(p[0]), int(p[1]); return (c, r_) if 0 <= c < W and 0 <= r_ < H else None
flat_lo = img('F', 1e6); flat_hi = img('F', -1e6); natural = img()
d_lo, d_hi, d_nat = ImageDraw.Draw(flat_lo), ImageDraw.Draw(flat_hi), ImageDraw.Draw(natural)
# attorno al percorso, 1,8 m oltre il bordo, niente muri delle altre strade (incroci, tornanti a V)
corr = img(); dc = ImageDraw.Draw(corr)
for r in roads:
    if r['route']:
        for i in range(len(r['P']) - 1):
            dc.line([tuple(r['P'][i]), tuple(r['P'][i+1])], fill=1, width=int(round(r['w'] + 3.6)))
            rad_ = r['w'] / 2 + 1.8; b = r['P'][i+1]
            dc.ellipse((b[0]-rad_, b[1]-rad_, b[0]+rad_, b[1]+rad_), fill=1)
corr = arr(corr) > 0
# i tornanti del percorso (raggio sotto 15 m), misurati sul percorso intero: spesso la V è fatta da due
# vie OSM diverse e nessuna delle due, da sola, curva. Niente muri entro 22 m dalla punta.
RPX = np.array([px(p) for p in route]); rc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(RPX, axis=0).T))])
ss = np.arange(0, rc[-1], 2.0); RX = np.interp(ss, rc, RPX[:, 0]); RY = np.interp(ss, rc, RPX[:, 1])
hz = img(); dz_h = ImageDraw.Draw(hz)
for i in range(6, len(ss) - 6):
    u1 = (RX[i]-RX[i-6], RY[i]-RY[i-6]); u2 = (RX[i+6]-RX[i], RY[i+6]-RY[i])
    tr = abs(math.atan2(u1[0]*u2[1] - u1[1]*u2[0], u1[0]*u2[0] + u1[1]*u2[1]))
    if tr > 1e-3 and 12.0 / tr < 15: dz_h.ellipse((RX[i]-22, RY[i]-22, RX[i]+22, RY[i]+22), fill=1)
hz = arr(hz) > 0
for r in roads:
    if r['foot'] or r['w'] < 4: continue
    P, Z_ = r['P'], r['z']; n = len(P)
    if n < 4: continue
    fl = side_flags(r)
    for si, s in enumerate((1, -1)):
        kind, h = [None] * n, [0.0] * n
        nrm = []
        # curvatura: raggio e verso a ogni punto; i tornanti (raggio sotto 15 m) contano per 20 m prima e dopo
        rad, tsign = [], []
        for i in range(n):
            a3 = P[max(0, i-6)]; b3 = P[i]; c3 = P[min(n-1, i+6)]
            u1 = (b3[0]-a3[0], b3[1]-a3[1]); u2 = (c3[0]-b3[0], c3[1]-b3[1])
            turn = math.atan2(u1[0]*u2[1] - u1[1]*u2[0], u1[0]*u2[0] + u1[1]*u2[1])
            arc = (math.hypot(*u1) + math.hypot(*u2)) / 2
            rad.append(arc / abs(turn) if abs(turn) > 1e-3 else 1e9); tsign.append(turn)
        hairpin = [min(rad[max(0, i-10):i+11]) < 15 for i in range(n)]
        for i in range(n):
            a = P[max(0, i-1)]; b = P[min(n-1, i+1)]
            dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1
            nrm.append((-dy / L * s, dx / L * s))
            # all'interno di una curva stretta niente muro: chi taglia la curva ci resterebbe incastrato;
            # nei tornanti nemmeno all'esterno
            if hairpin[i] or (rad[i] < 30 and tsign[i] * s > 0): continue   # nei tornanti la carreggiata si allarga
            walk = fl[i][si]
            off = max(2.8, r['w'] / 2 + (1.9 if walk else 0.5))
            at = lambda d: onpix((P[i][0] + nrm[i][0] * d, P[i][1] + nrm[i][1] * d))
            near_px = [at(off + d) for d in (0.3, 1.2, 2.2)]
            far_px = [at(off + d) for d in (2.5, 3.5, 4.5, 5.5)]
            if any(q is None for q in near_px + far_px): continue
            # un'altra strada, una scala o un palazzo dove andrebbe il muro: niente muro (incroci, creuze)
            if any(dist[q[1], q[0]] == 0 or allb[q[1], q[0]] for q in near_px + far_px[:2]): continue
            if not r['route'] and any(corr[q[1], q[0]] for q in near_px[:1]): continue
            if hz[near_px[0][1], near_px[0][0]]: continue
            dh = float(np.median([dem0[q[1], q[0]] for q in far_px])) - Z_[i]
            if dh > WALL_UP: kind[i] = 'su'
            elif dh < -WALL_DOWN: kind[i] = 'giu'
            h[i] = dh
        # tratti consecutivi dello stesso tipo, almeno 8 m
        i = 0
        while i < n:
            if kind[i] is None: i += 1; continue
            j = i
            while j + 1 < n and kind[j + 1] == kind[i]: j += 1
            if j - i >= 4:
                k_ = kind[i]; idx = list(range(i, j + 1))
                hs_ = np.convolve(np.pad([h[t] for t in idx], 2, mode='edge'), np.ones(5) / 5, mode='valid')
                pts = []
                for t, hh in zip(idx, hs_):
                    walk = fl[t][si]; off = max(2.8, r['w'] / 2 + (1.9 if walk else 0.5))
                    x, y_ = P[t][0] + nrm[t][0] * off, P[t][1] + nrm[t][1] * off
                    y0 = float(Z_[t])
                    if k_ == 'su': foot, top = y0 - 0.3, y0 + min(WALL_MAX, hh)
                    else: foot, top = y0 + max(-WALL_MAX, hh) - 0.5, y0 + 0.7   # con il parapetto
                    pts.append([round(x, 2), round(y_, 2), round(foot - SB, 2), round(top - SB, 2)])
                walls.append({'t': k_, 'p': pts})
                # il terreno: in piano fino a TRENCH oltre il muro, poi il pendio vero senza raccordo
                for t in range(i, j):
                    q = []
                    for u in (t, t + 1):
                        walk = fl[u][si]; off = max(2.8, r['w'] / 2 + (1.9 if walk else 0.5))
                        q.append((P[u], nrm[u], off, float(Z_[u])))
                    def band(d0, d1):
                        return [tuple(p_ + nn * d) for (p_, nn_, o, _) in q for p_, nn, d in [(np.array(p_), np.array(nn_), o + d0)]] + \
                               [tuple(np.array(p_) + np.array(nn_) * (o + d1)) for (p_, nn_, o, _) in q[::-1]]
                    yseg = (q[0][3] + q[1][3]) / 2
                    inner = [tuple(np.array(p_) + np.array(nn_) * (r['w'] / 2)) for (p_, nn_, o, _) in q] + \
                            [tuple(np.array(p_) + np.array(nn_) * (o + TRENCH)) for (p_, nn_, o, _) in q[::-1]]
                    if k_ == 'su': d_lo.polygon(inner, fill=yseg - 0.06)
                    else: d_hi.polygon(inner, fill=yseg - 0.06)
                    d_nat.polygon(band(TRENCH, TRENCH + BLEND + 2), fill=1)
            i = j + 1
flat_lo, flat_hi, natural = arr(flat_lo), arr(flat_hi), arr(natural) > 0
free_ = dist > 0
gs = np.where(natural & free_ & (flat_lo > 1e5) & (flat_hi < -1e5), dem0, gs)
gs = np.where(free_ & (flat_lo < 1e5), np.minimum(gs, flat_lo), gs)
gs = np.where(free_ & (flat_hi > -1e5), np.maximum(gs, flat_hi), gs)
hs = gs[::STEP, ::STEP]
print('muri:', sum(1 for w_ in walls if w_['t'] == 'su'), 'a monte,', sum(1 for w_ in walls if w_['t'] == 'giu'), 'a valle,',
      round(sum(math.dist(a[:2], b[:2]) for w_ in walls for a, b in zip(w_['p'], w_['p'][1:]))), 'm', file=sys.stderr)

# 'sw': i client contano i due lati al contrario di side_flags (il loro lato 0 è il lato 1 qui): si scambiano
sroads = []
for r in roads + tunnels + bridges:
    kind = 'route' if r['route'] else 'steps' if r['steps'] else 'foot' if r['foot'] else 'car'
    fl = side_flags(r) if kind in ('route', 'car') and r['w'] >= 4 and not r['tunnel'] and not r['bridge'] else None
    sroads.append({'k': kind, 'w': r['w'],
                   'p': [[round(float(x), 2), round(float(y), 2), round(float(z) - SB, 2)] for (x, y), z in zip(r['P'], r['z'])],
                   'sw': [[int(b), int(a)] for a, b in fl] if fl else None, 'tn': int(r['tunnel']), 'br': int(r['bridge'])})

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
        if 0 <= c < W and 0 <= r_ < H and not lidar_ok[int(r_), int(c)]: stree.append([round(c, 1), round(r_, 1)])
free = (dist > 2) & ~allb & ~water
# col LiDAR: un albero per ogni cima di chioma (massimo locale entro 2 m, più alto di 4 m), con la sua altezza;
# niente alberi dentro la carreggiata (le chiome sopra la strada restano, il tronco no)
if chm is not None and lidar_ok.any():
    c0 = np.nan_to_num(chm, nan=-1.0); mx = c0.copy()
    for dy_ in range(-2, 3):
        for dx_ in range(-2, 3):
            if dy_ or dx_: mx = np.maximum(mx, np.roll(c0, (dy_, dx_), (0, 1)))
    near_b = allb.copy()
    for dy_, dx_ in ((1, 0), (-1, 0), (0, 1), (0, -1)): near_b |= np.roll(allb, (dy_, dx_), (0, 1))
    tops = (c0 >= mx) & (c0 > 4) & (c0 < 45) & (dist > 1) & ~near_b & ~water
    for r_, c in np.argwhere(tops):
        stree.append([int(c) + .5, int(r_) + .5, round(float(c0[r_, c]), 1)])
    print(f'LiDAR: alberi dalle chiome {int(tops.sum())}', file=sys.stderr)
for m_, dens in (((mat == M_WOOD) & free & ~lidar_ok, 1 / 28), ((mat == M_GRASS) & free & (dist > 4) & ~lidar_ok, 1 / 260)):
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
    'roads': sroads, 'walls': walls, 'water': swater, 'trees': stree, 'route': sroute,
    'buildings': [{'p': [[round(x, 2), round(y, 2)] for x, y in b['poly']], 'h': b['h'], 'c': b['c'], 'r': b['r'], 'st': b['st']} for b in blds],
    'lunghezza': round(sum(math.dist(a, b) for a, b in zip(route, route[1:]))),
    'dislivello': round(sroute[-1][2] - sroute[0][2]),
    'crediti': '© contributori OpenStreetMap (ODbL) · quote ' + (
        'TINITALY/1.1 INGV (CC BY 4.0)' if dem.get('source', '').startswith('TINITALY') else 'EU-DEM 25 m Copernicus') + (
        ' · LiDAR MASE Piano Straordinario di Telerilevamento (CC BY 4.0)' if n_lidar else ''),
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

