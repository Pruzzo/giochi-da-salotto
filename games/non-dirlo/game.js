// "Non dirlo!": due squadre. Uno spiega la parola ai suoi senza dire le cinque vietate, gli avversari controllano.
// lobby -> teams -> ready -> play -> recap -> ready ... -> final -> lobby
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';
import { TEAM_COLORS } from '../shared/teams.js';
import { CARDS } from './cards.js';

export { GameError, MAX_PLAYERS };
export const MIN_PLAYERS = 4;
export const MIN_TEAM = 2;
export const SECONDS = [45, 60, 90];
export const LAPS = [1, 2, 3];
export const PASSES = [1, 3, 5];
const POINTS = { guessed: 1, caught: -1, passed: 0, late: 0 };
const TEAMS = ['rosso', 'blu'].map((id) => TEAM_COLORS.find((c) => c.id === id));

export class Game extends Table {
  constructor(options = {}) {
    super(options);
    this.cards = options.cards ?? CARDS;
    this.seconds = 60;
    this.laps = 2;
    this.passes = 3;
    this.used = new Set(); // non si azzera a partita nuova: nella stessa serata le carte cambiano
    // members è anche la fila di chi spiega: il primo spiega, poi va in fondo.
    this.teams = TEAMS.map(({ id, name, hex }) => ({ id, name, hex, members: [] }));
    this.resetGame();
  }

  resetGame() {
    this.clearPhaseTimer();
    this.phase = 'lobby';
    this.round = 0;
    this.turnsEach = 0; // quanti turni fa ogni squadra
    this.first = 0; // quale squadra comincia
    this.score = new Map(TEAMS.map((t) => [t.id, 0]));
    this.clearTurn();
  }

  clearTurn() {
    this.deadline = null;
    this.explainer = null;
    this.card = null;
    this.cardNo = 0; // cambia a ogni carta: un tocco in ritardo non tocca quella dopo
    this.done = []; // [{ word, outcome, by, undone }]
  }

  // ---------- Agganci del tavolo ----------

  /** Chi esce libera il posto: i punti sono della squadra, non suoi. */
  forget(player) {
    const team = this.teamOf(player.id);
    if (team) team.members = team.members.filter((id) => id !== player.id);
    if (this.phase === 'play' && this.explainer === player.id) this.finishTurn();
    else if (this.phase === 'ready' || this.phase === 'recap') this.settle();
  }

  connect(player) {
    super.connect(player);
    if (this.phase === 'ready' || this.phase === 'recap') this.settle();
  }

  removePlayer(actor, playerId) {
    this.requireAdmin(actor);
    this.requirePhase('lobby', 'teams', 'recap');
    if (playerId === actor.id) throw new GameError('Non puoi togliere te stesso.');
    const removed = this.players.get(playerId);
    if (!removed) return null;
    this.players.delete(playerId);
    this.forget(removed);
    this.changed();
    return removed;
  }

  // ---------- Impostazioni ----------

