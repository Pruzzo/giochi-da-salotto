// Collega le regole di "Babbo Natale si è perso" alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game, MAX_PLAYERS } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

function start(nsp, ctx) {
  const game = new Game();

  const status = () => {
    const players = game.players.size;
    const who = players === 1 ? '1 giocatore' : `${players} giocatori`;
    if (game.phase === 'lobby') return `in attesa dei giocatori, ${who}`;
    if (game.phase === 'final') return `partita finita, ${who}`;
    const done = [...game.boards.values()].filter((b) => b.stage === 'done').length;
    return done ? `turno ${game.turn}, ${done} su ${game.boards.size} hanno trovato Babbo Natale` : `turno ${game.turn}, si cercano i regali, ${who}`;
  };

  const actions = {
    setSettings: (p, a) => game.setSettings(p, { level: a.level, turnSec: a.turnSec }),
    startGame: (p) => game.startGame(p),
    buy: (p, a) => game.buy(p, { place: a.place, item: a.item }),
    sell: (p, a) => game.sell(p, { place: a.place, item: a.item }),
    hint: (p, a) => game.hint(p, { place: a.place }),
    train: (p, a) => game.train(p, { place: a.place, city: a.city }),
    travel: (p, a) => game.travel(p, { city: a.city }),
    openWindow: (p, a) => game.openWindow(p, { house: a.house, window: a.window }),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'babbo-natale',
  title: 'Babbo Natale si è perso',
  tagline: 'I regali sono sparsi per mezza Italia. Lui pure.',
  description: 'Compra e rivendi tra le città finché non hai tutti i regali della lista, poi apri le finestre giuste. Vince chi lo trova presto e con più monete.',
  meta: [`1–${MAX_PLAYERS} giocatori`, 'Individuale'],
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
