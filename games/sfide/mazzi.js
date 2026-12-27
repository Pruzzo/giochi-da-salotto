// I contenuti delle sfide, letti da data/, e i mazzi da cui si pescano: quello che è uscito non torna finché c'è altro.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATI = join(dirname(fileURLToPath(import.meta.url)), 'data');
const leggi = (nome) => JSON.parse(readFileSync(join(DATI, nome), 'utf8'));

let contenuti = null;
/** Si leggono la prima volta che servono: chi gioca ad altro non li tiene in memoria. */
export function carica() {
  if (contenuti) return contenuti;
  const foto = leggi('immagini.json');
  const flag = leggi('bandiere.json');
  contenuti = {
    canzoni: leggi('canzoni.json'),
    stime: leggi('stime.json'),
    anni: leggi('anni.json'),
    immagini: foto.immagini.map((x) => ({ ...x, file: join(DATI, 'immagini', `${x.id}.webp`) })),
    immaginiSimili: coppie(foto.simili),
    bandiere: flag.bandiere.map((x) => ({ ...x, file: join(DATI, 'bandiere', `${x.id}.webp`) })),
    bandiereSimili: coppie(flag.simili),
  };
  return contenuti;
}

/** Gruppi di nomi che non possono stare insieme -> (a, b) => si confondono? */
export function coppie(gruppi) {
  const con = new Map();
  for (const g of gruppi) for (const a of g) {
    if (!con.has(a)) con.set(a, new Set());
    for (const b of g) if (b !== a) con.get(a).add(b);
  }
  return (a, b) => con.get(a)?.has(b) ?? false;
}

export class Mazzo {
  constructor(carte) {
    this.carte = carte;
    this.uscite = new Set();
  }

  /** Una carta non ancora uscita tra quelle che vanno bene; se sono uscite tutte, quel gruppo ricomincia. */
  pesca(random, vaBene = () => true) {
    let resto = this.carte.filter((c) => !this.uscite.has(c) && vaBene(c));
    if (!resto.length) {
      resto = this.carte.filter(vaBene);
      for (const c of resto) this.uscite.delete(c);
    }
    const carta = resto[Math.floor(random() * resto.length)];
    this.uscite.add(carta);
    return carta;
  }
}

/** I mazzi della serata: restano quando si cambia gioco e si torna, finché il server è acceso. */
export function mazzi(c = carica()) {
  return Object.fromEntries(['canzoni', 'stime', 'anni', 'immagini', 'bandiere'].map((k) => [k, new Mazzo(c[k])]));
}
