# Sviluppo

Node.js + Express + Socket.IO sul server, HTML, CSS e JavaScript senza build step sul client. Le partite vivono in memoria.

## Avvio in sviluppo

```bash
npm install
npm run dev   # riavvia il server a ogni modifica
npm test      # test della logica di gioco (node --test)

npm run start:tv   # il server in compatibilità TV
npm run build:tv   # rifà i file della TV vecchia, dopo aver toccato qualcosa che li riguarda
```

## Com'è fatto

```
server/
  index.js          HTTP, WebSocket, QR code, pagine della console
  mdns.js           annuncia il nome game.local nella rete
  platform.js       quale gioco è acceso (senza dipendenze di rete)
  session.js        le vittorie della serata, che restano cambiando gioco
public/             console, pagina d'attesa, font, colori e pezzi comuni del client
  js/kit/           ingresso, copertina TV, voltapagina, timer, suoni, fine partita
games/
  index.js          elenco dei giochi sulla console
  shared/           tavolo comune (giocatori, master, riconnessione), WebSocket, testo
  <gioco>/
    game.js         regole (nessuna dipendenza di rete, testate in test/)
    index.js        collegamento alla console
    public/         client del gioco: viste del telefono e della TV
tv-compat/          la TV per i browser vecchi (vedi sotto)
android/            l'app Android che fa da server (vedi sotto)
docs/               questa guida, con gli screenshot e gli script che li generano
test/               test di regole e piattaforma
```

- `games/shared/table.js`: la classe `Table` da cui partono tutti i giochi. Gestisce chi è seduto, il master, i nomi doppi e la riconnessione con un token salvato sul telefono.
- `games/shared/room.js`: collega un `Table` a un namespace Socket.IO. Raggruppa gli aggiornamenti dello stesso giro di eventi e manda a ognuno solo la sua vista (`game.view({ role, player })`): le risposte degli altri non escono mai dal server prima del tempo.
- `games/shared/text.js`: accenti e separatori senza `Intl`, perché il Node dell'app Android non ha ICU. Sul server non usare `\p{…}` nelle regex, `normalize()` o `Intl`: lì non funzionano.

## Aggiungere un gioco

