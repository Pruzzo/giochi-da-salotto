// Collega le regole di "Disegna e indovina" alla console.
// Per cambiare il nome del gioco: `title` qui sotto, TITLE in public/js/common.js, <title> in public/index.html.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { Game, MIN_PLAYERS } from './game.js';

const here = dirname(fileURLToPath(import.meta.url));

const PHASES = {
  lobby: 'sala d’attesa',
  pick: 'si sceglie la parola',
  draw: 'si disegna',
  reveal: 'parola svelata',
  final: 'partita finita',
};

export function start(nsp, ctx) {
  const game = new Game();

  const status = () => {
    const players = game.players.size;
    const who = players === 1 ? '1 giocatore' : `${players} giocatori`;
    const turn = game.round > 0 ? `disegno ${game.round}, ` : '';
    return `${turn}${PHASES[game.phase]}, ${who}`;
  };

  const actions = {
    setSettings: (p, a) => game.setSettings(p, { laps: a.laps, mode: a.mode }),
    startGame: (p) => game.startGame(p),
    pick: (p, a) => game.pick(p, a.index),
    ink: (p, a) => game.ink(p, { round: a.round, from: a.from, ops: a.ops }),
    guess: (p, a) => game.guess(p, { round: a.round, text: a.text }),
    skip: (p, a) => game.skip(p, { round: a.round, phase: a.phase }),
    nextTurn: (p, a) => game.nextTurn(p, { round: a.round }),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };

  const room = openRoom(nsp, { game, actions, status, ...ctx });

  // I tratti viaggiano fuori dallo stato: alla TV arrivano solo le mosse nuove.
  // Chi si collega a metà, o ne ha persa una, chiede il disegno intero con 'ink:get'.
  game.onInk = (msg) => {
    for (const socket of nsp.sockets.values()) if (socket.data.role === 'tv') socket.emit('ink', msg);
  };
  const onConnection = (socket) => {
    socket.on('ink:get', (_msg, ack) => {
      if (typeof ack === 'function') ack(socket.data.role ? game.drawing(socket.data) : null);
    });
  };
  nsp.on('connection', onConnection);

  return {
    ...room,
    destroy() {
      nsp.off('connection', onConnection);
      game.onInk = () => {};
      room.destroy();
    },
  };
}

export default {
  id: 'disegno',
  title: 'Disegna e indovina',
  tagline: 'Uno disegna col dito, gli altri scrivono cos’è.',
  description: 'Il disegno nasce sulla TV mentre lo fai sul telefono. Prima indovini, più punti prendi; e chi disegna bene ne prende anche lui.',
  min: MIN_PLAYERS,
  shelf: 'parole',
  testa: 1,
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  start,
};
