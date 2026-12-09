// Le auto (e le visuali) del motore con la fisica, da scegliere in sala d'attesa. Lo stesso elenco (e la stessa chiave) di
// client-babylon/src/carChoice.ts: lì ci sono i modelli, qui solo nomi e righe per la sala d'attesa.
// Un test controlla che i due elenchi restino uguali.

export const AUTO = [
  { id: 'utilitaria-rossa', nome: 'Utilitaria rossa', riga: 'Quella di sempre. 1,5 MB.' },
  { id: 'utilitaria-bianca', nome: 'Utilitaria bianca', riga: '1,5 MB.' },
  { id: 'utilitaria-blu', nome: 'Utilitaria blu', riga: '1,5 MB.' },
  { id: 'concept-rossa', nome: 'Concept rossa', riga: 'Pesante: 12 MB.' },
  { id: 'concept-perla', nome: 'Concept perla', riga: 'Pesante: 12 MB.' },
  { id: 'concept-grafite', nome: 'Concept grafite', riga: 'Pesante: 12 MB.' },
  { id: 'trueno', nome: 'Trueno AE86', riga: 'Trazione dietro: sterzando forte in velocità derapa. 6,5 MB.' },
  { id: 'polo', nome: 'Polo GTI', riga: 'Pesante: 9 MB, con gli interni.' },
  { id: 'fiesta', nome: 'Fiesta ST', riga: '3 MB.' },
  { id: 'disegnata', nome: 'Disegnata', riga: 'La più leggera, per i telefoni lenti.' },
];

const KEY = 'cronoscalata-babylon:auto';
const DEFAULT = 'utilitaria-rossa';

export function autoChoice() {
  try { const a = localStorage.getItem(KEY); return AUTO.some((x) => x.id === a) ? a : DEFAULT; } catch { return DEFAULT; }
}
export function setAutoChoice(id) {
  try { localStorage.setItem(KEY, id); } catch { /* pazienza */ }
}

// La visuale, sempre col motore con la fisica: la stessa chiave di client-babylon/src/camera.ts.
export const VISUALI = [
  { id: 'dietro', nome: 'Da dietro', riga: 'L\'auto davanti a te, vedi bene le curve.' },
  { id: 'cruscotto', nome: 'Dal cruscotto', riga: 'Al posto di guida, col volante che gira. Trueno e Disegnata non hanno l\'interno: si guarda dal cofano.' },
];
const VKEY = 'cronoscalata-babylon:visuale';
export function visualeChoice() {
  try { const v = localStorage.getItem(VKEY); return VISUALI.some((x) => x.id === v) ? v : 'dietro'; } catch { return 'dietro'; }
}
export function setVisualeChoice(id) {
  try { localStorage.setItem(VKEY, id); } catch { /* pazienza */ }
}
