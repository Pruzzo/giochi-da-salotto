// Il gioco minimo del prototipo: guida libera e gara a tempo coi portali, tempi intermedi,
// ripristino sull'ultimo portale, medaglie salvate sul telefono.
import { GateView, gatesFor, type Gate } from './checkpoints';
import type { Drive } from './drive';
import type { TouchControls } from './controls';
import { CARS, creditOf, type CarChooser } from './carChoice';

export type Mode = 'libera' | 'tempo';
type Phase = 'menu' | 'via' | 'gara' | 'arrivo';

/** Soglie delle medaglie in secondi (oro, argento, bronzo). Prese da un giro del pilota automatico (≈ 4:00). */
// secondi per oro, argento e bronzo; il pilota automatico fa 3:57, 2:28, 3:34 e 4:13
const MEDALS: Record<string, [number, number, number]> = { 'via-carli': [235, 275, 330], 'gramsci-castelletto': [150, 175, 210], 'salita-begato': [218, 255, 305], 'passo-dei-giovi': [258, 300, 360], 'peralto-righi': [167, 195, 235], 'col-de-turini': [360, 420, 500] };
const MEDAL_NAMES = ['oro', 'argento', 'bronzo'];
const MEDAL_TEXT: Record<string, string> = { oro: 'Medaglia d\'oro', argento: 'Medaglia d\'argento', bronzo: 'Medaglia di bronzo' };

