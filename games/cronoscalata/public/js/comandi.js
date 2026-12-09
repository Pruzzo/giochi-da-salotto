// I modi di guidare dal telefono. Ognuno sceglie il suo nella sala d'attesa e resta ricordato.
// Tutti danno la stessa cosa ai due motori: sterzo da -1 (destra) a 1 (sinistra), gas e freno da 0 a 1,
// e auto = il gas va da solo.
import { h } from '/js/kit/dom.js';

export const MODES = [
  { id: 'facile', nome: 'Gas da solo', riga: 'L\'auto accelera da sola. Tieni premuto a sinistra o a destra per curvare, due dita per frenare.' },
  { id: 'slitta', nome: 'Slitta e pedale', riga: 'A sinistra sposti il pomello per sterzare, a destra il pedale: su gas, giù freno.' },
  { id: 'pollice', nome: 'Pollice unico', riga: 'Appoggia il pollice dove vuoi: di lato sterzi, in su gas, in giù freno.' },
];

const KEY = 'cronoscalata.comandi';
export function modeChoice() {
  try { const m = localStorage.getItem(KEY); return MODES.some((x) => x.id === m) ? m : 'facile'; } catch { return 'facile'; }
}
export function setModeChoice(m) {
  try { localStorage.setItem(KEY, m); } catch { /* pazienza */ }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** I comandi di un modo restano gli stessi da una pagina all'altra della guida. */
const pads = new Map();
export function padFor(mode, onChange) {
  if (!pads.has(mode)) pads.set(mode, createPad(mode, onChange));
  return pads.get(mode);
}

/**
 * I comandi sullo schermo per il modo scelto.
 * onChange() viene chiamata a ogni cambiamento; read() dà { steer, gas, brake, auto }.
 */
export function createPad(mode, onChange) {
  const out = { steer: 0, gas: 0, brake: 0, auto: mode === 'facile' };
  const el = h('div', { class: `drive-pad drive-pad--${mode}` });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  // ogni elemento segue i suoi diti anche fuori dal bordo, e anche quando la pagina cambia sotto il dito
  // (dal 3, 2, 1 alla guida): il dito si ascolta su tutta la finestra, e ognuno riconosce i suoi
  const follow = (target, { down, move, up }) => {
    target.addEventListener('pointerdown', (e) => { e.preventDefault(); down(e); onChange(); });
    addEventListener('pointermove', (e) => { if (move(e) !== false) onChange(); });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (up(e) !== false) onChange(); });
  };
  let clear = () => {};

  if (mode === 'facile') {
    // metà sinistra e metà destra: più vicino al bordo, più si sterza; un dito per parte frena
    const left = h('div', { class: 'drive-pad__half drive-pad__half--l' }, h('span', { 'aria-hidden': 'true' }, '◀'), h('small', {}, 'Sinistra'));
    const right = h('div', { class: 'drive-pad__half drive-pad__half--r' }, h('span', { 'aria-hidden': 'true' }, '▶'), h('small', {}, 'Destra'));
    const hint = h('p', { class: 'drive-pad__hint' }, 'Due dita, una per parte: freno');
    el.append(left, right, hint);
    const fingers = new Map();
    const upd = () => {
      const r = el.getBoundingClientRect();
      let l = 0; let rr = 0;
      for (const x of fingers.values()) {
        const t = (x - r.left) / (r.width || 1);
        if (t < 0.5) l = Math.max(l, 0.4 + 0.6 * clamp((0.5 - t) / 0.4, 0, 1));
        else rr = Math.max(rr, 0.4 + 0.6 * clamp((t - 0.5) / 0.4, 0, 1));
      }
      const both = l > 0 && rr > 0;
      out.steer = both ? 0 : l - rr;
      out.brake = both ? 1 : 0;
      el.classList.toggle('is-braking', both);
      left.classList.toggle('is-on', l > 0 && !both);
      right.classList.toggle('is-on', rr > 0 && !both);
    };
    follow(el, {
      down: (e) => { fingers.set(e.pointerId, e.clientX); upd(); },
      move: (e) => { if (!fingers.has(e.pointerId)) return false; fingers.set(e.pointerId, e.clientX); upd(); },
      up: (e) => { if (!fingers.delete(e.pointerId)) return false; upd(); },
    });
    clear = () => { fingers.clear(); upd(); };
  }

  if (mode === 'slitta') {
    // la slitta: la posizione del pomello è lo sterzo, e lasciandolo torna al centro
    const knobS = h('i', { class: 'drive-pad__knob' });
    const slide = h('div', { class: 'drive-pad__slide', 'aria-label': 'Sterzo' }, knobS);
    const knobP = h('i', { class: 'drive-pad__knob' });
    const pedal = h('div', { class: 'drive-pad__pedal', 'aria-label': 'Gas e freno' },
      h('small', { class: 'drive-pad__gas' }, 'Gas ▲'), h('small', { class: 'drive-pad__brake' }, '▼ Freno'), knobP);
    el.append(slide, pedal);
    let sId = null; let pId = null;
    const steerAt = (e) => {
      const r = slide.getBoundingClientRect(); const half = r.width / 2 - 28;
      const v = clamp((e.clientX - r.left - r.width / 2) / half, -1, 1);
      out.steer = -Math.sign(v) * Math.abs(v) ** 1.4; // un filo per i curvoni, a fondo per i tornanti
      knobS.style.transform = `translateX(${v * half}px)`;
    };
    const pedalAt = (e) => {
      const r = pedal.getBoundingClientRect(); const half = r.height / 2 - 24;
      const v = clamp((r.top + r.height / 2 - e.clientY) / half, -1, 1);
      out.gas = v > 0.12 ? (v - 0.12) / 0.88 : 0;
      out.brake = v < -0.12 ? (-v - 0.12) / 0.88 : 0;
      knobP.style.transform = `translateY(${-v * half}px)`;
      pedal.classList.toggle('is-gas', out.gas > 0); pedal.classList.toggle('is-brake', out.brake > 0);
    };
    const restS = () => { out.steer = 0; knobS.style.transform = ''; };
    const restP = () => { out.gas = 0; out.brake = 0; knobP.style.transform = ''; pedal.classList.remove('is-gas', 'is-brake'); };
    follow(slide, {
      down: (e) => { sId = e.pointerId; steerAt(e); },
      move: (e) => { if (e.pointerId !== sId) return false; steerAt(e); },
      up: (e) => { if (e.pointerId !== sId) return false; sId = null; restS(); },
    });
    follow(pedal, {
      down: (e) => { pId = e.pointerId; pedalAt(e); },
      move: (e) => { if (e.pointerId !== pId) return false; pedalAt(e); },
      up: (e) => { if (e.pointerId !== pId) return false; pId = null; restP(); },
    });
    clear = () => { sId = null; pId = null; restS(); restP(); };
  }

  if (mode === 'pollice') {
    // il punto dove si appoggia il pollice diventa il centro
    const ring = h('div', { class: 'drive-pad__ring', hidden: true }, h('small', { class: 'drive-pad__gas' }, 'Gas'), h('small', { class: 'drive-pad__brake' }, 'Freno'));
    const dot = h('i', { class: 'drive-pad__knob drive-pad__dot', hidden: true });
    const hint = h('p', { class: 'drive-pad__hint' }, 'Appoggia il pollice dove vuoi');
    el.append(ring, dot, hint);
    const R = 56;
    let id = null; let ox = 0; let oy = 0;
    const at = (e) => {
      const r = el.getBoundingClientRect();
      const dx = clamp(e.clientX - r.left - ox, -R, R); const dy = clamp(e.clientY - r.top - oy, -R, R);
      dot.style.left = `${ox + dx}px`; dot.style.top = `${oy + dy}px`;
      const sx = dx / R; const sy = -dy / R;
      out.steer = Math.abs(sx) < 0.1 ? 0 : -(sx - Math.sign(sx) * 0.1) / 0.9;
      out.gas = sy > 0.15 ? (sy - 0.15) / 0.85 : 0;
      out.brake = sy < -0.15 ? (-sy - 0.15) / 0.85 : 0;
    };
    const rest = () => { id = null; ring.hidden = true; dot.hidden = true; hint.hidden = false; out.steer = 0; out.gas = 0; out.brake = 0; };
    follow(el, {
      down: (e) => {
        if (id !== null) return;
        id = e.pointerId;
        const r = el.getBoundingClientRect();
        ox = clamp(e.clientX - r.left, R, r.width - R); oy = clamp(e.clientY - r.top, R * 0.6, r.height - R * 0.6);
        ring.style.left = `${ox}px`; ring.style.top = `${oy}px`;
        ring.hidden = false; dot.hidden = false; hint.hidden = true;
        at(e);
      },
      move: (e) => { if (e.pointerId !== id) return false; at(e); },
      up: (e) => { if (e.pointerId !== id) return false; rest(); },
    });
    clear = rest;
  }

  return { el, read: () => ({ ...out }), release() { clear(); } };
}
