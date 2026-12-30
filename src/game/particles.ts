// GPU-friendly FX: soft sprite particles (THREE.Points + custom shader), instanced physical debris,
// and instanced ground decals (skid marks, splats, scorch marks). All APIs take GAME coordinates:
// (x, y) on the ground plane and h = height.  Three.js world = (x, h, y).
import * as THREE from 'three';
import { getScorchTexture, getSkidTexture, getSmokeTexture, getSoftParticleTexture, getSplatTexture } from './textures';
import { getTerrainSlope, groundHeightAt } from './worldGen';

export type SpriteKind = 'fire' | 'spark' | 'smoke' | 'dust' | 'blood' | 'water' | 'nitro' | 'glow' | 'leaf' | 'feather' | 'star' | 'tyre';

interface KindDef {
  additive: boolean;
  smoke: boolean;
  grow: number; // end size multiplier
  drag: number;
  /** Drawn out along its flight, as an eye or a camera sees a fast drop; a round dot looks like a snowball. */
  streak?: boolean;
  /** How dense one puff is (1 = as thick as it gets). */
  thick?: number;
  endColor?: THREE.Color;
}

const KINDS: Record<SpriteKind, KindDef> = {
  fire: { additive: true, smoke: false, grow: 1.7, drag: 1.2, endColor: new THREE.Color(0.45, 0.06, 0.02) },
  spark: { additive: true, smoke: false, grow: 0.4, drag: 0.4, streak: true },
  nitro: { additive: true, smoke: false, grow: 1.9, drag: 2.5, endColor: new THREE.Color(0.1, 0.1, 0.6) },
  glow: { additive: true, smoke: false, grow: 2.5, drag: 0, endColor: new THREE.Color(0.2, 0.05, 0.0) },
  star: { additive: true, smoke: false, grow: 0.6, drag: 1.5 },
  smoke: { additive: false, smoke: true, grow: 3.2, drag: 1.4 },
  dust: { additive: false, smoke: true, grow: 2.6, drag: 2.2 },
  // Burnt rubber hangs low behind the car and rolls out over the road
  tyre: { additive: false, smoke: true, grow: 5, drag: 2.1, thick: 0.8 },
  water: { additive: false, smoke: false, grow: 1.8, drag: 0.6, streak: true },
  blood: { additive: false, smoke: false, grow: 1.1, drag: 0.5, streak: true },
  leaf: { additive: false, smoke: false, grow: 1.0, drag: 1.8 },
  feather: { additive: false, smoke: false, grow: 1.0, drag: 3.0 },
};

const VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
attribute vec3 aVel;
attribute float aFloor;
uniform float uScale;
uniform vec2 uNear;
uniform vec2 uStreak; // width in sizes, brightness
varying vec3 vColor;
varying float vAlpha;
varying vec3 vStreak; // direction on the screen, length : width (0 = round)
varying float vLow; // middle of the puff over the ground, in puffs
varying float vAge; // 1 = new, 0 = gone
#include <fog_pars_vertex>
void main() {
  vColor = aColor;
  vAge = min(1.0, aAlpha * 1.4);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(1.0, -mvPosition.z);
  float px = abs(aSize) * uScale / dist;
  vStreak = vec3(0.0);
  if (aSize < 0.0) {
    vec4 tail = modelViewMatrix * vec4(position - aVel * 0.024, 1.0);
    vec2 way = (mvPosition.xy / dist - tail.xy / max(1.0, -tail.z)) * uScale;
    float len = length(way);
    float wide = max(px * uStreak.x, 1.3);
    vColor *= uStreak.y;
    vStreak = vec3(way / max(len, 0.01), (wide + len) / wide);
    px = wide + len;
  }
  // Billboards close to the lens fade out instead of whiting out the screen
  float maxPx = uScale * 0.62;
  vAlpha = aAlpha * smoothstep(uNear.x, uNear.y, dist) * mix(1.0, 0.45, smoothstep(maxPx * 0.5, maxPx * 1.6, px));
  gl_PointSize = min(maxPx, px);
  vLow = (position.y - aFloor) / max(0.1, gl_PointSize * dist / uScale);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec3 vColor;
varying float vAlpha;
varying vec3 vStreak;
varying float vLow;
varying float vAge;
uniform float uTear;
#include <fog_pars_fragment>
void main() {
  vec2 at = gl_PointCoord;
  if (vStreak.z > 0.0) {
    vec2 p = vec2(at.x - 0.5, 0.5 - at.y);
    at = vec2(dot(p, vStreak.xy), dot(p, vec2(-vStreak.y, vStreak.x)) * vStreak.z) + 0.5;
    if (at.y < 0.0 || at.y > 1.0) discard;
  }
  vec4 t = texture2D(uMap, at);
  float a = t.a * vAlpha;
  // An old puff does not fade like a lamp, it tears: the thin parts go first
  if (uTear > 0.0) a = smoothstep(uTear * (1.0 - vAge) , 1.0, t.a) * vAlpha;
  // Smoke thins out towards the road instead of ending there in a hard line
  if (vStreak.z == 0.0) a *= smoothstep(0.0, 0.34, vLow + 0.5 - gl_PointCoord.y);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * t.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

class SpriteLayer {
  readonly points: THREE.Points;
  private readonly cap: number;
  private count = 0;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  // CPU sim
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private grav: Float32Array;
  private baseSize: Float32Array;
  private floor: Float32Array;
  private startCol: Float32Array;
  private kind: Uint8Array;
  private readonly material: THREE.ShaderMaterial;
  private readonly kindList: SpriteKind[];

  constructor(cap: number, additive: boolean, map: THREE.Texture, kindList: SpriteKind[], near: [number, number], tear = 0) {
    this.cap = cap;
    this.kindList = kindList;
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.maxLife = new Float32Array(cap);
    this.grav = new Float32Array(cap);
    this.baseSize = new Float32Array(cap);
    this.floor = new Float32Array(cap);
    this.startCol = new Float32Array(cap * 3);
    this.kind = new Uint8Array(cap);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aFloor', new THREE.BufferAttribute(this.floor, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aVel', new THREE.BufferAttribute(this.vel, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    this.material = new THREE.ShaderMaterial({
      // uStreak: a spark is a hot thread, a drop has a body
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 400 }, uMap: { value: map }, uNear: { value: new THREE.Vector2(near[0], near[1]) }, uTear: { value: tear }, uStreak: { value: new THREE.Vector2(additive ? 0.13 : 0.55, additive ? 3.2 : 1) } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.material.uniforms.uMap.value = map;
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 12 : 11;
  }

  setScale(s: number) {
    this.material.uniforms.uScale.value = s;
  }

  clear() {
    this.count = 0;
    this.points.geometry.setDrawRange(0, 0);
  }

  emit(kind: SpriteKind, x: number, h: number, y: number, vx: number, vh: number, vy: number, size: number, life: number, color: THREE.Color, gravity: number) {
    let i = this.count;
    if (i >= this.cap) {
      // Overwrite the oldest-ish slot
      i = Math.floor(Math.random() * this.cap);
    } else this.count++;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = h;
    this.pos[i3 + 2] = y;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vh;
    this.vel[i3 + 2] = vy;
    this.startCol[i3] = color.r;
    this.startCol[i3 + 1] = color.g;
    this.startCol[i3 + 2] = color.b;
    this.col[i3] = color.r;
    this.col[i3 + 1] = color.g;
    this.col[i3 + 2] = color.b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.grav[i] = gravity;
    this.baseSize[i] = size;
    this.floor[i] = groundHeightAt(x, y);
    this.size[i] = KINDS[kind].streak ? -size : size;
    this.alpha[i] = 1;
    this.kind[i] = this.kindList.indexOf(kind);
  }

  update(dt: number) {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.swapRemove(i);
        continue;
      }
      const k = KINDS[this.kindList[this.kind[i]]];
      const i3 = i * 3;
      const drag = Math.max(0, 1 - k.drag * dt);
      this.vel[i3] *= drag;
      this.vel[i3 + 2] *= drag;
      this.vel[i3 + 1] = this.vel[i3 + 1] * (k.smoke ? drag : 1) - this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const floorY = groundHeightAt(this.pos[i3], this.pos[i3 + 2]) + 0.3;
      this.floor[i] = floorY - 0.3;
      if (this.pos[i3 + 1] < floorY) {
        this.pos[i3 + 1] = floorY;
        this.vel[i3 + 1] *= -0.25;
        this.vel[i3] *= 0.6;
        this.vel[i3 + 2] *= 0.6;
      }
      const t = 1 - this.life[i] / this.maxLife[i]; // 0 → 1
      // Below zero tells the shader to draw it out
      this.size[i] = this.baseSize[i] * (1 + (k.grow - 1) * t) * (k.streak ? -1 : 1);
      if (k.smoke) this.alpha[i] = Math.min(1, t * 6) * (1 - t) * 0.9 * (k.thick ?? 1);
      else this.alpha[i] = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      if (k.endColor) {
        this.col[i3] = this.startCol[i3] + (k.endColor.r - this.startCol[i3]) * t;
        this.col[i3 + 1] = this.startCol[i3 + 1] + (k.endColor.g - this.startCol[i3 + 1]) * t;
        this.col[i3 + 2] = this.startCol[i3 + 2] + (k.endColor.b - this.startCol[i3 + 2]) * t;
      }
      i++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, this.count);
    if (this.count > 0) {
      (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (g.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
      (g.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (g.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
      (g.attributes.aVel as THREE.BufferAttribute).needsUpdate = true;
      (g.attributes.aFloor as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private swapRemove(i: number) {
    const last = this.count - 1;
    if (i !== last) {
      const i3 = i * 3;
      const l3 = last * 3;
      for (let k = 0; k < 3; k++) {
        this.pos[i3 + k] = this.pos[l3 + k];
        this.col[i3 + k] = this.col[l3 + k];
        this.vel[i3 + k] = this.vel[l3 + k];
        this.startCol[i3 + k] = this.startCol[l3 + k];
      }
      this.size[i] = this.size[last];
      this.alpha[i] = this.alpha[last];
      this.life[i] = this.life[last];
      this.maxLife[i] = this.maxLife[last];
      this.grav[i] = this.grav[last];
      this.baseSize[i] = this.baseSize[last];
      this.floor[i] = this.floor[last];
      this.kind[i] = this.kind[last];
    }
    this.count--;
  }
}

class DebrisLayer {
  readonly mesh: THREE.InstancedMesh;
  private readonly cap: number;
  private count = 0;
  private data: Float32Array; // per item: x,h,y, vx,vh,vy, rx,ry,rz, wx,wy,wz, scale, life, maxLife
  private colors: THREE.Color[] = [];
  private readonly STRIDE = 15;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(cap: number) {
    this.cap = cap;
    this.data = new Float32Array(cap * this.STRIDE);
    // Faceted jagged concrete/metal rubble shard (never a smooth bright white cube!)
    const geo = new THREE.IcosahedronGeometry(0.62, 0);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const k = 0.72 + (((i * 73) % 19) / 19) * 0.56;
      pos.setXYZ(i, pos.getX(i) * k * 1.18, pos.getY(i) * k * 0.65, pos.getZ(i) * k);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.14, flatShading: true, envMapIntensity: 0.42 });
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    for (let i = 0; i < cap; i++) {
      this.colors.push(new THREE.Color());
      this.mesh.setColorAt(i, this.colors[i]);
    }
  }

  clear() {
    this.count = 0;
    this.mesh.count = 0;
  }

  emit(x: number, h: number, y: number, vx: number, vh: number, vy: number, color: THREE.Color, scale: number, life: number) {
    let i = this.count;
    if (i >= this.cap) i = Math.floor(Math.random() * this.cap);
    else this.count++;
    const d = this.data;
    const o = i * this.STRIDE;
    d[o] = x;
    d[o + 1] = h;
    d[o + 2] = y;
    d[o + 3] = vx;
    d[o + 4] = vh;
    d[o + 5] = vy;
    d[o + 6] = Math.random() * 6;
    d[o + 7] = Math.random() * 6;
    d[o + 8] = Math.random() * 6;
    d[o + 9] = (Math.random() - 0.5) * 14;
    d[o + 10] = (Math.random() - 0.5) * 14;
    d[o + 11] = (Math.random() - 0.5) * 14;
    d[o + 12] = scale;
    d[o + 13] = life;
    d[o + 14] = life;
    // Clamp bright/white debris tones into gritty weathered concrete/charred metal so no white cube ever appears
    this.colors[i].copy(color);
    const lum = this.colors[i].r * 0.299 + this.colors[i].g * 0.587 + this.colors[i].b * 0.114;
    if (lum > 0.42) this.colors[i].multiplyScalar(0.42 / lum);
    this.mesh.setColorAt(i, this.colors[i]);
  }

  update(dt: number) {
    const d = this.data;
    let i = 0;
    while (i < this.count) {
      const o = i * this.STRIDE;
      d[o + 13] -= dt;
      if (d[o + 13] <= 0) {
        const last = (this.count - 1) * this.STRIDE;
        if (o !== last) {
          for (let k = 0; k < this.STRIDE; k++) d[o + k] = d[last + k];
          this.colors[i].copy(this.colors[this.count - 1]);
          this.mesh.setColorAt(i, this.colors[i]);
        }
        this.count--;
        continue;
      }
      d[o + 4] -= 330 * dt;
      d[o] += d[o + 3] * dt;
      d[o + 1] += d[o + 4] * dt;
      d[o + 2] += d[o + 5] * dt;
      const half = d[o + 12] * 0.5;
      const floorY = groundHeightAt(d[o], d[o + 2]) + half;
      if (d[o + 1] < floorY) {
        d[o + 1] = floorY;
        d[o + 4] *= -0.32;
        d[o + 3] *= 0.7;
        d[o + 5] *= 0.7;
        d[o + 9] *= 0.6;
        d[o + 10] *= 0.6;
        d[o + 11] *= 0.6;
      }
      d[o + 6] += d[o + 9] * dt;
      d[o + 7] += d[o + 10] * dt;
      d[o + 8] += d[o + 11] * dt;
      const t = d[o + 13] / d[o + 14];
      const sc = d[o + 12] * Math.min(1, t * 4);
      this.p.set(d[o], d[o + 1], d[o + 2]);
      this.e.set(d[o + 6], d[o + 7], d[o + 8]);
      this.q.setFromEuler(this.e);
      this.s.set(sc, sc * 0.6, sc * 0.9);
      this.m4.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m4);
      i++;
    }
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export type DecalKind = 'skid' | 'splat' | 'scorch';

class DecalLayer {
  readonly mesh: THREE.InstancedMesh;
  private cursor = 0;
  private used = 0;
  private readonly cap: number;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();
  private readonly lift: number;

  constructor(cap: number, map: THREE.Texture, opacity: number, lift: number) {
    this.cap = cap;
    this.lift = lift;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    for (let i = 0; i < cap; i++) this.mesh.setColorAt(i, this.c.set(0x000000));
  }

  clear() {
    this.cursor = 0;
    this.used = 0;
    this.mesh.count = 0;
  }

  private readonly qSlope = new THREE.Quaternion();
  private readonly qYaw = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly nrm = new THREE.Vector3();

  place(x: number, y: number, w: number, l: number, angle: number, color: number) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.cap;
    this.used = Math.min(this.cap, this.used + 1);
    const gy = groundHeightAt(x, y);
    const { dhdx, dhdy } = getTerrainSlope(x, y);
    this.p.set(x, gy + this.lift + (i % 7) * 0.008, y);
    this.nrm.set(-dhdx, 1, -dhdy).normalize();
    this.qSlope.setFromUnitVectors(this.up, this.nrm);
    this.qYaw.setFromAxisAngle(this.up, -angle);
    this.q.multiplyQuaternions(this.qSlope, this.qYaw);
    this.s.set(l, 1, w);
    this.m4.compose(this.p, this.q, this.s);
    this.mesh.setMatrixAt(i, this.m4);
    this.mesh.setColorAt(i, this.c.set(color));
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class FxSystem {
  readonly group = new THREE.Group();
  private add: SpriteLayer;
  private soft: SpriteLayer;
  private smoke: SpriteLayer;
  /** Tyre smoke: always right in front of the chase camera, so it may come closer to the lens than a burning wreck. */
  private tyre: SpriteLayer;
  private debris: DebrisLayer;
  private decals: Record<DecalKind, DecalLayer>;
  /** 1.0 = baseline (preset "high"). Scales spawn counts. */
  budget = 1;
  private tmpColor = new THREE.Color();

  constructor() {
    const softTex = getSoftParticleTexture();
    this.add = new SpriteLayer(1600, true, softTex, ['fire', 'spark', 'nitro', 'glow', 'star'], [10, 52]);
    this.soft = new SpriteLayer(2400, false, softTex, ['water', 'blood', 'leaf', 'feather'], [3, 16]);
    this.smoke = new SpriteLayer(900, false, getSmokeTexture(), ['smoke', 'dust'], [26, 96], 0.42);
    this.tyre = new SpriteLayer(420, false, getSmokeTexture(), ['tyre'], [9, 34], 0.42);
    this.debris = new DebrisLayer(560);
    this.decals = {
      skid: new DecalLayer(1100, getSkidTexture(), 0.72, 0.28),
      splat: new DecalLayer(950, getSplatTexture(), 0.94, 0.31),
      scorch: new DecalLayer(100, getScorchTexture(), 0.84, 0.3),
    };
    this.group.add(this.smoke.points, this.tyre.points, this.soft.points, this.add.points, this.debris.mesh);
    this.group.add(this.decals.skid.mesh, this.decals.splat.mesh, this.decals.scorch.mesh);
  }

  setParticleLimit(limit: number) {
    this.budget = Math.max(0.35, limit / 240);
  }

  /** Projection scale for point sizes: renderHeight / (2·tan(fov/2)). */
  setViewScale(renderHeight: number, fovDeg: number) {
    const s = renderHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
    this.add.setScale(s);
    this.soft.setScale(s);
    this.smoke.setScale(s);
    this.tyre.setScale(s);
  }

  clear() {
    this.add.clear();
    this.soft.clear();
    this.smoke.clear();
    this.tyre.clear();
    this.debris.clear();
    for (const d of Object.values(this.decals)) d.clear();
  }

  /** How many to spawn for a desired baseline count, honoring the quality budget. */
  n(base: number): number {
    const v = base * this.budget;
    return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0);
  }

  sprite(kind: SpriteKind, x: number, y: number, h: number, vx: number, vy: number, vh: number, size: number, life: number, color: number | THREE.Color, gravity = 0) {
    const col = typeof color === 'number' ? this.tmpColor.set(color) : color;
    const k = KINDS[kind];
    const layer = kind === 'tyre' ? this.tyre : k.smoke ? this.smoke : k.additive ? this.add : this.soft;
    layer.emit(kind, x, h, y, vx, vh, vy, size, life, col, gravity);
  }

  chunk(x: number, y: number, h: number, vx: number, vy: number, vh: number, color: number, scale: number, life = 2.4) {
    this.debris.emit(x, h, y, vx, vh, vy, this.tmpColor.set(color), scale, life);
  }

  decal(kind: DecalKind, x: number, y: number, w: number, l: number, angle: number, color: number) {
    this.decals[kind].place(x, y, w, l, angle, color);
  }

  update(dt: number) {
    this.add.update(dt);
    this.soft.update(dt);
    this.smoke.update(dt);
    this.tyre.update(dt);
    this.debris.update(dt);
  }

  // ── Composite effects ──
  explosion(x: number, y: number, h: number, big: boolean) {
    const r = big ? 1 : 0.6;
    for (let i = 0; i < this.n(big ? 26 : 14); i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (30 + Math.random() * 110) * r;
      this.sprite('fire', x, y, h + Math.random() * 8, Math.cos(a) * s, Math.sin(a) * s, 40 + Math.random() * 120 * r, (12 + Math.random() * 15) * r, 0.5 + Math.random() * 0.6, Math.random() < 0.4 ? 0x8a4a1e : 0x7a2a0a, -30);
    }
    for (let i = 0; i < this.n(big ? 24 : 10); i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (20 + Math.random() * 70) * r;
      this.sprite('smoke', x, y, h + 6 + Math.random() * 10, Math.cos(a) * s, Math.sin(a) * s, 30 + Math.random() * 50, (18 + Math.random() * 14) * r, 1.6 + Math.random() * 1.6, 0x2b2b2e, -6);
    }
    for (let i = 0; i < this.n(big ? 30 : 14); i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 80 + Math.random() * 220 * r;
      this.sprite('spark', x, y, h + 4, Math.cos(a) * s, Math.sin(a) * s, 60 + Math.random() * 160, 2.2 + Math.random() * 1.8, 0.5 + Math.random() * 0.7, 0xffe0a0, 260);
    }
    for (let i = 0; i < this.n(big ? 14 : 6); i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * 160 * r;
      this.chunk(x, y, h + 6, Math.cos(a) * s, Math.sin(a) * s, 80 + Math.random() * 160, Math.random() < 0.5 ? 0x26272b : 0x52463c, 1.6 + Math.random() * 2.8);
    }
    this.sprite('glow', x, y, h + 8, 0, 0, 0, big ? 40 : 26, 0.22, 0x5c2e10);
    this.decal('scorch', x, y, big ? 46 : 26, big ? 46 : 26, Math.random() * Math.PI, 0x0a0a0a);
  }

  dustBurst(x: number, y: number, h: number, count: number, spread: number, color = 0x8a8072) {
    for (let i = 0; i < this.n(count); i++) {
      const a = Math.random() * Math.PI * 2;
      const s = spread * (0.3 + Math.random());
      this.sprite('dust', x + (Math.random() - 0.5) * spread * 0.4, y + (Math.random() - 0.5) * spread * 0.4, h + Math.random() * 10, Math.cos(a) * s, Math.sin(a) * s, 10 + Math.random() * 40, 16 + Math.random() * 18, 1.8 + Math.random() * 1.6, color, -4);
    }
  }

  sparks(x: number, y: number, h: number, count: number, color = 0xffd08a) {
    for (let i = 0; i < this.n(count); i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 160;
      this.sprite('spark', x, y, h, Math.cos(a) * s, Math.sin(a) * s, 40 + Math.random() * 120, 1.8 + Math.random() * 1.4, 0.35 + Math.random() * 0.4, color, 300);
    }
  }

  waterJet(x: number, y: number, h: number, strength: number) {
    for (let i = 0; i < this.n(3); i++) {
      this.sprite('water', x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.5) * 3, h, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, strength * (0.85 + Math.random() * 0.3), 5 + Math.random() * 4, 0.9 + Math.random() * 0.4, Math.random() < 0.6 ? 0x9fd6ff : 0xe8f6ff, 320);
    }
  }
}
