import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { layerMix, type LoopFile } from './engineSound';

describe('engine sound', () => {
  it('hands over from one recording to the next with the same power', () => {
    const revs = [900, 2200, 3600, 5000, 6600];
    for (let rpm = 600; rpm < 8000; rpm += 37) {
      const mix = layerMix(revs, rpm);
      expect(mix.reduce((a, v) => a + v * v, 0)).toBeCloseTo(1, 5);
      expect(mix.filter((v) => v > 0).length).toBeLessThanOrEqual(2);
    }
    expect(layerMix(revs, 2200)[1]).toBeCloseTo(1);
  });

  it('has every recording it names', () => {
    const dir = 'public/assets/sfx/';
    const all = JSON.parse(readFileSync(`${dir}loops.json`, 'utf8')) as LoopFile;
    for (const bank of Object.values(all.voices)) {
      expect(bank.length).toBeGreaterThan(1);
      bank.forEach((l, i) => i && expect(l.rpm!).toBeGreaterThan(bank[i - 1].rpm!));
    }
    for (const l of [...Object.values(all.voices).flat(), all.skid, all.siren]) {
      expect(existsSync(dir + l.file), l.file).toBe(true);
      expect(l.len).toBeGreaterThan(0.3);
    }
    const one = JSON.parse(readFileSync(`${dir}manifest.json`, 'utf8')) as Record<string, string[]>;
    for (const f of Object.values(one).flat()) expect(existsSync(dir + f), f).toBe(true);
  });
});
