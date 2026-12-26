// Quando una risposta è giusta. Si perdonano maiuscole, accenti, articoli, spazi e qualche errore di battitura.
import { stripAccents } from '../shared/text.js';

// Parole piccole che non contano, ovunque siano: "un albero di Natale" vale "albero natale".
const SMALL = new Set(('il lo la l i gli le un uno una di d del dello della dell dei degli delle a al allo alla all ai agli alle '
  + 'da dal dalla in nel nello nella nell nei nelle con su sul sullo sulla sull sui sugli sulle per tra fra e').split(' '));

/** "L'Ape" e "ape" diventano la stessa cosa, e "Tiro alla fune" diventa "tirofune". */
export function plain(text) {
  const parts = stripAccents(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
  const kept = parts.filter((p) => !SMALL.has(p));
  return (kept.length ? kept : parts).join('');
}

/** Quante lettere cambiano tra due parole: sbagliate, in più, in meno o scambiate con la vicina. */
export function distance(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i += 1) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** Gli errori perdonati: nessuno nelle parole corte, dove una lettera cambia tutto (cane, pane). */
export const slack = (length) => (length < 5 ? 0 : length < 9 ? 1 : 2);

const forms = ({ word, also = [] }) => [word, ...also].map(plain);
/** Tutte le risposte dell'elenco: chi ne scrive un'altra per intero non ha sbagliato a battere. */
export const knownAnswers = (words) => new Set(words.flatMap(forms));

export function isRight(text, target, known = new Set()) {
  const said = plain(text);
  if (!said) return false;
  const right = forms(target);
  if (right.includes(said)) return true;
  if (known.has(said)) return false;
  // La prima lettera deve esserci: "tetto" non è un errore di battitura per "letto".
  return right.some((w) => said[0] === w[0] && Math.abs(said.length - w.length) <= slack(w.length) && distance(said, w) <= slack(w.length));
}
