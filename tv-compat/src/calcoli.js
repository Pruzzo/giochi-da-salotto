// I conti del CSS che un browser del 2013 non sa fare: var(), calc() con vh, min(), max(), clamp(), color-mix().
// Senza DOM: lo provano anche i test.

/** Una misura è una somma di unità: { px: 10, '%': 50 }. */
const add = (a, b, sign = 1) => {
  const out = { ...a };
  for (const u of Object.keys(b)) out[u] = (out[u] || 0) + sign * b[u];
  return out;
};
const times = (a, n) => {
  const out = {};
  for (const u of Object.keys(a)) out[u] = a[u] * n;
  return out;
};
const units = (a) => Object.keys(a).filter((u) => a[u] !== 0);
/** L'unica unità di una misura, o null se ne mescola più d'una. */
const only = (a) => { const u = units(a); return u.length > 1 ? null : u[0] || ''; };
const amount = (a) => { const u = only(a); return u === '' ? a[''] || 0 : a[u]; };

const FUNCS = /(^|[^\w-])(calc|min|max|clamp)\(/;

/** @param screen { w, h, rem } la finestra, in pixel */
export function createMath(screen) {
  const fixed = (n, unit) => {
    switch (unit) {
      case 'vw': return { px: (n * screen.w) / 100 };
      case 'vh': case 'dvh': case 'svh': return { px: (n * screen.h) / 100 };
      case 'vmin': return { px: (n * Math.min(screen.w, screen.h)) / 100 };
      case 'rem': return { px: n * screen.rem };
      case 'ms': return { s: n / 1000 };
      default: return { [unit]: n };
    }
  };

  /** Legge un'espressione e ne fa una misura; null se contiene qualcosa che non è un conto. */
  function read(text) {
    let i = 0;
    const skip = () => { while (text[i] === ' ') i++; };
    function args() {
      const list = [];
      do { i++; list.push(sum()); skip(); } while (text[i] === ',');
      if (text[i] !== ')') throw new Error('parentesi');
      i++;
      return list;
    }
    function atom() {
      skip();
      if (text[i] === '(') return args()[0];
      const fn = /^(calc|min|max|clamp)(?=\()/.exec(text.slice(i));
      if (fn) {
        i += fn[0].length;
        const list = args();
        return fn[1] === 'calc' ? list[0] : pick(fn[1], list);
      }
      const n = /^([+-]?(?:\d+\.?\d*|\.\d+))([a-z%]*)/i.exec(text.slice(i));
      if (!n) throw new Error('numero');
      i += n[0].length;
      return fixed(parseFloat(n[1]), n[2]);
    }
    function product() {
      let left = atom();
      for (;;) {
        skip();
        const op = text[i];
        if (op !== '*' && op !== '/') return left;
        i++;
        const right = atom();
        if (op === '/') left = times(left, 1 / amount(right));
        else left = only(right) === '' ? times(left, amount(right)) : times(right, amount(left));
      }
    }
    function sum() {
      let left = product();
      for (;;) {
        skip();
        const op = text[i];
        if ((op !== '+' && op !== '-') || text[i + 1] !== ' ') return left;
        i++;
        left = add(left, product(), op === '-' ? -1 : 1);
      }
    }
    try {
      const value = sum();
      skip();
      return i === text.length ? value : null;
    } catch (e) {
      return null;
    }
  }

  function pick(name, list) {
    const unit = list.map((a) => only(a)).filter((u) => u !== '')[0] || '';
    if (list.some((a) => only(a) === null || (only(a) !== '' && only(a) !== unit))) throw new Error('unità diverse');
    const n = list.map(amount);
    const v = name === 'clamp' ? Math.max(n[0], Math.min(n[1], n[2])) : Math[name](...n);
    return { [unit]: v };
  }

  const round = (n) => Math.round(n * 1000) / 1000;
  function write(value) {
    const u = units(value);
    if (!u.length) return `0${'px' in value ? 'px' : Object.keys(value)[0] || ''}`;
    if (u.length === 1) return round(value[u[0]]) + u[0];
    return `calc(${u.map((x) => round(value[x]) + x).join(' + ')})`;
  }

  /** Sostituisce ogni calc/min/max/clamp di un valore col suo risultato; null se uno non si può fare. */
  function solve(text) {
    let rest = text;
    let out = '';
    for (;;) {
      const m = FUNCS.exec(rest);
      if (!m) return out + rest;
      const start = m.index + m[1].length;
      const end = close(rest, rest.indexOf('(', start));
      const value = read(rest.slice(start, end + 1));
      if (!value) return null;
      out += rest.slice(0, start) + write(value);
      rest = rest.slice(end + 1);
    }
  }

  return { read, solve };
}

function close(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && !--depth) return i;
  }
  return text.length - 1;
}

/** Divide al primo livello di parentesi. */
export function commas(text) {
  const out = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (text[i] === ',' && !depth) { out.push(text.slice(from, i).trim()); from = i + 1; }
  }
  out.push(text.slice(from).trim());
  return out;
}

/** Sostituisce var(--x, riserva). `get(nome)` dà il valore o null; se manca anche la riserva, null. */
export function substitute(text, get) {
  let out = text;
  for (let guard = 0; guard < 50; guard++) {
    const at = out.indexOf('var(');
    if (at < 0) return out;
    const end = close(out, at + 3);
    const inner = out.slice(at + 4, end);
    const comma = commas(inner);
    let value = get(comma[0]);
    if (value === null || value === undefined) value = comma.length > 1 ? substitute(inner.slice(inner.indexOf(',') + 1).trim(), get) : null;
    if (value === null) return null;
    out = out.slice(0, at) + value + out.slice(end + 1);
  }
  return null;
}

function color(text) {
  const t = text.trim();
  if (t === 'transparent') return [0, 0, 0, 0];
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);
  if (m) {
    const hex = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1);
  }
  m = /^rgba?\(([^)]*)\)$/.exec(t);
  if (!m) return null;
  const n = m[1].split(',').map(parseFloat);
  return n.length === 3 ? n.concat(1) : n;
}

/** color-mix(in srgb, A 14%, B) diventa un colore vero. */
export function mixColors(text) {
  let out = text;
  for (let at = out.indexOf('color-mix('); at >= 0; at = out.indexOf('color-mix(')) {
    const end = close(out, at + 9);
    const parts = commas(out.slice(at + 10, end)).slice(1).map((p) => {
      const m = /^(.*?)(?:\s+([\d.]+)%)?$/.exec(p);
      return { c: color(m[1]), p: m[2] === undefined ? null : m[2] / 100 };
    });
    const [a, b] = parts;
    if (!a || !b || !a.c || !b.c) return null;
    const pa = a.p !== null ? a.p : b.p !== null ? 1 - b.p : 0.5;
    const pb = 1 - pa;
    const alpha = a.c[3] * pa + b.c[3] * pb;
    const mix = [0, 1, 2].map((i) => (alpha ? Math.round((a.c[i] * a.c[3] * pa + b.c[i] * b.c[3] * pb) / alpha) : 0));
    out = `${out.slice(0, at)}rgba(${mix.join(', ')}, ${Math.round(alpha * 1000) / 1000})${out.slice(end + 1)}`;
  }
  return out;
}
