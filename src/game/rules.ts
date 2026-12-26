/** Scoring and chase rules, free of rendering so they can be unit tested. */
export const COMBO_MAX = 10;

/** Combo climbs through a meter: one crowd no longer jumps straight to the cap. */
export class ComboMeter {
  public level = 1;
  public progress = 0;
  public timer = 0;
  public best = 1;

  public add(weight: number, hold = 3.2) {
    this.timer = Math.max(this.timer, hold);
    if (this.level >= COMBO_MAX) return;
    this.progress += weight / (0.8 + this.level * 0.55);
    while (this.progress >= 1 && this.level < COMBO_MAX) {
      this.progress -= 1;
      this.level++;
    }
    if (this.level >= COMBO_MAX) this.progress = 0;
    this.best = Math.max(this.best, this.level);
  }

  /** Returns true when the combo just broke. */
  public tick(dt: number): boolean {
    if (this.timer <= 0) return false;
    this.timer -= dt;
    if (this.timer > 0) return false;
    const broke = this.level > 1;
    this.level = 1;
    this.progress = 0;
    return broke;
  }

  public reset() {
    this.level = this.best = 1;
    this.progress = this.timer = 0;
  }
}

export const FRENZY_SECONDS = 8;

/** Rage fills with risk and violence, drains when you play safe, and bursts into a frenzy. */
export class RageMeter {
  public value = 0;
  public frenzy = 0;

  public add(x: number): boolean {
    if (this.frenzy > 0) return false;
    this.value = Math.min(1, this.value + x);
    if (this.value < 1) return false;
    this.value = 0;
    this.frenzy = FRENZY_SECONDS;
    return true;
  }

  /** Returns true on the tick the frenzy ends. */
  public tick(dt: number): boolean {
    if (this.frenzy > 0) {
      this.frenzy = Math.max(0, this.frenzy - dt);
      return this.frenzy === 0;
    }
    this.value = Math.max(0, this.value - dt * 0.011);
    return false;
  }

  public reset() {
    this.value = this.frenzy = 0;
  }
}

export interface BustInput {
  speedKmh: number;
  stars: number;
  copsNear: number;
  immune: boolean;
}

/** 0..1 arrest meter: boxed in and standing still means handcuffs. */
export function stepBust(v: number, dt: number, i: BustInput): number {
  const boxed = i.stars > 0 && i.copsNear > 0 && i.speedKmh < 14 && !i.immune;
  if (!boxed) return Math.max(0, v - dt / 1.1);
  return Math.min(1, v + (dt / 3.4) * (1 + 0.25 * Math.min(3, i.copsNear - 1)));
}

/** Points for simply driving: nothing for parking. */
export const drivePoints = (speedKmh: number, dt: number): number => (speedKmh < 30 ? 0 : dt * speedKmh * 0.16);

/** A cruiser that wrecks itself only pays a small flat bonus, and only to a driver who is actually fleeing. */
export const selfWreckPoints = (speedKmh: number, distance: number): number => (speedKmh > 30 && distance < 240 ? 150 : 0);

export function nearMissPoints(speedKmh: number, chain: number): number {
  return Math.round((40 + speedKmh * 0.6) * (1 + Math.min(9, chain - 1) * 0.25));
}

export interface RunStats {
  score: number;
  kills: number;
  nearMiss: number;
  nearChain: number;
  policeKO: number;
  driftBest: number;
  airBest: number;
  topSpeed: number;
  maxStars: number;
  escapes: number;
  checkpoints: number;
  buildings: number;
  cars: number;
  frenzies: number;
  powerups: number;
  survival: number;
  combo: number;
}
export const freshStats = (): RunStats => ({
  score: 0, kills: 0, nearMiss: 0, nearChain: 0, policeKO: 0, driftBest: 0, airBest: 0, topSpeed: 0, maxStars: 0, escapes: 0, checkpoints: 0,
  buildings: 0, cars: 0, frenzies: 0, powerups: 0, survival: 0, combo: 1,
});
