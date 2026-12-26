// Il foglio su canvas: lo ridisegna alla misura dello schermo e lo tiene allineato al server.
import { h } from '/js/kit/dom.js';
import { COLORS, Sheet, SIDE, SIZES } from './ink.js';

/** Il disegno sullo schermo. `paint(what)` ridisegna tutto ('all') o aggiunge solo l'ultimo pezzo ('stroke'). */
export function createPaper(label) {
  const canvas = h('canvas', { class: 'paper', role: 'img', 'aria-label': label });
  const g = canvas.getContext('2d');
  let sheet = new Sheet();
  let done = 0; // quanti punti dell'ultimo tratto sono già sullo schermo
  let unit = 1;

  /** Curva morbida tra i punti, a pezzi: ogni pezzo va da una metà alla successiva. */
  function line({ color, size, xy }, from) {
    const n = xy.length / 2;
    const at = (i) => [xy[i * 2] * unit, xy[i * 2 + 1] * unit];
    const half = (i) => { const [a, b] = at(i); const [c, d] = at(i + 1); return [(a + c) / 2, (b + d) / 2]; };
    g.strokeStyle = COLORS[color];
    g.fillStyle = COLORS[color];
    g.lineWidth = SIZES[size] * unit;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (n === 1) {
      g.beginPath();
      g.arc(...at(0), g.lineWidth / 2, 0, Math.PI * 2);
      g.fill();
      return;
    }
    const start = Math.max(0, from - 2);
    g.beginPath();
    g.moveTo(...(start === 0 ? at(0) : half(start)));
    for (let i = start + 1; i < n - 1; i += 1) g.quadraticCurveTo(...at(i), ...half(i));
    g.lineTo(...at(n - 1));
    g.stroke();
  }

  function paint(what = 'all') {
    if (!what) return;
    const last = sheet.strokes[sheet.strokes.length - 1];
    if (what === 'stroke' && last) line(last, done < last.xy.length / 2 ? done : 0);
    else {
      g.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of sheet.strokes) line(s, 0);
    }
    done = last ? last.xy.length / 2 : 0;
  }

  const watch = new ResizeObserver(() => {
    const px = Math.round(canvas.clientWidth * Math.min(3, window.devicePixelRatio || 1));
    if (!px || px === canvas.width) return;
    canvas.width = px;
    canvas.height = px;
    unit = px / SIDE;
    paint();
  });
  watch.observe(canvas);

  return {
    canvas,
    get sheet() { return sheet; },
    load(data) { sheet = new Sheet(data); paint(); },
    apply(op) { if (op[0] === 's') done = 0; paint(sheet.apply(op)); },
    destroy: () => watch.disconnect(),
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
