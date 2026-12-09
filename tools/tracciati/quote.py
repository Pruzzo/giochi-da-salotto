"""Quote del terreno su una griglia che copre il tracciato.

Uso: python3 -I quote.py <cartella-tracciato> [--eudem]
Legge osm.xml (per il riquadro), scrive dem.json.

In Italia (fuso UTM 32, cioè quasi tutto il Centro-Nord a ovest dell'Adriatico) usa TINITALY 1.1
di INGV, 10 m, licenza CC BY 4.0: le tessere si scaricano una volta in ~/.cache/tinitaly (~65 MB
l'una). Altrove, o con --eudem, usa EU-DEM 25 m via OpenTopoData, che sulle strade a mezza costa
sbaglia di parecchi metri (salite che scendono, pendenze del 25 %).
"""
import io, json, math, os, sys, time, urllib.request, zipfile
import xml.etree.ElementTree as ET

d = sys.argv[1]
b = ET.parse(os.path.join(d, 'osm.xml')).getroot().find('bounds')
la0, la1 = float(b.get('minlat')), float(b.get('maxlat'))
lo0, lo1 = float(b.get('minlon')), float(b.get('maxlon'))
CACHE = os.path.expanduser('~/.cache/tinitaly')
TINITALY = 'https://tinitaly.pi.ingv.it/data_1.1/{0}/{0}.zip'


def utm32(lat, lon):
    """WGS84 → UTM fuso 32 nord (metri)"""
    a = 6378137.0; f = 1 / 298.257223563; k0 = 0.9996; e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    phi = math.radians(lat); A = math.cos(phi) * math.radians(lon - 9)
    N = a / math.sqrt(1 - e2 * math.sin(phi) ** 2); t = math.tan(phi) ** 2; C = ep2 * math.cos(phi) ** 2
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi
             - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * phi)
             + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * math.sin(6 * phi))
    x = k0 * N * (A + (1 - t + C) * A ** 3 / 6 + (5 - 18 * t + t * t + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
    y = k0 * (M + N * math.tan(phi) * (A * A / 2 + (5 - t + 9 * C + 4 * C * C) * A ** 4 / 24
                                        + (61 - 58 * t + t * t + 600 * C - 330 * ep2) * A ** 6 / 720))
    return x, y


def tessera(x, y):
    """nome della tessera TINITALY (50 x 50 km, fuso 32 = prefisso w) che contiene il punto"""
    return f'w{int(y // 50000) * 5:03d}{int(x // 50000) * 5:02d}_s10'


class Tinitaly:
    def __init__(self):
        import numpy as np
        from PIL import Image
        Image.MAX_IMAGE_PIXELS = None
        self.np, self.Image, self.tiles = np, Image, {}

    def carica(self, nome):
        if nome in self.tiles: return self.tiles[nome]
        tif = os.path.join(CACHE, nome + '.tif')
        if not os.path.exists(tif):
            os.makedirs(CACHE, exist_ok=True)
            print('scarico', nome, '(~65 MB)', file=sys.stderr)
            data = urllib.request.urlopen(TINITALY.format(nome), timeout=600).read()
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                with z.open(f'{nome}/{nome}.tif') as src, open(tif + '.part', 'wb') as dst: dst.write(src.read())
            os.replace(tif + '.part', tif)
        im = self.Image.open(tif)
        g = im.tag_v2[33922]; res = im.tag_v2[33550][0]
        self.tiles[nome] = (g[3], g[4], res, self.np.array(im, dtype=self.np.float64))
        return self.tiles[nome]

    def quota(self, lat, lon):
        x, y = utm32(lat, lon)
        e0, n0, res, Z = self.carica(tessera(x, y))
        fi = (x - e0) / res - .5; fj = (n0 - y) / res - .5
        i, j = int(math.floor(fi)), int(math.floor(fj)); u, v = fi - i, fj - j
        q = Z[j:j + 2, i:i + 2]
        if q.shape != (2, 2): raise ValueError('fuori dalla tessera')
        q = self.np.where(q < -1000, 0.0, q)  # senza dato: è il mare
        return float(q[0, 0] * (1 - u) * (1 - v) + q[0, 1] * u * (1 - v) + q[1, 0] * (1 - u) * v + q[1, 1] * u * v)


def eudem(pts):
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
    return elev


def griglia(step):
    dla = step / 111195.0
    dlo = step / (111195.0 * math.cos(math.radians((la0 + la1) / 2)))
    ny = int((la1 - la0) / dla) + 2
    nx = int((lo1 - lo0) / dlo) + 2
    return dla, dlo, nx, ny, [(la0 + j * dla, lo0 + i * dlo) for j in range(ny) for i in range(nx)]


fonte = None
if '--eudem' not in sys.argv and 6 <= (lo0 + lo1) / 2 < 12:
    try:
        ti = Tinitaly()
        dla, dlo, nx, ny, pts = griglia(5.0)
        elev = [ti.quota(a, o) for a, o in pts]
        fonte = 'TINITALY/1.1 10 m (INGV, CC BY 4.0, doi:10.13127/tinitaly/1.1)'
    except Exception as e:
        print('TINITALY non disponibile qui, uso EU-DEM:', e, file=sys.stderr)
if fonte is None:
    dla, dlo, nx, ny, pts = griglia(15.0)
    elev = eudem(pts)
    fonte = 'EU-DEM 25 m (Copernicus) via OpenTopoData'
json.dump({'lat0': la0, 'lon0': lo0, 'dlat': dla, 'dlon': dlo, 'nx': nx, 'ny': ny,
           'source': fonte, 'z': [round(e, 2) for e in elev]},
          open(os.path.join(d, 'dem.json'), 'w'))
print('ok', nx, ny, fonte)
