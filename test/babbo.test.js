import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GIFTS, Game, GameError, HELP, HOUSES, ITEMS, LEVELS, LEVEL_IDS, WINDOWS, makeWorld, pawnPrice, periodOf, stallPrices,
} from '../games/babbo-natale/game.js';

function setup(names = ['Anna', 'Bruno'], { level = 'facile' } = {}) {
  const timers = [];
  let clock = 1000;
  const game = new Game({
    random: () => 0.37,
    now: () => clock,
    setTimer: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
  });
  const players = names.map((name, i) => {
    const p = game.join({ name, admin: i === 0 });
    game.connect(p);
    return p;
  });
  game.setSettings(players[0], { level });
  const fire = (t = timers[0]) => { timers.splice(timers.indexOf(t), 1); clock += t.ms; t.fn(); };
  return { game, players, timers, fire };
}

test('il mondo dipende solo dal seme e rispetta la difficoltà', () => {
  for (const level of LEVEL_IDS) {
    for (let seed = 1; seed < 200; seed += 1) {
      const w = makeWorld(seed, level);
      assert.deepEqual(w, makeWorld(seed, level));
      const L = LEVELS[level];
      assert.equal(w.list.length, L.list);
      assert.equal(new Set(w.list).size, L.list);
      assert.equal(w.cities.length, L.cities);
      w.cities.forEach((c, i) => assert.equal(c.places.length, L.places[i]));
      assert.ok(w.cities[0].places.some((p) => p.kind === 'bancarella'), 'si parte da una città con una bancarella');
      const places = w.cities.flatMap((c) => c.places);
      assert.equal(places.filter((p) => p.kind === 'osteria').length, 1);
      assert.equal(places.filter((p) => p.kind === 'pegni').length, 1);
      for (const id of w.list) assert.ok(places.some((p) => p.items?.includes(id)), `${id} si trova da qualche parte`);
      for (const p of places.filter((q) => q.items)) {
        assert.equal(p.items.length, 4);
        assert.equal(new Set(p.items).size, 4);
      }
      assert.notEqual(w.babbo.city, 0);
      const both = w.houses.flatMap((row, c) => row.map((h, i) => ({ c, i, both: h.reindeer && h.steps }))).filter((x) => x.both);
      assert.deepEqual(both.map(({ c, i }) => [c, i]), [[w.babbo.city, w.babbo.house]], 'solo la sua casa ha renna e impronte');
      assert.ok(w.houses[w.babbo.city][w.babbo.house].lit[w.babbo.window], 'la sua finestra è accesa');
    }
  }
});

test('in ogni bancarella un oggetto vale il doppio e uno la metà', () => {
  const items = ['giradischi', 'trenino', 'panettone', 'torrone'];
  for (let period = 0; period < 30; period += 1) {
    const offers = stallPrices(42, 3, period, items);
    assert.equal(offers.filter((o) => o.trend === 'alto').length, 1);
    assert.equal(offers.filter((o) => o.trend === 'basso').length, 1);
    for (const o of offers) {
      const v = ITEMS.get(o.id).value;
      assert.equal(o.price, o.trend === 'alto' ? v * 2 : o.trend === 'basso' ? Math.ceil(v / 2) : v);
    }
  }
  assert.deepEqual(stallPrices(42, 3, 5, items), stallPrices(42, 3, 5, items));
  assert.equal(periodOf(1), 0);
  assert.equal(periodOf(2), 0);
  assert.equal(periodOf(3), 1);
});

