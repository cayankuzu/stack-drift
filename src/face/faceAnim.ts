import type { DriverId } from '../game/drivers';
import { FacePose, NEUTRAL, PoseKey, POSE_KEYS } from './facePose';

export type FaceKind =
  | 'kill' | 'gore' | 'massacre' | 'kill-animal' | 'hurt' | 'crash' | 'explosion' | 'demolish' | 'police-kill' | 'wanted' | 'escaped'
  | 'reward' | 'heal' | 'smash' | 'airtime' | 'nitro' | 'drift-fail' | 'near-miss' | 'frenzy' | 'busted' | 'helicopter' | 'dead';

export interface FaceInput {
  phase: string;
  paused: boolean;
  speedKmh: number;
  driftAngle: number;
  airborne: boolean;
  nitroActive: boolean;
  braking: boolean;
  wantedStars: number;
  hp: number;
  maxHp: number;
  talking: boolean;
  frenzy: boolean;
}

type Mix = Partial<FacePose>;
/** A reaction is a sequence of muscle targets: reflex first, feeling second, settling last. */
interface Beat {
  d: number;
  to: Mix;
  /** Rhythmic motion added on top (laughing, sobbing, panting, chewing). */
  osc?: Array<[PoseKey, number, number]>;
  /** Uncontrolled tremble of the whole head. */
  shake?: number;
}

const r = (a: number, b: number) => a + Math.random() * (b - a);
const side = () => (Math.random() < 0.5 ? -1 : 1);

/** Resting face of each driver. */
const REST: Record<DriverId, Mix> = {
  butcher: { browIn: -0.45, smile: 0.12, part: 0.22, lidL: 0.72, lidR: 0.66, stain: 0.55, vein: 0.35, sweat: 0.45, pupil: 0.34 },
  rotskull: { browIn: -0.3, part: 0.35, jaw: 0.06, lidL: 1.0, stain: 0.45, vein: 0.5, pupil: 0.2 },
  psycho: { browIn: 0.1, lidL: 1.15, lidR: 1.02, part: 0.1, pupil: 0.12, vein: 0.4, stain: 0.3 },
  clown: { browIn: -0.35, browOut: 0.4, smile: 0.75, part: 0.3, lidL: 0.92, lidR: 0.92, pupil: 0.3, stain: 0.3, vein: 0.25 },
  plague: { lidL: 0.85, lidR: 0.85, stain: 0.4, pupil: 0.22, vein: 0.5 },
  revenant: { browIn: 0.35, jaw: 0.14, part: 0.4, lidL: 0.8, lidR: 0.62, pupil: 0.55, pale: 0.35, stain: 0.35, vein: 0.7 },
};

/** How much each driver enjoys it: 1 = ecstatic, 0 = numb. */
const JOY: Record<DriverId, number> = { butcher: 0.9, rotskull: 0.45, psycho: 1, clown: 1, plague: 0.35, revenant: 0.2 };

const flinch = (dir = side()): Beat => ({ d: 0.09, to: { lidL: 0.05, lidR: 0.1, browIn: -0.8, browOut: -0.5, pitch: 0.1, yaw: 0.14 * dir, part: 0.5, jaw: 0.02 } });

