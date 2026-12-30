// Bodywork that gives way. A knock pushes the metal in where it landed, creases it and scrapes the paint; the car keeps every
// mark until it is repaired. The first knock gives the car its own copy of the shared body, the oldest copies go first.
import * as THREE from 'three';
import type { CarRig } from './vehicles';

const LIMIT = 2; // a panel never moves further than this from where the factory put it (0.34 m)
const KEEP = 26;

interface Damage {
  meshes: { mesh: THREE.Mesh; whole: THREE.BufferGeometry }[];
  at: number;
}
const damaged = new Map<CarRig, Damage>();

export function mend(rig: CarRig | null) {
  const d = rig && damaged.get(rig);
  if (!d) return;
  for (const m of d.meshes) {
    // The driver's view may show only the bonnet: the whole part has to follow
    m.whole.drawRange = { ...m.mesh.geometry.drawRange };
    m.mesh.geometry.dispose();
    m.mesh.geometry = m.whole;
  }
  damaged.delete(rig);
}

function ownBody(rig: CarRig): Damage {
  let d = damaged.get(rig);
  if (d) return d;
  if (damaged.size >= KEEP) mend(damaged.keys().next().value!);
  d = { meshes: [], at: 0 };
  // The shell and whatever is bolted straight onto it. Decals are scaled planes: they stay
  for (const o of rig.body.children) {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.scale.x !== 1 || mesh.geometry.attributes.position.count < 8) continue;
    const whole = mesh.geometry;
    mesh.geometry = whole.clone();
    d.meshes.push({ mesh, whole });
  }
  damaged.set(rig, d);
  rig.root.addEventListener('removed', () => mend(rig));
  return d;
}

/**
 * x, z: where it was hit, in the car's own space (x ahead, z to the right); dx, dz: the way the metal is pushed; power 0..1.
 * now: seconds, so that two cars that rub along each other do not fold up within a moment.
 */
export function dent(rig: CarRig, x: number, z: number, dx: number, dz: number, power: number, now: number) {
  const d = ownBody(rig);
  if (now - d.at < 0.14 && now >= d.at) return;
  d.at = now;
  const reach = 3.6 + power * 3.6;
  const push = 0.35 + power * 1.35;
  const hit = (rig.height ?? 8) * 0.42;
  const flip = Math.random() * 6;
  for (const { mesh, whole } of d.meshes) {
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const nor = mesh.geometry.attributes.normal as THREE.BufferAttribute | undefined;
    const col = mesh.geometry.attributes.color as THREE.BufferAttribute | undefined;
    const from = whole.attributes.position as THREE.BufferAttribute;
    const uv = mesh.geometry.attributes.uv as THREE.BufferAttribute | undefined;
    const lift = mesh.position.y;
    let touched = false;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const ex = px - x;
      if (ex > reach || ex < -reach) continue;
      const pz = pos.getZ(i);
      const ez = pz - z;
      const py = pos.getY(i);
      const ey = (py + lift - hit) * 0.9;
      const r = Math.sqrt(ex * ex + ey * ey + ez * ez) / reach;
      if (r >= 1) continue;
      touched = true;
      const near = (1 - r) * (1 - r * 0.5);
      // Sheet metal folds, it does not flow: a coarse pattern decides what gives and what stands
      const fold = Math.sin(px * 1.5 + py * 1.15 + flip) * Math.cos(pz * 1.35 - py * 0.8 + flip * 0.7);
      // Glass goes along with its frame, but it does not crease
      const sheet = uv && Math.floor(uv.getX(i) * 16) === 2 ? 0 : 1;
      const k = push * near * (0.78 + 0.34 * fold * sheet);
      let nx = px + dx * k;
      let ny = py + push * near * 0.2 * sheet * Math.sin(px * 2.3 + pz * 1.9 + flip);
      let nz = pz + dz * k;
      const ox = from.getX(i);
      const oy = from.getY(i);
      const oz = from.getZ(i);
      const off = Math.hypot(nx - ox, ny - oy, nz - oz);
      if (off > LIMIT) {
        const s = LIMIT / off;
        nx = ox + (nx - ox) * s;
        ny = oy + (ny - oy) * s;
        nz = oz + (nz - oz) * s;
      }
      pos.setXYZ(i, nx, ny, nz);
      if (nor) {
        const b = near * (0.3 + power * 0.45) * sheet;
        const ax = nor.getX(i) + b * Math.cos(px * 1.5 + py * 1.15 + flip) * 0.9;
        const ay = nor.getY(i) + b * fold * 0.6;
        const az = nor.getZ(i) - b * Math.sin(pz * 1.35 - py * 0.8 + flip * 0.7) * 0.9;
        const l = Math.hypot(ax, ay, az) || 1;
        nor.setXYZ(i, ax / l, ay / l, az / l);
      }
      if (col) {
        const s = 1 - near * (0.3 + power * 0.42) * (0.55 + 0.45 * fold);
        col.setXYZ(i, Math.max(0.05, col.getX(i) * s), Math.max(0.05, col.getY(i) * s), Math.max(0.05, col.getZ(i) * s));
      }
    }
    if (!touched) continue;
    pos.needsUpdate = true;
    if (nor) nor.needsUpdate = true;
    if (col) col.needsUpdate = true;
  }
}
