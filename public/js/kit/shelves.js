// Gli scaffali dei giochi: come si dividono, quanto impegnano, chi non si può giocare adesso.
// Li usano la console e "Cambia gioco"; colori e misure in /css/shelves.css.
import { h } from './dom.js';

const SHELVES = [
  { id: 'parole', title: 'Parole' },
  { id: 'memoria', title: 'Occhio e memoria' },
  { id: 'volante', title: 'Al volante' },
  { id: 'coppia', title: 'In coppia', note: 'Solo in numero pari' },
];

/** I giochi divisi negli scaffali, senza quelli vuoti. L'ordine dentro ogni scaffale è quello del server. */
export const shelves = (games) => SHELVES
  .map((s) => ({ ...s, games: games.filter((g) => g.shelf === s.id) }))
  .filter((s) => s.games.length);

const LEVELS = ['Al volo', 'Serve attenzione', 'Teste fumanti'];
export const levelName = (testa) => LEVELS[testa - 1] ?? '';
export const limitName = (game) => (game.min > 2 ? `Da ${game.min} in su` : '');

const path = (d, cls) => h('svg:path', { d, class: cls });
const line = (d, width = 2.4) => h('svg:path', { d, class: 'face__line', 'stroke-width': width });
const dot = (cx, cy, r, cls) => h('svg:circle', { cx, cy, r, class: cls });

const HAIR = 'M9.5 27C8 17 14 10.5 23 10.5c2-2.5 5-3 7-2-1 .8-1.3 1.7-1.2 2.6C36 13 39.7 19 38.5 27c-2.5-1-4-3.2-4.5-6-6 2-13 2-18-.5-1 3-3 5.5-6.5 6.5z';
const MOODS = [
  // ride a occhi chiusi
  () => [path(HAIR, 'face__hair'), line('M15.5 29.5q2.5-3.2 5 0M27.5 29.5q2.5-3.2 5 0'),
    path('M17.5 34.5h13a6.5 6 0 0 1-13 0z', 'face__ink'), path('M20.5 38.8a5 3 0 0 1 7 0 6.5 5 0 0 1-7 0z', 'face__tongue')],
  // guarda in su, un sopracciglio alzato e la goccia di sudore
  () => [path(HAIR, 'face__hair'), dot(18, 30, 3.9, 'face__white'), dot(30, 30, 3.9, 'face__white'), dot(19.2, 28.8, 2.1, 'face__ink'), dot(31.2, 28.8, 2.1, 'face__ink'),
    line('M14.5 24.8q3-1.5 6 .2M27.5 23.5q3-2 6 .3', 2.2), line('M20.5 38.5q3.5-1.8 7.5-.3'),
    path('M41.5 13c2.5 3.3 3.8 5.2 3.8 7a3.8 3.8 0 0 1-7.6 0c0-1.8 1.3-3.7 3.8-7z', 'face__drop')],
  // rosso, occhi a croce e capelli in fiamme
  () => [path('M9.5 27C6 18 9 13 12 8.5c.5 3 1.5 4.5 3 5.5C15 8 19 3.5 24.5 0c-.5 4 1.5 6.5 4 9 1.5-1.2 2.3-2.8 2.5-5 5.5 5 10 13 7.5 23-4-4.5-9-6-14.5-6s-10.5 1.5-14.5 6z', 'face__flame'),
    path('M14 22.5c-1-4 1.5-6 2.5-8.5 1.5 1.5 2.5 2 3.5 1.5.5-3 2-5.5 4-7.5.5 3.5 2.5 5 4.5 7 1-.3 1.8-1.2 2.3-2.5 2.7 3 4 6.5 3.2 10-3-1.7-6.3-2.5-10-2.5s-7 .8-10 2.5z', 'face__spark'),
    line('M15 27l6 6M21 27l-6 6M27 27l6 6M33 27l-6 6', 2.5), line('M15.5 39.5q2.1-3 4.2 0t4.2 0 4.2 0 4.2 0')],
];

/** Quanto impegna un gioco, con una faccia: sempre la stessa persona, che si scalda. */
export function face(testa) {
  const mood = MOODS[testa - 1];
  if (!mood) return null;
  return h('svg:svg', { viewBox: testa === 3 ? '1.5 -1 46 46' : '3 4.5 43 43', class: `face${testa === 3 ? ' face--hot' : ''}`, 'aria-hidden': 'true' },
    dot(9.5, 30, 4.5, 'face__skin'), dot(38.5, 30, 4.5, 'face__skin'), dot(9.5, 30, 2, 'face__ear'), dot(38.5, 30, 2, 'face__ear'),
    path('M10 27a14 14 0 0 1 28 0v5a14 13 0 0 1-28 0z', 'face__skin'), mood());
}

/** Due o tre persone in fila, accanto a un limite di giocatori. */
export function folk(n) {
  const one = (x) => [dot(x, 7, 4.5), path(`M${x - 7} 23v-2.5a7 7 0 0 1 14 0V23z`)];
  return h('svg:svg', { viewBox: `0 0 ${16 * n} 24`, class: 'folk', 'aria-hidden': 'true' },
    Array.from({ length: n }, (_, i) => one(8 + 16 * i)).flat());
}
