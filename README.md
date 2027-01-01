# Giochi da salotto

Una console di giochi per serate in compagnia: la **TV** è il tavolo comune, ogni **telefono** è il foglietto privato. Funziona con un'**app Android** oppure con un **server su PC**.

> **L'app va installata su un solo cellulare, quello che fa da server.** Tutti gli altri giocano dal browser del loro telefono: inquadrano il QR code sulla TV, scrivono il nome e sono dentro, senza installare niente e senza account.

<p align="center">
  <img src="docs/img/ncc-tv-correzione.png" width="560" alt="La TV mostra le parole di tutti durante la correzione">
  <img src="docs/img/ncc-telefono-scrittura.png" width="190" alt="Il telefono di un giocatore mentre scrive le parole">
</p>

## Chi deve installare cosa

Si può usare in **due modi**: con l'**app Android** oppure con un **server su PC**. Ne basta uno solo, e installa qualcosa **un solo dispositivo**, quello che fa da server.

| Chi | Cosa deve fare |
| --- | --- |
| **Il server** (uno solo) | Installa l'APK su un telefono Android ([guida](docs/App-Android.md)), **oppure** avvia il server su un PC ([guida](docs/Installazione-sul-PC.md)). |
| **Tutti gli altri giocatori** | **Niente da installare.** Con qualsiasi telefono, anche iPhone, inquadrano il QR code e giocano nel browser. |
| **La TV** | **Niente da installare.** Apre `game.local:3000/tv` nel browser. |

## I giochi

I giochi sono diciotto, in quattro scaffali. Accanto a ognuno c'è quanto impegna: **al volo**, **serve attenzione** o **teste fumanti**. In ogni scaffale si parte dai più leggeri, con le alpha in fondo. Se non sapete decidere, [scegliete insieme](docs/Come-si-gioca.md#oppure-scegliete-insieme): ognuno vota dal suo telefono.

Parole:

