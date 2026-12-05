// M0: Babylon + Havok dentro l'app. Un cubo cade su un piano; la pagina dice se ce l'ha fatta.
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import '@babylonjs/core/Physics/v2/physicsEngineComponent';
import { loadHavok } from './havok';

const out = document.getElementById('esito')!;
const say = (t: string) => { out.textContent = t; };
const t0 = performance.now();

async function main() {
  const canvas = document.getElementById('vista') as HTMLCanvasElement;
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.73, 0.84, 0.93, 1);
  const cam = new ArcRotateCamera('cam', -Math.PI / 3, 1.1, 14, Vector3.Zero(), scene);
  cam.attachControl(canvas, true);
  new HemisphericLight('luce', new Vector3(0.3, 1, 0.2), scene);

  const hk = await loadHavok();
  const tHavok = performance.now() - t0;
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, hk));

  const ground = CreateGround('piano', { width: 12, height: 12 }, scene);
  const gm = new StandardMaterial('grigio', scene); gm.diffuseColor = new Color3(0.45, 0.47, 0.5); ground.material = gm;
  new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0 }, scene);

  const box = CreateBox('cubo', { size: 1.2 }, scene);
  const bm = new StandardMaterial('rosso', scene); bm.diffuseColor = new Color3(0.78, 0.13, 0.17); box.material = bm;
  box.position.set(0, 6, 0);
  box.rotation.set(0.4, 0.2, 0.3);
  new PhysicsAggregate(box, PhysicsShapeType.BOX, { mass: 1, restitution: 0.3 }, scene);

  say(`Havok pronto in ${Math.round(tHavok)} ms. Il cubo cade…`);
  let landed = false;
  engine.runRenderLoop(() => {
    scene.render();
    if (!landed && performance.now() - t0 > tHavok + 2500) {
      landed = true;
      const y = box.position.y;
      const ok = y > 0.3 && y < 1.5;
      say(ok
        ? `Funziona: Havok caricato in ${Math.round(tHavok)} ms, il cubo è a terra (${y.toFixed(2)} m).`
        : `Qualcosa non va: il cubo è a ${y.toFixed(2)} m.`);
      document.body.dataset.esito = ok ? 'ok' : 'ko';
    }
  });
  addEventListener('resize', () => engine.resize());
}

main().catch((e) => {
  say(`Havok non si carica: ${e?.message ?? e}`);
  document.body.dataset.esito = 'ko';
  console.error(e);
});
