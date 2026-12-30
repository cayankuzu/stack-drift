// GPU-skinned instanced human crowd renderer.
// One InstancedMesh per rigged human archetype (9 total). Each instance picks its own animation
// frame (idle / walk / panic sprint / ragdoll flail / death twitch), body-part severing mask and
// blood soak level, so hundreds of properly animated people cost only a handful of draw calls.
import * as THREE from 'three';
import { QuatHumanKey, realisticAssets } from './realisticAssets';
import { createCrowdMaterial, CrowdClip, CrowdClipName, NO_PHONE, SEVER_BIT, SkinnedArchetype } from './skinnedCrowd';

export interface CrowdMemberView {
  archetypeIdx: number;
  x: number;
  y: number;
  z: number;
  angle: number;
  scale: number;
  tint: THREE.Color;
  alive: boolean;
  idle: boolean;
  fleeing: boolean;
  animPhase: number;
  /** What the body does instead of plain standing, walking or running. */
  pose?: CrowdClipName;
  /** Seconds since a pose that runs only once began. */
  poseT?: number;
  dead?: 'flying' | 'corpse' | 'shredded' | 'vanish';
  rotX: number;
  rotZ: number;
  severed?: Set<string>;
  corpseAge?: number;
  blood?: number;
}

const MAX_PER_ARCHETYPE = 150;

interface ArchetypePool {
  def: SkinnedArchetype;
  mesh: THREE.InstancedMesh;
  crowdAttr: THREE.InstancedBufferAttribute;
  count: number;
}

const _rootMat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const TAU = Math.PI * 2;

function frameOf(clip: CrowdClip, phase01: number): number {
  const f = phase01 - Math.floor(phase01);
  return clip.start + Math.min(clip.count - 1, Math.floor(f * clip.count));
}

export class InstancedCrowd {
  public readonly group = new THREE.Group();
  private pools: ArchetypePool[] = [];

  public get archetypeCount(): number {
    return this.pools.length;
  }

  public getGender(archetypeIdx: number): 'female' | 'male' {
    const p = this.pools[archetypeIdx % Math.max(1, this.pools.length)];
    return p?.def.gender ?? 'male';
  }

  public getModelKey(archetypeIdx: number): QuatHumanKey {
    const p = this.pools[archetypeIdx % Math.max(1, this.pools.length)];
    return (p?.def.key ?? 'man_casual') as QuatHumanKey;
  }

  /** Builds the shared skinned InstancedMesh pools once after the GLBs finish loading. */
  public initFromAssets() {
    if (this.pools.length > 0) return;
    for (const def of realisticAssets.getSkinnedCrowd()) {
      const mesh = new THREE.InstancedMesh(def.geometry, createCrowdMaterial(def.animTex, def.unit), MAX_PER_ARCHETYPE);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const crowdAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PER_ARCHETYPE * 3), 3);
      crowdAttr.setUsage(THREE.DynamicDrawUsage);
      def.geometry.setAttribute('aCrowd', crowdAttr);
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < MAX_PER_ARCHETYPE; i++) mesh.setColorAt(i, white);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.pools.push({ def, mesh, crowdAttr, count: 0 });
    }
  }

  public clear() {
    for (const p of this.pools) {
      p.count = 0;
      p.mesh.count = 0;
    }
  }

  public beginFrame() {
    for (const p of this.pools) p.count = 0;
  }

  public pushHuman(h: CrowdMemberView, groundY: number) {
    if (!this.pools.length || h.dead === 'shredded') return;
    const p = this.pools[h.archetypeIdx % this.pools.length];
    if (!p || p.count >= MAX_PER_ARCHETYPE) return;
    const idx = p.count++;
    const clips = p.def.clips;

    let frame: number;
    let lift = 0;
    if (h.alive) {
      if (h.pose === 'dive') frame = clips.dive.start + Math.min(clips.dive.count - 1, Math.floor(((h.poseT ?? 0) / 0.6) * clips.dive.count));
      else if (h.pose) frame = frameOf(clips[h.pose], h.animPhase / TAU);
      else if (h.fleeing) frame = frameOf(clips.panic, h.animPhase / TAU);
      else if (h.idle) frame = frameOf(clips.idle, h.animPhase / TAU);
      else frame = frameOf(clips.walk, h.animPhase / TAU);
    } else if (h.dead === 'corpse') {
      const age = h.corpseAge ?? 99;
      // Agonal twitching for the first seconds, then still.
      frame = age < 7 ? frameOf(clips.dead, age * (1.6 - age * 0.18)) : clips.dead.start;
      lift = 1.1;
    } else {
      frame = frameOf(clips.flail, h.animPhase / TAU * 0.6);
    }

    _pos.set(h.x, groundY + h.z + lift, h.y);
    if (h.alive) _euler.set(0, -h.angle, 0, 'YXZ');
    else _euler.set(h.rotX, -h.angle, h.rotZ, 'YXZ');
    _quat.setFromEuler(_euler);
    _scl.setScalar(h.scale);
    _rootMat.compose(_pos, _quat, _scl);
    p.mesh.setMatrixAt(idx, _rootMat);
    p.mesh.setColorAt(idx, h.tint);

    let sever = h.alive && (h.pose === 'film' || h.pose === 'phone') ? 0 : NO_PHONE;
    if (h.severed) for (const s of h.severed) sever |= SEVER_BIT[s] ?? 0;
    const blood = h.blood ?? (h.alive ? 0 : h.dead === 'corpse' ? 0.62 : 0.45);
    const a = p.crowdAttr.array as Float32Array;
    a[idx * 3] = frame;
    a[idx * 3 + 1] = sever;
    a[idx * 3 + 2] = blood;
  }

  public endFrame() {
    for (const p of this.pools) {
      p.mesh.count = p.count;
      if (p.count > 0) {
        p.mesh.instanceMatrix.needsUpdate = true;
        if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
        p.crowdAttr.needsUpdate = true;
      }
    }
  }
}
