// I percorsi di "Rally a due": colline inventate, boschi, paesini e tanti bivi.
// Ogni bivio ha due o tre uscite: una è la strada giusta, le altre sono rami ciechi che finiscono
// davanti a una cascina. Il navigatore ha solo le indicazioni (a sinistra, dritto, a destra);
// il pilota nella nebbia vede il bivio quando ci arriva.
//
// Scrive games/rally/public/percorsi/<id>.json nello stesso formato dei tracciati di Cronoscalata
// (lo legge il motore di prova), più `rami` (le strade sbagliate) e `bivi` (le indicazioni),
// e games/rally/public/percorsi/indice.json con nome, lunghezza e indicazioni di ogni percorso.
//
//   node tools/percorsi-nebbia/genera.mjs            tutti i percorsi
//   node tools/percorsi-nebbia/genera.mjs --svg      in più una pianta in SVG per controllarli (accanto ai JSON)
//
// Tutto dipende dal seme: rifacendolo escono gli stessi percorsi.
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '..', '..', 'games', 'rally', 'public', 'percorsi');

export const PERCORSI = [
  { id: 'val-dei-castagni', nome: 'Val dei Castagni', paesi: ['Castagneto', 'Ca’ dei Merli', 'Pian del Lupo', 'Roccavecchia'], seed: 7, bivi: 16 },
  { id: 'colle-brinato', nome: 'Colle Brinato', paesi: ['Brinate', 'Case Sparse', 'Montefosco', 'Borgo Sera'], seed: 23, bivi: 18 },
  { id: 'poggio-nebbioso', nome: 'Poggio Nebbioso', paesi: ['Nebbiano', 'Ca’ Bianca', 'Serralunga', 'Pradello'], seed: 41, bivi: 20 },
  { id: 'bosco-delle-civette', nome: 'Bosco delle Civette', paesi: ['Civettara', 'Molino Vecchio', 'Costa Scura', 'Ronchi'], seed: 58, bivi: 22 },
];

const STEP = 3; // metri tra un punto e l'altro delle strade
const W_ROAD = 5.5; // larghezza della carreggiata, uguale per strada giusta e rami: non si distinguono
const CLEAR = 34; // distanza minima tra due strade che non si toccano
const R_TURN = 10; // raggio della svolta al bivio
const GRID = 2; // passo della griglia del terreno
const MARGIN = 130; // terreno attorno alle strade (oltre c'è solo nebbia)
const TAU = Math.PI * 2;

