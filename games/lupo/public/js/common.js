// Quello che telefono e TV dicono allo stesso modo.
export const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? '';
export const seated = (s) => s.seats.map((id) => s.players.find((p) => p.id === id)).filter(Boolean);

export const ROLES = {
  lupo: { one: 'Lupo', many: 'lupi' },
  veggente: { one: 'Veggente', many: 'veggenti' },
  guardia: { one: 'Guardia', many: 'guardie' },
  villico: { one: 'Villico', many: 'villici' },
};

/** "2 lupi, 1 veggente, 5 villici": quanti sono si sa, chi sono no. */
export const lineupText = (lineup) => Object.entries(lineup).filter(([, n]) => n)
  .map(([role, n]) => `${n} ${n === 1 ? ROLES[role].one.toLowerCase() : ROLES[role].many}`).join(', ');

/** Com'è uscito qualcuno, in due parole. */
export const fateText = ({ how, round }) => ({ night: `notte ${round}`, day: `giorno ${round}`, quit: 'ha lasciato' })[how];

export const pairOf = (s) => s.nominees.map((n) => nameOf(s, n.id));

/** Cosa ha deciso il paese. */
export function dayText(s) {
  if (s.day.quit) return `${s.day.quit} ha lasciato la partita. Per oggi non si vota più.`;
  return s.day.out ? `Il paese manda via ${nameOf(s, s.day.out)}.` : 'Nessuna decisione. Oggi restate tutti.';
}
