import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { coverTv, finalTv, tvPage } from '/js/kit/ui.js';
import { sounds } from './audio.js';
import { livePaper } from './canvas.js';
import { blanks, drawerAway, nameOf, rules, TITLE, voidLine } from './common.js';

export function tvView(state, ctx) {
  const views = { lobby, pick, draw, reveal, final: finalTv };
  return views[state.phase](state, ctx);
}

function lobby() {
  return coverTv({
    title: TITLE,
    subject: { label: 'Regole', text: rules },
    cta: (admin) => `${admin} dà il via quando siete tutti.`,
  });
}

const lapLine = (s) => (s.laps > 1 ? `Giro ${s.lap} di ${s.laps}` : null);
const awayLine = (s) => (drawerAway(s) ? `${nameOf(s, s.drawer)} ha perso la connessione. Il master può saltare il turno.` : '');

// ---------- Si sceglie la parola ----------

function pick(state) {
  const timer = createTimer();
  const name = nameOf(state, state.drawer);
  const say = h('p', { class: 'choose__under' });
  const el = tvPage('choose dis-pick',
    h('div', { class: 'dis-pick__time' }, timer.el),
    lapLine(state) && h('p', { class: 'choose__under' }, lapLine(state)),
    h('p', { class: 'choose__say' }, 'Adesso disegna'),
    h('h1', { class: 'dis-name', style: { '--len': Math.max(6, name.length) } }, name),
    say);
  queueMicrotask(() => sounds.turn());
  return {
    el,
    update(s) {
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      say.textContent = awayLine(s) || 'Sta scegliendo la parola. Voi tenete pronto il telefono.';
    },
    destroy: () => timer.destroy(),
  };
}

// ---------- Il disegno ----------

function draw(state, { socket }) {
  const timer = createTimer({ onTick: (sec) => { if (sec > 0 && sec <= 10) sounds.hurry(); } });
  const paper = livePaper(socket, state.round, `Il disegno di ${nameOf(state, state.drawer)}`);
  const list = h('ul', { class: 'dis-list' });
  const hint = h('p', { class: 'dis-tvhint' });
  const away = h('p', { class: 'side-note red' });
  const el = tvPage('dis-tv',
    h('section', { class: 'dis-tv__sheet' }, paper.el),
    h('section', { class: 'dis-tv__side' },
      timer.el,
      h('h1', { class: 'say dis-tv__say' }, `Cosa disegna ${nameOf(state, state.drawer)}?`),
      hint, away, list));
  let count = null;
  let hinted = null;
  return {
    el,
    update(s) {
      paper.update();
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      const others = s.players.filter((p) => p.id !== s.drawer && (p.online || p.guessed));
      const right = others.filter((p) => p.guessed).length;
      if (count !== null && right > count) sounds.right();
      count = right;
      if (hinted === false && s.hint) sounds.hint();
      hinted = !!s.hint;
      if (s.hint) fill(hint, blanks(s.hint));
      hint.hidden = !s.hint;
      away.textContent = awayLine(s);
      away.hidden = !away.textContent;
      const two = others.length > 6; // in tanti su due colonne, se no i nomi non si leggono dal divano
      list.classList.toggle('dis-list--two', two);
      list.style.setProperty('--n', two ? Math.ceil(others.length / 2) : Math.max(5, others.length));
      list.style.setProperty('--len', Math.max(8, ...others.map((p) => p.name.length)));
      fill(list, others.map((p) => h('li', { class: `dis-list__row${p.guessed ? ' is-right' : ''}` },
        h('span', { class: 'dis-tick', 'aria-label': p.guessed ? 'ha indovinato' : 'ci sta pensando' }, p.guessed ? '✓' : ''),
        h('span', { class: 'written is-name' }, p.name))));
    },
    destroy() { timer.destroy(); paper.destroy(); },
  };
}

// ---------- Parola svelata ----------

function reveal(state, { socket }) {
  const drawer = nameOf(state, state.drawer);
  const paper = livePaper(socket, state.round, `Il disegno di ${drawer}`);
  const rows = h('ol', { class: 'dis-list dis-list--points' });
  const next = h('p', { class: 'dis-tv__next' });
  const word = state.word ?? voidLine(state);
  const el = tvPage('dis-tv',
    h('section', { class: 'dis-tv__sheet' }, paper.el),
    h('section', { class: 'dis-tv__side' },
      state.word && h('p', { class: 'dis-tv__was' }, 'Era'),
      h('h1', { class: 'dis-tv__word written', style: { '--len': Math.max(8, ...word.split(' ').map((w) => w.length)), '--all': word.length } }, word),
      state.word && state.voidBy && h('p', { class: 'side-note' }, `${voidLine(state)}.`),
      rows, next));
  queueMicrotask(() => sounds.reveal());
  return {
    el,
    update(s) {
      paper.update();
      const order = s.players.filter((p) => p.roundPoints !== null || p.online)
        .sort((a, b) => b.total - a.total || (b.roundPoints ?? 0) - (a.roundPoints ?? 0));
      rows.style.setProperty('--n', Math.max(5, order.length));
      rows.style.setProperty('--len', Math.max(8, ...order.map((p) => p.name.length)));
      fill(rows, order.map((p) => h('li', { class: `dis-list__row${p.roundPoints ? ' is-right' : ''}` },
        h('span', { class: 'dis-tick', 'aria-hidden': 'true' }, p.id === s.drawer ? '✎' : p.roundPoints ? '✓' : ''),
        h('span', { class: 'written is-name' }, p.name),
        h('span', { class: 'red' }, p.roundPoints ? `+${p.roundPoints}` : ''),
        h('span', { class: 'dis-total' }, String(p.total)))));
      next.textContent = s.next ? `Poi disegna ${nameOf(s, s.next)}.` : 'Era l’ultimo disegno.';
    },
    destroy: () => paper.destroy(),
  };
}
