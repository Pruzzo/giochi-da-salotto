// Prepara la TV in modalità compatibilità: da qui escono i file di tv-compat/public/, che stanno nel repository
// perché né il PC né l'app Android compilino qualcosa quando si accende il server.
//   npm run build:tv
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSync, transformAsync, traverse } from '@babel/core';
import { build } from 'esbuild';
import subsetFont from 'subset-font';
import { compile } from './src/css.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const OUT = join(HERE, 'public');
const require = createRequire(import.meta.url);

/** I giochi già pronti per la TV vecchia. Per aggiungerne uno: qui, poi `npm run build:tv` e una prova vera. */
const PAGES = [
  { id: 'scelta', html: 'games/scelta/public/index.html' },
  ...['nomi-cose-citta', 'impostore', 'chi-sono', 'non-dirlo', 'catena', 'disegno', 'impiccato', 'lupo', 'anagrammi', 'sfide', 'piacere', 'babbo-natale',
    'codice-segreto', 'esci-dalla-citta', 'cronoscalata', 'labirinto', 'bomba', 'rally'].map((id) => ({ id, html: `games/${id}/public/index.html` })),
];
/** Le pagine del telefono: main.js le nomina, ma sulla TV non si aprono mai. */
const PHONE = /^\.\/(phone|pilota|navigatore|bomb|manual)\.js$/;

const used = new Set(); // i sorgenti da cui dipende il risultato
const use = (file) => { used.add(relative(ROOT, file)); return file; };
const text = (file) => readFileSync(use(join(ROOT, file)), 'utf8');

/** Gli indirizzi delle pagine (/js/…, /games/<id>/…) portati ai file. */
function locate(url) {
  const game = /^\/games\/([\w-]+)\/(.*)$/.exec(url);
  return game ? join(ROOT, 'games', game[1], 'public', game[2]) : join(ROOT, 'public', url);
}
const css = (url) => {
  if (url.startsWith('/tv-compat/')) return text(url.slice(1));
  return readFileSync(use(locate(url)), 'utf8');
};

/** el.style.setProperty(…) diventa tvStile(el, …), e così el.style.transform = …: vedi src/base.js. */
const styleCalls = ({ types: t }) => ({
  visitor: {
    CallExpression(path) {
      const { callee } = path.node;
      if (!t.isMemberExpression(callee) || !t.isIdentifier(callee.property, { name: 'setProperty' })) return;
      if (!t.isMemberExpression(callee.object) || !t.isIdentifier(callee.object.property, { name: 'style' })) return;
      path.replaceWith(t.callExpression(t.identifier('tvStile'), [callee.object.object, ...path.node.arguments]));
    },
    AssignmentExpression(path) {
      const { left, right, operator } = path.node;
      if (operator !== '=' || !t.isMemberExpression(left) || !/^transform(Origin)?$/.test(left.property.name)) return;
      if (!t.isMemberExpression(left.object) || !t.isIdentifier(left.object.property, { name: 'style' })) return;
      path.replaceWith(t.callExpression(t.identifier('tvStile'), [left.object.object, t.stringLiteral(left.property.name), right]));
    },
  },
});

/** I colori scritti alla maniera nuova dentro il codice (`rgb(255 255 255 / .18)`): un browser vecchio li legge neri. */
const oldColors = (source) => {
  const n = String.raw`(\$\{[^{}]*\}|[\d.]+)`;
  return source
    .replace(new RegExp(String.raw`\brgb\(${n} ${n} ${n} / ${n}\)`, 'g'), 'rgba($1, $2, $3, $4)')
    .replace(new RegExp(String.raw`\brgb\(${n} ${n} ${n}\)`, 'g'), 'rgb($1, $2, $3)');
};

