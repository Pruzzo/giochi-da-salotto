// Le texture disegnate al volo su canvas (DynamicTexture): asfalto, lastricato, pietra, tetti
// e le facciate genovesi. Stessi disegni del client Three.js, niente immagini da scaricare.
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

let seed = 1;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

type Ctx = CanvasRenderingContext2D;

function speckle(g: Ctx, w: number, h: number, n: number, colors: string[], size = 2, alpha = 0.08) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.5 + rnd());
    g.fillStyle = colors[Math.floor(rnd() * colors.length)];
    g.fillRect(rnd() * w, rnd() * h, size * (0.5 + rnd()), size * (0.5 + rnd()));
  }
  g.globalAlpha = 1;
}

// ---------- colori ----------

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn; const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToRgb([h, s, l]: [number, number, number]): [number, number, number] {
  if (s === 0) return [l, l, l];
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s; const p = 2 * l - q;
  return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)];
}
/** Lo stesso colore, più chiaro (k > 0) o più scuro. */
export function shade(hex: string, k: number): string {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const c = hslToRgb([h, s, Math.max(0, Math.min(1, l + k))]);
  return `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
}

// ---------- texture ----------

export function textures(scene: Scene, aniso = 4) {
  seed = 1; // stesse texture a ogni partita
  const canvasTex = (w: number, h: number, draw: (g: Ctx, w: number, h: number) => void) => {
    const t = new DynamicTexture('disegno', { width: w, height: h }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
    draw(t.getContext() as unknown as Ctx, w, h);
    t.update(true);
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = aniso;
    return t;
  };

  const asphalt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4b4c4f'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 9000, ['#2f3033', '#6a6b6e', '#58595c', '#3c3d40'], 2, 0.35);
    for (let i = 0; i < 5; i++) { g.globalAlpha = 0.12; g.fillStyle = rnd() < 0.5 ? '#3a3b3e' : '#5a5b5e'; g.fillRect(rnd() * w, rnd() * h, 30 + rnd() * 80, 20 + rnd() * 60); }
    g.globalAlpha = 1;
  });
  const paving = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b7b3ab'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 1500, ['#9a968e', '#cfcac2'], 2, 0.3);
    g.strokeStyle = '#8f8b84'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke();
      g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke();
    }
  });
  const ground = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 12000, ['#ffffff', '#9a9a9a', '#b5b5b5', '#e8e8e8'], 3, 0.25);
  });
  const stone = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8f8a80'; g.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const rh = 18 + rnd() * 16;
      let x = -rnd() * 30;
      while (x < w) {
        const rw = 26 + rnd() * 40;
        const l = 110 + rnd() * 50;
        g.fillStyle = `rgb(${l + 8},${l + 3},${l - 6})`; g.fillRect(x + 2, y + 2, rw - 3, rh - 3);
        x += rw;
      }
      y += rh;
    }
    speckle(g, w, h, 3000, ['#5f5a52', '#c9c3b8'], 2, 0.2);
  });
  const roof = (kind: 'flat' | 'terra' | 'slate') => canvasTex(128, 128, (g, w, h) => {
    if (kind === 'flat') { g.fillStyle = '#9d9a94'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2500, ['#7f7c77', '#bab6ae'], 2, 0.3); return; }
    const terra = kind === 'terra';
    g.fillStyle = terra ? '#9c4a30' : '#55585d'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const l = rnd() * 18 - 9;
        g.fillStyle = terra ? `rgb(${170 + l},${88 + l / 2},${58 + l / 2})` : `rgb(${92 + l},${96 + l},${102 + l})`;
        g.fillRect(c * 16 + (r % 2) * 8 + 1, r * 16 + 1, 14, 13);
      }
    }
  });
  // cordolo da gara, bianco e rosso a strisce da 1 m
  const kerb = canvasTex(64, 16, (g) => {
    for (let i = 0; i < 2; i++) { g.fillStyle = i ? '#c6202c' : '#f4f1ea'; g.fillRect(i * 32, 0, 32, 16); }
  });
  const checker = canvasTex(64, 16, (g) => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f1ea'; g.fillRect(i * 4, j * 4, 4, 4); }
  });

  // facciata: una campata 3 m x 3 m (un piano), ripetuta
  const facades = new Map<string, DynamicTexture>();
  const facade = (color: string, style: number) => {
    const key = color + style;
    if (!facades.has(key)) {
      facades.set(key, canvasTex(256, 256, (g, w, h) => {
        const m = w / 3; // pixel per metro
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        speckle(g, w, h, 2500, [shade(color, -0.08), shade(color, 0.06)], 3, 0.25);
        g.fillStyle = shade(color, 0.1); g.fillRect(0, h - 0.18 * m, w, 0.18 * m);
        g.fillStyle = shade(color, -0.12); g.fillRect(0, h - 0.2 * m, w, 0.03 * m);
        const ww = 1.0 * m; const wh = 1.65 * m; const wx = (w - ww) / 2; const wy = h - (0.95 * m + wh);
        g.fillStyle = '#efe7d6'; g.fillRect(wx - 0.16 * m, wy - 0.2 * m, ww + 0.32 * m, wh + 0.3 * m);
        const grd = g.createLinearGradient(wx, wy, wx + ww, wy + wh); grd.addColorStop(0, '#5d7486'); grd.addColorStop(1, '#25313c');
        g.fillStyle = grd; g.fillRect(wx, wy, ww, wh);
        g.fillStyle = '#e9e4d9'; g.fillRect(wx + ww / 2 - 2, wy, 4, wh); g.fillRect(wx, wy + wh * 0.38, ww, 4);
        const shutter = (x: number, y: number, sw: number, sh: number) => { g.fillStyle = '#3f5f3c'; g.fillRect(x, y, sw, sh); g.fillStyle = '#2f4a2d'; for (let k = y + 4; k < y + sh; k += 7) g.fillRect(x + 2, k, sw - 4, 2); };
        if (style === 0) { shutter(wx - 0.52 * m, wy, 0.5 * m, wh); shutter(wx + ww + 0.02 * m, wy, 0.5 * m, wh); }
        if (style === 1) { shutter(wx, wy, ww / 2 - 1, wh); shutter(wx + ww / 2 + 1, wy, ww / 2 - 1, wh); }
        if (style === 2) { shutter(wx - 0.52 * m, wy, 0.5 * m, wh); shutter(wx + ww / 2 + 1, wy, ww / 2 - 1, wh); }
        if (style === 3) {
          g.fillStyle = '#d9d3c7'; g.fillRect(wx - 0.45 * m, h - 0.98 * m, ww + 0.9 * m, 0.12 * m);
          g.strokeStyle = '#2b2b2b'; g.lineWidth = 2;
          g.strokeRect(wx - 0.42 * m, h - 1.95 * m, ww + 0.84 * m, 0.97 * m);
          for (let x = wx - 0.42 * m; x < wx + ww + 0.42 * m; x += 9) { g.beginPath(); g.moveTo(x, h - 1.95 * m); g.lineTo(x, h - 0.98 * m); g.stroke(); }
          shutter(wx - 0.52 * m, wy, 0.5 * m, wh); shutter(wx + ww + 0.02 * m, wy, 0.5 * m, wh);
        }
      }));
    }
    return facades.get(key)!;
  };
  // piano terra: due campate da 3 m, alto 3.5 m (zoccolo in pietra, portone, vetrina)
  const grounds = new Map<string, DynamicTexture>();
  const groundFloor = (color: string, shop: boolean) => {
    const key = color + shop;
    if (!grounds.has(key)) {
      grounds.set(key, canvasTex(512, 300, (g, w, h) => {
        const m = w / 6;
        g.fillStyle = shade(color, -0.04); g.fillRect(0, 0, w, h);
        speckle(g, w, h, 3000, [shade(color, -0.1), shade(color, 0.05)], 3, 0.25);
        g.fillStyle = shade(color, -0.1); for (let y = 0.9 * m; y < h; y += 0.35 * m) g.fillRect(0, h - y, w, 2);
        g.fillStyle = '#7d7a74'; g.fillRect(0, h - 0.8 * m, w, 0.8 * m);
        speckle(g, w, 0.8 * m, 600, ['#5d5a54', '#a29e96'], 3, 0.3);
        g.fillStyle = '#efe7d6'; g.fillRect(0.9 * m, h - 2.75 * m, 1.4 * m, 2.75 * m);
        g.fillStyle = '#5a3a22'; g.fillRect(1.0 * m, h - 2.6 * m, 1.2 * m, 2.6 * m);
        g.fillStyle = '#4a2e1a'; g.fillRect(1.58 * m, h - 2.6 * m, 4, 2.6 * m);
        if (shop) {
          g.fillStyle = '#3c3f44'; g.fillRect(3.4 * m, h - 2.7 * m, 2.2 * m, 2.7 * m);
          const grd = g.createLinearGradient(0, h - 2.5 * m, 0, h); grd.addColorStop(0, '#7f98a8'); grd.addColorStop(1, '#2c3a45');
          g.fillStyle = grd; g.fillRect(3.5 * m, h - 2.55 * m, 2.0 * m, 2.45 * m);
          g.fillStyle = '#7d2e24'; g.fillRect(3.3 * m, h - 3.25 * m, 2.4 * m, 0.45 * m);
        } else {
          g.fillStyle = '#efe7d6'; g.fillRect(3.85 * m, h - 2.75 * m, 1.3 * m, 1.65 * m);
          g.fillStyle = '#2f3b45'; g.fillRect(4.0 * m, h - 2.6 * m, 1.0 * m, 1.35 * m);
          g.fillStyle = '#222'; for (let x = 4.05 * m; x < 5 * m; x += 10) g.fillRect(x, h - 2.6 * m, 2, 1.35 * m);
        }
      }));
    }
    return grounds.get(key)!;
  };
  return { asphalt, paving, ground, stone, kerb, checker, roofSlate: roof('slate'), roofTerra: roof('terra'), roofFlat: roof('flat'), facade, groundFloor };
}
