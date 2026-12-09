# Risultati del prototipo Babylon.js

Prototipo: `client-babylon/`. Nato su Via Carli (2,8 km, 148 m di salita), poi esteso alle altre due strade. Dicembre 2026.

**Le prove su telefoni veri non sono ancora state fatte.** Vanno fatte dentro l'app e in modalità aereo. Il requisito del telefono economico (30 fps e caricamento sotto i 5 s) è stato tolto: il prototipo usa la qualità piena su ogni telefono e scende da solo solo se gli fps crollano. Le misure qui sotto vengono da Chrome automatico su un computer, con la grafica in software (SwiftShader), quindi:

- i fotogrammi al secondo non significano niente, perché la GPU è emulata e ottiene circa 4 fps con qualsiasi client;
- i tempi di caricamento valgono solo come confronto tra i due client;
- la sensazione di guida l'ha provata solo il pilota automatico.

## Cosa è stato verificato

| Cosa | Esito |
| --- | --- |
| M0: Havok si carica dal server Node locale | sì, `HavokPhysics.wasm` (2 MB) in circa 0,1 s da localhost; servito come `application/wasm` |
| M1: strada intera con le pendenze, sotto le 100 draw call | sì: 79 draw call per la scena, 84 in gara con auto e portali; circa 310 mila triangoli in vista |
| M2: l'auto sale e scende, passa i tornanti senza ribaltarsi | sì, col pilota automatico: giro completo in 3:51 (simulato), inclinazione minima del telaio 14° |
| M2: sbatte sui muri senza incastrarsi | sì: contro un palazzo a 20 km/h si ferma, segnala l'urto, esce in retromarcia e riparte |
| M3: guida libera, gara coi portali, tempi intermedi, ripristino, medaglie | sì, gara completa fino alla schermata d'arrivo |
| M4: comandi touch sopra la scena, tastiera | sì nel browser con tocco emulato; **l'inclinazione non è provata** (serve un telefono, e su iPhone una pagina https) |
| M5: dentro il gioco, stesso protocollo | sì: partita intera con console, TV, un telefono Babylon e uno Three.js; il server non cambia, `progress` porta in più `cp` |
| M6: diagnostica e qualità automatica | sì nel browser; la discesa di qualità è scritta ma **non provata su un telefono lento** |

## Tempi di caricamento (Chrome automatico, CPU rallentata per imitare un telefono)

"Pronto" vuol dire: dall'apertura della pagina alla prima immagine disegnata, compilazione degli shader compresa.

| CPU | Babylon: pronto | Babylon: costruzione del mondo | Three.js: pronto | Three.js: costruzione del mondo |
| --- | --- | --- | --- | --- |
| piena | 5,8 s | 1,5 s | 6,3 s | 0,4 s |
| ×4 più lenta | 8,3 s | 5,1 s | 9,1 s | 1,6 s |
| ×6 più lenta | 10,4 s | 7,4 s | 9,9 s | 2,4 s |

Le misure sono prese prima dell'ultima ottimizzazione agli incroci, che toglie circa 0,1 s a CPU piena.

- Il requisito del telefono economico non vale più. Per riferimento: con la CPU sei volte più lenta servono circa 10 s.
- Su questa macchina gran parte del tempo è la compilazione degli shader nella GPU software, quindi su un telefono vero la proporzione sarà diversa.
- Nel gioco vero la strada si prepara mentre si aspetta nella sala d'attesa, come col client Three.js, quindi al via è già pronta.
- La costruzione del mondo con Babylon è circa 3,5 volte più lenta che con Three.js. Pesano terreno, palazzi e strade, 300 ms l'uno a CPU piena.
- I collisori si costruiscono a pezzi durante la guida, e all'avvio costano solo 0,16 s.

Dimensioni da scaricare: 1,8 MB di JavaScript (Babylon e prototipo) più 2 MB di Havok. Three.js pesa 0,65 MB.

## Da compilare sui telefoni veri

Per ogni telefono, dentro l'app, in modalità aereo, su un giro completo di Via Carli (gara a tempo). La pagina con `?info=1` mostra fps, minimo, memoria e tempo di caricamento.

| Telefono | Client | Caricamento | fps medi | fps minimi | Livello qualità raggiunto | Crash | Impressioni di guida |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | Babylon | | | | | | |
| | Three.js | | | | | | |

Per Three.js gli fps si leggono a occhio, oppure si aggiunge un contatore: oggi il client Three.js non ne ha uno.

