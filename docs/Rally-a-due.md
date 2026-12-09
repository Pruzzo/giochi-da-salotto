# Rally a due

È in **versione alpha**: si gioca dall'inizio alla fine, ma va ancora provato a fondo sui telefoni veri.

A squadre di due. Una squadra, un'auto, colline inventate piene di bivi, e la nebbia. Il pilota vede il bivio solo quando ci arriva e non sa da che parte andare. Lo sa il navigatore, che non ha la mappa ma le indicazioni, e glielo dice in tempo.

<p align="center">
  <img src="img/rally-telefono-pilota.png" width="230" alt="Il telefono del pilota: la strada tra le colline nella nebbia, sotto il portale di partenza">
  <img src="img/rally-telefono-navigatore.png" width="230" alt="Il telefono del navigatore: il prossimo bivio disegnato dall'alto, da che parte andare, quanti metri mancano e i bivi dopo">
</p>

## In breve

- Squadre da due, sempre in numero pari. Come si formano le squadre è spiegato in [Giochi a squadre](Giochi-a-squadre.md).
- Il **pilota** guida nella nebbia, come in [Cronoscalata](Cronoscalata.md).
- Il **navigatore** ha le note dei bivi, come nei road book dei rally, e dice dove girare.
- Chi sbaglia strada deve tornare indietro fino al bivio. Vince la squadra che arriva prima.

## Come si gioca

1. **Prima di ogni turno** il master sceglie il percorso, la nebbia e il tempo:
   - **percorso**: **Val dei Castagni** (3,1 km, 16 bivi), **Colle Brinato** (3,6 km, 18), **Poggio Nebbioso** (3,7 km, 20) o **Bosco delle Civette** (4 km, 22);
   - **nebbia**: **leggera**, si vede fino a 90 m, o **fitta**, 45 m;
   - **tempo**: 8, 10, 12 o 15 minuti.

   Nelle istruzioni del turno ognuno sceglie, per quando guiderà, il modo di guidare, l'auto e la visuale, come in Cronoscalata. Intanto il percorso si prepara sul telefono di chi guida in quel turno; quando c'è scritto *Percorso pronto*, è pronto.

   <p align="center">
     <img src="img/rally-telefono-ruoli-admin.png" width="230" alt="Il telefono del master con il nome della squadra, i ruoli e il tasto Via!">
     <img src="img/rally-tv-ruoli.png" width="560" alt="La TV con le squadre, i ruoli e le impostazioni del turno">
   </p>

2. Il master tocca **Via!** e tutte le squadre partono insieme dopo il 3, 2, 1, ognuna con la sua auto sullo stesso percorso. Le auto non si vedono tra loro.
3. Il navigatore legge il prossimo bivio: da che parte andare, quanti metri mancano, e sotto i tre bivi dopo. Lo dice al pilota un po' prima. Quando il bivio è vicino la scheda diventa nera.

   <p align="center">
     <img src="img/rally-telefono-navigatore-2.png" width="230" alt="Il navigatore quando il bivio è vicino: la scheda diventa nera">
   </p>

4. Se il pilota imbocca una strada sbagliata, il suo schermo lampeggia di rosso e la scheda del navigatore diventa rossa e dice a quale bivio tornare. Il pilota fa inversione (tenendo il freno da fermo va in retromarcia) e torna al bivio. **↺** rimette l'auto in strada girata verso il bivio, ma la strada per tornare va fatta comunque.

   <p align="center">
     <img src="img/rally-telefono-navigatore-sbagliato.png" width="230" alt="Il navigatore quando il pilota ha sbagliato strada: la scheda rossa dice a che bivio tornare">
     <img src="img/rally-tv-gara-2.png" width="560" alt="La TV quando una squadra ha sbagliato strada: la sua scheda diventa rossa">
   </p>

5. Chi arriva vede il suo tempo. Il turno finisce quando tutte le squadre sono arrivate o quando scade il tempo, o quando il master lo ferma.

   <p align="center">
     <img src="img/rally-telefono-arrivo.png" width="230" alt="Il telefono del pilota all'arrivo: Arrivati! con il tempo">
   </p>

6. A fine turno la TV mostra com'è andata a ogni squadra. Chi non è arrivato vede fino a dove era arrivato. Poi il master sceglie **Nuovo turno**, con i ruoli scambiati, oppure **Fine partita**.

   <p align="center">
     <img src="img/rally-tv-fine-turno.png" width="560" alt="La TV a fine turno: tempi, strade sbagliate e punti di ogni squadra">
     <img src="img/rally-telefono-fine-turno-admin.png" width="230" alt="Il telefono del master a fine turno">
   </p>

## Come funziona: chi vede cosa

| | Cosa vede | Cosa fa |
| --- | --- | --- |
| **Pilota** | Sul telefono: la strada in 3D nella nebbia, i comandi, il tempo, i km fatti e i km/h. Se imbocca una strada sbagliata lo schermo lampeggia di rosso. | Guida con l'auto, i comandi e la visuale che ha scelto. Se sbaglia, torna indietro fino al bivio. |
| **Navigatore** | Sul telefono, senza mappa: il prossimo bivio disegnato dall'alto come nei road book dei rally (si arriva dal basso, la freccia è la strada giusta), da che parte andare, quanti metri mancano, e i tre bivi dopo. | Dice al pilota dove girare, un po' prima del bivio. |
| **TV** | Per ogni squadra: a che bivio è, quanta strada ha fatto, il tempo, la velocità e quante strade sbagliate ha preso. Mai la mappa: si vedrebbe dove girare. | |

<p align="center">
  <img src="img/rally-tv-gara.png" width="560" alt="La TV durante il turno: per ogni squadra il bivio, la strada fatta, la velocità e le strade sbagliate">
</p>

**I percorsi**

- Sono inventati: colline, boschi, qualche paesino attorno ai bivi e case sparse.
- Ogni bivio ha due o tre uscite (a sinistra, dritto, a destra). Una è la strada giusta; le altre sono rami ciechi lunghi da 70 a 160 m che finiscono davanti a una cascina. La strada giusta e i rami sono identici: stessa larghezza, stesse righe, niente cartelli.
- Si è su una strada sbagliata dopo 14 m dentro un ramo. Ogni volta è un errore; si torna a posto rientrando sulla strada giusta.
- I percorsi li genera `tools/percorsi-nebbia/genera.mjs` (sempre uguali, dipendono da un seme) in `games/rally/public/percorsi/`, nel formato dei tracciati di Cronoscalata più i rami e le indicazioni dei bivi.

## Punti

- Contano solo se c'è più di una squadra.
- Chi arriva prende punti secondo l'ordine d'arrivo: **10, 8, 6, 5, 4, 3**, poi 2. Chi non arriva prende 0.
- Le strade sbagliate non tolgono punti: costano il tempo per tornare indietro.
- I punti vanno a tutti e due i giocatori della squadra.

Le regole comuni a tutti i giochi a squadre (squadre, ruoli che si scambiano, chi si disconnette, chi arriva tardi) sono in [Giochi a squadre](Giochi-a-squadre.md).

## Da provare giocando

- Se 90 m di nebbia leggera lasciano vedere troppo presto il bivio, o 14 m dentro un ramo sono troppo pochi o troppi prima del rosso.
- Su un telefono vero: quanto ci mette a preparare il percorso e se regge i boschi.
