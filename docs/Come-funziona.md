# Come funziona

Si usa in **due modi**, a scelta: con l'**app Android** su un telefono oppure con un **server su PC**. Solo quel dispositivo installa qualcosa: TV e giocatori usano il browser.

## I pezzi

```
                  Wi-Fi di casa (o hotspot del telefono server)
   ┌──────────────────────────────────────────────────────────────────┐
   │                                                                  │
   │   SERVER (app Android, oppure PC con Node.js)                    │
   │   http://game.local:3000                                         │
   │      │                                                           │
   │      ├── /console   chi organizza sceglie il gioco               │
   │      ├── /tv        lo schermo comune: QR code, ruota, classifica│
   │      └── /          i telefoni dei giocatori                     │
   │                                                                  │
   └──────────────────────────────────────────────────────────────────┘
```

- **Server**: tiene la partita in memoria e parla con tutti in tempo reale. È l'app Android su un telefono o un box TV, oppure un PC con `npm start`. Non serve internet: basta che tutti siano sulla **stessa rete**.
- **Console** (`/console`): da qui si accende un gioco, si cambia gioco o si chiude la partita, e si sceglie l'aspetto (Kraft, il predefinito, Quaderno o Enigmistica). La apri da un telefono o dal PC. Non ha password: chiunque sia sulla rete può aprirla.
- **TV** (`/tv`): lo schermo che tutti guardano. Mostra il QR code per entrare, la ruota, il tempo, le risposte da correggere e la classifica. Va bene il browser della smart TV, un PC collegato alla TV in HDMI, un Chromecast con browser, o l'app Android installata su un box TV.
- **Telefoni** (`/`): ogni giocatore entra inquadrando il QR code sulla TV e scrive il suo nome. Il telefono è privato: le risposte restano segrete finché la TV non le svela.

## Gli indirizzi

Il server si fa trovare nella rete con il nome **`game.local`**, senza configurare niente. Il suo indirizzo è sempre `http://game.local:3000`:

| Chi | Apre | Esempio |
| --- | --- | --- |
| Chi organizza | indirizzo + `/console` | `http://game.local:3000/console` |
| La TV | indirizzo + `/tv` | `http://game.local:3000/tv` |
| I giocatori | il QR code sulla TV, oppure l'indirizzo | `http://game.local:3000` |

PC e iPhone di solito riconoscono il nome, alcuni telefoni Android e smart TV no. Il **QR code funziona su tutti i telefoni**, anche quelli che non riconoscono `game.local`: per questo è il modo consigliato per entrare. Se il nome non si apre, vedi [Risoluzione dei problemi](Risoluzione-dei-problemi.md#il-nome-gamelocal-non-si-apre).

<p align="center">
  <img src="img/console.png" width="230" alt="La console sul telefono: l'elenco dei giochi">
  <img src="img/tv-attesa.png" width="520" alt="La TV quando nessun gioco è acceso">
</p>

Finché nessun gioco è acceso, TV e telefoni mostrano una pagina d'attesa con il QR code. Quando dalla console accendi un gioco, tutte le pagine passano da sole al gioco: non serve ricaricare nulla.

## I ruoli in una partita

Entrando dal telefono si sceglie un ruolo:

- **Giocatore**: gioca e basta.
- **Master**: gioca anche lui, e in più sceglie le impostazioni (tempo, categorie, difficoltà), avvia i turni e, in *Nomi, cose e città*, conferma i punti. Ne serve uno per partita; se esce, un altro può prenderne il posto.
- **TV**: trasforma quello schermo nella TV del gioco. Utile se la TV non può aprire un indirizzo a mano ma ha una fotocamera, o per usare un tablet come schermo comune.

## Cosa succede se…

- **Un telefono va in standby o perde il Wi-Fi**: quando si riaccende ritrova posto, parole e punti. Il telefono ricorda chi sei finché non tocchi *Esci*.
- **Si cambia gioco dalla console**: la partita in corso si cancella e tutti passano al nuovo gioco, dove rientrano con il nome.
- **Non sapete cosa scegliere**: con [Scegliete insieme](Come-si-gioca.md#oppure-scegliete-insieme) ognuno vota dal suo telefono e si passa al gioco più votato.
- **Il server si riavvia**: la partita riparte da zero (tutto è in memoria), e i telefoni chiedono di rientrare col nome.
- **Arriva qualcuno a partita iniziata**: può entrare dal QR code in qualsiasi momento.
- **Un giocatore cambia telefono** (batteria scarica…): rientra dal nuovo telefono con lo stesso nome e ritrova i suoi punti.
- **Il master se ne va**: un altro giocatore tocca *Diventa master* e prende il suo posto.

## Cosa serve in rete

- Tutti sulla **stessa rete Wi-Fi** del server, o collegati all'**hotspot** del telefono server.
- La rete non deve isolare i dispositivi tra loro: le reti *ospiti* dei router e molte reti di alberghi lo fanno, e lì i telefoni non vedono il server. Vedi [Risoluzione dei problemi](Risoluzione-dei-problemi.md).
- La porta `3000` del server raggiungibile: sul PC può servire dare il permesso al firewall la prima volta.

Il traffico è HTTP semplice e resta in casa: niente passa da internet, e il server non salva nulla su disco.
