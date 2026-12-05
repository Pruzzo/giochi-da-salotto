// Triangolazione di un poligono semplice (le impronte dei palazzi) per orecchie.
// Restituisce terne di indici. Basta per poligoni di poche decine di vertici.
export function triangulate(P: [number, number][]): [number, number, number][] {
  const n = P.length;
  if (n < 3) return [];
  let area = 0;
  for (let i = 0; i < n; i++) { const [x0, z0] = P[i]; const [x1, z1] = P[(i + 1) % n]; area += x0 * z1 - x1 * z0; }
  const idx = Array.from({ length: n }, (_, i) => i);
  if (area < 0) idx.reverse(); // da qui in poi il poligono gira in senso antiorario
  const cross = (a: number, b: number, c: number) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  const inside = (p: number, a: number, b: number, c: number) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  const out: [number, number, number][] = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < n * n) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const a = idx[(k + idx.length - 1) % idx.length]; const b = idx[k]; const c = idx[(k + 1) % idx.length];
      if (cross(a, b, c) <= 1e-9) continue; // vertice concavo
      let ear = true;
      for (const p of idx) if (p !== a && p !== b && p !== c && inside(p, a, b, c)) { ear = false; break; }
      if (!ear) continue;
      out.push([a, b, c]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break; // poligono degenere: quello che resta si chiude a ventaglio
  }
  for (let k = 1; k < idx.length - 1; k++) out.push([idx[0], idx[k], idx[k + 1]]);
  return out;
}
