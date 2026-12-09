import { h, fill } from '/js/kit/dom.js';
import { page, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { stars, tally } from '/js/kit/stars.js';
import { BABYLON_TRACKS, currentStage, engineChoice, setEngineChoice, stageFor } from './stage.js';
import { sounds } from './audio.js';
import { MODES, modeChoice, padFor, setModeChoice } from './comandi.js';
import { AUTO, VISUALI, autoChoice, setAutoChoice, setVisualeChoice, visualeChoice } from './auto.js';
import { about, clock, km } from './testo.js';

export function phoneView(state, ctx) {
  const views = { lobby, countdown: drive, drive, reveal, final };
  return views[state.phase](state, ctx);
}

// ---------- Sala d'attesa ----------

function lobby(state, { act, leave }) {
  const list = h('ul', { class: 'roster' });
  const status = h('p', { class: 'note' });
  const ready = h('p', { class: 'note' });
  const claim = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('claimAdmin') }, 'Diventa master');
  const settings = h('section', { class: 'block' });
  // il motore leggero (Three.js, senza fisica) per i telefoni che non reggono quello con la fisica vera
  const engineBox = h('input', { type: 'checkbox', checked: engineChoice() === 'three', onChange: (e) => { setEngineChoice(e.target.checked ? 'three' : 'babylon'); showCars(); if (loading) prepare(loading); } });
  const engineToggle = h('label', { class: 'note engine-toggle' }, engineBox, ' Motore leggero, per i telefoni lenti (senza fisica: l\'auto resta sulla strada)');
  // come guida questo telefono: lo sceglie ognuno per sé
  const modeBox = h('div', { class: 'tracks', role: 'group', 'aria-label': 'Come guidi' });
  const paintModes = () => fill(modeBox, MODES.map((m) => h('button', {
    class: 'track', 'aria-pressed': String(m.id === modeChoice()), onClick: () => { setModeChoice(m.id); paintModes(); },
  }, h('span', { class: 'track__name' }, m.nome), h('span', { class: 'track__meta' }, m.riga))));
  paintModes();
  // l'auto, solo col motore con la fisica: se la strada è già pronta si cambia subito
  const autoBox = h('div', { class: 'tracks', role: 'group', 'aria-label': 'La tua auto' });
  const autoSection = h('section', { class: 'block', hidden: true }, h('h2', { class: 'heading' }, 'La tua auto'), autoBox);
  const paintCars = () => fill(autoBox, AUTO.map((a) => h('button', {
    class: 'track', 'aria-pressed': String(a.id === autoChoice()), onClick: () => pickCar(a.id),
  }, h('span', { class: 'track__name' }, a.nome), h('span', { class: 'track__meta' }, a.riga))));
  paintCars();
  // la visuale, anche questa solo col motore con la fisica: vale da subito se la strada è pronta
  const viewBox = h('div', { class: 'tracks', role: 'group', 'aria-label': 'La visuale' });
  const viewSection = h('section', { class: 'block', hidden: true }, h('h2', { class: 'heading' }, 'La visuale'), viewBox);
  const paintViews = () => fill(viewBox, VISUALI.map((v) => h('button', {
    class: 'track', 'aria-pressed': String(v.id === visualeChoice()),
    onClick: () => { setVisualeChoice(v.id); paintViews(); const st = currentStage(); if (st?.motore === 'babylon') st.guida?.setView?.(v.id); },
  }, h('span', { class: 'track__name' }, v.nome), h('span', { class: 'track__meta' }, v.riga))));
  paintViews();
  let trackNow = null;
  const showCars = () => { autoSection.hidden = viewSection.hidden = !(engineChoice() === 'babylon' && BABYLON_TRACKS.includes(trackNow)); };
  function pickCar(id) {
    setAutoChoice(id); paintCars();
    const st = currentStage();
    if (st?.motore !== 'babylon' || !st.guida?.setCar) return; // la strada si sta ancora preparando: userà la scelta nuova
    ready.textContent = 'Carico l\'auto…';
    st.guida.setCar(id)
      .then(() => { if (currentStage() === st) ready.textContent = 'Strada pronta.'; })
      .catch(() => { if (currentStage() === st) ready.textContent = 'Questa auto non si carica: resta quella disegnata.'; });
  }
  const el = page('lobby',
    h('header', { class: 'phone-head' },
      h('h1', { class: 'hello' }, `Ciao ${state.you.name}!`),
      h('button', { class: 'link', onClick: leave }, 'Esci')),
    status, claim,
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Giocatori'), list),
    settings, ready,
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Come guidi'), modeBox),
    autoSection,
    viewSection,
    h('p', { class: 'note' }, 'Gioco in versione alpha: dicci cosa non va.'),
    engineToggle,
    switchGame(state, act),
    state.you.isAdmin && h('div', { class: 'dock' },
      h('button', { class: 'btn btn--red btn--wide', onClick: () => act('startRound') }, 'Fai partire il giro')));

  let loading = null;
  function prepare(trackId) {
    loading = trackId;
    ready.textContent = 'Preparo la strada sul telefono…';
    const st = stageFor(trackId);
    st.ready.then(() => { if (loading === st.id && currentStage() === st) ready.textContent = st.motore === 'babylon' ? 'Strada pronta.' : 'Strada pronta (motore leggero).'; })
      .catch(() => { if (loading === st.id && currentStage() === st) ready.textContent = 'Questo telefono non riesce a disegnare la strada in 3D.'; });
  }
  return {
    el,
    update(s) {
      const me = s.you.isAdmin;
      status.textContent = waitingNote(s, 'fai partire il giro');
      claim.hidden = me || s.adminOnline;
      fill(list, rosterItems(s, act));
      fill(settings,
        h('h2', { class: 'heading' }, 'La strada'),
        me
          ? h('div', { class: 'tracks', role: 'group', 'aria-label': 'La strada' }, s.tracks.map((t) => h('button', {
            class: 'track', 'aria-pressed': String(t.id === s.track?.id), onClick: () => act('setTrack', { trackId: t.id }),
          }, h('span', { class: 'track__name' }, t.nome), h('span', { class: 'track__meta' }, `${t.citta} · ${km(t.lunghezza)} · ${t.dislivello} m di salita`))))
          : h('p', {}, about(s.track)));
      engineToggle.hidden = !BABYLON_TRACKS.includes(s.track?.id);
      trackNow = s.track?.id ?? null; showCars();
      // la strada si prepara mentre si aspetta: al via è già pronta
      if (s.track && loading !== s.track.id) prepare(s.track.id);
    },
  };
}

