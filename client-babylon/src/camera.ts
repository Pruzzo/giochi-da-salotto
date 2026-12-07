// La telecamera, con due visuali.
// Da dietro: alle spalle dell'auto, morbida, guarda un po' avanti. Non entra nei muri: un raggio dall'auto
// alla posizione voluta la ferma prima dell'ostacolo. In galleria resta sotto il soffitto.
// Dal cruscotto: agli occhi di chi guida, ferma con l'auto (beccheggio compreso, rollio no); i vetri si
// schiariscono. Le auto senza interno (la Trueno, quella disegnata) si guardano dal cofano.
import type { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import type { Vehicle } from './vehicle';
import type { Cabin } from './carModel';
import type { World } from './world';
import { MASK } from './world';

export type View = 'dietro' | 'cruscotto';
export const VIEWS: View[] = ['dietro', 'cruscotto'];
const VIEW_KEY = 'cronoscalata-babylon:visuale';
export function savedView(): View {
  try { const v = localStorage.getItem(VIEW_KEY) as View | null; return v && VIEWS.includes(v) ? v : 'dietro'; } catch { return 'dietro'; }
}
export function saveView(v: View) { try { localStorage.setItem(VIEW_KEY, v); } catch { /* pazienza */ } }

export class ChaseCamera {
  readonly camera: FreeCamera;
  view: View = savedView();
  /** I vetri schiariti adesso (dell'auto montata), per rimetterli com'erano. */
  private clearGlass: Cabin | null = null;
  private dir = new Vector3(0, 0, 1);
  distance = 7.2;
  height = 3.3;
  private pos = new Vector3();
  private look = new Vector3();
  private ray = new PhysicsRaycastResult();
  private first = true;

  constructor(private scene: Scene, private car: Vehicle, private world: World) {
    this.camera = new FreeCamera('inseguimento', new Vector3(0, 5, -10), scene);
    this.camera.minZ = 0.25;
    this.camera.maxZ = 900;
    this.camera.fov = 1.05;
  }

  snap() { this.first = true; }

  setView(v: View) { this.view = v; saveView(v); this.first = true; }

  /** Vetri chiari dal cruscotto, com'erano da dietro; segue anche i cambi d'auto. */
  private glass() {
    const cab = this.car.model.cabin;
    const want = this.view === 'cruscotto' && cab.inside ? cab : null;
    if (want === this.clearGlass) return;
    for (const g of this.clearGlass?.glass ?? []) g.mat.alpha = g.alpha;
    for (const g of want?.glass ?? []) g.mat.alpha = Math.min(g.alpha, 0.12);
    this.clearGlass = want;
  }

  update(dt: number) {
    this.glass();
    if (this.view === 'cruscotto') { this.cockpit(dt); return; }
    this.camera.minZ = 0.25;
    const car = this.car;
    const p = car.position;
    const f = car.forward();
    const flat = new Vector3(f.x, 0, f.z);
    if (flat.lengthSquared() < 0.01) flat.set(0, 0, 1);
    flat.normalize();
    // in retro la telecamera resta dietro il muso, non si gira
    const speed = Math.max(0, car.speed);
    const dist = this.distance + Math.min(2, speed * 0.07);
    const want = p.add(flat.scale(-dist)); want.y = p.y + this.height;
    // si guarda un po' in basso davanti all'auto: l'auto resta sopra i pulsanti, la strada si vede lontano
    const look = p.add(flat.scale(6 + speed * 0.25)); look.y = p.y + 0.1;

    // non nei muri
    const from = p.add(new Vector3(0, 1.3, 0));
    const engine = this.scene.getPhysicsEngine() as PhysicsEngine;
    engine.raycastToRef(from, want, this.ray, { collideWith: MASK.static });
    if (this.ray.hasHit) {
      const d = Vector3.Distance(from, this.ray.hitPointWorld);
      const dir = want.subtract(from).normalize();
      want.copyFrom(from.add(dir.scale(Math.max(0.5, d - 0.4))));
    }
    const k = this.first ? 1 : 1 - Math.exp(-dt * 5);
    const kl = this.first ? 1 : 1 - Math.exp(-dt * 8);
    this.first = false;
    this.pos = Vector3.Lerp(this.pos, want, k);
    this.look = Vector3.Lerp(this.look, look, kl);
    // sopra il terreno; in galleria sotto il soffitto
    const w = this.world;
    if (w.inHole(this.pos.x, this.pos.z)) this.pos.y = Math.min(this.pos.y, p.y + 3.0);
    else this.pos.y = Math.max(this.pos.y, w.terrain(this.pos.x, this.pos.z) + 1.0);
    this.camera.position.copyFrom(this.pos);
    this.camera.setTarget(this.look);
  }

  /** Agli occhi di chi guida: la posizione segue l'auto, lo sguardo un filo addolcito (le buche non fanno ballare tutto). */
  private cockpit(dt: number) {
    const cab = this.car.model.cabin;
    const M = this.car.model.root.computeWorldMatrix(true);
    const eye = Vector3.TransformCoordinates(cab.eye, M);
    // un filo in basso: si vede la strada vicina sopra il cruscotto
    const f = Vector3.TransformNormal(new Vector3(0, cab.inside ? -0.1 : -0.04, 1), M).normalize();
    const k = this.first ? 1 : 1 - Math.exp(-dt * 14);
    this.first = false;
    this.dir = Vector3.Lerp(this.dir, f, k).normalize();
    this.camera.minZ = 0.05;
    this.camera.position.copyFrom(eye);
    this.camera.setTarget(eye.add(this.dir));
  }
}
