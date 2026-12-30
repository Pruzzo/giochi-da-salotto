import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { parse } from 'acorn';
import express from 'express';
import { readOptions, toPng, useCompat } from '../server/compat.js';
import { createMath, mixColors, substitute } from '../tv-compat/src/calcoli.js';
import { append, declare, layout, weight } from '../tv-compat/src/css.mjs';

const ROOT = join(import.meta.dirname ?? new URL('.', import.meta.url).pathname, '..');
const OUT = join(ROOT, 'tv-compat/public');
const list = JSON.parse(readFileSync(join(OUT, 'elenco.json'), 'utf8'));
const read = (file) => readFileSync(join(ROOT, file), 'utf8');

// ---------- La scelta ----------

test('senza dire niente il server parte in modalità normale, col nome annunciato', () => {
  assert.deepEqual(readOptions([], {}), { compat: false, mdns: true });
  assert.deepEqual(readOptions([], { TV_COMPAT: '0' }), { compat: false, mdns: true });
});

test('la compatibilità si sceglie con un argomento o con una variabile', () => {
  assert.equal(readOptions(['--compatibilita-tv'], {}).compat, true);
  assert.equal(readOptions([], { TV_COMPAT: '1' }).compat, true);
  assert.equal(readOptions(['--senza-nome'], {}).mdns, false);
  assert.equal(readOptions([], { MDNS: '0' }).mdns, false);
});

// ---------- Il server vero, nelle due modalità ----------

