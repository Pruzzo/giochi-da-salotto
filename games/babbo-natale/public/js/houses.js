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

const HAT = 'M4 20 L14 6 Q18 2 22 8 L24 12 M4 20 H24';

function pane(win, { onOpen, label }) {
  const state = win.babbo ? 'is-babbo' : win.opened ? 'is-empty' : win.lit ? 'is-lit' : 'is-dark';
  const kids = win.babbo
    ? h('svg:svg', { viewBox: '0 0 28 24', class: 'window__hat', 'aria-hidden': 'true' }, path(HAT), h('svg:circle', { cx: 24, cy: 12, r: 2.5 }))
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
