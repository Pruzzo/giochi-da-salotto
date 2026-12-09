// Il navigatore: niente mappa, solo le indicazioni. Il prossimo bivio disegnato come nei road book dei rally
// (la strada da cui si arriva in basso, le uscite, quella giusta con la freccia), da che parte si va e quanti metri
// mancano; sotto, i bivi dopo. Se il pilota imbocca una strada sbagliata la scheda diventa rossa.
// Dove sta l'auto lo manda il pilota tre volte al secondo; in mezzo si va avanti con la sua velocità.
import { h, fill } from '/js/kit/dom.js';
import { page } from '/js/kit/ui.js';
import { km } from '/games/cronoscalata/js/testo.js';

/** Da che parte si va, a parole. */
export const VERSO = { sinistra: 'A sinistra', destra: 'A destra', dritto: 'Dritto' };
/** Sotto questi metri il bivio dopo arriva subito. */
const SUBITO = 70;

/** Il bivio visto dall'alto: si arriva dal basso; la freccia è la strada giusta. */
export function tulip(b, cls = '') {
  const end = (deg, r) => [Math.sin(deg * Math.PI / 180) * r, -Math.cos(deg * Math.PI / 180) * r];
  const others = b.uscite.filter((_, i) => i !== b.giusta).map((deg) => {
    const [x, y] = end(deg, 40);
    return h('svg:path', { d: `M0 0L${x.toFixed(1)} ${y.toFixed(1)}`, class: 'tulip__other' });
  });
  const g = b.uscite[b.giusta];
  const [x, y] = end(g, 38);
  // la punta della freccia, girata come l'uscita
  const tip = [[0, -9], [-8, 4], [8, 4]].map(([u, v]) => {
    const a = g * Math.PI / 180;
    return `${(x + u * Math.cos(a) - v * Math.sin(a)).toFixed(1)} ${(y + u * Math.sin(a) + v * Math.cos(a)).toFixed(1)}`;
  });
  return h('svg:svg', { class: `tulip ${cls}`, viewBox: '-50 -50 100 100', 'aria-hidden': 'true' },
    h('svg:path', { d: 'M0 48L0 0', class: 'tulip__in' }),
    others,
    h('svg:path', { d: `M0 0L${(x * 0.8).toFixed(1)} ${(y * 0.8).toFixed(1)}`, class: 'tulip__go' }),
    h('svg:path', { d: `M${tip[0]}L${tip[1]}L${tip[2]}Z`, class: 'tulip__tip' }),
    h('svg:circle', { r: 5, class: 'tulip__dot' }));
}

