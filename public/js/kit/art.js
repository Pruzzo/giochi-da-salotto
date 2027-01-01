// I disegni dei giochi: figure piene sul colore del loro scaffale.
// Griglia 64. Quattro tinte sole, prese dalle variabili di /css/shelves.css:
// w bianco, y giallo (il dettaglio che racconta il gioco), t la tinta chiara dello scaffale, d il fondo, per i ritagli.
import { h } from './dom.js';

const fig = (tag, attrs, cls, line) => h(`svg:${tag}`, { ...attrs, class: line ? `${cls} art__line` : `art__${cls}`, 'stroke-width': line });
const p = (d, fill) => fig('path', { d }, fill);
const line = (d, color, width) => fig('path', { d }, `art__line--${color}`, width);
const dot = (cx, cy, r, fill) => fig('circle', { cx, cy, r }, fill);
const box = (x, y, width, height, rx, fill) => fig('rect', { x, y, width, height, rx }, fill);
const word = (x, y, size, text, fill) => h('svg:text', { x, y, 'font-size': size, 'text-anchor': 'middle', class: `art__${fill}` }, text);
const group = (transform, ...kids) => h('svg:g', { transform }, kids);
/** Una figura con un filo del colore di fondo attorno, per staccarla da quella dietro. */
const cut = (el, width = 3) => { el.classList.add('art__cut'); el.setAttribute('stroke-width', width); return el; };

const at = (deg, r) => {
  const a = (deg * Math.PI) / 180;
  return `${(32 + r * Math.sin(a)).toFixed(1)} ${(36 - r * Math.cos(a)).toFixed(1)}`;
};
const wedge = (deg) => `M32 36L${at(deg, 20.5)}A20.5 20.5 0 0 1 ${at(deg + 45, 20.5)}z`;
const crayon = (x, fill) => [
  p(`M${x} 20l4.3-11a1.3 1.3 0 0 1 2.4 0L${x + 11} 20v22a3 3 0 0 1-3 3h-5a3 3 0 0 1-3-3z`, fill),
  box(x, 25, 11, 3, 0, 'd'), box(x, 37, 11, 3, 0, 'd'),
];
const bystander = (x) => [dot(x, 25, 6, 't'), p(`M${x - 10} 48v-5a10 10 0 0 1 20 0v5z`, 't')];
/** Un anello di catena, col filo di fondo che lo stacca da quello sotto. */
const ring = (transform, x, y, color) => group(transform,
  fig('rect', { x: x - 14, y: y - 8, width: 28, height: 16, rx: 8 }, 'art__line--d', 11),
  fig('rect', { x: x - 14, y: y - 8, width: 28, height: 16, rx: 8 }, `art__line--${color}`, 6));
const windows = (xs, ys) => xs.flatMap((x) => ys.map((y) => box(x, y, 4, 5, 1, 'd')));