// ---------- Conto alla rovescia e guida: la stessa pagina ----------

const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake' };

// I comandi valgono per tutte le pagine della guida: chi tiene il gas durante il 3, 2, 1 parte al via.
// Lo schermo segue il modo scelto (comandi.js); la tastiera va sempre, e sopra lo schermo vince lei.
const keys = new Set();
let pad = null; // { el, read(), release() }
function press() {
  const g = currentStage()?.guida;
  const input = pad ? pad.read() : { steer: 0, gas: 0, brake: 0, auto: false };
  if (keys.size) {
    input.steer = (keys.has('left') ? 1 : 0) - (keys.has('right') ? 1 : 0);
    if (keys.has('gas')) input.gas = 1;
    if (keys.has('brake')) input.brake = 1;
  }
  if (g) Object.assign(g.input, input);
}
function onKey(e) {
  const k = KEYS[e.key];
  if (!k || !pad?.el.isConnected) return;
  e.preventDefault();
  if (e.type === 'keydown') keys.add(k); else keys.delete(k);
  press();
}
addEventListener('keydown', onKey);
addEventListener('keyup', onKey);
addEventListener('blur', () => { keys.clear(); pad?.release(); press(); });

function waitTurn() {
  return page('watch', h('h1', { class: 'shout shout--small' }, 'Giro già partito'), h('p', { class: 'note' }, 'Guarda la TV: corri dal prossimo giro.'));
}

