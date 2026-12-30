// How every car pulls, stops, turns and slides, straight from the physics: npx esbuild tests/qa/cars.ts --bundle --platform=node | node
import { CARS } from '../../src/game/cars';
import { createCarState, stepCar, UNITS_PER_M, type CarState, type DriveInput } from '../../src/game/carPhysics';
import { turnWheel } from '../../src/game/driveFeel';

const dt = 1 / 60;
const still: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const rolling = (ms: number): CarState => Object.assign(createCarState(), { vx: ms * UNITS_PER_M, gear: 3 });
const cols = ['0-100', '0-200', '100-0m', 'viraj_g', 'asma', 'tepki_s', '20der_s', 'enAcik', 'topla_s', 'kayma_s', 'kayis_kmh', 'frenle_der'];
console.log('araba'.padEnd(16) + cols.map((c) => c.padStart(10)).join(''));
for (const car of CARS) {
  const step = (s: CarState, i: Partial<DriveInput>) => stepCar(car.physics, s, { ...still, ...i }, dt);
  let s = createCarState();
  let t = 0, t100 = 0, t200 = 0;
  while (t < 45 && !t200) { const v = step(s, { throttle: 1 }).speedMs; t += dt; if (!t100 && v > 27.78) t100 = t; if (v > 55.56) t200 = t; }
  s = rolling(27.78);
  for (let i = 0; i < 900 && Math.hypot(s.vx, s.vy) > 1; i++) step(s, { brake: 1 });
  const stop = s.x / UNITS_PER_M;
  // A hard corner at 90 km/h: side pull, how far the nose swings past where it settles, and how soon it answers
  s = rolling(25);
  const yaw: number[] = [];
  let wheel = 0;
  let g = 0;
  for (let i = 0; i < 150; i++) { wheel = turnWheel(wheel, 1, 90, car.physics.feel?.answer ?? 1, dt); step(s, { throttle: 0.5, steer: wheel }); yaw.push(s.yawRate); if (i > 90) g = Math.max(g, Math.abs(s.accelLat) / 9.81); }
  const over = Math.max(...yaw.slice(0, 60)) / yaw[149];
  const answer = yaw.findIndex((v) => v > yaw[149] * 0.63) * dt;
  // The same corner on the brakes: how much further the nose comes round in one second
  s = rolling(25);
  for (let i = 0; i < 60; i++) step(s, { brake: 0.5, steer: 1 });
  const tuck = s.angle * 57.3;
  // Handbrake flick at 72 km/h, held on the throttle, then hands off
  s = rolling(20);
  let peak = 0, t20 = 0, held = 0, v = 0;
  for (let i = 0; i < 240; i++) {
    v = step(s, { throttle: 1, steer: i < 30 ? 1 : 0.35, handbrake: i < 24 }).speedMs;
    const deg = Math.abs(s.beta) * 57.3;
    peak = Math.max(peak, deg);
    if (!t20 && deg > 20) t20 = (i + 1) * dt;
    if (deg > 12 && v > 6) held += dt;
  }
  let back = 0;
  for (; back < 4 && Math.abs(s.beta) * 57.3 > 4; back += dt) step(s, {});
  console.log(car.id.padEnd(16) + [t100, t200, stop, g, over, answer, t20, peak, back, held, v * 3.6, tuck].map((n) => n.toFixed(2).padStart(10)).join(''));
}
