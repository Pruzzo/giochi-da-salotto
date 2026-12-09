// "Babbo Natale si è perso": ognuno sul suo telefono, stessa lista, stesse città, stessi prezzi.
// Si comprano e vendono oggetti finché non si hanno tutti i regali della lista, poi si cerca
// Babbo Natale aprendo le finestre delle case. I turni sono uguali per tutti: a fine turno si
// cambia città, e chi parte prima aspetta gli altri. Vince chi lo trova per primo.
// lobby -> playing -> final. Regole complete: docs/Babbo-Natale-si-e-perso.md
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';

export { GameError, MAX_PLAYERS };

// Nomi brevi: devono stare su una riga del telefono, accanto a prezzo e bottoni.
export const GIFTS = [
  { id: 'chitarra', name: 'Chitarra', value: 30 },
  { id: 'bici', name: 'Bici', value: 20 },
  { id: 'slitta', name: 'Slitta', value: 18 },
  { id: 'pattini', name: 'Pattini', value: 16 },
  { id: 'trenino', name: 'Trenino', value: 12 },
  { id: 'bambola', name: 'Bambola', value: 10 },
  { id: 'tamburo', name: 'Tamburo', value: 10 },
  { id: 'peluche', name: 'Peluche', value: 9 },
  { id: 'palla', name: 'Palla', value: 8 },
  { id: 'libro', name: 'Libro', value: 8 },
  { id: 'colori', name: 'Colori', value: 7 },
  { id: 'cappello', name: 'Cappello', value: 7 },
];

export const GOODS = [
  { id: 'presepe', name: 'Presepe', value: 6 },
  { id: 'panettone', name: 'Panettone', value: 5 },
  { id: 'torrone', name: 'Torrone', value: 4 },
  { id: 'candele', name: 'Candele', value: 4 },
  { id: 'palline', name: 'Palline', value: 3 },
  { id: 'castagne', name: 'Castagne', value: 3 },
];

export const ITEMS = new Map([
  ...GIFTS.map((g) => [g.id, { ...g, gift: true }]),
  ...GOODS.map((g) => [g.id, { ...g, gift: false }]),
]);

/** Città di fantasia. In ordine: le prime 3 per Facile, le prime 6 per Media, tutte per Difficile. */
export const CITIES = ['Valgelata', 'Borgocannella', 'Pinofiocco', 'Torronia', 'Lumicino', 'Campanella', 'Brinamonte', 'Slittopoli', 'Zuccherina'];

