import { h, fill } from '/js/kit/dom.js';
import { coverTv, tvPage } from '/js/kit/ui.js';
import { stars, tally } from '/js/kit/stars.js';
import { COLORS, routeMap } from './mappa.js';
import { sounds } from './audio.js';
import { about, clock, km } from './testo.js';

export function tvView(state) {
  const views = { lobby, countdown, drive, reveal, final };
  return views[state.phase](state);
}

const colorOf = (s) => new Map(s.players.map((p, i) => [p.id, COLORS[i % COLORS.length]]));

function lobby() {
  return coverTv({
    title: 'Cronoscalata',
    subject: { label: 'La strada', text: (s) => `${about(s.track)} Gioco in versione alpha.` },
    cta: (admin) => `${admin} fa partire il primo giro quando ci siete tutti.`,
  });
}

// ---------- Conto alla rovescia ----------

function countdown(state) {
  const n = h('p', { class: 'countdown__n' });
  const el = tvPage('countdown',
    h('div', { class: 'countdown__map' }, routeMap(state.track)),
    h('div', { class: 'countdown__side' },
      h('h1', { class: 'say countdown__say' }, state.track.nome),
      h('p', { class: 'pencil countdown__note' }, about(state.track)),
      n,
      h('p', { class: 'say countdown__say' }, 'Si guida dal telefono.')));
  let endsAt = 0;
  let shown = null;
  const paint = () => {
    const k = Math.max(1, Math.ceil((endsAt - performance.now()) / 1000));
    if (k !== shown) { shown = k; n.textContent = String(k); sounds.beat(); }
  };
  const handle = setInterval(paint, 100);
  return { el, update(s) { endsAt = performance.now() + (s.remainingMs ?? 0); paint(); }, destroy: () => clearInterval(handle) };
}

// ---------- In salita ----------

function drive(state) {
  const watch = h('p', { class: 'race-head__clock' });
  const board = h('ol', { class: 'climb-board' });
  const mapBox = h('div', { class: 'climb__map' });
  const el = tvPage('climb',
    mapBox,
    h('section', { class: 'climb__side' },
      h('header', { class: 'race-head' },
        h('div', { class: 'race-head__text' },
          h('h1', { class: 'say race-head__say' }, state.track.nome),
          h('p', { class: 'pencil race-head__note' }, `${km(state.track.lunghezza)} e ${state.track.dislivello} metri di salita.`)),
        watch),
      board));
  let base = performance.now() - (state.elapsedMs ?? 0);
  let arrived = 0;
  const tick = setInterval(() => { watch.textContent = clock(performance.now() - base).slice(0, -2); }, 250);
  return {
    el,
    update(s) {
      base = performance.now() - (s.elapsedMs ?? 0);
      const color = colorOf(s);
      const racers = s.players.filter((p) => p.racing);
      const done = racers.filter((p) => p.doneMs !== null).length;
      if (done > arrived) sounds.finish();
      arrived = done;
      fill(mapBox, routeMap(s.track, racers.map((p) => ({ color: color.get(p.id), s: p.s })), 'La strada con la posizione di ognuno'));
      const order = [...racers].sort((a, b) => (a.doneMs ?? Infinity) - (b.doneMs ?? Infinity) || b.s - a.s);
      board.style.setProperty('--n', Math.max(order.length, 1));
      fill(board, order.map((p) => {
        const out = p.doneMs !== null;
        return h('li', { class: `climber${out ? ' is-done' : ''}${p.online ? '' : ' is-away'}` },
          h('span', { class: 'written is-name climber__name' }, h('span', { class: 'trail-dot', style: { background: color.get(p.id) } }), p.name),
          h('span', { class: 'climber__bar', style: { '--f': Math.min(1, p.s / s.track.lunghezza).toFixed(3) } }),
          h('span', { class: 'climber__time' }, out ? clock(p.doneMs) : p.online ? `${Math.round(100 * p.s / s.track.lunghezza)}%` : 'assente'));
      }));
    },
    destroy: () => clearInterval(tick),
  };
}

