// Gore system: torn-off body parts (baked from the real character meshes), internal organs,
// arterial spurts from stumps, single-draw-call InstancedMesh spreading blood pools and blood trails.
// Game coordinates: (x, y) ground plane, h / z = height → three.js (x, h, y).
import * as THREE from 'three';
import type { FxSystem } from './particles';
import { getTerrainSlope, groundHeightAt } from './worldGen';

export interface GorePiece {
  obj: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  radius: number;
  bleed: number;
  trailDist: number;
  resting: boolean;
  squish: number;
}

interface Spurt {
  anchor: THREE.Object3D;
  dir: THREE.Vector3;
  t: number;
  life: number;
  power: number;
}

interface PoolSlot {
  active: boolean;
  x: number;
  y: number;
  gy: number;
  nx: number;
  ny: number;
  nz: number;
  yaw: number;
  t: number;
  grow: number;
  size: number;
}

// Module-level scratch objects (zero per-frame GC allocations)
const _up = new THREE.Vector3(0, 1, 0);
const _norm = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _dirW = new THREE.Vector3();

function noiseCanvas(size: number, paint: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  paint(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let fleshTex: THREE.CanvasTexture | null = null;
function getFleshTexture() {
  return (fleshTex ??= noiseCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#4a0608';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 800; i++) {
      const r = 2 + Math.random() * 14;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      const fat = Math.random() < 0.1;
      g.addColorStop(0, fat ? 'rgba(215,175,135,0.48)' : `rgba(${115 + Math.random() * 55},${6 + Math.random() * 20},${10 + Math.random() * 16},0.55)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(Math.random() * s, Math.random() * s);
      ctx.scale(1, 0.4 + Math.random());
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(30,0,6,0.6)';
    for (let i = 0; i < 36; i++) {
      ctx.lineWidth = 0.6 + Math.random() * 1.6;
      ctx.beginPath();
      let x = Math.random() * s;
      let y = Math.random() * s;
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (Math.random() - 0.5) * 50;
        y += (Math.random() - 0.5) * 50;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }));
}

let intestineTex: THREE.CanvasTexture | null = null;
function getIntestineTexture() {
  return (intestineTex ??= noiseCanvas(256, (ctx, s) => {
    // Realistic dark bruised maroon/crimson wet visceral tissue (zero candy-cane stripes!)
    ctx.fillStyle = '#4e131a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 420; i++) {
      const r = 4 + Math.random() * 18;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      const clotted = Math.random() < 0.55;
      g.addColorStop(0, clotted ? 'rgba(34,2,6,0.68)' : 'rgba(122,42,48,0.42)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(Math.random() * s, Math.random() * s);
      ctx.scale(1.4, 0.55);
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(26,1,4,0.65)';
    for (let i = 0; i < 32; i++) {
      ctx.lineWidth = 0.8 + Math.random() * 1.4;
      ctx.beginPath();
      let x = Math.random() * s;
      let y = Math.random() * s;
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (Math.random() - 0.5) * 40;
        y += (Math.random() - 0.5) * 40;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }));
}

let poolTex: THREE.CanvasTexture | null = null;
function getPoolTexture() {
  return (poolTex ??= noiseCanvas(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const blobs = 24;
    for (let i = 0; i < blobs; i++) {
      const a = (i / blobs) * Math.PI * 2;
      const d = i === 0 ? 0 : s * (0.12 + Math.random() * 0.22);
      const r = s * (0.15 + Math.random() * 0.14) * (i === 0 ? 2.0 : 1);
      const x = s / 2 + Math.cos(a) * d;
      const y = s / 2 + Math.sin(a) * d;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(65,2,4,1)');
      g.addColorStop(0.72, 'rgba(92,3,6,0.96)');
      g.addColorStop(1, 'rgba(92,3,6,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = s * (0.36 + Math.random() * 0.12);
      ctx.fillStyle = 'rgba(84,2,5,0.92)';
      ctx.beginPath();
      ctx.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 1.2 + Math.random() * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }));
}

const mats: Record<string, THREE.Material> = {};
function wet(name: string, color: number, opts: Partial<THREE.MeshPhysicalMaterialParameters> = {}): THREE.MeshPhysicalMaterial {
  if (!mats[name]) {
    mats[name] = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.28,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      sheen: 0.35,
      sheenColor: new THREE.Color(0x6b0808),
      ...opts,
    });
  }
  return mats[name] as THREE.MeshPhysicalMaterial;
}

let brainTex: THREE.CanvasTexture | null = null;
function getBrainTexture() {
  return (brainTex ??= noiseCanvas(256, (ctx, s) => {
    // Dark bruised wet gray-pink brain tissue drenched in dark arterial blood (never neon pink!)
    ctx.fillStyle = '#6c4246';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 180; i++) {
      const r = 6 + Math.random() * 20;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(42,3,8,0.58)' : 'rgba(130,78,82,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(Math.random() * s, Math.random() * s);
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
    // Deep organic cerebral sulci folds + dark clotted capillaries
    for (let i = 0; i < 78; i++) {
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(34,2,5,0.88)' : 'rgba(72,10,16,0.78)';
      ctx.lineWidth = i % 3 === 0 ? 2.2 : 4.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      let x = Math.random() * s;
      let y = Math.random() * s;
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        const cx = x + (Math.random() - 0.5) * 38;
        const cy = y + (Math.random() - 0.5) * 38;
        x += (Math.random() - 0.5) * 46;
        y += (Math.random() - 0.5) * 46;
        ctx.quadraticCurveTo(cx, cy, x, y);
      }
      ctx.stroke();
    }
  }));
}

let eyeTex: THREE.CanvasTexture | null = null;
function getEyeTexture() {
  return (eyeTex ??= noiseCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#bfb0a4';
    ctx.fillRect(0, 0, s, s);
    // Bloodshot red burst capillaries radiating from back toward iris
    for (let i = 0; i < 52; i++) {
      ctx.strokeStyle = 'rgba(135,8,14,0.82)';
      ctx.lineWidth = 1.2 + Math.random() * 1.5;
      ctx.beginPath();
      let x = Math.random() * s;
      let y = Math.random() * s;
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (Math.random() - 0.5) * 34;
        y += (Math.random() - 0.5) * 34;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }));
}

export const goreMats = {
  meat: () => wet('meat', 0x8a181e, { map: getFleshTexture(), roughness: 0.24, clearcoat: 0.85, clearcoatRoughness: 0.14 }),
  heart: () => wet('heart', 0x56060b, { map: getFleshTexture(), roughness: 0.18, clearcoat: 0.95, clearcoatRoughness: 0.08 }),
  vessel: () => wet('vessel', 0x3b0408, { roughness: 0.22, clearcoat: 0.8 }),
  liver: () => wet('liver', 0x3a0709, { map: getFleshTexture(), roughness: 0.16, clearcoat: 0.95 }),
  lung: () => wet('lung', 0x6f313a, { map: getFleshTexture(), roughness: 0.36, clearcoat: 0.6 }),
  kidney: () => wet('kidney', 0x450b0d, { roughness: 0.2 }),
  intestine: () => wet('intestine', 0x9c464e, { map: getIntestineTexture(), roughness: 0.18, clearcoat: 0.92, clearcoatRoughness: 0.1 }),
  bone: () => wet('bone', 0xb3a28b, { roughness: 0.48, clearcoat: 0.25, sheen: 0 }),
  brain: () => wet('brain', 0xb5858a, { map: getBrainTexture(), roughness: 0.22, clearcoat: 0.88, clearcoatRoughness: 0.12 }),
  eyeSclera: () => wet('eyeSclera', 0xd8ccc2, { map: getEyeTexture(), roughness: 0.12, clearcoat: 0.95 }),
  eyeIris: () => wet('eyeIris', 0x264458, { roughness: 0.14 }),
  eyePupil: () => wet('eyePupil', 0x040507, { roughness: 0.06 }),
  bloodDrop: () =>
    wet('bloodDrop', 0x6e0308, {
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      emissive: new THREE.Color(0x180002),
      emissiveIntensity: 0.45,
      sheen: 0.25,
      sheenColor: new THREE.Color(0x88040a),
      transparent: true,
      opacity: 0.9,
    }),
  pool: () =>
    (mats.pool ??= new THREE.MeshStandardMaterial({
      map: getPoolTexture(),
      transparent: true,
      depthWrite: false,
      roughness: 0.12,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })),
};

const geos = new Map<string, THREE.BufferGeometry>();
function displaced(key: string, base: () => THREE.BufferGeometry, amp: number, freq: number): THREE.BufferGeometry {
  let g = geos.get(key);
  if (g) return g;
  g = base();
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const seed = key.length * 13.37;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * freq + seed) * Math.cos(v.y * freq * 1.3) * Math.sin(v.z * freq * 0.7 + seed) + Math.sin(v.x * freq * 2.7 + v.z * 3.1) * 0.4;
    v.multiplyScalar(1 + n * amp);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  geos.set(key, g);
  return g;
}

function intestineGeo(variant: number): THREE.BufferGeometry {
  const key = `gut${variant}`;
  let g = geos.get(key);
  if (g) return g;
  const pts: THREE.Vector3[] = [];
  let x = 0;
  let y = 0;
  let z = 0;
  let a = variant * 1.9;
  for (let i = 0; i < 16; i++) {
    a += (Math.sin(i * 1.45 + variant) + (i % 3 === 0 ? 1.55 : -0.75)) * 0.78;
    x += Math.cos(a) * 0.72;
    z += Math.sin(a) * 0.72;
    y = Math.sin(i * 1.1) * 0.22;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  g = new THREE.TubeGeometry(curve, 56, 0.28, 10, false);
  g.center();
  geos.set(key, g);
  return g;
}

export type OrganKind = 'heart' | 'liver' | 'lung' | 'kidney' | 'intestine' | 'meat' | 'bone' | 'brain' | 'eye';

/** Glossy 3D wet dark-crimson liquid blood droplet cluster that sticks & oozes down the camera lens. */
export function createBloodGlobuleMesh(): THREE.Object3D {
  const variant = Math.floor(Math.random() * 3);
  const g = new THREE.Group();
  const mainGeo = displaced(`bdrop${variant}`, () => new THREE.SphereGeometry(0.28, 14, 12).scale(0.85 + variant * 0.12, 1.55, 0.28), 0.18, 3.8);
  const main = new THREE.Mesh(mainGeo, goreMats.bloodDrop());
  g.add(main);
  // Small running drip bead trailing below the main wet droplet
  const tailGeo = geos.get('bdropTail') ?? (geos.set('bdropTail', new THREE.SphereGeometry(0.11, 10, 8).scale(0.72, 1.85, 0.28)), geos.get('bdropTail')!);
  const tail = new THREE.Mesh(tailGeo, goreMats.bloodDrop());
  tail.position.set((variant - 1) * 0.14, -0.34, 0.01);
  g.add(tail);
  return g;
}

export function createOrganMesh(kind: OrganKind): THREE.Object3D {
  return organMesh(kind);
}

/** Detailed multi-part sculpted 3D anatomical organ models (shared cached geometries, wet clearcoat PBR). */
function organMesh(kind: OrganKind): THREE.Object3D {
  const r = Math.random();
  switch (kind) {
    case 'heart': {
      // Sculpted asymmetric 3D ventricles + branching aorta & pulmonary vessels
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        displaced('heartBody', () => new THREE.SphereGeometry(0.95, 14, 12).scale(0.85, 1.15, 0.72), 0.14, 2.4),
        goreMats.heart()
      );
      body.rotation.z = -0.22;
      g.add(body);
      const aortaGeo = geos.get('aorta') ?? (geos.set('aorta', new THREE.CylinderGeometry(0.24, 0.3, 0.95, 8)), geos.get('aorta')!);
      const v1 = new THREE.Mesh(aortaGeo, goreMats.vessel());
      v1.position.set(-0.22, 1.05, 0.05);
      v1.rotation.z = 0.26;
      const v2 = new THREE.Mesh(aortaGeo, goreMats.heart());
      v2.scale.set(0.82, 0.85, 0.82);
      v2.position.set(0.26, 0.98, -0.06);
      v2.rotation.z = -0.32;
      const v3 = new THREE.Mesh(aortaGeo, goreMats.vessel());
      v3.scale.set(0.65, 0.7, 0.65);
      v3.position.set(0.55, 0.62, 0.14);
      v3.rotation.z = -0.78;
      g.add(v1, v2, v3);
      return g;
    }
    case 'brain': {
      // Twin furrowed cerebral hemispheres + cerebellum lobe + brainstem
      const g = new THREE.Group();
      const hemiGeo = displaced('brainHemi', () => new THREE.SphereGeometry(0.68, 20, 16).scale(0.74, 0.82, 1.18), 0.09, 8.2);
      const left = new THREE.Mesh(hemiGeo, goreMats.brain());
      left.position.set(-0.34, 0.08, 0);
      const right = new THREE.Mesh(hemiGeo, goreMats.brain());
      right.position.set(0.34, 0.08, 0);
      const cereb = new THREE.Mesh(
        displaced('cereb', () => new THREE.SphereGeometry(0.4, 14, 12).scale(1.15, 0.65, 0.75), 0.1, 8.5),
        goreMats.lung()
      );
      cereb.position.set(0, -0.4, -0.32);
      const stemGeo = geos.get('bstem') ?? (geos.set('bstem', new THREE.CylinderGeometry(0.16, 0.11, 0.58, 10)), geos.get('bstem')!);
      const stem = new THREE.Mesh(stemGeo, goreMats.lung());
      stem.position.set(0, -0.62, -0.14);
      stem.rotation.x = 0.25;
      g.add(left, right, cereb, stem);
      return g;
    }
    case 'eye': {
      // Detailed 3D bloodshot eyeball + colored iris + pupil + dangling curved 3D red optic nerve
      const g = new THREE.Group();
      const scleraGeo = geos.get('eye3d') ?? (geos.set('eye3d', new THREE.SphereGeometry(0.58, 14, 12)), geos.get('eye3d')!);
      const irisGeo = geos.get('eyeIris') ?? (geos.set('eyeIris', new THREE.CylinderGeometry(0.28, 0.3, 0.08, 12).rotateX(Math.PI / 2)), geos.get('eyeIris')!);
      const pupilGeo = geos.get('eyePupil') ?? (geos.set('eyePupil', new THREE.CylinderGeometry(0.14, 0.15, 0.09, 10).rotateX(Math.PI / 2)), geos.get('eyePupil')!);
      let nerveGeo = geos.get('opticNerve');
      if (!nerveGeo) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, -0.48),
          new THREE.Vector3(0.18, -0.38, -0.95),
          new THREE.Vector3(-0.12, -0.82, -1.28),
          new THREE.Vector3(0.1, -1.25, -1.45),
        ]);
        nerveGeo = new THREE.TubeGeometry(curve, 16, 0.11, 6, false);
        geos.set('opticNerve', nerveGeo);
      }
      const sclera = new THREE.Mesh(scleraGeo, goreMats.eyeSclera());
      const iris = new THREE.Mesh(irisGeo, goreMats.eyeIris());
      iris.position.z = 0.54;
      const pupil = new THREE.Mesh(pupilGeo, goreMats.eyePupil());
      pupil.position.z = 0.56;
      const nerve = new THREE.Mesh(nerveGeo, goreMats.heart());
      g.add(sclera, iris, pupil, nerve);
      return g;
    }
    case 'lung': {
      // Twin bronchial lung lobes + central windpipe trachea
      const g = new THREE.Group();
      const lobeGeo = displaced('lungLobe', () => new THREE.SphereGeometry(0.75, 12, 10).scale(0.68, 1.32, 0.58), 0.14, 3.0);
      const l1 = new THREE.Mesh(lobeGeo, goreMats.lung());
      l1.position.set(-0.56, -0.1, 0);
      l1.rotation.z = 0.12;
      const l2 = new THREE.Mesh(lobeGeo, goreMats.lung());
      l2.position.set(0.56, -0.1, 0);
      l2.rotation.z = -0.12;
      const trGeo = geos.get('trachea') ?? (geos.set('trachea', new THREE.CylinderGeometry(0.18, 0.2, 1.25, 8)), geos.get('trachea')!);
      const tr = new THREE.Mesh(trGeo, goreMats.bone());
      tr.position.set(0, 0.65, 0);
      g.add(l1, l2, tr);
      return g;
    }
    case 'liver': {
      const g = new THREE.Group();
      const main = new THREE.Mesh(
        displaced('liver', () => new THREE.SphereGeometry(1.0, 12, 8).scale(1.55, 0.62, 0.95), 0.12, 1.8),
        goreMats.liver()
      );
      const lobe = new THREE.Mesh(
        displaced('liverLobe', () => new THREE.SphereGeometry(0.65, 10, 8).scale(1.1, 0.55, 0.8), 0.1, 2.2),
        goreMats.vessel()
      );
      lobe.position.set(-0.85, -0.18, 0.12);
      g.add(main, lobe);
      return g;
    }
    case 'kidney':
      return new THREE.Mesh(displaced('kidney', () => new THREE.SphereGeometry(0.65, 10, 8).scale(0.72, 1.18, 0.55), 0.1, 2.2), goreMats.kidney());
    case 'intestine':
      return new THREE.Mesh(intestineGeo(Math.floor(r * 3)), goreMats.intestine());
    case 'bone': {
      // Knobby broken 3D bone shaft + torn bloody 3D muscle chunk
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(
        displaced(`bone${Math.floor(r * 2)}`, () => new THREE.CylinderGeometry(0.2, 0.26, 2.5, 8, 4), 0.07, 4),
        goreMats.bone()
      );
      const knobGeo = geos.get('bKnob') ?? (geos.set('bKnob', new THREE.SphereGeometry(0.32, 8, 6)), geos.get('bKnob')!);
      const k1 = new THREE.Mesh(knobGeo, goreMats.bone());
      k1.position.set(-0.14, 1.22, 0);
      const k2 = new THREE.Mesh(knobGeo, goreMats.bone());
      k2.position.set(0.14, 1.22, 0);
      const chunk = new THREE.Mesh(displaced('bMeat', () => new THREE.SphereGeometry(0.52, 16, 12).scale(1.1, 0.85, 0.75), 0.22, 3.6), goreMats.meat());
      chunk.position.set(0.08, -0.35, 0.1);
      g.add(shaft, k1, k2, chunk);
      return g;
    }
    default: {
      // Smooth organic torn bloody muscle chunk (zero low-poly crystal facets!)
      const v = Math.floor(r * 4);
      return new THREE.Mesh(
        displaced(`meat${v}`, () => new THREE.SphereGeometry(0.62 + v * 0.1, 18, 14).scale(1.15, 0.82, 0.68), 0.22, 3.4 + v * 0.7),
        goreMats.meat()
      );
    }
  }
}

const MAX_PIECES = 32;
const MAX_POOLS = 165;

export class GoreSystem {
  readonly group = new THREE.Group();
  private pieces: GorePiece[] = [];
  private spurts: Spurt[] = [];
  private poolMesh: THREE.InstancedMesh;
  private poolSlots: PoolSlot[] = [];
  private poolCursor = 0;
  private poolUsed = 0;
  private tmp = new THREE.Vector3();

  constructor() {
    const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.poolMesh = new THREE.InstancedMesh(poolGeo, goreMats.pool(), MAX_POOLS);
    this.poolMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.poolMesh.count = 0;
    this.poolMesh.frustumCulled = false;
    this.poolMesh.castShadow = false;
    this.poolMesh.receiveShadow = true;
    this.poolMesh.renderOrder = 3;
    this.group.add(this.poolMesh);
    for (let i = 0; i < MAX_POOLS; i++) {
      this.poolSlots.push({ active: false, x: 0, y: 0, gy: 0, nx: 0, ny: 1, nz: 0, yaw: 0, t: 0, grow: 1, size: 1 });
    }
  }

  clear() {
    for (const p of this.pieces) this.group.remove(p.obj);
    this.pieces = [];
    this.spurts = [];
    this.poolCursor = 0;
    this.poolUsed = 0;
    this.poolMesh.count = 0;
    for (const s of this.poolSlots) s.active = false;
  }

  get pieceList(): readonly GorePiece[] {
    return this.pieces;
  }

  throwPiece(obj: THREE.Object3D, x: number, y: number, z: number, vx: number, vy: number, vz: number, radius: number, bleed = 3) {
    obj.position.set(x, z, y);
    obj.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    obj.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = false;
    });
    this.group.add(obj);
    const spin = 4 + Math.random() * 10;
    this.pieces.push({
      obj,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      wx: (Math.random() - 0.5) * spin,
      wy: (Math.random() - 0.5) * spin,
      wz: (Math.random() - 0.5) * spin,
      radius,
      bleed,
      trailDist: 0,
      resting: false,
      squish: 1,
    });
    if (this.pieces.length > MAX_PIECES) {
      const old = this.pieces.shift()!;
      this.group.remove(old.obj);
    }
  }

  spillOrgans(x: number, y: number, z: number, vx: number, vy: number, count: number, spread = 95) {
    const kinds: OrganKind[] = ['intestine', 'heart', 'liver', 'lung', 'kidney', 'meat', 'meat', 'bone', 'meat'];
    const capped = Math.min(count, 6);
    for (let i = 0; i < capped; i++) {
      const kind = i < kinds.length ? kinds[i] : Math.random() < 0.6 ? 'meat' : 'bone';
      const m = organMesh(kind);
      m.castShadow = false;
      const s = kind === 'meat' ? 0.9 + Math.random() * 0.9 : 1.05;
      m.scale.setScalar(s);
      const a = Math.random() * Math.PI * 2;
      const sp = spread * (0.3 + Math.random());
      this.throwPiece(
        m,
        x + (Math.random() - 0.5) * 2,
        y + (Math.random() - 0.5) * 2,
        z,
        vx * (0.5 + Math.random() * 0.5) + Math.cos(a) * sp,
        vy * (0.5 + Math.random() * 0.5) + Math.sin(a) * sp,
        16 + Math.random() * 44,
        kind === 'intestine' ? 2.5 : 1,
        kind === 'meat' ? 1.4 : 2.5
      );
    }
  }

  burstHead(x: number, y: number, z: number, vx: number, vy: number) {
    for (const k of ['brain', 'bone', 'meat', 'meat'] as OrganKind[]) {
      const m = organMesh(k);
      m.castShadow = false;
      m.scale.setScalar(k === 'brain' ? 0.8 : 0.7);
      const a = Math.random() * Math.PI * 2;
      const sp = 25 + Math.random() * 50;
      this.throwPiece(m, x, y, z, vx * 0.6 + Math.cos(a) * sp, vy * 0.6 + Math.sin(a) * sp, 18 + Math.random() * 35, 0.8, 1.5);
    }
  }

  addSpurt(anchor: THREE.Object3D, dir: THREE.Vector3, life = 5, power = 1) {
    this.spurts.push({ anchor, dir: dir.clone().normalize(), t: 0, life, power });
    if (this.spurts.length > 18) this.spurts.shift();
  }

  /** Pooled single-draw-call InstancedMesh blood pool aligned cleanly to hill slopes. */
  addPool(x: number, y: number, size: number, grow = 5) {
    const slot = this.poolSlots[this.poolCursor];
    const gy = groundHeightAt(x, y);
    const { dhdx, dhdy } = getTerrainSlope(x, y);
    _norm.set(-dhdx, 1, -dhdy).normalize();
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.gy = gy + 0.32 + (this.poolCursor % 7) * 0.008;
    slot.nx = _norm.x;
    slot.ny = _norm.y;
    slot.nz = _norm.z;
    slot.yaw = Math.random() * Math.PI * 2;
    slot.t = 0;
    slot.grow = grow;
    slot.size = size * 1.45;
    this.writePoolMatrix(this.poolCursor, slot, 0.25);
    this.poolCursor = (this.poolCursor + 1) % MAX_POOLS;
    this.poolUsed = Math.min(MAX_POOLS, this.poolUsed + 1);
    this.poolMesh.count = this.poolUsed;
    this.poolMesh.instanceMatrix.needsUpdate = true;
  }

  private writePoolMatrix(idx: number, s: PoolSlot, scale: number) {
    _norm.set(s.nx, s.ny, s.nz);
    _quat.setFromUnitVectors(_up, _norm);
    _qYaw.setFromAxisAngle(_up, s.yaw);
    _quat.multiply(_qYaw);
    _pos.set(s.x, s.gy, s.y);
    _scl.set(scale, 1, scale);
    _mat4.compose(_pos, _quat, _scl);
    this.poolMesh.setMatrixAt(idx, _mat4);
  }

  spatter(fx: FxSystem, x: number, y: number, dirAngle: number, length: number, amount: number) {
    for (let i = 0; i < amount; i++) {
      const d = Math.random() * length;
      const a = dirAngle + (Math.random() - 0.5) * 0.85;
      const sz = 2.2 + Math.random() * 6.8 * (1 - d / length + 0.35);
      fx.decal('splat', x + Math.cos(a) * d, y + Math.sin(a) * d, sz, sz * (1.2 + Math.random() * 2.5), a, Math.random() < 0.5 ? 0x4a0205 : 0x7a0508);
    }
  }

  crush(x: number, y: number, radius: number, vx: number, vy: number, fx: FxSystem): number {
    let hits = 0;
    const gCar = groundHeightAt(x, y);
    for (const p of this.pieces) {
      if (p.z > gCar + 6) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > radius + p.radius) continue;
      const sp = Math.hypot(vx, vy);
      if (sp < 25) continue;
      hits++;
      p.resting = false;
      p.vx = vx * 0.75 + (Math.random() - 0.5) * 70;
      p.vy = vy * 0.75 + (Math.random() - 0.5) * 70;
      p.vz = 18 + Math.random() * 32;
      p.squish = Math.max(0.35, p.squish * 0.7);
      p.bleed = Math.max(p.bleed, 1.8);
      for (let i = 0; i < fx.n(8); i++)
        fx.sprite('blood', p.x, p.y, gCar + 1.8, (Math.random() - 0.5) * 85 + vx * 0.25, (Math.random() - 0.5) * 85 + vy * 0.25, 24 + Math.random() * 60, 3.0, 0.65, 0x780508, 320);
      fx.decal('splat', p.x, p.y, 4.5 + Math.random() * 4.5, 6.5 + Math.random() * 8.5, Math.atan2(vy, vx), 0x620306);
    }
    return hits;
  }

  update(dt: number, fx: FxSystem, groundAt: (x: number, y: number) => number, gravity: number, camX: number, camY: number) {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      if (Math.hypot(p.x - camX, p.y - camY) > (p.resting ? 260 : 520)) {
        this.group.remove(p.obj);
        this.pieces.splice(i, 1);
        continue;
      }
      if (p.resting) continue;
      const g = groundAt(p.x, p.y);
      const ox = p.x;
      const oy = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= gravity * dt;
      if (p.z <= g + p.radius * 0.35) {
        p.z = g + p.radius * 0.35;
        if (p.vz < -25) {
          fx.decal('splat', p.x, p.y, 2.5 + p.radius * 2.4, 3.5 + p.radius * 3.2, Math.atan2(p.vy, p.vx), 0x5c0306);
          for (let k = 0; k < fx.n(3); k++)
            fx.sprite('blood', p.x, p.y, g + 1, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 20 + Math.random() * 30, 2.2, 0.5, 0x680406, 320);
        }
        p.vz = Math.abs(p.vz) > 30 ? -p.vz * 0.2 : 0;
        const f = Math.pow(0.004, dt);
        p.vx *= f;
        p.vy *= f;
        const hs = Math.hypot(p.vx, p.vy);
        if (hs > 0) {
          const k = Math.max(0, hs - 48 * dt) / hs;
          p.vx *= k;
          p.vy *= k;
        }
        p.wx *= f;
        p.wy *= f;
        p.wz *= f;
        if (Math.hypot(p.vx, p.vy) < 3 && p.vz === 0) {
          p.resting = true;
          p.obj.position.set(p.x, p.z, p.y);
          p.obj.scale.y *= p.squish;
          if (p.bleed > 0.5) this.addPool(p.x, p.y, 3.5 + p.radius * 3.8, 4.5);
          continue;
        }
      }
      p.obj.rotation.x += p.wx * dt;
      p.obj.rotation.y += p.wy * dt;
      p.obj.rotation.z += p.wz * dt;
      p.obj.position.set(p.x, p.z, p.y);
      if (p.bleed > 0) {
        p.bleed -= dt;
        p.trailDist += Math.hypot(p.x - ox, p.y - oy);
        if (p.trailDist > 5 && p.z < g + 6) {
          p.trailDist = 0;
          fx.decal('splat', p.x, p.y, 1.8 + p.radius, 3 + Math.random() * 4.5, Math.atan2(p.vy, p.vx), 0x560305);
        }
        if (Math.random() < dt * 14) fx.sprite('blood', p.x, p.y, p.z, p.vx * 0.2, p.vy * 0.2, 10, 1.8, 0.45, 0x660406, 300);
      }
    }

    for (let i = this.spurts.length - 1; i >= 0; i--) {
      const s = this.spurts[i];
      s.t += dt;
      if (s.t > s.life || !s.anchor.parent) {
        this.spurts.splice(i, 1);
        continue;
      }
      const fade = 1 - s.t / s.life;
      const pulse = Math.max(0, Math.sin(s.t * Math.PI * 2 * 1.6)) ** 2;
      if (Math.random() > (0.2 + pulse * 0.8) * fade) continue;
      s.anchor.getWorldPosition(this.tmp);
      const d = this.tmp;
      _dirW.copy(s.dir).transformDirection(s.anchor.matrixWorld);
      const sp = (30 + pulse * 70) * s.power * fade;
      const n = fx.n(2 + pulse * 3);
      for (let k = 0; k < n; k++) {
        fx.sprite(
          'blood',
          d.x,
          d.z,
          d.y,
          _dirW.x * sp + (Math.random() - 0.5) * 12,
          _dirW.z * sp + (Math.random() - 0.5) * 12,
          _dirW.y * sp + 10 + Math.random() * 12,
          1.6 + Math.random() * 1.8,
          0.6 + Math.random() * 0.4,
          Math.random() < 0.5 ? 0x7a0608 : 0x520305,
          330
        );
      }
      if (Math.random() < dt * 6)
        fx.decal('splat', d.x + _dirW.x * sp * 0.25, d.z + _dirW.z * sp * 0.25, 1.8 + Math.random() * 2.8, 2.4 + Math.random() * 4.5, Math.atan2(_dirW.z, _dirW.x), 0x5e0406);
    }

    // Update growing InstancedMesh blood pools in a single batch!
    let poolDirty = false;
    for (let i = 0; i < this.poolUsed; i++) {
      const s = this.poolSlots[i];
      if (!s.active || s.t >= s.grow) continue;
      s.t += dt;
      const k = Math.min(1, s.t / s.grow);
      const e = 1 - (1 - k) * (1 - k);
      this.writePoolMatrix(i, s, Math.max(0.25, s.size * e));
      poolDirty = true;
    }
    if (poolDirty) this.poolMesh.instanceMatrix.needsUpdate = true;
  }
}
