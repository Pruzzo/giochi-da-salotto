// Gli edifici della piazza: bancarella, osteria degli elfi, banco dei pegni, stazione.
// Più la slitta del viaggio. Tratto d'inchiostro, un dettaglio in rosso, come i disegni dei giochi.
import { h } from '/js/kit/dom.js';

const p = (d, cls) => h('svg:path', { d, class: cls });
const c = (cx, cy, r, cls) => h('svg:circle', { cx, cy, r, class: cls });
const art = (cls, ...kids) => h('svg:svg', { viewBox: '0 0 120 90', class: `bld ${cls}`, 'aria-hidden': 'true' }, ...kids);

const DRAW = {
  // il banco con la tenda a strisce
  bancarella: () => art('bld--stall',
    p('M14 34h92l-6-16H20z', 'bld__paper'),
    p('M20 18h11.4l-3 16H14zM42.8 18h11.4l-1.4 16H39.4zM65.6 18h11.4l1.6 16H65zM88.4 18H100l6 16H91z', 'bld__red'),
    p('M14 34h92l-6-16H20zM14 34q5.7 6 11.4 0 5.7 6 11.4 0 5.7 6 11.4 0 5.7 6 11.4 0 5.7 6 11.4 0 5.7 6 11.4 0 5.7 6 11.4 0 5.7 6 11.4 0'),
    p('M22 40v40M98 40v40M14 58h92v10H14z'),
    p('M30 58v-8h10v8M50 58v-6h8v6M66 58v-10h12v10M84 58v-7h8v7')),
  // la casa di legno con l'insegna e il boccale
  osteria: () => art('bld--inn',
    p('M16 40 60 12l44 28M24 35v45h72V35'),
    p('M50 80V58h20v22M32 48h12v12H32zM76 48h12v12H76z'),
    p('M96 44h16M106 44v6M100 50h12v14h-12z'),
    p('M102 53h6v8h-6zM108 55h2v4h-2', 'bld__red')),
  // la bottega con le tre palle appese
  pegni: () => art('bld--pawn',
    p('M18 30h84v50H18zM12 30h96v-8H12z'),
    p('M28 80V48h22v32M60 44h32v20H60z'),
    p('M84 14V6M76 14h16'),
    c(76, 18, 4.5, 'bld__red-fill'), c(92, 18, 4.5, 'bld__red-fill'), c(84, 26, 4.5, 'bld__red-fill')),
  // la stazione con l'orologio e i binari
  stazione: () => art('bld--station',
    p('M14 40h92v32H14zM8 40 60 20l52 20'),
    c(60, 32, 7, 'bld__paper'), p('M60 28v4l3 2', 'bld__red'),
    p('M24 72V52h14v20M82 72V52h14v20M48 52h24v12H48z'),
    p('M4 80h112M4 86h112M14 80v6M34 80v6M54 80v6M74 80v6M94 80v6M114 80v6')),
};

export function building(kind) {
  return (DRAW[kind] ?? DRAW.bancarella)();
}

/** La slitta di Babbo Natale, presa in prestito per il viaggio. */
export function sleigh() {
  return h('svg:svg', { viewBox: '0 0 160 70', class: 'sleigh', 'aria-hidden': 'true' },
    p('M6 52h82q14 0 16-12M18 52v-6M70 52v-6'),
    p('M20 46h50q8 0 10-10l3-14H36q-8 0-10 8l-6 16z', 'bld__red-fill'),
    p('M20 46h50q8 0 10-10l3-14H36q-8 0-10 8l-6 16z'),
    p('M44 22q2-10 12-10h8q8 0 8 10', 'bld__paper'),
    p('M83 30h24M112 36l10-8h16l4 6-6 10h-20zM118 44v10M134 44v10M138 28l4-10 4 2M142 18l4-6'),
    c(146, 32, 1.6, 'bld__red-fill'));
}
