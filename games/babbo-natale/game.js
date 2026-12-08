// "Babbo Natale si è perso": ognuno sul suo telefono, stessa lista, stesse città, stessi prezzi.
// Si comprano e vendono oggetti finché non si hanno tutti i regali della lista, poi si cerca
// Babbo Natale aprendo le finestre delle case. Vince chi ci mette meno turni.
// lobby -> playing -> final. Regole complete: docs/Babbo-Natale-si-e-perso.md
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';

export { GameError, MAX_PLAYERS };

export const GIFTS = [
  { id: 'giradischi', name: 'Giradischi', value: 30 },
  { id: 'monopattino', name: 'Monopattino', value: 20 },
  { id: 'slittino', name: 'Slittino', value: 18 },
  { id: 'pattini', name: 'Pattini da ghiaccio', value: 16 },
  { id: 'trenino', name: 'Trenino di legno', value: 12 },
  { id: 'bambola', name: 'Bambola di pezza', value: 10 },
  { id: 'tamburo', name: 'Tamburo', value: 10 },
  { id: 'orsacchiotto', name: 'Orsacchiotto', value: 9 },
  { id: 'palla-di-vetro', name: 'Palla di vetro con la neve', value: 8 },
  { id: 'fiabe', name: 'Libro di fiabe', value: 8 },
  { id: 'colori', name: 'Scatola di colori', value: 7 },
  { id: 'aquilone', name: 'Aquilone', value: 7 },
];

export const GOODS = [
  { id: 'statuine', name: 'Statuine del presepe', value: 6 },
  { id: 'panettone', name: 'Panettone', value: 5 },
  { id: 'torrone', name: 'Torrone', value: 4 },
  { id: 'candele', name: 'Candele', value: 4 },
  { id: 'palline', name: "Palline per l'albero", value: 3 },
  { id: 'caldarroste', name: 'Caldarroste', value: 3 },
];

export const ITEMS = new Map([
  ...GIFTS.map((g) => [g.id, { ...g, gift: true }]),
  ...GOODS.map((g) => [g.id, { ...g, gift: false }]),
]);

/** In ordine: le prime 3 per Facile, le prime 6 per Media, tutte per Difficile. */
export const CITIES = ['Bolzano', 'Napoli', 'Milano', 'Trento', 'Torino', 'Roma', 'Merano', 'Verona', 'Bologna'];

export const LEVELS = {
  facile: { label: 'Facile', list: 4, cities: 3, money: 25, places: [2, 2, 2] },
  media: { label: 'Media', list: 6, cities: 6, money: 40, places: [2, 2, 2, 1, 1, 1] },
  difficile: { label: 'Difficile', list: 8, cities: 9, money: 50, places: [1, 1, 1, 1, 1, 1, 1, 1, 1] },
};
export const LEVEL_IDS = Object.keys(LEVELS);
export const TURN_SECS = [10, 20, 30];
export const PRICE_TURNS = 2; // i prezzi restano fermi per 2 turni
export const STALL_ITEMS = 4; // oggetti che tratta una bancarella
export const HINT_COST = 5;
export const MAX_HINTS = 2;
export const TRAIN_COST = 6;
export const HELP = 5; // gli elfi aiutano chi resta senza monete e senza niente da vendere
export const HOUSES = 3;
export const WINDOWS = 4;

export const PLACE_NAMES = {
  bancarella: 'Bancarella',
  osteria: 'Osteria degli elfi',
  pegni: 'Banco dei pegni',
  stazione: 'Stazione',
};

// ---------- Il caso, uguale per tutti ----------

/** Generatore pseudo-casuale con seme: stessa partita, stessi numeri. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mix = (...n) => n.reduce((h, x) => Math.imul(h ^ (x >>> 0), 0x9E3779B1) >>> 0, 0x12345678);

function shuffle(list, r) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Il mondo della partita: città, posti, lista, dove si è perso Babbo Natale e come sono le case.
 * Dipende solo da seme e difficoltà, così è uguale per tutti.
 */
