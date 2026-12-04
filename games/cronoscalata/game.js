// "Cronoscalata": una strada vera in salita, ognuno la guida dal suo telefono, conta solo il tempo.
// Una partita si corre su un tracciato solo: si fanno quanti giri si vuole e vale il tempo migliore.
// lobby -> countdown -> drive -> reveal -> countdown ... -> final -> lobby
//
// La guida gira sul telefono: il server tiene il cronometro, dove è arrivato ognuno (per la mappa
// sulla TV e per ripartire da lì se il telefono si riconnette) e chi ha tagliato il traguardo.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';

export { GameError, MAX_PLAYERS };
export const COUNTDOWN_MS = 4000;
export const DRIVE_LIMIT_MS = 8 * 60 * 1000;
export const MIN_LAP_MS = 20000; // sotto questo tempo non è un giro vero
export const POINTS = [10, 8, 6, 5, 4, 3, 2];

const here = dirname(fileURLToPath(import.meta.url));
/** I tracciati generati da tools/tracciati/genera.py. */
export const TRACKS = JSON.parse(readFileSync(join(here, 'public', 'tracciati', 'indice.json'), 'utf8'));

/** Punti per posizione nella classifica dei tempi migliori: 10, 8, 6, 5, 4, 3, 2, poi 1. */
export const pointsForPlace = (place) => POINTS[place - 1] ?? 1;

/**
 * Classifica per tempo, con i pari merito allo stesso posto. Chi non ha tempo resta in fondo senza posto.
 * @param entries  [{ id, timeMs }]
 */
export function rank(entries) {
  const rows = entries.map((e) => ({ id: e.id, timeMs: e.timeMs, place: null }));
  const timed = rows.filter((r) => r.timeMs !== null);
  for (const r of timed) r.place = timed.filter((o) => o.timeMs < r.timeMs).length + 1;
  return rows.sort((a, b) => (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity));
}

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

export class Game extends Table {
  constructor(options = {}) {
    super(options);
    this.tracks = options.tracks ?? TRACKS;
    this.trackId = this.tracks[0]?.id ?? null;
    this.resetRounds();
  }

  resetRounds() {
    this.clearPhaseTimer();
    this.phase = 'lobby';
    this.round = 0;
    this.sheets = new Map(); // playerId -> { doneMs, s }
    this.startedAt = null;
    this.deadline = null;
    this.history = new Map(); // round -> Map(playerId -> { timeMs, place })
    this.best = new Map(); // playerId -> miglior tempo della partita
  }

  get track() { return this.tracks.find((t) => t.id === this.trackId) ?? null; }

  // ---------- Agganci del tavolo ----------

  presenceChanged() { this.maybeFinish(); }

  forget(player) { this.sheets.delete(player.id); }

  hasPlayed(id) { return this.best.has(id) || [...this.history.values()].some((r) => r.has(id)) || this.sheets.has(id); }

  // ---------- Impostazioni ----------

