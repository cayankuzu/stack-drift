// The city's cars, modelled in Blender (tools/build_traffic.py). Every car is one mesh whose faces point at a 16-colour
// palette (paint, glass, chrome, lamps ...), so a new paint colour is one tiny texture and a whole car is one draw call.
import * as THREE from 'three';
import { mirrorCity } from './cityMirror';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cachedGeo, registerNightReactive, shadowBlob } from './materials';
import type { CarRig } from './vehicles';

/** public/assets/models/city/<name>.glb */
export const CITY_CARS = ['sedan', 'taxi', 'police', 'hatch', 'suv', 'pickup', 'muscle', 'van', 'dolmus', 'ambulance', 'swat', 'bus', 'garbage', 'firetruck', 'rig', 'apex', 'buggy'] as const;
export type CityCar = (typeof CITY_CARS)[number];
type Rgb = [number, number, number];
/** cell order of the palette in build_traffic.py: colour (sRGB 0–255), clear coat, roughness, metalness, own light */
const CELLS: [name: string, rgb: Rgb, coat: number, rough: number, metal: number, light: Rgb][] = [
  ['paint', [128, 128, 128], 1, 0.36, 0.35, [0, 0, 0]],
  ['paint2', [196, 194, 188], 1, 0.4, 0.1, [0, 0, 0]],
  ['glass', [13, 17, 22], 1, 0.06, 0.55, [0, 0, 0]],
  ['black', [24, 24, 27], 0, 0.62, 0, [0, 0, 0]],
  ['chrome', [186, 190, 196], 0, 0.2, 0.95, [0, 0, 0]],
  ['head', [236, 240, 250], 1, 0.12, 0.1, [255, 240, 210]],
  ['tail', [214, 22, 16], 1, 0.2, 0, [255, 26, 14]],
  ['amber', [255, 158, 40], 0, 0.4, 0, [255, 130, 20]],
  ['rim', [142, 146, 154], 0, 0.34, 0.85, [0, 0, 0]],
  ['tyre', [22, 22, 23], 0, 0.88, 0, [0, 0, 0]],
  ['plate', [226, 226, 218], 0, 0.5, 0, [38, 38, 34]],
  ['dark', [9, 9, 11], 0, 0.8, 0, [0, 0, 0]],
  ['white', [236, 238, 242], 1, 0.3, 0, [0, 0, 0]],
  ['red', [150, 12, 12], 1, 0.24, 0, [70, 4, 3]],
  ['blue', [18, 44, 168], 1, 0.24, 0, [0, 0, 0]],
  ['grey', [74, 76, 82], 0, 0.45, 0.4, [0, 0, 0]],
];
const UNITS = 5.9; // game units per metre

interface Template {
  body: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  wheel: THREE.BufferGeometry;
  axles: number[];
  r: number;
  track: number;
  length: number;
  width: number;
  height: number;
}
const templates = new Map<string, Template>();
const materials = new Map<string, THREE.MeshPhysicalMaterial>();
const farMaterials = new Map<string, THREE.MeshStandardMaterial>();

function strip(rgb: (i: number) => Rgb, srgb: boolean): THREE.DataTexture {
  const d = new Uint8Array(CELLS.length * 4);
  for (let i = 0; i < CELLS.length; i++) d.set([...rgb(i), 255], i * 4);
  const t = new THREE.DataTexture(d, CELLS.length, 1);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
let surface: THREE.DataTexture | null = null;
let light: THREE.DataTexture | null = null;

function carMaterial(paint: number, second?: number): THREE.MeshPhysicalMaterial {
  const key = `${paint}_${second ?? ''}`;
  const hit = materials.get(key);
  if (hit) return hit;
  surface ??= strip((i) => [CELLS[i][2] * 255, CELLS[i][3] * 255, CELLS[i][4] * 255], false);
  light ??= strip((i) => CELLS[i][5], true);
  const rgb = (c: number): Rgb => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const m = new THREE.MeshPhysicalMaterial({
    map: strip((i) => (i === 0 ? rgb(paint) : i === 1 && second !== undefined ? rgb(second) : CELLS[i][1]), true),
    roughness: 1,
    metalness: 1,
    roughnessMap: surface,
    metalnessMap: surface,
    clearcoat: 1,
    clearcoatMap: surface,
    clearcoatRoughness: 0.06,
    emissive: 0xffffff,
    emissiveMap: light,
    vertexColors: true,
    envMapIntensity: 1.2,
  });
  mirrorCity(m);
  registerNightReactive(m, 'emissiveIntensity', 0.25, 2.4);
  materials.set(key, m);
  return m;
}

/** The thinned-out body for the distance: plain paint, because a mirror finish shows every one of its flat faces. */
function farMaterial(paint: number, second?: number): THREE.MeshStandardMaterial {
  const key = `${paint}_${second ?? ''}`;
  const hit = farMaterials.get(key);
  if (hit) return hit;
  const near = carMaterial(paint, second);
  const m = new THREE.MeshStandardMaterial({ map: near.map, roughness: 0.62, metalness: 0.1, emissive: 0xffffff, emissiveMap: near.emissiveMap, vertexColors: true, envMapIntensity: 0.9 });
  registerNightReactive(m, 'emissiveIntensity', 0.25, 2.4);
  farMaterials.set(key, m);
  return m;
}

export function setCityCar(gltf: GLTF | null) {
  if (!gltf) return;
  gltf.scene.updateMatrixWorld(true);
  const nodes = new Map<string, THREE.Mesh>();
  gltf.scene.traverse((o) => (o as THREE.Mesh).isMesh && nodes.set(o.name, o as THREE.Mesh));
  for (const [name, node] of nodes) {
    if (!name.endsWith('_body')) continue;
    const key = name.slice(0, -5);
    const far = nodes.get(`${key}_far`);
    const wheel = nodes.get(`${key}_wheel`);
    if (!far || !wheel) continue;
    const d = node.userData as { axles: number[]; r: number; track: number; L: number; W: number; H: number; cx: number };
    const fit = (m: THREE.Mesh, dx: number) => {
      const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().makeScale(UNITS, UNITS, UNITS).multiply(new THREE.Matrix4().makeTranslation(dx, 0, 0)).multiply(m.matrixWorld));
      g.computeBoundingSphere();
      return g;
    };
    templates.set(key, {
      body: fit(node, -d.cx), far: fit(far, -d.cx), wheel: fit(wheel, 0),
      axles: d.axles.map((x) => (x - d.cx) * UNITS), r: d.r * UNITS, track: d.track * UNITS, length: d.L * UNITS, width: d.W * UNITS, height: d.H * UNITS,
    });
  }
}

