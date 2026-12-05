// Il file strada scritto da tools/tracciati/genera.py e il percorso di gara.
// Coordinate in metri: x verso est, z verso sud, y in alto sopra `base` (vedi docs/stato-attuale.md).

export interface Road { k: 'route' | 'car' | 'foot' | 'steps'; w: number; p: [number, number, number][]; sw: [number, number][] | null; tn: number; br: number }
export interface Building { p: [number, number][]; h: number; c: string; r: string; st: number }
export interface TrackData {
  nome: string; citta: string; crediti: string;
  W: number; H: number; base: number; step: number; nx: number; ny: number;
  route: [number, number, number, number][];
  roads: Road[]; buildings: Building[]; trees: [number, number][]; water: { w: number; p: [number, number][] }[];
  lunghezza: number; dislivello: number;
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

/** Una griglia da `cell` m che dice se un punto è entro `reach` m dal percorso. */
export function nearOf(S: TrackData, route: Route, reach: number, cell = 10) {
  const CW = Math.ceil(S.W / cell) + 1; const CH = Math.ceil(S.H / cell) + 1;
  const grid = new Uint8Array(CW * CH);
  const R = Math.ceil(reach / cell);
  for (let s = 0; s <= route.total; s += cell) {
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