// ---------- Fine giro ----------

function reveal(state) {
  const say = h('h1', { class: 'say score__say' });
  const table = h('div', { class: 'score__table' });
  const el = tvPage('score',
    h('section', { class: 'score__main' }, say, table,
      h('p', { class: 'pencil score__note' }, 'In classifica conta il tempo migliore di ognuno.')),
    h('section', { class: 'score__map' }, routeMap(state.track)));
  requestAnimationFrame(() => sounds.reveal());
  let drawn = '';
  return {
    el,
    update(s) {
      // le righe si scrivono una volta: ridisegnarle a ogni aggiornamento rifarebbe l'animazione
      const key = JSON.stringify(s.players.map((p) => [p.id, p.name, p.best, p.place, p.result?.timeMs]));
      if (key === drawn) return;
      drawn = key;
      const color = colorOf(s);
      const lap = s.players.filter((p) => p.result?.place === 1).map((p) => p.name);
      say.textContent = !lap.length ? `Giro ${s.round}: nessuno è arrivato in cima`
        : lap.length > 1 ? `Giro ${s.round}: pari merito tra ${lap.join(' e ')}!` : `Giro ${s.round}: il più veloce è ${lap[0]}!`;
      const rows = [...s.players].filter((p) => p.best !== null || p.result).sort((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity));
      table.style.setProperty('--n', Math.max(rows.length, 1));
      fill(table,
        h('div', { class: 'score-row score-row--head' }, h('span', {}), h('span', {}, 'Nome'), h('span', {}, 'Questo giro'), h('span', {}, 'Migliore')),
        rows.map((p, i) => h('div', { class: 'score-row reveal', style: { '--i': i } },
          h('span', { class: 'pencil' }, p.place ? `${p.place}°` : '—'),
          h('span', { class: 'written is-name' }, h('span', { class: 'trail-dot', style: { background: color.get(p.id) } }), p.name),
          h('span', {}, p.result?.timeMs != null ? clock(p.result.timeMs) : '—'),
          h('span', { class: 'red' }, p.best !== null ? clock(p.best) : '—'))));
    },
  };
}

// ---------- Fine partita ----------

function final() {
  const list = h('ol', { class: 'pagella' });
  const lead = h('h1', { class: 'winner' });
  const prize = h('p', { class: 'end__prize' });
  const side = h('aside', { class: 'end__tally' });
  const el = tvPage('end', h('div', { class: 'end__main' }, lead, prize, list), side);
  let first = true; // le stelline nuove si attaccano una volta sola
  let drawn = '';
  return {
    el,
    update(s) {
      const key = JSON.stringify([s.players.map((p) => [p.id, p.name, p.best, p.place, p.wonNow]), s.session]);
      if (key === drawn) return;
      drawn = key;
      const won = s.players.filter((p) => p.wonNow);
      prize.hidden = !won.length;
      fill(prize, stars(1), won.length > 1 ? 'Una stella a testa per stasera' : 'Una stella in più per stasera');
      side.hidden = !s.session;
      if (s.session) fill(side, tally(s.session, { fresh: first }));
      first = false;
      const sorted = [...s.players].sort((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity));
      const winners = sorted.filter((p) => p.place === 1).map((p) => p.name);
      lead.textContent = !winners.length ? 'Nessuno è arrivato in cima' : winners.length > 1 ? `Pari merito: ${winners.join(' e ')}!` : `Ha vinto ${winners[0]}!`;
      list.style.setProperty('--n', Math.max(sorted.length, 1));
      fill(list, sorted.map((p, i) => h('li', { class: `pagella__row${p.place === 1 ? ' is-top' : ''}`, style: { '--i': i } },
        h('span', { class: 'pagella__pos' }, p.place ? `${p.place}°` : '—'),
        h('span', { class: 'written is-name' }, p.name),
        h('span', { class: 'red' }, p.best !== null ? clock(p.best) : '—'))));
    },
  };
}
