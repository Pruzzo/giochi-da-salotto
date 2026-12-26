// "L'impostore": tutti ricevono la stessa parola, tranne uno. Gli indizi si dicono a voce, poi si vota.
// lobby -> cards -> clues -> talk -> vote -> (guess) -> reveal -> cards ... -> final -> lobby
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';
import { stripAccents } from '../shared/text.js';
import { WORDS } from './words.js';

export { GameError, MAX_PLAYERS };
export const MIN_PLAYERS = 3;
export const TWO_FROM = 7; // due impostori solo da qui in su
export const CLUE_ROUNDS = [1, 2];
export const TALKS = [60, 120, 180, 300];
export const HINTS = ['category', 'none'];
export const VOTE_MS = 60_000;
export const GUESS_MS = 45_000;
export const FREE_POINTS = 3; // l'impostore non scoperto
export const GUESS_POINTS = 2; // l'impostore scoperto che indovina la parola
export const VOTE_POINTS = 2; // chi vota giusto; con due impostori si divide sui due nomi

const ARTICLES = /^(il|lo|la|l|i|gli|le|un|uno|una) (?=.)/;
/** "Il Re Leone" e "re leone" sono la stessa risposta. */
export function plain(text) {
  return stripAccents(String(text ?? '')).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(ARTICLES, '');
}

