import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { coverTv, finalTv, tvPage } from '/js/kit/ui.js';
import { sounds } from './audio.js';
import { createValue, letterRow, rules, TITLE } from './common.js';

export function tvView(state) {
  const views = { lobby, play, between, final: finalTv };
  return views[state.phase](state);
}

function lobby() {
  return coverTv({
    title: TITLE,
    subject: { label: 'Si gioca', text: rules },
    cta: (admin) => `Quando ci siete tutti, ${admin} dà il via.`,
  });
}

/** Le sette parole, dall'alto in basso. */
function drawChain(el, s) {
  fill(el, s.chain.map((link, i) => {
    const now = s.phase === 'play' && s.stage !== 'intro' && i === s.current;
    const cls = `link-row${now ? ' is-now' : ''}${now && s.stage === 'reveal' ? ' is-fresh' : ''}${link.word ? '' : ' is-covered'}`;
    return h('li', { class: cls },
      link.word || link.letters
        ? letterRow(link.letters ?? [...link.word])
        : h('span', { class: 'link-row__blank', 'aria-label': 'Parola coperta' }, '?'));
  }));
}

function play(state) {
  const chain = h('ol', { class: 'chain' });
  let guessing = false;
  const timer = createTimer({ onTick: (sec) => { if (guessing && sec > 0 && sec <= 5) sounds.hurry(); } });
  const value = createValue();
  const say = h('p', { class: 'say chain-say' });
  const list = h('ul', { class: 'takers' });
  const el = tvPage('chain-play',
    h('div', { class: 'play-top' }, h('p', { class: 'chain-count' }, `Catena ${state.round} di ${state.count}`), timer.el),
    chain,
    h('section', { class: 'chain-side' }, h('div', { class: 'chain-now' }, value.el, say), list));
  let drawn = '';
  let before = { stage: null, taken: 0, open: 0 };

  return {
    el,
    update(s) {
      guessing = s.stage === 'guess';
      timer.el.classList.toggle('is-off', !guessing);
      if (guessing) { timer.sync(s.remainingMs, s.wordMs); value.sync(s.remainingMs, s.wordMs); }
      value.el.hidden = !guessing;

      const key = JSON.stringify([s.chain, s.stage]);
      if (key !== drawn) { drawn = key; drawChain(chain, s); }

      const taken = s.players.filter((p) => p.points).length;
      const open = s.chain[s.current]?.letters?.filter(Boolean).length ?? 0;
      if (s.stage === 'reveal' && before.stage === 'guess') sounds.reveal();
      else if (guessing && before.stage === 'guess' && taken > before.taken) sounds.taken();
      else if (guessing && before.stage === 'guess' && open > before.open) sounds.letter();
      before = { stage: s.stage, taken, open };

      say.textContent = s.stage === 'intro' ? 'Trovatele: ognuna è legata a quella sopra e a quella sotto.'
        : guessing ? ''
          : taken === 0 ? 'Non l’ha presa nessuno.'
            : s.players.length === 1 ? 'Presa!'
              : taken === 1 ? 'L’ha presa uno solo!' : `L’avete presa in ${taken}.`;
      say.hidden = !say.textContent;

      list.style.setProperty('--n', Math.max(s.players.length, 1));
      // Mentre si indovina la fila resta ferma; i punti si vedono accanto a chi ha preso la parola.
      fill(list, s.players.map((p) => h('li', { class: `taker${p.points ? ' is-in' : ''}${p.online ? '' : ' is-away'}` },
        h('span', { class: 'written is-name taker__name' }, p.name),
        p.points ? h('span', { class: 'red taker__pts' }, `+${p.points}`)
          : h('span', { class: 'taker__note' }, guessing && p.tried ? 'ci prova' : ''),
        h('span', { class: 'taker__total' }, String(p.total)))));
    },
    destroy() { timer.destroy(); value.destroy(); },
  };
}

// ---------- Tra una catena e l'altra ----------

function between(state) {
  const chain = h('ol', { class: 'chain' });
  const list = h('ol', { class: 'takers takers--rank' });
  const last = state.round >= state.count;
  const el = tvPage('chain-play chain-between',
    h('div', { class: 'play-top' }, h('h1', { class: 'say' }, last ? 'Ultima catena finita' : `Catena ${state.round} di ${state.count} finita`)),
    chain,
    h('section', { class: 'chain-side' }, h('p', { class: 'chain-head' }, h('span', {}, 'Classifica'), h('span', { class: 'red' }, 'Catena'), h('span', {}, 'Totale')), list,
      h('p', { class: 'chain-next' })));
  drawChain(chain, state);
  return {
    el,
    update(s) {
      const order = [...s.players].sort((a, b) => b.total - a.total);
      list.style.setProperty('--n', Math.max(order.length, 1));
      fill(list, order.map((p) => h('li', { class: `taker${p.online ? '' : ' is-away'}` },
        h('span', { class: 'written is-name taker__name' }, p.name),
        h('span', { class: 'red taker__pts' }, `+${p.chainPoints}`),
        h('span', { class: 'taker__total' }, String(p.total)))));
      const admin = s.players.find((p) => p.isAdmin);
      el.querySelector('.chain-next').textContent = !s.adminOnline ? 'Serve un master per andare avanti.'
        : last ? `${admin.name} svela chi ha vinto.` : `${admin.name} fa partire la prossima.`;
    },
  };
}

