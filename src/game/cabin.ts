// The inside of the car (tools/build_cabin.py): instruments that work, a mirror that shows what is behind, wipers, a
// windscreen that cracks with the damage and a small skull that swings with every bend. Only the cockpit camera sees it.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mulberry32 } from './textures';

const UNITS = 5.9; // game units per metre
const DIAL_W = 704;
const DIAL_H = 208;
let model: THREE.Group | null = null;

export function setCabin(gltf: GLTF | null) {
  model = gltf?.scene ?? null;
}

export interface CabinState {
  /** road wheels, -1..1 */
  steer: number;
  kmh: number;
  rpm: number;
  redline: number;
  gear: number;
  hp: number;
  nitro: number;
  nitroOn: boolean;
  /** g forces of the car */
  gLong: number;
  gLat: number;
  bump: number;
  rain: boolean;
  night: number;
}

const paper = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};
const picture = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // glTF counts from the top
  t.anisotropy = 8;
  return t;
};
const FROM = Math.PI * 0.75;
const SWEEP = Math.PI * 1.5;

/** Everything on the dials that never moves. */
function dialFace(topSpeed: number, redline: number): HTMLCanvasElement {
  const [cv, c] = paper(DIAL_W, DIAL_H);
  c.fillStyle = '#050505';
  c.fillRect(0, 0, DIAL_W, DIAL_H);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const dial = (x: number, steps: number, red: number, label: (k: number) => string, name: string) => {
    const y = 108;
    const g = c.createRadialGradient(x, y, 10, x, y, 98);
    g.addColorStop(0, '#1a120a');
    g.addColorStop(1, '#0a0705');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, 98, 0, 7);
    c.fill();
    c.strokeStyle = '#4c4236';
    c.lineWidth = 3;
    c.stroke();
    for (let k = 0; k <= steps * 5; k++) {
      const t = k / (steps * 5);
      const a = FROM + SWEEP * t;
      const big = k % 5 === 0;
      c.strokeStyle = t >= red ? '#ff3a1e' : big ? '#ffcf94' : '#8d6a42';
      c.lineWidth = big ? 4 : 2;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * 91, y + Math.sin(a) * 91);
      c.lineTo(x + Math.cos(a) * (big ? 76 : 83), y + Math.sin(a) * (big ? 76 : 83));
      c.stroke();
      if (big) {
        c.fillStyle = t >= red ? '#ff5a3a' : '#ffd9a8';
        c.font = '700 19px "Plus Jakarta Sans", Arial, sans-serif';
        c.fillText(label(k / 5), x + Math.cos(a) * 60, y + Math.sin(a) * 60);
      }
    }
    c.fillStyle = '#a07a4e';
    c.font = '600 13px "Plus Jakarta Sans", Arial, sans-serif';
    c.fillText(name, x, y + 74);
  };
  const thousands = Math.ceil(redline / 1000) + 1;
  dial(148, thousands, redline / (thousands * 1000), (k) => String(k), 'x1000');
  const steps = Math.ceil(topSpeed / 40);
  dial(DIAL_W - 148, steps, 2, (k) => String(k * 40), 'km/h');
  // Dust under the glass
  const rnd = mulberry32(5);
  for (let i = 0; i < 240; i++) {
    c.fillStyle = `rgba(200,170,130,${rnd() * 0.1})`;
    c.fillRect(rnd() * DIAL_W, rnd() * DIAL_H, 1 + rnd() * 2, 1);
  }
  return cv;
}

