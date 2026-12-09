import * as L from './lib.mjs';
const P = 'crono'; let pages = [];
try {
  await L.start();
  await L.launch('Cronoscalata');
  const tv = L.device('tv', '/tv'); const t = await tv.page();
  for (const [n, adm] of [['Giulia', true], ['Marco']]) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: adm }); pages.push(p); }
  const [a, b] = pages;
  await b.getByRole('button', { name: /^Dal cruscotto/ }).click(); await L.wait(300);
  await b.getByRole('button', { name: /^Polo GTI/ }).click(); await L.wait(300);
  await a.getByText(/^Strada pronta/).waitFor({ timeout: 90000 });
  await b.getByText(/^Strada pronta/).waitFor({ timeout: 90000 });
  await L.shot(a, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);
  await b.getByText('La tua auto').scrollIntoViewIfNeeded().catch(() => {});
  await L.shot(b, `${P}-telefono-sala-auto`);
  await a.getByRole('button', { name: 'Fai partire il giro' }).click();
  await L.wait(800); await L.shot(a, `${P}-telefono-partenza`, 0); await L.shot(t, `${P}-tv-partenza`, 0);
  await L.wait(6000);
  await L.shot(a, `${P}-telefono-guida`, 0); await L.shot(b, `${P}-telefono-guida-polo`, 0);
  await L.spy('crono', '?s=Giulia:0.46&s=Marco:0.31'); await L.wait(1000);
  await L.shot(t, `${P}-tv-gara`);
  await L.spy('crono', '?finish=Giulia:192400'); await L.wait(1200);
  await L.shot(a, `${P}-telefono-arrivo`); await L.shot(t, `${P}-tv-gara-2`);
  await L.spy('crono', '?finish=Marco:221700'); await L.wait(2500);
  await L.shot(t, `${P}-tv-fine-giro`, 1500); await L.shot(a, `${P}-telefono-fine-giro-admin`); await L.shot(b, `${P}-telefono-fine-giro`);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [i, p] of pages.entries()) await L.shot(p, 'err-' + i, 0).catch(() => {}); } finally { await L.stop(); }
