// Quello che telefono e TV dicono allo stesso modo.
import { h } from '/js/kit/dom.js';

export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const plural = (n, one, many) => `${n} ${n === 1 || n === -1 ? one : many}`;
export const teamName = (t) => `Squadra ${t.name}`;
export const playingTeam = (s) => s.teams.find((t) => t.id === s.teamId);
export const rivalTeam = (s) => s.teams.find((t) => t.id !== s.teamId);

export function rules(s) {
  return `${s.seconds} secondi a turno, ${plural(s.laps, 'giro', 'giri')}, si può passare ${plural(s.passes, 'volta', 'volte')}`;
}

/** Quanto dura: ogni turno più una ventina di secondi per cambiare posto e contare. */
export function howLong(s) {
  const minutes = Math.max(5, Math.round((s.turns * (s.seconds + 20)) / 60 / 5) * 5);
  return `${s.turns} turni, circa ${minutes} minuti`;
}

const SAY = {
  guessed: () => 'Indovinata',
  caught: (c) => `Beccato da ${c.by}`,
  passed: () => 'Passo',
  late: () => 'Tempo scaduto',
};
export const outcomeText = (c) => (c.undone ? 'Annullata' : SAY[c.outcome](c));
const POINTS = { guessed: '+1', caught: '−1' };
export const outcomePoints = (c) => (c.undone ? '0' : POINTS[c.outcome] ?? '');

/** Le due squadre con i loro punti; quella di turno è piena di colore. */
export function scoreboard(s) {
  return s.teams.map((t) => h('p', { class: `nd-score${t.id === s.teamId ? ' is-on' : ''}`, style: { '--team': t.hex } },
    h('span', { class: 'nd-score__name' }, teamName(t)), h('span', { class: 'nd-score__pts' }, signed(t.points).replace('+', ''))));
}

export function winnerLine(s) {
  const [a, b] = s.teams;
  if (a.points === b.points) return 'Pari e patta!';
  return `Vince la ${teamName(a.points > b.points ? a : b)}!`;
}
