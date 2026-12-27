// Umani contro lupi: di notte i lupi scelgono una vittima, di giorno il paese prova a scoprirli.
// lobby -> narrator -> roles -> night -> dawn -> talk -> nominate -> defense -> ballot -> dusk -> night ... -> final -> lobby
// Il narratore porta avanti le fasi: niente parte da solo, tranne il voto quando scade il tempo per parlare.
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';

export { GameError, MAX_PLAYERS };
export const MIN_SEATS = 6; // chi ha un ruolo, senza il narratore
export const MIN_PLAYERS = MIN_SEATS + 1;
export const TALK_MS = 180_000;
/** Le fasi in cui la partita è in corso e i ruoli sono segreti. */
const LIVE = ['roles', 'night', 'dawn', 'talk', 'nominate', 'defense', 'ballot', 'dusk'];

/** Quanti di ogni ruolo in `n` persone, narratore escluso. */
export function lineup(n) {
  const lupo = n >= 7 ? 2 : 1;
  const guardia = n >= 7 ? 1 : 0; // con due lupi c'è sempre la guardia: senza, in 7 gli umani vincevano una volta su quattro
  return { lupo, veggente: 1, guardia, villico: n - lupo - 1 - guardia };
}

/** I nomi scelti, dal più votato. A pari voti l'ordine lo decide la sorte. */
export function ranking(picks, shuffled) {
  const tally = new Map();
  for (const id of picks) tally.set(id, (tally.get(id) ?? 0) + 1);
  return shuffled([...tally]).sort((a, b) => b[1] - a[1]).map(([id, votes]) => ({ id, votes }));
}

export class Game extends Table {
  constructor(options = {}) {
    super(options);
    this.resetGame();
  }

  resetGame() {
    this.clearPhaseTimer();
    this.phase = 'lobby';
    this.round = 0;
    this.deadline = null;
    this.narratorId = null;
    this.seats = []; // chi ha un ruolo; chi entra dopo guarda
    this.roles = new Map(); // playerId -> 'lupo' | 'veggente' | 'guardia' | 'villico'
    this.fate = new Map(); // chi è fuori -> { how: 'night' | 'day' | 'quit', round }
    this.gone = new Set(); // usciti dalla partita e non tornati: non votano nemmeno da fantasmi
    this.seen = new Set(); // chi ha letto la sua carta
    this.points = new Map(); // di notte, il nome toccato e non ancora confermato
    this.choices = new Map(); // di notte, il nome confermato
    this.visions = []; // quello che ha scoperto la veggente: [{ id, wolf }]
    this.votes = new Map(); // voto del giorno: playerId -> nome
    this.nominees = []; // [{ id, votes }]
    this.lastNight = null; // { victim, target, guarded }
    this.lastDay = null; // { out, quit }
    this.winner = null; // 'umani' | 'lupi'
  }

  // ---------- Agganci del tavolo ----------

  hasPlayed(id) {
    return this.seats.includes(id) || (id === this.narratorId && this.phase !== 'narrator');
  }

  connect(player) {
    this.gone.delete(player.id); // chi era uscito e torna, torna da fantasma
    super.connect(player);
  }

  /** Chi si scollega tiene posto e ruolo. Chi esce vale come eliminato. */
  forget(player) {
    const { id } = player;
    if (this.phase === 'narrator' && id === this.narratorId) this.narratorId = null;
    if (!LIVE.includes(this.phase) || !this.seats.includes(id)) return;
    this.gone.add(id);
    for (const map of [this.points, this.choices, this.votes]) {
      map.delete(id);
      // Chi aveva scelto lui sceglie di nuovo. La veggente no: la sua risposta l'ha già letta.
      for (const [who, target] of map) {
        if (target === id && !(map === this.choices && this.roles.get(who) === 'veggente')) map.delete(who);
      }
    }
    if (!this.isAlive(id)) return;
    const decided = this.winner; // già vinta, manca solo di svelarlo: chi esce adesso non la ribalta
    this.eliminate(id, 'quit');
    if (this.winner && !decided) { this.finish(); return; }
    if (['defense', 'ballot'].includes(this.phase) && this.nominees.some((n) => n.id === id)) {
      this.lastDay = { out: null, quit: player.name };
      this.phase = 'dusk';
    }
  }

