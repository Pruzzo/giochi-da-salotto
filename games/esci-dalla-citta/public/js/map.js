// La mappa della città in SVG: sulla TV prima del via, sul telefono a Facile, e a fine turno
// con i posti di blocco e la strada fatta da ciascuno.
import { h } from '/js/kit/dom.js';
import { ANGLE, ROAD, SIGNS, lineAt, nodeCenter } from './city.js';

/** I colori delle strade fatte, uno per giocatore. */
export const TRAIL_COLORS = ['#d7263d', '#2aa7e0', '#2e9e4f', '#f08a24', '#ec6fb0', '#8a5a2b', '#7b4fd6', '#f6cd1a', '#14b8a6', '#3a3d45', '#ff5e3a', '#5b8def'];

const PAD = 4; // spazio attorno alla città per la scritta dell'uscita

const rect = (x, y, width, height, cls) => h('svg:rect', { x, y, width, height, class: cls });

/**
 * @param city     la City
 * @param blocks   mostra i posti di blocco (solo a fine turno)
 * @param trails   [{ color, points: [[x, y]], name }] la strada fatta, a fine turno
 * @param start    mostra la partenza
 * @param police   [{ x, y, a }] dove sono le volanti (da city.policeAt)
 */
export function cityMap(city, { blocks = false, trails = [], start = true, police = [], label = 'La mappa della città' } = {}) {
  const { w, h: hh } = city;
  const kids = [];
  kids.push(rect(0, 0, w, hh, 'city-map__block'));

  // le strade: incroci, tratti aperti, e il pezzo che porta fuori
  for (let i = 0; i < city.n; i += 1) for (let j = 0; j < city.n; j += 1) kids.push(rect(lineAt(i), lineAt(j), ROAD, ROAD, 'city-map__road'));
  for (const k of city.open) {
    const [i, j, d] = k.split(',').map(Number);
    if (d === 0) kids.push(rect(lineAt(i) + ROAD, lineAt(j), 3, ROAD, 'city-map__road'));
    else kids.push(rect(lineAt(i), lineAt(j) + ROAD, ROAD, 3, 'city-map__road'));
  }
  const { i: ei, j: ej, side } = city.exit;
  const [ex, ey] = [lineAt(ei), lineAt(ej)];
  const stub = {
    0: [ex + ROAD, ey, w - ex - ROAD + PAD, ROAD],
    2: [-PAD, ey, ex + PAD, ROAD],
    1: [ex, ey + ROAD, ROAD, hh - ey - ROAD + PAD],
    3: [ex, -PAD, ROAD, ey + PAD],
  }[side];
  kids.push(rect(...stub, 'city-map__road city-map__road--out'));

  if (blocks) {
    for (const k of city.blocked) {
      const [i, j, d] = k.split(',').map(Number);
      const [x, y] = d === 0 ? [lineAt(i) + ROAD + 1, lineAt(j)] : [lineAt(i), lineAt(j) + ROAD + 1];
      const [bw, bh] = d === 0 ? [1, ROAD] : [ROAD, 1];
      kids.push(h('svg:g', { class: 'city-map__barrier' },
        rect(x - 0.2, y - 0.2, bw + 0.4, bh + 0.4, 'city-map__barrier-plate'),
        h('svg:path', { d: `M${x} ${y}l${bw} ${bh}M${x + bw} ${y}l${-bw} ${bh}` })));
    }
  }

  // le insegne, in mezzo all'isolato del loro angolo, con un punto sull'angolo
  for (const s of city.signs) {
    const sign = SIGNS[s.kind];
    const cx = s.tx + 0.5 + s.ci;
    const cy = s.ty + 0.5 + s.cj;
    const width = Math.max(2, sign.text.length * 0.56 + 0.5);
    kids.push(h('svg:g', { class: 'city-map__sign' },
      h('svg:circle', { cx: s.tx + 0.5, cy: s.ty + 0.5, r: 0.32, fill: sign.color }),
      rect(cx - width / 2, cy - 0.62, width, 1.24, 'city-map__sign-plate'),
      h('svg:text', { x: cx, y: cy + 0.36, 'text-anchor': 'middle', fill: sign.color, class: 'city-map__sign-text' }, sign.text)));
  }

  // l'uscita: freccia fuori dalla città e la scritta
  const out = { 0: [w + 1.6, ey + 1], 2: [-1.6, ey + 1], 1: [ex + 1, hh + 1.6], 3: [ex + 1, -1.6] }[side];
  const rot = (ANGLE[side] * 180) / Math.PI;
  kids.push(h('svg:g', { class: 'city-map__exit' },
    h('svg:path', { d: 'M-1.1 -0.8 L0.9 0 L-1.1 0.8 Z', transform: `translate(${out[0]} ${out[1]}) rotate(${rot})` }),
    h('svg:text', {
      x: out[0] + (side === 0 ? 1 : side === 2 ? -1 : 0),
      y: out[1] + (side === 1 ? 2.4 : side === 3 ? -1.6 : -1.5),
      'text-anchor': side === 0 ? 'end' : side === 2 ? 'start' : 'middle',
      class: 'city-map__exit-text',
    }, 'USCITA')));

  for (const t of trails) {
    if (t.points.length < 2) continue;
    kids.push(h('svg:polyline', { points: t.points.map(([x, y]) => `${x},${y}`).join(' '), class: 'city-map__trail', stroke: t.color }));
  }

  // le volanti: carrozzeria blu, lampeggiante rosso e blu sul tetto, muso nel verso di marcia
  for (const p of police) {
    kids.push(h('svg:g', { class: 'city-map__cop', transform: `translate(${p.x} ${p.y}) rotate(${(p.a * 180) / Math.PI})` },
      h('svg:rect', { x: -1.05, y: -0.6, width: 2.1, height: 1.2, rx: 0.3, class: 'city-map__cop-body' }),
      h('svg:rect', { x: -0.3, y: -0.5, width: 0.5, height: 0.5, class: 'city-map__cop-red' }),
      h('svg:rect', { x: -0.3, y: 0, width: 0.5, height: 0.5, class: 'city-map__cop-blue' }),
      h('svg:path', { d: 'M0.55 -0.35 L0.95 0 L0.55 0.35 Z', class: 'city-map__cop-nose' })));
  }

  if (start) {
    const [sx, sy] = nodeCenter(city.start.i, city.start.j);
    const deg = (ANGLE[city.start.dir] * 180) / Math.PI;
    kids.push(h('svg:g', { class: 'city-map__start', transform: `translate(${sx} ${sy})` },
      h('svg:circle', { r: 1.05 }),
      h('svg:path', { d: 'M-0.45 -0.5 L0.6 0 L-0.45 0.5 Z', transform: `rotate(${deg})`, class: 'city-map__start-arrow' })));
  }

  return h('svg:svg', {
    viewBox: `${-PAD} ${-PAD} ${w + PAD * 2} ${hh + PAD * 2}`,
    class: 'city-map',
    role: 'img',
    'aria-label': label,
  }, kids);
}
