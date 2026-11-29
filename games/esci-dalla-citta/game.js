// "Esci dalla città": la TV mostra la mappa per pochi secondi, poi ognuno guida in prima persona
// sul suo telefono e cerca l'uscita a memoria, tra volanti e posti di blocco. Vince chi esce prima.
// lobby -> map -> countdown -> drive -> reveal -> map ... -> final -> lobby
//
// La guida gira sul telefono: il server tiene il tempo, le fermate della polizia, la strada fatta
// (per rivederla a fine turno) e chi è uscito.
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';
import { LEVELS, SIZES, makeCity } from './public/js/city.js';

export { GameError, MAX_PLAYERS };
export const SIZE_OPTIONS = Object.keys(SIZES);
export const LEVEL_OPTIONS = Object.keys(LEVELS);
export const COUNTDOWN_MS = 3000;
export const DRIVE_LIMIT_MS = 180000;
export const STOP_MS = 5000; // quanto ti tiene ferma la polizia
export const PEEK_MS = 5000; // quanto si rivede la mappa, a Facile
export const MAX_TRACE = 600;
export const POINTS = [10, 8, 6, 5, 4, 3, 2];

/** Punti per posizione: 10, 8, 6, 5, 4, 3, 2, poi 1. */
export const pointsForPlace = (place) => POINTS[place - 1] ?? 1;

/**
 * La classifica di un turno: conta solo il tempo per uscire. Chi resta in città prende 0.
 * @param sheets  [{ id, doneMs, caught }]
 */
export function scoreRound(sheets) {
  const rows = sheets.map((s) => ({ id: s.id, timeMs: s.doneMs, caught: s.caught, place: null, points: 0 }));
  const out = rows.filter((r) => r.timeMs !== null);
  for (const r of out) {
    r.place = out.filter((o) => o.timeMs < r.timeMs).length + 1;
    r.points = pointsForPlace(r.place);
  }
  return rows.sort((a, b) => (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity));
}

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

export class Game extends Table {
  constructor(options) {
    super(options);
    this.size = 'media';
    this.level = 'normale';
    this.resetRounds();
  }

  resetRounds() {
    this.clearPhaseTimer();
    this.phase = 'lobby';
    this.round = 0;
    this.seed = null;
    this.city = null;
    this.sheets = new Map(); // playerId -> { doneMs, caught, peeks, trace: [[x, y, a]] }
    this.startedAt = null;
    this.deadline = null;
    this.history = new Map(); // round -> Map(playerId -> riga della classifica)
  }

  get rules() { return LEVELS[this.level]; }

  // ---------- Agganci del tavolo ----------

  presenceChanged() { this.maybeFinish(); }

  forget(player) { this.sheets.delete(player.id); }

  hasPlayed(id) {
    return [...this.history.values()].some((round) => round.has(id)) || this.sheets.has(id);
  }

  // ---------- Impostazioni ----------

  setSettings(actor, { size, level }) {
    this.requireAdmin(actor);
    this.requirePhase('lobby', 'reveal');
    if (size !== undefined) {
      if (!SIZE_OPTIONS.includes(size)) throw new GameError('La città può essere piccola, media o grande.');
      this.size = size;
    }
    if (level !== undefined) {
      if (!LEVEL_OPTIONS.includes(level)) throw new GameError('Livello non valido.');
      this.level = level;
    }
    this.changed();
  }

  // ---------- Turno ----------

  startRound(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby', 'reveal');
    const racers = this.online();
    if (!racers.length) throw new GameError('Serve almeno un giocatore.');
    this.round += 1;
    this.seed = Math.floor(this.random() * 2 ** 32);
    this.city = makeCity(this.seed, { size: this.size, level: this.level });
    // Gioca chi è collegato adesso; chi arriva dopo aspetta il turno successivo.
    this.sheets = new Map(racers.map((p) => [p.id, { doneMs: null, caught: 0, peeks: 0, trace: [] }]));
    this.phase = 'map';
    this.startedAt = null;
    this.deadline = this.now() + this.rules.mapSec * 1000;
    this.schedule(this.rules.mapSec * 1000, () => this.startCountdown());
    this.changed();
  }

