import * as L from './lib.mjs';
const P = 'labirinto'; let pages = [];
try {
  await L.start();
  await L.launch('Labirinto al buio');
  const tv = L.device('tv', '/tv'); const phones = [0, 1, 2, 3].map(() => L.device('phone', '/'));
  const r = await L.teams({ title: 'Labirinto al buio', prefix: P, tv, phones }); pages = r.pages; const t = r.t;
  const [ex, nav, ex2, nav2] = pages;
  await L.buttons(ex, 'ex'); await L.buttons(nav, 'nav');
  await L.shot(ex, `${P}-telefono-esploratore`); await L.shot(nav, `${P}-telefono-navigatore`); await L.shot(t, `${P}-tv-gioco`);
  const LABEL = { N: 'Su', E: 'Destra', S: 'Giù', W: 'Sinistra' };
  const dirs = ['Su', 'Destra', 'Giù', 'Sinistra'];
  for (let i = 0; i < 9; i++) {
    const [volpi] = await L.spy('labirinto');
    await ex.getByRole('button', { name: LABEL[volpi.next] }).click(); await L.wait(200);
    await ex2.getByRole('button', { name: dirs[Math.floor(Math.random() * 4)] }).click(); await L.wait(200);
  }
  await L.shot(ex, `${P}-telefono-esploratore-2`); await L.shot(nav, `${P}-telefono-navigatore-2`); await L.shot(t, `${P}-tv-gioco-2`);
  for (let i = 0; i < 60; i++) {
    const [volpi] = await L.spy('labirinto');
    if (!volpi?.next || volpi.done) break;
    await ex.getByRole('button', { name: LABEL[volpi.next] }).click(); await L.wait(200);
    await ex2.getByRole('button', { name: dirs[Math.floor(Math.random() * 4)] }).click(); await L.wait(150);
  }
  await L.wait(1000);
  await L.shot(ex, `${P}-telefono-usciti`); await L.shot(t, `${P}-tv-usciti`);
  await pages[0].getByRole('button', { name: 'Ferma il turno per tutti' }).click().catch(() => {}); await L.wait(2500);
  await L.shot(t, `${P}-tv-fine-turno`); await L.shot(pages[0], `${P}-telefono-fine-turno-admin`); await L.buttons(pages[0], 'fine');
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [i, p] of pages.entries()) await L.shot(p, 'err-' + i, 0).catch(() => {}); } finally { await L.stop(); }
