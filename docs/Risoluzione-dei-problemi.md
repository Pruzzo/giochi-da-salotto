# Risoluzione dei problemi

## I telefoni non riescono ad aprire la pagina

Il browser del telefono gira a vuoto o dice che il sito non è raggiungibile.

1. **Stessa rete?** Telefono e server devono essere sullo stesso Wi-Fi (o sull'hotspot del telefono server). Controlla che il telefono non sia passato ai dati mobili: in quel caso spegni i dati e riprova.
2. **Rete ospiti?** Le reti *ospiti* dei router, molte reti di alberghi e alcuni ripetitori isolano i dispositivi tra loro: si naviga su internet, ma non ci si vede in casa. Usa la rete principale, oppure l'hotspot del telefono server con l'[app Android](App-Android.md#senza-wi-fi-lhotspot).
3. **Indirizzo giusto?** Deve essere `http://game.local:3000`, con `http://` (non `https://`) e la porta. Alcuni browser aggiungono `https://` da soli: scrivilo per intero. Se il nome non si apre, vedi [più sotto](#il-nome-gamelocal-non-si-apre).
4. **Firewall del PC?** Vedi sotto.

Una prova veloce: apri il gioco dallo stesso dispositivo che fa da server (nell'app con **Entra a giocare**, sul PC con `http://localhost:3000`). Se lì funziona e dagli altri no, il problema è la rete o il firewall, non il gioco.

## Il firewall del PC blocca i telefoni

Sul PC la pagina si apre, dai telefoni no.

- **Windows**: apri *Windows Defender Firewall → Consenti app o funzionalità attraverso Windows Defender Firewall*, tocca **Modifica impostazioni** e spunta **Privata** accanto a **Node.js JavaScript Runtime** (o *node.exe*). Controlla anche che la rete di casa sia impostata come **privata** e non pubblica, in *Impostazioni → Rete e Internet → Wi-Fi → (la tua rete)*.
- **macOS**: *Impostazioni di Sistema → Rete → Firewall → Opzioni*, e consenti le connessioni in entrata a `node`.
- **Linux** con `ufw`: `sudo ufw allow 3000/tcp`.

## Il nome game.local non si apre

Alcuni telefoni Android e alcune smart TV non riconoscono i nomi che finiscono con `.local`: il browser dice che il sito non esiste.

- **Telefoni**: inquadrate il QR code sulla TV, che funziona anche su questi dispositivi.
- **TV**: se il suo browser non trova il nome, scrivi l'indirizzo col numero. Con l'app Android lo trovi nel menu **⋮** → **Mostra i QR code**, sotto *Col numero* (per esempio `192.168.1.42:3000/tv`). Con il server sul PC, il numero del PC si trova come spiegato [qui sotto](#il-qr-code-porta-a-un-indirizzo-sbagliato), e sulla TV si scrive seguito da `:3000/tv`. Se nemmeno così si apre, collega alla TV un PC in HDMI o usa un box Android TV con l'[app](App-Android.md#su-android-tv). In alternativa inquadra il QR code con un dispositivo collegato alla TV e scegli il ruolo **TV**.
- **Link mandato con Condividi l'indirizzo**: contiene `game.local`, quindi su questi telefoni non si apre. Usate il QR code.

## Il QR code porta a un indirizzo sbagliato

Succede su PC con più reti (VPN, macchine virtuali, cavo e Wi-Fi insieme): il QR code usa la rete sbagliata.

1. Trova l'indirizzo del PC nella rete di casa:
   - Windows: `ipconfig` nel terminale, alla voce *Indirizzo IPv4* della scheda Wi-Fi o Ethernet;
   - macOS: *Impostazioni di Sistema → Wi-Fi → Dettagli*, oppure `ipconfig getifaddr en0`;
   - Linux: `hostname -I`.
2. Riavvia il server dicendogli l'indirizzo giusto, per esempio:

   ```bash
   PUBLIC_URL=http://INDIRIZZO-DEL-PC:3000 npm start
   ```

   Su Windows (PowerShell): `$env:PUBLIC_URL="http://INDIRIZZO-DEL-PC:3000"; npm start`.

Nell'app Android il QR code si prepara da solo sulla rete giusta tra Wi-Fi, cavo e hotspot. Se è sbagliato dopo un cambio di rete, apri il menu **⋮**, tocca **Spegni il server** e poi **Accendi**.

## La TV non mostra bene il gioco

- **Pagina vuota su un televisore vecchio**: accendi il server in **compatibilità TV**, [dal PC](Installazione-sul-PC.md#se-la-tv-è-vecchia) o [dall'app](App-Android.md#se-la-tv-è-vecchia). Se non basta, apri `/tv-prova` sulla TV e fai una foto allo schermo: dice cosa manca a quel browser.
- I browser delle smart TV più vecchie a volte non reggono le animazioni o i caratteri. Alternative che funzionano sempre: un PC o portatile collegato alla TV in HDMI, un box Android TV con l'[app](App-Android.md#su-android-tv) o con Chrome.
- La TV può entrare anche come "telefono": apri l'indirizzo principale e scegli il ruolo **TV**.
- Per lo schermo intero usa l'icona in basso a sinistra sulla TV.

## Un giocatore è uscito per sbaglio o ha cambiato telefono

Deve rientrare dal QR code con **lo stesso nome**: ritrova punti e risposte. Se compare "C'è già un giocatore che si chiama…", il vecchio telefono è ancora collegato: chiudi lì la pagina, oppure scegli un altro nome.

## Non c'è il master

Se il master esce o si scollega, un altro giocatore tocca **Diventa master** dalla sala d'attesa e prende il suo posto.

## Sul telefono il server si spegne da solo

L'app tiene acceso il server con una notifica fissa, ma alcuni telefoni chiudono lo stesso le app in sottofondo per risparmiare batteria. Sul telefono server:

1. *Impostazioni → App → Giochi da salotto → Batteria*: scegli **Senza restrizioni** (o **Non ottimizzare**).
2. Su Xiaomi: anche *Avvio automatico* attivo e, nelle app recenti, tieni premuto l'app e tocca il lucchetto.
3. Su Huawei: *Avvio app* → gestione manuale, con tutte le opzioni attive.
4. Su Samsung: togli l'app dalle *App in sospensione* in *Assistenza dispositivo → Batteria*.

Il sito [dontkillmyapp.com](https://dontkillmyapp.com/) ha le istruzioni per quasi ogni marca.

## Sul telefono il server non parte

Apri il **Registro** dell'app (menu **⋮**): spiega cosa è successo. Vedi [Se il server non parte](App-Android.md#se-il-server-non-parte-il-registro).

## Cronoscalata va a scatti

Il telefono abbassa la grafica da solo quando non ce la fa. Se non basta, in sala d'attesa accendi **Motore leggero**: è più semplice, l'auto resta chiusa sulla strada e non si scelgono auto e visuale. Tra le auto, la Fiesta ST è la più leggera da caricare. La scelta vale solo per quel telefono.

## La partita è sparita

La partita vive in memoria: si cancella se il server si riavvia, se dalla console si chiude o si cambia gioco, o se nell'app si tocca **Spegni il server**. I telefoni lo dicono ("La partita è ricominciata: rientra con il tuo nome").
