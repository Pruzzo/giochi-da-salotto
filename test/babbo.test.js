import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GIFTS, Game, GameError, HELP, HOUSES, TURN_BONUS, TURN_PAR, ITEMS, LEVELS, LEVEL_IDS, WINDOWS, makeWorld, pawnPrice, periodOf, stallPrices,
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
  const fire = () => { const t = timers.shift(); clock += t.ms; t.fn(); };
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
        assert.ok(p.items.length >= 4 && p.items.length <= 6, `bancarella da ${p.items.length}`);
        assert.equal(new Set(p.items).size, p.items.length);
      }
      assert.notEqual(w.babbo.city, 0);
      const both = w.houses.flatMap((row, c) => row.map((h, i) => ({ c, i, both: h.reindeer && h.steps }))).filter((x) => x.both);
      assert.deepEqual(both.map(({ c, i }) => [c, i]), [[w.babbo.city, w.babbo.house]], 'solo la sua casa ha renna e impronte');
      assert.ok(w.houses[w.babbo.city][w.babbo.house].lit[w.babbo.window], 'la sua finestra è accesa');
    }
  }
});

test('le bancarelle trattano da 4 a 6 oggetti, non sempre lo stesso numero', () => {
  const sizes = new Set();
  for (let seed = 1; seed < 100; seed += 1) {
    for (const c of makeWorld(seed, 'media').cities) for (const p of c.places) if (p.items) sizes.add(p.items.length);
  }
  assert.deepEqual([...sizes].sort(), [4, 5, 6]);
});

