// I giochi disponibili sulla console. Per aggiungerne uno: una cartella in games/
// che esporta { id, title, tagline, description, shelf, testa, page, publicDir, start }, poi una riga qui
// e un disegno in public/js/kit/art.js. Come scrivere tagline e descrizione: docs/Guida-di-stile.md.
// shelf: lo scaffale ('parole', 'memoria', 'volante', 'coppia'; in coppia si gioca solo in numero pari).
// testa: quanto impegna (1 al volo, 2 serve attenzione, 3 teste fumanti). min: quanti giocatori servono, se più di uno.
// Le parti comuni sono in games/shared (server) e public/js/kit, public/css/kit.css (client).
import codiceSegreto from './codice-segreto/index.js';
import anagrammi from './anagrammi/index.js';
import impiccato from './impiccato/index.js';
import impostore from './impostore/index.js';
import chiSono from './chi-sono/index.js';
import lupo from './lupo/index.js';
import nomiCoseCitta from './nomi-cose-citta/index.js';
import disegno from './disegno/index.js';
import nonDirlo from './non-dirlo/index.js';
import catena from './catena/index.js';
import labirinto from './labirinto/index.js';
import bomba from './bomba/index.js';
import piacere from './piacere/index.js';
import esciDallaCitta from './esci-dalla-citta/index.js';
import cronoscalata from './cronoscalata/index.js';
import rally from './rally/index.js';
import babboNatale from './babbo-natale/index.js';
import sfide from './sfide/index.js';

const games = [sfide, babboNatale, nomiCoseCitta, impostore, chiSono, nonDirlo, catena, disegno, codiceSegreto, impiccato, lupo, anagrammi, piacere, esciDallaCitta, cronoscalata, rally, labirinto, bomba];

// Scaffale per scaffale; dentro ognuno dal più leggero al più impegnativo, con le alpha in fondo.
// Console, "Cambia gioco" e guida seguono quest'ordine.
const SHELVES = ['parole', 'memoria', 'volante', 'coppia'];
export default games.sort((a, b) => SHELVES.indexOf(a.shelf) - SHELVES.indexOf(b.shelf)
  || Boolean(a.alpha) - Boolean(b.alpha) || a.testa - b.testa);
