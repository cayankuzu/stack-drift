// Deterministic High-Density Multi-District Endless World Generator with Rolling Hills & Two-Sided Ramps

export const BLOCK_SIZE = 540;
export const ROAD_WIDTH = 200;
export const HALF_ROAD = ROAD_WIDTH / 2;
/** Height of the raised sidewalk slab above the road terrain. */
export const KERB_H = 1.4;

/** Symmetric 4-sided launch ramp dimensions (game units): driveable up & off from all 4 sides (+X, -X, +Y, -Y). */
export const RAMP_HL = 28;
export const RAMP_HW = 28;
export const RAMP_H = 11.5;
export const RAMP_CREST = 6;

/** Continuous smooth rolling terrain elevation (game units). Flat near initial spawn, sweeping hills everywhere else. */
export function getTerrainHeight(x: number, y: number): number {
  const dx = x - BLOCK_SIZE * 0.5;
  const dy = y;
  const dist = Math.hypot(dx, dy);
  const t = Math.max(0, Math.min(1, (dist - 190) / 380));
  const spawnBlend = t * t * (3 - 2 * t);
  if (spawnBlend <= 0) return 0;

  const env = 0.72 + 0.48 * Math.sin(x * 0.00055 + 0.6) * Math.cos(y * 0.00048 - 0.4);
  const raw =
    26 * Math.sin(x * 0.0024 + 0.35) * Math.cos(y * 0.0021 - 0.5) +
    15 * Math.sin(x * 0.0041 - y * 0.0033 + 1.2) +
    8 * Math.cos(y * 0.0052 + x * 0.0019);
  return raw * env * spawnBlend;
}

/** Analytical-style smooth terrain gradient (dh/dx, dh/dy) for aligning vehicles, ramps, and decals to hills. */
export function getTerrainSlope(x: number, y: number): { dhdx: number; dhdy: number } {
  const eps = 2.0;
  const dhdx = (getTerrainHeight(x + eps, y) - getTerrainHeight(x - eps, y)) / (eps * 2);
  const dhdy = (getTerrainHeight(x, y + eps) - getTerrainHeight(x, y - eps)) / (eps * 2);
  return { dhdx, dhdy };
}

export function isSidewalkAt(x: number, y: number): boolean {
  const lx = ((x % BLOCK_SIZE) + BLOCK_SIZE) % BLOCK_SIZE;
  const ly = ((y % BLOCK_SIZE) + BLOCK_SIZE) % BLOCK_SIZE;
  return lx > HALF_ROAD && lx < BLOCK_SIZE - HALF_ROAD && ly > HALF_ROAD && ly < BLOCK_SIZE - HALF_ROAD;
}

/** Total ground elevation at a world position: continuous rolling terrain + raised sidewalk kerb. */
export function groundHeightAt(x: number, y: number): number {
  return getTerrainHeight(x, y) + (isSidewalkAt(x, y) ? KERB_H : 0);
}

/** Symmetric 4-sided pyramid-tabletop ramp deck height in ramp-local coordinates (u, v). */
export function rampDeckHeightLocal(u: number, v: number): number {
  const d = Math.max(Math.abs(u), Math.abs(v));
  if (d > RAMP_HL) return 0;
  if (d <= RAMP_CREST) return RAMP_H;
  return RAMP_H * (1 - (d - RAMP_CREST) / (RAMP_HL - RAMP_CREST));
}

export type DistrictType = 'downtown' | 'industrial' | 'farm' | 'overpass' | 'plaza' | 'neonstrip';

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
  isBarn?: boolean;
  isSilo?: boolean;
  isOverpassPillar?: boolean;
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
  | 'fence'
  | 'hay_bale'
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

export type LivingKind = 'human' | 'dog' | 'cat' | 'pigeon' | 'rat' | 'horse' | 'cow' | 'sheep';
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
const DOG_COATS = [0xd97706, 0x78350f, 0xe5e7eb, 0x3f3f46, 0xb45309, 0x92400e];
const CAT_COATS = [0xf97316, 0x18181b, 0xf8fafc, 0x64748b];
const COW_COATS = [0xf8fafc, 0x92400e, 0x27272a, 0xd6d3d1];
const SHEEP_COATS = [0xf5f5f4, 0xe7e5e4, 0x44403c];
const HUMAN_STYLES: HumanStyle[] = ['casual', 'business', 'hoodie', 'tourist', 'punk'];

