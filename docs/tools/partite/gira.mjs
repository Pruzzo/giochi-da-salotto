// Screenshot delle pagine dei giochi: per ogni gioco una partita vera, giocata da giocatori automatici.
// Uso, dalla radice del repo:
//   npm i --no-save playwright-core
//   node docs/tools/partite/gira.mjs                 tutti i giochi
//   node docs/tools/partite/gira.mjs rally bomba     solo questi
// Gli screenshot vanno in docs/img (OUT=cartella per cambiarla). CHROME=/percorso/di/chrome se serve.
// Con PAROLE=codice (o impiccato, anagrammi) parole.mjs fa solo quel gioco.
// PORT per cambiare porta (la spia prende quella dopo).
// I giochi vanno uno alla volta: il server ne tiene acceso uno solo.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HERE = new URL('.', import.meta.url).pathname;
const ROOT = new URL('../../..', import.meta.url).pathname;
const ALL = ['sfide', 'babbo-natale', 'parole', 'impostore', 'chi-sono', 'non-dirlo', 'catena', 'disegno', 'lupo', 'esci-dalla-citta', 'cronoscalata', 'labirinto', 'bomba', 'rally'];
const games = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const PORT = Number(process.env.PORT) || 3200;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Se la porta è già di un altro server i giocatori automatici entrerebbero nella sua partita, e la chiuderebbero.
for (const port of [PORT, PORT + 1]) {
  if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) {
    console.error(`La porta ${port} è occupata. Scegline un'altra: PORT=3400 node docs/tools/partite/gira.mjs`);
    process.exit(1);
  }
}

// Il server parte con impostazioni nuove, quindi con lo stile predefinito, Kraft.
const settings = join(mkdtempSync(join(tmpdir(), 'screenshot-')), 'impostazioni.json');
const server = spawn('node', [join(HERE, 'spia.mjs')], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), PUBLIC_URL: 'http://192.168.1.42:3000', SETTINGS_FILE: settings },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(`http://127.0.0.1:${PORT}/qr.svg`)).ok) break; } catch {}
  await wait(200);
}

let failed = 0;
for (const g of games) {
  console.log(`== ${g}`);
  const code = await new Promise((res) => {
    const p = spawn('node', [join(HERE, `${g}.mjs`)], {
      cwd: ROOT,
      env: { ...process.env, REMOTE: `http://127.0.0.1:${PORT}`, SPY: `http://127.0.0.1:${PORT + 1}` },
      stdio: 'inherit',
    });
    p.on('exit', res);
  });
  if (code) failed++;
}
server.kill();
process.exit(failed ? 1 : 0);