function drive(state, { act }) {
  if (!state.you.racing) return { el: waitTurn(), update() {} };
  const st = stageFor(state.track.id);
  const watch = h('span', { class: 'drive__clock' });
  const dist = h('span', { class: 'drive__dist' });
  const speed = h('span', { class: 'drive__speed' });
  const holder = h('div', { class: 'drive__stage' });
  const count = h('p', { class: 'drive__count', 'aria-live': 'polite', hidden: true });
  const wait = h('p', { class: 'drive__wait' }, 'Preparo la strada…');
  const done = h('div', { class: 'drive__done', hidden: true });
  const myPad = padFor(modeChoice(), () => { if (pad?.el.isConnected) press(); });
  myPad.el.hidden = false;
  pad = myPad;
  const stopAll = state.you.isAdmin && h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('stopRound') }, 'Ferma il tempo per tutti');
  const admin = stopAll && h('div', { class: 'drive__admin', hidden: true }, stopAll);
  holder.append(st.canvas, wait, count, done);
  const el = page('drive', h('header', { class: 'drive__head' }, watch, dist, speed), holder, myPad.el, admin);

  let latest = state;
  let sentFinish = false;
  let lastSent = 0;

  // la pagina nuova nasce prima che la vecchia chiuda: ognuna toglie solo i suoi agganci
  const hooks = {
    onFinish() {
      if (sentFinish) return;
      sentFinish = true;
      sounds.finish();
      navigator.vibrate?.(150);
      act('finish', {}, (res) => { if (!res?.ok) sentFinish = false; });
    },
    onBump() { sounds.bump(); navigator.vibrate?.(30); },
    onProgress(s, extra = {}) {
      const now = performance.now();
      if (latest.phase !== 'drive' || now - lastSent < 900) return;
      lastSent = now;
      act('progress', { s, ...extra }); // il motore con la fisica manda anche l'ultimo portale (cp): il server per ora lo ignora
    },
  };
  st.hooks = hooks;

  // il 3, 2, 1, contato in locale dal tempo che manca
  let goAt = 0;
  let shown = null;

  let base = performance.now() - (state.elapsedMs ?? 0);
  function setup(s) {
    const g = st.guida;
    if (!g) return;
    wait.hidden = true;
    // ogni giro riparte dalla partenza; dopo una riconnessione, da dove eri arrivato
    if (st.placedRound !== s.round) {
      st.placedRound = s.round;
      g.hold();
      g.place(s.phase === 'drive' && s.you.s > 0 ? s.you.s : 4);
    }
    if (s.phase === 'drive' && s.you.doneMs === null) g.start(); else g.hold();
  }
  st.ready.then(() => { setup(latest); press(); }).catch(() => { wait.textContent = 'Questo telefono non riesce a disegnare la strada in 3D.'; });

  const tick = setInterval(() => {
    const s = latest;
    if (s.phase === 'countdown') {
      const n = Math.ceil((goAt - performance.now()) / 1000);
      if (n !== shown && n >= 1) { shown = n; count.textContent = String(n); sounds.beat(); navigator.vibrate?.(40); }
      count.hidden = false;
      watch.textContent = clock(0);
    } else {
      if (!count.hidden) { count.textContent = 'Via!'; sounds.go(); setTimeout(() => { count.hidden = true; }, 700); }
      if (s.you.doneMs === null) watch.textContent = clock(performance.now() - base);
    }
    const g = st.guida;
    if (g) {
      speed.textContent = `${g.speedKmh()} km/h`;
      dist.textContent = `${km(Math.min(g.progress(), s.track.lunghezza))} di ${km(s.track.lunghezza)}`;
    }
  }, 100);

  function draw(s) {
    const me = s.you;
    if (me.doneMs === null) return;
    st.guida?.hold();
    watch.textContent = clock(me.doneMs);
    const others = s.players.filter((p) => p.racing && p.doneMs === null && p.online).length;
    fill(done,
      h('p', { class: 'drive__done-title' }, 'Arrivato!'),
      h('p', { class: 'drive__done-time' }, clock(me.doneMs)),
      h('p', {}, me.best === me.doneMs ? 'È il tuo tempo migliore.' : `Il tuo migliore resta ${clock(me.best)}.`),
      h('p', {}, others ? `${others === 1 ? 'Manca ancora una persona' : `Mancano ancora ${others} persone`}. Guarda la TV.` : 'Guarda la TV.'));
    done.hidden = false;
    myPad.el.hidden = true;
    admin?.removeAttribute('hidden');
  }

  return {
    el,
    update(s) {
      latest = s;
      if (s.phase === 'countdown') goAt = performance.now() + (s.remainingMs ?? 0);
      base = performance.now() - (s.elapsedMs ?? 0);
      setup(s);
      draw(s);
    },
    destroy() {
      clearInterval(tick);
      if (st.hooks !== hooks) return; // c'è già la pagina nuova: i comandi restano suoi
      st.hooks = {};
      keys.clear();
      myPad.release();
      if (pad === myPad) pad = null;
      press();
    },
  };
}

