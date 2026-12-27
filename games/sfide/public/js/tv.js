import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { coverTv, finalTv, tvPage } from '/js/kit/ui.js';
import { sounds } from './audio.js';
import { carta, daRispondere, giusta, nomeDi, numero, pallini } from './common.js';
import { scena } from './figure.js';

export function tvView(state) {
  const views = { lobby, intro, play, reveal, final: finalTv };
  return views[state.phase](state);
}

const indirizzo = (token) => `/games/sfide/foto/${token}`;
/** Le foto già chieste, tenute in memoria: ogni codice vale solo per la sua manche. */
const pronte = new Map();
function foto(token) {
  if (!pronte.has(token)) {
    pronte.clear();
    const img = new Image();
    img.src = indirizzo(token);
    pronte.set(token, img);
  }
  return pronte.get(token);
}

function lobby() {
  return coverTv({
    title: 'Le Sette Sfide',
    subject: { label: 'Partita', text: (s) => `${s.total} sfide, tutti contro tutti` },
    cta: (admin) => `${admin} dà il via quando ci siete tutti.`,
  });
}

// ---------- L'istruzione ----------

function intro(state) {
  if (state.gioco?.foto) foto(state.gioco.foto);
  queueMicrotask(() => sounds.intro());
  const chi = h('p', { class: 'sf-canta' });
  return {
    el: tvPage('sf-intro',
      h('p', { class: 'sf-conta' }, `Sfida ${state.round} di ${state.total}`),
      h('h1', { class: 'sf-titolo' }, state.sfida.titolo),
      h('p', { class: 'sf-istruzione' }, state.sfida.regola), chi),
    update(s) { chi.hidden = !s.canta; chi.textContent = s.canta ? `Canta ${nomeDi(s, s.canta)}!` : ''; },
  };
}

// ---------- La sfida ----------

function play(state) {
  const timer = createTimer({ onTick: (sec) => { if (sec > 0 && sec <= 5 && passo !== 'guarda') sounds.hurry(); } });
  const body = h('section', { class: 'sf-body' });
  const chi = h('ul', { class: 'sf-chi' });
  const el = tvPage('sf-play',
    h('header', { class: 'sf-top' }, h('p', { class: 'sf-top__nome' }, `${state.round}/${state.total} · ${state.sfida.titolo}`), timer.el),
    body, chi);
  let fatto = null;
  let vista = null;
  let passo = null;
  let quanti = 0;
  return {
    el,
    update(s) {
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      const { gioco: g } = s;
      const key = `${g.passo}|${g.giro}|${s.canta}`;
      passo = g.passo;
      if (key !== fatto) {
        vista?.destroy?.();
        fatto = key;
        quanti = 0;
        vista = quadro(s);
        fill(body, vista.el);
      }
      vista.update?.(s);
      // Chi ha risposto si sa subito; cosa, solo alla fine.
      const attesi = ['domanda', 'canto', 'giro'].includes(g.passo) ? daRispondere(s) : [];
      const n = attesi.filter((p) => p.done).length;
      if (n > quanti) sounds.done();
      quanti = n;
      fill(chi, attesi.map((p) => h('li', { class: `sf-chi__uno is-name${p.done ? ' is-done' : ''}${p.online ? '' : ' is-away'}` }, p.name)));
    },
    destroy: () => { timer.destroy(); vista?.destroy?.(); },
  };
}

const domanda = (testo) => h('h1', { class: 'sf-testo', style: { '--len': testo.length } }, testo);
function opzioni(s) {
  const canzoni = s.sfida.id === 'canticchia';
  const lungo = Math.max(...s.gioco.opzioni.map((o) => (canzoni ? Math.max(...o.split(' — ').map((x) => x.length)) : o.length)));
  return h('ul', { class: 'sf-scelte', style: { '--len': Math.max(10, lungo) } }, s.gioco.opzioni.map((o) => {
    const [a, b] = canzoni ? o.split(' — ') : [o];
    return h('li', { class: 'sf-scelta' }, h('span', { class: 'written' }, a), b && h('small', {}, b));
  }));
}

