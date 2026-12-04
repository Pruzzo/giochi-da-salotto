// La scena 3D del telefono: si costruisce una volta per tracciato e resta viva tra un giro e l'altro.
// Il canvas passa da una pagina all'altra (conto alla rovescia, guida) senza ricominciare.
import { buildWorld, loadTrack } from './scena.js';
import { createGuida, quality } from './guida.js';

let current = null; // { id, ready: Promise, world, guida, canvas, error }

export function stageFor(trackId) {
  if (current?.id === trackId) return current;
  current?.guida?.destroy();
  const canvas = document.createElement('canvas');
  canvas.className = 'drive__view';
  canvas.setAttribute('aria-label', 'La strada davanti a te');
  const st = { id: trackId, canvas, world: null, guida: null, error: null, hooks: {} };
  st.ready = (async () => {
    const S = await loadTrack(`/games/cronoscalata/tracciati/${trackId}.json`);
    // lascia respirare la pagina prima del lavoro pesante
    await new Promise((r) => setTimeout(r, 30));
    const q = quality();
    st.world = buildWorld(S, { reach: q.reach, aniso: q.aniso, fogFar: q.fogFar });
    st.guida = createGuida(canvas, st.world, q, {
      onFinish: () => st.hooks.onFinish?.(),
      onBump: () => st.hooks.onBump?.(),
      onProgress: (s) => st.hooks.onProgress?.(s),
    });
    return st;
  })().catch((e) => { st.error = e; throw e; });
  st.ready.catch(() => {});
  current = st;
  return st;
}

/** La scena in uso, se c'è. */
export const currentStage = () => current;