- **[Nomi, cose e città](docs/Nomi-cose-e-citta.md)**: la ruota sceglie la lettera, tutti scrivono 5 parole a tempo, il master corregge sulla TV. *Al volo.*
- **[L'impostore](docs/L-impostore.md)**: tutti hanno la stessa parola, tranne uno. Un indizio a testa, a voce, poi si vota chi stava fingendo. *Al volo.*
- **[Chi sono?](docs/Chi-sono.md)**: il gioco del bigliettino in fronte. Scrivi un personaggio per chi ti siede dopo, poi una domanda a testa per turno, a voce, per scoprire chi si è. *Al volo.*
- **[Non dirlo!](docs/Non-dirlo.md)**: due squadre, una parola da spiegare e cinque che non si possono dire. Gli avversari controllano, col dito sul tasto **Beccato!** *Al volo.*
- **[Parole in catena](docs/Parole-in-catena.md)**: sette parole legate una all'altra, si vedono la prima e l'ultima. Tutti scrivono insieme quelle in mezzo: prima si risponde, più si prende. *Al volo.*
- **[Disegna e indovina](docs/Disegna-e-indovina.md)**: a turno uno disegna col dito e il disegno nasce sulla TV; gli altri scrivono cos'è, e chi fa prima prende di più. *Al volo.*
- **[L'impiccato](docs/L-impiccato.md)**: tutti indovinano la stessa parola, ognuno sul suo telefono; la TV mostra l'omino di ciascuno. *Al volo.*
- **[Chi è il lupo?](docs/Lupo.md)**: umani contro lupi, con un narratore. Di notte sparisce qualcuno, di giorno se ne parla e si vota chi mandare via. *Serve attenzione.*
- **[Anagrammi](docs/Anagrammi.md)**: 8 lettere estratte, più parole possibile; quella trovata solo da te vale doppio. *Serve attenzione.*

Occhio e memoria:

- **[Le Sette Sfide](docs/Le-sette-sfide.md)**: a ogni manche una sfida diversa, tutti contro tutti: canzoni da canticchiare, foto che si scoprono, bandiere, anni, scommesse. *Al volo.*
- **[Piacere!](docs/Piacere.md)**: una fila di persone si presenta sulla TV, poi tornano sul telefono con altri vestiti: chi è? *Al volo.*
- **[Babbo Natale si è perso](docs/Babbo-Natale-si-e-perso.md)**: stessa lista di regali per tutti, si compra e si rivende tra le città, poi si cerca Babbo Natale dietro le finestre. Vince chi lo trova presto e con più monete in tasca. *Teste fumanti.*
- **[Codice segreto](docs/Codice-segreto.md)**: lo schermo nasconde 4 pastelli e ognuno prova a indovinarli dal telefono, aiutato dai pallini. *Teste fumanti.*

Al volante:

- **[Esci dalla città](docs/Esci-dalla-citta.md)**: la TV mostra la mappa per pochi secondi, poi si guida in prima persona sul telefono e l'uscita si trova a memoria, tra volanti e posti di blocco. *Serve attenzione.*
- **[Cronoscalata](docs/Cronoscalata.md)** (alpha): una salita vera di Genova, o il Col de Turini, rifatta in 3D da OpenStreetMap e dai rilievi del terreno. Ognuno guida dal suo telefono, con la fisica vera e tre auto tra cui scegliere, e vince il tempo migliore. *Al volo.*

In coppia, a squadre di due:

- **[Labirinto al buio](docs/Labirinto-al-buio.md)**: uno muove l'omino al buio con la torcia sul telefono, l'altro ha la mappa, che ogni tanto si capovolge. *Teste fumanti.*
- **[Disinnesca la bomba](docs/Disinnesca-la-bomba.md)**: uno ha la bomba sul telefono, l'altro il manuale per smontarla. *Teste fumanti.*
- **[Rally a due](docs/Rally-a-due.md)** (alpha): colline piene di bivi, nella nebbia. Il pilota vede il bivio solo quando ci arriva, il navigatore sa dove girare. *Serve attenzione.*

Fino a 12 giocatori; i giochi a squadre vogliono un numero pari. Ogni gioco ha la sua pagina con le regole e le schermate; le regole comuni sono in [Come si gioca](docs/Come-si-gioca.md) e [Giochi a squadre](docs/Giochi-a-squadre.md).

## Come funziona

Un dispositivo fa da **server** e tiene la partita: di solito un telefono con l'app Android, oppure un PC; TV e telefoni lo aprono nel browser, sulla stessa rete Wi-Fi. Non serve internet.

- **Console** (`/console`): accende, cambia o chiude il gioco.
- **TV** (`/tv`): QR code per entrare, ruota, tempo, risposte e classifica.
- **Telefoni** (`/`): ognuno gioca sul suo, in privato. Chi entra come **master** gioca e in più avvia i turni e assegna i punti.

Se un telefono va in standby ritrova posto e punti. Più dettagli in [Come funziona](docs/Come-funziona.md).

## Avviare il server

### Con l'app Android (la strada più semplice)

Non serve un computer: fa tutto un telefono, un tablet o un box Android TV. **L'APK serve solo su quel dispositivo**: gli altri giocatori usano il browser.

Scarica l'APK dalle [release](https://github.com/Pruzzo/giochi-da-salotto/releases/latest), installalo e apri **Giochi da salotto**: il server si accende da solo e mostra la console, da cui si sceglie il gioco. Guida completa: [App Android](docs/App-Android.md).

L'app funziona in due modi, e in nessuno dei due serve internet:

- **Wi-Fi di casa**: telefono server, TV e giocatori sullo stesso Wi-Fi.
- **Hotspot del telefono**: dove non c'è un router, il telefono server crea la rete e TV e giocatori si collegano lì.

L'app sceglie la rete da sola e prepara il QR code. Il server si fa trovare nella rete con il nome **`game.local`**: l'indirizzo è sempre `http://game.local:3000`.

### In alternativa, sul PC

Serve [Node.js](https://nodejs.org/) 18 o più recente.

```bash
git clone https://github.com/Pruzzo/giochi-da-salotto.git
cd giochi-da-salotto
npm install
npm start
```

Il terminale stampa gli indirizzi per console, TV e telefoni, per esempio `http://game.local:3000/console`. Guida completa, con firewall e impostazioni: [Installazione sul PC](docs/Installazione-sul-PC.md).

## Documentazione

Tutta la guida, con gli screenshot, è nel [wiki](https://github.com/Pruzzo/giochi-da-salotto/wiki) e nella cartella [`docs/`](docs/Home.md):

1. [Come funziona](docs/Come-funziona.md)
2. [App Android](docs/App-Android.md)
3. [Installazione sul PC](docs/Installazione-sul-PC.md)
4. [Come si gioca](docs/Come-si-gioca.md)
5. [Giochi a squadre](docs/Giochi-a-squadre.md)
6. [Risoluzione dei problemi](docs/Risoluzione-dei-problemi.md)
7. [Sviluppo](docs/Sviluppo.md)

## Sviluppo

```bash
npm run dev   # riavvia il server a ogni modifica
npm test      # test della logica di gioco
```

Struttura del codice, come aggiungere un gioco e come compilare l'APK: [Sviluppo](docs/Sviluppo.md) e [`android/README.md`](android/README.md).

## Licenze

Il dizionario di Anagrammi deriva da *morph-it!* (CC BY-SA 2.0 e LGPL): dettagli in [`games/anagrammi/data/README.md`](games/anagrammi/data/README.md).

I caratteri dello stile Kraft sono [Fredoka](https://fonts.google.com/specimen/Fredoka) e [Nunito](https://fonts.google.com/specimen/Nunito), con licenza SIL Open Font License 1.1. I file in `public/fonts/` hanno solo i pesi che servono.
