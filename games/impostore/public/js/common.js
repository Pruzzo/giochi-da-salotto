// Quello che telefono e TV dicono allo stesso modo.
import { h } from '/js/kit/dom.js';

export const clock = (sec) => (sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec / 60} min`);
export const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? '';
export const namesOf = (s, ids) => ids.map((id) => nameOf(s, id)).join(' e ');
export const seated = (s) => s.seats.map((id) => s.players.find((p) => p.id === id)).filter(Boolean);
export const two = (s) => s.impostors === 2;

export function rules(s) {
  return [
    two(s) ? 'Due impostori' : 'Un impostore',
    s.clueRounds === 2 ? 'due indizi a testa' : 'un indizio a testa',
    `${clock(s.talkSec)} per parlarne`,
    s.hint === 'none' && 'nessun aiuto',
  ].filter(Boolean).join(', ');
}

/** Com'è finita, in una frase. */
export function verdict(s) {
  if (s.voidBy) return s.voidBy.impostor ? `${s.voidBy.name} era l’impostore ed è uscito dal gioco` : 'Siete rimasti in pochi';
  const all = s.players.filter((p) => p.impostor);
  if (!s.caught.length) return two(s) ? 'Gli impostori l’hanno fatta franca' : 'L’impostore l’ha fatta franca';
  if (s.caught.length < all.length) return 'Ne avete scoperto uno su due';
  return two(s) ? 'Scoperti tutti e due' : 'Impostore scoperto';
}

export const guessLine = (p) => (p.guess ? `«${p.guess.text}»: ${p.guess.right ? 'giusto' : 'sbagliato'}` : 'niente');

/** Una carta coperta in piccolo: si gira di lato quando è stata guardata. */
export const miniCard = (done) => h('span', { class: `mini${done ? ' is-done' : ''}`, 'aria-hidden': 'true' }, done ? '✓' : '?');
