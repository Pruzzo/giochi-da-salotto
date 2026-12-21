import { h, fill } from '/js/kit/dom.js';
import { finalPhone, page, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { City } from './city.js';
import { cityMap, TRAIL_COLORS } from './map.js';
import { createDrive } from './drive.js';
import { sounds } from './audio.js';

export const clock = (ms) => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};
export const SIZE_NAMES = { piccola: 'Piccola', media: 'Media', grande: 'Grande' };
export const LEVEL_NAMES = { facile: 'Facile', normale: 'Normale', difficile: 'Difficile' };
export const stopsText = (n) => (n === 1 ? '1 fermata' : `${n} fermate`);

/** La città del turno, rifatta dal seme: uguale a quella del server. */
let cached = null;
export function cityOf(state) {
  const c = state.city;
  if (!c) return null;
  const key = `${c.seed}:${c.size}:${c.level}`;
  if (cached?.key !== key) cached = { key, city: new City(c.seed, { size: c.size, level: c.level }) };
  return cached.city;
}

export function rules(s) {
  const l = s.levels[s.level];
  const cops = l.police === 1 ? '1 volante' : `${l.police} volanti`;
  const blocks = !l.blocks ? 'nessun posto di blocco' : l.blocks === 1 ? '1 posto di blocco' : `${l.blocks} posti di blocco`;
  const peek = l.peeks ? ' La mappa si può rivedere una volta.' : '';
  return `Città ${SIZE_NAMES[s.size].toLowerCase()}. La mappa resta ${l.mapSec} secondi, poi al volante: ${cops} e ${blocks}.${peek}`;
}

export const LEVEL_HINTS = {
  facile: 'La mappa resta 20 secondi e si può rivedere una volta. Due volanti, nessun posto di blocco.',
  normale: 'La mappa resta 12 secondi. Quattro volanti e due posti di blocco che sulla mappa non ci sono.',
  difficile: 'La mappa resta 7 secondi. Sei volanti più veloci e tre posti di blocco.',
};

export function phoneView(state, ctx) {
  const views = { lobby, map, countdown, drive, reveal, final: finalPhone };
  return views[state.phase](state, ctx);
}

function choice(label, items, current, onPick) {
  return h('div', { class: 'block' },
    h('h2', { class: 'heading' }, label),
    h('div', { class: 'choice', role: 'group', 'aria-label': label },
      items.map(([value, text]) => h('button', {
        class: 'choice__item', 'aria-pressed': String(value === current), onClick: () => onPick(value),
      }, text))));
}

// ---------- Sala d'attesa ----------

function lobby(state, { act, leave }) {
  const list = h('ul', { class: 'roster' });
  const status = h('p', { class: 'note' });
  const claim = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('claimAdmin') }, 'Diventa master');
  const settings = h('section', { class: 'settings' });
  const el = page('lobby',
    h('header', { class: 'phone-head' },
      h('h1', { class: 'hello' }, `Ciao ${state.you.name}!`),
      h('button', { class: 'link', onClick: leave }, 'Esci')),
    status, claim,
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Giocatori'), list),
    settings,
    switchGame(state, act),
    state.you.isAdmin && h('div', { class: 'dock' },
      h('button', { class: 'btn btn--red btn--wide', onClick: () => act('startRound') }, 'Mostra la città')));

  return {
    el,
    update(s) {
      const me = s.you.isAdmin;
      status.textContent = waitingNote(s, 'mostra la città');
      claim.hidden = me || s.adminOnline;
      fill(list, rosterItems(s, act));
      fill(settings, me
        ? [
          choice('Città', s.sizeOptions.map((v) => [v, SIZE_NAMES[v]]), s.size, (size) => act('setSettings', { size })),
          choice('Livello', s.levelOptions.map((v) => [v, LEVEL_NAMES[v]]), s.level, (level) => act('setSettings', { level })),
          h('p', { class: 'note' }, LEVEL_HINTS[s.level]),
        ]
        : [h('p', { class: 'note' }, rules(s))]);
    },
  };
}

// ---------- La mappa è sulla TV ----------

function waitTurn() {
  return page('watch', h('h1', { class: 'shout shout--small' }, 'Turno già iniziato'), h('p', { class: 'note' }, 'Guarda la TV: giochi dal prossimo turno.'));
}

function map(state) {
  if (!state.you.racing) return { el: waitTurn(), update() {} };
  const secs = h('p', { class: 'watch__secs' });
  const el = page('watch',
    h('h1', { class: 'shout' }, 'Guarda la TV!'),
    h('p', { class: 'note' }, 'Trova la partenza e l’uscita, e ricordati la strada. Poi la mappa sparisce e guidi tu.'),
    secs);
  let endsAt = 0;
  const paint = () => { secs.textContent = `${Math.max(0, Math.ceil((endsAt - performance.now()) / 1000))}`; };
  const handle = setInterval(paint, 200);
  return {
    el,
    update(s) { endsAt = performance.now() + (s.remainingMs ?? 0); paint(); },
    destroy: () => clearInterval(handle),
  };
}

