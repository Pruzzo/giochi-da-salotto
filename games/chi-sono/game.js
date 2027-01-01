// "Chi sono?": ognuno scrive un personaggio, che passa a chi gli siede dopo. Poi, a turno, si fanno domande a voce
// finché si indovina il proprio. lobby -> write -> play -> final -> lobby
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';

export { GameError, MAX_PLAYERS };
export const MIN_PLAYERS = 2;
export const MAX_LETTERS = 30;

export class Game extends Table {
  constructor(options = {}) {
    super(options);
    this.resetRounds();
  }

  resetRounds() {
    this.phase = 'lobby';
    this.round = 0;
    this.seats = []; // chi gioca, in senso orario: l'ordine in cui si è entrati nella stanza
    this.written = new Map(); // chi scrive -> personaggio
    this.secrets = new Map(); // chi deve indovinare -> { character, author }
    this.arrivals = []; // chi ha indovinato, in ordine
    this.size = 0; // in quanti si è partiti
    this.current = null;
    this.turn = 0;
  }

  // ---------- Agganci del tavolo ----------

  hasPlayed(id) {
    return this.arrivals.includes(id) || (this.phase === 'final' && this.secrets.has(id));
  }

  /** Chi si disconnette tiene il posto (il telefono si blocca di continuo). Solo chi esce lo lascia. */
  forget({ id }) {
    if (!this.seats.includes(id) || !['write', 'play'].includes(this.phase)) return;
    const next = this.after(id);
    this.seats = this.seats.filter((s) => s !== id);
    if (this.phase === 'write') {
      this.written.delete(id);
      if (this.seats.length < MIN_PLAYERS) this.resetRounds();
      else this.dealIfReady();
      return;
    }
    if (!this.arrivals.includes(id)) this.secrets.delete(id);
    if (this.seats.length < MIN_PLAYERS || !this.pending().length) this.finish();
    else if (this.current === id) this.goTo(next);
  }

  // ---------- Si scrive ----------

  start(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    const here = this.online().map((p) => p.id);
    if (here.length < MIN_PLAYERS) throw new GameError(`Servono almeno ${MIN_PLAYERS} giocatori.`);
    this.resetRounds();
    this.round = 1;
    this.seats = here;
    this.phase = 'write';
    this.changed();
  }

  requireSeat(actor) {
    if (!this.seats.includes(actor.id)) throw new GameError('Questa partita la guardi: giochi dalla prossima.');
  }

  /** "Ho finito": il personaggio è consegnato e non si cambia più. */
  write(actor, text) {
    this.requirePhase('write');
    this.requireSeat(actor);
    if (this.written.has(actor.id)) throw new GameError('Il tuo personaggio l’hai già consegnato.');
    const character = String(text ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_LETTERS).trim();
    if (!character) throw new GameError('Scrivi un personaggio.');
    this.written.set(actor.id, character);
    this.dealIfReady();
    this.changed();
  }

  /** Il master non aspetta chi si è perso: chi non ha scritto guarda. */
  skipMissing(actor) {
    this.requireAdmin(actor);
    this.requirePhase('write');
    if (this.written.size < MIN_PLAYERS) throw new GameError(`Servono almeno ${MIN_PLAYERS} personaggi.`);
    this.seats = this.seats.filter((id) => this.written.has(id));
    this.dealIfReady();
    this.changed();
  }

  /** Quando tutti hanno finito, ogni personaggio passa al giocatore dopo; quello dell'ultimo va al primo. */
  dealIfReady() {
    if (!this.seats.every((id) => this.written.has(id))) return;
    this.seats.forEach((author, i) => {
      const receiver = this.seats[(i + 1) % this.seats.length];
      this.secrets.set(receiver, { character: this.written.get(author), author: this.players.get(author).name });
    });
    this.size = this.seats.length;
    this.phase = 'play';
    this.goTo(this.seats[0]);
  }

  // ---------- Si indovina ----------

  /** Chi deve ancora indovinare. */
  pending() {
    return this.seats.filter((id) => !this.arrivals.includes(id));
  }

  /** Il prossimo in senso orario che non ha ancora indovinato. */
  after(id) {
    const i = this.seats.indexOf(id);
    return [...this.seats.slice(i + 1), ...this.seats.slice(0, i + 1)].find((s) => !this.arrivals.includes(s)) ?? null;
  }

  goTo(id) {
    this.current = id;
    this.turn += 1;
  }

  /** Lo segna uno qualunque degli altri, mai chi sta giocando. `turn` dice cosa stava guardando: due tocchi insieme valgono uno. */
  guessed(actor, turn) {
    this.requirePhase('play');
    this.requireSeat(actor);
    if (turn !== this.turn) return;
    if (actor.id === this.current) throw new GameError('Sono gli altri a dire se hai indovinato.');
    this.arrivals.push(this.current);
    if (this.pending().length) this.goTo(this.after(this.current));
    else this.finish();
    this.changed();
  }

  /** Passa il turno: chi gioca, o un altro se lui si è perso. */
  pass(actor, turn) {
    this.requirePhase('play');
    this.requireSeat(actor);
    if (turn !== this.turn) return;
    this.goTo(this.after(this.current));
    this.changed();
  }

  finish() {
    this.phase = 'final';
    this.current = null;
  }

  endGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('play');
    this.finish();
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

  /** Non si mostrano punti: servono solo a dare la vittoria della serata a chi ha indovinato per primo. */
  totals() {
    return new Map([...this.players.keys()].map((id) => {
      const i = this.arrivals.indexOf(id);
      return [id, i < 0 ? 0 : this.size - i];
    }));
  }

  /**
   * Chi può leggere il personaggio di `id`. Finché non è indovinato: mai il diretto interessato, mai la TV
   * (la vede anche lui), mai chi è entrato dopo (potrebbe essere lui con un altro telefono).
   */
  canRead(player, id) {
    if (!this.secrets.has(id)) return false;
    if (this.arrivals.includes(id)) return true;
    if (!player || player.id === id || !this.seats.includes(player.id)) return false;
    return this.phase === 'final' || this.current === id;
  }

  view({ role, player = null }) {
    const totals = this.totals();
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      options: { minPlayers: MIN_PLAYERS, maxLetters: MAX_LETTERS },
      seats: this.seats,
      turn: this.turn,
      current: this.current,
      left: this.phase === 'play' ? this.pending().length : 0,
      arrivals: this.arrivals,
      players: [...this.players.values()].map((p) => {
        const secret = this.canRead(player, p.id) ? this.secrets.get(p.id) : null;
        return {
          ...this.seat(p),
          total: totals.get(p.id),
          playing: this.seats.includes(p.id),
          done: this.written.has(p.id),
          place: this.arrivals.indexOf(p.id) + 1 || null,
          character: secret?.character ?? null,
          author: secret?.author ?? null,
        };
      }),
      ...this.baseView(),
    };
    if (player) {
      state.you = {
        id: player.id,
        name: player.name,
        isAdmin: player.id === this.adminId,
        playing: this.seats.includes(player.id),
        written: this.phase === 'write' ? this.written.get(player.id) ?? null : null,
      };
    }
    return state;
  }
}
