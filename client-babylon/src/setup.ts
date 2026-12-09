// Motore, fisica e mondo: quello che serve a ogni pagina che mostra una strada.
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import '@babylonjs/core/Physics/v2/physicsEngineComponent';
import { loadHavok } from './havok';
import { loadTrack, smoothTrack } from './track';
import { buildWorld, type World, type WorldOptions } from './world';

export const TRACKS = '/games/cronoscalata/tracciati/';
export const PHYSICS_HZ = 60;

export interface Setup { track: { nome: string; citta: string }; engine: Engine; scene: Scene; world: World; times: Record<string, number> }

/** `trackId`: una strada di Cronoscalata, o l'indirizzo di un file strada (i percorsi di Rally a due). */
export async function setup(canvas: HTMLCanvasElement, trackId: string, opt: WorldOptions & { antialias?: boolean; scaling?: number } = {}): Promise<Setup> {
  const t0 = performance.now();
  const times: Record<string, number> = {};
  const [hk, S] = await Promise.all([
    loadHavok().then((h) => { times.havok = performance.now() - t0; return h; }),
    loadTrack(trackId.startsWith('/') ? trackId : `${TRACKS}${trackId}.json`).then((s) => { times.strada = performance.now() - t0; return s; }),
  ]);
  const engine = new Engine(canvas, opt.antialias ?? true, { preserveDrawingBuffer: false, stencil: false, powerPreference: 'high-performance' }, false);
  engine.setHardwareScalingLevel(opt.scaling ?? 1 / Math.min(devicePixelRatio, 1.5));
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.skipPointerMovePicking = true;
  scene.autoClear = true;
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, hk));
  // passi fissi da 1/60 s: se il telefono rallenta se ne fanno di più per fotogramma, mai più di 6
  scene.getPhysicsEngine()!.setSubTimeStep(1000 / PHYSICS_HZ);
  Scene.MaxDeltaTime = 100;
  const t1 = performance.now();
  times.pendenze = smoothTrack(S) as any;
  const world = buildWorld(scene, S, opt);
  times.mondo = performance.now() - t1;
  await scene.whenReadyAsync();
  times.totale = performance.now() - t0;
  return { engine, scene, world, times, track: { nome: S.nome, citta: S.citta } };
}