  /** Una vittoria a testa per la squadra, fantasmi compresi. Il narratore non ne prende. */
  totals() {
    return new Map([...this.players.keys()].map((id) => [id, this.hasWon(id) ? 1 : 0]));
  }

  hasWon(id) {
    return this.phase === 'final' && this.roles.has(id) && (this.roles.get(id) === 'lupo') === (this.winner === 'lupi');
  }

  // ---------- Chi c'è ----------

  isAlive(id) { return this.seats.includes(id) && !this.fate.has(id); }
  alive() { return this.seats.filter((id) => !this.fate.has(id)); }
  /** Vivi e fantasmi, senza chi è uscito. */
  present() { return this.seats.filter((id) => !this.gone.has(id)); }
  narratorOnline() { return (this.players.get(this.narratorId)?.connections ?? 0) > 0; }

  shuffled(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // ---------- Il narratore ----------

  chooseNarrator(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    this.requireEnough();
    this.phase = 'narrator';
    this.changed();
  }

  requireEnough() {
    if (this.online().length < MIN_PLAYERS) throw new GameError(`Servono almeno ${MIN_PLAYERS} persone, narratore compreso.`);
  }

  backToLobby(actor) {
    this.requireAdmin(actor);
    this.requirePhase('narrator');
    this.resetGame();
    this.changed();
  }

  /** Il primo che tocca prende il posto. */
  volunteer(actor) {
    this.requirePhase('narrator');
    if (this.narratorId === actor.id) return;
    if (this.narratorId) throw new GameError(`Il narratore è già ${this.players.get(this.narratorId).name}.`);
    this.narratorId = actor.id;
    this.changed();
  }

  setNarrator(actor, playerId) {
    this.requireAdmin(actor);
    this.requirePhase('narrator');
    if (!((this.players.get(playerId)?.connections ?? 0) > 0)) throw new GameError('Questo giocatore non c\'è.');
    this.narratorId = playerId;
    this.changed();
  }

  deal(actor) {
    this.requireAdmin(actor);
    this.requirePhase('narrator');
    this.requireEnough();
    if (!this.narratorOnline()) throw new GameError('Prima serve un narratore.');
    this.seats = this.shuffled(this.online().map((p) => p.id).filter((id) => id !== this.narratorId));
    const deck = Object.entries(lineup(this.seats.length)).flatMap(([role, n]) => Array(n).fill(role));
    const order = this.shuffled(this.seats); // l'ordine dei posti sulla TV non dice niente sui ruoli
    this.roles = new Map(order.map((id, i) => [id, deck[i]]));
    this.phase = 'roles';
    this.changed();
  }

  /** Porta avanti il narratore. Se non è collegato lo fa il master, che però non vede né i ruoli né chi manca. */
  conducts(player) {
    return LIVE.includes(this.phase)
      && (player.id === this.narratorId || (player.id === this.adminId && !this.narratorOnline()));
  }

  /** `phase` e `round` dicono cosa stava guardando: un doppio tocco non salta due fasi. */
  advance(actor, { phase, round }) {
    if (!this.conducts(actor)) throw new GameError('Va avanti il narratore.');
    if (phase !== this.phase || round !== this.round) return;
    if (this.winner) this.finish();
    else {
      ({
        roles: () => this.startNight(),
        night: () => this.closeNight(),
        dawn: () => this.startTalk(),
        talk: () => this.startNominate(),
        nominate: () => this.closeNominate(),
        defense: () => this.startBallot(),
        ballot: () => this.closeBallot(),
        dusk: () => this.startNight(),
      })[phase]();
    }
    this.changed();
  }

  sawCard(actor) {
    this.requirePhase('roles');
    this.requireSeat(actor);
    this.seen.add(actor.id);
    this.changed();
  }

  requireSeat(actor) {
    if (!this.seats.includes(actor.id)) throw new GameError('Questa partita la guardi: giochi dalla prossima.');
  }

  // ---------- Notte ----------

  startNight() {
    this.round += 1;
    this.points = new Map();
    this.choices = new Map();
    this.phase = 'night';
  }

  /**
   * Di notte scelgono tutti, anche villici e fantasmi: il loro nome non conta, ma da fuori non si capisce
   * chi ha un compito. Il nome toccato lo vedono solo gli altri lupi, sulla loro carta.
   */
  requireNightPick(actor, targetId) {
    this.requirePhase('night');
    this.requireSeat(actor);
    if (this.choices.has(actor.id)) throw new GameError('Hai già scelto.');
    if (targetId === actor.id || !this.isAlive(targetId)) throw new GameError('Scegli un altro nome.');
  }

  point(actor, targetId) {
    this.requireNightPick(actor, targetId);
    this.points.set(actor.id, targetId);
    this.changed();
  }

  choose(actor, targetId) {
    this.requireNightPick(actor, targetId);
    if (this.partnersOf(actor.id).includes(targetId)) throw new GameError('Scegli un altro nome.');
    this.points.set(actor.id, targetId);
    this.choices.set(actor.id, targetId);
    if (this.isAlive(actor.id) && this.roles.get(actor.id) === 'veggente') {
      this.visions.push({ id: targetId, wolf: this.roles.get(targetId) === 'lupo' });
    }
    this.changed();
  }

  /** Gli altri lupi, per un lupo ancora in gioco. */
  partnersOf(id) {
    if (this.roles.get(id) !== 'lupo' || !this.isAlive(id)) return [];
    return this.seats.filter((other) => other !== id && this.roles.get(other) === 'lupo');
  }

  choicesOf(role) {
    return this.alive().filter((id) => this.roles.get(id) === role && this.choices.has(id)).map((id) => this.choices.get(id));
  }

  closeNight() {
    const target = ranking(this.choicesOf('lupo'), (l) => this.shuffled(l))[0]?.id ?? null;
    const guarded = this.choicesOf('guardia')[0] ?? null;
    const victim = target === guarded ? null : target;
    this.lastNight = { victim, target, guarded };
    if (victim) this.eliminate(victim, 'night');
    this.phase = 'dawn';
  }

  // ---------- Giorno ----------

  startTalk() {
    this.phase = 'talk';
    this.deadline = this.now() + TALK_MS;
    this.schedule(TALK_MS, () => { this.startNominate(); this.changed(); });
  }

  startNominate() {
    this.clearPhaseTimer();
    this.deadline = null;
    this.votes = new Map();
    this.nominees = [];
    this.phase = 'nominate';
  }

  /** Chi vota adesso: prima tutti, fantasmi compresi; al ballottaggio solo i vivi non indiziati. */
  voters() {
    if (this.phase === 'nominate') return this.present();
    if (this.phase === 'ballot') return this.alive().filter((id) => !this.nominees.some((n) => n.id === id));
    return [];
  }

  vote(actor, targetId) {
    this.requirePhase('nominate', 'ballot');
    this.requireSeat(actor);
    if (!this.voters().includes(actor.id)) throw new GameError('Questa volta non voti.');
    if (this.votes.has(actor.id)) throw new GameError('Hai già votato.');
    if (targetId === actor.id) throw new GameError('Non puoi votare te stesso.');
    const names = this.phase === 'ballot' ? this.nominees.map((n) => n.id) : this.alive();
    if (!names.includes(targetId)) throw new GameError('Questo nome non si può votare.');
    this.votes.set(actor.id, targetId);
    this.changed();
  }

  closeNominate() {
    this.nominees = ranking(this.votes.values(), (l) => this.shuffled(l)).slice(0, 2);
    if (this.nominees.length) this.phase = 'defense';
    else this.closeDay(null);
  }

  startBallot() {
    this.votes = new Map();
    if (this.nominees.length === 1) { this.closeDay(this.nominees[0].id); return; } // tutti i voti su un nome solo
    this.phase = 'ballot';
    if (!this.voters().length) this.closeDay(null);
  }

  /** In parità, o se non vota nessuno, non esce nessuno. */
  closeBallot() {
    const [first, second] = ranking(this.votes.values(), (l) => l);
    this.closeDay(first && first.votes !== second?.votes ? first.id : null);
  }

  closeDay(out) {
    this.lastDay = { out, quit: null };
    if (out) this.eliminate(out, 'day');
    this.phase = 'dusk';
  }

  // ---------- Fine ----------

  eliminate(id, how) {
    this.fate.set(id, { how, round: this.round });
    if (this.winner) return;
    const alive = this.alive();
    const wolves = alive.filter((other) => this.roles.get(other) === 'lupo').length;
    if (!wolves) this.winner = 'umani';
    else if (wolves >= alive.length - wolves) this.winner = 'lupi';
  }

  finish() {
    this.clearPhaseTimer();
    this.deadline = null;
    this.phase = 'final';
  }

  newGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('final');
    this.resetGame();
    this.pruneOffline();
    this.changed();
  }

