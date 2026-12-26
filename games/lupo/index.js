// Collega le regole di lupo alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game, MIN_PLAYERS } from './game.js';
import { TITLE } from './public/js/title.js';

const here = dirname(fileURLToPath(import.meta.url));

// La console la vedono tutti: qui solo quello che si vede anche sulla TV.
const PHASES = {
  lobby: 'sala d’attesa',
  narrator: 'si sceglie il narratore',
  roles: 'si guardano le carte',
  night: 'è notte',
  dawn: 'si fa giorno',
  talk: 'si discute',
  nominate: 'si cercano gli indiziati',
  defense: 'gli indiziati si difendono',
  ballot: 'si vota',
  dusk: 'il paese ha deciso',
  final: 'partita finita',
};

function start(nsp, ctx) {
  const game = new Game();

  const status = () => {
    const players = game.players.size;
    const who = players === 1 ? '1 giocatore' : `${players} giocatori`;
    return `${PHASES[game.phase]}, ${who}`;
  };

  const actions = {
    chooseNarrator: (p) => game.chooseNarrator(p),
    backToLobby: (p) => game.backToLobby(p),
    volunteer: (p) => game.volunteer(p),
    setNarrator: (p, a) => game.setNarrator(p, a.playerId),
    deal: (p) => game.deal(p),
    sawCard: (p) => game.sawCard(p),
    point: (p, a) => game.point(p, a.playerId),
    choose: (p, a) => game.choose(p, a.playerId),
    vote: (p, a) => game.vote(p, a.playerId),
    advance: (p, a) => game.advance(p, { phase: a.phase, round: a.round }),
    newGame: (p) => game.newGame(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'lupo',
  title: TITLE,
  tagline: 'Di notte manca sempre qualcuno.',
  description: 'I lupi si nascondono tra voi. Di giorno se ne parla e si vota. Uno di voi fa il narratore.',
  min: MIN_PLAYERS,
  shelf: 'parole',
  testa: 2,
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
