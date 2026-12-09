// Il modello dell'auto, disegnato con poche forme: utilitaria bianca a 5 porte.
// Carrozzeria in una sola mesh a colori per vertice (una draw call), stop a parte (si accendono),
// le quattro ruote come thin instance di una mesh sola. Al posto del modello si può caricare un GLB.
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { triangulate } from './earcut';
import { hexToRgb } from './textures';
import type { CarConfig } from './carConfig';

type RGB = [number, number, number];
const C = {
  white: hexToRgb('#f2f2ee'), glass: hexToRgb('#1f2a33'), black: hexToRgb('#1b1c1e'), plastic: hexToRgb('#2d2f33'),
  light: hexToRgb('#f7fbff'), silver: hexToRgb('#b9bdc2'), tyre: hexToRgb('#161616'), plate: hexToRgb('#f4f4f4'),
};

function colorize(vd: VertexData, c: RGB) {
  // solo posizioni, indici e colori: così tutti i pezzi si possono unire
  vd.normals = null; vd.uvs = null;
  const n = vd.positions!.length / 3;
  vd.colors = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) vd.colors.set([c[0], c[1], c[2], 1], i * 4);
  return vd;
}

/** Una scatola da (x0, y0, z0) a (x1, y1, z1), in coordinate dell'auto (y = 0 a terra, z in avanti). */
function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: RGB) {
  const vd = CreateBoxVertexData({ width: x1 - x0, height: y1 - y0, depth: z1 - z0 });
  vd.transform(Matrix.Translation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  return colorize(vd, c);
}

/**
 * Un profilo laterale (z, y) estruso sulla larghezza. `half(y)` dà la mezza larghezza a quella quota,
 * così il padiglione si stringe verso l'alto. Facce piatte: ogni faccia ha i suoi vertici.
 */
function extrude(profile: [number, number][], half: (y: number) => number, c: RGB) {
  const pos: number[] = []; const idx: number[] = [];
  const add = (...pts: [number, number, number][]) => { const b = pos.length / 3; for (const p of pts) pos.push(...p); return b; };
  const tris = triangulate(profile);
  for (const sg of [-1, 1]) {
    for (const [a, b, cc] of tris) {
      const P = [profile[a], profile[b], profile[cc]].map(([z, y]) => [sg * half(y), y, z] as [number, number, number]);
      const base = add(...P);
      if (sg > 0) idx.push(base, base + 1, base + 2); else idx.push(base, base + 2, base + 1);
    }
  }
  for (let i = 0; i < profile.length; i++) {
    const [z0, y0] = profile[i]; const [z1, y1] = profile[(i + 1) % profile.length];
    const b = add([-half(y0), y0, z0], [half(y0), y0, z0], [half(y1), y1, z1], [-half(y1), y1, z1]);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const vd = new VertexData();
  vd.positions = pos; vd.indices = idx;
  return colorize(vd, c);
}

function finish(vd: VertexData) {
  const normals: number[] = [];
  VertexData.ComputeNormals(vd.positions!, vd.indices!, normals);
  vd.normals = normals;
  return vd;
}

export interface CarModel {
  root: TransformNode; // a terra, al centro dell'auto, z in avanti
  body: Mesh;
  trim: Mesh;
  brake: StandardMaterial;
  wheels: Mesh; // una mesh, quattro thin instance
  shadow: Mesh;
  /** Altri pezzi del modello disegnato (fari, stop): spariscono se si carica un'altra auto. */
  extra: Mesh[];
  /** Le mesh che fanno ombra. */
  casters: AbstractMeshLike[];
  /** Con un modello caricato: i perni delle sue ruote (davanti sx, davanti dx, dietro sx, dietro dx) e i suoi stop. */
  glbWheels: TransformNode[] | null;
  glbBrake: ((on: boolean) => void) | null;
  /**
   * Per la visuale dal cruscotto: dove stanno gli occhi di chi guida (nello spazio di `root`), se l'auto ha
   * l'abitacolo (se no gli occhi stanno sul cofano), il volante che gira con lo sterzo e i vetri da schiarire.
   */
  cabin: Cabin;
  setBrake(on: boolean): void;
}
export interface Cabin {
  eye: Vector3;
  inside: boolean;
  wheel: TransformNode | null;
  wheelAxis: Vector3 | null;
  /** I vetri del modello e la loro trasparenza di partenza: da dentro si schiariscono. */
  glass: { mat: { alpha: number }; alpha: number }[];
}
/** L'auto disegnata non ha l'interno: occhi sul cofano, appena davanti al parabrezza. */
export const proceduralCabin = (): Cabin => ({ eye: new Vector3(0, 1.26, 0.75), inside: false, wheel: null, wheelAxis: null, glass: [] });
type AbstractMeshLike = import('@babylonjs/core/Meshes/abstractMesh').AbstractMesh;

export function buildCarModel(scene: Scene, cfg: CarConfig): CarModel {
  const L = cfg.length / 2; const W = cfg.width / 2;
  const root = new TransformNode('auto', scene);

  // ---------- carrozzeria ----------
  // Una superficie continua costruita per sezioni, dalla coda al muso: ogni sezione è un anello di punti
  // (fondo, minigonna, fiancata, spalla, linea di cintura, finestrini, bordo del tetto, tetto) le cui
  // misure cambiano lungo l'auto. Colori per faccia: vernice, plastica scura in basso, vetri.
  const body = new Mesh('carrozzeria', scene);
  const zf = cfg.wheelbase / 2; const zr = -cfg.wheelbase / 2;
  const R = cfg.wheelRadius; const AR = R + 0.07; // raggio dei passaruota
  const lerpKeys = (keys: [number, number][]) => (z: number) => {
    if (z <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (z <= keys[i][0]) {
        const [z0, v0] = keys[i - 1]; const [z1, v1] = keys[i];
        const t = (z - z0) / (z1 - z0); const u = t * t * (3 - 2 * t); // raccordi morbidi
        return v0 + (v1 - v0) * u;
      }
    }
    return keys[keys.length - 1][1];
  };
  // profilo laterale: coda quasi verticale con spoiler, tetto che scende un poco, parabrezza inclinato, cofano corto
  const yTop = lerpKeys([[-L, 0.97], [-L + 0.06, 1.05], [-L + 0.24, 1.33], [-L + 0.42, 1.41], [-0.6, 1.46], [0.1, 1.43], [0.86, 0.95], [1.55, 0.84], [L - 0.1, 0.75], [L, 0.63]]);
  const yBelt = lerpKeys([[-L, 0.98], [-L + 0.24, 1.07], [-0.6, 1.02], [0.86, 0.95], [1.55, 0.84], [L - 0.1, 0.75], [L, 0.63]]);
  const halfW = lerpKeys([[-L, 0.79], [-L + 0.18, 0.86], [-1.3, W], [1.3, W], [L - 0.2, 0.85], [L, 0.74]]);
  const roofW = lerpKeys([[-L, 0.58], [-L + 0.3, 0.62], [-0.3, 0.65], [0.12, 0.67], [0.86, 0.8], [L, 0.62]]);
  const yBot = (z: number) => {
    let y = 0.3;
    for (const zc of [zf, zr]) { const d = z - zc; if (Math.abs(d) < AR) y = Math.max(y, R + Math.sqrt(AR * AR - d * d)); }
    if (z < -L + 0.12 || z > L - 0.12) y = 0.28;
    return y;
  };
  /** Metà destra dell'anello (x ≥ 0), dal fondo al centro del tetto. */
  const half = (z: number): [number, number][] => {
    const w = halfW(z); const top = yTop(z); const belt = yBelt(z); const bot = yBot(z);
    const cabin = Math.max(0, Math.min(1, (top - belt) / 0.25)); // 0 sul cofano, 1 sul padiglione
    const rw = roofW(z);
    const p3y = belt - 0.1; const p2y = Math.min(bot + 0.13, p3y - 0.03);
    const mix = (a: number, b: number) => a + (b - a) * cabin;
    return [
      [0, bot - 0.02],
      [w * 0.94, bot],
      [w, p2y],
      [w + 0.012, p3y], // la spalla: una piega appena in fuori
      [w - 0.015, belt],
      [mix(w - 0.07, rw + 0.05), mix(belt + 0.015, top - 0.06)],
      [mix(w * 0.55, rw), mix(belt + 0.03, top)],
      [0, mix(belt + 0.04, top + 0.015)],
    ];
  };
  const ring = (z: number): [number, number, number][] => {
    const h = half(z);
    const right = h.map(([x, y]) => [x, y, z] as [number, number, number]);
    const left = h.slice(1, -1).reverse().map(([x, y]) => [-x, y, z] as [number, number, number]);
    return [...right, ...left]; // 14 punti, anello chiuso
  };
  // dove sono i vetri
  const sideGlass = (z: number) => z > -L + 0.44 && z < 0.82 && !(z > -0.64 && z < -0.5) && !(z > -1.4 && z < -1.28);
  const topGlass = (z: number) => (z > 0.16 && z < 0.83) || (z > -L + 0.07 && z < -L + 0.22);
  const faceColor = (k: number, z: number): RGB => {
    const band = k <= 6 ? k : 13 - k; // la stessa fascia a destra e a sinistra
    if (band === 0) return C.black; // fondo
    if (band === 1) return C.plastic; // minigonne e parte bassa dei paraurti
    if (band === 4 && sideGlass(z) && yTop(z) - yBelt(z) > 0.2) return C.glass;
    if ((band === 5 || band === 6) && topGlass(z)) return C.glass;
    return C.white;
  };
  const stations: number[] = [];
  for (let z = -L; z < L - 1e-6; z += 0.05) stations.push(z);
  stations.push(L);
  const rings = stations.map(ring);
  const N = rings[0].length;
  // normali morbide per vertice dell'anello, così la vernice riflette come una superficie liscia
  const nrm = rings.map((rg, i) => rg.map((p, k) => {
    const a = rings[Math.max(0, i - 1)][k]; const b = rings[Math.min(rings.length - 1, i + 1)][k];
    const c = rg[(k + N - 1) % N]; const d = rg[(k + 1) % N];
    const t1 = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const t2 = new Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2]);
    const n = Vector3.Cross(t2, t1).normalize();
    // verso l'esterno: lontano dal centro della carrozzeria (più basso del cofano)
    const out = new Vector3(p[0], p[1] - 0.6, p[2] * 0.4);
    return Vector3.Dot(n, out) < 0 ? n.scale(-1) : n;
  }));
  const pos: number[] = []; const col: number[] = []; const nor: number[] = []; const idx: number[] = [];
  const vert = (p: number[], n: Vector3, c: RGB) => { pos.push(p[0], p[1], p[2]); nor.push(n.x, n.y, n.z); col.push(c[0], c[1], c[2], 1); return pos.length / 3 - 1; };
  for (let i = 0; i < rings.length - 1; i++) {
    const zm = (stations[i] + stations[i + 1]) / 2;
    for (let k = 0; k < N; k++) {
      const k2 = (k + 1) % N; const c = faceColor(k, zm);
      const a = vert(rings[i][k], nrm[i][k], c); const b = vert(rings[i][k2], nrm[i][k2], c);
      const cc = vert(rings[i + 1][k2], nrm[i + 1][k2], c); const d = vert(rings[i + 1][k], nrm[i + 1][k], c);
      idx.push(a, b, cc, a, cc, d);
    }
  }
  // le due chiusure, muso e coda: il poligono dell'anello triangolato, tutto in vernice
  for (const [i, nz] of [[0, -1], [rings.length - 1, 1]] as const) {
    const rg = rings[i]; const n = new Vector3(0, 0, nz);
    const ids = rg.map((p) => vert(p, n, C.white));
    for (const [a, b, c] of triangulate(rg.map(([x, y]) => [x, y] as [number, number]))) idx.push(ids[a], ids[b], ids[c]);
  }
  const loft = new VertexData();
  loft.positions = pos; loft.normals = nor; loft.colors = col; loft.indices = idx;

  // pezzi a parte: fodere dei passaruota e sottoscocca scuri, fari, griglia, specchietti, targhe
  const parts: VertexData[] = [];
  for (const zc of [zf, zr]) parts.push(box(-W + 0.05, W - 0.05, 0.12, R + AR - 0.03, zc - AR, zc + AR, C.black));
  parts.push(box(-W + 0.08, W - 0.08, 0.16, 0.32, zr, zf, C.black));
  for (const sg of [-1, 1]) {
    parts.push(box(sg * (W + 0.06) - 0.07, sg * (W + 0.06) + 0.07, 1.0, 1.11, 0.66, 0.8, C.white)); // specchietto
    parts.push(box(sg * (W + 0.0) - 0.035, sg * (W + 0.0) + 0.035, 0.98, 1.02, 0.7, 0.78, C.black)); // il suo braccio
    // maniglie delle porte
    for (const z of [0.15, -0.95]) parts.push(box(sg * (W + 0.01) - 0.012, sg * (W + 0.01) + 0.012, 0.86, 0.89, z, z + 0.18, C.plastic));
  }
  parts.push(box(-0.3, 0.3, 0.58, 0.64, L - 0.05, L + 0.01, C.black)); // griglia, senza marchio
  parts.push(box(-W + 0.06, W - 0.06, 0.28, 0.46, L - 0.06, L + 0.01, C.plastic)); // paraurti davanti
  parts.push(box(-W + 0.06, W - 0.06, 0.28, 0.48, -L - 0.01, -L + 0.06, C.plastic)); // paraurti dietro
  parts.push(box(-0.42, 0.42, 0.33, 0.43, L + 0.01, L + 0.02, C.black)); // presa d'aria bassa
  parts.push(box(-0.26, 0.26, 0.47, 0.57, L + 0.012, L + 0.022, C.plate));
  parts.push(box(-0.26, 0.26, 0.5, 0.61, -L - 0.02, -L - 0.008, C.plate));
  parts.push(box(-0.6, 0.6, 1.34, 1.38, -L + 0.17, -L + 0.33, C.white)); // spoiler sopra il lunotto
  // linee delle portiere: sottili fessure scure appena fuori dalla fiancata
  for (const sg of [-1, 1]) {
    for (const z of [0.8, -0.57, -1.36]) {
      const w = halfW(z) + 0.006; const y0 = yBot(z) + 0.05; const y1 = yBelt(z) - 0.01;
      parts.push(box(sg * w - 0.004, sg * w + 0.004, y0, y1, z - 0.006, z + 0.006, C.black));
    }
    // il tappo del serbatoio, a destra
    if (sg > 0) parts.push(box(W + 0.003, W + 0.008, 0.78, 0.9, -1.62, -1.5, C.white));
  }
  const all = parts[0];
  for (const p of parts.slice(1)) all.merge(p, true);
  const vd = finish(all);
  vd.merge(loft, true);
  // due mesh: vernice e vetri (riflettono) e plastiche scure (opache)
  const split = (keep: (r: number, g: number, b: number) => boolean) => {
    const P = vd.positions!; const Nn = vd.normals!; const Cc = vd.colors!; const I = vd.indices!;
    const pos2: number[] = []; const nor2: number[] = []; const col2: number[] = []; const idx2: number[] = [];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t];
      if (!keep(Cc[a * 4], Cc[a * 4 + 1], Cc[a * 4 + 2])) continue;
      for (let q = 0; q < 3; q++) {
        const v = I[t + q];
        pos2.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); nor2.push(Nn[v * 3], Nn[v * 3 + 1], Nn[v * 3 + 2]); col2.push(Cc[v * 4], Cc[v * 4 + 1], Cc[v * 4 + 2], 1);
        idx2.push(idx2.length);
      }
    }
    const out = new VertexData(); out.positions = pos2; out.normals = nor2; out.colors = col2; out.indices = idx2; return out;
  };
  const shiny = (r: number, g: number, b: number) => r > 0.85 || (b > r + 0.04 && r < 0.2); // bianco o vetro
  split(shiny).applyToMesh(body);
  const trim = new Mesh('plastiche', scene);
  split((r, g, b) => !shiny(r, g, b)).applyToMesh(trim);
  const matte = new StandardMaterial('plastiche', scene);
  matte.diffuseColor = Color3.White(); matte.specularColor = new Color3(0.08, 0.08, 0.08);
  matte.backFaceCulling = false;
  trim.material = matte; trim.parent = root; trim.isPickable = false;
  const paint = new StandardMaterial('vernice', scene);
  paint.diffuseColor = Color3.White(); paint.specularColor = new Color3(0.55, 0.55, 0.55); paint.specularPower = 80;
  // vernice lucida: riflette un cielo finto (sopra azzurro, all'orizzonte case color ocra, sotto l'asfalto),
  // poco se si guarda di fronte, di più di taglio (fresnel), come una carrozzeria vera
  {
    const env = new DynamicTexture('riflesso', { width: 256, height: 128 }, scene, false);
    const g = env.getContext() as unknown as CanvasRenderingContext2D;
    const sky = g.createLinearGradient(0, 0, 0, 64); sky.addColorStop(0, '#8fbbe0'); sky.addColorStop(1, '#eef4f8');
    g.fillStyle = sky; g.fillRect(0, 0, 256, 64);
    const cols = ['#d9a441', '#e0a383', '#efe3c8', '#b5543c', '#e8cf8a', '#c9b68f'];
    for (let x = 0, k = 0; x < 256; k++) { const w = 14 + ((k * 37) % 22); const h = 10 + ((k * 53) % 16); g.fillStyle = cols[k % cols.length]; g.fillRect(x, 64 - h, w - 2, h); x += w; }
    const ground = g.createLinearGradient(0, 64, 0, 128); ground.addColorStop(0, '#6b6c6f'); ground.addColorStop(1, '#3a3b3e');
    g.fillStyle = ground; g.fillRect(0, 64, 256, 64);
    env.update(false);
    env.coordinatesMode = Texture.EQUIRECTANGULAR_MODE;
    paint.reflectionTexture = env;
    env.level = 0.75;
    paint.reflectionFresnelParameters = new FresnelParameters({ bias: 0.1, power: 2.5, leftColor: new Color3(0.8, 0.8, 0.8), rightColor: new Color3(0.06, 0.06, 0.06) });
  }
  // le normali della carrozzeria sono già verso l'esterno: niente luce "a due facce", che le ribalterebbe
  paint.backFaceCulling = false; paint.twoSidedLighting = false;
  body.material = paint; body.parent = root;

  // ---------- fari: un pezzo a sé, un poco luminoso, così non spariscono in ombra ----------
  {
    const fp: VertexData[] = [];
    for (const sg of [-1, 1]) fp.push(box(sg * 0.53 - 0.2, sg * 0.53 + 0.2, 0.62, 0.7, L - 0.07, L + 0.012, [1, 1, 1]));
    const f0 = fp[0]; f0.merge(fp[1], true);
    const lamps = new Mesh('fari', scene);
    finish(f0).applyToMesh(lamps);
    const lm = new StandardMaterial('fari', scene);
    lm.diffuseColor = new Color3(0.85, 0.88, 0.9); lm.emissiveColor = new Color3(0.55, 0.57, 0.6); lm.specularColor = new Color3(0.6, 0.6, 0.6);
    lamps.material = lm; lamps.parent = root; lamps.isPickable = false;
  }

  // ---------- stop: si accendono in frenata ----------
  const stopParts: VertexData[] = [];
  for (const sg of [-1, 1]) {
    stopParts.push(box(sg * 0.6 - 0.18, sg * 0.6 + 0.18, 0.8, 0.9, -L - 0.008, -L + 0.05, [1, 1, 1]));
    stopParts.push(box(sg * 0.79 - 0.02, sg * 0.79 + 0.02, 0.8, 0.9, -L + 0.02, -L + 0.16, [1, 1, 1])); // girano sul fianco
  }
  const sv0 = stopParts[0]; for (const p of stopParts.slice(1)) sv0.merge(p, true);
  const sv = finish(sv0);
  const stops = new Mesh('stop', scene);
  sv.applyToMesh(stops);
  const brake = new StandardMaterial('stop', scene);
  brake.diffuseColor = new Color3(0.55, 0.08, 0.06); brake.specularColor = Color3.Black();
  stops.material = brake; stops.parent = root;

  // ---------- ruote: copertone con la spalla, cerchio a cinque razze, disco del freno ----------
  const r = cfg.wheelRadius; const tw = 0.205;
  const tyre = colorize(CreateCylinderVertexData({ height: tw, diameter: 2 * r, tessellation: 20 }), C.tyre);
  const wheelParts: VertexData[] = [];
  wheelParts.push(colorize(CreateCylinderVertexData({ height: tw + 0.004, diameter: 2 * r * 0.84, tessellation: 20 }), hexToRgb('#232425'))); // spalla
  wheelParts.push(colorize(CreateCylinderVertexData({ height: tw + 0.008, diameter: 2 * r * 0.64, tessellation: 20 }), hexToRgb('#2a2b2d'))); // canale del cerchio
  wheelParts.push(colorize(CreateCylinderVertexData({ height: tw * 0.4, diameter: 2 * r * 0.5, tessellation: 16 }), hexToRgb('#6f7378'))); // disco del freno
  wheelParts.push(colorize(CreateCylinderVertexData({ height: tw + 0.016, diameter: 0.11, tessellation: 10 }), C.silver)); // mozzo
  for (let k = 0; k < 5; k++) {
    // il cilindro di Babylon ha l'asse lungo y: le razze stanno nel piano xz, girate attorno all'asse
    const sp = box(-0.022, 0.022, -(tw + 0.012) / 2, (tw + 0.012) / 2, 0.03, r * 0.62, C.silver); // razza, lungo il raggio
    sp.transform(Matrix.RotationY((k / 5) * Math.PI * 2));
    wheelParts.push(sp);
  }
  for (const p of wheelParts) tyre.merge(p, true);
  tyre.transform(Matrix.RotationZ(Math.PI / 2)); // asse lungo x
  const wheels = new Mesh('ruote', scene);
  finish(tyre).applyToMesh(wheels);
  const rubber = new StandardMaterial('gomma', scene);
  rubber.diffuseColor = Color3.White(); rubber.specularColor = Color3.Black();
  wheels.material = rubber;
  wheels.thinInstanceSetBuffer('matrix', new Float32Array(16 * 4), 16, false);
  wheels.alwaysSelectAsActiveMesh = true;

  // ---------- ombra finta sotto l'auto ----------
  const blob = new DynamicTexture('ombra', { width: 64, height: 128 }, scene, false);
  const g = blob.getContext() as unknown as CanvasRenderingContext2D;
  const grd = g.createRadialGradient(32, 64, 6, 32, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 128);
  blob.update(); blob.hasAlpha = true;
  const shadow = CreateGround('ombra', { width: cfg.width + 0.5, height: cfg.length + 0.6 }, scene);
  const sm = new StandardMaterial('ombra', scene);
  sm.diffuseTexture = blob; sm.useAlphaFromDiffuseTexture = true; sm.disableLighting = true; sm.emissiveColor = Color3.White();
  sm.zOffset = -6; sm.backFaceCulling = false;
  shadow.material = sm; shadow.isPickable = false;

  for (const m of [body, trim, stops, wheels, shadow]) m.isPickable = false;
  return {
    root, body, trim, brake, wheels, shadow,
    extra: [stops, ...(scene.getMeshByName('fari') ? [scene.getMeshByName('fari') as Mesh] : [])],
    casters: [body, trim, wheels],
    glbWheels: null, glbBrake: null, cabin: proceduralCabin(),
    setBrake(on) { brake.emissiveColor = on ? new Color3(1, 0.12, 0.08) : Color3.Black(); },
  };
}

/**
 * Slot per un modello GLB con licenza: se carConfig.modelUrl è impostato, carica il file e lo mette
 * al posto della carrozzeria disegnata. Il GLB deve avere z in avanti, y in alto, origine a terra.
 */
export async function loadCarGlb(scene: Scene, model: CarModel, url: string) {
  const { ImportMeshAsync } = await import('@babylonjs/core/Loading/sceneLoader');
  await import('@babylonjs/loaders/glTF/2.0');
  const res = await ImportMeshAsync(url, scene);
  const top = res.meshes[0];
  top.parent = model.root;
  model.body.setEnabled(false); model.trim.setEnabled(false);
  return res;
}
