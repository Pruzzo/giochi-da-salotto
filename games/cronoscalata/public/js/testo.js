// Come si scrivono tempi, distanze e strade: uguale su TV e telefono.

/** 1:23.4 */
export const clock = (ms) => {
  const t = Math.max(0, ms) / 1000;
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
};
export const km = (m) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;
export const about = (t) => (t ? `${t.nome}, ${t.citta}. ${km(t.lunghezza)} e ${t.dislivello} metri di salita.` : '');
