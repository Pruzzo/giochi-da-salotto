import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { audit } from '../audit.mjs';
export const OUT = process.env.OUT ?? 'docs/img';
mkdirSync(OUT, { recursive: true });
export const BASE = process.env.REMOTE ?? 'http://127.0.0.1:3200';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export let browser;
const DPR = Number(process.env.DPR ?? 1);
export async function start() { browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--disable-gpu', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--no-first-run'] }); }
export async function stop() { await browser?.close(); }
const phoneOpts = { viewport: { width: Number(process.env.PHONE_W ?? 390), height: Number(process.env.PHONE_H ?? 844) }, deviceScaleFactor: DPR * 2, isMobile: true, hasTouch: true, locale: 'it-IT', reducedMotion: 'reduce' };
const tvOpts = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: DPR * 1.5, locale: 'it-IT', reducedMotion: 'reduce' };
/** Un dispositivo: contesto persistente, pagina aperta solo quando serve. */
export function device(kind, path) {
  let ctx, page;
  const d = {
    async page() {
      ctx ??= await browser.newContext(kind === 'tv' ? tvOpts : phoneOpts);
      if (page && !page.isClosed()) return page;
      page = await ctx.newPage();
      page.on('pageerror', (e) => console.log('PAGEERR', kind, e.message));
      page.on('requestfailed', (r) => console.log('FAIL', r.url().slice(0, 80), r.failure()?.errorText));
      for (let i = 0; i < 5; i++) {
        if (i) { console.log('ricarico', kind, i); await wait(1500 * i); }
        await page.goto(BASE + path, { waitUntil: 'domcontentloaded' }).catch(() => {});
        if (await page.waitForFunction(() => window.io && document.querySelector('main, #app, .page, body > *:not(script)'), null, { timeout: 8000 }).then(() => true, () => false)) break;
      }
      await wait(1500);
      return page;
    },
    async close() { if (page && !page.isClosed()) await page.close(); page = null; },
  };
  return d;
}
// Gli screenshot di errore (err-*) vanno nella cartella temporanea, non nella guida.
export async function shot(page, name, settle = 600) {
  await wait(settle);
  const dir = name.startsWith('err-') ? tmpdir() : OUT;
  await page.screenshot({ path: `${dir}/${name}.png` });
  await audit(page, name);
  console.log('📸', name, dir === OUT ? '' : `(${dir})`);
}
export async function join(page, name, { admin = false, shotName } = {}) {
  await page.getByRole('button', { name: admin ? 'Master' : 'Giocatore', exact: true }).click({ force: true });
  await page.locator('#name').fill(name);
  if (shotName) await shot(page, shotName);
  await page.getByRole('button', { name: 'Entra', exact: true }).click({ force: true });
  await wait(1000);
}
export async function buttons(page, label = '') { const b = await page.locator('button:visible').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent).trim().replace(/\s+/g, ' ') + (e.disabled ? ' [off]' : ''))); console.log('BTN', label, JSON.stringify(b)); return b; }
/** Accende un gioco dalla console (chiude prima quello acceso). */
export async function launch(title) {
  const c = device('phone', '/console'); const p = await c.page();
  const close = p.getByRole('button', { name: 'Chiudi la partita' });
  if (await close.count()) { await close.first().click(); await wait(400); await p.getByRole('button', { name: 'Chiudi la partita' }).last().click(); await wait(800); }
  await p.locator('.game', { hasText: title }).click();
  await p.getByRole('button', { name: `Gioca a ${title}` }).click();
  await wait(1000);
  await c.close();
}

/** Giochi a squadre: entra in 4, squadre Rosso (a,b) e Blu (c,d), nomi e ruoli. shots: prefisso per gli screenshot. */
export async function teams({ title, prefix, tv, phones, names = ['Giulia', 'Marco', 'Sara', 'Luca'], teamNames = ['Le Volpi', 'I Gufi'], roles = [0, 1, 0, 1], before }) {
  const pages = [];
  const t = await tv.page();
  for (let i = 0; i < phones.length; i++) { const p = await phones[i].page(); await join(p, names[i], { admin: i === 0 }); pages.push(p); }
  const [pa] = pages;
  await shot(pa, `${prefix}-telefono-sala-admin`); await shot(t, `${prefix}-tv-sala`);
  await pa.getByRole('button', { name: 'Via: scegliete le squadre' }).click(); await wait(1200);
  await pages[0].locator('.team-pick__btn').nth(0).click(); await wait(500);
  await pages[2].locator('.team-pick__btn').nth(1).click(); await wait(500);
  await pages[1].locator('.team-pick__btn').nth(0).click(); await wait(500);
  await shot(pages[3], `${prefix}-telefono-squadre`); await shot(t, `${prefix}-tv-squadre`);
  await pages[3].locator('.team-pick__btn').nth(1).click(); await wait(1500);
  for (const [i, n] of [[0, teamNames[0]], [2, teamNames[1]]]) {
    const f = pages[i].getByRole('textbox', { name: 'Nome della squadra' });
    if (await f.count()) { await f.fill(n); await f.press('Enter'); await f.blur(); await wait(400); }
  }
  for (let i = 0; i < pages.length; i++) { await pages[i].locator('.role-pick__btn').nth(roles[i]).click(); await wait(400); }
  if (before) await before(pages, t);
  await shot(pages[1], `${prefix}-telefono-ruoli`); await shot(pa, `${prefix}-telefono-ruoli-admin`); await shot(t, `${prefix}-tv-ruoli`);
  await pa.getByRole('button', { name: 'Via!' }).click(); await wait(2000);
  return { t, pages };
}
export const SPY = process.env.SPY ?? 'http://127.0.0.1:3201';
export const spy = async (id, q = '') => (await fetch(`${SPY}/${id}${q}`)).json();
