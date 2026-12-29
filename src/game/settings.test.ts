import { describe, expect, it } from 'vitest';
import { CARS } from './cars';
import { DRIVER_LINE_BANKS, pickDriverLine } from './driverLines';
import { DRIVERS, getDriverById, nextDriverId } from './drivers';
import { applyQualityPreset, DEFAULT_SETTINGS, QUALITY_PROFILES, sanitizeSettings, isFastPhoneGpu, isWeakGpu } from './settings';
import { BLOCK_SIZE, getTerrainHeight, groundHeightAt, HALF_ROAD, KERB_H } from './worldGen';

describe('settings & roster: Realistic PBR presets, volume, 12+ cars, 6 horror drivers', () => {
  it('maps Low/Medium/High Realistic PBR presets to wide 5x5 streaming + 60 FPS budgets and removes pixel world mode', () => {
    expect(QUALITY_PROFILES.low).toMatchObject({ shadowMapSize: 0, gridRadius: 2, dpr: 1.25, particleLimit: 140 });
    expect(QUALITY_PROFILES.medium).toMatchObject({ shadowMapSize: 1024, gridRadius: 2, dpr: 1.25, particleLimit: 200 });
    expect(QUALITY_PROFILES.high).toMatchObject({ shadowMapSize: 1536, softShadows: true, gridRadius: 2, dpr: 1.5, particleLimit: 280 });
    expect(applyQualityPreset('low')).toMatchObject({ shadows: false, hdrReflections: false, bloom: false });
    expect(applyQualityPreset('high')).toMatchObject({ shadows: true, hdrReflections: true, bloom: true });
    expect('graphicsStyle' in DEFAULT_SETTINGS).toBe(false);
  });

  it('sanitizes stored settings, keeps the ultra preset, and validates per-bus volume sliders', () => {
    const s = sanitizeSettings({
      atmosphere: 'rain',
      violence: 'extreme',
      qualityPreset: 'ultra',
      buttonScale: 9,
      cameraMode: 'cockpit',
      volume: 0.65,
      engineVolume: 0.9,
      sfxVolume: 0.75,
      screamVolume: 0.35,
      touchControls: 'off',
    });
    expect(s.atmosphere).toBe('rain');
    expect(s.violence).toBe('extreme');
    expect(s.qualityPreset).toBe('ultra');
    expect(s.buttonScale).toBe(DEFAULT_SETTINGS.buttonScale);
    expect(s.cameraMode).toBe('cockpit');
    expect(s.volume).toBe(0.65);
    expect(s.engineVolume).toBe(0.9);
    expect(s.sfxVolume).toBe(0.75);
    expect(s.screamVolume).toBe(0.35);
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

    // Every driver answers every moment, in both languages, without shouting clichés
    const all = new Set<string>();
    let total = 0;
    for (const drv of DRIVERS) {
      for (const [cat, lines] of Object.entries(DRIVER_LINE_BANKS[drv.id])) {
        expect(lines.length, `${drv.id}/${cat}`).toBeGreaterThanOrEqual(2);
        for (const [tr, en] of lines) {
          expect(tr.length).toBeGreaterThan(5);
          expect(en.length).toBeGreaterThan(5);
          expect(tr.length, tr).toBeLessThanOrEqual(80);
          all.add(tr);
          total++;
        }
      }
      const picked = pickDriverLine(drv.id, 'kill', { kills: 2, police: 0, speedKmh: 120 });
      expect(picked.text).not.toMatch(/\{/);
      expect(picked.duration).toBeGreaterThanOrEqual(1.6);
    }
    expect(all.size).toBe(total);
  });
});

describe('first-run quality', () => {
  it('spots chips that need the lighter preset', () => {
    for (const n of ['ANGLE (Intel, Intel(R) UHD Graphics (0x0000A78B) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel(R) Iris(R) Xe Graphics', 'Mali-G57', 'Adreno (TM) 619', 'AMD Radeon(TM) Graphics', 'Google SwiftShader']) expect(isWeakGpu(n), n).toBe(true);
    for (const n of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', 'AMD Radeon RX 6700 XT', 'Intel(R) Arc(TM) A750 Graphics', 'Apple M2', '']) expect(isWeakGpu(n), n).toBe(false);
  });
  it('knows the phone chips that carry shadows and glow', () => {
    for (const n of ['ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)', 'Adreno (TM) 660', 'Adreno (TM) 830', 'Mali-G78', 'Mali-G715', 'Mali-G610 MC4', 'Immortalis-G720', 'ANGLE (Samsung Xclipse 940)']) expect(isFastPhoneGpu(n), n).toBe(true);
    for (const n of ['Adreno (TM) 619', 'Adreno (TM) 710', 'Mali-G57 MC2', 'Mali-G52', 'PowerVR Rogue GE8320', 'NVIDIA GeForce RTX 3060', '']) expect(isFastPhoneGpu(n), n).toBe(false);
  });
});
