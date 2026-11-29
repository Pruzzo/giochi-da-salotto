// La città di "Esci dalla città": strade, insegne, posti di blocco e volanti.
// Niente DOM: lo stesso file serve al server, ai test, alla mappa sulla TV e alla guida sul telefono.
// Con lo stesso seme esce sempre la stessa città, così tutti guidano nella stessa.
//
// Coordinate: una casella vale 1. Le strade sono larghe 2 caselle, gli isolati 3: un incrocio ogni 5.
// L'asse y scende, come sullo schermo: il nord è in alto. Direzioni 0 est, 1 sud, 2 ovest, 3 nord.

export const ROAD = 2;
export const PERIOD = 5;
export const MARGIN = 3; // gli isolati del bordo, tra l'ultima strada e la fine della città
export const BUILDING = 1;
export const BLOCK = 2; // posto di blocco
export const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const ANGLE = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

/** Quante strade per lato. */
export const SIZES = { piccola: 5, media: 6, grande: 7 };

export const LEVELS = {
  facile: { mapSec: 20, police: 2, blocks: 0, policeSpeed: 2.2, peeks: 1 },
  normale: { mapSec: 12, police: 4, blocks: 2, policeSpeed: 2.6, peeks: 0 },
  difficile: { mapSec: 7, police: 6, blocks: 3, policeSpeed: 3, peeks: 0 },
};

/** Le insegne al neon: il nome e il colore, uguali sulla mappa e in strada. */
export const SIGNS = [
  { text: 'MOTEL', color: '#ff3fa4' },
  { text: 'BAR', color: '#29e6ff' },
  { text: 'PIZZA', color: '#ff8a1f' },
  { text: 'DISCO', color: '#b45cff' },
  { text: 'HOTEL', color: '#ffe24a' },
  { text: 'CINEMA', color: '#ff3b3b' },
  { text: 'CASINÒ', color: '#3dff7a' },
  { text: 'SUSHI', color: '#ff6fd8' },
  { text: 'GELATI', color: '#7cf3ff' },
  { text: 'JAZZ', color: '#4d7cff' },
];

/** Generatore pseudo-casuale con seme. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shuffle = (r, list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** La prima casella della strada dell'incrocio i (vale per x e per y). */
export const lineAt = (i) => MARGIN + i * PERIOD;
/** Il centro di un incrocio, in caselle. */
export const nodeCenter = (i, j) => [lineAt(i) + 1, lineAt(j) + 1];

/** La chiave di una strada tra due incroci accanto, uguale nei due versi. */
export function edgeKey(i, j, d) {
  if (d === 2) return edgeKey(i - 1, j, 0);
  if (d === 3) return edgeKey(i, j - 1, 1);
  return `${i},${j},${d}`;
}

export class City {
  constructor(seed, { size = 'media', level = 'normale' } = {}) {
    const r = rng(seed);
    const n = SIZES[size] ?? SIZES.media;
    const rules = LEVELS[level] ?? LEVELS.normale;
    this.seed = seed;
    this.n = n;
    this.level = level;
    this.size = size;
    this.w = 2 * MARGIN + (n - 1) * PERIOD + ROAD;
    this.h = this.w;
    this.open = new Set(); // strade che ci sono
    this.blocked = new Set(); // strade con il posto di blocco
    this.carve(r);
    this.start = this.pickStart(r);
    this.exit = this.pickExit(r);
    this.placeBlocks(r, rules.blocks);
    this.signs = this.placeSigns(r);
    this.palms = this.placePalms(r);
    this.police = this.placePolice(r, rules.police, rules.policeSpeed);
    this.tiles = this.paint();
  }

  inside(i, j) { return i >= 0 && j >= 0 && i < this.n && j < this.n; }

