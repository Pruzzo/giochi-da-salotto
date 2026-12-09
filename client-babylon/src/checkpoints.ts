// I portali lungo il percorso: si prendono in ordine, ognuno dà un tempo intermedio.
// Pali come thin instance, striscioni in una mesh sola: due draw call in tutto, più una per il prossimo.
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Route } from './track';

export interface Gate { s: number; x: number; y: number; z: number; yaw: number; half: number }

/** Un portale ogni `every` metri, l'ultimo prima dell'arrivo almeno 120 m prima. */
export function gatesFor(route: Route, every = 280): Gate[] {
  const out: Gate[] = [];
  for (let s = every; s < route.total - 120; s += every) {
    const p = route.at(s); const d = route.dir(s, 3);
    out.push({ s, x: p.x, y: p.y, z: p.z, yaw: Math.atan2(d.x, d.z), half: p.w / 2 + 0.7 });
  }
  return out;
}

export class GateView {
  private next: Mesh;
  constructor(scene: Scene, readonly gates: Gate[]) {
    const tex = new DynamicTexture('portale', { width: 128, height: 32 }, scene, true);
    const g = tex.getContext() as unknown as CanvasRenderingContext2D;
    // strisce diagonali rosse e bianche, come le transenne
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 128, 32);
    g.fillStyle = '#c6202c';
    for (let x = -32; x < 160; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); }
    tex.update(true);
    const mat = new StandardMaterial('portale', scene);
    mat.diffuseTexture = tex; mat.emissiveColor = new Color3(0.25, 0.25, 0.25); mat.specularColor = Color3.Black(); mat.backFaceCulling = false;

    // striscioni: un quad per portale, tutti nella stessa mesh
    const pos: number[] = []; const uv: number[] = []; const idx: number[] = [];
    const posts: Matrix[] = [];
    for (const gt of gates) {
      const rx = Math.cos(gt.yaw); const rz = -Math.sin(gt.yaw); // di lato alla strada
      const y0 = gt.y + 3.7; const y1 = gt.y + 4.5;
      const b = pos.length / 3;
      for (const [sx, y, u, v] of [[-1, y0, 0, 0], [1, y0, gt.half / 1.6, 0], [1, y1, gt.half / 1.6, 1], [-1, y1, 0, 1]] as const) {
        pos.push(gt.x + rx * gt.half * sx, y, gt.z + rz * gt.half * sx); uv.push(u, v);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      for (const sx of [-1, 1]) posts.push(Matrix.Translation(gt.x + rx * gt.half * sx, gt.y + 2.25, gt.z + rz * gt.half * sx));
    }
    const banners = new Mesh('striscioni', scene);
    const vd = new VertexData(); vd.positions = pos; vd.uvs = uv; vd.indices = idx;
    const normals: number[] = []; VertexData.ComputeNormals(pos, idx, normals); vd.normals = normals;
    vd.applyToMesh(banners); banners.material = mat; banners.isPickable = false; banners.freezeWorldMatrix();

    const pole = CreateBox('pali-portali', { width: 0.22, height: 4.5, depth: 0.22 }, scene);
    const pm = new StandardMaterial('pali-portali', scene); pm.diffuseColor = new Color3(0.17, 0.17, 0.17); pm.specularColor = Color3.Black();
    pole.material = pm; pole.isPickable = false;
    const buf = new Float32Array(posts.length * 16); posts.forEach((m, k) => m.copyToArray(buf, k * 16));
    pole.thinInstanceSetBuffer('matrix', buf, 16, true);
    pole.alwaysSelectAsActiveMesh = true;

    // il prossimo portale: una fascia luminosa sotto lo striscione
    this.next = CreatePlane('prossimo', { width: 1, height: 0.25, sideOrientation: Mesh.DOUBLESIDE }, scene);
    const nm = new StandardMaterial('prossimo', scene);
    nm.emissiveColor = new Color3(1, 0.85, 0.2); nm.disableLighting = true;
    this.next.material = nm; this.next.isPickable = false;
    this.show(0);
  }

  /** Evidenzia il portale k (o nessuno). */
  show(k: number) {
    const gt = this.gates[k];
    this.next.setEnabled(!!gt);
    if (!gt) return;
    this.next.position.set(gt.x, gt.y + 3.55, gt.z);
    this.next.rotation.y = gt.yaw;
    this.next.scaling.x = gt.half * 2;
  }
}
