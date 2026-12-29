import { describe, expect, it } from 'vitest';
import { clothDrawn, clothGeometry, stepCloth, type ClothKind } from './cloth';
import { CameraShake, ease, Spring } from './driveFeel';
import { getTerrainHeight } from './worldGen';
import { TERRAIN_GLSL } from './wetGround';

describe('camera shake', () => {
  it('dies away completely after the strongest knock', () => {
    const s = new CameraShake();
    s.add(0.68, 12);
    let most = 0;
    for (let t = 0; t < 0.3; t += 1 / 60) {
      s.step(1 / 60);
      most = Math.max(most, Math.abs(s.x));
    }
    expect(most).toBeGreaterThan(1);
    for (let t = 0; t < 2; t += 1 / 60) s.step(1 / 60);
    expect([s.x, s.y, s.roll]).toEqual([0, 0, 0]);
  });
  it('is gentle again for a small knock after a big one', () => {
    const s = new CameraShake();
    s.add(0.68, 12);
    for (let t = 0; t < 3; t += 1 / 60) s.step(1 / 60);
    s.add(0.16, 2.5);
    for (let t = 0; t < 0.3; t += 1 / 60) {
      s.step(1 / 60);
      expect(Math.abs(s.x)).toBeLessThan(2);
    }
  });
  it('keeps the strong shake when a weak knock follows at once', () => {
    const s = new CameraShake();
    s.add(0.6, 10);
    s.step(1 / 60);
    const before = s.level;
    s.add(0.08, 1.6);
    expect(s.level).toBe(before);
  });
});

describe('springs and glides', () => {
  it('move the same way at 30 and at 144 frames a second', () => {
    const run = (fps: number) => {
      const s = new Spring(1.75, 0.42);
      let e = 0;
      for (let i = 0; i < fps * 0.5; i++) {
        s.step(1 / fps, 1);
        e += (1 - e) * ease(1 / fps, 8);
      }
      return [s.x, e];
    };
    const [a, b] = [run(30), run(144)];
    expect(Math.abs(a[0] - b[0])).toBeLessThan(0.09);
    expect(Math.abs(a[1] - b[1])).toBeLessThan(0.001);
  });
  it('overshoot, then rest on the target even after a long frame', () => {
    const s = new Spring(1.95, 0.44);
    let most = 0;
    for (let i = 0; i < 200; i++) most = Math.max(most, s.step(i % 40 ? 1 / 60 : 0.05, 1));
    expect(most).toBeGreaterThan(1.05);
    expect(s.x).toBeCloseTo(1, 2);
  });
});

describe('cloth', () => {
  it('stays in one piece through a minute of storm and passing cars', () => {
    for (const kind of ['awning', 'flag', 'banner', 'washing'] as ClothKind[]) {
      const g = clothGeometry(kind);
      const r = g.boundingSphere!;
      const p = g.getAttribute('position').array as Float32Array;
      const start = p.slice();
      let moved = 0;
      let out = 0;
      for (let i = 0; i < 1200; i++) {
        clothDrawn(kind);
        stepCloth(1 / 60, 15, i % 200 < 60 ? 1 : 0);
        if (i % 10) continue;
        for (let k = 0; k < p.length; k += 3) {
          out = Math.max(out, Math.hypot(p[k] - r.center.x, p[k + 1] - r.center.y, p[k + 2] - r.center.z));
          moved = Math.max(moved, Math.hypot(p[k] - start[k], p[k + 1] - start[k + 1], p[k + 2] - start[k + 2]));
        }
      }
      // Never outside the ball that decides whether it is drawn
      expect(out, kind).toBeLessThan(r.radius);
      expect(moved).toBeGreaterThan(0.15);
    }
  }, 60000);
});

describe('ground shader', () => {
  it('knows the same hills as the world', () => {
    const code = TERRAIN_GLSL.slice(TERRAIN_GLSL.indexOf('{') + 1, TERRAIN_GLSL.indexOf('return raw') + 60)
      .replace(/float /g, 'let ')
      .replace(/length\(g - vec2\(([\d.]+), 0\.0\)\)/, 'Math.hypot(g.x - $1, g.y)')
      .replace(/clamp\(/g, 'cl(')
      .replace(/\b(sin|cos)\(/g, 'Math.$1(');
    const height = new Function('g', 'cl', code.slice(0, code.indexOf('}'))) as (g: { x: number; y: number }, cl: (v: number, a: number, b: number) => number) => number;
    for (const [x, y] of [[0, 0], [900, -400], [-2500, 1300], [8000, 7000]]) expect(height({ x, y }, (v, a, b) => Math.min(b, Math.max(a, v)))).toBeCloseTo(getTerrainHeight(x, y), 6);
  });
});
