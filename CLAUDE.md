# Giochi da salotto

## Documentazione (wiki in `docs/`)

- **Elenco dei giochi:** in `docs/Home.md` (e ovunque si elenchino i giochi) è un **elenco puntato**, non una tabella. Ogni voce: nome del gioco come link alla sua pagina, poi una riga che dice in breve com'è.
- **Una pagina per gioco:** ogni gioco ha la sua pagina della wiki in `docs/` (es. `docs/Nomi-cose-e-citta.md`, sul modello di `docs/Babbo-Natale-si-e-perso.md`). La pagina spiega:
  - **come si gioca**: lo scopo, i turni passo per passo, i punti, come si vince, cosa fa il master;
  - **come funziona**: cosa mostra la TV e cosa il telefono in ogni momento, chi vede cosa, i tempi;
  - con gli **screenshot presi dall'app** (TV e telefono) per ogni passaggio, in `docs/img/<gioco>-tv-*.png` e `docs/img/<gioco>-telefono-*.png`, fatti con `docs/tools/screenshots.mjs` (vedi `docs/Sviluppo.md`), in stile Kraft.
- `docs/_Sidebar.md` punta alle pagine dei giochi, non ad ancore dentro `Come-si-gioca.md` o `Giochi-a-squadre.md`; quelle pagine restano per le regole comuni e rimandano alle pagine dei giochi.
- Un gioco nuovo non è finito finché non ha la sua pagina con gli screenshot e la sua voce nell'elenco.
- I testi seguono `docs/Guida-di-stile.md`: in italiano, tono da gioco in scatola, mai scolastico.
