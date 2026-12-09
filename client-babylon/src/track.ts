// Il file strada scritto da tools/tracciati/genera.py e il percorso di gara.
// Coordinate in metri: x verso est, z verso sud, y in alto sopra `base` (vedi docs/stato-attuale.md).

export interface Road { k: 'route' | 'car' | 'foot' | 'steps'; w: number; p: [number, number, number][]; sw: [number, number][] | null; tn: number; br: number }
export interface Building { p: [number, number][]; h: number; c: string; r: string; st: number }
export interface TrackData {
  nome: string; citta: string; crediti: string;
  W: number; H: number; base: number; step: number; nx: number; ny: number;
  route: [number, number, number, number][];
  roads: Road[]; buildings: Building[];
  /** Muri a mezza costa: x, z, piede, cima. 'su' regge il monte, 'giu' regge la strada (col parapetto). */
  walls?: { t: 'su' | 'giu'; p: [number, number, number, number][] }[];
  /** x, z e, dove c'è il LiDAR, l'altezza vera dell'albero (cima della chioma). */
  trees: ([number, number] | [number, number, number])[]; water: { w: number; p: [number, number][] }[];
  lunghezza: number; dislivello: number;
  /** Rally a due: le strade sbagliate (rami ciechi), ognuna attaccata al bivio al metro `s` della strada giusta. */
  rami?: { j: number; s: number; p: [number, number, number, number][] }[];
  HG: Int16Array; SURF: Uint8Array; HOLE: Uint8Array;
}

/** Tipi di superficie del terreno (campo `surf`). */
export const SURF = { grass: 1, asphalt: 2, walk: 3, water: 5, wood: 6, paved: 7, dirt: 8, steps: 9, urban: 10 } as const;

async function unpack<T>(b64: string, Type: new (b: ArrayBuffer) => T): Promise<T> {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Type(await new Response(stream).arrayBuffer());
}

