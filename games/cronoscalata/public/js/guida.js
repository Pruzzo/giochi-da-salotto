// La guida: l'auto, una fisica da sala giochi, la telecamera alle spalle.
// L'auto resta sulla strada del percorso: chi tocca il bordo striscia e rallenta.
// In salita si perde velocità, in discesa se ne prende.
import * as THREE from 'three';

export const PHYSICS = {
  accel: 5.2, // m/s² a bassa velocità
  top: 19.5, // m/s, circa 70 km/h
  brake: 11,
  reverse: 3,
  topReverse: 4,
  roll: 0.9, // rallentamento senza gas
  steer: 1.35, // rad/s a velocità media
  gravity: 4.2, // quanto pesa la pendenza
  scrape: 1.8, // perdita di velocità strisciando sul bordo
};
const CAR_HALF = 0.95;

function buildCar() {
  const car = new THREE.Group();
  const part = (w, h, d, color, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    m.position.set(x, y, z); m.castShadow = true; car.add(m); return m;
  };
  part(1.8, 0.62, 3.9, '#b8322a', 0, 0.62, 0);
  part(1.62, 0.55, 2.0, '#b8322a', 0, 1.2, 0.25);
  part(1.64, 0.42, 0.06, '#26313b', 0, 1.2, -0.76);
  part(1.64, 0.4, 0.06, '#26313b', 0, 1.2, 1.26);
  for (const [x, z] of [[-0.86, -1.25], [0.86, -1.25], [-0.86, 1.25], [0.86, 1.25]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#1b1b1b' }));
    w.position.set(x, 0.33, z); w.castShadow = true; car.add(w);
  }
  part(0.36, 0.14, 0.04, '#fff6c0', -0.55, 0.72, -1.96); part(0.36, 0.14, 0.04, '#fff6c0', 0.55, 0.72, -1.96);
  const stop = [part(0.36, 0.12, 0.04, '#8c1a14', -0.6, 0.74, 1.96), part(0.36, 0.12, 0.04, '#8c1a14', 0.6, 0.74, 1.96)];
  return { car, stop };
}

/** Telefono lento o schermo piccolo: meno pixel, ombre più piccole, nebbia più vicina. */
export function quality() {
  const cores = navigator.hardwareConcurrency || 4;
  const lite = cores <= 4 || Math.min(screen.width, screen.height) < 400;
  return lite
    ? { pixelRatio: Math.min(devicePixelRatio, 1.25), shadow: 1024, shadowBox: 45, reach: 220, fogFar: 380, aniso: 2, antialias: false }
    : { pixelRatio: Math.min(devicePixelRatio, 1.75), shadow: 2048, shadowBox: 70, reach: 280, fogFar: 520, aniso: 4, antialias: true };
}

/**
 * @param canvas   dove disegnare
 * @param world    buildWorld()
 * @param hooks    { onFinish(), onBump(), onProgress(s) }
 */
export function createGuida(canvas, world, q, hooks = {}) {
  const { scene, sun, SUN, route, terrain, inHole } = world;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(q.pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  sun.shadow.mapSize.set(q.shadow, q.shadow);
  Object.assign(sun.shadow.camera, { left: -q.shadowBox, right: q.shadowBox, top: q.shadowBox, bottom: -q.shadowBox, near: 1, far: 400 });
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1500);
  const { car, stop } = buildCar();
  scene.add(car);

  // sterzo da -1 (destra) a 1 (sinistra), gas e freno da 0 a 1; auto = il gas va da solo
  const input = { steer: 0, gas: 0, brake: 0, auto: false };
  const st = { x: 0, z: 0, yaw: 0, v: 0, steer: 0, idx: 0, s: 0, y: 0, pitch: 0, running: false, finished: false, scraping: 0 };
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let raf = 0;
  let last = 0;
  let lastBump = 0;
  let lastProgress = -1;

  /** Mette l'auto ferma al metro s del percorso, nel verso di marcia, sulla destra. */
  function place(s) {
    s = Math.max(4, Math.min(route.total - 5, s));
    const p = route.at(s);
    // la direzione guardando avanti: se la strada gira subito, l'auto punta già dove deve andare
    const q = route.at(s + 8);
    const L = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const d = { x: (q.x - p.x) / L, z: (q.z - p.z) / L };
    const side = Math.min(1.4, p.w / 2 - CAR_HALF - 0.2);
    Object.assign(st, { x: p.x - d.z * side, z: p.z + d.x * side, yaw: Math.atan2(-d.x, -d.z), v: 0, steer: 0, idx: p.i, s, y: p.y, finished: false });
    camPos.set(0, 0, 0);
    pose(0);
  }

  function step(dt) {
    const P = PHYSICS;
    const loc0 = route.locate(st.x, st.z, st.idx, 40, st.s);
    const fwd = { x: -Math.sin(st.yaw), z: -Math.cos(st.yaw) };
    // pendenza lungo la direzione dell'auto
    const ahead = route.at(loc0.s + 2); const back = route.at(loc0.s - 2);
    const along = fwd.x * (ahead.x - back.x) + fwd.z * (ahead.z - back.z);
    const slope = (ahead.y - back.y) / 4 * Math.sign(along || 1);
    st.pitch += (Math.atan(slope) - st.pitch) * Math.min(1, dt * 8);

    const drive = st.running && !st.finished;
    let gas = drive ? Math.min(1, input.gas) : 0; let brake = drive ? Math.min(1, input.brake) : 0;
    if (drive && input.auto && !brake && !gas) [gas, brake] = autoGas(loc0.s);
    if (gas && st.v >= -0.2) st.v += P.accel * gas * dt * Math.max(0.15, 1 - st.v / P.top);
    else if (brake && st.v > 0.3) st.v -= P.brake * brake * dt;
    else if (brake) st.v = Math.max(-P.topReverse, st.v - P.reverse * dt);
    else if (gas) st.v = Math.min(0, st.v + P.brake * dt);
    else st.v -= Math.sign(st.v) * Math.min(Math.abs(st.v), (P.roll + 0.012 * st.v * st.v) * dt);
    if (st.finished) st.v -= Math.sign(st.v) * Math.min(Math.abs(st.v), 6 * dt);
    st.v -= P.gravity * slope * dt;
    if (!drive && Math.abs(st.v) < 0.3) st.v = 0;

    const want = drive ? Math.max(-1, Math.min(1, input.steer)) : 0;
    st.steer += (want - st.steer) * Math.min(1, dt * 7);
    const sp = Math.abs(st.v);
    const grip = Math.min(1, sp / 5) * (1 - 0.4 * Math.min(1, sp / P.top));
    st.yaw += st.steer * P.steer * grip * Math.sign(st.v) * dt * 1.6;

    st.x += -Math.sin(st.yaw) * st.v * dt;
    st.z += -Math.cos(st.yaw) * st.v * dt;

    // la strada: oltre il bordo non si va
    const loc = route.locate(st.x, st.z, st.idx, 40, st.s);
    st.idx = loc.i;
    const limit = Math.max(0.3, loc.w / 2 - CAR_HALF);
    st.scraping = 0;
    if (Math.abs(loc.d) > limit) {
      const sg = Math.sign(loc.d);
      st.x = loc.qx + loc.rx * sg * limit;
      st.z = loc.qz + loc.rz * sg * limit;
      st.v *= Math.max(0, 1 - P.scrape * dt);
      // il muso si raddrizza verso la strada
      const d = route.dir(loc.s, 3);
      const target = Math.atan2(-d.x, -d.z) + (st.v < 0 ? Math.PI : 0);
      const diff = Math.atan2(Math.sin(target - st.yaw), Math.cos(target - st.yaw));
      st.yaw += diff * Math.min(1, dt * 2.5);
      st.scraping = 1;
      const now = performance.now();
      if (sp > 3 && now - lastBump > 600) { lastBump = now; hooks.onBump?.(); }
    }
    // dietro la partenza non si torna
    if (loc.s < 3 && st.v < 0) st.v = 0;
    st.s = loc.s;
    st.y = loc.y;
    if (!st.finished && st.running && loc.s >= route.total - 3) {
      st.finished = true;
      hooks.onFinish?.();
    }
    if (Math.abs(st.s - lastProgress) > 10) { lastProgress = st.s; hooks.onProgress?.(st.s); }
  }

  /**
   * Il gas da solo: una velocità prudente per il tratto davanti, che tiene conto delle curve dei prossimi metri,
   * di quanto gira lo sterzo a quella velocità e dello spazio per frenare. Restituisce [gas, freno].
   */
  function autoGas(s) {
    const P = PHYSICS;
    let target = 15;
    for (let k = 4; k <= 60; k += 4) {
      const a = route.dir(s + k - 3, 3); const b = route.dir(s + k + 3, 3);
      const turn = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)) / 6; // rad/m
      const yawMax = 0.8 * P.steer * 1.6; // quanto gira l'auto al secondo, con un po' di margine
      const vSteer = yawMax / (turn + yawMax * 0.4 / P.top);
      const vCurve = Math.min(vSteer, Math.sqrt(4.2 / Math.max(1e-4, turn)));
      target = Math.min(target, Math.sqrt(vCurve * vCurve + 2 * 4 * Math.max(0, k - 6)));
    }
    target = Math.max(3, target) * (1 - 0.25 * Math.abs(st.steer));
    const v = st.v;
    // sotto la velocità giusta c'è sempre un po' di gas: nei tornanti in salita a passo d'uomo serve
    return [v < target ? Math.min(1, 0.35 + (target - v) * 0.6) : 0, v > target + 2 ? Math.min(1, (v - target - 2) * 0.3) : 0];
  }

  let carY = null;
  function pose(dt) {
    carY = carY === null || dt === 0 ? st.y : carY + (st.y - carY) * Math.min(1, dt * 12);
    car.position.set(st.x, carY + 0.04, st.z);
    car.rotation.set(0, 0, 0);
    car.rotateY(st.yaw);
    car.rotateX(st.pitch);
    for (const l of stop) l.material.color.set(input.brake && st.running ? '#ff2a1a' : '#8c1a14');
    sun.target.position.copy(car.position);
    sun.position.copy(car.position).addScaledVector(SUN, 150);
    const fwd = new THREE.Vector3(-Math.sin(st.yaw), 0, -Math.cos(st.yaw));
    const want = car.position.clone().addScaledVector(fwd, -8); want.y += 3.4;
    const look = car.position.clone().addScaledVector(fwd, 7); look.y += 1.2;
    if (!camPos.lengthSq() || dt === 0) { camPos.copy(want); camLook.copy(look); }
    camPos.lerp(want, Math.min(1, dt * 4.5));
    camLook.lerp(look, Math.min(1, dt * 7));
    if (!inHole(camPos.x, camPos.z)) camPos.y = Math.max(camPos.y, terrain(camPos.x, camPos.z) + 1.5);
    else camPos.y = Math.min(camPos.y, st.y + 3.3); // in galleria resta sotto il soffitto
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  function resize() {
    const w = canvas.clientWidth; const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * q.pixelRatio) || canvas.height !== Math.round(h * q.pixelRatio)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    // fino a un quarto di secondo per fotogramma: anche un telefono lento corre alla velocità giusta
    const dt = Math.min(0.25, (now - last) / 1000 || 0);
    last = now;
    if (!canvas.isConnected) return; // fuori dallo schermo (sala d'attesa, classifica): niente lavoro
    // passi piccoli: la fisica resta stabile anche a pochi fotogrammi al secondo
    const n = Math.ceil(dt / 0.02);
    for (let k = 0; k < n; k++) step(dt / n);
    pose(dt);
    resize();
    renderer.render(scene, camera);
  }

  place(4);
  last = performance.now();
  raf = requestAnimationFrame(frame);

  return {
    input,
    place,
    start() { st.running = true; },
    hold() { st.running = false; },
    get finished() { return st.finished; },
    progress: () => st.s,
    speedKmh: () => Math.round(Math.abs(st.v) * 3.6),
    destroy() { cancelAnimationFrame(raf); scene.remove(car); renderer.dispose(); },
  };
}
