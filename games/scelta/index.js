// La votazione: per la console è una stanza come i giochi, ma non sta negli scaffali.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Vote } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

function start(nsp, ctx) {
  const game = new Vote({ games: ctx.platform.list, play: ctx.platform.switchTo });

  const status = () => {
    if (game.phase === 'chosen') return `avete scelto ${game.result.title}`;
    const n = game.players.size;
    return n ? `${game.voted() === 1 ? 'ha' : 'hanno'} scelto ${game.voted()} su ${n}` : 'non è ancora entrato nessuno';
  };

  const actions = {
    choose: (p, a) => game.choose(p, a.gameId),
    close: (p) => game.close(p),
  };

  return openRoom(nsp, { game, actions, status, ...ctx });
}

export default {
  id: 'scelta',
  title: 'Scegliete insieme',
  tagline: 'Ognuno sceglie dal suo telefono. Si gioca al più votato.',
  description: 'La TV mostra i voti in diretta. Se due giochi finiscono pari, decide la sorte.',
  shelf: 'scelta',
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
