// Le auto tra cui scegliere: l'utilitaria di tevy.dev (CC0) in tre colori, la "Car Concept" dei modelli
// di esempio Khronos (Eric Chadwick, CC BY 4.0) in tre colori, la Toyota Trueno AE86 di Flamestroke (CC BY 4.0),
// la Polo GTI e la Fiesta ST di Ddiaz Design (CC BY-NC-SA 4.0) o l'auto disegnata dal gioco. Crediti in public/auto/CREDITI.md.
// La fisica è la stessa per tutte tranne la Trueno, che ha la trazione dietro e derapa (`physics`).
// Le ruote del modello seguono sospensioni, rotazione e sterzo calcolati da vehicle.ts.
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture';
import '@babylonjs/core/Materials/Textures/Loaders/envTextureLoader';
import type { Vehicle } from './vehicle';
import type { CarConfig } from './carConfig';
import { proceduralCabin, type Cabin } from './carModel';

/**
 * Le ruote di un modello fatte di tanti pezzi sparsi: `parts` dice quali (per nome), `front` un pezzo che sta
 * davanti (un faro). Il gioco li raggruppa per posizione; un pezzo che va da una ruota all'altra si divide in due.
 */
interface WheelParts { parts: RegExp; front: RegExp }
/**
 * Un modello GLB e come montarlo: nomi dei nodi delle ruote (davanti sx, davanti dx, dietro sx, dietro dx)
 * oppure i pezzi da raggruppare.
 */
interface GlbDef { file: string; wheels: [string, string, string, string] | WheelParts; credit: string; variant?: string; cabin?: CabinDef; fix?(mats: any[], res: any): void }
/**
 * L'abitacolo, per la visuale dal cruscotto. Con `wheel` (i pezzi del volante, per nome) gli occhi stanno
 * dietro e sopra il volante, spostati di `eye`; il volante poi gira con lo sterzo. Senza, `eye` è il punto
 * esatto nello spazio dell'auto (x a sinistra, y in su, z in avanti, metri, origine a terra al centro).
 * `hood`: niente interno, si guarda dal cofano. Per i volanti strani (la cloche della Concept): `hub`, il pezzo
 * al centro del volante, e `axis`, l'asse del piantone, invece di ricavarli dalla forma.
 */
interface CabinDef { wheel?: RegExp; eye?: [number, number, number]; hood?: boolean; hub?: RegExp; axis?: [number, number, number] }
export interface CarDef { id: string; name: string; glb?: GlbDef; physics?: Partial<CarConfig> }

