# Tracciati

Strumenti per ricostruire in 3D tratti di strade vere, per il gioco *Cronoscalata*.
I dati vengono da OpenStreetMap (strade, palazzi, verde) e dal modello del terreno TINITALY 10 m di INGV
(fuori dall'Italia, o con `--eudem`, EU-DEM 25 m: sulle strade a mezza costa sbaglia di parecchi metri).
Servono Python 3 con `numpy` e `Pillow`.

## Aggiungere una strada

1. Crea una cartella con `tracciato.json`: nome, città e i punti GPS in ordine, partenza e arrivo
   più eventuali punti intermedi se il percorso è ambiguo.
2. `python3 scarica.py <cartella> 600` scarica OpenStreetMap attorno ai punti (`osm.xml`).
3. `python3 quote.py <cartella>` scrive le quote del terreno (`dem.json`). La prima volta scarica la tessera
   TINITALY che serve (~65 MB) in `~/.cache/tinitaly`.
4. `python3 mappa.py <cartella> mappa.png` disegna il percorso calcolato, con i sensi unici, per controllarlo.
5. `python3 copertura.py <cartella>` dice quanto Mapillary copre la strada e le facciate.
   Vuole la chiave in `~/.config/mapillary/token`.
6. Facoltativo, LiDAR: se in `~/.cache/lidar-mase` ci sono i riquadri del rilievo laser a 1 m del Ministero
   dell'Ambiente (DSM FIRST e DTM, GeoTIFF, CC BY 4.0), `genera.py` li usa per l'altezza vera dei palazzi e
   per mettere un albero su ogni chioma vera, con la sua altezza (`lidar.py`). Si scaricano a mano da
   https://sim.mase.gov.it, "Download Banca Dati PST" (il sito blocca i browser automatici); in Liguria
   coprono i corsi d'acqua e la costa: Via Carli e Peralto–Righi tutte, Gramsci per tre quarti, Begato
   solo un pezzetto.
7. `python3 genera.py <cartella>` scrive il tracciato del gioco in
   `games/cronoscalata/public/tracciati/<cartella>.json` e lo aggiunge a `indice.json`: da lì compare
   nella sala d'attesa di Cronoscalata.
8. Per vederlo senza giocare: `python3 -m http.server` dalla radice del repository, poi
   `http://localhost:8000/tools/tracciati/scena.html?t=<cartella>`. Un'auto percorre il tracciato.

Il percorso rispetta i sensi unici e sceglie da solo la carreggiata giusta (`percorso.py`).
Dove il terreno di fianco a una strada è più alto o più basso di oltre un metro e mezzo, `genera.py` mette un muro
(`walls` nel file strada): la carreggiata resta in piano e il pendio riparte dietro il muro, come a Genova.
Niente muri nei tornanti, all'interno delle curve strette, agli incroci, davanti ai palazzi e vicino al percorso
se il muro è di un'altra strada: l'auto ci resterebbe incastrata.
`osm.xml` e `report.json` non sono nel repository: si rigenerano con i passi 2 e 5.