function script(kind: FaceKind, id: DriverId, power: number): Beat[] {
  const joy = JOY[id];
  const s = side();
  switch (kind) {
    case 'near-miss':
      return [
        { d: 0.1, to: { lidL: 1.45, lidR: 1.45, browIn: 0.7, browOut: 0.9, jaw: 0.16, gx: 0.95 * s, yaw: -0.12 * s, pupil: 0.1 } },
        { d: 0.35, to: { lidL: 1.35, lidR: 1.35, browIn: 0.5, jaw: 0.1, gx: -0.8 * s, yaw: 0.2 * s, puff: 0.2 } },
        { d: 0.7, to: { smile: 0.4 + joy * 0.5, part: 0.7, puff: 0, pupil: 0.8, lidL: 0.9, lidR: 0.9 }, osc: [['jaw', 0.05, 6]] },
      ];
    case 'kill':
      return [
        flinch(s),
        { d: 0.42, to: { lidL: 1.4, lidR: 1.35, pupil: 0.85, browIn: 0.35, browOut: 0.6, jaw: 0.12, part: 0.4, gx: 0.5 * s, gy: -0.45, pitch: 0.06 } },
        joy > 0.4
          ? { d: 1.1, to: { smile: 0.75 * joy, part: 0.75, browIn: -0.45, lidL: 0.75, lidR: 0.6, pupil: 0.75, gx: 0.1, gy: -0.1, roll: 0.1 * s, tongue: id === 'butcher' || id === 'psycho' ? 0.3 : 0 }, osc: [['jaw', 0.05, 3.2]] }
          : { d: 1.2, to: { smile: -0.4, jaw: 0.2, lidL: 0.7, lidR: 0.7, roll: 0.16 * s, gy: -0.3 } },
      ];
    case 'gore':
      return [
        flinch(s),
        { d: 0.35, to: { lidL: 1.45, lidR: 1.45, pupil: 1, jaw: 0.25, browOut: 0.8, browIn: 0.4, pitch: -0.06 }, shake: 0.4 },
        // slowly licks what landed on the lips
        { d: 0.55, to: { tongue: 0.75, tongueX: -1.1, jaw: 0.24, part: 0.5, lidL: 0.5, lidR: 0.42, smile: 0.35, roll: -0.1, gy: 0.35, pupil: 0.95 } },
        { d: 0.6, to: { tongue: 0.7, tongueX: 1.1, jaw: 0.24, part: 0.5, lidL: 0.42, lidR: 0.36, smile: 0.5, roll: 0.1, gy: 0.5 } },
        { d: 0.8, to: { tongue: 0, jaw: 0.02, puff: 0.2, smile: 0.2, lidL: 0.18, lidR: 0.18, pitch: -0.12 }, osc: [['jaw', 0.06, 2.4]] },
      ];
    case 'massacre':
      return [
        flinch(s),
        { d: 0.35, to: { lidL: 1.5, lidR: 1.5, pupil: 1, jaw: 0.45, browIn: 0.5, browOut: 1, vein: 1 }, shake: 0.8 },
        { d: 1.5, to: { jaw: 0.5, smile: 1, part: 1, pitch: -0.24, lidL: 0.3, lidR: 0.24, browIn: -0.4, browOut: 0.4, vein: 1, drool: 1 }, osc: [['jaw', 0.2, 5.4], ['pitch', 0.05, 5.4]], shake: 0.5 },
        // eyes roll back until only the whites show
        { d: 0.9, to: { gy: 1.75, lidL: 0.75, lidR: 0.7, jaw: 0.32, smile: 0.45, tongue: 0.8, tongueX: 0.4 * s, roll: 0.2 * s, vein: 1, drool: 1 }, shake: 1.2 },
        { d: 0.6, to: { gy: -0.1, lidL: 1.2, lidR: 1.1, jaw: 0.12, smile: 0.8, part: 0.9, pitch: 0.12, browIn: -0.8 } },
      ];
    case 'kill-animal':
      return [
        flinch(s),
        { d: 0.6, to: { browIn: 0.7, browOut: 0.2, lidL: 1.1, lidR: 1.1, jaw: 0.08, sneer: 0.3, gy: -0.7, pitch: 0.1 } },
        { d: 1, to: { sneer: 1, browIn: -0.3, smile: -0.25, part: 0.45, lidL: 0.6, lidR: 0.45, roll: 0.12 * s } },
      ];
    case 'hurt':
      return [
        { d: 0.1, to: { lidL: 0, lidR: 0, browIn: -1, browOut: -0.8, part: 1, sneer: 0.8, yaw: 0.28 * s, roll: 0.14 * s, vein: 0.8 }, shake: 1 },
        { d: 0.35 + power * 0.4, to: { lidL: 0.12, lidR: 0.3, browIn: 0.6, browOut: -0.6, part: 1, jaw: 0.08, smile: -0.5, yaw: 0.16 * s, vein: 0.9, sweat: 0.8 }, shake: 0.6 },
        { d: 0.7, to: { jaw: 0.14, part: 0.5, browIn: 0.45, lidL: 0.7, lidR: 0.55, smile: -0.3 }, osc: [['jaw', 0.07, 2.6]] },
      ];
    case 'crash':
      return [
        { d: 0.08, to: { pitch: 0.55, lidL: 0, lidR: 0, jaw: 0.35, browIn: -1, part: 1 }, shake: 2 },
        { d: 0.14, to: { pitch: -0.42, lidL: 0.4, lidR: 0.9, jaw: 0.6, roll: 0.25 * s, puff: 0.3 }, shake: 1.6 },
        // stunned: eyes drift apart, mouth hangs, blood strings
        { d: 0.9, to: { pitch: 0.08, roll: 0.22 * s, lidL: 0.5, lidR: 0.85, jaw: 0.34, smile: -0.35, browIn: 0.8, gx: 0.4 * s, gy: 0.4, drool: 1, tongue: 0.2 }, osc: [['roll', 0.07, 1.1], ['gx', 0.35, 0.9]] },
        { d: 0.7, to: { lidL: 0.08, lidR: 0.08, part: 1, browIn: -0.9, sneer: 0.7, vein: 1, roll: 0 }, shake: 0.9 },
        { d: 0.6, to: { lidL: 1.1, lidR: 0.8, jaw: 0.16, part: 0.8, browIn: -0.7 }, osc: [['jaw', 0.08, 3]] },
      ];
    case 'explosion':
      return [
        { d: 0.12, to: { lidL: 0, lidR: 0, browIn: -1, browOut: -0.7, pitch: 0.18, yaw: 0.25 * s, part: 0.9, sneer: 0.5 }, shake: 1.6 },
        { d: 0.4, to: { lidL: 1.5, lidR: 1.5, pupil: 0.04, jaw: 0.4, browIn: 0.6, browOut: 1, yaw: 0, pitch: -0.05 }, shake: 0.7 },
        { d: 0.8, to: { smile: 0.9 * joy, part: 0.9, jaw: 0.12, lidL: 1.1, lidR: 1.1, pupil: 0.12, browIn: -0.3 } },
      ];
    case 'demolish':
      return [
        { d: 0.5, to: { pitch: -0.26, gy: 0.75, lidL: 1.45, lidR: 1.45, jaw: 0.55, browIn: 0.7, browOut: 1, pupil: 0.15 }, shake: 0.5 },
        { d: 0.35, to: { pitch: 0.16, lidL: 0.1, lidR: 0.1, browIn: -0.8, part: 0.8, soot: 0.6 }, shake: 1.4 },
        { d: 1.1, to: { smile: 0.95, part: 1, jaw: 0.3, lidL: 1.2, lidR: 1.2, vein: 0.8 }, osc: [['jaw', 0.14, 4.6]] },
      ];
    case 'police-kill':
      return [
        { d: 0.25, to: { gx: 0.95 * s, yaw: 0.22 * s, lidL: 1.3, lidR: 1.3, browOut: 0.7, jaw: 0.08 } },
        { d: 0.35, to: { gx: 0.3 * s, lidL: 0.5, lidR: 0.4, sneer: 1, part: 0.5, browIn: -0.6, puff: 0.3 } },
        { d: 0.9, to: { smile: 0.8, sneer: 0.6, part: 0.9, pitch: -0.1, lidL: 0.55, lidR: 0.45 }, osc: [['jaw', 0.07, 4.4], ['pitch', 0.03, 4.4]] },
      ];
    case 'wanted':
      return [
        // checks the mirrors, freezes, swallows
        { d: 0.28, to: { gx: -1, gy: 0.35, lidL: 1.35, lidR: 1.35, browIn: 0.6, browOut: 0.7, jaw: 0.04, yaw: -0.1, sweat: 0.9 } },
        { d: 0.3, to: { gx: 1, gy: 0.35, lidL: 1.35, lidR: 1.35, browIn: 0.6, yaw: 0.12, sweat: 1 } },
        { d: 0.22, to: { gx: 0, jaw: 0.09, puff: 0.12, pitch: 0.07, lidL: 1.1, lidR: 1.1 } },
        { d: 0.7, to: { browIn: -0.85, sneer: 0.5, part: 0.6, jaw: 0, vein: 0.8, lidL: 0.75, lidR: 0.7, sweat: 0.9 }, shake: 0.25 },
      ];
    case 'helicopter':
      return [
        { d: 0.5, to: { pitch: -0.3, gy: 1, gx: 0.4 * s, lidL: 1.45, lidR: 1.45, browOut: 1, browIn: 0.7, jaw: 0.2, pupil: 0.04 } },
        { d: 0.5, to: { pitch: -0.12, lidL: 0.22, lidR: 0.18, browIn: -0.9, sneer: 0.6, part: 0.7, pupil: 0.04 } },
        { d: 0.6, to: { browIn: -0.8, part: 0.8, vein: 1, sweat: 1 }, shake: 0.4 },
      ];
    case 'escaped':
      return [
        { d: 0.5, to: { gx: 0.9 * s, gy: 0.3, lidL: 1.1, lidR: 1.1, jaw: 0.05 } },
        { d: 0.8, to: { puff: 0.9, lidL: 0.15, lidR: 0.15, browIn: 0.4, pitch: 0.08, jaw: 0.03, sweat: 0.6 } },
        { d: 0.9, to: { smile: 0.6, sneer: 0.5, lidL: 0.6, lidR: 0.55, part: 0.3 } },
      ];
    case 'busted':
      return [
        { d: 0.4, to: { lidL: 1.45, lidR: 1.45, browIn: 0.7, gx: -0.9, jaw: 0.2, sweat: 1 }, shake: 0.6 },
        { d: 0.5, to: { gx: 0.9, lidL: 1.45, lidR: 1.4, browIn: 0.7, jaw: 0.2, sweat: 1 }, shake: 0.8 },
        { d: 1.2, to: { jaw: 0.6, part: 1, browIn: -1, vein: 1, lidL: 0.6, lidR: 0.5, sneer: 0.8, drool: 1 }, osc: [['yaw', 0.22, 3.2]], shake: 1.2 },
        { d: 60, to: { browIn: 0.2, smile: 0.25, lidL: 0.62, lidR: 0.62, gx: 0, gy: 0, pitch: 0.12, jaw: 0, part: 0.1, pupil: 0.1 }, osc: [['pitch', 0.012, 0.35]] },
      ];
    case 'reward':
      return [
        { d: 0.2, to: { lidL: 1.2, lidR: 1.2, browOut: 0.7 } },
        { d: 0.6, to: { smile: 0.55, part: 0.4, lidL: 0.7, lidR: 0.7 } },
      ];
    case 'heal':
      return [
        { d: 0.5, to: { lidL: 0.05, lidR: 0.05, jaw: 0.2, browIn: 0.7, pitch: -0.18, vein: 0.9 }, shake: 0.5 },
        { d: 0.9, to: { puff: 0.4, lidL: 0.35, lidR: 0.35, smile: 0.35, jaw: 0.05, pitch: -0.05 } },
      ];
    case 'smash':
      return [
        { d: 0.08, to: { lidL: 0.2, lidR: 0.2, browIn: -0.6, part: 0.5, pitch: 0.05 } },
        { d: 0.35, to: { lidL: 1.05, lidR: 1.05, smile: 0.4 * joy, part: 0.5 } },
      ];
    case 'airtime':
      return [
        { d: 0.6, to: { lidL: 1.45, lidR: 1.45, browIn: 0.7, browOut: 1, gy: -0.8, jaw: 0.28, pitch: -0.12, puff: 0.2 } },
        { d: 0.6, to: { lidL: 1.2, lidR: 1.2, part: 1, jaw: 0.02, browIn: -0.3, gy: -0.6 } },
      ];
    case 'nitro':
      return [
        // skin is dragged back by the acceleration
        { d: 1.1, to: { pitch: -0.2, smile: 0.95, part: 1, jaw: 0.08, lidL: 0.42, lidR: 0.4, browOut: 0.7, vein: 1, puff: -0.4, drool: 0.8 }, osc: [['puff', 0.35, 9]], shake: 0.6 },
      ];
    case 'drift-fail':
      return [
        { d: 0.3, to: { lidL: 0.35, lidR: 0.3, browIn: -1, sneer: 0.9, part: 0.5 } },
        { d: 0.8, to: { part: 1, jaw: 0, browIn: -1, vein: 0.9, lidL: 0.8, lidR: 0.7, gx: 0.1 }, osc: [['yaw', 0.05, 2.4]], shake: 0.3 },
      ];
    case 'frenzy':
      return [
        { d: 0.35, to: { pitch: 0.22, lidL: 0.1, lidR: 0.1, browIn: -1, vein: 1, part: 0.6 }, shake: 1 },
        { d: 1.6, to: { pitch: -0.12, jaw: 0.85, part: 1, lidL: 1.5, lidR: 1.5, pupil: 0.02, browIn: -1, browOut: 0.6, vein: 1, drool: 1, tongue: 0.3 }, osc: [['jaw', 0.08, 13]], shake: 1.4 },
      ];
    case 'dead':
      return [
        { d: 0.12, to: { pitch: 0.4, lidL: 0, lidR: 0, jaw: 0.4, browIn: -1 }, shake: 2.2 },
        // chokes: tries to breathe through the blood
        { d: 1.5, to: { jaw: 0.42, lidL: 1.45, lidR: 1.3, pupil: 0.1, browIn: 0.95, gy: 0.4, pitch: -0.16, drool: 1, vein: 1, noseBleed: 1, blood: 0.6 }, osc: [['jaw', 0.16, 1.9], ['puff', 0.25, 1.9]], shake: 0.9 },
        { d: 1.3, to: { jaw: 0.24, lidL: 0.8, lidR: 0.5, pupil: 0.5, browIn: 0.5, gy: 0.1, gx: 0.3 * s, roll: 0.14 * s, pale: 0.6, noseBleed: 1, blood: 0.6 }, osc: [['jaw', 0.09, 0.9]], shake: 0.3 },
        { d: 60, to: { dead: 1, jaw: 0.36, lidL: 0.62, lidR: 0.4, pupil: 1, browIn: 0.1, browOut: 0, gy: 0.05, gx: 0.12 * s, roll: 0.3 * s, pitch: 0.2, pale: 1, part: 0.2, smile: -0.2, tongue: 0.16, noseBleed: 1, blood: 0.62, vein: 0.2 } },
      ];
  }
}

