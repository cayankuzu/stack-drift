// Pure solid building collision, two-stage structural destruction & armor damage math.
// Shared directly between StackDriftEngine and unit tests so building phasing & zero-damage bugs can never regress.
import { UNITS_PER_M } from './carPhysics';
import { Body, Contact, obbContact, OBB, rectObb, resolveContact } from './collision2d';
import type { BuildingRect } from './worldGen';

export interface BuildingImpactOptions {
  massKg: number;
  heavy: boolean;
  hasSpikes: boolean;
  nitroActive: boolean;
}

export interface BuildingImpactResult {
  hit: boolean;
  demolished: boolean;
  contact: Contact | null;
  closingMs: number;
  dvA: number;
  structDmg: number;
  armorDmg: number;
  /** Fraction of speed kept when smashing straight through a demolished structure. */
  momentumKeep: number;
}

/**
 * Reliable armor damage curve for wall, building, pole, and hard crash impacts.
 * Light scrapes (< 18 km/h Δv) are free; real crashes visibly drop armor HP.
 */
export function calculateCrashArmorDamage(dvUnits: number, heavy: boolean, hasSpikes: boolean, nitroActive: boolean): number {
  const dvMs = dvUnits / UNITS_PER_M;
  if (dvMs < 5.0) return 0;
  let k = heavy ? 0.62 : 1.0;
  if (hasSpikes) k *= 0.84;
  if (nitroActive) k *= 0.48; // Nitro softens impacts by ~52%, never 100% god-mode
  return Math.min(34, Math.max(3, Math.round((dvMs - 4.4) * 1.15 * k)));
}

/**
 * Vehicle-to-vehicle crash damage (traffic & police).
 * Strict player-agency rule:
 * - When someone ELSE rams/rear-ends/T-bones us (fault < 0.45), WE take ZERO armor damage!
 * - When WE actively crash/ram into another vehicle at speed (fault >= 0.45), WE take real proportional armor damage!
 */
export function calculateVehicleCollisionDamage(
  dvUnits: number,
  fault: number,
  heavy: boolean,
  hasSpikes: boolean,
  nitroActive: boolean,
  attackerIsPolice = false
): number {
  if (fault < 0.45) return 0;
  // Scale impact Δv by our own contribution so grazing bumps stay clean while hard player rams hurt reliably
  const ownDv = dvUnits * (0.55 + fault * 0.45);
  const base = calculateCrashArmorDamage(ownDv, heavy, hasSpikes, nitroActive);
  if (base <= 0) return 0;
  const scale = attackerIsPolice ? 1.05 : 0.9;
  return Math.max(3, Math.min(34, Math.round(base * scale)));
}

/**
 * Evaluates and resolves OBB collision between the player car and a destructible building.
 * - Stage 1 (low/medium speed OR building HP > 0): SOLID push-out (slop = 0) so the car NEVER enters or phases
 *   through the structure; cracks building HP and deals real impact armor damage.
 * - Stage 2 (high-speed ram >= shatter threshold OR building HP reaches 0): instant visceral demolition,
 *   physical momentum slowdown, and ramming armor damage!
 */
export function evaluateBuildingImpact(
  carBody: Body,
  carObb: OBB,
  building: BuildingRect,
  opts: BuildingImpactOptions
): BuildingImpactResult {
  if (building.destroyed) {
    return { hit: false, demolished: false, contact: null, closingMs: 0, dvA: 0, structDmg: 0, armorDmg: 0, momentumKeep: 1 };
  }

  // Match exact visual podium/wall footprint (+0.8 u for podium overhang so car nose never clips visually)
  const contact = obbContact(carObb, rectObb(building.x, building.y, building.halfW + 0.8, building.halfH + 0.8));
  if (!contact) {
    return { hit: false, demolished: false, contact: null, closingMs: 0, dvA: 0, structDmg: 0, armorDmg: 0, momentumKeep: 1 };
  }

  const vxBefore = carBody.vx;
  const vyBefore = carBody.vy;
  const staticBuilding: Body = { x: building.x, y: building.y, vx: 0, vy: 0, w: 0, mass: Infinity, inertia: Infinity };
  const res = resolveContact(carBody, staticBuilding, contact, 0.14, 0.34);

  // Zero-slop positional guarantee: push any residual penetration completely out of the solid building box
  if (contact.depth > 0) {
    carBody.x -= contact.nx * 0.16;
    carBody.y -= contact.ny * 0.16;
  }

  const closingMs = res.closing / UNITS_PER_M;
  const massK = Math.max(0.75, opts.massKg / 1450);
  const spikeK = opts.hasSpikes ? 1.35 : 1.0;
  const nitroK = opts.nitroActive ? 1.85 : 1.0;

  let structDmg = 0;
  let demolished = false;
  if (closingMs > 3.2) {
    // High-speed shatter threshold (m/s): lighter structures (barns/containers/silos) shatter easier than skyscrapers
    const isLight = !!(building.isContainer || building.isBarn || building.isSilo || building.isOverpassPillar);
    const shatterThresholdMs = (isLight ? 21 : 31) / (Math.sqrt(massK) * (opts.hasSpikes ? 1.15 : 1) * (opts.nitroActive ? 1.28 : 1));
    structDmg = (closingMs - 2.6) * 2.1 * massK * spikeK * nitroK;
    if (closingMs >= shatterThresholdMs) {
      // High-speed ram blasts straight through the structure!
      structDmg = Math.max(structDmg, building.hp + 1);
    }
    building.hp = Math.max(0, building.hp - structDmg);
    demolished = building.hp <= 0;
  }

  if (demolished) {
    // Physical momentum drag through collapsing rubble (feels heavy & visceral, never like empty air!)
    const keep = building.isContainer || building.isBarn ? (opts.heavy ? 0.68 : 0.56) : opts.heavy ? 0.58 : 0.44;
    carBody.vx = vxBefore * keep;
    carBody.vy = vyBefore * keep;
    // Smashing a structure still deals real front-end ramming armor damage!
    const ramDv = Math.hypot(vxBefore, vyBefore) * (1 - keep);
    const armorDmg = calculateCrashArmorDamage(ramDv, opts.heavy, opts.hasSpikes, opts.nitroActive);
    return { hit: true, demolished: true, contact, closingMs, dvA: ramDv, structDmg, armorDmg, momentumKeep: keep };
  }

  const armorDmg = calculateCrashArmorDamage(res.dvA, opts.heavy, opts.hasSpikes, opts.nitroActive);
  return { hit: true, demolished: false, contact, closingMs, dvA: res.dvA, structDmg, armorDmg, momentumKeep: 1 };
}
