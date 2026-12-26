import { T } from '../i18n';
import { CARS, CarId, CarSpec } from './cars';
import { DRIVERS, DriverId } from './drivers';
import type { RunStats } from './rules';

// ── missions ────────────────────────────────────────────────────────────────
export interface MissionDef {
  stat: keyof RunStats;
  goal: number;
  reward: number;
  tr: string;
  en: string;
}

/** {n} is the goal. Ordered from first run to veteran. */
export const MISSIONS: MissionDef[] = [
  { stat: 'nearMiss', goal: 3, reward: 40, tr: '{n} makas at', en: 'Pull off {n} near misses' },
  { stat: 'kills', goal: 10, reward: 40, tr: '{n} kişiyi ez', en: 'Run over {n} people' },
  { stat: 'checkpoints', goal: 1, reward: 40, tr: '{n} kontrol noktasından geç', en: 'Pass {n} checkpoint' },
  { stat: 'driftBest', goal: 1000, reward: 50, tr: 'Tek driftte {n} puan yap', en: 'Score {n} in a single drift' },
  { stat: 'cars', goal: 6, reward: 50, tr: '{n} araç parçala', en: 'Destroy {n} cars' },
  { stat: 'topSpeed', goal: 200, reward: 50, tr: '{n} km/s hıza çık', en: 'Reach {n} km/h' },
  { stat: 'policeKO', goal: 2, reward: 60, tr: '{n} polis aracını hurdaya çevir', en: 'Wreck {n} police cars' },
  { stat: 'frenzies', goal: 1, reward: 60, tr: '{n} kez Öfke Moduna gir', en: 'Enter Rage Mode {n} time' },
  { stat: 'escapes', goal: 1, reward: 70, tr: 'Polisi {n} kez atlat', en: 'Lose the police {n} time' },
  { stat: 'buildings', goal: 1, reward: 70, tr: '{n} bina yık', en: 'Demolish {n} building' },
  { stat: 'powerups', goal: 2, reward: 60, tr: '{n} güç kutusu topla', en: 'Grab {n} power crates' },
  { stat: 'nearChain', goal: 4, reward: 80, tr: 'Üst üste {n} makas at', en: 'Chain {n} near misses' },
  { stat: 'maxStars', goal: 4, reward: 80, tr: '{n} yıldıza ulaş', en: 'Reach {n} stars' },
  { stat: 'airBest', goal: 2, reward: 80, tr: '{n} saniye havada kal', en: 'Stay airborne for {n} seconds' },
  { stat: 'survival', goal: 180, reward: 90, tr: '{n} saniye hayatta kal', en: 'Survive {n} seconds' },
  { stat: 'combo', goal: 7, reward: 90, tr: '×{n} komboya ulaş', en: 'Reach a ×{n} combo' },
  { stat: 'score', goal: 40000, reward: 120, tr: 'Tek turda {n} puan yap', en: 'Score {n} in one run' },
];

/** Endless: every lap through the list raises the goals. */
export function missionAt(n: number): MissionDef & { index: number } {
  const base = MISSIONS[n % MISSIONS.length];
  const lap = Math.floor(n / MISSIONS.length);
  const raw = base.goal * (1 + lap * 0.7);
  const caps: Partial<Record<keyof RunStats, number>> = { maxStars: 5, combo: 10, topSpeed: 330, airBest: 5 };
  const step = base.goal >= 1000 ? 500 : base.goal >= 100 ? 10 : 1;
  const goal = Math.min(caps[base.stat] ?? Infinity, Math.round(raw / step) * step);
  return { ...base, goal, reward: base.reward + lap * 40, index: n };
}
export const missionText = (m: MissionDef): string => T(m.tr, m.en).replace('{n}', String(m.goal));
export const missionProgress = (m: MissionDef, s: RunStats): number => Math.min(1, (s[m.stat] ?? 0) / m.goal);

export function completeMissions(save: SaveData, stats: RunStats): { save: SaveData; done: Array<MissionDef & { index: number }> } {
  const done = save.missions.map(missionAt).filter((m) => missionProgress(m, stats) >= 1);
  if (!done.length) return { save, done };
  let next = Math.max(...save.missions) + 1;
  // Never hand out a mission the current run has already beaten
  const missions = save.missions.map((n) => {
    if (!done.some((d) => d.index === n)) return n;
    while (missionProgress(missionAt(next), stats) >= 1) next++;
    return next++;
  });
  return { save: { ...save, missions, missionsDone: save.missionsDone + done.length, totalCoins: save.totalCoins + done.reduce((a, m) => a + m.reward, 0) }, done };
}

const RANKS: Array<[number, string, string]> = [
  [0, 'ÇAYLAK', 'ROOKIE'],
  [3, 'SOKAK SERSERİSİ', 'STREET RAT'],
  [7, 'KAÇAK', 'FUGITIVE'],
  [12, 'ASFALT KASABI', 'ROAD BUTCHER'],
  [20, 'ŞEHRİN KÂBUSU', 'CITY NIGHTMARE'],
  [32, 'KIYAMET SÜRÜCÜSÜ', 'DOOM DRIVER'],
];
export function rankFor(done: number): { title: string; level: number; next: number | null } {
  let i = 0;
  while (i + 1 < RANKS.length && done >= RANKS[i + 1][0]) i++;
  return { title: T(RANKS[i][1], RANKS[i][2]), level: i + 1, next: RANKS[i + 1]?.[0] ?? null };
}

