// Quello che telefono e TV dicono allo stesso modo.
import { h } from '/js/kit/dom.js';

export const nomeDi = (s, id) => s.players.find((p) => p.id === id)?.name ?? '';
/** 42195 -> «42.195». I numeri di quattro cifre restano uniti, come gli anni. */
export const numero = (n) => (Math.abs(n) < 10000 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, '.'));
export const daRispondere = (s) => s.players.filter((p) => p.playing && p.id !== s.canta);
export const puntiDetti = (n) => (n === 1 ? '1 punto' : `${n} punti`);

/** La risposta giusta, scritta per esteso. */
export function giusta(s) {
  const { gioco: g, sfida } = s;
  if (sfida.id === 'stima') return `${numero(g.giusta)} ${g.unita}`;
  return g.giusta ?? '';
}

/** Una carta col suo numero; senza numero è girata. */
export const carta = (n, cls = '') => h('span', { class: `sf-carta${n ? '' : ' sf-carta--coperta'} ${cls}` }, n ? String(n) : '?');

/** Cinque pallini, uno per giro: giusto, sbagliato, niente. */
export const pallini = (giri) => h('span', { class: 'sf-pallini', 'aria-label': `${giri.filter(Boolean).length} giusti su ${giri.length}` },
  giri.map((ok) => h('span', { class: `sf-pallino${ok ? ' is-ok' : ok === false ? ' is-no' : ''}`, 'aria-hidden': 'true' }, ok ? '✓' : ok === false ? '✗' : '')));
