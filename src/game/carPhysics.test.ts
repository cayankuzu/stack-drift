import { describe, expect, it } from 'vitest';
import { CARS } from './cars';
import { createCarState, DriveInput, steerLockAt, stepCar, UNITS_PER_M } from './carPhysics';

const idle: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const run = (secs: number, input: DriveInput, spec = CARS[0].physics, s = createCarState()) => {
  for (let t = 0; t < secs; t += 1 / 60) stepCar(spec, s, input, 1 / 60);
  return s;
};
const kmh = (s: ReturnType<typeof createCarState>) => (Math.hypot(s.vx, s.vy) / UNITS_PER_M) * 3.6;

describe('car physics', () => {
  it('stays still without input', () => {
    const s = run(3, idle);
    expect(kmh(s)).toBeLessThan(0.5);
  });

  it('accelerates realistically and shifts gears', () => {
    for (const car of CARS) {
      const s = run(6, { ...idle, throttle: 1 }, car.physics);
      expect(kmh(s)).toBeGreaterThan(70);
      expect(kmh(s)).toBeLessThan(220);
      expect(s.gear).toBeGreaterThan(1);
      expect(Number.isFinite(s.x)).toBe(true);
    }
  });

  it('brakes to a stop, then reverses when S is held', () => {
    const s = run(4, { ...idle, throttle: 1 });
    run(5, { ...idle, brake: 1 }, CARS[0].physics, s);
    expect(s.gear).toBe(-1);
    const fwd = s.vx * Math.cos(s.angle) + s.vy * Math.sin(s.angle);
    expect(fwd).toBeLessThan(-1);
  });

  it('drives straight when no steering is applied', () => {
    const s = run(5, { ...idle, throttle: 1 });
    expect(Math.abs(s.angle)).toBeLessThan(1e-6);
    expect(Math.abs(s.y)).toBeLessThan(1e-3);
  });

  it('turns right with right steering and settles when released', () => {
    const s = run(3, { ...idle, throttle: 0.6 });
    run(1, { ...idle, throttle: 0.4, steer: 1 }, CARS[0].physics, s);
    expect(s.angle).toBeGreaterThan(0.3);
    run(2, { ...idle, throttle: 0.4 }, CARS[0].physics, s);
    expect(Math.abs(s.yawRate)).toBeLessThan(0.2);
  });

  it('limits steering lock at speed to what the tyres can use', () => {
    for (const car of CARS) {
      expect(steerLockAt(car.physics, 2)).toBeCloseTo(car.physics.steerLock);
      const hi = steerLockAt(car.physics, 36);
      expect(hi).toBeGreaterThan(0.12);
      expect(hi).toBeLessThan(0.2);
    }
  });

  const bodySlipDeg = (s: ReturnType<typeof createCarState>) =>
    Math.abs(Math.atan2(-s.vx * Math.sin(s.angle) + s.vy * Math.cos(s.angle), s.vx * Math.cos(s.angle) + s.vy * Math.sin(s.angle))) * (180 / Math.PI);

  it('does not slide or drift without the handbrake, even with no assists', () => {
    for (const car of CARS) {
      for (const assist of [0, 0.6, 1]) {
        const s = createCarState();
        s.vx = (110 / 3.6) * UNITS_PER_M;
        let worst = 0;
        for (let t = 0; t < 2.5; t += 1 / 60) {
          stepCar(car.physics, s, { ...idle, throttle: 1, steer: t < 1.5 ? 1 : -1 }, 1 / 60, 1, false, assist);
          worst = Math.max(worst, bodySlipDeg(s));
        }
        expect(worst).toBeLessThan(8);
      }
    }
  });

  it('starts a drift with the handbrake, holds it on the throttle and straightens up on lift-off', () => {
    const s = run(2.5, { ...idle, throttle: 1 });
    let peak = 0;
    for (let t = 0; t < 0.35; t += 1 / 60) {
      stepCar(CARS[0].physics, s, { ...idle, throttle: 1, steer: 1, handbrake: true }, 1 / 60, 1, false, 0.6);
      peak = Math.max(peak, bodySlipDeg(s));
    }
    // Space released: throttle + a little steering keeps it sideways
    let minHeld = 90;
    for (let t = 0; t < 2.5; t += 1 / 60) {
      stepCar(CARS[0].physics, s, { ...idle, throttle: 1, steer: 0.3 }, 1 / 60, 1, false, 0.6);
      peak = Math.max(peak, bodySlipDeg(s));
      if (t > 1) minHeld = Math.min(minHeld, bodySlipDeg(s));
    }
    expect(peak).toBeLessThan(70);
    expect(minHeld).toBeGreaterThan(15);
    expect(kmh(s)).toBeGreaterThan(40);
    // Lift off: the rear grips again
    for (let t = 0; t < 1.2; t += 1 / 60) stepCar(CARS[0].physics, s, { ...idle }, 1 / 60, 1, false, 0.6);
    expect(bodySlipDeg(s)).toBeLessThan(3);
  });
});
