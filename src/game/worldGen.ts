// Deterministic High-Density Multi-District Infinite Metropolis Generator for Stack Drift v4

export const BLOCK_SIZE = 440;
export const ROAD_WIDTH = 152;
export const HALF_ROAD = ROAD_WIDTH / 2;
/** Height of the raised sidewalk slab (≈ 24 cm kerb). */
export const KERB_H = 1.4;

/** Ground height at a world position: sidewalks/plazas are raised by KERB_H above the asphalt. */
export function groundHeightAt(x: number, y: number): number {
  const lx = ((x % BLOCK_SIZE) + BLOCK_SIZE) % BLOCK_SIZE;
  const ly = ((y % BLOCK_SIZE) + BLOCK_SIZE) % BLOCK_SIZE;
  const inside = lx > HALF_ROAD && lx < BLOCK_SIZE - HALF_ROAD && ly > HALF_ROAD && ly < BLOCK_SIZE - HALF_ROAD;
  return inside ? KERB_H : 0;
}

export type DistrictType = 'downtown' | 'bazaar' | 'industrial' | 'park' | 'neonstrip';

export interface BuildingRect {
  id: string;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  height: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  variant: number;
  district: DistrictType;
  hasNeonSign: boolean;
  hasAwning: boolean;
  isGasStation?: boolean;
  isContainer?: boolean;
  containerColor?: number;
}

export interface TreeProp {
  id: string;
  x: number;
  y: number;
  kind: 'oak' | 'pine';
  scale: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  rot: number;
  hit: boolean;
}

export interface LampProp {
  id: string;
  x: number;
  y: number;
  rot: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  spin: number;
  hit: boolean;
}

export interface TrafficLightProp {
  id: string;
  x: number;
  y: number;
  rot: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  spin: number;
  hit: boolean;
}

export interface RampProp {
  id: string;
  x: number;
  y: number;
  angle: number;
}

export interface CoinProp {
  id: string;
  x: number;
  y: number;
}

export type SmashPropKind =
  | 'cone'
  | 'bench'
  | 'cafe_table'
  | 'dumpster'
  | 'mailbox'
  | 'barrier'
  | 'bus_stop'
  | 'kiosk'
  | 'planter'
  // Real scanned Poly Haven street clutter (CC0)
  | 'trash_can'
  | 'trash_bag'
  | 'tyre'
  | 'utility_box'
  | 'crate'
  | 'cement_bag';

export interface SmashProp {
  id: string;
  kind: SmashPropKind;
  x: number;
  y: number;
  rot: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  spin: number;
  hit: boolean;
  accentColor?: number;
}

export interface ParkedCarProp {
  id: string;
  x: number;
  y: number;
  angle: number;
  color: number;
  kind: 'sedan' | 'van';
  vx: number;
  vy: number;
  /** Yaw rate after being shunted. */
  spin?: number;
  hit: boolean;
}

export interface HydrantProp {
  id: string;
  x: number;
  y: number;
  smashed: boolean;
  geyserTimer: number;
}

export interface BarrelProp {
  id: string;
  x: number;
  y: number;
  exploded: boolean;
  isGasPump?: boolean;
}

export interface MedkitProp {
  id: string;
  x: number;
  y: number;
  collected: boolean;
}

export type LivingKind = 'human' | 'dog' | 'cat' | 'pigeon' | 'rat' | 'horse';
export type HumanStyle = 'casual' | 'business' | 'hoodie' | 'tourist' | 'punk';

export interface LivingSpawn {
  id: string;
  x: number;
  y: number;
  kind: LivingKind;
  humanStyle: HumanStyle;
  primaryColor: number;
  secondaryColor: number;
  hairColor: number;
  skinColor: number;
  patrolAxis: 'x' | 'y';
  dir: number;
  /** Stands in place (a crowd member chatting, waiting to cross) facing `face` (rad). */
  idle?: boolean;
  face?: number;
}

export interface CityCell {
  cx: number;
  cy: number;
  district: DistrictType;
  hasFountain: boolean;
  fountainX: number;
  fountainY: number;
  fountainDestroyed: boolean;
  fountainGeyserTimer: number;
  buildings: BuildingRect[];
  trees: TreeProp[];
  lamps: LampProp[];
  trafficLights: TrafficLightProp[];
  ramps: RampProp[];
  coins: CoinProp[];
  smashProps: SmashProp[];
  parkedCars: ParkedCarProp[];
  hydrants: HydrantProp[];
  barrels: BarrelProp[];
  medkits: MedkitProp[];
  livingSpawns: LivingSpawn[];
}

