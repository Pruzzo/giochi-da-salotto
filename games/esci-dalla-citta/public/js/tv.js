import { h, fill } from '/js/kit/dom.js';
import { coverTv, finalTv, tvPage } from '/js/kit/ui.js';
import { SIGNS } from './city.js';
import { cityMap, TRAIL_COLORS } from './map.js';
import { sounds } from './audio.js';
import { clock, cityOf, countdownNumber, rules, stopsText } from './phone.js';

export function tvView(state) {
  const views = { lobby, map, countdown, drive, reveal, final: finalTv };
  return views[state.phase](state);
}

function lobby() {
  return coverTv({
    title: 'Esci dalla città',
    subject: { label: 'Regole', text: rules },
    cta: (admin) => `${admin} mostrerà la città quando siete tutti.`,
  });
}

// ---------- La mappa, per pochi secondi ----------

function map(state) {
  const city = cityOf(state);
  const secs = h('p', { class: 'citymap__secs' });
  const el = tvPage('citymap',
    h('div', { class: 'citymap__map' }, cityMap(city, { police: city.policeAt(0) })),
    h('aside', { class: 'citymap__side' },
      h('h1', { class: 'say citymap__say' }, 'Ricordatevi la strada!'),
      secs,
      h('ul', { class: 'citymap__legend' },
        h('li', {}, h('span', { class: 'legend-start', 'aria-hidden': 'true' }), 'Partite da qui, nel verso della freccia.'),
        h('li', {}, h('span', { class: 'legend-exit', 'aria-hidden': 'true' }), 'L’uscita è una sola.'),
        h('li', {}, h('span', { class: 'legend-cop', 'aria-hidden': 'true' }), 'Le volanti partono da qui, poi girano per la città.'),
        h('li', {}, h('span', { class: 'legend-sign', 'aria-hidden': 'true' }, 'BAR'), 'Le insegne si vedono anche dalla strada.')),
      h('p', { class: 'pencil citymap__note' }, 'Poi la mappa sparisce e ognuno guida sul suo telefono.')));
  let endsAt = 0;
  let shown = null;
  const paint = () => {
    const n = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
    if (n === shown) return;
    shown = n;
    secs.textContent = String(n);
    secs.classList.toggle('is-hurry', n <= 3);
    if (n <= 3 && n > 0) sounds.beat();
  };
  const handle = setInterval(paint, 100);
  requestAnimationFrame(() => sounds.reveal());
  return {
    el,
    update(s) { endsAt = performance.now() + (s.remainingMs ?? 0); paint(); },
    destroy: () => clearInterval(handle),
  };
}

function countdown() {
  const n = h('p', { class: 'countdown__n' });
  const beat = countdownNumber(n, () => sounds.beat());
  const el = tvPage('countdown', n, h('p', { class: 'say countdown__say' }, 'Al volante! Si guida dal telefono.'));
  return { el, update(s) { beat.sync(s.remainingMs ?? 0); }, destroy: beat.destroy };
}

// ---------- In fuga ----------