export function makeWorld(seed, levelId) {
  const level = LEVELS[levelId];
  const r = rng(seed);
  const list = shuffle(GIFTS, r).slice(0, level.list).map((g) => g.id);

  // I posti: almeno un'osteria e un banco dei pegni, la stazione solo con più di 3 città.
  const total = level.places.reduce((a, b) => a + b, 0);
  const extra = level.cities > 3 ? ['osteria', 'pegni', 'stazione'] : ['osteria', 'pegni'];
  const kinds = [...Array(total - extra.length).fill('bancarella'), ...extra];
  const slots = shuffle(kinds, r);
  // Si parte dalla prima città: lì c'è sempre una bancarella.
  if (slots[0] !== 'bancarella') {
    const j = slots.indexOf('bancarella');
    [slots[0], slots[j]] = [slots[j], slots[0]];
  }

  // Le merci delle bancarelle: ogni regalo della lista si trova almeno in una, ognuna ha due cose buone.
  const stalls = slots.filter((k) => k === 'bancarella').map(() => []);
  shuffle(list, r).forEach((id, i) => stalls[i % stalls.length].push(id));
  const others = GIFTS.map((g) => g.id).filter((id) => !list.includes(id));
  for (const stall of stalls) {
    for (const g of shuffle(GOODS, r).slice(0, 2)) stall.push(g.id);
    for (const id of shuffle(others, r)) {
      if (stall.length >= STALL_ITEMS) break;
      if (!stall.includes(id)) stall.push(id);
    }
  }

  let s = 0;
  let b = 0;
  const cities = CITIES.slice(0, level.cities).map((name, c) => ({
    name,
    places: Array.from({ length: level.places[c] }, () => {
      const kind = slots[s];
      s += 1;
      return kind === 'bancarella' ? { kind, items: stalls[b++] } : { kind };
    }),
  }));

  // Babbo Natale: mai nella città di partenza. La sua casa è l'unica con renna e impronte insieme.
  const babbo = {
    city: 1 + Math.floor(r() * (level.cities - 1)),
    house: Math.floor(r() * HOUSES),
    window: Math.floor(r() * WINDOWS),
  };
  const houses = cities.map((_, c) => {
    const row = Array.from({ length: HOUSES }, () => ({ reindeer: false, steps: false, lit: Array(WINDOWS).fill(false) }));
    for (const house of row) {
      // Una o due finestre accese in ogni casa: la luce da sola non basta.
      const on = shuffle([0, 1, 2, 3], r).slice(0, 1 + Math.floor(r() * 2));
      for (const w of on) house.lit[w] = true;
    }
    const decoy = row[Math.floor(r() * HOUSES)];
    if (c === babbo.city) {
      const home = row[babbo.house];
      home.reindeer = true;
      home.steps = true;
      home.lit[babbo.window] = true;
      const other = row[(babbo.house + 1 + Math.floor(r() * (HOUSES - 1))) % HOUSES];
      other[r() < 0.5 ? 'reindeer' : 'steps'] = true;
    } else {
      decoy[r() < 0.5 ? 'reindeer' : 'steps'] = true;
    }
    return row;
  });

  return { level: levelId, list, cities, babbo, houses, money: level.money };
}

/** Prezzi di una bancarella in un periodo: un oggetto vale il doppio, uno la metà, gli altri il normale. */
export function stallPrices(seed, placeKey, period, items) {
  const r = rng(mix(seed, placeKey + 1, period + 1));
  const high = Math.floor(r() * items.length);
  const low = (high + 1 + Math.floor(r() * (items.length - 1))) % items.length;
  return items.map((id, i) => {
    const { value } = ITEMS.get(id);
    if (i === high) return { id, price: value * 2, trend: 'alto' };
    if (i === low) return { id, price: Math.ceil(value / 2), trend: 'basso' };
    return { id, price: value, trend: null };
  });
}

export const periodOf = (turn) => Math.floor((turn - 1) / PRICE_TURNS);
export const pawnPrice = (id) => Math.max(1, Math.floor(ITEMS.get(id).value / 2));

// ---------- Il gioco ----------

export class Game extends Table {
  constructor(options) {
    super(options);
    this.level = 'facile';
    this.turnSec = 20;
    this.timers = new Map(); // playerId -> timer del turno
    this.resetGame();
  }

  resetGame() {
    this.clearTurnTimers();
    this.phase = 'lobby';
    this.round = 0;
    this.seed = 0;
    this.world = null;
    this.boards = new Map();
    this.finishers = 0;
  }

  clearTurnTimers() {
    for (const t of this.timers?.values() ?? []) this.clearTimer(t);
    this.timers?.clear();
  }

  // ---------- Agganci del tavolo ----------

  connect(player) {
    // Chi torna dopo essere sparito riparte con un turno intero: il telefono spento non brucia turni.
    const board = this.boards.get(player.id);
    if (this.phase === 'playing' && board?.paused) {
      board.paused = false;
      this.startClock(player.id);
    }
    super.connect(player);
  }

