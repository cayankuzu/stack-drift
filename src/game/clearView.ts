// Keeps the player's car in sight. A lorry or a police van that gets between the lens and the car turns into tinted
// glass for as long as it is in the way: the camera does not jump, and the other driver is still there to be seen.
import * as THREE from 'three';
import type { CarRig } from './vehicles';

/** What is left of the body once it is fully in the way. */
const LEFT = 0.2;
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const q = new THREE.Quaternion();

/** Does the line between two points (in the vehicle's own frame, +X forward, ground at 0) pass through its body? */
export function crossesBody(from: THREE.Vector3, to: THREE.Vector3, length: number, height: number, width: number, room = 0): boolean {
  let near = 0;
  let far = 1;
  for (const [p, d, lo, hi] of [
    [from.x, to.x - from.x, -length / 2 - room, length / 2 + room],
    [from.y, to.y - from.y, 0, height + room],
    [from.z, to.z - from.z, -width / 2 - room, width / 2 + room],
  ]) {
    if (Math.abs(d) < 1e-6) {
      if (p < lo || p > hi) return false;
      continue;
    }
    const t1 = (lo - p) / d;
    const t2 = (hi - p) / d;
    near = Math.max(near, Math.min(t1, t2));
    far = Math.min(far, Math.max(t1, t2));
    if (near > far) return false;
  }
  return true;
}

type Glass = THREE.Material & { color?: THREE.Color; emissiveIntensity?: number };
interface Held {
  k: number;
  inWay: boolean;
  parts: { mesh: THREE.Mesh; own: Glass; glass: Glass }[];
}

export class ClearView {
  private held = new Map<CarRig, Held>();
  /** Glass copies that are not in use. They are kept: throwing the last one away would throw its shader away too. */
  private spare = new Map<THREE.Material, Glass[]>();
  private eye = new THREE.Vector3();
  private marks = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private reach = 0;

  /** Where the lens is and where the player's car stands (game frame: x, height, y). */
  aim(eye: THREE.Vector3, x: number, h: number, y: number, angle: number, length: number, width: number) {
    this.eye.copy(eye);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const put = (m: THREE.Vector3, along: number, up: number, side: number) => m.set(x + c * along - s * side, h + up, y + s * along + c * side);
    put(this.marks[0], -length * 0.4, 4, 0);
    put(this.marks[1], 0, 7, 0);
    put(this.marks[2], 0, 4.5, -width * 0.45);
    put(this.marks[3], 0, 4.5, width * 0.45);
    this.reach = eye.distanceTo(this.marks[1]);
  }

  /** Call once a frame for every vehicle that could be in the way. */
  look(rig: CarRig) {
    const root = rig.root;
    const height = rig.height ?? 10;
    if (!root.visible || root.position.distanceTo(this.eye) > this.reach + rig.length) return;
    const held = this.held.get(rig);
    q.copy(root.quaternion).invert();
    a.copy(this.eye).sub(root.position).applyQuaternion(q);
    let hidden = 0;
    // Leaving takes a little more room than entering, so a car that drives along does not flicker
    for (const m of this.marks) if (crossesBody(a, b.copy(m).sub(root.position).applyQuaternion(q), rig.length, height, rig.width, held ? 2 : 0)) hidden++;
    if (held) held.inWay = hidden > 0;
    else if (hidden > 1) this.held.set(rig, { k: 0, inWay: true, parts: this.glaze(rig) });
  }

  /** Moves every held vehicle toward glass or back; the last step gives it its own paint again. */
  step(dt: number) {
    for (const [rig, h] of this.held) {
      h.k += ((h.inWay ? 1 : 0) - h.k) * (1 - Math.exp(-dt * (h.inWay ? 13 : 6)));
      const over = !h.inWay && h.k < 0.03;
      for (const { mesh, own, glass } of h.parts) {
        if (over || !rig.root.parent) {
          mesh.material = own;
          this.spare.get(own)!.push(glass);
          continue;
        }
        glass.opacity = 1 - (1 - LEFT) * h.k;
        if (own.color) glass.color!.copy(own.color);
        if (own.emissiveIntensity !== undefined) glass.emissiveIntensity = own.emissiveIntensity;
      }
      if (over || !rig.root.parent) this.held.delete(rig);
      // Whoever is not looked at in the next frame is no longer in the way
      h.inWay = false;
    }
  }

  /** For the loading bar: a vehicle made of glass, so its shader is ready before the first lorry gets in the way. */
  glazed(rig: CarRig): THREE.Object3D {
    for (const p of this.glaze(rig)) {
      p.glass.opacity = LEFT;
      this.spare.get(p.own)!.push(p.glass);
    }
    return rig.root;
  }

  private glaze(rig: CarRig): Held['parts'] {
    const parts: Held['parts'] = [];
    rig.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const own = mesh.material as Glass;
      if (!mesh.isMesh || Array.isArray(own) || own.transparent || o === rig.root.userData.farMesh) return;
      let pool = this.spare.get(own);
      if (!pool) this.spare.set(own, (pool = []));
      const glass = pool.pop() ?? this.copy(own);
      mesh.material = glass;
      parts.push({ mesh, own, glass });
    });
    return parts;
  }

  private copy(own: Glass): Glass {
    const m = own.clone() as Glass;
    // clone() leaves the shader hooks behind (the city mirrored in the paint)
    m.onBeforeCompile = own.onBeforeCompile;
    m.customProgramCacheKey = own.customProgramCacheKey;
    m.transparent = true;
    m.depthWrite = false;
    return m;
  }
}
