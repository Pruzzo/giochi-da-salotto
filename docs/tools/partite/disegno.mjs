import * as L from './lib.mjs';
const P = 'disegno';
const NAMES = (process.env.NAMES ?? 'Giulia,Marco,Sara,Luca,Elena').split(',');
const who = new Map(); // nome -> pagina
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const arc = (cx, cy, r, a = 0, b = 360, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
/** Un disegno: [colore, spessore, punti da 0 a 1]. */
const DRAWINGS = {
  Casa: [
    ['Nero', 0, [[0.25, 0.45], [0.25, 0.82], [0.72, 0.82], [0.72, 0.45]]],
    ['Rosso', 1, [[0.18, 0.47], [0.48, 0.2], [0.8, 0.47], [0.18, 0.47]]],
    ['Marrone', 1, [[0.43, 0.8], [0.43, 0.62], [0.54, 0.62], [0.54, 0.8]]],
    ['Blu', 0, [[0.3, 0.52], [0.39, 0.52], [0.39, 0.6], [0.3, 0.6], [0.3, 0.52]]],
    ['Blu', 0, [[0.59, 0.52], [0.67, 0.52], [0.67, 0.6], [0.59, 0.6], [0.59, 0.52]]],
    ['Giallo', 1, arc(0.86, 0.14, 0.06)],
    ['Verde', 1, [[0.03, 0.85], [0.2, 0.86], [0.5, 0.85], [0.97, 0.86]]],
  ],
  'Pupazzo di neve': [
    ['Blu', 0, arc(0.5, 0.7, 0.2)], ['Blu', 0, arc(0.5, 0.37, 0.13)],
    ['Nero', 1, [[0.36, 0.25], [0.64, 0.25]]], ['Nero', 1, [[0.42, 0.22], [0.42, 0.1], [0.58, 0.1], [0.58, 0.22]]],
    ['Nero', 1, [[0.45, 0.34]]], ['Nero', 1, [[0.55, 0.34]]], ['Rosso', 1, [[0.5, 0.38], [0.6, 0.41]]],
    ['Marrone', 0, [[0.31, 0.62], [0.14, 0.48]]], ['Marrone', 0, [[0.69, 0.62], [0.86, 0.48]]],
  ],
};
/** Disegna col dito: eventi touch veri, come da un telefono. */
async function sketch(p, strokes) {
  const from = Date.now();
  const cdp = await p.context().newCDPSession(p);
  const box = await p.locator('canvas.paper').boundingBox();
  const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: box.x + at[0] * box.width, y: box.y + at[1] * box.height }] : [] });
  for (const [color, size, pts] of strokes) {
    await p.getByRole('button', { name: color, exact: true }).click();
    await p.getByRole('button', { name: size ? 'Tratto grosso' : 'Tratto sottile' }).click();
    await touch('touchStart', pts[0]);
    for (let i = 1; i < pts.length; i += 1) {
      const steps = Math.max(1, Math.round(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / 0.05));
      // Tutti insieme, senza aspettare la conferma di ognuno: un dito vero non aspetta.
      await Promise.all(Array.from({ length: steps }, (_, k) => touch('touchMove', [0, 1].map((j) => pts[i - 1][j] + ((pts[i][j] - pts[i - 1][j]) * (k + 1)) / steps))));
    }
    await touch('touchEnd');
  }
  console.log('disegnato in', Date.now() - from, 'ms');
}
const answer = async (name, text) => { const p = who.get(name); await p.locator('.dis-form input').fill(text); await btn(p, 'Rispondi').click(); await L.wait(300); };
try {
  await L.start();
  await L.launch('Disegna e indovina');
  const t = await L.device('tv', '/tv').page();
  for (const [i, n] of NAMES.entries()) { const p = await L.device('phone', '/').page(); await L.join(p, n, { admin: i === 0 }); who.set(n, p); }
  const boss = who.get(NAMES[0]);
  await L.shot(boss, `${P}-telefono-sala-admin`); await L.shot(t, `${P}-tv-sala`);
  await btn(boss, 'Si comincia').click(); await L.wait(1000);

  for (let turn = 1; turn <= NAMES.length; turn++) {
    const [word, choices] = turn === 2 ? ['Pupazzo di neve', 'Lampadina,Pupazzo di neve,Arcobaleno'] : turn === 1 ? ['Casa', 'Casa,Faro,Pesce fuor d\'acqua'] : [null, null];
    const { drawer } = await L.spy(P, choices ? `?scelte=${encodeURIComponent(choices)}` : ''); await L.wait(300);
    const d = who.get(drawer);
    if (choices) { await d.reload(); await d.locator('.dis-word').first().waitFor(); } // le parole decise dalla spia
    const others = NAMES.filter((n) => n !== drawer);
    if (turn === 1) { await L.shot(d, `${P}-telefono-scegli`); await L.shot(t, `${P}-tv-scegli`); }
    await (word ? d.locator('.dis-word', { has: d.getByText(word, { exact: true }) }) : d.locator('.dis-word').first()).click(); await L.wait(900);
    await sketch(d, DRAWINGS[word] ?? DRAWINGS.Casa.slice(0, turn));
    const now = await L.spy(P);
    console.log('turno', turn, drawer, now.word, 'mosse', now.seq, 'punti', now.points);
    if (turn === 1) {
      await L.shot(who.get(others[0]), `${P}-telefono-indovina`);
      await answer(others[1], 'capanna');
      await L.shot(who.get(others[1]), `${P}-telefono-riprova`);
      await answer(others[0], 'la caza'); await answer(others[0], 'casa'); await answer(others[2], 'CASETTA');
      await L.shot(who.get(others[0]), `${P}-telefono-indovinato`);
      await L.shot(d, `${P}-telefono-disegna`); await L.shot(t, `${P}-tv-disegno`);
      await answer(others[1], 'casa'); await answer(others[3], 'casa');
    } else if (turn === 2) {
      await L.spy(P, '?aiuto=1'); await L.wait(300);
      await answer(others[0], 'pupazo di neve');
      await L.shot(t, `${P}-tv-aiuto`); await L.shot(who.get(others[1]), `${P}-telefono-aiuto`);
      await L.spy(P, '?fine=1');
    } else for (const n of others) await answer(n, now.word.toLowerCase());
    await L.wait(1200);
    const s = await L.spy(P); if (s.phase !== 'reveal') throw new Error(`turno ${turn}: fase ${s.phase}`);
    if (turn === 1) { await L.shot(t, `${P}-tv-svelata`); await L.shot(who.get(others[0]) === boss ? who.get(others[1]) : who.get(others[0]), `${P}-telefono-svelata`); await L.shot(boss, `${P}-telefono-svelata-admin`); }
    await btn(boss, turn < NAMES.length ? 'Prossimo disegno' : 'Chi ha vinto?').click(); await L.wait(1000);
  }
  await L.shot(t, `${P}-tv-fine`, 2500); await L.shot(who.get(NAMES[1]), `${P}-telefono-fine`);
} catch (e) { process.exitCode = 1; console.error('ERR', e.message.split('\n').slice(0, 3).join(' | ')); for (const [n, p] of who) await L.shot(p, `err-${n}`, 0).catch(() => {}); } finally { await L.stop(); }
