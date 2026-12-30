// Prepara il CSS del gioco per i browser delle TV vecchie (WebKit del 2013, vedi README.md).
// Quello che si può decidere adesso si riscrive qui: selettori nuovi, colori, gradienti, prefissi.
// Quello che dipende dallo schermo o dallo stile acceso (var, calc con vh, grid, gap) resta scritto
// com'è in un elenco di regole, e lo risolve sulla TV src/motore.js.
import postcss from 'postcss';

/** Divide un testo al primo livello, senza entrare in parentesi e virgolette. */
export function split(text, sep) {
  const out = [];
  let depth = 0;
  let quote = '';
  let cur = '';
  for (const c of text) {
    if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    if (!depth && !quote && (sep === ' ' ? /\s/.test(c) : c === sep)) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Dove si chiude la parentesi aperta in `open`. */
function closing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && !--depth) return i;
  }
  throw new Error(`Parentesi aperta: ${text}`);
}

// ---------- Selettori ----------

/** Quante classi (o attributi, o pseudo-classi) pesano in un selettore già semplice. Gli id contano 100. */
export function weight(sel) {
  let s = sel;
  let extra = 0;
  s = s.replace(/:not\(([^()]*)\)/g, (_, inner) => { extra += weight(inner); return ''; });
  s = s.replace(/::[\w-]+/g, '');
  return extra + (s.match(/#[\w-]+/g)?.length ?? 0) * 100 + (s.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+(\([^)]*\))?/g)?.length ?? 0);
}

// :not(._) è sempre vero e pesa come una classe: serve solo a pareggiare i pesi.
const pad = (n) => ':not(._)'.repeat(Math.max(0, n));

/**
 * Riscrive :is(), :not() con più voci e :has() in selettori che un browser del 2013 capisce.
 * :has(B) diventa l'attributo data-h, che sulla TV mette il motore: `has` raccoglie le coppie da controllare.
 */
export function selectors(sel, has) {
  let at = sel.indexOf(':is(');
  if (at >= 0) {
    const end = closing(sel, at + 3);
    const items = split(sel.slice(at + 4, end), ',');
    const top = Math.max(...items.map(weight));
    return items.flatMap((item) => selectors(sel.slice(0, at) + item + pad(top - weight(item)) + sel.slice(end + 1), has));
  }
  at = sel.indexOf(':has(');
  if (at >= 0) {
    const end = closing(sel, at + 4);
    const inner = selectors(sel.slice(at + 5, end), has).join(', ');
    const negated = sel.slice(0, at).endsWith(':not(');
    // Chi va controllato: quello che sta prima, nello stesso punto del selettore.
    const subject = sel.slice(0, negated ? at - 5 : at) || '*';
    const key = `${subject}|${inner}`;
    if (!has.has(key)) has.set(key, { id: has.size + 1, subject, inner });
    const mark = `[data-h~="${has.get(key).id}"]`;
    const extra = Math.max(...split(inner, ',').map(weight)) - 1;
    const rest = sel.slice(end + 1);
    return selectors(negated ? `${sel.slice(0, at)}${mark})${pad(extra)}${rest.replace(/^\)/, '')}` : sel.slice(0, at) + mark + pad(extra) + rest, has);
  }
  at = sel.search(/:not\([^()]*,/);
  if (at >= 0) {
    const end = closing(sel, at + 4);
    return selectors(sel.slice(0, at) + split(sel.slice(at + 5, end), ',').map((s) => `:not(${s})`).join('') + sel.slice(end + 1), has);
  }
  return [sel];
}

/** Aggiunge un pezzo in fondo all'ultimo elemento del selettore, prima di ::before e simili. */
export function append(sel, piece) {
  const m = sel.match(/::[\w-]+$/);
  return m ? sel.slice(0, m.index) + piece + m[0] : sel + piece;
}

// Pseudo-classi che il browser vecchio non conosce (scarterebbe tutta la regola) o che sulla TV non servono.
const UNKNOWN = /:focus-visible|::placeholder|:active|::selection|:focus-within/;

// ---------- Valori ----------

const rgb = (v) => v.replace(/\brgb\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+%?)\s*)?\)/g,
  (_, r, g, b, a) => (a === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a.endsWith('%') ? parseFloat(a) / 100 : a})`));

/** `rosso 0 10px` nei gradienti si scrive in due: `rosso 0, rosso 10px`. */
export function gradients(v) {
  const m = /(?:repeating-)?(?:linear|radial)-gradient\(/.exec(v);
  if (!m) return v;
  const open = m.index + m[0].length - 1;
  const end = closing(v, open);
  const stops = split(v.slice(open + 1, end), ',').flatMap((arg, i) => {
    if (!i && /^(to |circle|ellipse|at |-?[\d.]+(deg|turn))/.test(arg)) return [arg];
    const bits = split(arg, ' ');
    return bits.length === 3 ? [`${bits[0]} ${bits[1]}`, `${bits[0]} ${bits[2]}`] : [arg];
  });
  return `${v.slice(0, open + 1)}${stops.join(', ')})${gradients(v.slice(end + 1))}`;
}

const four = (v) => { const [t, r = t, b = t, l = r] = split(v, ' '); return { t, r, b, l }; };
const pair = (v) => { const [a, b = a] = split(v, ' '); return [a, b]; };
const FLEX_ALIGN = { start: 'flex-start', end: 'flex-end' };
const flexAlign = (v) => FLEX_ALIGN[v] ?? v;
const SIZE = { 'fit-content': '-webkit-fit-content', 'min-content': '-webkit-min-content', 'max-content': '-webkit-max-content' };
const PREFIXED = /^(flex(-.*)?|order|align-(items|self|content)|justify-content|transform(-origin|-style)?|transition(-.*)?|animation(-.*)?|filter|columns|column-rule(-.*)?|clip-path|perspective|backface-visibility|user-select)$/;
// Senza equivalente, e senza danno se mancano.
const DROPPED = /^(text-wrap|scrollbar-.*|overscroll-behavior|font-synthesis|touch-action|container-type|mix-blend-mode|isolation|font-size-adjust|text-underline-offset|text-decoration-(color|thickness|style)|caret-color|transform-box|-webkit-tap-highlight-color|-webkit-overflow-scrolling)$/;
/** Misure che dipendono dal contenitore: cambiano da un elemento all'altro. */
const CQ = /\dcq(w|h|i|b|min|max)\b/;
const GRID = /^(grid(-.*)?|gap|row-gap|column-gap|place-.*|justify-(items|self)|aspect-ratio)$/;

/** Una dichiarazione moderna diventa zero o più dichiarazioni che il browser vecchio capisce. */
export function declare(prop, raw) {
  const value = gradients(rgb(raw.replace(/\s+/g, ' ')));
  if (prop === 'column-gap') return [['-webkit-column-gap', value]]; // solo per il testo a colonne: nelle griglie ci pensa il motore
  if (prop === 'break-inside') return [['-webkit-column-break-inside', value]];
  if (DROPPED.test(prop) || GRID.test(prop)) return [];
  const two = (a, b) => { const [x, y] = pair(value); return [[a, x], [b, y]]; };
  switch (prop) {
    case 'inset': { const s = four(value); return [['top', s.t], ['right', s.r], ['bottom', s.b], ['left', s.l]]; }
    case 'margin-inline': return two('margin-left', 'margin-right');
    case 'padding-inline': return two('padding-left', 'padding-right');
    case 'border-block': return [['border-top', value], ['border-bottom', value]];
    case 'border-inline': return [['border-left', value], ['border-right', value]];
    case 'margin-block': return two('margin-top', 'margin-bottom');
    case 'padding-block': return two('padding-top', 'padding-bottom');
    case 'text-decoration': return [[prop, value.match(/underline|line-through|none/)?.[0] ?? value]];
    case 'overflow-wrap': return [['word-wrap', 'break-word'], ['word-break', value === 'anywhere' ? 'break-word' : 'normal']];
    case 'display':
      // La griglia la fa il motore: per il browser è un blocco qualunque.
      if (value === 'grid') return [[prop, 'block']];
      if (value === 'inline-grid') return [[prop, 'inline-block']];
      return /flex$/.test(value) ? [[prop, value.replace(/(inline-)?flex/, '-webkit-$&')], [prop, value]] : [[prop, value]];
    case 'width': case 'height': case 'min-width': case 'max-width': return [[prop, SIZE[value] ?? value]];
    default:
  }
  if (!PREFIXED.test(prop)) return [[prop, value]];
  const v = /^(align|justify)/.test(prop) ? flexAlign(value) : value;
  return [[`-webkit-${prop}`, prop.startsWith('transition') ? v.replace(/\b(transform|filter)\b/g, '-webkit-$1') : v], [prop, v]];
}

/** Quello che serve al motore per mettere in pagina: griglie, spazi e misure, sempre per esteso. */
export function layout(prop, raw) {
  const value = raw.replace(/\s+/g, ' ');
  const line = (name, v) => { const [a, b] = split(v, '/'); return [[`${name}-start`, a], [`${name}-end`, b ?? 'auto']]; };
  switch (prop) {
    case 'gap': { const [r, c] = pair(value); return [['row-gap', r], ['column-gap', c]]; }
    case 'place-items': { const [a, j] = pair(value); return [['align-items', a], ['justify-items', j]]; }
    case 'place-self': { const [a, j] = pair(value); return [['align-self', a], ['justify-self', j]]; }
    case 'place-content': { const [a, j] = pair(value); return [['align-content', a], ['justify-content', j]]; }
    case 'grid-column': case 'grid-row': return line(prop, value);
    case 'grid-area': {
      const [rs, cs = 'auto', re = 'auto', ce = 'auto'] = split(value, '/');
      if (!/^(\d|auto|span)/.test(rs)) throw new Error(`grid-area con un nome: ${value}`);
      return [['grid-row-start', rs], ['grid-column-start', cs], ['grid-row-end', re], ['grid-column-end', ce]];
    }
    case 'margin': { const s = four(value); return [['margin-top', s.t], ['margin-right', s.r], ['margin-bottom', s.b], ['margin-left', s.l]]; }
    // Le percentuali nel bordo interno si misurano sulla casella: il motore deve saperle.
    case 'padding': { if (!value.includes('%')) return []; const s = four(value); return [['padding-top', s.t], ['padding-right', s.r], ['padding-bottom', s.b], ['padding-left', s.l]]; }
    case 'margin-inline': { const [a, b] = pair(value); return [['margin-left', a], ['margin-right', b]]; }
    case 'margin-block': { const [a, b] = pair(value); return [['margin-top', a], ['margin-bottom', b]]; }
    case 'row-gap': case 'column-gap': case 'display': case 'aspect-ratio': case 'width': case 'height': case 'max-width': case 'max-height':
    case 'align-items': case 'justify-items': case 'align-self': case 'justify-self': case 'align-content': case 'justify-content':
    case 'grid-template-columns': case 'grid-template-rows': case 'grid-auto-rows': case 'grid-auto-columns': case 'grid-auto-flow': case 'grid-row-start': case 'grid-column-start':
    case 'margin-top': case 'margin-right': case 'margin-bottom': case 'margin-left':
      return [[prop, SIZE[value] ?? value]];
    case 'grid-template': case 'grid-template-areas': case 'grid':
      throw new Error(`Il motore non conosce ${prop}: ${value}`);
    default: return [];
  }
}

// ---------- Fogli di stile ----------

/** Le regole di un foglio, con gli @import al loro posto. `read(url)` restituisce il testo. */
function load(url, read, seen) {
  if (seen.has(url)) return [];
  seen.add(url);
  return postcss.parse(read(url), { from: url }).nodes.flatMap((node) => {
    if (node.type !== 'atrule' || node.name !== 'import') return [node];
    return load(node.params.replace(/^url\(["']?|["']?\)$/g, ''), read, seen);
  });
}

const vars = (text) => [...text.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);

/**
 * @param urls   i fogli della pagina, nell'ordine dell'HTML; l'ultimo può essere src/ritocchi.css
 * @param read   (url) => testo
 * @param words  le parole che compaiono nel codice della pagina: le regole di altri giochi si scartano
 * @returns { regole, token, has, caratteri }
 */
export function compile(urls, read, words) {
  const seen = new Set();
  const nodes = urls.flatMap((url) => load(url, read, seen));
  const has = new Map();
  const tokens = { '': {} };
  const fonts = [];
  const rules = [];
  const prefixes = [...words].filter((w) => /[-_]$/.test(w));
  const known = (cls) => cls === '_' || words.has(cls) || prefixes.some((p) => p.length > 2 && cls.startsWith(p));
  const relevant = (sel) => !UNKNOWN.test(sel) && [...sel.replace(/:not\([^()]*\)/g, '').matchAll(/\.([\w-]+)/g)].every((m) => known(m[1]));

  // Le variabili definite fuori da :root cambiano da un elemento all'altro; le altre valgono per tutta la pagina.
  const local = new Set([...words].filter((w) => /^--[a-z]/.test(w)));
  const rootOf = (sel) => { const m = sel.match(/^:root(?:\[data-style="([\w-]+)"\])?$/); return m ? m[1] ?? '' : null; };
  const isQ = (prop) => prop === '--q'; // il quadretto della TV lo calcola il motore

  function walk(list, media) {
    for (const node of list) {
      if (node.type === 'comment') continue;
      if (node.type === 'atrule') {
        if (node.name === 'media') walk(node.nodes, node.params);
        else if (node.name === 'font-face') fonts.push(Object.fromEntries(node.nodes.map((d) => [d.prop, d.value])));
        else if (node.name.endsWith('keyframes')) keyframes(node);
        else throw new Error(`Regola non prevista: @${node.name}`);
        continue;
      }
      const own = [];
      for (const d of node.nodes) if (d.type === 'decl') own.push([d.prop, d.value, d.important ? ' !important' : '']);
      const root = rootOf(node.selector);
      if (root !== null) {
        tokens[root] ??= {};
        for (const [p, v] of own) if (p.startsWith('--')) tokens[root][p] = gradients(rgb(v));
        continue;
      }
      const groups = new Map();
      for (const s of node.selectors.flatMap((one) => selectors(one, has)).filter(relevant)) {
        const w = weight(s);
        groups.set(w, [...(groups.get(w) ?? []), s]);
      }
      for (const [w, sels] of groups) rules.push({ sels, w, own, media });
      if (groups.size) for (const [p] of own) if (p.startsWith('--') && !isQ(p)) local.add(p);
    }
  }
  const frames = [];
  function keyframes(node) {
    const text = node.nodes.map((f) => `${f.selector}{${f.nodes.filter((d) => d.type === 'decl').flatMap((d) => declare(d.prop, d.value))
      .filter(([p]) => p !== 'transform' && p !== 'filter').map(([p, v]) => `${p}:${v}`).join(';')}}`).join('');
    frames.push({ nome: node.params, testo: text });
  }
  walk(nodes);

  const out = [];
  for (const rule of rules) {
    const r = { s: rule.sels, w: rule.w };
    if (rule.media) r.m = rule.media;
    const defs = {};
    const fixed = [];
    const moving = [];
    const boxes = [];
    for (const [prop, value, bang] of rule.own) {
      if (prop.startsWith('--')) { if (!isQ(prop)) defs[prop] = gradients(rgb(value)); continue; }
      // Di chi sono un centesimo le misure cq*: il motore risale fino a questo elemento.
      if (prop === 'container-type') { defs['--contenitore'] = value; continue; }
      for (const [p, v] of declare(prop, value)) {
        // Da quando una regola dipende da una variabile dell'elemento, il resto la segue: l'ordine non si tocca.
        const list = moving.length || CQ.test(v) || vars(v).some((x) => local.has(x)) ? moving : fixed;
        list.push([p, v + bang]);
      }
      if (!bang) boxes.push(...layout(prop, value));
    }
    if (Object.keys(defs).length) r.v = defs;
    if (fixed.length) r.d = fixed;
    if (moving.length) r.e = moving;
    // margin e larghezze servono solo a chi sta in una griglia: si tengono tutte, costano poco.
    if (boxes.length) r.l = boxes;
    if (r.v || r.d || r.e || r.l) out.push(r);
  }
  const text = JSON.stringify(out);
  return {
    regole: out,
    fotogrammi: frames.filter((f) => text.includes(f.nome)),
    token: tokens,
    has: [...has.values()].filter((h) => text.includes(`data-h~=\\"${h.id}\\"`)).map(({ id, subject, inner }) => [id, subject, inner]),
    caratteri: fonts,
  };
}
