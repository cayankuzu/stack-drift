// Deterministic High-Density Multi-District Endless World Generator with Rolling Hills & Two-Sided Ramps

export const BLOCK_SIZE = 540;
export const ROAD_WIDTH = 200;
export const HALF_ROAD = ROAD_WIDTH / 2;
/** Street lamps: how far the pole stands from the middle of the road, how high the bulb hangs and how far it reaches out. */
export const LAMP_IN = HALF_ROAD + 12;
export const LAMP_HEIGHT = 44;
export const LAMP_ARM = 15;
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

  const env = 0.72 + 0.36 * Math.sin(x * 0.00055 + 0.6) * Math.cos(y * 0.00048 - 0.4);
  const raw =
    13 * Math.sin(x * 0.002 + 0.35) * Math.cos(y * 0.0018 - 0.5) +
    7.5 * Math.sin(x * 0.0036 - y * 0.0029 + 1.2) +
    4.0 * Math.cos(y * 0.0046 + x * 0.0016);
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
  /** House front of the terraces between the big buildings; the others take it from their district. */
  facade?: 'office' | 'brick' | 'apartment' | 'warehouse' | 'neon';
  /** Which side looks at the street: 0 north, 1 south, 2 west, 3 east. */
  front?: 0 | 1 | 2 | 3;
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
  kind: 'sodium' | 'led' | 'mercury';
  state: 'on' | 'failing' | 'dead';
  /** What hangs from this pole over the road: bare wires, or a string of bulbs as well. */
  span?: 'wire' | 'warm' | 'red';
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
  kind: 'sedan' | 'van' | 'suv' | 'taxi';
  vx: number;
  vy: number;
  spin?: number;
  hit: boolean;
  hp?: number;
  shattered?: boolean;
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

