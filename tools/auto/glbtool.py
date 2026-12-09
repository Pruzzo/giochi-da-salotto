"""Lettura minima di GLB (json, buffer, vertici in coordinate del modello), per gli script in tools/auto."""
import json, struct, numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def load(path):
    b = open(path, 'rb').read()
    clen = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20 + clen])
    off = 20 + clen
    blen = struct.unpack('<I', b[off:off + 4])[0]
    return g, bytearray(b[off + 8: off + 8 + blen])

def acc(g, buf, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    n = NC[a['type']]; dt = np.dtype(CT[a['componentType']])
    start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = v.get('byteStride', 0) or n * dt.itemsize
    raw = np.frombuffer(bytes(buf[start:start + stride * (a['count'] - 1) + n * dt.itemsize]), dtype=np.uint8)
    out = np.empty((a['count'], n), dt)
    for k in range(a['count']):
        out[k] = np.frombuffer(raw[k * stride: k * stride + n * dt.itemsize].tobytes(), dt)
    return out

def local(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    T = np.eye(4); T[:3, 3] = n.get('translation', [0, 0, 0])
    x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    R = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
    S = np.diag(n.get('scale', [1, 1, 1]) + [1]); M = np.eye(4); M[:3, :3] = R
    return T @ M @ S

def world(g):
    W = {}
    def go(i, P):
        W[i] = P @ local(g['nodes'][i])
        for c in g['nodes'][i].get('children', []): go(c, W[i])
    for r in g['scenes'][g.get('scene', 0)]['nodes']: go(r, np.eye(4))
    return W

def meshes(g, buf):
    """[(nome nodo, indice nodo, materiali, vertici in coordinate del modello)]"""
    W = world(g); out = []
    for i, n in enumerate(g['nodes']):
        if 'mesh' not in n or i not in W: continue
        for p in g['meshes'][n['mesh']]['primitives']:
            P = acc(g, buf, p['attributes']['POSITION']).astype(np.float64)
            P = (W[i] @ np.c_[P, np.ones(len(P))].T).T[:, :3]
            out.append((n.get('name', ''), i, g['materials'][p['material']]['name'] if 'material' in p else '', P, p))
    return out
