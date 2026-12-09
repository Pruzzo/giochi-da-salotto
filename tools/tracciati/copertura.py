"""Verifica la copertura Mapillary di un tracciato.

Uso: python3 copertura.py <cartella-tracciato>
Legge tracciato.json e osm.xml, scrive report.json nella cartella.
"""
import json, math, os, sys, time, urllib.request, urllib.parse
from collections import Counter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from percorso import Proiezione, carica, grafo, percorso, VIRTUALI

SEG = 20.0          # metri per pezzo
NEAR_IMG = 12.0     # foto "sulla via" se entro 12 m dal pezzo
BLD_NEAR = 25.0     # palazzo affacciato se entro 25 m dal percorso
VIEW_DIST = 35.0    # distanza massima foto -> facciata
VIEW_ANG = 40.0     # mezzo angolo di vista per foto non panoramiche

DIR = sys.argv[1]
osm_path = os.path.join(DIR, 'osm.xml')
pts = [tuple(p) for p in json.load(open(os.path.join(DIR, 'tracciato.json')))['punti']]
pr = Proiezione(sum(p[0] for p in pts) / len(pts))
kx, ky = pr.kx, pr.ky
xy = pr.xy
def ll(x, y): return (y / ky, x / kx)
def dist(a, b): return math.hypot(a[0]-b[0], a[1]-b[1])
def proj(p, a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    L = dx*dx + dy*dy
    t = 0 if L == 0 else max(0, min(1, ((p[0]-a[0])*dx + (p[1]-a[1])*dy) / L))
    q = (a[0]+t*dx, a[1]+t*dy)
    return dist(p, q), t, q

# --- OSM e percorso ---
root, nodes, ntags, ways = carica(osm_path, pr)
wayname = {}
buildings = []
for wid, tags, refs in ways:
    if tags.get('highway'):
        for e in zip(refs, refs[1:]): wayname[frozenset(e)] = tags.get('name', '(senza nome)')
    elif 'building' in tags and len(refs) >= 4:
        buildings.append({'id': wid, 'tags': tags, 'poly': [nodes[r] for r in refs]})
route_nodes, snap_d = percorso([xy(*p) for p in pts], nodes, grafo(nodes, ways))
line = [nodes[n] for n in route_nodes]
names = Counter()
for a, b in zip(route_nodes, route_nodes[1:]):
    names[wayname.get(frozenset(VIRTUALI.get(a) or VIRTUALI.get(b) or (a, b)), '?')] += dist(nodes[a], nodes[b])
length = sum(dist(a, b) for a, b in zip(line, line[1:]))

def dist_to_line(p, ln):
    return min(proj(p, a, b)[0] for a, b in zip(ln, ln[1:]))

def along(ln, s):
    acc = 0
    for a, b in zip(ln, ln[1:]):
        d = dist(a, b)
        if acc + d >= s:
            t = (s - acc) / d if d else 0
            return (a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1]))
        acc += d
    return ln[-1]

def subline(ln, s0, s1):
    out = [along(ln, s0)]; acc = 0
    for a, b in zip(ln, ln[1:]):
        acc += dist(a, b)
        if s0 < acc < s1: out.append(b)
    out.append(along(ln, s1))
    return out

# --- Mapillary ---
xs = [p[0] for p in line]; ys = [p[1] for p in line]
pad = 40
lat_a, lon_a = ll(min(xs)-pad, min(ys)-pad)
lat_b, lon_b = ll(max(xs)+pad, max(ys)+pad)
token = open(os.path.expanduser('~/.config/mapillary/token')).read().strip()
fields = 'id,captured_at,computed_geometry,geometry,compass_angle,computed_compass_angle,is_pano,camera_type,sequence'
images = {}
# riquadri piccoli per non superare il limite di risultati per richiesta
NX = max(1, math.ceil((lon_b - lon_a) / 0.002)); NY = max(1, math.ceil((lat_b - lat_a) / 0.002))
for i in range(NX):
    for j in range(NY):
        bb = (lon_a + (lon_b-lon_a)*i/NX, lat_a + (lat_b-lat_a)*j/NY,
              lon_a + (lon_b-lon_a)*(i+1)/NX, lat_a + (lat_b-lat_a)*(j+1)/NY)
        q = urllib.parse.urlencode({'fields': fields, 'bbox': ','.join(f'{v:.6f}' for v in bb), 'limit': 2000})
        req = urllib.request.Request('https://graph.mapillary.com/images?' + q,
                                     headers={'Authorization': 'OAuth ' + token})
        data = json.load(urllib.request.urlopen(req, timeout=60))['data']
        if len(data) >= 2000: print('ATTENZIONE: riquadro pieno', bb, file=sys.stderr)
        for im in data: images[im['id']] = im
        time.sleep(0.2)

