import { describe, expect, it } from 'vitest';
import { COMBO_MAX, ComboMeter, drivePoints, FRENZY_SECONDS, nearMissPoints, RageMeter, selfWreckPoints, stepBust } from './rules';

const cop = { speedKmh: 0, stars: 2, copsNear: 1, immune: false };
const bustAfter = (sec: number, i = cop, from = 0) => {
  let v = from;
  for (let t = 0; t < sec; t += 1 / 60) v = stepBust(v, 1 / 60, i);
  return v;
};

describe('combo', () => {
  it('climbs one step at a time and gets harder', () => {
    const c = new ComboMeter();
    let hits = 0;
    const need: number[] = [];
    while (c.level < COMBO_MAX) {
      const l = c.level;
      hits = 0;
      while (c.level === l) c.add(1), hits++;
      expect(c.level).toBe(l + 1);
      need.push(hits);
    }
    expect(need[need.length - 1]).toBeGreaterThan(need[0]);
    c.add(50);
    expect(c.level).toBe(COMBO_MAX);
  });
  it('breaks when nothing happens but remembers the best', () => {
    const c = new ComboMeter();
    c.add(6);
    const top = c.level;
    expect(top).toBeGreaterThan(1);
    expect(c.tick(3)).toBe(false);
    expect(c.tick(1)).toBe(true);
    expect([c.level, c.best]).toEqual([1, top]);
    expect(c.tick(1)).toBe(false);
  });
});

describe('rage', () => {
  it('bursts once when full and ends on time', () => {
    const r = new RageMeter();
    expect(r.add(0.6)).toBe(false);
    expect(r.add(0.6)).toBe(true);
    expect(r.add(5)).toBe(false);
    expect(r.tick(FRENZY_SECONDS - 0.1)).toBe(false);
    expect(r.tick(0.2)).toBe(true);
    expect([r.value, r.frenzy]).toEqual([0, 0]);
  });
  it('cools down when you play safe', () => {
    const r = new RageMeter();
    r.add(0.5);
    r.tick(10);
    expect(r.value).toBeLessThan(0.5);
    r.tick(1000);
    expect(r.value).toBe(0);
  });
});

describe('arrest', () => {
  it('takes three to four seconds next to one cop, less with more', () => {
    expect(bustAfter(3)).toBeLessThan(1);
    expect(bustAfter(3.6)).toBe(1);
    expect(bustAfter(2.4, { ...cop, copsNear: 4 })).toBe(1);
  });
  it('never happens while moving, unwanted, alone or immune', () => {
    for (const i of [{ ...cop, speedKmh: 40 }, { ...cop, stars: 0 }, { ...cop, copsNear: 0 }, { ...cop, immune: true }]) expect(bustAfter(10, i)).toBe(0);
  });
  it('lets go quickly once you drive off', () => {
    expect(bustAfter(1.2, { ...cop, speedKmh: 60 }, 0.95)).toBe(0);
  });
});

describe('points', () => {
  it('pays nothing for parking', () => {
    expect(drivePoints(0, 60)).toBe(0);
    expect(drivePoints(29, 60)).toBe(0);
    expect(drivePoints(150, 1)).toBeGreaterThan(0);
    expect(selfWreckPoints(0, 10)).toBe(0);
    expect(selfWreckPoints(90, 500)).toBe(0);
    expect(selfWreckPoints(90, 100)).toBe(150);
  });
  it('rewards speed and chains of near misses, up to a cap', () => {
    expect(nearMissPoints(200, 1)).toBeGreaterThan(nearMissPoints(80, 1));
    expect(nearMissPoints(100, 3)).toBeGreaterThan(nearMissPoints(100, 1));
    expect(nearMissPoints(100, 50)).toBe(nearMissPoints(100, 10));
  });
});