/** Al massimo una lettera sbagliata, in più o in meno. */
function almost(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** La parola c'è? Dalle 5 lettere in su si perdona un errore di battitura (o un plurale). */
export function isRight(text, { word, also = [] }) {
  const said = plain(text);
  return !!said && [word, ...also].map(plain).some((w) => said === w || (w.length >= 5 && almost(said, w)));
}

/**
 * Chi finisce accusato: i più votati, tanti quanti gli impostori.
 * Chi è a pari voti sull'ultimo posto disponibile si salva.
 */
export function accusedBy(votes, count) {
  const tally = new Map();
  for (const picks of votes.values()) for (const id of picks) tally.set(id, (tally.get(id) ?? 0) + 1);
  const sorted = [...tally].sort((a, b) => b[1] - a[1]);
  const firstOut = sorted[count]?.[1] ?? 0;
  return sorted.slice(0, count).filter(([, n]) => n > firstOut).map(([id]) => id);
}

export class Game extends Table {
  constructor(options = {}) {
    super(options);
    this.words = options.words ?? WORDS;
    this.clueRounds = 1;
    this.talkSec = 120;
    this.hint = 'category';
    this.wantTwo = false;
    this.resetRounds();
  }

  resetRounds() {
    this.phase = 'lobby';
    this.round = 0;
    this.used = new Set();
    this.history = new Map(); // round -> Map(playerId -> punti)
    this.clearRound();
  }

  clearRound() {
    this.clearPhaseTimer();
    this.deadline = null;
    this.secret = null;
    this.seats = []; // chi gioca questo turno: chi entra dopo guarda
    this.impostors = new Set();
    this.seen = new Set();
    this.turns = []; // chi parla, in ordine, per tutti i giri
    this.turn = 0;
    this.ready = new Set();
    this.votes = new Map(); // playerId -> [nomi scelti]
    this.accused = [];
    this.guesses = new Map(); // impostore -> { text, right }
    this.voidBy = null; // { name, impostor } chi uscendo ha fatto saltare il turno
  }

  // ---------- Agganci del tavolo ----------

  hasPlayed(id) {
    return this.seats.includes(id) || [...this.history.values()].some((round) => round.has(id));
  }

  /** Chi si disconnette tiene il posto (il telefono si blocca di continuo). Solo chi esce lo lascia. */
  forget(player) {
    const { id } = player;
    if (!this.seats.includes(id) || !['cards', 'clues', 'talk', 'vote', 'guess'].includes(this.phase)) return;
    this.seats = this.seats.filter((s) => s !== id);
    const impostor = this.impostors.has(id);
    if (this.phase === 'guess') { // ormai scoperto: uscire non annulla il turno
      if (impostor) this.afterGuess();
      return;
    }
    if (impostor || this.seats.length < MIN_PLAYERS) {
      this.voidBy = { name: player.name, impostor };
      this.finishRound();
      return;
    }
    this.turns = this.turns.filter((t, i) => i < this.turn || t !== id);
    this.votes.delete(id);
    // Chi aveva votato lui vota di nuovo.
    for (const [voter, picks] of this.votes) if (picks.includes(id)) this.votes.delete(voter);
    this.moveOn();
  }

  // ---------- Impostazioni ----------

  setSettings(actor, { clueRounds, talkSec, hint, impostors }) {
    this.requireAdmin(actor);
    this.requirePhase('lobby', 'reveal');
    if (clueRounds !== undefined) {
      if (!CLUE_ROUNDS.includes(clueRounds)) throw new GameError('Numero di giri non valido.');
      this.clueRounds = clueRounds;
    }
    if (talkSec !== undefined) {
      if (!TALKS.includes(talkSec)) throw new GameError('Durata non valida.');
      this.talkSec = talkSec;
    }
    if (hint !== undefined) {
      if (!HINTS.includes(hint)) throw new GameError('Aiuto non valido.');
      this.hint = hint;
    }
    if (impostors !== undefined) {
      if (![1, 2].includes(impostors)) throw new GameError('Numero di impostori non valido.');
      if (impostors === 2 && this.online().length < TWO_FROM) throw new GameError(`Due impostori solo da ${TWO_FROM} giocatori in su.`);
      this.wantTwo = impostors === 2;
    }
    this.changed();
  }

  /** Quanti impostori ci saranno (o ci sono) in questo turno. */
  impostorCount() {
    if (this.impostors.size) return this.impostors.size;
    return this.wantTwo && this.online().length >= TWO_FROM ? 2 : 1;
  }

  // ---------- Turno ----------

  shuffled(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  pickWord() {
    if (this.used.size >= this.words.length) this.used.clear();
    const pool = this.words.filter((w) => !this.used.has(w));
    const word = pool[Math.floor(this.random() * pool.length)];
    this.used.add(word);
    return word;
  }

  startRound(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby', 'reveal');
    const here = this.online().map((p) => p.id);
    if (here.length < MIN_PLAYERS) throw new GameError(`Servono almeno ${MIN_PLAYERS} giocatori.`);
    this.clearRound();
    const count = this.impostorCount();
    this.round += 1;
    this.secret = this.pickWord();
    // Prima la fila, poi gli impostori tra chi non apre: chi parla per primo non ha indizi da cui copiare.
    // Dal secondo posto in poi sono tutti alla pari. Spostare l'impostore a cose fatte lo tradirebbe.
    // In 3 può aprire anche lui: se no il primo sarebbe innocente di sicuro e resterebbero due sospetti.
    this.seats = this.shuffled(here);
    const pool = here.length > 3 ? this.seats.slice(1) : this.seats;
    this.impostors = new Set(this.shuffled(pool).slice(0, count));
    this.turns = Array.from({ length: this.clueRounds }, () => this.seats).flat();
    this.phase = 'cards';
    this.changed();
  }

  requireSeat(actor) {
    if (!this.seats.includes(actor.id)) throw new GameError('Questo turno lo guardi: giochi dal prossimo.');
  }

  /** Ha girato la sua carta. */
  sawCard(actor) {
    this.requirePhase('cards');
    this.requireSeat(actor);
    this.seen.add(actor.id);
    this.moveOn();
    this.changed();
  }

  /** Ha detto il suo indizio a voce. */
  saidClue(actor) {
    this.requirePhase('clues');
    if (this.turns[this.turn] !== actor.id) throw new GameError('Non è il tuo turno.');
    this.turn += 1;
    this.moveOn();
    this.changed();
  }

  readyToVote(actor) {
    this.requirePhase('talk');
    this.requireSeat(actor);
    this.ready.add(actor.id);
    this.moveOn();
    this.changed();
  }

  /** Il master non aspetta chi si è perso. `phase` e `turn` dicono cosa stava guardando: un doppio tocco non salta due volte. */
  advance(actor, { phase, turn }) {
    this.requireAdmin(actor);
    this.requirePhase('cards', 'clues', 'talk');
    if (phase !== this.phase || (phase === 'clues' && turn !== this.turn)) return;
    if (phase === 'cards') this.phase = 'clues';
    else if (phase === 'clues') { this.turn += 1; this.moveOn(); }
    else this.startVote();
    this.changed();
  }

  vote(actor, picks) {
    this.requirePhase('vote');
    this.requireSeat(actor);
    if (this.votes.has(actor.id)) throw new GameError('Hai già votato.');
    const names = [...new Set(Array.isArray(picks) ? picks : [])];
    if (names.length !== this.impostors.size) throw new GameError(this.impostors.size === 2 ? 'Scegli due nomi.' : 'Scegli un nome.');
    if (names.includes(actor.id)) throw new GameError('Non puoi votare te stesso.');
    if (!names.every((id) => this.seats.includes(id))) throw new GameError('Questo giocatore non è in gioco.');
    this.votes.set(actor.id, names);
    this.moveOn();
    this.changed();
  }

  guess(actor, text) {
    this.requirePhase('guess');
    if (!this.caught().includes(actor.id)) throw new GameError('Tocca all\'impostore.');
    if (this.guesses.has(actor.id)) throw new GameError('Hai già risposto.');
    const said = String(text ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!plain(said)) throw new GameError('Scrivi la parola.');
    this.guesses.set(actor.id, { text: said, right: isRight(said, this.secret) });
    this.afterGuess();
    this.changed();
  }

  /** Se tutti hanno fatto la loro parte, si passa alla fase dopo. */
  moveOn() {
    const all = (set) => this.seats.every((id) => set.has(id));
    if (this.phase === 'cards' && all(this.seen)) this.phase = 'clues';
    else if (this.phase === 'clues' && this.turn >= this.turns.length) this.startTalk();
    else if (this.phase === 'talk' && all(this.ready)) this.startVote();
    else if (this.phase === 'vote' && all(this.votes)) this.closeVote();
  }

  timed(phase, ms, next) {
    this.phase = phase;
    this.deadline = this.now() + ms;
    this.schedule(ms, () => { next(); this.changed(); });
  }

  startTalk() { this.timed('talk', this.talkSec * 1000, () => this.startVote()); }
  startVote() { this.timed('vote', VOTE_MS, () => this.closeVote()); }

  closeVote() {
    this.accused = accusedBy(this.votes, this.impostors.size);
    if (this.caught().length) this.timed('guess', GUESS_MS, () => this.finishRound());
    else this.finishRound();
  }

  caught() {
    return this.accused.filter((id) => this.impostors.has(id));
  }

  afterGuess() {
    if (this.caught().every((id) => this.guesses.has(id) || !this.seats.includes(id))) this.finishRound();
  }

  pointsOf(id) {
    if (this.impostors.has(id)) {
      if (!this.accused.includes(id)) return FREE_POINTS;
      return this.guesses.get(id)?.right ? GUESS_POINTS : 0;
    }
    const right = (this.votes.get(id) ?? []).filter((v) => this.impostors.has(v)).length;
    return right * (VOTE_POINTS / this.impostors.size);
  }

  finishRound() {
    this.clearPhaseTimer();
    this.deadline = null;
    this.phase = 'reveal';
    this.history.set(this.round, new Map(this.voidBy ? [] : this.seats.map((id) => [id, this.pointsOf(id)])));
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
   * La parola e l'impostore non escono dal server prima della fine del turno: ogni telefono riceve
   * solo la sua carta, la TV nessuna. Durante il voto si sa chi ha votato, non per chi.
   */
  view({ role, player = null }) {
    const open = this.phase === 'reveal' || this.phase === 'final';
    const totals = this.totals();
    const last = this.history.get(this.round);
    const caught = this.phase === 'guess' || open ? this.caught() : [];
    const doneIn = { cards: this.seen, talk: this.ready, vote: this.votes }[this.phase];
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      clueRounds: this.clueRounds,
      talkSec: this.talkSec,
      hint: this.hint,
      impostors: this.impostorCount(),
      options: { clueRounds: CLUE_ROUNDS, talks: TALKS, hints: HINTS, twoFrom: TWO_FROM, minPlayers: MIN_PLAYERS },
      points: { free: FREE_POINTS, guess: GUESS_POINTS, vote: VOTE_POINTS / this.impostorCount() },
      category: this.secret && (open || this.hint === 'category') ? this.secret.category : null,
      seats: this.seats,
      turn: this.turn,
      lap: this.turns.slice(0, this.turn + 1).filter((id) => id === this.turns[this.turn]).length,
      speaker: this.phase === 'clues' ? this.turns[this.turn] : null,
      upNext: this.phase === 'clues' ? this.turns.slice(this.turn + 1) : [],
      phaseMs: { talk: this.talkSec * 1000, vote: VOTE_MS, guess: GUESS_MS }[this.phase] ?? null,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      caught,
      word: open ? this.secret?.word ?? null : null,
      accused: open ? this.accused : [],
      voidBy: open ? this.voidBy : null,
      players: [...this.players.values()].map((p) => ({
        ...this.seat(p),
        total: totals.get(p.id),
        roundPoints: open ? last?.get(p.id) ?? null : null,
        playing: this.seats.includes(p.id),
        done: !!doneIn?.has(p.id),
        impostor: open ? this.impostors.has(p.id) : null,
        votedFor: open ? this.votes.get(p.id) ?? [] : null,
        guess: open ? this.guesses.get(p.id) ?? null : null,
      })),
      ...this.baseView(),
    };
    if (player) {
      const playing = this.seats.includes(player.id);
      const impostor = this.impostors.has(player.id);
      state.you = {
        id: player.id,
        name: player.name,
        isAdmin: player.id === this.adminId,
        playing,
        card: playing && this.secret && !open ? {
          impostor,
          word: impostor ? null : this.secret.word,
          category: impostor && this.hint === 'none' ? null : this.secret.category,
          partners: impostor ? [...this.impostors].filter((id) => id !== player.id).map((id) => this.players.get(id)?.name) : [],
        } : null,
        votedFor: this.votes.get(player.id) ?? [],
      };
    }
    return state;
  }
}
