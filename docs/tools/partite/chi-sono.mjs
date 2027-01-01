import * as L from './lib.mjs';
const P = 'chi-sono';
const NAMES = (process.env.NAMES ?? 'Giulia,Marco,Sara,Luca').split(',');
const WRITTEN = ['Pinocchio', 'Cleopatra', 'Sherlock Holmes', 'Topolino', 'Il Gatto con gli Stivali', 'Lady Gaga', 'Garibaldi', 'Zorro', 'La Befana', 'Dante', 'Mary Poppins', 'Leonardo da Vinci'];
const who = new Map(); // nome -> pagina
const btn = (p, name) => p.getByRole('button', { name, exact: true });
try {
  await L.start();
  await L.launch('Chi sono?');
  const t = await L.device('tv', '/tv').page();
  for (const [i, n] of NAMES.entries()) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: i === 0 }); who.set(n, p); }
  const [a, b, c] = NAMES.map((n) => who.get(n));
  const now = () => t.locator('.cs-speaker').textContent();
  /** Un altro segna che chi gioca ha indovinato. */
  const guessed = async () => { const n = await now(); await btn(who.get(NAMES.find((x) => x !== n)), 'Ha indovinato').click(); await L.wait(700); };
  const pass = async () => { await btn(who.get(await now()), 'Passa il turno').click(); await L.wait(700); };
  await L.shot(a, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);

  await btn(a, 'Via ai bigliettini').click(); await L.wait(1200);
  for (const [i, n] of NAMES.entries()) {
    const p = who.get(n);
    await p.locator('.cs-form input').fill(WRITTEN[i]);
    if (i === 0) await L.shot(p, `${P}-telefono-scrittura`);
    if (i === 2) { await L.shot(t, `${P}-tv-scrittura`); await L.shot(b, `${P}-telefono-consegnato`); }
    await btn(p, 'Ho finito').click(); await L.wait(300);
  }
  await L.wait(1000);
  await L.shot(a, `${P}-telefono-tocca-a-te`); await L.shot(b, `${P}-telefono-gli-altri`); await L.shot(t, `${P}-tv-turno`);
  await pass(); await guessed(); // Giulia passa, Marco indovina
  await L.shot(b, `${P}-telefono-indovinato`); await L.shot(t, `${P}-tv-indovinato`);
  await pass(); // passa Sara
  while (await t.locator('.cs-speaker').count()) await guessed();
  await L.wait(1000);
  await L.shot(t, `${P}-tv-fine`, 1500); await L.shot(b, `${P}-telefono-fine`); await L.shot(c, `${P}-telefono-fine-altri`); await L.shot(a, `${P}-telefono-fine-admin`);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [n, p] of who) await L.shot(p, `err-${n}`, 0).catch(() => {}); } finally { await L.stop(); }
