// GPU-Instanced Articulated Real-GLB Human Crowd Renderer
// Renders 300+ sculpted upright Quaternius urban humans across 6 archetypes in ONLY 30 WebGL draw calls!
// Supports idle dense gatherings (topluluklar), walking, arms-up fleeing panic, airborne ragdolls,
// flattened road corpses, and instant severed-limb hiding — with ZERO per-frame allocations!
import * as THREE from 'three';
import { InstancedHumanArchetype, realisticAssets } from './realisticAssets';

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
  dead?: 'flying' | 'corpse' | 'shredded' | 'vanish';
  rotX: number;
  rotZ: number;
  severed?: Set<string>;
}

const MAX_PER_ARCHETYPE = 72; // 6 archetypes × 72 = up to 432 simultaneous articulated humans!

interface ArchetypePool {
  def: InstancedHumanArchetype;
  torso: THREE.InstancedMesh;
  armL: THREE.InstancedMesh;
  armR: THREE.InstancedMesh;
  legL: THREE.InstancedMesh;
  legR: THREE.InstancedMesh;
  count: number;
}

// Scratch math objects (zero GC allocations per frame)
const _rootMat = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();
const _outMat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _lQuat = new THREE.Quaternion();
const _lEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _lScl = new THREE.Vector3();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

export class InstancedCrowd {
  public readonly group = new THREE.Group();
  private pools: ArchetypePool[] = [];
  private material: THREE.MeshStandardMaterial;

