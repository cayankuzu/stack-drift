// Procedural 3D vehicles: side-profile shapes extruded with bevels → rounded realistic silhouettes,
// clearcoat paint, glass greenhouses, emissive light clusters and spinning/steering wheels.
// Local frame: +X forward, +Y up, +Z = right side.  (engine applies rotation.y = -heading)
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CarSpec } from './cars';
import { additive, cachedGeo, glass, glow, isPixel, nightGlow, paint, registerNightReactive, setShadows, shadowBlob, std } from './materials';
import { realisticAssets, type KenneyCar } from './realisticAssets';
import { getBeamTexture, getLightPoolTexture, getSplatTexture, toTexture } from './textures';

export type VehicleKind =
  | 'sedan'
  | 'hatch'
  | 'suv'
  | 'van'
  | 'bus'
  | 'police'
  | 'swat'
  | 'taxi'
  | 'pickup'
  | 'sport'
  | 'muscle'
  | 'monster'
  | 'ambulance'
  | 'rig'
  | 'buggy';

interface VehicleDef {
  L: number;
  W: number;
  wheelR: number;
  wheelW: number;
  wheelX: [number, number];
  sill: number;
  top: [number, number][]; // body outline from front-bottom over the top to rear-bottom
  cabin: [number, number][] | null; // greenhouse polygon
  cabinW: number; // fraction of W (≥1 → glass flush with body sides)
  roof: [number, number, number] | null; // [rearX, frontX, y]
  headY: number;
  tailY: number;
}

const DEFS: Record<
  'sedan' | 'hatch' | 'suv' | 'van' | 'bus' | 'swat' | 'pickup' | 'sport' | 'muscle' | 'monster' | 'ambulance' | 'rig' | 'buggy',
  VehicleDef
