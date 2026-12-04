# Tracciati

Strumenti per ricostruire in 3D tratti di strade vere, per il gioco di guida ancora in sviluppo.
I dati vengono da OpenStreetMap (strade, palazzi, verde) e dal modello del terreno EU-DEM 25 m.
Servono Python 3 con `numpy` e `Pillow`.

## Aggiungere una strada

1. Crea una cartella con `tracciato.json`: nome, città e i punti GPS in ordine, partenza e arrivo
   più eventuali punti intermedi se il percorso è ambiguo.
2. `python3 scarica.py <cartella> 600` scarica OpenStreetMap attorno ai punti (`osm.xml`).
3. `python3 quote.py <cartella>` scarica le quote del terreno (`dem.json`). Ci mette qualche minuto.
4. `python3 mappa.py <cartella> mappa.png` disegna il percorso calcolato, con i sensi unici, per controllarlo.
5. `python3 copertura.py <cartella>` dice quanto Mapillary copre la strada e le facciate.
   Vuole la chiave in `~/.config/mapillary/token`.
6. `python3 genera.py <cartella>` crea `scena.js`.
7. Apri `scena.html?t=<cartella>` nel browser: un'auto percorre il tracciato.

Il percorso rispetta i sensi unici e sceglie da solo la carreggiata giusta (`percorso.py`).
`osm.xml` e `report.json` non sono nel repository: si rigenerano con i passi 2 e 5.

L'anteprima carica Three.js da internet: nel gioco andrà incluso nell'app, che funziona offline.
