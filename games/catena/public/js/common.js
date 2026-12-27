// Quello che telefono e TV dicono allo stesso modo.
import { h } from '/js/kit/dom.js';
import { valueAt } from './points.js';

export const TITLE = 'Parole in catena';
export const LEVEL_NAMES = { facile: 'Facile', media: 'Media', difficile: 'Difficile', mista: 'Mista' };
export const points = (n) => (n === 1 ? '1 punto' : `${n} punti`);

export function rules(s) {
  const level = s.level === 'mista' && s.count === 1 ? 'media' : s.level; // una sola non si può mischiare
  const how = level === 'mista' ? 'dalle facili alle difficili' : `difficoltà ${LEVEL_NAMES[level].toLowerCase()}`;
  return `${s.count === 1 ? 'Una catena' : `${s.count} catene`}, ${how}`;
}

/** Una casella per lettera; quelle coperte restano vuote. */
export function letterRow(letters, cls = '') {
  const known = letters.map((c) => c ?? 'coperta').join(', ');
  return h('span', { class: `letters ${cls}`, role: 'img', 'aria-label': `${letters.length} lettere: ${known}`, style: { '--len': letters.length } },
    letters.map((c) => h('span', { class: `letter${c ? '' : ' is-hidden'}` }, c ?? '')));
}

/** I punti che la parola vale adesso: calano da soli mentre il tempo passa. */
export function createValue(onDrop = () => {}) {
  const num = h('b', { class: 'worth__n' });
  const el = h('p', { class: 'worth' }, 'Vale ', num);
  let endsAt = 0;
  let total = 1;
  let shown = null;
  const paint = () => {
    const v = valueAt(total - (endsAt - performance.now()), total);
    if (v === shown) return;
    if (shown !== null && v < shown) onDrop(v);
    shown = v;
    num.textContent = v;
  };
  const handle = setInterval(paint, 100);
  return {
    el,
    sync(remainingMs, totalMs) { total = totalMs; endsAt = performance.now() + remainingMs; shown = null; paint(); },
    destroy: () => clearInterval(handle),
  };
}
