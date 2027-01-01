// Collega le regole di "Chi sono?" alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game, MIN_PLAYERS } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

const PHASES = {
  lobby: () => 'sala d’attesa',
  write: () => 'si scrivono i personaggi',
  play: (g) => `hanno indovinato in ${g.arrivals.length} su ${g.arrivals.length + g.pending().length}`,
  final: () => 'partita finita',
};

function start(nsp, ctx) {
  const game = new Game();
  const status = () => {
    const players = game.players.size;
    return `${PHASES[game.phase](game)}, ${players === 1 ? '1 giocatore' : `${players} giocatori`}`;
  };
  const actions = {
    start: (p) => game.start(p),
    write: (p, a) => game.write(p, a.text),
    skipMissing: (p) => game.skipMissing(p),
    guessed: (p, a) => game.guessed(p, a.turn),
    pass: (p, a) => game.pass(p, a.turn),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };
  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'chi-sono',
  title: 'Chi sono?',
  tagline: 'Tutti sanno chi sei. Tranne te.',
  description: 'Ognuno scrive un personaggio e lo passa al vicino. Poi si gira: una domanda a testa per turno, a voce, finché si scopre chi si è.',
  min: MIN_PLAYERS,
  shelf: 'parole',
  testa: 1,
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
