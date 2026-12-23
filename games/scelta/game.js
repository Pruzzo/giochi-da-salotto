// "Scegliete insieme": ognuno sceglie un gioco dal suo telefono, si gioca a quello con più voti.
// lobby (si vota) -> chosen -> la console passa al gioco scelto
import { GameError, Table } from '../shared/table.js';

export { GameError };
export const REVEAL_MS = 5_000;

export class Vote extends Table {
  /**
   * @param games  () => i giochi della console, ognuno con { id, title, blocked }
   * @param play   (id) => passa al gioco scelto; lancia un errore se intanto non si può più giocare
   */
  constructor({ games, play, ...table }) {
    super(table);
    this.games = games;
    this.play = play;
    this.choices = new Map(); // playerId -> id del gioco
    this.result = null;
    this.notice = null;
  }

  forget(player) {
    this.choices.delete(player.id);
  }

  choose(player, gameId) {
    this.requirePhase('lobby');
    const game = this.games().find((g) => g.id === gameId);
    if (!game) throw new GameError('Questo gioco non c\'è.');
    if (game.blocked) throw new GameError(game.blocked);
    this.choices.set(player.id, gameId);
    this.notice = null;
    this.changed();
  }

  /** I giochi con chi li ha scelti. Un gioco spento non prende voti: tornano validi se si riaccende. */
  options() {
    const players = [...this.players.values()];
    return this.games().map((g) => ({
      ...g,
      voters: g.blocked ? [] : players.filter((p) => this.choices.get(p.id) === g.id).map((p) => p.name),
    }));
  }

  voted() {
    return this.options().reduce((sum, g) => sum + g.voters.length, 0);
  }

  /** Il master chiude la scelta. In parità decide la sorte. */
  close(actor) {
    this.requireAdmin(actor);
    this.requirePhase('lobby');
    const options = this.options();
    const top = Math.max(0, ...options.map((g) => g.voters.length));
    if (!top) throw new GameError('Nessuno ha ancora scelto.');
    const tied = options.filter((g) => g.voters.length === top);
    const { id, title, shelf } = tied[Math.floor(this.random() * tied.length)];
    this.result = { id, title, shelf, votes: top, total: this.voted(), tied: tied.length > 1 ? tied.map((g) => g.title) : [] };
    this.phase = 'chosen';
    this.schedule(REVEAL_MS, () => this.go());
    this.changed();
  }

  /** Se nel frattempo è entrato o uscito qualcuno e il gioco non va più bene, si torna a scegliere. */
  go() {
    const { id, title } = this.result;
    const blocked = this.games().find((g) => g.id === id)?.blocked;
    if (!blocked) {
      this.play(id);
      return;
    }
    this.phase = 'lobby';
    this.result = null;
    this.notice = `Niente ${title}. ${blocked}`;
    this.changed();
  }

  view({ role, player = null }) {
    const options = this.options();
    const voters = new Set(options.flatMap((g) => g.voters));
    return {
      ...this.baseView(),
      role,
      phase: this.phase,
      round: 0,
      options,
      voted: voters.size,
      result: this.result,
      notice: this.notice,
      players: [...this.players.values()].map((p) => ({ ...this.seat(p), chosen: voters.has(p.name) })),
      you: player && { id: player.id, name: player.name, isAdmin: player.id === this.adminId, choice: this.choices.get(player.id) ?? null },
    };
  }
}
