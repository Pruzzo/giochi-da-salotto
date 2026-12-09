import * as L from './lib.mjs';
const ONLY = process.env.PAROLE; // codice, impiccato o anagrammi: solo quel gioco
let pages = [];
async function three(title) {
  await L.launch(title);
  const tv = L.device('tv', '/tv'); const t = await tv.page();
  pages = [];
  for (const [n, adm] of [['Giulia', true], ['Marco'], ['Sara']]) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: adm }); pages.push(p); }
  return { t, pages };
}
try {
  await L.start();
  if (!ONLY || ONLY === 'codice') {
    const P = 'codice'; const { t, pages: [a, b, c] } = await three('Codice segreto');
    await L.shot(a, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);
    await a.getByRole('button', { name: 'Fai scegliere il codice' }).click();
    await L.shot(t, `${P}-tv-inizio`, 1500);
    await L.wait(4000);
    const { code } = await L.spy('codice');
    const guess = async (p, row) => { for (const k of row) { await p.locator('.palette__btn').nth(k - 1).click(); await L.wait(80); } await p.getByRole('button', { name: 'Prova', exact: true }).click(); await L.wait(500); };
    const n = await a.locator('.palette__btn').count();
    const rnd = () => Array.from({ length: 4 }, (_, i) => ((code[i] + 1 + i) % n) + 1);
    await guess(a, [code[1], code[0], code[2], rnd()[3]]); await guess(b, rnd()); await guess(c, [code[0], code[1], rnd()[2], rnd()[3]]);
    await guess(a, [code[0], code[1], code[3], code[2]]); await guess(b, [code[0], rnd()[1], code[2], rnd()[3]]);
    for (let i = 0; i < 4; i++) { await a.getByRole('button', { name: 'Cancella', exact: true }).click({ timeout: 1500 }).catch(() => {}); await L.wait(80); }
    for (const k of [code[0], code[1]]) { await a.locator('.palette__btn').nth(k - 1).click(); await L.wait(80); }
    await L.shot(a, `${P}-telefono-gioco`); await L.shot(t, `${P}-tv-gioco`);
    for (let i = 0; i < 4; i++) { await a.getByRole('button', { name: 'Cancella', exact: true }).click({ timeout: 1500 }).catch(() => {}); await L.wait(80); }
    await guess(a, code); await L.wait(800); await L.shot(a, `${P}-telefono-trovato`);
    await guess(b, code); await guess(c, [code[1], code[0], code[3], code[2]]);
    await a.getByRole('button', { name: 'Ferma il tempo per tutti' }).click().catch(() => console.log('no stop')); await L.wait(2500);
    await L.shot(t, `${P}-tv-fine-turno`, 1500); await L.shot(c, `${P}-telefono-fine-turno`); await L.shot(a, `${P}-telefono-fine-turno-admin`);
  }
  if (!ONLY || ONLY === 'impiccato') {
    const P = 'impiccato'; const { t, pages: [a, b, c] } = await three("L'impiccato");
    await L.shot(a, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);
    await a.getByRole('button', { name: 'Fai scegliere la parola' }).click(); await L.wait(4500);
    const { word } = await L.spy('impiccato'); console.log('parola', word);
    const W = [...word.toUpperCase()];
    const wrong = [...'ZBFGHVPDTMRCS'].filter((x) => !W.includes(x));
    const press = async (p, ch) => { await p.getByRole('button', { name: ch, exact: true }).click({ timeout: 1500 }).catch(() => {}); await L.wait(150); };
    const inner = [...new Set(W.slice(1, -1))];
    for (const ch of [inner[0], wrong[0], inner[1]]) await press(a, ch);
    for (const ch of [wrong[1], inner[0], wrong[2], wrong[3]]) await press(b, ch);
    for (const ch of [inner[1], wrong[4], wrong[5], wrong[6], wrong[7]]) await press(c, ch);
    await L.shot(a, `${P}-telefono-gioco`); await L.shot(t, `${P}-tv-gioco`);
    await a.getByRole('button', { name: 'So la parola!' }).click(); await L.wait(300);
    await a.locator('input').fill(word); await L.shot(a, `${P}-telefono-so-la-parola`);
    await a.getByRole('button', { name: 'Prova', exact: true }).click(); await L.wait(800);
    await L.shot(a, `${P}-telefono-indovinata`);
    await press(c, wrong[8]);
    for (const ch of inner) await press(b, ch);
    await L.wait(800);
    await a.getByRole('button', { name: 'Ferma il tempo per tutti' }).click().catch(() => console.log('no stop')); await L.wait(2500);
    await L.shot(t, `${P}-tv-fine-turno`, 1500); await L.shot(c, `${P}-telefono-fine-turno`); await L.shot(a, `${P}-telefono-fine-turno-admin`);
  }
  if (!ONLY || ONLY === 'anagrammi') {
    const P = 'anagrammi'; const { t, pages: [a, b, c] } = await three('Anagrammi');
    await L.shot(a, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);
    await a.getByRole('button', { name: 'Fai estrarre le lettere' }).click(); await L.wait(4500);
    const { possible } = await L.spy('anagrammi'); console.log(possible.length, possible.slice(0, 5));
    const type = async (p, w) => { await p.bringToFront(); await p.keyboard.type(w.toUpperCase(), { delay: 40 }); await p.keyboard.press('Enter'); await L.wait(400); };
    const short = possible.filter((w) => w.length <= 5);
    for (const w of [possible[3], short[0], short[2], short[5], 'xyz']) if (w) await type(a, w);
    for (const w of [short[0], short[1], possible[6]]) if (w) await type(b, w);
    for (const w of [short[2], short[4]]) if (w) await type(c, w);
    await L.shot(a, `${P}-telefono-gioco`); await L.shot(t, `${P}-tv-gioco`);
    await a.getByRole('button', { name: 'Ferma il tempo per tutti' }).click().catch(() => console.log('no stop')); await L.wait(2500);
    await L.shot(t, `${P}-tv-fine-turno`, 1500); await L.shot(b, `${P}-telefono-fine-turno`);
  }
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [i, p] of pages.entries()) await L.shot(p, 'err-' + i, 0).catch(() => {}); } finally { await L.stop(); }