export function cellHash(cx: number, cy: number, salt = 0): number {
  let h = (Math.imul(cx, 374761393) + Math.imul(cy, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/**
 * Domain-warped organic multi-district macro layout so the endless world never repeats square grids.
 */
export function getDistrictForCell(cx: number, cy: number): DistrictType {
  if (cx === 0 && cy === 0) return 'downtown';
  if (cx === 1 && cy === 0) return 'plaza';
  if (cx === 2 && cy === 0) return 'farm';
  if (cx === 0 && cy === 1) return 'overpass';
  if (cx === -1 && cy === 0) return 'industrial';
  if (cx === 0 && cy === -1) return 'neonstrip';

  // Organic domain warp breaks grid repetition
  const wx = cx + Math.sin(cy * 0.65 + 0.7) * 1.4 + Math.cos((cx + cy) * 0.35) * 0.8;
  const wy = cy + Math.cos(cx * 0.6 - 0.5) * 1.4 + Math.sin((cx - cy) * 0.35) * 0.8;
  const rx = Math.floor(wx / 2.2);
  const ry = Math.floor(wy / 2.2);
  const roll = cellHash(rx, ry, 777);
  if (roll < 0.18) return 'downtown';
  if (roll < 0.36) return 'plaza';
  if (roll < 0.54) return 'farm';
  if (roll < 0.7) return 'industrial';
  if (roll < 0.85) return 'overpass';
  return 'neonstrip';
}

export const DISTRICT_LABELS: Record<DistrictType, string> = {
  downtown: 'MERKEZ GÖKDELENLER',
  industrial: 'LİMAN & SANAYİ',
  farm: 'KIRSAL ÇİFTLİK TEPELERİ',
  overpass: 'OTOYOL & VİYADÜK',
  plaza: 'YIKIM MEYDANI',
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

  const innerMinX = originX + HALF_ROAD + 24;
  const innerMaxX = originX + BLOCK_SIZE - HALF_ROAD - 24;
  const innerMinY = originY + HALF_ROAD + 24;
  const innerMaxY = originY + BLOCK_SIZE - HALF_ROAD - 24;
  const midX = (innerMinX + innerMaxX) / 2;
  const midY = (innerMinY + innerMaxY) / 2;
  const jx = (cellHash(cx, cy, 901) - 0.5) * 18;
  const jy = (cellHash(cx, cy, 902) - 0.5) * 18;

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
  const fountainX = midX + jx * 0.4;
  const fountainY = midY + jy * 0.4;

  // Street lamps around corners (fewer in rural farm hills for authentic countryside feel)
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

  // Intersection traffic lights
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

  /** Every single building in the game is 100% destructible with thrilling, responsive structural HP! */
  const pushBuilding = (b: Omit<BuildingRect, 'hp' | 'maxHp' | 'destroyed'>) => {
    // Clamp inside road margin so no building ever blocks the wide boulevards
    const minX = originX + HALF_ROAD + 2 + b.halfW;
    const maxX = originX + BLOCK_SIZE - HALF_ROAD - 2 - b.halfW;
    const minY = originY + HALF_ROAD + 2 + b.halfH;
    const maxY = originY + BLOCK_SIZE - HALF_ROAD - 2 - b.halfH;
    const x = Math.max(minX, Math.min(maxX, b.x));
    const y = Math.max(minY, Math.min(maxY, b.y));
    const maxHp = b.isContainer || b.isBarn || b.isSilo
      ? 24
      : b.isGasStation || b.isOverpassPillar
        ? 30
        : Math.round(Math.min(78, 32 + b.height * 0.22));
    buildings.push({ ...b, x, y, hp: maxHp, maxHp, destroyed: false });
  };

  const addProp = (tag: string, kind: SmashPropKind, x: number, y: number, rot: number, accentColor?: number) => {
    smashProps.push({ id: `sp_${cx}_${cy}_${tag}`, kind, x, y, rot, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, hit: false, accentColor });
  };

  // ── DISTRICT-SPECIFIC NON-REPETITIVE ARCHITECTURE ──
  if (isSpawnZone) {
    // Iconic central demolition plaza with fountain, destructible shops, café patio & a nearby stunt ramp
    hasFountain = true;
    pushBuilding({
      id: `b_${cx}_${cy}_sw`,
      x: innerMinX + 46,
      y: innerMinY + 42,
      halfW: 34,
      halfH: 30,
      height: 76,
      variant: 0,
      district,
      hasNeonSign: true,
      hasAwning: true,
    });
    pushBuilding({
      id: `b_${cx}_${cy}_ne`,
      x: innerMaxX - 46,
      y: innerMaxY - 42,
      halfW: 36,
      halfH: 32,
      height: 118,
      variant: 1,
      district,
      hasNeonSign: true,
      hasAwning: false,
    });
    pushTree(innerMaxX - 24, innerMinY + 24, 'oak', 1.1);
    pushTree(innerMinX + 24, innerMaxY - 24, 'pine', 1.15);
    addProp('b1', 'bench', midX - 46, midY, Math.PI / 2);
    addProp('b2', 'bench', midX + 46, midY, -Math.PI / 2);
    addProp('k0', 'kiosk', midX, innerMinY + 18, 0);
    addProp('ct0', 'cafe_table', midX - 48, midY + 54, 0, 0xe11d48);
    addProp('ct1', 'cafe_table', midX + 48, midY + 54, 0.4, 0x2563eb);
    addProp('pl0', 'planter', sidewalkMinX + 14, midY - 34, 0);
    addProp('pl1', 'planter', sidewalkMaxX - 14, midY + 34, 0);
    // Right in front of spawn down the main boulevard: an inviting two-sided launch ramp!
    ramps.push({ id: `r_spawn`, x: originX + BLOCK_SIZE * 0.85, y: originY, angle: 0 });
  } else if (district === 'farm') {
    // Rural Farm Hills: red barns, cylindrical silos, wooden fences, hay bales, sprawling trees & livestock!
    const barnX = midX + jx * 1.4 - (layoutRoll > 0.5 ? 54 : -48);
    const barnY = midY + jy * 1.4 - 36;
    pushBuilding({
      id: `b_${cx}_${cy}_barn`,
      x: barnX,
      y: barnY,
      halfW: 38,
      halfH: 28,
      height: 36,
      variant: 0,
      district,
      hasNeonSign: false,
      hasAwning: false,
      isBarn: true,
    });
    pushBuilding({
      id: `b_${cx}_${cy}_silo`,
      x: barnX + (layoutRoll > 0.5 ? 58 : -58),
      y: barnY + 6,
      halfW: 16,
      halfH: 16,
      height: 58,
      variant: 1,
      district,
      hasNeonSign: false,
      hasAwning: false,
      isSilo: true,
    });
    if (layoutRoll < 0.45) {
      pushBuilding({
        id: `b_${cx}_${cy}_barn2`,
        x: midX + (layoutRoll > 0.25 ? 48 : -48),
        y: midY + 66,
        halfW: 30,
        halfH: 22,
        height: 30,
        variant: 2,
        district,
        hasNeonSign: false,
        hasAwning: false,
        isBarn: true,
      });
    }
    // Wooden pasture fences + hay bales (all 100% smashable!)
    for (let f = 0; f < 4; f++) {
      addProp(`fn_${f}`, 'fence', innerMinX + 34 + f * 58, innerMaxY - 12, 0);
      addProp(`fn2_${f}`, 'fence', innerMinX + 12, innerMinY + 34 + f * 58, Math.PI / 2);
    }
    for (let hb = 0; hb < 6; hb++) {
      const hx = innerMinX + 36 + cellHash(cx, cy, 410 + hb) * (innerMaxX - innerMinX - 72);
      const hy = innerMinY + 36 + cellHash(cx, cy, 420 + hb) * (innerMaxY - innerMinY - 72);
      addProp(`hb_${hb}`, 'hay_bale', hx, hy, cellHash(cx, cy, 430 + hb) * Math.PI);
    }
    // Scattered rural oak & pine groves
    for (let ti = 0; ti < 10; ti++) {
      const tx = innerMinX + 18 + cellHash(cx, cy, 100 + ti) * (innerMaxX - innerMinX - 36);
      const ty = innerMinY + 18 + cellHash(cx, cy, 130 + ti) * (innerMaxY - innerMinY - 36);
      if (Math.hypot(tx - barnX, ty - barnY) < 62) continue;
      pushTree(tx, ty, ti % 3 === 0 ? 'pine' : 'oak', 0.9 + cellHash(cx, cy, 150 + ti) * 0.55);
    }
  } else if (district === 'overpass') {
    // Highway Overpass & Stunt Zone: destructible concrete support pillars, gas station / toll kiosks, giant double-sided stunt ramps!
    pushBuilding({
      id: `b_${cx}_${cy}_op0`,
      x: midX - 68,
      y: midY - 48,
      halfW: 24,
      halfH: 24,
      height: 54,
      variant: 4,
      district,
      hasNeonSign: true,
      hasAwning: false,
      isOverpassPillar: true,
    });
    pushBuilding({
      id: `b_${cx}_${cy}_op1`,
      x: midX + 68,
      y: midY + 48,
      halfW: 24,
      halfH: 24,
      height: 54,
      variant: 4,
      district,
      hasNeonSign: true,
      hasAwning: false,
      isOverpassPillar: true,
    });
    if (layoutRoll < 0.55) {
      pushBuilding({
        id: `b_${cx}_${cy}_gas`,
        x: midX + 44,
        y: midY - 62,
        halfW: 48,
        halfH: 24,
        height: 30,
        variant: 3,
        district,
        hasNeonSign: true,
        hasAwning: false,
        isGasStation: true,
      });
      barrels.push(
        { id: `gp_${cx}_${cy}_0`, x: midX + 20, y: midY - 12, exploded: false, isGasPump: true },
        { id: `gp_${cx}_${cy}_1`, x: midX + 68, y: midY - 12, exploded: false, isGasPump: true }
      );
    }
    // Two-sided stunt ramp right in the overpass plaza!
    ramps.push({ id: `r_op_${cx}_${cy}`, x: midX - 18, y: midY + 18, angle: layoutRoll > 0.5 ? 0 : Math.PI / 2 });
    for (let i = 0; i < 4; i++) {
      addProp(`br_${i}`, 'barrier', innerMinX + 24 + i * 38, innerMinY + 14, 0);
    }
    addProp('k0', 'kiosk', innerMinX + 26, midY + 64, Math.PI / 2);
    pushTree(innerMaxX - 18, innerMaxY - 18, 'pine', 1.1);
  } else if (district === 'industrial') {
    // Industrial Docks: giant warehouses + stacked shipping containers + explosive barrel yards
    if (layoutRoll > 0.42) {
      pushBuilding({
        id: `b_${cx}_${cy}_0`,
        x: midX - 58 + jx * 0.6,
        y: midY - 14 + jy * 0.6,
        halfW: 52,
        halfH: 62,
        height: 52 + Math.floor(cellHash(cx, cy, 4) * 34),
        variant: 4,
        district,
        hasNeonSign: false,
        hasAwning: false,
      });
      for (let ci = 0; ci < 3; ci++) {
        pushBuilding({
          id: `b_${cx}_${cy}_c${ci}`,
          x: midX + 64,
          y: midY - 56 + ci * 56,
          halfW: 38,
          halfH: 18,
          height: ci === 1 ? 40 : 24,
          variant: 4,
          district,
          hasNeonSign: false,
          hasAwning: false,
          isContainer: true,
          containerColor: CONTAINER_COLORS[Math.floor(cellHash(cx, cy, 19 + ci) * CONTAINER_COLORS.length)],
        });
      }
    } else {
      for (let ci = 0; ci < 4; ci++) {
        const sx = ci % 2 === 0 ? -58 : 58;
        const sy = ci < 2 ? -52 : 52;
        pushBuilding({
          id: `b_${cx}_${cy}_c${ci}`,
          x: midX + sx,
          y: midY + sy,
          halfW: 42,
          halfH: 20,
          height: 24 + (ci % 2) * 16,
          variant: 4,
          district,
          hasNeonSign: false,
          hasAwning: false,
          isContainer: true,
          containerColor: CONTAINER_COLORS[(ci + Math.abs(cx + cy)) % CONTAINER_COLORS.length],
        });
      }
    }
    addProp('d0', 'dumpster', innerMinX + 16, midY + 74, 0);
    addProp('d1', 'dumpster', innerMaxX - 16, midY - 74, Math.PI);
    addProp('br0', 'barrier', originX + HALF_ROAD + 24, originY + HALF_ROAD - 12, 0);
    addProp('br1', 'barrier', originX + HALF_ROAD + 64, originY + HALF_ROAD - 12, 0);
  } else if (district === 'plaza') {
    // Demolition Plaza & Historic Bazaar: open arena, fountains, destructible brick shops, cafés, barrel stacks & stunt ramp
    hasFountain = layoutRoll > 0.35;
    pushBuilding({
      id: `b_${cx}_${cy}_0`,
      x: midX - 72 + jx * 0.5,
      y: midY - 56 + jy * 0.5,
      halfW: 42,
      halfH: 38,
      height: 58 + Math.floor(cellHash(cx, cy, 4) * 44),
      variant: 0,
      district,
      hasNeonSign: true,
      hasAwning: true,
    });
    pushBuilding({
      id: `b_${cx}_${cy}_1`,
      x: midX + 72 - jx * 0.5,
      y: midY + 52 - jy * 0.5,
      halfW: 42,
      halfH: 38,
      height: 52 + Math.floor(cellHash(cx, cy, 5) * 42),
      variant: 2,
      district,
      hasNeonSign: true,
      hasAwning: true,
    });
    pushTree(midX + 68, midY - 68, 'oak', 1.05);
    pushTree(midX - 68, midY + 68, 'oak', 1.0);
    const u1 = UMBRELLA_COLORS[Math.floor(cellHash(cx, cy, 201) * UMBRELLA_COLORS.length)];
    const u2 = UMBRELLA_COLORS[Math.floor(cellHash(cx, cy, 202) * UMBRELLA_COLORS.length)];
    addProp('ct0', 'cafe_table', midX - 64, midY + 34, 0, u1);
    addProp('ct1', 'cafe_table', midX - 28, midY + 34, 0.3, u1);
    addProp('ct2', 'cafe_table', midX + 64, midY - 34, 0.2, u2);
    addProp('ct3', 'cafe_table', midX + 28, midY - 34, 0.5, u2);
    addProp('k0', 'kiosk', midX, midY + 84, Math.PI);
    addProp('mb0', 'mailbox', sidewalkMinX + 8, midY + 42, 0);
    addProp('pl0', 'planter', sidewalkMaxX - 10, midY - 42, 0);
    if (!hasFountain) {
      ramps.push({ id: `r_plz_${cx}_${cy}`, x: midX, y: midY, angle: layoutRoll > 0.18 ? 0 : Math.PI / 2 });
    }
  } else if (district === 'neonstrip' && layoutRoll < 0.42) {
    pushBuilding({
      id: `b_${cx}_${cy}_gas`,
      x: midX,
      y: midY - 58,
      halfW: 62,
      halfH: 26,
      height: 32,
      variant: 3,
      district,
      hasNeonSign: true,
      hasAwning: false,
      isGasStation: true,
    });
    barrels.push(
      { id: `gp_${cx}_${cy}_0`, x: midX - 32, y: midY + 18, exploded: false, isGasPump: true },
      { id: `gp_${cx}_${cy}_1`, x: midX + 32, y: midY + 18, exploded: false, isGasPump: true }
    );
    addProp('bs0', 'bus_stop', sidewalkMaxX - 10, midY + 62, -Math.PI / 2);
    addProp('k0', 'kiosk', sidewalkMinX + 14, midY + 66, Math.PI / 2);
    addProp('pl0', 'planter', midX - 64, midY + 60, 0);
  } else {
    // High-density Downtown / Neonstrip Skyscrapers (varied asymmetric clusters so no two blocks look the same!)
    const v1 = district === 'neonstrip' ? 3 : Math.floor(cellHash(cx, cy, 2) * 4);
    const v2 = district === 'neonstrip' ? 1 : Math.floor(cellHash(cx, cy, 3) * 4);
    const v3 = Math.floor(cellHash(cx, cy, 14) * 4);
    const tall = district === 'downtown';
    const h1 = (tall ? 140 : 102) + Math.floor(cellHash(cx, cy, 4) * (tall ? 200 : 120));
    const h2 = (tall ? 96 : 74) + Math.floor(cellHash(cx, cy, 5) * (tall ? 145 : 95));

    if (layoutRoll > 0.42) {
      pushBuilding({
        id: `b_${cx}_${cy}_0`,
        x: midX - 66 + jx * 0.5,
        y: midY - 52 + jy * 0.5,
        halfW: 44,
        halfH: 40,
        height: h1,
        variant: v1,
        district,
        hasNeonSign: true,
        hasAwning: false,
      });
      pushBuilding({
        id: `b_${cx}_${cy}_1`,
        x: midX + 64 - jx * 0.4,
        y: midY + 52 - jy * 0.4,
        halfW: 42,
        halfH: 40,
        height: h2,
        variant: v2,
        district,
        hasNeonSign: true,
        hasAwning: false,
      });
      pushBuilding({
        id: `b_${cx}_${cy}_2`,
        x: midX + 66,
        y: midY - 58,
        halfW: 34,
        halfH: 30,
        height: 60 + Math.floor(cellHash(cx, cy, 6) * 58),
        variant: v3,
        district,
        hasNeonSign: true,
        hasAwning: true,
      });
      pushTree(midX - 66, midY + 72, 'oak', 1.0);
      pushTree(midX - 24, midY + 72, 'pine', 0.95);
    } else {
      pushBuilding({
        id: `b_${cx}_${cy}_0`,
        x: midX + jx * 0.6,
        y: midY + jy * 0.6,
        halfW: 64,
        halfH: 58,
        height: h1 + 35,
        variant: v1,
        district,
        hasNeonSign: true,
        hasAwning: false,
      });
      pushTree(innerMinX + 18, innerMinY + 18, 'oak', 1.0);
      pushTree(innerMaxX - 18, innerMaxY - 18, 'oak', 1.0);
      pushTree(innerMaxX - 18, innerMinY + 18, 'pine', 1.0);
    }

    addProp('bs', 'bus_stop', sidewalkMinX + 10, midY, Math.PI / 2);
    addProp('k', 'kiosk', sidewalkMaxX - 12, midY + 10, -Math.PI / 2);
    addProp('dm', 'dumpster', innerMaxX - 14, midY - 72, Math.PI);
    addProp('pl', 'planter', sidewalkMinX + 12, midY + 56, 0);
    addProp('mb', 'mailbox', sidewalkMinX + 10, midY - 52, 0);
  }

  // Curbside parked cars & vans (2–3 per block along wide boulevards)
  if (cellHash(cx, cy, 88) < 0.85) {
    const col1 = PARKED_COLORS[Math.floor(cellHash(cx, cy, 89) * PARKED_COLORS.length)];
    parkedCars.push({
      id: `pc_${cx}_${cy}_0`,
      x: midX - 48,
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
        y: midY + 28,
        angle: Math.PI / 2,
        color: col2,
        kind: cellHash(cx, cy, 191) < 0.3 ? 'van' : 'sedan',
        vx: 0,
        vy: 0,
        hit: false,
      });
    }
    if (!isSpawnZone && cellHash(cx, cy, 192) < 0.5) {
      const col3 = PARKED_COLORS[Math.floor(cellHash(cx, cy, 193) * PARKED_COLORS.length)];
      parkedCars.push({
        id: `pc_${cx}_${cy}_2`,
        x: midX + 42,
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

  // Two-sided launch ramps along straight wide boulevards (~46% of cells!)
  if (!isSpawnZone && cellHash(cx, cy, 7) < 0.46) {
    const horiz = cellHash(cx, cy, 8) > 0.5;
    if (horiz) {
      ramps.push({
        id: `r_${cx}_${cy}`,
        x: originX + BLOCK_SIZE * 0.5,
        y: originY,
        angle: 0,
      });
    } else {
      ramps.push({
        id: `r_${cx}_${cy}`,
        x: originX,
        y: originY + BLOCK_SIZE * 0.5,
        angle: Math.PI / 2,
      });
    }
  }

  // Coin drift arcs
  if (cellHash(cx, cy, 11) < 0.8) {
    const horizontalArc = cellHash(cx, cy, 12) > 0.5;
    for (let i = 0; i < 5; i++) {
      coins.push({
        id: `c_${cx}_${cy}_${i}`,
        x: horizontalArc ? originX + 140 + i * 62 : originX + Math.sin(i * 0.8) * 34,
        y: horizontalArc ? originY + Math.sin(i * 0.8) * 34 : originY + 140 + i * 62,
      });
    }
  }

  // Orange traffic cones
  if (!isSpawnZone && cellHash(cx, cy, 15) < 0.5) {
    for (let i = 0; i < 4; i++) {
      addProp(`cn_${i}`, 'cone', originX + HALF_ROAD + 38 + i * 26, originY + HALF_ROAD - 8, 0);
    }
  }

  // Fire Hydrants
  if (cellHash(cx, cy, 31) < 0.78) {
    hydrants.push({
      id: `hy_${cx}_${cy}`,
      x: sidewalkMinX + 4,
      y: midY + (cellHash(cx, cy, 32) - 0.5) * 110,
      smashed: false,
      geyserTimer: 0,
    });
  }

  // Dense Poly Haven sidewalk clutter (all smashable!)
  {
    const along = (k: number) => 0.16 + cellHash(cx, cy, 300 + k) * 0.68;
    const spot = (side: number, t: number, inset: number): [number, number, number] => {
      const span = (sidewalkMaxX - sidewalkMinX) * t;
      if (side === 0) return [sidewalkMinX + span, sidewalkMinY + inset, 0];
      if (side === 1) return [sidewalkMaxX - inset, sidewalkMinY + span, Math.PI / 2];
      if (side === 2) return [sidewalkMinX + span, sidewalkMaxY - inset, Math.PI];
      return [sidewalkMinX + inset, sidewalkMinY + span, -Math.PI / 2];
    };
    const groups = 3 + Math.floor(cellHash(cx, cy, 299) * 3);
    for (let gi = 0; gi < groups; gi++) {
      const side = Math.floor(cellHash(cx, cy, 310 + gi) * 4);
      const [x, y, rot] = spot(side, along(gi), 12);
      const tx = Math.cos(rot);
      const ty = Math.sin(rot);
      const roll = cellHash(cx, cy, 320 + gi);
      if (roll < 0.42) {
        addProp(`tc${gi}a`, 'trash_can', x, y, rot);
        addProp(`tc${gi}b`, 'trash_can', x + tx * 6.5, y + ty * 6.5, rot + 0.4);
        const bags = 1 + Math.floor(cellHash(cx, cy, 330 + gi) * 3);
        for (let k = 0; k < bags; k++) addProp(`tb${gi}${k}`, 'trash_bag', x - tx * (5 + k * 4), y - ty * (5 + k * 4) + (k % 2) * 2, rot + k);
      } else if (roll < 0.6) {
        addProp(`ub${gi}`, 'utility_box', x, y, rot);
      } else if (roll < 0.82 || district === 'industrial' || district === 'plaza') {
        addProp(`cr${gi}a`, 'crate', x, y, rot);
        addProp(`cr${gi}b`, 'crate', x + tx * 5.5, y + ty * 5.5, rot + 0.3);
        addProp(`cb${gi}`, 'cement_bag', x - tx * 5, y - ty * 5, rot);
      } else {
        for (let k = 0; k < 3; k++) addProp(`ty${gi}${k}`, 'tyre', x + tx * k * 4.6, y + ty * k * 4.6, rot + k * 0.7);
      }
    }
  }

  // Explosive Red Fuel Barrels (more clusters in industrial & demolition plaza!)
  if (!isSpawnZone && (district === 'industrial' || district === 'plaza' || cellHash(cx, cy, 41) < 0.62)) {
    const bx = originX + (cellHash(cx, cy, 42) > 0.5 ? HALF_ROAD - 16 : -HALF_ROAD + 16);
    const by = originY + BLOCK_SIZE * 0.36;
    barrels.push(
      { id: `br_${cx}_${cy}_0`, x: bx, y: by, exploded: false },
      { id: `br_${cx}_${cy}_1`, x: bx + 13, y: by + 15, exploded: false },
      { id: `br_${cx}_${cy}_2`, x: bx - 10, y: by + 18, exploded: false }
    );
  }

  // Repair Kits / Medkits
  if (!isSpawnZone && cellHash(cx, cy, 51) < 0.38) {
    medkits.push({
      id: `mk_${cx}_${cy}`,
      x: originX + (cellHash(cx, cy, 52) > 0.5 ? BLOCK_SIZE * 0.5 : 0),
      y: originY + (cellHash(cx, cy, 52) > 0.5 ? 0 : BLOCK_SIZE * 0.5),
      collected: false,
    });
  }

  // ── MASSIVELY DENSE CARMAGEDDON CROWDS & ROAMING ANIMALS (45–70+ per block!) ──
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

  const livingCount = isSpawnZone ? 34 : 42 + Math.floor(cellHash(cx, cy, 60) * 18);
  for (let i = 0; i < livingCount; i++) {
    const side = i % 6; // 4 sidewalks + 2 zebra crosswalks
    const t = 0.08 + cellHash(cx, cy, 61 + i * 3) * 0.84;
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
    } else if (side === 4) {
      // Crosswalk pedestrians walking right across the wide boulevard!
      px = originX + (cellHash(cx, cy, 62 + i) - 0.5) * 110;
      py = originY + HALF_ROAD + 4;
      axis = 'x';
    } else {
      px = originX + HALF_ROAD + 4;
      py = originY + (cellHash(cx, cy, 63 + i) - 0.5) * 110;
      axis = 'y';
    }

    const speciesRoll = cellHash(cx, cy, 70 + i * 5);
    let kind: LivingKind = 'human';
    if (speciesRoll < 0.09) kind = 'dog';
    else if (speciesRoll < 0.14) kind = 'cat';
    else if (speciesRoll < 0.21) kind = 'pigeon';
    else if (speciesRoll < 0.28) kind = 'rat';
    else if (district === 'farm' && speciesRoll < 0.42) kind = 'cow';
    else if (district === 'farm' && speciesRoll < 0.56) kind = 'sheep';

    const primaryColor =
      kind === 'dog'
        ? DOG_COATS[Math.floor(cellHash(cx, cy, 80 + i) * DOG_COATS.length)]
        : kind === 'cat'
          ? CAT_COATS[Math.floor(cellHash(cx, cy, 80 + i) * CAT_COATS.length)]
          : kind === 'cow'
            ? COW_COATS[Math.floor(cellHash(cx, cy, 80 + i) * COW_COATS.length)]
            : kind === 'sheep'
              ? SHEEP_COATS[Math.floor(cellHash(cx, cy, 80 + i) * SHEEP_COATS.length)]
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

  // Dense street-corner & plaza pedestrian crowds!
  const busy = district === 'plaza' || district === 'downtown' || district === 'neonstrip';
  const crowdCount = isSpawnZone ? 3 : busy ? 4 : 2;
  for (let g = 0; g < crowdCount; g++) {
    const spot = Math.floor(cellHash(cx, cy, 310 + g) * 8);
    const t = cellHash(cx, cy, 320 + g);
    const ax =
      spot === 0 || spot === 3
        ? sidewalkMinX + 6
        : spot === 1 || spot === 2
          ? sidewalkMaxX - 6
          : spot === 4 || spot === 5
            ? sidewalkMinX + 35 + t * (sidewalkMaxX - sidewalkMinX - 70)
            : spot === 6
              ? sidewalkMinX + 5
              : sidewalkMaxX - 5;
    const ay =
      spot === 0 || spot === 1
        ? sidewalkMinY + 6
        : spot === 2 || spot === 3
          ? sidewalkMaxY - 6
          : spot === 4
            ? sidewalkMinY + 5
            : spot === 5
              ? sidewalkMaxY - 5
              : sidewalkMinY + 35 + t * (sidewalkMaxY - sidewalkMinY - 70);
    const n = 6 + Math.floor(cellHash(cx, cy, 330 + g) * (busy ? 6 : 4));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + cellHash(cx, cy, 340 + g * 10 + k) * 0.6;
      const r = 4.5 + cellHash(cx, cy, 360 + g * 10 + k) * 4.5;
      const x = ax + Math.cos(a) * r;
      const y = ay + Math.sin(a) * r;
      livingSpawns.push(human(`lc_${cx}_${cy}_${g}_${k}`, x, y, 400 + g * 40 + k * 5, { idle: true, face: Math.atan2(ay - y, ax - x) }));
    }
  }

  // Roaming livestock herds (cows, sheep, horses) in Farm Hills & scattered horses/cows/dogs citywide!
  if (district === 'farm') {
    // Herd of cows
    for (let c = 0; c < 6; c++) {
      const x = innerMinX + 32 + cellHash(cx, cy, 740 + c) * (innerMaxX - innerMinX - 64);
      const y = innerMinY + 32 + cellHash(cx, cy, 750 + c) * (innerMaxY - innerMinY - 64);
      livingSpawns.push({
        ...human(`lcow_${cx}_${cy}_${c}`, x, y, 760 + c, {
          patrolAxis: c % 2 === 0 ? 'x' : 'y',
          dir: c % 2 === 0 ? 1 : -1,
        }),
        kind: 'cow',
        primaryColor: COW_COATS[c % COW_COATS.length],
      });
    }
    // Flock of sheep
    for (let s = 0; s < 8; s++) {
      const x = innerMinX + 26 + cellHash(cx, cy, 770 + s) * (innerMaxX - innerMinX - 52);
      const y = innerMinY + 26 + cellHash(cx, cy, 780 + s) * (innerMaxY - innerMinY - 52);
      livingSpawns.push({
        ...human(`lsh_${cx}_${cy}_${s}`, x, y, 790 + s, {
          patrolAxis: s % 2 === 0 ? 'x' : 'y',
          dir: s % 3 === 0 ? 1 : -1,
        }),
        kind: 'sheep',
        primaryColor: SHEEP_COATS[s % SHEEP_COATS.length],
      });
    }
  }

  // Roaming Horses (dense in farm & plaza, occasional mounted horses in downtown!)
  const horseN = district === 'farm' ? 3 : district === 'plaza' ? 2 : cellHash(cx, cy, 705) < 0.45 ? 1 : 0;
  for (let h = 0; h < horseN; h++) {
    const horiz = h % 2 === 0;
    const t = 0.15 + cellHash(cx, cy, 700 + h) * 0.7;
    livingSpawns.push({
      ...human(
        `lh_${cx}_${cy}_${h}`,
        horiz ? sidewalkMinX + (sidewalkMaxX - sidewalkMinX) * t : sidewalkMinX - 3,
        horiz ? sidewalkMinY - 3 : sidewalkMinY + (sidewalkMaxY - sidewalkMinY) * t,
        710 + h,
        { patrolAxis: horiz ? 'x' : 'y', dir: cellHash(cx, cy, 720 + h) > 0.5 ? 1 : -1 }
      ),
      kind: 'horse',
    });
  }

  // Roaming city cow/sheep surprises on green plazas & dog packs
  if (district === 'plaza' || isSpawnZone) {
    for (let k = 0; k < 2; k++) {
      livingSpawns.push({
        ...human(`lpc_${cx}_${cy}_${k}`, midX + (k === 0 ? -36 : 36), midY + (k === 0 ? -32 : 32), 820 + k, {
          patrolAxis: k === 0 ? 'x' : 'y',
          dir: 1,
        }),
        kind: k === 0 ? 'cow' : 'sheep',
        primaryColor: k === 0 ? COW_COATS[0] : SHEEP_COATS[0],
      });
    }
  }

  // Dog walkers + pigeon flocks
  if (cellHash(cx, cy, 500) < 0.75) {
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

  const flocks = district === 'plaza' || district === 'farm' ? 2 : cellHash(cx, cy, 600) < 0.6 ? 1 : 0;
  for (let f = 0; f < flocks; f++) {
    const fx = sidewalkMinX + 12 + cellHash(cx, cy, 610 + f) * (sidewalkMaxX - sidewalkMinX - 24);
    const fy = cellHash(cx, cy, 612 + f) > 0.5 ? sidewalkMinY + 3 : sidewalkMaxY - 3;
    const n = 5 + Math.floor(cellHash(cx, cy, 614 + f) * 4);
    for (let k = 0; k < n; k++) {
      livingSpawns.push({
        ...human(`lpf_${cx}_${cy}_${f}_${k}`, fx + (cellHash(cx, cy, 620 + k) - 0.5) * 18, fy + (cellHash(cx, cy, 630 + k) - 0.5) * 9, 640 + k, {}),
        kind: 'pigeon',
        idle: true,
        face: cellHash(cx, cy, 650 + k) * Math.PI * 2,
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

/**
 * 4-sided launch ramp evaluation: approaching from ANY of the 4 sides (+X, -X, +Y, -Y) at speed launches cleanly!
 * Never blocks from any face.
 */
export function evaluateRampApproach(
  vx: number,
  vy: number,
  rampAngle: number
): 'launch' | 'ignore' {
  const speed = Math.hypot(vx, vy);
  if (speed < 25) return 'ignore';
  const c = Math.cos(rampAngle);
  const s = Math.sin(rampAngle);
  const alignA = Math.abs((vx / speed) * c + (vy / speed) * s);
  const alignB = Math.abs(-(vx / speed) * s + (vy / speed) * c);
  if (Math.max(alignA, alignB) > 0.52 && speed > 95) return 'launch';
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