// ---------- numeri a caso, ripetibili ----------
function rand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Rumore liscio da 0 a 1, con lunghezza d'onda 1. */
function noise(seed) {
  const hash = (i, j) => {
    let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (x, z) => {
    const i = Math.floor(x); const j = Math.floor(z); const u = x - i; const v = z - j;
    const su = u * u * (3 - 2 * u); const sv = v * v * (3 - 2 * v);
    const a = hash(i, j); const b = hash(i + 1, j); const c = hash(i, j + 1); const d = hash(i + 1, j + 1);
    return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
  };
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** I punti di una strada vicini a un punto: griglia da 10 m. */
class Occupancy {
  constructor() { this.cells = new Map(); }
  key(x, z) { return `${Math.floor(x / 10)},${Math.floor(z / 10)}`; }
  add(pts, tag) { for (const p of pts) { const k = this.key(p[0], p[1]); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push({ x: p[0], z: p[1], tag }); } }
  /** Il punto più vicino entro r, escluso quello che `skip` scarta. */
  near(x, z, r, skip) {
    const R = Math.ceil(r / 10); const ci = Math.floor(x / 10); const cj = Math.floor(z / 10);
    let best = null; let bd = r * r;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      for (const e of this.cells.get(`${ci + di},${cj + dj}`) ?? []) {
        const d = (e.x - x) ** 2 + (e.z - z) ** 2;
        if (d < bd && !skip?.(e)) { bd = d; best = e; }
      }
    }
    return best;
  }
}

/** Una strada che gira piano, da (x, z) con direzione th, lunga L. kMax: curvatura massima (1/raggio). */
function wander(rng, x, z, th, L, kMax, straight = 0) {
  const pts = []; let k = 0; let kT = 0; let next = straight;
  for (let s = STEP; s <= L + 1e-6; s += STEP) {
    if (s >= next) { kT = (rng() * 2 - 1) * kMax * (rng() < 0.3 ? 1 : 0.55); next = s + 24 + rng() * 46; }
    if (s > straight) k += (kT - k) * 0.18;
    th += k * STEP; x += Math.cos(th) * STEP; z += Math.sin(th) * STEP;
    pts.push([x, z]);
  }
  return { pts, th };
}

/** Arco di svolta da P1 (direzione th) di un angolo delta (positivo: a destra). */
function arc(P1, th, delta, R) {
  const n = Math.max(2, Math.ceil(Math.abs(delta) * R / STEP));
  const pts = []; let [x, z] = P1; let a = th; const da = delta / n; const ds = Math.abs(delta) * R / n;
  for (let i = 0; i < n; i++) {
    a += da / 2; x += Math.cos(a) * ds; z += Math.sin(a) * ds; a += da / 2;
    pts.push([x, z]);
  }
  return pts;
}

/** Il lato di una svolta: relativo alla marcia, in gradi (negativo a sinistra). */
const side = (deg) => (deg < -25 ? 'sinistra' : deg > 25 ? 'destra' : 'dritto');

/**
 * La pianta del percorso: strada giusta, bivi e rami. Si costruisce un bivio alla volta;
 * se un pezzo non sta (troppo vicino a un'altra strada) si riprova, e se proprio non va si torna indietro di un bivio.
 */
function plan(cfg) {
  const rng = rand(cfg.seed);
  const start = { x: 0, z: 0, th: rng() * TAU };
  const steps = []; // { leg: punti fino al bivio, junction: {...}, spurs: [...] }
  let fails = 0;

  const occupancy = () => {
    const occ = new Occupancy();
    let tagN = 0;
    for (const st of steps) { occ.add(st.leg, { kind: 'route', id: tagN++ }); for (const sp of st.spurs) occ.add(sp.pts, { kind: 'spur', id: tagN++ }); }
    return occ;
  };
  /** I punti stanno lontani dalle altre strade? Vicino al loro punto d'attacco (from) si chiude un occhio. */
  const fits = (occ, pts, from, relax = 40) => {
    let along = 0;
    for (let i = 0; i < pts.length; i++) {
      along += i ? dist(pts[i], pts[i - 1]) : dist(pts[i], from);
      if (along < relax) continue;
      const hit = occ.near(pts[i][0], pts[i][1], CLEAR, (e) => along < relax + 30 && Math.hypot(e.x - from[0], e.z - from[1]) < relax + 10);
      if (hit) return false;
      if (along > relax + 30 && dist(pts[i], from) < CLEAR) return false;
    }
    // e non si chiude su se stessa
    for (let i = 0; i < pts.length; i += 2) for (let j = i + 24; j < pts.length; j += 2) if (dist(pts[i], pts[j]) < CLEAR) return false;
    return true;
  };

  // il primo tratto, fino al primo bivio
  const first = wander(rng, start.x, start.z, start.th, 140 + rng() * 40, 1 / 60, 30);
  steps.push({ leg: [[start.x, start.z], ...first.pts], th: first.th, junction: null, spurs: [] });

  while (steps.length <= cfg.bivi + 1) {
    const last = steps.at(-1);
    const finishing = steps.length === cfg.bivi + 1;
    const J = last.leg.at(-1); const th = last.th;
    const occ = occupancy();
    let ok = null;
    for (let attempt = 0; attempt < 40 && !ok; attempt++) {
      if (finishing) {
        // l'ultimo tratto, fino all'arrivo
        const w = wander(rng, J[0], J[1], th, 220 + rng() * 80, 1 / 55);
        if (fits(occ, w.pts, J, 20)) ok = { leg: w.pts, th: w.th, junction: null, spurs: [] };
        continue;
      }
      const a = (68 + rng() * 25) * Math.PI / 180;
      const r = rng();
      const exits = r < 0.32 ? [-a, 0, a] : r < 0.55 ? [-a, a] : r < 0.78 ? [-a, 0] : [0, a];
      // la giusta: dritto meno spesso, così non si va avanti a occhi chiusi
      const wts = exits.map((e) => (e === 0 ? 0.55 : 1));
      let pick = rng() * wts.reduce((x, y) => x + y); let gi = 0;
      while (pick > wts[gi]) { pick -= wts[gi]; gi++; }
      const turn = exits[gi];
      // la strada giusta: un arco (se gira) e poi il tratto fino al prossimo bivio
      const t = Math.abs(turn) > 0 ? R_TURN * Math.tan(Math.abs(turn) / 2) : 0;
      const P1 = [J[0] - Math.cos(th) * t, J[1] - Math.sin(th) * t];
      const bend = turn ? arc(P1, th, turn, R_TURN) : [];
      const th1 = th + turn;
      const from = bend.length ? bend.at(-1) : J;
      const leg = wander(rng, from[0], from[1], th1, 115 + rng() * 105, 1 / 38, 14);
      const legPts = [...bend, ...leg.pts];
      if (!fits(occ, legPts, J)) continue;
      // i rami, uno per ogni altra uscita: partono dal bivio e finiscono davanti a una cascina
      const occ2 = occupancy(); occ2.add(legPts, { kind: 'route', id: -1 });
      const spurs = []; let spurOk = true;
      for (const [k, e] of exits.entries()) {
        if (k === gi) continue;
        let got = null;
        for (let tries = 0; tries < 10 && !got; tries++) {
          const dth = (rng() * 2 - 1) * 0.12;
          const L = 75 + rng() * 85 - tries * 4;
          const w = wander(rng, J[0], J[1], th + e + dth, L, 1 / 40, 18);
          if (fits(occ2, w.pts, J, 30)) got = { pts: [J, ...w.pts], th: w.th, exit: e };
        }
        if (!got) { spurOk = false; break; }
        occ2.add(got.pts, { kind: 'spur', id: -2 - k });
        spurs.push(got);
      }
      if (!spurOk) continue;
      // il bivio: dove sta, le uscite in gradi (relative alla marcia, negativo a sinistra) e quale è la giusta
      const deg = (x) => Math.round(x * 180 / Math.PI);
      ok = {
        leg: legPts, th: leg.th, spurs,
        junction: { x: J[0], z: J[1], th, uscite: exits.map(deg), giusta: gi, cut: t },
      };
      // il bivio lo tiene il tratto precedente: è lì che finisce
      last.junction = ok.junction; last.spurs = spurs;
      ok = { leg: legPts, th: leg.th, junction: null, spurs: [] };
    }
    if (ok) { steps.push(ok); fails = 0; continue; }
    // non c'è verso: si torna indietro di un bivio
    fails++;
    if (steps.length > 1) {
      steps.pop();
      const prev = steps.at(-1); prev.junction = null; prev.spurs = [];
      if (fails > 6 && steps.length > 1) { steps.pop(); const p2 = steps.at(-1); p2.junction = null; p2.spurs = []; }
    }
    if (fails > 60) throw new Error(`${cfg.id}: non riesco a stendere il percorso`);
  }
  // via il bivio rimasto appeso dopo l'arrivo
  steps.at(-1).junction = null; steps.at(-1).spurs = [];
  return steps;
}

/** Profilo levigato lungo una linea: gaussiana di sigma metri sulle quote del terreno. */
function profile(pts, h, sigma = 22) {
  const ys = pts.map(([x, z]) => h(x, z));
  const half = Math.ceil(3 * sigma / STEP);
  return ys.map((_, i) => {
    let a = 0; let w = 0;
    for (let j = -half; j <= half; j++) {
      const k = Math.max(0, Math.min(ys.length - 1, i + j));
      const g = Math.exp(-((j * STEP) ** 2) / (2 * sigma * sigma));
      a += ys[k] * g; w += g;
    }
    return a / w;
  });
}

function build(cfg) {
  const steps = plan(cfg);
  const rng = rand(cfg.seed * 7 + 1);
  const n1 = noise(cfg.seed); const n2 = noise(cfg.seed + 101); const n3 = noise(cfg.seed + 202);
  const forest = noise(cfg.seed + 303); const fields = noise(cfg.seed + 404);
  const hRaw = (x, z) => 24 * n1(x / 560, z / 560) + 7 * n2(x / 210, z / 210) + 1.6 * n3(x / 70, z / 70);

  // la strada giusta, i bivi e i rami
  const routeXZ = [];
  const junctions = []; const spurs = [];
  for (const st of steps) {
    const leg = [...st.leg];
    // dove la strada giusta gira, l'angolo del bivio lo taglia l'arco del tratto dopo
    if (st.junction?.cut) { const J = [st.junction.x, st.junction.z]; while (leg.length > 1 && dist(leg.at(-1), J) < st.junction.cut - 0.01) leg.pop(); }
    for (const p of leg) if (!routeXZ.length || dist(routeXZ.at(-1), p) > 0.5) routeXZ.push(p);
    if (st.junction) { junctions.push(st.junction); for (const sp of st.spurs) spurs.push({ ...sp, j: junctions.length - 1 }); }
  }
  // tutto in coordinate positive, con il margine
  let x0 = Infinity; let z0 = Infinity; let x1 = -Infinity; let z1 = -Infinity;
  for (const p of [...routeXZ, ...spurs.flatMap((s) => s.pts)]) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
  const ox = MARGIN - x0; const oz = MARGIN - z0;
  const mv = (p) => [p[0] + ox, p[1] + oz];
  const route2 = routeXZ.map(mv);
  for (const j of junctions) { j.x += ox; j.z += oz; }
  for (const s of spurs) s.pts = s.pts.map(mv);
  const W = Math.ceil((x1 - x0 + 2 * MARGIN) / GRID) * GRID; const H = Math.ceil((z1 - z0 + 2 * MARGIN) / GRID) * GRID;
  const h = (x, z) => hRaw(x - ox, z - oz);

  // quote: la strada giusta levigata; i rami partono alla quota del bivio
  const cum = [0];
  for (let i = 1; i < route2.length; i++) cum.push(cum[i - 1] + dist(route2[i - 1], route2[i]));
  const ry = profile(route2, h);
  const route = route2.map(([x, z], i) => [x, z, ry[i], W_ROAD]);
  const locate = (x, z) => {
    let best = 0; let bd = Infinity;
    for (let i = 0; i < route2.length; i++) { const d = (route2[i][0] - x) ** 2 + (route2[i][1] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  };
  const rami = spurs.map((sp) => {
    const yj = ry[locate(sp.pts[0][0], sp.pts[0][1])];
    const ys = profile(sp.pts, h);
    let along = 0;
    const p = sp.pts.map(([x, z], i) => {
      if (i) along += dist(sp.pts[i - 1], sp.pts[i]);
      const k = Math.max(0, 1 - along / 35);
      return [x, z, ys[i] + (yj - ys[0]) * k, W_ROAD];
    });
    return { p, j: sp.j, s: Math.round(cum[locate(sp.pts[0][0], sp.pts[0][1])]), lunghezza: Math.round(along) };
  });
  const bivi = junctions.map((j, k) => {
    const i = locate(j.x, j.z);
    return { s: Math.round(cum[i]), uscite: j.uscite, giusta: j.giusta, verso: side(j.uscite[j.giusta]), x: +j.x.toFixed(1), z: +j.z.toFixed(1), n: k + 1 };
  });

  // ---------- terreno: le colline, raccordate alle strade ----------
  const nx = W / GRID; const ny = H / GRID;
  const roadPts = [...route.map((p) => p), ...rami.flatMap((r) => r.p)];
  const occ = new Occupancy(); // con la quota
  const byKey = new Map();
  for (const p of roadPts) { const k = occ.key(p[0], p[1]); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(p); }
  /** Il punto di strada più vicino entro r. */
  const nearestRoad = (x, z, r) => {
    const R = Math.ceil(r / 10); const ci = Math.floor(x / 10); const cj = Math.floor(z / 10);
    let best = null; let bd = r * r;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) for (const p of byKey.get(`${ci + di},${cj + dj}`) ?? []) {
      const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; best = p; }
    }
    return best ? { p: best, d: Math.sqrt(bd) } : null;
  };
  const BLEND = 18;
  const HG = new Int16Array(nx * ny); const SURF = new Uint8Array(nx * ny); const HOLE = new Uint8Array(nx * ny);
  let ymin = Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = i * GRID + 0.5; const z = j * GRID + 0.5;
    let y = h(x, z);
    const r = nearestRoad(x, z, BLEND);
    if (r) {
      const inner = W_ROAD / 2 + 1.5;
      const f = r.d <= inner ? 1 : 1 - (r.d - inner) / (BLEND - inner);
      const k = f * f * (3 - 2 * f);
      y = y * (1 - k) + (r.p[2] - 0.05) * k;
    }
    HG[j * nx + i] = Math.round(y * 10);
    ymin = Math.min(ymin, y);
    const fo = forest(x / 260, z / 260);
    SURF[j * nx + i] = fo > 0.56 ? 6 : fields(x / 140, z / 140) > 0.68 ? 8 : 1;
  }

  // ---------- case: paesini ai bivi, cascine in fondo ai rami, qualche casa sparsa ----------
  const buildings = [];
  const PALETTE = ['#d9b382', '#e3c9a0', '#c98f6a', '#e8dcc4', '#b9a58a', '#d7a46f', '#cbb79a', '#e0b994'];
  const ROOFS = ['#9c4a30', '#8a4a35', '#5d6066'];
  const boxes = []; // per non sovrapporre le case
  const rect = (cx, cz, ang, a, b) => {
    const c = Math.cos(ang); const s = Math.sin(ang);
    const P = [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]].map(([u, v]) => [+(cx + u * c - v * s).toFixed(2), +(cz + u * s + v * c).toFixed(2)]);
    return [...P, P[0]];
  };
  const house = (cx, cz, ang, a, b, hgt, minRoad = W_ROAD / 2 + 3.5) => {
    const P = rect(cx, cz, ang, a, b);
    for (let u = -a / 2; u <= a / 2; u += 2) for (let v = -b / 2; v <= b / 2; v += 2) {
      const x = cx + u * Math.cos(ang) - v * Math.sin(ang); const z = cz + u * Math.sin(ang) + v * Math.cos(ang);
      if (x < 4 || z < 4 || x > W - 4 || z > H - 4) return false;
      if (nearestRoad(x, z, minRoad)) return false;
    }
    const R = Math.hypot(a, b) / 2;
    if (boxes.some((q) => Math.hypot(q.x - cx, q.z - cz) < q.r + R + 2)) return false;
    boxes.push({ x: cx, z: cz, r: R });
    const n = buildings.length;
    buildings.push({ p: P, h: hgt, c: PALETTE[Math.floor(rng() * PALETTE.length)], r: ROOFS[n % ROOFS.length], st: n % 4 });
    return true;
  };
  // la direzione della strada vicina, per mettere le case in fila
  const roadAngle = (x, z) => {
    const r = nearestRoad(x, z, 60); if (!r) return rng() * TAU;
    const q = nearestRoad(r.p[0] + 3, r.p[1] + 3, 8);
    const all = byKey.get(occ.key(r.p[0], r.p[1])) ?? [];
    const k = all.indexOf(r.p); const o = all[k + 1] ?? all[k - 1] ?? q?.p ?? r.p;
    return Math.atan2(o[1] - r.p[1], o[0] - r.p[0]);
  };
  // i paesini: attorno ad alcuni bivi
  const villages = [];
  for (let k = 1; k < bivi.length; k += Math.max(3, Math.floor(bivi.length / 4))) villages.push(bivi[k]);
  for (const b of villages) {
    let placed = 0;
    for (let t = 0; t < 120 && placed < 9; t++) {
      const ang = rng() * TAU; const d = 10 + rng() * 34;
      const cx = b.x + Math.cos(ang) * d; const cz = b.z + Math.sin(ang) * d;
      if (house(cx, cz, roadAngle(cx, cz), 8 + rng() * 5, 7 + rng() * 3, 6 + Math.round(rng() * 4))) placed++;
    }
  }
  // le cascine in fondo ai rami: di traverso, chiudono la strada
  for (const r of rami) {
    const e = r.p.at(-1); const f = r.p.at(-3);
    const ang = Math.atan2(e[1] - f[1], e[0] - f[0]);
    const cx = e[0] + Math.cos(ang) * 9; const cz = e[1] + Math.sin(ang) * 9;
    // il proprio ramo non conta: la casa ci sta davanti
    const P = rect(cx, cz, ang + Math.PI / 2, 14, 9);
    buildings.push({ p: P, h: 7, c: PALETTE[Math.floor(rng() * PALETTE.length)], r: ROOFS[0], st: buildings.length % 4 });
    boxes.push({ x: cx, z: cz, r: 8.3 });
  }
  // case sparse lungo la strada
  for (let s = 120; s < cum.at(-1) - 80; s += 90 + rng() * 120) {
    const i = cum.findIndex((c) => c >= s); const p = route2[i]; const q = route2[Math.min(route2.length - 1, i + 2)];
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0]); const sg = rng() < 0.5 ? 1 : -1; const off = W_ROAD / 2 + 7 + rng() * 6;
    house(p[0] - Math.sin(ang) * off * sg, p[1] + Math.cos(ang) * off * sg, ang, 9 + rng() * 4, 7 + rng() * 2, 6 + Math.round(rng() * 3));
  }

  // ---------- alberi: boschi fitti, qualche albero nei prati ----------
  const trees = [];
  for (let z = 3; z < H - 3; z += 6.5) for (let x = 3; x < W - 3; x += 6.5) {
    const jx = x + (rng() - 0.5) * 5; const jz = z + (rng() - 0.5) * 5;
    const fo = forest(jx / 260, jz / 260);
    const p = fo > 0.56 ? 0.85 : fo > 0.46 ? 0.3 : 0.025;
    if (rng() > p) continue;
    if (nearestRoad(jx, jz, W_ROAD / 2 + 2.8)) continue;
    if (boxes.some((q) => Math.hypot(q.x - jx, q.z - jz) < q.r + 2)) continue;
    trees.push([+jx.toFixed(1), +jz.toFixed(1)]);
  }

  const roads = [
    { k: 'route', w: W_ROAD, p: route.map(([x, z, y]) => [+x.toFixed(2), +z.toFixed(2), +y.toFixed(2)]), sw: null, tn: 0, br: 0 },
    ...rami.map((r) => ({ k: 'car', w: W_ROAD, p: r.p.map(([x, z, y]) => [+x.toFixed(2), +z.toFixed(2), +y.toFixed(2)]), sw: null, tn: 0, br: 0 })),
  ];
  const pack = (a) => gzipSync(Buffer.from(a.buffer, a.byteOffset, a.byteLength), { level: 9 }).toString('base64');
  const r2 = (p) => p.map((v) => +v.toFixed(2));
  let up = 0; for (let i = 1; i < ry.length; i++) up += Math.max(0, ry[i] - ry[i - 1]);
  const lunghezza = Math.round(cum.at(-1));
  return {
    nome: cfg.nome, citta: 'Colline inventate', crediti: 'Percorso inventato', W, H, base: 0, step: GRID, nx, ny,
    hgt: pack(HG), surf: pack(SURF), hole: pack(HOLE),
    route: route.map(r2), roads, buildings, trees, water: [],
    lunghezza, dislivello: Math.round(up),
    rami: rami.map((r) => ({ j: r.j, s: r.s, p: r.p.map(r2) })),
    bivi: bivi.map(({ s, uscite, giusta, verso, n }) => ({ n, s, uscite, giusta, verso })),
    paesi: cfg.paesi,
    _svg: { route2, rami, bivi, buildings, W, H },
  };
}