  /** Gli incroci raggiungibili da (i, j), con o senza posti di blocco. */
  neighbors(i, j, { blocks = true } = {}) {
    const out = [];
    for (let d = 0; d < 4; d += 1) {
      const [di, dj] = STEP[d];
      const k = edgeKey(i, j, d);
      if (this.inside(i + di, j + dj) && this.open.has(k) && !(blocks && this.blocked.has(k))) out.push([i + di, j + dj, d]);
    }
    return out;
  }

  /** Distanza in incroci da `from` a tutti gli altri. */
  distances([si, sj], opts) {
    const dist = new Map([[`${si},${sj}`, 0]]);
    const queue = [[si, sj]];
    while (queue.length) {
      const [i, j] = queue.shift();
      for (const [a, b] of this.neighbors(i, j, opts)) {
        const k = `${a},${b}`;
        if (!dist.has(k)) { dist.set(k, dist.get(`${i},${j}`) + 1); queue.push([a, b]); }
      }
    }
    return dist;
  }

  /** Un albero che tocca tutti gli incroci, più circa metà delle altre strade: vicoli ciechi e giri lunghi. */
  carve(r) {
    const n = this.n;
    const stack = [[Math.floor(r() * n), Math.floor(r() * n)]];
    const seen = new Set([stack[0].join(',')]);
    while (stack.length) {
      const [i, j] = stack[stack.length - 1];
      const next = shuffle(r, [0, 1, 2, 3]).map((d) => [i + STEP[d][0], j + STEP[d][1], d])
        .filter(([a, b]) => this.inside(a, b) && !seen.has(`${a},${b}`));
      if (!next.length) { stack.pop(); continue; }
      const [a, b, d] = next[0];
      this.open.add(edgeKey(i, j, d));
      seen.add(`${a},${b}`);
      stack.push([a, b]);
    }
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        for (const d of [0, 1]) {
          if (this.inside(i + STEP[d][0], j + STEP[d][1]) && r() < 0.5) this.open.add(edgeKey(i, j, d));
        }
      }
    }
  }

  /** Si parte da un incrocio qualsiasi, rivolti verso una strada aperta. */
  pickStart(r) {
    const i = Math.floor(r() * this.n);
    const j = Math.floor(r() * this.n);
    const ways = this.neighbors(i, j);
    return { i, j, dir: ways[Math.floor(r() * ways.length)][2] };
  }

  /** L'uscita è sul bordo, tra gli incroci più lontani dalla partenza. */
  pickExit(r) {
    const n = this.n;
    const dist = this.distances([this.start.i, this.start.j]);
    const border = [];
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        const sides = [];
        if (i === n - 1) sides.push(0);
        if (j === n - 1) sides.push(1);
        if (i === 0) sides.push(2);
        if (j === 0) sides.push(3);
        for (const side of sides) border.push({ i, j, side, far: dist.get(`${i},${j}`) ?? 0 });
      }
    }
    const best = Math.max(...border.map((b) => b.far));
    const far = border.filter((b) => b.far === best);
    const { i, j, side } = far[Math.floor(r() * far.length)];
    return { i, j, side };
  }

  /**
   * I posti di blocco chiudono strade che sulla mappa erano aperte. Il primo sta sempre sulla strada
   * più corta per l'uscita, così chi la ricorda deve trovare un giro. Resta sempre una strada libera.
   */
  placeBlocks(r, count) {
    if (!count) return;
    const start = [this.start.i, this.start.j];
    const exitKey = `${this.exit.i},${this.exit.j}`;
    const reachable = () => this.distances(start).has(exitKey);
    const startEdges = new Set([0, 1, 2, 3].map((d) => edgeKey(this.start.i, this.start.j, d)));
    const tryBlock = (k) => {
      if (this.blocked.has(k) || startEdges.has(k)) return false;
      this.blocked.add(k);
      if (reachable()) return true;
      this.blocked.delete(k);
      return false;
    };
    const path = this.shortestPath(start, [this.exit.i, this.exit.j]);
    for (const k of shuffle(r, path.slice(1))) if (tryBlock(k)) break;
    for (const k of shuffle(r, [...this.open])) {
      if (this.blocked.size >= count) break;
      tryBlock(k);
    }
  }

  /** Le strade (chiavi) del percorso più corto. */
  shortestPath([si, sj], [ti, tj]) {
    const prev = new Map([[`${si},${sj}`, null]]);
    const queue = [[si, sj]];
    while (queue.length) {
      const [i, j] = queue.shift();
      if (i === ti && j === tj) break;
      for (const [a, b, d] of this.neighbors(i, j)) {
        const k = `${a},${b}`;
        if (!prev.has(k)) { prev.set(k, [i, j, d]); queue.push([a, b]); }
      }
    }
    const keys = [];
    let at = prev.get(`${ti},${tj}`);
    while (at) {
      keys.unshift(edgeKey(at[0], at[1], at[2]));
      at = prev.get(`${at[0]},${at[1]}`);
    }
    return keys;
  }

  /** Insegne all'angolo di alcuni incroci, mai due uguali. */
  placeSigns(r) {
    const count = Math.min(SIGNS.length, Math.round(this.n * 1.4));
    const nodes = [];
    for (let i = 0; i < this.n; i += 1) for (let j = 0; j < this.n; j += 1) nodes.push([i, j]);
    const kinds = shuffle(r, SIGNS.map((_, k) => k));
    const near = new Set(); // incroci che hanno già un'insegna
    const blocks = new Set(); // isolati che hanno già un'insegna
    const out = [];
    for (const [i, j] of shuffle(r, nodes)) {
      if (out.length >= count) break;
      // mai due insegne su incroci vicini
      if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => near.has(`${i + a},${j + b}`))) continue;
      const ci = r() < 0.5 ? 1 : -1;
      const cj = r() < 0.5 ? 1 : -1;
      const block = `${i + (ci > 0 ? 0 : -1)},${j + (cj > 0 ? 0 : -1)}`;
      if (blocks.has(block)) continue;
      near.add(`${i},${j}`);
      blocks.add(block);
      const tx = lineAt(i) + (ci > 0 ? ROAD : -1);
      const ty = lineAt(j) + (cj > 0 ? ROAD : -1);
      out.push({ i, j, ci, cj, tx, ty, kind: kinds[out.length] });
    }
    return out;
  }

  /** Palme sul bordo delle strade: si vedono, non si urtano. */
  placePalms(r) {
    const out = [];
    for (const k of this.open) {
      if (r() < 0.45 || this.blocked.has(k)) continue;
      const [i, j, d] = k.split(',').map(Number);
      const along = lineAt(d === 0 ? i : j) + ROAD + 0.5 + Math.floor(r() * 3);
      const side = r() < 0.5 ? 0.15 : ROAD - 0.15;
      const across = lineAt(d === 0 ? j : i) + side;
      out.push(d === 0 ? [along, across] : [across, along]);
    }
    return out;
  }

  /**
   * Le volanti girano a caso per la città, sempre uguali per tutti: la posizione dipende solo dal tempo.
   * Partono lontano dalla partenza e non passano dai posti di blocco.
   */
  placePolice(r, count, speed) {
    const dist = this.distances([this.start.i, this.start.j]);
    const far = [...dist.entries()].filter(([, d]) => d >= 2).map(([k]) => k.split(',').map(Number));
    const out = [];
    for (let c = 0; c < count && far.length; c += 1) {
      let [i, j] = far[Math.floor(r() * far.length)];
      const route = [[i, j]];
      let came = -1;
      for (let s = 0; s < 160; s += 1) {
        const ways = this.neighbors(i, j);
        const forward = ways.filter(([, , d]) => d !== (came + 2) % 4);
        const pick = (forward.length ? forward : ways)[Math.floor(r() * (forward.length || ways.length))];
        if (!pick) break;
        [i, j, came] = pick;
        route.push([i, j]);
      }
      out.push({ route, speed, offset: r() * PERIOD });
    }
    return out;
  }

  /** La griglia delle caselle: 0 strada, 1 palazzo, 2 posto di blocco. */
  paint() {
    const { w, h, n } = this;
    const tiles = new Uint8Array(w * h).fill(BUILDING);
    const road = (x0, y0, x1, y1, v = 0) => {
      for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) if (x >= 0 && y >= 0 && x < w && y < h) tiles[y * w + x] = v;
    };
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) road(lineAt(i), lineAt(j), lineAt(i) + 1, lineAt(j) + 1);
    for (const k of this.open) {
      const [i, j, d] = k.split(',').map(Number);
      if (d === 0) road(lineAt(i) + ROAD, lineAt(j), lineAt(i + 1) - 1, lineAt(j) + 1);
      else road(lineAt(i), lineAt(j) + ROAD, lineAt(i) + 1, lineAt(j + 1) - 1);
      if (this.blocked.has(k)) {
        if (d === 0) road(lineAt(i) + ROAD + 1, lineAt(j), lineAt(i) + ROAD + 1, lineAt(j) + 1, BLOCK);
        else road(lineAt(i), lineAt(j) + ROAD + 1, lineAt(i) + 1, lineAt(j) + ROAD + 1, BLOCK);
      }
    }
    const { i, j, side } = this.exit;
    const [x, y] = [lineAt(i), lineAt(j)];
    if (side === 0) road(x + ROAD, y, w - 1, y + 1);
    if (side === 2) road(0, y, x - 1, y + 1);
    if (side === 1) road(x, y + ROAD, x + 1, h - 1);
    if (side === 3) road(x, 0, x + 1, y - 1);
    return tiles;
  }

  /** Cosa c'è in una casella; fuori dalla città è strada aperta. */
  tile(x, y) {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return 0;
    return this.tiles[ty * this.w + tx];
  }

  /** Fuori dai confini: si è usciti, e da lì si passa solo dall'uscita. */
  outside(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h; }

  /** Dove si parte: il centro dell'incrocio, guardando la strada aperta. */
  startPose() {
    const [x, y] = nodeCenter(this.start.i, this.start.j);
    return { x, y, a: ANGLE[this.start.dir] };
  }

  /** Il punto dell'uscita sul bordo della città, per il cartello. */
  exitPoint() {
    const { i, j, side } = this.exit;
    const [cx, cy] = nodeCenter(i, j);
    if (side === 0) return [this.w - 0.6, cy];
    if (side === 2) return [0.6, cy];
    if (side === 1) return [cx, this.h - 0.6];
    return [cx, 0.6];
  }

  /** Dove sono le volanti al secondo t: al centro della corsia di destra, nel verso di marcia. */
  policeAt(t) {
    return this.police.map((p) => {
      const along = Math.max(0, t) * p.speed + p.offset;
      const legs = p.route.length - 1;
      if (legs < 1) { const [x, y] = nodeCenter(...p.route[0]); return { x, y, a: 0 }; }
      // in fondo al giro torna indietro per la stessa strada
      const lap = along / PERIOD;
      const cycle = Math.floor(lap / legs);
      const f = lap - Math.floor(lap);
      const k = Math.floor(lap) % legs;
      const [a, b] = cycle % 2 ? [p.route[legs - k], p.route[legs - k - 1]] : [p.route[k], p.route[k + 1]];
      const [x0, y0] = nodeCenter(...a);
      const [x1, y1] = nodeCenter(...b);
      const dx = Math.sign(x1 - x0);
      const dy = Math.sign(y1 - y0);
      const lane = 0.5;
      return { x: x0 + (x1 - x0) * f - dy * lane, y: y0 + (y1 - y0) * f + dx * lane, a: Math.atan2(dy, dx) };
    });
  }
}

export const makeCity = (seed, opts) => new City(seed, opts);
