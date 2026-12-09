// La scena 3D di un tracciato, costruita dai dati di tools/tracciati/genera.py:
// terreno, strade, ponti, gallerie, palazzi con facciate disegnate al volo, alberi e lampioni.
// Niente immagini da scaricare: tutte le texture sono disegnate su canvas.
import * as THREE from 'three';

// ---------- dati compressi ----------

async function unpack(b64, Type) {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Type(await new Response(stream).arrayBuffer());
}

/** Il percorso: posizione, direzione e larghezza della strada a ogni metro. */
export class Route {
  constructor(points) {
    this.p = points.map(([x, z, y, w]) => ({ x, z, y, w: w ?? 6 }));
    this.cum = [0];
    for (let i = 1; i < this.p.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(this.p[i].x - this.p[i - 1].x, this.p[i].z - this.p[i - 1].z));
    }
    this.total = this.cum.at(-1);
  }

  /** Indice del tratto che contiene la distanza s. */
  segment(s) {
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.cum[mid] <= s) lo = mid; else hi = mid; }
    return lo;
  }

  at(s) {
    s = Math.max(0, Math.min(this.total, s));
    const i = Math.min(this.segment(s), this.p.length - 2);
    const a = this.p[i];
    const b = this.p[i + 1];
    const t = (s - this.cum[i]) / (this.cum[i + 1] - this.cum[i] || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, w: Math.min(a.w, b.w), i };
  }

  /** Direzione di marcia (vettore unitario sul piano) attorno a s. */
  dir(s, span = 3) {
    const a = this.at(s - span);
    const b = this.at(s + span);
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (b.x - a.x) / L, z: (b.z - a.z) / L };
  }

  /**
   * Il punto del percorso più vicino a (x, z), cercato attorno al tratto `hint` per non saltare
   * da un tornante all'altro. `d` è lo scostamento laterale, positivo a destra.
   * Con `prevS` (dove si era un attimo prima) i punti lontani lungo il percorso costano di più:
   * dove due tratti si sfiorano, come in un tornante stretto, si resta su quello giusto.
   */
  locate(x, z, hint = 0, reach = 40, prevS = null) {
    let best = null;
    const from = Math.max(0, hint - reach);
    const to = Math.min(this.p.length - 2, hint + reach);
    for (let i = from; i <= to; i++) {
      const a = this.p[i];
      const b = this.p[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
      const qx = a.x + dx * t;
      const qz = a.z + dz * t;
      const dd = (x - qx) ** 2 + (z - qz) ** 2;
      const jump = prevS === null ? 0 : Math.max(0, Math.abs(this.cum[i] + t * Math.sqrt(L2) - prevS) - 15) * 0.5;
      const cost = dd + jump * jump;
      if (!best || cost < best.cost) {
        const L = Math.sqrt(L2);
        // destra = direzione ruotata di 90° in senso orario (z cresce verso sud)
        const side = Math.sign((x - qx) * (-dz / L) + (z - qz) * (dx / L)) || 1;
        best = { cost, dd, i, s: this.cum[i] + t * L, d: side * Math.sqrt(dd), y: a.y + (b.y - a.y) * t, w: Math.min(a.w, b.w), qx, qz, rx: -dz / L, rz: dx / L };
      }
    }
    return best;
  }
}

