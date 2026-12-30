# App Android

È la strada più semplice per giocare: con l'app **Giochi da salotto** un telefono, un tablet o un box Android TV fa da server, senza bisogno di un computer.

Serve **Android 7 o più recente**.

> **L'APK si installa su un solo telefono, quello che fa da server.** Gli altri giocatori non installano niente: inquadrano il QR code e giocano nel browser, con qualsiasi telefono, anche iPhone. Anche la TV usa solo il browser.

## Su quale rete funziona

L'app funziona in due modi. **In nessuno dei due serve internet**: la partita resta dentro la rete locale.

| | **Wi-Fi di casa** | **Hotspot del telefono** |
| --- | --- | --- |
| Quando usarlo | Hai un router e tutti sono in casa | Non c'è un router (vacanza, giardino, casa di amici) o il Wi-Fi isola i dispositivi, come le reti ospiti e degli alberghi |
| Chi crea la rete | Il router | Il telefono che fa da server |
| Chi si collega | Telefono server, TV e giocatori, tutti allo stesso Wi-Fi | TV e giocatori, all'hotspot del telefono server |
| Come si fa | Basta aprire l'app | Vedi [Senza Wi-Fi: l'hotspot](#senza-wi-fi-lhotspot) |

Non c'è niente da impostare: l'app sceglie da sola la rete (prima Wi-Fi o cavo, altrimenti hotspot) e prepara il QR code. L'indirizzo è sempre `game.local:3000`.

## 1. Scarica l'APK

Apri la pagina delle [release](https://github.com/Pruzzo/giochi-da-salotto/releases/latest) dal telefono che farà da server e scarica uno di questi file:

| File | Per |
| --- | --- |
| `giochi-da-salotto-…-arm64-v8a.apk` | quasi tutti i telefoni dal 2017 in poi |
| `giochi-da-salotto-…-armeabi-v7a.apk` | telefoni vecchi e molti box TV economici |
| `giochi-da-salotto-…-universal.apk` | se non sai quale: va su tutti, ma pesa il doppio |

Se vuoi controllare che il file sia integro, accanto agli APK c'è `SHA256SUMS.txt`.

## 2. Installa

L'app non viene dal Play Store, quindi Android chiede qualche conferma in più:

1. Apri il file scaricato (dalla notifica del download o dall'app *File*).
2. Se compare **"Per motivi di sicurezza, sul telefono non è consentito installare app sconosciute"**, tocca **Impostazioni**, attiva **Consenti da questa fonte** e torna indietro.
3. Tocca **Installa**.
4. Se **Play Protect** avvisa che l'app è sconosciuta, tocca **Altri dettagli → Installa comunque**. L'avviso compare per tutte le app che non passano dal Play Store.

Gli aggiornamenti poi li cerca l'app da sola: vedi [Aggiornare l'app](#aggiornare-lapp).

## 3. Accendi il server

Apri **Giochi da salotto**. Il server si accende da solo:

<p align="center">
  <img src="img/app-avvio.png" width="230" alt="L'app mentre il server si accende">
  <img src="img/app-acceso.png" width="230" alt="L'app con il server acceso: indirizzo sulla barra in alto, console sotto">
</p>

- La prima volta ci vuole qualche secondo in più: l'app prepara i file del server.
- Su Android 13 e successivi l'app chiede di poter mostrare **notifiche**: rispondi **Consenti**, così vedi che il server è acceso e lo spegni dalla notifica.
- Quando è pronto, sulla barra nera in alto compaiono un pallino verde e l'indirizzo `game.local:3000`; sotto c'è la **console** per scegliere il gioco.

Durante la partita sulla barra compare **Console**, per tornare alla scelta dei giochi. Il resto è nel menu **⋮**:

| Voce | Cosa fa |
| --- | --- |
| **Mostra i QR code** | Mostra i due indirizzi, ognuno col suo QR code: quello col nome (`game.local:3000`) e quello col numero (per esempio `192.168.1.42:3000`). Il numero serve alle TV che non trovano il nome: va scritto nel loro browser seguito da `/tv`. |
| **Condividi l'indirizzo** | Manda gli indirizzi per telefoni e TV su WhatsApp, Telegram o dove vuoi. Si aprono solo sui dispositivi che riconoscono `game.local`: agli altri serve il QR code. |
| **Registro** | Mostra cosa sta facendo il server. Serve se qualcosa non va: vedi sotto. |
| **Spegni il server** / **Accendi il server** | Spegne o riaccende il server. Spegnere cancella la partita in corso. |
| **Cerca aggiornamenti** | Controlla subito se è uscita una versione nuova. Se l'app l'ha già trovata, al suo posto c'è **Aggiorna alla …**, in cima al menu. |
| **Versione …** | L'ultima riga dice quale versione dell'app hai. |

### Se la TV è vecchia

Se sul televisore la pagina resta vuota, spegni il server dal menu **⋮**. Sotto **Server spento** c'è **La TV**, con due caselle:

- **Normale**: va bene quasi sempre.
- **Compatibilità TV**: per i televisori di una decina d'anni fa. Ci sono tutti i giochi, senza animazioni.

Barra quella che ti serve e tocca **Accendi**. L'app se la ricorda anche le volte dopo. Telefoni e console non cambiano.

## 4. Collega TV e giocatori

1. Nella console dell'app tocca il gioco che vuoi e conferma con **Gioca a…** in basso.
2. Sulla **TV** apri `http://game.local:3000/tv`. Compare il QR code. Se la TV non trova il nome, apri il menu **⋮**, tocca **Mostra i QR code** e scrivi sulla TV l'indirizzo col numero, quello che finisce con `/tv`.
3. I **giocatori** inquadrano il QR code e scrivono il loro nome. Si gioca come sempre: vedi [Come si gioca](Come-si-gioca.md).

Anche chi tiene il telefono server può giocare: nella console tocca **Entra a giocare** ed entra con il suo nome. Per tornare alla console c'è **Console** sulla barra, o il tasto Indietro.

## Il server a schermo spento

Il server resta acceso anche se spegni lo schermo o passi a un'altra app, finché c'è la sua notifica:

<p align="center">
  <img src="img/app-notifica.png" width="420" alt="La notifica del server acceso con il pulsante Spegni">
</p>

L'app tiene il Wi-Fi sveglio a bassa latenza, così i telefoni non sentono ritardi. Ricordati di **spegnerlo** a fine serata (dall'app o dal pulsante **Spegni** della notifica): un server acceso consuma batteria.

Alcuni telefoni (soprattutto Xiaomi, Huawei, Oppo e a volte Samsung) chiudono comunque le app in sottofondo per risparmiare batteria. Se il server si spegne da solo, vedi [Risoluzione dei problemi](Risoluzione-dei-problemi.md#sul-telefono-il-server-si-spegne-da-solo).

## Senza Wi-Fi: l'hotspot

Dove non c'è un router (in vacanza, in giardino, a casa di amici) il telefono server può creare la rete da solo:

1. Sul telefono server attiva l'**hotspot** dalle Impostazioni rapide.
2. Collega all'hotspot la TV e i telefoni dei giocatori.
3. Apri l'app e tocca **Accendi** (se era già acceso: menu **⋮**, **Spegni il server**, poi **Accendi**).

Non serve che ci siano dati mobili: tutto passa dentro l'hotspot.

I giocatori entrano come sempre inquadrando il QR code sulla TV.

Se un telefono avvisa che la rete **non ha accesso a internet**, scegli di **restare connesso**. Altrimenti passa ai dati mobili e non vede più il gioco.

Se cambi rete con il server acceso (da Wi-Fi a hotspot o viceversa), spegnilo e riaccendilo: così il QR code si aggiorna.

## Su Android TV

L'app si installa anche su televisori e box Android TV e compare tra le app della TV. Lì mostra direttamente lo **schermo della TV** invece della console, e tiene lo schermo acceso durante la partita. La console si apre da un telefono, all'indirizzo `/console`.

Per installare un APK su una TV di solito serve un'app per gestire i file (come *File Commander* o *Downloader*) e il permesso di installare app sconosciute per quell'app, dalle impostazioni di sicurezza della TV.

## Aggiornare l'app

L'app controlla da sola se è uscita una versione nuova. Lo fa ogni volta che si apre, solo se il telefono ha internet: in hotspot senza dati non ci prova nemmeno, e la partita non si ferma mai per questo.

Quando c'è una versione nuova, sul menu **⋮** compare un **pallino rosso**.

<p align="center">
  <img src="img/app-aggiornamento-menu.png" width="230" alt="Il pallino rosso sul menu e la voce Aggiorna alla 1.16.0">
  <img src="img/app-aggiornamento-conferma.png" width="230" alt="L'app dice quanto pesa l'aggiornamento e che la partita in corso finisce">
</p>

1. Apri il menu **⋮** e tocca **Aggiorna alla …**.
2. L'app dice quanto pesa il file e, se il server è acceso, che la partita in corso finisce. Tocca **Aggiorna**.
3. La prima volta Android chiede di permettere all'app di installare aggiornamenti. Si apre **Installa app sconosciute**: attiva **Giochi da salotto** (su alcuni telefoni, come i Samsung, va cercata nell'elenco) e torna indietro.
4. Sulla barra in alto si vede quanto manca al download. Puoi anche uscire dall'app: il download continua.
5. Android chiede **Vuoi aggiornare questa app?**: tocca **Aggiorna**. Se **Play Protect** avvisa che l'app è sconosciuta, scegli di installarla comunque, come la prima volta.
6. L'app si chiude. Quando Android ha finito, riaprila.

<p align="center">
  <img src="img/app-aggiornamento-download.png" width="230" alt="Sulla barra la percentuale del download">
  <img src="img/app-aggiornamento-android.png" width="230" alt="Android chiede Vuoi aggiornare questa app?">
</p>

Per controllare a mano c'è **Cerca aggiornamenti** nel menu **⋮**. Subito sotto è scritta la versione che hai.

L'app scarica l'APK adatto al telefono e lo installa solo se coincide con quello di `SHA256SUMS.txt`. Se il file arriva rovinato, l'app lo scarta e chiede di riprovare.

Puoi sempre aggiornare anche a mano: scarica l'APK dalle [release](https://github.com/Pruzzo/giochi-da-salotto/releases/latest) e installalo sopra quello che hai, come la prima volta.

## Se il server non parte: il Registro

Apri il menu **⋮** e tocca **Registro**. Il registro si aggiorna da solo e racconta ogni passaggio:

<p align="center">
  <img src="img/app-log.png" width="230" alt="Il registro del server nell'app">
</p>

- il modello del telefono, la versione di Android e l'architettura;
- se ha trovato una rete locale;
- le librerie caricate e la preparazione dei file del server;
- la versione di Node.js e ogni messaggio del server, compresi gli errori.

Se qualcosa non va: spegni e riaccendi il server per avere un registro pulito, aspetta qualche secondo, tocca **Copia** e incolla il testo in una [segnalazione](https://github.com/Pruzzo/giochi-da-salotto/issues).

Messaggi comuni:

| Messaggio | Cosa significa |
| --- | --- |
| *Questo dispositivo non è su una rete locale* | Il telefono non è collegato al Wi-Fi e non ha l'hotspot acceso. |
| *Il server non risponde dopo 30 secondi* | Node non è partito: le righe sopra nel Registro dicono perché. |
| `EADDRINUSE` | La porta 3000 è già occupata, di solito da un server rimasto a metà. Spegni e riaccendi il server dal menu **⋮**; se non basta, *Impostazioni → App → Giochi da salotto → Arresto forzato* e riapri l'app. |
