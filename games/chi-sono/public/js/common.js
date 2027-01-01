// Quello che telefono e TV dicono allo stesso modo.
import { h } from '/js/kit/dom.js';

export const byId = (s, id) => s.players.find((p) => p.id === id);
export const nameOf = (s, id) => byId(s, id)?.name ?? '';
export const seated = (s) => s.seats.map((id) => byId(s, id)).filter(Boolean);

/** Chi ha indovinato, in ordine, poi gli altri che hanno giocato. */
export const standings = (s) => [
  ...s.arrivals.map((id) => byId(s, id)).filter(Boolean),
  ...seated(s).filter((p) => !p.place),
];

/** Il bigliettino in piccolo: un punto interrogativo finché non c'è altro da dire. */
export const note = (text, done = Boolean(text)) => h('span', { class: `cs-mini${done ? ' is-done' : ''}`, 'aria-hidden': 'true' }, text || '?');
