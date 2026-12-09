# Cronoscalata: stato attuale (client Three.js)

Fotografia del gioco prima del prototipo Babylon.js, dicembre 2026, app Android 1.8.1.

> Dalla 1.15.0 il motore di partenza è Babylon (`client-babylon/`) e il client Three.js descritto qui è il *Motore leggero*. I file strada sono cambiati poco: c'è il campo `walls` (muri a mezza costa), gli alberi possono avere un terzo valore (l'altezza misurata dal LiDAR) e le quote vengono da TINITALY. Le tabelle qui sotto sono aggiornate; i numeri di esempio sono quelli di allora.
Serve a chi porta il client 3D su un altro motore senza toccare script Python, file strada e server.

## 1. I file strada

Li scrive `tools/tracciati/genera.py`, uno per strada, in `games/cronoscalata/public/tracciati/<id>.json`.
`indice.json` lì accanto elenca le strade per il server (id, nome, città, lunghezza, dislivello, traccia semplificata per la mappa sulla TV).

### Sistema di coordinate

- Unità: **metri**.
- `x` cresce verso **est**, `z` verso **sud** (z è la riga dell'immagine, riga 0 = nord), `y` verso l'alto.
  Gli assi sono destrorsi (est × su = sud): in Babylon serve `scene.useRightHandedSystem = true`.
- L'origine è l'angolo nord-ovest del riquadro scaricato. Il riquadro è largo `W` e alto `H` metri.
- Le quote `y` sono relative a `base`: quota sul mare = `y + base`.
- Proiezione: equirettangolare locale (`percorso.py`, `Proiezione`): `x = lon · cos(lat0) · 111195`, `y = lat · 111195`.

### Campi

| Campo | Contenuto |
| --- | --- |
| `nome`, `citta`, `crediti` | testi |
| `W`, `H` | dimensioni del riquadro in metri |
| `base` | quota sul mare dello zero (metri) |
| `step`, `nx`, `ny` | griglia del terreno: un campione ogni `step` m (2 m), `nx × ny` campioni |
| `hgt` | quote del terreno, `Int16` in **decimetri** sopra `base`, gzip + base64, riga per riga da nord. Il campione (i, j) sta in `x = i·step + 0.5`, `z = j·step + 0.5` |
| `surf` | tipo di superficie per campione, `Uint8`, gzip + base64: 1 prato, 2 asfalto, 3 marciapiede, 5 acqua, 6 bosco, 7 lastricato, 8 sterrato, 9 scale, 10 zona edificata |
| `hole` | `Uint8`, gzip + base64: 1 dove il terreno va bucato perché sotto passa una galleria |
| `route` | il percorso di gara, dalla partenza all'arrivo: `[x, z, y, w]` con `w` larghezza della carreggiata in metri. Un punto ogni pochi metri; la quota è quella della strada (anche in galleria e sui ponti) |
| `roads` | tutte le strade del riquadro: `{ k, w, p, sw, tn, br }`. `k` è `route`, `car`, `foot` o `steps`; `w` larghezza (da OSM `width`, altrimenti `lanes × 3`, altrimenti per tipo di strada); `p` punti `[x, z, y]`; `sw` per ogni punto `[sinistra, destra]` = c'è un marciapiede (solo strade carrabili ≥ 4 m fuori da ponti e gallerie); `tn` galleria, `br` ponte |
| `buildings` | palazzi: `{ p, h, c, r, st }`. `p` impronta OSM chiusa `[x, z]` (l'ultimo punto ripete il primo), `h` altezza in metri (dal LiDAR dove c'è, se no da OSM o stimata), `c` colore della facciata, `r` colore del tetto, `st` stile delle finestre 0–3 |
| `trees` | alberi `[x, z]` o `[x, z, h]`: dove c'è il LiDAR uno per ogni chioma vera, con `h` l'altezza della cima in metri; altrove quelli di OSM più quelli sparsi nei boschi e nei prati |
| `walls` | muri a mezza costa: `{ t, p }`, `t` è `su` (regge il monte) o `giu` (regge la strada, col parapetto), `p` punti `[x, z, piede, cima]` |
| `water` | corsi d'acqua: `{ w, p: [[x, z]] }` |
| `lunghezza`, `dislivello` | metri |

La quota del terreno vicino alle strade è già raccordata con quella della strada (7 m di sfumatura), quindi strada e terreno combaciano entro pochi centimetri.

Via Carli: riquadro 789 × 835 m, 188 punti di percorso, 2810 m, 148 m di dislivello, 471 strade, 469 palazzi, 4744 alberi, file da 811 kB.

## 2. Il client Three.js

Tutto in `games/cronoscalata/public/js/`, moduli ES senza bundler. Three.js 0.160 è in `public/vendor/` e si importa con una importmap in `index.html`.

| File | Cosa fa |
| --- | --- |
| `scena.js` | `loadTrack(url)` scarica il JSON e decomprime `hgt`, `surf`, `hole` con `DecompressionStream`. `Route` dà posizione, direzione e larghezza a ogni metro e localizza l'auto sul percorso (`locate`, con il suggerimento del tratto precedente per non saltare da un tornante all'altro). `buildWorld(S)` costruisce la scena |
| `guida.js` | l'auto (box), la fisica da sala giochi e la telecamera. L'auto è vincolata al corridoio del percorso: oltre `w/2` si striscia e si rallenta |
| `stage.js` | una scena per strada, costruita nella sala d'attesa e tenuta viva tra un giro e l'altro |
| `phone.js` | pagine del telefono: sala d'attesa, conto alla rovescia, guida con i quattro pulsanti, tempi |
| `tv.js`, `mappa.js` | pagine della TV e mappa SVG |

