// Real-time arcade-sim vehicle dynamics: responsive single-track ("bicycle") model
// with Pacejka-style tyre curves, longitudinal weight transfer, controllable drift
// stabilization, automatic gearbox, crisp handbrake kick-out, reverse and aero drag.
// Internally SI units (metres, kg, N); the game world uses UNITS_PER_M.

export const UNITS_PER_M = 5.9;
const G = 9.81;

/** The nature of a car, on top of its weight and power. 1 = the sports car everything is measured against. */
export interface CarFeel {
  /** How soon it answers the wheel. A lorry lags, a race car is there before you are. */
  answer: number;
  /** How wide it opens in a slide. */
  slide: number;
  /** How much the tail comes round when you brake into a corner. 0..1 */
  tuck: number;
  /** How far the body leans, dives and squats. */
  lean: number;
  /** Stiffness of the springs (Hz): soft boats wallow, race cars twitch. */
  spring: number;
}
export const PLAIN: CarFeel = { answer: 1, slide: 1, tuck: 0.5, lean: 1, spring: 2 };

export interface CarPhysicsSpec {
  massKg: number;
  /** Distance CG → front axle (m). */
  cgToFront: number;
  /** Distance CG → rear axle (m). */
  cgToRear: number;
  cgHeight: number;
  peakTorqueNm: number;
  peakRpm: number;
  redline: number;
  idleRpm: number;
  gears: number[];
  reverseRatio: number;
  finalDrive: number;
  wheelRadius: number;
  /** Drag coefficient × frontal area (m²). */
  cdA: number;
  /** Tyre friction coefficient on dry asphalt. */
  mu: number;
  /** Max road-wheel angle at standstill (rad). */
  steerLock: number;
  brakeG: number;
  drive: 'rwd' | 'awd';
  /** Rear grip multiplier while the handbrake is pulled. */
  handbrakeGrip: number;
  feel?: CarFeel;
}

export interface CarState {
  /** World position (game units) and velocity (units/s). */
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  /** rad/s, positive = angle increasing (right turn on screen). */
  yawRate: number;
  /** Current road-wheel angle (rad). */
  steer: number;
  gear: number; // -1 reverse, 1..n
  rpm: number;
  shiftTimer: number;
  /** Longitudinal acceleration (m/s²) used for weight transfer & body pitch. */
  accelLong: number;
  accelLat: number;
  wheelOmega: number;
  /** 0..1 smoothed handbrake (rear grip comes back progressively when Space is released). */
  hb: number;
  /** 0..1 drift state: started by the handbrake, then held with throttle + counter-steer. */
  drift: number;
  /** Body slip angle from the previous sub-step (rad), for drift damping. */
  beta: number;
}

export interface DriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1  (S/↓ — brakes, then reverses when stopped)
  steer: number; // -1..1 (right = +1)
  handbrake: boolean;
  nitro: boolean;
}

export interface StepReport {
  speedMs: number;
  forwardMs: number;
  lateralMs: number;
  rearSlipAngle: number;
  wheelspin: boolean;
  skidding: boolean;
  braking: boolean;
  reversing: boolean;
}

export function createCarState(x = 0, y = 0, angle = 0): CarState {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    yawRate: 0,
    steer: 0,
    gear: 1,
    rpm: 900,
    shiftTimer: 0,
    accelLong: 0,
    accelLat: 0,
    wheelOmega: 0,
    hb: 0,
    drift: 0,
    beta: 0,
  };
}

/** Simplified Pacejka "magic formula" — normalised lateral force for a slip angle (rad). */
export function tyreCurve(slip: number): number {
  // Road tyre: peaks near 7–8° of slip and keeps ~85% of its grip past the peak, so
  // a car at the limit understeers gently instead of snapping into a slide.
  const B = 18;
  const C = 1.35;
  const E = 0.1;
  const bx = B * slip;
  return Math.sin(C * Math.atan(bx - E * (bx - Math.atan(bx))));
}

function torqueAt(spec: CarPhysicsSpec, rpm: number): number {
  const r = Math.max(spec.idleRpm, rpm);
  let f: number;
  if (r < spec.peakRpm) {
    f = 0.68 + 0.32 * ((r - spec.idleRpm) / Math.max(1, spec.peakRpm - spec.idleRpm));
  } else {
    f = 1 - 0.24 * ((r - spec.peakRpm) / Math.max(1, spec.redline - spec.peakRpm));
  }
  if (rpm >= spec.redline) f *= 0.2; // rev limiter
  return spec.peakTorqueNm * Math.max(0, f);
}