> = {
  sedan: {
    L: 26, W: 11.8, wheelR: 2.3, wheelW: 2.1, wheelX: [-8.0, 8.3], sill: 1.7,
    top: [[13, 1.7], [13.25, 3.4], [12.7, 4.6], [11.5, 5.2], [4.6, 5.9], [-7.4, 6.0], [-11.7, 5.8], [-12.9, 4.9], [-13.1, 3.2], [-13, 1.7]],
    cabin: [[4.8, 5.6], [0.8, 8.9], [-4.9, 9.0], [-8.3, 5.8]], cabinW: 0.84, roof: [-5.3, 1.1, 8.95], headY: 4.4, tailY: 4.9,
  },
  hatch: {
    L: 22.5, W: 11.2, wheelR: 2.2, wheelW: 2.0, wheelX: [-7.1, 7.2], sill: 1.7,
    top: [[11.25, 1.7], [11.45, 3.4], [10.8, 4.5], [9.7, 5.0], [3.7, 5.6], [-9.6, 5.9], [-11.0, 4.9], [-11.25, 1.7]],
    cabin: [[3.9, 5.4], [0.3, 8.6], [-8.3, 8.7], [-10.1, 5.8]], cabinW: 0.86, roof: [-8.6, 0.6, 8.65], headY: 4.2, tailY: 5.4,
  },
  suv: {
    L: 27.5, W: 12.6, wheelR: 2.85, wheelW: 2.4, wheelX: [-8.5, 8.7], sill: 2.3,
    top: [[13.75, 2.3], [13.95, 4.5], [13.4, 6.6], [12.0, 7.2], [5.6, 7.8], [-13.0, 7.9], [-13.75, 6.4], [-13.75, 2.3]],
    cabin: [[5.8, 7.5], [2.6, 11.3], [-12.2, 11.4], [-13.2, 7.7]], cabinW: 0.88, roof: [-12.6, 2.9, 11.35], headY: 6.0, tailY: 7.0,
  },
  van: {
    L: 30, W: 12.6, wheelR: 2.6, wheelW: 2.3, wheelX: [-9.8, 9.8], sill: 2.0,
    top: [[15, 2.0], [15.25, 4.4], [14.7, 6.8], [12.7, 7.6], [8.6, 13.6], [7.0, 14.1], [-14.6, 14.2], [-15.0, 13.0], [-15.0, 2.0]],
    cabin: [[12.6, 7.9], [8.9, 13.2], [5.6, 13.3], [5.6, 8.0]], cabinW: 1.01, roof: null, headY: 5.4, tailY: 6.5,
  },
  bus: {
    L: 56, W: 14.2, wheelR: 3.0, wheelW: 2.6, wheelX: [-17, 18.5], sill: 2.4,
    top: [[28, 2.4], [28.3, 5.0], [28.0, 15.0], [27.0, 16.2], [-27.4, 16.2], [-28.0, 15.0], [-28.0, 2.4]],
    cabin: [[27.6, 7.6], [27.3, 14.6], [-27.3, 14.6], [-27.6, 8.4]], cabinW: 1.01, roof: null, headY: 5.0, tailY: 6.0,
  },
  swat: {
    L: 32, W: 14.2, wheelR: 3.25, wheelW: 2.8, wheelX: [-10.2, 10.0], sill: 2.8,
    top: [[16, 2.8], [16.3, 6.0], [15.6, 8.4], [12.6, 9.0], [10.6, 14.4], [-15.6, 15.0], [-16.2, 13.6], [-16.2, 2.8]],
    cabin: [[12.3, 9.3], [10.8, 13.4], [8.8, 13.5], [8.8, 9.4]], cabinW: 1.01, roof: null, headY: 6.6, tailY: 8.0,
  },
  pickup: {
    L: 31, W: 14.2, wheelR: 3.7, wheelW: 3.2, wheelX: [-9.8, 9.6], sill: 3.6,
    top: [[15.5, 3.6], [15.85, 6.2], [15.0, 8.6], [13.4, 9.2], [6.2, 9.8], [-2.6, 9.8], [-15.2, 9.8], [-15.6, 8.0], [-15.6, 3.6]],
    cabin: [[6.4, 9.6], [3.4, 13.8], [-1.9, 14.0], [-2.6, 9.6]], cabinW: 0.9, roof: [-2.2, 3.6, 13.95], headY: 7.6, tailY: 8.4,
  },
  sport: {
    L: 26, W: 12.4, wheelR: 2.35, wheelW: 2.5, wheelX: [-8.2, 8.4], sill: 1.5,
    top: [[13, 1.5], [13.35, 2.9], [12.4, 3.9], [10.8, 4.4], [3.6, 5.0], [-8.0, 5.4], [-12.6, 5.3], [-13.2, 3.8], [-13, 1.5]],
    cabin: [[3.9, 4.8], [-0.5, 7.5], [-5.0, 7.6], [-9.1, 5.2]], cabinW: 0.8, roof: [-5.2, -0.2, 7.55], headY: 3.6, tailY: 4.4,
  },
  muscle: {
    L: 28, W: 13.0, wheelR: 2.55, wheelW: 2.6, wheelX: [-8.6, 9.0], sill: 1.7,
    top: [[14, 1.7], [14.3, 3.5], [13.8, 4.9], [12.2, 5.5], [3.4, 5.9], [-9.4, 6.2], [-13.4, 6.0], [-14.2, 4.5], [-14, 1.7]],
    cabin: [[3.7, 5.7], [-0.2, 8.7], [-6.8, 8.8], [-10.4, 6.0]], cabinW: 0.84, roof: [-7.0, 0.0, 8.75], headY: 4.4, tailY: 5.0,
  },
  monster: {
    L: 32, W: 15.6, wheelR: 4.55, wheelW: 3.9, wheelX: [-10.0, 10.2], sill: 5.2,
    top: [[16, 5.2], [16.3, 7.8], [15.4, 10.2], [13.8, 10.8], [6.4, 11.4], [-3.2, 11.4], [-15.6, 11.4], [-16.0, 9.4], [-16.0, 5.2]],
    cabin: [[6.6, 11.2], [3.4, 15.6], [-2.4, 15.8], [-3.2, 11.2]], cabinW: 0.88, roof: [-2.6, 3.6, 15.75], headY: 9.2, tailY: 10.0,
  },
  ambulance: {
    L: 32, W: 13.4, wheelR: 2.75, wheelW: 2.4, wheelX: [-10.2, 10.2], sill: 2.2,
    top: [[16, 2.2], [16.2, 4.8], [15.6, 7.4], [12.8, 8.2], [10.4, 13.8], [6.2, 14.0], [6.0, 15.6], [-15.8, 15.6], [-16.0, 14.2], [-16.0, 2.2]],
    cabin: [[12.7, 8.4], [10.5, 13.2], [6.6, 13.3], [6.6, 8.5]], cabinW: 1.01, roof: null, headY: 5.8, tailY: 7.4,
  },
  rig: {
    L: 38, W: 15.2, wheelR: 3.85, wheelW: 3.3, wheelX: [-12.5, 12.2], sill: 3.4,
    top: [[19, 3.4], [19.2, 7.6], [18.4, 10.6], [8.0, 11.0], [7.2, 17.6], [-5.2, 17.6], [-6.0, 10.2], [-18.6, 10.2], [-19.0, 7.4], [-19.0, 3.4]],
    cabin: [[7.8, 11.3], [7.2, 16.6], [-4.4, 16.6], [-4.8, 11.3]], cabinW: 0.96, roof: [-4.6, 7.4, 17.65], headY: 6.4, tailY: 7.4,
  },
  buggy: {
    L: 24, W: 12.8, wheelR: 2.95, wheelW: 2.7, wheelX: [-8.2, 8.4], sill: 2.2,
    top: [[12, 2.2], [12.2, 3.6], [10.2, 4.4], [4.2, 5.2], [-5.6, 5.8], [-11.8, 6.2], [-12.2, 4.4], [-12, 2.2]],
    cabin: null, cabinW: 0.78, roof: null, headY: 3.8, tailY: 5.2,
  },
};

function defFor(kind: VehicleKind): VehicleDef {
  if (kind === 'police' || kind === 'taxi') return DEFS.sedan;
  return DEFS[kind as keyof typeof DEFS];
}

function bodyShape(d: VehicleDef): THREE.Shape {
  const s = new THREE.Shape();
  const half = d.L / 2;
  const archR = d.wheelR + 0.75;
  const cy = d.wheelR;
  s.moveTo(-half, d.sill);
  for (const wx of d.wheelX) {
    s.lineTo(wx - archR, d.sill);
    s.lineTo(wx - archR, cy);
    s.absarc(wx, cy, archR, Math.PI, 0, true);
    s.lineTo(wx + archR, d.sill);
  }
  for (const [x, y] of d.top) s.lineTo(x, y);
  s.closePath();
  return s;
}

function polyShape(pts: [number, number][]): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