const STIFF: Partial<Record<PoseKey, number>> = { lidL: 1500, lidR: 1500, gx: 1300, gy: 1300, pupil: 70, vein: 40, pale: 6, tongue: 130, tongueX: 60, dead: 8, noseBleed: 5, blood: 60, soot: 60 };
const PRIORITY: Partial<Record<FaceKind, number>> = { dead: 10, busted: 9, frenzy: 8, massacre: 7, crash: 7, demolish: 6, gore: 6, helicopter: 6, explosion: 5, hurt: 5, kill: 4, 'police-kill': 4, wanted: 4, 'near-miss': 4 };

export class FaceAnimator {
  public time = Math.random() * 50;
  public readonly pose: FacePose = { ...NEUTRAL };
  private vel = Object.fromEntries(POSE_KEYS.map((k) => [k, 0])) as FacePose;
  private beats: Beat[] = [];
  private beatT = 0;
  private kind: FaceKind | null = null;
  private blinkAt = 1;
  private blinkT = 0;
  private gaze = { x: 0, y: 0, at: 0 };
  private tic = { at: 4, t: 0, kind: 0 };
  private still = 0;
  private lastSpeed = 0;
  private g = 0;
  // slow physical state of the face
  public blood = 0.08;
  public stain = 0;
  public wound = 0;
  public soot = 0;
  public nose = 0;

