// Le sette sfide. Ognuna prepara il suo segreto (c), dice quanto dura, accetta le risposte e dà i punti, da 0 a 10.
// vista(c) è quello che si può sapere mentre si gioca; svelata(c) quello che si aggiunge a risposte chiuse.
import { randomUUID } from 'node:crypto';
import { GameError } from '../shared/table.js';
import { scena } from './memoria.js';

export const PUNTI = 10;
export const PODIO = [10, 7, 5, 3, 2, 1]; // Più o meno: dal più vicino in poi; dal sesto in giù, 1
export const PUNTI_GIRO = 2;
export const GIRI = 5;
export const CARTA_MAX = 20;
const GUARDA_MS = 5_500; // cinque secondi pieni, più il tempo che la TV ci mette a disegnare

export function mischia(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** La risposta giusta e tre alternative che non le somigliano, né si somigliano tra loro: prima le più plausibili. */
export function quattro(giusta, livelli, simili, random) {
  const scelte = [giusta];
  for (const livello of livelli) {
    for (const x of mischia(livello, random)) {
      if (scelte.length === 4) break;
      if (!scelte.some((s) => s === x || simili(s, x))) scelte.push(x);
    }
  }
  return mischia(scelte, random);
}

/** Quattro anni in ordine, a volte vicini e a volte lontani. Mai nel futuro. */
export function quattroAnni(anno, random, oggi) {
  // Più il fatto è lontano nel tempo, più i salti possono essere larghi.
  const eta = Math.max(0, oggi - anno);
  const [min, max] = [[2, 4], [5, 12], [Math.min(15, 6 + eta / 8), Math.min(60, 14 + eta / 5)]][Math.floor(random() * 3)];
  const salto = () => Math.round(min + random() * (max - min));
  let prima = Math.floor(random() * 4); // quanti anni sbagliati stanno prima di quello giusto
  const anni = [anno];
  const dopo = [];
  for (let k = 0, y = anno; k < 3 - prima; k += 1) { y += salto(); if (y <= oggi) dopo.push(y); }
  prima = 3 - dopo.length;
  for (let k = 0, y = anno; k < prima; k += 1) { y -= salto(); anni.unshift(y); }
  return [...anni, ...dopo];
}

/** Una domanda con quattro risposte: vale 10 a chi la indovina. */
const scelta = {
  passo: 'domanda',
  controlla(c, valore) {
    if (!c.opzioni.includes(valore)) throw new GameError('Scegli una delle quattro risposte.');
    return valore;
  },
  punti: (c, r) => (r.valore === c.giusta ? PUNTI : 0),
  vista: (c) => ({ testo: c.testo, opzioni: c.opzioni }),
  svelata: (c) => ({ giusta: c.giusta }),
};

export const SFIDE = {
  canticchia: {
    ...scelta,
    titolo: 'Canticchia',
    regola: 'Uno canticchia senza parole, gli altri indovinano la canzone.',
    passo: 'scelta',
    ms: { scelta: 20_000, canto: 45_000 },
    prepara({ mazzi, random }) {
      const c = { testo: 'Che canzone è?', opzioni: [], rifiutano: new Set(), cambiata: false };
      SFIDE.canticchia.pesca(c, { mazzi, random });
      return c;
    },
    /** Prima la generazione, poi la canzone: così le vecchie e le nuove escono altrettanto spesso. */
    pesca(c, { mazzi, random }) {
      const epoche = [...new Set(mazzi.canzoni.carte.map((x) => x.epoca))];
      const epoca = epoche[Math.floor(random() * epoche.length)];
      c.canzone = mazzi.canzoni.pesca(random, (x) => x.epoca === epoca);
    },
    /** Le quattro risposte si fanno quando chi canta ha detto sì, con canzoni della stessa epoca e di altri interpreti. */
    apri(c, { mazzi, random }) {
      const nome = (x) => `${x.titolo} — ${x.interprete}`;
      const { carte } = mazzi.canzoni;
      const altre = carte.filter((x) => x.interprete !== c.canzone.interprete);
      const stesso = (a, b) => a.titolo === b.titolo || a.interprete === b.interprete;
      const scelte = quattro(c.canzone, [altre.filter((x) => x.epoca === c.canzone.epoca), altre], stesso, random);
      c.opzioni = scelte.map(nome);
      c.giusta = nome(c.canzone);
    },
  },

  stima: {
    titolo: 'Più o meno',
    regola: 'Scrivi un numero: vince chi ci va più vicino.',
    passo: 'domanda',
    ms: { domanda: 35_000 },
    prepara: ({ mazzi, random }) => ({ ...mazzi.stime.pesca(random) }),
    controlla(c, valore) {
      const testo = String(valore ?? '').trim();
      if (!/^(\d{1,9}|\d{1,3}([. ]\d{3}){1,2})$/.test(testo)) throw new GameError('Scrivi un numero intero, senza virgole.');
      return Number(testo.replace(/[. ]/g, ''));
    },
    punti(c, r, tutte) {
      const lontano = (x) => Math.abs(x.valore - c.risposta);
      const davanti = tutte.filter((x) => lontano(x) < lontano(r)).length;
      return PODIO[Math.min(davanti, PODIO.length - 1)];
    },
    vista: (c) => ({ testo: c.domanda, unita: c.unita }),
    svelata: (c) => ({ giusta: c.risposta }),
  },

  immagine: {
    ...scelta,
    titolo: 'L’immagine che si scopre',
    regola: 'La foto si scopre un pezzo alla volta: prima rispondi giusto, più punti.',
    ms: { domanda: 20_000 },
    prepara({ mazzi, contenuti, random }) {
      const x = mazzi.immagini.pesca(random);
      const vicini = contenuti.immagini.filter((y) => y.gruppo === x.gruppo).map((y) => y.nome);
      return {
        testo: 'Che cos’è?', giusta: x.nome, opzioni: quattro(x.nome, [vicini], contenuti.immaginiSimili, random),
        token: randomUUID(), file: x.file, credito: { autore: x.autore, licenza: x.licenza },
      };
    },
    punti: (c, r) => (r.valore === c.giusta ? Math.max(4, PUNTI - Math.floor((r.ms / SFIDE.immagine.ms.domanda) * 7)) : 0),
    vista: (c) => ({ ...scelta.vista(c), foto: c.token }),
    svelata: (c) => ({ giusta: c.giusta, credito: c.credito }),
  },

  memoria: {
    ...scelta,
    titolo: 'Memoria flash',
    regola: 'Guarda bene la TV: hai cinque secondi, poi arriva la domanda.',
    passo: 'guarda',
    ms: { guarda: GUARDA_MS, domanda: 15_000 },
    prepara: ({ random }) => scena(random),
    vista: (c, passo) => (passo === 'guarda' ? { scena: c.celle } : scelta.vista(c)),
    svelata: (c) => ({ giusta: c.giusta, scena: c.celle, segna: c.segna }),
  },

  anno: {
    ...scelta,
    titolo: 'Indovina l’anno',
    regola: 'Quattro anni, uno solo è quello giusto. Se non lo sai, tenta.',
    ms: { domanda: 20_000 },
    prepara({ mazzi, random, oggi }) {
      const x = mazzi.anni.pesca(random);
      return { testo: x.testo, giusta: String(x.anno), opzioni: quattroAnni(x.anno, random, oggi).map(String) };
    },
  },

  bandiera: {
    ...scelta,
    titolo: 'Le bandiere',
    regola: 'Di che Paese è la bandiera in TV?',
    ms: { domanda: 15_000 },
    prepara({ mazzi, contenuti, random }) {
      const x = mazzi.bandiere.pesca(random);
      const tutte = contenuti.bandiere;
      return {
        testo: 'Di che Paese è?', giusta: x.nome, storia: x.storia, token: randomUUID(), file: x.file,
        opzioni: quattro(x.nome, [tutte.filter((y) => y.continente === x.continente).map((y) => y.nome), tutte.map((y) => y.nome)], contenuti.bandiereSimili, random),
      };
    },
    vista: (c) => ({ ...scelta.vista(c), foto: c.token }),
    svelata: (c) => ({ giusta: c.giusta, storia: c.storia }),
  },

  altobasso: {
    titolo: 'Alto o basso',
    regola: `Il prossimo numero sarà più alto o più basso? ${GIRI} giri a raffica, da 1 a ${CARTA_MAX}.`,
    passo: 'giro',
    ms: { giro: 8_000, esito: 2_600 },
    prepara({ random }) {
      const numeri = [];
      while (numeri.length <= GIRI) {
        const n = 1 + Math.floor(random() * CARTA_MAX);
        // Dall'1 o dal 20 si può solo salire o scendere: non sarebbe una scommessa.
        if (numeri.length < GIRI && (n === 1 || n === CARTA_MAX)) continue;
        numeri.push(n);
      }
      return { numeri, giro: 0, giri: Array.from({ length: GIRI }, () => new Map()) };
    },
    controlla(c, valore) {
      if (!['alto', 'basso'].includes(valore)) throw new GameError('Più alto o più basso?');
      return valore;
    },
    vista: (c, passo) => ({ testo: 'Il prossimo sarà…', giro: c.giro + 1, giri: GIRI, usciti: c.numeri.slice(0, c.giro + (passo === 'esito' ? 2 : 1)) }),
    svelata: (c) => ({ usciti: c.numeri }),
  },
};

/** Il giro è giusto? A numeri uguali hanno ragione tutti. */
export function giroGiusto(c, giro, valore) {
  const [prima, dopo] = [c.numeri[giro], c.numeri[giro + 1]];
  return prima === dopo || (dopo > prima ? 'alto' : 'basso') === valore;
}
export const IDS = Object.keys(SFIDE);