/** Cambia un pezzo di un file dei giochi. Se quel pezzo non c'è più la build si ferma: meglio accorgersene qui che sulla TV. */
function swap(source, from, to) {
  if (!source.includes(from)) throw new Error(`Non trovo più «${from}»: va aggiornato tv-compat/build.mjs`);
  return source.replace(from, () => to);
}

/** Un punto di partenza solo, tutto dentro, in ES5. `touch`: è codice delle pagine, non del motore. */
async function script(entry, { touch = false } = {}) {
  const bundled = await build({
    stdin: { contents: entry, resolveDir: join(HERE, 'src'), loader: 'js' },
    bundle: true, write: false, format: 'iife', target: 'es2020', legalComments: 'none', logLevel: 'error', metafile: true, absWorkingDir: ROOT,
    plugins: [{
      name: 'indirizzi',
      setup(b) {
        b.onResolve({ filter: PHONE }, ({ importer }) => (/\/main\.js$/.test(importer) ? { path: 'telefono', namespace: 'vuoto' } : null));
        b.onLoad({ filter: /./, namespace: 'vuoto' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
        // Un file piccolo che la pagina chiede appena parte si mette già dentro: `await` lì fuori non si può tradurre.
        b.onLoad({ filter: /\/main\.js$/ }, ({ path }) => ({
          contents: readFileSync(path, 'utf8').replace(/await \(await fetch\('([^']+)'\)\)\.json\(\)/g, (_, url) => JSON.stringify(JSON.parse(readFileSync(use(locate(url)), 'utf8')))),
          resolveDir: dirname(path), loader: 'js',
        }));
        // La ruota deve girare anche qui: è il bello del gioco.
        b.onLoad({ filter: /\/wheel\.js$/ }, ({ path }) => ({
          contents: swap(readFileSync(path, 'utf8'), "matchMedia('(prefers-reduced-motion: reduce)').matches", 'false'), resolveDir: dirname(path), loader: 'js',
        }));
        // Le foto sono in WebP: se la TV non lo legge (lo prova base.js) le chiede al server già convertite.
        b.onLoad({ filter: /\/sfide\/public\/js\/tv\.js$/ }, ({ path }) => ({
          contents: swap(readFileSync(path, 'utf8'), '`/games/sfide/foto/${token}`', '`/games/sfide/foto/${token}${window.tvFoto}`'), resolveDir: dirname(path), loader: 'js',
        }));
        // Le parole si misurano a grandezza piena e poi si stringono: prima di misurare, il motore deve aver finito.
        b.onLoad({ filter: /\/nomi-cose-citta\/public\/js\/tv\.js$/ }, ({ path }) => ({
          contents: swap(readFileSync(path, 'utf8'), 'function fitText() {', `function fitText() {
            table.querySelectorAll('.word, .table__name').forEach((node) => { node.classList.remove('word--wrap'); node.style.setProperty('--fit', '1'); });
            window.tvMotore.refresh();`),
          resolveDir: dirname(path), loader: 'js',
        }));
        b.onResolve({ filter: /^\/(js|games)\// }, ({ path }) => ({ path: locate(path) }));
        // Il client di socket.io è quello che il server darebbe comunque: stessa versione, sempre.
        b.onResolve({ filter: /^socket\.io-client$/ }, () => ({ path: join(ROOT, 'node_modules/socket.io/client-dist/socket.io.js') }));
      },
    }],
  });
  for (const file of Object.keys(bundled.metafile.inputs)) if (!/node_modules|<stdin>|^vuoto:/.test(file)) used.add(file);
  const old = await transformAsync(oldColors(bundled.outputFiles[0].text), {
    configFile: false, babelrc: false, compact: false, sourceType: 'script',
    assumptions: { iterableIsArray: false, setPublicClassFields: true, noDocumentAll: true },
    presets: [[require.resolve('@babel/preset-env'), { targets: { safari: '6' }, forceAllTransforms: true, modules: false }]],
    plugins: touch ? [styleCalls] : [],
  });
  const small = await build({ stdin: { contents: old.code, loader: 'js' }, write: false, minify: true, target: 'es5', charset: 'utf8', legalComments: 'none', logLevel: 'error' });
  return { code: small.outputFiles[0].text, words: stringsOf(bundled.outputFiles[0].text) };
}
/** Le parole scritte tra virgolette (e i nomi dei campi): tra queste ci sono tutte le classi che la pagina può usare. */
function stringsOf(source) {
  let found = '';
  traverse(parseSync(source, { configFile: false, babelrc: false, sourceType: 'script' }), {
    StringLiteral({ node }) { found += ` ${node.value}`; },
    TemplateElement({ node }) { found += ` ${node.value.cooked} `; },
    ObjectProperty({ node }) { if (node.key.type === 'Identifier') found += ` ${node.key.name}`; },
  });
  return wordsOf(found);
}
const wordsOf = (source) => new Set(source.match(/-{0,2}[A-Za-z_][\w-]*/g));

// ---------- Caratteri ----------

const fonts = new Map();
/** woff2 non esiste su questi browser, e nemmeno i caratteri a peso variabile: un woff per ogni peso che serve. */
async function font(face) {
  const family = face['font-family'];
  const name = /\/fonts\/([\w-]+)\.woff2/.exec(face.src)[1];
  const [from, to] = (face['font-weight'] ?? '400').split(/\s+/).map(Number);
  const weights = to ? [400, 700, 800].filter((w) => w === 400 || w <= to) : [from];
  const out = [];
  for (const weight of weights) {
    const file = to ? `${name}-${weight}.woff` : `${name}.woff`;
    if (!fonts.has(file)) {
      const source = readFileSync(use(join(ROOT, 'public/fonts', `${name}.woff2`)));
      let letters = '';
      for (let c = 0x20; c < 0x2600; c++) if (c < 0x250 || c > 0x2000) letters += String.fromCharCode(c);
      // Sotto il peso minimo del carattere si usa quello minimo: lo fanno anche i browser nuovi.
      fonts.set(file, await subsetFont(source, letters, { targetFormat: 'woff', ...(to ? { variationAxes: { wght: Math.max(from, weight) } } : {}) }));
    }
    const one = { famiglia: family, file: `/compat/${file}`, peso: weight, stile: face['font-style'] ?? 'normal' };
    out.push(one);
    // Nunito e Caveat partono da 600: chi chiede 600 riceve quello, non il grassetto.
    if (to && weight === 400 && from >= 600) out.push({ ...one, peso: 600 });
  }
  return out;
}

// ---------- Pagine ----------

const BOOT = `<div id="avvio" style="position:absolute;top:35%;left:10%;right:10%;font:bold 40px Arial,sans-serif;color:#17181b;text-align:center">Preparo lo schermo&hellip;</div>
<script>
/* Se qualcosa non va, sulla TV si deve leggere cosa: mai una pagina vuota. */
window.onerror = function (message, file, line) {
  var box = document.getElementById('avvio') || document.body.appendChild(document.createElement('div'));
  box.setAttribute('style', 'position:absolute;z-index:99;top:20%;left:10%;right:10%;padding:30px;background:#fbfaf5;color:#17181b;border:6px solid #c62c33;font:bold 34px Arial,sans-serif');
  box.innerHTML = 'Questa TV non riesce a mostrare la pagina.<br>Apri /tv-prova e fai una foto allo schermo.<br><br><small id="motivo"></small>';
  document.getElementById('motivo').appendChild(document.createTextNode(message + ' (' + String(file).replace(/^.*\\//, '') + ':' + line + ')'));
};
</script>`;

const shell = ({ game, title, body, cls = '', file }) => `<!doctype html>
<html lang="it" data-style="kraft">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="platform-game" content="${game}">
<title>${title}</title>
<style>html, body { background: #c29a6b; margin: 0; }</style>
</head>
<body${cls ? ` class="${cls}"` : ''}>
${BOOT}
${body}
<script src="/compat/base.js"></script>
<script src="/compat/${file}.js"></script>
</body>
</html>
`;

const files = new Map();

async function page({ file, entry, sheets, html, words = '' }) {
  const js = await script(entry, { touch: true });
  const all = new Set([...js.words, ...wordsOf(html + words)]);
  const rules = compile([...sheets, '/tv-compat/src/ritocchi.css'], css, all);
  // Un carattere si carica solo quando una regola lo usa: qui si tengono quelli dei tre stili.
  rules.caratteri = (await Promise.all(rules.caratteri.map(font))).flat();
  files.set(`${file}.js`, `tvAvvia(${JSON.stringify(rules)});\n${js.code}`);
  files.set(`${file}.html`, html);
}

const links = (html) => [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
const between = (html, from, to) => html.slice(html.indexOf(from) + from.length, html.indexOf(to));

files.set('base.js', (await script("import './base.js';")).code);

for (const { id, html: source } of PAGES) {
  const html = text(source);
  const main = /<script type="module" src="([^"]+)">/.exec(html)[1];
  await page({
    file: id,
    entry: `import '/js/platform.js'; import '${main}';`,
    sheets: links(html),
    html: shell({ game: id, title: /<title>(.*?)<\/title>/.exec(html)[1], file: id, body: '<div id="app"></div>\n<div id="toast" role="status" hidden></div>' }),
  });
}

// La pagina d'attesa ha il suo codice dentro l'HTML: si prende da lì, così resta uno solo.
const standby = text('public/standby.html');
const inline = between(standby, '<script type="module">', '</script>\n</body>');
const standbyBody = between(standby, '<body class="standby-body">', '<script src=').trim();
await page({
  file: 'attesa', entry: `import '/js/platform.js';\n${inline}`, sheets: links(standby),
  html: shell({ game: '', title: 'Giochi da salotto', file: 'attesa', cls: 'standby-body', body: standbyBody }),
});
// I giochi che non ci sono ancora: stessa pagina, con un messaggio. Titoli e id li mette il server.
await page({
  file: 'non-pronto', entry: "import '/js/platform.js';", sheets: links(standby),
  html: shell({ game: '{{id}}', title: '{{titolo}}', file: 'non-pronto', cls: 'standby-body standby-body--tv', body: text('tv-compat/src/non-pronto.html').trim() }),
});
files.set('prova.html', text('tv-compat/src/prova.html'));
for (const [name, data] of fonts) files.set(name, data);

// Il lettore di WebP che usa il server quando la TV non ce la fa: tutto dentro due file, nell'app non serve installare altro.
const webp = await build({ entryPoints: [require.resolve('@jsquash/webp/decode.js')], bundle: true, write: false, format: 'esm', platform: 'node', target: 'node18', minify: true, logLevel: 'error' });
files.set('webp.mjs', webp.outputFiles[0].text);
files.set('webp.wasm', readFileSync(join(dirname(require.resolve('@jsquash/webp/decode.js')), 'codec/dec/webp_dec.wasm')));

for (const f of ['build.mjs', ...readdirSync(join(HERE, 'src')).map((f) => `src/${f}`)]) use(resolve(HERE, f));
const hash = (file) => createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex').slice(0, 16);
files.set('elenco.json', `${JSON.stringify({
  pronti: PAGES.map((p) => p.id),
  sorgenti: Object.fromEntries([...used].sort().map((f) => [f, hash(f)])),
}, null, 1)}\n`);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
let sum = 0;
for (const [name, data] of files) {
  writeFileSync(join(OUT, name), data);
  sum += Buffer.byteLength(data);
  if (process.argv.includes('--elenco')) console.log(String(Buffer.byteLength(data)).padStart(8), name);
}
console.log(`tv-compat/public: ${files.size} file, ${Math.round(sum / 1024)} KB`);