  constructor() {
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.34,
    });
  }

  public get archetypeCount(): number {
    return this.pools.length;
  }

  public getGender(archetypeIdx: number): 'female' | 'male' {
    const p = this.pools[archetypeIdx % Math.max(1, this.pools.length)];
    return p?.def.gender ?? 'male';
  }

  public getModelKey(archetypeIdx: number) {
    const p = this.pools[archetypeIdx % Math.max(1, this.pools.length)];
    return p?.def.key ?? 'man_casual';
  }

  /** Builds the 30 shared InstancedMesh pools once after GLBs finish loading. */
  public initFromAssets() {
    if (this.pools.length > 0) return;
    const defs = realisticAssets.getInstancedHumanArchetypes();
    const makeMesh = (geo: THREE.BufferGeometry) => {
      const m = new THREE.InstancedMesh(geo, this.material, MAX_PER_ARCHETYPE);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      m.castShadow = false;
      m.receiveShadow = true;
      m.frustumCulled = false;
      const initCol = new THREE.Color(1, 1, 1);
      for (let i = 0; i < MAX_PER_ARCHETYPE; i++) m.setColorAt(i, initCol);
      this.group.add(m);
      return m;
    };
    for (const def of defs) {
      this.pools.push({
        def,
        torso: makeMesh(def.torso),
        armL: makeMesh(def.armL),
        armR: makeMesh(def.armR),
        legL: makeMesh(def.legL),
        legR: makeMesh(def.legR),
        count: 0,
      });
    }
  }

  public clear() {
    for (const p of this.pools) {
      p.count = 0;
      p.torso.count = 0;
      p.armL.count = 0;
      p.armR.count = 0;
      p.legL.count = 0;
      p.legR.count = 0;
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
    const def = p.def;

    const lift = h.dead === 'corpse' ? 1.1 : 0;
    const walkBob =
      h.alive && !h.idle
        ? Math.abs(Math.sin(h.animPhase)) * (h.fleeing ? 0.55 : 0.25)
        : h.alive
          ? Math.sin(h.animPhase * 0.35) * 0.08
          : 0;
    _pos.set(h.x, groundY + h.z + lift + walkBob, h.y);
    if (h.alive) {
      const leanFwd = h.fleeing ? -0.14 : h.idle ? 0 : -0.05;
      _euler.set(0, -h.angle, leanFwd, 'YXZ');
    } else {
      _euler.set(h.rotX, -h.angle, h.rotZ, 'YXZ');
    }
    _quat.setFromEuler(_euler);
    _scl.setScalar(h.scale);
    _rootMat.compose(_pos, _quat, _scl);

    // Torso + head
    p.torso.setMatrixAt(idx, _rootMat);
    p.torso.setColorAt(idx, h.tint);

    // Articulated limb rotations around exact skeletal joint pivots
    // Note: Quaternius GLBs bake in T-pose (armL along -Z, armR along +Z).
    // Using Euler 'ZYX', Rx runs FIRST to lower T-pose arms down to sides (-1.28/+1.28)
    // or raise them high overhead in panic (+0.95/-0.95), THEN Rz swings arms & legs forward/back along +X!
    let legLZ = 0;
    let legRZ = 0;
    let armLZ = 0;
    let armRZ = 0;
    let armLX = -1.36;
    let armRX = 1.36;
    if (h.alive) {
      if (h.fleeing) {
        // Panicked sprinting stride + frantic arm pumping / overhead flailing (never T-pose!)
        const stride = Math.sin(h.animPhase) * 0.92;
        legLZ = stride;
        legRZ = -stride;
        armLX = 0.92 + Math.sin(h.animPhase * 1.4) * 0.24;
        armRX = -0.92 - Math.sin(h.animPhase * 1.4) * 0.24;
        armLZ = 0.24 + Math.sin(h.animPhase * 1.35) * 0.36;
        armRZ = 0.24 - Math.sin(h.animPhase * 1.35) * 0.36;
      } else if (h.idle) {
        // Standing & chatting in dense groups (topluluklar): relaxed arms hanging naturally down at hips
        const sway = Math.sin(h.animPhase * 0.45) * 0.12;
        armLX = -1.38 + Math.abs(sway) * 0.18;
        armRX = 1.38 - Math.abs(sway) * 0.16;
        armLZ = 0.08 + sway;
        armRZ = 0.06 - sway * 0.75;
      } else {
        // Natural upright urban walking stride with arms relaxed down and swinging opposite the legs
        const stride = Math.sin(h.animPhase) * 0.56;
        legLZ = stride;
        legRZ = -stride;
        armLX = -1.34;
        armRX = 1.34;
        armLZ = -stride * 0.72;
        armRZ = stride * 0.72;
      }
    } else {
      // Ragdoll / corpse broken splayed limbs
      const splay = Math.sin(h.animPhase) * 0.65;
      legLZ = 0.35 + splay * 0.35;
      legRZ = -0.45 - splay * 0.35;
      armLX = -0.55 + splay * 0.3;
      armRX = 0.55 - splay * 0.3;
      armLZ = 0.6 + splay * 0.45;
      armRZ = -0.5 - splay * 0.45;
    }

    const sev = h.severed;
    const setLimb = (
      mesh: THREE.InstancedMesh,
      pivot: THREE.Vector3,
      rx: number,
      rz: number,
      severed: boolean
    ) => {
      if (severed) {
        mesh.setMatrixAt(idx, _zeroMat);
      } else {
        _lEuler.set(rx, 0, rz, 'ZYX');
        _lQuat.setFromEuler(_lEuler);
        _lScl.set(1, 1, 1);
        _localMat.compose(pivot, _lQuat, _lScl);
        _outMat.multiplyMatrices(_rootMat, _localMat);
        mesh.setMatrixAt(idx, _outMat);
      }
      mesh.setColorAt(idx, h.tint);
    };

    setLimb(p.armL, def.armLPivot, armLX, armLZ, !!sev?.has('armL'));
    setLimb(p.armR, def.armRPivot, armRX, armRZ, !!sev?.has('armR'));
    setLimb(p.legL, def.legLPivot, 0, legLZ, !!sev?.has('legL'));
    setLimb(p.legR, def.legRPivot, 0, legRZ, !!sev?.has('legR'));
  }

  public endFrame() {
    for (const p of this.pools) {
      const c = p.count;
      p.torso.count = c;
      p.armL.count = c;
      p.armR.count = c;
      p.legL.count = c;
      p.legR.count = c;
      if (c > 0) {
        p.torso.instanceMatrix.needsUpdate = true;
        p.armL.instanceMatrix.needsUpdate = true;
        p.armR.instanceMatrix.needsUpdate = true;
        p.legL.instanceMatrix.needsUpdate = true;
        p.legR.instanceMatrix.needsUpdate = true;
        if (p.torso.instanceColor) p.torso.instanceColor.needsUpdate = true;
        if (p.armL.instanceColor) p.armL.instanceColor.needsUpdate = true;
        if (p.armR.instanceColor) p.armR.instanceColor.needsUpdate = true;
        if (p.legL.instanceColor) p.legL.instanceColor.needsUpdate = true;
        if (p.legR.instanceColor) p.legR.instanceColor.needsUpdate = true;
      }
    }
  }
}