test('partita completa: lista, case, Babbo Natale', () => {
  const { game, players: [anna, bruno] } = setup();
  assert.throws(() => game.startGame(bruno), GameError);
  game.startGame(anna);
  assert.equal(game.phase, 'playing');
  const b = game.boards.get(anna.id);
  assert.equal(b.money, 25);

  // La lista si compra a forza: soldi infiniti, si va dove serve.
  b.money = 10_000;
  for (const id of game.world.list) {
    const c = game.world.cities.findIndex((city) => city.places.some((p) => p.items?.includes(id)));
    if (b.city !== c) game.endTurn(anna, { city: c });
    const place = game.world.cities[c].places.findIndex((p) => p.items?.includes(id));
    game.buy(anna, { place, item: id });
  }
  assert.equal(b.stage, 'houses');
  assert.throws(() => game.buy(anna, { place: 0, item: game.world.list[0] }), GameError);

  const { babbo } = game.world;
  if (b.city !== babbo.city) game.endTurn(anna, { city: babbo.city });
  const wrong = (babbo.window + 1) % WINDOWS;
  const before = b.turn;
  assert.deepEqual(game.openWindow(anna, { house: babbo.house, window: wrong }), { found: false });
  assert.equal(b.turn, before + 1);
  assert.throws(() => game.openWindow(anna, { house: babbo.house, window: wrong }), GameError);
  assert.deepEqual(game.openWindow(anna, { house: babbo.house, window: babbo.window }), { found: true });
  assert.equal(b.stage, 'done');
  assert.equal(b.rank, 1);
  assert.equal(game.phase, 'playing', 'Bruno sta ancora giocando');
  assert.equal(game.totals().get(anna.id), 1000 - b.turn);

  const tv = game.view({ role: 'tv' });
  assert.equal(tv.players[0].found.length, 4);
  assert.equal(tv.players[0].place, 1);
  assert.equal(tv.babbo, null);

  game.leave(bruno);
  assert.equal(game.phase, 'final');
  assert.equal(game.view({ role: 'tv' }).babbo.city, game.world.cities[babbo.city].name);
});

test('comprare, vendere, pegni, osteria e stazione', () => {
  const { game, players: [anna] } = setup(['Anna'], { level: 'media' });
  game.startGame(anna);
  const b = game.boards.get(anna.id);
  const w = game.world;
  const stall = w.cities[0].places.findIndex((p) => p.kind === 'bancarella');
  const offers = game.pricesAt(b, 0, stall);
  const cheap = [...offers].sort((x, y) => x.price - y.price)[0];
  game.buy(anna, { place: stall, item: cheap.id });
  assert.equal(b.money, 40 - cheap.price);
  assert.equal(b.inv[cheap.id], 1);
  game.sell(anna, { place: stall, item: cheap.id });
  assert.equal(b.money, 40);
  assert.throws(() => game.sell(anna, { place: stall, item: cheap.id }), GameError);
  b.money = 3;
  const dear = offers.find((o) => o.price > 3);
  assert.throws(() => game.buy(anna, { place: stall, item: dear.id }), /monete/);
  b.money = 100;

  const find = (kind) => {
    const c = w.cities.findIndex((city) => city.places.some((p) => p.kind === kind));
    return { c, place: w.cities[c].places.findIndex((p) => p.kind === kind) };
  };
  const pawn = find('pegni');
  b.inv.giradischi = 1;
  game.endTurn(anna, { city: pawn.c });
  game.sell(anna, { place: pawn.place, item: 'giradischi' });
  assert.equal(b.money, 100 + pawnPrice('giradischi'));

  const inn = find('osteria');
  game.endTurn(anna, { city: inn.c });
  game.hint(anna, { place: inn.place });
  game.hint(anna, { place: inn.place });
  assert.throws(() => game.hint(anna, { place: inn.place }), GameError);
  const you = game.view({ role: 'player', player: anna }).you;
  assert.equal(you.hints.length, 2);
  assert.match(you.hints[0], new RegExp(w.cities[w.babbo.city].name));

  const station = find('stazione');
  game.endTurn(anna, { city: station.c });
  const turn = b.turn;
  const dest = (station.c + 1) % w.cities.length;
  game.train(anna, { place: station.place, city: dest });
  assert.equal(b.city, dest);
  assert.equal(b.turn, turn, 'il treno non costa un turno');
});

test('il tempo del turno: scade, si resta, e chi è sparito non perde turni', () => {
  const { game, players: [anna, bruno], timers, fire } = setup();
  game.setSettings(anna, { turnSec: 10 });
  game.startGame(anna);
  assert.equal(timers.length, 2);
  assert.ok(timers.every((t) => t.ms === 10_000));
  const a = game.boards.get(anna.id);
  fire(timers[0]);
  assert.equal(a.turn, 2);
  assert.equal(a.city, 0);

  // Bruno chiude il telefono: il suo turno si ferma finché non torna.
  const bb = game.boards.get(bruno.id);
  game.disconnect(bruno);
  fire(timers[0]); // il timer di Bruno, partito insieme a quello di Anna
  assert.equal(bb.turn, 1);
  assert.ok(bb.paused);
  game.connect(bruno);
  assert.ok(!bb.paused);
  assert.ok(bb.deadline > 0);
});

