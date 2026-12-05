// Pagina del prototipo (provvisoria per M2): guida con la tastiera, ?autopilota=1 per i test.
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { setup } from './setup';
import { Drive } from './drive';

const q = new URLSearchParams(location.search);
const canvas = document.createElement('canvas');
canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
document.body.style.cssText = 'margin:0;height:100vh;overflow:hidden';
document.body.append(canvas);

const st = await setup(canvas, q.get('strada') ?? 'via-carli', { scaling: q.get('scala') ? Number(q.get('scala')) : undefined });
const drive = new Drive(st);
drive.placeAt(Number(q.get('s') ?? 4));
drive.autopilot = !!q.get('autopilota');
drive.hooks.onLost = (why) => { console.log('persa', why, Math.round(drive.s)); drive.placeAt(drive.s); };
const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.key));
addEventListener('keyup', (e) => keys.delete(e.key));
st.scene.onBeforeRenderObservable.add(() => {
  if (drive.autopilot) return;
  const c = drive.car.controls;
  c.steer = (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0) - (keys.has('ArrowRight') || keys.has('d') ? 1 : 0);
  c.throttle = keys.has('ArrowUp') || keys.has('w') ? 1 : 0;
  c.brake = keys.has('ArrowDown') || keys.has('s') ? 1 : 0;
});
drive.start();
const inst = new SceneInstrumentation(st.scene);
st.engine.runRenderLoop(() => st.scene.render());
addEventListener('resize', () => st.engine.resize());
(window as any).__drive = {
  drive, st, draws: () => inst.drawCallsCounter.current,
  /** Un tratto simulato: restituisce lo stato ogni `every` secondi. */
  sim(seconds: number, every = 1) {
    const out: any[] = [];
    drive.simulate(seconds, every, (t) => {
      const c = drive.car; const u = c.up(); const p = c.position;
      out.push({ t: +t.toFixed(1), s: Math.round(drive.s), kmh: drive.speedKmh, d: +drive.d.toFixed(1), up: +u.y.toFixed(2), gr: c.grounded, slip: +c.slip().toFixed(2), x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), thr: c.controls.throttle, br: c.controls.brake, st: +c.controls.steer.toFixed(2) });
      return drive.left < 4;
    });
    return out;
  },
};
document.body.dataset.pronto = '1';
