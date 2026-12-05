// La telecamera da inseguimento: alle spalle dell'auto, morbida, guarda un po' avanti.
// Non entra nei muri: un raggio dall'auto alla posizione voluta la ferma prima dell'ostacolo.
// In galleria resta sotto il soffitto.
import type { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import type { Vehicle } from './vehicle';
import type { World } from './world';
import { MASK } from './world';

export class ChaseCamera {
  readonly camera: FreeCamera;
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

  update(dt: number) {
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
}
