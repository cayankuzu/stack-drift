// Gore system: torn-off body parts (baked from the real character meshes), internal organs,
// arterial spurts from stumps, spreading wet blood pools and blood trails.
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

interface Pool {
  mesh: THREE.Mesh;
  t: number;
  grow: number;
  size: number;
}

// ── Procedural textures for wet tissue & blood (canvas → texture, generated once) ──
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
    ctx.fillStyle = '#5a0a0c';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const r = 2 + Math.random() * 14;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      const fat = Math.random() < 0.12;
      g.addColorStop(0, fat ? 'rgba(236,206,160,0.55)' : `rgba(${140 + Math.random() * 60},${10 + Math.random() * 30},${18 + Math.random() * 20},0.5)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(Math.random() * s, Math.random() * s);
      ctx.scale(1, 0.4 + Math.random());
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
    // Veins / fascia streaks
    ctx.strokeStyle = 'rgba(40,0,10,0.55)';
    for (let i = 0; i < 40; i++) {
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
  return (intestineTex ??= noiseCanvas(128, (ctx, s) => {
    ctx.fillStyle = '#b5636a';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      ctx.fillStyle = `rgba(110,20,35,${0.25 + Math.random() * 0.25})`;
      ctx.fillRect(0, y, s, 2);
    }
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = `rgba(${150 + Math.random() * 80},${40 + Math.random() * 40},${60 + Math.random() * 40},0.35)`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 3, 3);
    }
  }));
}

let poolTex: THREE.CanvasTexture | null = null;
function getPoolTexture() {
  return (poolTex ??= noiseCanvas(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const blobs = 22;
    for (let i = 0; i < blobs; i++) {
      const a = (i / blobs) * Math.PI * 2;
      const d = i === 0 ? 0 : s * (0.12 + Math.random() * 0.2);
      const r = s * (0.14 + Math.random() * 0.14) * (i === 0 ? 1.9 : 1);
      const x = s / 2 + Math.cos(a) * d;
      const y = s / 2 + Math.sin(a) * d;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(70,2,4,1)');
      g.addColorStop(0.75, 'rgba(95,4,6,0.95)');
      g.addColorStop(1, 'rgba(95,4,6,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Drips around the rim
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = s * (0.36 + Math.random() * 0.12);
      ctx.fillStyle = 'rgba(90,3,5,0.9)';
      ctx.beginPath();
      ctx.arc(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 1 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }));
}

const mats: Record<string, THREE.Material> = {};
function wet(name: string, color: number, opts: Partial<THREE.MeshPhysicalMaterialParameters> = {}): THREE.MeshPhysicalMaterial {
  if (!mats[name]) {
    mats[name] = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.32,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      sheen: 0.4,
      sheenColor: new THREE.Color(0x7a1010),
      ...opts,
    });
  }
  return mats[name] as THREE.MeshPhysicalMaterial;
}

export const goreMats = {
  meat: () => wet('meat', 0xffffff, { map: getFleshTexture() }),
  heart: () => wet('heart', 0x6a0d12, { map: getFleshTexture() }),
  liver: () => wet('liver', 0x4a1210, { roughness: 0.25 }),
  lung: () => wet('lung', 0xd58a8e, { roughness: 0.6, clearcoat: 0.5 }),
  kidney: () => wet('kidney', 0x5d1a17),
  intestine: () => wet('intestine', 0xffffff, { map: getIntestineTexture(), roughness: 0.3 }),
  bone: () => wet('bone', 0xe8dcc4, { roughness: 0.55, clearcoat: 0.3, sheen: 0 }),
  brain: () => wet('brain', 0xd9a5a3, { roughness: 0.4 }),
  pool: () =>
    (mats.pool ??= new THREE.MeshPhysicalMaterial({
      map: getPoolTexture(),
      transparent: true,
      depthWrite: false,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })),
};

// ── Organ geometry (displaced primitives, cached) ──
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
  let a = variant * 1.7;
  for (let i = 0; i < 26; i++) {
    a += (Math.sin(i * 1.3 + variant) + (i % 3 === 0 ? 1.4 : -0.6)) * 0.7;
    x += Math.cos(a) * 1.1;
    z += Math.sin(a) * 1.1;
    y = Math.sin(i * 0.9) * 0.25;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  g = new THREE.TubeGeometry(curve, 120, 0.42, 8, false);
  g.center();
  geos.set(key, g);
  return g;
}

export type OrganKind = 'heart' | 'liver' | 'lung' | 'kidney' | 'intestine' | 'meat' | 'bone' | 'brain' | 'eye';

function organMesh(kind: OrganKind): THREE.Mesh {
  const r = Math.random();
  switch (kind) {
    case 'heart':
      return new THREE.Mesh(displaced('heart', () => new THREE.SphereGeometry(1, 18, 14).scale(0.85, 1.05, 0.75), 0.12, 2.2), goreMats.heart());
    case 'liver':
      return new THREE.Mesh(displaced('liver', () => new THREE.SphereGeometry(1, 20, 12).scale(1.7, 0.55, 1.05), 0.1, 1.6), goreMats.liver());
    case 'lung':
      return new THREE.Mesh(displaced('lung', () => new THREE.SphereGeometry(1, 18, 14).scale(0.8, 1.4, 0.65), 0.16, 3.0), goreMats.lung());
    case 'kidney':
      return new THREE.Mesh(displaced('kidney', () => new THREE.SphereGeometry(0.6, 14, 10).scale(0.7, 1.15, 0.55), 0.08, 2), goreMats.kidney());
    case 'brain':
      return new THREE.Mesh(displaced('brain', () => new THREE.SphereGeometry(1, 22, 16).scale(1.1, 0.8, 0.95), 0.09, 7), goreMats.brain());
    case 'eye': {
      const m = new THREE.Mesh(
        geos.get('eye') ?? (geos.set('eye', new THREE.SphereGeometry(0.22, 12, 10)), geos.get('eye')!),
        (mats.eye ??= new THREE.MeshPhysicalMaterial({ color: 0xf1ece4, roughness: 0.1, clearcoat: 1 }))
      );
      return m;
    }
    case 'intestine':
      return new THREE.Mesh(intestineGeo(Math.floor(r * 3)), goreMats.intestine());
    case 'bone':
      return new THREE.Mesh(
        displaced(`bone${Math.floor(r * 2)}`, () => new THREE.CylinderGeometry(0.22, 0.3, 2.6, 8, 4).translate(0, 0, 0), 0.06, 4),
        goreMats.bone()
      );
    default: {
      const v = Math.floor(r * 4);
      return new THREE.Mesh(displaced(`meat${v}`, () => new THREE.IcosahedronGeometry(0.7 + v * 0.18, 2), 0.3, 2.4 + v), goreMats.meat());
    }
  }
}

const MAX_PIECES = 320;
const MAX_POOLS = 110;

export class GoreSystem {
  readonly group = new THREE.Group();
  private pieces: GorePiece[] = [];
  private spurts: Spurt[] = [];
  private pools: Pool[] = [];
  private tmp = new THREE.Vector3();
  private poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  clear() {
    for (const p of this.pieces) this.group.remove(p.obj);
    for (const p of this.pools) this.group.remove(p.mesh);
    this.pieces = [];
    this.pools = [];
    this.spurts = [];
  }

  get pieceList(): readonly GorePiece[] {
    return this.pieces;
  }

  /** Launch any object as a physical gore piece. */
  throwPiece(obj: THREE.Object3D, x: number, y: number, z: number, vx: number, vy: number, vz: number, radius: number, bleed = 3) {
    obj.position.set(x, z, y);
    obj.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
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

  /** Spill internal organs from a torso. */
  spillOrgans(x: number, y: number, z: number, vx: number, vy: number, count: number, spread = 90) {
    const kinds: OrganKind[] = ['intestine', 'intestine', 'heart', 'liver', 'lung', 'lung', 'kidney', 'meat', 'meat', 'meat', 'bone', 'meat'];
    for (let i = 0; i < count; i++) {
      const kind = i < kinds.length ? kinds[i] : Math.random() < 0.6 ? 'meat' : 'bone';
      const m = organMesh(kind);
      m.castShadow = true;
      const s = kind === 'meat' ? 0.8 + Math.random() * 0.9 : 1;
      m.scale.setScalar(s);
      const a = Math.random() * Math.PI * 2;
      const sp = spread * (0.3 + Math.random());
      this.throwPiece(m, x + (Math.random() - 0.5) * 2, y + (Math.random() - 0.5) * 2, z, vx * (0.5 + Math.random() * 0.5) + Math.cos(a) * sp, vy * (0.5 + Math.random() * 0.5) + Math.sin(a) * sp, 15 + Math.random() * 40, kind === 'intestine' ? 2.5 : 1, kind === 'meat' ? 1.2 : 2.5);
    }
  }

  /** Skull burst: brain matter, eyes, bone shards. */
  burstHead(x: number, y: number, z: number, vx: number, vy: number) {
    for (const k of ['brain', 'eye', 'eye', 'bone', 'meat', 'meat'] as OrganKind[]) {
      const m = organMesh(k);
      m.scale.setScalar(k === 'brain' ? 0.75 : k === 'meat' ? 0.6 : 0.8);
      const a = Math.random() * Math.PI * 2;
      const sp = 25 + Math.random() * 50;
      this.throwPiece(m, x, y, z, vx * 0.6 + Math.cos(a) * sp, vy * 0.6 + Math.sin(a) * sp, 18 + Math.random() * 35, 0.8, 1.5);
    }
  }

  /** Arterial spray from a stump, pulsing with the heartbeat for `life` seconds. */
  addSpurt(anchor: THREE.Object3D, dir: THREE.Vector3, life = 5, power = 1) {
    this.spurts.push({ anchor, dir: dir.clone().normalize(), t: 0, life, power });
    if (this.spurts.length > 24) this.spurts.shift();
  }

  addPool(x: number, y: number, size: number, grow = 6) {
    const mesh = new THREE.Mesh(this.poolGeo, goreMats.pool());
    const gy = groundHeightAt(x, y);
    const { dhdx, dhdy } = getTerrainSlope(x, y);
    mesh.position.set(x, gy + 0.34 + Math.random() * 0.04, y);
    const normal = new THREE.Vector3(-dhdx, 1, -dhdy).normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    mesh.rotateY(Math.random() * Math.PI * 2);
    mesh.scale.setScalar(0.01);
    mesh.renderOrder = 3;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.pools.push({ mesh, t: 0, grow, size });
    if (this.pools.length > MAX_POOLS) {
      const old = this.pools.shift()!;
      this.group.remove(old.mesh);
    }
  }

  /** Directional blood spatter painted on the ground (the cone the body was knocked along). */
  spatter(fx: FxSystem, x: number, y: number, dirAngle: number, length: number, amount: number) {
    for (let i = 0; i < amount; i++) {
      const d = Math.random() * length;
      const a = dirAngle + (Math.random() - 0.5) * 0.7;
      const sz = 1 + Math.random() * 4.5 * (1 - d / length + 0.3);
      fx.decal('splat', x + Math.cos(a) * d, y + Math.sin(a) * d, sz, sz * (1 + Math.random() * 2.2), a, Math.random() < 0.5 ? 0x5e0507 : 0x7a0a0a);
    }
  }

  /** Run over loose parts: they squash, bleed and get flung. Returns how many were hit. */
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
      for (let i = 0; i < fx.n(8); i++) fx.sprite('blood', p.x, p.y, gCar + 1.8, (Math.random() - 0.5) * 85 + vx * 0.25, (Math.random() - 0.5) * 85 + vy * 0.25, 24 + Math.random() * 60, 2.8, 0.65, 0x800608, 320);
      fx.decal('splat', p.x, p.y, 4 + Math.random() * 4, 6 + Math.random() * 8, Math.atan2(vy, vx), 0x6b0407);
    }
    return hits;
  }

  update(dt: number, fx: FxSystem, groundAt: (x: number, y: number) => number, gravity: number, camX: number, camY: number) {
    // Pieces
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      if (Math.hypot(p.x - camX, p.y - camY) > 1100) {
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
          // Wet impact: splat where it lands
          fx.decal('splat', p.x, p.y, 2 + p.radius * 2.2, 3 + p.radius * 3, Math.atan2(p.vy, p.vx), 0x620608);
          for (let k = 0; k < fx.n(3); k++) fx.sprite('blood', p.x, p.y, g + 1, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 20 + Math.random() * 30, 2, 0.5, 0x6a0606, 320);
        }
        p.vz = Math.abs(p.vz) > 30 ? -p.vz * 0.2 : 0;
        // Flesh on asphalt: viscous drag + Coulomb friction (~0.75 g) so pieces skid a few metres, not 50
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
          if (p.bleed > 0.5) this.addPool(p.x, p.y, 3 + p.radius * 3.5, 5);
          continue;
        }
      }
      p.obj.rotation.x += p.wx * dt;
      p.obj.rotation.y += p.wy * dt;
      p.obj.rotation.z += p.wz * dt;
      p.obj.position.set(p.x, p.z, p.y);
      // Blood trail on the road while it tumbles
      if (p.bleed > 0) {
        p.bleed -= dt;
        p.trailDist += Math.hypot(p.x - ox, p.y - oy);
        if (p.trailDist > 5 && p.z < g + 6) {
          p.trailDist = 0;
          fx.decal('splat', p.x, p.y, 1.4 + p.radius, 2.5 + Math.random() * 4, Math.atan2(p.vy, p.vx), 0x5a0406);
        }
        if (Math.random() < dt * 14) fx.sprite('blood', p.x, p.y, p.z, p.vx * 0.2, p.vy * 0.2, 10, 1.6, 0.45, 0x6a0606, 300);
      }
    }

    // Arterial spurts: pulse ~ 1.6 Hz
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
      const dirW = s.dir.clone().transformDirection(s.anchor.matrixWorld);
      const sp = (30 + pulse * 70) * s.power * fade;
      const n = fx.n(2 + pulse * 3);
      for (let k = 0; k < n; k++) {
        fx.sprite('blood', d.x, d.z, d.y, dirW.x * sp + (Math.random() - 0.5) * 12, dirW.z * sp + (Math.random() - 0.5) * 12, dirW.y * sp + 10 + Math.random() * 12, 1.4 + Math.random() * 1.6, 0.6 + Math.random() * 0.4, Math.random() < 0.5 ? 0x7d0a0a : 0x5c0506, 330);
      }
      if (Math.random() < dt * 6) fx.decal('splat', d.x + dirW.x * sp * 0.25, d.z + dirW.z * sp * 0.25, 1.5 + Math.random() * 2.5, 2 + Math.random() * 4, Math.atan2(dirW.z, dirW.x), 0x620608);
    }

    // Pools spread then stay
    for (const pool of this.pools) {
      if (pool.t >= pool.grow) continue;
      pool.t += dt;
      const k = Math.min(1, pool.t / pool.grow);
      const e = 1 - (1 - k) * (1 - k);
      pool.mesh.scale.setScalar(Math.max(0.01, pool.size * e));
    }
  }
}
