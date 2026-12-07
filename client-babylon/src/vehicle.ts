// L'auto: un "raycast vehicle" scritto a mano sopra Havok, come nei demo della community Babylon.
// Il telaio è un corpo rigido dinamico. A ogni passo fisico ogni ruota lancia un raggio verso il basso:
// dove tocca, una molla con smorzatore spinge il telaio e la gomma tiene di lato fino a un limite,
// oltre il quale scivola (derapata). Motore davanti (o dietro, per l'auto da derapata), freni su tutte,
// sterzo che cala con la velocità.
import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody';
import { PhysicsShapeBox } from '@babylonjs/core/Physics/v2/physicsShape';
import { PhysicsActivationControl, PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import type { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { buildCarModel, type CarModel } from './carModel';
import type { CarConfig } from './carConfig';
import { MASK } from './world';

/** Comandi: sterzo da -1 (destra) a 1 (sinistra), gas e freno da 0 a 1. Il freno da fermi fa la retro. */
export interface Controls { steer: number; throttle: number; brake: number; handbrake?: boolean }

interface Wheel {
  local: Vector3; // attacco della sospensione, coordinate del telaio
  front: boolean;
  contact: boolean;
  susp: number; // lunghezza attuale della sospensione
  spin: number;
  load: number;
  slip: number; // quanto la gomma sta scivolando (0..1+)
}

// Altezza dell'attacco sospensioni e del box sopra il fondo del telaio.
const ATTACH_Y = -0.05;
const BOX = { y0: -0.3, y1: 0.55 };
const RAY_LIFT = 0.35;
/** Giri del volante per angolo delle ruote. */
const STEERING_RATIO = 7;

export class Vehicle {
  readonly node: TransformNode;
  readonly body: PhysicsBody;
  readonly model: CarModel;
  readonly controls: Controls = { steer: 0, throttle: 0, brake: 0 };
  /** Chiamata quando cambia il modello dell'auto (per esempio per aggiornare chi fa ombra). */
  onModelChange: (() => void) | null = null;
  /** Velocità in avanti, m/s (negativa in retro). */
  speed = 0;
  steerAngle = 0;
  grounded = 0;
  upsideDownFor = 0;
  /** 0..1: quanto l'auto è in derapata (solo per le auto con `drift`). */
  drifting = 0;
  /** Angolo tra il muso e la direzione in cui va l'auto (rad, segno come lo sterzo). */
  slipAngle = 0;
  /** Quota del suolo sotto il telaio (ultimo raggio che ha toccato). */
  private groundY = 0;
  private readonly wheels: Wheel[];
  private readonly engine: PhysicsEngine;
  private readonly ray = new PhysicsRaycastResult();
  private readonly query = { collideWith: MASK.static };
  private readonly groundOffset: number;
  private readonly boxBottom: number;
  private readonly shiftZ: number;
  private readonly wheelMats = new Float32Array(16 * 4);

  constructor(private scene: Scene, public cfg: CarConfig) {
    this.engine = scene.getPhysicsEngine() as PhysicsEngine;
    this.model = buildCarModel(scene, cfg);
    this.node = new TransformNode('telaio', scene);
    this.node.rotationQuaternion = Quaternion.Identity();
    // L'origine del telaio è il baricentro: basso e spostato in avanti (motore davanti).
    // Si spostano box, attacchi delle ruote e modello, non il baricentro: Havok lo vuole all'origine.
    const boxMid = (BOX.y0 + BOX.y1) / 2;
    const shiftY = -(boxMid - cfg.comDrop); const shiftZ = -cfg.comForward;
    const attachY = ATTACH_Y + shiftY;
    const sag = (cfg.mass * 9.81 / 4) / cfg.stiffness;
    this.groundOffset = -(attachY - (cfg.restLength - sag) - cfg.wheelRadius);
    this.model.root.parent = this.node;
    this.model.root.position.set(0, -this.groundOffset, shiftZ);
    this.boxBottom = BOX.y0 + shiftY; this.shiftZ = shiftZ;
    this.model.wheels.thinInstanceSetBuffer('matrix', this.wheelMats, 16, false);

    const hz = cfg.wheelbase / 2; const hx = cfg.track / 2;
    this.wheels = [[hx, hz, true], [-hx, hz, true], [hx, -hz, false], [-hx, -hz, false]].map(([x, z, front]) => ({
      local: new Vector3(x as number, attachY, (z as number) + shiftZ), front: front as boolean, contact: false, susp: cfg.restLength, spin: 0, load: 0, slip: 0,
    }));

    this.body = new PhysicsBody(this.node, PhysicsMotionType.DYNAMIC, false, scene);
    const w = cfg.width - 0.03; const d = cfg.length - 0.05; const h = BOX.y1 - BOX.y0;
    const shape = new PhysicsShapeBox(new Vector3(0, boxMid + shiftY, shiftZ), Quaternion.Identity(), new Vector3(w, h, d), scene);
    shape.material = { friction: 0.25, restitution: 0.05 };
    shape.filterMembershipMask = MASK.car;
    shape.filterCollideMask = MASK.static;
    this.body.shape = shape;
    this.setMass();
    (this.engine.getPhysicsPlugin() as HavokPlugin).setActivationControl(this.body, PhysicsActivationControl.ALWAYS_ACTIVE);

    scene.onBeforePhysicsObservable.add(() => this.step(this.engine.getSubTimeStep() / 1000 || 1 / 60));
  }

  /** Massa, baricentro all'origine del telaio e inerzia di un box pieno delle misure dell'auto. */
  setMass() {
    const { mass: m, width: w, length: d } = this.cfg; const h = BOX.y1 - BOX.y0;
    this.body.setMassProperties({
      mass: m,
      // Havok vuole l'inerzia per unità di massa
      inertia: new Vector3((h * h + d * d) / 12, (w * w + d * d) / 12, (w * w + h * h) / 12),
      inertiaOrientation: Quaternion.Identity(),
    });
    this.body.setAngularDamping(0.1);
    this.body.setLinearDamping(0);
  }

  /** Mette l'auto ferma nel punto (x, y, z) della strada, col muso verso `dir` (anche in salita). */
  place(x: number, y: number, z: number, dir: Vector3) {
    const f = dir.normalizeToNew();
    const right = Vector3.Cross(Vector3.Up(), f).normalize(); // asse x dell'auto
    const up = Vector3.Cross(f, right).normalize();
    const m = new Matrix();
    Matrix.FromXYZAxesToRef(right, up, f, m);
    this.node.rotationQuaternion = Quaternion.FromRotationMatrix(m);
    this.node.position.set(x, y, z).addInPlace(up.scale(this.groundOffset + 0.05));
    this.node.computeWorldMatrix(true);
    // mai dentro il suolo: se sotto un angolo del telaio o una ruota il suolo è più alto, si alza l'auto
    let lift = 0;
    const M = this.node.getWorldMatrix();
    const hw = this.cfg.width / 2; const hl = this.cfg.length / 2;
    const probes = [[hw, hl], [-hw, hl], [hw, -hl], [-hw, -hl], [0, 0]].map(([px, pz]) => new Vector3(px, this.boxBottom, pz + this.shiftZ));
    for (const wh of this.wheels) probes.push(wh.local.subtract(new Vector3(0, this.cfg.restLength - 0.1 + this.cfg.wheelRadius, 0)));
    for (const pr of probes) {
      const P = Vector3.TransformCoordinates(pr, M);
      this.engine.raycastToRef(P.add(new Vector3(0, 3, 0)), P.subtract(new Vector3(0, 3, 0)), this.ray, this.query);
      if (this.ray.hasHit) lift = Math.max(lift, this.ray.hitPointWorld.y + 0.04 - P.y);
    }
    if (lift > 0) { this.node.position.y += lift; this.node.computeWorldMatrix(true); }
    // il corpo Havok si sposta nel prossimo passo (teletrasporto), poi torna a comandare la fisica
    this.body.setLinearVelocity(Vector3.Zero());
    this.body.setAngularVelocity(Vector3.Zero());
    this.body.disablePreStep = false;
    this.scene.onAfterPhysicsObservable.addOnce(() => {
      this.body.disablePreStep = true;
      this.body.setLinearVelocity(Vector3.Zero());
      this.body.setAngularVelocity(Vector3.Zero());
    });
    this.steerAngle = 0; this.speed = 0; this.upsideDownFor = 0; this.drifting = 0; this.slipAngle = 0;
    for (const wh of this.wheels) { wh.susp = this.cfg.restLength; wh.contact = false; }
  }

  get position() { return this.node.position; }
  get yaw() { const f = this.forward(); return Math.atan2(f.x, f.z); }
  forward() { return Vector3.TransformNormal(new Vector3(0, 0, 1), this.node.getWorldMatrix()); }
  up() { return Vector3.TransformNormal(new Vector3(0, 1, 0), this.node.getWorldMatrix()); }

  private step(dt: number) {
    const c = this.cfg;
    const M = this.node.computeWorldMatrix(true);
    const up = Vector3.TransformNormal(Vector3.Up(), M);
    const fwd = Vector3.TransformNormal(new Vector3(0, 0, 1), M);
    const com = this.body.getObjectCenterWorld();
    const v = new Vector3(); const w = new Vector3();
    this.body.getLinearVelocityToRef(v);
    this.body.getAngularVelocityToRef(w);
    const speedF = Vector3.Dot(v, fwd);
    this.speed = speedF;
    const input = this.controls;
    const side = Vector3.TransformNormal(new Vector3(1, 0, 0), M);
    const speedS = Vector3.Dot(v, side);
    // angolo di derapata: verso dove va l'auto rispetto al muso (stesso verso dello sterzo)
    this.slipAngle = speedF > 2 ? Math.atan2(speedS, speedF) : 0;

    // derapata: sterzando forte in velocità il retrotreno si alleggerisce e l'auto si mette di traverso;
    // finisce quando si raddrizza lo sterzo e l'auto torna in linea
    if (c.drift > 0) {
      const enter = speedF > c.driftSpeed && Math.abs(input.steer) > 0.6 && input.brake < 0.9;
      const keep = speedF > c.driftSpeed * 0.5 && (Math.abs(this.slipAngle) > 0.12 || Math.abs(input.steer) > 0.35);
      const goal = enter ? 1 : keep ? Math.min(this.drifting, 0.8) : 0;
      this.drifting += Math.max(-dt * 1.5, Math.min(dt * 3, goal - this.drifting));
    } else this.drifting = 0;

    // sterzo: il massimo cala con la velocità, il volante gira a una velocità finita;
    // in derapata le ruote davanti seguono un po' la direzione dell'auto (controsterzo)
    const maxSteer = c.maxSteer / (1 + Math.abs(speedF) / c.steerFade);
    let target = input.steer * maxSteer;
    if (this.drifting > 0 && c.counterSteer > 0) {
      target = Math.max(-c.maxSteer, Math.min(c.maxSteer, target + c.counterSteer * this.drifting * this.slipAngle));
    }
    const back = target === 0 || Math.sign(target) !== Math.sign(this.steerAngle);
    const rate = (back ? c.steerReturn : c.steerRate) * dt;
    this.steerAngle += Math.max(-rate, Math.min(rate, target - this.steerAngle));

    // motore e freni
    let drive = 0; let brake = 0;
    if (input.throttle > 0 && input.brake === 0) {
      if (speedF < -0.5) brake = c.brakeForce * input.throttle; // in retro, il gas frena
      else if (speedF < c.topSpeed) drive = Math.min(c.engineForce, c.power / Math.max(Math.abs(speedF), 1)) * input.throttle;
    } else if (input.brake > 0) {
      if (speedF > 0.5) brake = c.brakeForce * input.brake;
      else if (speedF > -c.topReverse) drive = -c.reverseForce * input.brake;
    }
    if (input.handbrake) { drive = 0; brake = c.brakeForce; } // fermi al via, anche in salita

    const massPerWheel = c.mass / 4;
    // differenziale autobloccante: la spinta va alle ruote motrici in proporzione al carico del passo prima,
    // così una ruota sollevata (tornanti svergolati, cordoli) non si mangia metà della potenza
    const driven = (wh: Wheel) => wh.front !== !!c.rearDrive;
    const drivenLoad = this.wheels.reduce((a, wh) => a + (driven(wh) ? wh.load : 0), 0);
    const shares = this.wheels.map((wh) => (drivenLoad > 200 ? 0.25 + 0.5 * wh.load / drivenLoad : 0.5));
    // in derapata il retrotreno tiene meno, di lato e per spingere
    const rearLoose = 1 - c.drift * this.drifting;
    let grounded = 0; let groundSum = 0;
    for (const [wi, wh] of this.wheels.entries()) {
      const A = Vector3.TransformCoordinates(wh.local, M);
      const reach = c.restLength + c.wheelRadius;
      // il raggio parte un po' sopra l'attacco: anche se il muso tocca una salita, la ruota la trova
      const from = A.add(up.scale(RAY_LIFT));
      this.engine.raycastToRef(from, A.subtract(up.scale(reach)), this.ray, this.query);
      if (!this.ray.hasHit) {
        wh.contact = false; wh.load = 0; wh.slip = 0;
        wh.susp = Math.min(c.restLength, wh.susp + dt * 2);
        continue;
      }
      grounded++;
      const hit = this.ray.hitPointWorld.clone();
      const n = this.ray.hitNormalWorld.clone();
      groundSum += hit.y;
      const dist = Vector3.Distance(from, hit) - RAY_LIFT;
      const compression = Math.max(0, reach - dist);
      wh.susp = Math.max(-0.1, dist - c.wheelRadius);
      wh.contact = true;

      // molla e smorzatore
      const vA = v.add(Vector3.Cross(w, A.subtract(com)));
      const compSpeed = -Vector3.Dot(vA, up);
      const fs = Math.max(0, Math.min(c.maxSuspensionForce, c.stiffness * compression + c.damping * compSpeed));
      this.body.applyForce(up.scale(fs), A);
      wh.load = fs;

      // la gomma: direzione della ruota sul piano della strada
      let wf = fwd;
      if (wh.front && this.steerAngle !== 0) wf = Vector3.TransformNormal(fwd, Matrix.RotationAxis(up, this.steerAngle));
      wf = wf.subtract(n.scale(Vector3.Dot(wf, n))).normalize();
      const ws = Vector3.Cross(n, wf).normalize();
      const vC = v.add(Vector3.Cross(w, hit.subtract(com)));
      const vLat = Vector3.Dot(vC, ws);
      const vLong = Vector3.Dot(vC, wf);
      let fLat = -vLat * c.lateralStiffness;
      const grip = (wh.front ? c.gripFront : c.gripRear * rearLoose) * fs;
      let fLong = driven(wh) ? drive * shares[wi] : 0;
      // controllo di trazione: la spinta prende solo l'aderenza che la curva lascia libera (non in derapata)
      if (c.traction && fLong !== 0 && this.drifting < 0.3) fLong = Math.sign(fLong) * Math.min(Math.abs(fLong), 0.92 * Math.sqrt(Math.max(0, grip * grip - fLat * fLat)));
      if (brake > 0) {
        // non oltre quello che serve a fermarsi in questo passo: niente tremolio da fermi
        const stop = Math.abs(vLong) * massPerWheel / dt;
        fLong -= Math.sign(vLong) * Math.min(brake / 4, stop * (input.handbrake ? 1.5 : 1));
      }
      // cerchio d'aderenza: oltre μ·carico la gomma scivola
      const total = Math.hypot(fLat, fLong);
      wh.slip = fs > 400 ? total / grip : 0;
      if (total > grip && total > 0) { fLat *= grip / total; fLong *= grip / total; }
      // le forze laterali spingono un po' sopra il suolo: meno rollio, niente ribaltamenti facili
      const hCom = Vector3.Dot(com.subtract(hit), up);
      const P = hit.add(up.scale(hCom * (1 - c.rollInfluence)));
      this.body.applyForce(ws.scale(fLat).add(wf.scale(fLong)), P);
      wh.spin += (vLong / c.wheelRadius) * dt;
    }
    this.grounded = grounded;
    if (grounded) this.groundY = groundSum / grounded;

    // resistenza al rotolamento e dell'aria
    const sp = v.length();
    if (sp > 0.05) {
      const drag = v.scale(-(c.drag * sp + (grounded ? c.rolling / sp : 0)));
      this.body.applyForce(drag, com);
    }

    // aiuti alla guida, come impulsi angolari: si sommano alle spinte delle gomme senza cancellarle
    // (impostare la velocità angolare qui butterebbe via la rotazione appena data dalle forze)
    if (grounded >= 2) {
      const iYaw = c.mass / 12 * (c.width * c.width + c.length * c.length);
      const iRoll = c.mass / 12 * (0.85 * 0.85 + c.length * c.length) * 0.25;
      const wy = Vector3.Dot(w, up);
      const want = speedF * Math.tan(this.steerAngle) / c.wheelbase;
      const excess = wy - want;
      // solo se l'auto gira più di quanto chiede lo sterzo (sovrasterzo, testacoda); in derapata lo si lascia fare
      const stab = c.stability * (1 - this.drifting);
      if (Math.abs(wy) > Math.abs(want) && Math.sign(excess) === Math.sign(wy)) {
        this.body.applyAngularImpulse(up.scale(-excess * stab * Math.min(1, dt * 6) * iYaw));
      }
      // derapata sì, testacoda no: oltre l'angolo massimo il muso torna verso dove va l'auto
      if (c.drift > 0 && speedF > 3) {
        const beta = this.slipAngle; const over = Math.abs(beta) - c.driftAngle;
        if (over > 0) {
          // velocità di rotazione che riporta l'angolo dentro il limite in circa un terzo di secondo
          const wantW = Math.sign(beta) * over * 3;
          const fix = wantW - wy;
          if (Math.sign(fix) === Math.sign(beta)) this.body.applyAngularImpulse(up.scale(fix * Math.min(1, dt * 8) * iYaw));
        }
      }
      const rollRate = Vector3.Dot(w, fwd);
      this.body.applyAngularImpulse(fwd.scale(-rollRate * c.antiRoll * Math.min(1, dt * 10) * iRoll));
    }
    // ribaltata: dopo un po' si rimette in piedi da sola (lo decide il gioco)
    this.upsideDownFor = up.y < 0.3 ? this.upsideDownFor + dt : 0;
  }

  /** Ruote, stop e ombra: da chiamare prima di disegnare. */
  updateVisuals() {
    const M = this.node.getWorldMatrix();
    this.wheels.forEach((wh, k) => {
      const x = wh.local.x + Math.sign(wh.local.x) * 0.04;
      const m = Matrix.RotationX(wh.spin)
        .multiply(Matrix.RotationY(wh.front ? this.steerAngle : 0))
        .multiply(Matrix.Translation(x, wh.local.y - wh.susp, wh.local.z))
        .multiply(M);
      m.copyToArray(this.wheelMats, k * 16);
    });
    this.model.wheels.thinInstanceBufferUpdated('matrix');
    // modello caricato: i suoi perni seguono le stesse sospensioni, rotazioni e sterzate
    const pv = this.model.glbWheels;
    if (pv) {
      const rp = this.model.root.position;
      this.wheels.forEach((wh, k) => {
        const p = pv[k];
        p.position.y = wh.local.y - wh.susp - rp.y;
        p.position.z = wh.local.z - rp.z;
        p.rotation.set(wh.spin, wh.front ? this.steerAngle : 0, 0);
      });
    }
    // il volante dell'abitacolo gira con lo sterzo (circa un giro e mezzo da un fine corsa all'altro)
    const cab = this.model.cabin;
    if (cab.wheel && cab.wheelAxis) {
      cab.wheel.rotationQuaternion ??= new Quaternion();
      Quaternion.RotationAxisToRef(cab.wheelAxis, this.steerAngle * STEERING_RATIO, cab.wheel.rotationQuaternion);
    }
    const braking = this.controls.brake > 0 && this.speed > 0.3;
    this.model.setBrake(braking);
    this.model.glbBrake?.(braking);
    const p = this.node.position; const f = this.forward();
    const s = this.model.shadow;
    s.position.set(p.x, (this.grounded ? this.groundY : p.y - this.groundOffset) + 0.04, p.z);
    s.rotation.y = Math.atan2(f.x, f.z);
    s.visibility = this.grounded ? 1 : 0.5;
  }

  /** Quanto stanno scivolando le gomme, per il suono e gli aiuti: 0 aderenza piena. */
  slip() { return Math.max(...this.wheels.map((w) => w.slip)); }
}
