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

/** The driver's eye, and the edge of the glass in front of it. */
function seat(t: Template, raise: number): { eye: THREE.Vector3; glass: THREE.Vector3[] } {
  const glass = glassEdge(t);
  const eye = new THREE.Vector3(driverX(t), t.height * 0.84, -t.width * 0.18);
  // Low cars: high enough to look over the bonnet, nine degrees down
  for (const g of glass) if (Math.abs(g.z - eye.z) < 3) eye.y = Math.max(eye.y, g.y + (g.x - eye.x) * 0.16);
  // The open car: between its two pillars, not behind one of them
  if (!glass.length) eye.z = -0.2 * UNITS;
  eye.y += raise;
  for (const g of glass) g.y += raise;
  return { eye, glass };
}

/** Where the driver sits: a good forearm behind the front edge of the roof. */
function driverX(t: Template): number {
  const p = t.body.attributes.position;
  let edge = -99;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > t.height * 0.93 && Math.abs(p.getZ(i)) < t.width * 0.25) edge = Math.max(edge, p.getX(i));
  return Math.max(t.length * 0.02 - 3, edge - 0.45 * UNITS);
}

/** The lower edge of the windscreen from the left pillar to the right one; an open car has none. */
function glassEdge(t: Template): THREE.Vector3[] {
  const p = t.body.attributes.position;
  const uv = t.body.attributes.uv;
  const N = 16;
  const out: (THREE.Vector3 | undefined)[] = new Array(N + 1).fill(undefined);
  const half = t.width * 0.4;
  for (let i = 0; i < p.count; i++) {
    if (Math.floor(uv.getX(i) * CELLS.length) !== 2 || p.getX(i) < 0) continue;
    const k = Math.round(((p.getZ(i) + half) / (half * 2)) * N);
    if (k < 0 || k > N) continue;
    const at = out[k];
    if (!at || p.getX(i) > at.x) out[k] = new THREE.Vector3(p.getX(i), p.getY(i), 0);
  }
  if (out.filter(Boolean).length < 3) return [];
  for (let k = 0; k <= N; k++) {
    if (!out[k]) {
      // Between two known points, or as far as the last one
      let a = k;
      let b = k;
      while (a >= 0 && !out[a]?.x) a--;
      while (b <= N && !out[b]?.x) b++;
      out[k] = a < 0 ? out[b]!.clone() : b > N ? out[a]!.clone() : out[a]!.clone().lerp(out[b]!, (k - a) / (b - a));
    }
    out[k]!.z = (k / N) * half * 2 - half;
  }
  return out as THREE.Vector3[];
}

/**
 * The player's own copy of a shell, sorted so that the part ahead of the windscreen comes first: from inside, only the bonnet
 * and the front wings are drawn. The roof and the pillars around the driver belong to the cabin model.
 */
function bonnetFirst(t: Template): { geo: THREE.BufferGeometry; count: number } {
  const geo = t.body.clone();
  const p = geo.attributes.position;
  const edge = glassEdge(t);
  const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: p.count }, (_, i) => i);
  if (!edge.length) {
    // The open car keeps its cage, nose and pods; its seats, dashboard and wheel make room for the cabin model
    const inside = (i: number) => Math.abs(p.getZ(i)) < 0.425 * UNITS && p.getX(i) > -0.7 * UNITS && p.getX(i) < 0.455 * UNITS && p.getY(i) < 1.06 * UNITS;
    const seen: number[] = [];
    const gone: number[] = [];
    for (let i = 0; i < idx.length; i += 3) (inside(idx[i]) && inside(idx[i + 1]) && inside(idx[i + 2]) ? gone : seen).push(idx[i], idx[i + 1], idx[i + 2]);
    geo.setIndex([...seen, ...gone]);
    return { geo, count: seen.length };
  }
  const half = edge[edge.length - 1].z;
  const N = edge.length - 1;
  const ahead = (i: number) => {
    const g = edge[Math.max(0, Math.min(N, Math.round(((p.getZ(i) + half) / (half * 2)) * N)))];
    return p.getX(i) > g.x - 0.5 && p.getY(i) < g.y + 1.2;
  };
  const front: number[] = [];
  const rest: number[] = [];
  for (let i = 0; i < idx.length; i += 3) (ahead(idx[i]) && ahead(idx[i + 1]) && ahead(idx[i + 2]) ? front : rest).push(idx[i], idx[i + 1], idx[i + 2]);
  geo.setIndex([...front, ...rest]);
  return { geo, count: front.length };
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
  const own = o.player ? bonnetFirst(t) : null;
  const shell = new THREE.Mesh(own?.geo ?? t.body, mat);
  shell.castShadow = true;
  body.add(shell);
  if (own) root.addEventListener('removed', () => own.geo.dispose());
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
    hideInCockpit: o.player && key !== 'buggy' ? [cabinGroup, ...wheels.map((w) => w.pivot)] : [cabinGroup],
    showInCockpit: [],
    fromInside: own ? (inside) => shell.geometry.setDrawRange(0, inside ? own.count : Infinity) : undefined,
    realInterior: false,
    ...(o.player ? seat(t, raise) : { eye: new THREE.Vector3(0, height * 0.84, 0) }),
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
