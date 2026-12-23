import * as L from './lib.mjs';
const P = 'impostore';
const NAMES = (process.env.NAMES ?? 'Giulia,Marco,Sara,Luca,Elena').split(',');
const who = new Map(); // nome -> pagina
const btn = (p, name) => p.getByRole('button', { name, exact: true });
/** Tiene premuta la carta, fa qualcosa, poi alza il dito. */
async function hold(p, during) {
  const box = await p.locator('.secret').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down(); await L.wait(200);
  await during?.();
  await p.mouse.up();
}
async function accuse(name, target) {
  const p = who.get(name);
  await p.locator('.suspect', { hasText: target }).click();
  await btn(p, `Accusa ${target}`).click(); await L.wait(250);
}
/** Dalle carte al voto. `shots` solo al primo turno. */
async function untilVote(t, shots) {
  const { impostors: [liar], word } = await L.spy(P); console.log('parola', word, '| impostore', liar);
  const honest = NAMES.filter((n) => n !== liar);
  if (shots) {
    await L.shot(who.get(honest[0]), `${P}-telefono-carta-coperta`);
    await hold(who.get(honest[0]), () => L.shot(who.get(honest[0]), `${P}-telefono-carta-parola`));
    await hold(who.get(liar), () => L.shot(who.get(liar), `${P}-telefono-carta-impostore`));
  }
  for (const [i, n] of NAMES.entries()) {
    if (shots && i === 3) await L.shot(t, `${P}-tv-carte`);
    await hold(who.get(n)); await btn(who.get(n), 'L’ho vista').click(); await L.wait(250);
  }
  await L.wait(800);
  for (let i = 0; i < NAMES.length; i++) {
    const { speaker } = await L.spy(P);
    if (shots && i === 1) { await L.shot(t, `${P}-tv-indizi`); await L.shot(who.get(speaker), `${P}-telefono-tocca-a-te`); await L.shot(who.get(NAMES.find((n) => n !== speaker)), `${P}-telefono-indizi`); }
    await btn(who.get(speaker), 'L’ho detto').click(); await L.wait(300);
  }
  await L.wait(800);
  for (const [i, n] of NAMES.entries()) {
    if (shots && i === 2) { await L.shot(t, `${P}-tv-discussione`); await L.shot(who.get(NAMES[4]), `${P}-telefono-discussione`); }
    await btn(who.get(n), 'Pronto a votare').click(); await L.wait(250);
  }
  await L.wait(800);
  return { liar, honest, word };
}
try {
  await L.start();
  await L.launch("L'impostore");
  const t = await L.device('tv', '/tv').page();
  for (const [i, n] of NAMES.entries()) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: i === 0 }); who.set(n, p); }
  const boss = who.get(NAMES[0]);
  await L.shot(boss, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);

  // Primo turno: scoperto, ma indovina la parola.
  await btn(boss, 'Dai le carte').click(); await L.wait(1200);
  let r = await untilVote(t, true);
  const [a, b, c, d] = r.honest;
  await who.get(a).locator('.suspect', { hasText: r.liar }).click();
  await L.shot(who.get(a), `${P}-telefono-voto`);
  await btn(who.get(a), `Accusa ${r.liar}`).click();
  await accuse(b, r.liar); await accuse(c, a);
  await L.shot(t, `${P}-tv-voto`);
  await accuse(d, r.liar); await accuse(r.liar, a); await L.wait(1000);
  await who.get(r.liar).locator('input').fill(r.word);
  await L.shot(who.get(r.liar), `${P}-telefono-ultima-possibilita`); await L.shot(t, `${P}-tv-ultima-possibilita`);
  await btn(who.get(r.liar), 'È questa').click(); await L.wait(1500);
  await L.shot(t, `${P}-tv-svelato`, 1500); await L.shot(who.get(a), `${P}-telefono-svelato`); await L.shot(boss, `${P}-telefono-svelato-admin`);

  // Secondo turno: l'impostore la fa franca, poi fine partita.
  await btn(boss, 'Altre carte').click(); await L.wait(1200);
  r = await untilVote(t, false);
  const [e, f] = r.honest;
  for (const n of r.honest) await accuse(n, n === e ? f : e);
  await accuse(r.liar, e); await L.wait(1500);
  await L.shot(t, `${P}-tv-franca`, 1500);
  await btn(boss, 'Fine partita').click(); await L.wait(1500);
  await L.shot(t, `${P}-tv-fine`, 1500);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [n, p] of who) await L.shot(p, `err-${n}`, 0).catch(() => {}); } finally { await L.stop(); }
