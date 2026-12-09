import * as L from './lib.mjs';
const P = 'esci'; let pages = [];
try {
  await L.start();
  await L.launch('Esci dalla città');
  const tv = L.device('tv', '/tv'); const t = await tv.page();
  for (const [n, adm] of [['Giulia', true], ['Marco'], ['Sara']]) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: adm }); pages.push(p); }
  const [a, b, c] = pages;
  await L.buttons(a, 'sala');
  await a.getByRole('button', { name: /^Piccola/ }).click().catch((e) => console.log('no piccola'));
  await a.getByRole('button', { name: /^Normale/ }).click().catch((e) => console.log('no normale'));
  await L.shot(a, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);
  await a.getByRole('button', { name: 'Mostra la città' }).click();
  await L.shot(t, `${P}-tv-mappa`, 1500); await L.shot(b, `${P}-telefono-guarda-la-tv`, 0);
  await t.locator('body').waitFor(); await L.wait(10500);
  await L.shot(t, `${P}-tv-via`, 300); await L.shot(b, `${P}-telefono-via`, 0);
  await L.wait(3500);
  await a.bringToFront(); await a.keyboard.down('ArrowUp'); await L.wait(1800); await a.keyboard.up('ArrowUp');
  await L.shot(a, `${P}-telefono-guida`, 200);
  await b.keyboard.down('ArrowUp'); await L.wait(900); await b.keyboard.down('ArrowRight'); await L.wait(700); await b.keyboard.up('ArrowRight'); await b.keyboard.up('ArrowUp');
  await L.shot(b, `${P}-telefono-guida-2`, 200);
  await L.shot(t, `${P}-tv-fuga`);
  await L.spy('esci', '?escape=Giulia&ms=48300&caught=1'); await L.wait(800);
  await L.shot(a, `${P}-telefono-uscita`);
  await L.spy('esci', '?escape=Marco&ms=71900&detour=1'); await L.wait(800);
  await L.shot(t, `${P}-tv-fuga-2`);
  await a.getByRole('button', { name: 'Ferma il tempo per tutti' }).click(); await L.wait(2500);
  await L.shot(t, `${P}-tv-fine-turno`, 1500); await L.shot(b, `${P}-telefono-fine-turno`); await L.shot(a, `${P}-telefono-fine-turno-admin`);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [i, p] of pages.entries()) await L.shot(p, 'err-' + i, 0).catch(() => {}); } finally { await L.stop(); }