/** Scarica e decomprime un tracciato. */
export async function loadTrack(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Tracciato non trovato (${res.status})`);
  const S = await res.json();
  S.HG = await unpack(S.hgt, Int16Array);
  S.SURF = await unpack(S.surf, Uint8Array);
  S.HOLE = await unpack(S.hole, Uint8Array);
  return S;
}

// ---------- texture disegnate al volo ----------

let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvasTex(w, h, draw, aniso) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
function speckle(g, w, h, n, colors, size = 2, alpha = 0.08) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.5 + rnd());
    g.fillStyle = colors[Math.floor(rnd() * colors.length)];
    g.fillRect(rnd() * w, rnd() * h, size * (0.5 + rnd()), size * (0.5 + rnd()));
  }
  g.globalAlpha = 1;
}
function shade(hex, k) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return `#${c.getHexString()}`; }

function textures(aniso) {
  seed = 1; // stesse texture a ogni partita
  const asphalt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4b4c4f'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 9000, ['#2f3033', '#6a6b6e', '#58595c', '#3c3d40'], 2, 0.35);
    for (let i = 0; i < 5; i++) { g.globalAlpha = 0.12; g.fillStyle = rnd() < 0.5 ? '#3a3b3e' : '#5a5b5e'; g.fillRect(rnd() * w, rnd() * h, 30 + rnd() * 80, 20 + rnd() * 60); }
    g.globalAlpha = 1;
  }, aniso);
  const paving = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b7b3ab'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 1500, ['#9a968e', '#cfcac2'], 2, 0.3);
    g.strokeStyle = '#8f8b84'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke();
      g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke();
    }
  }, aniso);
  const ground = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 12000, ['#ffffff', '#9a9a9a', '#b5b5b5', '#e8e8e8'], 3, 0.25);
  }, aniso);
  const stone = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8f8a80'; g.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const rh = 18 + rnd() * 16;
      let x = -rnd() * 30;
      while (x < w) {
        const rw = 26 + rnd() * 40;
        const l = 110 + rnd() * 50;
        g.fillStyle = `rgb(${l + 8},${l + 3},${l - 6})`; g.fillRect(x + 2, y + 2, rw - 3, rh - 3);
        x += rw;
      }
      y += rh;
    }
    speckle(g, w, h, 3000, ['#5f5a52', '#c9c3b8'], 2, 0.2);
  }, aniso);
  const roof = (kind) => canvasTex(128, 128, (g, w, h) => {
    if (kind === 'flat') { g.fillStyle = '#9d9a94'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2500, ['#7f7c77', '#bab6ae'], 2, 0.3); return; }
    const terra = kind === 'terra';
    g.fillStyle = terra ? '#9c4a30' : '#55585d'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const l = rnd() * 18 - 9;
        g.fillStyle = terra ? `rgb(${170 + l},${88 + l / 2},${58 + l / 2})` : `rgb(${92 + l},${96 + l},${102 + l})`;
        g.fillRect(c * 16 + (r % 2) * 8 + 1, r * 16 + 1, 14, 13);
      }
    }
  }, aniso);

  // facciata: una campata 3 m x 3 m (un piano), ripetuta
  const facades = new Map();
  const facade = (color, style) => {
    const key = color + style;
    if (!facades.has(key)) {
      facades.set(key, canvasTex(256, 256, (g, w, h) => {
        const m = w / 3; // pixel per metro
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 2500, [shade(color, -0.08), shade(color, 0.06)], 3, 0.25);
        g.fillStyle = shade(color, 0.1); g.fillRect(0, h - 0.18 * m, w, 0.18 * m);
        g.fillStyle = shade(color, -0.12); g.fillRect(0, h - 0.2 * m, w, 0.03 * m);
        const ww = 1.0 * m; const wh = 1.65 * m; const wx = (w - ww) / 2; const wy = h - (0.95 * m + wh);
        g.fillStyle = '#efe7d6'; g.fillRect(wx - 0.16 * m, wy - 0.2 * m, ww + 0.32 * m, wh + 0.3 * m);
        const grd = g.createLinearGradient(wx, wy, wx + ww, wy + wh); grd.addColorStop(0, '#5d7486'); grd.addColorStop(1, '#25313c');
        g.fillStyle = grd; g.fillRect(wx, wy, ww, wh);
        g.fillStyle = '#e9e4d9'; g.fillRect(wx + ww / 2 - 2, wy, 4, wh); g.fillRect(wx, wy + wh * 0.38, ww, 4);
        const shutter = (x, y, sw, sh) => { g.fillStyle = '#3f5f3c'; g.fillRect(x, y, sw, sh); g.fillStyle = '#2f4a2d'; for (let k = y + 4; k < y + sh; k += 7) g.fillRect(x + 2, k, sw - 4, 2); };
        if (style === 0) { shutter(wx - 0.52 * m, wy, 0.5 * m, wh); shutter(wx + ww + 0.02 * m, wy, 0.5 * m, wh); }
        if (style === 1) { shutter(wx, wy, ww / 2 - 1, wh); shutter(wx + ww / 2 + 1, wy, ww / 2 - 1, wh); }
        if (style === 2) { shutter(wx - 0.52 * m, wy, 0.5 * m, wh); shutter(wx + ww / 2 + 1, wy, ww / 2 - 1, wh); }
        if (style === 3) {
          g.fillStyle = '#d9d3c7'; g.fillRect(wx - 0.45 * m, h - 0.98 * m, ww + 0.9 * m, 0.12 * m);
          g.strokeStyle = '#2b2b2b'; g.lineWidth = 2;
          g.strokeRect(wx - 0.42 * m, h - 1.95 * m, ww + 0.84 * m, 0.97 * m);
          for (let x = wx - 0.42 * m; x < wx + ww + 0.42 * m; x += 9) { g.beginPath(); g.moveTo(x, h - 1.95 * m); g.lineTo(x, h - 0.98 * m); g.stroke(); }
          shutter(wx - 0.52 * m, wy, 0.5 * m, wh); shutter(wx + ww + 0.02 * m, wy, 0.5 * m, wh);
        }
      }, aniso));
    }
    return facades.get(key);
  };
  // piano terra: due campate da 3 m, alto 3.5 m (zoccolo in pietra, portone, vetrina)
  const grounds = new Map();
  const groundFloor = (color, shop) => {
    const key = color + shop;
    if (!grounds.has(key)) {
      grounds.set(key, canvasTex(512, 300, (g, w, h) => {
        const m = w / 6;
        g.fillStyle = shade(color, -0.04); g.fillRect(0, 0, w, h);
        speckle(g, w, h, 3000, [shade(color, -0.1), shade(color, 0.05)], 3, 0.25);
        g.fillStyle = shade(color, -0.1); for (let y = 0.9 * m; y < h; y += 0.35 * m) g.fillRect(0, h - y, w, 2);
        g.fillStyle = '#7d7a74'; g.fillRect(0, h - 0.8 * m, w, 0.8 * m);
        speckle(g, w, 0.8 * m, 600, ['#5d5a54', '#a29e96'], 3, 0.3);
        g.fillStyle = '#efe7d6'; g.fillRect(0.9 * m, h - 2.75 * m, 1.4 * m, 2.75 * m);
        g.fillStyle = '#5a3a22'; g.fillRect(1.0 * m, h - 2.6 * m, 1.2 * m, 2.6 * m);
        g.fillStyle = '#4a2e1a'; g.fillRect(1.58 * m, h - 2.6 * m, 4, 2.6 * m);
        if (shop) {
          g.fillStyle = '#3c3f44'; g.fillRect(3.4 * m, h - 2.7 * m, 2.2 * m, 2.7 * m);
          const grd = g.createLinearGradient(0, h - 2.5 * m, 0, h); grd.addColorStop(0, '#7f98a8'); grd.addColorStop(1, '#2c3a45');
          g.fillStyle = grd; g.fillRect(3.5 * m, h - 2.55 * m, 2.0 * m, 2.45 * m);
          g.fillStyle = '#7d2e24'; g.fillRect(3.3 * m, h - 3.25 * m, 2.4 * m, 0.45 * m);
        } else {
          g.fillStyle = '#efe7d6'; g.fillRect(3.85 * m, h - 2.75 * m, 1.3 * m, 1.65 * m);
          g.fillStyle = '#2f3b45'; g.fillRect(4.0 * m, h - 2.6 * m, 1.0 * m, 1.35 * m);
          g.fillStyle = '#222'; for (let x = 4.05 * m; x < 5 * m; x += 10) g.fillRect(x, h - 2.6 * m, 2, 1.35 * m);
        }
      }, aniso));
    }
    return grounds.get(key);
  };
  return { asphalt, paving, ground, stone, roofSlate: roof('slate'), roofTerra: roof('terra'), roofFlat: roof('flat'), facade, groundFloor };
}

