import { describe, expect, it } from 'vitest';
import { obbContact, rectObb, resolveContact, type Body } from './collision2d';

const body = (x: number, y: number, vx: number, vy: number, mass: number, inertia = mass * 60): Body => ({ x, y, vx, vy, w: 0, mass, inertia });

describe('collision2d', () => {
  it('detects overlap with a normal pointing from A to B', () => {
    const c = obbContact({ x: 0, y: 0, angle: 0, hl: 13, hw: 6 }, { x: 24, y: 0, angle: 0, hl: 13, hw: 6 });
    expect(c).not.toBeNull();
    expect(c!.nx).toBeCloseTo(1);
    expect(c!.depth).toBeCloseTo(2);
    expect(obbContact({ x: 0, y: 0, angle: 0, hl: 13, hw: 6 }, { x: 0, y: 13, angle: 0, hl: 13, hw: 6 })).toBeNull();
  });

  it('does not touch a car driving alongside in the next lane', () => {
    // Old circle test (radius 12.5 + 9) would have registered this as a hit and dragged the player.
    expect(obbContact({ x: 0, y: 0, angle: 0, hl: 13.3, hw: 5.8 }, { x: 4, y: 14, angle: 0, hl: 13.5, hw: 6.6 })).toBeNull();
  });

  it('head-on equal masses exchange momentum and do not spin', () => {
    const a = body(0, 0, 100, 0, 1400);
    const b = body(25, 0, -100, 0, 1400);
    const c = obbContact({ x: 0, y: 0, angle: 0, hl: 13, hw: 6 }, { x: 25, y: 0, angle: 0, hl: 13, hw: 6 })!;
    const r = resolveContact(a, b, c, 0.2, 0.3);
    expect(r.closing).toBeCloseTo(200);
    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(a.vx + b.vx).toBeCloseTo(0, 3); // momentum conserved
    expect(Math.abs(a.w)).toBeLessThan(1e-6);
  });

  it('a light car bouncing off a bus barely moves the bus', () => {
    const car = body(0, 0, 150, 0, 1400);
    const bus = body(40, 0, 0, 0, 12000);
    const c = obbContact({ x: 0, y: 0, angle: 0, hl: 13, hw: 6 }, { x: 40, y: 0, angle: 0, hl: 32, hw: 9 })!;
    resolveContact(car, bus, c);
    expect(bus.vx).toBeLessThan(40);
    expect(car.vx).toBeLessThan(20);
  });

  it('a wall stops the normal component but keeps most of a glancing slide', () => {
    const car = body(0, 0, 200, 40, 1400);
    const wall = { ...body(0, 0, 0, 0, Infinity, Infinity) };
    const c = obbContact({ x: 0, y: 0, angle: 0, hl: 13, hw: 6 }, rectObb(0, 50, 100, 45))!;
    expect(c.ny).toBeCloseTo(1);
    resolveContact(car, wall, c, 0.15, 0.3);
    expect(car.vy).toBeLessThanOrEqual(0);
    expect(car.vx).toBeGreaterThan(150);
  });

  it('separating bodies only get un-overlapped', () => {
    const a = body(0, 0, -50, 0, 1400);
    const b = body(24, 0, 50, 0, 1400);
    const c = obbContact({ x: 0, y: 0, angle: 0, hl: 13, hw: 6 }, { x: 24, y: 0, angle: 0, hl: 13, hw: 6 })!;
    const r = resolveContact(a, b, c);
    expect(r.closing).toBe(0);
    expect(a.vx).toBe(-50);
    expect(b.x - a.x).toBeGreaterThan(25.5);
  });
});
