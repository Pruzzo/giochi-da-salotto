import { h, fill } from '/js/kit/dom.js';
import { coverTv, tvPage } from '/js/kit/ui.js';
import { stars, tally } from '/js/kit/stars.js';
import { sounds } from './audio.js';
import { order, outcome, rules } from './phone.js';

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
  const table = h('ol', { class: 'hunt' });
  const wish = h('p', { class: 'hunt__list' });
  const el = tvPage('hunt-page',
    h('header', { class: 'hunt__head' },
      h('h1', { class: 'say' }, 'Babbo Natale si è perso'),
      wish),
    table);
  const seen = new Map(); // id -> { found, stage } per i suoni

  return {
    el,
    update(s) {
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
      table.style.setProperty('--n', Math.max(rows.length, 1));
      fill(table,
        h('li', { class: 'hunt__row hunt__row--head' },
          h('span', {}), h('span', {}, 'Monete'), h('span', {}, 'Regali'), h('span', {}, 'Turno'), h('span', {}, 'Dove')),
        rows.map((p) => h('li', { class: `hunt__row${p.stage === 'done' ? ' is-done' : ''}${p.online ? '' : ' is-away'}` },
          h('span', { class: 'written is-name hunt__name' }, p.name, stars(p.wins)),
          h('span', { class: 'hunt__money' }, String(p.money)),
          h('span', { class: 'hunt__gifts', 'aria-label': `${p.found.length} regali su ${s.list.length}` },
            s.list.map((g) => h('span', { class: `gift${p.found.includes(g.id) ? ' is-got' : ''}`, title: g.name }))),
          h('span', { class: 'hunt__turn' }, String(p.turn)),
          h('span', { class: 'hunt__where red' },
            p.stage === 'done' ? `trovato! ${p.rank}°` : p.stage === 'houses' ? `cerca a ${p.city}` : p.city))));
    },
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
        h('span', { class: 'written is-name' }, p.name),
        h('span', { class: 'red' }, outcome(p, s.list.length)))));
    },
  };
}
