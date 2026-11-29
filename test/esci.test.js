import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COUNTDOWN_MS, DRIVE_LIMIT_MS, Game, GameError, pointsForPlace, scoreRound,
} from '../games/esci-dalla-citta/game.js';
import { BLOCK, BUILDING, City, LEVELS, SIGNS, SIZES, edgeKey, nodeCenter } from '../games/esci-dalla-citta/public/js/city.js';

function setup(names = ['Anna', 'Bruno']) {
  const timers = [];
  let clock = 1000;
  let seed = 0.37;
  const game = new Game({
    random: () => { seed = (seed * 9301 + 49297) % 233280 / 233280; return seed; },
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
  return { game, players, fire, tick, toDrive };
}

const cities = function* () {
  for (const size of Object.keys(SIZES)) {
    for (const level of Object.keys(LEVELS)) {
      for (let seed = 1; seed < 40; seed += 1) yield new City(seed, { size, level });
    }
  }
};

test('la città: stessa dal seme, uscita sempre raggiungibile anche con i posti di blocco', () => {
  for (const c of cities()) {
    const again = new City(c.seed, { size: c.size, level: c.level });
    assert.deepEqual([...again.tiles], [...c.tiles]);
    const exit = `${c.exit.i},${c.exit.j}`;
    assert.ok(c.distances([c.start.i, c.start.j]).has(exit), 'uscita irraggiungibile');
    assert.equal(c.blocked.size, LEVELS[c.level].blocks);
    // tutti gli incroci sono collegati, senza contare i posti di blocco
    assert.equal(c.distances([0, 0], { blocks: false }).size, c.n * c.n);
    // l'uscita è sul bordo, lontana almeno quattro incroci
    assert.ok(c.distances([c.start.i, c.start.j], { blocks: false }).get(exit) >= 4);
  }
  const a = new City(7, { size: 'grande', level: 'difficile' });
  const b = new City(7, { size: 'grande', level: 'difficile' });
  assert.deepEqual([...a.tiles], [...b.tiles]);
  assert.deepEqual(a.policeAt(42.5), b.policeAt(42.5));
});

test('la città: il primo posto di blocco chiude la strada più corta', () => {
  let longer = 0;
  for (const c of cities()) {
    if (!c.blocked.size) continue;
    const start = [c.start.i, c.start.j];
    const exit = `${c.exit.i},${c.exit.j}`;
    const free = c.distances(start, { blocks: false }).get(exit);
    const real = c.distances(start).get(exit);
    assert.ok(real >= free);
    if (real > free) longer += 1;
  }
  assert.ok(longer > 0);
});

test('la città: caselle, insegne, partenza e uscita', () => {
  for (const c of cities()) {
    const [sx, sy] = nodeCenter(c.start.i, c.start.j);
    assert.equal(c.tile(sx, sy), 0);
    // si esce solo dall'uscita: il bordo è tutto palazzi tranne lì
    const gaps = [];
    for (let k = 0; k < c.w; k += 1) {
      for (const [x, y] of [[k, 0], [k, c.h - 1], [0, k], [c.w - 1, k]]) if (c.tile(x, y) === 0) gaps.push(`${x},${y}`);
    }
    assert.equal(new Set(gaps).size, 2, 'il bordo deve avere un solo varco largo due caselle');
    const [ex, ey] = c.exitPoint();
    assert.equal(c.tile(ex, ey), 0);
    // le insegne stanno su palazzi, tutte diverse
    for (const s of c.signs) assert.equal(c.tile(s.tx, s.ty), BUILDING);
    assert.equal(new Set(c.signs.map((s) => s.kind)).size, c.signs.length);
    assert.ok(c.signs.length >= 5 && c.signs.length <= SIGNS.length);
    // i posti di blocco sono in mezzo alle strade
    let blocks = 0;
    for (const t of c.tiles) if (t === BLOCK) blocks += 1;
    assert.equal(blocks, c.blocked.size * 2);
    // le volanti stanno sulle strade e non passano dai posti di blocco
    for (let t = 0; t < 180; t += 0.7) {
      for (const p of c.policeAt(t)) assert.equal(c.tile(p.x, p.y), 0, `volante fuori strada al secondo ${t}`);
    }
    assert.equal(c.police.length, LEVELS[c.level].police);
  }
});

test('edgeKey è uguale nei due versi', () => {
  assert.equal(edgeKey(2, 3, 0), edgeKey(3, 3, 2));
  assert.equal(edgeKey(2, 3, 1), edgeKey(2, 4, 3));
});

test('punti per posizione: conta solo il tempo, chi resta in città prende 0', () => {
  assert.deepEqual([1, 2, 3, 8, 12].map(pointsForPlace), [10, 8, 6, 1, 1]);
  const rows = scoreRound([
    { id: 'a', doneMs: 50000, caught: 2 },
    { id: 'b', doneMs: 40000, caught: 0 },
    { id: 'c', doneMs: 50000, caught: 0 },
    { id: 'd', doneMs: null, caught: 1 },
  ]);
  assert.deepEqual(rows.map((r) => [r.id, r.place, r.points]), [['b', 1, 10], ['a', 2, 8], ['c', 2, 8], ['d', null, 0]]);
});

test('un turno: mappa, conto alla rovescia, fuga e classifica', () => {
  const { game, players: [anna, bruno], fire, tick } = setup();
  assert.throws(() => game.setSettings(bruno, { level: 'facile' }), GameError);
  assert.throws(() => game.setSettings(anna, { size: 'enorme' }), GameError);
  game.setSettings(anna, { size: 'piccola', level: 'difficile' });
  game.startRound(anna);
  assert.equal(game.phase, 'map');
  const tv = game.view({ role: 'tv' });
  assert.equal(tv.remainingMs, LEVELS.difficile.mapSec * 1000);
  assert.deepEqual(tv.city, { seed: game.seed, size: 'piccola', level: 'difficile' });
  assert.throws(() => game.escape(bruno), GameError);
  fire();
  assert.equal(game.phase, 'countdown');
  assert.equal(game.view({ role: 'tv' }).remainingMs, COUNTDOWN_MS);
  fire();
  assert.equal(game.phase, 'drive');

  game.trace(bruno, [[10.123, 11, 0.5], ['x', 1, 2], [9999, 1, 1]]);
  assert.deepEqual(game.view({ role: 'player', player: bruno }).you.last, [10.1, 11, 0.5]);
  // la strada fatta non si vede durante la fuga
  assert.equal(game.view({ role: 'tv' }).players[1].trace, null);

  game.caught(bruno);
  game.caught(bruno);
  assert.equal(game.view({ role: 'tv' }).players[1].caught, 2);
  // a Difficile la mappa non si rivede
  assert.throws(() => game.peek(bruno), GameError);

  tick(42000);
  assert.deepEqual(game.escape(bruno), { timeMs: 42000 });
  assert.throws(() => game.escape(bruno), GameError);
  assert.equal(game.phase, 'drive');
  tick(5000);
  game.escape(anna);
  assert.equal(game.phase, 'reveal');
  const end = game.view({ role: 'tv' });
  const [a, b] = end.players;
  assert.deepEqual([a.result.place, a.result.points, b.result.place, b.result.points, b.result.caught], [2, 8, 1, 10, 2]);
  assert.equal(b.trace.length, 1);
  assert.equal(game.totals().get(bruno.id), 10);
});

test('a Facile la mappa si rivede una volta', () => {
  const { game, players: [anna], toDrive } = setup(['Anna']);
  game.setSettings(anna, { level: 'facile' });
  toDrive();
  assert.equal(game.view({ role: 'player', player: anna }).you.peeksLeft, 1);
  game.peek(anna);
  assert.equal(game.view({ role: 'player', player: anna }).you.peeksLeft, 0);
  assert.throws(() => game.peek(anna), GameError);
});

test('il tempo scade: chi è ancora in città prende 0', () => {
  const { game, players: [anna, bruno], toDrive, fire } = setup();
  toDrive();
  game.escape(anna);
  fire();
  assert.equal(game.phase, 'reveal');
  const rows = game.history.get(1);
  assert.equal(rows.get(anna.id).points, 10);
  assert.equal(rows.get(bruno.id).points, 0);
  assert.equal(game.view({ role: 'tv' }).limitMs, DRIVE_LIMIT_MS);
});

test('chi arriva a turno iniziato aspetta, chi se ne va non blocca il turno', () => {
  const { game, players: [anna, bruno], toDrive } = setup();
  toDrive();
  const carla = game.join({ name: 'Carla' });
  game.connect(carla);
  assert.equal(game.view({ role: 'player', player: carla }).you.racing, false);
  assert.throws(() => game.escape(carla), GameError);
  game.escape(anna);
  game.disconnect(bruno);
  assert.equal(game.phase, 'reveal');
});
