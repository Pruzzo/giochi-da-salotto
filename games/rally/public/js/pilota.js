// Il pilota: guida nella nebbia col motore di prova di Cronoscalata (auto, modi di guidare e visuale sono gli stessi).
// Nelle istruzioni del turno si scelgono auto, comandi e visuale, e intanto il percorso si prepara sul telefono.
// Su una strada sbagliata lo schermo lampeggia di rosso finché non si torna al bivio.
import { h, fill } from '/js/kit/dom.js';
import { tone } from '/js/kit/audio.js';
import { page } from '/js/kit/ui.js';
import { currentStage, stageFor } from '/games/cronoscalata/js/stage.js';
import { MODES, modeChoice, padFor, setModeChoice } from '/games/cronoscalata/js/comandi.js';
import { AUTO, VISUALI, autoChoice, setAutoChoice, setVisualeChoice, visualeChoice } from '/games/cronoscalata/js/auto.js';
import { sounds } from '/games/cronoscalata/js/audio.js';
import { clock, km } from '/games/cronoscalata/js/testo.js';

/** I percorsi del rally stanno nella cartella del gioco; il motore di prova li apre dall'indirizzo. */
const stage = (trackId) => stageFor(`/games/rally/percorsi/${trackId}.json`, { motore: 'babylon' });
/** Due note che scendono: strada sbagliata. */
const wrongSound = () => [440, 330].forEach((f, i) => tone(f, 200, { type: 'square', gain: 0.06, at: i * 0.2 }));

/** Una scelta a pulsanti, come in sala d'attesa di Cronoscalata. */
function choices(label, list, current, pick) {
  const box = h('div', { class: 'tracks', role: 'group', 'aria-label': label });
  const paint = () => fill(box, list.map((x) => h('button', {
    class: 'track', 'aria-pressed': String(x.id === current()), onClick: () => { pick(x.id); paint(); },
  }, h('span', { class: 'track__name' }, x.nome), h('span', { class: 'track__meta' }, x.riga))));
  paint();
  return h('section', { class: 'block' }, h('h2', { class: 'heading' }, label), box);
}

/**
 * Sotto i ruoli: quando guidi tu. Si guida a turno, quindi lo scelgono tutti e due; la strada in 3D però la prepara
 * solo chi guida in questo turno (il navigatore non ne ha bisogno), e si rifà se il master cambia strada.
 */
export function garage() {
  const ready = h('p', { class: 'note' });
  let preparing = null;
  const prepare = (trackId) => {
    preparing = trackId;
    ready.textContent = 'Preparo il percorso sul telefono…';
    const st = stage(trackId);
    st.ready.then(() => { if (preparing === trackId) ready.textContent = 'Percorso pronto.'; })
      .catch(() => { if (preparing === trackId) ready.textContent = 'Questo telefono non riesce a disegnare il percorso in 3D: fai il navigatore.'; });
  };
  const pickCar = (id) => {
    setAutoChoice(id);
    const g = currentStage()?.guida;
    if (!g?.setCar) return;
    ready.textContent = 'Carico l’auto…';
    g.setCar(id).then(() => { ready.textContent = 'Percorso pronto.'; }).catch(() => { ready.textContent = 'Questa auto non si carica: resta quella disegnata.'; });
  };
  const el = h('div', { class: 'rally-garage' },
    h('h2', { class: 'heading rally-garage__title' }, 'Quando guidi tu'),
    ready,
    choices('Come guidi', MODES, modeChoice, setModeChoice),
    choices('La tua auto', AUTO, autoChoice, pickCar),
    choices('La visuale', VISUALI, visualeChoice, (id) => { setVisualeChoice(id); currentStage()?.guida?.setView?.(id); }));
  return {
    el,
    update(s) {
      if (s.you.teamRole !== 'pilota') { if (!preparing) ready.textContent = 'Il percorso si prepara sul telefono di chi guida.'; return; }
      if (preparing !== s.settings.strada) prepare(s.settings.strada);
    },
  };
}

// ---------- Al volante ----------

const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'gas', w: 'gas', ArrowDown: 'brake', s: 'brake' };

