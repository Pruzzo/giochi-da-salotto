# App Android

Questo file è per chi compila l'app. Per installarla e usarla c'è la guida [App Android](../docs/App-Android.md).

L'APK fa da server: dentro c'è Node.js ([nodejs-mobile](https://github.com/nodejs-mobile/nodejs-mobile) v18) che fa girare `server/index.js` così com'è. TV e telefoni si collegano al dispositivo Android come farebbero col PC.

## Come si usa

1. Installa l'APK sul telefono (o sul box Android TV) che farà da server. Serve Android 7 o superiore.
2. Apri **Giochi da salotto**: il server si accende da solo e sulla barra nera in alto compare l'indirizzo `game.local:3000`.
3. Sotto c'è la console: scegli il gioco da lì, poi **Entra a giocare** per giocare dallo stesso telefono. Dal menu **⋮**, **Condividi l'indirizzo** lo manda su WhatsApp o altrove.
4. La TV apre `http://game.local:3000/tv`, i telefoni inquadrano il QR code sulla TV.
5. Il server resta acceso anche a schermo spento o con l'app chiusa, finché c'è la notifica. **Spegni il server** (menu **⋮**) o **Spegni** nella notifica lo chiude e libera la batteria.

Senza router: accendi l'hotspot del telefono server, collega lì TV e telefoni e poi tocca **Accendi**. Se cambi rete con il server acceso, spegnilo e riaccendilo perché il QR code si aggiorni.

Se il server non parte, apri **⋮ → Registro**: c'è ogni passaggio dell'avvio (rete scelta, librerie, scompattamento) e tutto quello che scrive Node. **Copia** lo mette negli appunti.

Su un televisore Android l'app mostra direttamente lo schermo della TV invece della console; la console si apre da un telefono su `/console`.

## Quale APK installare

Gli APK pronti sono nelle [release](https://github.com/Pruzzo/giochi-da-salotto/releases/latest). Compilando, finiscono in `app/build/outputs/apk/release/`:

| File | Per |
| --- | --- |
| `app-arm64-v8a-release.apk` | quasi tutti i telefoni dal 2017 in poi |
| `app-armeabi-v7a-release.apk` | telefoni vecchi e molti box TV economici |
| `app-universal-release.apk` | se non sai quale: va su entrambi, ma pesa il triplo |

## Compilare

Servono JDK 17, l'SDK Android con NDK 27.2.12479018 e CMake 3.22.1, Node.js e npm (per le dipendenze del server) e `python3`.

```bash
cd android
echo "sdk.dir=$HOME/Android/Sdk" > local.properties
./gradlew assembleRelease
```

Alla prima compilazione `scripts/prepare.sh` scarica la libreria Node.js per Android (circa 57 MB) in `libnode/`. A ogni compilazione impacchetta `server/`, `games/`, `public/` e le dipendenze di produzione in `nodejs-project.zip`, che l'app scompatta sul dispositivo al primo avvio dopo ogni installazione.

Per l'emulatore x86_64: `./gradlew assembleDebug -Pemulator`.

### Firma

Gli APK release si firmano con la chiave indicata in `keystore.properties`:

```properties
storeFile=keystore/release.jks
storePassword=...
keyAlias=giochi
keyPassword=...
```

Chiave e file delle password non vanno nel repo. **Tienine una copia a parte**: senza la stessa chiave Android non installa gli aggiornamenti sopra l'app già installata e bisogna disinstallarla prima. Se `keystore.properties` manca, l'APK release viene firmato con la chiave di debug.

## Pubblicare una versione

L'app si aggiorna da sola dall'ultima release del repo, quindi ogni release deve avere:

- il tag `v` seguito da `versionName`, per esempio `v1.17.0`: l'app confronta quel numero con il suo;
- un `versionCode` più alto della release precedente, altrimenti Android rifiuta l'aggiornamento;
- gli APK chiamati `giochi-da-salotto-<versione>-<architettura>.apk`, più `-universal.apk`;
- `SHA256SUMS.txt` con gli hash di tutti gli APK. Senza, l'app non propone l'aggiornamento;
- la firma con la stessa chiave di sempre.

Una release segnata come *pre-release* o *bozza* non arriva alle app: GitHub non la considera l'ultima.

Le versioni di prova si chiamano `1.23.0-alfa.1`, `1.23.0-alfa.2` e così via, si pubblicano come *pre-release* e si installano a mano. Chi ne ha una riceve poi la 1.23.0 definitiva dall'app, purché abbia un `versionCode` più alto.

## Com'è fatta

- `MainActivity`: accende e spegne il server, mostra l'indirizzo e la console in una WebView.
- `NodeService`: servizio in primo piano, in un processo a parte (`:node`), che scompatta il server e avvia Node. Node si può avviare una volta sola per processo, quindi spegnere vuol dire chiudere quel processo. Tiene acceso il Wi-Fi a bassa latenza anche a schermo spento.
- `Net`: sceglie la rete locale (Wi-Fi, cavo o hotspot) e ne passa l'indirizzo al server come `PUBLIC_URL`, perché su Android Node non sempre riesce a leggere le interfacce di rete. Il server lo usa solo nel QR code e per annunciare `game.local`: ovunque si legga, l'indirizzo è il nome.
- `cpp/nodebridge.cpp`: chiama `node::Start` e manda l'output di Node su logcat (`adb logcat -s NodeServer`) e nel Registro dell'app (`ServerLog`, file `server.log`).
- `Updater`: cerca gli aggiornamenti nell'ultima release su GitHub, sceglie l'APK per l'architettura del dispositivo, lo scarica direttamente in una sessione di `PackageInstaller` controllandone l'hash, e chiede ad Android di installarlo. `MainActivity` lo chiama all'avvio, mette il pallino rosso sul menu e riceve l'esito dell'installazione (`onNewIntent`).
- `scripts/boot.mjs`: primo file che Node esegue; scrive versione e ICU nel registro e carica `server/index.js`.
