// La TV durante il turno: per ogni squadra la strada vista dall'alto con l'auto, i metri fatti e il tempo.
import { h, fill } from '/js/kit/dom.js';
import { routeMap } from '/games/cronoscalata/js/mappa.js';
import { clock, km } from '/games/cronoscalata/js/testo.js';
import { sounds } from '/games/cronoscalata/js/audio.js';

export function zone(state, team0) {
  const map = h('div', { class: 'rally-zone__map' });
  const line = h('p', { class: 'rally-zone__line' });
  const time = h('p', { class: 'rally-zone__time' });
  const el = h('div', { class: 'rally-zone' }, map, h('div', { class: 'rally-zone__info' }, time, line));
  let lastS = -1; let wasDone = false; let bumps = 0;
  const started = performance.now();
  return {
    el,
    update(s, team) {
      const g = team.game;
      if (!g) return;
      if (g.s !== lastS) { lastS = g.s; fill(map, routeMap(s.track, [{ color: team.color.hex, s: g.s }], `La strada, con l'auto della squadra ${team.name}`)); }
      if (g.bumps > bumps && s.phase === 'playing') sounds.bump();
      bumps = g.bumps;
      const total = s.track?.lunghezza ?? 0;
      if (g.doneMs !== null) {
        time.textContent = clock(g.doneMs);
        line.textContent = team.rank === 1 && s.scoring ? 'In cima per primi!' : 'In cima!';
        if (!wasDone && s.phase === 'playing' && performance.now() - started > 1000) sounds.finish();
      } else {
        time.textContent = g.startInMs > 0 ? 'Pronti…' : clock(g.elapsedMs);
        line.textContent = `${km(g.s)} di ${km(total)} · ${g.kmh} km/h`;
      }
      wasDone = g.doneMs !== null;
    },
  };
}

export function legend() {
  return h('p', { class: 'legend' },
    h('span', { class: 'legend__item' }, 'Il navigatore ha le note sul telefono: il pilota nella nebbia vede solo pochi metri.'));
}
