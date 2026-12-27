// «Le Sette Sfide»: tutti contro tutti, a ogni manche una sfida diversa. Le sfide sono in sfide.js.
// lobby -> intro -> play -> reveal -> intro ... -> final -> lobby
// Dentro play ogni sfida ha i suoi passi (scelta e canto, guarda e domanda, i cinque giri).
import { GameError, MAX_PLAYERS, Table } from '../shared/table.js';
import { carica, mazzi } from './mazzi.js';
import { GIRI, giroGiusto, IDS, mischia, PUNTI_GIRO, SFIDE } from './sfide.js';

export { GameError, MAX_PLAYERS };
export const MIN_PLAYERS = 2;
export const MANCHE = [7, 14, 21];
export const INTRO_MS = 6_000;
export const REVEAL_MS = 12_000;

export class Game extends Table {
  constructor(options = {}) {
    super(options);
    this.contenuti = options.contenuti ?? carica();
    this.mazzi = options.mazzi ?? mazzi(this.contenuti);
    this.oggi = options.oggi ?? new Date().getFullYear();
    this.total = 7;
    this.reset();
  }

  reset() {
    this.clearPhaseTimer();
    this.phase = 'lobby';
    this.round = 0;
    this.piano = [];
    this.history = new Map(); // manche -> Map(playerId -> punti)
    this.cantate = new Map(); // playerId -> quante volte ha cantato
    this.prima = null; // la foto della manche prima: la TV può star finendo di caricarla
    this.pulisci();
  }

  pulisci() {
    this.deadline = null;
    this.phaseMs = null;
    this.c = null; // il segreto della sfida
    this.passo = null;
    this.seats = []; // chi gioca questa manche: chi entra dopo guarda
    this.risposte = new Map(); // playerId -> { valore, ms }
    this.canta = null;
    this.annullata = null; // perché la manche non vale
    this.hold = false; // il master ha chiesto tempo
  }

  // ---------- Agganci del tavolo ----------

  hasPlayed(id) {
    return this.seats.includes(id) || [...this.history.values()].some((m) => m.has(id));
  }

  /** Chi si disconnette tiene il posto; chi esce lo lascia. */
  forget({ id, name }) {
    this.seats = this.seats.filter((s) => s !== id);
    this.risposte.delete(id);
    for (const giro of this.c?.giri ?? []) giro.delete(id);
    if (this.canta !== id || !['intro', 'play'].includes(this.phase)) return;
    if (this.passo === 'canto') this.annulla(`${name} cantava ed è uscito dalla partita.`);
    else this.avantiCantante();
  }

  /** Uscito o scollegato qualcuno, magari gli altri hanno già risposto tutti. */
  presenceChanged() {
    this.chiudiSeTutti();
  }

  // ---------- Partita ----------

