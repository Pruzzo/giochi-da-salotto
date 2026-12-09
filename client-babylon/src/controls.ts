// I comandi: pulsanti semitrasparenti sopra la scena, tastiera, inclinazione del telefono.
// Metà sinistra: sterzo. Metà destra: gas in alto, freno e retro in basso.
// Ogni dito tiene premuto il pulsante che ha sotto e può scivolare sull'altro.
import type { Controls } from './vehicle';

export interface Input { steer: number; throttle: number; brake: number }

const KEYS: Record<string, 'left' | 'right' | 'gas' | 'brake' | 'reset'> = {
  ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'gas', w: 'gas', W: 'gas', ArrowDown: 'brake', s: 'brake', S: 'brake', r: 'reset', R: 'reset',
};

export class TouchControls {
  readonly el: HTMLElement;
  tilt = false;
  onReset: () => void = () => {};
  private keys = new Set<string>();
  private fingers = new Map<number, string | null>();
  private tiltSteer = 0;
  private buttons: HTMLElement[] = [];
  private readonly offs: (() => void)[] = [];

  constructor() {
    const btn = (key: string, label: string, glyph: string) => {
      const b = document.createElement('div');
      b.className = `pad__btn pad__btn--${key}`; b.dataset.key = key;
      b.setAttribute('role', 'button'); b.setAttribute('aria-label', label);
      b.innerHTML = `<span aria-hidden="true">${glyph}</span><small>${label}</small>`;
      this.buttons.push(b);
      return b;
    };
    this.el = document.createElement('div');
    this.el.className = 'pad';
    const left = document.createElement('div'); left.className = 'pad__side pad__side--steer';
    left.append(btn('left', 'Sinistra', '◀'), btn('right', 'Destra', '▶'));
    const right = document.createElement('div'); right.className = 'pad__side pad__side--pedals';
    right.append(btn('gas', 'Gas', '▲'), btn('brake', 'Freno', '▼'));
    this.el.append(left, right);

    const keyAt = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('.pad__btn')?.dataset.key ?? null;
    const on = (type: string, fn: (e: PointerEvent) => void) => this.el.addEventListener(type, fn as EventListener);
    on('pointerdown', (e) => { e.preventDefault(); this.fingers.set(e.pointerId, keyAt(e)); this.paint(); });
    on('pointermove', (e) => { if (this.fingers.has(e.pointerId)) { this.fingers.set(e.pointerId, keyAt(e)); this.paint(); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(t, (e) => { this.fingers.delete(e.pointerId); this.paint(); });
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());

    const key = (e: KeyboardEvent) => {
      const k = KEYS[e.key];
      if (!k) return;
      e.preventDefault();
      if (k === 'reset') { if (e.type === 'keydown' && !e.repeat) this.onReset(); return; }
      if (e.type === 'keydown') this.keys.add(k); else this.keys.delete(k);
      this.paint();
    };
    const blur = () => { this.keys.clear(); this.fingers.clear(); this.paint(); };
    addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', blur);
    this.offs.push(() => { removeEventListener('keydown', key); removeEventListener('keyup', key); removeEventListener('blur', blur); });
  }

  private held(k: string) { return this.keys.has(k) || [...this.fingers.values()].includes(k); }

  private paint() {
    for (const b of this.buttons) b.classList.toggle('is-on', this.held(b.dataset.key!));
  }

  /** Accende lo sterzo a inclinazione. Su iOS serve un tocco dell'utente e una pagina https. */
  async enableTilt(): Promise<string | null> {
    const DOE = (window as any).DeviceOrientationEvent;
    if (!DOE) return 'Questo telefono non dà l\'inclinazione.';
    if (typeof DOE.requestPermission === 'function') {
      try { if (await DOE.requestPermission() !== 'granted') return 'Permesso negato: si sterza coi pulsanti.'; } catch { return 'Su questo telefono l\'inclinazione serve una pagina sicura (https).'; }
    }
    const fn = (e: DeviceOrientationEvent) => {
      // in orizzontale si sterza col beta (il segno dipende da che parte è girato), in verticale col gamma
      const ang = (((screen.orientation?.angle ?? (window as any).orientation ?? 0) % 360) + 360) % 360;
      const deg = ang === 90 ? -(e.beta ?? 0) : ang === 270 ? (e.beta ?? 0) : -(e.gamma ?? 0);
      const dead = 3; const full = 28;
      const a = Math.abs(deg) < dead ? 0 : (deg - Math.sign(deg) * dead) / (full - dead);
      this.tiltSteer = Math.max(-1, Math.min(1, a));
    };
    addEventListener('deviceorientation', fn);
    this.offs.push(() => removeEventListener('deviceorientation', fn));
    this.tilt = true;
    this.el.classList.add('pad--tilt');
    return null;
  }

  /** Scrive i comandi nell'auto. */
  apply(c: Controls) {
    const steer = this.tilt ? this.tiltSteer : (this.held('left') ? 1 : 0) - (this.held('right') ? 1 : 0);
    c.steer = steer;
    c.throttle = this.held('gas') ? 1 : 0;
    c.brake = this.held('brake') ? 1 : 0;
  }

  release() { this.keys.clear(); this.fingers.clear(); this.paint(); }
  destroy() { for (const off of this.offs) off(); this.el.remove(); }
}
