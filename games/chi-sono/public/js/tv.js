import { h, fill } from '/js/kit/dom.js';
import { stars, tally } from '/js/kit/stars.js';
import { coverTv, tvPage } from '/js/kit/ui.js';
import { sounds } from './audio.js';
import { nameOf, note, seated, standings } from './common.js';

export function tvView(state) {
  return { lobby, write, play, final }[state.phase](state);
}

function lobby() {
  return coverTv({
    title: 'Chi sono?',
    subject: { label: 'Regole', text: () => 'Un personaggio per chi vi siede dopo, poi una domanda a testa per turno' },
    cta: (admin) => `${admin} dà il via quando siete tutti.`,
  });
}

// ---------- Si scrive ----------

function write() {
  const list = h('ul', { class: 'cs-seats' });
  const tally = h('p', { class: 'pencil cs-count' });
  let before = null;
  const el = tvPage('play cs-play',
    h('div', { class: 'play-top' }, h('h1', { class: 'say cs-top' }, 'Scrivete un personaggio')),
    h('section', { class: 'play-side' },
      h('p', { class: 'side-note' }, 'Vero o inventato, basta che lo conoscano tutti.'),
      h('p', { class: 'side-note' }, 'Passa a chi viene dopo di voi. Dall’ultimo torna al primo.'),
      tally),
    h('section', { class: 'play-board' }, list));
  return {
    el,
    update(s) {
      const seats = seated(s);
      const done = seats.filter((p) => p.done).length;
      if (before !== null && done > before) sounds.done();
      before = done;
      list.style.setProperty('--rows', Math.ceil(seats.length / 2));
      fill(list, seats.map((p) => h('li', { class: `cs-seat${p.online ? '' : ' is-away'}` },
        note(p.done ? '✓' : ''), h('span', { class: 'written is-name' }, p.name))));
      tally.textContent = `Hanno finito in ${done} su ${seats.length}`;
    },
  };
}

// ---------- Si indovina ----------

/** La TV la vede anche chi deve indovinare: qui ci sono solo i personaggi già scoperti. */
function play(state) {
  const who = h('p', { class: 'cs-speaker' });
  const last = h('p', { class: 'cs-last' });
  const list = h('ol', { class: 'cs-table' });
  const el = tvPage('play cs-play cs-play--ask',
    h('div', { class: 'play-top' }, h('h1', { class: 'say cs-top' }, 'Una domanda a testa per turno')),
    h('section', { class: 'cs-now' }, h('p', { class: 'cs-lap' }, 'Tocca a'), who, last),
    h('section', { class: 'cs-board' }, list));
  let turn = null;
  let arrived = state.arrivals.length;
  return {
    el,
    update(s) {
      if (s.arrivals.length > arrived) sounds.guessed();
      else if (s.turn !== turn) sounds.turn();
      turn = s.turn;
      arrived = s.arrivals.length;
      const name = nameOf(s, s.current);
      who.textContent = name;
      who.style.setProperty('--len', Math.max(6, name.length));
      const latest = s.players.find((p) => p.place === arrived);
      last.textContent = latest ? `${latest.name} era ${latest.character}.` : 'Si risponde sì o no. Se indovina, lo segna uno degli altri dal telefono.';
      // In ordine di posto: chi viene dopo è la riga sotto.
      const seats = seated(s);
      list.style.setProperty('--n', Math.max(6, seats.length));
      fill(list, seats.map((p) => h('li', { class: `cs-line${p.id === s.current ? ' is-now' : ''}${p.online ? '' : ' is-away'}` },
        note(p.place ? `${p.place}°` : ''),
        h('span', { class: 'written is-name' }, p.name),
        h('span', { class: 'cs-line__who', style: { '--len': Math.max(8, p.character?.length ?? 0) } }, p.character ?? ''))));
    },
  };
}

// ---------- Fine partita ----------

function final() {
  const lead = h('h1', { class: 'winner cs-winner' });
  const prize = h('p', { class: 'end__prize' }, stars(1), 'Una stella in più per stasera');
  const list = h('ol', { class: 'pagella cs-pagella' });
  const side = h('aside', { class: 'end__tally' });
  const el = tvPage('end', h('div', { class: 'end__main' }, lead, prize, list), side);
  let first = true; // le stelle nuove si attaccano una volta sola, non a ogni aggiornamento
  return {
    el,
    update(s) {
      const rows = standings(s);
      const winner = s.players.find((p) => p.place === 1);
      lead.textContent = winner ? `Ha vinto ${winner.name}!` : 'Partita finita';
      lead.style.setProperty('--len', Math.max(16, lead.textContent.length));
      prize.hidden = !s.players.some((p) => p.wonNow);
      side.hidden = !s.session;
      if (s.session) fill(side, tally(s.session, { fresh: first }));
      first = false;
      list.style.setProperty('--n', Math.max(rows.length, 1));
      fill(list, rows.map((p, i) => h('li', { class: `pagella__row${p.place === 1 ? ' is-top' : ''}`, style: { '--i': i } },
        h('span', { class: 'pagella__pos' }, p.place ? `${p.place}°` : '–'),
        h('span', { class: 'written is-name' }, p.name),
        p.character ? h('span', { class: 'red cs-pagella__who' }, p.character) : h('span', { class: 'pencil cs-pagella__who' }, 'non ha indovinato'))));
    },
  };
}
