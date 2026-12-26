// Quello che il narratore legge ad alta voce, fase per fase, e il comando per andare avanti.
import { dayText, lineupText, nameOf, pairOf } from './common.js';

const LAST = 'E qui la storia finisce.';

const LINES = {
  roles: (s) => [
    'Questo paese è tranquillo, ma non tutti sono quello che dicono.',
    `Tra voi ci sono ${lineupText(s.lineup)}.`,
    'Tenete premuta la carta, leggete chi siete e tenetelo per voi.',
  ],
  night: (s) => (s.round === 1
    ? [
      'Cala la prima notte. Silenzio, e ognuno guardi solo il suo telefono.',
      'La carta vi dice cosa fare. Tenetela premuta, poi scegliete un nome.',
      'Scegliete tutti, anche chi stanotte vorrebbe solo dormire.',
    ]
    : ['Si spengono le luci, è di nuovo notte. Silenzio.', 'Tenete premuta la carta, poi scegliete un nome. Anche voi, fantasmi.']),
  dawn: (s) => (s.victim
    ? ['Il sole si alza, ma una finestra resta chiusa.', `Stanotte i lupi hanno preso ${nameOf(s, s.victim)}.`, 'I fantasmi non parlano più, ma il loro voto conta ancora per scegliere gli indiziati.']
    : ['Il sole si alza e le finestre si aprono tutte.', 'Stanotte i lupi non hanno preso nessuno.']),
  talk: () => ['Avete tre minuti per parlarne.', 'Chi ha sentito dei passi? E chi sta troppo zitto?'],
  nominate: () => ['Basta parole. Ognuno scelga sul telefono il nome che gli piace meno.', 'Votano tutti, fantasmi compresi.'],
  defense: (s) => {
    const [a, b] = pairOf(s);
    return b
      ? [`Gli indiziati sono ${a} e ${b}.`, `${a}, a te la parola. Convincici.`, `Adesso ${b}. Ti ascoltiamo.`]
      : [`Tutti i voti sono per ${a}.`, `${a}, dicci le tue ultime parole: il paese ha già deciso.`];
  },
  ballot: (s) => [`Chi mandate via, ${pairOf(s).join(' o ')}?`, 'Votano i vivi, in segreto. Gli indiziati e i fantasmi aspettano.'],
  dusk: (s) => [dayText(s)],
};

const NEXT = {
  roles: 'Fai calare la notte',
  night: 'Fai sorgere il sole',
  dawn: 'Fateli parlare',
  talk: 'Passa al voto',
  nominate: 'Svela gli indiziati',
  defense: 'Passa al voto',
  ballot: 'Chiudi il voto',
  dusk: 'Fai calare la notte',
};

export const linesFor = (s, over) => [...LINES[s.phase](s), ...(over ? [LAST] : [])];

/** Il testo del comando. Se manca qualcuno dice che non lo si aspetta. */
export function nextLabel(s) {
  if (s.you.over ?? s.you.desk?.over) return 'Svela tutte le carte';
  if (s.you.waiting) return 'Non aspettare chi manca';
  if (s.phase === 'defense' && s.nominees.length === 1) return 'Chiudi la giornata';
  return NEXT[s.phase];
}
