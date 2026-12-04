// Collega le regole di "Cronoscalata" alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game, MAX_PLAYERS } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

const PHASES = {
  lobby: 'in attesa dei giocatori',
  countdown: 'conto alla rovescia',
  drive: 'in salita',
  reveal: 'tempi del giro',
  final: 'partita finita',
};

function start(nsp, ctx) {
  const game = new Game();

  const status = () => {
    const players = game.players.size;
    const who = players === 1 ? '1 giocatore' : `${players} giocatori`;
    const turn = game.round > 0 ? `giro ${game.round}, ` : '';
    return `${game.track?.nome ?? ''}: ${turn}${PHASES[game.phase]}, ${who}`;
  };

  const actions = {
    setTrack: (p, a) => game.setTrack(p, a.trackId),
    startRound: (p) => game.startRound(p),
    progress: (p, a) => game.progress(p, a.s),
    finish: (p) => game.finish(p),
    stopRound: (p) => game.stopRound(p),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'cronoscalata',
  title: 'Cronoscalata',
  tagline: 'Una salita vera di Genova. Vince il tempo.',
  description: 'Ognuno guida dal suo telefono su una strada che esiste davvero, curva per curva. Si fanno quanti giri si vuole: conta il tempo migliore.',
  meta: [`1–${MAX_PLAYERS} giocatori`, 'Individuale'],
  alpha: true, // ancora da provare a fondo: la console lo dice
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