  setSettings(actor, { total }) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (!MANCHE.includes(total)) throw new GameError('Numero di manche non valido.');
    this.total = total;
    this.changed();
  }

  /** Gruppi di sette con tutte le sfide, a caso; tra un gruppo e l'altro mai due uguali di fila. */
  fileDiSfide() {
    const out = [];
    while (out.length < this.total) {
      const gruppo = mischia(IDS, this.random);
      if (gruppo[0] === out.at(-1)) gruppo.push(gruppo.shift());
      out.push(...gruppo);
    }
    return out;
  }

  start(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    if (this.online().length < MIN_PLAYERS) throw new GameError(`Servono almeno ${MIN_PLAYERS} giocatori.`);
    this.piano = this.fileDiSfide();
    this.prossima();
    this.changed();
  }

  get id() { return this.piano[this.round - 1] ?? null; }
  get sfida() { return SFIDE[this.id]; }

  tempo(ms, next) {
    this.phaseMs = ms;
    this.deadline = this.now() + ms;
    this.schedule(ms, () => { next(); this.changed(); });
  }

  fermo() {
    this.clearPhaseTimer();
    this.deadline = null;
    this.phaseMs = null;
  }

  prossima() {
    this.prima = this.c?.token ? { token: this.c.token, file: this.c.file } : null;
    if (this.round >= this.piano.length) return this.fine();
    this.pulisci();
    this.round += 1;
    this.phase = 'intro';
    this.c = this.sfida.prepara(this);
    if (this.id === 'canticchia') this.canta = this.scegliCantante();
    this.tempo(INTRO_MS, () => this.gioca());
  }

  fine() {
    this.fermo();
    this.phase = 'final';
  }

  gioca() {
    this.phase = 'play';
    this.seats = this.online().map((p) => p.id);
    if (!this.seats.length) { this.annulla('Non c’era nessuno collegato.'); return; }
    if (this.id === 'canticchia' && !this.seats.includes(this.canta)) this.canta = this.scegliCantante();
    this.vai(this.sfida.passo);
  }

  /** Comincia un passo della sfida e il suo tempo. */
  vai(passo) {
    this.passo = passo;
    this.inizio = this.now();
    this.tempo(this.sfida.ms[passo], () => this.scaduto());
  }

  scaduto() {
    if (this.passo === 'scelta') this.avantiCantante();
    else if (this.passo === 'guarda') this.vai('domanda');
    else if (this.passo === 'giro') this.vai('esito');
    else if (this.passo === 'esito' && this.c.giro + 1 < GIRI) { this.c.giro += 1; this.vai('giro'); }
    else this.svela();
  }

  // ---------- Le risposte ----------

  /** Le risposte del momento: in Alto o basso ce n'è una per giro. */
  get attuali() {
    return this.id === 'altobasso' && this.c ? this.c.giri[this.c.giro] : this.risposte;
  }

  /** Chi deve rispondere adesso, tra chi gioca la manche. */
  attesi() {
    if (this.phase !== 'play' || !['domanda', 'canto', 'giro'].includes(this.passo)) return [];
    return this.seats.filter((id) => id !== this.canta);
  }

  /** `round` e `giro` dicono a cosa si stava rispondendo: un tocco arrivato tardi non vale per la domanda dopo. */
  answer(actor, { round, giro, valore }) {
    this.requirePhase('play');
    if (round !== this.round || (this.id === 'altobasso' && giro !== this.c.giro + 1)) throw new GameError('Tempo scaduto.');
    if (actor.id === this.canta) throw new GameError('Tu canti: rispondono gli altri.');
    if (!this.seats.includes(actor.id)) throw new GameError('Questa sfida la guardi: giochi dalla prossima.');
    if (!this.attesi().includes(actor.id)) throw new GameError('Adesso non si risponde.');
    if (this.attuali.has(actor.id)) throw new GameError('Hai già risposto.');
    this.attuali.set(actor.id, { valore: this.sfida.controlla(this.c, valore), ms: this.now() - this.inizio });
    this.chiudiSeTutti();
    this.changed();
  }

  /** Hanno risposto tutti i collegati: si va avanti. Se non c'è più nessuno si aspetta il tempo. */
  chiudiSeTutti() {
    const presenti = this.attesi().filter((id) => (this.players.get(id)?.connections ?? 0) > 0);
    if (!presenti.length || !presenti.every((id) => this.attuali.has(id))) return;
    this.scaduto();
  }

  // ---------- Canticchia ----------

  /** Canta chi ha cantato di meno, a caso tra i pari, esclusi quelli che in questa manche hanno già passato. */
  scegliCantante() {
    const liberi = this.online().map((p) => p.id).filter((id) => !this.c.rifiutano.has(id));
    const volte = (id) => this.cantate.get(id) ?? 0;
    const minimo = Math.min(...liberi.map(volte));
    const pari = liberi.filter((id) => volte(id) === minimo);
    return pari[Math.floor(this.random() * pari.length)] ?? null;
  }

  requireCantante(actor) {
    this.requirePhase('play');
    if (actor.id !== this.canta || this.passo !== 'scelta') throw new GameError('Questa azione non è disponibile adesso.');
  }

  canto(actor) {
    this.requireCantante(actor);
    this.sfida.apri(this.c, this);
    this.cantate.set(actor.id, (this.cantate.get(actor.id) ?? 0) + 1);
    this.vai('canto');
    this.changed();
  }

  cambiaCanzone(actor) {
    this.requireCantante(actor);
    if (this.c.cambiata) throw new GameError('La canzone si cambia una volta sola.');
    this.c.cambiata = true;
    this.sfida.pesca(this.c, this);
    this.changed();
  }

  passaCanto(actor) {
    this.requireCantante(actor);
    this.avantiCantante();
    this.changed();
  }

  /** Chi doveva cantare passa, è uscito o non ha scelto in tempo: tocca a un altro, con un'altra canzone. */
  avantiCantante() {
    this.c.rifiutano.add(this.canta);
    this.canta = this.scegliCantante();
    if (!this.canta) { this.annulla('Nessuno se la sente di cantare.'); return; }
    this.c.cambiata = false;
    this.sfida.pesca(this.c, this);
    if (this.phase === 'play') {
      if (!this.seats.includes(this.canta)) this.seats.push(this.canta);
      this.vai('scelta');
    }
  }

  // ---------- Fine manche ----------

  annulla(perche) {
    this.annullata = perche;
    this.svela();
  }

  puntiDi(id) {
    if (this.annullata) return 0;
    if (this.id === 'altobasso') {
      return this.c.giri.filter((giro, i) => giro.has(id) && giroGiusto(this.c, i, giro.get(id).valore)).length * PUNTI_GIRO;
    }
    if (id === this.canta) {
      // Chi canta prende quanto la sala ha indovinato: tutti giusti, 10 punti.
      const altri = this.seats.filter((s) => s !== id);
      const giuste = altri.filter((s) => this.risposte.get(s)?.valore === this.c.giusta).length;
      return altri.length ? Math.round((10 * giuste) / altri.length) : 0;
    }
    const r = this.risposte.get(id);
    return r ? this.sfida.punti(this.c, r, [...this.risposte.values()]) : 0;
  }

  svela() {
    this.phase = 'reveal';
    this.passo = null;
    this.history.set(this.round, new Map(this.annullata ? [] : this.seats.map((id) => [id, this.puntiDi(id)])));
    this.tempo(REVEAL_MS, () => this.dopo());
  }

  /** Finita la classifica breve si riparte da soli; se è rimasto uno solo si aspetta. */
  dopo() {
    if (this.online().length < MIN_PLAYERS && this.round < this.piano.length) { this.hold = true; this.fermo(); return; }
    this.prossima();
  }

  // ---------- Il master ----------

  /** Avanti dalla classifica, o via un'attesa: `round` evita che un doppio tocco salti due manche. */
  avanti(actor, { round }) {
    this.requireAdmin(actor);
    this.requirePhase('reveal');
    if (round === this.round) this.prossima();
    this.changed();
  }

  aspetta(actor) {
    this.requireAdmin(actor);
    this.requirePhase('reveal');
    this.hold = true;
    this.fermo();
    this.changed();
  }

  /** La manche non piace o si è inceppata: si passa alla prossima, senza punti per nessuno. */
  salta(actor, { round }) {
    this.requireAdmin(actor);
    this.requirePhase('intro', 'play');
    if (round !== this.round) return;
    this.history.set(this.round, new Map());
    this.prossima();
    this.changed();
  }

  endGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('reveal');
    this.fine();
    this.changed();
  }

  newGame(actor) {
    this.requireAdmin(actor);
    this.requirePhase('final');
    this.reset();
    this.pruneOffline();
    this.changed();
  }

  // ---------- Viste ----------

  /** La foto della manche, chiesta con un codice a caso: il nome del file non esce dal server. */
  foto(token) {
    return [this.c, this.prima].find((x) => x?.token && x.token === token)?.file ?? null;
  }

  totals() {
    const totals = new Map([...this.players.keys()].map((id) => [id, 0]));
    for (const m of this.history.values()) for (const [id, pts] of m) if (totals.has(id)) totals.set(id, totals.get(id) + pts);
    return totals;
  }

  /**
   * Prima della rivelazione nessuno riceve la risposta giusta. La TV riceve foto e scena, i telefoni no;
   * il titolo da cantare va solo a chi canta; di chi ha risposto si sa che l'ha fatto, non cosa.
   */
  view({ role, player = null }) {
    const { sfida } = this;
    const svelata = this.phase === 'reveal';
    const tv = role === 'tv';
    const totals = this.totals();
    const turno = this.history.get(this.round);
    const attuali = this.c ? this.attuali : null;
    let gioco = null;
    if (this.phase === 'play') gioco = { ...sfida.vista(this.c, this.passo), passo: this.passo };
    if (svelata) gioco = { ...sfida.vista(this.c, 'domanda'), ...sfida.svelata(this.c), annullata: this.annullata };
    // La foto si manda alla TV già nell'introduzione, perché sia pronta quando parte il tempo.
    if (this.phase === 'intro' && tv && this.c.token) gioco = { foto: this.c.token };
    if (gioco && !tv) { delete gioco.foto; delete gioco.scena; }
    const chiCanta = this.canta;
    const state = {
      role,
      phase: this.phase,
      round: this.round,
      total: this.piano.length || this.total,
      options: { manche: MANCHE, minPlayers: MIN_PLAYERS },
      sfida: sfida && this.phase !== 'final' ? { id: this.id, titolo: sfida.titolo, regola: sfida.regola } : null,
      canta: chiCanta,
      gioco,
      hold: this.hold,
      last: this.round >= this.piano.length,
      phaseMs: this.phaseMs,
      remainingMs: this.deadline ? Math.max(0, this.deadline - this.now()) : null,
      players: [...this.players.values()].map((p) => ({
        ...this.seat(p),
        total: totals.get(p.id),
        playing: this.seats.includes(p.id),
        done: !!attuali?.has(p.id),
        roundPoints: svelata ? turno?.get(p.id) ?? null : null,
        answer: svelata && this.id !== 'altobasso' ? this.risposte.get(p.id)?.valore ?? null : null,
        giri: svelata && this.id === 'altobasso' ? this.c.giri.map((g, i) => (g.has(p.id) ? giroGiusto(this.c, i, g.get(p.id).valore) : null)) : null,
      })),
      ...this.baseView(),
    };
    if (player) {
      const canta = player.id === chiCanta && ['intro', 'play'].includes(this.phase);
      state.you = {
        id: player.id,
        name: player.name,
        isAdmin: player.id === this.adminId,
        playing: this.seats.includes(player.id),
        answer: attuali?.get(player.id)?.valore ?? null,
        giusto: this.phase === 'play' && this.passo === 'esito' && attuali.has(player.id) ? giroGiusto(this.c, this.c.giro, attuali.get(player.id).valore) : null,
        canzone: canta && this.phase === 'play' ? { titolo: this.c.canzone.titolo, interprete: this.c.canzone.interprete, cambiabile: !this.c.cambiata } : null,
      };
    }
    return state;
  }
}