const CONCEPT = { file: 'car-concept.glb', wheels: ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'] as [string, string, string, string], credit: 'Auto Concept: Eric Chadwick, Darmstadt Graphics Group, CC BY 4.0', cabin: { wheel: /^InteriorSteering(Wheel|Emblem|Handle)/, hub: /^InteriorSteeringEmblem/, axis: [0, 0.35, -0.94], eye: [0, 0.36, -0.5] } as CabinDef, fix: fixConcept };
// la Trueno resta com'è nel modello originale, scritte e targa comprese
const TRUENO = { file: 'trueno.glb', wheels: ['fl', 'fr', 'rl', 'rr'] as [string, string, string, string], credit: 'Toyota Trueno AE86 (Initial D): Flamestroke, CC BY 4.0', cabin: { hood: true, eye: [0, 1.2, 0.8] } as CabinDef };
/** La Trueno derapa: trazione dietro, retrotreno che si alleggerisce sterzando forte, controsterzo che aiuta. */
const DRIFT: Partial<CarConfig> = { rearDrive: true, drift: 0.42, driftSpeed: 9, driftAngle: 0.6, counterSteer: 0.7, stability: 0.35 };
// Polo e Fiesta: modelli di Ddiaz Design, CC BY-NC-SA 4.0 (il gioco è gratuito), così come sono
const POLO = { file: 'polo.glb', wheels: { parts: /lod0_wheel_|tire_map/, front: /headlightL/ }, credit: 'Volkswagen Polo GTI 2011: Ddiaz Design, CC BY-NC-SA 4.0', cabin: { wheel: /cockpit_steering_wheel/ } };
const FIESTA = { file: 'fiesta.glb', wheels: { parts: /^fiesta:w\d/, front: /Grille/ }, credit: 'Ford Fiesta ST 2013: Ddiaz Design, CC BY-NC-SA 4.0', cabin: { eye: [0.37, 1.2, -0.2] } as CabinDef };
const TEVY = { file: 'utilitaria.glb', wheels: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'] as [string, string, string, string], credit: 'Utilitaria: tevy.dev, CC0', cabin: { wheel: /^steering_wheel/ } };
export const CARS: CarDef[] = [
  { id: 'utilitaria-rossa', name: 'Utilitaria rossa', glb: { ...TEVY, fix: civile('#a3141b') } },
  { id: 'utilitaria-bianca', name: 'Utilitaria bianca', glb: { ...TEVY, fix: civile('#e8e8e4') } },
  { id: 'utilitaria-blu', name: 'Utilitaria blu', glb: { ...TEVY, fix: civile('#1d3a6e') } },
  { id: 'concept-rossa', name: 'Concept rossa', glb: { ...CONCEPT, variant: 'Carmine Candy' } },
  { id: 'concept-perla', name: 'Concept perla', glb: { ...CONCEPT, variant: 'Pearly Swirly' } },
  { id: 'concept-grafite', name: 'Concept grafite', glb: { ...CONCEPT, variant: 'Torched Graphite' } },
  { id: 'trueno', name: 'Trueno AE86 (derapa)', glb: TRUENO, physics: DRIFT },
  { id: 'polo', name: 'Polo GTI', glb: POLO },
  { id: 'fiesta', name: 'Fiesta ST', glb: FIESTA },
  { id: 'disegnata', name: 'Disegnata (leggera)' },
];
/** L'auto disegnata dal gioco: c'è sempre, si usa anche se un modello non si carica. */
export const DISEGNATA = 'disegnata';
const DEFAULT_CAR = 'utilitaria-rossa';
export type CarId = string;
export const creditOf = (id: string) => CARS.find((c) => c.id === id)?.glb?.credit ?? '';
const KEY = 'cronoscalata-babylon:auto';
export function savedCar(): CarId {
  try { const v = localStorage.getItem(KEY) as CarId | null; return CARS.some((c) => c.id === v) ? v! : DEFAULT_CAR; } catch { return DEFAULT_CAR; }
}
function saveCar(id: CarId) { try { localStorage.setItem(KEY, id); } catch { /* pazienza */ } }

const BASE = import.meta.env.BASE_URL;
// I loghi Khronos e 3D Commerce sono marchi esclusi dalla licenza: via dai materiali che li usano.
const LOGO_EMISSIVE = ['Hardware', 'Mirror', 'Brake', 'Rim1', 'Rim2'];

/** Quello che si butta quando si cambia auto: il contenitore e ciò che sta sotto la radice dell'auto. */
interface Loaded { container: TransformNode; extra: TransformNode[] }

export class CarChooser {
  current: CarId = DISEGNATA;
  private loaded: Loaded | null = null;
  private busy: Promise<void> = Promise.resolve();
  /** La fisica di partenza, uguale per tutte le auto senza `physics`. */
  private readonly basePhysics: CarConfig;

  constructor(private scene: Scene, private car: Vehicle) { this.basePhysics = { ...car.cfg }; }

  /** Mette l'auto scelta (la carica la prima volta). Una scelta alla volta. */
  use(id: CarId): Promise<void> {
    this.busy = this.busy.then(() => this.apply(id)).catch((e) => { console.error(e); this.setPhysics(); this.showProcedural(true); this.current = DISEGNATA; });
    saveCar(id);
    return this.busy;
  }

  /** Rimette la fisica di partenza e ci aggiunge quella dell'auto. Le misure non cambiano mai. */
  private setPhysics(extra: Partial<CarConfig> = {}) {
    Object.assign(this.car.cfg, this.basePhysics, extra);
  }

  private showProcedural(on: boolean) {
    const m = this.car.model;
    for (const mesh of [m.body, m.trim, m.wheels, ...m.extra]) mesh.setEnabled(on);
    m.glbWheels = null; m.glbBrake = null;
    if (on) m.cabin = proceduralCabin();
    m.casters = on ? [m.body, m.trim, m.wheels] : m.casters;
    this.car.onModelChange?.();
  }

  private async apply(id: CarId) {
    const def = CARS.find((c) => c.id === id) ?? CARS[0];
    if (this.loaded) {
      for (const n of this.loaded.extra) n.dispose(false, true);
      this.loaded.container.dispose(false, true);
      this.loaded = null;
    }
    this.setPhysics(def.physics);
    if (!def.glb) { this.showProcedural(true); this.current = id; return; }
    this.loaded = await this.loadGlb(def.glb);
    this.current = id;
  }

  private async loadGlb(def: GlbDef): Promise<Loaded> {
    const scene = this.scene;
    const { ImportMeshAsync } = await import('@babylonjs/core/Loading/sceneLoader');
    await import('@babylonjs/loaders/glTF/glTFFileLoader');
    const { KHR_materials_variants } = await import('@babylonjs/loaders/glTF/2.0');
    if (!scene.environmentTexture) {
      // i materiali PBR del modello hanno bisogno di qualcosa da riflettere
      const env = CubeTexture.CreateFromPrefilteredData(`${BASE}auto/ambiente.env`, scene);
      scene.environmentTexture = env;
      scene.environmentIntensity = 1;
    }
    // i materiali del modello si compilano coi riflessi solo se l'ambiente è già pronto
    const env = scene.environmentTexture!;
    if (!env.isReady()) await new Promise<void>((ok) => { const t = setInterval(() => { if (env.isReady()) { clearInterval(t); ok(); } }, 50); });
    const res = await ImportMeshAsync(`${BASE}auto/${def.file}`, scene);
    const top = res.meshes[0] as Mesh;
    if (def.variant) KHR_materials_variants.SelectVariant(top, def.variant);
    def.fix?.(res.meshes.map((m) => m.material).filter(Boolean), res);

    // dove sono le ruote nel modello, e quanto è grande
    top.computeWorldMatrix(true);
    const wheelNode = (name: string) => (res.transformNodes.find((t) => t.name === name) ?? res.meshes.find((t) => t.name === name)) as TransformNode;
    const centerOf = (node: TransformNode) => {
      const { min, max } = node.getHierarchyBoundingVectors(true);
      return { c: min.add(max).scale(0.5), r: Math.max(max.y - min.y, max.z - min.z, max.x - min.x) / 2 };
    };
    const names = Array.isArray(def.wheels) ? def.wheels : null;
    const [wfl, wfr, wrl, wrr] = names ? names.map(wheelNode) : groupWheels(top, res.meshes, def.wheels as WheelParts);
    const W = { fl: wfl, fr: wfr, rl: wrl, rr: wrr };
    const C = Object.fromEntries(Object.entries(W).map(([k, n]) => [k, centerOf(n)])) as Record<keyof typeof W, { c: Vector3; r: number }>;
    const front = C.fl.c.add(C.fr.c).scale(0.5); const rear = C.rl.c.add(C.rr.c).scale(0.5);
    const f = front.subtract(rear).normalize();
    let a = C.fl.c.subtract(C.fr.c).normalize(); // verso la ruota sinistra
    let u = Vector3.Cross(f, a);
    const bodyCenter = top.getHierarchyBoundingVectors(true); const mid = bodyCenter.min.add(bodyCenter.max).scale(0.5);
    if (Vector3.Dot(u, mid.subtract(front.add(rear).scale(0.5))) < 0) { a = a.scale(-1); u = Vector3.Cross(f, a); }
    const wheelbase = Vector3.Distance(front, rear);
    const cfg = this.car.cfg;
    const s = cfg.wheelbase / wheelbase;

    // il modello dentro un contenitore: asse delle ruote in x, alto in y, avanti in z, scala della fisica
    const model = this.car.model;
    const container = new TransformNode('auto-glb', scene);
    container.parent = model.root;
    const rot = new Matrix(); Matrix.FromXYZAxesToRef(a, u, f, rot);
    const R = rot.transpose();
    container.rotationQuaternion = Quaternion.FromRotationMatrix(R);
    container.scaling.setAll(s);
    const centerAxles = front.add(rear).scale(0.5);
    const placed = Vector3.TransformCoordinates(centerAxles, R).scale(s);
    container.position.set(-placed.x, cfg.wheelRadius - placed.y, -placed.z);
    top.parent = container;
    // tutta la gerarchia ricalcolata dall'alto: le matrici dei nodi intermedi erano ancora quelle di prima
    const refresh = () => { container.computeWorldMatrix(true); for (const n of container.getDescendants(false)) (n as TransformNode).computeWorldMatrix?.(true); };
    refresh();

    // ogni ruota su un perno nostro, al suo centro: la fisica lo muove, lo gira e lo sterza
    const rootInv = model.root.computeWorldMatrix(true).clone().invert();
    const pivots: TransformNode[] = [];
    const wheelMeshes: AbstractMesh[] = [];
    for (const [k, node] of Object.entries(W) as [keyof typeof W, TransformNode][]) {
      node.computeWorldMatrix(true);
      const world = centerOf(node).c;
      const local = Vector3.TransformCoordinates(world, rootInv);
      const pv = new TransformNode(`perno-${k}`, scene);
      pv.parent = model.root; pv.position.copyFrom(local);
      pv.computeWorldMatrix(true);
      node.setParent(pv);
      // ruote del modello e ruote della fisica possono avere raggi diversi: si adeguano
      pv.scaling.setAll(cfg.wheelRadius / Math.max(0.05, C[k].r * s));
      pivots.push(pv);
      wheelMeshes.push(...node.getChildMeshes(), ...(node instanceof Mesh ? [node] : []));
    }
    // nello stesso ordine delle ruote della fisica: davanti sinistra, davanti destra, dietro sinistra, dietro destra
    const byX = (p: TransformNode) => p.position.x;
    const fr = pivots.slice(0, 2).sort((p, q) => byX(q) - byX(p)); const rr = pivots.slice(2).sort((p, q) => byX(q) - byX(p));
    const ordered = [fr[0], fr[1], rr[0], rr[1]];

    // il volante (se c'è) resta a parte, su un perno suo, per girare con lo sterzo
    const cabin = buildCabin(def.cabin, res.meshes.filter((m) => m !== top && m.isEnabled() && m.getTotalVertices() > 0 && !wheelMeshes.includes(m)), rootInv, model.root);
    const steering = cabin.wheel ? cabin.wheel.getChildMeshes() : [];

    // la carrozzeria: un pezzo per materiale (da un centinaio di draw call a una trentina)
    const body = res.meshes.filter((m) => m !== top && m.isEnabled() && m.getTotalVertices() > 0 && !wheelMeshes.includes(m) && !steering.includes(m)) as Mesh[];
    const groups = new Map<any, Mesh[]>();
    for (const m of body) { const k = m.material; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(m); }
    const finalMeshes: AbstractMesh[] = [];
    let gi = 0;
    refresh();
    const mergedSources: Mesh[] = [];
    for (const [mat, list] of groups) {
      const merged = mergeInto(list, rootInv, `auto-glb-${gi++}`, scene);
      if (!merged) { finalMeshes.push(...list); continue; }
      merged.material = mat; merged.parent = model.root;
      mergedSources.push(...list);
      finalMeshes.push(merged);
    }
    // gli originali si buttano tutti alla fine (cancellarne uno porterebbe via anche i pezzi appesi sotto)
    for (const m of mergedSources) { m.setEnabled(false); m.isVisible = false; }
    finalMeshes.push(...steering);
    for (const m of [...finalMeshes, ...wheelMeshes]) {
      m.isPickable = false; m.receiveShadows = false;
      // l'auto è sempre davanti alla telecamera: niente scarto per ingombro (quello dei pezzi uniti era vecchio)
      m.computeWorldMatrix(true); m.refreshBoundingInfo({}); m.alwaysSelectAsActiveMesh = true;
    }
    // vetri: trasparenza semplice invece della rifrazione vera, che ridisegna tutta la scena una seconda volta
    for (const mat of new Set([...finalMeshes, ...wheelMeshes].map((m) => m.material).filter(Boolean)) as Set<any>) {
      if (mat.subSurface?.isRefractionEnabled) {
        mat.subSurface.isRefractionEnabled = false;
        mat.alpha = 0.35; mat.transparencyMode = 2; // ALPHABLEND
      }
      if (mat.alpha < 1 && mat.alpha > 0.02) cabin.glass.push({ mat, alpha: mat.alpha });
      // un po' più di luce: le nostre luci sono pensate per i materiali semplici della città
      if ('directIntensity' in mat) { mat.directIntensity = 1.3; mat.environmentIntensity = 1.1; }
    }
    // senza rifrazione non serve più la seconda passata della scena per i vetri
    const helper = (scene as any)._transmissionHelper;
    if (helper) { helper.dispose(); (scene as any)._transmissionHelper = undefined; }

    // stop: il materiale "Brakelight" si accende in frenata
    const brake = [...new Set([...finalMeshes, ...wheelMeshes].map((m) => m.material).filter((m: any) => ['Brakelight', 'light_rear_body', 'light_rear', 'taillight', 'red_glass'].includes(m?.name)))] as any[];
    const base = brake.map((m) => m.emissiveColor?.clone() ?? new Color3(0, 0, 0));
    model.glbBrake = (on) => brake.forEach((m, i) => { m.emissiveColor = on ? new Color3(1, 0.1, 0.05) : base[i]; });

    // via la carrozzeria disegnata; le ruote del modello seguono la fisica
    for (const mesh of [model.body, model.trim, model.wheels, ...model.extra]) mesh.setEnabled(false);
    model.glbWheels = ordered;
    model.casters = [...finalMeshes, ...wheelMeshes];
    model.cabin = cabin;
    this.car.onModelChange?.();
    return { container, extra: [...ordered, ...finalMeshes, ...(cabin.wheel ? [cabin.wheel] : [])] };
  }
}

/**
 * Dove stanno gli occhi di chi guida e il volante. Il volante: i suoi pezzi su un perno al loro centro, con
 * l'asse attorno a cui gira (la direzione in cui il volante è più sottile, rivolta verso chi guida).
 */
function buildCabin(def: CabinDef | undefined, meshes: AbstractMesh[], toLocal: Matrix, root: TransformNode): Cabin {
  const cabin = proceduralCabin();
  if (!def) return cabin;
  cabin.inside = !def.hood;
  const eye = def.eye ?? [0, 0.3, -0.55];
  cabin.eye.set(eye[0], eye[1], eye[2]);
  if (!def.wheel) return cabin;
  const parts = meshes.filter((m) => def.wheel!.test(m.name));
  if (!parts.length) { console.warn('volante non trovato'); return cabin; }
  // i punti del volante nello spazio dell'auto
  const pts: Vector3[] = [];
  for (const m of parts) {
    const pos = m.getVerticesData(VertexBuffer.PositionKind) ?? [];
    const M = m.computeWorldMatrix(true).multiply(toLocal);
    for (let i = 0; i < pos.length; i += 3) { const q = new Vector3(); Vector3.TransformCoordinatesFromFloatsToRef(pos[i], pos[i + 1], pos[i + 2], M, q); pts.push(q); }
  }
  const box = (list: Vector3[]) => list.reduce((a, p) => Vector3.Minimize(a, p), list[0].clone()).add(list.reduce((a, p) => Vector3.Maximize(a, p), list[0].clone())).scale(0.5);
  let c = box(pts);
  const hub = def.hub && parts.find((m) => def.hub!.test(m.name));
  if (hub) {
    const pos = hub.getVerticesData(VertexBuffer.PositionKind) ?? [];
    const M = hub.computeWorldMatrix(true).multiply(toLocal); const hp: Vector3[] = [];
    for (let i = 0; i < pos.length; i += 3) { const q = new Vector3(); Vector3.TransformCoordinatesFromFloatsToRef(pos[i], pos[i + 1], pos[i + 2], M, q); hp.push(q); }
    if (hp.length) c = box(hp);
  }
  // covarianza, poi l'autovettore più piccolo (iterando sulla matrice "rovesciata")
  const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const p of pts) {
    const d = [p.x - c.x, p.y - c.y, p.z - c.z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] += d[i] * d[j];
  }
  const tr = C[0] + C[4] + C[8];
  let v = new Vector3(0.1, 0.3, -1);
  for (let k = 0; k < 60; k++) {
    const w = new Vector3(
      tr * v.x - (C[0] * v.x + C[1] * v.y + C[2] * v.z),
      tr * v.y - (C[3] * v.x + C[4] * v.y + C[5] * v.z),
      tr * v.z - (C[6] * v.x + C[7] * v.y + C[8] * v.z));
    v = w.normalize();
  }
  if (def.axis) v = new Vector3(...def.axis).normalize();
  if (v.z > 0) v.scaleInPlace(-1); // verso chi guida, che sta dietro
  const pivot = new TransformNode('volante', root.getScene());
  pivot.parent = root; pivot.position.copyFrom(c);
  pivot.computeWorldMatrix(true);
  for (const m of parts) m.setParent(pivot);
  cabin.wheel = pivot; cabin.wheelAxis = v;
  cabin.eye.addInPlace(c);
  return cabin;
}

/**
 * Raggruppa i pezzi delle ruote in quattro nodi (davanti sx, davanti dx, dietro sx, dietro dx; destra e sinistra
 * poi le rimette a posto loadGlb guardando dove sta la carrozzeria). I nodi stanno sotto la radice del modello.
 */
function groupWheels(top: AbstractMesh, meshes: AbstractMesh[], spec: WheelParts): TransformNode[] {
  const scene = top.getScene();
  for (const m of meshes) m.computeWorldMatrix(true);
  const all = top.getHierarchyBoundingVectors(true);
  const size = all.max.subtract(all.min); const mid = all.min.add(all.max).scale(0.5);
  // l'auto è più lunga che larga: così si sa qual è l'asse della lunghezza
  const len: 'x' | 'z' = size.x > size.z ? 'x' : 'z'; const lat: 'x' | 'z' = len === 'x' ? 'z' : 'x';
  const frontMesh = meshes.find((m) => spec.front.test(m.name) && m.getTotalVertices() > 0);
  if (!frontMesh) throw new Error('manca il pezzo davanti');
  const frontSign = Math.sign(frontMesh.getBoundingInfo().boundingBox.centerWorld[len] - mid[len]);
  const groups: Record<'fl' | 'fr' | 'rl' | 'rr', AbstractMesh[]> = { fl: [], fr: [], rl: [], rr: [] };
  for (const m of meshes) {
    if (m === top || !spec.parts.test(m.name) || !m.getTotalVertices()) continue;
    const bb = m.getBoundingInfo().boundingBox;
    const wide = bb.maximumWorld[lat] - bb.minimumWorld[lat] > size[lat] * 0.5;
    for (const p of wide ? splitSides(m as Mesh, lat, mid[lat]) : [m]) {
      const c = p.getBoundingInfo().boundingBox.centerWorld;
      const front = Math.sign(c[len] - mid[len]) === frontSign;
      groups[`${front ? 'f' : 'r'}${c[lat] > mid[lat] ? 'l' : 'r'}` as keyof typeof groups].push(p);
    }
  }
  return (['fl', 'fr', 'rl', 'rr'] as const).map((k) => {
    if (!groups[k].length) throw new Error(`nessun pezzo per la ruota ${k}`);
    const g = new TransformNode(`ruota-${k}`, scene);
    g.parent = top;
    for (const p of groups[k]) p.setParent(g);
    return g;
  });
}

/** Divide una mesh in due (i triangoli da una parte e dall'altra di `at` lungo `axis`), e nasconde l'originale. */
function splitSides(m: Mesh, axis: 'x' | 'z', at: number): Mesh[] {
  const M = m.computeWorldMatrix(true);
  const pos = m.getVerticesData(VertexBuffer.PositionKind)!;
  const n = pos.length / 3;
  const idx = m.getIndices() ?? Array.from({ length: n }, (_, i) => i);
  const coord = new Float32Array(n); const v = new Vector3();
  for (let i = 0; i < n; i++) { Vector3.TransformCoordinatesFromFloatsToRef(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], M, v); coord[i] = v[axis]; }
  const kinds = m.getVerticesDataKinds();
  const out: Mesh[] = [];
  for (const side of [1, -1]) {
    const map = new Map<number, number>(); const ni: number[] = [];
    for (let t = 0; t < idx.length; t += 3) {
      const c = (coord[idx[t]] + coord[idx[t + 1]] + coord[idx[t + 2]]) / 3;
      if (Math.sign(c - at) !== side) continue;
      for (const k of [idx[t], idx[t + 1], idx[t + 2]]) { if (!map.has(k)) map.set(k, map.size); ni.push(map.get(k)!); }
    }
    if (!ni.length) continue;
    const piece = new Mesh(`${m.name}-${side > 0 ? 'a' : 'b'}`, m.getScene());
    for (const kind of kinds) {
      const data = m.getVerticesData(kind)!; const stride = data.length / n;
      const nd = new Float32Array(map.size * stride);
      for (const [o, w] of map) for (let s = 0; s < stride; s++) nd[w * stride + s] = data[o * stride + s];
      piece.setVerticesData(kind, nd, false, stride);
    }
    piece.setIndices(ni);
    piece.material = m.material;
    piece.overrideMaterialSideOrientation = m.overrideMaterialSideOrientation;
    piece.parent = m.parent;
    piece.position.copyFrom(m.position); piece.scaling.copyFrom(m.scaling);
    if (m.rotationQuaternion) piece.rotationQuaternion = m.rotationQuaternion.clone(); else piece.rotation.copyFrom(m.rotation);
    piece.computeWorldMatrix(true);
    out.push(piece);
  }
  m.setEnabled(false);
  return out;
}