imgs = []
for im in images.values():
    g = im.get('computed_geometry') or im.get('geometry')
    lon, lat = g['coordinates']
    p = xy(lat, lon)
    if dist_to_line(p, line) > 30: continue
    ang = im.get('computed_compass_angle', im.get('compass_angle'))
    imgs.append({'id': im['id'], 'p': p, 'lat': lat, 'lon': lon,
                 'year': time.gmtime(im['captured_at']/1000).tm_year,
                 'date': time.strftime('%Y-%m', time.gmtime(im['captured_at']/1000)),
                 'pano': bool(im.get('is_pano')), 'ang': ang, 'seq': im.get('sequence'),
                 'cam': im.get('camera_type')})

# --- copertura a pezzi ---
segments = []
n = max(1, math.ceil(length / SEG))
for k in range(n):
    s0, s1 = k*length/n, (k+1)*length/n
    sl = subline(line, s0, s1)
    hit = [im for im in imgs if dist_to_line(im['p'], sl) <= NEAR_IMG]
    segments.append({'from_m': round(s0), 'to_m': round(s1), 'n': len(hit),
                     'pano': sum(im['pano'] for im in hit),
                     'last': max((im['date'] for im in hit), default=None),
                     'geom': [ll(*p) for p in sl]})

# --- facciate ---
def bearing(a, b):
    return (math.degrees(math.atan2(b[0]-a[0], b[1]-a[1])) + 360) % 360
def angdiff(a, b): return abs((a - b + 180) % 360 - 180)

facades = []
for b in buildings:
    poly = b['poly']
    # punto della sagoma più vicino al percorso = facciata sulla via
    best = None
    for a, c in zip(poly, poly[1:]):
        for (r0, r1) in zip(line, line[1:]):
            for p in (a, c, ((a[0]+c[0])/2, (a[1]+c[1])/2)):
                d = proj(p, r0, r1)[0]
                if best is None or d < best[0]: best = (d, p)
    if best[0] > BLD_NEAR: continue
    fp = best[1]
    seen = []
    for im in imgs:
        d = dist(im['p'], fp)
        if d > VIEW_DIST: continue
        if im['pano'] or (im['ang'] is not None and angdiff(im['ang'], bearing(im['p'], fp)) <= VIEW_ANG):
            seen.append(im)
    t = b['tags']
    facades.append({'id': b['id'], 'dist': round(best[0], 1),
                    'label': ' '.join(filter(None, [t.get('addr:street'), t.get('addr:housenumber')])) or t.get('name') or '',
                    'levels': t.get('building:levels'), 'height': t.get('height'),
                    'colour': t.get('building:colour'), 'n': len(seen),
                    'pano': sum(i['pano'] for i in seen),
                    'last': max((i['date'] for i in seen), default=None),
                    'best_id': (sorted(seen, key=lambda i: (-i['year'], dist(i['p'], fp)))[0]['id'] if seen else None),
                    'poly': [ll(*p) for p in poly]})

report = {
    'points': pts, 'length_m': round(length), 'names': {k: round(v) for k, v in names.most_common()},
    'snap_dist_m': snap_d,
    'route': [ll(*p) for p in line],
    'images': {'total': len(imgs), 'pano': sum(i['pano'] for i in imgs),
               'years': dict(sorted(Counter(i['year'] for i in imgs).items())),
               'sequences': len({i['seq'] for i in imgs}),
               'cams': dict(Counter(i['cam'] for i in imgs))},
    'segments': segments, 'facades': facades,
    'img_points': [{'id': i['id'], 'lat': i['lat'], 'lon': i['lon'], 'pano': i['pano'], 'date': i['date'], 'ang': i['ang']} for i in imgs],
}
out = os.path.join(DIR, 'report.json')
json.dump(report, open(out, 'w'), ensure_ascii=False)

# --- riepilogo ---
print(f"Percorso: {report['length_m']} m, vie: {report['names']}, aggancio punti: {report['snap_dist_m']} m")
print(f"Foto lungo il tratto: {len(imgs)} (360°: {report['images']['pano']}), sequenze: {report['images']['sequences']}")
print(f"Anni: {report['images']['years']}  Camere: {report['images']['cams']}")
cov = sum(1 for s in segments if s['n'])
print(f"Pezzi da ~{SEG:.0f} m coperti: {cov}/{len(segments)}")
for s in segments:
    print(f"  {s['from_m']:4d}-{s['to_m']:4d} m  foto {s['n']:3d}  360° {s['pano']:3d}  ultima {s['last']}")
ok = sum(1 for f in facades if f['n'])
print(f"Palazzi affacciati: {len(facades)}, con almeno una foto della facciata: {ok}")
for f in sorted(facades, key=lambda f: f['n']):
    print(f"  {f['id']:>12} {f['label']:<28} dist {f['dist']:5} m  piani {f['levels']}  foto {f['n']:3d} 360° {f['pano']:3d} ultima {f['last']}")
