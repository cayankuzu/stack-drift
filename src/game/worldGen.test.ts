import { describe, expect, it } from 'vitest';
import { nextCameraMode } from './settings';
import {
  BLOCK_SIZE,
  DistrictType,
  evaluateRampApproach,
  generateCityCell,
  getTerrainHeight,
  getTerrainSlope,
  HALF_ROAD,
  RAMP_CREST,
  RAMP_H,
  RAMP_HL,
  rampDeckHeightLocal,
  resolveCircleRectCollision,
} from './worldGen';

describe('worldGen: endless rolling hills, 6 districts, 100% destructible buildings & 4-sided ramps', () => {
  it('generates deterministic city blocks with destructible buildings and massive human-only crowds', () => {
    const a = generateCityCell(0, 0);
    const b = generateCityCell(0, 0);
    expect(a).toEqual(b);
    expect(a.hasFountain).toBe(true);
    expect(a.fountainDestroyed).toBe(false);
    // Massive packed human crowds + street groups (topluluklar) — 100+ humans per cell, ZERO animals!
    expect(a.livingSpawns.length).toBeGreaterThanOrEqual(95);
    expect(a.livingSpawns.every((lv) => lv.kind === 'human')).toBe(true);
    expect(a.livingSpawns.filter((lv) => lv.idle).length).toBeGreaterThanOrEqual(45);
    expect(a.medkits.length).toBeGreaterThanOrEqual(2);
    expect(a.lamps.length).toBe(4);
    expect(a.trafficLights.length).toBe(2);
  });

  it('produces all 6 distinct non-repetitive districts with 100% destructible building HP, dense repair points & ZERO animals', () => {
    const districts = new Set<DistrictType>();
    const species = new Set<string>();
    let totalBuildings = 0;
    let totalMedkits = 0;
    let cellCount = 0;
    for (let cx = -12; cx <= 12; cx += 2) {
      for (let cy = -12; cy <= 12; cy += 2) {
        cellCount++;
        const cell = generateCityCell(cx, cy);
        districts.add(cell.district);
        expect(cell.medkits.length).toBeGreaterThanOrEqual(1);
        totalMedkits += cell.medkits.length;
        for (const b of cell.buildings) {
          totalBuildings++;
          expect(b.hp).toBeGreaterThanOrEqual(1);
          expect(b.maxHp).toBeGreaterThanOrEqual(b.hp);
          expect(b.destroyed).toBe(false);
        }
        for (const lv of cell.livingSpawns) species.add(lv.kind);
      }
    }
    expect(totalMedkits / cellCount).toBeGreaterThanOrEqual(1.5);
    expect(districts.has('downtown')).toBe(true);
    expect(districts.has('industrial')).toBe(true);
    expect(districts.has('farm')).toBe(true);
    expect(districts.has('overpass')).toBe(true);
    expect(districts.has('plaza')).toBe(true);
    expect(districts.has('neonstrip')).toBe(true);
    expect(totalBuildings).toBeGreaterThan(30);
    expect(Array.from(species)).toEqual(['human']);
  });

  it('supports 4-SIDED launch ramps driveable cleanly from ALL 4 sides (+X, -X, +Y, -Y)', () => {
    // Approach from all 4 cardinal directions on axis-aligned ramp (angle = 0)
    expect(evaluateRampApproach(220, 0, 0)).toBe('launch');   // +X
    expect(evaluateRampApproach(-220, 0, 0)).toBe('launch');  // -X
    expect(evaluateRampApproach(0, 220, 0)).toBe('launch');   // +Y
    expect(evaluateRampApproach(0, -220, 0)).toBe('launch');  // -Y

    // Approach from all 4 directions on rotated ramp (angle = PI/4)
    const d = 180;
    expect(evaluateRampApproach(d, d, Math.PI / 4)).toBe('launch');
    expect(evaluateRampApproach(-d, -d, Math.PI / 4)).toBe('launch');
    expect(evaluateRampApproach(-d, d, Math.PI / 4)).toBe('launch');
    expect(evaluateRampApproach(d, -d, Math.PI / 4)).toBe('launch');

    // Too slow does not launch
    expect(evaluateRampApproach(20, 0, 0)).toBe('ignore');

    // Symmetric 4-sided ramp deck profile across all 4 quadrants
    expect(rampDeckHeightLocal(0, 0)).toBe(RAMP_H);
    expect(rampDeckHeightLocal(RAMP_CREST, 0)).toBe(RAMP_H);
    expect(rampDeckHeightLocal(0, -RAMP_CREST)).toBe(RAMP_H);
    const mid = (RAMP_CREST + RAMP_HL) / 2;
    const hPosX = rampDeckHeightLocal(mid, 0);
    const hNegX = rampDeckHeightLocal(-mid, 0);
    const hPosY = rampDeckHeightLocal(0, mid);
    const hNegY = rampDeckHeightLocal(0, -mid);
    expect(hPosX).toBeCloseTo(RAMP_H * 0.5, 5);
    expect(hNegX).toBeCloseTo(hPosX, 5);
    expect(hPosY).toBeCloseTo(hPosX, 5);
    expect(hNegY).toBeCloseTo(hPosX, 5);
    expect(rampDeckHeightLocal(RAMP_HL + 1, 0)).toBe(0);
    expect(rampDeckHeightLocal(0, -(RAMP_HL + 1))).toBe(0);
  });

  it('produces smooth continuous rolling hills outside the flat spawn area', () => {
    expect(getTerrainHeight(BLOCK_SIZE * 0.5, 0)).toBe(0);
    let minH = Infinity;
    let maxH = -Infinity;
    let maxSlope = 0;
    for (let x = -1800; x <= 1800; x += 150) {
      for (let y = -1800; y <= 1800; y += 150) {
        const h = getTerrainHeight(x, y);
        minH = Math.min(minH, h);
        maxH = Math.max(maxH, h);
        const sl = getTerrainSlope(x, y);
        maxSlope = Math.max(maxSlope, Math.hypot(sl.dhdx, sl.dhdy));
      }
    }
    expect(maxH - minH).toBeGreaterThan(25);
    expect(maxSlope).toBeGreaterThan(0.03);
    expect(maxSlope).toBeLessThan(0.5);
  });

  it('keeps buildings off wide main roads and resolves collisions + camera cycling', () => {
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
