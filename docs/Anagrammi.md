# Anagrammi

Ognuno per sé. Lo schermo estrae 8 lettere e tutti cercano, ognuno sul suo telefono, più parole possibile prima che scada il tempo. Le parole lunghe valgono di più, e quella che trovi solo tu vale doppio.

<p align="center">
  <img src="img/anagrammi-telefono-gioco.png" width="230" alt="Il telefono con le tessere delle lettere e le parole trovate">
  <img src="img/anagrammi-tv-gioco.png" width="560" alt="La TV con le lettere estratte e quante parole ha trovato ognuno">
</p>

## In breve

- Le lettere sono le stesse per tutti: 8, prese da una parola comune e mescolate.
- Ogni parola deve avere almeno 3 lettere ed essere nel dizionario.
- La TV dice quante parole ha ognuno, mai quali.

## Come si gioca

1. In sala d'attesa il master sceglie il tempo per turno: 1 minuto, 1 e mezzo, 2 o 3.

   <p align="center">
     <img src="img/anagrammi-telefono-sala-admin.png" width="230" alt="La sala d'attesa del master con il tempo per turno">
   </p>

2. Il master tocca **Fai estrarre le lettere**. Lo schermo estrae 8 lettere, prese da una parola comune e mescolate.
3. Ognuno compone le parole toccando le tessere e tocca **Scrivi**. Ogni tessera si usa una volta sola per parola. **⌫** toglie l'ultima lettera, **Mescola** cambia l'ordine delle tessere per vedere parole nuove. Con una tastiera vera (tablet, PC) si può anche scrivere.
4. Il telefono dice subito se la parola vale: deve essere nel dizionario e usare solo le lettere estratte. Le parole sbagliate non costano nulla.
5. Chi non trova più niente tocca **Ho finito**; toccandolo di nuovo riapre il foglio. Il turno finisce quando tutti hanno finito, quando scade il tempo, o quando il master lo ferma.
6. A fine turno la TV mostra la parola di partenza, le parole più lunghe di ognuno e quelle che nessuno ha trovato. Le parole trovate anche da altri sono evidenziate in giallo.

   <p align="center">
     <img src="img/anagrammi-tv-fine-turno.png" width="560" alt="La TV a fine turno: la parola di partenza, le parole di ognuno e i punti">
     <img src="img/anagrammi-telefono-fine-turno.png" width="230" alt="Il telefono a fine turno: le proprie parole con i punti">
   </p>

## Come funziona: TV e telefoni

| Momento | TV | Telefono |
| --- | --- | --- |
| Turno | Le 8 lettere, il tempo e, per ognuno, quante parole ha e quanto è lunga la sua migliore. | Le tessere, la parola che si sta componendo, le parole già trovate. |
| Fine turno | La parola di partenza, le parole di ognuno, quelle che nessuno ha trovato, i punti. | Le proprie parole, con i punti di ognuna. |

## Punti

| Lettere | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- |
| Punti | 1 | 2 | 3 | 5 | 8 | 12 |

Una parola trovata **solo da te** vale doppio.

## Il dizionario

Circa 63.000 parole con plurali, femminili e verbi coniugati, da *morph-it!* di Marco Baroni ed Eros Zanchetta (Università di Bologna), con licenza CC BY-SA 2.0 e LGPL. Fonti e istruzioni per rigenerarlo sono in [`games/anagrammi/data/README.md`](https://github.com/Pruzzo/giochi-da-salotto/blob/main/games/anagrammi/data/README.md).
