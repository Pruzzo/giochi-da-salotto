// Una sessione di guida: mondo, auto, telecamera e dove si è arrivati lungo il percorso.
// La usano sia la pagina del prototipo sia il gioco vero (stage.ts). Non sa niente di modalità e server.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { IBasePhysicsCollisionEvent } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { carConfig } from './carConfig';
import { ChaseCamera } from './camera';
import { Vehicle } from './vehicle';
import type { Setup } from './setup';
import type { Route } from './track';

export interface DriveHooks {
  onFrame?(dt: number): void;
  onBump?(strength: number): void;
  /** L'auto è finita fuori dal mondo (caduta, troppo lontana, ribaltata da un po'). */
  onLost?(why: string): void;
}

export class Drive {
  readonly car: Vehicle;
  readonly chase: ChaseCamera;
  /** Metri percorsi lungo il percorso e tratto del percorso più vicino. */
  s = 0;
  idx = 0;
  /** Scostamento laterale dal centro del percorso, positivo a destra. */
  d = 0;
  running = false;
  /** Orologio della guida in ms: avanza coi fotogrammi (o coi passi del simulatore). */
  now = 0;
  hooks: DriveHooks = {};
  autopilot = false;
  private last = 0;
  private lastBump = 0;

  constructor(readonly setup: Setup) {
    const { scene, world } = setup;
    this.car = new Vehicle(scene, carConfig);
    this.chase = new ChaseCamera(scene, this.car, world);
    scene.activeCamera = this.chase.camera;
    this.car.body.setCollisionCallbackEnabled(true);
    this.car.body.getCollisionObservable().add((ev: IBasePhysicsCollisionEvent & { impulse?: number }) => {
      const now = performance.now();
      const strength = Math.abs(ev.impulse ?? 0) / carConfig.mass; // variazione di velocità, m/s
      if (strength > 1.2 && now - this.lastBump > 500) { this.lastBump = now; this.hooks.onBump?.(strength); }
    });
    scene.onBeforeRenderObservable.add(() => this.frame());
    // ombra vera dell'auto, se il mondo ce l'ha; la macchia finta resta per la qualità ridotta
    if (setup.world.shadow) this.car.model.shadow.setEnabled(false);
    this.setRealShadow(true);
    this.car.onModelChange = () => this.setRealShadow(this.realShadow);
  }

  get route() { return this.setup.world.route; }

  /** Ombra vera o macchia finta (per i telefoni lenti). */
  private realShadow = true;
  setRealShadow(on: boolean) {
    this.realShadow = on;
    const sh = this.setup.world.shadow;
    if (!sh) return;
    const map = sh.getShadowMap()!;
    map.renderList = on ? [...this.car.model.casters] : [];
    map.refreshRate = on ? 1 : 0;
    this.car.model.shadow.setEnabled(!on);
  }

  /**
   * Ferma l'auto al metro s, sulla destra della carreggiata, rivolta verso dove va la strada.
   * Con `on` un'altra strada (un ramo di Rally a due); con `back` rivolta all'indietro.
   */
  placeAt(s: number, lane = 1, on?: Route, back = false) {
    const route = on ?? this.route;
    s = Math.max(3, Math.min(route.total - 5, s));
    const p = route.at(s);
    this.setup.world.ensurePhysics(p.x, p.z);
    const q = route.at(s + (back ? -8 : 8));
    const L = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const dx = (q.x - p.x) / L; const dz = (q.z - p.z) / L;
    // destra rispetto alla marcia: (-dz, dx)
    const side = lane * Math.max(0, Math.min(1.3, p.w / 2 - carConfig.width / 2 - 0.3));
    // la pendenza lungo l'auto: in salita il muso sta più in alto
    const a = route.at(s - 2); const b = route.at(s + 2);
    this.car.place(p.x - dz * side, p.y, p.z + dx * side, new Vector3(dx, (b.y - a.y) / 4 * (back ? -1 : 1), dz));
    if (!on) { this.s = s; this.idx = p.i; this.d = side; } else {
      // su un'altra strada: dove si è rispetto al percorso, cercato su tutto il percorso
      const loc = this.route.locate(p.x, p.z, 0, this.route.p.length);
      this.s = loc.s; this.idx = loc.i; this.d = loc.d;
    }
    this.chase.snap();
  }

  private frame() {
    const now = performance.now();
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    this.now += dt * 1000;
    this.logic();
    this.car.updateVisuals();
    // il sole segue l'auto: la mappa dell'ombra resta piccola e nitida
    const w = this.setup.world;
    if (w.shadow) w.sun.position.copyFrom(this.car.position).addInPlace(w.sun.direction.scale(-40));
    this.chase.update(dt);
    this.hooks.onFrame?.(dt);
  }