`buildWorld` costruisce, solo entro 220–280 m dal percorso:

- **terreno**: una griglia con i colori per tipo di superficie, muri a secco dove la pendenza è forte, bucata sopra le gallerie;
- **strade**: nastri d'asfalto (o lastricato per quelle pedonali) seguendo `p`, linee bianche ai bordi e mezzeria tratteggiata sopra i 6 m, marciapiedi con cordolo dove `sw` lo dice, guardrail dove il terreno precipita a lato;
- **ponti** (parapetti, impalcato, piloni) e **gallerie** (scatola di pietra con soffitto e imbocchi);
- **palazzi**: le impronte OSM estruse. Zoccolo in pietra fino al terreno, piano terra con portone e a volte vetrina, piani superiori con finestre e persiane verdi; tetto a padiglione (ardesia o coppi) se la pianta è quasi rettangolare, altrimenti terrazzo. Tutte le texture sono disegnate su canvas al momento (`textures()`), niente immagini;
- alberi (istanze), lampioni, i due portali a scacchi di partenza e arrivo.

Le mesh sono unite per materiale: poche decine di draw call. Le ombre sono quelle del sole su tutta la scena (shadow map 1024 o 2048).

## 3. Protocollo client ↔ server

Socket.IO, namespace `/cronoscalata`. Il kit comune (`public/js/kit/client.js`, `games/shared/room.js`) gestisce ingresso e riconnessione; ogni azione del giocatore è `socket.emit('act', { type, ...payload }, ack)` e la risposta è `{ ok, error? }`.

Il server non conosce la scena 3D: si fida dei telefoni per posizione e arrivo.

| Azione | Payload | Quando |
| --- | --- | --- |
| `progress` | `{ s }` metri percorsi lungo il percorso | al massimo una volta ogni 900 ms, e solo se l'auto si è spostata di più di 10 m. Il server arrotonda, limita a `[0, lunghezza]` e aggiorna la TV quando qualcuno si sposta di almeno l'1 % |
| `finish` | nessuno | all'arrivo. **Il tempo lo misura il server** (`now − startedAt`), il telefono non lo manda. Sotto i 20 s viene rifiutato |
| `setTrack`, `startRound`, `stopRound`, `endGame`, `newGame` | `trackId` per `setTrack` | solo il master |

Il server manda `state` a ogni cambiamento: fase (`lobby`, `countdown`, `drive`, `reveal`, `final`), strada scelta, `elapsedMs` / `remainingMs`, per ognuno `s`, `doneMs`, tempo migliore e posizione. Campi in più nei payload delle azioni vengono ignorati.

## 4. Come l'app Android carica il gioco

- L'app contiene **nodejs-mobile (Node 18)**. `android/scripts/prepare.sh` copia `server/`, `public/` e `games/` con le dipendenze di produzione in `nodejs-project.zip`, dentro l'APK. Al primo avvio il server viene estratto e lanciato.
- La WebView dell'app **non usa `file://`**: carica `http://127.0.0.1:3000/console` (o `/tv`) dal server Node locale. Gli altri telefoni aprono `http://<ip-del-telefono>:3000/` nel loro browser, dopo aver inquadrato il QR code.
- Quindi ogni file del gioco, `.wasm` compresi, arriva dal server Express locale (`express.static`). `mime` 1.6 conosce `application/wasm`, quindi `WebAssembly.instantiateStreaming` funziona. Il server non comprime le risposte.
- Le pagine sono servite in **http, non https**. Dai telefoni dei giocatori non sono un contesto sicuro: alcune API (sensori di movimento su iOS, `navigator.vibrate` su Safari) non sono disponibili. WebGL, WebAssembly e `DecompressionStream` funzionano.
- Il telefono che fa da server di solito gioca anche lui, dalla stessa WebView: guida e server Node girano sullo stesso dispositivo.
