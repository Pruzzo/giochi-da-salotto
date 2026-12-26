// Il paese sulla TV: una casa per giocatore. La finestra accesa è di chi c'è ancora, chiusa con le assi di chi è un fantasma.
import { h, fill } from '/js/kit/dom.js';
import { fateText, ROLES, seated } from './common.js';

const p = (d, cls) => h('svg:path', { d, class: cls });
const box = (x, y, width, height, cls) => h('svg:rect', { x, y, width, height, class: cls });

const SHAPES = [
  () => [box(12, 30, 40, 32, 'hut__wall'), p('M6 32L32 8l26 24z', 'hut__roof'), box(44, 10, 6, 14, 'hut__roof')],
  () => [box(9, 34, 46, 28, 'hut__wall'), p('M4 36l10-18h36l10 18z', 'hut__roof')],
  () => [box(16, 24, 32, 38, 'hut__wall'), p('M11 26L32 2l21 24z', 'hut__roof')],
];

function hut(i, alive) {
  return h('svg:svg', { viewBox: '0 0 64 64', class: 'hut', 'aria-hidden': 'true' },
    SHAPES[i % SHAPES.length](),
    box(20, 38, 11, 11, 'hut__window'), alive
      ? p('M25.5 38v11M20 43.5h11', 'hut__bar')
      : p('M18 37l15 13M33 37L18 50', 'hut__plank'),
    p('M36 62V46a5 5 0 0 1 10 0v16z', 'hut__door'));
}

/** @param roles  a fine partita, sotto ogni nome c'è anche chi era */
export function village({ onDone = () => {}, roles = false } = {}) {
  const el = h('ul', { class: `village${roles ? ' village--open' : ''}` });
  let before = null;
  return {
    el,
    update(s) {
      const list = seated(s);
      const done = list.filter((x) => x.done).length;
      if (before !== null && done > before) onDone();
      before = done;
      el.style.setProperty('--cols', list.length > 6 ? Math.ceil(list.length / 2) : list.length);
      el.style.setProperty('--rows', list.length > 6 ? 2 : 1);
      const accused = new Set(s.nominees.map((n) => n.id));
      fill(el, list.map((x, i) => h('li', {
        class: ['village__home', !x.alive && 'is-out', accused.has(x.id) && 'is-accused', x.secret === 'lupo' && 'is-wolf'].filter(Boolean).join(' '),
      },
      hut(i, x.alive),
      h('span', { class: 'written is-name village__name', style: { '--len': Math.max(6, x.name.length) } }, x.name),
      h('span', { class: 'village__under' },
        roles ? [h('b', {}, ROLES[x.secret].one), x.fate && ` ${fateText(x.fate)}`]
          : x.done ? 'fatto' : !x.alive ? (x.gone ? 'è uscito dal gioco' : 'fantasma') : !x.online ? 'assente' : ''))));
      return { done, of: list.filter((x) => x.votes).length };
    },
  };
}

/** Il cielo dietro il paese: di notte la luna e le stelle, di giorno il sole. */
export function sky(night) {
  return h('div', { class: `sky${night ? ' sky--night' : ''}`, 'aria-hidden': 'true' },
    h('svg:svg', { viewBox: '0 0 160 90', preserveAspectRatio: 'xMidYMax slice' },
      night
        ? [h('svg:circle', { cx: 136, cy: 17, r: 9, class: 'sky__moon' }),
          [[14, 12], [38, 24], [60, 8], [88, 20], [108, 9], [152, 38], [8, 40], [74, 33]].map(([cx, cy], i) => h('svg:circle', { cx, cy, r: i % 2 ? 0.45 : 0.7, class: 'sky__star' }))]
        : h('svg:circle', { cx: 144, cy: 14, r: 8, class: 'sky__sun' }),
      p('M0 74Q30 62 62 71T120 68T160 72V90H0z', 'sky__hill')));
}
