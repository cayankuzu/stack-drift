// Light things thrown into the air: banknotes that flutter in the wake of the car, and crumbs of safety glass. One draw call,
// and none at all while the air is empty; the flight is worked out in the vertex shader.
import * as THREE from 'three';
import { groundHeightAt } from './worldGen';

const CAP = 220;
const NOTE_LIFE = 3.4;
const GLASS_LIFE = 1.3;

function noteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#b9b795';
  c.fillRect(0, 0, 128, 64);
  c.strokeStyle = '#5f6d52';
  c.lineWidth = 3;
  c.strokeRect(6, 6, 116, 52);
  c.lineWidth = 1;
  for (let i = 0; i < 9; i++) c.strokeRect(10 + i * 1.5, 10 + i, 108 - i * 3, 44 - i * 2);
  c.fillStyle = '#6d7a5e';
  c.beginPath();
  c.ellipse(64, 32, 15, 19, 0, 0, 7);
  c.fill();
  c.fillStyle = '#c9c7a6';
  c.beginPath();
  c.ellipse(64, 28, 6, 8, 0, 0, 7);
  c.fill();
  c.fillRect(54, 38, 20, 9);
  c.fillStyle = '#3f4a38';
  c.font = '700 15px Arial, sans-serif';
  c.fillText('100', 13, 27);
  c.fillText('100', 87, 52);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Flyers {
  readonly mesh: THREE.Mesh;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private readonly vel = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  /** Born at, seed, size (below zero: glass), ground. */
  private readonly info = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4).fill(-99), 4);
  private readonly air = { value: 0 };
  private next = 0;
  private until = 0;

  constructor() {
    const flat = new THREE.PlaneGeometry(1, 1, 4, 1).rotateX(-Math.PI / 2);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = flat.index;
    for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, flat.attributes[k]);
    geo.setAttribute('aFrom', this.from);
    geo.setAttribute('aVel', this.vel);
    geo.setAttribute('aInfo', this.info);
    geo.instanceCount = CAP;
    const m = new THREE.MeshStandardMaterial({ map: noteTexture(), roughness: 0.8, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.uniforms.uAir = this.air;
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          attribute vec3 aFrom;
          attribute vec3 aVel;
          attribute vec4 aInfo;
          uniform float uAir;
          varying float vGlass;
          varying float vGlint;
          vec3 turned(vec3 p, vec3 a, float t) {
            return mix(a * dot(a, p), p, cos(t)) + cross(a, p) * sin(t);
          }`
        )
        .replace(
          '#include <beginnormal_vertex>',
          /* glsl */ `
          float age = uAir - aInfo.x;
          float glass = step(aInfo.z, 0.0);
          float life = mix(${NOTE_LIFE.toFixed(1)}, ${GLASS_LIFE.toFixed(1)}, glass);
          float alive = step(0.0, age) * (1.0 - smoothstep(life - 0.3, life, age));
          float seed = aInfo.y;
          float drag = mix(2.3, 0.5, glass);
          vec3 at = aFrom + aVel * (1.0 - exp(-drag * age)) / drag;
          // Paper sinks, glass drops
          at.y -= mix(6.5 * age, 30.0 * age * age, glass);
          at.xz += (1.0 - glass) * min(age, 1.0) * 2.4 * vec2(sin(age * 3.1 + seed * 40.0), cos(age * 2.3 + seed * 20.0));
          float low = aInfo.w + 0.16 + seed * 0.1;
          float land = 1.0 - smoothstep(low, low + 2.5, at.y);
          at.y = max(at.y, low);
          vec3 axis = normalize(mix(vec3(sin(seed * 31.0), 0.3, cos(seed * 57.0)), vec3(0.0, 1.0, 0.0), land));
          float turn = seed * 6.28 + age * (1.0 - land) * mix(5.0 + seed * 6.0, 15.0, glass);
          vGlass = glass;
          vGlint = step(0.86, fract(sin(floor(age * 24.0) * 12.9 + seed * 78.2) * 437.5)) * (1.0 - land * 0.6);
          vec3 objectNormal = turned(vec3(0.0, 1.0, 0.0), axis, turn);`
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          vec3 leaf = position;
          leaf.y += (1.0 - glass) * (1.0 - land) * 0.16 * sin(position.x * 5.0 + age * 9.0 + seed * 9.0);
          leaf.z *= mix(1.0, 0.5 - position.x, glass);
          leaf *= vec3(mix(2.1, 1.0, glass), 1.0, 1.0) * abs(aInfo.z) * alive;
          vec3 transformed = turned(leaf, axis, turn) + at;`
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlass;\nvarying float vGlint;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nif (vGlass > 0.5) diffuseColor.rgb = vec3(0.16, 0.24, 0.25);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlass * (0.02 + 1.7 * vGlint) * vec3(0.8, 0.95, 1.0);');
    };
    m.customProgramCacheKey = () => 'flyers';
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  private throwOne(x: number, h: number, y: number, vx: number, vh: number, vy: number, size: number, floor: number) {
    const i = this.next;
    this.next = (i + 1) % CAP;
    this.from.setXYZ(i, x, h, y);
    this.vel.setXYZ(i, vx, vh, vy);
    this.info.setXYZW(i, this.air.value, Math.random(), size, floor);
  }

  private sent(life: number) {
    this.from.needsUpdate = this.vel.needsUpdate = this.info.needsUpdate = true;
    this.until = Math.max(this.until, this.air.value + life);
    this.mesh.visible = true;
  }

  /** A stack of money hit by a car that drives (vx, vy). */
  public notes(x: number, y: number, vx: number, vy: number, count: number) {
    const g = groundHeightAt(x, y);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = 12 + Math.random() * 46;
      const along = 0.5 + Math.random() * 0.75;
      this.throwOne(x + Math.cos(a) * 3, g + 4 + Math.random() * 6, y + Math.sin(a) * 3, vx * along + Math.cos(a) * s, 34 + Math.random() * 62, vy * along + Math.sin(a) * s, 1.15, g);
    }
    this.sent(NOTE_LIFE);
  }

  /** A car window that gives way. nx, ny: the way it is thrown. */
  public glass(x: number, y: number, nx: number, ny: number, vx: number, vy: number, count: number) {
    const g = groundHeightAt(x, y);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = 10 + Math.random() * 50;
      const out = 20 + Math.random() * 60;
      this.throwOne(x + Math.cos(a) * 2, g + 5 + Math.random() * 4, y + Math.sin(a) * 2, vx * 0.5 + nx * out + Math.cos(a) * s, 16 + Math.random() * 56, vy * 0.5 + ny * out + Math.sin(a) * s, -(0.2 + Math.random() * 0.42), g);
    }
    this.sent(GLASS_LIFE);
  }

  public update(dt: number) {
    if (!this.mesh.visible) return;
    this.air.value += dt;
    if (this.air.value > this.until) {
      // Nothing in the air: the clock can start again, which keeps the numbers small
      this.mesh.visible = false;
      this.air.value = 0;
      this.until = 0;
      for (let i = 0; i < CAP; i++) this.info.setX(i, -99);
    }
  }
}
