import { describe, expect, it } from 'vitest';
import { CARS } from './cars';
import { challengeUrl, dailyFor, dayKey, dayNumber, modLabel, nextStreak, parseChallenge, shareText } from './challenge';
import { freshStats } from './rules';

const days = Array.from({ length: 120 }, (_, i) => dayKey(new Date(2026, 11, 26 + i)));

describe('daily hunt', () => {
  it('is the same for everybody and varies over the weeks', () => {
    expect(dailyFor('2026-12-26')).toEqual(dailyFor('2026-12-26'));
    const all = days.map(dailyFor);
    expect(new Set(all.map((d) => d.mod)).size).toBe(6);
    expect(new Set(all.map((d) => d.atmosphere)).size).toBe(4);
    expect(new Set(all.map((d) => d.carId)).size).toBeGreaterThan(CARS.length * 0.8);
    for (const d of all) expect(modLabel(d.mod)).toBeTruthy();
  });
  it('numbers days from launch, across new year and leap days', () => {
    expect(dayNumber('2026-12-26')).toBe(1);
    expect(dayNumber('2027-01-01')).toBe(7);
    days.forEach((d, i) => expect(dayNumber(d)).toBe(i + 1));
  });
  it('counts streaks', () => {
    expect(nextStreak({ day: '', streak: 0 }, '2026-12-26')).toBe(1);
    expect(nextStreak({ day: '2026-12-31', streak: 4 }, '2027-01-01')).toBe(5);
    expect(nextStreak({ day: '2027-01-01', streak: 5 }, '2027-01-01')).toBe(5);
    expect(nextStreak({ day: '2026-12-29', streak: 5 }, '2027-01-01')).toBe(1);
  });
});

describe('challenge links', () => {
  const base = 'https://cayankuzu.github.io/stack-drift/?vs=1&utm=x#top';
  it('round-trips a rival', () => {
    const url = challengeUrl(base, { score: 45200.4, name: 'Ayşe K', day: '2026-12-26' });
    expect(url).not.toContain('utm');
    expect(parseChallenge(new URL(url).search)).toEqual({ score: 45200, name: 'Ayşe K', day: '2026-12-26' });
  });
  it('ignores tampered links', () => {
    for (const q of ['', '?vs=', '?vs=-5', '?vs=1e9', '?vs=999999999', '?vs=0', '?vs=<script>']) expect(parseChallenge(q)).toBeNull();
    expect(parseChallenge('?vs=5&by=%3Cimg%20src%3Dx%3E&d=2026-99-99')).toEqual({ score: 5, name: 'img srcx' });
  });
});

it('share text stays short and hides empty rows', () => {
  const t = shareText({ ...freshStats(), score: 45200, kills: 63, policeKO: 4, combo: 8 }, { daily: dailyFor('2026-12-26'), busted: true });
  expect(t).toContain('#1');
  expect(t).not.toContain('💨');
  expect(t.length).toBeLessThan(200);
});
