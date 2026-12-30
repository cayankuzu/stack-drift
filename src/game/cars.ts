import type { Voice } from './engineSound';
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
  | 'doom-buggy'
  | 'venom-sedan'
  | 'rage-hatch'
  | 'cartel-suv'
  | 'neon-racer'
  | 'meat-grinder'
  | 'inferno-engine';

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
  | 'buggy'
  | 'kenney';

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
  /** Body of the Blender fleet this car wears (see FLEET in vehicles.ts). */
  model?: string;
  physics: CarPhysicsSpec;
  /** Recorded motor under the bonnet and how deep it is tuned (1 = as recorded). */
  motor: [Voice, number];
}

export const CARS: CarSpec[] = [
  {
    id: 'apex-gt',
    name: 'APEX GT',
    subtitle: 'Spor · Dengeli',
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
    motor: ['sport', 1.06],
    physics: {
      massKg: 1480, cgToFront: 1.25, cgToRear: 1.4, cgHeight: 0.45,
      peakTorqueNm: 620, peakRpm: 5800, redline: 8200, idleRpm: 950,
      gears: [3.1, 2.15, 1.62, 1.28, 1.04, 0.86], reverseRatio: 3.0, finalDrive: 3.7,
      wheelRadius: 0.34, cdA: 0.8, mu: 1.12, steerLock: 0.6, brakeG: 1.15, drive: 'rwd', handbrakeGrip: 0.42,
      feel: { answer: 1, slide: 1, tuck: 0.5, lean: 0.8, spring: 2.3 },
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
    motor: ['sport', 0.94],
    physics: {
      massKg: 1280, cgToFront: 1.2, cgToRear: 1.32, cgHeight: 0.46,
      peakTorqueNm: 490, peakRpm: 5400, redline: 7900, idleRpm: 900,
      gears: [3.3, 2.2, 1.6, 1.25, 1.0, 0.82], reverseRatio: 3.2, finalDrive: 4.05,
      wheelRadius: 0.32, cdA: 0.74, mu: 1.04, steerLock: 0.66, brakeG: 1.1, drive: 'rwd', handbrakeGrip: 0.34,
      feel: { answer: 1.12, slide: 1.25, tuck: 0.8, lean: 1, spring: 2 },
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
    motor: ['v8', 1],
    physics: {
      massKg: 1720, cgToFront: 1.32, cgToRear: 1.42, cgHeight: 0.5,
      peakTorqueNm: 740, peakRpm: 4600, redline: 7000, idleRpm: 800,
      gears: [3.2, 2.1, 1.5, 1.15, 0.92, 0.76], reverseRatio: 3.1, finalDrive: 3.6,
      wheelRadius: 0.35, cdA: 0.92, mu: 1.08, steerLock: 0.62, brakeG: 1.08, drive: 'rwd', handbrakeGrip: 0.38,
      feel: { answer: 0.85, slide: 1.15, tuck: 0.7, lean: 1.35, spring: 1.6 },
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
    motor: ['v8', 0.92],
    physics: {
      massKg: 1380, cgToFront: 1.2, cgToRear: 1.45, cgHeight: 0.52,
      peakTorqueNm: 410, peakRpm: 4500, redline: 6800, idleRpm: 850,
      gears: [3.4, 2.15, 1.48, 1.1, 0.86], reverseRatio: 3.3, finalDrive: 3.9,
      wheelRadius: 0.31, cdA: 0.8, mu: 1.04, steerLock: 0.64, brakeG: 1.05, drive: 'rwd', handbrakeGrip: 0.4,
      feel: { answer: 0.95, slide: 1, tuck: 0.6, lean: 1.45, spring: 1.5 },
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
    motor: ['v8', 1.12],
    physics: {
      massKg: 1680, cgToFront: 1.28, cgToRear: 1.42, cgHeight: 0.5,
      peakTorqueNm: 650, peakRpm: 5000, redline: 7400, idleRpm: 850,
      gears: [3.2, 2.15, 1.56, 1.2, 0.96, 0.8], reverseRatio: 3.2, finalDrive: 3.75,
      wheelRadius: 0.34, cdA: 0.86, mu: 1.12, steerLock: 0.62, brakeG: 1.15, drive: 'awd', handbrakeGrip: 0.42,
      feel: { answer: 0.95, slide: 0.9, tuck: 0.45, lean: 1.05, spring: 1.9 },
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
    motor: ['truck', 0.86],
    physics: {
      massKg: 2450, cgToFront: 1.42, cgToRear: 1.52, cgHeight: 0.78,
      peakTorqueNm: 840, peakRpm: 3900, redline: 6100, idleRpm: 750,
      gears: [3.6, 2.3, 1.52, 1.12, 0.88, 0.72], reverseRatio: 3.4, finalDrive: 3.75,
      wheelRadius: 0.42, cdA: 1.32, mu: 1.06, steerLock: 0.56, brakeG: 0.98, drive: 'awd', handbrakeGrip: 0.48,
      feel: { answer: 0.6, slide: 0.78, tuck: 0.4, lean: 2, spring: 1.15 },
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
    unlockCoins: 220,
    style: 'ambulance',
    heavy: true,
    motor: ['truck', 0.8],
    physics: {
      massKg: 2550, cgToFront: 1.45, cgToRear: 1.55, cgHeight: 0.76,
      peakTorqueNm: 820, peakRpm: 3800, redline: 5900, idleRpm: 750,
      gears: [3.6, 2.35, 1.55, 1.15, 0.9, 0.74], reverseRatio: 3.4, finalDrive: 3.7,
      wheelRadius: 0.39, cdA: 1.38, mu: 1.04, steerLock: 0.56, brakeG: 0.96, drive: 'awd', handbrakeGrip: 0.48,
      feel: { answer: 0.58, slide: 0.72, tuck: 0.35, lean: 1.9, spring: 1.2 },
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
    unlockCoins: 380,
    style: 'van',
    heavy: true,
    hasSpikes: true,
    motor: ['truck', 0.84],
    physics: {
      massKg: 2650, cgToFront: 1.42, cgToRear: 1.56, cgHeight: 0.74,
      peakTorqueNm: 860, peakRpm: 3900, redline: 6000, idleRpm: 750,
      gears: [3.55, 2.3, 1.55, 1.14, 0.89, 0.73], reverseRatio: 3.4, finalDrive: 3.75,
      wheelRadius: 0.38, cdA: 1.34, mu: 1.05, steerLock: 0.56, brakeG: 0.98, drive: 'awd', handbrakeGrip: 0.46,
      feel: { answer: 0.6, slide: 0.74, tuck: 0.35, lean: 1.7, spring: 1.3 },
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
    unlockCoins: 600,
    style: 'swat',
    heavy: true,
    hasSpikes: true,
    motor: ['truck', 0.7],
    physics: {
      massKg: 3100, cgToFront: 1.48, cgToRear: 1.56, cgHeight: 0.82,
      peakTorqueNm: 980, peakRpm: 3600, redline: 5700, idleRpm: 720,
      gears: [3.7, 2.4, 1.6, 1.18, 0.92, 0.76], reverseRatio: 3.5, finalDrive: 3.8,
      wheelRadius: 0.42, cdA: 1.48, mu: 1.04, steerLock: 0.54, brakeG: 0.95, drive: 'awd', handbrakeGrip: 0.5,
      feel: { answer: 0.52, slide: 0.66, tuck: 0.3, lean: 1.5, spring: 1.3 },
    },
  },
  {
    id: 'hyper-noir',
    name: 'NOIR HYPER',
    subtitle: 'Karbon · Ekstrem',
    bodyColor: '#18181b',
    accentColor: '#e11d48',
    roofColor: '#09090b',
    maxSpeed: 368,
    turnSpeed: 3.55,
    driftGrip: 0.89,
    maxHp: 120,
    nitroRate: 1.32,
    unlockCoins: 820,
    style: 'hyper',
    hasSpikes: true,
    motor: ['sport', 1.18],
    physics: {
      massKg: 1440, cgToFront: 1.24, cgToRear: 1.38, cgHeight: 0.44,
      peakTorqueNm: 680, peakRpm: 6000, redline: 8400, idleRpm: 980,
      gears: [3.05, 2.12, 1.6, 1.26, 1.02, 0.84], reverseRatio: 3.0, finalDrive: 3.65,
      wheelRadius: 0.34, cdA: 0.76, mu: 1.15, steerLock: 0.6, brakeG: 1.2, drive: 'awd', handbrakeGrip: 0.4,
      feel: { answer: 1.2, slide: 0.92, tuck: 0.5, lean: 0.6, spring: 2.8 },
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
    unlockCoins: 1040,
    style: 'rig',
    heavy: true,
    hasSpikes: true,
    motor: ['truck', 0.62],
    physics: {
      massKg: 3500, cgToFront: 1.55, cgToRear: 1.6, cgHeight: 0.85,
      peakTorqueNm: 1120, peakRpm: 3400, redline: 5500, idleRpm: 700,
      gears: [3.8, 2.45, 1.62, 1.2, 0.94, 0.78], reverseRatio: 3.6, finalDrive: 3.85,
      wheelRadius: 0.44, cdA: 1.55, mu: 1.02, steerLock: 0.52, brakeG: 0.92, drive: 'awd', handbrakeGrip: 0.52,
      feel: { answer: 0.48, slide: 0.63, tuck: 0.25, lean: 1.6, spring: 1.1 },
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
    unlockCoins: 1320,
    style: 'buggy',
    hasSpikes: true,
    motor: ['v8', 1.24],
    physics: {
      massKg: 1180, cgToFront: 1.18, cgToRear: 1.28, cgHeight: 0.48,
      peakTorqueNm: 510, peakRpm: 5400, redline: 7800, idleRpm: 920,
      gears: [3.2, 2.15, 1.56, 1.22, 0.98, 0.8], reverseRatio: 3.2, finalDrive: 3.95,
      wheelRadius: 0.35, cdA: 0.85, mu: 1.08, steerLock: 0.68, brakeG: 1.15, drive: 'awd', handbrakeGrip: 0.34,
      feel: { answer: 1.2, slide: 1.2, tuck: 0.9, lean: 1.6, spring: 1.7 },
    },
  },
  {
    id: 'venom-sedan',
    name: 'VENOM SEDAN',
    subtitle: 'Sokak Canavarı · Çevik',
    bodyColor: '#dc2626',
    accentColor: '#bbf7d0',
    roofColor: '#14532d',
    maxSpeed: 340,
    turnSpeed: 3.6,
    driftGrip: 0.88,
    maxHp: 115,
    nitroRate: 1.2,
    unlockCoins: 110,
    style: 'kenney',
    model: 'sedan-sports',
    motor: ['sport', 0.88],
    physics: {
      massKg: 1420, cgToFront: 1.22, cgToRear: 1.38, cgHeight: 0.47,
      peakTorqueNm: 560, peakRpm: 5600, redline: 7800, idleRpm: 900,
      gears: [3.2, 2.15, 1.6, 1.26, 1.02, 0.85], reverseRatio: 3.1, finalDrive: 3.8,
      wheelRadius: 0.33, cdA: 0.8, mu: 1.08, steerLock: 0.63, brakeG: 1.1, drive: 'rwd', handbrakeGrip: 0.38,
      feel: { answer: 1.05, slide: 1.05, tuck: 0.6, lean: 0.95, spring: 2.1 },
    },
  },
  {
    id: 'rage-hatch',
    name: 'ÖFKE HATCH',
    subtitle: 'Kısa Şase · Keskin Drift',
    bodyColor: '#16a34a',
    accentColor: '#111827',
    roofColor: '#b45309',
    maxSpeed: 330,
    turnSpeed: 4.0,
    driftGrip: 0.85,
    maxHp: 100,
    nitroRate: 1.35,
    unlockCoins: 270,
    style: 'kenney',
    model: 'hatchback-sports',
    motor: ['sport', 1.02],
    physics: {
      massKg: 1150, cgToFront: 1.12, cgToRear: 1.22, cgHeight: 0.46,
      peakTorqueNm: 430, peakRpm: 5800, redline: 8000, idleRpm: 950,
      gears: [3.3, 2.2, 1.6, 1.25, 1.0, 0.83], reverseRatio: 3.2, finalDrive: 4.1,
      wheelRadius: 0.31, cdA: 0.74, mu: 1.04, steerLock: 0.68, brakeG: 1.1, drive: 'rwd', handbrakeGrip: 0.34,
      feel: { answer: 1.28, slide: 1.15, tuck: 1, lean: 1.05, spring: 2.3 },
    },
  },
  {
    id: 'cartel-suv',
    name: 'KARTEL SUV',
    subtitle: 'Lüks Zırh · Ağır',
    bodyColor: '#eab308',
    accentColor: '#e5e7eb',
    roofColor: '#020617',
    maxSpeed: 322,
    turnSpeed: 3.2,
    driftGrip: 0.9,
    maxHp: 165,
    nitroRate: 1.05,
    unlockCoins: 490,
    style: 'kenney',
    model: 'suv-luxury',
    heavy: true,
    motor: ['v8', 0.86],
    physics: {
      massKg: 2350, cgToFront: 1.4, cgToRear: 1.5, cgHeight: 0.66,
      peakTorqueNm: 820, peakRpm: 4400, redline: 6400, idleRpm: 780,
      gears: [3.4, 2.25, 1.55, 1.18, 0.94, 0.78], reverseRatio: 3.3, finalDrive: 3.7,
      wheelRadius: 0.38, cdA: 1.1, mu: 1.06, steerLock: 0.58, brakeG: 1.0, drive: 'awd', handbrakeGrip: 0.46,
      feel: { answer: 0.72, slide: 0.82, tuck: 0.4, lean: 1.6, spring: 1.4 },
    },
  },
  {
    id: 'neon-racer',
    name: 'NEON RACER',
    subtitle: 'Gelecek Yarış · Uçan Nitro',
    bodyColor: '#2563eb',
    accentColor: '#f0abfc',
    roofColor: '#0e7490',
    maxSpeed: 372,
    turnSpeed: 3.7,
    driftGrip: 0.87,
    maxHp: 95,
    nitroRate: 1.6,
    unlockCoins: 930,
    style: 'kenney',
    model: 'race-future',
    motor: ['sport', 1.3],
    physics: {
      massKg: 1100, cgToFront: 1.2, cgToRear: 1.3, cgHeight: 0.4,
      peakTorqueNm: 600, peakRpm: 6400, redline: 8800, idleRpm: 1000,
      gears: [3.0, 2.1, 1.58, 1.25, 1.02, 0.84], reverseRatio: 3.0, finalDrive: 3.6,
      wheelRadius: 0.33, cdA: 0.68, mu: 1.16, steerLock: 0.6, brakeG: 1.22, drive: 'awd', handbrakeGrip: 0.36,
      feel: { answer: 1.35, slide: 0.88, tuck: 0.5, lean: 0.45, spring: 3.1 },
    },
  },
  {
    id: 'meat-grinder',
    name: 'ET ÖĞÜTÜCÜ',
    subtitle: 'Çöp Kamyonu · Kalabalık Kıyıcı',
    bodyColor: '#16a34a',
    accentColor: '#7f1d1d',
    roofColor: '#365314',
    maxSpeed: 300,
    turnSpeed: 2.75,
    driftGrip: 0.95,
    maxHp: 260,
    nitroRate: 0.95,
    unlockCoins: 1210,
    style: 'kenney',
    model: 'garbage-truck',
    heavy: true,
    hasSpikes: true,
    motor: ['truck', 0.6],
    physics: {
      massKg: 3800, cgToFront: 1.6, cgToRear: 1.7, cgHeight: 0.9,
      peakTorqueNm: 1200, peakRpm: 3200, redline: 5200, idleRpm: 680,
      gears: [3.9, 2.5, 1.65, 1.22, 0.95, 0.8], reverseRatio: 3.7, finalDrive: 3.9,
      wheelRadius: 0.46, cdA: 1.7, mu: 1.0, steerLock: 0.5, brakeG: 0.9, drive: 'awd', handbrakeGrip: 0.54,
      feel: { answer: 0.42, slide: 0.6, tuck: 0.2, lean: 1.8, spring: 1 },
    },
  },
  {
    id: 'inferno-engine',
    name: 'CEHENNEM İTFAİYESİ',
    subtitle: 'Dev Gövde · Yıkım Koçbaşı',
    bodyColor: '#dc2626',
    accentColor: '#fde047',
    roofColor: '#7f1d1d',
    maxSpeed: 304,
    turnSpeed: 2.7,
    driftGrip: 0.95,
    maxHp: 280,
    nitroRate: 1.0,
    unlockCoins: 1540,
    style: 'kenney',
    model: 'firetruck',
    heavy: true,
    hasSpikes: true,
    motor: ['truck', 0.56],
    physics: {
      massKg: 4200, cgToFront: 1.7, cgToRear: 1.8, cgHeight: 0.92,
      peakTorqueNm: 1300, peakRpm: 3100, redline: 5000, idleRpm: 660,
      gears: [4.0, 2.55, 1.68, 1.24, 0.96, 0.8], reverseRatio: 3.8, finalDrive: 3.95,
      wheelRadius: 0.47, cdA: 1.8, mu: 1.0, steerLock: 0.48, brakeG: 0.88, drive: 'awd', handbrakeGrip: 0.56,
      feel: { answer: 0.4, slide: 0.58, tuck: 0.2, lean: 1.9, spring: 0.95 },
    },
  },
];