export function navigatorPhone(state, ctx, team0) {
  const chip = h('span', { class: 'team-chip', style: { '--team': team0.color.hex } }, team0.name);
  const info = h('p', { class: 'nav-info' });
  const card = h('div', { class: 'nav-card', role: 'status', 'aria-live': 'off' });
  const list = h('ol', { class: 'nav-list', 'aria-label': 'I bivi dopo' });
  const done = h('div', { class: 'nav-done', hidden: true });
  const then = h('p', { class: 'nav-then' }, 'Poi');
  const el = page('rally-nav',
    h('header', { class: 'rally-head' }, h('p', { class: 'rally-role' }, 'Navigatore'), chip),
    info, card, then, list, done);

  // dove sta l'auto: l'ultimo dato del pilota, più la strada fatta da allora
  let base = { s: 0, kmh: 0, t: performance.now() };
  let goAt = performance.now() + (team0.game?.startInMs ?? 0);
  let latest = { s: state, team: team0 };
  let shown = null; let hot = false;

  function carS() {
    const g = latest.team?.game;
    if (!g) return 0;
    if (g.doneMs !== null) return latest.s.track?.lunghezza ?? g.s;
    if (g.wrong) return base.s;
    const dt = Math.min(1.5, (performance.now() - base.t) / 1000);
    return base.s + (base.kmh / 3.6) * dt;
  }

  function paint() {
    const { s: st, team } = latest;
    const g = team?.game;
    const bivi = st.track?.bivi ?? [];
    if (!g) return;
    const s = carS();
    const total = st.track?.lunghezza ?? 0;
    const now = performance.now();
    const wait = Math.ceil((goAt - now) / 1000);
    const k = bivi.findIndex((b) => b.s + 8 > s);
    const next = k >= 0 ? bivi[k] : null;
    info.textContent = wait > 0 ? `Si parte tra ${wait}…` : `${g.kmh} km/h · ${km(Math.min(s, total))} di ${km(total)}`;

    then.hidden = !!g.wrong || !next || k === bivi.length - 1;
    list.hidden = !!g.wrong;
    if (g.wrong) {
      // la strada sbagliata: al bivio più vicino a dove si è fermato il conto dei metri
      const b = bivi.reduce((best, x) => (Math.abs(x.s - s) < Math.abs(best.s - s) ? x : best), bivi[0]);
      if (shown !== `wrong${b?.n}`) {
        shown = `wrong${b?.n}`; hot = false;
        card.className = 'nav-card is-wrong';
        fill(card, b && tulip(b, 'tulip--big'), h('div', { class: 'nav-card__words' },
          h('p', { class: 'nav-card__text' }, 'Strada sbagliata'),
          h('p', { class: 'nav-card__sub' }, b ? `Fallo tornare al bivio ${b.n}: lì ${VERSO[b.verso].toLowerCase()}.` : 'Fallo tornare indietro.')));
        navigator.vibrate?.([120, 80, 120]);
      }
      return;
    }
    if (!next) {
      if (shown !== 'end') {
        shown = 'end'; card.className = 'nav-card';
        fill(card, h('div', { class: 'nav-card__words' }, h('p', { class: 'nav-card__text' }, 'Niente più bivi'), h('p', { class: 'nav-card__sub' }, 'Dritto fino all’arrivo')), h('p', { class: 'nav-card__dist' }));
        fill(list);
      }
      card.querySelector('.nav-card__dist').textContent = g.doneMs !== null ? 'Arrivati' : `${Math.max(0, Math.round(total - s))} m all’arrivo`;
      return;
    }
    const left = Math.max(0, next.s - s);
    const v = Math.max(4, g.kmh / 3.6);
    const isHot = wait <= 0 && (left / v < 5 || left < 40);
    if (shown !== next.n || isHot !== hot) {
      if (isHot && !hot) navigator.vibrate?.(35);
      shown = next.n; hot = isHot;
      card.className = `nav-card${isHot ? ' is-hot' : ''}`;
      const after = bivi[k + 1];
      fill(card,
        tulip(next, 'tulip--big'),
        h('div', { class: 'nav-card__words' },
          h('p', { class: 'nav-card__n' }, `Bivio ${next.n} di ${bivi.length}`),
          h('p', { class: 'nav-card__text' }, VERSO[next.verso]),
          after && after.s - next.s < SUBITO && h('p', { class: 'nav-card__sub' }, `e subito dopo ${VERSO[after.verso].toLowerCase()}`)),
        h('p', { class: 'nav-card__dist' }));
      fill(list, bivi.slice(k + 1, k + 4).map((b, i) => {
        const gap = b.s - bivi[k + i].s;
        return h('li', { class: 'nav-list__item' }, tulip(b), h('span', { class: 'nav-list__text' }, VERSO[b.verso]), h('span', { class: 'nav-list__gap' }, gap < SUBITO ? 'subito' : `dopo ${Math.round(gap / 10) * 10} m`));
      }));
    }
    card.querySelector('.nav-card__dist').textContent = `fra ${Math.round(left)} m`;
  }

  const tick = setInterval(paint, 120);

  function draw() {
    const { s, team } = latest;
    const g = team?.game;
    if (!g || (g.doneMs === null && !team.done)) { done.hidden = true; return; }
    fill(done,
      h('p', { class: 'nav-done__title' }, g.doneMs !== null ? 'Arrivati!' : 'Tempo scaduto'),
      h('p', {}, s.teams.filter((t) => t.playing && !t.done).length ? 'Le altre squadre sono ancora nella nebbia. Guarda la TV.' : 'Guarda la TV.'));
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