## Le auto

L'auto predefinita è un'utilitaria presa da un modello libero (tevy.dev, CC0) e resa da strada. Pesa 1,5 MB e si carica in circa 3 s da localhost. Con lei la scena fa circa 146 draw call e 440 mila triangoli. Ha fatto il giro col pilota automatico in circa 4 minuti simulati, senza ribaltarsi ed è entrata in una partita intera nel gioco vero.

Si può scegliere anche la "Car Concept" dei modelli d'esempio Khronos (CC BY 4.0), in tre colori: 11,8 MB, circa 5 s. Anche la Concept ha fatto il giro e una partita intera. Rimane anche l'auto disegnata dal gioco, la più leggera.

Nel browser automatico la grafica software è lentissima con i modelli veri: sui telefoni veri vanno controllati per primi.

## Le altre due strade

Gramsci – Castelletto e Salita a Begato funzionano col motore di prova da subito, senza toccare i file strada. Col pilota automatico Begato si fermava in quattro punti, e il client ora li corregge al caricamento:

- un ponte laterale che arriva all'incrocio più alto del percorso;
- una strada del percorso che prosegue oltre il bivio;
- una banchina accanto a una carreggiata larga 3 m;
- un tornante svergolato, dove la ruota motrice sollevata girava a vuoto.

Ora i giri col pilota automatico durano 3:57 (Via Carli), 2:28 (Gramsci) e 3:34 (Begato), senza soste. In tutte e tre si è giocata una partita intera nel gioco vero. Medaglie: Gramsci 2:30, 2:55 e 3:30; Begato 3:38, 4:15 e 5:05.

Begato ha tornanti con raggio di circa 4 m: si passano solo a passo d'uomo.

## Passo dei Giovi

Tolta dal gioco il 9 dicembre 2026: non ha altezze dei palazzi in OpenStreetMap, nessuna foto su Mapillary e niente LiDAR, quindi era quasi tutta inventata. Il tracciato si recupera dalla storia di git (`tools/tracciati/passo-dei-giovi`).

Strada nuova, fatta con gli strumenti di `tools/tracciati` e provata subito col motore di prova: da Ponterosso (Mignanego) al passo, 3,9 km e 210 m di salita sulla statale 35. Il pilota automatico la fa in 4:13 senza soste; partita intera riuscita con un telefono per motore. Medaglie: 4:18, 5:00 e 6:00.

È la strada più pesante: al via circa 530 mila triangoli contro i 335 mila di Via Carli, soprattutto per il terreno fine attorno ai tornanti. Gli alberi sono 21 mila nel file: il client ne disegna al massimo 6.000, prima quelli vicini alla strada. Su Mapillary non c'è nessuna foto della strada, quindi le facciate restano stimate.

## Via del Peralto – Righi

Strada nuova, scelta perché è la salita più fotografata su Mapillary: foto su 118 tratti da 20 m su 119 e su tutti i 14 palazzi affacciati, quasi tutte del 2018. Il generatore però non usa ancora le foto: le facciate restano stimate come altrove.

Da Porta delle Chiappe al Righi, 2,4 km e 170 m di salita. L'arrivo è poco prima del ricciolo finale davanti al piazzale, dove un'auto che va dritta finiva contro il bordo. Il pilota automatico la fa in 2:42 senza soste; partita intera riuscita con un telefono per motore. Medaglie: 2:47, 3:15 e 3:55. Al via circa 420 mila triangoli e 75 draw call.

## Cose da decidere guardando il prototipo

- **Guida.** Con la fisica vera le strade di Genova restano strette come quelle vere (5–6 m). L'auto però non è più chiusa in un corridoio invisibile: i limiti sono palazzi, guardrail, marciapiedi e cordoli bianchi e rossi, cioè cose che si vedono. Si può uscire di strada e il pulsante ↺ rimette in pista. Va provato con i pollici, non col pilota automatico.
- **Tempi.** Il pilota automatico fa il giro in 3:51. Le soglie delle medaglie (3:55 oro, 4:35 argento, 5:30 bronzo) sono solo una prima ipotesi.
- **Dati della strada.** Il client leviga le quote e sistema gli incroci al caricamento. Se si porta tutto su Babylon, conviene farlo una volta sola in `genera.py`, e caricare così più in fretta.
- **Peso.** 3,8 MB in più nell'app, più 1,5 MB per l'utilitaria e 12 MB per la Concept, e circa 1 s di costruzione in più a CPU piena.
