import type { CarPhysicsSpec } from './carPhysics';

export interface CarSpec {
  id: 'apex-gt' | 'taxi' | 'jdm-s15' | 'tank-4x4';
  name: string;
  subtitle: string;
  bodyColor: string;
  accentColor: string;
  roofColor: string;
  maxSpeed: number;
  turnSpeed: number;
  driftGrip: number; // lower = wider, juicier drift
  maxHp: number;
  nitroRate: number;
  unlockCoins: number;
  style: 'sport' | 'taxi' | 'coupe' | 'truck';
  physics: CarPhysicsSpec;
}

export const CARS: CarSpec[] = [
  {
    id: 'apex-gt',
    name: 'APEX GT',
    subtitle: 'Dengeli Drift Spor',
    bodyColor: '#ef4444',
    accentColor: '#fef2f2',
    roofColor: '#dc2626',
    maxSpeed: 335,
    turnSpeed: 3.35,
    driftGrip: 0.91,
    maxHp: 100,
    nitroRate: 1.0,
    unlockCoins: 0,
    style: 'sport',
    physics: { massKg: 1480, cgToFront: 1.25, cgToRear: 1.4, cgHeight: 0.45, peakTorqueNm: 650, peakRpm: 5800, redline: 8200, idleRpm: 950, gears: [3.1, 2.15, 1.62, 1.28, 1.04, 0.86], reverseRatio: 3.0, finalDrive: 3.7, wheelRadius: 0.34, cdA: 0.8, mu: 1.12, steerLock: 0.6, brakeG: 1.15, drive: 'rwd', handbrakeGrip: 0.42 },
  },
  {
    id: 'taxi',
    name: 'İSTANBUL TAKSİ',
    subtitle: 'Keskin Dönüş · Kombo Ustası',
    bodyColor: '#facc15',
    accentColor: '#18181b',
    roofColor: '#eab308',
    maxSpeed: 325,
    turnSpeed: 3.85,
    driftGrip: 0.89,
    maxHp: 110,
    nitroRate: 1.15,
    unlockCoins: 0,
    style: 'taxi',
    physics: { massKg: 1350, cgToFront: 1.2, cgToRear: 1.45, cgHeight: 0.52, peakTorqueNm: 340, peakRpm: 4300, redline: 6600, idleRpm: 850, gears: [3.5, 2.1, 1.42, 1.06, 0.84], reverseRatio: 3.3, finalDrive: 3.9, wheelRadius: 0.31, cdA: 0.78, mu: 1.0, steerLock: 0.64, brakeG: 1.0, drive: 'rwd', handbrakeGrip: 0.4 },
  },
  {
    id: 'jdm-s15',
    name: 'NEON S15',
    subtitle: 'Geniş Drift · Hızlı Nitro',
    bodyColor: '#06b6d4',
    accentColor: '#f43f5e',
    roofColor: '#0891b2',
    maxSpeed: 358,
    turnSpeed: 3.55,
    driftGrip: 0.86,
    maxHp: 95,
    nitroRate: 1.38,
    unlockCoins: 25,
    style: 'coupe',
    physics: { massKg: 1250, cgToFront: 1.2, cgToRear: 1.3, cgHeight: 0.46, peakTorqueNm: 480, peakRpm: 5400, redline: 7900, idleRpm: 900, gears: [3.3, 2.2, 1.6, 1.25, 1.0, 0.82], reverseRatio: 3.2, finalDrive: 4.1, wheelRadius: 0.32, cdA: 0.72, mu: 1.02, steerLock: 0.66, brakeG: 1.1, drive: 'rwd', handbrakeGrip: 0.34 },
  },
  {
    id: 'tank-4x4',
    name: 'TANK 4×4',
    subtitle: 'Ağır Zırh · Barikat Kıran',
    bodyColor: '#22c55e',
    accentColor: '#14532d',
    roofColor: '#16a34a',
    maxSpeed: 305,
    turnSpeed: 2.95,
    driftGrip: 0.93,
    maxHp: 165,
    nitroRate: 0.95,
    unlockCoins: 50,
    style: 'truck',
    physics: { massKg: 2300, cgToFront: 1.4, cgToRear: 1.5, cgHeight: 0.78, peakTorqueNm: 780, peakRpm: 3800, redline: 6000, idleRpm: 750, gears: [3.6, 2.3, 1.5, 1.1, 0.88, 0.7], reverseRatio: 3.4, finalDrive: 3.7, wheelRadius: 0.4, cdA: 1.3, mu: 1.05, steerLock: 0.56, brakeG: 0.95, drive: 'awd', handbrakeGrip: 0.5 },
  },
];