/**
 * Unisce i pezzi in una mesh sola nello spazio dell'auto (`toLocal` porta dal mondo all'auto).
 * Tiene posizioni, normali e coordinate delle texture (anche le seconde, se qualcuno le usa).
 */
function mergeInto(list: Mesh[], toLocal: Matrix, name: string, scene: Scene): Mesh | null {
  const parts: VertexData[] = [];
  const uv2 = list.some((m) => m.isVerticesDataPresent(VertexBuffer.UV2Kind));
  // le tangenti servono alle mappe delle normali della vernice: si tengono se ce le hanno tutti
  const tangents = list.every((m) => m.isVerticesDataPresent(VertexBuffer.TangentKind));
  for (const m of list) {
    if (!m.getTotalVertices()) continue;
    m.computeWorldMatrix(true);
    const n = m.getTotalVertices();
    const vd = new VertexData();
    vd.positions = Float32Array.from(m.getVerticesData(VertexBuffer.PositionKind) ?? []);
    vd.normals = Float32Array.from(m.getVerticesData(VertexBuffer.NormalKind) ?? new Float32Array(n * 3));
    vd.uvs = Float32Array.from(m.getVerticesData(VertexBuffer.UVKind) ?? new Float32Array(n * 2));
    if (uv2) vd.uvs2 = Float32Array.from(m.getVerticesData(VertexBuffer.UV2Kind) ?? new Float32Array(n * 2));
    if (tangents) vd.tangents = Float32Array.from(m.getVerticesData(VertexBuffer.TangentKind)!);
    const idx = m.getIndices();
    vd.indices = idx ? Array.from(idx) : Array.from({ length: n }, (_, i) => i);
    vd.transform(m.getWorldMatrix().multiply(toLocal));
    // la scala del modello accorcia anche le normali: vanno rimesse a lunghezza 1, se no la luce non c'è
    const N = vd.normals as Float32Array;
    for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
    if (vd.tangents) { const T = vd.tangents as Float32Array; for (let k = 0; k < T.length; k += 4) { const l = Math.hypot(T[k], T[k + 1], T[k + 2]) || 1; T[k] /= l; T[k + 1] /= l; T[k + 2] /= l; } }
    // il verso dei triangoli va tenuto com'era a schermo: se cambia il segno del determinante, si gira
    if ((m.getWorldMatrix().determinant() < 0) !== (toLocal.determinant() < 0)) {
      const I = vd.indices as number[];
      for (let k = 0; k < I.length; k += 3) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
    }
    parts.push(vd);
  }
  if (!parts.length) return null;
  const all = parts[0];
  for (const p of parts.slice(1)) all.merge(p, true);
  const mesh = new Mesh(name, scene);
  all.applyToMesh(mesh);
  // il glTF ha i triangoli in senso antiorario: si tiene lo stesso verso degli originali, se no la luce va sul lato sbagliato
  mesh.overrideMaterialSideOrientation = list[0].overrideMaterialSideOrientation;
  return mesh;
}

