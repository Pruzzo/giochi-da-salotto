// Collega le regole de «Le Sette Sfide» alla console.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRoom } from '../shared/room.js';
import { paginaCrediti } from './crediti.js';
import { Game, MIN_PLAYERS } from './game.js';
import { mazzi } from './mazzi.js';

const here = dirname(fileURLToPath(import.meta.url));

const PHASES = { lobby: 'sala d’attesa', intro: 'sta per cominciare', play: 'si gioca', reveal: 'classifica', final: 'partita finita' };

let serata = null; // i mazzi già pescati: restano anche se si cambia gioco e si torna
let acceso = null; // la partita in corso, per servire la sua foto

function start(nsp, ctx) {
  serata ??= mazzi();
  const game = new Game({ mazzi: serata });
  acceso = game;

  const status = () => {
    const n = game.players.size;
    const who = n === 1 ? '1 giocatore' : `${n} giocatori`;
    const turn = game.round > 0 && game.sfida ? `sfida ${game.round} di ${game.piano.length}, ${game.sfida.titolo}, ` : '';
    return `${turn}${PHASES[game.phase]}, ${who}`;
  };

  const actions = {
    setSettings: (p, a) => game.setSettings(p, { total: a.total }),
    start: (p) => game.start(p),
    answer: (p, a) => game.answer(p, { round: a.round, giro: a.giro, valore: a.valore }),
    canto: (p) => game.canto(p),
    cambiaCanzone: (p) => game.cambiaCanzone(p),
    passaCanto: (p) => game.passaCanto(p),
    avanti: (p, a) => game.avanti(p, { round: a.round }),
    aspetta: (p) => game.aspetta(p),
    salta: (p, a) => game.salta(p, { round: a.round }),
    endGame: (p) => game.endGame(p),
    newGame: (p) => game.newGame(p),
  };

  const room = openRoom(nsp, { game, actions, status, ...ctx });
  return { ...room, destroy() { room.destroy(); if (acceso === game) acceso = null; } };
}

/**
 * Le pagine del gioco che non sono file di public/. La foto in gioco si chiede con un codice a caso,
 * così né l'indirizzo né le intestazioni dicono cosa mostra; i file stanno in data/, che non è pubblica.
 */
function serve(req, res, next) {
  if (req.path === '/crediti') { res.type('html').send(paginaCrediti()); return; }
  const token = req.path.match(/^\/foto\/([\w-]+)$/)?.[1];
  if (!token) { next(); return; }
  const file = acceso?.foto(token);
  if (!file) { res.status(404).end(); return; }
  res.sendFile(file, { cacheControl: false, etag: false, lastModified: false, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'image/webp' } });
}

export default {
  id: 'sfide',
  title: 'Le Sette Sfide',
  tagline: 'A ogni manche una sfida diversa.',
  description: 'Canzoni da canticchiare, foto che si scoprono, bandiere, anni, scommesse. Chi non sa tira a indovinare.',
  min: MIN_PLAYERS,
  shelf: 'memoria',
  testa: 1,
  page: join(here, 'public', 'index.html'),
  publicDir: join(here, 'public'),
  serve,
  start,
};
