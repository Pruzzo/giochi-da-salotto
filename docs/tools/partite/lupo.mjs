import * as L from './lib.mjs';
import { TITLE } from '../../../games/lupo/public/js/title.js';
const P = 'lupo';
const NAMES = (process.env.NAMES ?? 'Giulia,Marco,Sara,Luca,Elena,Paolo,Anna,Bruno,Carla').split(',');
const TELLER = NAMES[1]; // il narratore; il master è il primo
const who = new Map(); // nome -> pagina
const btn = (p, name) => p.getByRole('button', { name, exact: true });
/** Tiene premuta la carta, fa qualcosa, poi alza il dito. */
async function hold(p, during) {
  const card = p.locator('.lupo-card');
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down(); await L.wait(200);
  await during?.();
  await p.mouse.up();
}
const pick = async (name, target) => { await who.get(name).locator('.lupo-name', { hasText: target }).click(); await L.wait(120); };
async function say(name, target, verb) { await pick(name, target); await btn(who.get(name), `${verb} ${target}`).click(); await L.wait(150); }
/** Il narratore va avanti: il suo comando rosso è uno solo. */
async function next(label) { await btn(who.get(TELLER), label).click(); await L.wait(1300); return L.spy(P); }
try {
  await L.start();
  await L.launch(TITLE);
  const t = await L.device('tv', '/tv').page();
  for (const [i, n] of NAMES.entries()) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: i === 0 }); who.set(n, p); }
  const boss = who.get(NAMES[0]);
  const teller = who.get(TELLER);
  await L.shot(boss, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);

  await btn(boss, 'Scegliete il narratore').click(); await L.wait(1200);
  await L.shot(who.get(NAMES[2]), `${P}-telefono-narratore`); await L.shot(t, `${P}-tv-narratore`);
  await btn(teller, 'Voglio fare il narratore').click(); await L.wait(500);
  await L.shot(boss, `${P}-telefono-narratore-admin`);
  await btn(boss, 'Dai le carte').click(); await L.wait(1300);

  let s = await L.spy(P); console.log(s.roles);
  const roleOf = s.roles;
  const all = (role) => NAMES.filter((n) => roleOf[n] === role); // in ordine di gioco: il secondo lupo sceglie dopo il primo
  const players = NAMES.filter((n) => n !== TELLER);
  const [wolf, wolf2] = all('lupo'); const [seer] = all('veggente'); const [v1, v2, v3] = all('villico');
  await L.shot(who.get(v1), `${P}-telefono-carta-coperta`);
  for (const [n, name] of [[wolf, 'lupo'], [seer, 'veggente'], [v1, 'villico']]) await hold(who.get(n), () => L.shot(who.get(n), `${P}-telefono-carta-${name}`));
  for (const [i, n] of players.entries()) {
    if (i === 5) { await L.shot(t, `${P}-tv-carte`); await L.shot(teller, `${P}-telefono-racconta-carte`); }
    await hold(who.get(n)); await btn(who.get(n), 'L’ho letta').click(); await L.wait(150);
  }

  /** La notte: i lupi prendono `prey`, la guardia protegge `safe`, la veggente guarda `look`; gli altri scelgono a caso. */
  async function night(prey, safe, look, shots) {
    const { alive } = await L.spy(P);
    const target = (n) => (alive.includes(n) ? { lupo: prey, guardia: safe, veggente: look }[roleOf[n]] : null) ?? alive.find((x) => x !== n);
    for (const [i, n] of players.entries()) {
      if (shots && n === wolf) {
        await pick(wolf2, prey);
        await L.shot(who.get(wolf), `${P}-telefono-notte`);
        await hold(who.get(wolf), () => L.shot(who.get(wolf), `${P}-telefono-notte-lupo`));
      }
      if (shots && i === 5) { await L.shot(t, `${P}-tv-notte`); await L.shot(teller, `${P}-telefono-racconta-notte`); }
      await say(n, target(n), 'Scegli');
      if (shots && n === seer) await hold(who.get(seer), () => L.shot(who.get(seer), `${P}-telefono-notte-veggente`));
    }
  }
  /** Il giorno: tutti contro `a`, qualcuno contro `b`, poi esce `a`. */
  async function dayVote(a, b, shots) {
    s = await L.spy(P);
    for (const [i, n] of players.entries()) {
      if (shots && i === 4) { await L.shot(t, `${P}-tv-indiziati`); await L.shot(who.get(n), `${P}-telefono-indiziati`); }
      await say(n, n === a || (n !== b && i % 3 === 0) ? b : a, 'Vota');
    }
    s = await next('Svela gli indiziati');
    if (shots) { await L.shot(t, `${P}-tv-difesa`); await L.shot(who.get(a), `${P}-telefono-difesa`); await L.shot(teller, `${P}-telefono-racconta-difesa`); }
    await next('Passa al voto');
    const voters = s.alive.filter((n) => !s.nominees.includes(n));
    for (const [i, n] of voters.entries()) {
      if (shots && i === 1) { await L.shot(t, `${P}-tv-ballottaggio`); await L.shot(who.get(n), `${P}-telefono-ballottaggio`); }
      await say(n, a, 'Vota');
    }
    return next('Chiudi il voto');
  }

  await next('Fai calare la notte');
  await night(v1, v2, wolf2, true);
  await next('Fai sorgere il sole');
  await L.shot(t, `${P}-tv-alba`); await L.shot(who.get(v1), `${P}-telefono-fantasma`); await L.shot(teller, `${P}-telefono-racconta-alba`);
  await next('Fateli parlare');
  await L.shot(t, `${P}-tv-discussione`); await L.shot(who.get(v2), `${P}-telefono-discussione`);
  await next('Passa al voto');
  await dayVote(wolf2, v3, true);
  await L.shot(t, `${P}-tv-tramonto`); await L.shot(who.get(v2), `${P}-telefono-tramonto`);

  // Seconda notte: la guardia ci prende, e il giorno dopo esce l'ultimo lupo.
  await next('Fai calare la notte');
  await night(seer, seer, wolf, false);
  await next('Fai sorgere il sole');
  await L.shot(t, `${P}-tv-alba-salvi`); await L.shot(teller, `${P}-telefono-racconta-salvi`);
  await next('Fateli parlare'); await next('Passa al voto');
  await dayVote(wolf, v2, false);
  await next('Svela tutte le carte');
  await L.shot(t, `${P}-tv-fine`, 2500); await L.shot(who.get(v1), `${P}-telefono-fine`); await L.shot(boss, `${P}-telefono-fine-admin`);
  s = await L.spy(P);
  if (s.phase !== 'final') throw new Error(`non è finita: ${s.phase}`);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [n, p] of who) await L.shot(p, `err-${n}`, 0).catch(() => {}); } finally { await L.stop(); }
