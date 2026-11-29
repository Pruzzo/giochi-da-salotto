// Collega le regole di "Esci dalla città" alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game, MAX_PLAYERS } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

const PHASES = {
  lobby: 'in attesa dei giocatori',
  map: 'la mappa sulla TV',
  countdown: 'conto alla rovescia',
  drive: 'in fuga',
  reveal: 'classifica del turno',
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
    setSettings: (p, a) => game.setSettings(p, { size: a.size, level: a.level }),
    startRound: (p) => game.startRound(p),
    trace: (p, a) => game.trace(p, a.points),
    caught: (p) => game.caught(p),
    peek: (p) => game.peek(p),
    escape: (p) => game.escape(p),
    stopRound: (p) => game.stopRound(p),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'esci-dalla-citta',
  title: 'Esci dalla città',
  tagline: 'Hai visto la mappa. Ora guidi tu.',
  description: 'La TV mostra la città per pochi secondi, poi sei al volante e l’uscita la trovi a memoria. Occhio alle volanti e ai posti di blocco.',
  meta: [`1–${MAX_PLAYERS} giocatori`, 'Individuale'],
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
