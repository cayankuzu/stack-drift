// What a house breaks into: open rooms with a floor slab, a torn piece of the facade, plastered inner walls and bent
// reinforcement bars, instead of solid boxes. Every shape is one ROOM-sized cube that the game stretches to the house's
// real rooms, so all of them are cut while loading and the first impact costs nothing.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cachedGeo } from './materials';
import { mulberry32 } from './textures';

const PLASTER = [0xb8a88c, 0x93a39a, 0xad9584, 0xa9a9a4];
const CONCRETE = 0x9a958c;
const RUST = 0x6b3f22;
const VARIANTS = 3;
export const ROOM = 22;

/** Which sides of the room were the outside of the house. */
export interface RoomSides {
  px: boolean;
  nx: boolean;
  pz: boolean;
  nz: boolean;
}

type Rnd = () => number;
type Ring = THREE.Vector2[];

/** A rectangle whose sides are torn: `rough` gives how far each side (bottom, right, top, left) is eaten in. */
function torn(w: number, h: number, rough: [number, number, number, number], rnd: Rnd): Ring {
  const c: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const inward: [number, number][] = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  const out: Ring = [];
  for (let s = 0; s < 4; s++) {
    const [ax, ay] = c[s];
    const [bx, by] = c[(s + 1) % 4];
    const n = rough[s] > 0 ? 5 : 1;
    for (let i = 0; i < n; i++) {
      const t = (i + (i ? (rnd() - 0.5) * 0.6 : 0)) / n;
      // Corners stay put, so the ring never crosses itself
      const e = i ? rough[s] * rnd() : 0;
      out.push(new THREE.Vector2(ax + (bx - ax) * t + inward[s][0] * e, ay + (by - ay) * t + inward[s][1] * e));
    }
  }
  return out;
}

function paint(g: THREE.BufferGeometry, hex: number, rnd: Rnd): THREE.BufferGeometry {
  const c = new THREE.Color(hex).multiplyScalar(0.85 + rnd() * 0.3);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** A plate cut to the ring, `t` thick, lying in the XY plane with its face at z = 0 and its body behind it. */
function plate(ring: Ring, t: number, hex: number, rnd: Rnd): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(ring), { depth: t, bevelEnabled: false }).translate(0, 0, -t);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 26, uv.getY(i) / 26);
  g.clearGroups();
  return paint(g, hex, rnd);
}

/** The facade on a wall: whole window bays and floors, never half a window. */
function skin(ring: Ring, w: number, h: number, tileW: number, tileH: number, rnd: Rnd): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(new THREE.Shape(ring)).translate(0, 0, 0.06);
  const bays = Math.max(1, Math.round((w / tileW) * 4)) / 4;
  const floors = Math.max(1, Math.round((h / tileH) * 4)) / 4;
  const u0 = Math.floor(rnd() * 4) / 4;
  const v0 = Math.floor(rnd() * 4) / 4;
  const p = g.attributes.position;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (p.getX(i) / w + 0.5) * bays, v0 + (p.getY(i) / h + 0.5) * floors);
  return paint(g, 0xffffff, () => 0.5);
}

/** Every shape a house can break into, for the hidden first frame. */
export function allRooms(tileW: number, tileH: number): THREE.BufferGeometry[] {
  const list: THREE.BufferGeometry[] = [];
  for (const [px, nx] of [[true, false], [false, true], [false, false]]) {
    for (const [pz, nz] of [[true, false], [false, true], [false, false]]) {
      for (let v = 0; v < VARIANTS; v++) list.push(roomGeometry({ px, nx, pz, nz }, tileW, tileH, v));
    }
  }
  return list;
}

