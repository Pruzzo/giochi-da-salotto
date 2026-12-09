"""Scarica da OpenStreetMap l'area attorno ai punti di un tracciato, a riquadri, e li unisce in osm.xml.

Uso: python3 scarica.py <cartella-tracciato> [margine_m]
"""
import json, math, os, sys, time, urllib.request
import xml.etree.ElementTree as ET

D = sys.argv[1]; M = float(sys.argv[2]) if len(sys.argv) > 2 else 500
cfg = json.load(open(os.path.join(D, 'tracciato.json')))
la = [p[0] for p in cfg['punti']]; lo = [p[1] for p in cfg['punti']]
dla = M / 111195.0; dlo = M / (111195.0 * math.cos(math.radians(sum(la) / len(la))))
la0, la1, lo0, lo1 = min(la) - dla, max(la) + dla, min(lo) - dlo, max(lo) + dlo
T = 0.004
ny, nx = math.ceil((la1 - la0) / T), math.ceil((lo1 - lo0) / T)
seen = {'node': {}, 'way': {}, 'relation': {}}
for j in range(ny):
    for i in range(nx):
        bb = (lo0 + i * (lo1 - lo0) / nx, la0 + j * (la1 - la0) / ny, lo0 + (i + 1) * (lo1 - lo0) / nx, la0 + (j + 1) * (la1 - la0) / ny)
        url = 'https://api.openstreetmap.org/api/0.6/map?bbox=' + ','.join(f'{v:.6f}' for v in bb)
        for attempt in range(5):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'street-track-builder/0.1'})
                data = urllib.request.urlopen(req, timeout=120).read(); break
            except Exception as e:
                print('riprovo', e, file=sys.stderr); time.sleep(5 * (attempt + 1))
        else: raise SystemExit('download fallito')
        root = ET.fromstring(data)
        for el in root:
            if el.tag in seen: seen[el.tag][el.get('id')] = el
        print(f'riquadro {j * nx + i + 1}/{nx * ny}: nodi {len(seen["node"])}', file=sys.stderr)
        time.sleep(1)
out = ET.Element('osm', version='0.6')
ET.SubElement(out, 'bounds', minlat=f'{la0:.6f}', minlon=f'{lo0:.6f}', maxlat=f'{la1:.6f}', maxlon=f'{lo1:.6f}')
for tag in ('node', 'way', 'relation'):
    for el in seen[tag].values(): out.append(el)
ET.ElementTree(out).write(os.path.join(D, 'osm.xml'), encoding='utf-8', xml_declaration=True)
print('ok', {k: len(v) for k, v in seen.items()})
