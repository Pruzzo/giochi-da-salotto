// "Rally a due": una squadra, un'auto, colline inventate piene di bivi. Il pilota guida nella nebbia e il bivio
// lo vede quando ci arriva; il navigatore ha le indicazioni (al terzo bivio a sinistra…) e gliele dice in tempo.
// Chi sbaglia finisce su un ramo cieco: il telefono del pilota lampeggia di rosso e bisogna tornare indietro.
// Il percorso lo sceglie il master prima di ogni turno (tools/percorsi-nebbia li genera).
// Le fasi (squadre, ruoli che si scambiano, turni, pausa) sono quelle comuni di games/shared/teams.js.
//
// La guida gira sul telefono del pilota (il motore di prova di Cronoscalata): il server tiene il cronometro,
// dove è arrivata ogni squadra, se è su una strada sbagliata, quante volte ha sbagliato e chi è arrivato.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameError, MAX_PLAYERS } from '../shared/table.js';
import { TeamTable } from '../shared/teams.js';

export { GameError, MAX_PLAYERS };

export const ROLES = [
  { id: 'pilota', label: 'Pilota' },
  { id: 'navigatore', label: 'Navigatore' },
];
export const DURATIONS = [480, 600, 720, 900];
/** Quanti metri si vedono nella nebbia. */
export const FOG = { leggera: 90, fitta: 45 };
export const COUNTDOWN_MS = 4000;
/** Sotto questo tempo non è un giro vero. */
export const MIN_RUN_MS = 60000;
export const POINTS = [10, 8, 6, 5, 4, 3];

const here = dirname(fileURLToPath(import.meta.url));
const INDEX = join(here, 'public', 'percorsi', 'indice.json');
/** I percorsi, dal loro indice: nome, lunghezza, dislivello e le indicazioni a ogni bivio. */
export function loadTracks() {
  return JSON.parse(readFileSync(INDEX, 'utf8'))
    .map((t) => ({ id: t.id, nome: t.nome, citta: t.citta, lunghezza: t.lunghezza, dislivello: t.dislivello, bivi: t.bivi }));
}

const TRACKS = loadTracks();
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** Punti per posizione all'arrivo: 10, 8, 6, 5, 4, 3, poi 2. Chi non arriva, niente. */
export function pointsFor(team) {
  if (!team.outcome?.success) return 0;
  return POINTS[(team.rank ?? 99) - 1] ?? 2;
}

export class Game extends TeamTable {
  constructor(options = {}) {
    super({
      roles: ROLES,
      settings: { defaults: { durationSec: 600, nebbia: 'leggera', strada: (options.tracks ?? TRACKS)[0].id }, options: { durationSec: DURATIONS, nebbia: Object.keys(FOG), strada: (options.tracks ?? TRACKS).map((t) => t.id) } },
      ...options,
    });
    this.tracks = options.tracks ?? TRACKS;
    this.turnTrackId = null;
  }

  /** La strada del turno in corso (o appena finito); prima del via, quella scelta per il prossimo. */
  get track() {
    const id = this.phase === 'playing' || this.phase === 'result' ? this.turnTrackId ?? this.settings.strada : this.settings.strada;
    return this.tracks.find((t) => t.id === id) ?? this.tracks[0];
  }

  go(actor) {
    this.turnTrackId = this.settings.strada;
    super.go(actor);
  }

  // ---------- Il turno ----------

  /** Tutte le squadre partono insieme, dopo il 3, 2, 1. */
  setupTeam() {
    return { round: this.round, trackId: this.turnTrackId, fog: FOG[this.settings.nebbia], startAt: this.now() + COUNTDOWN_MS, s: 0, kmh: 0, doneMs: null, bumps: 0, wrong: false, errors: 0 };
  }

  /** La squadra di chi guida, se è il pilota. */
  pilotTeam(actor) {
    const team = this.playingTeam(actor);
    if (this.roleOf(team, actor.id) !== 'pilota') throw new GameError('Guida il pilota: tu leggi le note.');
    return team;
  }

  /**
   * Dove è arrivata l'auto, in metri dalla partenza, quanto va forte e se è su una strada sbagliata:
   * servono al navigatore e alla TV. Ogni volta che si imbocca una strada sbagliata è un errore.
   */
  progress(actor, s, kmh, wrong) {
    const b = this.pilotTeam(actor).board;
    if (b.doneMs !== null) return;
    if (finite(s)) b.s = Math.max(0, Math.min(this.track.lunghezza, Math.round(s)));
    if (finite(kmh)) b.kmh = Math.max(0, Math.min(400, Math.round(kmh)));
    if (typeof wrong === 'boolean') {
      if (wrong && !b.wrong) b.errors += 1;
      b.wrong = wrong;
    }
    this.changed();
  }

  /** Un urto contro qualcosa: si contano, a fine turno si vedono. */
  bump(actor) {
    const b = this.pilotTeam(actor).board;
    b.bumps += 1;
  }

  /** Traguardo. */
  finish(actor) {
    const team = this.pilotTeam(actor);
    const b = team.board;
    const ms = this.now() - b.startAt;
    if (ms < MIN_RUN_MS) throw new GameError('Troppo presto per essere arrivati.');
    b.doneMs = ms;
    b.s = this.track.lunghezza;
    b.kmh = 0;
    b.wrong = false;
    this.finishTeam(team, { success: true, timeMs: ms, bumps: b.bumps, errors: b.errors });
    this.changed();
    return { timeMs: ms };
  }

  teamTimeout(team) {
    return { success: false, s: team.board.s, bumps: team.board.bumps, errors: team.board.errors };
  }

  teamPoints(team) {
    return pointsFor(team);
  }

  // ---------- Cosa vede chi ----------

  teamView(team, viewer) {
    const b = team.board;
    const common = { s: b.s, kmh: b.kmh, doneMs: b.doneMs, bumps: b.bumps, wrong: b.wrong, errors: b.errors, startInMs: Math.max(0, b.startAt - this.now()), elapsedMs: Math.max(0, this.now() - b.startAt) };
    if (viewer.role === 'tv') return common;
    if (!viewer.member) return null;
    return { ...common, role: viewer.teamRole, fog: b.fog, trackId: b.trackId };
  }

  view(args) {
    return { ...super.view(args), track: this.track, tracks: this.tracks.map(({ id, nome, citta, lunghezza, dislivello }) => ({ id, nome, citta, lunghezza, dislivello })) };
  }
}
