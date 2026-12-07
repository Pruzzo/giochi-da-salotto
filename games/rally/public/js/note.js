// Le note del navigatore, ricavate dalla forma della strada: come le scrive un copilota di rally.
// "Sinistra 3 lunga, 100, destra 2 chiude e tornante sinistro". Gira sia sul telefono sia sul server (test).
//
// Il percorso è quello dei tracciati (route: [x, z, quota, larghezza], x a est, z a sud).
// Si ricampiona ogni 2 m, si misura quanto gira la strada metro per metro e si raggruppano i tratti che girano.
// Il grado va da 1 (lentissima) a 6 (quasi dritta), dal raggio più stretto della curva.

const STEP = 2;
/** Raggio oltre il quale la strada è dritta, per le note. */
const STRAIGHT_R = 170;
/** Raggi massimi per i gradi 1..5; oltre è un 6. */
const GRADES = [13, 22, 34, 52, 85];
const LINKS = [30, 50, 70, 100, 150, 200, 250, 300, 400, 500];

export const DIRS = { L: 'sinistra', R: 'destra' };

/** Il percorso ogni 2 m: { x, z, y, s }. */
export function resample(route) {
  const pts = [];
  for (const p of route) {
    const last = pts.at(-1);
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.05) continue;
    pts.push(p);
  }
  const out = [{ x: pts[0][0], z: pts[0][1], y: pts[0][2] ?? 0, s: 0 }];
  let s = 0; let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az, ay = 0] = pts[i - 1]; const [bx, bz, by = 0] = pts[i];
    const L = Math.hypot(bx - ax, bz - az);
    let t = STEP - carry;
    while (t <= L) {
      const k = t / L;
      out.push({ x: ax + (bx - ax) * k, z: az + (bz - az) * k, y: ay + (by - ay) * k, s: s + t });
      t += STEP;
    }
    carry = L - (t - STEP);
    s += L;
  }
  return out;
}

/** La direzione di marcia a ogni punto, senza salti di 360°. */
function headings(P) {
  const th = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)]; const b = P[Math.min(P.length - 1, i + 1)];
    th.push(Math.atan2(b.z - a.z, b.x - a.x));
  }
  for (let i = 1; i < th.length; i++) {
    while (th[i] - th[i - 1] > Math.PI) th[i] -= 2 * Math.PI;
    while (th[i] - th[i - 1] < -Math.PI) th[i] += 2 * Math.PI;
  }
  return th;
}

/** Quanto gira la strada (rad/m), su una finestra di ±k punti. Positivo: verso destra. */
function curvature(th, k) {
  return th.map((_, i) => {
    const a = Math.max(0, i - k); const b = Math.min(th.length - 1, i + k);
    return b > a ? (th[b] - th[a]) / ((b - a) * STEP) : 0;
  });
}

const gradeOf = (r) => { const g = GRADES.findIndex((x) => r < x); return g < 0 ? 6 : g + 1; };
const linkOf = (gap) => LINKS.reduce((best, x) => (Math.abs(x - gap) < Math.abs(best - gap) ? x : best), LINKS[0]);

/**
 * Le note di un percorso, in ordine. Ogni nota: { s, end, dir: 'L'|'R'|null, grade: 1..6 | 'T' (tornante) | null,
 * mods: ['lunga', 'chiude', 'apre'], kind: 'curva'|'dosso', link: 'e' | metri fino alla nota dopo | null, text }.
 */
export function paceNotes(route) {
  const P = resample(route);
  if (P.length < 8) return [];
  const th = headings(P);
  const k5 = curvature(th, 5); // ±10 m: dove gira la strada
  const k3 = curvature(th, 3); // ±6 m: il punto più stretto
  const limit = 1 / STRAIGHT_R;

  // i tratti che girano, dalla stessa parte
  let groups = [];
  let cur = null;
  for (let i = 0; i < P.length; i++) {
    const c = k5[i];
    const sign = Math.abs(c) > limit ? Math.sign(c) : 0;
    if (sign && cur && cur.sign === sign) { cur.b = i; continue; }
    if (cur) groups.push(cur);
    cur = sign ? { sign, a: i, b: i } : null;
  }
  if (cur) groups.push(cur);
  // due pezzi della stessa curva staccati da pochi metri quasi dritti: una curva sola
  const merged = [];
  for (const g of groups) {
    const last = merged.at(-1);
    if (last && last.sign === g.sign && (g.a - last.b) * STEP < 14) last.b = g.b;
    else merged.push({ ...g });
  }
  groups = merged;

  const notes = [];
  for (const g of groups) {
    const angle = Math.abs(th[g.b] - th[g.a]) * 180 / Math.PI;
    if (angle < 14) continue; // un'ondulazione, non una curva
    const len = (g.b - g.a) * STEP;
    const kmax = (a, b) => { let m = 0; for (let i = a; i <= b; i++) m = Math.max(m, Math.abs(k3[i])); return m; };
    const rmin = 1 / Math.max(kmax(g.a, g.b), 1e-6);
    const mid = Math.floor((g.a + g.b) / 2);
    const r1 = 1 / Math.max(kmax(g.a, mid), 1e-6); const r2 = 1 / Math.max(kmax(mid, g.b), 1e-6);
    const hairpin = angle >= 135 && rmin < 26;
    const grade = hairpin ? 'T' : gradeOf(rmin);
    const mods = [];
    if (!hairpin && (angle > 110 || len > 70)) mods.push('lunga');
    if (len > 24 && r2 < r1 * 0.62) mods.push('chiude');
    else if (len > 24 && r1 < r2 * 0.62) mods.push('apre');
    notes.push({ s: P[g.a].s, end: P[g.b].s, dir: g.sign > 0 ? 'R' : 'L', grade, mods, kind: 'curva', angle: Math.round(angle), radius: Math.round(rmin) });
  }

  // i dossi: dove la strada smette di salire e scende, in pochi metri
  const W = 8; // ±16 m
  for (let i = W; i < P.length - W; i++) {
    const bump = P[i].y - (P[i - W].y + P[i + W].y) / 2;
    // le quote vengono da un rilievo a 25 m: sotto i 2 m di gobba è rumore, non un dosso
    const isTop = bump > 1.8 && P[i].y - P[i + W].y > 1.5 && P[i].y >= P[i - 1].y && P[i].y >= P[i + 1].y;
    if (!isTop) continue;
    const s = P[i].s - 8;
    if (notes.some((n) => n.kind === 'dosso' && Math.abs(n.s - s) < 40)) continue;
    notes.push({ s, end: s + 16, dir: null, grade: null, mods: [], kind: 'dosso' });
  }
  notes.sort((a, b) => a.s - b.s);

  // il legame con la nota dopo: "e" se arriva subito, se no i metri
  notes.forEach((n, i) => {
    const next = notes[i + 1];
    n.link = !next ? null : next.s - n.end < 22 ? 'e' : linkOf(next.s - n.end);
    n.text = noteText(n);
  });
  return notes;
}

/** La nota da leggere ad alta voce, senza il legame. */
export function noteText(n) {
  if (n.kind === 'dosso') return 'Dosso';
  const dir = DIRS[n.dir];
  const head = n.grade === 'T' ? `Tornante ${n.dir === 'L' ? 'sinistro' : 'destro'}` : `${dir[0].toUpperCase()}${dir.slice(1)} ${n.grade}`;
  return [head, ...n.mods].join(' ');
}

/** Il legame scritto: "e", "100", o niente. */
export const linkText = (n) => (n.link === 'e' ? 'e' : n.link ? String(n.link) : '');
