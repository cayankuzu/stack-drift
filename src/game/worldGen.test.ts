import { describe, expect, it } from 'vitest';
import { nextCameraMode } from './settings';
import {
  BLOCK_SIZE,
  DistrictType,
  evaluateRampApproach,
  generateCityCell,
  HALF_ROAD,
  resolveCircleRectCollision,
} from './worldGen';

describe('worldGen v4 destructible metropolis & directional ramp physics', () => {
  it('generates deterministic city blocks with destructible buildings, fountain, and living crowds', () => {
    const a = generateCityCell(0, 0);
    const b = generateCityCell(0, 0);
    expect(a).toEqual(b);
    expect(a.hasFountain).toBe(true);
    expect(a.fountainDestroyed).toBe(false);
    expect(a.livingSpawns.length).toBeGreaterThanOrEqual(10);
    expect(a.lamps.length).toBe(4);
    expect(a.trafficLights.length).toBe(2);
  });

  it('produces all 5 distinct city districts with destructible building HP', () => {
    const districts = new Set<DistrictType>();
    let totalBuildings = 0;
    for (let cx = -10; cx <= 10; cx += 2) {
      for (let cy = -10; cy <= 10; cy += 2) {
        const cell = generateCityCell(cx, cy);
        districts.add(cell.district);
        for (const b of cell.buildings) {
          totalBuildings++;
          expect(b.hp).toBeGreaterThanOrEqual(1);
          expect(b.destroyed).toBe(false);
        }
      }
    }
    expect(districts.has('downtown')).toBe(true);
    expect(districts.has('bazaar')).toBe(true);
    expect(districts.has('industrial')).toBe(true);
    expect(districts.has('park')).toBe(true);
    expect(districts.has('neonstrip')).toBe(true);
    expect(totalBuildings).toBeGreaterThan(20);
  });

  it('only launches from ramps when driving UP the front slope and blocks reverse approaches', () => {
    // Ramp facing +X (angle = 0)
    expect(evaluateRampApproach(220, 0, 0)).toBe('launch');
    // Driving into the tall back wall in reverse (-X) must BLOCK, never launch!
    expect(evaluateRampApproach(-220, 0, 0)).toBe('block');
    // Driving perpendicular / grazing sideways ignores
    expect(evaluateRampApproach(0, 200, 0)).toBe('ignore');
    // Ramp facing -Y (angle = -PI/2)
    expect(evaluateRampApproach(0, -240, -Math.PI / 2)).toBe('launch');
    expect(evaluateRampApproach(0, 240, -Math.PI / 2)).toBe('block');
  });

  it('keeps buildings off main roads and resolves collisions + camera cycling', () => {
    for (let cx = -3; cx <= 3; cx++) {
      for (let cy = -3; cy <= 3; cy++) {
        const cell = generateCityCell(cx, cy);
        const minValidX = cx * BLOCK_SIZE + HALF_ROAD;
        const maxValidX = (cx + 1) * BLOCK_SIZE - HALF_ROAD;
        for (const b of cell.buildings) {
          expect(b.x - b.halfW).toBeGreaterThanOrEqual(minValidX);
          expect(b.x + b.halfW).toBeLessThanOrEqual(maxValidX);
        }
      }
    }

    const hit = resolveCircleRectCollision(64, 100, 12, {
      id: 'b1',
      x: 100,
      y: 100,
      halfW: 30,
      halfH: 30,
      height: 80,
      hp: 2,
      maxHp: 2,
      destroyed: false,
      variant: 0,
      district: 'downtown',
      hasNeonSign: false,
      hasAwning: false,
    });
    expect(hit.hit).toBe(true);
    expect(hit.pushX).toBeLessThan(0);

    expect(nextCameraMode('isometric')).toBe('chase');
    expect(nextCameraMode('chase')).toBe('cockpit');
    expect(nextCameraMode('cockpit')).toBe('isometric');
  });
});