export function pilotPhone(state, { act }, team0) {
  const st = stage(team0.game?.trackId ?? state.track.id);
  const watch = h('span', { class: 'drive__clock' });
  const dist = h('span', { class: 'drive__dist' });
  const speed = h('span', { class: 'drive__speed' });
  const holder = h('div', { class: 'drive__stage' });
  const count = h('p', { class: 'drive__count', 'aria-live': 'polite', hidden: true });
  const wait = h('p', { class: 'drive__wait' }, 'Preparo il percorso…');
  const wrongBox = h('div', { class: 'rally-wrong', role: 'alert', hidden: true },
    h('p', { class: 'rally-wrong__title' }, 'Strada sbagliata'),
    h('p', { class: 'rally-wrong__line' }, 'Torna indietro fino al bivio'));
  const done = h('div', { class: 'drive__done', hidden: true });
  const keys = new Set();
  let pad = null;
  const press = () => {
    const g = st.guida;
    const input = pad ? pad.read() : { steer: 0, gas: 0, brake: 0, auto: false };
    if (keys.size) {
      input.steer = (keys.has('left') ? 1 : 0) - (keys.has('right') ? 1 : 0);
      if (keys.has('gas')) input.gas = 1;
      if (keys.has('brake')) input.brake = 1;
    }
    if (g) Object.assign(g.input, input);
  };
  pad = padFor(modeChoice(), () => { if (pad?.el.isConnected) press(); });
  pad.el.hidden = false;
  const onKey = (e) => {
    const k = KEYS[e.key];
    if (!k) return;
    e.preventDefault();
    if (e.type === 'keydown') keys.add(k); else keys.delete(k);
    press();
  };
  const onBlur = () => { keys.clear(); pad.release(); press(); };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('blur', onBlur);

  holder.append(st.canvas, wrongBox, wait, count, done);
  const el = page('drive rally-drive', h('header', { class: 'drive__head' }, watch, dist, speed), holder, pad.el);

  let latest = { s: state, team: team0 };
  let sentFinish = false;
  let lastSent = 0; let lastS = -1; let lastKmh = -1;
  let shown = null;
  let placed = false;
  // il cronometro locale, dal tempo che manca alla partenza (contato dal server)
  let goAt = performance.now() + (team0.game?.startInMs ?? 0);

  st.hooks = {
    onFinish() {
      if (sentFinish || !running()) return;
      sentFinish = true;
      sounds.finish();
      navigator.vibrate?.(150);
      act('finish', {}, (res) => { if (!res?.ok) sentFinish = false; });
    },
    onBump() { sounds.bump(); navigator.vibrate?.(30); if (running()) act('bump'); },
    onWrong(w) {
      wrongBox.hidden = !w;
      if (w) { wrongSound(); navigator.vibrate?.([120, 80, 120]); }
      // il navigatore e la TV lo sanno subito, non al prossimo invio
      if (running()) { lastSent = performance.now(); act('progress', { s: st.guida?.progress() ?? 0, kmh: st.guida?.speedKmh() ?? 0, wrong: w }); }
    },
    onProgress() {},
  };
  const hooks = st.hooks;

  const running = () => {
    const { s, team } = latest;
    return s.phase === 'playing' && !s.paused && team?.game && team.game.doneMs === null && !team.done && performance.now() >= goAt;
  };

  function setup() {
    const g = st.guida;
    if (!g) return;
    wait.hidden = true;
    const game = latest.team?.game;
    if (!placed && game) {
      placed = true;
      g.setFog?.(game.fog);
      g.hold();
      // dopo una riconnessione si riparte da dove era arrivata l'auto
      g.place(game.s > 0 ? game.s : 4);
    }
    if (running()) g.start(); else g.hold();
  }
  st.ready.then(() => { setup(); press(); }).catch(() => { wait.textContent = 'Questo telefono non riesce a disegnare il percorso in 3D.'; });

  const tick = setInterval(() => {
    const { s, team } = latest;
    const game = team?.game;
    const now = performance.now();
    if (now < goAt) {
      const n = Math.ceil((goAt - now) / 1000);
      if (n !== shown && n >= 1 && n <= 3) { shown = n; count.textContent = String(n); sounds.beat(); navigator.vibrate?.(40); }
      count.hidden = n > 3;
      watch.textContent = clock(0);
    } else {
      if (shown !== 'via') { shown = 'via'; count.textContent = 'Via!'; count.hidden = false; sounds.go(); setTimeout(() => { count.hidden = true; }, 700); setup(); }
      if (game && game.doneMs === null && !team.done) watch.textContent = clock(now - goAt);
    }
    const g = st.guida;
    if (!g) return;
    const total = s.track?.lunghezza ?? 0;
    const at = Math.min(g.progress(), total);
    const kmh = g.speedKmh();
    speed.textContent = `${kmh} km/h`;
    dist.textContent = `${km(at)} di ${km(total)}`;
    // il navigatore legge le note da qui: tre volte al secondo, se l'auto si muove
    if (running() && now - lastSent > 320 && (Math.abs(at - lastS) >= 1 || kmh !== lastKmh)) {
      lastSent = now; lastS = at; lastKmh = kmh;
      act('progress', { s: at, kmh, wrong: !!g.wrong?.() });
    }
  }, 100);

  function draw() {
    const { s, team } = latest;
    const game = team?.game;
    if (!game) return;
    if (game.doneMs === null && !team.done) return;
    st.guida?.hold();
    wrongBox.hidden = true;
    if (game.doneMs !== null) watch.textContent = clock(game.doneMs);
    fill(done,
      h('p', { class: 'drive__done-title' }, game.doneMs !== null ? 'Arrivati!' : 'Tempo scaduto'),
      game.doneMs !== null && h('p', { class: 'drive__done-time' }, clock(game.doneMs)),
      h('p', {}, s.teams.filter((t) => t.playing && !t.done).length ? 'Le altre squadre sono ancora nella nebbia. Guarda la TV.' : 'Guarda la TV.'));
    done.hidden = false;
    pad.el.hidden = true;
  }

  return {
    el,
    update(s, team) {
      latest = { s, team };
      if (team?.game) goAt = performance.now() + (team.game.startInMs || -team.game.elapsedMs);
      setup();
      draw();
    },
    destroy() {
      clearInterval(tick);
      removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('blur', onBlur);
      if (st.hooks === hooks) st.hooks = {};
      st.guida?.hold();
      st.guida?.setFog?.(null);
      pad.release();
    },
  };
}