// ---------- la scena ----------

const SKY = '#b9d6ee';
const SH = { n: 0.82, s: 0.7, e: 0.9, w: 0.62 };

/**
 * @param S        il tracciato (loadTrack)
 * @param reach    metri attorno al percorso da costruire; oltre resta il prato di fondo e la nebbia
 * @param aniso    filtro anisotropico delle texture
 */
export function buildWorld(S, { reach = 260, aniso = 4, fogFar = 650 } = {}) {
  const { HG, SURF, HOLE } = S;
  const NX = S.nx; const NY = S.ny; const ST = S.step;
  const route = new Route(S.route);
  const T = textures(aniso);

  const terrain = (x, z) => {
    const fx = Math.max(0, Math.min(NX - 1.001, (x - 0.5) / ST));
    const fz = Math.max(0, Math.min(NY - 1.001, (z - 0.5) / ST));
    const i = Math.floor(fx); const j = Math.floor(fz); const u = fx - i; const v = fz - j;
    const h = (a, b) => HG[b * NX + a] / 10;
    return h(i, j) * (1 - u) * (1 - v) + h(i + 1, j) * u * (1 - v) + h(i, j + 1) * (1 - u) * v + h(i + 1, j + 1) * u * v;
  };
  const inHole = (x, z) => {
    const i = Math.round((x - 0.5) / ST); const j = Math.round((z - 0.5) / ST);
    return i >= 0 && j >= 0 && i < NX && j < NY && HOLE[j * NX + i] > 0;
  };
  const inside = (x, z) => x > 1 && z > 1 && x < (NX - 1) * ST && z < (NY - 1) * ST;

  // vicino al percorso? una griglia da 10 m, timbrata lungo la strada
  const C = 10;
  const CW = Math.ceil(S.W / C) + 1; const CH = Math.ceil(S.H / C) + 1;
  const nearGrid = new Uint8Array(CW * CH);
  const R = Math.ceil(reach / C);
  for (let s = 0; s <= route.total; s += C) {
    const p = route.at(s);
    const ci = Math.floor(p.x / C); const cj = Math.floor(p.z / C);
    for (let dj = -R; dj <= R; dj++) {
      for (let di = -R; di <= R; di++) {
        if (di * di + dj * dj > R * R) continue;
        const i = ci + di; const j = cj + dj;
        if (i >= 0 && j >= 0 && i < CW && j < CH) nearGrid[j * CW + i] = 1;
      }
    }
  }
  const near = (x, z) => {
    const i = Math.floor(x / C); const j = Math.floor(z / C);
    return i >= 0 && j >= 0 && i < CW && j < CH && nearGrid[j * CW + i] === 1;
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog('#c9deef', fogFar * 0.25, fogFar);
  scene.add(new THREE.HemisphereLight('#dfeeff', '#5d5544', 1.6));
  const sun = new THREE.DirectionalLight('#fff1db', 2.6);
  const SUN = new THREE.Vector3(-0.55, 0.85, 0.35).normalize();
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);

  const lambert = (o) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...o });
  const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
  const geom = (pos, uv) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };

  // ---------- terreno ----------
  let minH = Infinity;
  for (let k = 0; k < HG.length; k++) minH = Math.min(minH, HG[k] / 10);
  {
    const pos = new Float32Array(NX * NY * 3); const uv = new Float32Array(NX * NY * 2); const col = new Float32Array(NX * NY * 3);
    const tint = { 10: '#a49d92', 1: '#6f9a4a', 6: '#4f7a3a', 7: '#9a958c', 8: '#8f7556', 9: '#a19c93', 5: '#5d7f6a', 2: '#7d7a72', 3: '#a8a49c', 4: '#7d7a72' };
    const cc = Object.fromEntries(Object.entries(tint).map(([k, v]) => [k, new THREE.Color(v)]));
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const k = j * NX + i; const x = i * ST + 0.5; const z = j * ST + 0.5;
        pos[k * 3] = x; pos[k * 3 + 1] = HG[k] / 10; pos[k * 3 + 2] = z;
        uv[k * 2] = x / 6; uv[k * 2 + 1] = z / 6;
        const c = cc[SURF[k]] || cc[1];
        const n = 0.92 + 0.12 * ((i * 7 + j * 13) % 5) / 5;
        col[k * 3] = c.r * n; col[k * 3 + 1] = c.g * n; col[k * 3 + 2] = c.b * n;
      }
    }
    const idx = [];
    for (let j = 0; j < NY - 1; j++) {
      for (let i = 0; i < NX - 1; i++) {
        const a = j * NX + i; const b = a + 1; const c = a + NX; const d = c + 1;
        if (HOLE[a] || HOLE[b] || HOLE[c] || HOLE[d]) continue; // qui passa una galleria
        if (!near(i * ST, j * ST)) continue;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // pendii ripidi: muri a secco
    const nrm = g.getAttribute('normal'); const cl = g.getAttribute('color'); const stone = new THREE.Color('#9a958a');
    for (let k = 0; k < nrm.count; k++) {
      const ny = nrm.getY(k);
      if (ny < 0.72) {
        const t = Math.min(1, (0.72 - ny) / 0.2);
        cl.setXYZ(k, cl.getX(k) * (1 - t) + stone.r * t, cl.getY(k) * (1 - t) + stone.g * t, cl.getZ(k) * (1 - t) + stone.b * t);
      }
    }
    add(g, lambert({ map: T.ground, vertexColors: true, side: THREE.FrontSide }), false);
    // il prato di fondo, oltre il bordo: sfuma nella nebbia
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000).rotateX(-Math.PI / 2).translate(NX * ST / 2, minH - 3, NY * ST / 2), new THREE.MeshLambertMaterial({ color: '#5f7f48' }));
    scene.add(bg);
  }

  // ---------- strade ----------
  const B = () => [[], []];
  const rib = { tunnel: B(), ballast: B(), asph: B(), walk: B(), curb: B(), line: B(), foot: B(), rail: B(), bridge: B(), post: [], pillars: [] };
  const quad = (bk, a, b, c, d, ua = [0, 0], ub = [0, 0], uc = [0, 0], ud = [0, 0]) => {
    bk[0].push(...a, ...b, ...c, ...a, ...c, ...d); bk[1].push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  };
  const frames = (p) => p.map((q, i) => {
    const a = p[Math.max(0, i - 1)]; const b = p[Math.min(p.length - 1, i + 1)];
    let dx = b[0] - a[0]; let dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    return { x: q[0], z: q[1], y: q[2], nx: dz, nz: -dx };
  });
  const off = (f, d, dy = 0) => [f.x + f.nx * d, f.y + dy, f.z + f.nz * d];

  for (const r of S.roads) {
    if (!r.p.some(([x, z]) => near(x, z))) continue;
    const F = frames(r.p); const half = r.w / 2;
    const foot = r.k === 'foot' || r.k === 'steps';
    let s = 0;
    for (let i = 0; i < F.length - 1; i++) {
      const A = F[i]; const Bf = F[i + 1]; const ds = Math.hypot(Bf.x - A.x, Bf.z - A.z);
      if (!near(A.x, A.z) && !near(Bf.x, Bf.z)) { s += ds; continue; }
      const lift = r.k === 'route' ? 0.04 : foot ? 0.02 : 0.03;
      quad(foot ? rib.foot : rib.asph, off(A, -half, lift), off(A, half, lift), off(Bf, half, lift), off(Bf, -half, lift),
        [0, s / 4], [r.w / 4, s / 4], [r.w / 4, (s + ds) / 4], [0, (s + ds) / 4]);
      if (r.k === 'route' || (r.k === 'car' && r.w >= 5)) {
        for (const sg of [-1, 1]) {
          const e = half - 0.35;
          quad(rib.line, off(A, sg * e, lift + 0.01), off(A, sg * (e - 0.12), lift + 0.01), off(Bf, sg * (e - 0.12), lift + 0.01), off(Bf, sg * e, lift + 0.01));
        }
        if (r.w >= 6 && Math.floor(s / 3) % 2 === 0) quad(rib.line, off(A, -0.06, lift + 0.01), off(A, 0.06, lift + 0.01), off(Bf, 0.06, lift + 0.01), off(Bf, -0.06, lift + 0.01));
      }
      if (r.sw) {
        for (const [k, sg] of [[0, 1], [1, -1]]) {
          if (!(r.sw[i][k] && r.sw[i + 1][k])) continue;
          const h = 0.16; const w0 = half; const w1 = half + 1.7;
          quad(rib.walk, off(A, sg * w0, h), off(A, sg * w1, h), off(Bf, sg * w1, h), off(Bf, sg * w0, h), [0, s / 2], [0.85, s / 2], [0.85, (s + ds) / 2], [0, (s + ds) / 2]);
          quad(rib.curb, off(A, sg * w0, 0), off(A, sg * w0, h), off(Bf, sg * w0, h), off(Bf, sg * w0, 0));
          quad(rib.curb, off(A, sg * w1, -0.4), off(A, sg * w1, h), off(Bf, sg * w1, h), off(Bf, sg * w1, -0.4));
        }
      }
      // guardrail dove il terreno precipita a lato della strada
      if ((r.k === 'route' || r.k === 'car') && !r.tn && !r.br) {
        for (const sg of [-1, 1]) {
          const pa = off(A, sg * (half + 2.5)); const pb = off(Bf, sg * (half + 2.5));
          const drop = Math.min(A.y - terrain(pa[0], pa[2]), Bf.y - terrain(pb[0], pb[2]));
          const hasWalk = r.sw && r.sw[i][sg > 0 ? 0 : 1];
          if (drop > 1.6 && !hasWalk) {
            const e = half + 0.45;
            quad(rib.rail, off(A, sg * e, 0.45), off(A, sg * e, 0.78), off(Bf, sg * e, 0.78), off(Bf, sg * e, 0.45));
            if (Math.floor(s / 4) !== Math.floor((s + ds) / 4)) rib.post.push(off(Bf, sg * (e + 0.08), 0));
          }
        }
      }
      // ponti: parapetti, impalcato e piloni
      if (r.br) {
        const e = half + 0.35;
        for (const sg of [-1, 1]) {
          quad(rib.bridge, off(A, sg * e, -0.9), off(Bf, sg * e, -0.9), off(Bf, sg * e, 1.0), off(A, sg * e, 1.0));
          quad(rib.bridge, off(A, sg * e, 1.0), off(Bf, sg * e, 1.0), off(Bf, sg * (e - 0.25), 1.0), off(A, sg * (e - 0.25), 1.0));
          quad(rib.bridge, off(A, sg * (e - 0.25), 0), off(Bf, sg * (e - 0.25), 0), off(Bf, sg * (e - 0.25), 1.0), off(A, sg * (e - 0.25), 1.0));
        }
        quad(rib.bridge, off(A, -e, -0.9), off(A, e, -0.9), off(Bf, e, -0.9), off(Bf, -e, -0.9));
        if (Math.floor(s / 24) !== Math.floor((s + ds) / 24) && Bf.y - terrain(Bf.x, Bf.z) > 3) rib.pillars.push([Bf.x, Bf.z, Bf.y - 0.9]);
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
        }
        quad(rib.tunnel, off(A, -half2, inner), off(A, half2, inner), off(Bf, half2, inner), off(Bf, -half2, inner));
        const p = [off(A, -outer), off(A, outer), off(Bf, outer), off(Bf, -outer)]; p.forEach((q) => { q[1] = top; });
        quad(rib.ballast, ...p);
      }
      for (const E of [F[0], F.at(-1)]) {
        const at = (d, y) => { const q = off(E, d); q[1] = y; return q; };
        quad(rib.tunnel, at(-outer, E.y + inner), at(outer, E.y + inner), at(outer, top), at(-outer, top));
        for (const sg of [-1, 1]) quad(rib.tunnel, at(sg * half2, E.y - 1.5), at(sg * outer, E.y - 1.5), at(sg * outer, top), at(sg * half2, top));
      }
    }
  }
  const po = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f });
  add(geom(...rib.asph), lambert({ map: T.asphalt, ...po(-2) }), false);
  add(geom(...rib.foot), lambert({ map: T.paving, ...po(-1) }), false);
  add(geom(...rib.line), lambert({ color: '#ecebe4', ...po(-4) }), false);
  add(geom(...rib.walk), lambert({ map: T.paving }), false);
  add(geom(...rib.curb), lambert({ color: '#c9c5bc' }), false);
  add(geom(...rib.rail), lambert({ color: '#b8bcc0' }), true);
  add(geom(...rib.bridge), lambert({ color: '#b9b4aa' }), true);
  add(geom(...rib.tunnel), lambert({ map: T.stone, color: '#d8d4cc', emissive: '#3a3833' }), true);
  add(geom(...rib.ballast), lambert({ map: T.ground, color: '#8d8478' }), false);

  // ---------- muri a mezza costa (tools/tracciati/genera.py) ----------
  // 'su' regge il monte sopra la strada, 'giu' regge la strada e finisce in un parapetto
  {
    const face = B(); const cap = B();
    for (const w of S.walls || []) {
      let u = 0;
      for (let i = 0; i < w.p.length - 1; i++) {
        const [x0, z0, f0, t0] = w.p[i]; const [x1, z1, f1, t1] = w.p[i + 1];
        const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) continue;
        if (!near(x0, z0)) { u += L; continue; }
        const nx = -(z1 - z0) / L * 0.22; const nz = (x1 - x0) / L * 0.22;
        quad(face, [x0, f0, z0], [x1, f1, z1], [x1, t1, z1], [x0, t0, z0], [u / 3, f0 / 3], [(u + L) / 3, f1 / 3], [(u + L) / 3, t1 / 3], [u / 3, t0 / 3]);
        quad(cap, [x0 - nx, t0, z0 - nz], [x1 - nx, t1, z1 - nz], [x1 + nx, t1, z1 + nz], [x0 + nx, t0, z0 + nz]);
        u += L;
      }
    }
    add(geom(...face), lambert({ map: T.stone, color: '#cfc8bb' }), true);
    add(geom(...cap), lambert({ color: '#b3ada2' }), false);
  }
  const m4 = new THREE.Matrix4();
  if (rib.post.length) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.8, 0.12).translate(0, 0.4, 0), lambert({ color: '#8e9296' }), rib.post.length);
    rib.post.forEach((p, k) => im.setMatrixAt(k, m4.makeTranslation(...p)));
    im.castShadow = true; scene.add(im);
  }
  if (rib.pillars.length) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 1, 1.4).translate(0, 0.5, 0), lambert({ color: '#a8a39a' }), rib.pillars.length);
    rib.pillars.forEach(([x, z, top], k) => { const g = terrain(x, z) - 1; im.setMatrixAt(k, m4.makeScale(1, top - g, 1).setPosition(x, g, z)); });
    im.castShadow = true; im.receiveShadow = true; scene.add(im);
  }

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
    add(geom(...bk), lambert({ color: '#4d7d8c', ...po(-1) }), false);
  }

  // ---------- palazzi ----------
  {
    const groups = new Map();
    const bucket = (key, make) => { if (!groups.has(key)) groups.set(key, { mat: make(), pos: [], uv: [] }); return groups.get(key); };
    const roofMats = { slate: lambert({ map: T.roofSlate }), terra: lambert({ map: T.roofTerra }), flat: lambert({ map: T.roofFlat }) };
    const stoneMat = lambert({ map: T.stone });
    const push = (b, tri, uvs) => { b.pos.push(...tri.flat()); b.uv.push(...uvs.flat()); };
    const q4 = (b, a, bb, c, d, ua, ub, uc, ud) => push(b, [a, bb, c, a, c, d], [ua, ub, uc, ua, uc, ud]);
    const roofKind = (hex) => { const hsl = {}; new THREE.Color(hex).getHSL(hsl); return hsl.s > 0.25 && hsl.h < 0.12 ? 'terra' : 'slate'; };

    S.buildings.forEach((bd, n) => {
      const P = bd.p.slice(0, -1);
      if (P.length < 3) return;
      const cx = P.reduce((a, p) => a + p[0], 0) / P.length; const cz = P.reduce((a, p) => a + p[1], 0) / P.length;
      if (!near(cx, cz)) return;
      const ys = P.map(([x, z]) => terrain(x, z));
      const low = Math.min(...ys) - 0.6; const sorted = [...ys].sort((a, b) => a - b); const ref = sorted[Math.floor(sorted.length / 2)];
      const top = Math.max(...ys) + bd.h - (Math.max(...ys) - ref) * 0.5;
      const gfH = 3.5; const gfTop = Math.min(top, ref + gfH);
      const wall = bucket(`f${bd.c}${bd.st}`, () => lambert({ map: T.facade(bd.c, bd.st) }));
      const gf = bucket(`g${bd.c}${n % 3 === 0}`, () => lambert({ map: T.groundFloor(bd.c, n % 3 === 0) }));
      const base = bucket('stone', () => stoneMat);
      let u = 0;
      for (let i = 0; i < P.length; i++) {
        const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % P.length];
        const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) continue;
        const u0 = u; const u1 = u + L;
        if (ref - low > 0.05) q4(base, [x0, low, z0], [x1, low, z1], [x1, ref, z1], [x0, ref, z0], [u0 / 4, 0], [u1 / 4, 0], [u1 / 4, (ref - low) / 4], [u0 / 4, (ref - low) / 4]);
        q4(gf, [x0, ref, z0], [x1, ref, z1], [x1, gfTop, z1], [x0, gfTop, z0], [u0 / 6, 0], [u1 / 6, 0], [u1 / 6, (gfTop - ref) / gfH], [u0 / 6, (gfTop - ref) / gfH]);
        if (top > gfTop) q4(wall, [x0, gfTop, z0], [x1, gfTop, z1], [x1, top, z1], [x0, top, z0], [u0 / 3, 0], [u1 / 3, 0], [u1 / 3, (top - gfTop) / 3], [u0 / 3, (top - gfTop) / 3]);
        u = u1;
      }
      // tetto: a padiglione se la pianta è quasi un rettangolo, altrimenti terrazzo piano
      let best = null;
      for (let i = 0; i < P.length; i++) {
        const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % P.length];
        const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1) continue;
        const ax = (x1 - x0) / L; const az = (z1 - z0) / L;
        let mnA = 1e9; let mxA = -1e9; let mnB = 1e9; let mxB = -1e9;
        for (const [x, z] of P) { const a = x * ax + z * az; const b = -x * az + z * ax; mnA = Math.min(mnA, a); mxA = Math.max(mxA, a); mnB = Math.min(mnB, b); mxB = Math.max(mxB, b); }
        const area = (mxA - mnA) * (mxB - mnB);
        if (!best || area < best.area) best = { area, ax, az, mnA, mxA, mnB, mxB };
      }
      let polyArea = 0;
      for (let i = 0; i < P.length; i++) { const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % P.length]; polyArea += x0 * z1 - x1 * z0; }
      polyArea = Math.abs(polyArea) / 2;
      const rk = roofKind(bd.r);
      if (best && polyArea / best.area > 0.84 && bd.h >= 5) {
        const o = 0.35; const { ax, az } = best;
        const mnA = best.mnA - o; const mxA = best.mxA + o; const mnB = best.mnB - o; const mxB = best.mxB + o;
        const P2 = (a, b, y) => [a * ax - b * az, y, a * az + b * ax];
        const la = mxA - mnA; const lb = mxB - mnB; const rise = Math.min(la, lb) / 2 * 0.42;
        const yb = top; const yt = top + rise; const rb = bucket(`roof${rk}`, () => roofMats[rk]);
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
        const fb = bucket('roofflat', () => roofMats.flat);
        const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
        for (const [a, b, c] of tris) push(fb, [[P[a][0], top, P[a][1]], [P[b][0], top, P[b][1]], [P[c][0], top, P[c][1]]], [[P[a][0] / 3, P[a][1] / 3], [P[b][0] / 3, P[b][1] / 3], [P[c][0] / 3, P[c][1] / 3]]);
        for (let i = 0; i < P.length; i++) {
          const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % P.length];
          q4(wall, [x0, top, z0], [x1, top, z1], [x1, top + 0.9, z1], [x0, top + 0.9, z0], [0, 0.95], [0, 0.95], [0, 0.99], [0, 0.99]);
        }
      }
    });
    for (const g of groups.values()) add(geom(g.pos, g.uv), g.mat, true);
  }

  // ---------- alberi ----------
  {
    const trees = S.trees.filter(([x, z]) => near(x, z));
    const n = trees.length;
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.22, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#5b4330' }), n);
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), n);
    const q = new THREE.Quaternion(); const e = new THREE.Euler(); const col = new THREE.Color();
    const greens = ['#4d7a35', '#5b8a3c', '#3f6a30', '#6b8f45', '#46703a'].map((c) => new THREE.Color(c));
    trees.forEach(([x, z, H], k) => {
      // H: altezza misurata dal LiDAR (cima della chioma), se c'è; altrimenti a caso
      let h = 3 + ((k * 37) % 40) / 10; let r = 1.6 + ((k * 53) % 20) / 10; let rv = r * 1.15; let cy = h + r * 0.55;
      // chioma lunga circa due terzi dell'albero, larga un quarto dell'altezza; la cima è a H
      if (H) { rv = H * 0.32; r = Math.max(1.4, Math.min(5, H * 0.26)); h = Math.max(1, H - 1.5 * rv); cy = h + 0.5 * rv; }
      const y = terrain(x, z);
      m4.compose(new THREE.Vector3(x, y, z), q.identity(), new THREE.Vector3(1, h, 1)); trunks.setMatrixAt(k, m4);
      e.set(0, k, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, y + cy, z), q, new THREE.Vector3(r, rv, r)); crowns.setMatrixAt(k, m4);
      crowns.setColorAt(k, col.copy(greens[k % greens.length]));
    });
    trunks.castShadow = crowns.castShadow = true; crowns.receiveShadow = true;
    scene.add(trunks, crowns);
  }

  // ---------- lampioni lungo il percorso ----------
  {
    const pts = [];
    for (let s = 10; s < route.total; s += 32) {
      const p = route.at(s); const d = route.dir(s, 1); const side = Math.floor(s / 32) % 2 ? 1 : -1;
      const nx = -d.z * side; const nz = d.x * side; const o = p.w / 2 + 0.6;
      pts.push({ x: p.x + nx * o, z: p.z + nz * o, y: p.y, rot: Math.atan2(nx, nz) });
    }
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 7, 6).translate(0, 3.5, 0), lambert({ color: '#4a4d50' }), pts.length);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 1.6).translate(0, 6.9, -0.8), lambert({ color: '#4a4d50' }), pts.length);
    pts.forEach((p, k) => { m4.makeRotationY(p.rot).setPosition(p.x, p.y, p.z); pole.setMatrixAt(k, m4); arm.setMatrixAt(k, m4); });
    pole.castShadow = arm.castShadow = true; scene.add(pole, arm);
  }

  // ---------- partenza e arrivo: due portali a scacchi ----------
  const checker = canvasTex(64, 16, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f1ea'; g.fillRect(i * 4, j * 4, 4, 4); } }, aniso);
  for (const s of [6, route.total - 2]) {
    const p = route.at(s); const d = route.dir(s, 2); const half = p.w / 2 + 0.6;
    const nx = -d.z; const nz = d.x;
    const g = new THREE.Group();
    for (const sg of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5, 0.25), lambert({ color: '#2b2b2b' }));
      post.position.set(p.x + nx * half * sg, p.y + 2.5, p.z + nz * half * sg); post.castShadow = true; g.add(post);
    }
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 1), lambert({ map: checker }));
    banner.position.set(p.x, p.y + 4.6, p.z); banner.rotation.y = Math.atan2(d.x, d.z);
    banner.castShadow = true; g.add(banner);
    scene.add(g);
  }

  return { scene, sun, SUN, route, terrain, inHole };
}
