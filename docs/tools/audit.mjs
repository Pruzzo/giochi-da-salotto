// Controllo dell'impaginazione: con AUDIT=file.jsonl, a ogni screenshot cerca
// testi tagliati, che escono dal loro riquadro o dallo schermo, e lo scorrimento orizzontale.
import { appendFileSync } from 'node:fs';
export async function audit(page, name) {
  const file = process.env.AUDIT;
  if (!file) return;
  const found = await page.evaluate(() => {
    const out = [];
    const W = innerWidth, H = innerHeight;
    const desc = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '');
    const vis = (el) => { const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0; };
    if (document.documentElement.scrollWidth > W + 1) out.push({ kind: 'scroll-x', w: document.documentElement.scrollWidth, W });
    for (const el of document.querySelectorAll('body *')) {
      if (!vis(el) || el.closest('svg, canvas, script, style')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const s = getComputedStyle(el);
      const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
      if (text) {
        // testo tagliato dal suo stesso riquadro
        if (s.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && s.textOverflow !== 'ellipsis' && !/auto|scroll/.test(s.overflowX)) out.push({ kind: 'clip-x', el: desc(el), text: text.slice(0, 60), sw: el.scrollWidth, cw: el.clientWidth });
        if (s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) out.push({ kind: 'ellipsis', el: desc(el), text: text.slice(0, 60) });
        // testo che esce dallo schermo
        const range = document.createRange(); range.selectNodeContents(el); const tr = range.getBoundingClientRect();
        if (tr.width && (tr.left < -1 || tr.right > W + 1) && r.bottom > 0 && r.top < H) out.push({ kind: 'off-screen', el: desc(el), text: text.slice(0, 60), left: Math.round(tr.left), right: Math.round(tr.right) });
        // testo più largo del suo riquadro (sborda)
        if (tr.width && (tr.right > r.right + 2 || tr.left < r.left - 2) && s.overflowX === 'visible') out.push({ kind: 'spill', el: desc(el), text: text.slice(0, 60), tw: Math.round(tr.width), bw: Math.round(r.width) });
      }
      // figlio che esce dal genitore che taglia
      if (s.overflow === 'hidden' && el.scrollHeight > el.clientHeight + 2 && el.innerText.trim() && !/auto|scroll/.test(s.overflowY)) out.push({ kind: 'clip-y', el: desc(el), text: el.innerText.trim().slice(0, 60), sh: el.scrollHeight, ch: el.clientHeight });
    }
    return out;
  }).catch((e) => [{ kind: 'error', msg: e.message }]);
  const sel = process.env.AUDIT_SEL;
  const rects = sel ? await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => { const r = e.getBoundingClientRect(); return [e.tagName + '.' + (e.getAttribute('class') ?? ''), Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }), sel).catch(() => []) : undefined;
  appendFileSync(file, JSON.stringify({ name, found, rects }) + '\n');
}
