// Diagnostica: fps, draw call, triangoli, memoria, tempi di caricamento (sempre, piccola, con ?info=1 o ?debug=1)
// e, con ?debug=1, il pannello per cambiare i numeri dell'auto mentre si guida.
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { carConfig, TUNABLE } from './carConfig';
import type { Vehicle } from './vehicle';

export interface Stats { fps: number; minFps: number; draws: number; tris: number; memMB: number | null; quality: number }

export class Debug {
  readonly el: HTMLElement;
  readonly stats: Stats = { fps: 0, minFps: 999, draws: 0, tris: 0, memMB: null, quality: 0 };
  private inst: SceneInstrumentation;
  private last = 0;
  private frames = 0;
  private window: number[] = [];

  constructor(private engine: Engine, private scene: Scene, private times: Record<string, number>, show: boolean) {
    this.inst = new SceneInstrumentation(scene);
    this.el = document.createElement('pre');
    this.el.className = 'diag';
    this.el.hidden = !show;
    scene.onAfterRenderObservable.add(() => this.tick());
  }

  private tick() {
    this.frames++;
    const now = performance.now();
    if (now - this.last < 500) return;
    const fps = this.frames * 1000 / (now - this.last || 1);
    this.last = now; this.frames = 0;
    this.window.push(fps); if (this.window.length > 20) this.window.shift();
    const st = this.stats;
    st.fps = fps; if (this.window.length > 4) st.minFps = Math.min(st.minFps, fps);
    st.draws = this.inst.drawCallsCounter.current;
    st.tris = Math.round(this.scene.getActiveIndices() / 3);
    const mem = (performance as any).memory?.usedJSHeapSize;
    st.memMB = mem ? Math.round(mem / 1048576) : null;
    if (this.el.hidden) return;
    const t = this.times;
    this.el.textContent = [
      `${fps.toFixed(0)} fps (min ${st.minFps === 999 ? '–' : st.minFps.toFixed(0)})  qualità ${st.quality}`,
      `${st.draws} draw call · ${(st.tris / 1000).toFixed(0)}k triangoli`,
      `memoria JS ${st.memMB ?? '?'} MB · scala ${this.engine.getHardwareScalingLevel().toFixed(2)}`,
      `pronto in ${((t.totale ?? 0) / 1000).toFixed(1)} s (Havok ${((t.havok ?? 0) / 1000).toFixed(1)}, strada ${((t.strada ?? 0) / 1000).toFixed(1)}, mondo ${((t.mondo ?? 0) / 1000).toFixed(1)})`,
    ].join('\n');
  }
}

/** Il pannello dei numeri dell'auto: cursori su carConfig, effetto immediato. */
export function tuningPanel(car: Vehicle) {
  const box = document.createElement('details');
  box.className = 'tuning';
  const sum = document.createElement('summary'); sum.textContent = 'Numeri dell\'auto';
  box.append(sum);
  for (const [key, min, max, step] of TUNABLE) {
    const row = document.createElement('label');
    const name = document.createElement('span'); name.textContent = key;
    const val = document.createElement('output');
    const input = document.createElement('input');
    input.type = 'range'; input.min = String(min); input.max = String(max); input.step = String(step);
    input.value = String(carConfig[key]);
    val.textContent = String(carConfig[key]);
    input.addEventListener('input', () => {
      (carConfig as any)[key] = Number(input.value);
      val.textContent = input.value;
      if (key === 'stiffness') car.setMass();
    });
    row.append(name, input, val);
    box.append(row);
  }
  const dump = document.createElement('button'); dump.textContent = 'Copia i valori';
  dump.addEventListener('click', () => {
    const text = JSON.stringify(Object.fromEntries(TUNABLE.map(([k]) => [k, carConfig[k]])), null, 1);
    navigator.clipboard?.writeText(text).catch(() => {});
    console.log(text);
  });
  box.append(dump);
  return box;
}
