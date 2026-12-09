import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COUNTDOWN_MS, DRIVE_LIMIT_MS, Game, GameError, MIN_LAP_MS, TRACKS, pointsForPlace, rank,
} from '../games/cronoscalata/game.js';

const TRACK_A = { id: 'a', nome: 'Salita A', citta: 'Genova', lunghezza: 2000, dislivello: 100, traccia: [[0, 0], [10, 10]] };
const TRACK_B = { id: 'b', nome: 'Salita B', citta: 'Genova', lunghezza: 1500, dislivello: 60, traccia: [[0, 0], [5, 5]] };

function setup(names = ['Anna', 'Bruno']) {
  const timers = [];
  let clock = 1000;
  const game = new Game({
    tracks: [TRACK_A, TRACK_B],
    now: () => clock,
    setTimer: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
  });
  const players = names.map((name, i) => {
    const p = game.join({ name, admin: i === 0 });
    game.connect(p);
    return p;
  });
  const fire = () => { const t = timers.shift(); clock += t.ms; t.fn(); };
  const tick = (ms) => { clock += ms; };
  const toDrive = () => {
    game.startRound(players[0]);
    while (game.phase !== 'drive') fire();
  };
  return { game, players, fire, tick, toDrive, timers };
}

test('i tracciati veri: ognuno ha nome, lunghezza, dislivello e la traccia per la TV', () => {
  assert.ok(TRACKS.length >= 3);
  for (const t of TRACKS) {
    assert.ok(t.id && t.nome && t.citta);
    assert.ok(t.lunghezza > 500 && t.dislivello > 0);
    assert.ok(t.traccia.length >= 2);
  }
});

test('classifica: tempo più basso primo, pari merito allo stesso posto, chi non arriva senza posto', () => {
  const rows = rank([{ id: 'a', timeMs: 90000 }, { id: 'b', timeMs: null }, { id: 'c', timeMs: 80000 }, { id: 'd', timeMs: 90000 }]);
  assert.deepEqual(rows.map((r) => [r.id, r.place]), [['c', 1], ['a', 2], ['d', 2], ['b', null]]);
  assert.equal(pointsForPlace(1), 10);
  assert.equal(pointsForPlace(9), 1);
});

test('la strada si sceglie solo in sala d\'attesa e solo dal master', () => {
  const { game, players } = setup();
  assert.equal(game.trackId, 'a');
  assert.throws(() => game.setTrack(players[1], 'b'), GameError);
  assert.throws(() => game.setTrack(players[0], 'x'), GameError);
  game.setTrack(players[0], 'b');
  assert.equal(game.track.nome, 'Salita B');
  game.startRound(players[0]);
  assert.throws(() => game.setTrack(players[0], 'a'), GameError);
});

test('un giro: conto alla rovescia, guida, arrivi, tempi e classifica dei migliori', () => {
  const { game, players, fire, tick, toDrive } = setup();
  game.startRound(players[0]);
  assert.equal(game.phase, 'countdown');
  assert.equal(game.view({ role: 'tv' }).remainingMs, COUNTDOWN_MS);
  fire();
  assert.equal(game.phase, 'drive');
  // troppo presto per un giro vero
  assert.throws(() => game.finish(players[0]), GameError);
  tick(70000);
  game.progress(players[1], 900);
  assert.equal(game.view({ role: 'tv' }).players.find((p) => p.id === players[1].id).s, 900);
  const res = game.finish(players[0]);
  assert.deepEqual(res, { timeMs: 70000, best: true });
  assert.throws(() => game.finish(players[0]), GameError);
  assert.equal(game.phase, 'drive');
  tick(5000);
  game.finish(players[1]);
  assert.equal(game.phase, 'reveal');
  const v = game.view({ role: 'player', player: players[1] });
  assert.equal(v.you.best, 75000);
  assert.deepEqual(v.players.map((p) => [p.name, p.place, p.result.timeMs]), [['Anna', 1, 70000], ['Bruno', 2, 75000]]);

  // secondo giro: Bruno migliora e passa davanti; il migliore di Anna resta
  toDrive();
  tick(65000);
  assert.deepEqual(game.finish(players[1]), { timeMs: 65000, best: true });
  tick(20000);
  assert.deepEqual(game.finish(players[0]), { timeMs: 85000, best: false });
  const after = game.view({ role: 'tv' });
  assert.deepEqual(after.players.map((p) => [p.name, p.best, p.place]), [['Anna', 70000, 2], ['Bruno', 65000, 1]]);
  assert.equal(game.totals().get(players[1].id), 10);
  assert.equal(game.totals().get(players[0].id), 8);
  game.endGame(players[0]);
  assert.equal(game.phase, 'final');
});