export function rpmForSpeed(spec: CarPhysicsSpec, forwardMs: number, gear: number): number {
  const ratio = gear < 0 ? spec.reverseRatio : spec.gears[Math.max(0, gear - 1)];
  return (Math.abs(forwardMs) / spec.wheelRadius) * ratio * spec.finalDrive * (60 / (2 * Math.PI));
}

/** Slip angle at which the tyre curve peaks (rad). */
const PEAK_SLIP = 0.13;

/**
 * Speed-sensitive steering lock: full lock when slow, and at speed only as much
 * road-wheel angle as the tyres can turn into cornering force (the geometric angle
 * for a ~1.1 g corner plus the peak slip angle). More lock than that just scrubs
 * the front tyres, which is what made the car feel like it was sliding everywhere.
 */
export function steerLockAt(spec: CarPhysicsSpec, speedMs: number): number {
  const L = spec.cgToFront + spec.cgToRear;
  const v = Math.max(1, speedMs);
  return Math.min(spec.steerLock, (L * spec.mu * 1.18 * G * 1.1) / (v * v) + PEAK_SLIP);
}

/** Slight rear grip bias keeps cars naturally planted until you commit to a drift. */
const REAR_GRIP_BIAS = 1.15;

/**
 * Advance the car by dt seconds. Integrates in capped fixed sub-steps (≤ 1/120 s, max 4)
 * for rock-solid low-speed stability AND lightweight CPU usage on phones/tablets.
 */
export function stepCar(
  spec: CarPhysicsSpec,
  s: CarState,
  input: DriveInput,
  dt: number,
  gripScale = 1,
  airborne = false,
  assist = 0.65
): StepReport {
  const steps = Math.min(4, Math.max(1, Math.ceil(dt / (1 / 120))));
  const h = dt / steps;
  let report: StepReport = {
    speedMs: 0,
    forwardMs: 0,
    lateralMs: 0,
    rearSlipAngle: 0,
    wheelspin: false,
    skidding: false,
    braking: false,
    reversing: false,
  };
  for (let i = 0; i < steps; i++) {
    report = subStep(spec, s, input, h, gripScale, airborne, assist);
  }
  return report;
}

