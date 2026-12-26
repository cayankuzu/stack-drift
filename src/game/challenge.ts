import { num, T } from '../i18n';
import { CARS, CarId } from './cars';
import { cleanName } from './progress';
import type { RunStats } from './rules';
import type { Atmosphere } from './settings';

export type DailyMod = 'crowded' | 'manhunt' | 'glass' | 'ice' | 'rage' | 'giant';
export const DAILY_SECONDS = 90;

export interface Daily {
  day: string;
  number: number;
  carId: CarId;
  atmosphere: Atmosphere;
  mod: DailyMod;
}

const MODS: DailyMod[] = ['crowded', 'manhunt', 'glass', 'ice', 'rage', 'giant'];
const SKIES: Atmosphere[] = ['sunset', 'neon', 'rain', 'fog'];

export const modLabel = (m: DailyMod): string =>
  ({
    crowded: T('Kalabalık: sokaklar dolu', 'Crowded: packed streets'),
    manhunt: T('İnsan avı: 3 yıldızla başla', 'Manhunt: start with 3 stars'),
    glass: T('Cam araba: yarım can, çift puan', 'Glass car: half health, double score'),
    ice: T('Buz: yollar kaygan', 'Ice: slippery roads'),
    rage: T('Öfke: gösterge iki kat hızlı dolar', 'Rage: meter fills twice as fast'),
    giant: T('Dev: dev arabayla başla', 'Giant: start as a giant car'),
  })[m];

/** Local calendar day, so the challenge flips at the player's midnight. */
export const dayKey = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayNumber = (day: string): number => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.UTC(2026, 11, 25)) / 86400000);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return Math.imul(h, 2246822519) >>> 0;
}

/** Same day, same challenge for everybody, without a server. */
export function dailyFor(day: string): Daily {
  const pick = <V,>(arr: readonly V[], salt: string) => arr[hash(day + salt) % arr.length];
  return { day, number: Math.max(1, dayNumber(day)), carId: pick(CARS, 'car').id, atmosphere: pick(SKIES, 'sky'), mod: pick(MODS, 'mod') };
}

export function nextStreak(prev: { day: string; streak: number }, today: string): number {
  if (prev.day === today) return Math.max(1, prev.streak);
  return dayNumber(today) - dayNumber(prev.day) === 1 ? prev.streak + 1 : 1;
}

export interface Rival {
  score: number;
  name: string;
  /** Set when the score was made in a daily challenge. */
  day?: string;
}

export function challengeUrl(base: string, r: Rival): string {
  const u = new URL(base);
  u.search = '';
  u.hash = '';
  u.searchParams.set('vs', String(Math.max(0, Math.round(r.score))));
  const name = cleanName(r.name);
  if (name) u.searchParams.set('by', name);
  if (r.day) u.searchParams.set('d', r.day);
  return u.toString();
}

/** Reads an untrusted link; returns null for anything that is not a plausible score. */
export function parseChallenge(search: string): Rival | null {
  const q = new URLSearchParams(search);
  const vs = q.get('vs');
  if (!vs || !/^\d{1,8}$/.test(vs) || +vs <= 0) return null;
  const day = q.get('d');
  return { score: +vs, name: cleanName(q.get('by') ?? ''), ...(day && /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) ? { day } : {}) };
}

const bar = (v: number, per: number, icon: string) => icon.repeat(Math.max(0, Math.min(8, Math.ceil(v / per))));

export function shareText(s: RunStats, opts: { daily?: Daily; busted: boolean }): string {
  const head = opts.daily ? T(`STACK DRIFT · Günün Avı #${opts.daily.number}`, `STACK DRIFT · Daily Hunt #${opts.daily.number}`) : 'STACK DRIFT';
  const rows = [
    s.kills ? `${bar(s.kills, 10, '🩸')} ${s.kills}` : '',
    s.policeKO ? `${bar(s.policeKO, 2, '🚓')} ${s.policeKO}` : '',
    s.nearMiss ? `${bar(s.nearMiss, 4, '💨')} ${s.nearMiss}` : '',
    s.buildings ? `${bar(s.buildings, 1, '🏚️')} ${s.buildings}` : '',
  ].filter(Boolean);
  return [head, `☠️ ${num(s.score)} ${T('puan', 'points')} · ×${s.combo}${opts.busted ? ` · ${T('yakalandım', 'busted')}` : ''}`, ...rows, T('Geçebilir misin?', 'Can you beat it?')].join('\n');
}
