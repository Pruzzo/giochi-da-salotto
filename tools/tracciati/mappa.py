"""Disegna il percorso di un tracciato sulla mappa OSM (controllo a occhio).

Uso: python3 mappa.py <cartella-tracciato> <uscita.png>
"""
import json, math, os, sys
from collections import Counter
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from percorso import Proiezione, carica, grafo, percorso, senso, carrabile, VIRTUALI

D, out = sys.argv[1], sys.argv[2]
cfg = json.load(open(os.path.join(D, 'tracciato.json')))
proj = Proiezione(sum(p[0] for p in cfg['punti']) / len(cfg['punti']))
root, nodes, ntags, ways = carica(os.path.join(D, 'osm.xml'), proj)
g = grafo(nodes, ways)
rn, snap = percorso([proj.xy(*p) for p in cfg['punti']], nodes, g)
line = [nodes[n] for n in rn]
names = Counter(); wn = {}
for wid, t, refs in ways:
    if t.get('highway'):
        for e in zip(refs, refs[1:]): wn[frozenset(e)] = t.get('name', '(senza nome)') + (' [galleria]' if t.get('tunnel') else '') + (' [ponte]' if t.get('bridge') else '')
nm = lambda a, b: wn[frozenset(VIRTUALI.get(a) or VIRTUALI.get(b) or (a, b))]
for a, b in zip(rn, rn[1:]): names[nm(a, b)] += math.dist(nodes[a], nodes[b])
L = sum(math.dist(a, b) for a, b in zip(line, line[1:]))
print(f'percorso {L:.0f} m, aggancio {snap}')
seen = []
for a, b in zip(rn, rn[1:]):
    n = nm(a, b)
    if not seen or seen[-1] != n: seen.append(n)
print('sequenza:', ' → '.join(seen))
xs = [p[0] for p in line]; ys = [p[1] for p in line]
pad = 80
x0, x1, y0, y1 = min(xs) - pad, max(xs) + pad, min(ys) - pad, max(ys) + pad
S = 1400 / max(x1 - x0, y1 - y0)
W, H = int((x1 - x0) * S), int((y1 - y0) * S)
P = lambda p: ((p[0] - x0) * S, (y1 - p[1]) * S)
im = Image.new('RGB', (W, H), (245, 242, 235)); d = ImageDraw.Draw(im)
for wid, t, refs in ways:
    pts = [P(nodes[r]) for r in refs]
    if 'building' in t and len(pts) > 2: d.polygon(pts, fill=(210, 203, 193), outline=(175, 165, 155))
for wid, t, refs in ways:
    hw = t.get('highway'); pts = [P(nodes[r]) for r in refs]
    if not hw: continue
    col = (255, 255, 255) if carrabile(t) else (205, 220, 250)
    if t.get('tunnel'): col = (200, 200, 200)
    d.line(pts, fill=col, width=7 if hw in ('primary', 'secondary', 'tertiary', 'trunk') else 4)
    if senso(t) and carrabile(t) and len(pts) > 1:
        a, b = pts[len(pts) // 2 - 1], pts[len(pts) // 2]
        ang = math.atan2(b[1] - a[1], b[0] - a[0]); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if senso(t) < 0: ang += math.pi
        d.polygon([(m[0] + 7 * math.cos(ang), m[1] + 7 * math.sin(ang)), (m[0] + 5 * math.cos(ang + 2.5), m[1] + 5 * math.sin(ang + 2.5)), (m[0] + 5 * math.cos(ang - 2.5), m[1] + 5 * math.sin(ang - 2.5))], fill=(120, 120, 220))
d.line([P(p) for p in line], fill=(220, 40, 40), width=4)
for k, p in enumerate(cfg['punti']):
    x, y = P(proj.xy(*p)); d.ellipse((x - 12, y - 12, x + 12, y + 12), fill=(20, 20, 20)); d.text((x - 4, y - 7), str(k + 1), fill=(255, 255, 255))
im.save(out)
