// Memoria flash: costruisce una scena e la sua domanda, con una sola risposta giusta. Nessuna dipendenza.
// Una scena è una griglia di 3 colonne; ogni casella ha una figura (f), un colore (c) o un numero (n).

/** Le figure disegnate in public/js/figure.js, con l'articolo e il plurale che servono alle domande. */
export const FIGURE = {
  mela: ['la mela', 'mele'], pera: ['la pera', 'pere'], banana: ['la banana', 'banane'], ciliegie: ['le ciliegie', 'coppie di ciliegie'],
  fungo: ['il fungo', 'funghi'], fiore: ['il fiore', 'fiori'], albero: ['l’albero', 'alberi'], sole: ['il sole', 'soli'],
  luna: ['la luna', 'lune'], casa: ['la casa', 'case'], barca: ['la barca', 'barche'], pesce: ['il pesce', 'pesci'],
  ombrello: ['l’ombrello', 'ombrelli'], chiave: ['la chiave', 'chiavi'], tazza: ['la tazza', 'tazze'], campana: ['la campana', 'campane'],
};
/** Sagome da colorare: ognuna compare una volta sola per scena. */
export const SAGOME = {
  stella: ['la stella', 'stelle'], cuore: ['il cuore', 'cuori'], cerchio: ['il cerchio', 'cerchi'], quadrato: ['il quadrato', 'quadrati'],
  triangolo: ['il triangolo', 'triangoli'], goccia: ['la goccia', 'gocce'], croce: ['la croce', 'croci'], foglia: ['la foglia', 'foglie'],
};
/** Colori lontani tra loro, anche per chi confonde rosso e verde: il verde è scuro, il rosso è acceso. */
export const COLORI = { rosso: 'rossa', blu: 'blu', giallo: 'gialla', verde: 'verde', nero: 'nera', rosa: 'rosa' };

const ANGOLI = [['in alto a sinistra', 0, 0], ['in alto a destra', 0, 2], ['proprio al centro', 1, 1], ['in basso a sinistra', 2, 0], ['in basso a destra', 2, 2]];
const chi = (f) => (FIGURE[f] ?? SAGOME[f])[0];
const maiuscola = (s) => s[0].toUpperCase() + s.slice(1);
/** «la mela» sul bottone diventa «Mela». */
const nome = (f) => maiuscola(f);

function attrezzi(random) {
  const caso = (n) => Math.floor(random() * n);
  const uno = (list) => list[caso(list.length)];
  const mischia = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) { const j = caso(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  return { caso, uno, mischia };
}

/** Quattro quantità vicine, compresa quella giusta: si parte da un punto a caso, così non è sempre quella di mezzo. */
function quantita(giusta, { caso }) {
  const da = Math.max(0, giusta - caso(4));
  return [0, 1, 2, 3].map((k) => String(da + k));
}

/** Nove caselle di oggetti, con qualche doppione. */
function oggetti(a) {
  const { mischia, uno, caso } = a;
  const scelte = mischia(Object.keys(FIGURE));
  const dentro = scelte.slice(0, 5);
  const celle = mischia([...dentro, ...Array.from({ length: 4 }, () => uno(dentro))]).map((f) => ({ f }));
  const quante = (f) => celle.filter((x) => x.f === f).length;
  const tipo = caso(3);
  if (tipo === 0) {
    const f = uno(dentro);
    return { celle, testo: `Quante ${FIGURE[f][1]} c’erano?`.replace(/^Quante (funghi|fiori|alberi|soli|pesci|ombrelli)/, 'Quanti $1'), opzioni: quantita(quante(f), a), giusta: String(quante(f)), segna: celle.flatMap((x, i) => (x.f === f ? [i] : [])) };
  }
  if (tipo === 1) {
    const [dove, r, c] = uno(ANGOLI);
    const i = r * 3 + c;
    const { f } = celle[i];
    return { celle, testo: `Cosa c’era ${dove}?`, opzioni: mischia([f, ...mischia(dentro.filter((x) => x !== f)).slice(0, 3)]).map(nome), giusta: nome(f), segna: [i] };
  }
  const fuori = scelte[5];
  return { celle, testo: 'Quale di questi non c’era?', opzioni: mischia([fuori, ...mischia(dentro).slice(0, 3)]).map(nome), giusta: nome(fuori), segna: [] };
}

/** Sei sagome colorate, tutte diverse; i colori si possono ripetere. */
function colori(a) {
  const { mischia, uno, caso } = a;
  const tinte = Object.keys(COLORI);
  const sagome = mischia(Object.keys(SAGOME)).slice(0, 6);
  const celle = sagome.map((f) => ({ f, c: uno(tinte) }));
  const di = (c) => celle.flatMap((x, i) => (x.c === c ? [i] : []));
  const soli = tinte.filter((c) => di(c).length === 1);
  const tipo = caso(3);
  if (tipo === 0 && soli.length) {
    const c = uno(soli);
    const [i] = di(c);
    const { f } = celle[i];
    return { celle, testo: `Quale figura era ${COLORI[c]}?`, opzioni: mischia([f, ...mischia(sagome.filter((x) => x !== f)).slice(0, 3)]).map(nome), giusta: nome(f), segna: [i] };
  }
  if (tipo === 1) {
    const c = uno(celle).c;
    return { celle, testo: `Quante figure di colore ${c} c’erano?`, opzioni: quantita(di(c).length, a), giusta: String(di(c).length), segna: di(c) };
  }
  const i = caso(6);
  const { f, c } = celle[i];
  return { celle, testo: `Di che colore era ${chi(f)}?`, opzioni: mischia([c, ...mischia(tinte.filter((x) => x !== c)).slice(0, 3)]).map(maiuscola), giusta: maiuscola(c), segna: [i] };
}

/** Sei cartellini di colori diversi, ognuno col suo numero. */
function numeri(a) {
  const { mischia, uno, caso } = a;
  const tinte = mischia(Object.keys(COLORI));
  const cifre = mischia([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 6);
  const celle = tinte.map((c, i) => ({ c, n: cifre[i] }));
  const tipo = caso(3);
  if (tipo === 0) {
    const alto = caso(2) ? Math.max(...cifre) : Math.min(...cifre);
    const quale = alto === Math.max(...cifre) ? 'più alto' : 'più basso';
    return { celle, testo: `Qual era il numero ${quale}?`, opzioni: mischia([alto, ...mischia(cifre.filter((n) => n !== alto)).slice(0, 3)]).map(String), giusta: String(alto), segna: [cifre.indexOf(alto)] };
  }
  const i = caso(6);
  const { c, n } = celle[i];
  if (tipo === 1) return { celle, testo: `Che numero c’era sul cartellino ${c}?`, opzioni: mischia([n, ...mischia(cifre.filter((x) => x !== n)).slice(0, 3)]).map(String), giusta: String(n), segna: [i] };
  return { celle, testo: `Di che colore era il cartellino col ${n}?`, opzioni: mischia([c, ...mischia(tinte.filter((x) => x !== c)).slice(0, 3)]).map(maiuscola), giusta: maiuscola(c), segna: [i] };
}
/** { celle, testo, opzioni, giusta, segna }: `segna` sono le caselle da indicare quando si svela la risposta. */
export function scena(random = Math.random) {
  const a = attrezzi(random);
  return a.uno([oggetti, colori, numeri])(a);
}