// ---------- Fine giro ----------

function standingsList(s) {
  const rows = [...s.players].filter((p) => p.best !== null).sort((a, b) => a.best - b.best);
  if (!rows.length) return h('p', { class: 'note' }, 'Nessuno è ancora arrivato in cima.');
  return h('ol', { class: 'own' }, rows.map((p) => h('li', { class: 'standing' },
    h('span', { class: 'written is-name' }, `${p.place}° ${p.name}`), h('span', { class: 'red' }, clock(p.best)))));
}

function reveal(state, { act }) {
  const body = h('div', { class: 'wait-body' });
  const board = h('section', { class: 'block' });
  const el = page('wait', body, board, state.you.isAdmin && h('div', { class: 'dock' },
    h('button', { class: 'btn btn--red btn--wide', onClick: () => act('startRound') }, 'Un altro giro'),
    h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('endGame') }, 'Fine partita')));
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      const r = me?.result;
      fill(body, r
        ? [
          h('h1', { class: 'shout' }, r.timeMs !== null ? clock(r.timeMs) : 'Non sei arrivato'),
          h('p', { class: 'note' }, r.timeMs !== null
            ? (me.best === r.timeMs ? 'Il tuo tempo migliore finora.' : `Il tuo migliore resta ${clock(me.best)}.`)
            : 'Questo giro non conta. Il prossimo sì.'),
          me.place && h('p', { class: 'sum' }, `${me.place}° in classifica`),
        ]
        : [h('h1', { class: 'shout shout--small' }, 'Non hai corso questo giro'), me?.place && h('p', { class: 'note' }, `Sei ${me.place}° in classifica.`)]);
      fill(board, h('h2', { class: 'heading' }, 'Tempi migliori'), standingsList(s));
    },
  };
}

// ---------- Fine partita ----------

function final(state, { act, leave }) {
  const body = h('div');
  let first = true; // la stellina nuova si attacca una volta sola
  const el = page('wait', body,
    h('div', { class: 'dock' },
      state.you.isAdmin
        ? [h('button', { class: 'btn btn--red btn--wide', onClick: () => act('newGame') }, 'Nuova partita'), switchGame(state, act)]
        : h('button', { class: 'btn btn--ghost btn--wide', onClick: leave }, 'Esci dalla partita')));
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      fill(body,
        h('h1', { class: 'shout' }, me?.place === 1 ? 'Hai vinto!' : me?.place ? `${me.place}° posto` : 'Non sei arrivato in cima'),
        me?.best !== null && me?.best !== undefined && h('p', { class: 'sum' }, clock(me.best)),
        me?.wonNow && h('p', { class: 'prize' }, stars(1, { fresh: first }), 'Una vittoria in più stasera'),
        standingsList(s),
        s.session && h('div', { class: 'final-tally' }, tally(s.session, { fresh: first })));
      first = false;
    },
  };
}
