// La guida in prima persona: di notte, tra i neon, con il tramonto in fondo alle strade.
// Un raycaster su canvas a bassa risoluzione (i palazzi sono le caselle della City) con l'asfalto
// disegnato pixel per pixel, palme, volanti e il cartello dell'uscita come sagome.
import { BLOCK, BUILDING, MARGIN, PERIOD, SIGNS } from './city.js';

const PLANE = 0.66; // metà del campo visivo: circa 66 gradi
const CAM_H = 0.45; // altezza degli occhi
const BUILDING_H = 2.6;
const BARRIER_H = 1.1;
const MAX_D = 36;
const RADIUS = 0.26; // l'auto
const CATCH = 0.8; // a che distanza una volante ti ferma

export const PHYSICS = { accel: 3.4, brake: 9, reverse: 1.6, drag: 1.4, top: 5.2, turn: 2.1 };
export const KMH = 32; // caselle al secondo -> km/h sul tachimetro

const NEON = ['#ff3fa4', '#29e6ff', '#b45cff', '#ff3fa4', '#29e6ff'];
const FACADES = ['#1d1233', '#141a33', '#24112b', '#0f1d2b', '#1a1426', '#22182e'];
const WINDOWS = ['#ffd27a', '#ffb35c', '#7cf3ff', '#ff8fd0', '#fff1b8'];
const FOG = [24, 10, 44]; // il viola della notte in fondo
const SUN_ANGLE = Math.PI * 0.75; // il tramonto sta a sud-ovest