  setSettings(actor, values) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    for (const [key, options] of [['seconds', SECONDS], ['laps', LAPS], ['passes', PASSES]]) {
      if (values[key] === undefined) continue;
      if (!options.includes(values[key])) throw new GameError('Valore non valido.');
      this[key] = values[key];
    }
    this.changed();
  }

  // ---------- Squadre ----------

  teamOf(id) {
    return this.teams.find((t) => t.members.includes(id)) ?? null;
  }

  start(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (this.online().length < MIN_PLAYERS) throw new GameError(`Servono almeno ${MIN_PLAYERS} giocatori.`);
    this.phase = 'teams';
    this.changed();
  }

  pickTeam(actor, teamId) {
    this.requirePhase('teams');
    const team = this.teams.find((t) => t.id === teamId);
    if (!team) throw new GameError('Questa squadra non c’è.');
    if (team.members.includes(actor.id)) return;
    for (const t of this.teams) t.members = t.members.filter((id) => id !== actor.id);
    team.members.push(actor.id);
    this.changed();
  }

  /** Squadre a caso, con chi è collegato. */
  shuffleTeams(actor) {
    this.requireAdmin(actor);
    this.requirePhase('teams');
    const ids = this.online().map((p) => p.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    this.teams[0].members = ids.filter((_, i) => i % 2 === 0);
    this.teams[1].members = ids.filter((_, i) => i % 2 === 1);
    this.changed();
  }

  /** Perché non si può ancora partire, o null. */
  blocked() {
    const missing = this.online().filter((p) => !this.teamOf(p.id));
    if (missing.length) return missing.length === 1 ? `Manca ${missing[0].name}.` : `Devono ancora scegliere in ${missing.length}.`;
    const [a, b] = this.teams.map((t) => t.members.length);
    if (Math.min(a, b) < MIN_TEAM) return 'Servono almeno 2 giocatori per squadra.';
    if (Math.abs(a - b) > 1) return 'Le squadre sono sbilanciate: qualcuno cambi.';
    return null;
  }

  /** Ogni giro spiegano tutti; nella squadra più piccola qualcuno spiega una volta in più, così i turni sono pari. */
  countTurns(sizes) {
    return this.laps * Math.max(...sizes);
  }

  begin(actor) {
    this.requireAdmin(actor);
    this.requirePhase('teams');
    const why = this.blocked();
    if (why) throw new GameError(why);
    this.turnsEach = this.countTurns(this.teams.map((t) => t.members.length));
    this.first = this.random() < 0.5 ? 0 : 1;
    this.toReady();
    this.changed();
  }

  /** Tra un turno e l'altro: chi è arrivato dopo entra nella squadra più piccola, e nessuna resta con uno solo. */
  settle() {
    for (const p of this.online()) {
      if (this.teamOf(p.id)) continue;
      const [a, b] = this.teams;
      (b.members.length < a.members.length ? b : a).members.push(p.id);
    }
    const [small, big] = [...this.teams].sort((a, b) => a.members.length - b.members.length);
    if (small.members.length < MIN_TEAM && big.members.length > MIN_TEAM) small.members.push(big.members.pop());
    if (this.phase === 'ready') this.explainer = this.playing().members[0] ?? null;
    this.changed();
  }

  // ---------- Turno ----------

  /** La squadra che gioca il turno `round`. */
  playing() {
    return this.teams[(this.first + Math.max(0, this.round - 1)) % 2];
  }

  rivals() {
    return this.teams.find((t) => t !== this.playing());
  }

  toReady() {
    this.clearTurn();
    this.round += 1;
    this.phase = 'ready';
    this.settle();
  }

  /** Il master non aspetta chi si è perso: spiega il compagno dopo. */
  skipExplainer(actor, playerId) {
    this.requireAdmin(actor);
    this.requirePhase('ready');
    if (playerId !== this.explainer) return;
    const team = this.playing();
    team.members.push(team.members.shift());
    this.explainer = team.members[0];
    this.changed();
  }

  go(actor) {
    this.requirePhase('ready');
    if (actor.id !== this.explainer) throw new GameError('Dà il via chi spiega.');
    if (this.teams.some((t) => t.members.length < MIN_TEAM)) throw new GameError('Servono almeno 2 giocatori per squadra.');
    this.phase = 'play';
    this.nextCard();
    this.deadline = this.now() + this.seconds * 1000;
    this.schedule(this.seconds * 1000, () => { this.finishTurn(); this.changed(); });
    this.changed();
  }

  nextCard() {
    let pool = this.cards.filter((c) => !this.used.has(c.word));
    if (!pool.length) { // mazzo finito: si rimescola, senza quelle appena uscite
      this.used = new Set(this.done.map((c) => c.word));
      pool = this.cards.filter((c) => !this.used.has(c.word));
    }
    this.card = pool[Math.floor(this.random() * pool.length)];
    this.used.add(this.card.word);
    this.cardNo += 1;
  }

  /** Chiude la carta `n`. Se intanto è già cambiata non succede niente: vale il primo tocco. */
  close(n, outcome, by = null) {
    if (n !== this.cardNo) return;
    this.done.push({ word: this.card.word, outcome, by, undone: false });
    this.nextCard();
    this.changed();
  }

  requireExplainer(actor) {
    this.requirePhase('play');
    if (actor.id !== this.explainer) throw new GameError('Lo tocca chi spiega.');
  }

  guessed(actor, n) {
    this.requireExplainer(actor);
    this.close(n, 'guessed');
  }

  passesLeft() {
    return this.passes - this.done.filter((c) => c.outcome === 'passed').length;
  }

  pass(actor, n) {
    this.requireExplainer(actor);
    if (n !== this.cardNo) return;
    if (this.passesLeft() <= 0) throw new GameError('Hai finito i passo.');
    this.close(n, 'passed');
  }

  /** Un avversario qualsiasi ha sentito una parola vietata. */
  buzz(actor, n) {
    this.requirePhase('play');
    if (!this.rivals().members.includes(actor.id)) throw new GameError('Controllano gli avversari.');
    this.close(n, 'caught', actor.name);
  }

  /** Se chi spiegava è sparito, il master non aspetta il tempo. */
  stopTurn(actor) {
    this.requireAdmin(actor);
    this.requirePhase('play');
    if (this.players.get(this.explainer)?.connections > 0) throw new GameError('Il turno finisce a tempo scaduto.');
    this.finishTurn();
    this.changed();
  }

  turnPoints() {
    return this.done.reduce((sum, c) => sum + (c.undone ? 0 : POINTS[c.outcome]), 0);
  }

  finishTurn() {
    if (this.phase !== 'play') return;
    this.clearPhaseTimer();
    this.deadline = null;
    this.done.push({ word: this.card.word, outcome: 'late', by: null, undone: false });
    this.card = null;
    this.phase = 'recap';
    const team = this.playing();
    this.score.set(team.id, this.score.get(team.id) + this.turnPoints());
    if (team.members[0] === this.explainer) team.members.push(team.members.shift());
    this.settle();
  }

  /** Il master annulla una carta contata per sbaglio, o la rimette. */
  undo(actor, { index, undone }) {
    this.requireAdmin(actor);
    this.requirePhase('recap');
    const card = this.done[index];
    if (!card || !POINTS[card.outcome]) throw new GameError('Questa carta non dà punti.');
    const team = this.playing();
    const before = this.turnPoints();
    card.undone = !!undone;
    this.score.set(team.id, this.score.get(team.id) + this.turnPoints() - before);
    this.changed();
  }

  isLast() {
    return this.round >= this.turnsEach * 2;
  }

  next(actor) {
    this.requireAdmin(actor);
    this.requirePhase('recap');
    if (this.isLast()) this.phase = 'final';
    else this.toReady();
    this.changed();
  }

  endGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('ready', 'recap');
    this.phase = 'final';
    this.changed();
  }

  /** Le squadre restano: chi vuole cambia, o il master mischia. */
  newGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('final');
    this.resetGame();
    this.pruneOffline();
    for (const t of this.teams) t.members = t.members.filter((id) => this.players.has(id));
    this.changed();
  }

  // ---------- Vista per i client ----------

  /** Ognuno ha i punti della sua squadra. */
  totals() {
    return new Map([...this.players.keys()].map((id) => [id, this.score.get(this.teamOf(id)?.id) ?? 0]));
  }

  /** Cosa fa quel giocatore in questo turno. */
  jobOf(id) {
    if (id === this.explainer) return 'explains';
    if (this.playing().members.includes(id)) return 'guesses';
    return this.rivals().members.includes(id) ? 'checks' : 'watches';
  }

  /**
   * La carta in gioco la vedono solo chi spiega e gli avversari. TV e compagni no:
   * per loro escono solo le parole già chiuse.
   */
  view({ role, player = null }) {
    const totals = this.totals();
    const inTurn = ['ready', 'play', 'recap'].includes(this.phase);
    const sizes = this.teams.map((t) => t.members.length);
    const seated = sizes[0] + sizes[1];
    const guess = seated >= MIN_PLAYERS ? sizes : [Math.ceil(Math.max(this.online().length, MIN_PLAYERS) / 2)];
    const turnsEach = this.turnsEach || this.countTurns(guess);
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      turns: turnsEach * 2,
      last: this.isLast(),
      seconds: this.seconds,
      laps: this.laps,
      passes: this.passes,
      options: { seconds: SECONDS, laps: LAPS, passes: PASSES, minPlayers: MIN_PLAYERS },
      blocked: this.phase === 'teams' ? this.blocked() : null,
      teams: this.teams.map((t) => ({
        id: t.id,
        name: t.name,
        hex: t.hex,
        points: this.score.get(t.id),
        members: t.members.map((id) => this.players.get(id)).filter(Boolean)
          .map((p) => ({ id: p.id, name: p.name, online: p.connections > 0 })),
      })),
      teamId: inTurn ? this.playing().id : null,
      explainer: inTurn ? this.explainer : null,
      explainerName: inTurn ? this.players.get(this.explainer)?.name ?? '' : '',
      cardNo: this.cardNo,
      done: this.done,
      turnPoints: this.turnPoints(),
      passesLeft: this.passesLeft(),
      phaseMs: this.seconds * 1000,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      players: [...this.players.values()].map((p) => ({
        ...this.seat(p), total: totals.get(p.id), teamId: this.teamOf(p.id)?.id ?? null,
      })),
      ...this.baseView(),
    };
    if (player) {
      const job = inTurn ? this.jobOf(player.id) : null;
      state.you = {
        id: player.id,
        name: player.name,
        isAdmin: player.id === this.adminId,
        teamId: this.teamOf(player.id)?.id ?? null,
        job,
        card: this.phase === 'play' && (job === 'explains' || job === 'checks') ? this.card : null,
        slot: job ?? '', // il client cambia pagina quando cambia questo
      };
    }
    return state;
  }
}