// ── upgrades ────────────────────────────────────────────────────────────────
export type UpgradeKind = 'engine' | 'armor' | 'nitro';
export type Upgrades = Record<UpgradeKind, number>;
export const UPGRADE_MAX = 5;
const UPGRADE_COST = [60, 120, 220, 380, 600];
export const upgradeCost = (level: number): number | null => (level >= UPGRADE_MAX ? null : UPGRADE_COST[level]);
export const upgradesOf = (save: SaveData, id: CarId): Upgrades => save.upgrades[id] ?? { engine: 0, armor: 0, nitro: 0 };

export function applyUpgrades(spec: CarSpec, u: Upgrades): CarSpec {
  if (!u.engine && !u.armor && !u.nitro) return spec;
  return {
    ...spec,
    maxHp: Math.round(spec.maxHp * (1 + u.armor * 0.1)),
    nitroRate: spec.nitroRate * (1 + u.nitro * 0.12),
    physics: { ...spec.physics, peakTorqueNm: Math.round(spec.physics.peakTorqueNm * (1 + u.engine * 0.07)) },
  };
}

export function buyUpgrade(save: SaveData, id: CarId, kind: UpgradeKind): SaveData {
  const cur = upgradesOf(save, id);
  const cost = upgradeCost(cur[kind]);
  if (cost === null || cost > save.totalCoins) return save;
  return { ...save, totalCoins: save.totalCoins - cost, upgrades: { ...save.upgrades, [id]: { ...cur, [kind]: cur[kind] + 1 } } };
}

// ── save file ───────────────────────────────────────────────────────────────
export interface SaveData {
  v: 4;
  bestScore: number;
  /** Record from before the scoring rework; shown once, never compared. */
  legacyBest: number;
  bestSurvival: number;
  totalCoins: number;
  unlockedIds: CarId[];
  selectedCarId: CarId;
  selectedDriverId: DriverId;
  upgrades: Partial<Record<CarId, Upgrades>>;
  missions: number[];
  missionsDone: number;
  daily: { day: string; best: number; streak: number };
  runs: number;
  name: string;
}

export const SAVE_KEY = 'stack_drift_save_v4';
export const OLD_SAVE_KEY = 'stack_drift_save_v3';

export const freshSave = (): SaveData => ({
  v: 4, bestScore: 0, legacyBest: 0, bestSurvival: 0, totalCoins: 0, unlockedIds: CARS.filter((c) => c.unlockCoins === 0).map((c) => c.id),
  selectedCarId: CARS[0].id, selectedDriverId: DRIVERS[0].id, upgrades: {}, missions: [0, 1, 2], missionsDone: 0, daily: { day: '', best: 0, streak: 0 }, runs: 0, name: '',
});

const posInt = (v: unknown, max = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

/** Accepts anything, returns a valid save. A v3 file keeps cars and coins, but its record used the old scoring. */
export function parseSave(raw: string | null, oldRaw: string | null): SaveData {
  const base = freshSave();
  const read = (s: string | null): Record<string, unknown> | null => {
    try {
      const o = s ? JSON.parse(s) : null;
      return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
    } catch {
      return null;
    }
  };
  const cur = read(raw);
  const o = cur ?? read(oldRaw);
  if (!o) return base;
  const ids = new Set(CARS.map((c) => c.id));
  const unlocked = Array.isArray(o.unlockedIds) ? (o.unlockedIds as CarId[]).filter((i) => ids.has(i)) : [];
  base.unlockedIds = [...new Set([...base.unlockedIds, ...unlocked])];
  base.totalCoins = posInt(o.totalCoins);
  base.bestSurvival = posInt(o.bestSurvival);
  if (ids.has(o.selectedCarId as CarId) && base.unlockedIds.includes(o.selectedCarId as CarId)) base.selectedCarId = o.selectedCarId as CarId;
  if (DRIVERS.some((d) => d.id === o.selectedDriverId)) base.selectedDriverId = o.selectedDriverId as DriverId;
  if (!cur) {
    base.legacyBest = posInt(o.bestScore);
    return base;
  }
  base.bestScore = posInt(o.bestScore);
  base.legacyBest = posInt(o.legacyBest);
  base.missionsDone = posInt(o.missionsDone, 1e5);
  base.runs = posInt(o.runs);
  base.name = cleanName(o.name);
  if (Array.isArray(o.missions) && o.missions.length === 3) {
    const m = o.missions.map((n) => posInt(n, 1e5));
    if (new Set(m).size === 3) base.missions = m;
  }
  const d = o.daily as Record<string, unknown> | undefined;
  if (d && typeof d.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.day)) base.daily = { day: d.day, best: posInt(d.best), streak: posInt(d.streak, 1e4) };
  const u = o.upgrades as Record<string, Record<string, unknown>> | undefined;
  if (u && typeof u === 'object') {
    for (const id of Object.keys(u)) {
      if (!ids.has(id as CarId) || !u[id]) continue;
      base.upgrades[id as CarId] = { engine: posInt(u[id].engine, UPGRADE_MAX), armor: posInt(u[id].armor, UPGRADE_MAX), nitro: posInt(u[id].nitro, UPGRADE_MAX) };
    }
  }
  return base;
}

export const cleanName = (v: unknown): string =>
  typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) : '';

/** Coins paid for the score itself, on top of what was collected on the road. */
export const scoreCoins = (score: number): number => Math.min(400, Math.floor(Math.sqrt(Math.max(0, score)) / 4));