test('chi resta al verde e senza niente da vendere riceve qualche moneta', () => {
  const { game, players: [anna] } = setup(['Anna']);
  game.startGame(anna);
  const b = game.boards.get(anna.id);
  b.money = 1;
  game.endTurn(anna, { city: 0 });
  assert.equal(b.money, 1 + HELP);
  b.money = 0;
  b.inv.torrone = 1;
  game.endTurn(anna, { city: 0 });
  assert.equal(b.money, 0, 'il torrone si può vendere');
});

test('chi entra a partita iniziata guarda e basta', () => {
  const { game, players: [anna] } = setup();
  game.startGame(anna);
  const carla = game.join({ name: 'Carla' });
  game.connect(carla);
  assert.throws(() => game.endTurn(carla, { city: 1 }), /partita iniziata/);
  assert.equal(game.view({ role: 'player', player: carla }).you.playing, false);
});

// Un giocatore automatico che conosce i prezzi di tutte le città e compra al massimo 5 pezzi
// alla volta, come chi tocca lo schermo: se lui non finisce in fretta, i numeri sono sbagliati.
function autoplay(seed, level) {
  const { game, players: [anna] } = setup(['Anna'], { level });
  game.random = () => seed / 1000;
  game.startGame(anna);
  const b = game.boards.get(anna.id);
  const w = game.world;
  const need = (id) => w.list.includes(id) && !(b.inv[id] > 0);
  const stallsOf = (c) => w.cities[c].places.map((p, i) => ({ p, i })).filter(({ p }) => p.kind === 'bancarella');
  for (let guard = 0; guard < 200 && b.stage === 'market'; guard += 1) {
    for (const { i } of stallsOf(b.city)) {
      for (const o of game.pricesAt(b, b.city, i)) {
        if (b.inv[o.id] > 0 && !w.list.includes(o.id) && o.trend !== 'basso') {
          while (b.inv[o.id] > 0) game.sell(anna, { place: i, item: o.id });
        }
      }
    }
    for (const { i } of stallsOf(b.city)) {
      for (const o of game.pricesAt(b, b.city, i)) {
        const last = w.list.filter(need).length === 1;
        if (need(o.id) && b.money >= o.price + (last ? 0 : 3) && b.stage === 'market') game.buy(anna, { place: i, item: o.id });
      }
    }
    if (b.stage !== 'market') break;
    for (const { i } of stallsOf(b.city)) {
      for (const o of game.pricesAt(b, b.city, i)) {
        if (o.trend === 'basso' && !w.list.includes(o.id)) {
          for (let k = 0; k < 5 && b.money >= o.price; k += 1) game.buy(anna, { place: i, item: o.id });
        }
      }
    }
    // Dove andare: dove vendo meglio quello che ho, o dove c'è un regalo che posso permettermi.
    const next = { ...b, turn: b.turn + 1 };
    let best = b.city;
    let score = -1;
    w.cities.forEach((_, c) => {
      let s = 0;
      for (const { i } of stallsOf(c)) {
        for (const o of game.pricesAt(next, c, i)) {
          if (o.trend === 'alto' && b.inv[o.id] > 0 && !w.list.includes(o.id)) s += o.price * b.inv[o.id];
          if (need(o.id) && b.money >= o.price) s += 100;
        }
      }
      if (s > score) { score = s; best = c; }
    });
    game.endTurn(anna, { city: best });
  }
  return { done: b.stage !== 'market', turns: b.turn };
}

test('con un po\' di commercio la lista si finisce', () => {
  for (const level of LEVEL_IDS) {
    const runs = Array.from({ length: 40 }, (_, i) => autoplay(i * 23 + 7, level));
    const done = runs.filter((r) => r.done);
    const avg = done.reduce((a, r) => a + r.turns, 0) / done.length;
    assert.equal(done.length, 40, `${level}: finite ${done.length} su 40`);
    assert.ok(avg < 25, `${level}: in media ${avg.toFixed(1)} turni`);
  }
});

test('i regali sono 12 e la lista più lunga è 8', () => {
  assert.equal(GIFTS.length, 12);
  assert.equal(Math.max(...Object.values(LEVELS).map((l) => l.list)), 8);
  assert.equal(HOUSES * WINDOWS, 12);
});
