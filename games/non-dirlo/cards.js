// Le carte di "Non dirlo!": la parola da far indovinare e le cinque che non si possono dire.
// Le cinque giuste sono quelle che vengono in bocca per prime. Una carta per riga: parola: vietata, vietata, …
const RAW = `
Pizza: mozzarella, pomodoro, Napoli, forno, margherita
Gelato: cono, estate, freddo, gusto, coppetta
Caffè: tazzina, bar, svegliarsi, moka, espresso
Lasagne: ragù, besciamella, pasta, forno, domenica
Tiramisù: mascarpone, savoiardi, caffè, dolce, cacao
Panettone: Natale, canditi, uvetta, pandoro, Milano
Nutella: nocciole, cioccolato, spalmare, pane, barattolo
Popcorn: cinema, mais, scoppiare, film, burro
Uovo: gallina, tuorlo, guscio, frittata, Pasqua
Anguria: estate, semi, rossa, fetta, cocomero
Peperoncino: piccante, rosso, bruciare, Calabria, bocca
Sushi: Giappone, pesce, crudo, riso, bacchette
Cipolla: piangere, tagliare, soffritto, strati, puzza
Spaghetti: pasta, lunghi, forchetta, sugo, carbonara
Aglio: vampiro, puzza, spicchio, bruschetta, alito
Miele: ape, dolce, alveare, orso, tè
Giraffa: collo, lungo, Africa, macchie, alta
Pinguino: ghiaccio, freddo, Polo Sud, bianco e nero, volare
Zanzara: pungere, prurito, estate, sangue, ronzio
Gatto: miagolare, cane, topo, fusa, animale
Squalo: mare, denti, pinna, film, pericoloso
Canguro: Australia, saltare, marsupio, boxe, cucciolo
Pappagallo: ripetere, parlare, colorato, uccello, pirata
Lumaca: lenta, guscio, bava, insalata, casa
Pipistrello: notte, Batman, volare, testa in giù, vampiro
Elefante: proboscide, zanne, grande, orecchie, memoria
Polpo: tentacoli, otto, mare, patate, ventose
Tartaruga: lenta, guscio, lepre, Ninja, carapace
Riccio: spine, pungere, mare, palla, capelli
Mucca: latte, muggire, prato, macchie, formaggio
Lupo: Cappuccetto Rosso, bosco, luna, branco, ululare
Rana: saltare, stagno, verde, principe, gracidare
Spiaggia: mare, sabbia, ombrellone, sole, asciugamano
Aeroporto: aereo, volo, valigia, decollare, imbarco
Ospedale: malato, medico, infermiere, letto, pronto soccorso
Cinema: film, schermo, popcorn, biglietto, sala
Palestra: pesi, muscoli, allenarsi, sudare, attrezzi
Cimitero: morto, tomba, fiori, croce, fantasma
Discoteca: ballare, musica, notte, DJ, luci
Autogrill: autostrada, panino, fermarsi, viaggio, benzina
Castello: re, principessa, torre, medioevo, sabbia
Prigione: sbarre, ladro, evadere, polizia, cella
Deserto: sabbia, cammello, caldo, acqua, oasi
Ascensore: salire, piano, pulsante, scale, bloccato
Circo: pagliaccio, tendone, leone, acrobata, trapezio
Biblioteca: libri, silenzio, leggere, prestito, studiare
Venezia: gondola, canali, acqua, Carnevale, piccioni
Pisa: torre, pendente, Toscana, storta, foto
Colosseo: Roma, gladiatori, antico, leoni, arena
Vulcano: lava, eruzione, Etna, Vesuvio, montagna
Isola: mare, naufrago, Sicilia, deserta, circondata
Supermercato: spesa, carrello, cassa, comprare, scaffali
Pompiere: fuoco, incendio, camion, spegnere, sirena
Dentista: denti, carie, trapano, paura, bocca
Parrucchiere: capelli, forbici, tagliare, tinta, piega
Idraulico: tubo, acqua, rubinetto, Super Mario, perdita
Astronauta: spazio, luna, razzo, tuta, pianeta
Arbitro: fischietto, calcio, cartellino, partita, rigore
Bagnino: spiaggia, salvare, mare, nuotare, annegare
Mago: magia, bacchetta, cappello, coniglio, trucco
Cameriere: ristorante, ordinare, tavolo, piatti, mancia
Spia: segreto, James Bond, agente, nascosta, governo
Babysitter: bambini, genitori, guardare, sera, tata
Notaio: firma, casa, contratto, testamento, avvocato
Pirata: benda, nave, tesoro, uncino, mare
Postino: lettera, pacco, consegnare, cassetta, citofono
Frigorifero: freddo, cucina, cibo, conservare, congelatore
Lavatrice: panni, lavare, centrifuga, detersivo, bucato
Aspirapolvere: pulire, polvere, rumore, pavimento, tappeto
Telecomando: televisione, canale, pulsanti, divano, pile
Divano: sedersi, salotto, televisione, cuscini, letto
Specchio: riflesso, guardarsi, bagno, vetro, Biancaneve
Doccia: acqua, lavarsi, bagno, vasca, shampoo
Carta igienica: bagno, rotolo, strappo, sedere, morbida
Sveglia: mattina, suonare, dormire, orologio, presto
Candela: cera, fiamma, accendere, torta, buio
Moka: caffè, fuoco, Bialetti, acqua, mattina
Cuscino: dormire, letto, testa, piume, federa
Citofono: suonare, portone, casa, rispondere, campanello
Ombrello: pioggia, aprire, bagnarsi, Mary Poppins, manico
Occhiali: vedere, lenti, sole, naso, miope
Valigia: viaggio, vestiti, aereo, chiudere, ruote
Semaforo: rosso, verde, strada, fermarsi, auto
Patente: guidare, auto, esame, foto, punti
Scontrino: negozio, cassa, pagare, carta, prezzo
Cerotto: ferita, taglio, sangue, attaccare, ginocchio
Rossetto: labbra, trucco, bacio, rosso, donna
Cravatta: collo, nodo, camicia, uomo, elegante
Tacchi: scarpe, alti, donna, camminare, male
Calzini: piedi, scarpe, spaiati, lavatrice, paio
Pigiama: dormire, notte, letto, vestito, sera
Martello: chiodo, battere, Thor, attrezzo, dito
Zaino: scuola, spalle, libri, montagna, borsa
Telefono: chiamare, cellulare, schermo, rispondere, numero
Bicicletta: ruote, pedali, casco, sella, Giro d’Italia
Calcio: pallone, gol, squadra, campo, Serie A
Tennis: racchetta, pallina, rete, Sinner, terra rossa
Sci: neve, montagna, discesa, inverno, pista
Nascondino: contare, cercare, occhi chiusi, tana, bambini
Tombola: numeri, Natale, cartella, ambo, cinquina
Scacchi: re, regina, pedone, alfiere, matto
Monopoli: soldi, case, prigione, dado, Parco della Vittoria
Karaoke: cantare, microfono, canzone, parole, stonato
Selfie: foto, telefono, faccia, bastone, social
Chitarra: corde, suonare, musica, plettro, falò
Matrimonio: sposa, anello, chiesa, invitati, amore
Compleanno: torta, candeline, anni, regalo, auguri
Babbo Natale: renne, regali, barba, camino, dicembre
Befana: scopa, calza, carbone, gennaio, vecchia
Carnevale: maschera, coriandoli, Venezia, scherzo, costume
Ferragosto: agosto, estate, vacanza, grigliata, spiaggia
Sanremo: festival, canzone, cantante, fiori, Liguria
Fantasma: lenzuolo, bianco, paura, morto, castello
Vampiro: sangue, Dracula, denti, notte, aglio
Pinocchio: naso, bugia, legno, Geppetto, burattino
Cenerentola: scarpetta, principe, mezzanotte, zucca, sorellastre
Titanic: nave, iceberg, affondare, DiCaprio, film
Harry Potter: mago, occhiali, bacchetta, Hogwarts, cicatrice
Gioconda: quadro, Leonardo, sorriso, Louvre, Parigi
Arcobaleno: colori, pioggia, sole, cielo, sette
Temporale: pioggia, tuono, fulmine, nuvole, ombrello
Neve: inverno, bianca, freddo, pupazzo, fiocco
Terremoto: tremare, scossa, casa, crollare, Richter
Singhiozzo: spavento, bere, respiro, trattenere, hic
Solletico: ridere, piedi, ascelle, dita, toccare
Russare: dormire, notte, rumore, naso, letto
Starnuto: naso, salute, raffreddore, etciù, fazzoletto
Traffico: auto, fila, clacson, strada, ora di punta
Password: segreta, computer, dimenticare, entrare, lettere
Carbonara: uovo, guanciale, Roma, pasta, pecorino
Polenta: gialla, mais, Nord, mescolare, funghi
Risotto: zafferano, Milano, mescolare, brodo, funghi
Pesto: basilico, Genova, pinoli, verde, mortaio
Focaccia: Genova, olio, forno, pane, sale
Hamburger: panino, carne, McDonald’s, ketchup, patatine
Patatine fritte: olio, ketchup, sacchetto, croccanti, hamburger
Minestrone: verdure, zuppa, cucchiaio, brodo, inverno
Cornetto: colazione, bar, cappuccino, crema, brioche
Cannolo: Sicilia, ricotta, cialda, pistacchio, dolce
Mozzarella: bufala, pizza, latte, bianca, caprese
Parmigiano: grattugiare, formaggio, pasta, Reggio Emilia, stagionato
Banana: scimmia, gialla, buccia, scivolare, frutto
Limone: giallo, aspro, spremere, tè, acido
Fragola: rossa, panna, frutto, maggio, semini
Castagne: autunno, riccio, caldarroste, bosco, fuoco
Carota: coniglio, arancione, vista, pupazzo di neve, verdura
Zucca: Halloween, arancione, Cenerentola, tortelli, autunno
Funghi: bosco, velenosi, porcini, raccogliere, risotto
Polpette: sugo, carne, rotonde, nonna, friggere
Birra: schiuma, boccale, bionda, luppolo, Germania
Spumante: brindisi, tappo, bollicine, Capodanno, bottiglia
Spritz: aperitivo, arancione, Aperol, Veneto, bicchiere
Camomilla: dormire, tisana, calma, fiore, bustina
Ghiacciolo: freddo, estate, stecco, gelato, leccare
Zucchero filato: rosa, luna park, stecco, bambini, appiccicoso
Leone: re, criniera, savana, ruggire, foresta
Tigre: strisce, felino, arancione, feroce, giungla
Zebra: strisce, cavallo, bianco e nero, Africa, pedonali
Scimmia: banana, albero, uomo, arrampicarsi, gorilla
Balena: mare, enorme, Pinocchio, Moby Dick, spruzzo
Delfino: mare, intelligente, saltare, Flipper, acquario
Coccodrillo: borsa, denti, lacrime, fiume, Capitan Uncino
Serpente: veleno, strisciare, mordere, Eva, sibilo
Maiale: prosciutto, rosa, fango, grugnire, sporco
Gallina: uovo, pollaio, gallo, pulcino, brodo
Pecora: lana, gregge, contare, belare, pastore
Cavallo: sella, galoppo, nitrire, fantino, criniera
Asino: ragliare, orecchie, testardo, Shrek, presepe
Coniglio: carota, orecchie, cilindro, saltare, Pasqua
Topo: formaggio, gatto, trappola, Mickey, squittire
Volpe: furba, uva, rossa, coda, gallina
Orso: miele, letargo, bosco, Yoghi, peluche
Gufo: notte, occhi, civetta, uccello, Harry Potter
Ragno: tela, zampe, Spider-Man, otto, paura
Ape: miele, pungere, fiore, alveare, gialla e nera
Farfalla: ali, bruco, volare, colorata, stomaco
Formica: piccola, cicala, lavorare, fila, briciole
Granchio: chele, spiaggia, scogli, di lato, mare
Cammello: deserto, gobba, sete, dromedario, Egitto
Dinosauro: estinto, Jurassic Park, preistoria, fossile, meteorite
Unicorno: corno, cavallo, arcobaleno, magico, fantasia
Drago: fuoco, volare, cavaliere, principessa, squame
Montagna: scalare, alta, neve, cima, scarponi
Stazione: treno, binario, partenza, biglietto, ritardo
Scuola: maestra, banco, studiare, compiti, zaino
Farmacia: medicine, ricetta, croce verde, malato, aspirina
Benzinaio: auto, pieno, pompa, gasolio, self-service
Chiesa: prete, messa, domenica, pregare, campana
Zoo: animali, gabbia, leone, visitare, safari
Museo: quadri, arte, statue, visitare, biglietto
Stadio: calcio, tifosi, partita, curva, San Siro
Teatro: attori, palco, sipario, applausi, commedia
Campeggio: tenda, sacco a pelo, natura, vacanza, roulotte
Crociera: nave, mare, vacanza, cabina, piscina
Casinò: roulette, soldi, giocare, fiches, Las Vegas
Terme: acqua, calda, relax, vapore, Saturnia
Cantina: vino, bottiglie, sotto, buia, umida
Soffitta: tetto, polvere, scatole, sopra, vecchia
Balcone: fiori, affacciarsi, Giulietta, terrazzo, ringhiera
Fattoria: animali, contadino, vecchio, mucca, trattore
Autostrada: casello, auto, veloce, pedaggio, corsia
Napoli: pizza, Vesuvio, Maradona, mare, Campania
Parigi: Torre Eiffel, Francia, baguette, Louvre, capitale
Londra: Big Ben, Inghilterra, regina, Tamigi, autobus rosso
New York: America, grattacieli, taxi, mela, Statua
Egitto: piramidi, faraone, Nilo, mummia, Sfinge
Sardegna: isola, mare, Cagliari, nuraghi, pecora
Medico: malato, ospedale, camice, visita, ricetta
Poliziotto: ladro, arrestare, pistola, manette, divisa
Cuoco: cucina, ristorante, ricetta, padella, cappello bianco
Tassista: auto, giallo, tassametro, cliente, guidare
Avvocato: tribunale, giudice, difendere, legge, causa
Contadino: campo, terra, zappa, trattore, raccolto
Meccanico: auto, officina, riparare, motore, olio
Fotografo: macchina, scatto, matrimonio, sorriso, obiettivo
Calciatore: pallone, squadra, gol, ricco, scarpini
Ballerina: tutù, punte, danza, scarpette, Scala
Clown: naso rosso, circo, ridere, trucco, parrucca
Ladro: rubare, polizia, notte, casa, mascherina
Pescatore: canna, amo, rete, barca, mare
Muratore: casa, mattoni, cemento, cantiere, cazzuola
Vigile: multa, traffico, fischietto, strada, divisa
Prete: chiesa, messa, sposarsi, tonaca, confessare
Barista: caffè, bancone, servire, cappuccino, cocktail
Regina: re, corona, trono, scacchi, Elisabetta
Cavaliere: armatura, spada, re, drago, principessa
Ninja: Giappone, nero, tartarughe, nascosto, spada
Suocera: moglie, marito, mamma, nuora, genero
Gemelli: due, uguali, fratelli, nascere, segno
Forno: cuocere, caldo, pizza, cucina, torta
Microonde: scaldare, cucina, forno, piatto, minuti
Lavastoviglie: piatti, lavare, bicchieri, cucina, sporchi
Ferro da stiro: camicia, vapore, pieghe, caldo, asse
Televisione: schermo, telecomando, guardare, programmi, canale
Letto: dormire, cuscino, materasso, notte, lenzuola
Tappeto: pavimento, volare, Aladdin, polvere, salotto
Scala: salire, gradini, pioli, piano, Milano
Lampadina: luce, Edison, accendere, idea, soffitto
Chiave: porta, serratura, aprire, perdere, mazzo
Forchetta: coltello, mangiare, punte, spaghetti, posata
Cavatappi: vino, bottiglia, aprire, sughero, girare
Grattugia: formaggio, parmigiano, cucina, carota, buchi
Scolapasta: acqua, buchi, spaghetti, bollire, cucina
Spazzolino: denti, dentifricio, bagno, lavarsi, setole
Asciugacapelli: phon, bagno, aria, calda, bagnati
Bidet: bagno, lavarsi, francesi, water, sedere
Termosifone: caldo, inverno, casa, riscaldamento, acceso
Ventilatore: aria, caldo, estate, pale, girare
Scopa: spazzare, strega, briscola, pavimento, manico
Armadio: vestiti, ante, Ikea, scheletro, camera
Tenda: finestra, campeggio, doccia, sole, stoffa
Camino: legna, fuoco, Babbo Natale, inverno, fumo
Portafoglio: soldi, tasca, documenti, perdere, carte
Orologio: ora, polso, lancette, tempo, svizzero
Libro: leggere, pagine, copertina, scrittore, biblioteca
Penna: scrivere, inchiostro, blu, matita, foglio
Forbici: tagliare, carta, sasso, sarta, lame
Computer: tastiera, mouse, schermo, internet, portatile
Cuffie: musica, orecchie, ascoltare, telefono, auricolari
Caricabatterie: telefono, presa, filo, spina, scarico
Termometro: febbre, temperatura, ascella, gradi, mercurio
Accendino: sigaretta, fuoco, fiamma, gas, fumare
Bussola: nord, ago, orientarsi, magnetica, direzione
Binocolo: guardare, lontano, occhi, uccelli, lenti
Passaporto: viaggio, estero, documento, foto, frontiera
Moneta: euro, soldi, testa o croce, metallo, lira
Regalo: Natale, pacco, fiocco, compleanno, scartare
Palloncino: gonfiare, scoppiare, festa, elio, aria
Aquilone: vento, filo, volare, spiaggia, bambini
Bambola: Barbie, bambina, giocare, capelli, vestire
Altalena: parco, spingere, dondolare, bambini, seduti
Reggiseno: donna, seno, coppe, spalline, intimo
Mutande: slip, intimo, boxer, sotto, sedere
Cappello: testa, sole, visiera, lana, toglierselo
Sciarpa: collo, inverno, lana, freddo, tifosi
Guanti: mani, dita, freddo, inverno, pugile
Ciabatte: piedi, casa, scarpe, infradito, mamma
Costume da bagno: mare, piscina, spiaggia, bikini, slip
Profumo: odore, spruzzare, bottiglietta, buono, collo
Anello: dito, matrimonio, oro, diamante, Frodo
Barba: rasoio, uomo, viso, peli, Babbo Natale
Tatuaggio: ago, pelle, inchiostro, braccio, per sempre
Parrucca: capelli, finti, testa, calvo, clown
Motorino: casco, Vespa, due ruote, ragazzi, marmitta
Treno: binari, stazione, vagone, capotreno, ritardo
Aereo: volare, pilota, ali, aeroporto, hostess
Elicottero: pale, volare, atterrare, soccorso, pilota
Sottomarino: acqua, giallo, Beatles, periscopio, siluro
Ambulanza: sirena, ospedale, malato, barella, soccorso
Trattore: campo, contadino, ruote, terra, lento
Mongolfiera: volare, aria calda, cesta, pallone, cielo
Navigatore: strada, auto, Google Maps, voce, destinazione
Multa: vigile, pagare, parcheggio, velocità, parabrezza
Parcheggio: auto, strisce blu, posto, pagare, cercare
Rugby: palla ovale, meta, mischia, Sei Nazioni, placcaggio
Golf: buca, mazza, pallina, prato, Tiger Woods
Nuoto: piscina, vasca, stile libero, cuffia, acqua
Boxe: guantoni, pugno, ring, Rocky, combattere
Bowling: birilli, palla, strike, buchi, pista
Biliardo: stecca, palle, buca, tavolo, verde
Freccette: bersaglio, lanciare, centro, pub, punta
Poker: carte, bluff, soldi, scala, fiches
Risiko: carri armati, dadi, Kamchatka, conquistare, guerra
Briscola: carte, asso, bar, carico, napoletane
Maratona: correre, chilometri, lunga, atleta, New York
Olimpiadi: medaglia, cinque cerchi, quattro anni, atleti, Grecia
Yoga: rilassarsi, posizione, tappetino, India, respirare
Pallavolo: rete, schiacciata, battuta, palestra, mani
Pattini: ghiaccio, rotelle, scivolare, lame, pista
Paracadute: aereo, lanciarsi, aprire, cadere, vuoto
Capodanno: mezzanotte, botti, brindisi, lenticchie, dicembre
Halloween: zucca, dolcetto, scherzetto, streghe, ottobre
Pasqua: uovo, coniglio, colomba, primavera, agnello
Presepe: Natale, Gesù, statuine, capanna, pastori
Fuochi d’artificio: cielo, colorati, botto, Capodanno, esplodere
Luna di miele: matrimonio, viaggio, sposi, amore, vacanza
Vacanza: estate, mare, viaggio, lavoro, riposo
Batman: Robin, pipistrello, Joker, Gotham, mantello
Superman: volare, mantello, kryptonite, forte, Clark Kent
Topolino: Disney, Minnie, orecchie, Pippo, fumetto
Biancaneve: sette nani, mela, strega, specchio, principe
Cappuccetto Rosso: lupo, nonna, bosco, cestino, cacciatore
Peter Pan: volare, Trilli, Uncino, crescere, isola
Aladdin: lampada, genio, tappeto, desideri, Jasmine
Frankenstein: mostro, scienziato, bulloni, verde, cicatrici
Sherlock Holmes: investigatore, Watson, pipa, lente, Londra
Leonardo da Vinci: Gioconda, genio, inventore, pittore, barba
Sole: caldo, giallo, luna, estate, abbronzarsi
Luna: notte, piena, astronauta, cielo, lupo
Nebbia: vedere, Milano, fari, grigia, autunno
Ombra: sole, scura, Peter Pan, seguire, albero
Specchietto: auto, retrovisore, guardare, dietro, trucco
Insonnia: dormire, notte, pecore, sveglio, camomilla
Sbadiglio: bocca, sonno, stanco, contagioso, noia
Abbronzatura: sole, crema, estate, pelle, mare
Febbre: termometro, malato, caldo, influenza, sabato sera
Mal di testa: dolore, aspirina, tempie, rumore, sbronza
Bugia: verità, Pinocchio, dire, naso, falso
Segreto: dire, nessuno, nascondere, sapere, bocca
Bacio: labbra, amore, bocca, Perugina, lingua
Abbraccio: braccia, stringere, affetto, amici, forte
Applauso: mani, battere, teatro, bravo, pubblico
Sogno: dormire, notte, incubo, desiderio, Freud
Lotteria: biglietto, vincere, numeri, soldi, Italia
Oroscopo: segno, stelle, Paolo Fox, zodiaco, futuro
Dieta: mangiare, dimagrire, peso, lunedì, verdura
Barzelletta: ridere, raccontare, carabinieri, divertente, battuta
Pettegolezzo: parlare, vicina, gossip, parrucchiere, sparlare
Sciopero: lavoro, treni, venerdì, sindacato, protestare
Condominio: palazzo, riunione, vicini, amministratore, appartamento
Emoji: faccina, messaggio, telefono, WhatsApp, gialla
`;

export const CARDS = RAW.trim().split('\n').map((line) => {
  const at = line.indexOf(':');
  return { word: line.slice(0, at).trim(), banned: line.slice(at + 1).split(',').map((w) => w.trim()) };
});
