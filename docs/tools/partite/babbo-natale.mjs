import * as L from './lib.mjs';
const P = 'babbo';
let pa, pb, pc, t;
try {
  await L.start();
  await L.launch('Babbo Natale si è perso');
  const tv = L.device('tv', '/tv'); const a = L.device('phone', '/'), b = L.device('phone', '/'), c = L.device('phone', '/');
  t = await tv.page();
  pa = await a.page(); await L.join(pa, 'Giulia', { admin: true });
  pb = await b.page(); await L.join(pb, 'Marco');
  pc = await c.page(); await L.join(pc, 'Sara');
  await pa.getByRole('button', { name: '45 s' }).click();
  await L.shot(pa, `${P}-telefono-sala-admin`); await L.shot(pb, `${P}-telefono-sala`); await L.shot(t, `${P}-tv-sala`);
  await pa.getByRole('button', { name: 'Si parte' }).click();
  await L.wait(2500);
  const { babbo, cities } = await L.spy('babbo');
  console.log('babbo', babbo, cities);
  const here = async (p = pa) => (await p.locator('.town__name').textContent()).trim();
  const leave = async (p, to) => {
    if (!to) { const cur = await here(p); to = cities[(cities.indexOf(cur) + 1) % cities.length]; }
    await p.getByRole('button', { name: /^(Parti|Cambia città)$/ }).last().click(); await L.wait(300);
    await p.locator('button.ticket', { hasText: to }).click(); await L.wait(200);
    await p.getByRole('button', { name: /^Parti per / }).click(); await L.wait(400);
  };
  let pricesShot = false;
  const popup = async (p, name) => { const ok = p.getByRole('button', { name: 'Ho capito' }); if (await ok.isVisible().catch(() => false)) { if (name && !pricesShot) { pricesShot = true; await L.shot(p, name); } await ok.click(); await L.wait(400); return true; } return false; };
  const buyAll = async (p, first) => {
    const doors = p.locator('button.door--bancarella');
    const n = await doors.count();
    for (let i = 0; i < n; i++) {
      await p.locator('button.door--bancarella').nth(i).click(); await L.wait(500);
      for (let k = 0; k < 8; k++) {
        const buy = p.locator('li.offer.is-wanted button.mini:not(.mini--ghost):not([disabled])');
        if (!(await buy.count())) break;
        await buy.first().click(); await L.wait(500);
      }
      if (first && i === 0) await L.shot(p, `${P}-telefono-bancarella`);
      const back = p.getByRole('button', { name: 'In piazza' }); if (await back.count()) { await back.click(); await L.wait(400); } else break;
    }
  };
  let turn = 1;
  // ---- Turno 1: piazza, bancarella, lista, partenza ----
  await L.shot(pa, `${P}-telefono-piazza`);
  await L.shot(t, `${P}-tv-turno`);
  await buyAll(pa, true);
  await pa.locator('button.tb__stat--gifts').click(); await L.wait(500);
  await L.shot(pa, `${P}-telefono-lista`);
  await pa.getByRole('button', { name: 'Chiudi', exact: true }).click(); await L.wait(400);
  await pa.getByRole('button', { name: 'Parti', exact: true }).click(); await L.wait(500);
  await pa.locator('button.ticket', { hasText: cities[1] }).click(); await L.wait(300);
  await L.shot(pa, `${P}-telefono-dove-vai`);
  await pa.getByRole('button', { name: /^Parti per / }).click(); await L.wait(800);
  await L.shot(pa, `${P}-telefono-slitta`);
  await L.spy('babbo', '?bonus=90');
  await leave(pb); await leave(pc); await L.wait(2500);
  // ---- Turni di mercato finché la lista è completa ----
  for (turn = 2; turn < 12; turn++) {
    for (const p of [pa, pb, pc]) await popup(p, p === pa ? `${P}-telefono-prezzi` : null);
    if (await pa.locator('.banner').count()) break;
    await buyAll(pa, false);
    if (await pa.locator('.banner').count()) break;
    await leave(pa); await leave(pb); await leave(pc); await L.wait(2500);
  }
  console.log('lista completa al turno', turn);
  await L.shot(pa, `${P}-telefono-case`);
  await L.shot(t, `${P}-tv-case`);
  const target = cities[babbo.city];
  const floors = ['in alto a sinistra', 'in alto a destra', 'in basso a sinistra', 'in basso a destra'];
  for (let i = 0; i < 6 && (await here()) !== target; i++) {
    await leave(pa, target);
    await leave(pb); await leave(pc); await L.wait(2500);
    for (const p of [pa, pb, pc]) await popup(p);
  }
  // una finestra sbagliata, poi quella giusta
  const wrongHouse = (babbo.house + 1) % 3;
  await pa.getByRole('button', { name: new RegExp(`^Apri casa ${wrongHouse + 1}, finestra in alto a sinistra`) }).click(); await L.wait(800);
  await L.shot(pa, `${P}-telefono-finestra-vuota`);
  await leave(pb); await leave(pc); await L.wait(2500);
  for (const p of [pa, pb, pc]) await popup(p);
  await L.shot(pa, `${P}-telefono-indizi-case`);
  await pa.getByRole('button', { name: new RegExp(`^Apri casa ${babbo.house + 1}, finestra ${floors[babbo.window]}`) }).click(); await L.wait(1500);
  await L.shot(pa, `${P}-telefono-trovato`);
  await L.shot(t, `${P}-tv-trovato`);
  await leave(pb); await leave(pc); await L.wait(2500);
  await pa.getByRole('button', { name: 'Chiudi la partita per tutti' }).click(); await L.wait(600);
  await L.shot(pa, `${P}-telefono-fine`, 1200); await L.shot(t, `${P}-tv-fine`, 1500);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0,3).join(' | ')); for (const [n, p] of [['a', pa], ['b', pb], ['c', pc]]) if (p) await L.shot(p, 'err-' + n, 0).catch(() => {}); } finally { await L.stop(); }