/** One room. Group 0 is the facade, group 1 the broken concrete and plaster. */
export function roomGeometry(out: RoomSides, tileW: number, tileH: number, variant = Math.floor(Math.random() * VARIANTS)): THREE.BufferGeometry {
  const rw = ROOM;
  const rh = ROOM;
  const rd = ROOM;
  const flags = [out.px, out.nx, out.pz, out.nz].map((f) => (f ? 1 : 0)).join('');
  return cachedGeo(`room_${flags}_${variant}`, () => {
    const rnd = mulberry32(variant * 977 + parseInt(flags, 2) * 13 + 5);
    const bite = Math.min(rw, rd) * 0.22;
    const front: THREE.BufferGeometry[] = [];
    const rest: THREE.BufferGeometry[] = [];
    const plaster = PLASTER[Math.floor(rnd() * PLASTER.length)];
    // Floor slab, straight where the house ended and torn off everywhere else
    const floor = plate(torn(rw, rd, [out.pz ? 0 : bite, out.px ? 0 : bite, out.nz ? 0 : bite, out.nx ? 0 : bite], rnd), 1.7, CONCRETE, rnd);
    rest.push(floor.rotateX(-Math.PI / 2).translate(0, -rh / 2 + 1.7, 0));
    const walls: [on: boolean, span: number, turn: number, x: number, z: number][] = [
      [out.pz, rw, 0, 0, rd / 2],
      [out.nz, rw, Math.PI, 0, -rd / 2],
      [out.px, rd, Math.PI / 2, rw / 2, 0],
      [out.nx, rd, -Math.PI / 2, -rw / 2, 0],
    ];
    let inner = 0;
    for (const [on, span, turn, x, z] of walls) {
      const put = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z);
      if (on) {
        const ring = torn(span, rh, [0, span * 0.1, rh * 0.3, span * 0.1], rnd);
        front.push(put(skin(ring, span, rh, tileW, tileH, rnd)));
        rest.push(put(plate(ring, 1.5, plaster, rnd)));
      } else if (inner < 1 && rnd() < 0.7) {
        inner++;
        rest.push(put(plate(torn(span * 0.86, rh, [0, span * 0.2, rh * 0.62, span * 0.2], rnd), 0.9, plaster, rnd)));
      }
    }
    // Bars that held the slab to its neighbours
    for (let i = 0; i < 6; i++) {
      const alongX = rnd() < 0.5;
      const bar = new THREE.CylinderGeometry(0.16, 0.16, 5 + rnd() * 5, 4, 2);
      const p = bar.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < p.count; v++) if (p.getY(v) > 1) p.setX(v, p.getX(v) + 0.8 + rnd() * 0.2);
      if (alongX) bar.rotateZ(-Math.PI / 2);
      else bar.rotateX(Math.PI / 2);
      const sx = rnd() < 0.5 ? -1 : 1;
      rest.push(paint(bar.toNonIndexed().translate(alongX ? sx * (rw / 2 - 1) : (rnd() - 0.5) * rw * 0.8, -rh / 2 + 0.9, alongX ? (rnd() - 0.5) * rd * 0.8 : sx * (rd / 2 - 1)), RUST, rnd));
    }
    // Loose lumps that ride along on the floor
    for (let i = 0; i < 4; i++) {
      const s = 1 + rnd() * 2.2;
      const lump = new THREE.BoxGeometry(s * 1.5, s * 0.8, s).rotateY(rnd() * 3).rotateX((rnd() - 0.5) * 0.7).toNonIndexed();
      rest.push(paint(lump.translate((rnd() - 0.5) * rw * 0.6, -rh / 2 + 1.7 + s * 0.35, (rnd() - 0.5) * rd * 0.6), i % 2 ? CONCRETE : plaster, rnd));
    }
    const flat = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
    if (!front.length) {
      const g = flat(rest);
      g.addGroup(0, g.attributes.position.count, 1);
      return g;
    }
    const f = flat(front);
    const r = flat(rest);
    const g = mergeGeometries([f, r], false)!;
    g.addGroup(0, f.attributes.position.count, 0);
    g.addGroup(f.attributes.position.count, r.attributes.position.count, 1);
    return g;
  });
}
