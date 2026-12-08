// Gli sfondi delle città: ognuna ha il suo cielo e il suo profilo, disegnati a tratto.
// L'ordine è quello delle città sul server (CITIES in game.js).
import { h } from '/js/kit/dom.js';

const p = (d, cls = '') => h('svg:path', { d, class: cls });
const c = (cx, cy, r, cls = '') => h('svg:circle', { cx, cy, r, class: cls });
const snow = (seed) => Array.from({ length: 14 }, (_, i) => {
  const x = (i * 97 + seed * 41) % 350 + 5;
  const y = (i * 53 + seed * 29) % 70 + 8;
  return c(x, y, i % 3 ? 1.3 : 2, 'sc__flake');
});

const SCENES = [
  // Valgelata: montagne di ghiaccio con le cime bianche
  { sky: '#cfe3ef', draw: () => [
    p('M0 150 70 50l40 45 50-70 60 80 45-40 95 85z', 'sc__fill'),
    p('M70 50 56 66l14-4 10 8zM160 25l-16 22 16-6 14 8zM265 65l-12 14 12-4 9 5z', 'sc__snow'),
    c(300, 30, 12, 'sc__sun')] },
  // Borgocannella: tetti al tramonto, comignoli che fumano
  { sky: '#f3c99b', draw: () => [
    p('M0 150v-50l30-22 30 22v-12h12v22l28-28 34 30v-20l30-26 30 26v40l24-20 30 24v-10h10v18l20-16 22 18v50z', 'sc__fill'),
    p('M66 84q-6-8 2-14t0-14M310 86q-6-8 2-14t0-14', 'sc__smoke'),
    c(200, 40, 16, 'sc__sun')] },
  // Pinofiocco: il bosco di abeti sotto la neve
  { sky: '#bcd7cf', draw: () => [
    ...[20, 70, 125, 185, 240, 295, 340].map((x, i) => p(`M${x} ${60 + (i % 3) * 14}l-24 40h12l-18 30h60l-18-30h12z`, 'sc__fill')),
    p('M0 150q90-30 180-10t180-8v20z', 'sc__snow')] },
  // Torronia: il castello sulle colline di torrone
  { sky: '#ead7b5', draw: () => [
    p('M0 150q60-50 130-30t120-10 110 20v20z', 'sc__fill'),
    p('M140 118V62h10v-8h8v8h10v-8h8v8h10v56M168 118v-22a10 10 0 0 1 20 0v22M196 118V44h8v-8h8v8h8v74', 'sc__fill'),
    p('M212 36V18l14 6-14 6', 'sc__flag')] },
  // Lumicino: la notte con le lucine appese tra le case
  { sky: '#2b3a55', dark: true, draw: () => [
    p('M0 150V90h50V70l25-18 25 18v80M110 150V96h60v54M180 150V80l30-24 30 24v70M250 150V100h60v-10h50v60', 'sc__fill'),
    p('M0 40q90 40 180 0t180 0', 'sc__wire'),
    ...Array.from({ length: 11 }, (_, i) => c(16 + i * 33, 40 + Math.sin((i * 33 + 16) / 57) * 18 + 8, 4, i % 2 ? 'sc__bulb' : 'sc__bulb sc__bulb--red'))] },
  // Campanella: il campanile con la campana
  { sky: '#e8c3bd', draw: () => [
    p('M0 150q120-30 360-10v10z', 'sc__fill'),
    p('M160 150V54l20-24 20 24v96M168 54h24', 'sc__fill'),
    p('M172 74q0-12 8-12t8 12l3 10h-22zM180 88v3', 'sc__bell'),
    p('M40 150v-30h40v30M280 150v-40h44v40', 'sc__fill')] },
  // Brinamonte: l'osservatorio sulla collina gelata, il cielo pieno di stelle
  { sky: '#3d4e63', dark: true, draw: () => [
    p('M0 150q100-70 200-50t160 20v30z', 'sc__fill'),
    p('M180 96a26 26 0 0 1 52 0zM176 96h60v10h-60zM214 78l20-16', 'sc__fill'),
    ...Array.from({ length: 12 }, (_, i) => c((i * 71) % 340 + 10, (i * 37) % 60 + 10, 1.6, 'sc__star')),
    c(60, 34, 10, 'sc__sun')] },
  // Slittopoli: le piste con le bandierine e i segni delle slitte
  { sky: '#d7e4f0', draw: () => [
    p('M0 150 0 70q120 30 200 60t160 0v20z', 'sc__fill'),
    p('M20 86q100 30 180 64M30 80q100 30 180 64', 'sc__track'),
    p('M90 100V78l14 5-14 5M170 124V100l14 5-14 5', 'sc__flag'),
    p('M90 100V78M170 124V100')] },
  // Zuccherina: i bastoncini di zucchero piantati nella neve
  { sky: '#cfe8dc', draw: () => [
    ...[50, 130, 230, 310].map((x, i) => p(`M${x} 150V${80 + (i % 2) * 16}a16 16 0 0 1 32 0v6`, 'sc__cane')),
    p('M0 150q90-16 180-4t180-4v8z', 'sc__snow')] },
];

/** Lo sfondo di una città. `index` è la posizione della città nell'elenco della partita. */
export function scene(index) {
  const s = SCENES[index % SCENES.length];
  return h('svg:svg', { viewBox: '0 0 360 150', preserveAspectRatio: 'xMidYMax slice', class: `scene${s.dark ? ' scene--dark' : ''}`, 'aria-hidden': 'true' },
    h('svg:rect', { width: 360, height: 150, fill: s.sky }),
    ...snow(index),
    ...s.draw());
}
