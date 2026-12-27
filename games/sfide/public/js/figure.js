// Le figure di Memoria flash, disegnate a tinte piene su griglia 64: si riconoscono da lontano e senza file da scaricare.
import { h } from '/js/kit/dom.js';

const p = (d, fill, extra = {}) => h('svg:path', { d, fill, ...extra });
const line = (d, stroke, width = 4) => h('svg:path', { d, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const dot = (cx, cy, r, fill) => h('svg:circle', { cx, cy, r, fill });
const box = (x, y, width, height, rx, fill) => h('svg:rect', { x, y, width, height, rx, fill });

const ROSSO = '#d3262f'; const VERDE = '#2f7d3b'; const GIALLO = '#f2b90f'; const BRUNO = '#7a4a22'; const BLU = '#2456b8'; const SCURO = '#22252b';

const FIGURE = {
  mela: () => [p('M32 20c-6-6-22-4-22 13 0 15 10 26 16 26 3 0 4-1 6-1s3 1 6 1c6 0 16-11 16-26 0-17-16-19-22-13z', ROSSO), line('M32 19c0-6 2-10 6-13', BRUNO), p('M36 13c3-6 10-8 15-6-2 6-9 9-15 6z', VERDE)],
  pera: () => [p('M32 14c7 0 9 6 10 13 2 7 9 10 9 19 0 9-8 14-19 14s-19-5-19-14c0-9 7-12 9-19 1-7 3-13 10-13z', '#b9c92f'), line('M32 15c0-4 1-7 4-10', BRUNO), p('M35 11c4-4 10-5 14-2-3 5-9 6-14 2z', VERDE)],
  banana: () => [p('M14 8c3-2 6-1 7 2 2 17 12 28 32 31 3 1 4 5 1 7C34 60 8 44 14 8z', GIALLO), p('M14 8c3-2 6-1 7 2l1 6-9-1z', BRUNO), p('M50 41l4 0c3 1 3 5 0 7l-3 1z', BRUNO)],
  ciliegie: () => [line('M20 42C22 26 30 14 42 8M44 40C46 28 46 16 42 8', VERDE, 3.5), dot(19, 46, 12, ROSSO), dot(45, 46, 12, ROSSO), p('M42 8c5-5 14-4 18 1-6 5-14 4-18-1z', VERDE)],
  fungo: () => [p('M24 34h16l3 20c1 4-2 6-6 6H27c-4 0-7-2-6-6z', '#efe2c4'), p('M4 36C4 18 16 6 32 6s28 12 28 30c0 3-56 3-56 0z', ROSSO), dot(20, 22, 5, '#fff'), dot(38, 16, 4.5, '#fff'), dot(47, 28, 4, '#fff'), dot(31, 29, 3.5, '#fff')],
  fiore: () => [line('M32 38v23', VERDE, 5), p('M32 56c-3-8-11-11-17-9 2 8 10 12 17 9z', VERDE), ...[0, 60, 120, 180, 240, 300].map((a) => h('svg:ellipse', { cx: 32, cy: 11, rx: 7.5, ry: 9.5, fill: '#e65a9c', transform: `rotate(${a} 32 23)` })), dot(32, 23, 7.5, GIALLO)],
  albero: () => [box(27, 40, 10, 21, 2, BRUNO), dot(32, 20, 16, VERDE), dot(18, 32, 12, VERDE), dot(46, 32, 12, VERDE), dot(32, 34, 13, VERDE)],
  sole: () => [line([0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; const at = (d) => `${(32 + d * Math.cos(r)).toFixed(1)} ${(32 + d * Math.sin(r)).toFixed(1)}`; return `M${at(21)}L${at(29)}`; }).join(''), '#f08a1d', 5), dot(32, 32, 15, GIALLO)],
  luna: () => [p('M42 6C24 8 14 20 14 33c0 15 12 26 27 26 5 0 9-1 12-3-14-2-23-12-23-25 0-10 5-19 12-25z', '#8290b8')],
  casa: () => [p('M11 30h42v28a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2z', '#f1d8a5'), p('M32 5L4 31h56z', ROSSO), box(27, 40, 11, 20, 1, BRUNO), box(15, 36, 8, 9, 1, BLU), box(42, 36, 8, 9, 1, BLU)],
  barca: () => [p('M30 6v34H8z', '#e9edf5', { stroke: BLU, 'stroke-width': 2.5 }), p('M35 12v28h20z', BLU), line('M32.5 5v40', BRUNO, 3.5), p('M5 45h54c-2 9-8 14-15 14H20C13 59 7 54 5 45z', ROSSO)],
  pesce: () => [p('M44 32L61 17v30z', '#f08a1d'), p('M3 32c8-15 22-19 32-15 7 3 11 9 13 15-2 6-6 12-13 15-10 4-24 0-32-15z', '#f08a1d'), dot(16, 28, 3.5, SCURO), line('M26 22c4 6 4 14 0 20', '#fff', 3)],
  ombrello: () => [line('M32 30v22c0 9 12 9 12 1', BRUNO, 4.5), p('M4 33C5 17 17 7 32 7s27 10 28 26c-4-5-12-5-15 0-3-5-10-5-13 0-3-5-10-5-13 0-3-5-11-5-15 0z', '#7b3fa0'), line('M32 7V3', BRUNO)],
  chiave: () => [dot(18, 32, 14, '#c98a12'), dot(15, 32, 5, '#fbfaf5'), box(28, 28.5, 32, 7, 2, '#c98a12'), box(45, 32, 5, 13, 1.5, '#c98a12'), box(54, 32, 5, 10, 1.5, '#c98a12')],
  tazza: () => [line('M46 27h4c11 0 11 17 0 17h-5', BLU, 5), p('M9 21h39v23c0 9-6 14-14 14H23c-8 0-14-5-14-14z', BLU), line('M20 15c-4-4 3-6 0-11M34 15c-4-4 3-6 0-11', '#9aa0aa', 3.5)],
  campana: () => [dot(32, 54, 6, BRUNO), dot(32, 9, 4.5, '#c98a12'), p('M32 9c12 0 17 9 17 21 0 9 2 13 7 18H8c5-5 7-9 7-18C15 18 20 9 32 9z', GIALLO), box(6, 45, 52, 6, 3, '#c98a12')],
};

const SAGOME = {
  stella: 'M32 4l8.5 18.5L61 25 46 39l4 20.500L32 49.500 14 59.500 18 39 3 25l20.500-2.500z',
  cuore: 'M32 59C10 44 4 33 4 22 4 6 24 2 32 17 40 2 60 6 60 22c0 11-6 22-28 37z',
  cerchio: 'M32 5a27 27 0 1 0 0 54 27 27 0 0 0 0-54z',
  quadrato: 'M7 7h50v50H7z',
  triangolo: 'M32 5l29 52H3z',
  goccia: 'M32 3c8 13 20 24 20 37a20 20 0 0 1-40 0C12 27 24 16 32 3z',
  croce: 'M23 5h18v18h18v18H41v18H23V41H5V23h18z',
  foglia: 'M57 6C27 4 7 18 7 38c0 5 1 9 3 12L5 57l5 3 6-7c4 3 9 4 14 3C50 54 60 36 57 6z',
};

/** Le tinte delle sagome e dei cartellini. */
export const TINTE = { rosso: '#e0252f', blu: '#1f4fc4', giallo: '#f6c614', verde: '#17663a', nero: '#17181b', rosa: '#f48fbf' };

export function figura(f, c) {
  const kids = SAGOME[f] ? [p(SAGOME[f], TINTE[c])] : FIGURE[f]();
  return h('svg:svg', { viewBox: '0 0 64 64', class: 'figura', 'aria-hidden': 'true' }, kids);
}

/** La griglia della scena; le caselle da guardare quando si svela la risposta restano accese. */
export function scena(celle, segna = null) {
  return h('div', { class: 'sf-scena', style: { '--righe': Math.ceil(celle.length / 3) } }, celle.map((x, i) => h('span', {
    class: `sf-cella${x.n ? ' sf-cella--numero' : ''}${segna?.length ? (segna.includes(i) ? ' is-giusta' : ' is-spenta') : ''}`,
    style: x.n ? { '--tinta': TINTE[x.c], '--sopra': ['giallo', 'rosa'].includes(x.c) ? '#17181b' : '#fff' } : {},
  }, x.n ? String(x.n) : figura(x.f, x.c))));
}
