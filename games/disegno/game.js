// "Disegna e indovina": a turno uno disegna sul telefono, gli altri scrivono cos'è.
// lobby -> pick -> draw -> reveal -> pick ... -> final -> lobby
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';
import { isRight, knownAnswers, plain } from './answers.js';
import { cleanOp, MAX_OPS, Sheet } from './public/js/ink.js';
import { LEVELS, WORDS } from './words.js';

export { GameError, MAX_PLAYERS };

// ---------- Le regole da ritoccare ----------
export const MIN_PLAYERS = 3;
export const DRAW_MS = 80_000;
export const PICK_MS = 20_000;
export const CHOICES = 3;
export const HINT_AT = 0.5; // a che punto del tempo arriva l'aiuto
export const LAPS = [1, 2, 3];
export const MODES = [...LEVELS, 'mista'];
export const GUESS_POINTS = { min: 5, max: 10 }; // chi indovina: tanto di più quanto tempo resta
export const DRAW_POINTS = 10; // chi disegna, se indovinano tutti; altrimenti in proporzione

// ---------- I limiti contro telefoni impazziti ----------
export const INK_RATE = { perSec: 25, burst: 50 }; // invii di tratti
export const GUESS_RATE = { perSec: 2, burst: 6 };

/** Un secchiello che si riempie col tempo: ogni invio ne toglie uno. */
function bucket({ perSec, burst }, now) {
  let left = burst;
  let at = now();
  return () => {
    const t = now();
    left = Math.min(burst, left + ((t - at) / 1000) * perSec);
    at = t;
    if (left < 1) return false;
    left -= 1;
    return true;
  };
}

export class Game extends Table {
  constructor(options = {}) {
    super(options);
    this.words = options.words ?? WORDS;
    this.known = knownAnswers(this.words);
    this.laps = 1;
    this.mode = 'mista';
    this.offered = new Set(); // già proposte: tornano solo quando le altre sono finite, anche tra una partita e l'altra
    this.onInk = () => {}; // (mosse) => void: index.js le gira alla TV
    this.resetRounds();
  }

  resetRounds() {
    this.phase = 'lobby';
    this.round = 0;
    this.lap = 1;
    this.order = [];
    this.drawn = new Map(); // playerId -> turni di disegno fatti
    this.used = new Set(); // le parole disegnate in questa partita
    this.history = new Map(); // turno -> Map(playerId -> punti)
    this.clearRound();
  }

  clearRound() {
    this.clearPhaseTimer();
    this.deadline = null;
    this.drawer = null;
    this.choices = [];
    this.secret = null;
    this.hinted = false;
    this.guessed = new Map(); // playerId -> punti, in ordine di arrivo
    this.sheet = new Sheet();
    this.inkGate = bucket(INK_RATE, this.now);
    this.guessGates = new Map();
    this.voidBy = null; // nome di chi doveva disegnare e non c'è più
  }

  // ---------- Agganci del tavolo ----------

  hasPlayed(id) {
    return this.order.includes(id) || this.guessed.has(id) || [...this.history.values()].some((round) => round.has(id));
  }

  forget(player) {
    if (player.id !== this.drawer || !['pick', 'draw'].includes(this.phase)) return;
    this.voidBy = player.name;
    if (this.phase === 'pick') this.skipTurn();
    else this.finishTurn();
  }

  /** Chi si scollega non si aspetta più. Se manca chi disegna, decide il master (o il tempo). */
  presenceChanged() {
    this.maybeFinish();
  }

  // ---------- Impostazioni ----------

