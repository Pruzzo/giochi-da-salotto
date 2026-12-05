// Vista provvisoria per M1: la telecamera percorre la strada. ?s=metri, ?alto=1 vista dall'alto.
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { setup } from './setup';

const q = new URLSearchParams(location.search);
const canvas = document.createElement('canvas');
canvas.style.cssText = 'width:100%;height:100%;display:block';
document.body.style.cssText = 'margin:0;height:100vh';
document.body.append(canvas);

const { engine, scene, world, times } = await setup(canvas, q.get('strada') ?? 'via-carli');
const cam = new FreeCamera('cam', new Vector3(0, 0, 0), scene);
cam.minZ = 0.3; cam.maxZ = 1500; cam.fov = 1.08;
const place = (s: number) => {
  const p = world.route.at(s); const d = world.route.dir(s + 8, 6);
  if (q.get('alto')) { cam.position.set(p.x - d.x * 60, p.y + 70, p.z - d.z * 60); }
  else cam.position.set(p.x - d.x * 9, p.y + 3.4, p.z - d.z * 9);
  const t = world.route.at(s + 12);
  cam.setTarget(new Vector3(t.x, t.y + 1.2, t.z));
};
place(Number(q.get('s') ?? 20));
const inst = new SceneInstrumentation(scene);
inst.captureFrameTime = true;
engine.runRenderLoop(() => scene.render());
addEventListener('resize', () => engine.resize());
(window as any).__vista = { scene, place, times, stats: world.stats, draws: () => inst.drawCallsCounter.current, tris: () => scene.getActiveIndices() / 3, meshes: () => scene.getActiveMeshes().length };
document.body.dataset.pronto = '1';