function subStep(
  spec: CarPhysicsSpec,
  s: CarState,
  input: DriveInput,
  dt: number,
  gripScale: number,
  airborne: boolean,
  assist: number
): StepReport {
  const m = spec.massKg;
  const a = spec.cgToFront;
  const b = spec.cgToRear;
  const L = a + b;
  const feel = spec.feel ?? PLAIN;
  // Helpers push with the strength made for a sports car; a sluggish car has more to turn around, so it answers later and swings longer
  const help = m * a * b;
  const inertia = help * Math.max(0.75, 2.1 - 1.1 * feel.answer);
  const c = Math.cos(s.angle);
  const sn = Math.sin(s.angle);

  // World → car frame (forward f = (c, sn); lateral right l = (-sn, c))
  const vxW = s.vx / UNITS_PER_M;
  const vyW = s.vy / UNITS_PER_M;
  let vf = vxW * c + vyW * sn;
  let vl = -vxW * sn + vyW * c;
  const speed = Math.hypot(vf, vl);

  // Handbrake (Space) is the only way into a drift. Its effect fades in fast and
  // fades out over ~0.3 s so releasing it never snaps the car.
  const hbWant = input.handbrake && !airborne ? 1 : 0;
  s.hb += Math.max(-dt * 3.2, Math.min(dt * 9, hbWant - s.hb));
  const hb = s.hb;

  // Body slip angle β: + when the nose points right of where the car is travelling.
  const beta = speed > 1.5 ? -Math.atan2(vl, Math.max(0.5, Math.abs(vf))) : 0;

  // ── Drift state. Space (handbrake) breaks the rear loose; after that the slide is held like
  // in a real car: throttle keeps the rear wheels spinning, counter-steer holds the angle, and
  // lifting off lets the tyres grip again and the car straightens.
  const fwdGear = s.gear > 0;
  const holding = s.drift > 0.4 && Math.abs(beta) > 0.06 && input.throttle > 0.3 && fwdGear;
  const driftWant = !airborne && speed > 5 && vf > 2 && ((input.handbrake && speed > 7) || holding) ? 1 : 0;
  s.drift += driftWant > s.drift ? Math.min(driftWant - s.drift, dt * 10) : -Math.min(s.drift - driftWant, dt * 2.2);
  const d = s.drift;

  // ── Steering rack: speed-limited lock; in a slide the wheels may go to full lock for
  // counter-steer, and an assist (weaker in Simulation) points them along the direction of travel.
  const rearSlipEst = Math.atan2(vl - b * s.yawRate, Math.abs(vf) + 1.5);
  const lockBase = steerLockAt(spec, speed);
  const counterSteer =
    input.steer !== 0 && Math.sign(input.steer) === Math.sign(rearSlipEst) && Math.abs(rearSlipEst) > 0.08;
  const lock = d > 0.1 ? lockBase + (spec.steerLock - lockBase) * d * (input.steer * beta < 0 ? 1 : 0.3) : counterSteer ? Math.min(spec.steerLock, lockBase + Math.abs(rearSlipEst)) : lockBase;
  const autoCounter = -beta * d * (0.6 + 0.35 * assist);
  const target = Math.max(-spec.steerLock, Math.min(spec.steerLock, input.steer * lock + autoCounter));
  const rate = 6.5 * Math.min(1.3, 0.35 + 0.65 * feel.answer); // rad/s at the road wheels
  const ds = target - s.steer;
  s.steer += Math.sign(ds) * Math.min(Math.abs(ds), rate * dt);

  // ── Gearbox / Brake-to-Reverse logic
  const reversing = s.gear < 0;
  let throttle = 0;
  let brake = 0;
  if (!reversing) {
    throttle = input.throttle;
    brake = input.brake;
    if (input.brake > 0.1 && input.throttle < 0.1 && vf < 1.2) s.gear = -1;
  } else {
    throttle = input.brake;
    brake = input.throttle;
    if (input.throttle > 0.1 && vf > -1.2) s.gear = 1;
  }

  // Stability control: cut power while the rear is stepping out (not while drifting on purpose)
  const escOn = hb < 0.05 && d < 0.05;
  if (escOn) {
    const slideAmt = Math.max(0, Math.abs(rearSlipEst) - 0.06);
    throttle *= Math.max(0.15, 1 - slideAmt * 7 * Math.min(1, assist + 0.5));
  }
  if (s.shiftTimer > 0) {
    s.shiftTimer -= dt;
    throttle *= 0.45;
  }

  // Auto shift (forward gears)
  if (s.gear > 0) {
    const rpmNow = rpmForSpeed(spec, vf, s.gear);
    if (rpmNow > spec.redline * 0.95 && s.gear < spec.gears.length && throttle > 0.2) {
      s.gear++;
      s.shiftTimer = 0.1;
    } else if (
      s.gear > 1 &&
      rpmForSpeed(spec, vf, s.gear - 1) < spec.redline * 0.72 &&
      (rpmNow < spec.peakRpm * 0.62 || (brake > 0.2 && rpmNow < spec.peakRpm))
    ) {
      s.gear--;
      s.shiftTimer = 0.07;
    }
  }

  // Engine RPM with launch clutch
  const ratio = s.gear < 0 ? spec.reverseRatio : spec.gears[s.gear - 1];
  const wheelRpm = rpmForSpeed(spec, vf, s.gear);
  const launchRpm = spec.idleRpm + throttle * (spec.peakRpm * 0.62);
  const targetRpm = Math.min(spec.redline + 150, Math.max(wheelRpm, launchRpm));
  s.rpm += (Math.max(spec.idleRpm, targetRpm) - s.rpm) * Math.min(1, dt * 14);

  const nitroMul = input.nitro ? 1.6 : 1;
  const driveDir = s.gear < 0 ? -1 : 1;
  const maxReverse = 14;
  let engineForce = (torqueAt(spec, s.rpm) * ratio * spec.finalDrive * 0.9 * throttle * nitroMul) / spec.wheelRadius;
  if (s.gear < 0 && vf < -maxReverse) engineForce = 0;

  // ── Weight transfer + a little downforce
  const downforce = 0.34 * speed * speed;
  let fzF = (m * G * b) / L - (spec.cgHeight / L) * m * s.accelLong + downforce * 0.5;
  let fzR = (m * G * a) / L + (spec.cgHeight / L) * m * s.accelLong + downforce * 0.5;
  fzF = Math.max(m * G * 0.16, fzF);
  fzR = Math.max(m * G * 0.16, fzR);
  const mu = spec.mu * gripScale * 1.18;

  // ── Longitudinal forces
  let fxR = 0;
  let fxF = 0;
  const rearShare = spec.drive === 'awd' ? 0.6 : 1;
  const driveF = engineForce * driveDir;
  fxR += driveF * rearShare;
  fxF += driveF * (1 - rearShare);

  // Braking into a corner takes weight off the rear: the nose tucks in and the tail helps to turn
  const tuck = speed > 9 && fwdGear ? feel.tuck * brake * Math.min(1, Math.abs(input.steer) * 1.4) * (1 - d) : 0;
  let rearGrip = mu * (REAR_GRIP_BIAS - 0.07 * tuck) * fzR;
  rearGrip *= 1 - (1 - spec.handbrakeGrip) * hb;
  const frontCap = mu * fzF;

  // Drifting on the throttle: spinning rear tyres trade side grip for drive (high slip ratio).
  const spin = fwdGear ? d * input.throttle * Math.min(1, 0.5 + driveF / Math.max(1, rearGrip)) : 0;

  // Traction control: keep the driven tyres just under their limit, and leave room
  // for cornering force (friction circle) so full throttle mid-corner doesn't spin the car.
  let wheelspin = false;
  const tcOn = hb < 0.05 && d < 0.05;
  const latUse = Math.min(0.92, Math.abs(s.accelLat) / (mu * G));
  const rearLimit = tcOn ? rearGrip * (0.95 + 0.05 * (1 - assist)) * Math.sqrt(1 - latUse * latUse) : rearGrip;
  if (Math.abs(fxR) > rearLimit) {
    wheelspin = !tcOn || speed < 3;
    fxR = Math.sign(fxR) * (tcOn ? rearLimit : rearGrip * (0.9 - 0.35 * spin));
  }
  if (spin > 0.2) wheelspin = true;
  if (Math.abs(fxF) > frontCap * 0.95) fxF = Math.sign(fxF) * frontCap * 0.95;

  // Brakes (64 / 36 bias) with ABS: never more than the tyres can take
  const brakeForce = brake * spec.brakeG * 1.15 * m * G;
  const vfSign = vf > 0.05 ? 1 : vf < -0.05 ? -1 : 0;
  let braking = false;
  if (brakeForce > 0 && vfSign !== 0) {
    braking = true;
    fxF -= vfSign * Math.min(brakeForce * 0.64, frontCap * 0.98);
    // Tyres that are busy turning get less brake at the back, as in any modern car: braking in a bend must not spin it
    const corner = tcOn ? Math.max(latUse, Math.min(0.92, Math.abs(input.steer) * Math.min(1, speed / 12))) : 0;
    fxR -= vfSign * Math.min(brakeForce * 0.36, rearGrip * 0.98 * Math.sqrt(1 - corner * corner));
  }
  // Handbrake drags the rear wheels (sliding tyres) — scrubs a little speed in a drift
  if (hb > 0.05 && vfSign !== 0) {
    fxR -= vfSign * rearGrip * 0.18 * hb;
    braking = input.handbrake;
  }

  // ── Lateral tyre forces (friction circle per axle)
  const eps = 1.0;
  const cd = Math.cos(s.steer);
  const sd = Math.sin(s.steer);
  const fvx = vf;
  const fvy = vl + a * s.yawRate;
  const wvx = fvx * cd + fvy * sd;
  const wvy = -fvx * sd + fvy * cd;
  const alphaF = Math.atan2(wvy, Math.abs(wvx) + eps);
  const frontLatCap = Math.max(frontCap * 0.5, Math.sqrt(Math.max(0, frontCap * frontCap - fxF * fxF)));
  const fyWheel = -frontLatCap * tyreCurve(alphaF);

  const alphaR = Math.atan2(vl - b * s.yawRate, Math.abs(vf) + eps);
  const rearLatCap =
    spin > 0
      ? rearGrip * (1 - 0.5 * spin) // slip-ratio model while sliding on power
      : Math.max(rearGrip * 0.3, Math.sqrt(Math.max(0, rearGrip * rearGrip - fxR * fxR)));
  const fyR = -rearLatCap * tyreCurve(alphaR);

  const frontFx = fxF * cd - fyWheel * sd;
  const frontFy = fxF * sd + fyWheel * cd;

  // ── Resistances
  const drag = spec.cdA * 0.56 * vf * Math.abs(vf);
  const rolling = 0.014 * m * G * Math.tanh(vf * 3) + 16 * vf;

  let fx = frontFx + fxR - drag - rolling;
  let fy = frontFy + fyR - spec.cdA * 0.85 * vl * Math.abs(vl);
  let torque = a * frontFy - b * fyR;

  const betaRate = (beta - s.beta) / dt;
  s.beta = beta;
  if (!airborne && speed > 3) {
    const desiredYaw = Math.max(
      -(mu * G * 1.05) / speed,
      Math.min((mu * G * 1.05) / speed, (vf * Math.tan(s.steer)) / L)
    );
    // Yaw stability: pull the yaw rate toward what the steering asks for and the tyres
    // can deliver. Always on (the car never slides out by itself); fades out while
    // the handbrake is held so Space drifts are free.
    const k = (3 + 3 * assist) * (1 - Math.max(hb, d)) * (1 + 1.4 * brake);
    torque -= (s.yawRate - desiredYaw * (1 + 0.22 * tuck)) * help * k;
    if (hb > 0.3 && Math.abs(input.steer) > 0.1 && vf > 5 && Math.abs(beta) < 0.3) {
      // Handbrake + steering: the locked rear swings the tail out (weight shifts onto the nose)
      torque += input.steer * help * 0.9 * hb;
    }
    if (d > 0.05 && vf > 3) {
      // Holding the slide: throttle pushes the angle out (spinning rears), steering into the
      // corner deepens it, counter-steer closes it. This "drift balance" stands in for the
      // throttle/steering finesse a driver feels through the seat; less of it in Simulation.
      const sgn = Math.abs(beta) > 0.03 ? Math.sign(beta) : Math.sign(input.steer) || 1;
      const into = input.steer * sgn;
      const wantAbs = Math.max(0.06, Math.min(0.78, (0.18 + 0.3 * input.throttle + 0.2 * into) * feel.slide));
      const ea = 0.45 + 0.55 * assist;
      torque += ((sgn * wantAbs - beta) * 7 - betaRate * 3.5) * help * ea * d;
    }
    // Anti-spin: past ~50° of body slip the car is pulled back (a drift, not a pirouette)
    const over = Math.abs(beta) - (0.82 + 0.12 * (1 - assist));
    if (over > 0 && vf > 2) torque -= Math.sign(beta) * over * inertia * 22;
  }

  if (airborne) {
    fx = -drag;
    fy = 0;
    torque = 0;
  }

  const axBody = fx / m;
  const ayBody = fy / m;
  vf += (axBody + s.yawRate * vl) * dt;
  vl += (ayBody - s.yawRate * vf) * dt;
  s.yawRate += (torque / inertia) * dt;
  if (airborne) s.yawRate *= Math.pow(0.5, dt);

  // Settle completely at a standstill (no creeping)
  if (throttle < 0.02 && Math.abs(vf) < 0.28 && Math.abs(vl) < 0.28 && brake + hb > 0) {
    vf = 0;
    vl = 0;
    s.yawRate *= 0.45;
  }
  if (!airborne && speed < 2.8 && throttle < 0.02) {
    const kin = (vf * Math.tan(s.steer)) / L;
    s.yawRate += (kin - s.yawRate) * Math.min(1, dt * 12);
  }

  s.accelLong += (axBody - s.accelLong) * Math.min(1, dt * 8);
  s.accelLat += (ayBody - s.accelLat) * Math.min(1, dt * 8);
  s.angle += s.yawRate * dt;

  const c2 = Math.cos(s.angle);
  const s2 = Math.sin(s.angle);
  s.vx = (vf * c2 - vl * s2) * UNITS_PER_M;
  s.vy = (vf * s2 + vl * c2) * UNITS_PER_M;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.wheelOmega = wheelspin
    ? (s.rpm / (ratio * spec.finalDrive)) * ((2 * Math.PI) / 60) * driveDir
    : hb > 0.5 && Math.abs(vf) > 2
      ? 0
      : vf / spec.wheelRadius;

  const skidding =
    !airborne &&
    (Math.abs(alphaR) > 0.16 || Math.abs(alphaF) > 0.24 || (input.handbrake && Math.abs(vf) > 3)) &&
    speed > 4;
  return {
    speedMs: Math.hypot(vf, vl),
    forwardMs: vf,
    lateralMs: vl,
    rearSlipAngle: alphaR,
    wheelspin: wheelspin && !airborne && throttle > 0.3,
    skidding,
    braking: braking && Math.abs(vf) > 0.5,
    reversing: s.gear < 0,
  };
}
