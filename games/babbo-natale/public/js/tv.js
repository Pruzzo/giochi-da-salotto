import { h, fill } from '/js/kit/dom.js';
import { coverTv, tvPage } from '/js/kit/ui.js';
import { stars, tally } from '/js/kit/stars.js';
import { sounds } from './audio.js';
import { PRICE_NEWS, breakdown, order, outcome, priceRows, rules } from './phone.js';
import { createTimer } from '/js/kit/timer.js';

export function tvView(state) {
  if (state.phase === 'lobby') {
    return coverTv({
      title: 'Babbo Natale si è perso',
      subject: { label: 'Regole', text: rules },
      cta: (admin) => `Quando siete tutti, ${admin} fa partire la caccia ai regali.`,
    });
  }
  return state.phase === 'final' ? final(state) : race(state);
}

// ---------- La gara: monete e regali di ognuno ----------

function race(state) {
  const timer = createTimer({ onTick: (sec) => { if (sec > 0 && sec <= 5) sounds.hurry(); } });
  const table = h('ol', { class: 'hunt' });
  const wish = h('p', { class: 'hunt__list' });
  const turnEl = h('p', { class: 'hunt__turn-no' });
  // Le offerte restano sempre sulla TV; quando cambiano il pannello lo dice.
  const deals = h('div', { class: 'deals__list' });
  const dealsHead = h('h2', { class: 'deals__title' });
  const dealsNote = h('p', { class: 'deals__note' });
  const side = h('aside', { class: 'deals' }, dealsHead, dealsNote, deals);
  const el = tvPage('hunt-page',
    h('header', { class: 'hunt__head' },
      h('div', { class: 'hunt__top' }, h('h1', { class: 'say' }, 'Babbo Natale si è perso'), turnEl),
      wish, timer.el),
    h('div', { class: 'hunt__body' }, table, side));
  const seen = new Map(); // id -> { found, stage } per i suoni
  let turn = state.turn;
  let newsTimer = 0;

  return {
    el,
    update(s) {
      if (s.remainingMs !== null) timer.sync(s.remainingMs, s.turnSec * 1000);
      turnEl.textContent = `Turno ${s.turn}`;
      if (s.turn !== turn) {
        turn = s.turn;
        sounds.arrive();
        if (s.pricesChanged) {
          sounds.news();
          side.classList.remove('is-new');
          void side.offsetWidth; // riparte l'animazione
          side.classList.add('is-new');
          clearTimeout(newsTimer);
          newsTimer = setTimeout(() => side.classList.remove('is-new'), 8000);
        }
      }
      const fresh = side.classList.contains('is-new');
      dealsHead.textContent = fresh ? PRICE_NEWS.title : 'Le offerte';
      dealsNote.textContent = s.pricesChangeIn === 1 ? 'Cambiano al prossimo turno.' : `Cambiano tra ${s.pricesChangeIn} turni.`;
      if (deals.dataset.period !== String(s.period)) {
        deals.dataset.period = String(s.period);
        fill(deals, priceRows(s.priceNews));
      }
      fill(wish, h('span', { class: 'pencil' }, 'La lista: '), s.list.map((g) => g.name).join(', '));
      const rows = order(s.players);
      for (const p of rows) {
        const before = seen.get(p.id);
        if (before) {
          if (p.stage === 'done' && before.stage !== 'done') sounds.found();
          else if (p.stage === 'houses' && before.stage === 'market') sounds.houses();
          else if (p.found.length > before.found) sounds.gift();
        }
        seen.set(p.id, { found: p.found.length, stage: p.stage });
      }
      const where = (p) => (p.stage === 'done' ? `trovato! ${p.rank}°`
        : p.travelling ? `→ ${p.travelling}`
          : p.stage === 'houses' ? `cerca a ${p.city}` : p.city);
      table.style.setProperty('--n', Math.max(rows.length, 1));
      fill(table,
        h('li', { class: 'hunt__row hunt__row--head' },
          h('span', {}), h('span', {}, 'Monete'), h('span', {}, 'Regali')),
        rows.map((p) => h('li', { class: `hunt__row${p.stage === 'done' ? ' is-done' : ''}${p.acted ? ' is-away' : ''}${p.online ? '' : ' is-off'}` },
          h('span', { class: 'hunt__who' },
            h('span', { class: 'written is-name hunt__name' }, p.name, stars(p.wins)),
            h('span', { class: 'hunt__where red' }, where(p))),
          h('span', { class: 'hunt__money' }, String(p.money)),
          h('span', { class: 'hunt__gifts', 'aria-label': `${p.found.length} regali su ${s.list.length}` },
            s.list.map((g) => h('span', { class: `gift${p.found.includes(g.id) ? ' is-got' : ''}`, title: g.name }))))));
    },
    destroy: () => { timer.destroy(); clearTimeout(newsTimer); },
  };
}

// ---------- Fine partita ----------

function final() {
  const list = h('ol', { class: 'pagella' });
  const lead = h('h1', { class: 'winner' });
  const where = h('p', { class: 'end__prize' });
  const side = h('aside', { class: 'end__tally' });
  const el = tvPage('end', h('div', { class: 'end__main' }, lead, where, list), side);
  let first = true;
  return {
    el,
    update(s) {
      const rows = order(s.players);
      const winner = rows[0]?.stage === 'done' ? rows[0] : null;
      lead.textContent = winner ? `Ha vinto ${winner.name}!` : 'Nessuno l\'ha trovato';
      where.textContent = s.babbo ? `Babbo Natale si era perso a ${s.babbo.city}.` : '';
      side.hidden = !s.session;
      if (s.session) fill(side, tally(s.session, { fresh: first }));
      first = false;
      list.style.setProperty('--n', Math.max(rows.length, 1));
      fill(list, rows.map((p, i) => h('li', { class: `pagella__row${i === 0 && winner ? ' is-top' : ''}`, style: { '--i': i } },
        h('span', { class: 'pagella__pos' }, p.stage === 'done' ? `${p.place}°` : '–'),
        h('span', { class: 'pagella__who' }, h('span', { class: 'written is-name' }, p.name), h('small', { class: 'pencil pagella__why' }, breakdown(p))),
        h('span', { class: 'red' }, outcome(p, s.list.length)))));
    },
  };
}
