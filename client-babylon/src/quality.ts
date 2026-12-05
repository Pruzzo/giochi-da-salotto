// Qualità automatica: se la media resta sotto i 28 fps per 3 secondi si scende di un gradino.
// 1: meno pixel. 2: si vede meno lontano, nebbia più vicina. 3: ancora meno pixel e vista più corta.
// Dal primo gradino l'ombra vera dell'auto diventa una macchia finta.
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import type { World } from './world';
import type { ChaseCamera } from './camera';

export class AutoQuality {
  level = 0;
  private samples: { t: number; fps: number }[] = [];
  private since = 0;
  onChange: (level: number) => void = () => {};

  constructor(private engine: Engine, scene: Scene, private world: World, private chase: ChaseCamera, private baseScaling: number, private realShadow: (on: boolean) => void = () => {}) {
    scene.onAfterRenderObservable.add(() => this.tick());
  }

  private tick() {
    const now = performance.now();
    this.samples.push({ t: now, fps: this.engine.getFps() });
    while (this.samples.length && now - this.samples[0].t > 3000) this.samples.shift();
    if (now - this.since < 3500 || this.samples.length < 20) return; // dopo ogni cambio si aspetta
    const avg = this.samples.reduce((a, s) => a + s.fps, 0) / this.samples.length;
    if (avg < 28 && this.level < 3) this.set(this.level + 1);
  }

  set(level: number) {
    this.level = level; this.since = performance.now(); this.samples = [];
    const scale = [1, 1.5, 1.5, 2][level] * this.baseScaling;
    this.engine.setHardwareScalingLevel(scale);
    const far = [520, 520, 300, 220][level];
    this.world.setViewDistance(far);
    this.chase.camera.maxZ = far + 50;
    this.realShadow(level === 0);
    this.onChange(level);
  }
}
