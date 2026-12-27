import { art } from '/js/kit/art.js';
import { fill, h } from '/js/kit/dom.js';
import { shelves } from '/js/kit/shelves.js';
import { tvPage } from '/js/kit/ui.js';
import { chosenCard } from './phone.js';

export function tvView(state) {
  return state.phase === 'chosen' ? chosen() : choosing(state);
}

const SHOWN = 2; // i nomi scritti per intero su una tessera; gli altri si contano
const names = (voters) => voters.slice(0, SHOWN).join(', ') + (voters.length > SHOWN ? ` +${voters.length - SHOWN}` : '');

/** Sulla tessera il motivo sta in due parole: «Da 7 in su», «Serve un numero pari». Per esteso si legge sul telefono. */
function why(blocked) {
  const min = blocked.match(/almeno (\d+)/)?.[1];
  return min ? `Da ${min} in su` : blocked.replace(/^[^:]*: (.)/, (_, c) => c.toUpperCase()).replace(/\.$/, '');
}

/** Tutti i giochi sempre in vista e sempre allo stesso posto: si muovono solo i voti. */
function choosing(state) {
  const tiles = shelves(state.options).flatMap((s) => s.games).map((game) => {
    const count = h('span', { class: 'tile-vote__count' });
    const who = h('span', { class: 'tile-vote__who' });
    const el = h('li', { class: 'tile-vote', 'data-shelf': game.shelf },
      art(game.id), h('span', { class: 'tile-vote__title' }, game.title), count, who);
    return { id: game.id, el, count, who };
  });
  const missing = h('p', { class: 'vote-side__names' });
  const missingTitle = h('h2', { class: 'vote-side__title' });
  const url = h('p', { class: 'cover__url' });
  const say = h('p', { class: 'vote-head__say' });
  const el = tvPage('vote',
    h('header', { class: 'vote-head' }, h('h1', { class: 'vote-head__title' }, 'A cosa giochiamo?'), say),
    h('ul', { class: 'vote-grid' }, tiles.map((t) => t.el)),
    h('aside', { class: 'vote-side' },
      h('img', { class: 'qr', src: '/qr.svg', alt: 'QR code per entrare e scegliere' }),
      h('p', { class: 'cover__scan' }, 'Inquadra per scegliere'),
      url, missingTitle, missing));
  return {
    el,
    update(s) {
      const admin = s.players.find((p) => p.isAdmin);
      const top = Math.max(1, ...s.options.map((g) => g.voters.length));
      for (const t of tiles) {
        const g = s.options.find((o) => o.id === t.id);
        const n = g.voters.length;
        t.el.classList.toggle('is-off', Boolean(g.blocked));
        t.el.classList.toggle('is-top', n === top);
        t.count.hidden = !n;
        if (t.count.textContent !== String(n)) fill(t.count, h('span', { class: 'tile-vote__n' }, String(n)));
        t.who.textContent = g.blocked ? why(g.blocked) : names(g.voters);
      }
      url.textContent = s.joinUrl.replace(/^https?:\/\//, '');
      say.textContent = s.notice ?? (!s.players.length ? 'Inquadra il codice, scrivi il tuo nome e scegli.'
        : !s.adminOnline ? 'Serve un master per partire.'
          : `${admin.name} fa partire il più votato quando avete scelto tutti.`);
      const late = s.players.filter((p) => !p.chosen).map((p) => p.name);
      missingTitle.textContent = !s.players.length ? '' : late.length ? 'Chi manca' : 'Avete scelto tutti';
      missing.textContent = late.join(', ');
    },
  };
}

function chosen() {
  const body = h('div', { class: 'chosen' });
  return { el: tvPage('vote-chosen', body), update(s) { fill(body, chosenCard(s.result)); } };
}
