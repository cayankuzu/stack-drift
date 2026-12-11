import { describe, expect, it } from 'vitest';
import { calculateCrashArmorDamage, calculateVehicleCollisionDamage, evaluateBuildingImpact } from './buildingPhysics';
import { UNITS_PER_M } from './carPhysics';
import { obbContact, rectObb, resolveContact, type Body } from './collision2d';
import type { BuildingRect } from './worldGen';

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

describe('buildingPhysics: solid push-out, two-stage shatter & reliable armor damage', () => {
  const makeBuilding = (hp = 120): BuildingRect => ({
    id: 'b_test',
    x: 100,
    y: 0,
    halfW: 40,
    halfH: 40,
    height: 110,
    hp,
    maxHp: hp,
    destroyed: false,
    variant: 0,
    district: 'downtown',
    hasNeonSign: false,
    hasAwning: false,
  });

  it('solidly pushes car completely OUTSIDE an intact building on low/medium speed hit, cracks building HP, and drops armor HP', () => {
    const b = makeBuilding(140);
    // Car nose penetrating 2 units into the building face at 14 m/s (~50 km/h)
    const car = body(48, 0, 14 * UNITS_PER_M, 0, 1450);
    const obb = { x: car.x, y: car.y, angle: 0, hl: 13.5, hw: 6.2 };
    const res = evaluateBuildingImpact(car, obb, b, { massKg: 1450, heavy: false, hasSpikes: false, nitroActive: false });
    expect(res.hit).toBe(true);
    expect(res.demolished).toBe(false);
    expect(b.hp).toBeLessThan(140);
    expect(res.armorDmg).toBeGreaterThan(0);
    // Car is pushed completely outside building box (zero phasing!)
    expect(car.vx).toBeLessThanOrEqual(0);
    const afterObb = { x: car.x, y: car.y, angle: 0, hl: 13.5, hw: 6.2 };
    expect(obbContact(afterObb, rectObb(b.x, b.y, b.halfW + 0.8, b.halfH + 0.8))).toBeNull();
  });

  it('instantly demolishes a building on high-speed ram with physical momentum drag and armor damage', () => {
    const b = makeBuilding(140);
    // High-speed 36 m/s (~130 km/h) ram into skyscraper
    const car = body(48, 0, 36 * UNITS_PER_M, 0, 1500);
    const obb = { x: car.x, y: car.y, angle: 0, hl: 13.5, hw: 6.2 };
    const res = evaluateBuildingImpact(car, obb, b, { massKg: 1500, heavy: false, hasSpikes: false, nitroActive: false });
    expect(res.hit).toBe(true);
    expect(res.demolished).toBe(true);
    expect(b.hp).toBe(0);
    // Physical drag slows car cleanly (feels heavy, not ghosted air)
    expect(car.vx).toBeGreaterThan(0);
    expect(car.vx).toBeLessThan(36 * UNITS_PER_M * 0.7);
    expect(res.armorDmg).toBeGreaterThan(0);
  });

  it('takes zero armor damage when rammed by others (fault < 0.45), and real armor damage when WE crash into cars/walls', () => {
    const wallDmg = calculateCrashArmorDamage(16 * UNITS_PER_M, false, false, false);
    const nitroWallDmg = calculateCrashArmorDamage(16 * UNITS_PER_M, false, false, true);
    expect(wallDmg).toBeGreaterThan(8);
    // Nitro reduces crash damage without granting 100% god-mode
    expect(nitroWallDmg).toBeGreaterThan(0);
    expect(nitroWallDmg).toBeLessThan(wallDmg);

    // Someone else (police or traffic) ramming/rear-ending the player (fault < 0.45) -> ZERO HP damage!
    expect(calculateVehicleCollisionDamage(18 * UNITS_PER_M, 0, false, false, false, true)).toBe(0);
    expect(calculateVehicleCollisionDamage(18 * UNITS_PER_M, 0.35, false, false, false, false)).toBe(0);

    // Player actively ramming into another vehicle at speed (fault >= 0.45) -> REAL HP damage!
    const playerRamDmg = calculateVehicleCollisionDamage(16 * UNITS_PER_M, 0.9, false, false, false, true);
    expect(playerRamDmg).toBeGreaterThan(5);
  });
});
