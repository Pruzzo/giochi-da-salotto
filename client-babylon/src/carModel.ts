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
  // fiancata bassa: muso corto, cofano, parabrezza da y 0.95, coda quasi verticale
  parts.push(extrude([
    [-L + 0.03, 0.24], [L - 0.05, 0.24], [L, 0.42], [L - 0.02, 0.62], [L - 0.2, 0.76], [0.95, 0.93],
    [-L + 0.25, 0.97], [-L + 0.05, 0.9], [-L - 0.01, 0.62],
  ], (y) => (y > 0.8 ? W - 0.04 : W), C.white));
  // padiglione: vetri scuri che si stringono verso il tetto
  parts.push(extrude([[0.93, 0.92], [0.08, 1.39], [-L + 0.38, 1.41], [-L + 0.22, 0.95]], (y) => W - 0.07 - (y - 0.92) * 0.32, C.glass));
  // tetto, montanti e specchietti
  parts.push(box(-0.7, 0.7, 1.39, cfg.height, -L + 0.42, 0.06, C.white));
  for (const sg of [-1, 1]) {
    const x = sg * (W - 0.2);
    parts.push(box(x - 0.03, x + 0.03, 0.96, 1.4, -0.62, -0.5, C.white)); // montante centrale
    parts.push(box(x - 0.05, x + 0.05, 0.95, 1.38, -L + 0.3, -L + 0.62, C.white)); // montante posteriore
    parts.push(box(sg * W - 0.06 + sg * 0.08, sg * W + 0.06 + sg * 0.08, 0.98, 1.1, 0.72, 0.86, C.white)); // specchietto
    // passaruota scuri: si vedono attorno alle ruote
    for (const z of [cfg.wheelbase / 2, -cfg.wheelbase / 2]) parts.push(box(sg * W - 0.012, sg * W + 0.012, 0.05, 0.72, z - 0.4, z + 0.4, C.black));
    // fari e luci dietro
    parts.push(box(sg * 0.62 - 0.17, sg * 0.62 + 0.17, 0.62, 0.72, L - 0.12, L - 0.02, C.light));
  }
  // paraurti, griglia, targhe
  parts.push(box(-W + 0.02, W - 0.02, 0.22, 0.44, L - 0.06, L + 0.03, C.plastic));
  parts.push(box(-W + 0.02, W - 0.02, 0.22, 0.48, -L - 0.03, -L + 0.06, C.plastic));
  parts.push(box(-0.45, 0.45, 0.5, 0.6, L - 0.08, L - 0.01, C.black));
  parts.push(box(-0.26, 0.26, 0.3, 0.41, L + 0.03, L + 0.04, C.plate));
  parts.push(box(-0.26, 0.26, 0.55, 0.66, -L - 0.03, -L - 0.02, C.plate));
  const all = parts[0];
  for (const p of parts.slice(1)) all.merge(p, true);
  const vd = finish(all);
  const body = new Mesh('carrozzeria', scene);
  vd.applyToMesh(body);
  const paint = new StandardMaterial('vernice', scene);
  paint.diffuseColor = Color3.White(); paint.specularColor = new Color3(0.35, 0.35, 0.35); paint.specularPower = 48;
  body.material = paint; body.parent = root;

  // ---------- stop: si accendono in frenata ----------
  const stopParts: VertexData[] = [];
  for (const sg of [-1, 1]) stopParts.push(box(sg * 0.64 - 0.17, sg * 0.64 + 0.17, 0.74, 0.88, -L - 0.02, -L + 0.06, [1, 1, 1]));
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
