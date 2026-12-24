// Collega le regole di "Non dirlo!" alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game, MIN_PLAYERS } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

const PHASES = {
  lobby: 'sala d’attesa',
  teams: 'si fanno le squadre',
  ready: 'sta per cominciare un turno',
  play: 'si spiega',
  recap: 'si contano le carte',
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
    setSettings: (p, a) => game.setSettings(p, { seconds: a.seconds, laps: a.laps, passes: a.passes }),
    start: (p) => game.start(p),
    pickTeam: (p, a) => game.pickTeam(p, a.teamId),
    shuffleTeams: (p) => game.shuffleTeams(p),
    begin: (p) => game.begin(p),
    skipExplainer: (p, a) => game.skipExplainer(p, a.playerId),
    go: (p) => game.go(p),
    guessed: (p, a) => game.guessed(p, a.n),
    pass: (p, a) => game.pass(p, a.n),
    buzz: (p, a) => game.buzz(p, a.n),
    stopTurn: (p) => game.stopTurn(p),
    undo: (p, a) => game.undo(p, { index: a.index, undone: a.undone }),
    next: (p) => game.next(p),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'non-dirlo',
  title: 'Non dirlo!',
  tagline: 'Spiegala senza dire quelle parole.',
  description: 'Due squadre. Fai indovinare la parola ai tuoi senza usare le cinque vietate: gli avversari hanno il dito sul tasto.',
  min: MIN_PLAYERS,
  shelf: 'parole',
  testa: 1,
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
