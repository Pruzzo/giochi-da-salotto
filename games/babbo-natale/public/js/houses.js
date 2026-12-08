// Le tre case di una città: finestre accese o spente, la renna sul tetto, le impronte nella neve.
// Sul telefono le finestre si toccano solo quando la lista è completa.
import { h } from '/js/kit/dom.js';

const svg = (cls, ...kids) => h('svg:svg', { viewBox: '0 0 48 24', preserveAspectRatio: 'xMidYMid meet', class: cls, 'aria-hidden': 'true' }, ...kids);
const path = (d, cls) => h('svg:path', { d, class: cls });

/** Una renna di profilo, con le corna. */
const reindeer = () => svg('house__reindeer',
  path('M14 18v5M20 18v5M28 18v5M34 18v5M12 18q0-6 8-6h12q4 0 5-4l2-3M39 5l3 2-2 3M39 5l-2-4M40 3l3-2M39 5l4 0'),
  h('svg:circle', { cx: 41.5, cy: 8, r: 1.2, class: 'house__nose' }));

/** Impronte di stivali verso la porta. */
const steps = () => svg('house__steps',
  ...[[6, 17], [16, 9], [26, 17], [36, 9]].map(([x, y]) => h('svg:ellipse', { cx: x, cy: y, rx: 4, ry: 3 })));

/** Babbo Natale che sorride: cappello, barba, guance rosse. Griglia 60 per 60. */
export function babboFace(cls = '') {
  const p = (d, c) => h('svg:path', { d, class: c });
  const c = (cx, cy, r, k) => h('svg:circle', { cx, cy, r, class: k });
  return h('svg:svg', { viewBox: '0 0 60 60', class: `babbo ${cls}`, 'aria-hidden': 'true' },
    p('M10 24q2-18 22-18 12 0 18 10l4 8', 'babbo__hat'),
    c(54, 26, 4, 'babbo__pom'),
    p('M8 24h40q2 0 2 3t-2 3H8q-2 0-2-3t2-3z', 'babbo__brim'),
    p('M13 30h30v8q0 6-6 6H19q-6 0-6-6z', 'babbo__skin'),
    p('M10 34q0 22 18 22t18-22q-4 6-9 6-3-4-9-4t-9 4q-5 0-9-6z', 'babbo__beard'),
    c(22, 35, 1.8, 'babbo__eye'), c(34, 35, 1.8, 'babbo__eye'),
    c(18, 40, 2.6, 'babbo__cheek'), c(38, 40, 2.6, 'babbo__cheek'),
    p('M22 44q6 5 12 0', 'babbo__smile'));
}

function pane(win, { onOpen, label }) {
  const state = win.babbo ? 'is-babbo' : win.opened ? 'is-empty' : win.lit ? 'is-lit' : 'is-dark';
  const kids = win.babbo
    ? babboFace('window__babbo')
    : win.opened ? h('span', { class: 'window__x', 'aria-hidden': 'true' }, '×') : null;
  const text = win.babbo ? 'Babbo Natale!' : win.opened ? 'vuota' : win.lit ? 'accesa' : 'spenta';
  if (!onOpen || win.opened) return h('span', { class: `window ${state}`, role: 'img', 'aria-label': `${label}, ${text}` }, kids);
  return h('button', { class: `window ${state}`, 'aria-label': `Apri ${label}, ${text}`, onClick: onOpen }, kids);
}

/**
 * @param houses  [{ reindeer, steps, windows: [{ lit, opened, babbo }] }]
 * @param onOpen  (house, window) => void, oppure null se le finestre non si aprono
 */
export function street(houses, { onOpen = null, small = false } = {}) {
  const floors = ['in alto a sinistra', 'in alto a destra', 'in basso a sinistra', 'in basso a destra'];
  return h('div', { class: `street${small ? ' street--small' : ''}${onOpen ? ' is-open' : ''}` },
    houses.map((house, hi) => h('div', { class: 'house' },
      h('div', { class: 'house__roof' }, house.reindeer && reindeer()),
      h('div', { class: 'house__body' },
        h('div', { class: 'house__windows' }, house.windows.map((win, wi) => pane(win, {
          label: `casa ${hi + 1}, finestra ${floors[wi]}`,
          onOpen: onOpen && (() => onOpen(hi, wi)),
        }))),
        h('span', { class: 'house__door' })),
      h('div', { class: 'house__snow' }, house.steps && steps()))));
}
