import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { coverTv, finalTv, tvPage } from '/js/kit/ui.js';
import { sounds } from './audio.js';
import { guessLine, miniCard, nameOf, namesOf, rules, seated, two, verdict } from './common.js';

export function tvView(state) {
  const views = { lobby, cards, clues, talk, vote, guess, reveal, final: finalTv };
  return views[state.phase](state);
}

function lobby() {
  return coverTv({
    title: "L'impostore",
    subject: { label: 'Regole', text: rules },
    cta: (admin) => `${admin} darà le carte quando siete tutti.`,
  });
}

const categoryNote = (s) => h('p', { class: 'imp-cat' },
  s.category ? ['Categoria: ', h('b', {}, s.category)] : 'La categoria la sa solo chi ha la parola.');

/** I giocatori del turno, ognuno con la sua carta: si gira quando ha fatto la sua parte. */
function table(onDone) {
  const el = h('ul', { class: 'imp-seats' });
  let before = null;
  return {
    el,
    update(s) {
      const list = seated(s);
      el.style.setProperty('--rows', Math.ceil(list.length / 2));
      el.style.setProperty('--len', Math.max(8, ...list.map((p) => p.name.length)));
      const done = list.filter((p) => p.done).length;
      if (before !== null && done > before) onDone();
      before = done;
      fill(el, list.map((p) => h('li', { class: `imp-seat${p.done ? ' is-done' : ''}${p.online ? '' : ' is-away'}` },
        miniCard(p.done), h('span', { class: 'written is-name' }, p.name))));
      return { done, of: list.length };
    },
  };
}

// ---------- Le carte ----------

function cards(state) {
  const seats = table(sounds.flip);
  const el = tvPage('play imp-play',
    h('div', { class: 'play-top' }, h('h1', { class: 'say imp-top' }, `Turno ${state.round}: guardate la vostra carta`)),
    h('section', { class: 'play-side' },
      categoryNote(state),
      h('p', { class: 'side-note' }, two(state) ? 'Tutti avete la stessa parola, tranne due.' : 'Tutti avete la stessa parola, tranne uno.'),
      h('p', { class: 'side-note' }, 'La carta si legge solo tenendo premuto. Nessuno sbirci.')),
    h('section', { class: 'play-board' }, seats.el));
  return { el, update: (s) => { seats.update(s); } };
}

// ---------- Gli indizi ----------

function clues(state) {
  const lap = h('p', { class: 'imp-lap' });
  const who = h('p', { class: 'imp-speaker' });
  const next = h('ol', { class: 'imp-next' });
  const el = tvPage('play imp-play',
    h('div', { class: 'play-top' }, h('h1', { class: 'say imp-top' }, 'Un indizio a testa, una parola sola')),
    h('section', { class: 'imp-now' }, lap, who, categoryNote(state)),
    h('section', { class: 'imp-queue' }, h('h2', { class: 'imp-queue__title' }, 'Poi tocca a'), next));
  let turn = null;
  return {
    el,
    update(s) {
      if (s.turn !== turn) { turn = s.turn; sounds.turn(); }
      const name = nameOf(s, s.speaker);
      lap.textContent = s.clueRounds > 1 ? `Giro ${s.lap} di ${s.clueRounds}. Parla` : 'Parla';
      who.textContent = name;
      who.style.setProperty('--len', Math.max(5, name.length));
      const queue = s.upNext.slice(0, 11);
      next.style.setProperty('--n', Math.max(6, queue.length));
      fill(next, queue.length
        ? queue.map((id) => h('li', { class: 'written is-name' }, nameOf(s, id)))
        : h('li', { class: 'pencil' }, 'Poi si discute'));
    },
  };
}

// ---------- La discussione e il voto ----------

function timedTable({ title, notes, count, onDone }) {
  return (state) => {
    const timer = createTimer({
      onTick: (sec) => { if (sec > 0 && sec <= 10) sounds.hurry(); },
      onEnd: () => sounds.stop(),
    });
    const seats = table(onDone);
    const tally = h('p', { class: 'pencil imp-count' });
    const el = tvPage('play imp-play',
      h('div', { class: 'play-top' }, timer.el),
      h('section', { class: 'play-side' },
        h('h1', { class: 'say play-side__say' }, title(state)),
        notes(state).map((t) => h('p', { class: 'side-note' }, t)),
        categoryNote(state), tally),
      h('section', { class: 'play-board' }, seats.el));
    return {
      el,
      update(s) {
        timer.sync(s.remainingMs ?? 0, s.phaseMs);
        const { done, of } = seats.update(s);
        tally.textContent = count(done, of);
      },
      destroy: () => timer.destroy(),
    };
  };
}