function quadro(s) {
  const { gioco: g, sfida } = s;
  if (g.passo === 'scelta') return { el: h('div', { class: 'sf-uno' }, h('h1', { class: 'sf-titolo' }, `Canta ${nomeDi(s, s.canta)}`), h('p', { class: 'sf-istruzione' }, 'Sta leggendo il titolo. Silenzio in sala.')) };
  if (g.passo === 'canto') return { el: h('div', { class: 'sf-uno' }, h('p', { class: 'sf-istruzione' }, `Canta ${nomeDi(s, s.canta)}, senza parole`), domanda(g.testo), opzioni(s)) };
  if (g.passo === 'guarda') return { el: h('div', { class: 'sf-uno sf-uno--scena' }, scena(g.scena)) };
  if (sfida.id === 'altobasso') return tavolo(s);
  if (sfida.id === 'immagine') return coperta(s);
  if (sfida.id === 'bandiera') return { el: h('div', { class: 'sf-due' }, h('div', { class: 'sf-foto sf-foto--bandiera' }, foto(g.foto)), h('div', { class: 'sf-lato' }, domanda(g.testo), opzioni(s))) };
  if (sfida.id === 'stima') return { el: h('div', { class: 'sf-uno' }, domanda(g.testo), h('p', { class: 'sf-quanti' }, h('span', { class: 'sf-quanti__segno' }, '?'), ` ${g.unita}`)) };
  return { el: h('div', { class: 'sf-uno' }, domanda(g.testo), opzioni(s)) };
}

const COLONNE = 8;
const RIGHE = 6;
/** La foto sotto 48 tessere: se ne vanno una alla volta, prima i bordi e per ultimo il centro, dove di solito sta il soggetto. */
function coperta(s) {
  const tessere = Array.from({ length: COLONNE * RIGHE }, () => h('span', { class: 'sf-tessera' }));
  // L'ordine viene dal codice della foto: se la TV si ricarica, le tessere tolte sono le stesse.
  let seme = [...s.gioco.foto].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7) || 7;
  const caso = () => { seme = (seme * 16807) % 2147483647; return seme / 2147483647; };
  const ordine = tessere.map((t, i) => {
    const x = (i % COLONNE) - (COLONNE - 1) / 2;
    const y = Math.floor(i / COLONNE) - (RIGHE - 1) / 2;
    return { t, peso: Math.hypot(x / COLONNE, y / RIGHE) + caso() * 0.38 };
  }).sort((a, b) => b.peso - a.peso).map((x) => x.t);
  let fine = 0;
  let durata = 1;
  // Tutta scoperta a quattro quinti del tempo: chi non l'ha ancora presa la vede intera.
  const scopri = () => {
    const via = Math.floor((1 - Math.max(0, fine - performance.now()) / durata) * 1.25 * ordine.length);
    ordine.forEach((t, i) => t.classList.toggle('is-via', i < via));
  };
  const giro = setInterval(scopri, 150);
  return {
    el: h('div', { class: 'sf-due' }, h('div', { class: 'sf-foto' }, foto(s.gioco.foto), h('div', { class: 'sf-tessere' }, tessere)), h('div', { class: 'sf-lato' }, domanda(s.gioco.testo), opzioni(s))),
    update(n) { durata = n.phaseMs ?? 1; fine = performance.now() + (n.remainingMs ?? 0); scopri(); },
    destroy: () => clearInterval(giro),
  };
}

function tavolo(s) {
  const { gioco: g } = s;
  const esito = g.passo === 'esito';
  const adesso = g.usciti[g.giro - 1];
  const dopo = esito ? g.usciti[g.giro] : null;
  if (esito) queueMicrotask(() => sounds.card());
  return {
    el: h('div', { class: 'sf-uno' },
      h('p', { class: 'sf-istruzione' }, `Giro ${g.giro} di ${g.giri}`),
      h('div', { class: 'sf-tavolo' }, carta(adesso), h('span', { class: 'sf-freccia', 'aria-hidden': 'true' }, !esito ? '' : dopo > adesso ? '▲' : dopo < adesso ? '▼' : '='), carta(dopo, esito ? 'is-nuova' : '')),
      h('h1', { class: 'sf-testo' }, !esito ? 'Il prossimo: più alto o più basso?' : dopo > adesso ? 'Più alto!' : dopo < adesso ? 'Più basso!' : 'Uguale: vale per tutti!')),
  };
}

