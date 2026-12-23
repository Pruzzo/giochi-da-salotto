// La console: sa quali giochi esistono e quale è acceso. Nessuna dipendenza di rete.
export class PlatformError extends Error {}

/** Gli stili grafici tra cui si sceglie dalla console: valgono per TV e telefoni insieme. */
export const STYLES = [
  { id: 'kraft', title: 'Kraft', description: 'Cartone, cartoncini e timbri.' },
  { id: 'quaderno', title: 'Quaderno', description: 'Quadretti, biro blu e penna rossa.' },
  { id: 'enigmistica', title: 'Enigmistica', description: 'Bianco e nero da rivista di giochi.' },
];
/** Lo stile con cui si parte la prima volta, prima che qualcuno ne scelga un altro dalla console. */
export const DEFAULT_STYLE = 'kraft';

/** Perché un gioco non si può giocare adesso, con chi è già dentro; null se si può, o se non c'è ancora nessuno. */
export function blockedBy({ min = 1, shelf }, players) {
  const need = shelf === 'coppia' ? Math.max(2, min) : min;
  if (!players) return null;
  if (players < need) return `${players === 1 ? 'Sei da solo' : `Siete in ${players}`}: servono almeno ${need} giocatori.`;
  if (shelf === 'coppia' && players % 2) return `Siete in ${players}: serve un numero pari.`;
  return null;
}

export class Platform {
  /** @param vote  la stanza dove si sceglie insieme: si accende come un gioco, ma non sta tra i giochi */
  constructor(games, { vote = null, launch, onChange = () => {}, style, onStyle = () => {} }) {
    this.games = new Map([...games, ...(vote ? [vote] : [])].map((game) => [game.id, game]));
    this.vote = vote;
    this.launch = launch;
    this.onChange = onChange;
    this.activeId = null;
    this.session = null;
    this.onStyle = onStyle;
    // Lo stile salvato l'ultima volta, se esiste ancora; altrimenti quello predefinito.
    this.style = STYLES.some((s) => s.id === style) ? style : DEFAULT_STYLE;
  }

  get activeGame() {
    return this.games.get(this.activeId) ?? null;
  }

  select(id) {
    const game = this.games.get(id);
    if (!game) throw new PlatformError('Questo gioco non esiste.');
    if (this.activeId === id) return;
    if (this.activeId) throw new PlatformError(`Chiudi prima ${this.activeGame.title}.`);
    this.session = this.launch(game);
    this.activeId = id;
    this.onChange();
  }

  /** Quanti giocatori sono dentro il gioco acceso. */
  get players() {
    return this.session?.players?.() ?? 0;
  }

  /** Dalla sala d'attesa: chiude il gioco acceso e accende l'altro in un colpo solo. */
  switchTo(id) {
    if (!this.games.has(id)) throw new PlatformError('Questo gioco non esiste.');
    if (this.activeId === id) throw new PlatformError('Questo gioco è già acceso.');
    const blocked = blockedBy(this.games.get(id), this.players);
    if (blocked) throw new PlatformError(blocked);
    this.close();
    this.select(id);
  }

  setStyle(id) {
    if (!STYLES.some((style) => style.id === id)) throw new PlatformError('Questo stile non esiste.');
    if (this.style === id) return;
    this.style = id;
    this.onStyle(id);
    this.onChange();
  }

  close() {
    if (!this.activeId) return;
    this.session.destroy();
    this.session = null;
    this.activeId = null;
    this.onChange();
  }

  /** I giochi degli scaffali. Senza lo stato: la votazione legge questo elenco proprio per dire il suo. */
  list() {
    const { players } = this;
    return [...this.games.values()].filter((g) => g !== this.vote)
      .map(({ id, title, tagline = '', description, shelf = null, testa = null, min = 1, alpha = false }) => ({
        id, title, alpha, tagline, description, shelf, testa, min,
        blocked: id === this.activeId ? null : blockedBy({ min, shelf }, players),
      }));
  }

  view() {
    const { vote } = this;
    return {
      activeId: this.activeId,
      style: this.style,
      styles: STYLES,
      vote: vote && {
        id: vote.id, title: vote.title, tagline: vote.tagline, description: vote.description, shelf: vote.shelf,
        status: vote.id === this.activeId ? this.session.status() : null,
      },
      games: this.list().map((game) => ({ ...game, status: game.id === this.activeId ? this.session.status() : null })),
    };
  }
}
