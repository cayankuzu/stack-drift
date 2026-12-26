export type DriverId = 'butcher' | 'rotskull' | 'psycho' | 'clown' | 'plague' | 'revenant';

export interface DriverCharacter {
  id: DriverId;
  name: string;
  title: string;
  accentColor: string;
  /** Primary skin / mask albedo hex. */
  skinHex: string;
  /** Sickly / low-HP skin albedo hex. */
  sickHex: string;
  /** Dead skin albedo hex. */
  deadHex: string;
  /** Eye iris / glow hex. */
  eyeHex: string;
  /** Secondary hair / hood / metal accent hex. */
  hairHex: string;
  /** Collar / outfit albedo hex. */
  outfitHex: string;
  /** Seed for stable per-character pores, veins, teeth, splatters. */
  seed: number;
}

export const DRIVERS: DriverCharacter[] = [
  {
    id: 'butcher',
    name: 'DELİ KASAP',
    title: 'Mad Butcher',
    accentColor: '#dc2626',
    skinHex: '#a88874',
    sickHex: '#8d9662',
    deadHex: '#868d82',
    eyeHex: '#7d923a',
    hairHex: '#1f160d',
    outfitHex: '#c8bfa2',
    seed: 1313,
  },
  {
    id: 'rotskull',
    name: 'ÇÜRÜK KAFATASI',
    title: 'Rot-Skull',
    accentColor: '#ef4444',
    skinHex: '#8f9468',
    sickHex: '#9da37a',
    deadHex: '#7d8074',
    eyeHex: '#ff2b1a',
    hairHex: '#3f4a2e',
    outfitHex: '#2c2624',
    seed: 2666,
  },
  {
    id: 'psycho',
    name: 'DİKİŞLİ MANYAK',
    title: 'Sewn Psycho',
    accentColor: '#a855f7',
    skinHex: '#a89a86',
    sickHex: '#7e8872',
    deadHex: '#707572',
    eyeHex: '#d8e6f2',
    hairHex: '#252028',
    outfitHex: '#374151',
    seed: 3777,
  },
  {
    id: 'clown',
    name: 'KANLI PALYAÇO',
    title: 'Blood Clown',
    accentColor: '#f43f5e',
    skinHex: '#e6dfd3',
    sickHex: '#bfb99e',
    deadHex: '#9c9e95',
    eyeHex: '#facc15',
    hairHex: '#18a34a',
    outfitHex: '#991b1b',
    seed: 4888,
  },
  {
    id: 'plague',
    name: 'VEBA DOKTORU',
    title: 'Plague Doctor',
    accentColor: '#22c55e',
    skinHex: '#43382e',
    sickHex: '#32362a',
    deadHex: '#282926',
    eyeHex: '#4ade80',
    hairHex: '#141316',
    outfitHex: '#1a181c',
    seed: 5999,
  },
  {
    id: 'revenant',
    name: 'BOĞULMUŞ',
    title: 'The Drowned',
    accentColor: '#f97316',
    skinHex: '#7f8a94',
    sickHex: '#6c726d',
    deadHex: '#595c5e',
    eyeHex: '#8fa3a8',
    hairHex: '#141118',
    outfitHex: '#18181b',
    seed: 6420,
  },
];

export function getDriverById(id: string | undefined): DriverCharacter {
  return DRIVERS.find((d) => d.id === id) ?? DRIVERS[0];
}

export function nextDriverId(current: DriverId): DriverId {
  const idx = DRIVERS.findIndex((d) => d.id === current);
  return DRIVERS[(idx + 1) % DRIVERS.length].id;
}