export function clock(ms: number) {
  const t = Math.max(0, ms) / 1000; const m = Math.floor(t / 60); const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const km = (m: number) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const diff = (ms: number) => `${ms < 0 ? '−' : '+'}${(Math.abs(ms) / 1000).toFixed(1).replace('.', ',')}`;

interface Best { best: number; splits: number[] }
function loadRecord(id: string): Best | null {
  try { const r = JSON.parse(localStorage.getItem(`cronoscalata-babylon:${id}`) ?? 'null'); return r && typeof r.best === 'number' ? r : null; } catch { return null; }
}
function saveRecord(id: string, r: Best) {
  try { localStorage.setItem(`cronoscalata-babylon:${id}`, JSON.stringify(r)); } catch { /* niente memoria: pazienza */ }
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => {
  const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e;
};

export class Proto {
  phase: Phase = 'menu';
  mode: Mode = 'tempo';
  readonly gates: Gate[];
  private view: GateView;
  private next = 0; // prossimo portale da prendere
  private splits: number[] = [];
  private startAt = 0;
  private record: Best | null;
  private countdownAt = 0;
  readonly hud: HTMLElement;
  private els: Record<string, HTMLElement> = {};
  private toastTimer = 0;

  constructor(private drive: Drive, private controls: TouchControls, private trackId: string, private root: HTMLElement, private cars: CarChooser, private track: { nome: string; citta: string }, private strade: { id: string; nome: string }[]) {
    this.gates = gatesFor(drive.route);
    this.view = new GateView(drive.setup.scene, this.gates);
    this.record = loadRecord(trackId);
    this.hud = this.buildHud();
    root.append(this.hud, controls.el);
    controls.onReset = () => this.reset();
    drive.hooks.onLost = () => this.reset();
    drive.hooks.onFrame = () => this.frame();
    this.menu();
  }

  // ---------- interfaccia ----------

  private buildHud() {
    const hud = h('div', 'hud');
    const top = h('div', 'hud__top');
    const time = h('span', 'hud__time', '0:00.0');
    const dist = h('span', 'hud__dist');
    const speed = h('span', 'hud__speed', '0 km/h');
    const reset = h('button', 'hud__btn', '↺'); reset.setAttribute('aria-label', 'Rimetti in strada');
    reset.addEventListener('click', () => this.reset());
    const menu = h('button', 'hud__btn', '☰'); menu.setAttribute('aria-label', 'Menu');
    menu.addEventListener('click', () => this.menu());
    const meta = h('div', 'hud__meta'); meta.append(time, dist);
    top.append(meta, speed, reset, menu);
    const toast = h('p', 'hud__toast'); toast.setAttribute('role', 'status');
    const count = h('p', 'hud__count');
    const panel = h('div', 'panel');
    hud.append(top, toast, count, panel);
    this.els = { time, dist, speed, toast, count, panel, reset };
    return hud;
  }

  private toast(text: string, ms = 2200) {
    const t = this.els.toast; t.textContent = text; t.classList.add('is-on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('is-on'), ms);
  }

  private medalOf(ms: number) {
    const m = MEDALS[this.trackId] ?? [this.drive.route.total / 12, this.drive.route.total / 10, this.drive.route.total / 8];
    const k = m.findIndex((lim) => ms / 1000 <= lim);
    return k < 0 ? null : MEDAL_NAMES[k];
  }

  private panel(...children: (HTMLElement | false | null)[]) {
    const p = this.els.panel; p.replaceChildren(...children.filter(Boolean) as HTMLElement[]);
    p.classList.toggle('is-on', children.length > 0);
    // i pulsanti di guida solo quando si guida
    this.controls.el.hidden = children.length > 0;
  }

  menu() {
    this.phase = 'menu';
    this.drive.hold();
    this.controls.release();
    this.view.show(-1);
    const best = this.record ? `Il tuo migliore: ${clock(this.record.best)}${this.medalOf(this.record.best) ? ` (${this.medalOf(this.record.best)})` : ''}.` : 'Nessun tempo ancora.';
    const title = h('h1', 'panel__title', this.track.nome);
    const sub = h('p', 'panel__note', `${this.track.citta}, ${km(this.drive.route.total)} in salita. Prototipo Babylon.js con fisica Havok.`);
    const go = h('button', 'panel__btn panel__btn--main', 'Gara a tempo');
    go.addEventListener('click', () => this.start('tempo'));
    const free = h('button', 'panel__btn', 'Guida libera');
    free.addEventListener('click', () => this.start('libera'));
    const tiltLabel = h('label', 'panel__check');
    const tilt = document.createElement('input'); tilt.type = 'checkbox'; tilt.checked = this.controls.tilt; tilt.disabled = this.controls.tilt;
    tilt.addEventListener('change', async () => {
      const err = await this.controls.enableTilt();
      if (err) { tilt.checked = false; this.toast(err, 3500); } else tilt.disabled = true;
    });
    tiltLabel.append(tilt, document.createTextNode(' Sterzo inclinando il telefono'));
    const help = h('p', 'panel__note', 'Tastiera: frecce o WASD, R per rimetterti in strada, V per cambiare visuale.');
    // la strada: si ricarica la pagina con l'altra
    const roadRow = h('div', 'cars'); roadRow.setAttribute('role', 'group'); roadRow.setAttribute('aria-label', 'La strada');
    for (const t of this.strade) {
      const b = h('button', 'cars__btn', t.nome); b.setAttribute('aria-pressed', String(t.id === this.trackId));
      b.addEventListener('click', () => {
        if (t.id === this.trackId) return;
        const u = new URL(location.href); u.searchParams.set('strada', t.id); location.href = u.toString();
      });
      roadRow.append(b);
    }
    // la scelta dell'auto: cambia solo l'aspetto, la guida è la stessa
    const carRow = h('div', 'cars'); carRow.setAttribute('role', 'group'); carRow.setAttribute('aria-label', 'L\'auto');
    const credit = h('p', 'panel__credit', creditOf(this.cars.current));
    const paint = () => { for (const b of carRow.children) (b as HTMLElement).setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === this.cars.current)); };
    for (const c of CARS) {
      const b = h('button', 'cars__btn', c.name); b.dataset.id = c.id;
      b.addEventListener('click', async () => {
        if (this.cars.current === c.id) return;
        for (const x of [go, free]) x.disabled = true;
        b.textContent = 'Carico…';
        await this.cars.use(c.id);
        b.textContent = c.name;
        for (const x of [go, free]) x.disabled = false;
        credit.textContent = creditOf(this.cars.current);
        paint();
        this.drive.placeAt(4);
      });
      carRow.append(b);
    }
    paint();
    // la visuale: da dietro o dal cruscotto
    const viewRow = h('div', 'cars'); viewRow.setAttribute('role', 'group'); viewRow.setAttribute('aria-label', 'La visuale');
    const chase = this.drive.chase;
    const paintView = () => { for (const b of viewRow.children) (b as HTMLElement).setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === chase.view)); };
    for (const [id, nome] of [['dietro', 'Visuale da dietro'], ['cruscotto', 'Dal cruscotto']] as const) {
      const b = h('button', 'cars__btn', nome); b.dataset.id = id;
      b.addEventListener('click', () => { chase.setView(id); paintView(); });
      viewRow.append(b);
    }
    paintView();
    this.panel(title, sub, h('p', 'panel__note', best), roadRow, carRow, credit, viewRow, go, free, tiltLabel, help);
  }

  start(mode: Mode) {
    this.mode = mode;
    this.panel();
    this.next = 0; this.splits = [];
    this.drive.placeAt(4);
    this.drive.hold();
    this.view.show(mode === 'tempo' ? 0 : -1);
    this.hud.classList.toggle('hud--free', mode === 'libera');
    if (mode === 'libera') { this.phase = 'gara'; this.drive.start(); this.startAt = this.drive.now; return; }
    this.phase = 'via';
    this.countdownAt = this.drive.now + 3000;
  }

  /** Rimette l'auto in strada, ferma: sull'ultimo portale preso (a tempo) o dove si era (libera). */
  reset() {
    if (this.phase === 'menu' || this.phase === 'arrivo') return;
    const s = this.mode === 'tempo' ? (this.next > 0 ? this.gates[this.next - 1].s + 3 : 4) : this.drive.s;
    this.drive.placeAt(s);
    this.toast(this.mode === 'tempo' ? 'Di nuovo in strada: il tempo corre.' : 'Di nuovo in strada.');
  }

  private finish() {
    this.phase = 'arrivo';
    this.drive.hold();
    const ms = this.drive.now - this.startAt;
    const old = this.record;
    const better = !old || ms < old.best;
    if (better) { this.record = { best: ms, splits: [...this.splits] }; saveRecord(this.trackId, this.record); }
    const medal = this.medalOf(ms);
    const again = h('button', 'panel__btn panel__btn--main', 'Di nuovo');
    again.addEventListener('click', () => this.start('tempo'));
    const back = h('button', 'panel__btn', 'Menu');
    back.addEventListener('click', () => this.menu());
    this.panel(
      h('h1', 'panel__title', 'Arrivato!'),
      h('p', 'panel__time', clock(ms)),
      h('p', `panel__medal${medal ? ` panel__medal--${medal}` : ''}`, medal ? MEDAL_TEXT[medal] : 'Niente medaglia, stavolta.'),
      h('p', 'panel__note', better ? (old ? `Nuovo record: prima era ${clock(old.best)}.` : 'Il tuo primo tempo su questa strada.') : `Il tuo migliore resta ${clock(old!.best)}.`),
      again, back,
    );
    (window as any).__esito = { ms, medal };
  }

  // ---------- a ogni fotogramma ----------

  private frame() {
    const d = this.drive;
    const now = d.now;
    this.els.speed.textContent = `${d.speedKmh} km/h`;
    if (this.phase !== 'menu' && this.phase !== 'arrivo') this.controls.apply(d.car.controls);
    if (this.phase === 'via') {
      const left = Math.ceil((this.countdownAt - now) / 1000);
      const c = this.els.count;
      if (left > 0) { c.textContent = String(left); c.classList.add('is-on'); }
      else {
        c.textContent = 'Via!'; window.setTimeout(() => c.classList.remove('is-on'), 600);
        this.phase = 'gara'; this.startAt = now; d.start();
      }
      this.els.time.textContent = clock(0);
    }
    if (this.phase === 'gara') {
      this.els.time.textContent = this.mode === 'tempo' ? clock(now - this.startAt) : 'Libera';
      this.els.dist.textContent = `${km(Math.min(d.s, d.route.total)).replace(' km', '')} / ${km(d.route.total)}`;
      if (this.mode === 'tempo') this.checkGates(now);
    }
  }

  private checkGates(now: number) {
    const d = this.drive;
    const gt = this.gates[this.next];
    if (gt && d.s >= gt.s && Math.abs(d.d) <= gt.half + 1.5) {
      const t = now - this.startAt;
      this.splits.push(t);
      const ref = this.record?.splits[this.next];
      this.toast(`Portale ${this.next + 1} di ${this.gates.length}: ${clock(t)}${ref !== undefined ? `  ${diff(t - ref)}` : ''}`);
      this.next++;
      this.view.show(this.next);
    } else if (gt && d.s > gt.s + 25) {
      // saltato (scorciatoia fuori strada): si torna indietro
      this.toast(`Hai saltato il portale ${this.next + 1}: torna indietro.`, 1500);
    }
    if (!gt && d.s >= d.route.total - 2) this.finish();
  }
}

