import * as L from './lib.mjs';
const P = 'non-dirlo';
const NAMES = (process.env.NAMES ?? 'Giulia,Marco,Sara,Luca,Elena').split(',');
const who = new Map(); // nome -> pagina
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const tap = async (name, label) => { await btn(who.get(name), label).click(); await L.wait(750); };
/** Il turno lo chiude la spia, senza aspettare che scada il tempo. */
async function untilRecap() { await L.spy(P, '?end=1'); await L.wait(1200); }
try {
  await L.start();
  await L.launch('Non dirlo!');
  const t = await L.device('tv', '/tv').page();
  for (const [i, n] of NAMES.entries()) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: i === 0 }); who.set(n, p); }
  const boss = who.get(NAMES[0]);
  await btn(boss, '45').click(); await btn(boss, '1').first().click(); await L.wait(300);
  await L.shot(boss, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);
  await btn(boss, 'Fate le squadre').click(); await L.wait(1200);
  for (const [i, n] of NAMES.entries()) {
    if (i === 4) { await L.shot(who.get(n), `${P}-telefono-squadre`); await L.shot(t, `${P}-tv-squadre`); }
    await who.get(n).locator('.team-pick__btn').nth(i % 2).click(); await L.wait(300);
  }
  await L.shot(boss, `${P}-telefono-squadre-admin`);
  await btn(boss, 'Via!').click(); await L.wait(1200);

  for (let turn = 1; ; turn++) {
    const { explainer, mates, rivals } = await L.spy(P);
    const first = turn === 1;
    if (first) { await L.shot(who.get(explainer), `${P}-telefono-tocca-a-te`); await L.shot(who.get(rivals[0]), `${P}-telefono-controllate`); await L.shot(t, `${P}-tv-chi-spiega`); }
    await tap(explainer, 'Comincia');
    if (first) {
      await L.shot(who.get(explainer), `${P}-telefono-spiega`, 800); await L.shot(who.get(rivals[0]), `${P}-telefono-controlla`); await L.shot(who.get(mates[0]), `${P}-telefono-indovina`);
    }
    for (let i = 0; i < 2 + (turn % 2) * 2; i++) await tap(explainer, 'Indovinata');
    if (first) { await tap(explainer, 'Passo (3)'); await tap(explainer, 'Indovinata'); await tap(rivals[0], 'Beccato!'); await L.shot(t, `${P}-tv-turno`, 100); await L.shot(who.get(explainer), `${P}-telefono-beccato`, 100); }
    await untilRecap();
    if (first) { await L.shot(boss, `${P}-telefono-conta-admin`); await L.shot(who.get(NAMES[1]), `${P}-telefono-conta`); await L.shot(t, `${P}-tv-conta`); }
    if (turn === 2) { await btn(boss, 'Fine partita').click(); break; }
    await btn(boss, 'Prossimo turno').click(); await L.wait(1000);
  }
  await L.wait(1500);
  await L.shot(t, `${P}-tv-fine`, 2500); await L.shot(who.get(NAMES[1]), `${P}-telefono-fine`);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [n, p] of who) await L.shot(p, `err-${n}`, 0).catch(() => {}); } finally { await L.stop(); }
