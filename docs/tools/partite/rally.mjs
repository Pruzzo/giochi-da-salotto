import * as L from './lib.mjs';
const P = 'rally'; let pages = [];
try {
  await L.start();
  await L.launch('Rally a due');
  const tv = L.device('tv', '/tv'); const phones = [0, 1, 2, 3].map(() => L.device('phone', '/'));
  const r = await L.teams({ title: 'Rally a due', prefix: P, tv, phones, before: async (pp) => {
    await L.buttons(pp[0], 'briefing');
    for (const i of [0, 2]) await pp[i].getByText('Percorso pronto.').waitFor({ timeout: 120000 }).catch(() => console.log('non pronto', i));
  } });
  pages = r.pages; const t = r.t;
  const [pil, nav, pil2, nav2] = pages;
  await L.wait(4000);
  await L.shot(pil, `${P}-telefono-pilota`, 0); await L.shot(nav, `${P}-telefono-navigatore`, 0);
  await L.spy('rally', '?s=0:0.36:62&s=1:0.22:48'); await L.wait(1500); await L.shot(t, `${P}-tv-gara`, 0);
  await L.shot(nav, `${P}-telefono-navigatore-2`, 0); await L.shot(pil, `${P}-telefono-pilota-2`, 0);
  await L.spy('rally', '?wrong=1:1'); await L.wait(1200);
  await L.shot(nav2, `${P}-telefono-navigatore-sbagliato`, 0); await L.shot(t, `${P}-tv-gara-2`, 0);
  await L.spy('rally', '?finish=0:412300'); await L.wait(1500);
  await L.shot(pil, `${P}-telefono-arrivo`, 0); await L.shot(t, `${P}-tv-gara-3`, 0);
  await L.spy('rally', '?wrong=1:0&finish=1:468900'); await L.wait(3000);
  await L.shot(t, `${P}-tv-fine-turno`, 1500); await L.shot(pil, `${P}-telefono-fine-turno-admin`, 0);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [i, p] of pages.entries()) await L.shot(p, 'err-' + i, 0).catch(() => {}); } finally { await L.stop(); }
