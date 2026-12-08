import { describe, expect, it } from 'vitest';
import { applyQualityPreset, DEFAULT_SETTINGS, QUALITY_PROFILES, sanitizeSettings } from './settings';
import { BLOCK_SIZE, groundHeightAt, HALF_ROAD, KERB_H } from './worldGen';

describe('settings v5: quality presets, atmosphere & violence', () => {
  it('maps the four presets to the documented render budgets', () => {
    expect(QUALITY_PROFILES.low).toMatchObject({ shadowMapSize: 0, gridRadius: 1, dpr: 0.85, particleLimit: 120 });
    expect(QUALITY_PROFILES.medium).toMatchObject({ gridRadius: 1, dpr: 1.0, particleLimit: 180 });
    expect(QUALITY_PROFILES.high).toMatchObject({ shadowMapSize: 1024, softShadows: true, gridRadius: 2, dpr: 1.25, particleLimit: 240 });
    expect(QUALITY_PROFILES.ultra).toMatchObject({ shadowMapSize: 2048, gridRadius: 2, dpr: 1.5, particleLimit: 320, envMapIntensity: 1.4 });
    expect(applyQualityPreset('low')).toMatchObject({ shadows: false, hdrReflections: false, bloom: false });
    expect(applyQualityPreset('ultra')).toMatchObject({ shadows: true, hdrReflections: true, bloom: true });
  });

  it('sanitizes stored settings and keeps valid values', () => {
    const s = sanitizeSettings({ atmosphere: 'rain', violence: 'clean', qualityPreset: 'bogus', buttonScale: 9, cameraMode: 'cockpit' });
    expect(s.atmosphere).toBe('rain');
    expect(s.violence).toBe('clean');
    expect(s.qualityPreset).toBe(DEFAULT_SETTINGS.qualityPreset);
    expect(s.buttonScale).toBe(DEFAULT_SETTINGS.buttonScale);
    expect(s.cameraMode).toBe('cockpit');
    expect(DEFAULT_SETTINGS.atmosphere).toBe('neon');
  });

  it('raises sidewalks by the kerb height and keeps roads at 0', () => {
    expect(groundHeightAt(0, 0)).toBe(0); // intersection
    expect(groundHeightAt(BLOCK_SIZE / 2, 10)).toBe(0); // road
    expect(groundHeightAt(BLOCK_SIZE / 2, BLOCK_SIZE / 2)).toBe(KERB_H); // block interior
    expect(groundHeightAt(-BLOCK_SIZE / 2, -BLOCK_SIZE / 2)).toBe(KERB_H); // negative coords
    expect(groundHeightAt(HALF_ROAD - 1, BLOCK_SIZE / 2)).toBe(0);
  });
});
