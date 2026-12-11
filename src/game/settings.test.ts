import { describe, expect, it } from 'vitest';
import { CARS } from './cars';
import { DRIVERS, getDriverById, nextDriverId } from './drivers';
import { applyQualityPreset, DEFAULT_SETTINGS, QUALITY_PROFILES, sanitizeSettings } from './settings';
import { BLOCK_SIZE, getTerrainHeight, groundHeightAt, HALF_ROAD, KERB_H } from './worldGen';

describe('settings & roster: Realistic PBR presets, volume, 12+ cars, 6 horror drivers', () => {
  it('maps Low/Medium/High Realistic PBR presets to render budgets and removes pixel world mode', () => {
    expect(QUALITY_PROFILES.low).toMatchObject({ shadowMapSize: 0, gridRadius: 1, dpr: 0.85, particleLimit: 160 });
    expect(QUALITY_PROFILES.medium).toMatchObject({ shadowMapSize: 1024, gridRadius: 1, dpr: 1.1, particleLimit: 240 });
    expect(QUALITY_PROFILES.high).toMatchObject({ shadowMapSize: 2048, softShadows: true, gridRadius: 2, dpr: 1.4, particleLimit: 340 });
    expect(applyQualityPreset('low')).toMatchObject({ shadows: false, hdrReflections: false, bloom: false });
    expect(applyQualityPreset('high')).toMatchObject({ shadows: true, hdrReflections: true, bloom: true });
    expect('graphicsStyle' in DEFAULT_SETTINGS).toBe(false);
  });

  it('sanitizes stored settings, migrates legacy ultra preset to high, and validates volume/touchControls', () => {
    const s = sanitizeSettings({
      atmosphere: 'rain',
      violence: 'extreme',
      qualityPreset: 'ultra',
      buttonScale: 9,
      cameraMode: 'cockpit',
      volume: 0.65,
      touchControls: 'off',
    });
    expect(s.atmosphere).toBe('rain');
    expect(s.violence).toBe('extreme');
    expect(s.qualityPreset).toBe('high');
    expect(s.buttonScale).toBe(DEFAULT_SETTINGS.buttonScale);
    expect(s.cameraMode).toBe('cockpit');
    expect(s.volume).toBe(0.65);
    expect(s.touchControls).toBe('off');
    expect(DEFAULT_SETTINGS.atmosphere).toBe('sunset');
  });

  it('raises sidewalks by KERB_H above continuous rolling terrain and keeps roads flush with terrain', () => {
    // Near spawn (flat blend zone)
    expect(groundHeightAt(BLOCK_SIZE * 0.5, 10)).toBeCloseTo(getTerrainHeight(BLOCK_SIZE * 0.5, 10), 5);
    expect(groundHeightAt(BLOCK_SIZE * 0.5, BLOCK_SIZE * 0.5)).toBeCloseTo(getTerrainHeight(BLOCK_SIZE * 0.5, BLOCK_SIZE * 0.5) + KERB_H, 5);

    // Far hillside coordinates
    const roadX = 3 * BLOCK_SIZE + HALF_ROAD - 10;
    const roadY = 2 * BLOCK_SIZE + BLOCK_SIZE * 0.5;
    expect(groundHeightAt(roadX, roadY)).toBeCloseTo(getTerrainHeight(roadX, roadY), 5);

    const walkX = -2 * BLOCK_SIZE + BLOCK_SIZE * 0.5;
    const walkY = 3 * BLOCK_SIZE + BLOCK_SIZE * 0.5;
    expect(groundHeightAt(walkX, walkY)).toBeCloseTo(getTerrainHeight(walkX, walkY) + KERB_H, 5);
  });

  it('provides 12 distinct playable cars and 6 distinct horror pixel driver characters', () => {
    expect(CARS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(CARS.map((c) => c.id)).size).toBe(CARS.length);
    expect(CARS.filter((c) => c.unlockCoins === 0).length).toBeGreaterThanOrEqual(5);

    expect(DRIVERS.length).toBe(6);
    expect(new Set(DRIVERS.map((d) => d.id)).size).toBe(6);
    expect(getDriverById('missing').id).toBe(DRIVERS[0].id);
    let cur = DRIVERS[0].id;
    for (let i = 0; i < DRIVERS.length; i++) cur = nextDriverId(cur);
    expect(cur).toBe(DRIVERS[0].id);
  });
});
