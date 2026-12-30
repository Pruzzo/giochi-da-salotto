// La TV in modalità compatibilità, per i browser dei televisori vecchi. Si sceglie all'accensione del server:
// se è spenta, di qui non passa niente e tutto resta com'è. I file si preparano con `npm run build:tv` (vedi tv-compat/).
import express from 'express';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'tv-compat', 'public');

/** Le due scelte dell'avvio: `--compatibilita-tv` o TV_COMPAT=1, `--senza-nome` o MDNS=0. */
export function readOptions(argv = process.argv.slice(2), env = process.env) {
  return {
    compat: argv.includes('--compatibilita-tv') || env.TV_COMPAT === '1',
    mdns: !argv.includes('--senza-nome') && env.MDNS !== '0',
  };
}

// ---------- Foto ----------

const crc32 = zlib.crc32 ?? ((data) => { // manca nel Node dell'app
  let c = -1;
  for (const byte of data) { c ^= byte; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
  return ~c >>> 0;
});
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
/** Dai colori di un'immagine (RGBA) a un file PNG. Compresso poco: deve fare in fretta, non risparmiare. */
export function toPng({ width, height, data }) {
  const row = width * 4;
  const raw = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y++) {
    const at = y * (row + 1);
    raw[at] = 1; // ogni pixel è scritto come differenza da quello prima
    for (let x = 0; x < row; x++) raw[at + 1 + x] = data[y * row + x] - (x < 4 ? 0 : data[y * row + x - 4]);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
}

let reader = null;
/** Una foto WebP in PNG, per le TV che non leggono WebP. Il lettore si carica solo la prima volta che serve. */
export async function webpToPng(file) {
  reader ??= (async () => {
    globalThis.ImageData ??= class ImageData { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
    const lib = await import(pathToFileURL(join(dir, 'webp.mjs')).href);
    await lib.init(await WebAssembly.compile(await readFile(join(dir, 'webp.wasm'))));
    return lib.default;
  })();
  const [read, bytes] = await Promise.all([reader, readFile(file)]);
  return toPng(await read(bytes));
}

const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Aggiunge al server /tv per i browser vecchi, i suoi file e la pagina di prova. Va chiamata prima delle pagine normali. */
export function useCompat(app, platform, log = console.log) {
  const { pronti } = JSON.parse(readFileSync(join(dir, 'elenco.json'), 'utf8'));
  const waiting = readFileSync(join(dir, 'non-pronto.html'), 'utf8');

  app.use('/compat', express.static(dir, { index: false }));

  // Le foto dei giochi, quando la pagina della TV le chiede con ?png: il gioco manda il suo file come sempre, qui si converte.
  app.use('/games', (req, res, next) => {
    if (!('png' in req.query)) { next(); return; }
    const send = res.sendFile.bind(res);
    res.sendFile = (file, ...rest) => {
      if (!file.endsWith('.webp')) { send(file, ...rest); return; }
      webpToPng(file).then(
        (png) => res.set('Cache-Control', 'no-store').type('png').send(png),
        (error) => { log(`Foto non convertita per la TV: ${error.message}`); send(file, ...rest); },
      );
    };
    next();
  });

  app.get('/tv', (_req, res) => {
    const game = platform.activeGame;
    res.set('Cache-Control', 'no-store');
    if (!game) { res.sendFile(join(dir, 'attesa.html')); return; }
    if (pronti.includes(game.id)) { res.sendFile(join(dir, `${game.id}.html`)); return; }
    const titles = pronti.map((id) => platform.games.get(id)?.title).filter(Boolean).join(', ');
    const words = { id: game.id, titolo: game.title, pronti: titles };
    res.type('html').send(waiting.replace(/\{\{(\w+)\}\}/g, (_, name) => escape(words[name])));
  });

  app.get('/tv-prova', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(join(dir, 'prova.html'));
  });
  // La pagina di prova racconta com'è andata anche qui, così non serve copiare lo schermo a mano.
  const clean = (v, max) => String(v ?? '').replace(/[^\x20-\x7e]/g, ' ').slice(0, max);
  app.get('/tv-prova/esito', (req, res) => {
    log(`Prova TV: ${clean(req.get('user-agent'), 300)}\n  finestra ${clean(req.query.f, 12)}, a richieste ${clean(req.query.p, 1)}, WebSocket ${clean(req.query.w, 1)}\n  ${clean(req.query.e, 900)}`);
    res.status(204).end();
  });
  // Ogni pagina della TV dice quanto ci mette a sistemarsi: se è lenta, si vede qui.
  app.get('/tv-prova/giro', (req, res) => {
    log(`TV su "${clean(req.query.pagina, 60)}", ${clean(req.query.schermo, 12)}: ci mette ${clean(req.query.ms, 6)} ms a sistemarsi.`);
    res.status(204).end();
  });
}
