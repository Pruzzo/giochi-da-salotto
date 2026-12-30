// Il motore di stile per le TV vecchie: applica le regole preparate da css.mjs.
// Un browser del 2013 non conosce var(), grid, gap, aspect-ratio e :has(). Qui si calcolano i valori sullo schermo vero,
// si scrive un foglio di stile con soli pixel e si mettono al loro posto gli elementi delle griglie.
// Si rifà tutto quando la pagina cambia, prima che venga ridisegnata (MutationObserver).
import { commas, createMath, mixColors, substitute } from './calcoli.js';

const CQ = /(-?\d*\.?\d+)cq(w|h|i|b|min|max)\b/g;
const BUMP = ':not(._)'; // pareggia il peso di [data-v], vedi `rule`
const REPLACED = /^(img|svg|canvas|video)$/i;
const FLEX_ALIGN = { start: 'flex-start', end: 'flex-end', stretch: 'stretch', center: 'center', baseline: 'baseline' };

export function createEngine({ regole, fotogrammi, token, has, caratteri }) {
  // I caratteri stanno in un foglio a parte, scritto come testo: aggiunti con insertRule, WebKit li scarica ma lascia il testo invisibile.
  const fontsEl = document.createElement('style');
  fontsEl.appendChild(document.createTextNode(caratteri.map((f) => (
    `@font-face{font-family:${f.famiglia};src:url(${f.file}) format("woff");font-weight:${f.peso};font-style:${f.stile}}`)).join('\n')));
  document.head.appendChild(fontsEl);
  const sheetEl = document.createElement('style');
  document.head.appendChild(sheetEl);
  const sheet = sheetEl.sheet;

  let math = null;
  let globals = {};
  let builtFor = '';
  let slots = []; // per ogni regola del foglio, il numero d'ordine di quella da cui viene
  let variants = {};
  let active = []; // le regole che valgono su questo schermo
  let boxes = [];
  let pass = 0;
  let round = 0;
  let marked = [];
  let styled = [];
  let settled = []; // le griglie e i loro elementi, con le misure che avevano appena sistemati
  let holders = []; // i contenitori delle misure cq*
  const NONE = {};

  // ---------- Variabili ----------

  const style = () => document.documentElement.getAttribute('data-style') || '';
  const getGlobal = (name) => (name in globals ? globals[name] : null);

  function setGlobals() {
    const raw = { ...token[''], ...(token[style()] || {}) };
    globals = {};
    // Il quadretto della TV: 27 in altezza, 48 in larghezza, quello che ci sta.
    raw['--q'] = `${Math.min(innerHeight / 27, innerWidth / 48)}px`;
    const solve = (name) => {
      if (!(name in globals) && name in raw) {
        globals[name] = null; // se una variabile cita sé stessa
        globals[name] = substitute(raw[name], solve);
      }
      return getGlobal(name);
    };
    Object.keys(raw).forEach(solve);
  }

  /** Lo stato di un elemento in questo giro. */
  function info(el) {
    if (!el.__c || el.__c.pass !== pass) el.__c = { pass, defs: null, env: null, box: null, marks: [], hs: [] };
    return el.__c;
  }

  function env(el) {
    if (!el || el.nodeType !== 1) return globals;
    const me = info(el);
    if (me.env) return me.env;
    const above = env(el.parentNode);
    const own = el.__vars || me.defs ? { ...me.defs, ...el.__vars } : null;
    if (!own) { me.env = above; return above; }
    const mine = Object.create(above);
    me.env = mine;
    const open = {};
    const get = (name) => {
      if (name in own && !(name in open)) {
        open[name] = true;
        mine[name] = substitute(own[name], get);
      }
      return name in mine ? mine[name] : null;
    };
    Object.keys(own).forEach(get);
    return mine;
  }

  // ---------- Dichiarazioni ----------

  /** Da [proprietà, valore] a coppie già calcolate; vuoto se non si può (come farebbe un browser). */
  function resolve(prop, value, get, el) {
    let v = substitute(value, get);
    if (v === null) return [];
    if (el && v.indexOf('cq') >= 0) v = v.replace(CQ, (_, n, unit) => `${(n * share(el, unit)) / 100}px`);
    if (v.indexOf('color-mix(') >= 0) v = mixColors(v);
    if (v === null) return [];
    // width: min(100%, X) si scrive in due: larghezza X, massimo 100%.
    if ((prop === 'width' || prop === 'height') && /^min\(/.test(v)) {
      const list = commas(v.slice(4, -1));
      const pct = list.filter((x) => /^[\d.]+%$/.test(x));
      if (list.length === 2 && pct.length === 1) {
        const other = math.solve(list[list[0] === pct[0] ? 1 : 0]);
        return other === null ? [] : [[prop, other], [`max-${prop}`, pct[0]]];
      }
    }
    v = math.solve(v);
    return v === null ? [] : [[prop, v]];
  }

  /** Quanto misura il contenitore più vicino, per le unità cq*. Al primo giro non si sa ancora: poi si rifà. */
  function share(el, unit) {
    let n = el.parentNode;
    while (n && n.nodeType === 1 && !/size$/.test((info(n).defs || NONE)['--contenitore'] || '')) n = n.parentNode;
    let size = { w: innerWidth, h: innerHeight }; // senza contenitore vale la finestra
    if (n && n.nodeType === 1) {
      if (!info(n).holder) { info(n).holder = true; holders.push(n); }
      size = n.__cq || (n.__cq = inside(n));
    }
    const { w, h } = size;
    return unit === 'w' || unit === 'i' ? w : unit === 'h' || unit === 'b' ? h : Math[unit](w, h);
  }
  const inside = (n) => {
    const c = css(n);
    return { w: n.clientWidth - num(c.paddingLeft) - num(c.paddingRight), h: n.clientHeight - num(c.paddingTop) - num(c.paddingBottom) };
  };

  const textOf = (list, get, el) => list.map(([p, v]) => {
    const bang = / !important$/.test(v) ? ' !important' : '';
    return resolve(p, bang ? v.slice(0, -11) : v, get, el).map(([a, b]) => `${a}:${b}${bang}`).join(';');
  }).filter(Boolean).join(';');

  const insert = (css, order, at) => {
    try {
      sheet.insertRule(css, at);
      slots.splice(at, 0, order);
      return true;
    } catch (e) {
      return false; // un selettore o un valore che questo browser non conosce
    }
  };

  /** Mette `piece` in fondo al selettore, ma prima di ::before e ::after. */
  const rule = (sels, piece, text) => `${sels.map((s) => {
    const at = s.indexOf('::');
    return at < 0 ? s + piece : s.slice(0, at) + piece + s.slice(at);
  }).join(',')}{${text}}`;
  const bare = (sels) => sels.map((s) => s.replace(/::[\w-]+$/, '') || '*').join(',');

  /** Riscrive tutto il foglio: all'inizio, e quando cambiano lo schermo o lo stile. */
  function build() {
    math = createMath({ w: innerWidth, h: innerHeight, rem: 16 });
    setGlobals();
    while (sheet.cssRules.length) sheet.deleteRule(sheet.cssRules.length - 1);
    slots = [];
    variants = {};
    fotogrammi.forEach(({ nome, testo }) => {
      const body = substitute(testo, getGlobal);
      if (body !== null) insert(`@-webkit-keyframes ${nome}{${body}}`, -1, slots.length) || insert(`@keyframes ${nome}{${body}}`, -1, slots.length);
    });
    active = [];
    boxes = [];
    regole.forEach((r, order) => {
      if (r.m && !matchMedia(r.m).matches) return;
      if (r.d) {
        const text = textOf(r.d, getGlobal);
        if (text) insert(rule(r.s, BUMP, text), order, slots.length);
      }
      // Le regole che cambiano da un elemento all'altro si scrivono quando si incontra l'elemento.
      if (r.v || r.e) active.push({ order, sel: bare(r.s), r });
      if (r.l && r.s[0].indexOf('::') < 0) boxes.push({ order, w: r.w, sel: r.s.join(','), l: r.l });
    });
    boxes.sort((a, b) => a.w - b.w || a.order - b.order);
    active.sort((a, b) => a.r.w - b.r.w || a.order - b.order);
  }

  /** La regola `order` con un certo testo: si scrive una volta, chi la usa la richiama con data-v. */
  function variant(item, text) {
    const known = variants[item.order] || (variants[item.order] = { n: 0 });
    if (!known[text]) {
      known[text] = `${item.order}-${known.n++}`;
      let at = 0;
      while (at < slots.length && slots[at] <= item.order) at++;
      insert(rule(item.r.s, `[data-v~="${known[text]}"]`, text), item.order, at);
    }
    return known[text];
  }

  const all = (sel) => { try { return document.querySelectorAll(sel); } catch (e) { return []; } };
  const each = (list, fn) => { for (let i = 0; i < list.length; i++) fn(list[i]); };

  function mark(el, attr, names) {
    const next = names.join(' ');
    if ((el.getAttribute(attr) || '') === next) return;
    if (next) el.setAttribute(attr, next); else el.removeAttribute(attr);
  }

  // ---------- Un giro completo ----------

  function run(again) {
    pass++;
    holders = [];
    const key = `${style()} ${innerWidth}x${innerHeight}`;
    if (key !== builtFor || Object.keys(variants).some((k) => variants[k].n > 400)) { builtFor = key; build(); }

    const before = marked;
    marked = [];
    const touch = (el) => { const me = info(el); if (!me.seen) { me.seen = true; marked.push(el); } return me; };

    has.forEach(([id, subject, inner]) => each(all(subject), (el) => { if (el.querySelector(inner)) touch(el).hs.push(id); }));
    marked.forEach((el) => mark(el, 'data-h', el.__c.hs));
    before.forEach((el) => { if (el.__c.pass !== pass) { mark(el, 'data-h', []); } });

    window.__t && window.__t.push(Date.now());
    active.forEach(({ sel, r }) => {
      if (r.v) each(all(sel), (el) => { const me = touch(el); me.defs = { ...me.defs, ...r.v }; });
    });
    window.__t && window.__t.push(Date.now());
    active.forEach((item) => {
      if (!item.r.e) return;
      each(all(item.sel), (el) => {
        const vars = env(el);
        const text = textOf(item.r.e, (name) => (name in vars ? vars[name] : null), el);
        if (text) touch(el).marks.push(variant(item, text));
      });
    });
    window.__t && window.__t.push(Date.now());
    marked.forEach((el) => { mark(el, 'data-v', el.__c.marks); if (!el.__c.hs.length) mark(el, 'data-h', []); });
    before.forEach((el) => { if (el.__c.pass !== pass) mark(el, 'data-v', []); });

    // Si tolgono le misure del giro prima, poi si rimette tutto al suo posto.
    window.__t && window.__t.push(Date.now());
    styled.forEach((el) => { each(Object.keys(el.__own), (p) => el.style.removeProperty(p)); el.__own = null; });
    styled = [];
    window.__t && window.__t.push(Date.now());
    // Le variabili scritte dentro un disegno: fill="var(--paper)", style="stroke: var(--ink)".
    each(all('[fill*="var("], [stroke*="var("], [style*="var("]'), (el) => {
      if (!el.__drawn) {
        el.__drawn = ['fill', 'stroke'].map((p) => [p, el.getAttribute(p)]).filter(([, v]) => v && v.indexOf('var(') >= 0);
        (el.getAttribute('style') || '').split(';').forEach((d) => { const at = d.indexOf(':'); if (at > 0) el.__drawn.push([d.slice(0, at).trim(), d.slice(at + 1).trim()]); });
      }
      const vars = env(el);
      el.__drawn.forEach(([p, v]) => resolve(p, v, (name) => (name in vars ? vars[name] : null), el).forEach(([a, b]) => el.style.setProperty(a, b, '')));
    });
    boxes.forEach(({ sel, l }) => each(all(sel), (el) => {
      const me = info(el);
      if (!me.box) me.box = {};
      const vars = env(el);
      l.forEach(([p, v]) => resolve(p, v, (name) => (name in vars ? vars[name] : null), el).forEach(([a, b]) => { me.box[a] = b; }));
    }));
    window.__t && window.__t.push(Date.now());
    // Si scende solo dove c'è qualcosa da mettere a posto: ogni misura costa, su una TV.
    boxes.forEach(({ sel }) => each(all(sel), (el) => {
      const b = info(el).box;
      if (!b || !(/grid$/.test(b.display) || b['row-gap'] || b['column-gap'] || b['aspect-ratio'])) return;
      for (let n = el; n && n.nodeType === 1 && !info(n).deep; n = n.parentNode) info(n).deep = true;
    }));
    settled = [];
    round++;
    visit(document.body);
    // La misura di una griglia può dipendere da una che viene dopo: se qualcosa si è mosso, si rifà.
    if (settled.some(([el, w, h]) => Math.abs(wide(el) - w) > 1 || Math.abs(tall(el) - h) > 1)) { round++; visit(document.body); }
    // Se un contenitore non misura quanto si pensava, i conti con cq* vanno rifatti con la misura vera.
    const moved = holders.filter((n) => { const was = n.__cq; n.__cq = inside(n); return Math.abs(was.w - n.__cq.w) > 1 || Math.abs(was.h - n.__cq.h) > 1; });
    if (moved.length && !(again > 1)) run((again || 0) + 1);
  }

  // ---------- Misure ----------

  const box = (el) => (el.__c && el.__c.pass === pass && el.__c.box) || NONE;
  const css = (el) => getComputedStyle(el, null);
  const num = (v) => parseFloat(v) || 0;

  function set(el, prop, value) {
    if (!el.__own) { el.__own = {}; styled.push(el); }
    el.__own[prop] = true;
    if (value === '') el.style.removeProperty(prop); else el.style.setProperty(prop, value, '');
  }
  const px = (el, prop, n) => set(el, prop, `${Math.round(n * 100) / 100}px`);

  const wide = (el) => (el.offsetWidth === undefined ? num(css(el).width) : el.offsetWidth);
  const tall = (el) => (el.offsetHeight === undefined ? num(css(el).height) : el.offsetHeight);

  /** Una lunghezza in pixel. `base` è quanto vale 100%; null se non è una lunghezza. */
  function length(value, el, base) {
    const v = value && math.read(value);
    if (!v) return null;
    let total = 0;
    for (const u of Object.keys(v)) {
      if (u === 'px' || u === '') total += v[u];
      else if (u === '%') { if (base === undefined) return null; total += (v[u] * base) / 100; } else if (u === 'em') total += v[u] * num(css(el).fontSize);
      else return null;
    }
    return total;
  }
  const gap = (el, name) => length(box(el)[name], el) || 0;

  const kids = (el) => {
    const out = [];
    for (let k = el.firstElementChild; k; k = k.nextElementSibling) {
      const c = css(k);
      if (c.display === 'none' || (!(k.__c && k.__c.pass === pass && k.__c.item) && (c.position === 'absolute' || c.position === 'fixed'))) continue;
      out.push(k);
    }
    return out;
  };
  const isText = (n) => n.nodeType === 3 && /\S/.test(n.data);
  const hasText = (el) => { for (let n = el.firstChild; n; n = n.nextSibling) if (isText(n)) return true; return false; };

  /** Mette a posto un elemento e quello che contiene. Con `rough` basta sapere quanto è grande: chi lo chiede poi ci ripassa. */
  function visit(el, rough) {
    if (!info(el).deep) return;
    const display = css(el).display;
    if (display === 'none') return;
    ratio(el);
    const b = box(el);
    if (b.display === 'grid' || b.display === 'inline-grid') {
      if (!b['grid-template-columns'] && !b['grid-template-rows'] && (hasText(el) || kids(el).length < 2)) single(el, b);
      else { grid(el, b, rough); return; }
    }
    if (/flex$/.test(css(el).display) && (b['row-gap'] || b['column-gap'])) gaps(el);
    for (let k = el.firstElementChild; k; k = k.nextElementSibling) visit(k, rough);
  }

  /** aspect-ratio: dalla misura che c'è si ricava l'altra. */
  function ratio(el) {
    const b = box(el);
    const v = b['aspect-ratio'];
    if (!v || v === 'auto') return;
    const [a, c] = v.split('/').map(parseFloat);
    const r = a / (c || 1);
    if (b.height && b.height !== 'auto') { if (!b.width || b.width === 'auto') px(el, 'width', tall(el) * r); } else px(el, 'height', wide(el) / r);
  }

  /** Una griglia con una casella sola serve a centrare qualcosa: basta una riga flessibile. */
  function single(el, b) {
    const across = b['justify-items'] || 'stretch';
    set(el, 'display', b.display === 'grid' ? '-webkit-flex' : '-webkit-inline-flex');
    set(el, '-webkit-align-items', FLEX_ALIGN[b['align-items'] || 'stretch']);
    set(el, '-webkit-justify-content', FLEX_ALIGN[across === 'stretch' ? 'start' : across]);
    if (across === 'stretch') kids(el).forEach((k) => { if (!box(k).width && !REPLACED.test(k.tagName)) set(k, 'width', '100%'); });
  }

  /** gap nelle righe e colonne flessibili: diventa margine tra un elemento e l'altro. */
  function gaps(el) {
    const me = info(el);
    if (me.spaced) return;
    me.spaced = true;
    const c = css(el);
    const column = /^column/.test(c.webkitFlexDirection || c.flexDirection);
    const wraps = /^wrap/.test(c.webkitFlexWrap || c.flexWrap);
    const row = gap(el, 'row-gap');
    const col = gap(el, 'column-gap');
    const grow = (k, side, n) => { if (n && box(k)[`margin-${side}`] !== 'auto') px(k, `margin-${side}`, num(css(k).getPropertyValue(`margin-${side}`)) + n); };
    if (wraps) {
      // Se si va a capo non si sa chi è il primo della riga: mezzo spazio per lato, e il contenitore lo riassorbe.
      kids(el).forEach((k) => { grow(k, 'left', col / 2); grow(k, 'right', col / 2); grow(k, 'top', row / 2); grow(k, 'bottom', row / 2); });
      grow(el, 'left', -col / 2); grow(el, 'right', -col / 2); grow(el, 'top', -row / 2); grow(el, 'bottom', -row / 2);
      return;
    }
    const shown = kids(el);
    let last = null;
    for (let n = el.firstChild; n; n = n.nextSibling) {
      if (!isText(n) && shown.indexOf(n) < 0) continue;
      if (last) {
        if (n.nodeType === 1) grow(n, column ? 'top' : 'left', column ? row : col);
        else if (last.nodeType === 1) grow(last, column ? 'bottom' : 'right', column ? row : col);
      }
      last = n;
    }
  }

  // ---------- Griglie ----------

  /** "repeat(4, minmax(0, 1fr)) auto" diventa [{ fr: 1 }, …, { auto: true }]. */
  function tracks(el, text, base) {
    if (!text || text === 'none') return [];
    const out = [];
    let rest = text.trim();
    while (rest) {
      const fn = /^(repeat|minmax)\(/.exec(rest);
      let word;
      if (fn) {
        let depth = 0;
        let i = fn[0].length - 1;
        do { if (rest[i] === '(') depth++; else if (rest[i] === ')') depth--; i++; } while (depth && i < rest.length);
        word = rest.slice(0, i);
        const args = commas(word.slice(fn[0].length, -1));
        if (fn[1] === 'repeat') for (let n = parseInt(args[0], 10) || 1; n > 0; n--) out.push(...tracks(el, args[1], base));
        else out.push({ ...tracks(el, args[1], base)[0], min: length(args[0], el, base) || 0 });
      } else {
        word = /^\S+/.exec(rest)[0];
        const fr = /^([\d.]+)fr$/.exec(word);
        const n = length(word, el, base);
        out.push(fr ? { fr: parseFloat(fr[1]) } : n === null ? { auto: true } : { size: n });
      }
      rest = rest.slice(word.length).trim();
    }
    return out;
  }

  /** Dove sta ogni elemento: prima chi ha un posto scritto, poi gli altri nelle caselle libere. */
  function place(list, colCount, rowCount, down) {
    const taken = {};
    const free = (r, c, rs, cs) => { for (let y = r; y < r + rs; y++) for (let x = c; x < c + cs; x++) if (taken[`${y},${x}`]) return false; return true; };
    const take = (it) => { for (let y = it.r; y < it.r + it.rs; y++) for (let x = it.c; x < it.c + it.cs; x++) taken[`${y},${x}`] = true; };
    const span = (b, axis, count) => {
      const s = b[`grid-${axis}-start`] || 'auto';
      const e = b[`grid-${axis}-end`] || 'auto';
      const n = (v) => { const k = parseInt(v, 10); return k < 0 ? count + 2 + k : k; };
      const size = (v) => (/^span/.test(v) ? parseInt(v.slice(4), 10) : 0);
      if (/^-?\d/.test(s)) return { at: n(s) - 1, size: /^-?\d/.test(e) ? Math.max(1, n(e) - n(s)) : size(e) || 1 };
      return { at: null, size: size(s) || size(e) || 1 };
    };
    const items = list.map((el) => {
      const row = span(box(el), 'row', rowCount);
      const col = span(box(el), 'column', colCount);
      return { el, r: row.at, rs: row.size, c: col.at, cs: Math.min(col.size, Math.max(colCount, 1)) };
    });
    items.forEach((it) => { if (it.r !== null && it.c !== null) take(it); });
    items.forEach((it) => {
      if (it.r === null || it.c !== null) return;
      it.c = 0;
      while (!free(it.r, it.c, it.rs, it.cs)) it.c++;
      take(it);
    });
    if (down) {
      // grid-auto-flow: column. Si riempie una colonna alla volta: qui nessuno ha un posto suo.
      items.forEach((it, i) => { it.r = i % rowCount; it.c = Math.floor(i / rowCount); });
      return items;
    }
    let r = 0;
    let c = 0;
    items.forEach((it) => {
      if (it.r !== null) return;
      if (it.c !== null) {
        if (it.c < c) r++;
        while (!free(r, it.c, it.rs, it.cs)) r++;
        it.r = r; c = it.c;
      } else {
        while (c + it.cs > colCount || !free(r, c, it.rs, it.cs)) { c++; if (c + it.cs > colCount) { c = 0; r++; } }
        it.r = r; it.c = c;
      }
      take(it);
      c += it.cs;
    });
    return items;
  }

  /** Le misure delle colonne (o delle righe). `natural(i)` è quanto vuole il contenuto; `space` è null se la misura è libera. */
  function sizes(list, space, between, natural, stretch, rows) {
    const out = list.map((t, i) => (t.size !== undefined ? t.size : t.fr && space !== null ? 0 : natural(i)));
    const spare = () => space - between * (list.length - 1) - out.reduce((a, b) => a + b, 0);
    const parts = list.reduce((a, t) => a + (t.fr || 0), 0);
    if (parts) {
      if (space !== null) { const left = Math.max(0, spare()); list.forEach((t, i) => { if (t.fr) out[i] = Math.max(t.min || 0, (left * t.fr) / parts); }); } else {
        const one = Math.max(...list.map((t, i) => (t.fr ? out[i] / t.fr : 0)));
        list.forEach((t, i) => { if (t.fr) out[i] = one * t.fr; });
      }
    } else if (space !== null && !rows && spare() < 0) {
      // Una colonna automatica non è mai più larga dello spazio che c'è: il contenuto si stringe o va a capo.
      const free = list.reduce((sum, t, i) => sum + (t.auto ? out[i] : 0), 0);
      const lack = -spare();
      list.forEach((t, i) => { if (t.auto && free) out[i] = Math.max(0, out[i] - (lack * out[i]) / free); });
    } else if (stretch && space !== null) {
      const autos = list.filter((t) => t.auto).length;
      const more = autos ? Math.max(0, spare()) / autos : 0;
      list.forEach((t, i) => { if (t.auto) out[i] += more; });
    }
    return out;
  }

  const total = (list, between, from = 0, n = list.length) => {
    let sum = 0;
    for (let i = from; i < from + n; i++) sum += (list[i] || 0) + (i > from ? between : 0);
    return sum;
  };
  const shift = (how, free) => (how === 'center' ? free / 2 : how === 'end' || how === 'flex-end' ? free : 0);

  function grid(el, b, rough) {
    const me = info(el);
    const list = kids(el);
    const c = css(el);
    if (c.position === 'static') set(el, 'position', 'relative');
    const pad = { t: num(c.paddingTop), r: num(c.paddingRight), b: num(c.paddingBottom), l: num(c.paddingLeft) };
    const edge = { x: num(c.borderLeftWidth) + num(c.borderRightWidth), y: num(c.borderTopWidth) + num(c.borderBottomWidth) };
    // Le misure date da chi sta sopra restano; le altre si ricalcolano.
    set(el, 'height', me.h === undefined ? '' : `${me.h}px`);
    set(el, 'width', me.w === undefined ? '' : `${me.w}px`);
    if (me.h === undefined && me.w === undefined) ratio(el);
    list.forEach((k) => {
      const it = info(k);
      it.item = true; it.w = undefined; it.h = undefined;
      set(k, 'position', 'absolute'); set(k, 'left', '0'); set(k, 'top', '0'); set(k, 'width', ''); set(k, 'height', '');
    });

    /** Se allargando il bordo interno l'elemento cresce, la sua misura dipende dal contenuto. */
    const loose = (side, measure, own) => {
      if (own !== undefined) return false;
      if (me.item && !b[side === 'right' ? 'width' : 'height']) return true; // è fuori dal flusso e nessuno ha detto quanto misura
      const was = measure(el);
      px(el, `padding-${side}`, (side === 'right' ? pad.r : pad.b) + 40);
      const grown = measure(el) - was > 20;
      set(el, `padding-${side}`, '');
      return grown;
    };
    const freeW = loose('right', wide, me.w);
    const freeH = loose('bottom', tall, me.h);

    // ----- Colonne
    const colGap = gap(el, 'column-gap');
    const rowGap = gap(el, 'row-gap');
    const cw = el.clientWidth - pad.l - pad.r;
    let ch = el.clientHeight - pad.t - pad.b;
    const cols = tracks(el, b['grid-template-columns'], cw);
    const rows = tracks(el, b['grid-template-rows'], ch);
    const down = b['grid-auto-flow'] === 'column';
    if (!cols.length && !down) cols.push({ auto: true });
    const items = place(list, cols.length, down ? rows.length || 1 : rows.length, down);
    if (down) while (cols.length < Math.max(1, ...items.map((it) => it.c + 1))) cols.push(tracks(el, b['grid-auto-columns'], cw)[0] || { auto: true });
    items.forEach((it) => {
      const m = css(it.el);
      it.mx = num(m.marginLeft) + num(m.marginRight);
      it.my = num(m.marginTop) + num(m.marginBottom);
      it.b = box(it.el);
      it.across = (it.b['justify-self'] !== 'auto' && it.b['justify-self']) || b['justify-items'] || 'stretch';
      it.down = (it.b['align-self'] !== 'auto' && it.b['align-self']) || b['align-items'] || 'stretch';
    });
    const widest = (i) => {
      let w = 0;
      items.forEach((it) => {
        if (it.c !== i || it.cs !== 1) return;
        const own = length(it.b.width, it.el);
        if (own !== null) px(it.el, 'width', own); else visit(it.el, true);
        w = Math.max(w, wide(it.el) + it.mx + (own === null ? 1 : 0)); // un pixel in più: le misure sono arrotondate
      });
      return w;
    };
    const spreadX = !b['justify-content'] || /normal|stretch/.test(b['justify-content']);
    const colSize = sizes(cols, freeW ? null : cw, colGap, widest, spreadX);
    const usedW = total(colSize, colGap);
    if (freeW) { px(el, 'width', usedW + pad.l + pad.r + edge.x); }
    const startX = pad.l + (freeW || spreadX ? 0 : shift(b['justify-content'], cw - usedW));

    items.forEach((it) => {
      const cell = total(colSize, colGap, it.c, it.cs) - it.mx;
      const own = it.b.width === 'auto' ? undefined : it.b.width;
      const pct = own && length(own, it.el, cell + it.mx);
      const most = it.b['max-width'] && length(it.b['max-width'], it.el, cell + it.mx);
      if (own && /%/.test(own) && pct !== null) info(it.el).w = pct;
      else if (!own && it.across === 'stretch' && !REPLACED.test(it.el.tagName) && it.b['margin-left'] !== 'auto') info(it.el).w = Math.max(0, cell);
      if (info(it.el).w !== undefined) { if (most) info(it.el).w = Math.min(info(it.el).w, most); px(it.el, 'width', info(it.el).w); } else px(it.el, 'max-width', most ? Math.min(most, cell) : cell);
      ['top', 'right', 'bottom', 'left'].forEach((side) => {
        const p = it.b[`padding-${side}`];
        if (p && /%/.test(p)) px(it.el, `padding-${side}`, length(p, it.el, cell + it.mx));
      });
      it.cellW = cell;
      it.rise = 0;
      it.own = it.b.height === 'auto' ? undefined : it.b.height;
      // L'altezza gliela darà la casella: qui serve solo se è la riga a chiedere quanto vuole il contenuto.
      it.filled = it.own ? /%/.test(it.own) : it.down === 'stretch' && !REPLACED.test(it.el.tagName) && !it.b['aspect-ratio'];
    });
    const asks = (it) => {
      if (freeH || !it.filled) return true;
      for (let i = it.r; i < it.r + it.rs; i++) if (!rows[i] || rows[i].auto) return true;
      return false;
    };
    const asked = items.filter(asks);
    asked.forEach((it) => {
      const kid = info(it.el);
      const known = it.filled && kid.natural;
      it.known = known && known.round === round && known.w === kid.w ? known : null;
      if (!it.known) visit(it.el, rough || it.filled);
    });
    asked.forEach((it) => {
      it.h = it.known ? it.known.h : tall(it.el);
      if (it.filled && info(it.el).w !== undefined) info(it.el).natural = { round, w: info(it.el).w, h: it.h };
    });

    // ----- Righe
    const count = Math.max(rows.length, ...items.map((it) => it.r + it.rs), 1);
    const auto = tracks(el, b['grid-auto-rows'], ch)[0] || { auto: true };
    while (rows.length < count) rows.push(auto);
    items.forEach((it) => { if (it.down === 'baseline') it.rise = baseline(it.el); });
    const highest = (i) => {
      let h = 0;
      let up = 0;
      let down = 0;
      items.forEach((it) => {
        if (it.r !== i || it.rs !== 1) return;
        const own = it.b.height && !/%/.test(it.b.height) ? length(it.b.height, it.el) : null;
        const need = own === null ? it.h || 0 : own;
        if (it.down === 'baseline') { up = Math.max(up, it.rise); down = Math.max(down, need + it.my - it.rise); } else h = Math.max(h, need + it.my);
      });
      return Math.max(h, up + down);
    };
    const wants = rows.map((t, i) => (t.size === undefined ? highest(i) : t.size));
    // Chi occupa più righe allarga l'ultima, se non ci sta.
    items.forEach((it) => {
      if (it.rs < 2 || it.h === undefined) return;
      const lack = it.h + it.my - total(wants, rowGap, it.r, it.rs);
      const lastRow = it.r + it.rs - 1;
      if (lack > 0 && rows[lastRow] && rows[lastRow].size === undefined) wants[lastRow] += lack;
    });
    const spreadY = !b['align-content'] || /normal|stretch/.test(b['align-content']);
    // Con un'altezza minima le righe automatiche si dividono lo spazio che avanza, come fa la griglia vera.
    const roomy = freeH && ch > total(wants, rowGap) + 1;
    const rowSize = sizes(rows, freeH && !roomy ? null : ch, rowGap, (i) => wants[i], spreadY, true);
    const usedH = total(rowSize, rowGap);
    if (freeH) { ch = Math.max(ch, usedH); px(el, 'height', ch + pad.t + pad.b + edge.y); }
    const startY = pad.t + (spreadY ? 0 : shift(b['align-content'], ch - usedH));

    if (rough) return;

    // Chi è fuori dalla griglia (i tasti nell'angolo) ha comunque i suoi spazi.
    for (let k = el.firstElementChild; k; k = k.nextElementSibling) if (list.indexOf(k) < 0) visit(k);

    // ----- Ognuno nella sua casella
    items.forEach((it) => {
      const cell = total(rowSize, rowGap, it.r, it.rs) - it.my;
      const kid = info(it.el);
      if (it.filled) kid.h = it.own ? length(it.own, it.el, cell + it.my) : Math.max(0, cell);
      if (it.b['max-height'] && /%/.test(it.b['max-height'])) px(it.el, 'max-height', length(it.b['max-height'], it.el, cell + it.my));
      if (kid.h !== undefined) {
        px(it.el, 'height', kid.h);
        visit(it.el);
      }
    });
    const at = items.map((it) => {
      const cell = total(rowSize, rowGap, it.r, it.rs) - it.my;
      const freeX = it.cellW - wide(it.el);
      const ups = items.filter((o) => o.r === it.r && o.down === 'baseline').map((o) => o.rise);
      const x = it.b['margin-left'] === 'auto' ? (it.b['margin-right'] === 'auto' ? freeX / 2 : freeX) : shift(it.across, freeX);
      const y = it.down === 'baseline' ? Math.max(...ups) - it.rise : shift(it.down, cell - tall(it.el));
      settled.push([it.el, wide(it.el), tall(it.el)]);
      return { x: startX + total(colSize, colGap, 0, it.c) + (it.c ? colGap : 0) + x, y: startY + total(rowSize, rowGap, 0, it.r) + (it.r ? rowGap : 0) + y };
    });
    settled.push([el, wide(el), tall(el)]);
    items.forEach((it, i) => { px(it.el, 'left', at[i].x); px(it.el, 'top', at[i].y); });
  }

  /** Quanto sta in basso la prima riga di testo: si misura con un segno alto zero. */
  function baseline(el) {
    if (REPLACED.test(el.tagName)) return tall(el);
    let host = el;
    // Dentro un elenco conta la prima voce.
    while (host.firstElementChild && !hasText(host) && !REPLACED.test(host.firstElementChild.tagName)) host = host.firstElementChild;
    const probe = document.createElement('span');
    probe.setAttribute('style', 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0;position:static');
    host.insertBefore(probe, host.firstChild);
    let y = probe.offsetHeight;
    for (let n = probe; n && n !== el; n = n.offsetParent) {
      y += n.offsetTop;
      if (!el.contains(n.offsetParent)) break;
    }
    host.removeChild(probe);
    return Math.max(0, Math.min(y, tall(el)));
  }

  // ---------- Quando rifarlo ----------

  /** Il timer cambia ogni secondo ma non sposta niente: rifare i conti ogni volta costerebbe caro a una TV. */
  const matters = (m) => !/^(style|data-v|data-h)$/.test(m.attributeName || '') && !inTimer(m.target) && !sameDigits(m);
  /** Un numero al posto di un altro lungo uguale (cronometri, distanze) non sposta niente. */
  const DIGITS = /^[\d:.,\s%°'"+-]*$/;
  const sameDigits = (m) => {
    if (m.type !== 'childList' || m.addedNodes.length !== 1 || m.removedNodes.length !== 1) return false;
    const [now, was] = [m.addedNodes[0], m.removedNodes[0]];
    return now.nodeType === 3 && was.nodeType === 3 && now.data.length === was.data.length && DIGITS.test(now.data) && DIGITS.test(was.data);
  };
  /** Lo stesso per le tessere sopra la foto delle Sette Sfide: se ne vanno in fretta, e a toglierle basta il CSS. */
  const STILL = /(^|\s)(timer|sf-tessere)(\s|$)/;
  const inTimer = (node) => {
    for (let n = node; n && n.nodeType !== 9; n = n.parentNode) if (n.getAttribute && STILL.test(n.getAttribute('class'))) return true;
    return false;
  };
  const Observer = window.MutationObserver || window.WebKitMutationObserver;
  let waiting = 0;
  const observer = new Observer((list) => {
    if (!list.some(matters)) return;
    // Su una TV lenta, se arrivano dieci voti insieme si sistema la pagina una volta sola, non dieci.
    if (took < 60) refresh();
    else if (!waiting) waiting = setTimeout(refresh, 30);
  });

  let took = 0;
  let worst = 0;
  function refresh() {
    clearTimeout(waiting);
    waiting = 0;
    const from = Date.now();
    run();
    took = Date.now() - from;
    worst = Math.max(worst, took);
    if (window.tvMisurati) window.tvMisurati();
    observer.takeRecords(); // quello che ha appena scritto il motore
  }

  return {
    start() {
      refresh();
      observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
      addEventListener('resize', refresh);
      addEventListener('load', refresh);
      // I caratteri arrivano dopo e cambiano le larghezze: questi browser non lo dicono.
      [400, 1500, 4000].forEach((ms) => setTimeout(refresh, ms));
    },
    refresh,
    /** Quanto è durato l'ultimo giro, in millisecondi. */
    took: () => took,
    /** Il più lungo da quando la pagina è aperta. */
    worst: () => worst,
  };
}