function extrude(shape: THREE.Shape, width: number, bevel: number, seg = 3): THREE.BufferGeometry {
  const depth = Math.max(0.2, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: isPixel() ? 1 : seg,
    curveSegments: isPixel() ? 5 : 14,
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

function colorize(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function nonIndexed(g: THREE.BufferGeometry) {
  return g.index ? g.toNonIndexed() : g;
}

function mergeColored(parts: { g: THREE.BufferGeometry; c: number }[]): THREE.BufferGeometry {
  const list = parts.map((p) => {
    const g = nonIndexed(p.g);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return colorize(g, p.c);
  });
  return mergeGeometries(list, false)!;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

// ── Wheels: tire + 5-spoke alloy merged into one vertex-coloured geometry ──
function wheelGeo(r: number, w: number, offroad: boolean): THREE.BufferGeometry {
  return cachedGeo(`wheel_${r}_${w}_${offroad}_${isPixel()}`, () => {
    const seg = isPixel() ? 10 : 24;
    const tire = new THREE.CylinderGeometry(r, r, w, seg, 1);
    tire.rotateX(Math.PI / 2);
    const sidewall = new THREE.TorusGeometry(r * 0.86, r * 0.16, 6, seg);
    const sw1 = sidewall.clone().translate(0, 0, w / 2 - 0.05);
    const sw2 = sidewall.clone().translate(0, 0, -w / 2 + 0.05);
    const rimR = r * (offroad ? 0.58 : 0.66);
    const rim = new THREE.CylinderGeometry(rimR, rimR, w * 0.6, seg, 1);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, 0, w * 0.22);
    const parts: { g: THREE.BufferGeometry; c: number }[] = [
      { g: tire, c: 0x141416 },
      { g: sw1, c: 0x1c1c1f },
      { g: sw2, c: 0x1c1c1f },
      { g: rim, c: offroad ? 0x2d3036 : 0x9aa1a8 },
    ];
    const spokes = offroad ? 6 : 5;
    for (let i = 0; i < spokes; i++) {
      const sp = new THREE.BoxGeometry(rimR * 1.9, r * 0.16, 0.3);
      sp.rotateZ((i / spokes) * Math.PI);
      sp.translate(0, 0, w * 0.53);
      parts.push({ g: sp, c: offroad ? 0x3b3f46 : 0xd4d9de });
    }
    const hub = new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.5, 10);
    hub.rotateX(Math.PI / 2);
    hub.translate(0, 0, w * 0.56);
    parts.push({ g: hub, c: 0x30343a });
    // Brake disc visible behind spokes
    const disc = new THREE.CylinderGeometry(rimR * 0.82, rimR * 0.82, 0.25, seg);
    disc.rotateX(Math.PI / 2);
    disc.translate(0, 0, w * 0.12);
    parts.push({ g: disc, c: 0x6b6e73 });
    return mergeColored(parts);
  });
}

function wheelMat() {
  return std(0xffffff, 0.55, 0.45, { vertexColors: true }, 'wheel');
}

function trimMat() {
  return std(0xffffff, 0.6, 0.2, { vertexColors: true }, 'trim');
}

// ── Liveries (police / taxi) painted on canvases ──
let policeLivery: THREE.Texture | null = null;
let taxiLivery: THREE.Texture | null = null;
let liveryStyle = '';
function liveryTex(kind: 'police' | 'taxi'): THREE.Texture {
  const st = isPixel() ? 'pixel' : 'realistic';
  if (liveryStyle !== st) {
    policeLivery = null;
    taxiLivery = null;
    liveryStyle = st;
  }
  const cached = kind === 'police' ? policeLivery : taxiLivery;
  if (cached) return cached;
  const pixel = isPixel();
  const c = document.createElement('canvas');
  c.width = pixel ? 128 : 512;
  c.height = pixel ? 32 : 128;
  const ctx = c.getContext('2d')!;
  const W = c.width;
  const H = c.height;
  if (kind === 'police') {
    ctx.fillStyle = '#f5f7fa';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, H * 0.72, W, H * 0.14);
    ctx.fillStyle = '#0b1f5c';
    ctx.font = `900 ${pixel ? 16 : 64}px "Plus Jakarta Sans", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLİS', W / 2, H * 0.38);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.clearRect(0, 0, W, H);
    const sq = H / 4;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < W / sq; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#111' : '#fafafa';
        ctx.fillRect(x * sq, H * 0.35 + y * sq, sq, sq);
      }
    }
  }
  const t = toTexture(c, pixel ? 'pixel' : 'realistic', true, false);
  if (kind === 'police') policeLivery = t;
  else taxiLivery = t;
  return t;
}

// Shared flashing light-bar materials toggled by the engine every frame
export const sirenMats = {
  red: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff1a1a).multiplyScalar(4) }),
  blue: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1a4dff).multiplyScalar(4) }),
  redOff: new THREE.Color(0x330404),
  blueOff: new THREE.Color(0x040a33),
  redOn: new THREE.Color(0xff1a1a).multiplyScalar(5),
  blueOn: new THREE.Color(0x2a5cff).multiplyScalar(5),
};

export interface WheelRig {
  pivot: THREE.Object3D; // steering yaw
  spin: THREE.Object3D; // rolling
  front: boolean;
  radius: number;
  axis: 'x' | 'z';
  dir: number;
}

export interface CarRig {
  root: THREE.Group;
  body: THREE.Group; // roll/pitch target
  bodyBaseY?: number;
  cabinGroup: THREE.Group;
  wheels: WheelRig[];
  steeringWheel?: THREE.Object3D;
  brakeMat?: THREE.MeshBasicMaterial;
  hideInCockpit: THREE.Object3D[];
  showInCockpit: THREE.Object3D[];
  /** True when the model has a real modelled interior  — the cockpit overlay then hides its fake frame. */
  realInterior: boolean;
  eye: THREE.Vector3;
  lookHeight: number;
  length: number;
  width: number;
  headlights: THREE.Object3D;
  underglow?: THREE.Mesh;
  /** Dynamic hood/bumper blood stain overlay mesh whose opacity rises with pedestrian kills. */
  hoodBlood?: THREE.Mesh;
}

function addLights(root: THREE.Group, d: VehicleDef, brakeMat?: THREE.MeshBasicMaterial) {
  const hw = d.W * 0.32;
  const head = mergeColored([
    { g: box(0.9, 1.1, 2.8, d.L / 2 - 0.15, d.headY, -hw), c: 0xffffff },
    { g: box(0.9, 1.1, 2.8, d.L / 2 - 0.15, d.headY, hw), c: 0xffffff },
    { g: box(0.6, 0.35, 2.4, d.L / 2 - 0.05, d.headY - 1.0, -hw), c: 0xffa53a },
    { g: box(0.6, 0.35, 2.4, d.L / 2 - 0.05, d.headY - 1.0, hw), c: 0xffa53a },
  ]);
  const hm = cachedHeadMat();
  root.add(new THREE.Mesh(head, hm));
  const tail = mergeColored([
    { g: box(0.7, 1.0, 3.0, -d.L / 2 + 0.1, d.tailY, -d.W * 0.34), c: 0xff2020 },
    { g: box(0.7, 1.0, 3.0, -d.L / 2 + 0.1, d.tailY, d.W * 0.34), c: 0xff2020 },
  ]);
  root.add(new THREE.Mesh(tail, brakeMat ?? cachedTailMat()));
}

function cachedHeadMat(): THREE.MeshBasicMaterial {
  const m = glow(0xffffff, 1, 'headlight-base');
  if (!m.vertexColors) {
    m.vertexColors = true;
    registerNightReactive(m, 'colorScale', 1.3, 3.2);
  }
  return m;
}
function cachedTailMat(): THREE.MeshBasicMaterial {
  const m = glow(0xffffff, 1, 'taillight-base');
  if (!m.vertexColors) {
    m.vertexColors = true;
    registerNightReactive(m, 'colorScale', 0.9, 2.2);
  }
  return m;
}

/** Builds a procedural vehicle body. */
export function buildVehicle(kind: VehicleKind, color: number, opts: { player?: boolean } = {}): CarRig {
  const d = defFor(kind);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const cabinGroup = new THREE.Group();

  // Contact shadow blob (grounds the car even when real shadows are off)
  const blob = new THREE.Mesh(cachedGeo('blob_plane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), shadowBlob(0.55));
  blob.scale.set(d.L * 1.15, 1, d.W * 1.35);
  blob.position.y = 0.12;
  blob.renderOrder = 1;
  root.add(blob);

  const bodyColor = kind === 'police' ? 0x0d1117 : kind === 'taxi' ? 0xf7c600 : kind === 'swat' ? 0x1e2530 : color;
  const bodyGeo = cachedGeo(`vbody_${kind}_${isPixel()}`, () => {
    const parts = [extrude(bodyShape(d), d.W, 0.6)];
    if (d.roof) {
      const [rx0, rx1, ry] = d.roof;
      const roofShape = polyShape([
        [rx1 + 0.2, ry - 0.7],
        [rx1 - 0.3, ry + 0.25],
        [rx0 + 0.3, ry + 0.25],
        [rx0 - 0.2, ry - 0.7],
      ]);
      parts.push(extrude(roofShape, d.W * d.cabinW + 0.3, 0.35));
    }
    // Side mirrors
    if (d.cabin) {
      const mx = d.cabin[0][0] - 1.2;
      const my = d.cabin[0][1] + 0.9;
      parts.push(box(1.6, 1.0, 1.4, mx, my, d.W / 2 + 0.5), box(1.6, 1.0, 1.4, mx, my, -d.W / 2 - 0.5));
    }
    return mergeGeometries(parts.map((g) => { const n = nonIndexed(g); for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k); return n; }), false)!;
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, paint(bodyColor, opts.player ? 'player' : ''));
  body.add(bodyMesh);

  // Trim: bumpers, grille, skirts, B-pillars
  const trimGeo = cachedGeo(`vtrim_${kind}_${isPixel()}`, () => {
    const parts: { g: THREE.BufferGeometry; c: number }[] = [
      { g: box(1.4, 1.7, d.W * 0.98, d.L / 2 - 0.2, d.sill + 0.7, 0), c: 0x1a1c20 },
      { g: box(1.4, 1.7, d.W * 0.98, -d.L / 2 + 0.2, d.sill + 0.7, 0), c: 0x1a1c20 },
      { g: box(0.6, 1.3, d.W * 0.44, d.L / 2 + 0.05, d.headY - 0.2, 0), c: 0x0b0c0e },
      { g: box(d.L * 0.5, 0.7, d.W + 0.25, 0, d.sill + 0.2, 0), c: 0x16181b },
      { g: box(0.25, 1.1, 3.6, -d.L / 2 - 0.05, d.tailY - 1.6, 0), c: 0xf2f2f2 },
    ];
    if (d.cabin && d.roof) {
      const midX = (d.roof[0] + d.roof[1]) / 2;
      parts.push({ g: box(0.9, d.roof[2] - d.cabin[0][1], d.W * d.cabinW + 0.15, midX, (d.roof[2] + d.cabin[0][1]) / 2, 0), c: 0x0d0e10 });
    }
    if (kind === 'swat' || kind === 'pickup' || kind === 'monster' || kind === 'ambulance' || kind === 'van' || kind === 'rig' || kind === 'buggy' || kind === 'muscle') {
      // Heavy steel push / bull bar
      parts.push({ g: box(1.3, 4.2, d.W * 0.84, d.L / 2 + 1.0, d.sill + 2.4, 0), c: 0x16181d });
      parts.push({ g: box(1.1, 0.9, d.W * 0.92, d.L / 2 + 1.0, d.sill + 4.6, 0), c: 0x16181d });
    }
    if (kind === 'monster' || kind === 'van' || kind === 'swat' || kind === 'rig' || kind === 'buggy' || kind === 'muscle') {
      // Carmageddon spiked front ram teeth!
      const spikeCount = kind === 'rig' || kind === 'monster' ? 6 : 5;
      for (let si = 0; si < spikeCount; si++) {
        const sz = ((si / (spikeCount - 1)) - 0.5) * d.W * 0.78;
        const cone = new THREE.ConeGeometry(0.65, 2.8, 6);
        cone.rotateZ(-Math.PI / 2);
        cone.translate(d.L / 2 + 2.6, d.sill + 2.6, sz);
        parts.push({ g: cone, c: 0xb8bec6 });
      }
    }
    if (kind === 'muscle') {
      // Exposed chrome V8 supercharger blower + crimson intake scoop sticking out of the hood
      parts.push({ g: box(4.6, 2.4, 3.8, 7.2, 6.7, 0), c: 0xd8dde4 });
      parts.push({ g: box(1.8, 1.4, 3.2, 9.6, 7.6, 0), c: 0xdc2626 });
      // Rear ducktail spoiler + dual chrome exhausts
      parts.push({ g: box(1.8, 1.2, d.W * 0.96, -12.8, 6.6, 0), c: 0x111214 });
      parts.push({ g: box(2.0, 0.7, 0.7, -14.2, 2.4, -3.6), c: 0xd8dde4 });
      parts.push({ g: box(2.0, 0.7, 0.7, -14.2, 2.4, 3.6), c: 0xd8dde4 });
    }
    if (kind === 'ambulance') {
      // Red rescue stripes + side medical crosses
      for (const side of [-1, 1]) {
        parts.push({ g: box(20, 1.4, 0.25, -4, 7.2, side * (d.W / 2 + 0.08)), c: 0xdc2626 });
        parts.push({ g: box(1.4, 5.2, 0.3, -5, 11.4, side * (d.W / 2 + 0.08)), c: 0xdc2626 });
        parts.push({ g: box(5.2, 1.4, 0.3, -5, 11.4, side * (d.W / 2 + 0.08)), c: 0xdc2626 });
      }
    }
    if (kind === 'rig') {
      // Towering twin chrome smokestacks + side diesel tanks + heavy angled war plow
      for (const side of [-1, 1]) {
        const st = new THREE.CylinderGeometry(0.75, 0.85, 16, 10);
        st.translate(-4.8, 15, side * (d.W / 2 + 0.6));
        parts.push({ g: st, c: 0xd4d9e0 });
        const tank = new THREE.CylinderGeometry(1.7, 1.7, 8, 10);
        tank.rotateZ(Math.PI / 2);
        tank.translate(2.5, 4.4, side * (d.W / 2 - 0.6));
        parts.push({ g: tank, c: 0x9ca3af });
      }
      parts.push({ g: box(2.4, 5.4, d.W * 1.06, d.L / 2 + 1.8, 4.4, 0), c: 0x262930 });
    }
    if (kind === 'buggy') {
      // Exposed tubular Mad-Max roll cage + twin rear nitro canisters
      for (const side of [-1, 1]) {
        parts.push({ g: box(0.65, 5.2, 0.65, 3.8, 7.4, side * 4.4), c: 0x2a2e35 });
        parts.push({ g: box(0.65, 5.2, 0.65, -4.8, 7.8, side * 4.4), c: 0x2a2e35 });
        parts.push({ g: box(9.4, 0.65, 0.65, -0.5, 10.0, side * 4.4), c: 0x2a2e35 });
        const nos = new THREE.CylinderGeometry(0.9, 0.9, 5.4, 10);
        nos.rotateZ(Math.PI / 2 - 0.25);
        nos.translate(-8.2, 7.6, side * 2.4);
        parts.push({ g: nos, c: 0x0ea5e9 });
      }
      parts.push({ g: box(0.65, 0.65, 9.4, 3.8, 10.0, 0), c: 0x2a2e35 });
      parts.push({ g: box(0.65, 0.65, 9.4, -4.8, 10.0, 0), c: 0x2a2e35 });
    }
    if (kind === 'monster') {
      // Exposed lifted red coilover shock struts
      for (const wx of d.wheelX) {
        for (const side of [-1, 1]) {
          const sh = new THREE.CylinderGeometry(0.55, 0.55, 5.2, 8);
          sh.translate(wx, 5.0, side * (d.W * 0.34));
          parts.push({ g: sh, c: 0xef4444 });
        }
      }
    }
    if (kind === 'bus') {
      for (let x = -24; x < 26; x += 8) parts.push({ g: box(0.6, 6.6, d.W + 0.18, x, 11.4, 0), c: 0x111214 });
    }
    return mergeColored(parts);
  });
  const trimMesh = new THREE.Mesh(trimGeo, trimMat());
  body.add(trimMesh);

  // Glass greenhouse
  if (d.cabin) {
    const gGeo = cachedGeo(`vglass_${kind}_${isPixel()}`, () => extrude(polyShape(d.cabin!), d.W * d.cabinW, d.cabinW > 1 ? 0.55 : 0.5));
    const glassMesh = new THREE.Mesh(gGeo, glass());
    (d.cabinW > 1 ? body : cabinGroup).add(glassMesh);
  }
  body.add(cabinGroup);

  // Liveries
  if (kind === 'police' || kind === 'taxi') {
    const lt = liveryTex(kind);
    const lm = new THREE.MeshStandardMaterial({ map: lt, transparent: kind === 'taxi', roughness: 0.4, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1 });
    const lgeo = cachedGeo(`livery_${kind}`, () => {
      const p1 = new THREE.PlaneGeometry(d.L * 0.46, 2.6);
      p1.translate(0.6, 4.0, d.W / 2 + 0.04);
      const p2 = new THREE.PlaneGeometry(d.L * 0.46, 2.6);
      p2.rotateY(Math.PI);
      p2.translate(0.6, 4.0, -d.W / 2 - 0.04);
      return mergeGeometries([p1, p2], false)!;
    });
    body.add(new THREE.Mesh(lgeo, lm));
  }

  // Roof equipment
  if (kind === 'police' || kind === 'swat' || kind === 'ambulance') {
    const barY = (d.roof ? d.roof[2] : kind === 'ambulance' ? 15.6 : 15) + 0.4;
    const barX = d.roof ? (d.roof[0] + d.roof[1]) / 2 : 7;
    const base = new THREE.Mesh(box(2.2, 0.6, d.W * 0.7, barX, barY, 0), std(0x15171b, 0.5, 0.3));
    const r = new THREE.Mesh(box(1.8, 1.0, d.W * 0.32, barX, barY + 0.7, -d.W * 0.18), sirenMats.red);
    const b = new THREE.Mesh(box(1.8, 1.0, d.W * 0.32, barX, barY + 0.7, d.W * 0.18), kind === 'ambulance' ? sirenMats.red : sirenMats.blue);
    cabinGroup.add(base, r, b);
  }
  if (kind === 'taxi') {
    const signGeo = cachedGeo('taxi_sign', () => box(2.4, 1.6, 5.2, -2.0, 9.9, 0));
    cabinGroup.add(new THREE.Mesh(signGeo, nightGlow(0xffd23a, 0.5, 1.15, 'taxi')));
  }
  if (kind === 'bus') {
    body.add(new THREE.Mesh(box(0.4, 1.6, d.W * 0.7, d.L / 2 + 0.05, 14.7, 0), nightGlow(0xffb020, 1.2, 3.2, 'busdest')));
  }
  if (kind === 'pickup' || kind === 'monster') {
    const lift = kind === 'monster' ? 1.8 : 0;
    const rb = mergeColored([
      { g: box(1.0, 4.4, 0.9, -3.6, 12.0 + lift, -d.W * 0.42), c: 0x8d939a },
      { g: box(1.0, 4.4, 0.9, -3.6, 12.0 + lift, d.W * 0.42), c: 0x8d939a },
      { g: box(1.0, 0.9, d.W * 0.9, -3.6, 14.1 + lift, 0), c: 0x8d939a },
      { g: box(9.0, 0.8, d.W * 0.86, -9.2, 9.9 + lift, 0), c: 0x1a1c1f },
    ]);
    cabinGroup.add(new THREE.Mesh(rb, trimMat()));
    for (const z of [-3.6, -1.2, 1.2, 3.6]) {
      cabinGroup.add(new THREE.Mesh(box(0.8, 1.0, 1.8, 1.0, 14.6 + lift, z), nightGlow(0xfff3c4, 1.2, 3.4, 'kc')));
    }
  }
  if (kind === 'sport') {
    const wing = mergeColored([
      { g: box(2.4, 0.4, d.W + 0.6, -11.6, 6.9, 0), c: 0x111214 },
      { g: box(1.2, 1.6, 0.5, -11.4, 6.0, -d.W * 0.32), c: 0x111214 },
      { g: box(1.2, 1.6, 0.5, -11.4, 6.0, d.W * 0.32), c: 0x111214 },
    ]);
    cabinGroup.add(new THREE.Mesh(wing, trimMat()));
  }

  let brakeMat: THREE.MeshBasicMaterial | undefined;
  if (opts.player) {
    brakeMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) });
  }
  addLights(body, d, brakeMat);

  // Wheels
  const wheels: WheelRig[] = [];
  const offroad = kind === 'pickup' || kind === 'swat' || kind === 'monster' || kind === 'rig' || kind === 'buggy';
  const wg = wheelGeo(d.wheelR, d.wheelW, offroad);
  const axles = kind === 'rig' ? [-13.8, -6.5, 12.2] : d.wheelX;
  for (const wx of axles) {
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, d.wheelR, side * (d.W / 2 - d.wheelW * (kind === 'monster' ? 0.1 : 0.38)));
      const spin = new THREE.Mesh(wg, wheelMat());
      if (side < 0) spin.rotation.y = Math.PI;
      const spinHolder = new THREE.Group();
      spinHolder.add(spin);
      pivot.add(spinHolder);
      root.add(pivot);
      wheels.push({ pivot, spin: spinHolder, front: wx > 0, radius: d.wheelR, axis: 'z', dir: -1 });
    }
  }

  setShadows(root, true, false);
  blob.castShadow = false;

  const cabinTop = d.roof ? d.roof[2] : d.cabin ? Math.max(...d.cabin.map((p) => p[1])) : 8;
  return {
    root,
    body,
    cabinGroup,
    wheels,
    brakeMat,
    // The procedural hull is one merged shell (cabin, roof and B-pillar included): from the driver's
    // seat it is a solid wall, so the player's own shell is hidden in cockpit view.
    hideInCockpit: opts.player ? [cabinGroup, bodyMesh, trimMesh] : [cabinGroup],
    showInCockpit: [],
    realInterior: false,
    eye: new THREE.Vector3(-2.2, cabinTop + (kind === 'pickup' ? -1.8 : 1.8), -2.0),
    lookHeight: kind === 'pickup' ? 8.1 : 7.0,
    length: d.L,
    width: d.W,
    headlights: new THREE.Object3D(),
  };
}

// ── Headlight volumetric beams (fake light shafts + ground pools) ──
function addHeadlightFx(rig: CarRig, frontX: number, y: number, halfW: number) {
  const beamGeo = cachedGeo('beam_cone', () => {
    const g = new THREE.CylinderGeometry(0.6, 9, 62, 18, 1, true);
    g.rotateZ(Math.PI / 2); // narrow apex (cylinder top) → -X, wide mouth → +X
    g.translate(31, 0, 0); // apex sits at the headlight, beam reaches 62 units ahead
    return g;
  });
  const beamMat = additive(getBeamTexture(), 0xfff2d2, 0.18, 'headbeam');
  registerNightReactive(beamMat, 'opacity', 0.0, 0.11);
  const fx = new THREE.Group();
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.position.set(frontX, y, s * halfW);
    b.rotation.z = -0.05;
    b.renderOrder = 14;
    fx.add(b);
  }
  const poolMat = additive(getLightPoolTexture(), 0xfff0cc, 0.35, 'headpool');
  registerNightReactive(poolMat, 'opacity', 0.0, 0.32);
  const pool = new THREE.Mesh(cachedGeo('pool_plane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), poolMat);
  pool.scale.set(64, 1, 34);
  pool.position.set(frontX + 34, 0.35, 0);
  pool.renderOrder = 3;
  fx.add(pool);
  rig.root.add(fx);
  rig.headlights = fx;
}

// ── Player car: 12 distinct realistic 3D vehicles (Khronos Concept GLB, Kenney kit and bespoke PBR fleet) ──
let hoodPlane: THREE.BufferGeometry | null = null;

export function buildPlayerCar(spec: CarSpec): CarRig {
  const color = new THREE.Color(spec.bodyColor).getHex();
  let rig: CarRig | null = null;

  if (spec.model) {
    rig = realisticAssets.createKenneyCar(spec.model as KenneyCar);
  }

  if (rig) {
    /* modelled Kenney vehicle */
  } else if (spec.style === 'sport' || spec.style === 'hyper' || spec.style === 'coupe' || spec.style === 'police') {
    const concept = realisticAssets.createConceptCar(color, spec.style === 'police' ? 'police' : 'civil');
    if (concept) {
      rig = concept;
      // The concept's tail is bare: dark panel, full-width light bar, diffuser and exhausts
      const tail = cachedGeo('concept_tail', () => {
        const parts = [
          { g: box(0.5, 1.5, 11.0, -13.35, 4.75, 0), c: 0x0c0d10 },
          { g: box(2.2, 1.7, 9.4, -12.6, 2.35, 0), c: 0x101115 },
          { g: box(0.5, 0.9, 3.4, -13.45, 3.45, 0), c: 0x1a1b20 },
        ];
        for (const z of [-3, -1, 1, 3]) parts.push({ g: box(1.5, 1.3, 0.22, -13.9, 2.1, z), c: 0x24262c });
        for (const z of [-1.9, 1.9]) parts.push({ g: new THREE.CylinderGeometry(0.5, 0.5, 1.6, 14).rotateZ(Math.PI / 2).translate(-13.5, 2.75, z), c: 0x3a3c42 });
        return mergeColored(parts);
      });
      rig.body.add(new THREE.Mesh(tail, trimMat()));
      rig.brakeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
      rig.body.add(new THREE.Mesh(cachedGeo('concept_lightbar', () => mergeColored([box(0.3, 0.42, 10.2, -13.6, 5.0, 0), box(0.3, 0.9, 1.5, -13.6, 4.8, -4.6), box(0.3, 0.9, 1.5, -13.6, 4.8, 4.6)].map((g) => ({ g, c: 0xc81414 })))), rig.brakeMat));
      if (spec.style === 'coupe') {
        // Carbon GT drift wing
        const wing = mergeColored([
          { g: box(2.4, 0.4, 13.4, -11.8, 7.6, 0), c: 0x111214 },
          { g: box(1.0, 2.2, 0.45, -11.6, 6.4, -4.2), c: 0xf43f5e },
          { g: box(1.0, 2.2, 0.45, -11.6, 6.4, 4.2), c: 0xf43f5e },
        ]);
        rig.cabinGroup.add(new THREE.Mesh(wing, trimMat()));
      } else if (spec.style === 'hyper') {
        // Carbon GT wing and crimson splitter
        const aero = mergeColored([
          { g: box(2.2, 0.35, 13.0, -12.2, 7.4, 0), c: 0x111214 },
          { g: box(1.1, 2.0, 0.45, -12.0, 6.2, -4.0), c: 0xe11d48 },
          { g: box(1.1, 2.0, 0.45, -12.0, 6.2, 4.0), c: 0xe11d48 },
          { g: box(2.4, 0.45, 12.6, 13.4, 1.7, 0), c: 0x111214 },
        ]);
        rig.cabinGroup.add(new THREE.Mesh(aero, trimMat()));
      } else if (spec.style === 'police') {
        // Steel pursuit push-bar on Interceptor
        const ram = mergeColored([
          { g: box(1.2, 3.6, 9.6, 14.0, 3.2, 0), c: 0x111318 },
          { g: box(1.0, 0.8, 10.6, 14.0, 5.0, 0), c: 0x111318 },
        ]);
        rig.body.add(new THREE.Mesh(ram, trimMat()));
      }
    }
  }

  if (!rig) {
    const styleMap: Record<CarSpec['style'], VehicleKind> = {
      sport: 'sport',
      coupe: 'sport',
      muscle: 'muscle',
      taxi: 'taxi',
      police: 'police',
      monster: 'monster',
      ambulance: 'ambulance',
      van: 'van',
      swat: 'swat',
      hyper: 'sport',
      rig: 'rig',
      buggy: 'buggy',
      kenney: 'sedan',
    };
    rig = buildVehicle(styleMap[spec.style], color, { player: true });
  }

  // Dynamic crimson blood splatter overlay painted on the front hood as you mow through crowds!
  const hoodBloodMat = new THREE.MeshPhysicalMaterial({
    map: getSplatTexture(),
    color: 0x8b060b,
    transparent: true,
    opacity: 0,
    roughness: 0.14,
    clearcoat: 1.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const hoodBlood = new THREE.Mesh((hoodPlane ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), hoodBloodMat);
  hoodBlood.scale.set(rig.length * 0.42, 1, rig.width * 0.78);
  hoodBlood.position.set(rig.length * 0.24, spec.heavy ? 9.8 : 5.4, 0);
  hoodBlood.renderOrder = 4;
  rig.body.add(hoodBlood);
  rig.hoodBlood = hoodBlood;

  // Neon underglow for drift/hyper/buggy styles
  if (spec.style === 'coupe' || spec.style === 'hyper' || spec.style === 'buggy') {
    const ugColor = spec.style === 'hyper' ? 0xf43f5e : spec.style === 'buggy' ? 0xa855f7 : 0x22d3ee;
    const ug = new THREE.Mesh(
      cachedGeo('pool_plane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
      additive(getLightPoolTexture(), ugColor, 0.8, `underglow_${spec.style}`)
    );
    ug.scale.set(rig.length * 1.25, 1, rig.width * 1.7);
    ug.position.y = 0.4;
    ug.renderOrder = 3;
    rig.root.add(ug);
    rig.underglow = ug;
  }

  addHeadlightFx(rig, rig.length / 2 - 0.5, spec.heavy ? 7.4 : 3.8, rig.width * 0.3);
  return rig;
}

const REAL_CAR_KINDS: VehicleKind[] = ['sedan', 'hatch', 'suv', 'sport', 'taxi'];

/** Realistic mode uses the real modelled car (Khronos Car Concept); buses / vans / trucks stay procedural. */
const KENNEY_TRAFFIC: Partial<Record<VehicleKind, KenneyCar[]>> = {
  sedan: ['sedan', 'sedan-sports'],
  hatch: ['hatchback-sports'],
  suv: ['suv', 'suv-luxury'],
  sport: ['race', 'sedan-sports'],
  taxi: ['taxi'],
  van: ['van', 'delivery', 'garbage-truck', 'truck', 'firetruck'],
  pickup: ['truck'],
  ambulance: ['ambulance'],
};

export function buildTrafficCar(kind: VehicleKind, color: number): CarRig {
  const kenney = KENNEY_TRAFFIC[kind];
  // Mix modelled Kenney vehicles into traffic for variety (vans/trucks/ambulances always modelled)
  if (!isPixel() && kenney && (!REAL_CAR_KINDS.includes(kind) || Math.random() < 0.5)) {
    const key = kenney[Math.floor(Math.random() * kenney.length)];
    const rig = realisticAssets.createKenneyCar(key);
    if (rig) return attachFarLod(rig, kind, color);
  }
  if (!isPixel() && REAL_CAR_KINDS.includes(kind)) {
    const real = realisticAssets.createConceptCar(color, kind === 'taxi' ? 'taxi' : 'civil');
    if (real) return attachFarLod(real, kind, kind === 'taxi' ? 0xf5c518 : color);
  }
  return attachFarLod(buildVehicle(kind, color), kind, color);
}

export function buildPoliceCar(kind: 'police' | 'swat'): CarRig {
  if (!isPixel() && kind === 'police' && Math.random() < 0.5) {
    const rig = realisticAssets.createKenneyCar('police');
    if (rig) return attachFarLod(rig, kind, 0x0d1117);
  }
  if (!isPixel() && kind === 'police') {
    const real = realisticAssets.createConceptCar(0xffffff, 'police');
    if (real) return attachFarLod(real, kind, 0x0d1117);
  }
  return attachFarLod(buildVehicle(kind, 0x0d1117), kind, 0x0d1117);
}

/** Collision radius per vehicle kind (cars are approximated as circles in the arcade physics). */
export function vehicleRadius(kind: VehicleKind): number {
  if (kind === 'bus') return 22;
  if (kind === 'van' || kind === 'swat') return 15;
  return 12.5;
}

// ── Far LOD: whole vehicle baked into ONE vertex-coloured mesh (1 draw call instead of 10–35) ──
const farLodGeoCache = new Map<string, THREE.BufferGeometry>();
let farLodMat: THREE.MeshStandardMaterial | null = null;

function bakeFarLodGeometry(kind: VehicleKind, color: number): THREE.BufferGeometry {
  const key = `${kind}_${color}`;
  const hit = farLodGeoCache.get(key);
  if (hit) return hit;
  const rig = buildVehicle(kind, color);
  rig.root.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat || mat.transparent && mat.opacity < 0.6 && !(mat as THREE.MeshPhysicalMaterial).isMeshStandardMaterial) return;
    if ((mat as unknown as { blending?: number }).blending === THREE.AdditiveBlending) return;
    if (m.scale.x > 10) return; // contact shadow blob
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()) as THREE.BufferGeometry;
    g.applyMatrix4(m.matrixWorld);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const src = g.attributes.color;
    c.copy(mat.color ?? new THREE.Color(0x777777));
    for (let i = 0; i < n; i++) {
      const r = (src ? src.getX(i) : 1) * c.r;
      const gg = (src ? src.getY(i) : 1) * c.g;
      const b = (src ? src.getZ(i) : 1) * c.b;
      col[i * 3] = Math.min(1, r);
      col[i * 3 + 1] = Math.min(1, gg);
      col[i * 3 + 2] = Math.min(1, b);
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    parts.push(g);
  });
  const merged = mergeGeometries(parts, false) ?? new THREE.BoxGeometry(20, 6, 10);
  merged.computeBoundingSphere();
  farLodGeoCache.set(key, merged);
  return merged;
}

/** Adds a single-mesh far LOD to a vehicle rig; the engine swaps it in by distance. */
export function attachFarLod(rig: CarRig, kind: VehicleKind, color: number): CarRig {
  farLodMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35, envMapIntensity: 0.7 });
  const lodKind: VehicleKind = kind === 'police' ? 'police' : kind;
  const far = new THREE.Mesh(bakeFarLodGeometry(lodKind, color), farLodMat);
  // Match the near model's footprint so the swap is invisible at distance.
  const d = defFor(lodKind);
  far.scale.set(rig.length / d.L, 1, rig.width / d.W);
  far.visible = false;
  far.castShadow = false;
  far.receiveShadow = false;
  far.matrixAutoUpdate = true;
  rig.root.add(far);
  rig.root.userData.farMesh = far;
  rig.root.userData.lodLevel = 0;
  return rig;
}