  /** Comandi, posizione lungo il percorso, auto persa. Senza disegnare: la usa anche il simulatore dei test. */
  logic() {
    const at = this.car.position;
    this.setup.world.ensurePhysics(at.x, at.z);
    if (this.autopilot) this.pilot();
    const ctl = this.car.controls;
    ctl.handbrake = !this.running;
    if (!this.running) { ctl.throttle = 0; ctl.brake = 0; ctl.steer = 0; }
    const p = this.car.position;
    const loc = this.route.locate(p.x, p.z, this.idx, 40, this.s);
    this.idx = loc.i; this.s = loc.s; this.d = loc.d;
    const w = this.setup.world;
    if (Math.abs(loc.d) > 45) this.hooks.onLost?.('lontano');
    else if (p.y < Math.min(loc.y, w.terrain(p.x, p.z)) - 8) this.hooks.onLost?.('caduta');
    else if (this.car.upsideDownFor > 1.8 && carConfig.autoRight) this.hooks.onLost?.('ribaltata');
  }

  /**
   * Per i test: fa avanzare la fisica di `seconds` a passi fissi senza disegnare.
   * `probe` viene chiamata ogni `every` secondi simulati; se restituisce true ci si ferma.
   */
  simulate(seconds: number, every: number, probe: (t: number) => boolean | void) {
    const scene = this.setup.scene; const pe = scene.getPhysicsEngine()!;
    const h = 1 / 60; const n = Math.round(seconds / h); const k = Math.max(1, Math.round(every / h));
    for (let i = 1; i <= n; i++) {
      this.logic();
      scene.onBeforePhysicsObservable.notifyObservers(scene);
      (pe as any)._step(h);
      scene.onAfterPhysicsObservable.notifyObservers(scene);
      this.now += h * 1000;
      this.hooks.onFrame?.(h);
      if (i % k === 0 && probe(i * h)) return i * h;
    }
    return seconds;
  }

  /** Pilota automatico per i test: insegue un punto sulla corsia destra (pure pursuit), rallenta prima delle curve. */
  private pilot() {
    const r = this.route; const car = this.car; const c = carConfig;
    const v = Math.max(2, car.speed);
    const look = Math.max(5, Math.min(16, 3 + v * 0.55));
    const ahead = r.at(this.s + look);
    const dir = r.dir(this.s + look, 2);
    const lane = Math.max(0, Math.min(1.0, ahead.w / 2 - c.width / 2 - 0.5));
    const tx = ahead.x - dir.z * lane; const tz = ahead.z + dir.x * lane;
    const p = car.position; const f = car.forward();
    const want = Math.atan2(tx - p.x, tz - p.z); const have = Math.atan2(f.x, f.z);
    const alpha = Math.atan2(Math.sin(want - have), Math.cos(want - have));
    const Ld = Math.hypot(tx - p.x, tz - p.z) || 1;
    const angle = Math.atan(2 * c.wheelbase * Math.sin(alpha) / Ld);
    const maxNow = c.maxSteer / (1 + Math.abs(car.speed) / c.steerFade);
    car.controls.steer = Math.max(-1, Math.min(1, angle / maxNow));
    const target = this.targetSpeed();
    car.controls.throttle = car.speed < target - 0.5 ? 1 : 0;
    car.controls.brake = car.speed > target + 1.5 ? 1 : 0;
  }

  /**
   * La velocità giusta per il tratto che si ha davanti: la più bassa richiesta dalle curve dei prossimi metri
   * (a_lat ~ 5,5 m/s²) e dallo sterzo, con lo spazio per frenare. `top` la limita sui rettilinei.
   */
  targetSpeed(top = carConfig.topSpeed, aLat = 5.5) {
    const r = this.route; const c = carConfig;
    let target = top;
    for (let k = 4; k <= 70; k += 4) {
      const a = r.dir(this.s + k - 3, 3); const b = r.dir(this.s + k + 3, 3);
      const turn = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)) / 6; // rad/m
      // e lo sterzo, che cala con la velocità: nei tornanti stretti si va a passo d'uomo
      const need = Math.atan(turn * 1.15 * c.wheelbase);
      const vSteer = need > 1e-3 ? Math.max(1.5, c.steerFade * (c.maxSteer / need - 1)) : 99;
      const vCurve = Math.min(vSteer, Math.sqrt(aLat / Math.max(1e-4, turn)));
      const vHere = Math.sqrt(vCurve * vCurve + 2 * 5 * Math.max(0, k - 6));
      target = Math.min(target, vHere);
    }
    return Math.max(1.5, target);
  }

  /**
   * Il gas da solo, per chi guida solo con lo sterzo: tiene una velocità prudente per il tratto davanti,
   * più bassa di quella del pilota automatico, e frena un po' se si arriva troppo forti.
   */
  autoGas() {
    const car = this.car; const v = car.speed;
    const target = this.targetSpeed(16, 4.2) * (1 - 0.25 * Math.abs(car.controls.steer));
    // sotto la velocità giusta c'è sempre un po' di gas: nei tornanti in salita a passo d'uomo serve
    car.controls.throttle = v < target ? Math.min(1, 0.35 + (target - v) * 0.6) : 0;
    car.controls.brake = v > target + 2 ? Math.min(1, (v - target - 2) * 0.3) : 0;
  }

  /** Metri da percorrere per arrivare, utile ai test. */
  get left() { return this.route.total - this.s; }
  get speedKmh() { return Math.round(Math.abs(this.car.speed) * 3.6); }
  start() { this.running = true; }
  hold() { this.running = false; }
  worldPos() { return new Vector3(this.car.position.x, this.car.position.y, this.car.position.z); }
}
