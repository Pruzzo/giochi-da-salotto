// La strada vista dall'alto, per la TV: la traccia, la partenza, l'arrivo e un pallino per ognuno.
import { h } from '/js/kit/dom.js';

export const COLORS = ['#c6202c', '#1f5fae', '#2f8a3c', '#d98a1a', '#7a3fa8', '#178f8f', '#b3367a', '#5b4330', '#4d4d4d', '#8a9a1f', '#e0603a', '#3a6bd0'];

/** Il punto a una certa frazione della traccia. */
function along(pts, cum, f) {
  const target = f * cum.at(-1);
  let i = 1;
  while (i < cum.length - 1 && cum[i] < target) i += 1;
  const t = (target - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
}

/**
 * @param track  { traccia: [[x, z]], lunghezza }
 * @param dots   [{ color, s, label }] s in metri dalla partenza
 */
export function routeMap(track, dots = [], label = 'La strada vista dall’alto') {
  const pts = track.traccia;
  const xs = pts.map((p) => p[0]); const zs = pts.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  const pad = span * 0.08;
  const x0 = Math.min(...xs) - pad; const z0 = Math.min(...zs) - pad;
  const w = Math.max(...xs) - Math.min(...xs) + pad * 2; const hh = Math.max(...zs) - Math.min(...zs) + pad * 2;
  const u = span / 100; // unità di disegno: un centesimo della mappa
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  const [sx, sz] = pts[0]; const [ex, ez] = pts.at(-1);
  return h('svg:svg', { viewBox: `${x0} ${z0} ${w} ${hh}`, class: 'route-map', role: 'img', 'aria-label': label },
    h('svg:path', { d, class: 'route-map__casing', 'stroke-width': u * 3.2 }),
    h('svg:path', { d, class: 'route-map__road', 'stroke-width': u * 1.8 }),
    h('svg:circle', { cx: sx, cy: sz, r: u * 2.2, class: 'route-map__start' }),
    h('svg:g', { class: 'route-map__flag', transform: `translate(${ex} ${ez}) scale(${u})` },
      h('svg:path', { d: 'M0 0V-7', class: 'route-map__pole' }),
      h('svg:path', { d: 'M0 -7h5v3.2H0z' })),
    dots.map((dot) => {
      const [x, z] = along(pts, cum, Math.max(0, Math.min(1, dot.s / track.lunghezza)));
      return h('svg:circle', { cx: x, cy: z, r: u * 2.4, class: 'route-map__dot', fill: dot.color, 'stroke-width': u * 0.7 });
    }));
}
