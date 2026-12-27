// Una partita intera de «Le Sette Sfide»: sette manche, una per sfida, con cinque giocatori.
import * as L from './lib.mjs';
const P = 'sfide';
const NAMES = (process.env.NAMES ?? 'Nonna Rosa,Marco,Sara,Luca,Elena').split(',');
const PIANO = (process.env.PIANO ?? 'bandiera,canticchia,stima,immagine,memoria,anno,altobasso').split(',');
const who = new Map(); // nome -> pagina
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const spia = (q = '') => L.spy(P, q);
const fotografati = new Set();
/** Una foto per tipo: nelle partite lunghe non si rifanno. */
const shot = async (p, nome, settle) => { if (!fotografati.has(nome)) { fotografati.add(nome); await L.shot(p, `${P}-${nome}`, settle); } };
/** Il giocatore i risponde: giusto se tocca a lui, se no la prima risposta sbagliata. */
async function risponde(p, s, bene) {
  const i = bene ? s.opzioni.indexOf(s.giusta) : s.opzioni.findIndex((o) => o !== s.giusta);
  await p.locator('.sf-opzione').nth(i).click(); await L.wait(250);
}
try {
  await L.start();
  await L.launch('Le Sette Sfide');
  const t = await L.device('tv', '/tv').page();
  for (const [i, n] of NAMES.entries()) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: i === 0 }); who.set(n, p); }
  const boss = who.get(NAMES[0]);
  await shot(boss, 'telefono-sala-admin'); await shot(t, 'tv-sala');
  await btn(boss, 'Comincia').click(); await L.wait(600);
  await spia(`?piano=${PIANO}`); await L.wait(700);

  for (let m = 1; m <= PIANO.length; m += 1) {
    let s = await spia();
    console.log(m, s.id);
    // Alla prima il piano della spia ha appena cambiato sfida sotto gli occhi: le istruzioni si fotografano dalla seconda.
    if (m > 1) { await shot(t, `tv-istruzione${s.id === 'canticchia' ? '-canticchia' : ''}`); if (s.id !== 'canticchia') await shot(who.get(NAMES[1]), 'telefono-istruzione'); }
    await spia('?via'); await L.wait(900); s = await spia();
    let gioca = NAMES;

    if (s.id === 'canticchia') {
      const canta = who.get(s.canta);
      await shot(canta, 'telefono-canta-titolo'); await shot(t, 'tv-canta-titolo');
      await btn(canta, 'Dammene un’altra').click(); await L.wait(400);
      await btn(canta, 'La canto').click(); await L.wait(900); s = await spia();
      gioca = NAMES.filter((n) => n !== s.canta);
      await shot(canta, 'telefono-canta'); await shot(who.get(gioca[0]), 'telefono-canticchia'); await shot(t, 'tv-canticchia');
    }
    if (s.id === 'stima') {
      await shot(who.get(NAMES[1]), 'telefono-stima'); await shot(t, 'tv-stima');
      for (const [i, n] of NAMES.entries()) {
        const p = who.get(n);
        await p.locator('.sf-numero').fill(String(Math.max(1, Math.round((await numero(p)) + i * 37))));
        if (i === 1) await shot(p, 'telefono-stima-scritta');
        await btn(p, 'Rispondi').click(); await L.wait(250);
      }
    } else if (s.id === 'altobasso') {
      for (let giro = 0; giro < 5; giro += 1) {
        while ((s = await spia()).phase === 'play' && !(s.passo === 'giro' && s.giro === giro)) await L.wait(150);
        await L.wait(350);
        if (giro === 1) { await shot(who.get(NAMES[1]), 'telefono-alto-basso', 200); await shot(t, 'tv-alto-basso', 200); }
        for (const [i, n] of NAMES.entries()) await who.get(n).locator('.sf-opzione').nth((giro + i) % 2).click();
        if (giro === 1) { await shot(t, 'tv-alto-basso-esito', 350); await shot(who.get(NAMES[1]), 'telefono-alto-basso-esito', 0); }
      }
    } else {
      if (s.id === 'memoria') {
        await shot(t, 'tv-memoria-scena', 200); await shot(who.get(NAMES[1]), 'telefono-memoria-guarda', 0);
        while ((s = await spia()).passo === 'guarda') await L.wait(150);
        await L.wait(500);
      }
      if (s.id === 'immagine') await shot(t, 'tv-immagine-coperta', 3500);
      if (s.id !== 'canticchia') { await shot(who.get(NAMES[1]), `telefono-${s.id}`, 200); if (s.id !== 'immagine') await shot(t, `tv-${s.id}`, 200); }
      for (const [i, n] of gioca.entries()) {
        await risponde(who.get(n), s, i % 3 !== 2);
        if (i === 1) { await shot(who.get(n), 'telefono-risposta-data', 200); await shot(t, 'tv-chi-ha-risposto', 200); }
        if (i === 2 && s.id === 'immagine') await shot(t, 'tv-immagine', 6000);
      }
    }
    for (let k = 0; k < 40 && (s = await spia()).phase !== 'reveal'; k += 1) await L.wait(150);
    if (s.phase !== 'reveal') throw new Error(`${s.id}: la manche non si chiude`);
    await shot(t, `tv-${s.id}-svelata`, 1200);
    if (m === 1) { await shot(boss, 'telefono-punti-admin', 200); await shot(who.get(NAMES[1]), 'telefono-punti', 0); }
    if (m === PIANO.length) await btn(boss, 'Chi ha vinto?').click(); else if (m === 1) await btn(boss, 'Prossima sfida').click(); else await spia('?via');
    await L.wait(700);
  }
  await shot(t, 'tv-fine', 2500); await shot(who.get(NAMES[1]), 'telefono-fine');
  // I crediti sono una pagina ferma, senza la connessione che L.device aspetta.
  const crediti = await L.browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await crediti.goto(`${L.BASE}/games/sfide/crediti`); await shot(crediti, 'telefono-crediti');
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [n, p] of who) await L.shot(p, `err-${n}`, 0).catch(() => {}); } finally { await L.stop(); }

/** Un numero plausibile per la domanda in corso: la spia sa la risposta. */
async function numero() { return (await spia()).risposta ?? 100; }