  startCountdown() {
    this.phase = 'countdown';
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
    if (!sheet) throw new GameError('Questo turno è iniziato prima che entrassi: aspetta il prossimo.');
    if (sheet.doneMs !== null) throw new GameError('Sei già fuori dalla città.');
    return sheet;
  }

  /** La strada fatta, a pezzi: serve a rivederla a fine turno e a ripartire da lì se il telefono si riconnette. */
  trace(actor, points) {
    const sheet = this.driving(actor);
    if (!Array.isArray(points)) return;
    const { w, h } = this.city;
    for (const p of points.slice(0, 60)) {
      if (!Array.isArray(p) || !p.slice(0, 3).every(finite)) continue;
      const [x, y, a] = p;
      if (x < -2 || y < -2 || x > w + 2 || y > h + 2) continue;
      if (sheet.trace.length < MAX_TRACE) sheet.trace.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(a * 100) / 100]);
    }
    // niente changed(): la strada fatta non cambia niente sugli altri schermi fino a fine turno
  }

  /** Una volante ti ha preso. */
  caught(actor) {
    const sheet = this.driving(actor);
    sheet.caught += 1;
    this.changed();
  }

  /** A Facile si rivede la mappa una volta, con l'auto ferma. */
  peek(actor) {
    const sheet = this.driving(actor);
    if (sheet.peeks >= this.rules.peeks) throw new GameError(this.rules.peeks ? 'La mappa l’hai già rivista.' : 'A questo livello la mappa non si rivede.');
    sheet.peeks += 1;
    this.changed();
  }

  /** Fuori dalla città. */
  escape(actor) {
    const sheet = this.driving(actor);
    sheet.doneMs = this.now() - this.startedAt;
    this.maybeFinish();
    this.changed();
    return { timeMs: sheet.doneMs };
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
    const rows = scoreRound([...this.sheets.entries()].map(([id, s]) => ({ id, doneMs: s.doneMs, caught: s.caught })));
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

  // ---------- Vista per i client ----------

  totals() {
    const totals = new Map([...this.players.keys()].map((id) => [id, 0]));
    for (const round of this.history.values()) {
      for (const [id, row] of round) if (totals.has(id)) totals.set(id, totals.get(id) + row.points);
    }
    return totals;
  }

  /**
   * Tutti ricevono il seme della città: la TV la disegna, i telefoni ci guidano dentro.
   * La strada fatta da ciascuno si vede solo a fine turno.
   */
  view({ role, player = null }) {
    const open = this.phase === 'reveal' || this.phase === 'final';
    const totals = this.totals();
    const last = this.history.get(this.round);
    const racing = ['map', 'countdown', 'drive'].includes(this.phase);
    const players = [...this.players.values()].map((p) => {
      const sheet = this.sheets.get(p.id);
      const row = open ? last?.get(p.id) ?? null : null;
      return {
        ...this.seat(p),
        total: totals.get(p.id),
        racing: racing && !!sheet,
        caught: sheet?.caught ?? 0,
        doneMs: sheet?.doneMs ?? null,
        result: row && { place: row.place, points: row.points, timeMs: row.timeMs, caught: row.caught },
        trace: open && sheet ? sheet.trace.map(([x, y]) => [x, y]) : null,
      };
    });
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      size: this.size,
      level: this.level,
      sizeOptions: SIZE_OPTIONS,
      levelOptions: LEVEL_OPTIONS,
      levels: LEVELS,
      city: this.city && { seed: this.seed, size: this.city.size, level: this.city.level },
      stopMs: STOP_MS,
      peekMs: PEEK_MS,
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
        caught: sheet?.caught ?? 0,
        peeksLeft: sheet ? Math.max(0, this.rules.peeks - sheet.peeks) : 0,
        doneMs: sheet?.doneMs ?? null,
        last: sheet?.trace.at(-1) ?? null,
      };
    }
    return state;
  }
}
