// La scena di una strada, costruita dal file strada: terreno, strade, ponti, gallerie, palazzi,
// facciate di riempimento, alberi e lampioni. Accanto alla grafica, i collisori per Havok:
// una mesh statica semplice per asfalto, marciapiedi e terreno, box per muri, guardrail e parapetti.
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody';
import { PhysicsShapeMesh } from '@babylonjs/core/Physics/v2/physicsShape';
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Route, SURF, holeOf, nearOf, surfaceOf, terrainOf, type Building, type TrackData } from './track';
import { hexToRgb, rgbToHsl, textures } from './textures';
import { triangulate } from './earcut';

/** Maschere di collisione: le cose ferme e l'auto. */
export const MASK = { static: 1, car: 2 } as const;

export interface WorldOptions { reach?: number; aniso?: number; fogFar?: number; physicsReach?: number; filler?: boolean; carShadow?: number }

export interface World {
  scene: Scene; route: Route; S: TrackData;
  terrain: (x: number, z: number) => number;
  inHole: (x: number, z: number) => boolean;
  sun: DirectionalLight; T: ReturnType<typeof textures>;
  stats: { buildings: number; fillers: number; groundTris: number; boxes: number; prof: Record<string, number> };
  setViewDistance(far: number): void;
  /** Costruisce subito i collisori attorno al punto (gli altri arrivano un po' alla volta). */
  ensurePhysics(x: number, z: number, r?: number): void;
  buildAllPhysics(): void;
  /** L'ombra dell'auto, se c'è: l'auto aggiunge le sue mesh. */
  shadow: ShadowGenerator | null;
}

const SKY = new Color3(0.725, 0.839, 0.933);
const FOG = new Color3(0.788, 0.871, 0.937);

type V3 = [number, number, number];
type Bucket = { pos: number[]; uv: number[] };

