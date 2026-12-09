# ADR 0001: Rally a due va rivisto

- **Stato:** decisa, rifatto il 2026-12-09 (sezione «Come lo si vuole»)
- **Data:** 2026-12-08

## Contesto

Nella 1.9.5 è uscito **Rally a due** (`games/rally`): un gioco a coppie in cui il pilota guida col motore di prova di Cronoscalata, nella nebbia, e il navigatore legge sul telefono le note delle curve. La strada la sceglie il master prima di ogni turno: il Col de Turini oppure una delle salite di Genova. Il gioco è segnato come *in prova* (`alpha: true`).

Il gioco così com'è **non è quello che si voleva**. La richiesta era una versione cooperativa di Cronoscalata, con le stesse auto e gli stessi modi di guidare, in cui una persona guida e l'altra fa da navigatore come nei rally.

## Decisione

- Rally a due resta com'è nella 1.9.5, in prova, e **non ci si lavora sopra** per ora.
- Prima di rimetterci mano va scritto cosa non va e come lo si vuole. È la sezione qui sotto, da riempire.
- Intanto si passa a un gioco nuovo.

## Da chiarire prima di riprenderlo

- Cosa non torna rispetto a quello che si voleva: i ruoli, cosa vede il navigatore, la nebbia, la strada, i punti, il modo di giocare a squadre.
- Se si tiene qualcosa di quello che c'è: le note generate dalla strada (`games/rally/public/js/note.js`), il Col de Turini (`tools/tracciati/col-de-turini`), la nebbia nel motore di prova (`setFog`).
- Se va tolto dalla console finché non è rifatto.

## Conseguenze

- Chi installa la 1.9.5 trova Rally a due nella console, segnato come in prova.
- Le parti condivise con Cronoscalata (`stageFor` con il motore forzato, il Col de Turini tra le strade del motore di prova, `setFog`) restano. Non danno fastidio a Cronoscalata.

## Come lo si vuole (2026-12-09)

Deciso con l'utente:

- **Non un rally vero con le note delle curve**, ma un percorso con **tanti bivi**. Il posto può essere inventato: colline con boschi e paesini.
- Nella nebbia il pilota deve sapere dove andare solo dalle **indicazioni del navigatore**, che è il compagno di squadra (resta un gioco a coppie).
- Il navigatore ha **solo le indicazioni, senza mappa**: il prossimo bivio disegnato, da che parte, quanti metri mancano.
- Se il pilota sbaglia strada, **lo schermo lampeggia di rosso** e deve **tornare indietro** fino al bivio.

Cosa si è tenuto: la nebbia del motore di prova (`setFog`), le squadre e i ruoli, auto e comandi di Cronoscalata.
Cosa si è tolto: le note delle curve (`note.js`) e la mappa della TV. Il Col de Turini resta tra le strade di Cronoscalata, non nel rally.
Come è fatto: vedi «Rally a due» in `docs/Giochi-a-squadre.md`.