  setSettings(actor, { laps, mode }) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (laps !== undefined && !LAPS.includes(laps)) throw new GameError('Numero di giri non valido.');
    if (mode !== undefined && !MODES.includes(mode)) throw new GameError('Difficoltà non valida.');
    this.laps = laps ?? this.laps;
    this.mode = mode ?? this.mode;
    this.changed();
  }

  // ---------- Di chi è il turno ----------

  isOnline(id) {
    return (this.players.get(id)?.connections ?? 0) > 0;
  }

  /** Il prossimo a disegnare, { id, lap }, o null se i giri sono finiti. Chi è assente si salta, ma se torna nello stesso giro disegna. */
  upNext() {
    const line = [...this.order, ...this.online().map((p) => p.id).filter((id) => !this.order.includes(id))].filter((id) => this.isOnline(id));
    for (let lap = this.lap; lap <= this.laps; lap += 1) {
      const id = line.find((p) => (this.drawn.get(p) ?? this.lap - 1) < lap);
      if (id) return { id, lap };
    }
    return null;
  }

  shuffled(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** Parole mai disegnate in questa partita; se si può, nemmeno mai proposte. */
  draw(level, count, taken = []) {
    const pool = this.words.filter((w) => (!level || w.level === level) && !this.used.has(w) && !taken.includes(w));
    let fresh = pool.filter((w) => !this.offered.has(w));
    if (fresh.length < count) {
      for (const w of pool) this.offered.delete(w);
      fresh = pool;
    }
    return this.shuffled(fresh).slice(0, count);
  }

  offer() {
    const words = this.mode === 'mista'
      ? LEVELS.slice(0, CHOICES).flatMap((level) => this.draw(level, 1)) // una per livello, dalla più facile
      : this.draw(this.mode, CHOICES);
    for (const w of words) this.offered.add(w);
    return words;
  }

  startGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (this.online().length < MIN_PLAYERS) throw new GameError(`Servono almeno ${MIN_PLAYERS} giocatori.`);
    this.order = this.shuffled(this.online().map((p) => p.id));
    this.beginTurn(this.upNext());
    this.changed();
  }

  nextTurn(actor, { round }) {
    this.requireAdmin(actor);
    if (round !== this.round) return; // doppio tocco
    this.requirePhase('reveal');
    const next = this.upNext();
    if (!next) this.phase = 'final';
    else if (this.online().length < 2) throw new GameError('Sei da solo: aspetta che torni qualcuno.');
    else this.beginTurn(next);
    this.changed();
  }

  beginTurn({ id, lap }) {
    this.clearRound();
    // Chi è arrivato dopo entra in fondo alla fila, in pari con gli altri: disegna una volta in questo giro.
    for (const p of this.online()) {
      if (!this.order.includes(p.id)) this.order.push(p.id);
      if (!this.drawn.has(p.id)) this.drawn.set(p.id, this.lap - 1);
    }
    this.lap = lap;
    this.round += 1;
    this.drawer = id;
    this.choices = this.offer();
    this.phase = 'pick';
    this.timed(PICK_MS, () => {
      if (this.isOnline(this.drawer)) this.startDrawing(this.choices[0]);
      else { this.voidBy = this.players.get(this.drawer)?.name ?? ''; this.finishTurn(); }
    });
  }

  timed(ms, next) {
    this.deadline = this.now() + ms;
    this.schedule(ms, () => { next(); this.changed(); });
  }

  requireDrawer(actor) {
    if (actor.id !== this.drawer) throw new GameError('Adesso disegna un altro.');
  }

  pick(actor, index) {
    this.requirePhase('pick');
    this.requireDrawer(actor);
    const word = Number.isInteger(index) ? this.choices[index] : null;
    if (!word) throw new GameError('Scegli una delle parole.');
    this.startDrawing(word);
    this.changed();
  }

  startDrawing(word) {
    this.secret = word;
    this.used.add(word);
    this.phase = 'draw';
    const before = DRAW_MS * HINT_AT;
    this.deadline = this.now() + DRAW_MS;
    this.schedule(before, () => {
      this.hinted = true;
      this.schedule(DRAW_MS - before, () => { this.finishTurn(); this.changed(); });
      this.changed();
    });
  }

  // ---------- Il disegno ----------

  /**
   * Un gruppo di mosse da chi disegna. `from` è il numero della prima: un invio ripetuto dopo una caduta di rete
   * non si applica due volte. Risponde con il numero a cui è arrivato il server, o `wait` se il telefono corre troppo.
   */
  ink(actor, { round, from, ops }) {
    this.requireDrawer(actor);
    if (round !== this.round || this.phase !== 'draw') return { over: true };
    if (!Array.isArray(ops) || !ops.length || ops.length > MAX_OPS || !Number.isInteger(from) || from < 0) throw new GameError('Tratto non valido.');
    const { sheet } = this;
    if (from > sheet.seq) return { seq: sheet.seq };
    if (!this.inkGate()) return { wait: true };
    const clean = ops.map(cleanOp);
    if (clean.includes(null)) throw new GameError('Tratto non valido.');
    const fresh = clean.slice(sheet.seq - from);
    if (fresh.length) {
      const at = sheet.seq;
      for (const op of fresh) sheet.apply(op);
      this.onInk({ round, from: at, ops: fresh });
    }
    return { seq: sheet.seq };
  }

  /** Il disegno intero, per la TV e per chi disegna: gli altri guardano la TV. */
  drawing({ role, player = null }) {
    if (role !== 'tv' && player?.id !== this.drawer) return null;
    return { round: this.round, ...this.sheet.copy() };
  }

  // ---------- Le risposte ----------

  guessers() {
    return this.online().filter((p) => p.id !== this.drawer);
  }

  guess(actor, { round, text }) {
    if (actor.id === this.drawer) throw new GameError('Stai disegnando tu.');
    if (round !== this.round || this.phase !== 'draw') return { over: true };
    if (this.guessed.has(actor.id)) return { right: true };
    const said = String(text ?? '').slice(0, 60);
    if (!plain(said)) throw new GameError('Scrivi una risposta.');
    if (!this.guessGates.has(actor.id)) this.guessGates.set(actor.id, bucket(GUESS_RATE, this.now));
    if (!this.guessGates.get(actor.id)()) throw new GameError('Troppo in fretta: aspetta un secondo.');
    if (!isRight(said, this.secret, this.known)) return { right: false };
    const { min, max } = GUESS_POINTS;
    const left = Math.max(0, this.deadline - this.now()) / DRAW_MS;
    this.guessed.set(actor.id, min + Math.round((max - min) * left));
    this.maybeFinish();
    this.changed();
    return { right: true };
  }

  /** Il disegno finisce prima se hanno indovinato tutti quelli collegati. */
  maybeFinish() {
    if (this.phase !== 'draw') return;
    const here = this.guessers();
    if (here.length && here.every((p) => this.guessed.has(p.id))) this.finishTurn();
  }

  drawerPoints() {
    if (!this.guessed.size) return 0;
    const all = new Set([...this.guessers().map((p) => p.id), ...this.guessed.keys()]);
    return Math.max(1, Math.round((DRAW_POINTS * this.guessed.size) / all.size));
  }

  // ---------- Fine del turno ----------

  /** Il master non aspetta chi disegna. `round` e `phase` dicono cosa stava guardando: un doppio tocco non salta due volte. */
  skip(actor, { round, phase }) {
    this.requireAdmin(actor);
    this.requirePhase('pick', 'draw');
    if (round !== this.round || phase !== this.phase) return;
    if (!this.isOnline(this.drawer)) this.voidBy = this.players.get(this.drawer)?.name ?? '';
    if (this.phase === 'pick') this.skipTurn();
    else this.finishTurn();
    this.changed();
  }

  /** Non ha ancora scelto la parola: si passa subito al prossimo, se c'è. */
  skipTurn() {
    if (this.isOnline(this.drawer)) this.countTurn();
    const next = this.upNext();
    if (next && this.online().length >= 2) this.beginTurn(next);
    else this.finishTurn();
  }

  countTurn() {
    this.drawn.set(this.drawer, this.lap);
  }

  finishTurn() {
    this.clearPhaseTimer();
    this.deadline = null;
    this.phase = 'reveal';
    if (this.secret) {
      this.countTurn();
      this.history.set(this.round, new Map([...this.guessed, [this.drawer, this.drawerPoints()]]));
    }
  }

  endGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('reveal');
    this.phase = 'final';
    this.changed();
  }

  newGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('final');
    this.resetRounds();
    this.pruneOffline();
    this.changed();
  }

  // ---------- Vista per i client ----------

  totals() {
    const totals = new Map([...this.players.keys()].map((id) => [id, 0]));
    for (const round of this.history.values()) {
      for (const [id, pts] of round) if (totals.has(id)) totals.set(id, totals.get(id) + pts);
    }
    return totals;
  }

  /**
   * Parola e proposte vanno solo a chi disegna. TV e altri telefoni, anche di chi ha già indovinato,
   * hanno al massimo il numero di lettere, a metà tempo; la parola a turno finito.
   */
  view({ role, player = null }) {
    const open = this.phase === 'reveal' || this.phase === 'final';
    const totals = this.totals();
    const last = this.history.get(this.round);
    const next = this.phase === 'reveal' ? this.upNext() : null;
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      lap: this.lap,
      laps: this.laps,
      mode: this.mode,
      options: { laps: LAPS, modes: MODES, minPlayers: MIN_PLAYERS, drawSec: DRAW_MS / 1000 },
      drawer: this.drawer,
      hint: this.phase === 'draw' && this.hinted
        ? this.secret.word.split(/[ ']+/).map((w) => w.length) : null,
      word: open ? this.secret?.word ?? null : null,
      voidBy: open ? this.voidBy : null,
      next: next?.id ?? null,
      phaseMs: { pick: PICK_MS, draw: DRAW_MS }[this.phase] ?? null,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      players: [...this.players.values()].map((p) => ({
        ...this.seat(p),
        total: totals.get(p.id),
        guessed: this.guessed.has(p.id),
        roundPoints: open ? last?.get(p.id) ?? null : null,
      })),
      ...this.baseView(),
    };
    if (player) {
      const mine = player.id === this.drawer;
      state.you = {
        id: player.id,
        name: player.name,
        isAdmin: player.id === this.adminId,
        drawing: mine,
        choices: mine && this.phase === 'pick' ? this.choices.map(({ word, level }) => ({ word, level })) : null,
        word: mine && this.phase === 'draw' ? this.secret.word : null,
        points: this.guessed.get(player.id) ?? null,
      };
    }
    return state;
  }
}