  /** Il tracciato si sceglie prima del primo giro: poi tutta la partita si corre lì. */
  setTrack(actor, trackId) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (!this.tracks.some((t) => t.id === trackId)) throw new GameError('Questo tracciato non c\'è.');
    this.trackId = trackId;
    this.changed();
  }

  // ---------- Giro ----------

  startRound(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby', 'reveal');
    if (!this.track) throw new GameError('Non c\'è nessun tracciato.');
    const racers = this.online();
    if (!racers.length) throw new GameError('Serve almeno un giocatore.');
    this.round += 1;
    // Corre chi è collegato adesso; chi arriva dopo aspetta il giro successivo.
    this.sheets = new Map(racers.map((p) => [p.id, { doneMs: null, s: 0 }]));
    this.phase = 'countdown';
    this.startedAt = null;
    this.deadline = this.now() + COUNTDOWN_MS;
    this.schedule(COUNTDOWN_MS, () => this.startDrive());
    this.changed();
  }

  startDrive() {
    this.phase = 'drive';
    this.startedAt = this.now();
    this.deadline = this.startedAt + DRIVE_LIMIT_MS;
    this.schedule(DRIVE_LIMIT_MS, () => this.finishRound());
    this.maybeFinish(); // se nel frattempo se ne sono andati tutti
    this.changed();
  }

  /** Il foglio di chi sta guidando adesso. */
  driving(actor) {
    this.requirePhase('drive');
    const sheet = this.sheets.get(actor.id);
    if (!sheet) throw new GameError('Questo giro è partito prima che entrassi: aspetta il prossimo.');
    if (sheet.doneMs !== null) throw new GameError('Sei già arrivato.');
    return sheet;
  }

  /** Dove sei arrivato, in metri dalla partenza: serve alla mappa sulla TV e a ripartire da lì. */
  progress(actor, s) {
    const sheet = this.driving(actor);
    if (!finite(s)) return;
    const next = Math.max(0, Math.min(this.track.lunghezza, Math.round(s)));
    // la TV si aggiorna solo quando qualcuno si sposta di un buon pezzo
    const moved = Math.abs(next - sheet.s) >= this.track.lunghezza / 100;
    sheet.s = next;
    if (moved) this.changed();
  }

  /** Traguardo. */
  finish(actor) {
    const sheet = this.driving(actor);
    const ms = this.now() - this.startedAt;
    if (ms < MIN_LAP_MS) throw new GameError('Troppo presto per essere arrivati.');
    sheet.doneMs = ms;
    sheet.s = this.track.lunghezza;
    const prev = this.best.get(actor.id);
    if (prev === undefined || ms < prev) this.best.set(actor.id, ms);
    this.maybeFinish();
    this.changed();
    return { timeMs: ms, best: this.best.get(actor.id) === ms };
  }

  maybeFinish() {
    if (this.phase !== 'drive') return;
    const waiting = [...this.sheets.entries()].filter(([id, s]) => s.doneMs === null && (this.players.get(id)?.connections ?? 0) > 0);
    if (!waiting.length) this.finishRound();
  }

  stopRound(actor) {
    this.requireAdmin(actor);
    this.requirePhase('drive');
    this.finishRound();
  }

  finishRound() {
    this.clearPhaseTimer();
    this.deadline = null;
    this.phase = 'reveal';
    const rows = rank([...this.sheets.entries()].map(([id, s]) => ({ id, timeMs: s.doneMs })));
    this.history.set(this.round, new Map(rows.map((r) => [r.id, r])));
    this.changed();
  }

  endGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('reveal');
    this.phase = 'final';
    this.changed();
  }

  newGame(actor) {
    this.requireAdmin(actor);
    this.resetRounds();
    this.pruneOffline();
    this.changed();
  }

  // ---------- Classifica ----------

  /** La classifica dei tempi migliori della partita. */
  standings() {
    return rank([...this.players.keys()].map((id) => ({ id, timeMs: this.best.get(id) ?? null })));
  }

  /** I punti servono alle vittorie della serata: chi ha il tempo migliore ne ha di più. */
  totals() {
    const places = new Map(this.standings().map((r) => [r.id, r.place]));
    return new Map([...this.players.keys()].map((id) => [id, places.get(id) ? pointsForPlace(places.get(id)) : 0]));
  }

  // ---------- Vista per i client ----------

  view({ role, player = null }) {
    const standing = new Map(this.standings().map((r) => [r.id, r.place]));
    const last = this.history.get(this.round);
    const open = this.phase === 'reveal' || this.phase === 'final';
    const racing = this.phase === 'countdown' || this.phase === 'drive';
    const totals = this.totals();
    const players = [...this.players.values()].map((p) => {
      const sheet = this.sheets.get(p.id);
      const row = open ? last?.get(p.id) ?? null : null;
      return {
        ...this.seat(p),
        total: totals.get(p.id),
        racing: racing && !!sheet,
        s: sheet?.s ?? 0,
        doneMs: sheet?.doneMs ?? null,
        best: this.best.get(p.id) ?? null,
        place: standing.get(p.id) ?? null,
        result: row && { place: row.place, timeMs: row.timeMs },
      };
    });
    const t = this.track;
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      track: t,
      tracks: this.tracks.map(({ id, nome, citta, lunghezza, dislivello }) => ({ id, nome, citta, lunghezza, dislivello })),
      limitMs: DRIVE_LIMIT_MS,
      countdownMs: COUNTDOWN_MS,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      elapsedMs: this.startedAt !== null && this.phase === 'drive' ? this.now() - this.startedAt : null,
      players,
      ...this.baseView(),
    };
    if (player) {
      const sheet = this.sheets.get(player.id);
      state.you = {
        id: player.id,
        name: player.name,
        isAdmin: player.id === this.adminId,
        racing: !!sheet,
        s: sheet?.s ?? 0,
        doneMs: sheet?.doneMs ?? null,
        best: this.best.get(player.id) ?? null,
      };
    }
    return state;
  }
}