const SHIRTS = [
  0xe11d48, 0x2563eb, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xf1f5f9, 0x0284c7, 0xd97706, 0xec4899,
  0x14b8a6, 0xf43f5e, 0x84cc16,
];
const PANTS = [0x1e293b, 0x334155, 0x1e3a8a, 0x3f3f46, 0x451a03, 0x0f172a];
const HAIRS = [0x1c1917, 0x451a03, 0x92400e, 0xeab308, 0xd97706, 0xe2e8f0, 0xdc2626];
const SKINS = [0xfde68a, 0xfdba74, 0xf1c27d, 0xd99b66, 0x8d5524];
const PARKED_COLORS = [0x64748b, 0xb91c1c, 0x1d4ed8, 0x047857, 0xe2e8f0, 0xca8a04, 0x6d28d9, 0x334155, 0xea580c];
const CONTAINER_COLORS = [0xb91c1c, 0x1d4ed8, 0x047857, 0xd97706, 0x475569];
const UMBRELLA_COLORS = [0xe11d48, 0x2563eb, 0xf59e0b, 0x16a34a, 0x9333ea];
const DOG_COATS = [0xd97706, 0x78350f, 0xe5e7eb, 0x3f3f46, 0xb45309];
const CAT_COATS = [0xf97316, 0x18181b, 0xf8fafc, 0x64748b];
const HUMAN_STYLES: HumanStyle[] = ['casual', 'business', 'hoodie', 'tourist', 'punk'];

