// "Parole in catena": sette parole legate una all'altra, la prima e l'ultima scoperte.
// Tutti indovinano insieme quelle in mezzo, una alla volta; prima si risponde, più si prende.
// lobby -> play (intro -> guess -> reveal -> guess ... ) -> between -> play ... -> final -> lobby
// Dentro 'play' la pagina non cambia: sul telefono la tastiera resta aperta da una parola all'altra.
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';
import { stripAccents } from '../shared/text.js';
import { CHAINS } from './chains.js';
import { valueAt } from './public/js/points.js';

export { GameError, MAX_PLAYERS };

// ---------- Le scelte del gioco, tutte qui ----------
export const LENGTH = 7; // parole in una catena
export const COUNTS = [1, 3, 5, 7];
export const LEVELS = ['facile', 'media', 'difficile', 'mista'];
export const WORD_MS = 25_000;
export const INTRO_MS = 5_000; // si guarda la catena nuova
export const REVEAL_MS = 5_000;
export const TYPO_FROM = 6; // da quante lettere si perdona un errore di battitura
const LAST_HINT_AT = 0.8; // l'ultima lettera arriva a quattro quinti del tempo
// "Mista": si parte dalle facili e si finisce con le difficili.
const MIX = {
  1: ['media'],
  3: ['facile', 'media', 'difficile'],
  5: ['facile', 'facile', 'media', 'media', 'difficile'],
  7: ['facile', 'facile', 'media', 'media', 'media', 'difficile', 'difficile'],
};

/** Come la scrive un giocatore: maiuscolo, senza accenti, spazi e apostrofi. */
export const plain = (w) => stripAccents(w).toUpperCase().replace(/[^A-Z]/g, '');