const freePort = () => new Promise((ok) => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const running = [];
after(() => running.forEach((p) => p.kill()));

/** Quello che fa la console, a richieste: è la stessa strada che prende una TV senza WebSocket. */
async function tell(base, ...what) {
  const url = `${base}/socket.io/?EIO=4&transport=polling`;
  const { sid } = JSON.parse((await (await fetch(url)).text()).slice(1));
  const post = (body) => fetch(`${url}&sid=${sid}`, { method: 'POST', body });
  await post('40');
  await post(`420${JSON.stringify(what)}`);
  let got = '';
  for (let i = 0; i < 5 && !got.includes('430'); i++) got = await (await fetch(`${url}&sid=${sid}`)).text();
  await post('1');
  assert.match(got, /430\[\{"ok":true/);
}

async function start(...args) {
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.js', '--senza-nome', ...args], {
    cwd: ROOT, env: { ...process.env, PORT: port, TV_COMPAT: '', SETTINGS_FILE: join(tmpdir(), `salotto-prova-${port}.json`) },
  });
  running.push(child);
  let said = '';
  child.stdout.on('data', (d) => { said += d; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100 && !said.includes('Console pronta'); i++) await new Promise((r) => setTimeout(r, 50));
  return {
    get said() { return said; },
    get: async (path) => { const r = await fetch(base + path); return { status: r.status, text: await r.text() }; },
    tell: (...what) => tell(base, ...what),
    stop() { child.kill(); },
  };
}

test('in modalità normale /tv è quella di sempre e di compatibilità non c\'è traccia', async () => {
  const s = await start();
  assert.match(s.said, /npm run start:tv/);
  assert.equal((await s.get('/tv')).text, read('public/standby.html'));
  assert.equal((await s.get('/tv-prova')).status, 404);
  assert.equal((await s.get('/compat/base.js')).status, 404);
  await s.tell('select', 'impiccato');
  assert.equal((await s.get('/tv')).text, read('games/impiccato/public/index.html'));
  s.stop();
});

test('in compatibilità cambia solo la TV: telefoni e console restano gli stessi', async () => {
  const s = await start('--compatibilita-tv');
  assert.match(s.said, /Modalità compatibilità TV/);
  assert.match((await s.get('/tv')).text, /\/compat\/attesa\.js/);
  assert.equal((await s.get('/')).text, read('public/standby.html'));
  assert.equal((await s.get('/console')).text, read('public/console.html'));
  assert.equal((await s.get('/tv-prova')).status, 200);
  assert.equal((await s.get('/compat/base.js')).status, 200);

  await s.tell('select', 'impiccato');
  assert.match((await s.get('/tv')).text, /\/compat\/impiccato\.js/);
  assert.equal((await s.get('/')).text, read('games/impiccato/public/index.html'));
  await s.tell('close', null);

  await s.tell('select', 'sfide');
  assert.match((await s.get('/tv')).text, /\/compat\/sfide\.js/);
  s.stop();
});

test('nel messaggio i titoli dei giochi non diventano HTML, e nel registro non entrano righe finte', async () => {
  const app = express();
  const said = [];
  useCompat(app, { activeGame: { id: 'x', title: '<b>Tris & co</b>' }, games: new Map([['impiccato', { title: 'A' }]]) }, (t) => said.push(t));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const waiting = await (await fetch(`${base}/tv`)).text();
  assert.match(waiting, /&#60;b&#62;Tris &#38; co/);
  assert.match(waiting, /Su questa TV il gioco non si vede ancora/);
  assert.doesNotMatch(waiting, /\{\{/);
  assert.equal((await fetch(`${base}/tv-prova/giro?pagina=a%0AFinto&ms=12`)).status, 204);
  assert.equal(said.length, 1);
  assert.doesNotMatch(said[0], /\n/);
  server.close();
});

test('una foto WebP diventa PNG solo quando la TV lo chiede', async () => {
  const app = express();
  useCompat(app, { activeGame: null, games: new Map() }, () => {});
  const dir = join(ROOT, 'games/sfide/data/bandiere');
  const file = join(dir, readdirSync(dir).find((f) => f.endsWith('.webp')));
  app.use('/games/x', (_req, res) => res.sendFile(file, { headers: { 'Content-Type': 'image/webp' } }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const ask = async (path) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/games/x/foto${path}`); return [r.headers.get('content-type'), Buffer.from(await r.arrayBuffer())]; };
  const [same, plain] = await ask('');
  assert.equal(same, 'image/webp');
  assert.deepEqual(plain, readFileSync(file));
  const [type, png] = await ask('?png');
  assert.equal(type, 'image/png');
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  assert.ok(png.readUInt32BE(16) > 50 && png.readUInt32BE(20) > 50);
  server.close();
});

test('nel server la compatibilità viene prima delle pagine dei giochi, o le foto partirebbero non convertite', () => {
  const code = read('server/index.js');
  assert.ok(code.indexOf('useCompat(app') < code.indexOf('app.use(`/games/'));
});

test('un PNG si rilegge uguale a com\'era', () => {
  const data = Uint8Array.from({ length: 24 }, (_, i) => (i * 37) % 256);
  const png = toPng({ width: 3, height: 2, data });
  const at = png.indexOf('IDAT');
  const raw = inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4)));
  const back = [];
  for (let y = 0; y < 2; y++) for (let x = 0; x < 12; x++) back.push((raw[y * 13 + 1 + x] + (x < 4 ? 0 : back[y * 12 + x - 4])) & 255);
  assert.deepEqual(back, [...data]);
});

// ---------- I file preparati ----------

test('tutto lo script della compatibilità è ES5 vero', () => {
  const es5 = (code, name) => { try { parse(code, { ecmaVersion: 5 }); } catch (e) { assert.fail(`${name}: ${e.message}`); } };
  const files = readdirSync(OUT);
  const scripts = files.filter((f) => f.endsWith('.js'));
  assert.ok(scripts.length >= 5);
  for (const f of scripts) es5(readFileSync(join(OUT, f), 'utf8'), f);
  for (const f of files.filter((n) => n.endsWith('.html'))) {
    const html = readFileSync(join(OUT, f), 'utf8');
    assert.doesNotMatch(html, /type="module"|https?:\/\/(?!www\.w3\.org)/, f);
    for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) es5(code, f);
  }
});

test('i file preparati corrispondono ai sorgenti di adesso', () => {
  const stale = Object.entries(list.sorgenti)
    .filter(([file, hash]) => createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex').slice(0, 16) !== hash)
    .map(([file]) => file);
  assert.deepEqual(stale, [], 'Da rifare con: npm run build:tv');
});

test('ci sono tutti i giochi', async () => {
  const games = readdirSync(join(ROOT, 'games'), { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(ROOT, 'games', d.name, 'public/index.html'))).map((d) => d.name);
  assert.deepEqual(games.filter((id) => !list.pronti.includes(id)), [], 'Da aggiungere a PAGES in tv-compat/build.mjs');
});

test('ogni gioco pronto ha la sua pagina e il suo script', () => {
  const files = readdirSync(OUT);
  for (const id of [...list.pronti, 'attesa', 'non-pronto']) for (const ext of ['html', 'js']) assert.ok(files.includes(`${id}.${ext}`), `${id}.${ext}`);
});

// ---------- I conti del CSS ----------

test('calc, min, max e clamp diventano pixel', () => {
  const m = createMath({ w: 1280, h: 720, rem: 16 });
  assert.equal(m.solve('calc(10px * 2 + 1rem)'), '36px');
  assert.equal(m.solve('clamp(10px, 5vw, 40px)'), '40px');
  assert.equal(m.solve('min(50vh, 100vw) solid'), '360px solid');
  assert.equal(m.solve('calc(100% - 10px)'), 'calc(100% + -10px)');
  assert.equal(m.solve('min(100%, 10px)'), null);
});

test('le variabili si sostituiscono, con la riserva quando mancano', () => {
  const get = (n) => ({ '--a': '4px', '--b': 'var(--a)' })[n] ?? null;
  assert.equal(substitute('var(--b) var(--c, var(--a))', get), '4px 4px');
  assert.equal(substitute('var(--c)', get), null);
});

test('color-mix diventa un colore', () => {
  assert.equal(mixColors('color-mix(in srgb, #ffffff 50%, #000)'), 'rgba(128, 128, 128, 1)');
});

test('i selettori tengono il loro peso e i pezzi vanno prima di ::before', () => {
  assert.ok(weight('#a .b') > weight('.a .b .c'));
  assert.equal(append('.a::before', '[x]'), '.a[x]::before');
  assert.deepEqual(declare('border-block', '1px solid red'), [['border-top', '1px solid red'], ['border-bottom', '1px solid red']]);
  assert.deepEqual(layout('gap', '4px 8px'), [['row-gap', '4px'], ['column-gap', '8px']]);
});