  constructor(public driverId: DriverId) {}

  public reset(driverId = this.driverId) {
    this.driverId = driverId;
    this.beats = [];
    this.kind = null;
    this.blood = 0.08;
    this.stain = this.wound = this.soot = this.nose = this.still = 0;
  }

  public react(kind: FaceKind, power = 1) {
    const cur = this.kind && this.beats.length ? (PRIORITY[this.kind] ?? 2) : 0;
    const next = PRIORITY[kind] ?? 2;
    const early = this.beats.length > 1;
    if (kind === 'kill' || kind === 'gore' || kind === 'massacre') {
      this.blood = Math.min(1, this.blood + (kind === 'kill' ? 0.16 : kind === 'gore' ? 0.3 : 0.45));
      this.stain = Math.min(1, this.stain + 0.1);
    } else if (kind === 'kill-animal') this.blood = Math.min(1, this.blood + 0.12);
    else if (kind === 'hurt' || kind === 'crash') {
      this.nose = Math.min(1, this.nose + 0.25 + power * 0.5);
      this.soot = Math.min(1, this.soot + 0.05);
    } else if (kind === 'explosion' || kind === 'demolish') this.soot = Math.min(1, this.soot + 0.35);
    else if (kind === 'heal') this.nose = this.soot = 0;
    if (cur > next && early) return;
    if (kind === this.kind && early && kind !== 'crash') return;
    this.kind = kind;
    this.beats = script(kind, this.driverId, power);
    this.beatT = 0;
  }