function drive(state) {
  const city = cityOf(state);
  const watch = h('p', { class: 'race-head__clock' });
  const board = h('ol', { class: 'race-board' });
  const l = state.levels[state.level];
  const el = tvPage('race',
    h('header', { class: 'race-head' },
      h('div', { class: 'race-head__text' },
        h('h1', { class: 'say race-head__say' }, 'Fuori dalla città, svelti!'),
        h('p', { class: 'pencil race-head__note' }, `${l.police} volanti in giro: chi ne tocca una si ferma per ${state.stopMs / 1000} secondi.${l.blocks ? ' E ci sono posti di blocco che sulla mappa non c’erano.' : ''}`)),
      watch),
    board,
    h('ul', { class: 'race-signs', 'aria-label': 'Le insegne della città' }, city.signs.map((s) => h('li', { style: { color: SIGNS[s.kind].color } }, SIGNS[s.kind].text))));
  let base = performance.now() - (state.elapsedMs ?? 0);
  let finished = 0;
  let stopped = 0;
  const tick = setInterval(() => { watch.textContent = clock(performance.now() - base); }, 250);
  return {
    el,
    update(s) {
      base = performance.now() - (s.elapsedMs ?? 0);
      watch.textContent = clock(s.elapsedMs ?? 0);
      const racers = s.players.filter((p) => p.racing);
      const done = racers.filter((p) => p.doneMs !== null).length;
      const caught = racers.reduce((n, p) => n + p.caught, 0);
      if (done > finished) sounds.escape();
      else if (caught > stopped) sounds.siren();
      finished = done;
      stopped = caught;
      board.style.setProperty('--n', Math.max(racers.length, 1));
      const order = [...racers].sort((a, b) => (a.doneMs ?? Infinity) - (b.doneMs ?? Infinity));
      fill(board, order.map((p) => {
        const out = p.doneMs !== null;
        return h('li', { class: `racer${out ? ' is-done' : ''}${p.online ? '' : ' is-away'}` },
          h('span', { class: 'written is-name racer__name' }, p.name),
          h('span', { class: 'racer__cops', 'aria-label': stopsText(p.caught) }, Array.from({ length: Math.min(p.caught, 8) }, () => h('span', { class: 'siren' }))),
          h('span', { class: 'racer__state' }, out ? 'fuori' : p.online ? 'in città' : 'assente'),
          h('span', { class: 'racer__time' }, out ? clock(p.doneMs) : ''));
      }));
    },
    destroy: () => clearInterval(tick),
  };
}

// ---------- Fine turno ----------

function reveal(state) {
  const say = h('h1', { class: 'say score__say' });
  const table = h('div', { class: 'score__table' });
  const mapBox = h('section', { class: 'score__map' });
  const el = tvPage('score',
    h('section', { class: 'score__main' }, say, table,
      h('p', { class: 'pencil score__note' }, 'A destra la strada di ognuno. Le croci sono i posti di blocco.')),
    mapBox);
  requestAnimationFrame(() => sounds.reveal());
  return {
    el,
    update(s) {
      const color = new Map(s.players.map((p, i) => [p.id, TRAIL_COLORS[i % TRAIL_COLORS.length]]));
      const rows = s.players.filter((p) => p.result).sort((a, b) => (a.result.timeMs ?? Infinity) - (b.result.timeMs ?? Infinity));
      const first = rows.filter((p) => p.result.place === 1).map((p) => p.name);
      say.textContent = !first.length ? `Turno ${s.round}: tutti ancora in città`
        : first.length > 1 ? `Turno ${s.round}: pari merito tra ${first.join(' e ')}!` : `Turno ${s.round}: ha vinto ${first[0]}!`;
      table.style.setProperty('--n', Math.max(rows.length, 1));
      fill(table,
        h('div', { class: 'score-row score-row--head' }, h('span', {}), h('span', {}, 'Nome'), h('span', {}, 'Tempo'), h('span', {}, 'Fermate'), h('span', {}, 'Punti')),
        rows.map((p, i) => h('div', { class: 'score-row reveal', style: { '--i': i } },
          h('span', { class: 'pencil' }, p.result.place ? `${p.result.place}°` : '—'),
          h('span', { class: 'written is-name' }, h('span', { class: 'trail-dot', style: { background: color.get(p.id) } }), p.name),
          h('span', {}, p.result.place ? clock(p.result.timeMs) : '—'),
          h('span', {}, p.result.caught ? String(p.result.caught) : '—'),
          h('span', { class: 'red' }, p.result.points ? `+${p.result.points}` : '0'))));
      const city = cityOf(s);
      fill(mapBox, city && cityMap(city, {
        blocks: true,
        trails: s.players.filter((p) => p.trace).map((p) => ({ color: color.get(p.id), points: p.trace })),
        label: 'La città con la strada fatta da ognuno',
      }));
    },
  };
}