const hash = (x, y) => {
  let t = Math.imul(x * 374761393 + y * 668265263, 1274126177);
  t ^= t >>> 13;
  return (t >>> 0) / 4294967296;
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// ---------- Le immagini, disegnate una volta ----------

const TW = 64;
const TH = 160;

function facade(seed) {
  const r = (k) => hash(seed * 31 + k, seed * 17 + k * 7);
  const c = canvas(TW, TH);
  const g = c.getContext('2d');
  g.fillStyle = FACADES[seed % FACADES.length];
  g.fillRect(0, 0, TW, TH);
  // le fasce dei piani
  g.fillStyle = 'rgb(255 255 255 / .04)';
  for (let y = 10; y < TH; y += 18) g.fillRect(0, y, TW, 2);
  // le finestre, qualcuna accesa
  const cols = 4;
  const lit = 0.25 + r(1) * 0.3;
  for (let y = 14; y < TH - 26; y += 18) {
    for (let x = 0; x < cols; x += 1) {
      const on = r(x * 13 + y) < lit;
      g.fillStyle = on ? WINDOWS[Math.floor(r(x + y * 3) * WINDOWS.length)] : 'rgb(0 0 0 / .45)';
      g.fillRect(5 + x * 15, y, 9, 9);
    }
  }
  // il piano terra: due vetrine accese e una striscia di luce
  g.fillStyle = '#140b20';
  g.fillRect(0, TH - 24, TW, 24);
  g.fillStyle = WINDOWS[seed % WINDOWS.length];
  g.globalAlpha = 0.28;
  g.fillRect(4, TH - 20, 24, 16);
  g.fillRect(36, TH - 20, 24, 16);
  g.globalAlpha = 1;
  g.fillStyle = NEON[seed % NEON.length];
  g.globalAlpha = 0.5;
  g.fillRect(0, TH - 25, TW, 2);
  g.globalAlpha = 1;
  return c;
}

function signFacade(base, sign) {
  const c = canvas(TW, TH);
  const g = c.getContext('2d');
  g.drawImage(base, 0, 0);
  const y = TH - 70;
  g.fillStyle = '#07040d';
  g.fillRect(1, y - 4, TW - 2, 30);
  g.strokeStyle = sign.color;
  g.lineWidth = 2;
  g.strokeRect(2, y - 3, TW - 4, 28);
  g.font = `bold ${sign.text.length > 5 ? 12 : 15}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = sign.color;
  g.shadowBlur = 8;
  g.fillStyle = sign.color;
  g.fillText(sign.text, TW / 2, y + 11);
  g.shadowBlur = 0;
  g.fillStyle = '#fff';
  g.globalAlpha = 0.55;
  g.fillText(sign.text, TW / 2, y + 11);
  return c;
}

function barrier(phase) {
  const c = canvas(TW, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#0a0612';
  g.fillRect(0, 0, TW, 64);
  // le transenne a strisce
  for (let x = -64; x < TW; x += 12) {
    g.fillStyle = '#f2f2f2';
    g.beginPath();
    g.moveTo(x, 64); g.lineTo(x + 6, 64); g.lineTo(x + 26, 34); g.lineTo(x + 20, 34);
    g.fill();
  }
  g.fillStyle = '#e0202c';
  g.fillRect(0, 30, TW, 6);
  // i lampeggianti
  const [a, b] = phase ? ['#2b6bff', '#ff2a3a'] : ['#ff2a3a', '#2b6bff'];
  for (const [x, col] of [[12, a], [52, b]]) {
    g.shadowColor = col;
    g.shadowBlur = 10;
    g.fillStyle = col;
    g.fillRect(x - 5, 8, 10, 8);
  }
  g.shadowBlur = 0;
  g.fillStyle = '#fff';
  g.font = 'bold 9px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('ALT', TW / 2, 26);
  return c;
}

function palm() {
  const c = canvas(64, 128);
  const g = c.getContext('2d');
  g.strokeStyle = '#0c0614';
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(30, 128);
  g.quadraticCurveTo(26, 70, 34, 26);
  g.stroke();
  g.lineWidth = 3;
  for (const [dx, dy] of [[-28, 10], [-22, -6], [-8, -16], [10, -16], [24, -6], [30, 10], [-30, 22], [30, 24]]) {
    g.beginPath();
    g.moveTo(34, 26);
    g.quadraticCurveTo(34 + dx * 0.5, 26 + dy - 10, 34 + dx, 26 + dy + 8);
    g.stroke();
  }
  // il bordo rosa della luce del tramonto
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgb(255 90 170 / .35)';
  g.fillRect(36, 0, 28, 128);
  return c;
}

function policeCar(phase) {
  const c = canvas(96, 64);
  const g = c.getContext('2d');
  // le ruote
  g.fillStyle = '#050308';
  g.fillRect(8, 50, 16, 12);
  g.fillRect(72, 50, 16, 12);
  // la carrozzeria: bianca sopra, blu sotto
  g.fillStyle = '#e9ecf5';
  g.beginPath();
  g.moveTo(22, 20); g.lineTo(74, 20); g.lineTo(84, 34); g.lineTo(92, 36); g.lineTo(92, 54); g.lineTo(4, 54); g.lineTo(4, 36); g.lineTo(12, 34);
  g.fill();
  g.fillStyle = '#1b3aa8';
  g.fillRect(4, 42, 88, 12);
  g.fillStyle = '#20263a';
  g.beginPath();
  g.moveTo(25, 23); g.lineTo(71, 23); g.lineTo(79, 34); g.lineTo(17, 34);
  g.fill();
  // i fari
  g.fillStyle = '#fff6c8';
  g.fillRect(8, 37, 12, 4);
  g.fillRect(76, 37, 12, 4);
  g.fillStyle = '#fff';
  g.font = 'bold 7px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('POLIZIA', 48, 51);
  // il lampeggiante
  const [a, b] = phase ? ['#2b6bff', '#ff2a3a'] : ['#ff2a3a', '#2b6bff'];
  g.shadowBlur = 14;
  g.shadowColor = a;
  g.fillStyle = a;
  g.fillRect(30, 12, 17, 8);
  g.shadowColor = b;
  g.fillStyle = b;
  g.fillRect(49, 12, 17, 8);
  return c;
}

function exitSign() {
  const c = canvas(128, 96);
  const g = c.getContext('2d');
  g.fillStyle = '#7a8090';
  g.fillRect(14, 50, 5, 46);
  g.fillRect(109, 50, 5, 46);
  g.fillStyle = '#0d7a3a';
  g.fillRect(2, 4, 124, 52);
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.strokeRect(6, 8, 116, 44);
  g.fillStyle = '#fff';
  g.font = 'bold 22px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('USCITA', 64, 24);
  g.font = 'bold 18px system-ui, sans-serif';
  g.fillText('↑', 64, 42);
  return c;
}

function sky(w, h) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#07041a');
  grad.addColorStop(0.45, '#2a0b4a');
  grad.addColorStop(0.8, '#a3246e');
  grad.addColorStop(1, '#ff6a5c');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  return c;
}

function sunImage(size) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#ffe45c');
  grad.addColorStop(0.6, '#ff7a3d');
  grad.addColorStop(1, '#ff2d8a');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  g.fill();
  // le righe del sole, sempre più larghe verso l'orizzonte
  g.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 6; k += 1) {
    const y = size * (0.52 + k * 0.08);
    g.fillRect(0, y, size, 1 + k * 0.9);
  }
  return c;
}

// ---------- La guida ----------

/**
 * @param el        il canvas
 * @param city      la City
 * @param pose      { x, y, a } dove si parte
 * @param handlers  { onCaught(), onEscape(), onTrace(points), onBump() }
 */
export function createDrive(el, city, pose, handlers = {}) {
  const ctx = el.getContext('2d', { alpha: false });
  let RW = 240;
  let RH = 200;
  let horizon = 100;
  let focal = RW / 2 / PLANE;
  let floor = null;
  let floorImg = null;
  let skyImg = null;
  let zbuf = new Float32Array(RW);

  const facades = Array.from({ length: 6 }, (_, k) => facade(k));
  const neonOf = (x, y) => NEON[Math.floor(hash(x, y) * NEON.length)];
  const facadeOf = (x, y) => facades[Math.floor(hash(y, x) * facades.length)];
  const signTex = new Map(city.signs.map((s) => [s.ty * city.w + s.tx, signFacade(facadeOf(s.tx, s.ty), SIGNS[s.kind])]));
  const barriers = [barrier(0), barrier(1)];
  const palmImg = palm();
  const cops = [policeCar(0), policeCar(1)];
  const exitImg = exitSign();
  const sun = sunImage(64);
  const neonRGB = new Map(NEON.map((c) => [c, hex(c)]));
  const stars = Array.from({ length: 40 }, (_, k) => [hash(k, 3) * Math.PI * 2, hash(k, 9) * 0.7, 0.4 + hash(k, 5) * 0.6]);
  const exitAt = city.exitPoint();

  const car = { x: pose.x, y: pose.y, a: pose.a, speed: 0 };
  const input = { left: false, right: false, gas: false, brake: false };
  let base = performance.now(); // performance.now() quando il turno segnava zero
  let holdUntil = 0; // fermi: polizia o mappa
  let immuneUntil = 0;
  let shake = 0;
  let done = false;
  let raf = 0;
  let last = performance.now();
  let trail = [];
  let lastTrace = 0;
  let lastFlush = 0;

  function resize() {
    const cw = el.clientWidth || 360;
    const ch = el.clientHeight || 300;
    RW = cw < 420 ? 240 : 320;
    RH = Math.max(120, Math.round((RW * ch) / cw));
    el.width = RW;
    el.height = RH;
    horizon = Math.round(RH * 0.5);
    focal = RW / 2 / PLANE;
    floor = canvas(RW, RH - horizon);
    floorImg = floor.getContext('2d').createImageData(RW, RH - horizon);
    skyImg = sky(RW, horizon);
    zbuf = new Float32Array(RW);
    ctx.imageSmoothingEnabled = false;
  }

  const solid = (x, y) => {
    if (city.outside(x, y)) return false;
    return city.tile(x, y) !== 0;
  };
  const hits = (x, y) => solid(x - RADIUS, y - RADIUS) || solid(x + RADIUS, y - RADIUS) || solid(x - RADIUS, y + RADIUS) || solid(x + RADIUS, y + RADIUS);

  // ---------- Il movimento ----------

  function step(dt, now, t) {
    const held = now < holdUntil || done;
    if (held) car.speed = 0;
    else {
      const P = PHYSICS;
      if (input.gas && !input.brake) car.speed += (car.speed < 0 ? P.brake : P.accel) * dt;
      else if (input.brake) car.speed = car.speed > 0.05 ? car.speed - P.brake * dt : Math.max(-P.reverse, car.speed - P.accel * 0.6 * dt);
      else car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), P.drag * dt);
      car.speed = Math.min(P.top, car.speed);
      const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const grip = Math.min(1, Math.max(0.35, Math.abs(car.speed) / 2));
      car.a = wrap(car.a + steer * P.turn * grip * dt * (car.speed < -0.05 ? -1 : 1));
    }
    const dx = Math.cos(car.a) * car.speed * dt;
    const dy = Math.sin(car.a) * car.speed * dt;
    let bumped = false;
    if (!hits(car.x + dx, car.y)) car.x += dx; else bumped = true;
    if (!hits(car.x, car.y + dy)) car.y += dy; else bumped = true;
    if (bumped && Math.abs(car.speed) > 1.2) {
      if (Math.abs(car.speed) > 2.5) { shake = 0.35; handlers.onBump?.(); }
      car.speed *= 0.35;
    }
    shake = Math.max(0, shake - dt);

    if (!done && city.outside(car.x, car.y)) {
      done = true;
      flush(t, true);
      handlers.onEscape?.();
      return;
    }

    if (!held && now > immuneUntil) {
      for (const p of city.policeAt(t)) {
        if (Math.hypot(p.x - car.x, p.y - car.y) < CATCH) {
          car.speed = 0;
          holdUntil = now + (handlers.stopMs ?? 5000);
          immuneUntil = holdUntil + 3000;
          handlers.onCaught?.();
          break;
        }
      }
    }

    if (t - lastTrace >= 1) { lastTrace = t; trail.push([car.x, car.y, car.a]); }
    if (t - lastFlush >= 3) flush(t);
  }

  function flush(t, force) {
    if (force) trail.push([car.x, car.y, car.a]);
    lastFlush = t;
    if (!trail.length) return;
    handlers.onTrace?.(trail);
    trail = [];
  }

  // ---------- Il disegno ----------

  function drawSky(t, hz) {
    ctx.drawImage(skyImg, 0, hz - horizon);
    if (hz - horizon > 0) { ctx.fillStyle = '#07041a'; ctx.fillRect(0, 0, RW, hz - horizon); }
    const half = Math.atan(PLANE);
    // le stelle girano con lo sguardo
    ctx.fillStyle = '#fff';
    for (const [ang, el2, b] of stars) {
      const d = wrap(ang - car.a);
      if (Math.abs(d) > half) continue;
      const sx = RW / 2 + (Math.tan(d) / PLANE) * (RW / 2);
      ctx.globalAlpha = b * (0.6 + 0.4 * Math.sin(t * 2 + ang * 9));
      ctx.fillRect(sx | 0, (el2 * hz * 0.8) | 0, 1, 1);
    }
    ctx.globalAlpha = 1;
    const d = wrap(SUN_ANGLE - car.a);
    if (Math.abs(d) < half + 0.4) {
      const size = RH * 0.42;
      const sx = RW / 2 + (Math.tan(d) / PLANE) * (RW / 2);
      ctx.drawImage(sun, sx - size / 2, hz - size * 0.62, size, size);
    }
  }

  function drawFloor(dirX, dirY, planeX, planeY, hz) {
    const data = floorImg.data;
    const fh = RH - horizon;
    const r0x = dirX - planeX;
    const r0y = dirY - planeY;
    const r1x = dirX + planeX;
    const r1y = dirY + planeY;
    const camZ = focal * CAM_H;
    const off = hz - horizon;
    for (let row = 0; row < fh; row += 1) {
      const p = row + 1 - off;
      let o = row * RW * 4;
      if (p <= 0) {
        for (let x = 0; x < RW; x += 1, o += 4) { data[o] = 255; data[o + 1] = 106; data[o + 2] = 92; data[o + 3] = 255; }
        continue;
      }
      const dist = camZ / p;
      const fog = Math.min(1, dist / MAX_D) ** 0.8;
      const sx = (dist * (r1x - r0x)) / RW;
      const sy = (dist * (r1y - r0y)) / RW;
      let fx = car.x + dist * r0x;
      let fy = car.y + dist * r0y;
      // il riflesso del tramonto sull'asfalto bagnato, verso l'orizzonte
      const glow = Math.max(0, 1 - p / (fh * 0.35));
      for (let x = 0; x < RW; x += 1, o += 4, fx += sx, fy += sy) {
        let r = 22; let g = 16; let b = 34;
        if (fx < 0 || fy < 0 || fx >= city.w || fy >= city.h) {
          r = 14; g = 8; b = 26; // fuori città: buio aperto
          const lx = fx - (exitAt[0]);
          const ly = fy - (exitAt[1]);
          if ((city.exit.side % 2 === 0 && Math.abs(ly) < 1) || (city.exit.side % 2 === 1 && Math.abs(lx) < 1)) { r = 26; g = 20; b = 40; }
        } else {
          const mx = (((fx - MARGIN) % PERIOD) + PERIOD) % PERIOD;
          const my = (((fy - MARGIN) % PERIOD) + PERIOD) % PERIOD;
          const inX = mx < 2;
          const inY = my < 2;
          // la riga di mezzo, tratteggiata, solo nei tratti tra un incrocio e l'altro
          if (inY && !inX && Math.abs(my - 1) < 0.05 && (fx % 1) < 0.5) { r = 255; g = 214; b = 120; }
          else if (inX && !inY && Math.abs(mx - 1) < 0.05 && (fy % 1) < 0.5) { r = 255; g = 214; b = 120; }
          // il bordo della strada, un filo di neon
          else if ((inY && !inX && (my < 0.06 || my > 1.94)) || (inX && !inY && (mx < 0.06 || mx > 1.94))) { r = 60; g = 200; b = 230; }
          else if ((Math.floor(fx * 3) + Math.floor(fy * 3)) % 2) { r = 26; g = 19; b = 38; }
        }
        r += glow * 120; g += glow * 40; b += glow * 60;
        data[o] = r + (FOG[0] - r) * fog;
        data[o + 1] = g + (FOG[1] - g) * fog;
        data[o + 2] = b + (FOG[2] - b) * fog;
        data[o + 3] = 255;
      }
    }
    floor.getContext('2d').putImageData(floorImg, 0, 0);
    ctx.drawImage(floor, 0, horizon);
  }

  function drawWalls(dirX, dirY, planeX, planeY, hz, t) {
    const blink = Math.floor(t * 4) % 2;
    for (let x = 0; x < RW; x += 1) {
      const cam = (2 * x) / RW - 1;
      const rx = dirX + planeX * cam;
      const ry = dirY + planeY * cam;
      let mapX = Math.floor(car.x);
      let mapY = Math.floor(car.y);
      const ddx = Math.abs(1 / rx);
      const ddy = Math.abs(1 / ry);
      const stepX = rx < 0 ? -1 : 1;
      const stepY = ry < 0 ? -1 : 1;
      let sdx = (rx < 0 ? car.x - mapX : mapX + 1 - car.x) * ddx;
      let sdy = (ry < 0 ? car.y - mapY : mapY + 1 - car.y) * ddy;
      let side = 0;
      let low = null;
      let tall = null;
      for (let n = 0; n < 120; n += 1) {
        if (sdx < sdy) { sdx += ddx; mapX += stepX; side = 0; } else { sdy += ddy; mapY += stepY; side = 1; }
        const dist = side === 0 ? sdx - ddx : sdy - ddy;
        if (dist > MAX_D) break;
        if (mapX < 0 || mapY < 0 || mapX >= city.w || mapY >= city.h) break; // fuori: niente palazzi
        const tile = city.tiles[mapY * city.w + mapX];
        if (tile === BLOCK && !low) low = { dist, side, mapX, mapY };
        if (tile === BUILDING) { tall = { dist, side, mapX, mapY }; break; }
      }
      zbuf[x] = low?.dist ?? tall?.dist ?? MAX_D;
      for (const hit of [tall, low]) {
        if (!hit) continue;
        const { dist, side: s, mapX: mx, mapY: my } = hit;
        const d = Math.max(dist, 0.05);
        let wallX = s === 0 ? car.y + d * ry : car.x + d * rx;
        wallX -= Math.floor(wallX);
        const isLow = hit === low;
        const H = isLow ? BARRIER_H : BUILDING_H;
        const tex = isLow ? barriers[blink] : (signTex.get(my * city.w + mx) ?? facadeOf(mx, my));
        let tx = Math.floor(wallX * tex.width);
        if ((s === 0 && rx < 0) || (s === 1 && ry > 0)) tx = tex.width - tx - 1;
        const bottom = hz + (focal * CAM_H) / d;
        const top = hz - (focal * (H - CAM_H)) / d;
        ctx.drawImage(tex, tx, 0, 1, tex.height, x, top, 1, bottom - top);
        const fog = Math.min(1, d / MAX_D) ** 0.8;
        const shade = (s === 1 ? 0.25 : 0) + fog * 0.85;
        if (shade > 0.01) {
          ctx.fillStyle = `rgba(${FOG[0]},${FOG[1]},${FOG[2]},${Math.min(1, shade)})`;
          ctx.fillRect(x, top, 1, bottom - top);
        }
        if (!isLow) {
          // il filo di neon sul bordo del tetto
          const [nr, ng, nb] = neonRGB.get(neonOf(mx, my));
          ctx.fillStyle = `rgba(${nr},${ng},${nb},${1 - fog * 0.9})`;
          ctx.fillRect(x, top, 1, Math.max(1, 3 / d));
        }
      }
    }
  }

  function sprites(t) {
    const list = city.palms.map(([x, y]) => ({ x, y, img: palmImg, w: 1.3, h: 3.2 }));
    const flash = Math.floor(t * 6) % 2;
    for (const p of city.policeAt(t)) list.push({ x: p.x, y: p.y, img: cops[flash], w: 1.1, h: 0.75, cop: true });
    list.push({ x: exitAt[0], y: exitAt[1], img: exitImg, w: 2, h: 1.6 });
    return list;
  }

  function drawSprites(dirX, dirY, planeX, planeY, hz, t) {
    const flash = Math.floor(t * 6) % 2;
    const inv = 1 / (planeX * dirY - dirX * planeY);
    const list = sprites(t)
      .map((s) => {
        const sx = s.x - car.x;
        const sy = s.y - car.y;
        return { ...s, tx: inv * (dirY * sx - dirX * sy), depth: inv * (-planeY * sx + planeX * sy) };
      })
      .filter((s) => s.depth > 0.25 && s.depth < MAX_D)
      .sort((a, b) => b.depth - a.depth);
    for (const s of list) {
      const cx = (RW / 2) * (1 + s.tx / s.depth);
      const wpx = (focal * s.w) / s.depth;
      const bottom = hz + (focal * CAM_H) / s.depth;
      const top = hz - (focal * (s.h - CAM_H)) / s.depth;
      const x0 = Math.max(0, Math.floor(cx - wpx / 2));
      const x1 = Math.min(RW - 1, Math.ceil(cx + wpx / 2));
      const fog = Math.min(1, s.depth / MAX_D) ** 0.8;
      ctx.globalAlpha = 1 - fog * 0.85;
      for (let x = x0; x <= x1; x += 1) {
        if (s.depth >= zbuf[x]) continue;
        const u = (x - (cx - wpx / 2)) / wpx;
        if (u < 0 || u >= 1) continue;
        ctx.drawImage(s.img, Math.floor(u * s.img.width), 0, 1, s.img.height, x, top, 1, bottom - top);
      }
      ctx.globalAlpha = 1;
      const mid = Math.round(cx);
      if (s.cop && s.depth < 12 && mid >= 0 && mid < RW && s.depth < zbuf[mid]) {
        // la luce dei lampeggianti sull'asfalto, sotto la volante
        const glow = ctx.createRadialGradient(cx, bottom, 0, cx, bottom, wpx * 1.6);
        glow.addColorStop(0, flash ? 'rgb(43 107 255 / .35)' : 'rgb(255 42 58 / .35)');
        glow.addColorStop(1, 'rgb(0 0 0 / 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(cx - wpx * 1.6, bottom - wpx * 0.3, wpx * 3.2, wpx * 0.6);
      }
    }
  }

  function drawHood(now) {
    const y = RH - RH * 0.13;
    ctx.fillStyle = '#12091c';
    ctx.beginPath();
    ctx.moveTo(-4, RH);
    ctx.lineTo(RW * 0.1, y + 4);
    ctx.quadraticCurveTo(RW / 2, y - 8, RW * 0.9, y + 4);
    ctx.lineTo(RW + 4, RH);
    ctx.fill();
    ctx.strokeStyle = '#ff3fa4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(RW * 0.1, y + 4);
    ctx.quadraticCurveTo(RW / 2, y - 8, RW * 0.9, y + 4);
    ctx.stroke();
    // fermi dalla polizia: tutto lampeggia di rosso e blu
    if (now < holdUntil && !done) {
      ctx.fillStyle = Math.floor(now / 250) % 2 ? 'rgb(255 30 60 / .22)' : 'rgb(40 90 255 / .22)';
      ctx.fillRect(0, 0, RW, RH);
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = Math.max(0, (now - base) / 1000); // il timestamp del fotogramma può precedere base
    step(dt, now, t);
    const dirX = Math.cos(car.a);
    const dirY = Math.sin(car.a);
    const planeX = -dirY * PLANE;
    const planeY = dirX * PLANE;
    // un sobbalzo leggero con la velocità, uno forte negli urti
    const bob = Math.sin(now / 90) * Math.min(1, Math.abs(car.speed) / PHYSICS.top) * 0.8 + (shake ? (Math.random() - 0.5) * shake * 14 : 0);
    const hz = Math.round(horizon + bob);
    ctx.fillStyle = '#ff6a5c';
    ctx.fillRect(0, 0, RW, RH);
    drawSky(t, hz);
    drawFloor(dirX, dirY, planeX, planeY, hz);
    drawWalls(dirX, dirY, planeX, planeY, hz, t);
    drawSprites(dirX, dirY, planeX, planeY, hz, t);
    drawHood(now);
  }

  resize();
  const observer = new ResizeObserver(() => resize());
  observer.observe(el);
  raf = requestAnimationFrame(frame);

  return {
    input,
    car,
    /** Il tempo del turno, dal server. */
    sync(elapsedMs) { base = performance.now() - elapsedMs; },
    /** Ferma l'auto per un po' (la mappa a Facile). */
    hold(ms) { holdUntil = Math.max(holdUntil, performance.now() + ms); immuneUntil = Math.max(immuneUntil, holdUntil + 1500); },
    held: () => performance.now() < holdUntil,
    speedKmh: () => Math.round(Math.abs(car.speed) * KMH),
    stop() { done = true; },
    destroy() { cancelAnimationFrame(raf); observer.disconnect(); },
  };
}

