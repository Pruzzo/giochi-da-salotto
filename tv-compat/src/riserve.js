// Quello che manca a un browser del 2013 e che le pagine della TV usano davvero. Niente di più.
import 'core-js/es/symbol/index.js';
import 'core-js/es/promise/index.js';
import 'core-js/es/map/index.js';
import 'core-js/es/set/index.js';
import 'core-js/es/object/assign.js';
import 'core-js/es/object/entries.js';
import 'core-js/es/object/values.js';
import 'core-js/es/object/from-entries.js';
import 'core-js/es/array/from.js';
import 'core-js/es/array/of.js';
import 'core-js/es/array/at.js';
import 'core-js/es/array/fill.js';
import 'core-js/es/array/find.js';
import 'core-js/es/array/find-index.js';
import 'core-js/es/array/includes.js';
import 'core-js/es/array/flat.js';
import 'core-js/es/array/flat-map.js';
import 'core-js/es/array/iterator.js';
import 'core-js/es/typed-array/methods.js';
import 'core-js/es/string/at.js';
import 'core-js/es/string/includes.js';
import 'core-js/es/string/starts-with.js';
import 'core-js/es/string/ends-with.js';
import 'core-js/es/string/pad-start.js';
import 'core-js/es/string/repeat.js';
import 'core-js/es/string/iterator.js';
import 'core-js/es/number/is-integer.js';
import 'core-js/es/number/is-finite.js';
import 'core-js/es/math/hypot.js';
import 'core-js/es/math/sign.js';
import 'core-js/es/math/trunc.js';
import 'core-js/web/queue-microtask.js';
import 'core-js/web/dom-collections.js';

const proto = Element.prototype;
const node = (x) => (x && x.nodeType ? x : document.createTextNode(String(x)));
const bundle = (list) => {
  const f = document.createDocumentFragment();
  for (let i = 0; i < list.length; i++) f.appendChild(node(list[i]));
  return f;
};
const give = (target, name, fn) => { if (!target[name]) Object.defineProperty(target, name, { value: fn, configurable: true, writable: true }); };

[proto, DocumentFragment.prototype].forEach((p) => {
  give(p, 'append', function append(...list) { this.appendChild(bundle(list)); });
  give(p, 'prepend', function prepend(...list) { this.insertBefore(bundle(list), this.firstChild); });
  give(p, 'replaceChildren', function replaceChildren(...list) {
    while (this.lastChild) this.removeChild(this.lastChild);
    this.appendChild(bundle(list));
  });
});
give(proto, 'remove', function remove() { if (this.parentNode) this.parentNode.removeChild(this); });
give(proto, 'matches', proto.webkitMatchesSelector || proto.msMatchesSelector);
give(proto, 'closest', function closest(sel) {
  for (let el = this; el && el.nodeType === 1; el = el.parentNode) if (el.matches(sel)) return el;
  return null;
});