const ART = {
  // l'urna, con la scheda già segnata
  scelta: () => [
    p('M19 7h26a3 3 0 0 1 3 3v26H16V10a3 3 0 0 1 3-3z', 'w'), line('M24 20l6 6 11-12', 'd', 5),
    p('M12 30h40l6 8v18a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V38z', 'y'), box(13, 34, 38, 5, 2.5, 'd'), box(18, 47, 28, 5, 2.5, 't'),
  ],
  // la ruota a spicchi e la sua lancetta
  'nomi-cose-citta': () => [
    dot(32, 36, 24, 'w'), [0, 1, 2, 3, 4, 5, 6, 7].map((n) => p(wedge(n * 45), n % 2 ? 't' : 'd')), dot(32, 36, 6, 'w'),
    cut(p('M24 3h16a2 2 0 0 1 1.7 3L33.7 19a2 2 0 0 1-3.4 0L22.3 6A2 2 0 0 1 24 3z', 'y'), 2.5),
  ],
  // la medaglia numero sette
  sfide: () => [
    p('M13 3h13l9 22-11 6z', 'w'), p('M51 3H38l-9 22 11 6z', 't'),
    cut(dot(32, 41, 20, 'y')), word(32, 51.5, 30, '7', 'd'),
  ],
  // tre persone: quella in mezzo ha la mascherina
  impostore: () => [
    bystander(12), bystander(52),
    cut(p('M15 58v-6a17 17 0 0 1 34 0v6z', 'w')), cut(dot(32, 21, 13, 'w')),
    p('M20.5 16.5q5.5-2 11.5 1 6-3 11.5-1v5q-1.5 5-6 5-4 0-5.5-3.5-1.5 3.5-5.5 3.5-4.5 0-6-5z', 'y'),
    dot(26.5, 20.5, 2, 'd'), dot(37.5, 20.5, 2, 'd'),
  ],
  // una testa col bigliettino in fronte
  'chi-sono': () => [
    p('M11 60v-3a21 15 0 0 1 42 0v3z', 't'), cut(dot(32, 33, 18, 'w')), dot(25.5, 37, 2.3, 'd'), dot(38.5, 37, 2.3, 'd'), line('M27 44q5 4 10 0', 'd', 3),
    group('rotate(-6 32 17)', cut(box(18, 5, 28, 23, 2.5, 'y')), word(32, 24, 21, '?', 'd')),
  ],
  // il lupo sul colle, davanti alla luna
  lupo: () => [
    dot(38, 26, 21, 'y'), p('M2 60V50q15-9 31-5t29 0v11a4 4 0 0 1-4 4z', 't'),
    cut(p('M13 53c0-12 4-19 12-23l8-16 3 8 13-4-5 8c-1 5-4 7-7 8l2 19h-6l-3-11-7 3v8h-5l-1-6q-2 3-1 6z', 'w'), 2.5),
  ],
  // un fumetto con la parola coperta da una croce
  'non-dirlo': () => [
    p('M10 6h44a7 7 0 0 1 7 7v26a7 7 0 0 1-7 7H34L20 59a2 2 0 0 1-3.3-1.5V46H10a7 7 0 0 1-7-7V13a7 7 0 0 1 7-7z', 'w'),
    box(11, 15, 42, 6, 3, 't'), box(11, 31, 26, 6, 3, 't'), cut(line('M22 14l20 24M42 14L22 38', 'y', 7), 7),
  ],
  // tre anelli di catena: quello in mezzo è la parola da trovare
  catena: () => [
    ring('rotate(45 17 17)', 17, 17, 'w'), ring('rotate(45 47 47)', 47, 47, 'w'), ring('rotate(45 32 32)', 32, 32, 'y'),
  ],
  // un foglio con un sole scarabocchiato, e la matita che lo sta finendo
  disegno: () => [
    box(6, 8, 46, 50, 4, 'w'), dot(24, 28, 7.5, 't'), line('M24 14v3M24 39v3M10 28h3M35 28h3M14 18l2 2M34 18l-2 2M14 38l2-2', 't', 3), line('M13 50q5-5 10 0t9-1', 'd', 3.5),
    cut(p('M55 12l7 7-24 24-10 3 3-10z', 'y'), 3), p('M31 36l7 7-10 3z', 'd'),
  ],
  // la forca, e l'omino in giallo
  impiccato: () => [
    line('M8 58h30M16 58V8h28v7M16 21L29 8', 'w', 5),
    dot(44, 22, 7, 'y'), line('M44 29v13M35 35h18M44 42l-7 11M44 42l7 11', 'y', 5),
  ],
  // tre tessere, una fuori posto
  anagrammi: () => [
    box(3, 30, 25, 25, 5, 'w'), word(15.5, 50, 19, 'O', 'd'), box(36, 32, 25, 25, 5, 'w'), word(48.5, 52, 19, 'A', 'd'),
    group('rotate(-12 32 20)', cut(box(19, 7, 27, 27, 5, 'y')), word(32.5, 28, 19, 'R', 'd')),
  ],
  // qualcuno che si presenta, con cappello e baffi finti
  piacere: () => [
    dot(32, 38, 20, 'w'), box(18, 4, 28, 20, 4, 'y'), box(18, 16, 28, 5, 0, 'd'), box(8, 21, 48, 7, 3.5, 'y'),
    dot(24.5, 36, 2.8, 'd'), dot(39.5, 36, 2.8, 'd'),
    p('M32 43c-3-3.5-8-3-10 .5-1.5 2.5-4 2.5-6 1.5 1 5.5 5 7.5 9 6.5 3.5-.8 6-3 7-5 1 2 3.5 4.2 7 5 4 1 8-1 9-6.5-2 1-4.5 1-6-1.5-2-3.5-7-4-10-.5z', 'd'),
  ],
  // la casa con la finestra accesa, e sul tetto il suo berretto
  'babbo-natale': () => [
    box(11, 32, 42, 28, 3, 'w'), p('M29.5 13a4 4 0 0 1 5 0L61 32a3 3 0 0 1-2 5.5H5A3 3 0 0 1 3 32z', 't'),
    box(17, 42, 11, 18, 2, 'd'), box(34, 42, 13, 12, 2, 'y'), line('M40.5 42v12M34 48h13', 'w', 2),
    p('M20 15C21 5 31-1 41 2q6 2 8 8l-7-1.5L44 15z', 'r'), cut(box(17, 13, 30, 7.5, 3.7, 'w'), 2), dot(50, 11, 4.5, 'w'),
  ],
  // quattro pastelli, l'ultimo ancora da scoprire, e sotto i pallini di risposta
  'codice-segreto': () => [
    crayon(3.5, 'w'), crayon(18.5, 'y'), crayon(33.5, 't'),
    line('M50 21l3.8-10a1 1 0 0 1 1.8 0L59.5 21v20a2.5 2.5 0 0 1-2.5 2.5h-4.5A2.5 2.5 0 0 1 50 41z', 'w', 2.5),
    dot(19, 55, 4, 'y'), dot(32, 55, 4, 'w'), line('M42.2 55a2.8 2.8 0 1 1 5.6 0 2.8 2.8 0 1 1-5.6 0z', 'w', 2.5),
  ],
  // i palazzi e la freccia che porta fuori
  'esci-dalla-citta': () => [
    box(3, 20, 18, 40, 3, 'w'), box(43, 12, 18, 48, 3, 'w'), windows([7, 13], [26, 36, 46]), windows([47, 53], [18, 28, 38, 48]),
    box(29.5, 50, 5, 10, 2, 't'),
    cut(p('M32 4l11 13a1.5 1.5 0 0 1-1.2 2.5H36.5V42a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V19.5H22.2A1.5 1.5 0 0 1 21 17z', 'y'), 2),
  ],
  // la montagna, i tornanti e la bandiera in cima
  cronoscalata: () => [
    p('M30 17a4 4 0 0 1 6.5 0L62 55a3 3 0 0 1-2.5 4.5h-55A3 3 0 0 1 2 55z', 't'),
    line('M14 60h26c9 0 9-10 0-10H29c-8 0-8-9 0-9h9c6 0 6-8 0-8h-4', 'w', 5.5), line('M33 33V5', 'w', 3.5),
    p('M34 4l17 6.5L34 17z', 'y'),
  ],
  // i muri, chi cammina e i passi fino all'uscita
  labirinto: () => [
    box(4, 4, 56, 56, 10, 'w'), line('M20 6v28M20 48h26M34 18h12v30M34 18v18', 'd', 5),
    h('svg:path', { d: 'M12 21v33h38', class: 'art__line art__line--t', 'stroke-width': 4, 'stroke-dasharray': '.1 7' }),
    cut(dot(12, 14, 5, 'y'), 2.5), box(54, 46, 8, 12, 0, 'd'), p('M53 46l9 8-9 8z', 'y'),
  ],
  // la bomba con la miccia accesa e i secondi che restano
  bomba: () => [
    line('M40 20l5-6q5-6 10 0', 't', 4), group('rotate(40 40 21)', box(33, 14, 14, 10, 2.5, 'w')), dot(27, 38, 22, 'w'),
    line('M13 36a14 14 0 0 1 10-11', 't', 4), box(16, 37, 24, 13, 3, 'd'), word(28, 48, 12, '07', 'y'),
    p('M57 5l1.8 5 5.2 1.5-4.5 3 .3 5.5-4.3-3.5-5 2 1.8-5-3.3-4.3 5.3.2z', 'y'),
  ],
  // l'auto vista di fronte, con pilota e navigatore
  rally: () => [
    box(8, 48, 11, 12, 3, 't'), box(45, 48, 11, 12, 3, 't'),
    p('M17 12h30a5 5 0 0 1 4.7 3.3L57 31a7 7 0 0 1 4 6v12a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V37a7 7 0 0 1 4-6l5.3-15.7A5 5 0 0 1 17 12z', 'w'),
    p('M19 17h26a2 2 0 0 1 1.9 1.3L51 31H13l4.1-12.7A2 2 0 0 1 19 17z', 'd'),
    dot(24, 24, 4, 'y'), p('M17.5 31a6.5 5 0 0 1 13 0z', 'y'), dot(40, 24, 4, 't'), p('M33.5 31a6.5 5 0 0 1 13 0z', 't'),
    dot(13, 41, 4.5, 'y'), dot(51, 41, 4.5, 'y'), box(23, 38, 18, 7, 2, 'd'),
  ],
};

/** Il disegno di un gioco; un cerchio se il gioco non ne ha ancora uno. Va dentro un elemento con data-shelf. */
export function art(id, cls = '') {
  return h('svg:svg', { viewBox: '0 0 64 64', class: `art ${cls}`, 'aria-hidden': 'true' }, (ART[id] ?? (() => [dot(32, 32, 22, 'w')]))().flat(3));
}