/** Il 3, 2, 1: uguale su TV e telefono, contato in locale dal tempo che manca. */
export function countdownNumber(el, onBeat) {
  let endsAt = 0;
  let shown = null;
  const paint = () => {
    const n = Math.max(1, Math.ceil((endsAt - performance.now()) / 1000));
    if (n !== shown) { shown = n; el.textContent = String(n); onBeat?.(n); }
  };
  const handle = setInterval(paint, 100);
  return {
    sync(remainingMs) { endsAt = performance.now() + remainingMs; paint(); },
    destroy: () => clearInterval(handle),
  };
}

function countdown(state) {
  if (!state.you.racing) return { el: waitTurn(), update() {} };
  const n = h('p', { class: 'countdown__n countdown__n--phone', 'aria-live': 'polite' });
  const beat = countdownNumber(n, () => { navigator.vibrate?.(40); sounds.beat(); });
  const el = page('watch', n,
    h('p', { class: 'note' }, 'Al volante! Tieni il telefono con due mani: a sinistra sterzi, a destra acceleri e freni.'));
  return { el, update(s) { beat.sync(s.remainingMs ?? 0); }, destroy: beat.destroy };
}

// ---------- Al volante ----------

const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake' };

function drive(state, { act }) {
  if (!state.you.racing) return { el: waitTurn(), update() {} };
  const city = cityOf(state);
  const watch = h('span', { class: 'drive__clock' });
  const stops = h('span', { class: 'drive__stops' });
  const speed = h('span', { class: 'drive__speed' });
  const view = h('canvas', { class: 'drive__view', 'aria-label': 'La strada davanti a te' });
  const banner = h('div', { class: 'drive__banner', hidden: true, 'aria-live': 'assertive' });
  const peekLayer = h('div', { class: 'drive__peek', hidden: true });
  const done = h('div', { class: 'drive__done', hidden: true });
  const keyBtn = (key, label, cls) => h('button', { class: `drive-pad__btn drive-pad__btn--${cls}`, 'data-key': key, 'aria-label': label, tabindex: -1 }, h('span', { 'aria-hidden': 'true' }, { left: '◀', right: '▶', gas: '▲', brake: '▼' }[key]), h('small', {}, label));
  const pad = h('div', { class: 'drive-pad' },
    h('div', { class: 'drive-pad__side' }, keyBtn('left', 'Sinistra', 'steer'), keyBtn('right', 'Destra', 'steer')),
    h('div', { class: 'drive-pad__side' }, keyBtn('brake', 'Freno', 'brake'), keyBtn('gas', 'Gas', 'gas')));
  const peekBtn = h('button', { class: 'drive__peek-btn', onClick: peek }, 'Rivedi la mappa');
  const stopAll = state.you.isAdmin && h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('stopRound') }, 'Ferma il tempo per tutti');
  const el = page('drive',
    h('header', { class: 'drive__head' }, watch, stops, peekBtn, speed),
    h('div', { class: 'drive__stage' }, view, banner, peekLayer, done),
    pad,
    stopAll && h('div', { class: 'drive__admin', hidden: true }, stopAll));

  let latest = state;
  const last = state.you.last;
  const engine = state.you.doneMs === null
    ? createDrive(view, city, last ? { x: last[0], y: last[1], a: last[2] } : city.startPose(), {
      stopMs: state.stopMs,
      onCaught() {
        act('caught');
        navigator.vibrate?.([80, 60, 80]);
        sounds.siren();
        showBanner('Fermato!', `Documenti, prego. Riparti tra ${state.stopMs / 1000} secondi.`, state.stopMs);
      },
      onEscape() {
        sounds.escape();
        navigator.vibrate?.(120);
        act('escape');
      },
      onTrace(points) { act('trace', { points: points.map((p) => p.map((v) => Math.round(v * 100) / 100)) }); },
      onBump() { sounds.bump(); navigator.vibrate?.(30); },
    })
    : null;

  let bannerTimer = 0;
  function showBanner(title, text, ms) {
    fill(banner, h('strong', {}, title), h('span', {}, text));
    banner.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { banner.hidden = true; }, ms);
  }

  function peek() {
    peekBtn.disabled = true;
    act('peek', {}, (res) => {
      if (!res?.ok) { peekBtn.disabled = false; return; }
      engine?.hold(latest.peekMs);
      // le volanti si muovono anche mentre guardi
      const paintPeek = () => fill(peekLayer,
        cityMap(city, { police: city.policeAt((performance.now() - base) / 1000), label: 'La mappa, per pochi secondi' }),
        h('p', {}, 'Auto ferma: guarda bene.'));
      paintPeek();
      peekLayer.hidden = false;
      const live = setInterval(paintPeek, 200);
      setTimeout(() => { clearInterval(live); peekLayer.hidden = true; }, latest.peekMs);
    });
  }

  // i comandi: ogni dito tiene premuto il tasto che ha sotto, e può scivolare sull'altro
  const fingers = new Map();
  const press = () => {
    if (!engine) return;
    const on = new Set(fingers.values());
    for (const k of ['left', 'right', 'gas', 'brake']) engine.input[k] = on.has(k) || keys.has(k);
    for (const b of pad.querySelectorAll('.drive-pad__btn')) b.classList.toggle('is-on', engine.input[b.dataset.key]);
  };
  const keyAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.drive-pad__btn')?.dataset.key ?? null;
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); fingers.set(e.pointerId, keyAt(e)); press(); });
  pad.addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, keyAt(e)); press(); } });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, (e) => { fingers.delete(e.pointerId); press(); });
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  const keys = new Set();
  const onKey = (e) => {
    const k = KEYS[e.key];
    if (!k) return;
    e.preventDefault();
    if (e.type === 'keydown') keys.add(k); else keys.delete(k);
    press();
  };
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);

  let base = performance.now() - (state.elapsedMs ?? 0);
  const tick = setInterval(() => {
    if (latest.you.doneMs === null) watch.textContent = clock(performance.now() - base);
    if (engine) speed.textContent = `${engine.speedKmh()} km/h`;
  }, 200);

  function draw(s) {
    const me = s.you;
    stops.textContent = me.caught ? stopsText(me.caught) : '';
    peekBtn.hidden = !me.peeksLeft || me.doneMs !== null;
    if (me.doneMs === null) return;
    engine?.stop();
    watch.textContent = clock(me.doneMs);
    const others = s.players.filter((p) => p.racing && p.doneMs === null && p.online).length;
    fill(done,
      h('p', { class: 'drive__done-title' }, 'Sei fuori!'),
      h('p', { class: 'drive__done-time' }, clock(me.doneMs)),
      h('p', {}, me.caught ? `Fermate della polizia: ${me.caught}.` : 'La polizia non ti ha mai fermato.'),
      h('p', {}, others ? `${others === 1 ? 'Manca ancora una persona' : `Mancano ancora ${others} persone`}. Guarda la TV.` : 'Guarda la TV.'));
    clearTimeout(bannerTimer);
    banner.hidden = true;
    done.hidden = false;
    pad.hidden = true;
    el.querySelector('.drive__admin')?.removeAttribute('hidden');
  }

  return {
    el,
    update(s) {
      latest = s;
      base = performance.now() - (s.elapsedMs ?? 0);
      engine?.sync(s.elapsedMs ?? 0);
      draw(s);
    },
    destroy() {
      clearInterval(tick);
      clearTimeout(bannerTimer);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      engine?.destroy();
    },
  };
}