function svg(d) {
  const { route2, rami, bivi, buildings, W, H } = d._svg;
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W / 2}" height="${H / 2}" style="background:#cfdcc0">
${buildings.map((b) => `<path d="${path(b.p)}Z" fill="#a0522d"/>`).join('')}
${rami.map((r) => `<path d="${path(r.p)}" stroke="#888" stroke-width="5.5" fill="none"/>`).join('')}
<path d="${path(route2)}" stroke="#c6202c" stroke-width="5.5" fill="none"/>
${bivi.map((b) => `<text x="${b.x + 6}" y="${b.z - 6}" font-size="22" font-family="sans-serif">${b.n} ${b.verso}</text>`).join('')}
<circle cx="${route2[0][0]}" cy="${route2[0][1]}" r="9" fill="green"/><circle cx="${route2.at(-1)[0]}" cy="${route2.at(-1)[1]}" r="9" fill="black"/>
</svg>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(OUT, { recursive: true });
  const indice = [];
  for (const cfg of PERCORSI) {
    const t0 = Date.now();
    const d = build(cfg);
    const { _svg, ...file } = d;
    writeFileSync(join(OUT, `${cfg.id}.json`), JSON.stringify(file));
    if (process.argv.includes('--svg')) writeFileSync(join(OUT, `${cfg.id}.svg`), svg(d));
    indice.push({ id: cfg.id, nome: cfg.nome, citta: file.citta, lunghezza: file.lunghezza, dislivello: file.dislivello, bivi: file.bivi });
    const kb = Math.round(JSON.stringify(file).length / 1024);
    console.log(`${cfg.id}: ${file.lunghezza} m, ${file.bivi.length} bivi, ${file.rami.length} rami, ${file.buildings.length} case, ${file.trees.length} alberi, ${file.W}×${file.H} m, ${kb} KB, ${Date.now() - t0} ms`);
  }
  writeFileSync(join(OUT, 'indice.json'), JSON.stringify(indice, null, 1));
}
