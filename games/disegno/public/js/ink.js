// Il foglio: tratti, annulla, cancella tutto. Senza DOM: lo usano uguale server, TV, telefono e test,
// così lo stesso elenco di mosse dà lo stesso disegno dappertutto.
//
// Una mossa è un array: ['s', colore, spessore, x, y, ...] comincia un tratto, ['p', x, y, ...] lo continua,
// ['u'] annulla, ['c'] cancella tutto. Le coordinate vanno da 0 a SIDE su un foglio quadrato.
export const SIDE = 1000;
export const COLORS = ['#1b1c20', '#d3252f', '#1f55c4', '#1e8a45', '#f2a900', '#8a5226'];
export const COLOR_NAMES = ['Nero', 'Rosso', 'Blu', 'Verde', 'Giallo', 'Marrone'];
export const SIZES = [9, 26];
export const SIZE_NAMES = ['Tratto sottile', 'Tratto grosso'];
export const MAX_POINTS = 12_000; // sul foglio in un dato momento: annullare fa posto
export const MAX_STROKES = 500;
export const MAX_OPS = 40; // in un solo invio
export const MAX_OP_POINTS = 100; // in una sola mossa

const coord = (v) => Number.isFinite(v) && v >= 0 && v <= SIDE;

/** Una mossa arrivata dalla rete, ripulita; null se non è valida. */
export function cleanOp(op) {
  if (!Array.isArray(op)) return null;
  const [kind] = op;
  if (kind === 'u' || kind === 'c') return op.length === 1 ? [kind] : null;
  const head = kind === 's' ? 3 : kind === 'p' ? 1 : 0;
  if (!head) return null;
  const coords = op.length - head;
  if (coords < 2 || coords % 2 || coords > MAX_OP_POINTS * 2) return null;
  if (kind === 's' && !(Number.isInteger(op[1]) && COLORS[op[1]] && Number.isInteger(op[2]) && SIZES[op[2]])) return null;
  const xy = op.slice(head);
  if (!xy.every(coord)) return null;
  return [...op.slice(0, head), ...xy.map(Math.round)];
}

export class Sheet {
  constructor({ seq = 0, strokes = [], cleared = null, open = false } = {}) {
    Object.assign(this, { seq, strokes, cleared, open }); // seq: quante mosse ha già visto
    this.points = strokes.reduce((n, s) => n + s.xy.length / 2, 0);
  }

  get full() { return this.points >= MAX_POINTS || this.strokes.length >= MAX_STROKES; }
  get empty() { return !this.strokes.length; }

  /** Applica una mossa e dice cosa ridisegnare: 'stroke' l'ultimo tratto, 'all' tutto, null niente. */
  apply([kind, ...rest]) {
    this.seq += 1;
    if (kind === 's') {
      this.open = !this.full;
      if (!this.open) return null;
      const [color, size, ...xy] = rest;
      this.strokes.push({ color, size, xy });
      this.points += xy.length / 2;
      this.cleared = null;
      return 'stroke';
    }
    if (kind === 'p') {
      if (!this.open || this.points >= MAX_POINTS) return null;
      this.strokes[this.strokes.length - 1].xy.push(...rest);
      this.points += rest.length / 2;
      return 'stroke';
    }
    this.open = false;
    if (kind === 'c') {
      if (this.empty) return null;
      this.cleared = this.strokes;
      this.strokes = [];
    } else if (this.strokes.length) {
      this.strokes.pop();
    } else if (this.cleared) { // annullare un "cancella tutto" riporta indietro il disegno
      this.strokes = this.cleared;
      this.cleared = null;
    } else return null;
    this.points = this.strokes.reduce((n, s) => n + s.xy.length / 2, 0);
    return 'all';
  }

  /** Tutto quello che serve a chi arriva adesso. */
  copy() {
    const { seq, strokes, cleared, open } = this;
    return { seq, strokes, cleared, open };
  }
}
