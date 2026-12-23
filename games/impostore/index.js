// Collega le regole de "L'impostore" alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game, MAX_PLAYERS, MIN_PLAYERS } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

const PHASES = {
  lobby: 'sala d’attesa',
  cards: 'si guardano le carte',
  clues: 'si danno gli indizi',
  talk: 'si discute',
  vote: 'si vota',
  guess: 'l’impostore prova a indovinare',
  reveal: 'impostore svelato',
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
    setSettings: (p, a) => game.setSettings(p, { clueRounds: a.clueRounds, talkSec: a.talkSec, hint: a.hint, impostors: a.impostors }),
    startRound: (p) => game.startRound(p),
    sawCard: (p) => game.sawCard(p),
    saidClue: (p) => game.saidClue(p),
    readyToVote: (p) => game.readyToVote(p),
    advance: (p, a) => game.advance(p, { phase: a.phase, turn: a.turn }),
    vote: (p, a) => game.vote(p, a.picks),
    guess: (p, a) => game.guess(p, a.text),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'impostore',
  title: "L'impostore",
  tagline: 'Tutti sanno la parola. Tranne uno.',
  description: 'Un indizio a testa, a voce, poi si vota. L’impostore fa finta di sapere, gli altri lo smascherano.',
  meta: [`${MIN_PLAYERS}–${MAX_PLAYERS} giocatori`, 'Individuale'],
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
