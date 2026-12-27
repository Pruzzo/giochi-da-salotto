// Le parole da disegnare, per difficoltà. Dopo "|" gli altri modi di dirle che valgono come risposta.
// Per aggiungerne basta scriverle qui: un test controlla che non ce ne siano due uguali.
const LISTS = {
  // Oggetti e animali
  facile: `
    Gatto|micio, Cane, Pesce, Farfalla, Lumaca|chiocciola, Coniglio|coniglietto, Elefante, Giraffa, Serpente|biscia,
    Tartaruga, Ragno, Gallina, Pulcino, Maiale|maialino|porco, Cavallo, Pecora|pecorella, Mucca, Papera|anatra|oca,
    Pinguino, Balena, Polpo|piovra, Granchio, Ape, Coccinella, Formica, Topo|topolino, Riccio|porcospino, Leone, Coccodrillo,
    Gufo|civetta, Rana|ranocchio, Delfino, Casa|casetta, Albero, Fiore|fiorellino, Sole, Luna|mezzaluna, Stella, Nuvola|nube, Ombrello,
    Scala|scaletta, Sedia, Tavolo, Letto, Lampadina|lampada, Candela, Chiave, Orologio, Occhiali, Cappello, Scarpa, Calzino|calza,
    Guanto, Maglietta|maglia|t-shirt, Pantaloni|calzoni, Forbici|forbice, Martello, Matita, Libro, Lettera|busta, Bicicletta|bici,
    Automobile|macchina|auto, Treno, Barca|barchetta|barca a vela, Aereo|aeroplano, Razzo|astronave|missile, Palla|pallone, Aquilone, Tamburo,
    Chitarra, Campana, Mela, Banana, Ciliegie|ciliegia, Uva|grappolo d'uva, Fragola, Anguria|cocomero, Carota, Fungo, Uovo, Gelato|cono gelato,
    Torta, Pizza, Bottiglia, Bicchiere, Tazza|tazzina, Forchetta, Cucchiaio, Coltello, Pentola|pignatta, Ancora, Corona, Cuore, Bandiera,
    Secchiello|secchio, Rastrello, Pettine, Spazzolino|spazzolino da denti, Valigia, Zaino|cartella`,
  // Azioni, luoghi, mestieri
  media: `
    Pescare|pesca, Nuotare|nuoto, Dormire, Sciare|sci, Ballare|danzare|ballo, Cantare, Dipingere|pitturare, Leggere, Telefonare|telefonata,
    Stirare, Cucinare, Pattinare|pattinaggio, Arrampicarsi|arrampicare|arrampicata, Saltare la corda|salto della corda, Piangere, Starnutire|starnuto,
    Abbracciarsi|abbraccio|abbracciare, Fotografare|fare una foto, Innaffiare|annaffiare, Soffiare le candeline|spegnere le candeline,
    Stendere il bucato|stendere i panni|stendere, Fare la doccia|doccia, Lavarsi i denti|lavare i denti, Campeggio|tenda|campeggiare, Altalena,
    Spiaggia|mare, Montagna|monte, Fattoria, Castello, Ospedale, Scuola, Chiesa, Circo, Zoo, Porto, Aeroporto, Stazione, Mercato,
    Biblioteca, Cinema, Teatro, Stadio, Ristorante, Farmacia, Parco giochi|giardinetti, Piscina, Isola deserta|isola, Vulcano|eruzione, Deserto,
    Cascata, Faro, Mulino|mulino a vento, Grotta|caverna, Ponte, Bosco|foresta, Vigna|vigneto, Orto, Cantina, Soffitta|mansarda, Pompiere|vigile del fuoco,
    Medico|dottore, Cuoco|chef, Pescatore, Contadino|agricoltore, Postino, Maestra|insegnante|maestro|professoressa|professore, Parrucchiere|parrucchiera|barbiere,
    Falegname, Muratore, Idraulico, Dentista, Pilota, Astronauta, Calciatore, Pizzaiolo, Panettiere|fornaio|panificio, Gelataio, Giardiniere, Pittore|imbianchino,
    Fotografo, Mago|prestigiatore|illusionista, Pagliaccio|clown, Cameriere|cameriera, Veterinario, Sarta|sarto, Apicoltore, Bagnino, Vigile|vigile urbano, Direttore d'orchestra|direttore,
    Cacciatore, Minatore, Benzinaio|distributore, Subacqueo|sub, Fantino, Spazzacamino, Tiro alla fune, Nascondino, Mosca cieca, Tirare con l'arco|tiro con l'arco|arciere,
    Pupazzo di neve|fare un pupazzo di neve, Matrimonio|nozze, Picnic|merenda sul prato, Bowling|birilli, Giostra`,
  // Concetti e modi di dire
  difficile: `
    Acqua in bocca, Testa fra le nuvole|testa tra le nuvole|avere la testa tra le nuvole, Ago nel pagliaio|cercare un ago nel pagliaio, Mosca al naso,
    In bocca al lupo, Sano come un pesce, Lento come una lumaca, Pelle d'oca, Avere le mani bucate|mani bucate, Occhio di lince,
    Lacrime di coccodrillo, Dormire come un ghiro, Cuore spezzato|cuore infranto, Colpo di fulmine, Colpo di testa, Gatta da pelare,
    Una rondine non fa primavera, Il gatto e la volpe, Pecora nera, Piedi per terra, Braccio di ferro, Camminare sulle uova,
    Arrampicarsi sugli specchi, Toccare ferro, Quattro gatti, Topo di biblioteca, Lupo solitario, Nodo alla gola, Farfalle nello stomaco,
    Luna di miele, Luna storta, Pesce fuor d'acqua, Pesce d'aprile, Uovo di Colombo, Cavallo di battaglia, Ballare sul filo|camminare sul filo|equilibrista,
    Bicchiere mezzo pieno|bicchiere mezzo vuoto, Tempesta in un bicchier d'acqua|tempesta in un bicchiere d'acqua, Castello in aria|castelli in aria,
    Uccellino in gabbia, Prendere due piccioni con una fava|due piccioni con una fava, Tagliare la corda, Attaccare bottone, Rompere il ghiaccio,
    Vuotare il sacco, Tirare la cinghia, Alzare il gomito, Avere fegato, Stare sulle spine, Fuoco di paglia, Goccia che fa traboccare il vaso|goccia che fa traboccare un vaso,
    Can che abbaia non morde, Mettere il carro davanti ai buoi, Voltare pagina, Sogno, Tempo, Paura|spavento, Amicizia|amici, Amore|innamorati|innamorarsi, Pace, Fame|affamato, Sete|assetato,
    Silenzio|zitto, Musica, Fortuna, Sfortuna|sfiga, Vittoria|vincere, Freddo, Caldo, Vento, Eco, Ombra, Riflesso|specchio, Gravità|forza di gravità, Equilibrio, Velocità|veloce,
    Ritardo|essere in ritardo, Solletico, Singhiozzo, Sonnambulo|sonnambula, Raffreddore|influenza, Mal di denti, Mal di testa, Vertigini|vertigine, Insonnia, Segreto, Bugia|bugiardo, Regalo a sorpresa|regalo|sorpresa, Compleanno,
    Vacanza|vacanze|ferie, Pensione|pensionato, Infanzia|bambini, Vecchiaia|anziano, Famiglia, Gemelli|gemello, Traffico|coda in autostrada|ingorgo, Riciclare|raccolta differenziata, Primavera, Autunno, Inverno, Mezzanotte,
    Alta marea|marea, Arcobaleno, Eclissi, Terremoto, Fine del mondo, Caccia al tesoro, Macchina del tempo, Tappeto volante, Anima gemella, Viaggio nello spazio, Angelo custode, Lista della spesa`,
};

export const LEVELS = Object.keys(LISTS);
export const WORDS = LEVELS.flatMap((level) => LISTS[level].split(',').map((entry) => {
  const [word, ...also] = entry.trim().split('|');
  return { word, also, level };
}));
