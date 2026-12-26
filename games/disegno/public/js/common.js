// Quello che telefono e TV dicono allo stesso modo.
import { h } from '/js/kit/dom.js';

export const TITLE = 'Disegna e indovina';
export const LEVEL_NAMES = { facile: 'Facile', media: 'Media', difficile: 'Difficile', mista: 'Mista' };
export const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? '';
export const points = (n) => `${n} ${n === 1 ? 'punto' : 'punti'}`;
export const drawerAway = (s) => !s.players.find((p) => p.id === s.drawer)?.online;

const WORDS = { facile: 'parole facili', media: 'parole medie', difficile: 'parole difficili', mista: 'parole di tutti i tipi' };
export const rules = (s) => `${s.laps === 1 ? 'Un disegno' : `${s.laps} disegni`} a testa, ${s.options.drawSec} secondi, ${WORDS[s.mode]}`;

/** L'aiuto di metà tempo: una lineetta per lettera, le parole staccate. */
export function blanks(hint) {
  const total = hint.reduce((a, b) => a + b, 0);
  return h('span', { class: 'blanks', role: 'img', 'aria-label': `${total} lettere`, style: { '--n': total + hint.length } },
    hint.map((n) => h('span', { class: 'blanks__word' }, Array.from({ length: n }, () => h('i')))));
}

/** Perché il turno non ha una parola, o si è chiuso prima. */
export const voidLine = (s) => (s.voidBy ? `${s.voidBy} non c’è più` : s.word ? '' : 'Turno saltato');
