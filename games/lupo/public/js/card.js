import { h, fill } from '/js/kit/dom.js';
import { ROLES } from './common.js';

/** Cosa c'è scritto sulla carta, riga per riga. */
function linesOf({ role, ghost, partners, visions }, night) {
  const seen = visions.slice(-4).map((v) => `${v.name}: ${v.wolf ? 'è un lupo' : 'non è un lupo'}`);
  if (ghost) return ['Sei un fantasma.', night && 'Scegli un nome lo stesso: non succede niente, ma da fuori non si capisce.', ...seen];
  const pack = partners.map((p) => {
    if (p.ghost) return `Con te c’era ${p.name}`;
    return `Con te: ${p.name}${p.pick ? `. ${p.sure ? 'Ha scelto' : 'Pensa a'} ${p.pick}` : ''}`;
  });
  return {
    lupo: [night ? 'Scegli chi prendere stanotte.' : 'Di giorno fai finta di niente.', ...(partners.length ? pack : ['Sei l’unico lupo.'])],
    veggente: [night ? 'Scegli un nome: saprai se è un lupo.' : 'Ogni notte scopri se qualcuno è un lupo.', ...seen],
    guardia: [night ? 'Scegli chi proteggere stanotte.' : 'Ogni notte proteggi qualcuno, mai te.'],
    villico: [night ? 'Tu dormi. Scegli un nome lo stesso, così da fuori non si capisce.' : 'Non hai poteri. Trova i lupi.'],
  }[role];
}

/**
 * La carta si legge solo tenendo il dito premuto. Coperta è uguale per tutti, fantasmi compresi;
 * scoperta ha per tutti la stessa forma e gli stessi colori. Si riscrive da sola se cambia mentre la si guarda.
 */
export function secretCard({ small = false, onSeen } = {}) {
  let card = null;
  let night = false;
  const front = h('span', { class: 'lupo-card__front' });
  const say = h('span', { class: 'lupo-card__say' }, 'Tieni premuto per leggerla');
  const el = h('button', { class: `lupo-card${small ? ' lupo-card--small' : ''}`, type: 'button', 'aria-label': 'La tua carta: tieni premuto per leggerla' },
    h('span', { class: 'lupo-card__back' }, h('span', { class: 'lupo-card__mark', 'aria-hidden': 'true' }, '?'), say), front);
  const isOpen = () => el.classList.contains('is-open');

  const paint = () => fill(front,
    h('span', { class: 'lupo-card__role' }, ROLES[card.role].one),
    linesOf(card, night).filter(Boolean).map((t) => h('span', { class: 'lupo-card__line' }, t)));
  const show = () => {
    if (isOpen() || !card) return;
    paint();
    el.classList.add('is-open');
    onSeen?.();
  };
  const hide = () => { el.classList.remove('is-open'); fill(front); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture?.(e.pointerId); show(); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) el.addEventListener(type, hide);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); } });
  el.addEventListener('keyup', hide);

  return {
    el,
    update(s) {
      card = s.you.card;
      night = s.phase === 'night';
      if (isOpen()) paint();
    },
  };
}
