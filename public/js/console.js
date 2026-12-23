import { h, fill } from './kit/dom.js';
import { art } from './kit/art.js';
import { face, folk, levelName, limitName, shelves } from './kit/shelves.js';
import { tally } from './kit/stars.js';

const socket = io('/');
const $ = (id) => document.getElementById(id);
const shelf = $('shelf');
const lead = $('lead');
const leadNote = $('lead-note');
const table = $('table');
const dock = $('dock');
const errorEl = $('error');
const tallyEl = $('tally');
const looksEl = $('looks');
const STYLE_KEY = 'salotto-style';

/** Lo stile scelto vale anche per la console stessa, come per TV e telefoni. */
function applyStyle(style) {
  if (!style) return;
  document.documentElement.dataset.style = style;
  try { localStorage.setItem(STYLE_KEY, style); } catch { /* storage bloccato */ }
}
try { applyStyle(localStorage.getItem(STYLE_KEY) ?? 'kraft'); } catch { /* storage bloccato */ }

let view = null;
let picked = null; // il gioco toccato sullo scaffale, in attesa di conferma nel dock
let closing = false; // si sta chiedendo conferma per chiudere la partita

const send = (event, payload) => {
  errorEl.hidden = true;
  socket.emit(event, payload, (res) => {
    if (res?.ok) return;
    errorEl.textContent = res?.error ?? 'Non ha funzionato. Riprova.';
    errorEl.hidden = false;
  });
};

const button = (cls, text, onClick) => h('button', { class: `pen-btn ${cls}`, type: 'button', onClick }, text);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const find = (id) => [view.vote, ...view.games].find((g) => g && g.id === id) ?? null;
const active = () => find(view.activeId);
const voting = () => Boolean(view.vote) && view.activeId === view.vote.id;

// ---------- Sul tavolo: il gioco acceso ----------

function drawTable() {
  const game = active();
  table.hidden = !game;
  if (!game) return;
  const stop = voting() ? 'Annulla la votazione' : 'Chiudi la partita';
  const actions = closing
    ? [
      h('p', { class: 'table__warn' }, voting() ? 'I voti dati finora si perdono. Le vittorie della serata restano.' : 'I punti di questa partita si perdono. Le vittorie della serata restano.'),
      button('pen-btn--red', stop, () => { closing = false; send('close'); }),
      button('', voting() ? 'Continua a votare' : 'Continua a giocare', () => { closing = false; drawTable(); }),
    ]
    : [
      h('a', { class: 'pen-btn pen-btn--ink', href: '/' }, voting() ? 'Entra a votare' : 'Entra a giocare'),
      button('', stop, () => { closing = true; drawTable(); }),
    ];
  fill(table,
    h('div', { class: 'table__art', 'data-shelf': game.shelf }, art(game.id)),
    h('div', { class: 'table__body' },
      h('p', { class: 'stamp table__stamp' }, 'In corso'),
      h('h2', { class: 'table__title', id: 'table-title' }, game.title),
      h('p', { class: 'table__status' }, capital(game.status ?? ''))),
    h('div', { class: 'table__actions' }, actions));
}

// ---------- Lo scaffale ----------

function card(game) {
  const on = game.id === picked;
  const limit = limitName(game);
  return h('li', {},
    h('button', {
      class: 'game', type: 'button', 'aria-pressed': String(on), 'data-game': game.id, disabled: Boolean(game.blocked),
      onClick: () => pick(game.id === picked ? null : game.id),
    },
    h('span', { class: 'game__top' },
      h('span', { class: 'game__art' }, art(game.id)),
      h('span', { class: 'game__text' },
        h('span', { class: 'game__title' }, game.title, game.alpha && h('span', { class: 'game__alpha' }, 'Alpha')),
        h('span', { class: 'game__tagline' }, game.tagline),
        h('span', { class: 'game__more' }, h('span', { class: 'game__desc' }, game.description)))),
    h('span', { class: 'game__stub' },
      h('span', { class: 'game__level' }, face(game.testa), levelName(game.testa)),
      limit && h('span', { class: 'game__limit' }, folk(3), limit),
      h('span', { class: 'stamp game__stamp', 'aria-hidden': 'true' }, 'Scelto')),
    game.blocked && h('span', { class: 'game__blocked' }, game.blocked)));
}

