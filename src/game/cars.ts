import type { CarPhysicsSpec } from './carPhysics';

export type CarId =
  | 'apex-gt'
  | 'blood-coupe'
  | 'muscle-v8'
  | 'taxi'
  | 'interceptor'
  | 'monster-4x4'
  | 'ambulance'
  | 'death-van'
  | 'armored-truck'
  | 'hyper-noir'
  | 'wreck-rig'
  | 'doom-buggy';

export type CarStyle =
  | 'sport'
  | 'coupe'
  | 'muscle'
  | 'taxi'
  | 'police'
  | 'monster'
  | 'ambulance'
  | 'van'
  | 'swat'
  | 'hyper'
  | 'rig'
  | 'buggy';

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  bodyColor: string;
  accentColor: string;
  roofColor: string;
  maxSpeed: number;
  turnSpeed: number;
  driftGrip: number;
  maxHp: number;
  nitroRate: number;
  unlockCoins: number;
  style: CarStyle;
  /** Heavy class: higher ram momentum, lower self-damage, taller chase camera. */
  heavy?: boolean;
  /** Spiked bullbar / cowcatcher front ram bonus. */
  hasSpikes?: boolean;
  physics: CarPhysicsSpec;
}

export const CARS: CarSpec[] = [
  {
    id: 'apex-gt',
    name: 'APEX GT',
    subtitle: 'Ferrari 458 · Dengeli',
    bodyColor: '#ef4444',
    accentColor: '#fef2f2',
    roofColor: '#dc2626',
    maxSpeed: 345,
    turnSpeed: 3.4,
    driftGrip: 0.91,
    maxHp: 110,
    nitroRate: 1.05,
    unlockCoins: 0,
    style: 'sport',
    physics: {
      massKg: 1480, cgToFront: 1.25, cgToRear: 1.4, cgHeight: 0.45,
      peakTorqueNm: 620, peakRpm: 5800, redline: 8200, idleRpm: 950,
      gears: [3.1, 2.15, 1.62, 1.28, 1.04, 0.86], reverseRatio: 3.0, finalDrive: 3.7,
      wheelRadius: 0.34, cdA: 0.8, mu: 1.12, steerLock: 0.6, brakeG: 1.15, drive: 'rwd', handbrakeGrip: 0.42,
    },
  },
  {
    id: 'blood-coupe',
    name: 'DRIFT S15',
    subtitle: 'Geniş Drift · Hızlı Nitro',
    bodyColor: '#06b6d4',
    accentColor: '#f43f5e',
    roofColor: '#0891b2',
    maxSpeed: 358,
    turnSpeed: 3.65,
    driftGrip: 0.86,
    maxHp: 100,
    nitroRate: 1.4,
    unlockCoins: 0,
    style: 'coupe',
    physics: {
      massKg: 1280, cgToFront: 1.2, cgToRear: 1.32, cgHeight: 0.46,
      peakTorqueNm: 490, peakRpm: 5400, redline: 7900, idleRpm: 900,
      gears: [3.3, 2.2, 1.6, 1.25, 1.0, 0.82], reverseRatio: 3.2, finalDrive: 4.05,
      wheelRadius: 0.32, cdA: 0.74, mu: 1.04, steerLock: 0.66, brakeG: 1.1, drive: 'rwd', handbrakeGrip: 0.34,
    },
  },
  {
    id: 'muscle-v8',
    name: 'HELLCAT V8',
    subtitle: 'Süperşarj · Yüksek Tork',
    bodyColor: '#f97316',
    accentColor: '#18181b',
    roofColor: '#ea580c',
    maxSpeed: 350,
    turnSpeed: 3.3,
    driftGrip: 0.87,
    maxHp: 130,
    nitroRate: 1.15,
    unlockCoins: 0,
    style: 'muscle',
    hasSpikes: true,
    physics: {
      massKg: 1720, cgToFront: 1.32, cgToRear: 1.42, cgHeight: 0.5,
      peakTorqueNm: 740, peakRpm: 4600, redline: 7000, idleRpm: 800,
      gears: [3.2, 2.1, 1.5, 1.15, 0.92, 0.76], reverseRatio: 3.1, finalDrive: 3.6,
      wheelRadius: 0.35, cdA: 0.92, mu: 1.08, steerLock: 0.62, brakeG: 1.08, drive: 'rwd', handbrakeGrip: 0.38,
    },
  },
  {
    id: 'taxi',
    name: 'CRAZY TAXI',
    subtitle: 'Keskin Viraj · Kombo',
    bodyColor: '#facc15',
    accentColor: '#18181b',
    roofColor: '#eab308',
    maxSpeed: 332,
    turnSpeed: 3.9,
    driftGrip: 0.89,
    maxHp: 115,
    nitroRate: 1.2,
    unlockCoins: 0,
    style: 'taxi',
    physics: {
      massKg: 1380, cgToFront: 1.2, cgToRear: 1.45, cgHeight: 0.52,
      peakTorqueNm: 410, peakRpm: 4500, redline: 6800, idleRpm: 850,
      gears: [3.4, 2.15, 1.48, 1.1, 0.86], reverseRatio: 3.3, finalDrive: 3.9,
      wheelRadius: 0.31, cdA: 0.8, mu: 1.04, steerLock: 0.64, brakeG: 1.05, drive: 'rwd', handbrakeGrip: 0.4,
    },
  },
  {
    id: 'interceptor',
    name: 'INTERCEPTOR',
    subtitle: 'Polis V8 · Çelik Tampon',
    bodyColor: '#f8fafc',
    accentColor: '#1d4ed8',
    roofColor: '#0f172a',
    maxSpeed: 352,
    turnSpeed: 3.55,
    driftGrip: 0.9,
    maxHp: 140,
    nitroRate: 1.15,
    unlockCoins: 0,
    style: 'police',
    physics: {
      massKg: 1680, cgToFront: 1.28, cgToRear: 1.42, cgHeight: 0.5,
      peakTorqueNm: 650, peakRpm: 5000, redline: 7400, idleRpm: 850,
      gears: [3.2, 2.15, 1.56, 1.2, 0.96, 0.8], reverseRatio: 3.2, finalDrive: 3.75,
      wheelRadius: 0.34, cdA: 0.86, mu: 1.12, steerLock: 0.62, brakeG: 1.15, drive: 'awd', handbrakeGrip: 0.42,
    },
  },
  {
    id: 'monster-4x4',
    name: 'MONSTER 4×4',
    subtitle: 'Dev Lastik · Bina Kıran',
    bodyColor: '#22c55e',
    accentColor: '#14532d',
    roofColor: '#16a34a',
    maxSpeed: 315,
    turnSpeed: 3.0,
    driftGrip: 0.92,
    maxHp: 175,
    nitroRate: 1.0,
    unlockCoins: 0,
    style: 'monster',
    heavy: true,
    hasSpikes: true,
    physics: {
      massKg: 2450, cgToFront: 1.42, cgToRear: 1.52, cgHeight: 0.78,
      peakTorqueNm: 840, peakRpm: 3900, redline: 6100, idleRpm: 750,
      gears: [3.6, 2.3, 1.52, 1.12, 0.88, 0.72], reverseRatio: 3.4, finalDrive: 3.75,
      wheelRadius: 0.42, cdA: 1.32, mu: 1.06, steerLock: 0.56, brakeG: 0.98, drive: 'awd', handbrakeGrip: 0.48,
    },
  },
  {
    id: 'ambulance',
    name: 'AMBULANS',
    subtitle: 'Ağır Gövde · Acil Zırh',
    bodyColor: '#f1f5f9',
    accentColor: '#dc2626',
    roofColor: '#e2e8f0',
    maxSpeed: 318,
    turnSpeed: 3.05,
    driftGrip: 0.92,
    maxHp: 180,
    nitroRate: 1.05,
    unlockCoins: 20,
    style: 'ambulance',
    heavy: true,
    physics: {
      massKg: 2550, cgToFront: 1.45, cgToRear: 1.55, cgHeight: 0.76,
      peakTorqueNm: 820, peakRpm: 3800, redline: 5900, idleRpm: 750,
      gears: [3.6, 2.35, 1.55, 1.15, 0.9, 0.74], reverseRatio: 3.4, finalDrive: 3.7,
      wheelRadius: 0.39, cdA: 1.38, mu: 1.04, steerLock: 0.56, brakeG: 0.96, drive: 'awd', handbrakeGrip: 0.48,
    },
  },
  {
    id: 'death-van',
    name: 'ÖLÜM VANI',
    subtitle: 'Dikenli Koçbaşı · Ağır',
    bodyColor: '#475569',
    accentColor: '#ef4444',
    roofColor: '#334155',
    maxSpeed: 320,
    turnSpeed: 3.1,
    driftGrip: 0.91,
    maxHp: 185,
    nitroRate: 1.05,
    unlockCoins: 35,
    style: 'van',
    heavy: true,
    hasSpikes: true,
    physics: {
      massKg: 2650, cgToFront: 1.42, cgToRear: 1.56, cgHeight: 0.74,
      peakTorqueNm: 860, peakRpm: 3900, redline: 6000, idleRpm: 750,
      gears: [3.55, 2.3, 1.55, 1.14, 0.89, 0.73], reverseRatio: 3.4, finalDrive: 3.75,
      wheelRadius: 0.38, cdA: 1.34, mu: 1.05, steerLock: 0.56, brakeG: 0.98, drive: 'awd', handbrakeGrip: 0.46,
    },
  },
  {
    id: 'armored-truck',
    name: 'ZIRHLI SWAT',
    subtitle: 'Taktik Zırh · Yıkıcı',
    bodyColor: '#1e293b',
    accentColor: '#3b82f6',
    roofColor: '#0f172a',
    maxSpeed: 312,
    turnSpeed: 2.9,
    driftGrip: 0.93,
    maxHp: 215,
    nitroRate: 0.95,
    unlockCoins: 55,
    style: 'swat',
    heavy: true,
    hasSpikes: true,
    physics: {
      massKg: 3100, cgToFront: 1.48, cgToRear: 1.56, cgHeight: 0.82,
      peakTorqueNm: 980, peakRpm: 3600, redline: 5700, idleRpm: 720,
      gears: [3.7, 2.4, 1.6, 1.18, 0.92, 0.76], reverseRatio: 3.5, finalDrive: 3.8,
      wheelRadius: 0.42, cdA: 1.48, mu: 1.04, steerLock: 0.54, brakeG: 0.95, drive: 'awd', handbrakeGrip: 0.5,
    },
  },
  {
    id: 'hyper-noir',
    name: 'NOIR HYPER',
    subtitle: 'Ferrari Noir · Ekstrem',
    bodyColor: '#18181b',
    accentColor: '#e11d48',
    roofColor: '#09090b',
    maxSpeed: 368,
    turnSpeed: 3.55,
    driftGrip: 0.89,
    maxHp: 120,
    nitroRate: 1.32,
    unlockCoins: 75,
    style: 'hyper',
    hasSpikes: true,
    physics: {
      massKg: 1440, cgToFront: 1.24, cgToRear: 1.38, cgHeight: 0.44,
      peakTorqueNm: 680, peakRpm: 6000, redline: 8400, idleRpm: 980,
      gears: [3.05, 2.12, 1.6, 1.26, 1.02, 0.84], reverseRatio: 3.0, finalDrive: 3.65,
      wheelRadius: 0.34, cdA: 0.76, mu: 1.15, steerLock: 0.6, brakeG: 1.2, drive: 'awd', handbrakeGrip: 0.4,
    },
  },
  {
    id: 'wreck-rig',
    name: 'YIKIM KAMYONU',
    subtitle: 'Savaş Tırı · Durdurulamaz',
    bodyColor: '#7f1d1d',
    accentColor: '#fbbf24',
    roofColor: '#450a0a',
    maxSpeed: 306,
    turnSpeed: 2.85,
    driftGrip: 0.94,
    maxHp: 240,
    nitroRate: 1.0,
    unlockCoins: 95,
    style: 'rig',
    heavy: true,
    hasSpikes: true,
    physics: {
      massKg: 3500, cgToFront: 1.55, cgToRear: 1.6, cgHeight: 0.85,
      peakTorqueNm: 1120, peakRpm: 3400, redline: 5500, idleRpm: 700,
      gears: [3.8, 2.45, 1.62, 1.2, 0.94, 0.78], reverseRatio: 3.6, finalDrive: 3.85,
      wheelRadius: 0.44, cdA: 1.55, mu: 1.02, steerLock: 0.52, brakeG: 0.92, drive: 'awd', handbrakeGrip: 0.52,
    },
  },
  {
    id: 'doom-buggy',
    name: 'KAOS BUGGY',
    subtitle: 'V8 Çöl Makinesi · Turbo',
    bodyColor: '#a855f7',
    accentColor: '#facc15',
    roofColor: '#581c87',
    maxSpeed: 355,
    turnSpeed: 3.9,
    driftGrip: 0.84,
    maxHp: 115,
    nitroRate: 1.55,
    unlockCoins: 120,
    style: 'buggy',
    hasSpikes: true,
    physics: {
      massKg: 1180, cgToFront: 1.18, cgToRear: 1.28, cgHeight: 0.48,
      peakTorqueNm: 510, peakRpm: 5400, redline: 7800, idleRpm: 920,
      gears: [3.2, 2.15, 1.56, 1.22, 0.98, 0.8], reverseRatio: 3.2, finalDrive: 3.95,
      wheelRadius: 0.35, cdA: 0.85, mu: 1.08, steerLock: 0.68, brakeG: 1.15, drive: 'awd', handbrakeGrip: 0.34,
    },
  },
];
