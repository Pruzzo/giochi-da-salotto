// Collega le regole di "Parole in catena" alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

// Le catene già uscite: restano finché il server è acceso, anche passando a un altro gioco e tornando.
const seen = new Set();

const PHASES = {
  lobby: 'sala d’attesa',
  play: 'si indovina',
  between: 'catena finita',
  final: 'partita finita',
};

function start(nsp, ctx) {
  const game = new Game({ seen });

  const status = () => {
    const players = game.players.size;
    const who = players === 1 ? '1 giocatore' : `${players} giocatori`;
    const turn = game.round > 0 ? `catena ${game.round} di ${game.count}, ` : '';
    return `${turn}${PHASES[game.phase]}, ${who}`;
  };

  const actions = {
    setSettings: (p, a) => game.setSettings(p, { count: a.count, level: a.level }),
    start: (p) => game.start(p),
    answer: (p, a) => game.answer(p, a.text, a.n),
    next: (p) => game.next(p),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'catena',
  title: 'Parole in catena',
  tagline: 'Una parola tira l’altra.',
  description: 'Sette parole legate tra loro: vedi la prima e l’ultima, indovini quelle in mezzo. Prima rispondi, più punti prendi.',
  shelf: 'parole',
  testa: 1,
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