export function buildWorld(scene: Scene, S: TrackData, opt: WorldOptions = {}): World {
  const { reach = 260, aniso = 4, fogFar = 520, physicsReach = 45, filler = true, carShadow = 1024 } = opt;
  const route = new Route(S.route);
  // Rally a due: anche i rami ciechi vanno disegnati e hanno la fisica; niente che distingua la strada giusta
  const rally = !!S.rami?.length;
  const paths = [route, ...(S.rami ?? []).map((r) => new Route(r.p))];
  const terrain = terrainOf(S);
  const inHole = holeOf(S);
  const surface = surfaceOf(S);
  const near = nearOf(S, paths, reach);
  const nearPhys = nearOf(S, paths, physicsReach, 5);
  const NX = S.nx; const NY = S.ny; const ST = S.step;
  const inside = (x: number, z: number) => x > 1 && z > 1 && x < (NX - 1) * ST && z < (NY - 1) * ST;
  const prof: Record<string, number> = {}; let t0 = performance.now();
  const lap = (k: string) => { const t = performance.now(); prof[k] = Math.round(t - t0); t0 = t; };
  const T = textures(scene, aniso);
  lap('texture');


  scene.clearColor = new Color4(SKY.r, SKY.g, SKY.b, 1);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = FOG;
  const setViewDistance = (far: number) => { scene.fogStart = far * 0.3; scene.fogEnd = far; };
  setViewDistance(fogFar);
  const hemi = new HemisphericLight('cielo', new Vector3(0, 1, 0), scene);
  hemi.diffuse = new Color3(0.87, 0.93, 1); hemi.groundColor = new Color3(0.36, 0.33, 0.27); hemi.intensity = 0.75;
  hemi.specular = Color3.Black();
  const SUN = new Vector3(-0.55, 0.85, 0.35).normalize();
  const sun = new DirectionalLight('sole', SUN.scale(-1), scene);
  sun.diffuse = new Color3(1, 0.95, 0.86); sun.intensity = 0.75; sun.specular = new Color3(1, 0.97, 0.9);
  // Ombra vera solo per l'auto (come in DiStraction): una mappa piccola che segue l'auto.
  // Va creata prima di compilare i materiali, che poi si congelano. 0 = solo la macchia finta.
  let shadow: ShadowGenerator | null = null;
  if (carShadow > 0) {
    sun.position = new Vector3(0, 50, 0);
    shadow = new ShadowGenerator(carShadow, sun);
    shadow.usePercentageCloserFiltering = true;
    shadow.filteringQuality = ShadowGenerator.QUALITY_LOW;
    shadow.bias = 0.002; shadow.normalBias = 0.01;
    shadow.darkness = 0.15;
    // il sole sta a 40 m dall'auto (Drive lo sposta): profondità fissa, la stima automatica la perdeva
    sun.autoUpdateExtends = true; sun.autoCalcShadowZBounds = false;
    sun.shadowMinZ = 1; sun.shadowMaxZ = 120;
  }
  const RECEIVERS = new Set(['asfalto', 'linee', 'cordolo', 'marciapiedi', 'pedonale', 'terreno']);

  // ---------- materiali e mesh unite per materiale ----------
  const mats: StandardMaterial[] = [];
  const material = (name: string, o: { tex?: any; color?: string; emissive?: string; zOffset?: number; alpha?: number } = {}) => {
    const m = new StandardMaterial(name, scene);
    if (o.tex) m.diffuseTexture = o.tex;
    if (o.color) m.diffuseColor = Color3.FromHexString(o.color);
    if (o.emissive) m.emissiveColor = Color3.FromHexString(o.emissive);
    m.specularColor = Color3.Black();
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
    if (o.zOffset) m.zOffset = o.zOffset;
    if (o.alpha !== undefined) m.alpha = o.alpha;
    mats.push(m);
    return m;
  };
  const meshFrom = (name: string, b: Bucket, mat: StandardMaterial, colors?: number[]) => {
    if (!b.pos.length) return null;
    const vd = new VertexData();
    vd.positions = b.pos;
    vd.indices = Array.from({ length: b.pos.length / 3 }, (_, i) => i);
    if (b.uv.length) vd.uvs = b.uv;
    if (colors) vd.colors = colors;
    const normals: number[] = [];
    VertexData.ComputeNormals(vd.positions, vd.indices, normals);
    vd.normals = normals;
    const m = new Mesh(name, scene);
    vd.applyToMesh(m);
    m.material = mat;
    m.isPickable = false;
    if (shadow && RECEIVERS.has(name)) m.receiveShadows = true;
    m.freezeWorldMatrix();
    m.doNotSyncBoundingInfo = true;
    return m;
  };
  const B = (): Bucket => ({ pos: [], uv: [] });
  const quad = (bk: Bucket, a: V3, b: V3, c: V3, d: V3, ua = [0, 0], ub = [0, 0], uc = [0, 0], ud = [0, 0]) => {
    bk.pos.push(...a, ...b, ...c, ...a, ...c, ...d); bk.uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  };

  // ---------- collisori ----------
  const col = { pos: [] as number[] }; // triangoli del suolo per Havok
  // tutti i triangoli del suolo con la faccia verso l'alto: Havok li tratta da un lato solo
  const tri = (a: V3, b: V3, c: V3) => {
    const ux = b[0] - a[0]; const uz = b[2] - a[2]; const vx = c[0] - a[0]; const vz = c[2] - a[2];
    const ny = uz * vx - ux * vz; // componente verticale di (b - a) × (c - a)
    if (ny < 0) col.pos.push(...a, ...c, ...b); else col.pos.push(...a, ...b, ...c);
  };
  const cquad = (a: V3, b: V3, c: V3, d: V3) => { tri(a, b, c); tri(a, c, d); };
  const boxes: { c: Vector3; q: Quaternion; e: Vector3 }[] = [];
  /** Un muro tra due punti a terra, spesso `thick`, da y0 a y1; `side` sposta lo spessore da una parte. */
  const wallBox = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, thick: number, side = 0) => {
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.2) return;
    const dx = (x1 - x0) / L; const dz = (z1 - z0) / L;
    const nx = -dz; const nz = dx; // normale a sinistra
    const cx = (x0 + x1) / 2 + nx * side * thick / 2; const cz = (z0 + z1) / 2 + nz * side * thick / 2;
    const yaw = Math.atan2(dx, dz); // asse z locale lungo il muro
    boxes.push({ c: new Vector3(cx, (y0 + y1) / 2, cz), q: Quaternion.RotationAxis(Vector3.Up(), yaw), e: new Vector3(thick, y1 - y0, L + thick * 0.5) });
  };

  lap('inizio');
  // ---------- incroci: il percorso ha la precedenza ----------
  // Dove una strada laterale si sovrappone alla carreggiata del percorso, resta un filo sotto:
  // con le quote del modello del terreno sarebbe un gradino (anche di un metro) in mezzo alla strada.
  // Vicino al percorso la laterale si infittisce ogni 2 m, così il raccordo segue la carreggiata.
  const nRoute = route.p.length;
  const nearRoute30 = nearOf(S, route, 30, 5);
  for (const r of S.roads) {
    if (r.k === 'route') continue;
    if (!r.p.some(([x, z]) => nearRoute30(x, z))) continue; // lontana dal percorso: niente da fare
    const reachSide = r.w / 2;
    const dense: [number, number, number][] = []; const denseSw: [number, number][] = [];
    for (let i = 0; i < r.p.length; i++) {
      const a = r.p[i];
      dense.push([a[0], a[1], a[2]]); if (r.sw) denseSw.push(r.sw[i]);
      if (i === r.p.length - 1) break;
      const b = r.p[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nearRoute = (nearRoute30(a[0], a[1]) || nearRoute30(b[0], b[1])) && route.locate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, nRoute).dd < (L / 2 + 12) ** 2;
      const n = nearRoute ? Math.floor(L / 2) : 0;
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1);
        dense.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
        if (r.sw) denseSw.push([r.sw[i][0] && r.sw[i + 1][0] ? 1 : 0, r.sw[i][1] && r.sw[i + 1][1] ? 1 : 0]);
      }
    }
    for (let i = 0; i < dense.length; i++) {
      const p = dense[i];
      if (!nearRoute30(p[0], p[1])) continue;
      const loc = route.locate(p[0], p[1], 0, nRoute);
      const overlap = loc.w / 2 + reachSide + 0.3;
      // ponti e gallerie restano dove sono se passano sopra o sotto; se toccano il percorso alla sua quota si raccordano
      if (loc.dd < overlap * overlap && ((!r.tn && !r.br) || Math.abs(p[2] - loc.y) < 2.5)) {
        p[2] = Math.min(p[2], loc.y - 0.03);
        if (r.sw) denseSw[i] = [0, 0]; // niente marciapiedi della laterale in mezzo al percorso
      }
    }
    r.p = dense; if (r.sw) r.sw = denseSw;
  }

  lap('incroci');
  // ---------- terreno ----------
  let minH = Infinity;
  for (let k = 0; k < S.HG.length; k++) minH = Math.min(minH, S.HG[k] / 10);
  // celle sotto le strade: per la fisica il suolo lì è la strada, non il terreno.
  // `roadTop` è la quota più bassa delle carreggiate entro 1 m dal bordo: il terreno lì deve stare sotto.
  const underRoad = new Uint8Array(NX * NY);
  const roadTop = new Float32Array(NX * NY).fill(Infinity);
  // anche la linea del percorso conta come una carreggiata: dove taglia l'angolo di un incrocio,
  // sotto non c'è asfalto ma il terreno deve stare sotto di lei (fuori da gallerie e ponti)
  const pathRuns: { k: string; w: number; p: [number, number, number][]; tn: number; br: number; path: true }[] = [];
  {
    let run: [number, number, number][] = [];
    const flush = () => { if (run.length > 1) pathRuns.push({ k: 'route', w: Math.min(...S.route.map((q) => q[3])), p: run, tn: 0, br: 0, path: true }); run = []; };
    for (const [x, z, y] of S.route) {
      if (inHole(x, z) || Math.abs(y - terrain(x, z)) > 3) flush(); else run.push([x, z, y]);
    }
    flush();
  }
  for (const r of [...S.roads, ...pathRuns] as (typeof S.roads[number] & { path?: true })[]) {
    const carRoad = r.k === 'route' || r.k === 'car';
    const half = r.w / 2 - 0.2;
    if (half <= 0.3) continue;
    const mark = carRoad ? 2 : 1; // 2: sopra c'è un collisore della strada
    const edge = carRoad ? r.w / 2 + 1.0 : half;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [x0, z0, y0] = r.p[i]; const [x1, z1, y1] = r.p[i + 1];
      const L = Math.hypot(x1 - x0, z1 - z0); const n = Math.ceil(L / 1);
      for (let k = 0; k <= n; k++) {
        const x = x0 + (x1 - x0) * k / n; const z = z0 + (z1 - z0) * k / n; const y = y0 + (y1 - y0) * k / n;
        const R = Math.ceil(edge / ST);
        const ci = Math.round((x - 0.5) / ST); const cj = Math.round((z - 0.5) / ST);
        for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
          const i2 = ci + di; const j2 = cj + dj;
          if (i2 < 0 || j2 < 0 || i2 >= NX || j2 >= NY) continue;
          const d2 = (i2 * ST + 0.5 - x) ** 2 + (j2 * ST + 0.5 - z) ** 2; const kk = j2 * NX + i2;
          if (d2 <= half * half && !r.path) underRoad[kk] = Math.max(underRoad[kk], mark);
          if (carRoad && !r.tn && !r.br && d2 <= edge * edge) roadTop[kk] = Math.min(roadTop[kk], y);
        }
      }
    }
  }
  let groundTris = 0;
  {
    const pos = new Float32Array(NX * NY * 3); const uv = new Float32Array(NX * NY * 2); const colr = new Float32Array(NX * NY * 4);
    const tint: Record<number, string> = { 10: '#a49d92', 1: '#6f9a4a', 6: '#4f7a3a', 7: '#9a958c', 8: '#8f7556', 9: '#a19c93', 5: '#5d7f6a', 2: '#7d7a72', 3: '#a8a49c', 4: '#7d7a72' };
    const cc: Record<number, number[]> = {};
    for (const [k, v] of Object.entries(tint)) cc[+k] = hexToRgb(v);
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const k = j * NX + i; const x = i * ST + 0.5; const z = j * ST + 0.5;
        pos[k * 3] = x; pos[k * 3 + 1] = S.HG[k] / 10; pos[k * 3 + 2] = z;
        uv[k * 2] = x / 6; uv[k * 2 + 1] = z / 6;
        const c = cc[S.SURF[k]] || cc[1];
        const n = 0.92 + 0.12 * ((i * 7 + j * 13) % 5) / 5;
        colr[k * 4] = c[0] * n; colr[k * 4 + 1] = c[1] * n; colr[k * 4 + 2] = c[2] * n; colr[k * 4 + 3] = 1;
      }
    }
    // sotto le carreggiate il terreno scende un poco: non buca l'asfalto nei tratti in pendenza,
    // e fino a 1 m oltre il bordo resta sotto la strada (niente gradini nascosti per la fisica)
    for (let k = 0; k < NX * NY; k++) {
      if (underRoad[k]) pos[k * 3 + 1] -= 0.3;
      if (roadTop[k] !== Infinity) pos[k * 3 + 1] = Math.min(pos[k * 3 + 1], roadTop[k] - 0.15);
    }
    // dettaglio pieno (2 m) vicino alla strada, una maglia da 6 m più in là
    const fine = nearOf(S, paths, 60, 5);
    const idx: number[] = [];
    const P = (k: number): V3 => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
    for (let j = 0; j < NY - 1; j++) {
      for (let i = 0; i < NX - 1; i++) {
        const a = j * NX + i; const b = a + 1; const c = a + NX; const d = c + 1;
        if (S.HOLE[a] || S.HOLE[b] || S.HOLE[c] || S.HOLE[d]) continue; // qui passa una galleria
        if (!fine(i * ST, j * ST)) continue;
        idx.push(a, b, c, b, d, c); // con gli assi destrorsi la faccia davanti guarda in su così
      }
    }
    // per la fisica: maglia da 2 m entro 20 m dal percorso, da 4 m fino a physicsReach; niente sotto l'asfalto
    const physFine = nearOf(S, paths, 20, 5);
    const physCell = (i: number, j: number, K: number) => {
      const a = j * NX + i; const b = a + K; const c = a + K * NX; const d = c + K;
      let holed = false; let road = 0;
      for (let dj = 0; dj <= K; dj++) for (let di = 0; di <= K; di++) { const k = a + dj * NX + di; if (S.HOLE[k]) holed = true; road += underRoad[k] === 2 ? 1 : 0; }
      if (holed || road === (K + 1) * (K + 1)) return;
      tri(P(a), P(c), P(b)); tri(P(b), P(c), P(d)); groundTris += 2;
    };
    for (let j = 0; j < NY - 2; j += 2) {
      for (let i = 0; i < NX - 2; i += 2) {
        if (!nearPhys(i * ST, j * ST)) continue;
        if (physFine(i * ST, j * ST) || physFine((i + 2) * ST, (j + 2) * ST)) { physCell(i, j, 1); physCell(i + 1, j, 1); physCell(i, j + 1, 1); physCell(i + 1, j + 1, 1); }
        else physCell(i, j, 2);
      }
    }
    const normals: number[] = [];
    VertexData.ComputeNormals(pos, idx, normals);
    // le normali devono guardare in su
    let sy = 0; for (let k = 1; k < normals.length; k += 3) sy += normals[k];
    if (sy < 0) for (let k = 0; k < normals.length; k++) normals[k] = -normals[k];
    // pendii ripidi: muri a secco
    const stone = hexToRgb('#9a958a');
    const tintSlope = (k: number, ny: number) => {
      if (ny >= 0.72) return;
      const t = Math.min(1, (0.72 - ny) / 0.2);
      for (let c = 0; c < 3; c++) colr[k * 4 + c] = colr[k * 4 + c] * (1 - t) + stone[c] * t;
    };
    for (let k = 0; k < NX * NY; k++) tintSlope(k, normals[k * 3 + 1]);
    const tm = material('terreno', { tex: T.ground });
    tm.backFaceCulling = true; tm.twoSidedLighting = false;
    const terrainMesh = (name: string, vd: VertexData) => {
      const m = new Mesh(name, scene);
      vd.applyToMesh(m);
      m.material = tm; m.isPickable = false; m.freezeWorldMatrix();
      if (shadow && RECEIVERS.has(name)) m.receiveShadows = true;
    };
    // la maglia vicina usa solo i vertici che le servono
    {
      const used = new Int32Array(NX * NY).fill(-1); const P2: number[] = []; const U2: number[] = []; const C2: number[] = []; const N2: number[] = [];
      const I2 = idx.map((k) => {
        if (used[k] < 0) {
          used[k] = P2.length / 3;
          P2.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); U2.push(uv[k * 2], uv[k * 2 + 1]);
          C2.push(colr[k * 4], colr[k * 4 + 1], colr[k * 4 + 2], 1); N2.push(normals[k * 3], normals[k * 3 + 1], normals[k * 3 + 2]);
        }
        return used[k];
      });
      const vd = new VertexData(); vd.positions = P2; vd.indices = I2; vd.uvs = U2; vd.colors = C2; vd.normals = N2;
      terrainMesh('terreno', vd);
    }
    // la maglia lontana, un poco più bassa: dove si sovrappone a quella vicina, resta sotto
    {
      const K = 3; const cx = Math.floor((NX - 1) / K) + 1; const cy = Math.floor((NY - 1) / K) + 1;
      const P3: number[] = []; const U3: number[] = []; const C3: number[] = []; const I3: number[] = [];
      for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
        const k = j * K * NX + i * K;
        P3.push(pos[k * 3], pos[k * 3 + 1] - 0.15, pos[k * 3 + 2]); U3.push(uv[k * 2], uv[k * 2 + 1]); C3.push(colr[k * 4], colr[k * 4 + 1], colr[k * 4 + 2], 1);
      }
      for (let j = 0; j < cy - 1; j++) for (let i = 0; i < cx - 1; i++) {
        const x = i * K * ST; const z = j * K * ST;
        if (!near(x, z)) continue;
        // tutta dentro la zona vicina: non serve
        if (fine(x, z) && fine(x + K * ST, z) && fine(x, z + K * ST) && fine(x + K * ST, z + K * ST)) continue;
        let holed = false;
        for (let dj = 0; dj <= K; dj++) for (let di = 0; di <= K; di++) if (S.HOLE[(j * K + dj) * NX + i * K + di]) holed = true;
        if (holed) continue;
        const a = j * cx + i; const b = a + 1; const c = a + cx; const d = c + 1;
        I3.push(a, b, c, b, d, c);
      }
      const N3: number[] = [];
      VertexData.ComputeNormals(P3, I3, N3);
      let sy3 = 0; for (let k = 1; k < N3.length; k += 3) sy3 += N3[k];
      if (sy3 < 0) for (let k = 0; k < N3.length; k++) N3[k] = -N3[k];
      const vd = new VertexData(); vd.positions = P3; vd.indices = I3; vd.uvs = U3; vd.colors = C3; vd.normals = N3;
      terrainMesh('terreno-lontano', vd);
    }
    // il prato di fondo, oltre il bordo: sfuma nella nebbia
    const bg = CreateGround('fondo', { width: 8000, height: 8000 }, scene);
    bg.position.set(NX * ST / 2, minH - 3, NY * ST / 2);
    bg.material = material('fondo', { color: '#5f7f48' }); bg.isPickable = false; bg.freezeWorldMatrix();
  }

  lap('terreno');
  // ---------- strade ----------
  const rib = { tunnel: B(), ballast: B(), asph: B(), walk: B(), curb: B(), line: B(), foot: B(), rail: B(), bridge: B(), kerb: B() };
  const posts: V3[] = []; const pillars: V3[] = [];
  const frames = (p: number[][]) => p.map((q, i) => {
    const a = p[Math.max(0, i - 1)]; const b = p[Math.min(p.length - 1, i + 1)];
    let dx = b[0] - a[0]; let dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    return { x: q[0], z: q[1], y: q[2], nx: dz, nz: -dx };
  });
  type F = ReturnType<typeof frames>[number];
  const off = (f: F, d: number, dy = 0): V3 => [f.x + f.nx * d, f.y + dy, f.z + f.nz * d];

  // dentro la carreggiata del percorso (alla sua quota) non si mettono ostacoli delle altre strade:
  // marciapiedi che attraversano un incrocio, parapetti di un ponte che tocca il percorso
  const inRoute = (p: V3, margin = -0.2) => {
    if (!nearRoute30(p[0], p[2])) return false;
    const L = route.locate(p[0], p[2], 0, nRoute);
    return L.dd < (L.w / 2 + margin) ** 2 && Math.abs(p[1] - L.y) < 2.5;
  };
  // nessuna carreggiata sporge sopra il percorso, dentro la sua carreggiata: dove una laterale si innesta
  // su un tratto in pendenza, o una strada del percorso prosegue oltre il bivio, sarebbe uno scalino
  const underRoute = (p: V3, own: boolean): V3 => {
    if (!nearRoute30(p[0], p[2])) return p;
    const L = route.locate(p[0], p[2], 0, nRoute);
    if (L.dd > (L.w / 2 + 4) ** 2 || Math.abs(p[1] - L.y) > 2.5) return p;
    // dentro la carreggiata un filo sotto; fuori può salire, ma come una rampa (40 %), non come un gradino
    const top = L.y + (own ? 0.02 : -0.03) + Math.max(0, Math.sqrt(L.dd) - L.w / 2 - 0.3) * 0.4;
    return p[1] > top ? [p[0], top, p[2]] : p;
  };
  const crossesRoute = (a: V3, b: V3) => inRoute(a) || inRoute(b) || inRoute([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);

  for (const r of S.roads) {
    if (!r.p.some(([x, z]) => near(x, z))) continue;
    const F = frames(r.p); const half = r.w / 2;
    const foot = r.k === 'foot' || r.k === 'steps';
    const carRoad = r.k === 'route' || r.k === 'car';
    let s = 0;
    for (let i = 0; i < F.length - 1; i++) {
      const A = F[i]; const Bf = F[i + 1]; const ds = Math.hypot(Bf.x - A.x, Bf.z - A.z);
      if (!near(A.x, A.z) && !near(Bf.x, Bf.z)) { s += ds; continue; }
      const lift = r.k === 'route' ? 0.04 : foot ? 0.02 : 0.03;
      // le strade del percorso si abbassano solo dove se ne staccano (il pezzo oltre un bivio)
      const branch = (f: F) => r.k === 'route' && !inRoute([f.x, f.y, f.z], 0);
      const U = (v: V3, f: F) => ((r.k === 'route' && !branch(f)) || r.tn || (r.br && !inRoute(v, 2)) ? v : underRoute(v, false));
      const oU = (f: F, d: number, dy = 0): V3 => { const v = U(off(f, d), f); return [v[0], v[1] + dy, v[2]]; };
      quad(foot ? rib.foot : rib.asph, oU(A, -half, lift), oU(A, half, lift), oU(Bf, half, lift), oU(Bf, -half, lift),
        [0, s / 4], [r.w / 4, s / 4], [r.w / 4, (s + ds) / 4], [0, (s + ds) / 4]);
      const phys = nearPhys(A.x, A.z) || nearPhys(Bf.x, Bf.z);
      // il suolo per la fisica: la carreggiata più una banchina che scende sotto il terreno
      if (carRoad && phys) {
        cquad(oU(A, -half), oU(A, half), oU(Bf, half), oU(Bf, -half));
        // la banchina non sporge mai sopra il percorso, neanche quella delle strade del percorso
        const oB = (f: F, d: number): V3 => { const v = underRoute(off(f, d, -0.35), false); return v; };
        if (!r.br && !r.tn) for (const sg of [-1, 1]) cquad(oU(A, sg * half), oB(A, sg * (half + 1.6)), oB(Bf, sg * (half + 1.6)), oU(Bf, sg * half));
      }
      if (r.k === 'route' || (r.k === 'car' && r.w >= 5)) {
        for (const sg of [-1, 1]) {
          const e = half - 0.35;
          quad(rib.line, off(A, sg * e, lift + 0.01), off(A, sg * (e - 0.12), lift + 0.01), off(Bf, sg * (e - 0.12), lift + 0.01), off(Bf, sg * e, lift + 0.01));
        }
        if (r.w >= 6 && Math.floor(s / 3) % 2 === 0) quad(rib.line, off(A, -0.06, lift + 0.01), off(A, 0.06, lift + 0.01), off(Bf, 0.06, lift + 0.01), off(Bf, -0.06, lift + 0.01));
      }
      // cordolo bianco e rosso sul bordo del percorso, dove non c'è marciapiede: si vede dove finisce la strada
      if (r.k === 'route' && !r.tn && !rally) {
        for (const [k, sg] of [[0, 1], [1, -1]]) {
          if (r.sw && r.sw[i][k] && r.sw[i + 1][k]) continue;
          quad(rib.kerb, off(A, sg * (half - 0.3), lift + 0.02), off(A, sg * half, lift + 0.02), off(Bf, sg * half, lift + 0.02), off(Bf, sg * (half - 0.3), lift + 0.02),
            [s / 2, 0], [s / 2, 1], [(s + ds) / 2, 1], [(s + ds) / 2, 0]);
        }
      }
      if (r.sw) {
        for (const [k, sg] of [[0, 1], [1, -1]]) {
          if (!(r.sw[i][k] && r.sw[i + 1][k])) continue;
          const h = 0.16; const w0 = half; const w1 = half + 1.7;
          if (crossesRoute(off(A, sg * (w0 + w1) / 2), off(Bf, sg * (w0 + w1) / 2))) continue;
          quad(rib.walk, off(A, sg * w0, h), off(A, sg * w1, h), off(Bf, sg * w1, h), off(Bf, sg * w0, h), [0, s / 2], [0.85, s / 2], [0.85, (s + ds) / 2], [0, (s + ds) / 2]);
          quad(rib.curb, off(A, sg * w0, 0), off(A, sg * w0, h), off(Bf, sg * w0, h), off(Bf, sg * w0, 0));
          quad(rib.curb, off(A, sg * w1, -0.4), off(A, sg * w1, h), off(Bf, sg * w1, h), off(Bf, sg * w1, -0.4));
          if (phys && carRoad) {
            cquad(off(A, sg * w0, 0), off(A, sg * w0, h), off(Bf, sg * w0, h), off(Bf, sg * w0, 0));
            cquad(off(A, sg * w0, h), off(A, sg * w1, h), off(Bf, sg * w1, h), off(Bf, sg * w0, h));
          }
        }
      }
      // guardrail dove il terreno precipita a lato della strada
      if (carRoad && !r.tn && !r.br) {
        for (const sg of [-1, 1]) {
          const pa = off(A, sg * (half + 2.5)); const pb = off(Bf, sg * (half + 2.5));
          const drop = Math.min(A.y - terrain(pa[0], pa[2]), Bf.y - terrain(pb[0], pb[2]));
          const hasWalk = r.sw && r.sw[i][sg > 0 ? 0 : 1];
          if (drop > 1.6 && !hasWalk && !(r.k !== 'route' && crossesRoute(off(A, sg * (half + 0.45)), off(Bf, sg * (half + 0.45))))) {
            const e = half + 0.45;
            quad(rib.rail, off(A, sg * e, 0.45), off(A, sg * e, 0.78), off(Bf, sg * e, 0.78), off(Bf, sg * e, 0.45));
            if (Math.floor(s / 4) !== Math.floor((s + ds) / 4)) posts.push(off(Bf, sg * (e + 0.08), 0));
            if (phys) { const a = off(A, sg * e); const b = off(Bf, sg * e); wallBox(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.5, Math.max(a[1], b[1]) + 0.8, 0.3, -sg); }
          }
        }
      }
      // ponti: parapetti, impalcato e piloni
      if (r.br) {
        const e = half + 0.35;
        for (const sg of [-1, 1]) {
          if (r.k !== 'route' && (inRoute(off(A, sg * e), 0.6) || inRoute(off(Bf, sg * e), 0.6))) continue;
          quad(rib.bridge, off(A, sg * e, -0.9), off(Bf, sg * e, -0.9), off(Bf, sg * e, 1.0), off(A, sg * e, 1.0));
          quad(rib.bridge, off(A, sg * e, 1.0), off(Bf, sg * e, 1.0), off(Bf, sg * (e - 0.25), 1.0), off(A, sg * (e - 0.25), 1.0));
          quad(rib.bridge, off(A, sg * (e - 0.25), 0), off(Bf, sg * (e - 0.25), 0), off(Bf, sg * (e - 0.25), 1.0), off(A, sg * (e - 0.25), 1.0));
          if (phys && carRoad) { const a = off(A, sg * e); const b = off(Bf, sg * e); wallBox(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.9, Math.max(a[1], b[1]) + 1.0, 0.4, -sg); }
        }
        quad(rib.bridge, off(A, -e, -0.9), off(A, e, -0.9), off(Bf, e, -0.9), off(Bf, -e, -0.9));
        if (Math.floor(s / 24) !== Math.floor((s + ds) / 24) && Bf.y - terrain(Bf.x, Bf.z) > 3) pillars.push([Bf.x, Bf.z, Bf.y - 0.9]);
      }
      s += ds;
    }
    // gallerie: scatola di cemento con soffitto, imbocchi e massicciata sopra
    if (r.tn) {
      const half2 = r.w / 2 + 0.3; const outer = r.w / 2 + 1.6; const inner = 4.3;
      const yMax = Math.max(...F.map((f) => f.y));
      const top = Math.min(yMax + inner + 2.5, Math.max(yMax + inner + 0.8, ...F.map((f) => terrain(f.x, f.z)))) + 0.1;
      for (let i = 0; i < F.length - 1; i++) {
        const A = F[i]; const Bf = F[i + 1];
        for (const sg of [-1, 1]) {
          quad(rib.tunnel, off(A, sg * half2, 0), off(Bf, sg * half2, 0), off(Bf, sg * half2, inner), off(A, sg * half2, inner));
          const a1 = off(A, sg * outer); const b1 = off(Bf, sg * outer); a1[1] = A.y - 1.5; b1[1] = Bf.y - 1.5;
          const a2 = off(A, sg * outer); const b2 = off(Bf, sg * outer); a2[1] = top; b2[1] = top;
          quad(rib.tunnel, a1, b1, b2, a2);
          if (carRoad) { const a = off(A, sg * half2); const b = off(Bf, sg * half2); wallBox(a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.5, Math.max(a[1], b[1]) + inner, 0.5, -sg); }
        }
        quad(rib.tunnel, off(A, -half2, inner), off(A, half2, inner), off(Bf, half2, inner), off(Bf, -half2, inner));
        const p = [off(A, -outer), off(A, outer), off(Bf, outer), off(Bf, -outer)]; p.forEach((q) => { q[1] = top; });
        quad(rib.ballast, p[0], p[1], p[2], p[3]);
      }
      for (const E of [F[0], F[F.length - 1]]) {
        const at = (d: number, y: number): V3 => { const q = off(E, d); q[1] = y; return q; };
        quad(rib.tunnel, at(-outer, E.y + inner), at(outer, E.y + inner), at(outer, top), at(-outer, top));
        for (const sg of [-1, 1]) quad(rib.tunnel, at(sg * half2, E.y - 1.5), at(sg * outer, E.y - 1.5), at(sg * outer, top), at(sg * half2, top));
      }
    }
  }
  meshFrom('asfalto', rib.asph, material('asfalto', { tex: T.asphalt, zOffset: -2 }));
  meshFrom('pedonale', rib.foot, material('pedonale', { tex: T.paving, zOffset: -1 }));
  meshFrom('linee', rib.line, material('linee', { color: '#ecebe4', zOffset: -4 }));
  meshFrom('cordolo', rib.kerb, material('cordolo', { tex: T.kerb, zOffset: -5 }));
  meshFrom('marciapiedi', rib.walk, material('marciapiedi', { tex: T.paving }));
  meshFrom('bordi', rib.curb, material('bordi', { color: '#c9c5bc' }));
  meshFrom('guardrail', rib.rail, material('guardrail', { color: '#b8bcc0' }));
  meshFrom('ponti', rib.bridge, material('ponti', { color: '#b9b4aa' }));
  meshFrom('gallerie', rib.tunnel, material('gallerie', { tex: T.stone, color: '#d8d4cc', emissive: '#3a3833' }));
  meshFrom('massicciata', rib.ballast, material('massicciata', { tex: T.ground, color: '#8d8478' }));
  // ---------- muri a mezza costa (tools/tracciati/genera.py) ----------
  // 'su' regge il monte sopra la strada, 'giu' regge la strada e finisce in un parapetto
  {
    const face = B(); const cap = B();
    for (const w of S.walls ?? []) {
      let u = 0;
      for (let i = 0; i < w.p.length - 1; i++) {
        const [x0, z0, f0, t0] = w.p[i]; const [x1, z1, f1, t1] = w.p[i + 1];
        const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) continue;
        if (!near(x0, z0)) { u += L; continue; }
        const nx = -(z1 - z0) / L * 0.22; const nz = (x1 - x0) / L * 0.22;
        quad(face, [x0, f0, z0], [x1, f1, z1], [x1, t1, z1], [x0, t0, z0], [u / 3, f0 / 3], [(u + L) / 3, f1 / 3], [(u + L) / 3, t1 / 3], [u / 3, t0 / 3]);
        quad(cap, [x0 - nx, t0, z0 - nz], [x1 - nx, t1, z1 - nz], [x1 + nx, t1, z1 + nz], [x0 + nx, t0, z0 + nz]);
        if (nearPhys(x0, z0) || nearPhys(x1, z1)) wallBox(x0, z0, x1, z1, Math.min(f0, f1), Math.max(t0, t1), 0.44);
        u += L;
      }
    }
    meshFrom('muri', face, material('muri', { tex: T.stone, color: '#cfc8bb' }));
    meshFrom('cimase', cap, material('cimase', { color: '#b3ada2' }));
  }
  const thin = (proto: Mesh, mats4: Matrix[], color?: string) => {
    if (!mats4.length) { proto.dispose(); return; }
    const buf = new Float32Array(mats4.length * 16);
    mats4.forEach((m, k) => m.copyToArray(buf, k * 16));
    proto.thinInstanceSetBuffer('matrix', buf, 16, true);
    if (color) proto.material = material(proto.name, { color });
    proto.isPickable = false; proto.freezeWorldMatrix(); proto.doNotSyncBoundingInfo = true;
    proto.alwaysSelectAsActiveMesh = true;
  };
  thin(CreateBox('paletti', { width: 0.12, height: 0.8, depth: 0.12 }, scene), posts.map(([x, y, z]) => Matrix.Translation(x, y + 0.4, z)), '#8e9296');
  thin(CreateBox('piloni', { width: 1.4, height: 1, depth: 1.4 }, scene), pillars.map(([x, z, top]) => {
    const g = terrain(x, z) - 1; return Matrix.Scaling(1, top - g, 1).multiply(Matrix.Translation(x, (top + g) / 2, z));
  }), '#a8a39a');

  lap('strade');
  // ---------- acqua ----------
  {
    const bk = B();
    for (const w of S.water) {
      const F = frames(w.p.map(([x, z]) => [x, z, terrain(x, z) + 0.05]));
      for (let i = 0; i < F.length - 1; i++) {
        if (!inside(F[i].x, F[i].z) || !inside(F[i + 1].x, F[i + 1].z) || !near(F[i].x, F[i].z)) continue;
        quad(bk, off(F[i], -w.w / 2), off(F[i], w.w / 2), off(F[i + 1], w.w / 2), off(F[i + 1], -w.w / 2));
      }
    }
    meshFrom('acqua', bk, material('acqua', { color: '#4d7d8c', zOffset: -1 }));
  }

  lap('acqua');
  // ---------- facciate di riempimento ----------
  // Dove OpenStreetMap non ha palazzi ma la zona è abitata, una fila di case lungo la strada
  // invece del prato vuoto. Solo su terreno quasi piano e lontano da strade e altri palazzi.
  const fillers: Building[] = [];
  if (filler && !rally) {
    const C = 2; const GW = Math.ceil(S.W / C); const GH = Math.ceil(S.H / C);
    const busy = new Uint8Array(GW * GH);
    const mark = (x: number, z: number) => { const i = Math.floor(x / C); const j = Math.floor(z / C); if (i >= 0 && j >= 0 && i < GW && j < GH) busy[j * GW + i] = 1; };
    const isBusy = (x: number, z: number) => { const i = Math.floor(x / C); const j = Math.floor(z / C); return i < 0 || j < 0 || i >= GW || j >= GH || busy[j * GW + i] === 1; };
    const stampPoly = (P: [number, number][], pad: number) => {
      let x0 = 1e9; let x1 = -1e9; let z0 = 1e9; let z1 = -1e9;
      for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let x = x0 - pad; x <= x1 + pad; x += C / 2) for (let z = z0 - pad; z <= z1 + pad; z += C / 2) mark(x, z);
    };
    for (const b of S.buildings) stampPoly(b.p, 2);
    for (const r of S.roads) {
      const pad = r.w / 2 + (r.k === 'route' || r.k === 'car' ? 2 : 0.8);
      for (let i = 0; i < r.p.length - 1; i++) {
        const [xa, za] = r.p[i]; const [xb, zb] = r.p[i + 1];
        const L = Math.hypot(xb - xa, zb - za); const n = Math.max(1, Math.ceil(L));
        for (let k = 0; k <= n; k++) {
          const x = xa + (xb - xa) * k / n; const z = za + (zb - za) * k / n;
          for (let dx = -pad; dx <= pad; dx += C / 2) for (let dz = -pad; dz <= pad; dz += C / 2) if (dx * dx + dz * dz <= pad * pad) mark(x + dx, z + dz);
        }
      }
    }
    for (const w of S.water) for (const [x, z] of w.p) for (let dx = -4; dx <= 4; dx += 1) for (let dz = -4; dz <= 4; dz += 1) mark(x + dx, z + dz);
    // quanto è abitata la zona: palazzi OSM entro 70 m
    const centers = S.buildings.map((b) => [b.p.reduce((a, p) => a + p[0], 0) / b.p.length, b.p.reduce((a, p) => a + p[1], 0) / b.p.length]);
    const crowd = (x: number, z: number) => centers.reduce((n, [cx, cz]) => n + ((cx - x) ** 2 + (cz - z) ** 2 < 70 * 70 ? 1 : 0), 0);
    const PALETTE = ['#d9a441', '#d98c7a', '#e8cf8a', '#e0a383', '#efe3c8', '#c9b68f', '#b5543c', '#e6b98a', '#c97f5f'];
    const ROOFS = ['#5d6066', '#9c4a30', '#5d6066'];
    let k = 0;
    for (let s = 20; s < route.total - 15; s += 13) {
      const p = route.at(s); const d = route.dir(s, 6);
      if (inHole(p.x, p.z) || Math.abs(p.y - terrain(p.x, p.z)) > 1.5) continue; // galleria o ponte
      for (const sg of [-1, 1]) {
        const nx = -d.z * sg; const nz = d.x * sg; // verso l'esterno, sg = 1 a destra
        const front = p.w / 2 + 3.4; const depth = 9; const len = 11;
        const corner = (a: number, b: number): [number, number] => [p.x + d.x * a + nx * b, p.z + d.z * a + nz * b];
        const P = [corner(-len / 2, front), corner(len / 2, front), corner(len / 2, front + depth), corner(-len / 2, front + depth)];
        const cx = p.x + nx * (front + depth / 2); const cz = p.z + nz * (front + depth / 2);
        const su = surface(cx, cz);
        if (su !== SURF.urban && su !== SURF.grass && su !== SURF.paved) continue;
        let free = true;
        for (let a = -len / 2; a <= len / 2 && free; a += 1.5) for (let b = front; b <= front + depth && free; b += 1.5) { const [x, z] = corner(a, b); if (isBusy(x, z) || inHole(x, z)) free = false; }
        if (!free) continue;
        const ys = P.map(([x, z]) => terrain(x, z));
        if (Math.max(...ys) - Math.min(...ys) > 3.5 || Math.abs(ys[0] - p.y) > 3) continue; // pendio: niente case
        if (crowd(cx, cz) < 5) continue; // in campagna resta il prato
        const n = k++;
        fillers.push({ p: [...P, P[0]], h: 9 + 3 * ((n * 7) % 4), c: PALETTE[(n * 5) % PALETTE.length], r: ROOFS[n % 3], st: n % 4 });
        stampPoly(P, 1);
      }
    }
  }

  lap('riempimento');
  // ---------- palazzi ----------
  let shownBuildings = 0;
  {
    const groups = new Map<string, { mat: StandardMaterial; b: Bucket }>();
    const bucket = (key: string, make: () => StandardMaterial) => { if (!groups.has(key)) groups.set(key, { mat: make(), b: B() }); return groups.get(key)!.b; };
    const roofMats: Record<string, () => StandardMaterial> = {
      slate: () => material('ardesia', { tex: T.roofSlate }), terra: () => material('coppi', { tex: T.roofTerra }), flat: () => material('terrazzo', { tex: T.roofFlat }),
    };
    const push = (b: Bucket, tris: V3[], uvs: number[][]) => { for (const t of tris) b.pos.push(...t); for (const u of uvs) b.uv.push(...u); };
    const q4 = (b: Bucket, a: V3, bb: V3, c: V3, d: V3, ua: number[], ub: number[], uc: number[], ud: number[]) => push(b, [a, bb, c, a, c, d], [ua, ub, uc, ua, uc, ud]);
    const roofKind = (hex: string) => { const [h, s] = rgbToHsl(hexToRgb(hex)); return s > 0.25 && h < 0.12 ? 'terra' : 'slate'; };

    [...S.buildings, ...fillers].forEach((bd, n) => {
      const P = bd.p.slice(0, -1);
      if (P.length < 3) return;
      const cx = P.reduce((a, p) => a + p[0], 0) / P.length; const cz = P.reduce((a, p) => a + p[1], 0) / P.length;
      if (!near(cx, cz)) return;
      shownBuildings++;
      const ys = P.map(([x, z]) => terrain(x, z));
      const low = Math.min(...ys) - 0.6; const sorted = [...ys].sort((a, b) => a - b); const ref = sorted[Math.floor(sorted.length / 2)];
      const top = Math.max(...ys) + bd.h - (Math.max(...ys) - ref) * 0.5;
      const gfH = 3.5; const gfTop = Math.min(top, ref + gfH);
      const wall = bucket(`f${bd.c}${bd.st}`, () => material(`facciata${bd.c}${bd.st}`, { tex: T.facade(bd.c, bd.st) }));
      const gf = bucket(`g${bd.c}${n % 3 === 0}`, () => material(`pianoterra${bd.c}`, { tex: T.groundFloor(bd.c, n % 3 === 0) }));
      const base = bucket('stone', () => material('pietra', { tex: T.stone }));
      const phys = nearPhys(cx, cz) || P.some(([x, z]) => nearPhys(x, z));
      // il verso dell'impronta: lo spessore del muro va verso l'interno
      let area2 = 0;
      for (let i = 0; i < P.length; i++) { const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % P.length]; area2 += x0 * z1 - x1 * z0; }
      const inward = area2 > 0 ? -1 : 1;
      let u = 0;
      for (let i = 0; i < P.length; i++) {
        const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % P.length];
        const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) continue;
        const u0 = u; const u1 = u + L;
        if (ref - low > 0.05) q4(base, [x0, low, z0], [x1, low, z1], [x1, ref, z1], [x0, ref, z0], [u0 / 4, 0], [u1 / 4, 0], [u1 / 4, (ref - low) / 4], [u0 / 4, (ref - low) / 4]);
        q4(gf, [x0, ref, z0], [x1, ref, z1], [x1, gfTop, z1], [x0, gfTop, z0], [u0 / 6, 0], [u1 / 6, 0], [u1 / 6, (gfTop - ref) / gfH], [u0 / 6, (gfTop - ref) / gfH]);
        if (top > gfTop) q4(wall, [x0, gfTop, z0], [x1, gfTop, z1], [x1, top, z1], [x0, top, z0], [u0 / 3, 0], [u1 / 3, 0], [u1 / 3, (top - gfTop) / 3], [u0 / 3, (top - gfTop) / 3]);
        if (phys) wallBox(x0, z0, x1, z1, low, ref + 4, 0.8, -inward);
        u = u1;
      }
      // tetto: a padiglione se la pianta è quasi un rettangolo, altrimenti terrazzo piano
      let best: any = null;
      for (let i = 0; i < P.length; i++) {
        const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % P.length];
        const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1) continue;
        const ax = (x1 - x0) / L; const az = (z1 - z0) / L;
        let mnA = 1e9; let mxA = -1e9; let mnB = 1e9; let mxB = -1e9;
        for (const [x, z] of P) { const a = x * ax + z * az; const b = -x * az + z * ax; mnA = Math.min(mnA, a); mxA = Math.max(mxA, a); mnB = Math.min(mnB, b); mxB = Math.max(mxB, b); }
        const area = (mxA - mnA) * (mxB - mnB);
        if (!best || area < best.area) best = { area, ax, az, mnA, mxA, mnB, mxB };
      }
      const polyArea = Math.abs(area2) / 2;
      const rk = roofKind(bd.r);
      if (best && polyArea / best.area > 0.84 && bd.h >= 5) {
        const o = 0.35; const { ax, az } = best;
        const mnA = best.mnA - o; const mxA = best.mxA + o; const mnB = best.mnB - o; const mxB = best.mxB + o;
        const P2 = (a: number, b: number, y: number): V3 => [a * ax - b * az, y, a * az + b * ax];
        const la = mxA - mnA; const lb = mxB - mnB; const rise = Math.min(la, lb) / 2 * 0.42;
        const yb = top; const yt = top + rise; const rb = bucket(`roof${rk}`, roofMats[rk]);
        const c = [P2(mnA, mnB, yb), P2(mxA, mnB, yb), P2(mxA, mxB, yb), P2(mnA, mxB, yb)];
        if (la >= lb) {
          const ma = (mnB + mxB) / 2; const r0 = mnA + lb / 2; const r1 = mxA - lb / 2; const k0 = P2(r0, ma, yt); const k1 = P2(r1, ma, yt);
          q4(rb, c[0], c[1], k1, k0, [0, 0], [la / 3, 0], [(r1 - mnA) / 3, lb / 6], [(r0 - mnA) / 3, lb / 6]);
          q4(rb, c[2], c[3], k0, k1, [la / 3, 0], [0, 0], [(r0 - mnA) / 3, lb / 6], [(r1 - mnA) / 3, lb / 6]);
          push(rb, [c[3], c[0], k0], [[0, 0], [lb / 3, 0], [lb / 6, lb / 6]]);
          push(rb, [c[1], c[2], k1], [[0, 0], [lb / 3, 0], [lb / 6, lb / 6]]);
        } else {
          const ma = (mnA + mxA) / 2; const r0 = mnB + la / 2; const r1 = mxB - la / 2; const k0 = P2(ma, r0, yt); const k1 = P2(ma, r1, yt);
          q4(rb, c[1], c[2], k1, k0, [0, 0], [lb / 3, 0], [(r1 - mnB) / 3, la / 6], [(r0 - mnB) / 3, la / 6]);
          q4(rb, c[3], c[0], k0, k1, [lb / 3, 0], [0, 0], [(r0 - mnB) / 3, la / 6], [(r1 - mnB) / 3, la / 6]);
          push(rb, [c[0], c[1], k0], [[0, 0], [la / 3, 0], [la / 6, la / 6]]);
          push(rb, [c[2], c[3], k1], [[0, 0], [la / 3, 0], [la / 6, la / 6]]);
        }
        push(rb, [c[0], c[1], c[2], c[0], c[2], c[3]], Array(6).fill([0, 0])); // sottotetto
      } else {
        const fb = bucket('roofflat', roofMats.flat);
        for (const [a, b, c] of triangulate(P)) push(fb, [[P[a][0], top, P[a][1]], [P[b][0], top, P[b][1]], [P[c][0], top, P[c][1]]], [[P[a][0] / 3, P[a][1] / 3], [P[b][0] / 3, P[b][1] / 3], [P[c][0] / 3, P[c][1] / 3]]);
        for (let i = 0; i < P.length; i++) {
          const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % P.length];
          q4(wall, [x0, top, z0], [x1, top, z1], [x1, top + 0.9, z1], [x0, top + 0.9, z0], [0, 0.95], [0, 0.95], [0, 0.99], [0, 0.99]);
        }
      }
    });
    let g = 0;
    for (const { mat, b } of groups.values()) meshFrom(`palazzi${g++}`, b, mat);
  }

  lap('palazzi');
  // ---------- alberi ----------
  {
    const close = nearOf(S, paths, 70, 10);
    const mid = nearOf(S, paths, 130, 10);
    // al massimo TREE_BUDGET alberi (si disegnano tutti, anche fuori vista): prima quelli vicini alla strada,
    // poi quelli a media distanza, poi i lontani, diradati quanto serve. I lontani sono senza tronco.
    const TREE_BUDGET = 6000;
    const inView = S.trees.filter(([x, z]) => near(x, z));
    const nClose = inView.filter(([x, z]) => close(x, z)).length;
    const nMid = inView.filter(([x, z]) => !close(x, z) && mid(x, z)).length;
    const nFar = inView.length - nClose - nMid;
    const left = Math.max(0, TREE_BUDGET - nClose);
    const keepMid = Math.min(1, left / Math.max(1, nMid));
    const keepFar = Math.min(0.5, Math.max(0, left - nMid) / Math.max(1, nFar));
    // scelta fissa e sparsa, non a strisce: dipende solo dalla posizione dell'albero
    const pick = (x: number, z: number, f: number) => f >= 1 || ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 + 1) % 1 < f;
    const trees = inView.filter(([x, z]) => close(x, z) || (mid(x, z) ? pick(x, z, keepMid) : pick(x, z, keepFar)));
    const trunk = CreateCylinder('tronchi', { height: 1, diameterTop: 0.28, diameterBottom: 0.44, tessellation: 5, cap: Mesh.NO_CAP }, scene);
    const crown = CreateIcoSphere('chiome', { radius: 1, subdivisions: 1, flat: true }, scene);
    const tm: Matrix[] = []; const cm: Matrix[] = [];
    const colors = new Float32Array(trees.length * 4);
    const greens = ['#4d7a35', '#5b8a3c', '#3f6a30', '#6b8f45', '#46703a'].map(hexToRgb);
    trees.forEach(([x, z, H], k) => {
      // H: altezza misurata dal LiDAR (cima della chioma), se c'è; altrimenti a caso
      let h = 3 + ((k * 37) % 40) / 10; let r = 1.6 + ((k * 53) % 20) / 10; let rv = r * 1.15; let cy = h + r * 0.55;
      // chioma lunga circa due terzi dell'albero, larga un quarto dell'altezza; la cima è a H
      if (H) { rv = H * 0.32; r = Math.max(1.4, Math.min(5, H * 0.26)); h = Math.max(1, H - 1.5 * rv); cy = h + 0.5 * rv; }
      const y = terrain(x, z);
      if (close(x, z)) tm.push(Matrix.Scaling(1, h, 1).multiply(Matrix.Translation(x, y + h / 2, z)));
      cm.push(Matrix.Scaling(r, rv, r).multiply(Matrix.RotationY(k)).multiply(Matrix.Translation(x, y + cy, z)));
      const c = greens[k % greens.length]; colors.set([c[0], c[1], c[2], 1], k * 4);
    });
    thin(trunk, tm, '#5b4330');
    thin(crown, cm);
    if (trees.length) {
      crown.thinInstanceSetBuffer('color', colors, 4, true);
      crown.material = material('chiome', { color: '#ffffff' });
    }
  }

  // ---------- lampioni lungo il percorso ----------
  {
    const lamp = Mesh.MergeMeshes([
      (() => { const m = CreateCylinder('palo', { height: 7, diameterTop: 0.14, diameterBottom: 0.2, tessellation: 6 }, scene); m.position.y = 3.5; return m; })(),
      (() => { const m = CreateBox('braccio', { width: 0.12, height: 0.12, depth: 1.6 }, scene); m.position.set(0, 6.9, -0.8); return m; })(),
    ], true)!;
    lamp.name = 'lampioni';
    const ms: Matrix[] = [];
    for (let s = 10; s < route.total && !rally; s += 32) {
      const p = route.at(s); const d = route.dir(s, 1); const side = Math.floor(s / 32) % 2 ? 1 : -1;
      const nx = -d.z * side; const nz = d.x * side; const o = p.w / 2 + 0.6;
      if (inHole(p.x, p.z)) continue;
      ms.push(Matrix.RotationY(Math.atan2(nx, nz)).multiply(Matrix.Translation(p.x + nx * o, p.y, p.z + nz * o)));
    }
    thin(lamp, ms, '#4a4d50');
  }

  // ---------- partenza e arrivo: due portali a scacchi ----------
  const portalMat = material('scacchi', { tex: T.checker });
  const postMat = material('pali', { color: '#2b2b2b' });
  for (const s of [6, route.total - 2]) {
    const p = route.at(s); const d = route.dir(s, 2); const half = p.w / 2 + 0.6;
    const nx = -d.z; const nz = d.x;
    for (const sg of [-1, 1]) {
      const post = CreateBox('palo', { width: 0.25, height: 5, depth: 0.25 }, scene);
      post.position.set(p.x + nx * half * sg, p.y + 2.5, p.z + nz * half * sg); post.material = postMat; post.freezeWorldMatrix();
      wallBox(post.position.x - d.x * 0.15, post.position.z - d.z * 0.15, post.position.x + d.x * 0.15, post.position.z + d.z * 0.15, p.y - 0.5, p.y + 5, 0.3);
    }
    const banner = CreatePlane('striscione', { width: half * 2, height: 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
    banner.position.set(p.x, p.y + 4.6, p.z); banner.rotation.y = Math.atan2(d.x, d.z);
    banner.material = portalMat; banner.freezeWorldMatrix();
  }

  lap('alberi e lampioni');
  // ---------- fisica: suolo e muri fermi ----------
  // Tutto diviso in riquadri da 50 m, ognuno con i vertici relativi al suo centro: una mesh unica da
  // centinaia di metri, in Havok, perde precisione (il suolo "sale" di decine di centimetri).
  // Per ogni riquadro due corpi: il suolo (attrito pieno) e i muri (scivolosi, come triangoli di box).
  // All'avvio si costruiscono solo i riquadri vicino alla partenza; gli altri un po' alla volta, in
  // ordine lungo il percorso, e comunque prima che l'auto ci arrivi (ensurePhysics).
  const TILE = 50;
  type Tile = { ground: number[]; walls: number[]; s: number; built: boolean };
  const tiles = new Map<string, Tile>();
  const tileOf = (x: number, z: number) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
  const tileAt = (key: string) => { let t = tiles.get(key); if (!t) tiles.set(key, (t = { ground: [], walls: [], s: Infinity, built: false })); return t; };
  for (let k = 0; k < col.pos.length; k += 9) {
    const cx = (col.pos[k] + col.pos[k + 3] + col.pos[k + 6]) / 3; const cz = (col.pos[k + 2] + col.pos[k + 5] + col.pos[k + 8]) / 3;
    const t = tileAt(tileOf(cx, cz));
    for (let q = 0; q < 9; q++) t.ground.push(col.pos[k + q]);
  }
  {
    const corner = new Vector3(); const m = new Matrix();
    const SIGNS = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    const FACES = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]];
    for (const b of boxes) {
      Matrix.ComposeToRef(Vector3.One(), b.q, b.c, m);
      const P = SIGNS.map(([sx, sy, sz]) => { corner.set(sx * b.e.x / 2, sy * b.e.y / 2, sz * b.e.z / 2); return Vector3.TransformCoordinates(corner, m); });
      const t = tileAt(tileOf(b.c.x, b.c.z));
      for (const f of FACES) for (const i of f) t.walls.push(P[i].x, P[i].y, P[i].z);
    }
  }
  for (let s = 0; s <= route.total; s += 10) {
    const p = route.at(s);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const t = tiles.get(tileOf(p.x + di * TILE * 0.6, p.z + dj * TILE * 0.6));
      if (t) t.s = Math.min(t.s, s);
    }
  }
  const staticMesh = (name: string, pos: number[], friction: number, restitution: number) => {
    let ox = 0; let oy = 0; let oz = 0; const n = pos.length / 3;
    for (let k = 0; k < pos.length; k += 3) { ox += pos[k]; oy += pos[k + 1]; oz += pos[k + 2]; }
    ox /= n; oy /= n; oz /= n;
    const local = new Float32Array(pos.length);
    for (let k = 0; k < pos.length; k += 3) { local[k] = pos[k] - ox; local[k + 1] = pos[k + 1] - oy; local[k + 2] = pos[k + 2] - oz; }
    const m = new Mesh(name, scene);
    const vd = new VertexData(); vd.positions = local; vd.indices = Array.from({ length: n }, (_, i) => i);
    vd.applyToMesh(m);
    m.position.set(ox, oy, oz);
    m.isVisible = false; m.isPickable = false; m.freezeWorldMatrix();
    const body = new PhysicsBody(m, PhysicsMotionType.STATIC, false, scene);
    const shape = new PhysicsShapeMesh(m, scene);
    shape.material = { friction, restitution };
    shape.filterMembershipMask = MASK.static;
    body.shape = shape;
  };
  const build = (t: Tile) => {
    if (t.built) return;
    t.built = true;
    if (t.ground.length) staticMesh('suolo-fisica', t.ground, 0.9, 0);
    if (t.walls.length) staticMesh('muri-fisica', t.walls, 0.05, 0.15);
    t.ground = []; t.walls = [];
  };
  /** Costruisce subito i riquadri attorno a (x, z). */
  const ensurePhysics = (x: number, z: number, r = 60) => {
    for (let dz = -r; dz <= r; dz += TILE / 2) for (let dx = -r; dx <= r; dx += TILE / 2) {
      const t = tiles.get(tileOf(x + dx, z + dz)); if (t && !t.built) build(t);
    }
  };
  const queue = [...tiles.values()].sort((a, b) => a.s - b.s);
  const start = route.at(0);
  ensurePhysics(start.x, start.z, 80);
  // il resto, pochi millisecondi per fotogramma
  const bg = scene.onBeforeRenderObservable.add(() => {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 4) build(queue.shift()!);
    if (!queue.length) scene.onBeforeRenderObservable.remove(bg);
  });
  const buildAllPhysics = () => { while (queue.length) build(queue.shift()!); };

  lap('fisica');
  for (const m of mats) m.freeze();
  return {
    scene, route, S, terrain, inHole, sun, T, setViewDistance, ensurePhysics, buildAllPhysics, shadow,
    stats: { buildings: shownBuildings, fillers: fillers.length, groundTris, boxes: boxes.length, prof },
  };
}
