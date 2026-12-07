// Il navigatore: le note della strada, una dopo l'altra, e quanti metri mancano alla prossima curva.
// Dove sta l'auto lo manda il pilota tre volte al secondo; in mezzo si va avanti con la sua velocità.
import { h, fill } from '/js/kit/dom.js';
import { page } from '/js/kit/ui.js';
import { km } from '/games/cronoscalata/js/testo.js';
import { linkText, paceNotes, resample } from './note.js';

const loaded = new Map();
/** Le note e il percorso di una strada: si scaricano una volta sola. */
function load(trackId) {
  if (!loaded.has(trackId)) {
    const p = fetch(`/games/cronoscalata/tracciati/${trackId}.json`).then((r) => r.json()).then((t) => ({ notes: paceNotes(t.route), path: resample(t.route) }));
    p.catch(() => loaded.delete(trackId));
    loaded.set(trackId, p);
  }
  return loaded.get(trackId);
}

/** Il disegno di una nota: la freccia e il numero, o il tornante, o il dosso. */
function glyph(n, cls = '') {
  if (n.kind === 'dosso') return h('span', { class: `note-glyph note-glyph--crest ${cls}`, 'aria-hidden': 'true' }, '⌒');
  const arrow = n.grade === 'T' ? (n.dir === 'L' ? '↶' : '↷') : (n.dir === 'L' ? '←' : '→');
  return h('span', { class: `note-glyph ${cls}`, 'aria-hidden': 'true' }, h('span', { class: 'note-glyph__arrow' }, arrow), n.grade !== 'T' && h('span', { class: 'note-glyph__n' }, String(n.grade)));
}

/** La strada dei prossimi metri vista dall'alto, girata in modo che si vada sempre in su. */
function miniMap(path, s, notes) {
  const i0 = Math.max(0, Math.floor(s / 2));
  const a = path[i0]; const b = path[Math.min(path.length - 1, i0 + 5)];
  const ang = Math.atan2(b.z - a.z, b.x - a.x);
  // ruota in modo che la direzione di marcia vada verso l'alto (y negativa dell'SVG)
  const c = Math.cos(-ang - Math.PI / 2); const sn = Math.sin(-ang - Math.PI / 2);
  const at = (p) => { const dx = p.x - a.x; const dz = p.z - a.z; return [dx * c - dz * sn, dx * sn + dz * c]; };
  const pts = path.slice(Math.max(0, i0 - 15), Math.min(path.length, i0 + 160)).map(at);
  const d = pts.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const marks = notes.filter((n) => n.kind === 'curva' && n.s > s - 4 && n.s < s + 300).slice(0, 5).map((n) => {
    const [x, y] = at(path[Math.min(path.length - 1, Math.round(n.s / 2))]);
    return h('svg:g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` },
      h('svg:circle', { r: 9, class: 'mini__mark' }),
      h('svg:text', { class: 'mini__label', 'text-anchor': 'middle', dy: 4 }, n.grade === 'T' ? 'T' : String(n.grade)));
  });
  return h('svg:svg', { class: 'mini', viewBox: '-120 -300 240 340', role: 'img', 'aria-label': 'La strada davanti all’auto' },
    h('svg:path', { d, class: 'mini__casing' }),
    h('svg:path', { d, class: 'mini__road' }),
    marks,
    h('svg:path', { d: 'M0 -12 L8 8 L0 3 L-8 8 Z', class: 'mini__car' }));
}