/** Dirt the wipers never reach, and the cracks of three stages of damage. */
function screenPicture(stage: number): THREE.CanvasTexture {
  const [cv, c] = paper(1024, 512);
  const rnd = mulberry32(31);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 1024;
    const y = rnd() * 512;
    // Two arcs are wiped clean
    const wiped = Math.hypot(x - 260, (y - 560) * 1.15) < 440 || Math.hypot(x - 700, (y - 560) * 1.15) < 440;
    c.fillStyle = `rgba(150,140,120,${(wiped ? 0.05 : 0.16) * rnd()})`;
    c.beginPath();
    c.ellipse(x, y, 1 + rnd() * (wiped ? 3 : 16), 1 + rnd() * (wiped ? 3 : 9), rnd() * 3, 0, 7);
    c.fill();
  }
  c.strokeStyle = 'rgba(160,150,130,.10)';
  c.lineWidth = 7;
  for (const x of [260, 700]) {
    c.beginPath();
    c.ellipse(x, 560, 440, 382, 0, Math.PI * 1.12, Math.PI * 1.88);
    c.stroke();
  }
  const hits = [[808, 176, 130], [150, 330, 190], [560, 120, 260]].slice(0, stage);
  for (const [hx, hy, size] of hits) {
    const rays: number[] = [];
    for (let k = 0; k < 15; k++) rays.push((k / 15) * Math.PI * 2 + (rnd() - 0.5) * 0.35);
    const line = (w: number, a: number) => {
      c.lineWidth = w;
      c.strokeStyle = `rgba(226,236,240,${a})`;
      c.stroke();
    };
    for (const a of rays) {
      let x = hx;
      let y = hy;
      let d = a;
      const len = size * (0.5 + rnd() * 0.9);
      c.beginPath();
      c.moveTo(x, y);
      for (let q = 0; q < 9; q++) {
        d += (rnd() - 0.5) * 0.32;
        x += (Math.cos(d) * len) / 9;
        y += (Math.sin(d) * len) / 9;
        c.lineTo(x, y);
      }
      line(3.4, 0.14);
      line(1.2, 0.75);
    }
    for (const r of [0.12, 0.24, 0.42]) {
      c.beginPath();
      rays.forEach((a, k) => {
        const q = size * r * (0.8 + rnd() * 0.4);
        if (k === 0 || rnd() < 0.24) c.moveTo(hx + Math.cos(a) * q, hy + Math.sin(a) * q);
        else c.lineTo(hx + Math.cos(a) * q, hy + Math.sin(a) * q);
      });
      line(1.1, 0.6);
    }
    const g = c.createRadialGradient(hx, hy, 0, hx, hy, size * 0.16);
    g.addColorStop(0, 'rgba(240,246,248,.85)');
    g.addColorStop(1, 'rgba(240,246,248,0)');
    c.fillStyle = g;
    c.fillRect(hx - size, hy - size, size * 2, size * 2);
  }
  return picture(cv);
}

const axisX = new THREE.Vector3(1, 0, 0);
const from = new THREE.Vector3();
const to = new THREE.Vector3();

export class Cabin {
  public readonly root = new THREE.Group();
  private readonly wheel: THREE.Object3D;
  private readonly wheelBase: THREE.Quaternion;
  private readonly arms: { mesh: THREE.Object3D; wrist: THREE.Vector3; elbow: THREE.Vector3 }[] = [];
  private readonly charm: THREE.Object3D;
  private readonly wipers: THREE.Object3D[] = [];
  private readonly cowl: THREE.Mesh;
  private readonly glass: THREE.Mesh;
  private readonly frame: THREE.Object3D;
  private readonly mirror: THREE.Mesh;
  private readonly screens: (THREE.CanvasTexture | null)[] = [null, null, null, null];
  private readonly dial: CanvasRenderingContext2D;
  private readonly dialMap: THREE.CanvasTexture;
  private readonly glow = { uDash: { value: 1 } };
  private face: HTMLCanvasElement | null = null;
  private faceFor = '';
  private shown = '';
  private needles = [0, 0];
  private swing = { x: 0, z: 0, vx: 0, vz: 0 };
  private wipe = 0;
  private rear: THREE.WebGLRenderTarget | null = null;
  private readonly rearCam = new THREE.PerspectiveCamera(26, 3.7, 6, 900);
  private frameNo = 0;

  static create(): Cabin | null {
    return model ? new Cabin(model) : null;
  }

