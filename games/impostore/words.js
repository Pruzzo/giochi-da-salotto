// Le parole de "L'impostore", divise per categoria: note a tutti e con abbastanza cose da dire
// per dare indizi vaghi. Dopo "|" gli altri modi di dirla che valgono come risposta giusta.
const RAW = {
  Animali: `Gatto, Cane, Cavallo, Mucca, Maiale, Gallina, Coniglio, Elefante, Giraffa, Leone, Tigre, Scimmia, Canguro,
    Delfino, Balena, Squalo, Pinguino, Tartaruga, Coccodrillo, Serpente, Pappagallo, Gufo|civetta, Pipistrello, Riccio,
    Scoiattolo, Volpe, Lupo, Orso, Rana, Lumaca, Ape, Zanzara, Farfalla, Ragno, Polpo|piovra, Granchio, Cammello|dromedario, Asino`,
  'Da mangiare': `Pizza, Lasagne, Carbonara|pasta alla carbonara, Risotto, Gnocchi, Tortellini, Polenta, Pesto, Focaccia, Parmigiana,
    Cotoletta|milanese, Polpette, Sushi, Hamburger|panino, Patatine fritte|patatine, Kebab, Insalata, Minestrone, Tiramisù, Gelato,
    Panettone, Cannolo, Cornetto|brioche|croissant, Nutella, Cioccolato|cioccolata, Popcorn, Uovo|uova, Mozzarella,
    Gorgonzola, Prosciutto, Anguria|cocomero, Banana, Limone, Fragola, Castagne|caldarroste, Aglio, Peperoncino, Miele`,
  Luoghi: `Spiaggia, Montagna, Aeroporto, Stazione, Ospedale, Scuola, Supermercato, Cinema, Teatro, Stadio, Palestra,
    Piscina, Biblioteca, Chiesa, Cimitero, Museo, Zoo, Circo, Luna park|parco divertimenti, Discoteca, Ristorante, Autogrill,
    Benzinaio|distributore, Farmacia, Campeggio, Castello, Prigione|carcere, Deserto, Isola deserta, Ascensore, Terme,
    Mercato, Fattoria, Crociera|nave da crociera, Sala d'attesa, Pista da sci, Parcheggio, Soffitta`,
  Mestieri: `Pompiere|vigile del fuoco, Dentista, Parrucchiere|barbiere, Cuoco|chef, Cameriere, Idraulico, Elettricista,
    Meccanico, Postino, Tassista, Pilota, Astronauta, Poliziotto|carabiniere, Vigile|vigile urbano, Giudice, Avvocato, Maestra|maestro|insegnante,
    Medico|dottore, Veterinario, Contadino, Pescatore, Giardiniere, Muratore, Falegname, Fotografo, Giornalista, Attore,
    Cantante, Mago|prestigiatore, Arbitro, Calciatore, Bagnino, Babysitter, Prete, Portinaio, Notaio, Becchino, Spia|agente segreto`,
  'In casa': `Frigorifero|frigo, Lavatrice, Lavastoviglie, Forno, Microonde|forno a microonde, Aspirapolvere, Ferro da stiro,
    Televisore|televisione|tv, Telecomando, Divano, Letto, Cuscino, Specchio, Doccia, Vasca da bagno|vasca, Water|gabinetto|wc,
    Carta igienica, Spazzolino, Asciugacapelli|phon|fon, Sveglia, Lampadina, Candela, Tappeto, Scopa, Pattumiera|cestino|bidone, Moka|caffettiera,
    Scolapasta, Grattugia, Cavatappi, Citofono, Termosifone|calorifero, Ventilatore, Armadio, Scala, Chiavi`,
  'Cose di tutti i giorni': `Ombrello, Occhiali, Orologio, Portafoglio, Zaino, Valigia, Telefono|cellulare|smartphone, Computer|pc, Cuffie,
    Penna, Forbici, Scotch|nastro adesivo, Bicicletta|bici, Monopattino, Motorino|scooter, Automobile|macchina|auto, Semaforo, Casco, Patente, Scontrino,
    Biglietto del treno|biglietto, Cerotto, Termometro, Rossetto, Profumo, Cravatta, Tacchi|scarpe col tacco, Ciabatte|pantofole, Calzini,
    Costume da bagno|costume, Cappello, Sciarpa, Guanti, Pigiama, Reggiseno, Accendino, Martello, Lente d'ingrandimento|lente`,
  'Sport e giochi': `Calcio, Tennis, Pallavolo, Basket|pallacanestro, Nuoto, Sci, Ciclismo, Pugilato|boxe, Golf, Rugby,
    Scherma, Equitazione, Pattinaggio, Surf, Karate, Bowling, Biliardo, Freccette, Bocce, Scacchi, Dama, Briscola, Scopone|scopa,
    Poker, Tombola, Monopoli, Risiko, Nascondino, Mosca cieca, Memory, Cruciverba|parole crociate, Sudoku, Calcio balilla|calcetto|biliardino, Altalena,
    Trampolino, Videogioco|videogiochi, Paracadutismo|paracadute, Yoga`,
  'Film, libri e fiabe': `Pinocchio, Cenerentola, Biancaneve, Cappuccetto Rosso, Titanic, Harry Potter, Batman, Spider-Man|uomo ragno,
    Superman, Topolino, Il Re Leone, Guerre stellari|star wars, Jurassic Park, Shrek, Frankenstein, Dracula, Sherlock Holmes, James Bond|007,
    King Kong, Peter Pan, Aladdin, La Sirenetta, Robin Hood, Zorro, Sandokan, Fantozzi, Mary Poppins, Rocky, Il Signore degli Anelli,
    Il Padrino, Lo Squalo, E.T.|ET, Ghostbusters|acchiappafantasmi, I Simpson, Tarzan, Robinson Crusoe, Il Piccolo Principe, Indiana Jones`,
  'Posti nel mondo': `Roma, Venezia, Napoli, Milano, Firenze, Genova, Torino, Palermo, Pisa, Sardegna, Sicilia, Parigi, Londra, New York,
    Madrid, Barcellona, Berlino, Atene, Amsterdam, Las Vegas, Hollywood, Egitto, Giappone, Cina, India, Australia, Brasile,
    Messico, Islanda, Svizzera, Polo Nord, Luna, Himalaya|everest, Hawaii, Russia, Vaticano, Pompei, Vesuvio`,
  'Feste e momenti': `Natale, Capodanno, Carnevale, Pasqua, Halloween, Ferragosto, Befana|epifania, San Valentino, Compleanno, Matrimonio,
    Funerale, Laurea, Primo appuntamento, Esame di maturità|maturità, Trasloco, Vacanze|vacanza, Festival di Sanremo|sanremo, Black Friday, Sciopero,
    Riunione di condominio, Colloquio di lavoro|colloquio, Esame della patente, Grigliata, Aperitivo, Karaoke, Gita scolastica|gita, Addio al nubilato|addio al celibato,
    Luna di miele|viaggio di nozze, Primo giorno di scuola, Coda in autostrada|coda, Blackout, Temporale, Nevicata|neve, Pesce d'aprile`,
};

/** [{ word, category, also: [altri modi di dirla] }] */
export const WORDS = Object.entries(RAW).flatMap(([category, list]) => list.split(',').map((entry) => {
  const [word, ...also] = entry.trim().split('|');
  return { word, category, also };
}));