  // ---------- Vista per i client ----------

  /** Chi deve ancora fare la sua parte. */
  pending() {
    if (this.phase === 'roles') return this.present().filter((id) => !this.seen.has(id));
    if (this.phase === 'night') return this.present().filter((id) => !this.choices.has(id));
    return this.voters().filter((id) => !this.votes.has(id));
  }

  /** La carta di un giocatore: il suo ruolo e quello che il ruolo gli fa sapere. */
  cardOf(id) {
    const role = this.roles.get(id);
    const name = (other) => this.players.get(other)?.name ?? '';
    return {
      role,
      ghost: !this.isAlive(id),
      partners: this.partnersOf(id).map((other) => ({
        id: other,
        name: name(other),
        ghost: !this.isAlive(other),
        pick: this.phase === 'night' && this.isAlive(other) && this.points.has(other) ? name(this.points.get(other)) : null,
        sure: this.phase === 'night' && this.choices.has(other),
      })),
      visions: role === 'veggente' ? this.visions.map((v) => ({ name: name(v.id), wolf: v.wolf })) : [],
    };
  }

  /**
   * I ruoli non escono dal server prima della fine: ogni telefono riceve solo la sua carta, la TV nessuna.
   * Tutti i ruoli, e di notte chi manca, li vede solo il narratore (`you.desk`).
   */
  view({ role, player = null }) {
    const open = this.phase === 'final';
    const pending = new Set(this.pending());
    const showDone = ['roles', 'nominate', 'ballot'].includes(this.phase); // qui tocca a tutti: chi ha finito non dice niente
    const expected = new Set(this.phase === 'roles' ? this.present() : this.voters());
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      minPlayers: MIN_PLAYERS,
      lineup: this.seats.length ? lineup(this.seats.length) : null,
      narrator: this.narratorId && { id: this.narratorId, name: this.players.get(this.narratorId)?.name ?? '', online: this.narratorOnline() },
      seats: this.seats,
      nominees: ['defense', 'ballot'].includes(this.phase) ? this.nominees : [],
      victim: this.phase === 'dawn' ? this.lastNight.victim : null,
      day: this.phase === 'dusk' ? this.lastDay : null,
      phaseMs: this.phase === 'talk' ? TALK_MS : null,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      winner: open ? this.winner : null,
      players: [...this.players.values()].map((p) => ({
        ...this.seat(p),
        playing: this.seats.includes(p.id),
        alive: this.isAlive(p.id),
        gone: this.gone.has(p.id),
        fate: this.fate.get(p.id) ?? null,
        votes: showDone && expected.has(p.id),
        done: showDone && expected.has(p.id) && !pending.has(p.id),
        secret: open ? this.roles.get(p.id) ?? null : null,
        won: open && this.hasWon(p.id),
      })),
      ...this.baseView(),
    };
    if (player) {
      const { id } = player;
      const playing = this.seats.includes(id);
      const narrator = id === this.narratorId && this.phase !== 'lobby';
      state.you = {
        id,
        name: player.name,
        isAdmin: id === this.adminId,
        playing,
        narrator,
        alive: this.isAlive(id),
        slot: narrator ? 'n' : !playing ? 'w' : this.isAlive(id) ? 'p' : 'f',
        card: playing && LIVE.includes(this.phase) ? this.cardOf(id) : null,
        canVote: this.voters().includes(id),
        pick: this.points.get(id) ?? null,
        done: this.phase === 'night' ? this.choices.has(id) : this.phase === 'roles' ? this.seen.has(id) : this.votes.has(id),
        votedFor: this.votes.get(id) ?? null,
        // Chi porta avanti la partita sa se manca qualcuno; chi manca, solo il narratore.
        conducts: this.conducts(player),
        waiting: this.conducts(player) ? pending.size > 0 : null,
        desk: narrator && LIVE.includes(this.phase) ? {
          roles: Object.fromEntries(this.roles),
          pending: [...pending],
          night: this.phase === 'dawn' ? this.lastNight : null,
          over: this.winner,
        } : null,
      };
      if (state.you.conducts && !narrator) state.you.over = !!this.winner;
    }
    return state;
  }
}