test('in ogni bancarella un oggetto vale il doppio e uno la metà', () => {
  const items = ['chitarra', 'trenino', 'panettone', 'torrone'];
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


/** Porta il giocatore nella città c: se è già lì, passa da un'altra e torna. */
function goTo(game, player, c) {
  const b = game.boards.get(player.id);
  if (b.city === c) return;
  game.travel(player, { city: c });
  if (b.acted) game.endTurn(); // chi altro gioca non ha ancora chiuso: il tempo scade
}

test('partita completa: lista, case, Babbo Natale', () => {
  const { game, players: [anna, bruno] } = setup();
  assert.throws(() => game.startGame(bruno), GameError);
  game.startGame(anna);
  assert.equal(game.phase, 'playing');
  const b = game.boards.get(anna.id);
  assert.equal(b.money, 25);
  assert.equal(game.view({ role: 'player', player: anna }).you.houses, null, 'le case non si vedono durante il mercato');

  b.money = 10_000;
  for (const id of game.world.list) {
    const c = game.world.cities.findIndex((city) => city.places.some((p) => p.items?.includes(id)));
    goTo(game, anna, c);
    const place = game.world.cities[c].places.findIndex((p) => p.items?.includes(id));
    game.buy(anna, { place, item: id });
  }
  assert.equal(b.stage, 'houses');
  assert.equal(game.view({ role: 'player', player: anna }).you.houses.length, HOUSES);
  assert.throws(() => game.buy(anna, { place: 0, item: game.world.list[0] }), GameError);

  const { babbo } = game.world;
  goTo(game, anna, babbo.city);
  const wrong = (babbo.window + 1) % WINDOWS;
  const turn = game.turn;
  assert.deepEqual(game.openWindow(anna, { house: babbo.house, window: wrong }), { found: false });
  assert.ok(b.acted, 'una finestra per turno');
  assert.throws(() => game.openWindow(anna, { house: babbo.house, window: babbo.window }), /aspetta/);
  game.endTurn();
  assert.equal(game.turn, turn + 1);
  assert.equal(b.city, babbo.city, 'nel finale chi apre una finestra resta in città');
  assert.deepEqual(game.openWindow(anna, { house: babbo.house, window: babbo.window }), { found: true });
  assert.equal(b.stage, 'done');
  assert.equal(b.rank, 1);
  assert.equal(b.doneTurn, turn + 1);
  assert.equal(game.phase, 'playing', 'Bruno sta ancora giocando');
  assert.ok(game.totals().get(anna.id) > 0);
  assert.equal(game.totals().get(bruno.id), 0);

  const tv = game.view({ role: 'tv' });
  assert.equal(tv.players[0].found.length, 4);
  assert.equal(tv.players[0].place, 1);
  assert.equal(tv.babbo, null);

  game.leave(bruno);
  assert.equal(game.phase, 'final');
  assert.equal(game.view({ role: 'tv' }).babbo.city, game.world.cities[babbo.city].name);
});

test('i turni sono uguali per tutti: chi parte prima aspetta gli altri', () => {
  const { game, players: [anna, bruno], timers, fire } = setup(['Anna', 'Bruno', 'Carla']);
  const carla = [...game.players.values()][2];
  game.startGame(anna);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 30_000);
  assert.throws(() => game.travel(anna, { city: 0 }), /cambia città/);
  game.travel(anna, { city: 2 });
  assert.equal(game.turn, 1, 'Anna aspetta');
  assert.equal(game.boards.get(anna.id).city, 0, 'si arriva a fine turno');
  assert.throws(() => game.buy(anna, { place: 0, item: game.world.cities[0].places[0].items[0] }), /aspetta/);
  assert.equal(game.view({ role: 'tv' }).players[0].travelling, game.world.cities[2].name);
  game.travel(bruno, { city: 1 });
  assert.equal(game.turn, 1, 'manca Carla');

  // Carla non sceglie: il tempo scade e parte per la città successiva.
  fire();
  assert.equal(game.turn, 2);
  assert.equal(game.boards.get(anna.id).city, 2);
  assert.equal(game.boards.get(bruno.id).city, 1);
  assert.equal(game.boards.get(carla.id).city, 1);
  assert.equal(game.boards.get(carla.id).last, 'late');

  // Quando hanno scelto tutti il turno finisce subito, anche se qualcuno è disconnesso.
  game.disconnect(carla);
  game.travel(anna, { city: 0 });
  game.travel(bruno, { city: 0 });
  assert.equal(game.turn, 3);
  assert.equal(game.view({ role: 'tv' }).pricesChanged, true, 'al turno 3 cambiano i prezzi');
  assert.equal(game.boards.get(carla.id).city, 2, 'chi è sparito parte comunque');
});

test('comprare, vendere, pegni, osteria e stazione', () => {
  const { game, players: [anna] } = setup(['Anna'], { level: 'media' });
  game.startGame(anna);
  const b = game.boards.get(anna.id);
  const w = game.world;
  const stall = w.cities[0].places.findIndex((p) => p.kind === 'bancarella');
  const offers = game.pricesAt(0, stall);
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
  b.inv.chitarra = 1;
  goTo(game, anna, pawn.c);
  game.sell(anna, { place: pawn.place, item: 'chitarra' });
  assert.equal(b.money, 100 + pawnPrice('chitarra'));

  const inn = find('osteria');
  goTo(game, anna, inn.c);
  game.hint(anna, { place: inn.place });
  game.hint(anna, { place: inn.place });
  assert.throws(() => game.hint(anna, { place: inn.place }), GameError);
  const you = game.view({ role: 'player', player: anna }).you;
  assert.equal(you.hints.length, 2);
  assert.match(you.hints[0], new RegExp(w.cities[w.babbo.city].name));

  const station = find('stazione');
  goTo(game, anna, station.c);
  const turn = game.turn;
  const dest = (station.c + 1) % w.cities.length;
  game.train(anna, { place: station.place, city: dest });
  assert.equal(b.city, dest);
  assert.equal(game.turn, turn, 'il treno non chiude il turno');
});

test('chi resta al verde e senza niente da vendere riceve qualche moneta', () => {
  const { game, players: [anna] } = setup(['Anna']);
  game.startGame(anna);
  const b = game.boards.get(anna.id);
  b.money = 1;
  game.travel(anna, { city: 1 });
  assert.equal(b.money, 1 + HELP);
  assert.equal(b.last, 'help');
  b.money = 0;
  b.inv.torrone = 1;
  game.travel(anna, { city: 2 });
  assert.equal(b.money, 0, 'il torrone si può vendere');
});

test('chi entra a partita iniziata guarda e basta', () => {
  const { game, players: [anna] } = setup();
  game.startGame(anna);
  const carla = game.join({ name: 'Carla' });
  game.connect(carla);
  assert.throws(() => game.travel(carla, { city: 1 }), /partita iniziata/);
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
      for (const o of game.pricesAt(b.city, i)) {
        if (b.inv[o.id] > 0 && !w.list.includes(o.id) && o.trend !== 'basso') {
          while (b.inv[o.id] > 0) game.sell(anna, { place: i, item: o.id });
        }
      }
    }
    for (const { i } of stallsOf(b.city)) {
      for (const o of game.pricesAt(b.city, i)) {
        const last = w.list.filter(need).length === 1;
        if (need(o.id) && b.money >= o.price + (last ? 0 : 3) && b.stage === 'market') game.buy(anna, { place: i, item: o.id });
      }
    }
    if (b.stage !== 'market') break;
    for (const { i } of stallsOf(b.city)) {
      for (const o of game.pricesAt(b.city, i)) {
        if (o.trend === 'basso' && !w.list.includes(o.id)) {
          for (let k = 0; k < 5 && b.money >= o.price; k += 1) game.buy(anna, { place: i, item: o.id });
        }
      }
    }
    // Dove andare: dove vendo meglio quello che ho, o dove c'è un regalo che posso permettermi.
    let best = (b.city + 1) % w.cities.length;
    let score = -1;
    w.cities.forEach((_, c) => {
      if (c === b.city) return;
      let s = 0;
      for (const { i } of stallsOf(c)) {
        for (const o of game.pricesAt(c, i, game.turn + 1)) {
          if (o.trend === 'alto' && b.inv[o.id] > 0 && !w.list.includes(o.id)) s += o.price * b.inv[o.id];
          if (need(o.id) && b.money >= o.price) s += 100;
        }
      }
      if (s > score) { score = s; best = c; }
    });
    game.travel(anna, { city: best });
  }
  return { done: b.stage !== 'market', turns: game.turn };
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

test('il riepilogo dei prezzi ha una riga per oggetto, con le città dove costa di più o di meno', () => {
  const { game, players: [anna] } = setup(['Anna'], { level: 'media' });
  game.startGame(anna);
  const news = game.view({ role: 'tv' }).priceNews;
  assert.equal(new Set(news.map((r) => r.id)).size, news.length, 'una riga per oggetto');
  const stalls = game.world.cities.flatMap((c) => c.places).filter((p) => p.kind === 'bancarella');
  assert.equal(news.reduce((n, r) => n + r.places.length, 0), stalls.length * 2, 'un doppio e una metà per bancarella');
  for (const row of news) {
    for (const pl of row.places) assert.equal(pl.price, pl.trend === 'alto' ? row.value * 2 : Math.ceil(row.value / 2));
  }
});

test('i punti sono le monete rimaste più il premio per i turni', () => {
  const { game, players: [anna, bruno] } = setup();
  game.startGame(anna);
  const a = game.boards.get(anna.id);
  const b = game.boards.get(bruno.id);
  Object.assign(a, { stage: 'done', doneTurn: 10, money: 20, rank: 1 });
  Object.assign(b, { stage: 'done', doneTurn: 12, money: 40, rank: 2 });
  assert.equal(game.totals().get(anna.id), 20 + TURN_BONUS * (TURN_PAR - 10));
  assert.equal(game.totals().get(bruno.id), 40 + TURN_BONUS * (TURN_PAR - 12));
  assert.deepEqual(game.standings(), [bruno.id, anna.id], 'Bruno arriva dopo ma con più monete: 180 contro 170');
  Object.assign(a, { doneTurn: 50 });
  assert.equal(game.totals().get(anna.id), 20, 'oltre il 40° turno restano solo le monete');
});

test('i nomi sono brevi', () => {
  for (const item of ITEMS.values()) assert.ok(item.name.length <= 9, item.name);
});

test('i regali sono 12 e la lista più lunga è 8', () => {
  assert.equal(GIFTS.length, 12);
  assert.equal(Math.max(...Object.values(LEVELS).map((l) => l.list)), 8);
  assert.equal(HOUSES * WINDOWS, 12);
});