export function navigatorPhone(state, ctx, team0) {
  const chip = h('span', { class: 'team-chip', style: { '--team': team0.color.hex } }, team0.name);
  const info = h('p', { class: 'nav-info' });
  const card = h('div', { class: 'nav-card', role: 'status', 'aria-live': 'off' });
  const list = h('ol', { class: 'nav-list' });
  const mapBox = h('div', { class: 'nav-map' });
  const done = h('div', { class: 'nav-done', hidden: true });
  const el = page('rally-nav',
    h('header', { class: 'rally-head' }, h('p', { class: 'rally-role' }, 'Navigatore'), chip),
    info, card, h('div', { class: 'nav-body' }, list, mapBox), done);

  let data = null;
  load(team0.game?.trackId ?? state.track.id).then((x) => { data = x; }).catch(() => { fill(card, h('p', {}, 'Le note non si caricano: ricarica la pagina.')); });

  // dove sta l'auto: l'ultimo dato del pilota, più la strada fatta da allora
  let base = { s: 0, kmh: 0, t: performance.now() };
  let goAt = performance.now() + (team0.game?.startInMs ?? 0);
  let latest = { s: state, team: team0 };
  let shownNote = null; let hot = false;

  function carS() {
    const g = latest.team?.game;
    if (!g) return 0;
    if (g.doneMs !== null) return latest.s.track?.lunghezza ?? g.s;
    const dt = Math.min(1.5, (performance.now() - base.t) / 1000);
    return base.s + (base.kmh / 3.6) * dt;
  }

  function paint() {
    const { s: st, team } = latest;
    const g = team?.game;
    if (!g) return;
    const s = carS();
    const total = st.track?.lunghezza ?? 0;
    const now = performance.now();
    const wait = Math.ceil((goAt - now) / 1000);
    info.textContent = wait > 0 ? `Si parte tra ${wait}…` : `${g.kmh} km/h · ${km(Math.min(s, total))} di ${km(total)}`;
    if (!data) { if (!card.firstChild) fill(card, h('p', {}, 'Preparo le note…')); return; }
    const k = data.notes.findIndex((n) => n.s > s);
    const next = k >= 0 ? data.notes[k] : null;
    if (!next) {
      fill(card, h('p', { class: 'nav-card__text' }, 'Traguardo!'), h('p', { class: 'nav-card__dist' }, `${Math.max(0, Math.round(total - s))} m`));
    } else {
      const left = Math.max(0, next.s - s);
      const v = Math.max(4, g.kmh / 3.6);
      const isHot = left / v < 4.5;
      if (shownNote !== next || isHot !== hot) {
        if (isHot && !hot) navigator.vibrate?.(35);
        shownNote = next; hot = isHot;
        card.classList.toggle('is-hot', isHot);
        fill(card,
          glyph(next, 'note-glyph--big'),
          h('div', { class: 'nav-card__words' },
            h('p', { class: 'nav-card__text' }, next.text),
            next.link && h('p', { class: 'nav-card__link' }, next.link === 'e' ? 'e subito…' : `poi ${linkText(next)} m`)),
          h('p', { class: 'nav-card__dist' }));
        fill(list, data.notes.slice(k + 1, k + 5).map((n) => h('li', { class: 'nav-list__item' }, glyph(n), h('span', {}, n.text), n.link && h('span', { class: 'nav-list__link' }, linkText(n)))));
      }
      card.querySelector('.nav-card__dist').textContent = `${Math.round(left)} m`;
    }
    fill(mapBox, miniMap(data.path, s, data.notes));
  }

  const tick = setInterval(paint, 120);

  function draw() {
    const { s, team } = latest;
    const g = team?.game;
    if (!g || (g.doneMs === null && !team.done)) { done.hidden = true; return; }
    fill(done,
      h('p', { class: 'nav-done__title' }, g.doneMs !== null ? 'In cima!' : 'Tempo scaduto'),
      h('p', {}, s.teams.filter((t) => t.playing && !t.done).length ? 'Le altre squadre stanno ancora salendo. Guarda la TV.' : 'Guarda la TV.'));
    done.hidden = false;
  }

  return {
    el,
    update(s, team) {
      const g = team?.game;
      latest = { s, team };
      if (g) {
        if (g.s !== base.s || g.kmh !== base.kmh) base = { s: g.s, kmh: s.paused ? 0 : g.kmh, t: performance.now() };
        goAt = performance.now() + (g.startInMs || -g.elapsedMs);
      }
      draw();
      paint();
    },
    destroy() { clearInterval(tick); },
  };
}
