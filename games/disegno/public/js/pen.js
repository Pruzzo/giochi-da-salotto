// Il telefono di chi disegna: il dito sul foglio, e i tratti spediti a piccoli gruppi.
import { createPaper } from './canvas.js';
import { MAX_OP_POINTS, SIDE } from './ink.js';

const SEND_MS = 60; // al massimo circa 16 invii al secondo
const MIN_STEP = 4; // sotto questa distanza (su 1000) un punto non aggiunge niente
const BATCH = 30; // mosse per invio; il server ne accetta 40

/**
 * Si disegna subito sul proprio schermo e si spedisce un gruppo per volta: il prossimo parte quando il server
 * ha confermato. Se cade la rete i tratti aspettano, e ripartono da dove il server era arrivato.
 */
export function createPen({ socket, act, round, onFull, onChange }) {
  const paper = createPaper('Il tuo foglio');
  const { canvas } = paper;
  const pen = { color: 0, size: 0 };
  let waiting = []; // mosse già disegnate qui, non ancora confermate
  let acked = 0; // il numero della prima di loro
  let flying = 0; // quante sono in viaggio adesso
  let ready = false;
  let lost = true;
  let dead = false;
  let last = 0; // quando è partito l'ultimo invio
  let timer = 0;

  function reload() {
    ready = false;
    flying = 0;
    socket.emit('ink:get', null, (data) => {
      if (dead || data?.round !== round) return;
      const mine = waiting.slice(Math.max(0, data.seq - acked));
      const gap = data.seq < acked; // il server ne sa meno di quanto aveva confermato: vale lui
      paper.load(data);
      acked = data.seq;
      waiting = gap ? [] : mine;
      for (const op of waiting) paper.apply(op);
      ready = true;
      onChange();
      pump();
    });
  }

  function pump() {
    clearTimeout(timer);
    timer = 0;
    if (dead || !ready || flying || !waiting.length) return;
    const pause = SEND_MS - (performance.now() - last);
    if (pause > 0) { timer = setTimeout(pump, pause); return; }
    const ops = waiting.slice(0, BATCH);
    flying = ops.length;
    last = performance.now();
    act('ink', { round, from: acked, ops }, (res) => {
      if (dead || !flying) return;
      flying = 0;
      if (!ready || res?.over) return;
      if (res?.wait) { timer = setTimeout(pump, 200); return; }
      if (!res?.ok) { waiting = []; reload(); return; }
      if (res.seq !== acked + ops.length) { waiting = []; reload(); return; } // un altro telefono con lo stesso nome
      waiting.splice(0, ops.length);
      acked = res.seq;
      pump();
    });
  }

  function put(op) {
    paper.apply(op);
    // I punti dello stesso tratto non ancora partiti viaggiano in una mossa sola.
    const prev = waiting[waiting.length - 1];
    if (op[0] === 'p' && prev?.[0] === 'p' && waiting.length > flying && prev.length + op.length <= MAX_OP_POINTS) {
      prev.push(...op.slice(1));
      paper.sheet.seq -= 1;
    } else waiting.push(op);
    pump();
  }

  // ---------- Il dito ----------
  let finger = null;
  let at = null;
  const place = (e) => {
    const box = canvas.getBoundingClientRect();
    const to = (v, size) => Math.round(Math.min(1, Math.max(0, v / size)) * SIDE);
    return [to(e.clientX - box.left, box.width), to(e.clientY - box.top, box.height)];
  };
  const down = (e) => {
    e.preventDefault();
    if (finger !== null || !ready || (e.pointerType === 'mouse' && e.button !== 0)) return; // un dito solo: il palmo non disegna
    if (paper.sheet.full) { onFull(); return; }
    finger = e.pointerId;
    try { canvas.setPointerCapture(finger); } catch { /* dito già alzato */ }
    at = place(e);
    put(['s', pen.color, pen.size, ...at]);
    onChange();
  };
  const move = (e) => {
    if (e.pointerId !== finger) return;
    if (paper.sheet.full) { finger = null; onFull(); return; }
    const events = e.getCoalescedEvents?.() ?? [];
    for (const ev of events.length ? events : [e]) {
      const next = place(ev);
      if (Math.hypot(next[0] - at[0], next[1] - at[1]) < MIN_STEP) continue;
      at = next;
      put(['p', ...at]);
    }
  };
  const up = (e) => { if (e.pointerId === finger) finger = null; };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, up);

  const onLost = () => { lost = true; ready = false; flying = 0; finger = null; };
  socket.on('disconnect', onLost);

  return {
    el: canvas,
    pen,
    get empty() { return paper.sheet.empty; },
    get canUndo() { return !paper.sheet.empty || !!paper.sheet.cleared; },
    undo() { finger = null; if (ready) { put(['u']); onChange(); } },
    clear() { finger = null; if (ready && !paper.sheet.empty) { put(['c']); onChange(); } },
    update() { if (lost) { lost = false; reload(); } },
    destroy() {
      dead = true;
      clearTimeout(timer);
      socket.off('disconnect', onLost);
      paper.destroy();
    },
  };
}
