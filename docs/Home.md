# Giochi da salotto

Una console di giochi per serate in compagnia: la **TV** è il tavolo comune che tutti guardano, ogni **telefono** è il foglietto privato su cui si gioca. Funziona con un'**app Android** oppure con un **server su PC**. Installa qualcosa solo chi fa da server: tutti gli altri inquadrano un QR code e giocano, senza app e senza account.

<p align="center">
  <img src="img/ncc-tv-correzione.png" width="560" alt="La TV mostra le parole di tutti durante la correzione">
  <img src="img/ncc-telefono-scrittura.png" width="190" alt="Il telefono di un giocatore mentre scrive le parole">
</p>

## Chi deve installare cosa

Si può usare in **due modi**: con l'**app Android** oppure con un **server su PC**. Ne basta uno solo, e installa qualcosa **un solo dispositivo**, quello che fa da server.

| Chi | Cosa deve fare |
| --- | --- |
| **Il server** (uno solo) | Installa l'APK su un telefono Android ([guida](App-Android.md)), **oppure** avvia il server su un PC ([guida](Installazione-sul-PC.md)). |
| **Tutti gli altri giocatori** | **Niente da installare.** Con qualsiasi telefono, anche iPhone, inquadrano il QR code e giocano nel browser. |
| **La TV** | **Niente da installare.** Apre `game.local:3000/tv` nel browser. |

## I giochi

I giochi sono diciotto, in quattro scaffali. Accanto a ognuno c'è quanto impegna: **al volo**, **serve attenzione** o **teste fumanti**. In ogni scaffale si parte dai più leggeri, con le alpha in fondo. Se non sapete decidere, [scegliete insieme](Come-si-gioca.md#oppure-scegliete-insieme): ognuno vota dal suo telefono.

Parole:

- **[Nomi, cose e città](Nomi-cose-e-citta.md)**: la ruota sceglie la lettera, tutti scrivono 5 parole a tempo, il master corregge sulla TV. *Al volo.*
- **[L'impostore](L-impostore.md)**: tutti hanno la stessa parola, tranne uno. Un indizio a testa, a voce, poi si vota chi stava fingendo. *Al volo.*
- **[Chi sono?](Chi-sono.md)**: il gioco del bigliettino in fronte. Scrivi un personaggio per chi ti siede dopo, poi una domanda a testa per turno, a voce, per scoprire chi si è. *Al volo.*
- **[Non dirlo!](Non-dirlo.md)**: due squadre, una parola da spiegare e cinque che non si possono dire. Gli avversari controllano, col dito sul tasto **Beccato!** *Al volo.*
- **[Parole in catena](Parole-in-catena.md)**: sette parole legate una all'altra, si vedono la prima e l'ultima. Tutti scrivono insieme quelle in mezzo: prima si risponde, più si prende. *Al volo.*
- **[Disegna e indovina](Disegna-e-indovina.md)**: a turno uno disegna col dito e il disegno nasce sulla TV. Gli altri scrivono cos'è, e chi fa prima prende di più. *Al volo.*
- **[L'impiccato](L-impiccato.md)**: tutti indovinano la stessa parola, ognuno sul suo telefono. La TV mostra l'omino di tutti. *Al volo.*
- **[Chi è il lupo?](Lupo.md)**: umani contro lupi, con un narratore. Di notte sparisce qualcuno, di giorno se ne parla e si vota chi mandare via. *Serve attenzione.*
- **[Anagrammi](Anagrammi.md)**: 8 lettere estratte, più parole possibile a tempo. Quella trovata solo da te vale doppio. *Serve attenzione.*

Occhio e memoria:

- **[Le Sette Sfide](Le-sette-sfide.md)**: a ogni manche una sfida diversa, tutti contro tutti: canzoni da canticchiare, foto che si scoprono, bandiere, anni, scommesse. Chi non sa tira a indovinare. *Al volo.*
- **[Piacere!](Piacere.md)**: una fila di persone si presenta sulla TV, poi tornano sul telefono con altri vestiti: chi è? Ogni errore costa 5 secondi. *Al volo.*
- **[Babbo Natale si è perso](Babbo-Natale-si-e-perso.md)**: stessa lista di regali per tutti. Si compra e si rivende tra le città, poi si cerca Babbo Natale dietro le finestre. Vince chi lo trova presto e con più monete in tasca. *Teste fumanti.*
- **[Codice segreto](Codice-segreto.md)**: lo schermo nasconde 4 pastelli e ognuno prova a indovinarli dal telefono, con l'aiuto dei pallini. *Teste fumanti.*

Al volante:

- **[Esci dalla città](Esci-dalla-citta.md)**: la TV mostra la città per pochi secondi, poi si guida dal telefono e l'uscita si trova a memoria. Occhio alle volanti e ai posti di blocco. *Serve attenzione.*
- **[Cronoscalata](Cronoscalata.md)** (alpha): una salita vera di Genova, o il Col de Turini, curva per curva. Si guida dal telefono e conta il tempo migliore. *Al volo.*

In coppia, a squadre di due, solo in numero pari ([regole comuni](Giochi-a-squadre.md)):

- **[Labirinto al buio](Labirinto-al-buio.md)**: uno muove l'omino al buio con la torcia sul telefono, l'altro ha la mappa, che ogni tanto si capovolge. *Teste fumanti.*
- **[Disinnesca la bomba](Disinnesca-la-bomba.md)**: uno ha la bomba sul telefono, l'altro il manuale per smontarla. *Teste fumanti.*
- **[Rally a due](Rally-a-due.md)** (alpha): colline piene di bivi, nella nebbia. Il pilota vede il bivio solo quando ci arriva, il navigatore sa dove girare. *Serve attenzione.*

Fino a 12 giocatori per partita. Come si accende un gioco, come si entra e come si vincono le stelle della serata è in [Come si gioca](Come-si-gioca.md).

## Chi fa da server

Serve un dispositivo che tenga la partita: il **server**. Telefoni e TV si collegano a lui sulla stessa rete. La strada più semplice è l'**app Android**: non serve un computer.

| | **Telefono o box Android** (consigliato) | **PC** |
| --- | --- | --- |
| Cosa serve | L'app *Giochi da salotto* (APK) | Un computer con Node.js 18+ |
| Installazione | Scarichi l'APK e lo apri | `npm install`, poi `npm start` |
| Rete | [Wi-Fi di casa **oppure** hotspot del telefono](App-Android.md#su-quale-rete-funziona) | Wi-Fi di casa |
| Guida | [App Android](App-Android.md) | [Installazione sul PC](Installazione-sul-PC.md) |

In tutti e due i casi i giochi sono gli stessi e TV e telefoni li aprono nel browser.

## Le pagine di questa guida

1. [Come funziona](Come-funziona.md): server, console, TV e telefoni, e cosa serve in rete.
2. [App Android](App-Android.md): un telefono o un box TV fa da server, anche senza Wi-Fi di casa.
3. [Installazione sul PC](Installazione-sul-PC.md): Windows, macOS e Linux, passo per passo.
4. [Come si gioca](Come-si-gioca.md): dall'accensione alla classifica, le regole comuni e una pagina per ogni gioco.
5. [Giochi a squadre](Giochi-a-squadre.md): come si formano le squadre e si scelgono i ruoli.
6. [Risoluzione dei problemi](Risoluzione-dei-problemi.md): i telefoni non entrano, il QR porta altrove, il server si spegne.
7. [Sviluppo](Sviluppo.md): com'è fatto il codice, come aggiungere un gioco, come compilare l'APK.