export const hasCityCar = (key: CityCar) => templates.has(key);

export interface CityCarOptions {
  /** colour of the second paint cell (stripes, taxi signs) */
  second?: number;
  /** wheel size and ground clearance for the monster truck */
  lift?: number;
  /** the player's car: brake lights that light up, and a shell the cockpit view can hide */
  player?: boolean;
}

/** The faces of one palette cell as their own geometry (the tail lamps, which have to light up). */
function facesOf(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const uv = src.attributes.uv;
  const pos = src.attributes.position;
  const nor = src.attributes.normal;
  const out: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    if (Math.floor(uv.getX(i) * CELLS.length) !== cell) continue;
    for (let k = i; k < i + 3; k++) out.push(pos.getX(k) + nor.getX(k) * 0.03, pos.getY(k) + nor.getY(k) * 0.03, pos.getZ(k) + nor.getZ(k) * 0.03);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
}

/** A drivable rig in the game's frame: +X forward, +Y up, +Z right; wheels spin and steer. */
export function createCityCar(key: CityCar, paint: number, o: CityCarOptions = {}): CarRig | null {
  const t = templates.get(key);
  if (!t) return null;
  const mat = carMaterial(paint, o.second);
  const root = new THREE.Group();
  const body = new THREE.Group();
  const cabinGroup = new THREE.Group();
  root.add(body);
  body.add(cabinGroup);
  const shell = new THREE.Mesh(t.body, mat);
  shell.castShadow = true;
  body.add(shell);
  const k = 1 + (o.lift ?? 0);
  const raise = (k - 1) * t.r * 1.9;
  shell.position.y = raise;
  cabinGroup.position.y = raise;
  const wheels: CarRig['wheels'] = [];
  for (const x of t.axles) {
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, t.r * k, side * (t.track + (k - 1) * 2.2));
      const spin = new THREE.Group();
      const w = new THREE.Mesh(t.wheel, mat);
      // The rim faces −Z as modelled (Blender +Y); turn it for the right-hand side
      w.rotation.y = side > 0 ? Math.PI : 0;
      w.scale.set(k, k, 1 + (k - 1) * 1.4);
      w.castShadow = k > 1;
      spin.add(w);
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ pivot, spin, front: x > 0, radius: t.r * k, axis: 'z', dir: -1 });
    }
  }
  const far = new THREE.Mesh(t.far, farMaterial(paint, o.second));
  far.position.y = raise;
  far.visible = false;
  root.add(far);
  root.userData.farMesh = far;
  root.userData.lodLevel = 0;
  root.userData.lod = { small: [], shadow: [shell] };
  const height = t.height + raise;
  const blob = new THREE.Mesh(cachedGeo('blob_plane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), shadowBlob(0.55));
  blob.scale.set(t.length * 1.15, 1, t.width * 1.35);
  blob.position.y = 0.12;
  blob.renderOrder = 1;
  root.add(blob);
  let brakeMat: THREE.MeshBasicMaterial | undefined;
  if (o.player) {
    brakeMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
    const lamps = new THREE.Mesh(cachedGeo(`citytail_${key}`, () => facesOf(t.body, 6)), brakeMat);
    lamps.position.y = raise;
    body.add(lamps);
  }
  return {
    root, body, cabinGroup, wheels, brakeMat,
    hideInCockpit: o.player ? [cabinGroup, shell] : [cabinGroup],
    showInCockpit: [],
    realInterior: false,
    eye: new THREE.Vector3(t.length * 0.02, height * 0.84, -t.width * 0.18),
    lookHeight: Math.max(6.4, height * 0.78),
    length: t.length,
    width: t.width,
    height,
    headlights: new THREE.Object3D(),
  };
}

/** Height of the body at a point along its middle line (for beacons, signs and the blood on the bonnet). */
export function cityCarTop(key: CityCar, x: number): number {
  const p = templates.get(key)?.body.attributes.position;
  let y = 0;
  if (p) for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - x) < 1.6 && Math.abs(p.getZ(i)) < 3) y = Math.max(y, p.getY(i));
  return y || 8.6;
}