const talk = timedTable({
  title: (s) => (two(s) ? 'Chi sono gli impostori?' : 'Chi è l’impostore?'),
  notes: () => ['Parlatene. Chi è pronto a votare lo dice dal telefono.'],
  count: (n, of) => `Pronti in ${n} su ${of}`,
  onDone: sounds.flip,
});

const vote = timedTable({
  title: () => 'Si vota!',
  notes: (s) => [two(s) ? 'Ognuno accusa due nomi.' : 'Ognuno accusa un nome.', two(s) ? 'Chi è a pari voti sul secondo posto si salva.' : 'Se i più votati sono pari, l’impostore si salva.'],
  count: (n, of) => `Hanno votato in ${n} su ${of}`,
  onDone: sounds.vote,
});

// ---------- L'ultima possibilità ----------

function guess(state) {
  const timer = createTimer({ onTick: (sec) => { if (sec > 0 && sec <= 10) sounds.hurry(); }, onEnd: () => sounds.stop() });
  const many = state.caught.length > 1;
  const names = namesOf(state, state.caught);
  const el = tvPage('imp-guess',
    h('div', { class: 'imp-guess__time' }, timer.el),
    h('p', { class: 'choose__say' }, many ? 'Gli impostori erano' : two(state) ? 'Un impostore era' : 'L’impostore era'),
    h('h1', { class: 'imp-speaker', style: { '--len': Math.max(8, names.length) } }, names),
    h('p', { class: 'choose__under' }, `Ultima possibilità: se indovina la parola prende ${state.points.guess} punti. Zitti tutti.`));
  queueMicrotask(() => sounds.caught());
  return {
    el,
    update(s) { timer.sync(s.remainingMs ?? 0, s.phaseMs); },
    destroy: () => timer.destroy(),
  };
}

// ---------- Impostore svelato ----------

function reveal(state) {
  const rows = h('ol', { class: 'results' });
  const impostors = state.players.filter((p) => p.impostor);
  const liars = impostors.map((p) => p.name).join(' e ');
  const answers = impostors.filter((p) => state.caught.includes(p.id))
    .map((p) => `${impostors.length > 1 ? `${p.name} ha` : 'Ha'} risposto ${guessLine(p)}.`);
  const el = tvPage('open imp-open',
    h('header', { class: 'imp-open__head' },
      h('div', {},
        h('p', { class: 'imp-open__label' }, 'La parola era'),
        h('p', { class: 'imp-open__word written', style: { '--len': state.word.length } }, state.word)),
      h('div', {},
        h('p', { class: 'imp-open__label' }, impostors.length > 1 ? 'Gli impostori erano' : 'L’impostore era'),
        h('h1', { class: 'imp-open__who', style: { '--len': liars.length } }, liars))),
    h('p', { class: 'imp-open__end' }, [`${verdict(state)}.`, state.voidBy && 'Turno annullato, nessun punto.', ...answers].filter(Boolean).join(' ')),
    rows);
  queueMicrotask(() => sounds.reveal());

  return {
    el,
    update(s) {
      const order = s.players
        .filter((p) => p.roundPoints !== null || p.online)
        .sort((a, b) => (b.roundPoints ?? -1) - (a.roundPoints ?? -1) || b.total - a.total);
      rows.style.setProperty('--n', Math.max(order.length, 1));
      const votesFor = (id) => s.players.filter((p) => p.votedFor?.includes(id)).length;
      fill(rows,
        h('li', { class: 'results__row results__row--head' },
          h('span', {}), h('span', {}, 'Ha accusato'), h('span', {}, 'Voti presi'), h('span', { class: 'red' }, 'Turno'), h('span', { class: 'red' }, 'Totale')),
        order.map((p, i) => h('li', { class: `results__row reveal${p.roundPoints > 0 ? ' is-first' : ''}`, style: { '--i': i } },
          h('span', { class: 'written results__name' }, p.name),
          h('span', { class: 'results__tries' },
            p.impostor
              ? h('span', { class: 'red' }, 'impostore')
              : p.votedFor?.length ? namesOf(s, p.votedFor) : h('span', { class: 'pencil' }, p.roundPoints === null ? '—' : 'nessuno')),
          h('span', { class: 'imp-votes' }, votesFor(p.id) || ''),
          h('span', { class: 'red results__pts' }, p.roundPoints === null ? '' : `+${p.roundPoints}`),
          h('span', { class: 'red results__pts' }, String(p.total)))));
    },
  };
}
