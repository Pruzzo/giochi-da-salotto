import * as L from './lib.mjs';
const P = 'catena';
const NAMES = (process.env.NAMES ?? 'Giulia,Marco,Sara,Nonna Pina').split(',');
const who = NAMES.map(() => null);
const btn = (p, name) => p.getByRole('button', { name, exact: true });
/** Aspetta un momento preciso della partita: parola e stage, oppure fase. */
async function until(test) { for (let i = 0; i < 400; i++) { const s = await L.spy(P); if (test(s)) return s; await L.wait(100); } throw new Error('la partita non arriva dove deve'); }
const write = async (i, text) => { await who[i].locator('.chain-field').fill(text); await btn(who[i], 'Rispondi').click(); await L.wait(350); };
const typo = (w) => w.slice(0, 2) + (w[2] === 'X' ? 'Y' : 'X') + w.slice(3); // una lettera sbagliata
try {
  await L.start();
  await L.launch('Parole in catena');
  const t = await L.device('tv', '/tv').page();
  for (const [i, n] of NAMES.entries()) { who[i] = await L.device('phone', '/').page(); await L.join(who[i], n, { admin: i === 0 }); }
  const [boss, marco, sara] = who;
  await btn(boss, process.env.COUNT ?? '3').click(); await L.wait(300);
  await L.shot(boss, `${P}-telefono-sala-admin`); await L.shot(sara, `${P}-telefono-sala`); await L.shot(t, `${P}-tv-sala`);
  for (let round = 1; round <= Number(process.env.COUNT ?? 3); round++) {
    await btn(boss, round === 1 ? 'Fai partire la catena' : 'Prossima catena').click();
    if (round === 1) { await L.shot(t, `${P}-tv-inizio`, 1500); await L.shot(marco, `${P}-telefono-inizio`); }
    for (let k = 1; k <= 5; k++) {
      await L.spy(P, `?a=${k}`);
      const s = await until((x) => x.round === round && x.current === k && x.stage === 'guess');
      const word = s.chain[k];
      const first = round === 1 && k === 2;
      if (round > 1) { await Promise.all(who.map((_, i) => (i + k) % 3 && write(i, word))); await L.spy(P, `?a=${k}r`); continue; }
      await write(1, word);
      if (first) { await write(2, 'FISARMONICA'); await L.shot(sara, `${P}-telefono-sbagliata`); await L.shot(marco, `${P}-telefono-presa`); }
      if (first) { await until((x) => x.shown >= Math.min(3, word.length - 2) || x.stage !== 'guess'); await L.shot(boss, `${P}-telefono-gioco`); await L.shot(t, `${P}-tv-gioco`); }
      await write(0, word.length >= 6 ? typo(word) : word.toLowerCase());
      if (k % 2) await write(2, word);
      if (!first && !(round === 1 && k === 5)) await write(3, word);
      if (!(k % 2)) await write(2, word);
      await L.spy(P, `?a=${k}r`);
      if (first) { await L.shot(t, `${P}-tv-soluzione`, 1000); await L.shot(marco, `${P}-telefono-soluzione`, 100); await L.shot(who[3], `${P}-telefono-non-presa`, 100); }
    }
    await L.spy(P, '?a=fine');
    await until((x) => x.phase === 'between');
    if (round === 1) { await L.wait(1200); await L.shot(t, `${P}-tv-fine-catena`); await L.shot(boss, `${P}-telefono-fine-catena`); }
  }
  await btn(boss, 'Svela chi ha vinto').click(); await L.wait(1500);
  await L.shot(t, `${P}-tv-fine`, 2500); await L.shot(marco, `${P}-telefono-fine`);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [i, p] of who.entries()) if (p) await L.shot(p, `err-${P}-${i}`, 0).catch(() => {}); } finally { await L.stop(); }