/** Una targa italiana col testo dato, da mettere al posto di quella del modello. */
function targa(scene: Scene, text: string) {
  const plate = new DynamicTexture(`targa-${text}`, { width: 512, height: 128 }, scene, true);
  const g = plate.getContext() as unknown as CanvasRenderingContext2D;
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#1d3d8f'; g.fillRect(0, 0, 54, 128); g.fillRect(458, 0, 54, 128);
  g.fillStyle = '#1c1d1f'; g.font = 'bold 76px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  plate.update(true);
  return plate;
}

/** Concept: via i loghi Khronos e 3D Commerce (targa nostra, spalle delle gomme scure, niente texture luminose col logo). */
function fixConcept(mats: any[]) {
  const plate = targa(mats[0].getScene(), 'GE 2810');
  for (const mat of mats) {
    if (LOGO_EMISSIVE.includes(mat.name) || !mat.name) { mat.emissiveTexture = null; }
    if (mat.name === 'License') { mat.albedoTexture = plate; mat.emissiveTexture = null; }
    if (mat.name === 'Tireside') { mat.albedoTexture = null; mat.bumpTexture = null; mat.albedoColor = new Color3(0.03, 0.03, 0.03); }
  }
}

/** L'auto da rally di tevy.dev (rally-car v1, LOD0) resa da strada: via fari supplementari, fango, roll-bar, presa d'aria e livrea; vernice in tinta unita. */
function civile(hex: string) {
  return (mats: any[], res: any) => {
    const paint = Color3.FromHexString(hex).toLinearSpace();
    for (const m of res.meshes as AbstractMesh[]) if (['light_pod', 'mud_flaps', 'roll_cage', 'roof_scoop'].includes(m.name)) m.setEnabled(false);
    for (const t of res.transformNodes as TransformNode[]) if (['light_pod', 'mud_flaps', 'roll_cage', 'roof_scoop'].includes(t.name)) t.setEnabled(false);
    for (const mat of mats) {
      if (['paint_body', 'livery_blue_body', 'livery_blue', 'mud_body', 'mud_light_body', 'mud'].includes(mat.name)) {
        mat.albedoColor = paint.clone(); mat.roughness = 0.25; mat.metallic = 0;
        if (mat.clearCoat) { mat.clearCoat.isEnabled = true; mat.clearCoat.intensity = 1; }
      }
    }
  };
}

