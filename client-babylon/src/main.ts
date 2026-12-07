// La pagina del prototipo: le strade di Cronoscalata guidabili da telefono, offline, servita dal server Node.
// ?debug=1 numeri dell'auto e diagnostica; ?info=1 solo diagnostica; ?autopilota=1 guida da sola (test).
import './proto.css';
import { setup } from './setup';
import { Drive } from './drive';
import { TouchControls } from './controls';
import { Proto } from './proto';
import { Debug, tuningPanel } from './debug';
import { AutoQuality } from './quality';
import { CarChooser, DISEGNATA, savedCar } from './carChoice';

const q = new URLSearchParams(location.search);
// la strada: ?strada=<id> (quelle del gioco), se no Via Carli
const STRADE = [
  { id: 'via-carli', nome: 'Via Carli' },
  { id: 'gramsci-castelletto', nome: 'Gramsci – Castelletto' },
  { id: 'salita-begato', nome: 'Salita a Begato' },
  { id: 'passo-dei-giovi', nome: 'Passo dei Giovi' },
  { id: 'peralto-righi', nome: 'Via del Peralto – Righi' },
  { id: 'col-de-turini', nome: 'Col de Turini' },
];
const trackId = STRADE.find((t) => t.id === q.get('strada'))?.id ?? 'via-carli';
const app = document.getElementById('app')!;
const canvas = document.createElement('canvas');
canvas.className = 'view';
canvas.setAttribute('aria-label', 'La strada davanti a te');
app.append(canvas);
const loading = document.getElementById('carico')!;
loading.textContent = `Preparo ${STRADE.find((t) => t.id === trackId)!.nome}…`;

// qualità piena su ogni telefono; se gli fps crollano, la qualità automatica scende da sola
const baseScaling = 1 / Math.min(devicePixelRatio, 1.75);

try {
  const st = await setup(canvas, trackId, { scaling: q.get('scala') ? Number(q.get('scala')) : baseScaling, antialias: true, reach: 280, aniso: 4, carShadow: 2048 });
  const drive = new Drive(st);
  drive.placeAt(4);
  drive.autopilot = !!q.get('autopilota');
  const cars = new CarChooser(st.scene, drive.car);
  if (savedCar() !== DISEGNATA) { loading.textContent = 'Carico l\'auto…'; await cars.use(savedCar()); drive.placeAt(4); }
  const controls = new TouchControls();
  const game = new Proto(drive, controls, trackId, app, cars, st.track, STRADE);
  const dbg = new Debug(st.engine, st.scene, st.times, !!(q.get('debug') || q.get('info')));
  app.append(dbg.el);
  if (q.get('debug')) app.append(tuningPanel(drive.car));
  const quality = new AutoQuality(st.engine, st.scene, st.world, drive.chase, q.get('scala') ? Number(q.get('scala')) : baseScaling, (on) => drive.setRealShadow(on));
  quality.onChange = (l) => { dbg.stats.quality = l; };
  if (drive.autopilot) game.start((q.get('modo') as any) ?? 'tempo');
  // V cambia visuale (da dietro, dal cruscotto)
  addEventListener('keydown', (e) => { if ((e.key === 'v' || e.key === 'V') && !e.repeat) drive.chase.setView(drive.chase.view === 'dietro' ? 'cruscotto' : 'dietro'); });
  loading.remove();
  // il disegno si ferma quando la pagina non si vede
  st.engine.runRenderLoop(() => { if (!document.hidden) st.scene.render(); });
  addEventListener('resize', () => st.engine.resize());
  (window as any).__drive = {
    drive, st, game, dbg, quality, cars,
    /** Un tratto simulato senza disegnare: lo stato ogni `every` secondi. */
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
} catch (e: any) {
  loading.textContent = `Questo telefono non riesce a disegnare la strada: ${e?.message ?? e}`;
  console.error(e);
}
