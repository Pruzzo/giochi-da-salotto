// La TV durante il turno: per ogni squadra a che bivio è, quanta strada ha fatto, il tempo e gli errori.
// Niente mappa: si vedrebbe dove girare.
import { h, fill } from '/js/kit/dom.js';
import { clock, km } from '/games/cronoscalata/js/testo.js';
import { sounds } from '/games/cronoscalata/js/audio.js';

export const errorsText = (n) => (n === 1 ? '1 strada sbagliata' : `${n} strade sbagliate`);

export function zone(state, team0) {
  const bar = h('div', { class: 'rally-zone__fill' });
  const time = h('p', { class: 'rally-zone__time' });
  const where = h('p', { class: 'rally-zone__where' });
  const line = h('p', { class: 'rally-zone__line' });
  const el = h('div', { class: 'rally-zone' },
    h('div', { class: 'rally-zone__info' }, time, where),
    h('div', { class: 'rally-zone__bar', 'aria-hidden': 'true' }, bar),
    line);
  let wasDone = false; let bumps = 0;
  const started = performance.now();
  return {
    el,
    update(s, team) {
      const g = team.game;
      if (!g) return;
      if (g.bumps > bumps && s.phase === 'playing') sounds.bump();
      bumps = g.bumps;
      const total = s.track?.lunghezza ?? 0;
      const bivi = s.track?.bivi ?? [];
      const passed = bivi.filter((b) => b.s + 8 <= g.s).length;
      bar.style.width = `${total ? Math.min(100, (g.s / total) * 100) : 0}%`;
      el.classList.toggle('is-wrong', !!g.wrong && g.doneMs === null);
      const errors = g.errors ? errorsText(g.errors) : 'Nessun errore';
      if (g.doneMs !== null) {
        time.textContent = clock(g.doneMs);
        where.textContent = team.rank === 1 && s.scoring ? 'Arrivati per primi!' : 'Arrivati!';
        line.textContent = errors;
        if (!wasDone && s.phase === 'playing' && performance.now() - started > 1000) sounds.finish();
      } else {
        time.textContent = g.startInMs > 0 ? 'Pronti…' : clock(g.elapsedMs);
        where.textContent = g.wrong ? 'Strada sbagliata!' : passed < bivi.length ? `Bivio ${passed + 1} di ${bivi.length}` : 'Verso l’arrivo';
        line.textContent = `${km(g.s)} di ${km(total)} · ${g.kmh} km/h · ${errors}`;
      }
      wasDone = g.doneMs !== null;
    },
  };
}

export function legend() {
  return h('p', { class: 'legend' },
    h('span', { class: 'legend__item' }, 'Il navigatore sa dove girare, il pilota nella nebbia vede il bivio solo quando ci arriva.'));
}