export const LEVELS = {
  facile: { label: 'Facile', list: 4, cities: 3, money: 25, places: [2, 2, 2] },
  media: { label: 'Media', list: 6, cities: 6, money: 40, places: [2, 2, 2, 1, 1, 1] },
  difficile: { label: 'Difficile', list: 8, cities: 9, money: 50, places: [1, 1, 1, 1, 1, 1, 1, 1, 1] },
};
export const LEVEL_IDS = Object.keys(LEVELS);
export const TURN_SECS = [20, 30, 45];
export const PRICE_TURNS = 2; // i prezzi restano fermi per 2 turni, poi cambiano per tutti insieme
export const STALL_ITEMS = [4, 6]; // quanti oggetti tratta una bancarella: da 4 a 6
export const HINT_COST = 5;
export const MAX_HINTS = 2;
export const TRAIN_COST = 6;
export const HELP = 5; // gli elfi aiutano chi resta senza monete e senza niente da vendere
// Punti di chi trova Babbo Natale: le monete rimaste, più 5 punti per ogni turno prima del 40°.
export const TURN_BONUS = 5;
export const TURN_PAR = 40;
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

  // Le merci delle bancarelle: ogni regalo della lista si trova almeno in una, ognuna ha almeno due
  // cose buone, e ognuna tratta da 4 a 6 oggetti.
  const stalls = slots.filter((k) => k === 'bancarella').map(() => []);
  shuffle(list, r).forEach((id, i) => stalls[i % stalls.length].push(id));
  const others = GIFTS.map((g) => g.id).filter((id) => !list.includes(id));
  const [least, most] = STALL_ITEMS;
  for (const stall of stalls) {
    const size = least + Math.floor(r() * (most - least + 1));
    for (const g of shuffle(GOODS, r).slice(0, 2)) stall.push(g.id);
    for (const id of shuffle([...others, ...GOODS.map((g) => g.id)], r)) {
      if (stall.length >= size) break;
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
    this.turnSec = 30;
    this.resetGame();
  }

  resetGame() {
    this.clearPhaseTimer();
    this.phase = 'lobby';
    this.round = 0;
    this.seed = 0;
    this.world = null;
    this.turn = 0;
    this.deadline = null;
    this.boards = new Map();
    this.finishers = 0;
  }

  // ---------- Agganci del tavolo ----------

  presenceChanged() {
    this.maybeFinish();
    this.maybeEndTurn();
  }

  forget(player) {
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
      if (!TURN_SECS.includes(turnSec)) throw new GameError(`Il turno può durare ${TURN_SECS.join(', ')} secondi.`);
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
        city: 0, money: this.world.money, inv: {}, stage: 'market',
        opened: [], hints: 0, helped: 0,
        dest: null, acted: false, last: null,
        rank: null, doneTurn: null, doneAt: null,
      });
    }
    this.turn = 1;
    this.startClock();
    this.changed();
  }

  startClock() {
    this.deadline = this.now() + this.turnSec * 1000;
    this.schedule(this.turnSec * 1000, () => this.endTurn());
  }

  boardOf(actor) {
    this.requirePhase('playing');
    const board = this.boards.get(actor.id);
    if (!board) throw new GameError('Sei entrato a partita iniziata: aspetta la prossima.');
    if (board.stage === 'done') throw new GameError('Hai già trovato Babbo Natale!');
    return board;
  }

  /** Chi è partito o ha aperto la sua finestra aspetta la fine del turno. */
  freeBoard(actor) {
    const board = this.boardOf(actor);
    if (board.acted) throw new GameError('Hai già chiuso il turno: aspetta gli altri.');
    return board;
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

  pricesAt(city, index, turn = this.turn) {
    const place = this.world.cities[city].places[index];
    return stallPrices(this.seed, this.placeKey(city, index), periodOf(turn), place.items);
  }

  requireMarket(board) {
    if (board.stage !== 'market') throw new GameError('Le bancarelle hanno chiuso: ora cerca Babbo Natale.');
  }

  buy(actor, { place, item }) {
    const board = this.freeBoard(actor);
    this.requireMarket(board);
    this.placeHere(board, place, 'bancarella');
    const offer = this.pricesAt(board.city, place).find((o) => o.id === item);
    if (!offer) throw new GameError('Questa bancarella non lo vende.');
    if (board.money < offer.price) throw new GameError('Non hai abbastanza monete.');
    board.money -= offer.price;
    board.inv[item] = (board.inv[item] ?? 0) + 1;
    if (this.listDone(board)) board.stage = 'houses';
    this.changed();
    return { money: board.money, complete: board.stage === 'houses' };
  }

  sell(actor, { place, item }) {
    const board = this.freeBoard(actor);
    this.requireMarket(board);
    if (!(board.inv[item] > 0)) throw new GameError('Non ce l\'hai.');
    const kind = this.world.cities[board.city].places[place]?.kind;
    let price;
    if (kind === 'pegni') {
      price = pawnPrice(item);
    } else {
      this.placeHere(board, place, 'bancarella');
      const offer = this.pricesAt(board.city, place).find((o) => o.id === item);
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
    const board = this.freeBoard(actor);
    this.placeHere(board, place, 'osteria');
    if (board.hints >= MAX_HINTS) throw new GameError('Gli elfi ti hanno già detto tutto quello che sanno.');
    if (board.money < HINT_COST) throw new GameError('Non hai abbastanza monete.');
    board.money -= HINT_COST;
    board.hints += 1;
    this.changed();
  }

  /** Il treno veloce: si arriva subito e si continua il turno nella città nuova. */
  train(actor, { place, city }) {
    const board = this.freeBoard(actor);
    this.placeHere(board, place, 'stazione');
    if (!this.world.cities[city] || city === board.city) throw new GameError('Scegli un\'altra città.');
    if (board.money < TRAIN_COST) throw new GameError('Non hai abbastanza monete.');
    board.money -= TRAIN_COST;
    board.city = city;
    this.changed();
  }

  /** Fine del proprio turno: si parte per un'altra città e ci si arriva quando il turno finisce per tutti. */
  travel(actor, { city }) {
    const board = this.freeBoard(actor);
    if (!this.world.cities[city]) throw new GameError('Questa città non c\'è.');
    if (city === board.city) throw new GameError('A fine turno si cambia città.');
    board.dest = city;
    board.acted = true;
    this.changed();
    this.maybeEndTurn();
  }

  /** Nel finale: una finestra per turno. Se è vuota si resta in città e si aspetta il turno dopo. */
  openWindow(actor, { house, window }) {
    const board = this.freeBoard(actor);
    if (board.stage !== 'houses') throw new GameError('Prima trova tutti i regali della lista.');
    if (!(house >= 0 && house < HOUSES && window >= 0 && window < WINDOWS)) throw new GameError('Questa finestra non c\'è.');
    const key = (board.city * HOUSES + house) * WINDOWS + window;
    if (board.opened.includes(key)) throw new GameError('Questa finestra l\'hai già aperta.');
    board.opened.push(key);
    const { babbo } = this.world;
    const found = babbo.city === board.city && babbo.house === house && babbo.window === window;
    if (found) {
      board.stage = 'done';
      board.doneTurn = this.turn;
      board.doneAt = this.now();
      this.finishers += 1;
      board.rank = this.finishers;
    } else {
      board.acted = true;
      board.last = 'empty';
    }
    this.changed();
    if (!this.maybeFinish()) this.maybeEndTurn();
    return { found };
  }

  listDone(board) {
    return this.world.list.every((id) => board.inv[id] > 0);
  }

  /** Il turno finisce prima se tutti quelli connessi hanno già chiuso il loro. */
  maybeEndTurn() {
    if (this.phase !== 'playing') return;
    const active = this.online().map((p) => this.boards.get(p.id)).filter((b) => b && b.stage !== 'done');
    if (active.length && active.every((b) => b.acted)) this.endTurn();
  }

  /** Tutti arrivano insieme. Chi non ha scelto dove andare parte per la città successiva. */
  endTurn() {
    if (this.phase !== 'playing') return;
    const n = this.world.cities.length;
    for (const board of this.boards.values()) {
      if (board.stage === 'done') continue;
      const late = !board.acted && board.stage === 'market';
      if (late) board.dest = (board.city + 1) % n;
      if (board.dest !== null) board.city = board.dest;
      board.last = late ? 'late' : null;
      board.dest = null;
      board.acted = false;
      if (board.stage === 'market' && board.money < 2 && !Object.keys(board.inv).length) {
        board.money += HELP;
        board.helped += 1;
        board.last = 'help';
      }
    }
    this.turn += 1;
    this.startClock();
    this.changed();
  }

  maybeFinish() {
    if (this.phase !== 'playing') return false;
    const online = this.online().filter((p) => this.boards.has(p.id));
    if (online.length && online.every((p) => this.boards.get(p.id).stage === 'done')) {
      this.finish();
      return true;
    }
    return false;
  }

  finish() {
    this.clearPhaseTimer();
    this.deadline = null;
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

  /** I punti di chi ha trovato Babbo Natale: monete rimaste più il premio per i turni. Chi non l'ha trovato, zero. */
  scoreOf(b) {
    if (!b || b.stage !== 'done') return { points: 0, coins: 0, bonus: 0 };
    const bonus = TURN_BONUS * Math.max(0, TURN_PAR - b.doneTurn);
    return { points: b.money + bonus, coins: b.money, bonus };
  }

  totals() {
    const totals = new Map([...this.players.keys()].map((id) => [id, 0]));
    for (const [id, b] of this.boards) if (totals.has(id)) totals.set(id, this.scoreOf(b).points);
    return totals;
  }

  /** Classifica: prima chi ha trovato Babbo Natale, per punti e poi per chi è arrivato prima; poi gli altri, per regali e monete. */
  standings() {
    const rows = [...this.players.values()].filter((p) => this.boards.has(p.id)).map((p) => {
      const b = this.boards.get(p.id);
      return { id: p.id, done: b.stage === 'done', points: this.scoreOf(b).points, rank: b.rank ?? 99, found: this.world.list.filter((id) => b.inv[id] > 0).length, money: b.money };
    });
    rows.sort((a, b) => (b.done - a.done) || b.points - a.points || a.rank - b.rank || b.found - a.found || b.money - a.money);
    return rows.map((r) => r.id);
  }

  /**
   * I prezzi cambiati nel periodo in corso, oggetto per oggetto: una riga per oggetto, con le città dove
   * costa di più o di meno. Uguale per tutti.
   */
  priceNews() {
    const byItem = new Map();
    this.world.cities.forEach((city, ci) => city.places.forEach((pl, pi) => {
      if (pl.kind !== 'bancarella') return;
      for (const o of this.pricesAt(ci, pi)) {
        if (!o.trend) continue;
        const item = ITEMS.get(o.id);
        if (!byItem.has(o.id)) byItem.set(o.id, { id: o.id, name: item.name, value: item.value, places: [] });
        byItem.get(o.id).places.push({ city: city.name, price: o.price, trend: o.trend });
      }
    }));
    return [...byItem.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  hintTexts(board) {
    const { babbo, cities } = this.world;
    const texts = [`Babbo Natale si è perso a ${cities[babbo.city].name}.`, `La sua finestra è ${babbo.window < 2 ? 'al piano di sopra' : 'al piano di sotto'}.`];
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
        score: this.scoreOf(b),
        playing: !!b,
        money: b?.money ?? null,
        found: b ? listOf(b) : [],
        city: b && world ? world.cities[b.city].name : null,
        travelling: b?.dest != null ? world.cities[b.dest].name : null,
        acted: !!b?.acted,
        stage: b?.stage ?? null,
        rank: b?.rank ?? null,
        doneTurn: b?.doneTurn ?? null,
        place: order.indexOf(p.id) + 1 || null,
      };
    });
    const level = LEVELS[this.level];
    const period = this.turn ? periodOf(this.turn) : 0;
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      level: this.level,
      levels: LEVEL_IDS.map((id) => ({ id, ...LEVELS[id] })),
      turnSec: this.turnSec,
      turnSecs: TURN_SECS,
      scoring: { bonus: TURN_BONUS, par: TURN_PAR },
      turn: this.turn,
      period,
      // I prezzi cambiano per tutti all'inizio di questo turno: telefoni e TV lo annunciano.
      pricesChanged: this.turn > 1 && (this.turn - 1) % PRICE_TURNS === 0,
      pricesChangeIn: (period + 1) * PRICE_TURNS + 1 - this.turn,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      priceNews: world && this.phase === 'playing' ? this.priceNews() : [],
      list: world ? world.list.map((id) => ({ id, name: ITEMS.get(id).name, value: ITEMS.get(id).value })) : [],
      cityNames: world ? world.cities.map((c) => c.name) : [],
      babbo: this.phase === 'final' && world ? { city: world.cities[world.babbo.city].name } : null,
      players,
      ...this.baseView(),
    };
    const board = player && this.boards.get(player.id);
    if (player) state.you = { id: player.id, name: player.name, isAdmin: player.id === this.adminId, playing: !!board };
    if (board && world) state.you = { ...state.you, ...this.boardView(board) };
    return state;
  }

  boardView(board) {
    const { cities, houses } = this.world;
    const here = board.city;
    const open = board.stage === 'market';
    const showHouses = board.stage !== 'market';
    return {
      city: here,
      money: board.money,
      stage: board.stage,
      rank: board.rank,
      doneTurn: board.doneTurn,
      acted: board.acted,
      dest: board.dest,
      last: board.last,
      inventory: Object.entries(board.inv).map(([id, n]) => ({
        id, n, name: ITEMS.get(id).name, value: ITEMS.get(id).value, gift: ITEMS.get(id).gift, pawn: pawnPrice(id),
      })),
      hints: this.hintTexts(board),
      hintsLeft: MAX_HINTS - board.hints,
      hintCost: HINT_COST,
      trainCost: TRAIN_COST,
      // Cosa c'è in ogni città, senza prezzi. I prezzi si vedono solo dentro la bancarella dove sei.
      cities: cities.map((c, ci) => ({
        name: c.name,
        places: c.places.map((p, pi) => ({
          kind: p.kind,
          name: PLACE_NAMES[p.kind],
          closed: !open && (p.kind === 'bancarella' || p.kind === 'pegni'),
          items: p.items?.map((id) => ITEMS.get(id).name),
          offers: ci === here && p.kind === 'bancarella' && open
            ? this.pricesAt(ci, pi).map((o) => ({ ...o, name: ITEMS.get(o.id).name, gift: ITEMS.get(o.id).gift, value: ITEMS.get(o.id).value }))
            : null,
        })),
      })),
      // Le case compaiono solo quando la lista è completa.
      houses: showHouses ? houses[here].map((house, hi) => ({
        reindeer: house.reindeer,
        steps: house.steps,
        windows: house.lit.map((lit, wi) => {
          const opened = board.opened.includes((here * HOUSES + hi) * WINDOWS + wi);
          const { babbo } = this.world;
          return { lit, opened, babbo: opened && babbo.city === here && babbo.house === hi && babbo.window === wi };
        }),
      })) : null,
    };
  }
}