export async function loadTrack(url: string): Promise<TrackData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Strada non trovata (${res.status})`);
  const S = await res.json();
  S.HG = await unpack(S.hgt, Int16Array);
  S.SURF = await unpack(S.surf, Uint8Array);
  S.HOLE = await unpack(S.hole, Uint8Array);
  return S;
}

export interface RoutePoint { x: number; z: number; y: number; w: number; i: number }
export interface Located { i: number; s: number; d: number; y: number; w: number; qx: number; qz: number; rx: number; rz: number; dd: number }

/** Il percorso: posizione, direzione e larghezza della strada a ogni metro. */
export class Route {
  p: { x: number; z: number; y: number; w: number }[];
  cum: number[];
  total: number;

  constructor(points: [number, number, number, number][]) {
    this.p = points.map(([x, z, y, w]) => ({ x, z, y, w: w ?? 6 }));
    this.cum = [0];
    for (let i = 1; i < this.p.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(this.p[i].x - this.p[i - 1].x, this.p[i].z - this.p[i - 1].z));
    }
    this.total = this.cum[this.cum.length - 1];
  }

  segment(s: number): number {
    let lo = 0;
    let hi = this.cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.cum[mid] <= s) lo = mid; else hi = mid; }
    return lo;
  }

  at(s: number): RoutePoint {
    s = Math.max(0, Math.min(this.total, s));
    const i = Math.min(this.segment(s), this.p.length - 2);
    const a = this.p[i];
    const b = this.p[i + 1];
    const t = (s - this.cum[i]) / (this.cum[i + 1] - this.cum[i] || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, w: Math.min(a.w, b.w), i };
  }

  /** Direzione di marcia (vettore unitario sul piano) attorno a s. */
  dir(s: number, span = 3): { x: number; z: number } {
    const a = this.at(s - span);
    const b = this.at(s + span);
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (b.x - a.x) / L, z: (b.z - a.z) / L };
  }

  /**
   * Il punto del percorso più vicino a (x, z), cercato attorno al tratto `hint` per non saltare
   * da un tornante all'altro. `d` è lo scostamento laterale, positivo a destra.
   * Con `prevS` i punti lontani lungo il percorso costano di più.
   */
  locate(x: number, z: number, hint = 0, reach = 40, prevS: number | null = null): Located {
    let best: (Located & { cost: number }) | null = null;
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
        const side = Math.sign((x - qx) * (-dz / L) + (z - qz) * (dx / L)) || 1;
        best = { cost, dd, i, s: this.cum[i] + t * L, d: side * Math.sqrt(dd), y: a.y + (b.y - a.y) * t, w: Math.min(a.w, b.w), qx, qz, rx: -dz / L, rz: dx / L };
      }
    }
    return best!;
  }
}

/** Quota del terreno, interpolata sulla griglia da 2 m. */
export function terrainOf(S: TrackData) {
  const { HG, nx: NX, ny: NY, step: ST } = S;
  return (x: number, z: number): number => {
    const fx = Math.max(0, Math.min(NX - 1.001, (x - 0.5) / ST));
    const fz = Math.max(0, Math.min(NY - 1.001, (z - 0.5) / ST));
    const i = Math.floor(fx); const j = Math.floor(fz); const u = fx - i; const v = fz - j;
    const h = (a: number, b: number) => HG[b * NX + a] / 10;
    return h(i, j) * (1 - u) * (1 - v) + h(i + 1, j) * u * (1 - v) + h(i, j + 1) * (1 - u) * v + h(i + 1, j + 1) * u * v;
  };
}

/** Tipo di superficie nel punto. */
export function surfaceOf(S: TrackData) {
  return (x: number, z: number): number => {
    const i = Math.round((x - 0.5) / S.step); const j = Math.round((z - 0.5) / S.step);
    return i >= 0 && j >= 0 && i < S.nx && j < S.ny ? S.SURF[j * S.nx + i] : 0;
  };
}

/** Sopra una galleria il terreno è bucato. */
export function holeOf(S: TrackData) {
  return (x: number, z: number): boolean => {
    const i = Math.round((x - 0.5) / S.step); const j = Math.round((z - 0.5) / S.step);
    return i >= 0 && j >= 0 && i < S.nx && j < S.ny && S.HOLE[j * S.nx + i] > 0;
  };
}

/** Una griglia da `cell` m che dice se un punto è entro `reach` m dal percorso (o da uno dei percorsi). */
export function nearOf(S: TrackData, routes: Route | Route[], reach: number, cell = 10) {
  const CW = Math.ceil(S.W / cell) + 1; const CH = Math.ceil(S.H / cell) + 1;
  const grid = new Uint8Array(CW * CH);
  const R = Math.ceil(reach / cell);
  for (const route of Array.isArray(routes) ? routes : [routes]) for (let s = 0; s <= route.total; s += cell) {
    const p = route.at(s);
    const ci = Math.floor(p.x / cell); const cj = Math.floor(p.z / cell);
    for (let dj = -R; dj <= R; dj++) {
      for (let di = -R; di <= R; di++) {
        if (di * di + dj * dj > R * R) continue;
        const i = ci + di; const j = cj + dj;
        if (i >= 0 && j >= 0 && i < CW && j < CH) grid[j * CW + i] = 1;
      }
    }
  }
  return (x: number, z: number): boolean => {
    const i = Math.floor(x / cell); const j = Math.floor(z / cell);
    return i >= 0 && j >= 0 && i < CW && j < CH && grid[j * CW + i] === 1;
  };
}

/**
 * Le quote del file strada vengono da un modello del terreno a 25 m: lungo il percorso salgono e
 * scendono del 20–30 % ogni poche decine di metri, cosa che una strada vera non fa. Con una fisica vera
 * diventano trampolini. Qui il profilo del percorso si leviga (gaussiana lungo la strada) e la differenza
 * si porta al terreno, alle altre strade e quindi alle basi dei palazzi nei dintorni, sfumando a zero
 * entro `reach` metri: tutto resta raccordato. Il file sul disco non cambia.
 */
export function smoothTrack(S: TrackData, sigma = 25, reach = 28) {
  const route = new Route(S.route);
  const n = S.route.length;
  // profilo levigato, ricampionato ogni 2 m
  const STEP = 2; const m = Math.ceil(route.total / STEP) + 1;
  const ys = Array.from({ length: m }, (_, k) => route.at(k * STEP).y);
  const half = Math.ceil(3 * sigma / STEP);
  const wts = Array.from({ length: 2 * half + 1 }, (_, k) => Math.exp(-(((k - half) * STEP) ** 2) / (2 * sigma * sigma)));
  const smooth = ys.map((_, k) => {
    let a = 0; let w = 0;
    for (let j = -half; j <= half; j++) {
      // agli estremi il profilo si prolunga con la sua pendenza media, così partenza e arrivo non si abbassano
      const kk = k + j;
      const y = kk < 0 ? ys[0] - (ys[Math.min(m - 1, -kk)] - ys[0]) : kk >= m ? ys[m - 1] + (ys[m - 1] - ys[Math.max(0, 2 * (m - 1) - kk)]) : ys[kk];
      a += y * wts[j + half]; w += wts[j + half];
    }
    return a / w;
  });
  const smoothAt = (s: number) => {
    const f = Math.max(0, Math.min(m - 1.001, s / STEP)); const k = Math.floor(f); const t = f - k;
    return smooth[k] * (1 - t) + smooth[k + 1] * t;
  };
  const deltaAt = (s: number) => smoothAt(s) - route.at(s).y;

  // il punto del percorso più vicino, con una griglia di tratti da 20 m
  const C = 20; const GW = Math.ceil(S.W / C) + 2; const GH = Math.ceil(S.H / C) + 2;
  const cells: number[][] = Array.from({ length: GW * GH }, () => []);
  const R = Math.ceil(reach / C) + 1;
  for (let i = 0; i < n - 1; i++) {
    const a = route.p[i]; const b = route.p[i + 1];
    const x0 = Math.min(a.x, b.x); const x1 = Math.max(a.x, b.x); const z0 = Math.min(a.z, b.z); const z1 = Math.max(a.z, b.z);
    for (let cj = Math.floor(z0 / C) - R; cj <= Math.floor(z1 / C) + R; cj++) for (let ci = Math.floor(x0 / C) - R; ci <= Math.floor(x1 / C) + R; ci++) {
      if (ci >= 0 && cj >= 0 && ci < GW && cj < GH) cells[cj * GW + ci].push(i);
    }
  }
  /** Quanto alzare (o abbassare) il punto: tutto vicino al percorso, niente oltre `reach`. */
  const lift = (x: number, z: number): number => {
    const ci = Math.floor(x / C); const cj = Math.floor(z / C);
    if (ci < 0 || cj < 0 || ci >= GW || cj >= GH) return 0;
    let best = Infinity; let bs = 0; let bw = 6;
    for (const i of cells[cj * GW + ci]) {
      const a = route.p[i]; const b = route.p[i + 1];
      const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
      const d2 = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
      if (d2 < best) { best = d2; bs = route.cum[i] + t * Math.sqrt(L2); bw = Math.min(a.w, b.w); }
    }
    if (best === Infinity) return 0;
    const d = Math.sqrt(best); const inner = bw / 2 + 4;
    const f = d <= inner ? 1 : Math.max(0, 1 - (d - inner) / (reach - inner));
    const k = f * f * (3 - 2 * f); // raccordo morbido
    return k ? deltaAt(bs) * k : 0;
  };

  // terreno
  for (let j = 0; j < S.ny; j++) for (let i = 0; i < S.nx; i++) {
    const dy = lift(i * S.step + 0.5, j * S.step + 0.5);
    if (dy) S.HG[j * S.nx + i] = Math.round(S.HG[j * S.nx + i] + dy * 10);
  }
  // strade
  for (const r of S.roads) {
    const onRoute = r.k === 'route';
    for (const p of r.p) {
      if (onRoute) { const loc = route.locate(p[0], p[1], 0, n); p[2] += deltaAt(loc.s); } else p[2] += lift(p[0], p[1]);
    }
  }
  // muri: si spostano con la strada che li ha
  for (const w of S.walls ?? []) for (const p of w.p) { const dy = lift(p[0], p[1]); p[2] += dy; p[3] += dy; }
  // percorso
  for (let i = 0; i < n; i++) S.route[i][2] = smoothAt(route.cum[i]);
  let maxSlope = 0;
  for (let k = 5; k < m - 5; k += 5) maxSlope = Math.max(maxSlope, Math.abs(smooth[k + 5] - smooth[k - 5]) / (10 * STEP));
  return { maxSlope, maxRaw: Math.max(...ys.slice(10).map((y, k) => Math.abs(y - ys[k + 5]) / (5 * STEP))) };
}
