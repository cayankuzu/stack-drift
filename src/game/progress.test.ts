import { describe, expect, it } from 'vitest';
import { CARS } from './cars';
import { applyUpgrades, buyUpgrade, cleanName, completeMissions, freshSave, missionAt, MISSIONS, missionText, parseSave, rankFor, scoreCoins, UPGRADE_MAX, upgradeCost, upgradesOf } from './progress';
import { freshStats, RunStats } from './rules';

const superStats = (): RunStats => Object.fromEntries(Object.keys(freshStats()).map((k) => [k, 1e7])) as unknown as RunStats;

describe('missions', () => {
  it('every mission reads well, is reachable and gets harder each lap', () => {
    for (let n = 0; n < MISSIONS.length * 4; n++) {
      const m = missionAt(n);
      expect(missionText(m)).not.toMatch(/\{n\}|NaN|undefined/);
      expect(Number.isInteger(m.goal) && m.goal > 0).toBe(true);
      if (n >= MISSIONS.length) expect(m.goal).toBeGreaterThanOrEqual(missionAt(n - MISSIONS.length).goal);
      if (m.stat === 'maxStars') expect(m.goal).toBeLessThanOrEqual(5);
      if (m.stat === 'combo') expect(m.goal).toBeLessThanOrEqual(10);
    }
  });
  it('replaces only finished missions, without repeats, and pays once', () => {
    const save = freshSave();
    const r = completeMissions(save, { ...freshStats(), nearMiss: 3 });
    expect(r.done.map((d) => d.index)).toEqual([0]);
    expect(r.save.missions).toEqual([3, 1, 2]);
    expect(r.save.totalCoins).toBe(missionAt(0).reward);
    expect(r.save.missionsDone).toBe(1);
    expect(completeMissions(r.save, freshStats()).save).toBe(r.save);
  });
  it('survives a run that beats everything', () => {
    const { save } = completeMissions(freshSave(), { ...superStats(), maxStars: 1, combo: 1, topSpeed: 10, airBest: 0 });
    expect(new Set(save.missions).size).toBe(3);
  });
  it('ranks go up', () => {
    let last = 0;
    for (let d = 0; d < 60; d++) {
      const r = rankFor(d);
      expect(r.level).toBeGreaterThanOrEqual(last);
      if (r.next !== null) expect(r.next).toBeGreaterThan(d);
      last = r.level;
    }
  });
});

describe('garage economy', () => {
  it('buys upgrades only with enough coins and stops at the top', () => {
    let s = { ...freshSave(), totalCoins: 59 };
    const id = CARS[0].id;
    expect(buyUpgrade(s, id, 'engine')).toBe(s);
    s = { ...s, totalCoins: 5000 };
    for (let i = 0; i < 9; i++) s = buyUpgrade(s, id, 'engine');
    expect(upgradesOf(s, id)).toEqual({ engine: UPGRADE_MAX, armor: 0, nitro: 0 });
    expect(s.totalCoins).toBe(5000 - (60 + 120 + 220 + 380 + 600));
    expect(upgradeCost(UPGRADE_MAX)).toBeNull();
  });
  it('upgrades make the car better and leave the catalogue alone', () => {
    const c = CARS[0];
    const before = JSON.stringify(c);
    const u = applyUpgrades(c, { engine: 5, armor: 5, nitro: 5 });
    expect(u.maxHp).toBeGreaterThan(c.maxHp);
    expect(u.nitroRate).toBeGreaterThan(c.nitroRate);
    expect(u.physics.peakTorqueNm).toBeGreaterThan(c.physics.peakTorqueNm);
    expect(JSON.stringify(c)).toBe(before);
    expect(applyUpgrades(c, { engine: 0, armor: 0, nitro: 0 })).toBe(c);
  });
  it('score coins grow slowly and are capped', () => {
    expect(scoreCoins(0)).toBe(0);
    expect(scoreCoins(-5)).toBe(0);
    expect(scoreCoins(40000)).toBe(50);
    expect(scoreCoins(1e9)).toBe(400);
  });
});

describe('save file', () => {
  it('starts fresh on nothing or rubbish', () => {
    for (const raw of [null, '', '{', '[]', '42', 'null', '{"totalCoins":"many","missions":[1,1,1],"upgrades":{"nope":{}},"daily":{"day":"yesterday"}}']) {
      const s = parseSave(raw, null);
      expect(s.missions).toEqual([0, 1, 2]);
      expect(s.totalCoins).toBe(0);
      expect(s.unlockedIds).toContain(s.selectedCarId);
    }
  });
  it('keeps coins and cars from the old version but not its record', () => {
    const locked = CARS.find((c) => c.unlockCoins > 0)!.id;
    const s = parseSave(null, JSON.stringify({ bestScore: 74527, bestSurvival: 120, totalCoins: 88, unlockedIds: [locked, 'gone'], selectedCarId: locked, selectedDriverId: 'clown' }));
    expect(s).toMatchObject({ v: 4, bestScore: 0, legacyBest: 74527, bestSurvival: 120, totalCoins: 88, selectedCarId: locked, selectedDriverId: 'clown' });
    expect(s.unlockedIds).not.toContain('gone');
  });
  it('round-trips the current version', () => {
    const s = { ...freshSave(), bestScore: 900, missions: [4, 7, 5], missionsDone: 5, name: 'Ayşe', daily: { day: '2026-12-26', best: 5, streak: 2 }, upgrades: { [CARS[0].id]: { engine: 2, armor: 0, nitro: 1 } } };
    expect(parseSave(JSON.stringify(s), '{"bestScore":5}')).toEqual(s);
  });
  it('cleans names', () => {
    expect(cleanName('<b>Çağrı</b> 🩸')).toBe('bÇağrıb');
    expect(cleanName('a'.repeat(50))).toHaveLength(14);
    expect(cleanName(5)).toBe('');
  });
});
