import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REVEAL_MS, Vote } from '../games/scelta/game.js';
import vote from '../games/scelta/index.js';
import games from '../games/index.js';
import { blockedBy, Platform } from '../server/platform.js';

/** Una votazione con tre giochi: il terzo si gioca solo in numero pari. */
function setup(names = ['Anna', 'Bruno', 'Carla'], random = () => 0) {
  const played = [];
  const timers = [];
  const all = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C', shelf: 'coppia' }];
  const game = new Vote({
    games: () => all.map((g) => ({ ...g, blocked: blockedBy(g, game.players.size) })),
    play: (id) => played.push(id),
    random, setTimer: (fn, ms) => { timers.push({ fn, ms }); return fn; }, clearTimer() {},
  });
  const enter = (name, admin) => { const p = game.join({ name, admin }); game.connect(p); return p; };
  return { game, played, timers, enter, players: names.map((n, i) => enter(n, i === 0)) };
}

test('vince il gioco con più voti, e si parte dopo averlo mostrato', () => {
  const { game, played, timers, players: [anna, bruno, carla] } = setup();
  game.choose(anna, 'a');
  game.choose(bruno, 'b');
  game.choose(carla, 'b');
  game.close(anna);
  const { result, phase } = game.view({ role: 'tv' });
  assert.equal(phase, 'chosen');
  assert.deepEqual([result.id, result.votes, result.total, result.tied], ['b', 2, 3, []]);
  assert.deepEqual(played, []);
  assert.equal(timers[0].ms, REVEAL_MS);
  timers[0].fn();
  assert.deepEqual(played, ['b']);
});

test('si cambia idea: conta solo l\'ultima scelta', () => {
  const { game, players: [anna] } = setup();
  game.choose(anna, 'a');
  game.choose(anna, 'b');
  const view = game.view({ role: 'player', player: anna });
  assert.equal(view.voted, 1);
  assert.equal(view.you.choice, 'b');
  assert.deepEqual(view.options.map((g) => g.voters), [[], ['Anna'], []]);
});

test('in parità decide la sorte, tra i soli giochi in testa', () => {
  for (const [random, winner] of [[0, 'a'], [0.99, 'b']]) {
    const { game, players: [anna, bruno] } = setup(['Anna', 'Bruno'], () => random);
    game.choose(anna, 'a');
    game.choose(bruno, 'b');
    game.close(anna);
    assert.equal(game.result.id, winner);
    assert.deepEqual(game.result.tied, ['A', 'B']);
  }
});

test('chiude solo il master, e solo se qualcuno ha scelto', () => {
  const { game, players: [anna, bruno] } = setup();
  assert.throws(() => game.close(anna), /Nessuno ha ancora scelto/);
  game.choose(bruno, 'a');
  assert.throws(() => game.close(bruno), /Solo il master/);
  game.close(anna);
  assert.throws(() => game.choose(bruno, 'b'), /non è disponibile/);
});

test('un gioco spento non si sceglie; i voti già dati tornano validi se si riaccende', () => {
  const { game, enter, players: [anna, bruno, carla] } = setup();
  assert.throws(() => game.choose(anna, 'c'), /numero pari/);
  assert.throws(() => game.choose(anna, 'zzz'), /non c'è/);
  const dario = enter('Dario');
  game.choose(anna, 'c');
  assert.equal(game.voted(), 1);
  game.leave(dario);
  assert.equal(game.voted(), 0);
  assert.throws(() => game.close(anna), /Nessuno/);
  game.choose(carla, 'a');
  game.leave(carla); // chi esce porta via il suo voto
  assert.equal(game.voted(), 1);
  assert.deepEqual(game.options().map((g) => g.voters.length), [0, 0, 1]);
  assert.ok(bruno);
});

test('se il gioco scelto si spegne prima di partire, si torna a scegliere', () => {
  const { game, played, timers, enter, players: [anna] } = setup(['Anna', 'Bruno']);
  game.choose(anna, 'c');
  game.close(anna);
  enter('Carla');
  timers[0].fn();
  assert.deepEqual(played, []);
  assert.equal(game.phase, 'lobby');
  assert.equal(game.notice, 'Niente C. Siete in 3: serve un numero pari.');
});

test('la console mostra la votazione a parte, non tra i giochi', () => {
  const platform = new Platform(games, { vote, launch: () => ({ status: () => 'hanno scelto 2 su 3', players: () => 3, destroy() {} }) });
  assert.equal(platform.view().games.length, games.length);
  assert.equal(platform.view().vote.status, null);
  platform.select('scelta');
  assert.equal(platform.view().vote.status, 'hanno scelto 2 su 3');
  assert.equal(platform.view().games.some((g) => g.status), false);
  assert.throws(() => platform.switchTo('bomba'), /numero pari/);
  platform.switchTo('anagrammi');
  assert.equal(platform.view().activeId, 'anagrammi');
});

test('la votazione accesa davvero legge i giochi dalla console e dice quanti hanno scelto', () => {
  const nsp = { name: '/scelta', sockets: new Map(), on() {}, off() {}, disconnectSockets() {} };
  const platform = new Platform(games, {
    vote,
    launch: (game) => game.start(nsp, { joinUrl: '', onStatus() {}, platform: { vote: vote.id, list: () => platform.list(), switchTo: (id) => platform.switchTo(id) } }),
  });
  platform.select('scelta');
  assert.equal(platform.view().vote.status, 'non è ancora entrato nessuno');
  platform.close();
});
