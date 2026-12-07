// Collega le regole di "Rally a due" alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { teamActions } from '../shared/teams.js';
import { Game } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

const PHASES = {
  lobby: 'in attesa dei giocatori',
  teams: 'si scelgono le squadre',
  briefing: 'nome della squadra e ruoli',
  playing: 'in salita nella nebbia',
  result: 'turno finito',
  final: 'partita finita',
};

function start(nsp, ctx) {
  const game = new Game();

  const status = () => {
    const players = game.players.size;
    const who = players === 1 ? '1 giocatore' : `${players} giocatori`;
    const turn = game.round > 0 ? `turno ${game.round}, ` : '';
    return `${turn}${PHASES[game.phase]}, ${who}`;
  };

  const actions = {
    ...teamActions(game),
    progress: (p, a) => game.progress(p, a.s, a.kmh),
    bump: (p) => game.bump(p),
    finish: (p) => game.finish(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'rally',
  title: 'Rally a due',
  tagline: 'Uno guida nella nebbia, l’altro legge le note.',
  description: 'Il Col de Turini del Rally di Montecarlo o una salita di Genova, nella nebbia. Il pilota vede la strada solo da vicino; il navigatore ha le note e gli dice le curve prima che arrivino.',
  meta: ['2–12 giocatori', 'A coppie'],
  alpha: true,
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
