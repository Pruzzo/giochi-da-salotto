# Labirinto al buio

A squadre di due. Uno cammina al buio in un labirinto pieno di bombe, con una torcia che illumina solo la casella dove si trova. L'altro ha la mappa, ma la mappa non dice dov'è l'omino e ogni tanto si capovolge. Per uscire bisogna parlarsi.

<p align="center">
  <img src="img/labirinto-telefono-esploratore.png" width="230" alt="Il telefono dell'esploratore: la torcia illumina solo la sua casella, sotto le quattro frecce">
  <img src="img/labirinto-telefono-navigatore.png" width="230" alt="Il telefono del navigatore: la mappa intera con muri, decori, bombe e uscita">
</p>

## In breve

- Squadre da due, sempre in numero pari. Come si formano le squadre è spiegato in [Giochi a squadre](Giochi-a-squadre.md).
- L'**esploratore** vede solo la casella su cui sta e muove l'omino con le frecce.
- Il **navigatore** ha la mappa intera, con le bombe e l'uscita, ma non vede l'omino. Ogni 8 passi la mappa si capovolge.
- Vince la squadra che esce prima, con meno bombe prese.

## Come si gioca

1. **Prima di ogni turno** il master sceglie la grandezza del labirinto e quanto tempo c'è, da 3 a 8 minuti.

   | Labirinto | Caselle | Bombe |
   | --- | --- | --- |
   | Piccolo | 7×7 | 3 |
   | Medio | 9×9 | 5 |
   | Grande | 11×11 | 8 |

   <p align="center">
     <img src="img/labirinto-telefono-sala-admin.png" width="230" alt="La sala d'attesa sul telefono del master, con grandezza del labirinto e tempo">
   </p>

2. Si formano le squadre, ognuna dà un nome e sceglie chi fa l'esploratore e chi il navigatore. Il master tocca **Via!** e tutte le squadre partono insieme, ognuna nel suo labirinto.

   <p align="center">
     <img src="img/labirinto-telefono-ruoli.png" width="230" alt="Il telefono durante la scelta dei ruoli: il compagno ha già preso l'esploratore">
     <img src="img/labirinto-tv-ruoli.png" width="560" alt="La TV con le due squadre, i nomi e i ruoli scelti">
   </p>

3. L'esploratore racconta cosa vede: il colore o il simbolo della casella, dove sono i muri. Il navigatore cerca sulla mappa le caselle che corrispondono, capisce dov'è l'omino e lo guida a voce fino all'uscita, lontano dalle bombe.
4. **Ogni 8 passi la mappa del navigatore si capovolge**, una volta in orizzontale (destra e sinistra scambiate) e una in verticale (sopra e sotto). Non torna mai dritta. Il telefono lo scrive in grande, e otto quadratini in fondo dicono quanti passi mancano alla prossima volta. Il navigatore deve tradurre: *"sulla mia mappa vai a destra"* può voler dire *"vai a sinistra"*.

   <p align="center">
     <img src="img/labirinto-telefono-navigatore-2.png" width="230" alt="La mappa del navigatore capovolta in orizzontale, con l'avviso in alto">
   </p>

5. Chi finisce su una bomba salta in aria e **torna alla partenza**. La bomba scoppiata sparisce dalla mappa: il navigatore sa almeno dove ricominciare.
6. L'omino esce dalla porta sul bordo del labirinto, toccando la freccia verso la porta mentre ci è sopra. Le altre squadre continuano fino allo scadere del tempo.

   <p align="center">
     <img src="img/labirinto-telefono-usciti.png" width="230" alt="Il telefono dell'esploratore sulla casella dell'uscita: la porta e la freccia verde">
     <img src="img/labirinto-tv-usciti.png" width="560" alt="La TV quando una squadra esce: Usciti per primi!">
   </p>

7. A fine turno la TV svela il labirinto di ogni squadra, con la strada fatta, le bombe prese e i punti. Il master sceglie se fare un **Nuovo turno**, con i ruoli scambiati, oppure **Fine partita**.

   <p align="center">
     <img src="img/labirinto-tv-fine-turno.png" width="560" alt="La TV a fine turno: il labirinto di ogni squadra con la strada fatta e i punti">
     <img src="img/labirinto-telefono-fine-turno-admin.png" width="230" alt="Il telefono del master a fine turno: com'è andata e i tasti per continuare">
   </p>

## Come funziona: chi vede cosa

| | Cosa vede | Cosa fa |
| --- | --- | --- |
| **Esploratore** | Sul telefono: la torcia, cioè solo la sua casella, con muri, colore o simbolo, e l'uscita quando ci è sopra. Delle caselle accanto non vede niente, nemmeno le bombe. Il nord è sempre in alto. | Muove l'omino con le quattro frecce e descrive quello che vede. Contro un muro l'omino trema e non si sposta, senza penalità. |
| **Navigatore** | Sul telefono: la mappa intera con muri, decori, bombe e uscita, dritta o capovolta. Non l'omino. | Capisce dov'è l'omino da quello che sente e lo guida. |
| **TV** | Il tempo e, per ogni squadra, i passi fatti e le bombe prese. Mai la torcia né la mappa. | |

La torcia sta sul telefono e non sulla TV: guardando la TV il navigatore vedrebbe dov'è l'omino. Per lo stesso motivo il compagno non deve vedere il tuo schermo.

<p align="center">
  <img src="img/labirinto-tv-gioco.png" width="560" alt="La TV durante il turno: il tempo e, per ogni squadra, i passi fatti">
</p>

**Il labirinto**

- È **diverso per ogni squadra**, così nessuno copia guardando gli altri. Tutti hanno la stessa grandezza, lo stesso numero di bombe e decori, e una strada per l'uscita lunga più o meno uguale.
- **Decori**: più o meno una casella su sei ha un colore (rosso, verde, blu…) o un simbolo (stella, luna, chiave, fiore, ancora…). Ogni decoro compare una volta sola. Sulla mappa i simboli restano sempre dritti, anche quando la mappa è capovolta: per sapere com'è girata bisogna leggere la scritta.
- **Partenza**: sempre su una casella decorata, così l'esploratore ha subito qualcosa da descrivere.
- **Bombe**: mai sulla strada obbligata per l'uscita. C'è sempre una strada senza bombe.
- **I passi** che contano per il capovolgimento sono solo quelli fatti davvero: i colpi contro i muri no, e stando fermi a ragionare la mappa non cambia.

## Punti

- Chi esce prende **10 punti, più 1 ogni 10 secondi rimasti, meno 1 per ogni bomba presa** (almeno 1).
- La prima squadra a uscire prende **3 punti in più**.
- Chi non esce prende 0.
- I punti vanno a tutti e due i giocatori della squadra. In due si gioca senza punti.

Le regole comuni a tutti i giochi a squadre (squadre, ruoli che si scambiano, chi si disconnette, chi arriva tardi) sono in [Giochi a squadre](Giochi-a-squadre.md).