test('il giro finisce quando arrivano tutti i presenti, allo scadere, o quando il master ferma il tempo', () => {
  const { game, players, fire, tick, toDrive } = setup(['Anna', 'Bruno', 'Carla']);
  toDrive();
  tick(MIN_LAP_MS + 1);
  game.finish(players[0]);
  game.disconnect(players[2]); // Carla se ne va: non si aspetta lei
  assert.equal(game.phase, 'drive');
  game.finish(players[1]);
  assert.equal(game.phase, 'reveal');
  assert.equal(game.view({ role: 'tv' }).players.find((p) => p.name === 'Carla').result.timeMs, null);

  toDrive(); // Carla è offline: corrono in due
  assert.equal(game.sheets.size, 2);
  fire(); // scade il tempo
  assert.equal(game.phase, 'reveal');

  toDrive();
  assert.throws(() => game.stopRound(players[1]), GameError);
  game.stopRound(players[0]);
  assert.equal(game.phase, 'reveal');
  assert.equal(DRIVE_LIMIT_MS, 8 * 60 * 1000);
});

test('chi entra a giro partito aspetta; chi si riconnette ritrova dove era arrivato', () => {
  const { game, players, toDrive } = setup();
  toDrive();
  const late = game.join({ name: 'Dario' });
  game.connect(late);
  assert.throws(() => game.progress(late, 100), GameError);
  assert.equal(game.view({ role: 'player', player: late }).you.racing, false);
  game.progress(players[1], 1234.6);
  game.disconnect(players[1]);
  game.connect(players[1]);
  assert.equal(game.view({ role: 'player', player: players[1] }).you.s, 1235);
  // valori strani non rompono niente
  game.progress(players[1], 'tanto');
  game.progress(players[1], 1e9);
  assert.equal(game.view({ role: 'player', player: players[1] }).you.s, 2000);
});

test('nuova partita: tempi azzerati, la strada si può cambiare', () => {
  const { game, players, tick, toDrive } = setup();
  toDrive();
  tick(60000);
  game.finish(players[0]);
  game.stopRound(players[0]);
  game.endGame(players[0]);
  game.newGame(players[0]);
  assert.equal(game.phase, 'lobby');
  assert.equal(game.best.size, 0);
  game.setTrack(players[0], 'b');
  assert.equal(game.trackId, 'b');
});

test('le auto della sala d\'attesa sono quelle del motore di prova', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../client-babylon/src/carChoice.ts', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('export const CARS'), src.indexOf('];', src.indexOf('export const CARS')));
  const babylon = [...block.matchAll(/\{ id: '([^']+)'/g)].map((m) => m[1]);
  const { AUTO } = await import('../games/cronoscalata/public/js/auto.js');
  assert.deepEqual(AUTO.map((a) => a.id), babylon);
});

test('le visuali della sala d\'attesa sono quelle del motore di prova', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../client-babylon/src/camera.ts', import.meta.url), 'utf8');
  const babylon = JSON.parse(src.match(/export const VIEWS: View\[\] = (\[[^\]]*\])/)[1].replaceAll("'", '"'));
  const key = src.match(/VIEW_KEY = '([^']+)'/)[1];
  const lobby = await readFile(new URL('../games/cronoscalata/public/js/auto.js', import.meta.url), 'utf8');
  const { VISUALI } = await import('../games/cronoscalata/public/js/auto.js');
  assert.deepEqual(VISUALI.map((v) => v.id), babylon);
  assert.ok(lobby.includes(`'${key}'`));
});