  public update(dt: number, i: FaceInput): FacePose {
    const t = (this.time += dt);
    const hpK = i.maxHp > 0 ? Math.max(0, i.hp / i.maxHp) : 1;
    const rest = REST[this.driverId];
    const target: FacePose = { ...NEUTRAL, ...rest };
    const playing = i.phase === 'playing';
    const dying = this.kind === 'dead' || this.kind === 'busted';

    // ── body: breath, gravity, engine vibration, inertia ──
    const fear = Math.max(0, 1 - hpK * 1.6);
    const effort = Math.min(1, i.speedKmh / 190);
    const rate = 1.1 + effort * 1.2 + fear * 2.4;
    const breath = Math.sin(t * rate * 2);
    target.pitch += breath * (0.012 + fear * 0.03);
    target.jaw += Math.max(0, breath) * (0.015 + fear * 0.11);
    target.part += fear * 0.5;
    target.sweat += fear * 0.8 + (i.wantedStars > 2 ? 0.35 : 0);
    target.pale += fear * 0.55;
    target.browIn += fear * 0.7;
    target.lidL -= fear * 0.18;
    target.lidR -= fear * 0.3;
    target.speed = effort;
    const accel = (i.speedKmh - this.lastSpeed) / Math.max(dt, 0.016);
    this.lastSpeed = i.speedKmh;
    this.g += (Math.max(-1, Math.min(1, accel / 190)) - this.g) * Math.min(1, dt * 7);
    if (playing) {
      target.pitch += this.g < 0 ? -this.g * 0.42 : -this.g * 0.1;
      const lean = Math.max(-1, Math.min(1, i.driftAngle / 55));
      target.roll += -lean * 0.24;
      target.yaw += lean * 0.2;
      target.gx += lean * 0.75;
      target.part += Math.abs(lean) * 0.35;
      if (i.airborne) Object.assign(target, { browOut: 0.8, lidL: 1.35, lidR: 1.35, gy: -0.6, jaw: target.jaw + 0.12 });
      if (i.nitroActive) {
        target.smile += 0.5;
        target.part += 0.7;
        target.pitch -= 0.12;
        target.vein = 0.9;
        target.puff += Math.sin(t * 40) * 0.12;
      }
      if (i.frenzy) {
        target.vein = 1;
        target.pupil = 0.02;
        target.browIn = -1;
        target.lidL = target.lidR = 1.35;
        target.part = 1;
        target.jaw += 0.12 + Math.sin(t * 9) * 0.05;
        target.drool = 1;
      }
    }

    // ── eyes: saccades, blinks and, when nothing happens, a long stare at the player ──
    this.still = !playing || i.speedKmh < 4 ? this.still + dt : 0;
    if (t > this.gaze.at) {
      const stare = this.still > 2.5;
      this.gaze = { x: stare ? 0 : r(-0.55, 0.55), y: stare ? 0 : r(-0.25, 0.2), at: t + (stare ? r(1.5, 4) : r(0.35, 1.6)) };
    }
    target.gx += this.gaze.x;
    target.gy += this.gaze.y;
    if (this.still > 5) {
      const k = Math.min(1, (this.still - 5) / 7);
      target.pitch += 0.13 * k;
      target.smile += k * (this.driverId === 'revenant' ? -0.3 : 0.45);
      target.lidL += 0.35 * k;
      target.lidR += 0.35 * k;
      target.pupil *= 1 - 0.7 * k;
    }
    if (t > this.blinkAt) {
      this.blinkT = 0.13;
      this.blinkAt = t + (this.driverId === 'psycho' || this.driverId === 'clown' ? r(4, 9) : r(1.6, 4.6));
    }

    // ── personal tics ──
    if (t > this.tic.at) this.tic = { at: t + r(3.5, 8), t: r(0.35, 1.3), kind: Math.random() < 0.5 ? 0 : 1 };
    if (this.tic.t > 0) {
      this.tic.t -= dt;
      const k = this.tic.kind;
      switch (this.driverId) {
        case 'butcher':
          if (k) Object.assign(target, { tongue: 0.45, tongueX: Math.sin(t * 4), jaw: 0.16 });
          else target.jaw += 0.07 + Math.sin(t * 13) * 0.07;
          break;
        case 'rotskull':
          target.jaw += Math.abs(Math.sin(t * 17)) * 0.16;
          break;
        case 'psycho':
          target.yaw += Math.sin(t * 31) * 0.1;
          target.lidR = k ? 0.1 + Math.abs(Math.sin(t * 24)) * 0.6 : target.lidR;
          target.smile += 0.5;
          break;
        case 'clown':
          target.smile = 1.1;
          target.roll += k ? 0.24 : -0.24;
          target.part = 0.9;
          break;
        case 'plague':
          target.pitch += Math.max(0, Math.sin(t * 15)) * 0.16;
          target.jaw = 1;
          target.lidL = target.lidR = 0.2;
          break;
        case 'revenant':
          target.roll += 0.3 * (k ? 1 : -1);
          target.jaw = 0.42;
          target.gy = 1.2;
          break;
      }
    }

    // ── lip sync while a line is on screen ──
    if (i.talking && !dying) {
      const syll = Math.max(0, Math.sin(t * 15) * 0.6 + Math.sin(t * 23.7) * 0.5);
      target.jaw += 0.03 + syll * 0.2;
      target.part += 0.25 + Math.sin(t * 11) * 0.2;
      target.smile += Math.sin(t * 6.3) * 0.15;
    }

    // ── reaction timeline overrides everything it mentions ──
    let shake = fear * 0.25 + (i.frenzy ? 0.8 : 0) + effort * 0.12;
    if (this.beats.length) {
      const b = this.beats[0];
      this.beatT += dt;
      for (const k in b.to) target[k as PoseKey] = b.to[k as PoseKey]!;
      for (const [k, amp, hz] of b.osc ?? []) target[k] += Math.sin(t * hz * Math.PI * 2) * amp;
      shake += b.shake ?? 0;
      if (this.beatT >= b.d) {
        this.beats.shift();
        this.beatT = 0;
        if (!this.beats.length) this.kind = null;
      }
    }
    if (this.blinkT > 0 && !dying) {
      this.blinkT -= dt;
      target.lidL = target.lidR = 0;
    }

    // ── injuries follow the car's health ──
    this.wound += (Math.max(0, 1 - hpK) - this.wound) * Math.min(1, dt * 1.5);
    this.blood = Math.max(0.06 + this.wound * 0.35, this.blood - dt * 0.02);
    this.nose = Math.max(this.wound > 0.6 ? 0.55 : 0, this.nose - dt * 0.07);
    this.soot = Math.max(0, this.soot - dt * 0.02);
    target.blood = Math.max(target.blood, this.blood);
    target.stain = Math.min(1, target.stain + this.stain);
    target.wound = this.wound;
    target.noseBleed = Math.max(target.noseBleed, this.nose);
    target.soot = Math.max(target.soot, this.soot);

    // ── muscles: damped springs, so every move overshoots and settles like flesh ──
    const step = Math.min(dt, 0.12);
    const sub = Math.max(1, Math.ceil(step / 0.012));
    const h = step / sub;
    for (const k of POSE_KEYS) {
      const st = STIFF[k] ?? 260;
      const c = Math.sqrt(st) * (k === 'yaw' || k === 'pitch' || k === 'roll' ? 1.25 : 1.7);
      let x = this.pose[k];
      let v = this.vel[k];
      for (let n = 0; n < sub; n++) {
        v += ((target[k] - x) * st - v * c) * h;
        x += v * h;
      }
      this.pose[k] = x;
      this.vel[k] = v;
    }
    const p = this.pose;
    p.lidL = Math.max(0, p.lidL);
    p.lidR = Math.max(0, p.lidR);
    p.jaw = Math.max(0, Math.min(1.05, p.jaw));
    p.part = Math.max(0, Math.min(1.2, p.part));
    p.smile = Math.max(-0.8, Math.min(1.15, p.smile));
    p.tongue = Math.max(0, Math.min(1, p.tongue));
    p.sweat = Math.min(1, p.sweat);
    this.shake = shake;
    return p;
  }

  private shake = 0;

  /** Pose with the high-frequency tremble applied; never fed back into the springs. */
  public shown(): FacePose {
    const a = this.shake * 0.016;
    if (a <= 0) return this.pose;
    const t = this.time;
    return { ...this.pose, yaw: this.pose.yaw + Math.sin(t * 71) * a, pitch: this.pose.pitch + Math.sin(t * 83 + 1) * a, roll: this.pose.roll + Math.sin(t * 59 + 2) * a };
  }
}