/** Una lettera sbagliata, in più, in meno, o due vicine scambiate. */
export function oneTypo(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  if (a.length !== b.length) {
    const [long, short] = a.length > b.length ? [a, b] : [b, a];
    return long.slice(i + 1) === short.slice(i);
  }
  return a.slice(i + 1) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** La risposta vale? `others`: parole vere che non si possono prendere per un errore di battitura. */
export function matches(answer, word, others = []) {
  const a = plain(answer);
  const w = plain(word);
  if (a === w) return true;
  return w.length >= TYPO_FROM && oneTypo(a, w) && !others.some((o) => plain(o) === a);
}

/**
 * Quando si scopre ogni lettera: [{ at, index }], in ordine di tempo.
 * Si parte dalla prima. Le parole di 2 o 3 lettere partono coperte e ne scoprono una sola, più tardi.
 * Restano sempre coperte almeno due lettere (una, nelle parole di due).
 */
export function hintsFor(word, random = Math.random, totalMs = WORD_MS) {
  const n = [...word].length;
  if (n <= 3) return [{ at: totalMs * (n === 2 ? 0.6 : 0.4), index: 0 }];
  const rest = Array.from({ length: n - 1 }, (_, i) => i + 1);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  const more = Math.min(n - 2, Math.ceil(n * 0.6)) - 1;
  return [{ at: 0, index: 0 }, ...rest.slice(0, more)
    .map((index, i) => ({ at: Math.round((totalMs * LAST_HINT_AT * (i + 1)) / more), index }))];
}

export class Game extends Table {
  /** @param seen  le catene già uscite stasera: l'insieme sopravvive alla partita, e a chi cambia gioco e torna */
  constructor({ chains = CHAINS, seen = new Set(), ...options } = {}) {
    super(options);
    this.chains = chains;
    this.seen = seen;
    this.allWords = Object.values(chains).flat(2);
    this.count = 5;
    this.level = 'mista';
    this.resetRounds();
  }

  resetRounds() {
    this.clearPhaseTimer();
    this.phase = 'lobby';
    this.stage = null; // dentro 'play': intro, guess, reveal
    this.round = 0; // la catena in corso, da 1
    this.chain = null;
    this.played = []; // le catene di questa partita
    this.current = 0; // la parola in gioco, da 1 a 5
    this.scores = new Map(); // playerId -> punti della partita
    this.gained = new Map(); // playerId -> punti di questa catena
    this.answers = new Map(); // playerId -> { tries, points }: la parola in gioco
    this.able = new Set(); // chi c'era quando la parola è partita
    this.hints = [];
    this.shown = 0; // quante lettere sono scoperte
    this.startedAt = null;
    this.deadline = null;
  }

  // ---------- Agganci del tavolo ----------

  presenceChanged() { this.maybeReveal(); }
  forget(player) { this.able.delete(player.id); }
  hasPlayed(id) { return this.scores.has(id) || this.answers.has(id); }
  totals() { return new Map([...this.players.keys()].map((id) => [id, this.scores.get(id) ?? 0])); }

  // ---------- Impostazioni ----------

  setSettings(actor, { count, level }) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (count !== undefined && !COUNTS.includes(count)) throw new GameError('Numero di catene non valido.');
    if (level !== undefined && !LEVELS.includes(level)) throw new GameError('Difficoltà non valida.');
    this.count = count ?? this.count;
    this.level = level ?? this.level;
    this.changed();
  }

  // ---------- Catene ----------

  /** Mai due volte nella stessa partita; nella serata si ripetono solo quando le nuove sono finite. */
  pickChain() {
    const level = this.level === 'mista' ? MIX[this.count][this.round - 1] : this.level;
    const key = (c) => c.join(' ');
    const all = this.chains[level].filter((c) => !this.played.includes(c));
    let pool = all.filter((c) => !this.seen.has(key(c)));
    if (!pool.length) {
      for (const c of all) this.seen.delete(key(c));
      pool = all;
    }
    // Tra quelle rimaste, quelle con meno parole già viste in questa partita.
    const known = new Set(this.played.flat());
    const repeats = (c) => c.filter((w) => known.has(w)).length;
    const least = Math.min(...pool.map(repeats));
    pool = pool.filter((c) => repeats(c) === least);
    const chain = pool[Math.floor(this.random() * pool.length)];
    this.seen.add(key(chain));
    return chain;
  }

  start(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    this.nextChain();
  }

  /** Il master, tra una catena e l'altra. Dopo l'ultima si passa alla classifica finale. */
  next(actor) {
    this.requireAdmin(actor);
    this.requirePhase('between');
    if (this.round >= this.count) this.finish();
    else this.nextChain();
  }

  nextChain() {
    this.round += 1;
    this.chain = this.pickChain();
    this.played.push(this.chain);
    this.gained = new Map();
    this.answers = new Map();
    this.current = 0;
    this.phase = 'play';
    this.stage = 'intro';
    this.wait(INTRO_MS, () => this.startWord());
    this.changed();
  }

  wait(ms, fn) {
    this.deadline = this.now() + ms;
    this.schedule(ms, fn);
  }

  startWord() {
    this.current += 1;
    this.stage = 'guess';
    this.answers = new Map();
    this.able = new Set(this.players.keys());
    this.hints = hintsFor(this.word, this.random);
    this.shown = this.hints.filter((x) => x.at === 0).length;
    this.startedAt = this.now();
    this.deadline = this.startedAt + WORD_MS;
    this.scheduleHint();
    this.changed();
  }

  get word() { return this.chain[this.current]; }

  /** Un timer solo: la prossima lettera, oppure la fine del tempo. */
  scheduleHint() {
    const hint = this.hints[this.shown];
    const at = hint?.at ?? WORD_MS;
    this.schedule(Math.max(0, this.startedAt + at - this.now()), () => {
      if (!hint) return this.reveal();
      this.shown += 1;
      this.scheduleHint();
      return this.changed();
    });
  }

  /** @param n  la parola che il giocatore stava guardando: se intanto è cambiata non succede niente. */
  answer(actor, text, n) {
    if (this.phase !== 'play' || this.stage !== 'guess' || n !== this.current) return { late: true };
    if (!this.able.has(actor.id)) throw new GameError('Giochi dalla prossima parola.');
    if (!plain(text)) throw new GameError('Scrivi una parola.');
    const mine = this.answers.get(actor.id) ?? { tries: 0, points: 0 };
    if (mine.points) return { hit: true };
    mine.tries += 1;
    const hit = matches(text, this.word, this.allWords);
    if (hit) {
      mine.points = valueAt(this.now() - this.startedAt, WORD_MS);
      this.scores.set(actor.id, (this.scores.get(actor.id) ?? 0) + mine.points);
      this.gained.set(actor.id, (this.gained.get(actor.id) ?? 0) + mine.points);
    }
    this.answers.set(actor.id, mine);
    this.maybeReveal();
    this.changed();
    return { hit };
  }

  /** L'hanno presa tutti quelli collegati: inutile aspettare. */
  maybeReveal() {
    if (this.phase !== 'play' || this.stage !== 'guess') return;
    const here = this.online().filter((p) => this.able.has(p.id));
    if (here.length && here.every((p) => this.answers.get(p.id)?.points)) this.reveal();
  }

  reveal() {
    this.stage = 'reveal';
    this.wait(REVEAL_MS, () => (this.current < LENGTH - 2 ? this.startWord() : this.endChain()));
    this.changed();
  }

  endChain() {
    this.clearPhaseTimer();
    this.phase = 'between';
    this.stage = null;
    this.deadline = null;
    this.changed();
  }

  endGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('between');
    this.finish();
  }

  finish() {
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

  /**
   * La catena come la vedono tutti. Di una parola ancora da indovinare escono solo la lunghezza e le lettere
   * scoperte; di quelle dopo, niente, nemmeno la lunghezza.
   */
  chainView() {
    if (!this.chain || this.phase === 'lobby' || this.phase === 'final') return null;
    const over = this.phase === 'between';
    return this.chain.map((word, i) => {
      const open = over || i === 0 || i === LENGTH - 1 || i < this.current || (i === this.current && this.stage === 'reveal');
      if (open) return { word };
      if (i !== this.current) return {};
      const seen = new Set(this.hints.slice(0, this.shown).map((x) => x.index));
      return { letters: [...word].map((c, j) => (seen.has(j) ? c : null)) };
    });
  }

  view({ role, player = null }) {
    const totals = this.totals();
    const playing = this.phase === 'play';
    const state = {
      role,
      phase: this.phase,
      stage: this.stage,
      round: this.round,
      count: this.count,
      level: this.level,
      counts: COUNTS,
      levels: LEVELS,
      current: this.current,
      chain: this.chainView(),
      wordMs: WORD_MS,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      // Si vede chi l'ha presa e chi ci sta provando, mai cosa ha scritto.
      players: [...this.players.values()].map((p) => ({
        ...this.seat(p),
        total: totals.get(p.id),
        chainPoints: this.gained.get(p.id) ?? 0,
        points: playing ? this.answers.get(p.id)?.points ?? 0 : 0,
        tried: playing && this.answers.has(p.id),
      })),
      ...this.baseView(),
    };
    if (player) {
      state.you = {
        id: player.id,
        name: player.name,
        isAdmin: player.id === this.adminId,
        points: playing ? this.answers.get(player.id)?.points ?? 0 : 0,
        able: this.able.has(player.id),
      };
    }
    return state;
  }
}