  presenceChanged() {
    this.maybeFinish();
  }

  forget(player) {
    const t = this.timers.get(player.id);
    if (t) this.clearTimer(t);
    this.timers.delete(player.id);
    if (this.phase === 'lobby') this.boards.delete(player.id);
  }

  hasPlayed(id) {
    return this.boards.has(id);
  }

  // ---------- Impostazioni ----------

  setSettings(actor, { level, turnSec }) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (level !== undefined) {
      if (!LEVELS[level]) throw new GameError('Difficoltà non valida.');
      this.level = level;
    }
    if (turnSec !== undefined) {
      if (!TURN_SECS.includes(turnSec)) throw new GameError('Il turno può durare 10, 20 o 30 secondi.');
      this.turnSec = turnSec;
    }
    this.changed();
  }

  // ---------- Partita ----------

  startGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (this.players.size < 1) throw new GameError('Serve almeno un giocatore.');
    this.round = 1;
    this.seed = Math.floor(this.random() * 2 ** 31);
    this.world = makeWorld(this.seed, this.level);
    this.boards = new Map();
    this.finishers = 0;
    this.phase = 'playing';
    for (const p of this.players.values()) {
      this.boards.set(p.id, {
        city: 0,
        money: this.world.money,
        inv: {},
        turn: 1,
        stage: 'market',
        opened: [],
        hints: 0,
        deadline: null,
        paused: false,
        rank: null,
        doneAt: null,
      });
      if (p.connections > 0) this.startClock(p.id);
      else this.boards.get(p.id).paused = true;
    }
    this.changed();
  }

  boardOf(actor) {
    this.requirePhase('playing');
    const board = this.boards.get(actor.id);
    if (!board) throw new GameError('Sei entrato a partita iniziata: aspetta la prossima.');
    if (board.stage === 'done') throw new GameError('Hai già trovato Babbo Natale!');
    return board;
  }

  startClock(id) {
    const board = this.boards.get(id);
    const old = this.timers.get(id);
    if (old) this.clearTimer(old);
    board.deadline = this.now() + this.turnSec * 1000;
    const turn = board.turn;
    this.timers.set(id, this.setTimer(() => this.timeUp(id, turn), this.turnSec * 1000));
  }

  /** Tempo scaduto: il turno passa e si resta dove si è. Chi non è connesso si ferma finché non torna. */
  timeUp(id, turn) {
    this.timers.delete(id);
    const board = this.boards.get(id);
    if (this.phase !== 'playing' || !board || board.stage === 'done' || board.turn !== turn) return;
    if ((this.players.get(id)?.connections ?? 0) === 0) {
      board.paused = true;
      board.deadline = null;
      this.changed();
      return;
    }
    this.nextTurn(id, board, board.city);
    this.changed();
  }

  nextTurn(id, board, city) {
    board.turn += 1;
    board.city = city;
    if (board.stage === 'market' && board.money < 2 && !Object.keys(board.inv).length) {
      board.money += HELP;
      board.helped = (board.helped ?? 0) + 1;
    }
    this.startClock(id);
  }

  placeHere(board, index, kind) {
    const place = this.world.cities[board.city].places[index];
    if (!place || place.kind !== kind) throw new GameError(`Qui non c'è ${PLACE_NAMES[kind].toLowerCase()}.`);
    return place;
  }

  /** Chiave unica di un posto: serve ai prezzi. */
  placeKey(city, index) {
    return city * 4 + index;
  }

  pricesAt(board, city, index) {
    const place = this.world.cities[city].places[index];
    return stallPrices(this.seed, this.placeKey(city, index), periodOf(board.turn), place.items);
  }

  requireMarket(board) {
    if (board.stage !== 'market') throw new GameError('Le bancarelle hanno chiuso: ora cerca Babbo Natale.');
  }

  buy(actor, { place, item }) {
    const board = this.boardOf(actor);
    this.requireMarket(board);
    this.placeHere(board, place, 'bancarella');
    const offer = this.pricesAt(board, board.city, place).find((o) => o.id === item);
    if (!offer) throw new GameError('Questa bancarella non lo vende.');
    if (board.money < offer.price) throw new GameError('Non hai abbastanza monete.');
    board.money -= offer.price;
    board.inv[item] = (board.inv[item] ?? 0) + 1;
    if (this.listDone(board)) board.stage = 'houses';
    this.changed();
    return { money: board.money };
  }

  sell(actor, { place, item }) {
    const board = this.boardOf(actor);
    this.requireMarket(board);
    if (!(board.inv[item] > 0)) throw new GameError('Non ce l\'hai.');
    const kind = this.world.cities[board.city].places[place]?.kind;
    let price;
    if (kind === 'pegni') {
      price = pawnPrice(item);
    } else {
      this.placeHere(board, place, 'bancarella');
      const offer = this.pricesAt(board, board.city, place).find((o) => o.id === item);
      if (!offer) throw new GameError('Questa bancarella non lo compra.');
      price = offer.price;
    }
    board.inv[item] -= 1;
    if (!board.inv[item]) delete board.inv[item];
    board.money += price;
    this.changed();
    return { money: board.money };
  }

  hint(actor, { place }) {
    const board = this.boardOf(actor);
    this.placeHere(board, place, 'osteria');
    if (board.hints >= MAX_HINTS) throw new GameError('Gli elfi ti hanno già detto tutto quello che sanno.');
    if (board.money < HINT_COST) throw new GameError('Non hai abbastanza monete.');
    board.money -= HINT_COST;
    board.hints += 1;
    this.changed();
  }

  /** Il treno veloce: si arriva nello stesso turno. */
  train(actor, { place, city }) {
    const board = this.boardOf(actor);
    this.placeHere(board, place, 'stazione');
    if (!this.world.cities[city] || city === board.city) throw new GameError('Scegli un\'altra città.');
    if (board.money < TRAIN_COST) throw new GameError('Non hai abbastanza monete.');
    board.money -= TRAIN_COST;
    board.city = city;
    this.changed();
  }

  /** Fine del turno: si resta (city uguale) o si parte e si arriva al turno dopo. */
  endTurn(actor, { city }) {
    const board = this.boardOf(actor);
    if (!this.world.cities[city]) throw new GameError('Questa città non c\'è.');
    this.nextTurn(actor.id, board, city);
    this.changed();
  }

  openWindow(actor, { house, window }) {
    const board = this.boardOf(actor);
    if (board.stage !== 'houses') throw new GameError('Prima trova tutti i regali della lista.');
    if (!(house >= 0 && house < HOUSES && window >= 0 && window < WINDOWS)) throw new GameError('Questa finestra non c\'è.');
    const key = (board.city * HOUSES + house) * WINDOWS + window;
    if (board.opened.includes(key)) throw new GameError('Questa finestra l\'hai già aperta.');
    board.opened.push(key);
    const { babbo } = this.world;
    const found = babbo.city === board.city && babbo.house === house && babbo.window === window;
    if (found) {
      board.stage = 'done';
      board.deadline = null;
      board.doneAt = this.now();
      const t = this.timers.get(actor.id);
      if (t) this.clearTimer(t);
      this.timers.delete(actor.id);
      this.finishers += 1;
      board.rank = this.finishers;
      this.maybeFinish();
    } else {
      this.nextTurn(actor.id, board, board.city);
    }
    this.changed();
    return { found };
  }

  listDone(board) {
    return this.world.list.every((id) => board.inv[id] > 0);
  }

  maybeFinish() {
    if (this.phase !== 'playing') return;
    const online = this.online().filter((p) => this.boards.has(p.id));
    if (online.length && online.every((p) => this.boards.get(p.id).stage === 'done')) this.finish();
  }

  finish() {
    this.clearTurnTimers();
    for (const b of this.boards.values()) b.deadline = null;
    this.phase = 'final';
    this.changed();
  }

  endGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('playing');
    this.finish();
  }

  newGame(actor) {
    this.requireAdmin(actor);
    this.resetGame();
    this.pruneOffline();
    this.changed();
  }

  // ---------- Vista ----------

  /** Chi trova Babbo Natale prende punti: più turni ha usato, meno ne prende. Chi non l'ha trovato, zero. */
  totals() {
    const totals = new Map([...this.players.keys()].map((id) => [id, 0]));
    for (const [id, b] of this.boards) {
      if (totals.has(id) && b.stage === 'done') totals.set(id, Math.max(1, 1000 - b.turn));
    }
    return totals;
  }

  /** Classifica: prima chi ha finito, per turni e poi per tempo; poi gli altri, per regali trovati. */
  standings() {
    const rows = [...this.players.values()].filter((p) => this.boards.has(p.id)).map((p) => {
      const b = this.boards.get(p.id);
      return { id: p.id, done: b.stage === 'done', turns: b.turn, doneAt: b.doneAt, found: this.world.list.filter((id) => b.inv[id] > 0).length };
    });
    rows.sort((a, b) => (b.done - a.done) || (a.done ? a.turns - b.turns || a.doneAt - b.doneAt : b.found - a.found || a.turns - b.turns));
    return rows.map((r) => r.id);
  }

  hintTexts(board) {
    const { babbo, cities } = this.world;
    const texts = [`Babbo Natale si è perso a ${cities[babbo.city].name}.`, `È in una finestra ${babbo.window < 2 ? 'di sopra' : 'di sotto'}.`];
    return texts.slice(0, board.hints);
  }

  view({ role, player = null }) {
    const world = this.world;
    const listOf = (b) => (world ? world.list.filter((id) => b.inv[id] > 0) : []);
    const order = world ? this.standings() : [];
    const totals = this.totals();
    const players = [...this.players.values()].map((p) => {
      const b = this.boards.get(p.id);
      return {
        ...this.seat(p),
        total: totals.get(p.id) ?? 0,
        playing: !!b,
        money: b?.money ?? null,
        found: b ? listOf(b) : [],
        turn: b?.turn ?? null,
        city: b && world ? world.cities[b.city].name : null,
        stage: b?.stage ?? null,
        rank: b?.rank ?? null,
        place: order.indexOf(p.id) + 1 || null,
      };
    });
    const level = LEVELS[this.level];
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      level: this.level,
      levels: LEVEL_IDS.map((id) => ({ id, ...LEVELS[id] })),
      turnSec: this.turnSec,
      turnSecs: TURN_SECS,
      rules: { list: level.list, cities: level.cities, money: level.money },
      list: world ? world.list.map((id) => ({ id, name: ITEMS.get(id).name, value: ITEMS.get(id).value })) : [],
      cityNames: world ? world.cities.map((c) => c.name) : [],
      babbo: this.phase === 'final' && world ? { city: world.cities[world.babbo.city].name } : null,
      players,
      ...this.baseView(),
    };
    const board = player && this.boards.get(player.id);
    if (player) {
      state.you = { id: player.id, name: player.name, isAdmin: player.id === this.adminId, playing: !!board };
    }
    if (board && world) state.you = { ...state.you, ...this.boardView(board) };
    return state;
  }

  boardView(board) {
    const { cities, houses } = this.world;
    const here = board.city;
    const period = periodOf(board.turn);
    const nextChange = (period + 1) * PRICE_TURNS + 1 - board.turn;
    const open = board.stage === 'market';
    return {
      city: here,
      money: board.money,
      turn: board.turn,
      stage: board.stage,
      rank: board.rank,
      remainingMs: board.deadline ? Math.max(0, board.deadline - this.now()) : null,
      paused: board.paused,
      pricesChangeIn: nextChange,
      inventory: Object.entries(board.inv).map(([id, n]) => ({
        id, n, name: ITEMS.get(id).name, value: ITEMS.get(id).value, gift: ITEMS.get(id).gift, pawn: pawnPrice(id),
      })),
      helped: board.helped ?? 0,
      hints: this.hintTexts(board),
      hintsLeft: MAX_HINTS - board.hints,
      hintCost: HINT_COST,
      trainCost: TRAIN_COST,
      // La mappa: cosa c'è in ogni città, senza prezzi. I prezzi si vedono solo dove sei.
      cities: cities.map((c, ci) => ({
        name: c.name,
        places: c.places.map((p, pi) => ({
          kind: p.kind,
          name: PLACE_NAMES[p.kind],
          closed: !open && (p.kind === 'bancarella' || p.kind === 'pegni'),
          items: p.items?.map((id) => ITEMS.get(id).name),
          offers: ci === here && p.kind === 'bancarella' && open
            ? this.pricesAt(board, ci, pi).map((o) => ({ ...o, name: ITEMS.get(o.id).name, gift: ITEMS.get(o.id).gift, value: ITEMS.get(o.id).value }))
            : null,
        })),
      })),
      houses: houses[here].map((house, hi) => ({
        reindeer: house.reindeer,
        steps: house.steps,
        windows: house.lit.map((lit, wi) => {
          const opened = board.opened.includes((here * HOUSES + hi) * WINDOWS + wi);
          const babbo = opened && this.world.babbo.city === here && this.world.babbo.house === hi && this.world.babbo.window === wi;
          return { lit, opened, babbo };
        }),
      })),
    };
  }
}
