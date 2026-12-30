// Il pezzo comune a tutte le pagine della TV in modalità compatibilità: riserve, socket.io, motore di stile.
import './riserve.js';
import io from 'socket.io-client';
import { createEngine } from './motore.js';

window.io = io;

let engine = null;

/** element.style.setProperty('--x', …) non esiste su questi browser: build.mjs lo sostituisce con questa. */
window.tvStile = (el, name, value) => {
  if (name === 'transform' || name === 'transformOrigin') { el.style[`webkit${name[0].toUpperCase()}${name.slice(1)}`] = value; return; }
  if (name.slice(0, 2) !== '--') { el.style.setProperty(name, value, ''); return; }
  const vars = el.__vars || (el.__vars = {});
  if (vars[name] === String(value)) return;
  vars[name] = String(value);
  // Cambiare una variabile non è un cambiamento della pagina: un attributo avvisa il motore.
  el.setAttribute('data-vars', (parseInt(el.getAttribute('data-vars'), 10) || 0) + 1);
};

/** Ogni pagina comincia da qui, con le sue regole di stile. */
window.tvAvvia = (sheet) => {
  engine = createEngine(sheet);
  const cover = document.getElementById('avvio');
  if (cover) cover.parentNode.removeChild(cover);
  engine.start();
  // Si dice al server quanto fatica questa TV, e di nuovo ogni volta che un momento del gioco le costa di più: si legge nel terminale, o nel registro dell'app.
  let said = 0;
  const tell = () => {
    const ms = engine.worst();
    if (ms <= said * 1.2) return;
    said = ms;
    new Image().src = `/tv-prova/giro?pagina=${encodeURIComponent(document.title)}&schermo=${innerWidth}x${innerHeight}&ms=${ms}`;
  };
  setTimeout(tell, 8000);
  setInterval(tell, 20000);
  window.tvMotore = engine;
};
