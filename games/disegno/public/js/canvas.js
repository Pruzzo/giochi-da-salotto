// Il foglio su canvas: lo ridisegna alla misura dello schermo e lo tiene allineato al server.
import { h } from '/js/kit/dom.js';
import { COLORS, Sheet, SIDE, SIZES } from './ink.js';

/**
 * Il disegno sullo schermo. I tratti finiti stanno su un canvas nascosto; a ogni fotogramma si rifà solo l'ultimo,
 * per intero: così la linea è la stessa su telefono e TV, comunque siano arrivati i punti.
 */
export function createPaper(label) {
  const canvas = h('canvas', { class: 'paper', role: 'img', 'aria-label': label });
  const g = canvas.getContext('2d');
  const back = document.createElement('canvas');
  const under = back.getContext('2d');
  let sheet = new Sheet();
  let settled = 0; // quanti tratti sono già sul canvas nascosto
  let unit = 1;
  let frame = 0;

  /** Una curva morbida: passa a metà tra un punto e il successivo. */
  function line(c, { color, size, xy }) {
    const last = xy.length - 2;
    c.strokeStyle = COLORS[color];
    c.lineWidth = SIZES[size] * unit;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(xy[0] * unit, xy[1] * unit);
    for (let i = 2; i < last; i += 2) {
      c.quadraticCurveTo(xy[i] * unit, xy[i + 1] * unit, ((xy[i] + xy[i + 2]) / 2) * unit, ((xy[i + 1] + xy[i + 3]) / 2) * unit);
    }
    c.lineTo(xy[last] * unit, xy[last + 1] * unit); // un tocco solo lascia un punto tondo
    c.stroke();
  }

  function paint() {
    frame = 0;
    const { strokes } = sheet;
    for (; settled < strokes.length - 1; settled += 1) line(under, strokes[settled]);
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!strokes.length) return;
    g.drawImage(back, 0, 0);
    line(g, strokes[strokes.length - 1]);
  }
  const soon = () => { frame ||= requestAnimationFrame(paint); };
  /** Annullato, cancellato o cambiato misura: si riparte dal foglio bianco. */
  function redraw() {
    under.clearRect(0, 0, back.width, back.height);
    settled = 0;
    soon();
  }

  const watch = new ResizeObserver(() => {
    const px = Math.round(canvas.clientWidth * Math.min(3, window.devicePixelRatio || 1));
    if (!px || px === canvas.width) return;
    for (const c of [canvas, back]) { c.width = px; c.height = px; }
    unit = px / SIDE;
    redraw();
  });
  watch.observe(canvas);

  return {
    canvas,
    get sheet() { return sheet; },
    load(data) { sheet = new Sheet(data); redraw(); },
    apply(op) {
      const what = sheet.apply(op);
      if (what === 'all') redraw();
      else if (what) soon();
    },
    destroy() { watch.disconnect(); cancelAnimationFrame(frame); },
  };
}

/** Il foglio della TV: riceve le mosse una dopo l'altra; se ne manca una, o torna la rete, chiede tutto. */
export function livePaper(socket, round, label) {
  const paper = createPaper(label);
  let ready = false;
  let dead = false;

  function sync() {
    ready = false;
    socket.emit('ink:get', null, (data) => {
      if (dead || data?.round !== round) return;
      paper.load(data);
      ready = true;
    });
  }
  function onInk(msg) {
    if (msg.round !== round || !ready) return; // la risposta a 'ink:get' le contiene già
    if (msg.from > paper.sheet.seq) { sync(); return; }
    for (const op of msg.ops.slice(paper.sheet.seq - msg.from)) paper.apply(op);
  }
  let lost = true;
  const onLost = () => { lost = true; ready = false; };
  socket.on('ink', onInk);
  socket.on('disconnect', onLost);

  return {
    el: paper.canvas,
    /** Da chiamare a ogni stato: dopo una caduta di rete lo stato dice che siamo di nuovo dentro. */
    update() { if (lost) { lost = false; sync(); } },
    destroy() {
      dead = true;
      socket.off('ink', onInk);
      socket.off('disconnect', onLost);
      paper.destroy();
    },
  };
}
