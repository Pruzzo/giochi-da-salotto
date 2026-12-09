"""Rilievo LiDAR a 1 m del Ministero dell'Ambiente (Piano Straordinario di Telerilevamento, CC BY 4.0).

I riquadri (GeoTIFF da 0,01° x 0,01°, 1000 x 1000 pixel, WGS84) si scaricano a mano dal portale
https://sim.mase.gov.it ("Download Banca Dati PST") e si estraggono in ~/.cache/lidar-mase (anche in
sottocartelle). Nomi come liguria_145_D44490890_0101_DSMFirst.tiff: 4449 = 44,49° di latitudine
(lato sud), 0890 = 8,90° di longitudine (lato ovest). DTM è il terreno, DSMFirst la superficie con
tetti e chiome. Dove manca il riquadro o il dato le funzioni restituiscono NaN.
"""
import glob, math, os, re
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

CACHE = os.path.expanduser('~/.cache/lidar-mase')
NOME = re.compile(r'_[A-Z](\d{4})(\d{4})_\d+_(DTM|DSMFirst)\.tiff?$', re.I)


class Lidar:
    def __init__(self, cartella=CACHE):
        self.file = {}
        for f in glob.glob(os.path.join(cartella, '**', '*.tif*'), recursive=True):
            m = NOME.search(os.path.basename(f))
            if m: self.file[(m.group(3).upper(), int(m.group(1)), int(m.group(2)))] = f
        self.tiles = {}

    def __bool__(self): return bool(self.file)

    def _tile(self, kind, i, j):
        key = (kind, i, j)
        if key not in self.tiles:
            f = self.file.get(key)
            if f is None: self.tiles[key] = None
            else:
                im = Image.open(f); g = im.tag_v2[33922]; r = im.tag_v2[33550]
                a = np.array(im, dtype=np.float32); a[a < -1000] = np.nan
                self.tiles[key] = (g[3], g[4], r[0], r[1], a)
        return self.tiles[key]

    def quote(self, kind, lat, lon):
        """quote (bilineari) ai punti dati; kind 'DTM' o 'DSMFIRST'"""
        lat = np.asarray(lat, dtype=np.float64); lon = np.asarray(lon, dtype=np.float64)
        out = np.full(lat.shape, np.nan)
        I = np.floor(lat * 100 + 1e-9).astype(int); J = np.floor(lon * 100 + 1e-9).astype(int)
        for i, j in set(zip(I.ravel().tolist(), J.ravel().tolist())):
            t = self._tile(kind, i, j)
            if t is None: continue
            x0, y0, dx, dy, a = t
            m = (I == i) & (J == j)
            fc = (lon[m] - x0) / dx; fr = (y0 - lat[m]) / dy
            c = np.clip(np.floor(fc).astype(int), 0, a.shape[1] - 2); r = np.clip(np.floor(fr).astype(int), 0, a.shape[0] - 2)
            u = np.clip(fc - c, 0, 1); v = np.clip(fr - r, 0, 1)
            out[m] = (a[r, c] * (1-u) * (1-v) + a[r, c+1] * u * (1-v) + a[r+1, c] * (1-u) * v + a[r+1, c+1] * u * v)
        return out
