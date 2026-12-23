import { art } from '/js/kit/art.js';
import { fill, h } from '/js/kit/dom.js';
import { face, levelName, limitName, shelves } from '/js/kit/shelves.js';
import { page, rosterItems } from '/js/kit/ui.js';

export function phoneView(state, ctx) {
  return state.phase === 'chosen' ? chosen() : choosing(state, ctx);
}

/** Una riga per gioco: toccarla è il voto, toccarne un'altra lo sposta. */
function gameRow(game, act) {
  const info = h('span', { class: 'switch__info' });
  const votes = h('span', { class: 'pick__votes' });
  const el = h('button', { class: 'switch__game pick', type: 'button', onClick: () => act('choose', { gameId: game.id }) },
    art(game.id),
    h('span', { class: 'switch__text' },
      h('span', { class: 'switch__title' }, game.title),
      info,
      h('span', { class: 'pick__desc' }, `${game.tagline} ${game.description}`),
      votes),
    h('span', { class: 'pick__side' },
      h('span', { class: 'switch__face' }, face(game.testa)),
      h('span', { class: 'pick__mark', 'aria-hidden': 'true' }, 'Scelto')));
  return {
    id: game.id,
    el,
    update(g, choice) {
      el.disabled = Boolean(g.blocked);
      el.setAttribute('aria-pressed', String(g.id === choice && !g.blocked));
      info.textContent = g.blocked ?? [levelName(g.testa), limitName(g), g.alpha && 'Alpha'].filter(Boolean).join(' · ');
      const n = g.voters.length;
      votes.hidden = !n;
      votes.textContent = `${n === 1 ? '1 voto' : `${n} voti`}: ${g.voters.join(', ')}`;
    },
  };
}

function choosing(state, { act, leave }) {
  const status = h('p', { class: 'note' });
  const notice = h('p', { class: 'error', role: 'status' });
  const claim = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('claimAdmin') }, 'Diventa master');
  const roster = h('ul', { class: 'roster' });
  const mine = h('p', { class: 'pick__mine', role: 'status' });
  const close = state.you.isAdmin && h('button', { class: 'btn btn--red btn--wide', onClick: () => act('close') }, 'Gioca al più votato');
  const rows = [];
  const list = shelves(state.options).map((s) => h('section', { class: 'switch__list', 'data-shelf': s.id },
    h('h2', { class: 'switch__shelf' }, s.title, s.note && h('small', {}, ` (${s.note.toLowerCase()})`)),
    s.games.map((g) => {
      const row = gameRow(g, act);
      rows.push(row);
      return row.el;
    })));

  const el = page('lobby',
    h('header', { class: 'phone-head' },
      h('h1', { class: 'hello' }, `Ciao ${state.you.name}!`),
      h('button', { class: 'link', onClick: leave }, 'Esci')),
    notice, status, claim,
    h('div', { class: 'picks' }, list),
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Giocatori'), roster),
    h('div', { class: 'dock' }, mine, close));

  return {
    el,
    update(s) {
      const admin = s.players.find((p) => p.isAdmin);
      notice.hidden = !s.notice;
      notice.textContent = s.notice ?? '';
      status.textContent = s.you.isAdmin ? 'Tocca il gioco che vuoi. Quando avete scelto tutti, fai partire il più votato.'
        : s.adminOnline ? `Tocca il gioco che vuoi. ${admin.name} fa partire il più votato quando ci siete tutti.`
          : 'Tocca il gioco che vuoi. Serve un master per partire.';
      claim.hidden = s.you.isAdmin || s.adminOnline;
      for (const row of rows) row.update(s.options.find((g) => g.id === row.id), s.you.choice);
      fill(roster, rosterItems(s, act));
      const choice = s.options.find((g) => g.id === s.you.choice);
      const count = `${s.voted === 1 ? 'Ha' : 'Hanno'} scelto ${s.voted} su ${s.players.length}.`;
      fill(mine,
        h('strong', {}, !choice ? 'Non hai ancora scelto.' : choice.blocked ? `${choice.title} ora non si può giocare: scegline un altro.` : `La tua scelta: ${choice.title}`),
        count);
      if (close) close.disabled = !s.voted;
    },
  };
}

function chosen() {
  const body = h('div', { class: 'chosen' });
  return {
    el: page('center', body),
    update(s) {
      fill(body, chosenCard(s.result), h('p', { class: 'note' }, 'Resta qui: tra poco si parte.'));
    },
  };
}

/** Il gioco scelto, uguale su telefono e TV. */
export function chosenCard({ id, title, shelf, votes, total, tied }) {
  return [
    h('p', { class: 'chosen__lead' }, 'Si gioca a'),
    h('div', { class: 'chosen__art', 'data-shelf': shelf }, art(id)),
    h('h1', { class: 'shout chosen__title' }, title),
    h('p', { class: 'chosen__why' }, tied.length
      ? `Pari tra ${tied.slice(0, -1).join(', ')} e ${tied.at(-1)}: ha deciso la sorte.`
      : `${votes === 1 ? '1 voto' : `${votes} voti`} su ${total}.`),
  ];
}
