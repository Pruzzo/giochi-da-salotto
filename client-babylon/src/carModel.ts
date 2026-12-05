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
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { triangulate } from './earcut';
import { hexToRgb } from './textures';
import type { CarConfig } from './carConfig';

type RGB = [number, number, number];
const C = {
  white: hexToRgb('#f2f2ee'), glass: hexToRgb('#1f2a33'), black: hexToRgb('#1b1c1e'), plastic: hexToRgb('#2d2f33'),
  light: hexToRgb('#e9eef2'), silver: hexToRgb('#b9bdc2'), tyre: hexToRgb('#161616'), plate: hexToRgb('#f4f4f4'),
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
  brake: StandardMaterial;
  wheels: Mesh; // una mesh, quattro thin instance
  shadow: Mesh;
  setBrake(on: boolean): void;
}

export function buildCarModel(scene: Scene, cfg: CarConfig): CarModel {
  const L = cfg.length / 2; const W = cfg.width / 2;
  const root = new TransformNode('auto', scene);

  // ---------- carrozzeria ----------
  const parts: VertexData[] = [];
  const zf = cfg.wheelbase / 2; const zr = -cfg.wheelbase / 2; const ar = cfg.wheelRadius + 0.06; // raggio dei passaruota
  const arch = (zc: number) => {
    // semicerchio sopra la ruota, da davanti a dietro (il profilo gira da davanti verso dietro sul fondo)
    const pts: [number, number][] = [];
    for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; pts.push([zc + Math.cos(a) * ar, cfg.wheelRadius + Math.sin(a) * ar]); }
    return pts;
  };
  const sill = 0.3;
  // fiancata: dal muso in basso, lungo il fondo con i passaruota, su per la coda, sul cofano
  const side: [number, number][] = [
    [L - 0.04, sill], ...arch(zf),
    ...arch(zr), [-L + 0.04, sill], [-L - 0.01, 0.55], [-L + 0.03, 0.95], [0.95, 0.9], [L - 0.2, 0.74], [L, 0.6], [L + 0.01, 0.42],
  ];
  const bodyHalf = (y: number) => (y > 0.8 ? W - 0.03 : W);
  parts.push(extrude(side, bodyHalf, C.white));
  // fodere dei passaruota: scure, appena dentro la fiancata
  for (const zc of [zf, zr]) parts.push(box(-W + 0.04, W - 0.04, 0.05, cfg.wheelRadius + ar - 0.02, zc - ar, zc + ar, C.black));
  // padiglione nel colore della carrozzeria, più stretto in alto
  const cab: [number, number][] = [[0.95, 0.9], [0.05, 1.4], [-L + 0.47, 1.44], [-L + 0.07, 0.95]];
  const cabHalf = (y: number) => W - 0.08 - Math.max(0, y - 0.9) * 0.28;
  parts.push(extrude(cab, cabHalf, C.white));
  // vetri: un velo scuro appena fuori dal padiglione
  const glassSide = (poly: [number, number][], sg: number) => {
    const P = poly.map(([z, y]) => [sg * (cabHalf(y) + 0.006), y, z] as [number, number, number]);
    const pos: number[] = []; const idx: number[] = [];
    for (const p of P) pos.push(...p);
    for (const [a, b, c] of triangulate(poly)) { if (sg > 0) idx.push(a, b, c); else idx.push(a, c, b); }
    const vd = new VertexData(); vd.positions = pos; vd.indices = idx; return colorize(vd, C.glass);
  };
  for (const sg of [-1, 1]) {
    parts.push(glassSide([[0.82, 0.96], [0.12, 1.34], [-0.5, 1.36], [-0.5, 0.96]], sg));
    parts.push(glassSide([[-0.62, 0.96], [-0.62, 1.36], [-L + 0.58, 1.38], [-L + 0.22, 1.0]], sg));
  }
  // parabrezza e lunotto: quadrilateri sulle facce inclinate, spostati di poco verso l'esterno
  const slanted = (z0: number, y0: number, z1: number, y1: number, inset: number) => {
    const dz = z1 - z0; const dy = y1 - y0; const L2 = Math.hypot(dz, dy);
    let nz = dy / L2; let ny = -dz / L2; if (ny < 0) { nz = -nz; ny = -ny; }
    const e = 0.006; const a = [z0 + nz * e, y0 + ny * e]; const b = [z1 + nz * e, y1 + ny * e];
    const pos = [-cabHalf(y0) + inset, a[1], a[0], cabHalf(y0) - inset, a[1], a[0], cabHalf(y1) - inset, b[1], b[0], -cabHalf(y1) + inset, b[1], b[0]];
    const vd = new VertexData(); vd.positions = pos; vd.indices = [0, 1, 2, 0, 2, 3]; return colorize(vd, C.glass);
  };
  parts.push(slanted(0.9, 0.93, 0.1, 1.37, 0.06));
  { // lunotto sulla faccia posteriore del padiglione, dal 12 % al 90 % della sua altezza
    const [za, ya] = cab[3]; const [zb, yb] = cab[2];
    const at = (t: number) => [za + (zb - za) * t, ya + (yb - ya) * t];
    const [z0, y0] = at(0.9); const [z1, y1] = at(0.12);
    parts.push(slanted(z0, y0, z1, y1, 0.08));
  }
  // specchietti, fari, paraurti sottili, targhe
  for (const sg of [-1, 1]) {
    parts.push(box(sg * W - 0.06 + sg * 0.08, sg * W + 0.06 + sg * 0.08, 0.98, 1.1, 0.72, 0.86, C.white));
    parts.push(box(sg * 0.62 - 0.18, sg * 0.62 + 0.18, 0.6, 0.7, L - 0.1, L - 0.01, C.light));
  }
  parts.push(box(-W + 0.03, W - 0.03, sill, 0.44, L - 0.03, L + 0.03, C.plastic));
  parts.push(box(-W + 0.03, W - 0.03, sill, 0.47, -L - 0.03, -L + 0.03, C.plastic));
  parts.push(box(-0.42, 0.42, 0.47, 0.56, L - 0.06, L + 0.015, C.black));
  parts.push(box(-0.26, 0.26, 0.32, 0.43, L + 0.03, L + 0.04, C.plate));
  parts.push(box(-0.26, 0.26, 0.58, 0.69, -L - 0.02, -L - 0.01, C.plate));
  const all = parts[0];
  for (const p of parts.slice(1)) all.merge(p, true);
  const vd = finish(all);
  const body = new Mesh('carrozzeria', scene);
  vd.applyToMesh(body);
  const paint = new StandardMaterial('vernice', scene);
  paint.diffuseColor = Color3.White(); paint.specularColor = new Color3(0.3, 0.3, 0.3); paint.specularPower = 48;
  paint.backFaceCulling = false; paint.twoSidedLighting = true;
  body.material = paint; body.parent = root;

  // ---------- stop: si accendono in frenata ----------
  const stopParts: VertexData[] = [];
  for (const sg of [-1, 1]) stopParts.push(box(sg * 0.66 - 0.15, sg * 0.66 + 0.15, 0.72, 0.86, -L - 0.005, -L + 0.06, [1, 1, 1]));
  const sv = finish(stopParts[0].merge(stopParts[1], true));
  const stops = new Mesh('stop', scene);
  sv.applyToMesh(stops);
  const brake = new StandardMaterial('stop', scene);
  brake.diffuseColor = new Color3(0.55, 0.08, 0.06); brake.specularColor = Color3.Black();
  stops.material = brake; stops.parent = root;

  // ---------- ruote: copertone nero e cerchio grigio ----------
  const r = cfg.wheelRadius;
  const tyre = colorize(CreateCylinderVertexData({ height: 0.205, diameter: 2 * r, tessellation: 14 }), C.tyre);
  const rim = colorize(CreateCylinderVertexData({ height: 0.215, diameter: 2 * r * 0.62, tessellation: 10 }), C.silver);
  const spoke = box(-0.108, 0.108, -0.03, 0.03, -r * 0.55, r * 0.55, C.silver); // si vede girare
  spoke.transform(Matrix.RotationZ(Math.PI / 2));
  tyre.merge(rim, true); tyre.merge(spoke, true);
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

  for (const m of [body, stops, wheels, shadow]) m.isPickable = false;
  return {
    root, body, brake, wheels, shadow,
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
  model.body.setEnabled(false);
  return res;
}
