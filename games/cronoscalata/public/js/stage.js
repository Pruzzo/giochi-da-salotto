// La scena 3D del telefono: si costruisce una volta per tracciato e resta viva tra un giro e l'altro.
// Il canvas passa da una pagina all'altra (conto alla rovescia, guida) senza ricominciare.
import { buildWorld, loadTrack } from './scena.js';
import { createGuida, quality } from './guida.js';

let current = null; // { id, motore, ready: Promise, world, guida, canvas, error }

// Il motore è Babylon.js con fisica Havok (client-babylon/), su tutte le strade. Il motore leggero (Three.js,
// l'auto chiusa sulla strada) si sceglie per telefono dalla sala d'attesa (o con ?motore=three) e resta ricordato.
const KEY = 'cronoscalata.motore';
export const BABYLON_TRACKS = ['via-carli', 'gramsci-castelletto', 'salita-begato', 'peralto-righi', 'col-de-turini'];
try {
  const m = new URLSearchParams(location.search).get('motore');
  if (m) localStorage.setItem(KEY, m === 'babylon' ? 'babylon' : 'three');
} catch { /* niente memoria: si usa Babylon */ }
export function engineChoice() {
  try { return localStorage.getItem(KEY) === 'three' ? 'three' : 'babylon'; } catch { return 'babylon'; }
}
export function setEngineChoice(m) {
  try { localStorage.setItem(KEY, m); } catch { /* pazienza */ }
}
const engineFor = (trackId) => (engineChoice() === 'babylon' && BABYLON_TRACKS.includes(trackId) ? 'babylon' : 'three');

function babylonStage(trackId) {
  const canvas = document.createElement('div'); // dentro: il canvas di Babylon e il pulsante per rimettersi in strada
  canvas.className = 'drive__view';
  canvas.style.position = 'relative';
  const st = { id: trackId, motore: 'babylon', canvas, world: null, guida: null, error: null, hooks: {} };
  st.ready = import('/games/cronoscalata/babylon/stage.js')
    .then((m) => m.mountStage(canvas, trackId, st))
    .then((g) => { st.guida = g; return st; })
    .catch((e) => { st.error = e; throw e; });
  st.ready.catch(() => {});
  return st;
}

/** La scena per quel tracciato. `motore`: 'babylon' per forzare il motore con la fisica (Rally a due lo usa sempre). */
export function stageFor(trackId, { motore: force } = {}) {
  const motore = force ?? engineFor(trackId);
  if (current?.id === trackId && current.motore === motore) return current;
  current?.guida?.destroy();
  if (motore === 'babylon') { current = babylonStage(trackId); return current; }
  const canvas = document.createElement('canvas');
  canvas.className = 'drive__view';
  canvas.setAttribute('aria-label', 'La strada davanti a te');
  const st = { id: trackId, motore: 'three', canvas, world: null, guida: null, error: null, hooks: {} };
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