1. Crea una cartella in `games/` che esporta `{ id, title, tagline, description, shelf, testa, page, publicDir, start }` (`shelf`: lo scaffale, `parole`, `memoria`, `volante` o `coppia`; `testa`: quanto impegna, 1 al volo, 2 serve attenzione, 3 teste fumanti; `min`: quanti giocatori servono, se più di uno), aggiungila a `games/index.js` e fai il suo disegno in `public/js/kit/art.js`. Per testi e aspetto segui la [Guida di stile](Guida-di-stile.md); la pagina del gioco apre con `<html lang="it" data-style="kraft">` e carica `/js/platform.js`, come le altre.
2. `start(nsp, ctx)` riceve un namespace Socket.IO riservato e restituisce `{ status, destroy }`. Passa tutto `ctx` a `openRoom` (`{ joinUrl, onStatus, session, platform }`): con `session`, quando la fase diventa `'final'` chi ha più punti in `totals()` prende una vittoria della serata; con `platform`, il master può usare **Cambia gioco** (azione `switchGame`, in sala d'attesa e a fine partita). Nella sala d'attesa del telefono metti `switchGame(state, act)` di `/js/kit/ui.js`.
   `blockedBy` in `server/platform.js` decide se un gioco si può giocare in tanti quanti siete: guarda `min` e, per lo scaffale `coppia`, il numero pari. Console e **Cambia gioco** spengono quelli che non si possono giocare, e il server rifiuta comunque il passaggio.
3. La pagina del gioco deve avere `<meta name="platform-game" content="<id>">` e caricare `/js/platform.js`.

La strada più corta è copiare `games/codice-segreto/`: le regole estendono `Table`, `start` chiama `openRoom` di `games/shared/room.js` con le azioni del gioco, e il client chiama `startClient` di `/js/kit/client.js` con le sue viste di telefono e TV.

### Scegliete insieme

`games/scelta/` è la votazione. Per la console è una stanza come i giochi (stesso `Table`, stesso `openRoom`), ma non sta in `games/index.js`: `server/index.js` la passa a `Platform` come `vote`, e `platform.view()` la dà a parte. Il master ci porta tutti con l'azione `voteGame`; alla fine la stanza chiama `platform.switchTo` e il client fa rientrare tutti, come per **Cambia gioco**.

### Giochi a squadre

Per un gioco a squadre da due c'è già tutta la parte comune: scelta del colore, nome della squadra, ruoli che si scambiano, impostazioni prima di ogni turno, pausa in due, chi arriva a metà che aspetta la fine del turno.

- Server: le regole estendono `TeamTable` di `games/shared/teams.js` e definiscono `setupTeam`, `teamTimeout`, `teamPoints` e `teamView` (cosa vede ciascuno della squadra). Le azioni chiamano `playingTeam(actor)` e, a squadra finita, `finishTeam(team, outcome)`. `teamActions(game)` dà le azioni comuni da passare a `openRoom`.
- Client: `teamViews(spec)` di `/js/kit/teams.js` dà le pagine di telefono e TV per tutte le fasi; il gioco passa le istruzioni, le impostazioni, il telefono durante il turno e la zona della TV di una squadra. Gli stili comuni sono in `/css/teams.css`.

## Il mondo di Babbo Natale si è perso

- `games/babbo-natale/game.js` costruisce tutto dal seme con `makeWorld(seed, livello)`: lista, città, posti, merci delle bancarelle, dove si è perso Babbo Natale e come sono le case. Lo stesso seme dà la stessa partita a tutti.
- I prezzi non si salvano: `stallPrices(seed, posto, periodo, oggetti)` li ricalcola dal turno, che è uno solo per tutta la partita.
- Il turno ha un solo timer sul server. Finisce prima se tutti i giocatori connessi hanno chiuso il loro (`travel` o `openWindow`); in `endTurn` tutti arrivano insieme, e chi non ha scelto va nella città successiva.
- Piazza, interno dei posti, scelta della città e viaggio sono la stessa pagina del telefono: cambia solo cosa si disegna, in base a `inside`, `picking` e `you.acted`.
- Il test `con un po' di commercio la lista si finisce` fa giocare 40 partite per difficoltà a un giocatore automatico: se i numeri dell'economia cambiano e lui non finisce più, il test fallisce.

## Le carte de L'impostore

- `games/impostore/words.js` ha le parole divise per categoria, con gli altri modi di dirle dopo `|` (`Frigorifero|frigo`). Per aggiungerne basta scriverle lì: un test controlla che nella stessa categoria una parola non valga come risposta per un'altra.
- `view()` manda a ogni telefono solo la sua carta (`you.card`) e alla TV nessuna. Parola, impostore e voti escono a turno finito; l'impostore scoperto esce nella fase `guess`. Un campo nuovo nello stato deve rispettare questa regola: c'è un test che cerca la parola in ogni vista.
- Chi si disconnette tiene il posto, perché mentre si parla i telefoni si bloccano. Il posto lo perde solo chi esce con `leave` (oggi il telefono lo offre solo in sala d'attesa e a fine partita): se era l'impostore, il turno si annulla. Il master può andare avanti senza aspettare (`advance`).

## Il bigliettino di Chi sono?

- `games/chi-sono/game.js`: `seats` è il giro in senso orario, cioè l'ordine in cui si è entrati nella stanza. `dealIfReady()` passa ogni personaggio al posto dopo quando tutti hanno consegnato.
- Chi può leggere un personaggio lo decide solo `canRead()`. Finché non è indovinato non parte mai verso il diretto interessato, verso la TV (la guarda anche lui) e verso chi è entrato a partita iniziata, che potrebbe essere lui con un altro telefono. Un campo nuovo nello stato deve passare da lì: i test cercano il nome in ogni vista e in quello che parte davvero dal socket, anche dopo una riconnessione.
- **Ha indovinato** e **Passa il turno** portano il numero del turno che si stava guardando: se intanto è cambiato non succede niente.
- I punti di `totals()` non si vedono: servono a dare la stella della serata a chi ha indovinato per primo.

## Le catene di Parole in catena

- `games/catena/chains.js` ha una catena per riga, 7 parole, divise in facili, medie e difficili. Per aggiungerne basta una riga: un test controlla che siano sette, senza doppioni, che la stessa parola non stia in più di 6 catene e la stessa coppia in più di 2.
- Tempi, tolleranza e ordine delle difficoltà sono in cima a `games/catena/game.js`; i punti in `games/catena/public/js/points.js`, che usano sia il server sia le pagine.
- `chainView()` decide cosa esce dal server: della parola in gioco solo lunghezza e lettere scoperte, di quelle dopo niente. Ci sono test che cercano le parole in ogni vista e in quello che parte davvero dal socket.
- Durante la catena la fase resta `play` e cambia solo `stage` (`intro`, `guess`, `reveal`): così la pagina del telefono non si ridisegna e la tastiera resta aperta. `public/js/keyboard.js` tiene campo e **Rispondi** nella parte di schermo che la tastiera lascia libera.
- Il nome del gioco è in `games/catena/index.js`, `public/js/common.js` e nel `<title>` di `public/index.html`.

## Le carte di Non dirlo!

- `games/non-dirlo/cards.js` ha una carta per riga: `Pizza: mozzarella, pomodoro, Napoli, forno, margherita`. Le vietate sono sempre cinque, e devono essere quelle che vengono in bocca per prime. Un test controlla che siano cinque, diverse, e che nessuna parola si ripeta.
- Le due squadre stanno in `game.js` e non usano `games/shared/teams.js`, che è fatto per le coppie con due ruoli fissi. `members` è anche la fila di chi spiega: il primo spiega, poi va in fondo.
- La carta in gioco (`you.card`) va solo a chi spiega e agli avversari. TV e compagni ricevono solo le parole già chiuse: c'è un test che cerca la parola in ogni vista.
- Ogni tocco porta il numero della carta che si stava guardando (`n`). Se intanto la carta è cambiata non succede niente: due **Beccato!** insieme ne bruciano una sola.

## Le Sette Sfide

- `games/sfide/game.js` conosce le manche e i loro tempi; ogni sfida sta in `sfide.js`, con la stessa forma: `prepara` (il segreto), `ms` (i passi e quanto durano), `controlla` (la risposta è valida?), `punti` (da 0 a 10), `vista` e `svelata` (cosa si può sapere prima e dopo). Per cambiare tempi e punti basta toccare lì.
- `view()` non manda mai la risposta giusta prima della rivelazione. Foto e bandiere stanno in `data/`, che non è pubblica: la TV le chiede a `/games/sfide/foto/<codice a caso>`, valido per quella manche. Per questo un gioco può esportare `serve(req, res, next)`, che il server mette davanti ai suoi file pubblici.
- `mazzi.js` tiene i mazzi della serata: quello che è uscito non torna finché c'è altro, anche cambiando gioco e tornando.
- `memoria.js` inventa le scene di Memoria flash e la domanda; un test ne prova migliaia e controlla che la risposta giusta sia una sola.
- I dati si rifanno con gli script in `games/sfide/tools/` (Python 3, Pillow; non finiscono nell'APK). Gli elenchi si scrivono a mano nei `.txt`, gli script li confrontano con Wikipedia e scrivono `data/`. Serve `LAVORO=cartella` per i file di passaggio.

```bash
cd games/sfide/tools
export LAVORO=/tmp/sfide && mkdir -p $LAVORO
python3 canzoni.py                    # canzoni.txt: titolo e interprete stanno nella stessa voce
python3 testi.py anni stime --intere  # anni.txt e stime.txt: il numero sta nella voce; leggete anche prove-*.txt
python3 bandiere.py scarica           # paesi.txt e bandiere.txt
python3 immagini.py cerca             # soggetti.txt: le foto candidate, solo con licenza libera
python3 immagini.py provini           # fogli da guardare; poi si scrive scelte.json
python3 immagini.py scarica && python3 immagini.py controlla
```

- Gli script chiedono una cosa alla volta e aspettano 6 secondi tra una domanda e l'altra all'API: Wikimedia, se si va più in fretta, risponde 429.
- Le risposte che si confondono (due foto o due bandiere quasi uguali) stanno negli elenchi `simili` e non capitano mai nella stessa domanda.

## I segreti di `lupo`

- `games/lupo/game.js` non fa partire niente da solo: ogni fase la chiude `advance`, che accetta il narratore o, se non è collegato, il master. L'unico timer è quello della discussione.
- `view()` manda a ogni telefono solo la sua carta (`you.card`) e alla TV nessuna. I ruoli di tutti e chi manca stanno in `you.desk`, solo per il narratore. Le carte si aprono nella fase `final`. Un campo nuovo nello stato deve rispettare questa regola: un test cerca i nomi dei ruoli in ogni vista e in ogni fase.
- Di notte lo stato pubblico non cambia quando qualcuno sceglie, e la schermata è la stessa per tutti: le differenze stanno scritte sulla carta. Un'indicazione visibile che vale per un ruolo solo lo tradirebbe.
- Il nome del gioco è scritto solo in `games/lupo/public/js/title.js`. Fuori dal codice sta in `docs/Lupo.md` e negli elenchi dei giochi.
- `lineup(n)` dice quanti lupi, veggenti, guardie e villici ci sono.

## I tratti di Disegna e indovina

- `games/disegno/words.js` ha le parole divise per difficoltà, con gli altri modi di dirle dopo `|` (`Bicicletta|bici`). Un test controlla che siano almeno 80 per livello, senza doppioni, e che nessuna valga come risposta per un'altra. Come si perdonano gli errori di battitura è in `answers.js`.
- Tempi, punti, giri e limiti sono costanti in cima a `game.js`. Il nome del gioco sta in tre punti: `title` in `index.js`, `TITLE` in `public/js/common.js` e `<title>` in `public/index.html`.
- `public/js/ink.js` è il foglio, senza DOM: lo usano uguale server, TV, telefono e test. Un disegno è un elenco numerato di mosse (comincia un tratto, continua, annulla, cancella tutto), con coordinate da 0 a 1000 su un foglio quadrato.
- I tratti non passano dallo stato. Il telefono spedisce un gruppo di mosse per volta (`ink`, al massimo uno ogni 60 ms) e aspetta la conferma; il server controlla e gira alla TV solo quelle nuove. Ogni gruppo porta il numero della prima mossa: ripeterlo dopo una caduta di rete non disegna due volte. Chi arriva a metà, o si accorge che ne manca una, chiede il disegno intero con `ink:get`.
- La parola (`you.word`) e le proposte (`you.choices`) vanno solo a chi disegna. A metà tempo gli altri ricevono quante lettere ha (`hint`): c'è un test che cerca la parola in ogni vista.

## Le persone di Piacere!

Le persone sono disegnate dal codice, non da immagini, e ogni turno ne escono di nuove.

- `games/piacere/public/js/cast.js` decide il turno senza toccare il DOM, così lo usano sia il server sia i test. `makeRound(seed, { known, strangers, level })` restituisce le persone (tratti fissi, nome, vestiti della prima e della seconda parte), l'ordine delle presentazioni e la fila della seconda parte. Con lo stesso seme esce sempre lo stesso turno.
  - Due persone conosciute differiscono in almeno 3 tratti tra sesso, capelli, colore dei capelli, barba, occhiali, corporatura, altezza, forma del viso e pelle; a *Difficile* gli sconosciuti ne possono avere solo 2 diversi da una di loro.
  - I nomi di uno stesso turno non cominciano mai con le stesse due lettere.
  - Nella seconda parte cambiano sempre il sopra, il suo colore e il colore del sotto. A *Facile* i vestiti restano gli stessi.
- `games/piacere/public/js/people.js` disegna una persona intera in SVG da tratti e vestiti, nel riquadro 200×420 con i piedi su y=404; l'altezza accorcia o allunga la figura dai piedi. Pelle, capelli e vestiti hanno colori fissi, uguali in tutti gli stili; il contorno usa `--fig-line`.
- Il server non manda mai ai telefoni chi è chi: nella seconda parte ogni telefono riceve solo l'aspetto della persona che ha davanti e l'elenco dei nomi. Il nome di uno sconosciuto arriva nella risposta all'azione, dopo che si è risposto.

## La città di Esci dalla città

- `games/esci-dalla-citta/public/js/city.js` costruisce la città dal seme, senza DOM: la usano il server, i test, la mappa e la guida. Ogni telefono riceve solo il seme e si rifà la stessa città.
  - Gli incroci stanno su una griglia; le strade sono larghe 2 caselle e gli isolati 3. Un albero casuale collega tutti gli incroci, poi metà delle altre strade restano aperte: vicoli ciechi e giri lunghi. Non c'è una strada che gira attorno alla città.
  - L'uscita è l'incrocio del bordo più lontano dalla partenza, contando gli incroci. Il primo posto di blocco chiude la strada più corta, gli altri strade a caso, sempre lasciando una strada libera.
  - Le volanti seguono un giro casuale, avanti e indietro: la posizione dipende solo dai secondi passati (`policeAt(t)`), così è uguale su tutti i telefoni.
- `drive.js` è un raycaster su canvas a 240 colonne: palazzi con finestre, insegne e neon sui tetti, asfalto disegnato pixel per pixel, palme, volanti e cartello dell'uscita come sagome. Il movimento, gli urti, le volanti e l'uscita si calcolano sul telefono. Il server si fida: registra le fermate (`caught`), l'uscita (`escape`) e la strada fatta (`trace`, un punto al secondo), che serve a rivederla a fine turno e a ripartire da lì dopo una riconnessione.

## Le strade di Cronoscalata

- Le strade si costruiscono fuori dall'app, con gli script in `tools/tracciati/` (vedi il suo [README](https://github.com/Pruzzo/giochi-da-salotto/blob/main/tools/tracciati/README.md)): da pochi punti GPS a un file JSON con terreno, strade, ponti, gallerie, palazzi, alberi e percorso. I dati sono di OpenStreetMap, le quote di TINITALY 10 m (INGV); dove ci sono i riquadri del rilievo LiDAR a 1 m del Ministero dell'Ambiente, scaricati a mano, l'altezza dei palazzi e gli alberi vengono da lì. Il percorso rispetta i sensi unici. Sui pendii ripidi la strada resta in piano con un muro a monte o un parapetto a valle (campo `walls`).
- `genera.py` scrive il tracciato in `games/cronoscalata/public/tracciati/<id>.json` e aggiorna `indice.json`: nome, lunghezza, dislivello e una traccia semplificata per la mappa sulla TV. Il server legge solo l'indice; ogni telefono scarica il tracciato intero, circa 2 MB.
- Il motore di partenza è quello con la fisica vera: Babylon.js con Havok, in `client-babylon/` (vedi il suo [README](https://github.com/Pruzzo/giochi-da-salotto/blob/main/client-babylon/README.md)). Si compila con `npm run build` dentro `client-babylon/` e finisce in `games/cronoscalata/public/babylon/`, che va nel repository perché l'app funziona senza internet. Le auto (Trueno, Polo, Fiesta) sono modelli GLB in `client-babylon/public/auto/`; la Fiesta si prepara con `tools/auto/prepara_fiesta.py`, che stacca il volante e la ridipinge.
- Il motore leggero, per i telefoni lenti, è quello di prima: `scena.js` costruisce la scena con Three.js 0.160, che sta in `public/vendor/` perché l'app funziona senza internet. Le texture sono disegnate su canvas. Il telefono costruisce solo quello che sta a 220-280 metri dal percorso; oltre c'è la nebbia.
- `guida.js` è la fisica del motore leggero: una sala giochi, non una simulazione. L'auto resta nella carreggiata del percorso, la pendenza toglie o dà velocità, il passo di calcolo è di 20 ms anche se i fotogrammi sono pochi, così un telefono lento non va più piano.
- `stage.js` sceglie il motore (Babylon, se il telefono non ha acceso *Motore leggero*; Rally a due usa sempre Babylon). La scena si prepara in sala d'attesa e resta viva tra un giro e l'altro: lo stesso canvas passa dalla pagina del conto alla rovescia a quella della guida. Anche i comandi sono comuni alle due pagine.
- Il server si fida del telefono, come in *Esci dalla città*: riceve dove sei arrivato (`progress`, al massimo una volta al secondo) e l'arrivo (`finish`). Il tempo lo misura lui. Un giro sotto i 20 secondi non vale.

## Lavori in corso: i 30 moduli di Disinnesca la bomba

Tutti i 30 moduli descritti nella [guida](Disinnesca-la-bomba.md) sono scritti: in `games/bomba/modules.js` c'è la logica del server, e ogni modulo ha il suo pannello sul telefono dell'artificiere e la sua pagina nel manuale. Per ognuno, quello che vede l'artificiere e quello che legge l'esperto sono in [questa pagina di revisione](https://claude.ai/artifact/St1Fp2vAgn5Vb6Lgef4YpQ).

Mancano ancora:

- **La difficoltà del turno.** Per ora la bomba pesca i moduli a caso fra tutti e 30. Bisogna fare:
  - l'impostazione Facile/Medio/Difficile, che parte da Medio;
  - il tempo fino a 8 minuti;
  - la scelta dei moduli dalla complessità giusta, con almeno un modulo del livello più alto;
  - i punti base 10/15/20;
  - l'indice del manuale che mostra solo i moduli del turno.
- **La validazione di tutti i flussi.** I test automatici controllano la risposta giusta, le risposte sbagliate e i passi di ogni modulo. Non c'è ancora stata una partita vera con tutti i moduli, con TV e telefoni. In quella partita va verificato, modulo per modulo:
  - che le regole si possano spiegare a voce;
  - che il manuale e il pannello dicano la stessa cosa;
  - che dopo un errore il modulo riparta bene;
  - che i moduli che ricordano le mosse fatte prima (Barista, Ascensore) funzionino in tutti i casi.

## La TV in compatibilità

- La scelta si fa all'accensione (`--compatibilita-tv` o `TV_COMPAT=1`): in modalità normale `server/compat.js` non aggiunge niente.
- `npm run build:tv` parte dalle stesse pagine e dagli stessi CSS dei giochi e scrive `tv-compat/public/`, che sta nel repository: né il PC né l'app compilano qualcosa all'avvio.
- Se tocchi un file usato da quelle pagine e non rifai la build, `npm test` lo dice. Un altro test controlla che gli script siano ES5.
- Un gioco nuovo va aggiunto a `PAGES` in `tv-compat/build.mjs`, poi si rifà la build e lo si guarda su un browser vecchio. Finché non c'è, un test lo segnala e la TV mostra un avviso. Come funziona: `tv-compat/README.md`.

## L'app Android

In `android/`: un'app Java che contiene Node.js ([nodejs-mobile](https://github.com/nodejs-mobile/nodejs-mobile) 18) e fa girare `server/index.js` così com'è. Istruzioni di compilazione, firma e struttura in [`android/README.md`](https://github.com/Pruzzo/giochi-da-salotto/blob/main/android/README.md).

In breve:

```bash
cd android
echo "sdk.dir=$HOME/Android/Sdk" > local.properties
./gradlew assembleRelease
```

Servono JDK 17, l'SDK Android con NDK 27.2.12479018 e CMake 3.22.1, Node.js e `python3`.

## Gli screenshot di questa guida

Ogni gioco ha la sua pagina, con gli screenshot di TV e telefoni presi dall'app vera in Chrome, nello stile predefinito (Kraft). Si fanno con due script:

```bash
npm i --no-save playwright-core
node docs/tools/screenshots.mjs docs/img     # console, ingresso, Nomi cose e città, Piacere!
node docs/tools/partite/gira.mjs             # tutti gli altri giochi
node docs/tools/partite/gira.mjs rally bomba # solo alcuni
```

- `docs/tools/screenshots.mjs` accende un server, apre una TV e tre telefoni e gioca una partita vera. Con `ONLY=piacere` rifà solo Piacere!, con `ONLY=scelta` solo Scegliete insieme, con `ONLY=console` solo console, ingresso e Cambia gioco: questi ultimi due vanno rifatti quando arriva un gioco nuovo.
- `docs/tools/partite/gira.mjs` accende il server con una **spia** (`spia.mjs`): un piccolo server accanto a quello vero che dice ai giocatori automatici lo stato segreto (la parola, il codice, la strada per l'uscita) e porta avanti le partite che in Chrome senza schermo andrebbero troppo piano, come la guida o la bomba. Poi lancia uno script per gioco (`sfide`, `babbo-natale`, `parole` per Codice segreto, L'impiccato e Anagrammi, `impostore`, `chi-sono`, `non-dirlo`, `catena`, `disegno`, `lupo`, `esci-dalla-citta`, `cronoscalata`, `labirinto`, `bomba`, `rally`), uno alla volta. Con `PORT=3400` usa altre porte (quella e la successiva), se le 3200 e 3201 sono occupate. Con `PAROLE=codice` (o `impiccato`, `anagrammi`) fa solo quel gioco.
- I nomi seguono `docs/img/<gioco>-tv-*.png` e `docs/img/<gioco>-telefono-*.png`. `OUT=cartella` li salva altrove, per guardarli prima di sostituirli.
- Le partite cambiano ogni volta (città, parole, percorsi): dopo averle rifatte, conviene riguardare le immagini e il testo che le descrive.
- Sui PC con poca memoria Chrome può fallire con `ERR_INSUFFICIENT_RESOURCES` se `/tmp` è pieno: meglio un gioco alla volta.

Gli screenshot dell'app Android (`docs/img/app-*.png`) vengono dall'emulatore.