// innerHTML sui disegni SVG: si fa leggere a un <div>, che lo capisce, e si spostano i pezzi.
if (!('innerHTML' in document.createElementNS('http://www.w3.org/2000/svg', 'svg'))) {
  Object.defineProperty(SVGElement.prototype, 'innerHTML', {
    configurable: true,
    set(html) {
      const box = document.createElement('div');
      box.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${html}</svg>`;
      this.replaceChildren();
      while (box.firstChild.firstChild) this.appendChild(box.firstChild.firstChild);
    },
  });
}

// classList.toggle(nome, sì/no) e add/remove con più nomi.
const list = document.createElement('i').classList;
const lists = Object.getPrototypeOf(list);
list.toggle('a', false);
if (list.contains('a')) {
  lists.toggle = function toggle(name, force) {
    const on = force === undefined ? !this.contains(name) : Boolean(force);
    if (on) this.add(name); else this.remove(name);
    return on;
  };
}
list.add('b', 'c');
if (!list.contains('c')) {
  ['add', 'remove'].forEach((name) => {
    const one = lists[name];
    lists[name] = function many(...names) { names.forEach((n) => one.call(this, n)); };
  });
}

if (!window.requestAnimationFrame) window.requestAnimationFrame = window.webkitRequestAnimationFrame || ((fn) => setTimeout(() => fn(Date.now()), 16));
if (!window.performance) window.performance = {};
if (!performance.now) { const from = Date.now(); performance.now = () => Date.now() - from; }

// Chi vuole sapere quando un elemento cambia misura lo chiede qui: il motore avvisa dopo ogni giro.
if (!window.ResizeObserver) {
  const watchers = [];
  window.ResizeObserver = function ResizeObserver(done) {
    const seen = [];
    const me = {
      check() {
        const changed = seen.filter((s) => {
          const w = s.el.clientWidth; const h = s.el.clientHeight;
          if (w === s.w && h === s.h) return false;
          s.w = w; s.h = h;
          return true;
        });
        if (changed.length) done(changed.map((s) => ({ target: s.el })));
      },
      observe(el) { seen.push({ el, w: -1, h: -1 }); setTimeout(me.check, 0); },
      disconnect() { seen.length = 0; const at = watchers.indexOf(me); if (at >= 0) watchers.splice(at, 1); },
    };
    watchers.push(me);
    return me;
  };
  window.tvMisurati = () => watchers.slice().forEach((w) => w.check());
}

// La ruota di Nomi, cose e città: gira con quello che c'è, un angolo alla volta. Se la TV salta dei passi arriva comunque in tempo.
let angle = 0;
if (!proto.animate) {
  /** La curva cubic-bezier(x1, y1, x2, y2), cercando il punto per bisezione. */
  const curve = ([x1, y1, x2, y2]) => (x) => {
    const at = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
    let lo = 0; let hi = 1;
    for (let i = 0; i < 20; i++) { const t = (lo + hi) / 2; if (at(x1, x2, t) < x) lo = t; else hi = t; }
    return at(y1, y2, lo);
  };
  const degrees = (frame) => parseFloat(/rotate\(([-\d.]+)deg\)/.exec(frame.transform)[1]);
  proto.animate = function animate(frames, { duration, easing }) {
    const ease = curve(/\((.*)\)/.exec(easing)[1].split(',').map(parseFloat));
    const [a, b] = [degrees(frames[0]), degrees(frames[1])];
    let from = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - from) / duration);
      angle = a + (b - a) * ease(t);
      window.tvStile(this, 'transform', `rotate(${angle}deg)`);
      if (t < 1) return;
      clearInterval(handle);
      if (me.onfinish) me.onfinish();
    };
    const handle = setInterval(step, 50);
    const me = { onfinish: null, cancel() { clearInterval(handle); }, set currentTime(ms) { from = performance.now() - ms; } };
    return me;
  };
  window.DOMMatrixReadOnly = function DOMMatrixReadOnly() { this.a = Math.cos((angle * Math.PI) / 180); this.b = Math.sin((angle * Math.PI) / 180); };
}

// Su queste TV il movimento va a scatti: la pagina si comporta come con «riduci animazioni», che i giochi rispettano già.
const media = window.matchMedia;
window.matchMedia = (query) => {
  if (/prefers-reduced-motion:\s*reduce/.test(query)) return { matches: true, media: query, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} };
  if (/hover:\s*hover/.test(query)) return { matches: false, media: query, addListener() {}, removeListener() {} };
  return media.call(window, query);
};

// Le foto in WebP: finché non è provato che questa TV le legge, si chiedono in PNG.
window.tvFoto = '?png';
const probe = new Image();
probe.onload = () => { if (probe.width === 1) window.tvFoto = ''; };
probe.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';

// Un tratto lungo zero con la punta tonda è un punto (gli occhi in «Disegna e indovina»): qui non si vedrebbe, quindi si allunga di un niente.
const pen = CanvasRenderingContext2D.prototype;
const { moveTo, lineTo } = pen;
pen.moveTo = function (x, y) { this.__at = [x, y]; return moveTo.call(this, x, y); };
pen.lineTo = function (x, y) {
  const at = this.__at;
  this.__at = [x, y];
  return lineTo.call(this, at && at[0] === x && at[1] === y ? x + 0.01 : x, y);
};

// Qui nessuno avvisa quando un carattere è arrivato: si aspetta un momento, che di solito basta.
if (!document.fonts) Object.defineProperty(document, 'fonts', { get: () => ({ ready: new Promise((ok) => { setTimeout(ok, 700); }) }) });