export type LivingKind = 'human';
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
  0x591c22, 0x263547, 0x4a3b27, 0x23382c, 0x3b2c44, 0x454952, 0x2a3b45, 0x523422, 0x4d2332,
  0x263d3a, 0x612026, 0x373c26,
];
const PANTS = [0x14181f, 0x242930, 0x182133, 0x2b2b2f, 0x2e1c10, 0x101318];
const HAIRS = [0x171412, 0x381c0c, 0x5c3618, 0x7a6234, 0x593418, 0x52565c, 0x6b1c1c];
const SKINS = [0xd4b28c, 0xc7986e, 0xb88960, 0x9c6e49, 0x6b4226];
const PARKED_COLORS = [0x333a44, 0x63191e, 0x1d3154, 0x1b3d30, 0x4a4f59, 0x6b5322, 0x3b254f, 0x242930, 0x6e341d];
const CONTAINER_COLORS = [0x6e1a1f, 0x1c3457, 0x1c402f, 0x73491b, 0x363d47];
const UMBRELLA_COLORS = [0x6b1822, 0x1e3552, 0x6b4c1c, 0x1e4028, 0x402154];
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

  // Street lamps on the corners and halfway along every side: old sodium light, white LED on the boulevard, greenish
  // mercury lamps by the warehouses. Nobody repairs them: some stutter, some are dead.
  const makeLamp = (idx: number, x: number, y: number, rot: number): LampProp => ({
    id: `lp_${cx}_${cy}_${idx}`,
    kind:
      district === 'neonstrip' && cellHash(cx, cy, 940) < 0.6
        ? 'led'
        : district === 'industrial' && cellHash(cx, cy, 940) < 0.5
          ? 'mercury'
          : 'sodium',
    state:
      !isSpawnZone && cellHash(cx, cy, 950 + idx) < (idx > 3 && district === 'farm' ? 0.55 : 0.09)
        ? 'dead'
        : !isSpawnZone && cellHash(cx, cy, 960 + idx) < 0.1
          ? 'failing'
          : 'on',
    // Only the west and north poles carry a span, so every road crossing gets one; ramps keep the air above them free
    span:
      district !== 'farm' && (idx === 4 || idx === 6) && cellHash(cx, cy, 970 + idx) < 0.7
        ? cellHash(cx, cy, 980 + idx) < 0.35
          ? 'warm'
          : cellHash(cx, cy, 980 + idx) < 0.5
            ? 'red'
            : 'wire'
        : undefined,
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
    makeLamp(3, sidewalkMaxX - 4, sidewalkMaxY - 4, -Math.PI * 0.25),
    makeLamp(4, sidewalkMinX + 4, midY, Math.PI),
    makeLamp(5, sidewalkMaxX - 4, midY, 0),
    makeLamp(6, midX, sidewalkMinY + 4, Math.PI * 0.5),
    makeLamp(7, midX, sidewalkMaxY - 4, -Math.PI * 0.5)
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

  // Curbside parked cars, taxis & vans (3–5 per block along all 4 wide boulevard curbsides!)
  const parkedSlots: [number, number, number, number][] = [
    [midX - 58, originY + HALF_ROAD - 16, 0, 89],
    [midX + 64, originY + HALF_ROAD - 16, 0, 195],
    [originX + HALF_ROAD - 16, midY + 34, Math.PI / 2, 91],
    [midX + 42, originY + BLOCK_SIZE - HALF_ROAD + 16, Math.PI, 193],
    [originX + BLOCK_SIZE - HALF_ROAD + 16, midY - 40, -Math.PI / 2, 197],
  ];
  parkedSlots.forEach(([px, py, pAng, seed], idx) => {
    if (isSpawnZone && idx > 1) return;
    if (cellHash(cx, cy, seed + 40) < (idx < 3 ? 0.88 : 0.66)) {
      const col = PARKED_COLORS[Math.floor(cellHash(cx, cy, seed) * PARKED_COLORS.length)];
      const kindRoll = cellHash(cx, cy, seed + 100);
      parkedCars.push({
        id: `pc_${cx}_${cy}_${idx}`,
        x: px,
        y: py,
        angle: pAng,
        color: kindRoll < 0.14 ? 0xf5c518 : col,
        kind: kindRoll < 0.14 ? 'taxi' : kindRoll < 0.38 ? 'van' : kindRoll < 0.58 ? 'suv' : 'sedan',
        vx: 0,
        vy: 0,
        hit: false,
      });
    }
  });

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

  // A car in the air must not fly through the wires
  for (const r of ramps) for (const l of lamps) if (l.span && Math.abs(r.x - l.x) < 300 && Math.abs(r.y - l.y) < 300 && (Math.abs(r.x - originX) < 40 || Math.abs(r.y - originY) < 40)) l.span = undefined;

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

  // Dense Repair Points / Health Pickups (Tamir Noktaları — 1 guaranteed per block + 75% second pad = ~4.5× more!)
  // Placed cleanly in outer road lanes (never overlapping center-lane 4-sided jump ramps!)
  if (isSpawnZone) {
    // Clearly visible in the right lane ahead of spawn + perpendicular avenue (clear of central ramp!)
    medkits.push(
      { id: `mk_${cx}_${cy}_0`, x: originX + BLOCK_SIZE * 0.64, y: originY + 52, collected: false },
      { id: `mk_${cx}_${cy}_1`, x: originX + 52, y: originY + BLOCK_SIZE * 0.56, collected: false }
    );
  } else {
    const alongX = cellHash(cx, cy, 51) > 0.45;
    const offsetA = 0.24 + cellHash(cx, cy, 52) * 0.52;
    const laneA = (cellHash(cx, cy, 53) > 0.5 ? 1 : -1) * (44 + cellHash(cx, cy, 54) * 24);
    medkits.push({
      id: `mk_${cx}_${cy}_0`,
      x: alongX ? originX + BLOCK_SIZE * offsetA : originX + laneA,
      y: alongX ? originY + laneA : originY + BLOCK_SIZE * offsetA,
      collected: false,
    });
    if (cellHash(cx, cy, 55) < 0.75) {
      const offsetB = 0.24 + cellHash(cx, cy, 56) * 0.52;
      const laneB = (cellHash(cx, cy, 57) > 0.5 ? 1 : -1) * (44 + cellHash(cx, cy, 58) * 24);
      medkits.push({
        id: `mk_${cx}_${cy}_1`,
        x: alongX ? originX + laneB : originX + BLOCK_SIZE * offsetB,
        y: alongX ? originY + BLOCK_SIZE * offsetB : originY + laneB,
        collected: false,
      });
    }
  }

  // ── THE STREET WALL: free ground along the pavement is built up with narrow old houses, alleys stay open between them ──
  if (district !== 'farm') {
    const share = district === 'overpass' ? 0.5 : district === 'industrial' ? 0.62 : isSpawnZone ? 0.7 : district === 'plaza' ? 0.76 : 0.9;
    const [low, span] = district === 'downtown' ? [64, 84] : district === 'neonstrip' ? [52, 58] : district === 'industrial' ? [30, 22] : [38, 36];
    const blocked = (x: number, y: number, hw: number, hh: number) =>
      buildings.some((b) => Math.abs(b.x - x) < b.halfW + hw + 0.4 && Math.abs(b.y - y) < b.halfH + hh + 0.4) ||
      // A jump inside the block needs its run-up free
      ramps.some((r) =>
        Math.abs(r.x - midX) < 150 && Math.abs(r.y - midY) < 150 && (Math.abs(r.angle) < 0.1 ? Math.abs(r.y - y) < hh + 32 : Math.abs(r.x - x) < hw + 32)
      ) ||
      barrels.some((b) => Math.abs(b.x - x) < hw + 20 && Math.abs(b.y - y) < hh + 20) ||
      (hasFountain && Math.abs(fountainX - x) < hw + 44 && Math.abs(fountainY - y) < hh + 44);
    let n = 0;
    for (let side = 0; side < 4; side++) {
      const across = side < 2;
      // The first two sides take the corners, the others start behind them
      let t = across ? 0 : 38;
      const end = innerMaxX - innerMinX - (across ? 0 : 38);
      for (let k = 0; t < end - 28 && k < 12; k++) {
        const roll = (salt: number) => cellHash(cx, cy, 1000 + side * 60 + k * 5 + salt);
        const width = Math.min(end - t, 32 + Math.floor(roll(0) * 4) * 6);
        const depth = 32 + Math.floor(roll(1) * 3) * 5;
        const gap = roll(2) < 0.3 ? 13 : 0.5;
        if (roll(3) < share) {
          const along = t + width / 2;
          const x = across ? innerMinX + along : side === 2 ? innerMinX + depth / 2 : innerMaxX - depth / 2;
          const y = across ? (side === 0 ? innerMinY + depth / 2 : innerMaxY - depth / 2) : innerMinY + along;
          const hw = (across ? width : depth) / 2;
          const hh = (across ? depth : width) / 2;
          if (!blocked(x, y, hw, hh)) {
            const f = roll(4);
            pushBuilding({
              id: `b_${cx}_${cy}_t${n++}`,
              x,
              y,
              halfW: hw,
              halfH: hh,
              height: low + Math.floor(cellHash(cx, cy, 1300 + n) * 5) * (span / 4),
              variant: Math.floor(cellHash(cx, cy, 1290) * 3),
              district,
              front: side as 0 | 1 | 2 | 3,
              facade: district === 'industrial' ? (f < 0.6 ? 'warehouse' : 'brick') : f < 0.42 ? 'brick' : f < 0.78 ? 'apartment' : 'office',
              hasNeonSign: cellHash(cx, cy, 1340 + n) < (district === 'neonstrip' ? 0.8 : district === 'industrial' ? 0.2 : 0.5),
              hasAwning: district !== 'industrial' && cellHash(cx, cy, 1380 + n) < 0.22,
            });
          }
        }
        t += width + gap;
      }
    }
    // What stood on that ground makes room, and a pole does not grow through a bus stop
    const inside = (p: { x: number; y: number }, r: number) => buildings.some((b) => Math.abs(b.x - p.x) < b.halfW + r && Math.abs(b.y - p.y) < b.halfH + r);
    for (let i = trees.length - 1; i >= 0; i--) if (inside(trees[i], 7)) trees.splice(i, 1);
    for (let i = smashProps.length - 1; i >= 0; i--) if (inside(smashProps[i], 1)) smashProps.splice(i, 1);
  }
  for (const p of smashProps) {
    const l = lamps.find((o) => Math.abs(o.x - p.x) < 15 && Math.abs(o.y - p.y) < 15);
    if (!l) continue;
    if (Math.abs(l.x - midX) < 1) p.x += p.x < l.x ? -18 : 18;
    else if (Math.abs(l.y - midY) < 1) p.y += p.y < l.y ? -18 : 18;
  }

  // ── MASSIVELY PACKED HUMAN-ONLY CROWDS & GROUPS (TOPLULUKLAR) — ZERO ANIMALS! ──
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

  // 1. Dense streaming commuters, sidewalk walkers, crosswalk lines & street jaywalkers (42–52 per block!)
  const walkerCount = isSpawnZone ? 48 : 40 + Math.floor(cellHash(cx, cy, 60) * 12);
  for (let i = 0; i < walkerCount; i++) {
    const side = i % 8; // 4 sidewalks + 2 zebra crosswalks + 2 chaotic jaywalking road shoulders!
    const t = 0.05 + cellHash(cx, cy, 61 + i * 3) * 0.9;
    let px = sidewalkMinX;
    let py = sidewalkMinY;
    let axis: 'x' | 'y' = 'x';
    if (side === 0) {
      px = sidewalkMinX + (sidewalkMaxX - sidewalkMinX) * t;
      py = sidewalkMinY - 4 + (cellHash(cx, cy, 71 + i) - 0.5) * 8;
      axis = 'x';
    } else if (side === 1) {
      px = sidewalkMinX + (sidewalkMaxX - sidewalkMinX) * t;
      py = sidewalkMaxY + 4 + (cellHash(cx, cy, 72 + i) - 0.5) * 8;
      axis = 'x';
    } else if (side === 2) {
      px = sidewalkMinX - 4 + (cellHash(cx, cy, 73 + i) - 0.5) * 8;
      py = sidewalkMinY + (sidewalkMaxY - sidewalkMinY) * t;
      axis = 'y';
    } else if (side === 3) {
      px = sidewalkMaxX + 4 + (cellHash(cx, cy, 74 + i) - 0.5) * 8;
      py = sidewalkMinY + (sidewalkMaxY - sidewalkMinY) * t;
      axis = 'y';
    } else if (side === 4) {
      // Packed crosswalk crowd streaming across E-W boulevard
      px = originX + (cellHash(cx, cy, 62 + i) - 0.5) * 135;
      py = originY + (cellHash(cx, cy, 64 + i) - 0.5) * (HALF_ROAD * 1.45);
      axis = 'y';
    } else if (side === 5) {
      // Packed crosswalk crowd streaming across N-S avenue
      px = originX + (cellHash(cx, cy, 65 + i) - 0.5) * (HALF_ROAD * 1.45);
      py = originY + (cellHash(cx, cy, 63 + i) - 0.5) * 135;
      axis = 'x';
    } else if (side === 6) {
      // Street-shoulder jaywalkers along E-W road
      px = originX + 115 + t * (BLOCK_SIZE - 150);
      py = originY + (cellHash(cx, cy, 66 + i) > 0.5 ? 1 : -1) * (38 + cellHash(cx, cy, 67 + i) * 48);
      axis = 'x';
    } else {
      // Street-shoulder jaywalkers along N-S road
      px = originX + (cellHash(cx, cy, 68 + i) > 0.5 ? 1 : -1) * (38 + cellHash(cx, cy, 69 + i) * 48);
      py = originY + 115 + t * (BLOCK_SIZE - 150);
      axis = 'y';
    }

    livingSpawns.push(
      human(`lv_${cx}_${cy}_${i}`, px, py, 80 + i * 5, {
        patrolAxis: axis,
        dir: cellHash(cx, cy, 95 + i) > 0.5 ? 1 : -1,
      })
    );
  }

  // 2. HUGE PACKED STREET-CORNER, CURBSIDE & PLAZA CROWDS / TOPLULUKLAR (5–6 groups of 9–15 humans per block!)
  const busy = district === 'plaza' || district === 'downtown' || district === 'neonstrip';
  const groupCount = isSpawnZone ? 6 : busy ? 6 : 5;
  for (let g = 0; g < groupCount; g++) {
    const spot = (g + Math.floor(cellHash(cx, cy, 310 + g) * 3)) % 8;
    const t = 0.18 + cellHash(cx, cy, 320 + g) * 0.64;
    let ax: number;
    let ay: number;
    if (spot === 0) {
      ax = sidewalkMinX + 5;
      ay = sidewalkMinY + 5;
    } else if (spot === 1) {
      ax = sidewalkMaxX - 5;
      ay = sidewalkMinY + 5;
    } else if (spot === 2) {
      ax = sidewalkMaxX - 5;
      ay = sidewalkMaxY - 5;
    } else if (spot === 3) {
      ax = sidewalkMinX + 5;
      ay = sidewalkMaxY - 5;
    } else if (spot === 4) {
      ax = sidewalkMinX + t * (sidewalkMaxX - sidewalkMinX);
      ay = sidewalkMinY - 2;
    } else if (spot === 5) {
      ax = sidewalkMinX + t * (sidewalkMaxX - sidewalkMinX);
      ay = sidewalkMaxY + 2;
    } else if (spot === 6) {
      ax = sidewalkMinX - 2;
      ay = sidewalkMinY + t * (sidewalkMaxY - sidewalkMinY);
    } else {
      ax = sidewalkMaxX + 2;
      ay = sidewalkMinY + t * (sidewalkMaxY - sidewalkMinY);
    }
    // 9–15 people huddled closely together (protesting / chatting / milling right in the drift path!)
    const n = 9 + Math.floor(cellHash(cx, cy, 330 + g) * (busy ? 7 : 5));
    for (let k = 0; k < n; k++) {
      const ring = k < 6 ? 1 : 2;
      const a = (k / Math.max(1, n)) * Math.PI * 2 + cellHash(cx, cy, 340 + g * 17 + k) * 0.55;
      const r = (ring === 1 ? 3.5 : 8.2) + cellHash(cx, cy, 360 + g * 17 + k) * 5.2;
      const x = ax + Math.cos(a) * r;
      const y = ay + Math.sin(a) * r;
      livingSpawns.push(
        human(`lc_${cx}_${cy}_${g}_${k}`, x, y, 400 + g * 50 + k * 5, {
          idle: true,
          face: Math.atan2(ay - y, ax - x) + (cellHash(cx, cy, 390 + g * 11 + k) - 0.5) * 0.5,
        })
      );
    }
  }

  // 3. Road-side protest / street mob right along the main boulevard edge so huge groups are visible immediately!
  const mobCount = isSpawnZone ? 14 : 11;
  const mobX = originX + BLOCK_SIZE * 0.5 + (cellHash(cx, cy, 701) - 0.5) * 140;
  const mobY = originY + (cellHash(cx, cy, 702) > 0.5 ? 1 : -1) * (HALF_ROAD - 18);
  for (let k = 0; k < mobCount; k++) {
    const a = (k / mobCount) * Math.PI * 2 + cellHash(cx, cy, 710 + k) * 0.5;
    const r = 3.2 + cellHash(cx, cy, 730 + k) * 9.5;
    const x = mobX + Math.cos(a) * r;
    const y = mobY + Math.sin(a) * r;
    livingSpawns.push(
      human(`lmob_${cx}_${cy}_${k}`, x, y, 750 + k * 5, {
        idle: k % 3 !== 0,
        face: Math.atan2(mobY - y, mobX - x),
        patrolAxis: 'x',
        dir: k % 2 === 0 ? 1 : -1,
      })
    );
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
