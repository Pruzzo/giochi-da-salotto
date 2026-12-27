// Quanto vale la parola in questo momento. Lo usano il server per dare i punti, TV e telefoni per mostrarli.
export const MAX_POINTS = 10;
export const MIN_POINTS = 3;

/** Da 10 a 3, un punto alla volta, man mano che il tempo passa. */
export function valueAt(elapsedMs, totalMs) {
  const steps = MAX_POINTS - MIN_POINTS + 1;
  const gone = Math.floor((Math.max(0, elapsedMs) / totalMs) * steps);
  return Math.max(MIN_POINTS, MAX_POINTS - gone);
}