/** La scheda per far votare tutti: sopra gli scaffali, si sceglie e si conferma come un gioco. */
function voteCard({ id, title, tagline, description, shelf: colour }) {
  return h('button', {
    class: 'game game--vote', type: 'button', 'aria-pressed': String(id === picked), 'data-game': id, 'data-shelf': colour,
    onClick: () => pick(id === picked ? null : id),
  },
  h('span', { class: 'game__top' },
    h('span', { class: 'game__art' }, art(id)),
    h('span', { class: 'game__text' },
      h('span', { class: 'game__title' }, title),
      h('span', { class: 'game__tagline' }, tagline),
      h('span', { class: 'game__more' }, h('span', { class: 'game__desc' }, description))),
    h('span', { class: 'stamp game__stamp', 'aria-hidden': 'true' }, 'Scelto')));
}

/** Toccare una scatola la sceglie soltanto: si parte dal dock, così non si accende un gioco per sbaglio. */
function pick(id) {
  picked = id;
  for (const b of shelf.querySelectorAll('.game')) {
    const on = b.dataset.game === id;
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('is-fresh', on); // il timbro si stampa solo al tocco, non a ogni ridisegno
  }
  drawDock();
}

function drawDock() {
  const game = find(picked);
  dock.hidden = !game;
  if (!game) return;
  const now = active();
  const go = game === view.vote ? 'Fate scegliere a tutti' : now ? `Passa a ${game.title}` : `Gioca a ${game.title}`;
  fill(dock,
    now && h('p', { class: 'confirm__warn' }, voting() ? 'La votazione finisce qui. Chi è dentro passa al nuovo gioco.'
      : `La partita a ${now.title} finisce qui. Chi è dentro passa ${game === view.vote ? 'a votare' : 'al nuovo gioco'}.`),
    button(now ? 'pen-btn--red' : 'pen-btn--ink', go, (e) => {
      e.currentTarget.disabled = true;
      send(now ? 'switch' : 'select', game.id);
    }));
}

// ---------- Aspetto ----------

function looks() {
  return view.styles.map((style) => h('button', {
    class: `look look--${style.id}`, type: 'button', 'aria-pressed': String(style.id === view.style), title: style.description,
    onClick: () => { if (style.id !== view.style) send('style', style.id); },
  }, h('span', { class: 'look__swatch', 'aria-hidden': 'true' }), h('span', { class: 'look__name' }, style.title)));
}

function draw() {
  if (!view) return;
  applyStyle(view.style);
  // Anche un gioco già scelto si lascia, se intanto è entrato o uscito qualcuno e non si può più giocare.
  if (picked === view.activeId || find(picked)?.blocked) picked = null;
  if (!view.activeId) closing = false;
  drawTable();
  lead.textContent = voting() ? 'Oppure scegli tu' : view.activeId ? 'Cambiare gioco?' : 'Cosa si gioca stasera?';
  leadNote.hidden = Boolean(view.activeId);
  fill(shelf, view.vote && !voting() && voteCard(view.vote), shelves(view.games.filter((g) => g.id !== view.activeId)).map((s) => h('section', { class: 'shelf-group', 'data-shelf': s.id },
    h('div', { class: 'shelf-head' },
      h('h3', { class: 'shelf-title' }, s.title),
      s.note && h('p', { class: 'shelf-note' }, folk(2), s.note)),
    h('ul', { class: 'shelf' }, s.games.map(card)))));
  drawDock();
  fill(looksEl, looks());
  tallyEl.hidden = !view.session?.players.length;
  if (!tallyEl.hidden) fill(tallyEl, tally(view.session));
  const host = view.joinUrl;
  for (const [id, path, url] of [['tv-link', '/tv', `${host}/tv`], ['phone-link', '/', host]]) {
    const a = $(id);
    a.href = path; // relativo: funziona anche dove il nome locale non si risolve
    a.textContent = url.replace(/^https?:\/\//, '');
  }
}

socket.on('platform', (next) => {
  view = next;
  draw();
});
socket.on('disconnect', () => {
  errorEl.textContent = 'Connessione persa. Riprovo…';
  errorEl.hidden = false;
});
socket.on('connect', () => { errorEl.hidden = true; });