export function cellHash(cx: number, cy: number, salt = 0): number {
  let h = (Math.imul(cx, 374761393) + Math.imul(cy, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function getDistrictForCell(cx: number, cy: number): DistrictType {
  if (cx === 0 && cy === 0) return 'downtown';
  const rx = Math.floor(cx / 2);
  const ry = Math.floor(cy / 2);
  const roll = cellHash(rx, ry, 777);
  if (roll < 0.22) return 'downtown';
  if (roll < 0.44) return 'bazaar';
  if (roll < 0.64) return 'neonstrip';
  if (roll < 0.84) return 'industrial';
  return 'park';
}

export const DISTRICT_LABELS: Record<DistrictType, string> = {
  downtown: 'MERKEZ GÖKDELENLER',
  bazaar: 'TARİHİ ÇARŞI & KAFELER',
  industrial: 'LİMAN & SANAYİ',
  park: 'ŞEHİR PARKI',
  neonstrip: 'NEON BULVARI',
};

export function generateCityCell(cx: number, cy: number): CityCell {
  const originX = cx * BLOCK_SIZE;
  const originY = cy * BLOCK_SIZE;
  const district = getDistrictForCell(cx, cy);

  const sidewalkMinX = originX + HALF_ROAD + 8;
  const sidewalkMaxX = originX + BLOCK_SIZE - HALF_ROAD - 8;
  const sidewalkMinY = originY + HALF_ROAD + 8;
  const sidewalkMaxY = originY + BLOCK_SIZE - HALF_ROAD - 8;

  const innerMinX = originX + HALF_ROAD + 26;
  const innerMaxX = originX + BLOCK_SIZE - HALF_ROAD - 26;
  const innerMinY = originY + HALF_ROAD + 26;
  const innerMaxY = originY + BLOCK_SIZE - HALF_ROAD - 26;
  const midX = (innerMinX + innerMaxX) / 2;
  const midY = (innerMinY + innerMaxY) / 2;

  const buildings: BuildingRect[] = [];
  const trees: TreeProp[] = [];
  const lamps: LampProp[] = [];
  const trafficLights: TrafficLightProp[] = [];
  const ramps: RampProp[] = [];
  const coins: CoinProp[] = [];
  const smashProps: SmashProp[] = [];
  const parkedCars: ParkedCarProp[] = [];
  const hydrants: HydrantProp[] = [];
  const barrels: BarrelProp[] = [];
  const medkits: MedkitProp[] = [];
  const livingSpawns: LivingSpawn[] = [];

  const isSpawnZone = cx === 0 && cy === 0;
  const layoutRoll = cellHash(cx, cy, 1);
  let hasFountain = false;
  const fountainX = midX;
  const fountainY = midY;

  // 4 corner streetlamps + mid-block lamps for dense illuminated boulevards
  const makeLamp = (idx: number, x: number, y: number, rot: number): LampProp => ({
    id: `lp_${cx}_${cy}_${idx}`,
    x,
    y,
    rot,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    spin: 0,
    hit: false,
  });
  lamps.push(
    makeLamp(0, sidewalkMinX + 4, sidewalkMinY + 4, Math.PI * 0.75),
    makeLamp(1, sidewalkMaxX - 4, sidewalkMinY + 4, Math.PI * 0.25),
    makeLamp(2, sidewalkMinX + 4, sidewalkMaxY - 4, -Math.PI * 0.75),
    makeLamp(3, sidewalkMaxX - 4, sidewalkMaxY - 4, -Math.PI * 0.25)
  );

  // Two opposing traffic lights at main intersection
  const makeTL = (idx: number, x: number, y: number, rot: number): TrafficLightProp => ({
    id: `tl_${cx}_${cy}_${idx}`,
    x,
    y,
    rot,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    spin: 0,
    hit: false,
  });
  trafficLights.push(
    makeTL(0, sidewalkMinX - 2, sidewalkMinY - 2, 0),
    makeTL(1, sidewalkMaxX + 2, sidewalkMaxY + 2, Math.PI)
  );

  let treeIdx = 0;
  const pushTree = (x: number, y: number, kind: 'oak' | 'pine', scale: number) => {
    trees.push({
      id: `tr_${cx}_${cy}_${treeIdx++}`,
      x,
      y,
      kind,
      scale,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      rot: 0,
      hit: false,
    });
  };

  const pushBuilding = (b: Omit<BuildingRect, 'hp' | 'maxHp' | 'destroyed'>) => {
    // Structural points: a 100 km/h hit in an average car deals ~24, so towers take a proper beating (or a nitro truck)
    const maxHp = b.isContainer ? 34 : b.isGasStation ? 40 : Math.round(70 + b.height * 0.55);
    buildings.push({ ...b, hp: maxHp, maxHp, destroyed: false });
  };

  // ── DISTRICT-SPECIFIC ARCHITECTURE & DENSE STREET FURNITURE ──
  if (isSpawnZone) {
    // Bustling downtown central plaza with fountain, café patio, kiosk, planters & benches
    hasFountain = true;
    pushTree(innerMinX + 12, innerMinY + 12, 'oak', 1.05);
    pushTree(innerMaxX - 12, innerMinY + 12, 'oak', 0.95);
    pushTree(innerMinX + 12, innerMaxY - 12, 'pine', 1.1);
    pushTree(innerMaxX - 12, innerMaxY - 12, 'oak', 1.0);
    smashProps.push(
      { id: `sp_${cx}_${cy}_b1`, kind: 'bench', x: midX - 40, y: midY, rot: Math.PI / 2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_b2`, kind: 'bench', x: midX + 40, y: midY, rot: -Math.PI / 2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_k0`, kind: 'kiosk', x: midX, y: innerMinY + 14, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_ct0`, kind: 'cafe_table', x: midX - 42, y: midY + 46, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor: 0xe11d48 },
      { id: `sp_${cx}_${cy}_ct1`, kind: 'cafe_table', x: midX + 42, y: midY + 46, rot: 0.4, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor: 0x2563eb },
      { id: `sp_${cx}_${cy}_pl0`, kind: 'planter', x: sidewalkMinX + 12, y: midY - 30, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_pl1`, kind: 'planter', x: sidewalkMaxX - 12, y: midY + 30, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false }
    );
  } else if (district === 'park') {
    hasFountain = layoutRoll > 0.3;
    const treePositions = [
      [innerMinX + 16, innerMinY + 16],
      [innerMaxX - 16, innerMinY + 16],
      [innerMinX + 16, innerMaxY - 16],
      [innerMaxX - 16, innerMaxY - 16],
      [midX - 58, midY - 22],
      [midX + 58, midY + 22],
      [midX - 58, midY + 32],
      [midX + 58, midY - 32],
      [midX, innerMinY + 18],
      [midX, innerMaxY - 18],
    ];
    treePositions.forEach(([tx, ty], i) => {
      if (cellHash(cx, cy, 100 + i) > 0.15) {
        pushTree(tx, ty, i % 2 === 0 ? 'oak' : 'pine', 0.85 + cellHash(cx, cy, 120 + i) * 0.45);
      }
    });
    smashProps.push(
      { id: `sp_${cx}_${cy}_pk0`, kind: 'bench', x: midX - 46, y: midY - 46, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_pk1`, kind: 'bench', x: midX + 46, y: midY + 46, rot: Math.PI, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_pk2`, kind: 'cafe_table', x: midX + 46, y: midY - 44, rot: 0.4, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor: 0x16a34a },
      { id: `sp_${cx}_${cy}_pk3`, kind: 'cafe_table', x: midX - 46, y: midY + 44, rot: 0.2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor: 0xf59e0b },
      { id: `sp_${cx}_${cy}_k0`, kind: 'kiosk', x: innerMinX + 26, y: midY, rot: Math.PI / 2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false }
    );
  } else if (district === 'industrial') {
    if (layoutRoll > 0.42) {
      pushBuilding({
        id: `b_${cx}_${cy}_0`,
        x: midX - 44,
        y: midY - 12,
        halfW: 44,
        halfH: 52,
        height: 48 + Math.floor(cellHash(cx, cy, 4) * 30),
        variant: 4,
        district,
        hasNeonSign: false,
        hasAwning: false,
      });
      pushBuilding({
        id: `b_${cx}_${cy}_c1`,
        x: midX + 52,
        y: midY - 40,
        halfW: 32,
        halfH: 15,
        height: 22,
        variant: 4,
        district,
        hasNeonSign: false,
        hasAwning: false,
        isContainer: true,
        containerColor: CONTAINER_COLORS[Math.floor(cellHash(cx, cy, 19) * CONTAINER_COLORS.length)],
      });
      pushBuilding({
        id: `b_${cx}_${cy}_c2`,
        x: midX + 52,
        y: midY + 4,
        halfW: 32,
        halfH: 15,
        height: 38,
        variant: 4,
        district,
        hasNeonSign: false,
        hasAwning: false,
        isContainer: true,
        containerColor: CONTAINER_COLORS[Math.floor(cellHash(cx, cy, 20) * CONTAINER_COLORS.length)],
      });
      pushBuilding({
        id: `b_${cx}_${cy}_c3`,
        x: midX + 52,
        y: midY + 48,
        halfW: 32,
        halfH: 15,
        height: 22,
        variant: 4,
        district,
        hasNeonSign: false,
        hasAwning: false,
        isContainer: true,
        containerColor: CONTAINER_COLORS[Math.floor(cellHash(cx, cy, 21) * CONTAINER_COLORS.length)],
      });
    } else {
      pushBuilding({
        id: `b_${cx}_${cy}_c0`,
        x: midX - 48,
        y: midY - 40,
        halfW: 36,
        halfH: 16,
        height: 24,
        variant: 4,
        district,
        hasNeonSign: false,
        hasAwning: false,
        isContainer: true,
        containerColor: 0xb91c1c,
      });
      pushBuilding({
        id: `b_${cx}_${cy}_c1`,
        x: midX + 46,
        y: midY + 38,
        halfW: 36,
        halfH: 16,
        height: 38,
        variant: 4,
        district,
        hasNeonSign: false,
        hasAwning: false,
        isContainer: true,
        containerColor: 0x1d4ed8,
      });
      pushBuilding({
        id: `b_${cx}_${cy}_c2`,
        x: midX - 48,
        y: midY + 38,
        halfW: 36,
        halfH: 16,
        height: 24,
        variant: 4,
        district,
        hasNeonSign: false,
        hasAwning: false,
        isContainer: true,
        containerColor: 0xd97706,
      });
    }
    smashProps.push(
      { id: `sp_${cx}_${cy}_d0`, kind: 'dumpster', x: innerMinX + 12, y: midY + 56, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_d1`, kind: 'dumpster', x: innerMaxX - 12, y: midY - 56, rot: Math.PI, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_br0`, kind: 'barrier', x: originX + HALF_ROAD + 22, y: originY + HALF_ROAD - 12, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_br1`, kind: 'barrier', x: originX + HALF_ROAD + 56, y: originY + HALF_ROAD - 12, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false }
    );
  } else if (district === 'bazaar') {
    pushBuilding({
      id: `b_${cx}_${cy}_0`,
      x: midX - 52,
      y: midY - 32,
      halfW: 36,
      halfH: 34,
      height: 56 + Math.floor(cellHash(cx, cy, 4) * 38),
      variant: 0,
      district,
      hasNeonSign: true,
      hasAwning: true,
    });
    pushBuilding({
      id: `b_${cx}_${cy}_1`,
      x: midX + 52,
      y: midY + 28,
      halfW: 36,
      halfH: 34,
      height: 50 + Math.floor(cellHash(cx, cy, 5) * 38),
      variant: 2,
      district,
      hasNeonSign: true,
      hasAwning: true,
    });
    pushTree(midX + 52, midY - 56, 'oak', 0.95);
    pushTree(midX - 52, midY + 56, 'oak', 1.0);
    const u1 = UMBRELLA_COLORS[Math.floor(cellHash(cx, cy, 201) * UMBRELLA_COLORS.length)];
    const u2 = UMBRELLA_COLORS[Math.floor(cellHash(cx, cy, 202) * UMBRELLA_COLORS.length)];
    smashProps.push(
      { id: `sp_${cx}_${cy}_ct0`, kind: 'cafe_table', x: midX - 56, y: midY + 22, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor: u1 },
      { id: `sp_${cx}_${cy}_ct1`, kind: 'cafe_table', x: midX - 24, y: midY + 22, rot: 0.3, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor: u1 },
      { id: `sp_${cx}_${cy}_ct2`, kind: 'cafe_table', x: midX + 52, y: midY - 26, rot: 0.2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor: u2 },
      { id: `sp_${cx}_${cy}_ct3`, kind: 'cafe_table', x: midX + 20, y: midY - 26, rot: 0.5, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor: u2 },
      { id: `sp_${cx}_${cy}_k0`, kind: 'kiosk', x: midX, y: midY + 66, rot: Math.PI, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_mb0`, kind: 'mailbox', x: sidewalkMinX + 6, y: midY + 34, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_pl0`, kind: 'planter', x: sidewalkMaxX - 8, y: midY - 38, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false }
    );
  } else if (district === 'neonstrip' && layoutRoll < 0.44) {
    pushBuilding({
      id: `b_${cx}_${cy}_gas`,
      x: midX,
      y: midY - 46,
      halfW: 54,
      halfH: 24,
      height: 30,
      variant: 3,
      district,
      hasNeonSign: true,
      hasAwning: false,
      isGasStation: true,
    });
    barrels.push(
      { id: `gp_${cx}_${cy}_0`, x: midX - 28, y: midY + 18, exploded: false, isGasPump: true },
      { id: `gp_${cx}_${cy}_1`, x: midX + 28, y: midY + 18, exploded: false, isGasPump: true }
    );
    smashProps.push(
      { id: `sp_${cx}_${cy}_bs0`, kind: 'bus_stop', x: sidewalkMaxX - 10, y: midY + 48, rot: -Math.PI / 2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_k0`, kind: 'kiosk', x: sidewalkMinX + 12, y: midY + 52, rot: Math.PI / 2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_pl0`, kind: 'planter', x: midX - 54, y: midY + 48, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false }
    );
  } else {
    // High-density Downtown / Neonstrip Skyscrapers (3 towers or 2 towers + plaza kiosks!)
    const v1 = district === 'neonstrip' ? 3 : Math.floor(cellHash(cx, cy, 2) * 4);
    const v2 = district === 'neonstrip' ? 1 : Math.floor(cellHash(cx, cy, 3) * 4);
    const v3 = Math.floor(cellHash(cx, cy, 14) * 4);
    const tall = district === 'downtown';
    const h1 = (tall ? 130 : 98) + Math.floor(cellHash(cx, cy, 4) * (tall ? 210 : 120));
    const h2 = (tall ? 96 : 76) + Math.floor(cellHash(cx, cy, 5) * (tall ? 150 : 95));

    if (layoutRoll > 0.45) {
      pushBuilding({
        id: `b_${cx}_${cy}_0`,
        x: midX - 52,
        y: midY - 36,
        halfW: 36,
        halfH: 34,
        height: h1,
        variant: v1,
        district,
        hasNeonSign: true,
        hasAwning: false,
      });
      pushBuilding({
        id: `b_${cx}_${cy}_1`,
        x: midX + 52,
        y: midY + 34,
        halfW: 36,
        halfH: 34,
        height: h2,
        variant: v2,
        district,
        hasNeonSign: true,
        hasAwning: false,
      });
      pushBuilding({
        id: `b_${cx}_${cy}_2`,
        x: midX + 52,
        y: midY - 40,
        halfW: 30,
        halfH: 26,
        height: 58 + Math.floor(cellHash(cx, cy, 6) * 52),
        variant: v3,
        district,
        hasNeonSign: true,
        hasAwning: true,
      });
      pushTree(midX - 54, midY + 56, 'oak', 0.95);
      pushTree(midX - 18, midY + 56, 'pine', 0.9);
    } else {
      pushBuilding({
        id: `b_${cx}_${cy}_0`,
        x: midX,
        y: midY,
        halfW: 52,
        halfH: 48,
        height: h1 + 35,
        variant: v1,
        district,
        hasNeonSign: true,
        hasAwning: false,
      });
      pushTree(innerMinX + 14, innerMinY + 14, 'oak', 0.95);
      pushTree(innerMaxX - 14, innerMaxY - 14, 'oak', 0.95);
      pushTree(innerMaxX - 14, innerMinY + 14, 'pine', 0.95);
    }

    smashProps.push(
      { id: `sp_${cx}_${cy}_bs`, kind: 'bus_stop', x: sidewalkMinX + 8, y: midY, rot: Math.PI / 2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_k`, kind: 'kiosk', x: sidewalkMaxX - 10, y: midY + 8, rot: -Math.PI / 2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_dm`, kind: 'dumpster', x: innerMaxX - 10, y: midY - 56, rot: Math.PI, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_pl`, kind: 'planter', x: sidewalkMinX + 10, y: midY + 46, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false },
      { id: `sp_${cx}_${cy}_mb`, kind: 'mailbox', x: sidewalkMinX + 8, y: midY - 42, rot: 0, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false }
    );
  }

  // Dense curbside parked cars & delivery vans (2-3 per block!)
  if (cellHash(cx, cy, 88) < 0.88) {
    const col1 = PARKED_COLORS[Math.floor(cellHash(cx, cy, 89) * PARKED_COLORS.length)];
    parkedCars.push({
      id: `pc_${cx}_${cy}_0`,
      x: midX - 42,
      y: originY + HALF_ROAD - 16,
      angle: 0,
      color: col1,
      kind: cellHash(cx, cy, 189) < 0.28 ? 'van' : 'sedan',
      vx: 0,
      vy: 0,
      hit: false,
    });
    if (!isSpawnZone && cellHash(cx, cy, 90) < 0.72) {
      const col2 = PARKED_COLORS[Math.floor(cellHash(cx, cy, 91) * PARKED_COLORS.length)];
      parkedCars.push({
        id: `pc_${cx}_${cy}_1`,
        x: originX + HALF_ROAD - 16,
        y: midY + 24,
        angle: Math.PI / 2,
        color: col2,
        kind: cellHash(cx, cy, 191) < 0.3 ? 'van' : 'sedan',
        vx: 0,
        vy: 0,
        hit: false,
      });
    }
    if (!isSpawnZone && cellHash(cx, cy, 192) < 0.55) {
      const col3 = PARKED_COLORS[Math.floor(cellHash(cx, cy, 193) * PARKED_COLORS.length)];
      parkedCars.push({
        id: `pc_${cx}_${cy}_2`,
        x: midX + 36,
        y: originY + BLOCK_SIZE - HALF_ROAD + 16,
        angle: Math.PI,
        color: col3,
        kind: 'sedan',
        vx: 0,
        vy: 0,
        hit: false,
      });
    }
  }

  // Jump ramps along straight boulevards (~36% of cells)
  if (!isSpawnZone && cellHash(cx, cy, 7) < 0.36) {
    const horiz = cellHash(cx, cy, 8) > 0.5;
    if (horiz) {
      ramps.push({
        id: `r_${cx}_${cy}`,
        x: originX + BLOCK_SIZE * 0.5,
        y: originY,
        angle: cellHash(cx, cy, 9) > 0.5 ? 0 : Math.PI,
      });
    } else {
      ramps.push({
        id: `r_${cx}_${cy}`,
        x: originX,
        y: originY + BLOCK_SIZE * 0.5,
        angle: cellHash(cx, cy, 9) > 0.5 ? Math.PI / 2 : -Math.PI / 2,
      });
    }
  }

  // Coin drift lines
  if (cellHash(cx, cy, 11) < 0.78) {
    const horizontalArc = cellHash(cx, cy, 12) > 0.5;
    for (let i = 0; i < 4; i++) {
      coins.push({
        id: `c_${cx}_${cy}_${i}`,
        x: horizontalArc ? originX + 125 + i * 52 : originX + Math.sin(i * 0.8) * 28,
        y: horizontalArc ? originY + Math.sin(i * 0.8) * 28 : originY + 125 + i * 52,
      });
    }
  }

  // Orange traffic cones
  if (!isSpawnZone && cellHash(cx, cy, 15) < 0.45) {
    for (let i = 0; i < 3; i++) {
      smashProps.push({
        id: `cn_${cx}_${cy}_${i}`,
        kind: 'cone',
        x: originX + HALF_ROAD + 38 + i * 24,
        y: originY + HALF_ROAD - 8,
        rot: 0,
        vx: 0,
        vy: 0,
        z: 0,
        vz: 0,
        spin: 0,
        hit: false,
      });
    }
  }

  // Fire Hydrants (~75%)
  if (cellHash(cx, cy, 31) < 0.75) {
    hydrants.push({
      id: `hy_${cx}_${cy}`,
      x: sidewalkMinX + 4,
      y: midY + (cellHash(cx, cy, 32) - 0.5) * 90,
      smashed: false,
      geyserTimer: 0,
    });
  }

  // Sidewalk clutter: trash cans with bag piles, utility boxes, crates, tyres — every block, all smashable
  {
    const sides = [0, 1, 2, 3];
    const along = (k: number) => 0.18 + cellHash(cx, cy, 300 + k) * 0.64;
    const spot = (side: number, t: number, inset: number): [number, number, number] => {
      const span = (sidewalkMaxX - sidewalkMinX) * t;
      if (side === 0) return [sidewalkMinX + span, sidewalkMinY + inset, 0];
      if (side === 1) return [sidewalkMaxX - inset, sidewalkMinY + span, Math.PI / 2];
      if (side === 2) return [sidewalkMinX + span, sidewalkMaxY - inset, Math.PI];
      return [sidewalkMinX + inset, sidewalkMinY + span, -Math.PI / 2];
    };
    const add = (tag: string, kind: SmashPropKind, x: number, y: number, rot: number) =>
      smashProps.push({ id: `sp_${cx}_${cy}_${tag}`, kind, x, y, rot, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false });
    const groups = 2 + Math.floor(cellHash(cx, cy, 299) * 3);
    for (let gi = 0; gi < groups; gi++) {
      const side = sides[Math.floor(cellHash(cx, cy, 310 + gi) * 4)];
      const [x, y, rot] = spot(side, along(gi), 12);
      const tx = Math.cos(rot);
      const ty = Math.sin(rot);
      const roll = cellHash(cx, cy, 320 + gi);
      if (roll < 0.45) {
        // Bins with rubbish bags piled around them
        add(`tc${gi}a`, 'trash_can', x, y, rot);
        add(`tc${gi}b`, 'trash_can', x + tx * 6.5, y + ty * 6.5, rot + 0.4);
        const bags = 1 + Math.floor(cellHash(cx, cy, 330 + gi) * 3);
        for (let k = 0; k < bags; k++) add(`tb${gi}${k}`, 'trash_bag', x - tx * (5 + k * 4), y - ty * (5 + k * 4) + (k % 2) * 2, rot + k);
      } else if (roll < 0.62) {
        add(`ub${gi}`, 'utility_box', x, y, rot);
      } else if (roll < 0.82 || district === 'industrial' || district === 'bazaar') {
        add(`cr${gi}a`, 'crate', x, y, rot);
        add(`cr${gi}b`, 'crate', x + tx * 5.5, y + ty * 5.5, rot + 0.3);
        add(`cb${gi}`, 'cement_bag', x - tx * 5, y - ty * 5, rot);
      } else {
        for (let k = 0; k < 3; k++) add(`ty${gi}${k}`, 'tyre', x + tx * k * 4.6, y + ty * k * 4.6, rot + k * 0.7);
      }
    }
  }

  // Explosive Red Fuel Barrels
  if (!isSpawnZone && (district === 'industrial' || cellHash(cx, cy, 41) < 0.55)) {
    const bx = originX + (cellHash(cx, cy, 42) > 0.5 ? HALF_ROAD - 16 : -HALF_ROAD + 16);
    const by = originY + BLOCK_SIZE * 0.36;
    barrels.push(
      { id: `br_${cx}_${cy}_0`, x: bx, y: by, exploded: false },
      { id: `br_${cx}_${cy}_1`, x: bx + 13, y: by + 15, exploded: false }
    );
  }

  // Repair Kits / Medkits (~36%)
  if (!isSpawnZone && cellHash(cx, cy, 51) < 0.36) {
    medkits.push({
      id: `mk_${cx}_${cy}`,
      x: originX + (cellHash(cx, cy, 52) > 0.5 ? BLOCK_SIZE * 0.5 : 0),
      y: originY + (cellHash(cx, cy, 52) > 0.5 ? 0 : BLOCK_SIZE * 0.5),
      collected: false,
    });
  }

  // ── BUSTLING CROWDED SIDEWALKS, CROSSWALK WALKERS, DOGS, CATS & PIGEON FLOCKS (10–14 per block!) ──
  const livingCount = isSpawnZone ? 14 : 18 + Math.floor(cellHash(cx, cy, 60) * 9); // crowded streets
  for (let i = 0; i < livingCount; i++) {
    const side = i % 5; // 4 sidewalks + crosswalks!
    const t = 0.1 + cellHash(cx, cy, 61 + i * 3) * 0.8;
    let px = sidewalkMinX;
    let py = sidewalkMinY;
    let axis: 'x' | 'y' = 'x';
    if (side === 0) {
      px = sidewalkMinX + (sidewalkMaxX - sidewalkMinX) * t;
      py = sidewalkMinY - 2;
      axis = 'x';
    } else if (side === 1) {
      px = sidewalkMinX + (sidewalkMaxX - sidewalkMinX) * t;
      py = sidewalkMaxY + 2;
      axis = 'x';
    } else if (side === 2) {
      px = sidewalkMinX - 2;
      py = sidewalkMinY + (sidewalkMaxY - sidewalkMinY) * t;
      axis = 'y';
    } else if (side === 3) {
      px = sidewalkMaxX + 2;
      py = sidewalkMinY + (sidewalkMaxY - sidewalkMinY) * t;
      axis = 'y';
    } else {
      // Crosswalk pedestrians walking right across the zebra stripes!
      px = originX + (cellHash(cx, cy, 62 + i) - 0.5) * 80;
      py = originY + HALF_ROAD + 4;
      axis = 'x';
    }

    const speciesRoll = cellHash(cx, cy, 70 + i * 5);
    let kind: LivingKind = 'human';
    if (speciesRoll < 0.09) kind = 'dog';
    else if (speciesRoll < 0.17) kind = 'cat';
    else if (speciesRoll < 0.26) kind = 'pigeon';
    else if (speciesRoll < 0.32) kind = 'rat';

    const primaryColor =
      kind === 'dog'
        ? DOG_COATS[Math.floor(cellHash(cx, cy, 80 + i) * DOG_COATS.length)]
        : kind === 'cat'
          ? CAT_COATS[Math.floor(cellHash(cx, cy, 80 + i) * CAT_COATS.length)]
          : SHIRTS[Math.floor(cellHash(cx, cy, 80 + i) * SHIRTS.length)];

    livingSpawns.push({
      id: `lv_${cx}_${cy}_${i}`,
      x: px,
      y: py,
      kind,
      humanStyle: HUMAN_STYLES[Math.floor(cellHash(cx, cy, 84 + i) * HUMAN_STYLES.length)],
      primaryColor,
      secondaryColor: PANTS[Math.floor(cellHash(cx, cy, 90 + i) * PANTS.length)],
      hairColor: HAIRS[Math.floor(cellHash(cx, cy, 92 + i) * HAIRS.length)],
      skinColor: SKINS[Math.floor(cellHash(cx, cy, 94 + i) * SKINS.length)],
      patrolAxis: axis,
      dir: cellHash(cx, cy, 95 + i) > 0.5 ? 1 : -1,
    });
  }

  // ── Crowds: groups of people chatting on the pavement / waiting at the corner to cross
  const busy = district === 'bazaar' || district === 'downtown' || district === 'neonstrip';
  const crowdCount = isSpawnZone ? 1 : (busy ? 2 : 1) + (cellHash(cx, cy, 300) < 0.5 ? 1 : 0);
  const human = (id: string, x: number, y: number, salt: number, extra: Partial<LivingSpawn>): LivingSpawn => ({
    id,
    x,
    y,
    kind: 'human',
    humanStyle: HUMAN_STYLES[Math.floor(cellHash(cx, cy, salt) * HUMAN_STYLES.length)],
    primaryColor: SHIRTS[Math.floor(cellHash(cx, cy, salt + 1) * SHIRTS.length)],
    secondaryColor: PANTS[Math.floor(cellHash(cx, cy, salt + 2) * PANTS.length)],
    hairColor: HAIRS[Math.floor(cellHash(cx, cy, salt + 3) * HAIRS.length)],
    skinColor: SKINS[Math.floor(cellHash(cx, cy, salt + 4) * SKINS.length)],
    patrolAxis: 'x',
    dir: 1,
    ...extra,
  });
  for (let g = 0; g < crowdCount; g++) {
    const spot = Math.floor(cellHash(cx, cy, 310 + g) * 8);
    // 0-3: block corners (waiting to cross), 4-7: middle of a pavement
    const t = cellHash(cx, cy, 320 + g);
    const ax =
      spot === 0 || spot === 3 ? sidewalkMinX + 5 : spot === 1 || spot === 2 ? sidewalkMaxX - 5 : spot === 4 || spot === 5 ? sidewalkMinX + 30 + t * (sidewalkMaxX - sidewalkMinX - 60) : spot === 6 ? sidewalkMinX + 4 : sidewalkMaxX - 4;
    const ay =
      spot === 0 || spot === 1 ? sidewalkMinY + 5 : spot === 2 || spot === 3 ? sidewalkMaxY - 5 : spot === 4 ? sidewalkMinY + 4 : spot === 5 ? sidewalkMaxY - 4 : sidewalkMinY + 30 + t * (sidewalkMaxY - sidewalkMinY - 60);
    const n = 4 + Math.floor(cellHash(cx, cy, 330 + g) * (busy ? 5 : 3));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + cellHash(cx, cy, 340 + g * 10 + k) * 0.6;
      const r = 4.5 + cellHash(cx, cy, 360 + g * 10 + k) * 3.5;
      const x = ax + Math.cos(a) * r;
      const y = ay + Math.sin(a) * r;
      livingSpawns.push(human(`lc_${cx}_${cy}_${g}_${k}`, x, y, 400 + g * 40 + k * 5, { idle: true, face: Math.atan2(ay - y, ax - x) }));
    }
  }

  // ── Dog walkers: a person and their dog strolling side by side
  if (!isSpawnZone && cellHash(cx, cy, 500) < 0.6) {
    const t = 0.2 + cellHash(cx, cy, 501) * 0.6;
    const horiz = cellHash(cx, cy, 502) > 0.5;
    const x = horiz ? sidewalkMinX + (sidewalkMaxX - sidewalkMinX) * t : sidewalkMaxX + 6;
    const y = horiz ? sidewalkMaxY + 6 : sidewalkMinY + (sidewalkMaxY - sidewalkMinY) * t;
    const dir = cellHash(cx, cy, 503) > 0.5 ? 1 : -1;
    const axis = horiz ? 'x' : 'y';
    livingSpawns.push(human(`ldw_${cx}_${cy}`, x, y, 510, { patrolAxis: axis, dir }));
    livingSpawns.push({
      ...human(`ldd_${cx}_${cy}`, horiz ? x : x + 4, horiz ? y + 4 : y, 520, { patrolAxis: axis, dir }),
      kind: 'dog',
      primaryColor: DOG_COATS[Math.floor(cellHash(cx, cy, 521) * DOG_COATS.length)],
      idle: false,
    });
  }

  // ── Pigeon flocks pecking around plazas and corners
  const flocks = district === 'bazaar' || district === 'park' ? 2 : cellHash(cx, cy, 600) < 0.55 ? 1 : 0;
  for (let f = 0; f < flocks; f++) {
    const fx = sidewalkMinX + 10 + cellHash(cx, cy, 610 + f) * (sidewalkMaxX - sidewalkMinX - 20);
    const fy = cellHash(cx, cy, 612 + f) > 0.5 ? sidewalkMinY + 3 : sidewalkMaxY - 3;
    const n = 5 + Math.floor(cellHash(cx, cy, 614 + f) * 5);
    for (let k = 0; k < n; k++) {
      livingSpawns.push({
        ...human(`lpf_${cx}_${cy}_${f}_${k}`, fx + (cellHash(cx, cy, 620 + k) - 0.5) * 16, fy + (cellHash(cx, cy, 630 + k) - 0.5) * 8, 640 + k, {}),
        kind: 'pigeon',
        idle: true,
        face: cellHash(cx, cy, 650 + k) * Math.PI * 2,
      });
    }
  }

  // ── Horses: carriage / mounted-police horses walking in parks and the old bazaar
  if ((district === 'park' || district === 'bazaar') && !isSpawnZone) {
    const n = district === 'park' ? 2 : 1;
    for (let h = 0; h < n; h++) {
      const horiz = h % 2 === 0;
      const t = 0.15 + cellHash(cx, cy, 700 + h) * 0.7;
      livingSpawns.push({
        ...human(`lh_${cx}_${cy}_${h}`, horiz ? sidewalkMinX + (sidewalkMaxX - sidewalkMinX) * t : sidewalkMinX - 2, horiz ? sidewalkMinY - 2 : sidewalkMinY + (sidewalkMaxY - sidewalkMinY) * t, 710 + h, {
          patrolAxis: horiz ? 'x' : 'y',
          dir: cellHash(cx, cy, 720 + h) > 0.5 ? 1 : -1,
        }),
        kind: 'horse',
      });
    }
  }

  return {
    cx,
    cy,
    district,
    hasFountain,
    fountainX,
    fountainY,
    fountainDestroyed: false,
    fountainGeyserTimer: 0,
    buildings,
    trees,
    lamps,
    trafficLights,
    ramps,
    coins,
    smashProps,
    parkedCars,
    hydrants,
    barrels,
    medkits,
    livingSpawns,
  };
}

export function evaluateRampApproach(
  vx: number,
  vy: number,
  rampAngle: number
): 'launch' | 'block' | 'ignore' {
  const speed = Math.hypot(vx, vy);
  if (speed < 25) return 'ignore';
  const dot = (vx / speed) * Math.cos(rampAngle) + (vy / speed) * Math.sin(rampAngle);
  if (dot > 0.52 && speed > 115) return 'launch';
  if (dot < -0.25) return 'block';
  return 'ignore';
}

export function resolveCircleRectCollision(
  x: number,
  y: number,
  radius: number,
  rect: BuildingRect
): { hit: boolean; nx: number; ny: number; pushX: number; pushY: number } {
  const closestX = Math.max(rect.x - rect.halfW, Math.min(x, rect.x + rect.halfW));
  const closestY = Math.max(rect.y - rect.halfH, Math.min(y, rect.y + rect.halfH));
  const dx = x - closestX;
  const dy = y - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= radius * radius) {
    return { hit: false, nx: 0, ny: 0, pushX: 0, pushY: 0 };
  }
  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = radius - dist;
  return { hit: true, nx, ny, pushX: nx * overlap, pushY: ny * overlap };
}