// ---------- Fine turno ----------

function reveal(state, { act }) {
  const body = h('div', { class: 'wait-body' });
  const mapBox = h('section', { class: 'block' });
  const el = page('wait', body, mapBox, state.you.isAdmin && h('div', { class: 'dock' },
    h('button', { class: 'btn btn--red btn--wide', onClick: () => act('startRound') }, 'Un’altra città'),
    h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('endGame') }, 'Fine partita')));
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      const r = me?.result;
      fill(body, r
        ? [
          h('h1', { class: 'shout' }, r.place === 1 ? 'Primo posto!' : r.place ? `${r.place}° posto` : 'Ancora in città'),
          r.place && h('p', { class: 'sum' }, `+${r.points} punti`),
          h('p', { class: 'note' }, r.place
            ? `Fuori in ${clock(r.timeMs)}${r.caught ? `, ${stopsText(r.caught)}` : ', nessuna fermata'}.`
            : 'Niente punti questo turno.'),
          h('p', { class: 'note' }, `${me.total} punti in tutto.`),
        ]
        : [h('h1', { class: 'shout shout--small' }, 'Non hai giocato questo turno'), h('p', { class: 'note' }, `${me?.total ?? 0} punti in tutto.`)]);
      const city = cityOf(s);
      const i = s.players.findIndex((p) => p.id === s.you.id);
      fill(mapBox, city && me?.trace && [
        h('h2', { class: 'heading' }, 'La tua strada'),
        h('div', { class: 'reveal-map' }, cityMap(city, { blocks: true, trails: [{ color: TRAIL_COLORS[i % TRAIL_COLORS.length], points: me.trace }], label: 'La città con la strada che hai fatto' })),
        h('p', { class: 'note' }, 'Le croci sono i posti di blocco.'),
      ]);
    },
  };
}
