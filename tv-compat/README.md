# La TV in compatibilità

Per i televisori col browser di dieci e più anni fa. Il primo da accontentare è un Samsung UE55KU6100 del 2016 (Tizen 2.4, WebKit 538.1, finestra di 1920×934: lo dice `/tv-prova` aperta sulla TV vera).

## Come funziona

1. `npm run build:tv` legge le pagine vere dei giochi (`PAGES` in `build.mjs`) e scrive `public/`.
2. Il JavaScript diventa un file solo in ES5, con le riserve che servono (`src/riserve.js`) e il client di Socket.IO. Se il WebSocket non va, passa da solo alle richieste HTTP.
3. Il CSS diventa un elenco di regole (`src/css.mjs`). Sulla TV `src/motore.js` calcola `var()`, `calc()`, `min()`, `clamp()` e `color-mix()` in pixel e mette al loro posto gli elementi di griglie e `gap`, che quei browser non conoscono.
4. I caratteri woff2 a peso variabile diventano woff, uno per peso.
5. `src/ritocchi.css` corregge quello che non si può tradurre. Transizioni e animazioni qui non ci sono: gira solo la ruota di Nomi, cose e città.
6. Le foto de Le Sette Sfide sono in WebP. Se la TV non lo legge le chiede con `?png` e le converte il server (`server/compat.js`), una alla volta.

`public/elenco.json` tiene i giochi pronti e l'impronta dei sorgenti: se ne cambia uno senza rifare la build, `npm test` se ne accorge.

Ogni pagina dice al server quanto ci mette a sistemarsi: dopo 8 secondi, e poi quando un momento del gioco le costa di più. Si legge nel terminale, o nel registro dell'app.

## Gli strumenti

Sono tutti `devDependencies`: non finiscono nell'app.

| Strumento | Perché |
| --- | --- |
| esbuild | unisce i moduli e riduce i file; da solo non arriva a ES5 |
| Babel + core-js | porta la sintassi a ES5 e dà `Promise`, `Map` e gli altri pezzi mancanti |
| PostCSS | legge il CSS senza indovinare |
| subset-font | da woff2 variabile a woff di un peso solo |
| @jsquash/webp | il lettore di WebP per il server: la build lo copia in `public/` (licenza Apache 2.0), nell'app non c'è altro da installare |
| acorn | nei test, controlla che il risultato sia ES5 |

## I giochi

Ci sono tutti: nessuno usa il 3D sulla TV, la Cronoscalata lo tiene sui telefoni. Per aggiungerne uno nuovo basta una riga in `PAGES`, poi va guardato: finché manca, la TV mostra un avviso e i telefoni giocano lo stesso.

Le cose che hanno dato problemi, da ricontrollare quando si tocca un gioco:

- un'altezza in percento dentro un posto elastico vale zero, o fa uscire il disegno dal riquadro;
- un disegno SVG con la larghezza `auto` si rimpicciolisce: gli serve un `aspect-ratio` in `ritocchi.css`;
- i colori scritti `rgb(0 0 0 / .5)` li traduce la build; altri formati nuovi verrebbero neri;
- le animazioni che partono da invisibile, qui spente.

I suoni usano Web Audio in tutti i giochi: se la TV non ce l'ha, si gioca in silenzio.

## Provare

Un browser di oggi non dimostra niente. Il più vicino a quella TV che gira su un PC è PhantomJS 2.1.1 (WebKit 538, fine 2013): va bene per accorgersi degli errori, ma l'ultima parola è del televisore.
