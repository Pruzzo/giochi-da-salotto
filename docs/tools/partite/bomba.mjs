import * as L from './lib.mjs';
const P = 'bomba'; let pages = [];
try {
  await L.start();
  await L.launch('Disinnesca la bomba');
  const tv = L.device('tv', '/tv'); const phones = [0, 1, 2, 3].map(() => L.device('phone', '/'));
  const r = await L.teams({ title: 'Disinnesca la bomba', prefix: P, tv, phones }); pages = r.pages; const t = r.t;
  const [art, esp] = pages;
  await L.buttons(art, 'art'); await L.buttons(esp, 'esp');
  await L.shot(art, `${P}-telefono-artificiere`); await L.shot(esp, `${P}-telefono-esperto`); await L.shot(t, `${P}-tv-gioco`);
  const first = (await L.spy('bomba'))[0].modules[0].type;
  const label = { quadro: 'Quadro elettrico' }[first] ?? first[0].toUpperCase() + first.slice(1);
  await esp.getByRole('button', { name: new RegExp(label + '$') }).first().click().catch(() => console.log('no pagina', label)); await L.wait(600);
  await L.shot(esp, `${P}-telefono-esperto-manuale`);
  await L.spy('bomba', '?team=0&solve=0'); await L.wait(800);
  await L.shot(art, `${P}-telefono-risolto`);
  await art.getByRole('button', { name: 'Prossimo modulo' }).click().catch(() => {}); await L.wait(500);
  await L.spy('bomba', '?team=0&error=1'); await L.spy('bomba', '?team=1&error=0'); await L.wait(300);
  await L.shot(art, `${P}-telefono-modulo-2`, 1200);
  await L.shot(t, `${P}-tv-gioco-2`);
  await L.buttons(esp, 'esp2');
  console.log(JSON.stringify(await L.spy('bomba')));
  const n = (await L.spy('bomba'))[0].modules.length;
  for (let i = 1; i < n; i++) await L.spy('bomba', `?team=0&solve=${i}`);
  await L.wait(1500);
  await L.shot(art, `${P}-telefono-disinnescata`); await L.shot(esp, `${P}-telefono-disinnescata-esperto`); await L.shot(t, `${P}-tv-disinnescata`);
  await L.spy('bomba', '?team=1&error=1'); await L.spy('bomba', '?team=1&error=2'); await L.wait(2500);
  await L.shot(pages[2], `${P}-telefono-esplosa`); await L.shot(t, `${P}-tv-fine-turno`, 1500); await L.shot(art, `${P}-telefono-fine-turno-admin`);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [i, p] of pages.entries()) await L.shot(p, 'err-' + i, 0).catch(() => {}); } finally { await L.stop(); }
