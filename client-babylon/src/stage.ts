// Il client Babylon dentro il gioco vero: stessa interfaccia della guida Three.js (games/cronoscalata/public/js/guida.js),
// così la pagina del telefono non cambia. La carica stage.js con import() quando il motore di prova è acceso.
// Manda al server le stesse cose di prima (progress con s, finish); in più l'ultimo portale passato (cp).
import { setup } from './setup';
import { Drive } from './drive';
import { GateView, gatesFor } from './checkpoints';
import { CarChooser, DISEGNATA, savedCar } from './carChoice';
import type { View } from './camera';
import { Route } from './track';

/** I comandi dal telefono: sterzo da -1 (destra) a 1 (sinistra), gas e freno da 0 a 1; auto = il gas va da solo. */
interface Input { steer: number; gas: number; brake: number; auto: boolean }
interface Hooks { onFinish?(): void; onBump?(): void; onProgress?(s: number, extra?: { cp: number }): void; onWrong?(wrong: boolean): void }
interface Holder { hooks: Hooks }

export async function mountStage(holder: HTMLElement, trackId: string, st: Holder) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
  canvas.setAttribute('aria-label', 'La strada davanti a te');
  holder.append(canvas);
  const S = await setup(canvas, trackId, { scaling: 1 / Math.min(devicePixelRatio, 1.75), antialias: true, reach: 280, aniso: 4, carShadow: 2048 });
  const drive = new Drive(S);
  // l'auto scelta (in sala d'attesa o nel prototipo) vale anche qui
  const cars = new CarChooser(S.scene, drive.car);
  if (savedCar() !== DISEGNATA) await cars.use(savedCar());
  const fog0 = S.scene.fogColor.clone(); const sky0 = S.scene.clearColor.clone(); const sun0 = S.world.sun.intensity;
  // Rally a due: i rami ciechi ai bivi. Niente portali (direbbero da che parte si va).
  const rami = (S.world.S.rami ?? []).map((r) => ({ route: new Route(r.p), s: r.s }));
  const rally = rami.length > 0;
  const gates = rally ? [] : gatesFor(drive.route);
  const view = new GateView(S.scene, gates);
  let next = 0; let finished = false; let lastProgress = -1;
  const input: Input = { steer: 0, gas: 0, brake: 0, auto: false };
  /** Il ramo su cui sta l'auto (at: metri dal bivio), l'ultimo visto, e se si è sbagliato strada. */
  type OnSpur = { route: Route; s: number; at: number };
  let spur: OnSpur | null = null; let lastSpur: OnSpur | null = null; let wrong = false;
  const WRONG_AT = 14; // metri dentro il ramo: lì si è sbagliato
  const checkSpur = () => {
    const p = drive.car.position;
    let best: OnSpur | null = null; let bestD = Infinity;
    for (const r of rami) {
      if (Math.abs(r.s - drive.s) > 90 && r.route !== spur?.route) continue;
      const loc = r.route.locate(p.x, p.z, 0, r.route.p.length);
      const d = Math.sqrt(loc.dd);
      if (d < loc.w / 2 + 6 && loc.s > 4 && d < Math.abs(drive.d) && d < bestD) { bestD = d; best = { route: r.route, s: r.s, at: loc.s }; }
    }
    spur = best;
    if (spur) lastSpur = spur;
    else if (Math.abs(drive.d) < 6) lastSpur = null;
    const now = wrong ? !!spur && spur.at > WRONG_AT - 6 : !!spur && spur.at > WRONG_AT;
    if (now !== wrong) { wrong = now; st.hooks.onWrong?.(wrong); }
  };

  const reset = () => {
    // su un ramo sbagliato si resta lì, girati verso il bivio: la strada per tornare va fatta
    if (lastSpur) { drive.placeAt(Math.max(5, lastSpur.at), 1, lastSpur.route, true); return; }
    drive.placeAt(next > 0 ? gates[next - 1].s + 3 : Math.max(4, drive.s));
  };
  // un pulsante piccolo per rimettersi in strada: la pagina del telefono non ne ha uno suo
  const again = document.createElement('button');
  again.type = 'button'; again.textContent = '↺'; again.setAttribute('aria-label', 'Rimetti in strada');
  again.style.cssText = 'position:absolute;right:10px;top:10px;width:44px;height:44px;border-radius:10px;border:2px solid rgb(255 255 255 / .6);background:rgb(20 21 23 / .45);color:#fff;font-size:1.3rem;z-index:2';
  again.addEventListener('click', reset);
  holder.append(again);

  drive.hooks.onLost = (why) => { if (why === 'lontano' && (spur || lastSpur)) return; reset(); };
  drive.hooks.onBump = () => st.hooks.onBump?.();
  drive.hooks.onFrame = () => {
    const c = drive.car.controls;
    c.steer = Math.max(-1, Math.min(1, input.steer));
    if (input.auto && !input.brake && !input.gas) drive.autoGas();
    else { c.throttle = Math.min(1, input.gas); c.brake = Math.min(1, input.brake); }
    if (rally) checkSpur();
    if (!drive.running || finished) return;
    const gt = gates[next];
    if (gt && drive.s >= gt.s && Math.abs(drive.d) <= gt.half + 1.5) { next++; view.show(next); }
    if (!gt && !spur && drive.s >= drive.route.total - 3) { finished = true; st.hooks.onFinish?.(); }
    if (Math.abs(drive.s - lastProgress) > 10) { lastProgress = drive.s; st.hooks.onProgress?.(drive.s, { cp: next }); }
  };

  // si disegna solo quando la pagina della guida è sullo schermo
  S.engine.runRenderLoop(() => { if (canvas.isConnected && !document.hidden) S.scene.render(); });
  const ro = new ResizeObserver(() => S.engine.resize());
  ro.observe(canvas);

  return {
    input,
    place(s: number) {
      finished = false; spur = null; lastSpur = null;
      if (wrong) { wrong = false; st.hooks.onWrong?.(false); }
      next = gates.findIndex((g) => g.s > s); if (next < 0) next = gates.length;
      view.show(next);
      drive.placeAt(s);
    },
    start() { drive.start(); },
    hold() { drive.hold(); },
    speedKmh() { return drive.speedKmh; },
    /** Cambia auto (si sceglie in sala d'attesa): la carica e la rimette dov'era, ferma. */
    async setCar(id: string) {
      if (cars.current === id) return;
      await cars.use(id);
      drive.placeAt(Math.max(4, drive.s));
    },
    /** L'auto montata adesso. */
    car() { return cars.current; },
    /** Da dietro o dal cruscotto (si sceglie in sala d'attesa); vale da subito. */
    setView(v: View) { drive.chase.setView(v); },
    view() { return drive.chase.view; },
    /**
     * Nebbia di montagna (Rally a due): si vede fino a `m` metri, cielo e sole spariscono. null: il tempo di sempre.
     */
    setFog(m: number | null) {
      const sc = S.scene; const w = S.world;
      if (m) {
        sc.fogColor.set(0.80, 0.82, 0.84); sc.clearColor.set(0.80, 0.82, 0.84, 1);
        w.setViewDistance(m); sc.fogStart = m * 0.12;
        w.sun.intensity = sun0 * 0.45;
        drive.chase.camera.maxZ = m + 30;
      } else {
        sc.fogColor.copyFrom(fog0); sc.clearColor.copyFrom(sky0);
        w.setViewDistance(520); w.sun.intensity = sun0;
        drive.chase.camera.maxZ = 900;
      }
    },
    progress() { return drive.s; },
    /** Rally a due: l'auto è su una strada sbagliata. */
    wrong() { return wrong; },
    /** Per le prove automatiche: la guida e i rami. */
    debug: { drive, rami },
    destroy() { ro.disconnect(); S.engine.dispose(); canvas.remove(); again.remove(); },
  };
}