// ---------- La risposta e la classifica ----------

function reveal(state) {
  const { gioco: g, sfida } = state;
  const rows = h('ol', { class: 'sf-classifica' });
  const nota = h('p', { class: 'sf-nota' });
  const risposta = giusta(state);
  const grande = risposta && h('p', { class: 'sf-risposta written', style: { '--len': Math.max(6, risposta.length) } }, risposta);
  const sopra = !g.annullata && {
    immagine: () => h('div', { class: 'sf-foto' }, foto(g.foto)),
    bandiera: () => h('div', { class: 'sf-foto sf-foto--bandiera' }, foto(g.foto)),
    memoria: () => scena(g.scena, g.segna),
    altobasso: () => h('div', { class: 'sf-uscite' }, g.usciti.map((n) => carta(n))),
  }[sfida.id]?.();
  const testo = { canticchia: 'La canzone era', immagine: '', bandiera: '', altobasso: 'I numeri usciti' }[sfida.id] ?? g.testo;
  const el = tvPage('sf-svelata',
    h('section', { class: `sf-lato sf-lato--${sfida.id}` },
      h('p', { class: 'sf-conta' }, `${state.round}/${state.total} · ${sfida.titolo}`),
      g.annullata ? h('p', { class: 'sf-istruzione' }, `${g.annullata} Sfida annullata, nessun punto.`) : [
        sopra,
        testo && h('p', { class: 'sf-era' }, testo),
        grande,
        g.storia && h('p', { class: 'sf-storia' }, g.storia),
        g.storia && h('p', { class: 'sf-fonte' }, 'Fonte: Wikipedia'),
        g.credito && h('p', { class: 'sf-fonte' }, `Foto: ${g.credito.autore}, ${g.credito.licenza}, Wikimedia Commons`),
      ]),
    h('section', { class: 'sf-tabella' }, rows, nota));
  queueMicrotask(() => sounds.reveal());
  return {
    el,
    update(s) {
      const list = s.players.filter((p) => p.online || p.total > 0 || p.roundPoints !== null).sort((a, b) => b.total - a.total || (b.roundPoints ?? -1) - (a.roundPoints ?? -1));
      rows.style.setProperty('--n', Math.max(5, list.length));
      fill(rows, list.map((p) => h('li', { class: `sf-riga${p.roundPoints > 0 ? ' is-su' : ''}` },
        h('span', { class: 'sf-riga__pos' }, `${list.findIndex((q) => q.total === p.total) + 1}°`),
        h('span', { class: 'written is-name sf-riga__nome' }, p.name),
        h('span', { class: 'sf-riga__detto' }, detto(s, p)),
        h('span', { class: 'red' }, p.roundPoints === null ? '' : `+${p.roundPoints}`),
        h('span', { class: 'red sf-riga__tot' }, String(p.total)))));
      nota.textContent = s.hold ? 'Pausa: il master fa ripartire il gioco.' : s.last ? 'Tra poco il vincitore.' : 'La prossima sfida parte da sola.';
    },
  };
}

function detto(s, p) {
  if (s.gioco.annullata) return '';
  if (p.id === s.canta) return 'cantava';
  if (p.giri) return p.roundPoints === null ? '' : pallini(p.giri);
  if (p.answer === null) return p.roundPoints === null ? '' : '—';
  if (s.sfida.id === 'stima') return numero(p.answer);
  // Chi ha indovinato ha dato la risposta scritta qui accanto: basta il segno.
  return p.answer === s.gioco.giusta ? '✓' : p.answer.split(' — ')[0];
}
