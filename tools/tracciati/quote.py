"""Scarica le quote del terreno (EU-DEM 25 m, via OpenTopoData) su una griglia che copre il tracciato.

Uso: python3 -I quote.py <cartella-tracciato>
Legge tracciato.json e osm.xml (per il riquadro), scrive dem.json.
"""
import json, math, os, sys, time, urllib.request
import xml.etree.ElementTree as ET

d = sys.argv[1]
b = ET.parse(os.path.join(d, 'osm.xml')).getroot().find('bounds')
la0, la1 = float(b.get('minlat')), float(b.get('maxlat'))
lo0, lo1 = float(b.get('minlon')), float(b.get('maxlon'))
STEP = 15.0  # metri
dla = STEP / 111195.0
dlo = STEP / (111195.0 * math.cos(math.radians((la0 + la1) / 2)))
ny = int((la1 - la0) / dla) + 2
nx = int((lo1 - lo0) / dlo) + 2
pts = [(la0 + j * dla, lo0 + i * dlo) for j in range(ny) for i in range(nx)]
elev = []
for k in range(0, len(pts), 100):
    chunk = pts[k:k + 100]
    q = '|'.join(f'{a:.6f},{o:.6f}' for a, o in chunk)
    for attempt in range(5):
        try:
            r = json.load(urllib.request.urlopen(
                'https://api.opentopodata.org/v1/eudem25m?interpolation=bilinear&locations=' + q, timeout=60))
            break
        except Exception as e:
            print('riprovo', e, file=sys.stderr); time.sleep(3 * (attempt + 1))
    elev += [x['elevation'] if x['elevation'] is not None else 0 for x in r['results']]
    print(f'{len(elev)}/{len(pts)}', file=sys.stderr)
    time.sleep(1.1)
json.dump({'lat0': la0, 'lon0': lo0, 'dlat': dla, 'dlon': dlo, 'nx': nx, 'ny': ny,
           'source': 'EU-DEM 25 m (Copernicus) via OpenTopoData', 'z': [round(e, 2) for e in elev]},
          open(os.path.join(d, 'dem.json'), 'w'))
print('ok', nx, ny)