  private constructor(source: THREE.Group) {
    const parts = new Map<string, THREE.Mesh>();
    source.traverse((o) => (o as THREE.Mesh).isMesh && parts.set(o.name, o as THREE.Mesh));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 0.55 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.glow);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nvarying vec4 vCabin;\nvarying vec3 vGrain;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCabin = vec4(uv, uv1);\nvGrain = position;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          varying vec4 vCabin; varying vec3 vGrain; uniform float uDash;
          float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float grain(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(cHash(i), cHash(i + vec3(1,0,0)), f.x), mix(cHash(i + vec3(0,1,0)), cHash(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(cHash(i + vec3(0,0,1)), cHash(i + vec3(1,0,1)), f.x), mix(cHash(i + vec3(0,1,1)), cHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vCabin.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vCabin.y;')
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
          {
            // Leather grain: the height of a fine noise, turned into a slope on the screen
            float h = grain(vGrain * 620.0) * 0.00042 * ${UNITS.toFixed(1)} * smoothstep(0.35, 0.6, vCabin.x);
            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1);
            vec3 slope = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
            normal = normalize(abs(det) * normal - slope);
          }`
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (vCabin.z * 3.0 + vCabin.w * (1.0 - 0.86 * vCabin.y) * uDash * vec3(3.6, 1.75, 0.68));');
    };
    const take = (name: string, own: THREE.Material = mat) => {
      const m = parts.get(name)!.clone();
      m.material = own;
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = false;
      return m;
    };
    this.frame = new THREE.Group();
    this.frame.add(take('frame'));
    this.wheel = take('wheel');
    this.wheelBase = this.wheel.quaternion.clone();
    this.charm = take('charm');
    this.charm.rotation.order = 'ZXY';

    const [cv, dial] = paper(DIAL_W, DIAL_H);
    this.dial = dial;
    this.dialMap = picture(cv);
    const gauge = take('gauge', new THREE.MeshBasicMaterial({ map: this.dialMap, color: new THREE.Color(1.5, 1.5, 1.5) }));

    const film = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.4, metalness: 0, envMapIntensity: 0.5 });
    this.glass = take('glass', film);
    this.glass.renderOrder = 20;
    this.mirror = take('mirror', new THREE.MeshBasicMaterial({ color: 0x0a0d12 }));

    this.root.add(take('cabin'), this.frame, this.wheel, this.charm, gauge, this.glass, this.mirror);
    const w = (parts.get('arm')!.userData.wrist as number[] | undefined) ?? [-0.13, 0.246, -0.029];
    for (const side of [-1, 1]) {
      const arm = { mesh: take('arm'), wrist: new THREE.Vector3(w[0], w[2], side * w[1]), elbow: new THREE.Vector3(0.0, -0.52, side * 0.33) };
      this.arms.push(arm);
      this.root.add(arm.mesh);
    }
    this.cowl = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.4 }));
    this.cowl.frustumCulled = false;
    this.frame.add(this.cowl);
    for (const z of [-0.2, 0.55]) {
      const holder = new THREE.Group();
      holder.position.set(1.06, -0.3, z);
      holder.rotation.z = 0.72; // lies on the slope of the glass
      const blade = take('wiper');
      holder.add(blade);
      this.wipers.push(blade);
      this.frame.add(holder);
    }
  }

  /** Puts the cabin round the eye of this car. An open car keeps its own cage instead of a roof. */
  public fit(eye: THREE.Vector3, width: number, open: boolean, glass: THREE.Vector3[] = []) {
    const s = UNITS * THREE.MathUtils.clamp(width / (1.92 * UNITS), 0.96, 1.25);
    this.root.position.copy(eye);
    this.root.scale.setScalar(s);
    // The panel between the dashboard and the foot of the windscreen: without it the road shows through under the bonnet
    if (glass.length) {
      const pts: number[] = [];
      const idx: number[] = [];
      glass.forEach((g, i) => {
        const z = (g.z - eye.z) / s;
        const x = (g.x - eye.x) / s;
        const y = (g.y - eye.y) / s;
        pts.push(1.0, -0.33, z, Math.max(1.02, x + 0.02), y - 0.012, z, Math.max(1.02, x + 0.02), -1, z);
        if (i) {
          const k = i * 3;
          idx.push(k - 3, k, k - 2, k - 2, k, k + 1, k - 2, k + 1, k - 1, k - 1, k + 1, k + 2);
        }
      });
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      this.cowl.geometry.dispose();
      this.cowl.geometry = geo;
      for (const b of this.wipers) {
        const h = b.parent!.position;
        const g = glass.reduce((best, q) => (Math.abs((q.z - eye.z) / s - h.z) < Math.abs((best.z - eye.z) / s - h.z) ? q : best));
        h.x = Math.max(1.04, (g.x - eye.x) / s - 0.01);
        h.y = (g.y - eye.y) / s + 0.015;
      }
    }
    this.cowl.visible = glass.length > 0;
    this.frame.visible = this.charm.visible = this.glass.visible = this.mirror.visible = !open;
  }

  public update(dt: number, s: CabinState, topSpeed: number) {
    // One turn of the hands is enough for the eye; the arms follow them
    this.wheel.quaternion.copy(this.wheelBase).multiply(q1.setFromAxisAngle(axisX, s.steer * 0.8));
    this.wheel.updateMatrix();
    for (const a of this.arms) {
      from.copy(a.wrist).applyMatrix4(this.wheel.matrix);
      to.copy(a.elbow).sub(from).normalize();
      a.mesh.position.copy(from);
      a.mesh.quaternion.setFromUnitVectors(axisX, to);
    }
    // The skull is a pendulum: 0.1 m of chain, a little friction
    const w = this.swing;
    const step = Math.min(dt, 0.03);
    w.vx += (-w.x * 78 - w.vx * 1.1 + s.gLat * 30 + (Math.random() - 0.5) * s.bump * 60) * step;
    w.vz += (-w.z * 78 - w.vz * 1.1 - s.gLong * 30) * step;
    w.x = THREE.MathUtils.clamp(w.x + w.vx * step, -1.2, 1.2);
    w.z = THREE.MathUtils.clamp(w.z + w.vz * step, -1.2, 1.2);
    this.charm.rotation.set(-w.x, 0, w.z);

    // Wipers always finish their stroke
    if (s.rain || this.wipe > 0) {
      this.wipe += dt * 0.95;
      if (this.wipe >= 1) this.wipe = s.rain ? this.wipe % 1 : 0;
    }
    const a = (0.5 - 0.5 * Math.cos(this.wipe * Math.PI * 2)) * 1.55;
    for (const b of this.wipers) b.rotation.x = a;

    this.glow.uDash.value = 0.35 + s.night * 0.9;
    const stage = s.hp < 0.2 ? 3 : s.hp < 0.4 ? 2 : s.hp < 0.62 ? 1 : 0;
    const film = this.glass.material as THREE.MeshStandardMaterial;
    const map = (this.screens[stage] ??= screenPicture(stage));
    if (film.map !== map) {
      const first = !film.map;
      film.map = map;
      if (first) film.needsUpdate = true;
    }
    this.drawDials(dt, s, topSpeed);
  }

  private drawDials(dt: number, s: CabinState, topSpeed: number) {
    const max = Math.ceil(topSpeed / 40) * 40;
    const scale = (Math.ceil(s.redline / 1000) + 1) * 1000;
    const aim = [Math.min(1.02, s.rpm / scale), Math.min(1.02, s.kmh / max)];
    const k = 1 - Math.exp(-dt * 16);
    for (const i of [0, 1]) this.needles[i] += (aim[i] - this.needles[i]) * k;
    const key = `${(this.needles[0] * 300) | 0}|${(this.needles[1] * 300) | 0}|${s.gear}|${s.kmh | 0}|${(s.nitro / 4) | 0}|${s.nitroOn}|${s.hp < 0.35}`;
    if (key === this.shown) return;
    this.shown = key;
    const id = `${topSpeed}|${s.redline}`;
    if (this.faceFor !== id) {
      this.face = dialFace(max, s.redline);
      this.faceFor = id;
    }
    const c = this.dial;
    c.drawImage(this.face!, 0, 0);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const mid = DIAL_W / 2;
    c.fillStyle = s.rpm > s.redline * 0.94 ? '#ff4a2a' : '#ffe2b8';
    c.font = '800 64px "Plus Jakarta Sans", Arial, sans-serif';
    c.fillText(s.gear > 0 ? String(s.gear) : s.gear < 0 ? 'R' : 'N', mid, 66);
    c.font = '700 30px "Plus Jakarta Sans", Arial, sans-serif';
    c.fillStyle = '#ffcf94';
    c.fillText(String(Math.round(s.kmh)), mid, 118);
    // Nitro bottle: ten blocks
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i * 10 < s.nitro ? (s.nitroOn ? '#ff7a2a' : '#39c8ff') : '#14191c';
      c.fillRect(mid - 58 + i * 12, 146, 9, 13);
    }
    // Engine warning lamp
    c.fillStyle = s.hp < 0.35 ? '#ff2a14' : '#1d0c08';
    c.beginPath();
    c.moveTo(mid, 170);
    c.lineTo(mid + 16, 196);
    c.lineTo(mid - 16, 196);
    c.fill();
    c.fillStyle = '#050505';
    c.fillRect(mid - 1.5, 178, 3, 10);
    c.fillRect(mid - 1.5, 190, 3, 3);
    [148, DIAL_W - 148].forEach((x, i) => {
      const a = FROM + SWEEP * this.needles[i];
      c.strokeStyle = '#ff4a1e';
      c.lineCap = 'round';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(x - Math.cos(a) * 16, 108 - Math.sin(a) * 16);
      c.lineTo(x + Math.cos(a) * 80, 108 + Math.sin(a) * 80);
      c.stroke();
      c.fillStyle = '#17120e';
      c.beginPath();
      c.arc(x, 108, 13, 0, 7);
      c.fill();
    });
    this.dialMap.needsUpdate = true;
  }

  /** The street behind the car, drawn small and only every third frame. */
  public drawMirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene, own: THREE.Object3D, x: number, h: number, y: number, angle: number) {
    if (!this.mirror.visible || this.frameNo++ % 3) return;
    if (!this.rear) {
      this.rear = new THREE.WebGLRenderTarget(384, 104, { type: THREE.HalfFloatType });
      this.rear.texture.repeat.x = -1; // a mirror swaps the sides
      this.rear.texture.wrapS = THREE.RepeatWrapping;
      // Drawn by the game, so the picture stands the other way up than a file
      this.rear.texture.repeat.y = -1;
      this.rear.texture.wrapT = THREE.RepeatWrapping;
      this.mirror.material = new THREE.MeshBasicMaterial({ map: this.rear.texture, color: new THREE.Color(0.82, 0.86, 0.9) });
    }
    const c = this.rearCam;
    c.position.set(x - Math.cos(angle) * 12, h, y - Math.sin(angle) * 12);
    c.lookAt(x - Math.cos(angle) * 100, h - 7, y - Math.sin(angle) * 100);
    c.updateMatrixWorld();
    const shadows = renderer.shadowMap.autoUpdate;
    const target = renderer.getRenderTarget();
    renderer.shadowMap.autoUpdate = false;
    own.visible = false;
    renderer.setRenderTarget(this.rear);
    renderer.clear();
    renderer.render(scene, c);
    own.visible = true;
    renderer.setRenderTarget(target);
    renderer.shadowMap.autoUpdate = shadows;
  }

  public darkMirror() {
    if (this.rear) {
      this.rear.dispose();
      this.rear = null;
      (this.mirror.material as THREE.Material).dispose();
      this.mirror.material = new THREE.MeshBasicMaterial({ color: 0x0a0d12 });
    }
  }
}
const q1 = new THREE.Quaternion();
