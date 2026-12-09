# Cronoscalata, prototipo Babylon.js

Il client 3D di Cronoscalata rifatto con Babylon.js 9.36 e la fisica Havok 1.3.14. È nato su una sola strada (Via Carli) e ora vale per tutte le strade del gioco.
Serve a decidere se portare tutto il gioco su Babylon. Il piano è in `docs/stato-attuale.md` (com'era prima) e `docs/risultati-prototipo.md` (cosa si è misurato).

Gli script Python, i file strada e il server Node non sono stati toccati.

## Comandi

```sh
cd client-babylon
npm ci
npm run dev     # Vite su http://localhost:5173/games/cronoscalata/babylon/ (strade dal server Node su :3000)
npm run build   # scrive in games/cronoscalata/public/babylon/: l'app Android lo impacchetta col resto
npm run check   # controllo dei tipi
```

In sviluppo il server del gioco deve girare a parte (`npm start` nella cartella principale): Vite gli chiede le strade e Socket.IO. `NODE_URL` cambia l'indirizzo.

Dopo ogni modifica al client va rifatto `npm run build` e committata la cartella `games/cronoscalata/public/babylon/`: è quella che servono il server e l'app.

## Dove si apre

| Indirizzo | Cosa |
| --- | --- |
| `/games/cronoscalata/babylon/index.html` | il prototipo: gara a tempo coi portali e guida libera, su una delle strade del gioco |
| `/games/cronoscalata/babylon/havok.html` | M0: un cubo che cade, per vedere se Havok si carica |
| nel gioco vero, sala d'attesa | casella "Motore di prova": quel telefono guida con Babylon; sotto "La tua auto" si sceglie l'auto (elenco in `games/cronoscalata/public/js/auto.js`, da tenere uguale a `CARS`: lo controlla un test) |

Parametri della pagina del prototipo:

- `?strada=gramsci-castelletto` (o `salita-begato`, `peralto-righi`, `via-carli`): la strada; si sceglie anche dal menu;
- `?info=1`: fps, draw call, triangoli, memoria, tempi di caricamento;
- `?debug=1`: come sopra, più i cursori per i numeri dell'auto (`carConfig.ts`), con il pulsante per copiarli;
- `?autopilota=1`: l'auto guida da sola (per i test);
- `?scala=2`: meno pixel (1 = pieni).

Nel gioco vero questo è il motore di partenza. Il motore leggero (Three.js) si sceglie per telefono dalla casella nella sala d'attesa o con `?motore=three` sull'indirizzo del gioco (`?motore=babylon` torna qui). La scelta resta ricordata.

## I file

| File | Cosa fa |
| --- | --- |
| `src/track.ts` | legge il file strada, il percorso (`Route`), quote e superfici; leviga il profilo del percorso (`smoothTrack`) |
| `src/world.ts` | la scena: terreno, strade, cordoli, marciapiedi, muri a mezza costa, ponti, gallerie, palazzi, facciate di riempimento, alberi, lampioni; i collisori per Havok |
| `src/textures.ts` | le texture disegnate su canvas (facciate genovesi, asfalto, tetti) |
| `src/carConfig.ts` | **tutti i numeri dell'auto** |
| `src/carModel.ts` | il modello dell'auto e lo slot per un GLB (`carConfig.modelUrl`) |
| `src/vehicle.ts` | la fisica dell'auto: raycast vehicle sopra Havok |
| `src/camera.ts` | la telecamera da inseguimento |
| `src/drive.ts` | una sessione di guida (mondo, auto, telecamera, avanzamento); pilota automatico e simulatore per i test |
| `src/proto.ts`, `src/checkpoints.ts` | il gioco del prototipo: modalità, portali, tempi, medaglie |
| `src/controls.ts` | pulsanti touch, tastiera, inclinazione |
| `src/debug.ts`, `src/quality.ts` | diagnostica, pannello dei numeri, qualità automatica |
| `src/stage.ts` | l'ingresso usato dal gioco vero (`stage.js`), stessa interfaccia della guida Three.js |

Rally a due usa lo stesso motore con i suoi percorsi (`games/rally/public/percorsi/`): `setup` accetta l'indirizzo di un file strada al posto del nome. Se il file ha `rami` (le strade sbagliate ai bivi), `world.ts` disegna anche quelli con la fisica, toglie quello che distinguerebbe la strada giusta (cordolo, lampioni, facciate di riempimento) e `stage.ts` toglie i portali e avvisa con `onWrong` quando l'auto entra in un ramo.

## L'aspetto dell'auto

Il riferimento è l'auto del demo [DiStraction](https://www.babylonjs.com/Demos/Distraction/), da cui sono presi l'idea e non i file. Quel modello è una Citroën DS3 da 148 mila triangoli e 11,5 MB, con texture di origine incerta e senza licenza dichiarata.

- **Carrozzeria:** superficie continua costruita per sezioni.
- **Vernice:** lucida, riflette un cielo finto con un effetto fresnel; le plastiche nere sono una mesh a parte, opaca.
- **Ruote:** cerchi a cinque razze.
- **Ombra:** vera, solo per l'auto, su una mappa da 2048 che segue l'auto. Col primo gradino della qualità automatica diventa la macchia finta.

## Le auto tra cui scegliere

Nel menu del prototipo si sceglie tra dieci auto. La scelta resta ricordata e vale anche nel gioco vero col motore di prova. La fisica è la stessa per tutte tranne la Trueno, che derapa (sotto). I crediti sono in `public/auto/CREDITI.md` e nel menu.

| Auto | Modello | Peso |
| --- | --- | --- |
| Utilitaria rossa (predefinita), bianca, blu | "Rally Car" di tevy.dev, CC0, resa da strada | 1,5 MB, circa 50 mila triangoli, circa 3 s |
| Concept rossa, perla, grafite | "Car Concept" di Eric Chadwick (Darmstadt Graphics Group), CC BY 4.0 | 11,8 MB, circa 430 mila triangoli, circa 5 s |
| Trueno AE86 (derapa) | "Toyota Trueno AE86 (Initial D)" di Flamestroke, CC BY 4.0, così com'è | 6,5 MB, circa 157 mila triangoli |
| Polo GTI | "2011 Volkswagen Polo GTI" di Ddiaz Design, CC BY-NC-SA 4.0 (solo gioco gratuito), così com'è | 9,3 MB, circa 177 mila triangoli, interni compresi |
| Fiesta ST | "2013 Ford Fiesta ST" di Ddiaz Design, CC BY-NC-SA 4.0 (solo gioco gratuito), così com'è | 2,9 MB, circa 43 mila triangoli |
| Disegnata (leggera) | fatta dal gioco con poche forme (`carModel.ts`) | niente da scaricare |

L'auto disegnata è anche il ripiego se un modello non si carica.

Ogni modello si aggiunge in `CARS` (`src/carChoice.ts`): il file, i nomi dei quattro nodi delle ruote e, se serve, una funzione che sistema i materiali. Se le ruote sono tanti pezzi sparsi, come in Polo e Fiesta, al posto dei nomi si dà un'espressione che trova i pezzi e una che trova un pezzo davanti (un faro): il gioco li raggruppa per posizione, e un pezzo che va da una ruota all'altra si divide in due. Al caricamento `src/carChoice.ts`:

- orienta e scala il modello sulle misure della fisica, guardando dove sono le ruote;
- monta ogni ruota su un perno che segue sospensione, rotazione e sterzo;
- unisce i pezzi per materiale;
- sostituisce la rifrazione dei vetri con una trasparenza semplice, perché quella vera ridisegna tutta la scena;
- carica `public/auto/ambiente.env` per i riflessi dei materiali PBR.

Utilitaria: il file originale usa la compressione meshopt e texture KTX2, che in Babylon richiedono decodificatori da internet. È stato decompresso e le due texture KTX2 (occlusione, normali delle gomme) sono state tolte. Al caricamento si tolgono fari supplementari, fango, roll-bar, presa d'aria e livrea (`civile()`).

Concept: si tolgono i loghi Khronos e 3D Commerce, che sono marchi esclusi dalla licenza. La targa diventa "GE 2810" e le spalle delle gomme diventano scure.

## La Trueno che derapa

Ogni auto può avere la sua fisica (`physics` in `CARS`): si parte da `carConfig.ts` e si cambiano solo le voci date, mai le misure. La Trueno ha:

- **trazione posteriore**;
- **derapata**: sterzando oltre il 60 % sopra i 32 km/h il retrotreno perde il 42 % di aderenza e l'auto si mette di traverso; la derapata finisce quando si raddrizza lo sterzo e l'auto torna in linea;
- **controsterzo automatico**: in derapata le ruote davanti seguono la direzione in cui va l'auto, così col pollice basta tenere lo sterzo;
- **niente testacoda**: oltre circa 35° di traverso un aiuto riporta il muso verso la strada; il controllo di stabilità normale si spegne durante la derapata.

Le voci sono `rearDrive`, `drift`, `driftSpeed`, `driftAngle` e `counterSteer`, regolabili con `?debug=1`.

## La visuale dal cruscotto

Due visuali (`camera.ts`): **da dietro**, quella di sempre, e **dal cruscotto**, agli occhi di chi guida. Si sceglie in sala d'attesa (sotto **La visuale**), nel menu ☰ del prototipo o col tasto V; la chiave è `cronoscalata-babylon:visuale`.

- La telecamera sta ferma con l'auto: segue il beccheggio, non il rollio, e lo sguardo è un filo addolcito.
- Dove stanno gli occhi lo dice `cabin` nel modello (`carChoice.ts`): con `wheel` i pezzi del volante, e gli occhi stanno dietro e sopra di lui; il volante va su un perno suo e gira con lo sterzo (7 volte l'angolo delle ruote). L'asse lo ricava dalla forma del volante; per la cloche della Concept si danno `hub` e `axis`.
- Polo, Utilitaria e Concept hanno il volante che gira; la Fiesta ha l'interno in un pezzo solo, e il volante resta fermo.
- Trueno e auto disegnata non hanno l'interno: si guarda dal cofano (`hood`).
- Da dentro i vetri si schiariscono, e la telecamera disegna da 5 cm invece che da 25.

## La fisica dell'auto, in breve

Il telaio è un box dinamico da 1150 kg con il baricentro basso e spostato in avanti. A ogni passo fisico (60 al secondo, a passo fisso) ogni ruota lancia un raggio verso il basso. Dove tocca:

- una molla con smorzatore spinge il telaio;
- la gomma oppone una forza allo scivolamento laterale, fino a μ × carico (cerchio d'aderenza), e oltre scivola;
- motore sulle ruote davanti, freni su tutte;
- lo sterzo cala con la velocità.

Gli aiuti (controllo di trazione, stabilità, antirollio) sono attivi e si regolano in `carConfig.ts`. Il differenziale fa da autobloccante: la spinta va alle ruote davanti in proporzione al carico, così nei tornanti svergolati una ruota sollevata non ferma l'auto.

Cose imparate su Havok in Babylon 9:

- `applyForce` cambia subito la velocità del corpo. Impostare dopo la velocità angolare cancella le forze, quindi gli aiuti si danno come impulsi.
- L'inerzia in `setMassProperties` va data per unità di massa.
- Una mesh statica di centinaia di metri perde precisione: il suolo "sale" di decine di centimetri e il telaio galleggia o esplode. Il suolo è diviso in riquadri da 50 m con i vertici relativi al centro.
- Per teletrasportare un corpo dinamico serve `disablePreStep = false` per un passo.

## Cosa fa il client con i dati della strada

Il file sul disco non cambia: tutto si fa al caricamento.

- **Pendenze**: le quote vengono dal modello del terreno a 25 m e lungo il percorso salgono e scendono del 25 % ogni poche decine di metri. Con la fisica vera diventano trampolini, così il profilo del percorso si leviga e la differenza si porta a terreno, strade e palazzi vicini.
- **Incroci**: dove una strada laterale si sovrappone alla carreggiata resta un filo sotto il percorso. Senza questo, in un incrocio c'era un gradino di un metro.
- **Terreno**: fino a 1 m oltre il bordo della carreggiata sta sempre sotto l'asfalto. Lo stesso vale per la linea del percorso, che in qualche incrocio taglia l'angolo dove sotto non c'è asfalto.
- **Niente sopra il percorso**: dentro la carreggiata del percorso nessun'altra superficie sta più in alto di lui, e appena fuori sale al massimo come una rampa del 40 %. Lo stesso per le banchine. Così una laterale che si innesta su un tratto in pendenza, un ponte che arriva all'incrocio o una strada che prosegue oltre il bivio non fanno da scalino. Dentro la carreggiata non ci sono marciapiedi, parapetti e guardrail delle altre strade.

## Test

Senza telefono si prova col simulatore: `Drive.simulate(secondi, ogni, sonda)` fa avanzare Havok a passi fissi senza disegnare, e `window.__drive.sim(...)` lo espone nella pagina. Col pilota automatico un giro di Via Carli (4 minuti simulati) richiede circa 3 secondi. Il pilota fa Via Carli in 3:57, Gramsci – Castelletto in 2:28, Salita a Begato in 3:34 e Via del Peralto in 2:42, senza mai fermarsi; nei tornanti stretti rallenta quanto serve allo sterzo.
