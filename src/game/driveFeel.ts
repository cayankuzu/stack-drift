// What makes the car feel heavy and alive: a body on springs, a camera that shakes like a held one, and a pad that hits back.
import type { InputState } from './engine';

/** Share of the way to go in dt at a given rate; the same movement at 30 and at 144 frames a second. */
export const ease = (dt: number, rate: number) => 1 - Math.exp(-rate * dt);

/** Keys are on or off, hands are not: turns a pressed key into a turning wheel. Quick when parking, calm on the highway, fast back to the middle. */
export function turnWheel(now: number, want: number, kmh: number, answer: number, dt: number): number {
  const calm = Math.min(1, kmh / 160);
  let rate = 8.5 - 4.5 * calm;
  if (Math.abs(want) < 0.02) rate = 8;
  else if (now !== 0 && Math.sign(want) !== Math.sign(now)) rate = 11;
  const gap = want - now;
  return now + Math.sign(gap) * Math.min(Math.abs(gap), rate * (0.3 + 0.7 * answer) * dt);
}

/** Damped spring: overshoots and settles, unlike a plain glide. */
export class Spring {
  x = 0;
  v = 0;
  constructor(public hz: number, private damping: number) {}
  step(dt: number, target: number): number {
    const w = this.hz * Math.PI * 2;
    const n = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  snap(x = 0) {
    this.x = x;
    this.v = 0;
  }
}

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};
/** Smooth noise, -1..1. */
export function sway(t: number, seed: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const k = f * f * (3 - 2 * f);
  return hash(i + seed * 57) * (1 - k) + hash(i + 1 + seed * 57) * k;
}

/** Shake that starts hard and dies away. A weaker knock never cuts a stronger one short, and nothing stays on. */
export class CameraShake {
  x = 0;
  y = 0;
  roll = 0;
  private left = 0;
  private span = 1;
  private mag = 0;
  private t = 0;
  get level(): number {
    return this.left > 0 ? this.mag * (this.left / this.span) ** 1.6 : 0;
  }
  add(duration: number, magnitude: number) {
    if (magnitude < this.level) return;
    this.mag = magnitude;
    this.span = this.left = duration * 1.8;
  }
  step(dt: number) {
    this.left = Math.max(0, this.left - dt);
    this.t += dt * 19;
    const k = this.level * 0.62;
    this.x = k ? sway(this.t, 1) * k : 0;
    this.y = k ? sway(this.t, 2) * k : 0;
    this.roll = k ? sway(this.t * 0.8, 3) * k * 0.0042 : 0;
  }
  stop() {
    this.left = this.x = this.y = this.roll = 0;
  }
}

const dead = (v: number) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
const pad = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads().find((p) => p?.connected && p.mapping === 'standard') ?? null : null);

/** Game controller: stick steers, triggers are gas and brake, A slides, X or right bumper is nitro, Y camera, Start pauses. */
export class PadInput {
  private held = false;
  private keys = new Map<string, boolean>();
  /** Buttons that stand for a key; also outside a run, where A starts one. */
  buttons(playing: boolean) {
    const p = pad();
    if (!p) return;
    for (const [i, code] of [[3, 'KeyC'], [9, 'Escape'], [8, 'KeyR'], [0, 'Enter']] as [number, string][]) {
      const on = p.buttons[i]?.value > 0.12;
      if (on && !this.keys.get(code) && !(playing && code === 'Enter')) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      this.keys.set(code, on);
    }
  }
  read(input: InputState) {
    const p = pad();
    if (!p) return;
    const down = (i: number) => p.buttons[i]?.value > 0.12;
    const x = dead(p.axes[0] ?? 0) || (down(15) ? 1 : 0) - (down(14) ? 1 : 0);
    const gas = down(7);
    const brake = down(6);
    const slide = down(0);
    const nitro = down(2) || down(5);
    const on = x !== 0 || gas || brake || slide || nitro;
    // Hands off the pad leaves the keyboard alone
    if (!on && !this.held) return;
    this.held = on;
    input.steerAnalog = Math.sign(x) * Math.abs(x) ** 1.35;
    input.throttle = gas;
    input.brake = brake;
    input.handbrake = slide;
    input.nitro = nitro;
  }
}

let quiet = 0;
let humAt = 0;
/** What the wheels say through a controller while they slide or run over rough ground: light, and never in the way of a knock. */
export function hum(power: number, on: boolean) {
  const now = performance.now();
  if (!on || power < 0.05 || now < quiet || now < humAt) return;
  const p = pad() as unknown as { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } } | null;
  if (!p) return;
  humAt = now + 90;
  void p.vibrationActuator?.playEffect?.('dual-rumble', { duration: 110, strongMagnitude: 0, weakMagnitude: Math.min(0.5, power * 0.5) });
}

/** A thumb on glass has no spring to push against: small slips stay small, the last bit goes to full lock. */
export const thumbSteer = (at: number) => {
  const v = Math.max(-1, Math.min(1, at));
  const free = Math.max(0, Math.abs(v) - 0.08) / 0.84;
  return Math.sign(v) * Math.min(1, free) ** 1.3;
};
/** A knock in the hands: controller motors, or the phone itself. power 0..1. */
export function thump(power: number, on: boolean) {
  const now = performance.now();
  if (!on || power < 0.08 || now < quiet) return;
  quiet = now + 60;
  const k = Math.min(1, power);
  const p = pad();
  if (p) void (p as unknown as { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }).vibrationActuator?.playEffect?.('dual-rumble', { duration: 70 + k * 190, strongMagnitude: k, weakMagnitude: Math.min(1, k * 0.7 + 0.15) })?.catch(() => {});
  else navigator.vibrate?.(Math.round(8 + k * 42));
}
