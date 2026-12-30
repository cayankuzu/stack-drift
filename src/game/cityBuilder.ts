// City mesh builders: ground blocks, buildings (UV-scaled facades with lit windows), street furniture,
// interactive props, checkpoint gate, pickups and rubble.  All builders take GAME coords (x, y).
import * as THREE from 'three';
import { cityTree } from './cityTrees';
import { awningMesh, bannerMesh, flagMesh, washingMesh } from './cloth';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  additive,
  cachedGeo,
  glass,
  glow,
  isPixel,
  nightGlow,
  registerNightReactive,
  setShadows,
  std,
} from './materials';
import { PropModel, realisticAssets } from './realisticAssets';
import { allRooms, ROOM, roomGeometry, RoomSides } from './rubble';
import {
  bakedFacade,
  getSignAtlas,
  SHOP_VARIANTS,
  SIGN_COUNT,
  FACADE_TILE_H,
  FACADE_TILE_W,
  FacadeKind,
  getFacade,
  getLightPoolTexture,
  getPixelSurfaceTexture,
  getRoadMarkingTexture,
  getSignTexture,
  mulberry32,
  STOREFRONT_H,
  TexStyle,
} from './textures';
import {
  BLOCK_SIZE,
  BuildingRect,
  cellHash,
  DistrictType,
  getTerrainHeight,
  groundHeightAt,
  HALF_ROAD,
  KERB_H,
  SmashPropKind,
} from './worldGen';
import { lampPole, StreetLamps } from './streetLight';
import { roadPaint, wetGround } from './wetGround';

const texStyle = (): TexStyle => (isPixel() ? 'pixel' : 'realistic');

// ─────────────────────────────────────────────────────────────────────────────
// Geometry helpers
// ─────────────────────────────────────────────────────────────────────────────
function nonIndexed(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  return n;
}

export type Part = [THREE.BufferGeometry, number];
/**
 * One shape out of many coloured ones. A new street needs thousands of them, so the numbers go straight into the final
 * arrays instead of through four copies.
 */
export function merge(parts: Part[]): THREE.BufferGeometry {
  let total = 0;
  for (const [g] of parts) total += g.index ? g.index.count : g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const col = new Float32Array(total * 3);
  let at = 0;
  for (const [g, color] of parts) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const u = g.attributes.uv?.array;
    const idx = g.index?.array;
    const count = idx ? idx.length : g.attributes.position.count;
    paintOf.set(color);
    for (let k = 0; k < count; k++, at++) {
      const v = idx ? idx[k] : k;
      const a = at * 3;
      const b = v * 3;
      pos[a] = p[b];
      pos[a + 1] = p[b + 1];
      pos[a + 2] = p[b + 2];
      nor[a] = n[b];
      nor[a + 1] = n[b + 1];
      nor[a + 2] = n[b + 2];
      col[a] = paintOf.r;
      col[a + 1] = paintOf.g;
      col[a + 2] = paintOf.b;
      if (u) {
        uv[at * 2] = u[v * 2];
        uv[at * 2 + 1] = u[v * 2 + 1];
      }
    }
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(pos, 3))
    .setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    .setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    .setAttribute('color', new THREE.BufferAttribute(col, 3));
}
const paintOf = new THREE.Color();

/** The box every box is stretched from. */
const BOX = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  return { p: g.attributes.position.array as Float32Array, n: g.attributes.normal.array as Float32Array, u: g.attributes.uv.array as Float32Array, i: new Uint16Array(g.index!.array) };
})();
export function bx(w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const p = new Float32Array(BOX.p.length);
  for (let k = 0; k < p.length; k += 3) {
    p[k] = BOX.p[k] * w + x;
    p[k + 1] = (BOX.p[k + 1] + 0.5) * h + y;
    p[k + 2] = BOX.p[k + 2] * d + z;
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(p, 3))
    .setAttribute('normal', new THREE.BufferAttribute(BOX.n.slice(), 3))
    .setAttribute('uv', new THREE.BufferAttribute(BOX.u.slice(), 2))
    .setIndex(new THREE.BufferAttribute(BOX.i.slice(), 1));
}
export function cyl(rt: number, rb: number, h: number, seg: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(rt, rb, h, isPixel() ? Math.min(seg, 8) : seg).translate(x, y + h / 2, z);
}

export const vcMat = (roughness = 0.7, metalness = 0.1, key = '') => std(0xffffff, roughness, metalness, { vertexColors: true }, `vc_${key}`);

/**
 * Ledges, roofs, stairs and frames differ only in colour and shine. Both travel with the vertices, so one material
 * draws all of them and a block needs a single draw call instead of six.
 */
let trim: THREE.MeshStandardMaterial | null = null;
export function trimMat(): THREE.MeshStandardMaterial {
  if (trim) return trim;
  trim = new THREE.MeshStandardMaterial({ vertexColors: true });
  trim.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 surf;\nvarying vec2 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurf;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;');
  };
  trim.customProgramCacheKey = () => 'trim';
  return trim;
}

/** Can `trimMat` draw this part? Not when its material carries a picture, light or glass. */
export function isTrim(o: THREE.Mesh): boolean {
  const m = o.material as THREE.MeshStandardMaterial;
  if (!m.isMeshStandardMaterial || (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return false;
  if (m.map || m.normalMap || m.emissiveMap || m.transparent || m.flatShading || m.side !== THREE.FrontSide) return false;
  if (m.emissive.getHex() !== 0 || m.envMapIntensity !== 1 || Object.hasOwn(m, 'onBeforeCompile')) return false;
  return !m.vertexColors || (!!o.geometry.attributes.color && m.color.getHex() === 0xffffff);
}

/** All these parts, each where it stands in the world, as one shape for `trimMat`. */
export function trimBatch(parts: THREE.Mesh[]): THREE.BufferGeometry {
  let total = 0;
  for (const { geometry: g } of parts) total += g.index ? g.index.count : g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const surf = new Uint8Array(total * 2);
  let at = 0;
  for (const o of parts) {
    const g = o.geometry;
    const m = o.material as THREE.MeshStandardMaterial;
    const e = o.matrixWorld.elements;
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const c = m.vertexColors ? g.attributes.color.array : null;
    const idx = g.index?.array;
    const count = idx ? idx.length : g.attributes.position.count;
    const rough = Math.round(m.roughness * 255);
    const metal = Math.round(m.metalness * 255);
    for (let k = 0; k < count; k++, at++) {
      const b = (idx ? idx[k] : k) * 3;
      const a = at * 3;
      pos[a] = e[0] * p[b] + e[4] * p[b + 1] + e[8] * p[b + 2] + e[12];
      pos[a + 1] = e[1] * p[b] + e[5] * p[b + 1] + e[9] * p[b + 2] + e[13];
      pos[a + 2] = e[2] * p[b] + e[6] * p[b + 1] + e[10] * p[b + 2] + e[14];
      // Houses are turned and moved, never stretched; the shader brings the length back to one
      nor[a] = e[0] * n[b] + e[4] * n[b + 1] + e[8] * n[b + 2];
      nor[a + 1] = e[1] * n[b] + e[5] * n[b + 1] + e[9] * n[b + 2];
      nor[a + 2] = e[2] * n[b] + e[6] * n[b + 1] + e[10] * n[b + 2];
      col[a] = c ? c[b] : m.color.r;
      col[a + 1] = c ? c[b + 1] : m.color.g;
      col[a + 2] = c ? c[b + 2] : m.color.b;
      surf[at * 2] = rough;
      surf[at * 2 + 1] = metal;
    }
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(pos, 3))
    .setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    .setAttribute('color', new THREE.BufferAttribute(col, 3))
    .setAttribute('surf', new THREE.BufferAttribute(surf, 2, true));
}

/** Scales BoxGeometry UVs so one texture tile covers (tileW × tileH) world units on every face. */
export function worldUVBox(w: number, h: number, d: number, tileW: number, tileH: number, roofTile = tileW): THREE.BoxGeometry {
  return tiledBox(w, h, d, (v) => v / tileW, (v) => v / tileH, roofTile, 0);
}

/** Facade box whose walls always end on a whole window bay and floor (`step` of a tile), never through the middle of a window. */
function facadeBox(w: number, h: number, d: number, tileW: number, tileH: number, step: number): THREE.BoxGeometry {
  const snap = (v: number) => Math.max(step, Math.round(v / step) * step);
  return tiledBox(w, h, d, (v) => snap(v / tileW), tileH === h ? () => 1 : (v) => Math.max(0.25, Math.round((v / tileH) * 4) / 4), tileW, step);
}

function tiledBox(w: number, h: number, d: number, tu: (v: number) => number, tv: (v: number) => number, roofTile: number, shift: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let face = 0; face < 6; face++) {
    for (let v = 0; v < 4; v++) {
      const i = face * 4 + v;
      let su = 1;
      let sv = 1;
      if (face === 0 || face === 1) {
        su = tu(d);
        sv = tv(h);
      } else if (face === 2 || face === 3) {
        su = w / roofTile;
        sv = d / roofTile;
      } else {
        su = tu(w);
        sv = tv(h);
      }
      // Each side of a house starts at another bay, so no two sides show the same rooms
      uv.setXY(i, uv.getX(i) * su + face * shift, uv.getY(i) * sv);
    }
  }
  uv.needsUpdate = true;
  return g;
}

/** A piece of a wrecked house: an open room for real buildings, with its facade and the broken concrete behind it. */
export function roomShard(w: number, h: number, d: number, out: RoomSides, facade: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(roomGeometry(out, FACADE_TILE_W, FACADE_TILE_H), [facade, brokenMat()]);
  m.scale.set(w / ROOM, h / ROOM, d / ROOM);
  return m;
}

/** All room shapes at once: drawn in the hidden first frame, so nothing is left to do at the first impact. */
export function roomShardsForWarmup(): THREE.Group {
  const g = new THREE.Group();
  for (const geo of allRooms(FACADE_TILE_W, FACADE_TILE_H)) {
    const m = new THREE.Mesh(geo, [facadeMat('brick', 0), brokenMat()]);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

function brokenMat(): THREE.MeshStandardMaterial {
  const kind = isPixel() ? undefined : realisticAssets.bundle.pbr.concrete;
  const key = `${texStyle()}_broken`;
  let broken = facadeMatCache.get(key);
  if (!broken) {
    broken = new THREE.MeshStandardMaterial({
      // The photo of concrete is very dark; the vertex colours carry the tone
      map: kind?.map ?? undefined,
      normalMap: kind?.normal ?? undefined,
      color: kind?.map ? new THREE.Color(4.6, 4.8, 5.2) : 0xffffff,
      vertexColors: true,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    facadeMatCache.set(key, broken);
  }
  return broken;
}

/** Unit-ish debris slab with facade UVs for its real size (cached per rounded size). */
export function shardGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const rw = Math.max(2, Math.round(w / 2) * 2);
  const rh = Math.max(2, Math.round(h / 2) * 2);
  const rd = Math.max(2, Math.round(d / 2) * 2);
  return cachedGeo(`shard_${rw}_${rh}_${rd}`, () => worldUVBox(rw, rh, rd, FACADE_TILE_W, FACADE_TILE_H));
}

export const UNIT_PLANE = () => cachedGeo('unit_plane_flat', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));

// ─────────────────────────────────────────────────────────────────────────────
// Surfaces
// ─────────────────────────────────────────────────────────────────────────────
type Surface = 'asphalt' | 'sidewalk' | 'grass' | 'cobble' | 'tiles' | 'industrial' | 'roof';
let wetness = 0;

const surfaceCache = new Map<string, THREE.MeshStandardMaterial>();
export function resetSurfaceCache() {
  surfaceCache.clear();
}

function surfaceMat(kind: Surface): THREE.MeshStandardMaterial {
  const key = `${texStyle()}_${kind}`;
  const c = surfaceCache.get(key);
  if (c) return c;
  let m: THREE.MeshStandardMaterial;
  if (isPixel()) {
    const pxKind = kind === 'roof' ? 'industrial' : kind;
    const t = getPixelSurfaceTexture(pxKind).clone();
    t.needsUpdate = true;
    t.repeat.set(kind === 'asphalt' ? 28 : 18, kind === 'asphalt' ? 28 : 18);
    m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0, flatShading: true });
  } else {
    const pbr = realisticAssets.bundle.pbr;
    const src =
      kind === 'asphalt' ? pbr.asphalt : kind === 'grass' ? pbr.grass : kind === 'cobble' ? pbr.cobble : kind === 'industrial' ? pbr.concrete : pbr.concrete;
    m = new THREE.MeshStandardMaterial({
      map: src.map ?? undefined,
      normalMap: src.normal ?? undefined,
      normalScale: new THREE.Vector2(kind === 'asphalt' ? 1.0 : 0.8, kind === 'asphalt' ? 1.0 : 0.8),
      roughness: kind === 'asphalt' ? 0.72 : kind === 'grass' ? 0.94 : 0.8,
      metalness: kind === 'asphalt' ? 0.08 : 0.03,
    });
  }
  // Roofs shed the rain and grass drinks it
  const holds = kind === 'asphalt' ? 1 : kind === 'grass' || kind === 'roof' ? 0 : 0.7;
  const slab = kind === 'sidewalk' ? 6 : kind === 'tiles' ? 4.2 : kind === 'industrial' ? 26 : 0;
  // Cobbles are in the photo already; the noise alone would treat them as tar
  if (holds > 0 && !isPixel()) wetGround(m, holds, kind === 'cobble' ? 3 : slab);
  surfaceCache.set(key, m);
  applyWetness(m, kind);
  return m;
}

/** Linear multipliers over the photo textures (whose mean albedo is only 0.05 to 0.15) towards real-world ground tones. */
const SURFACE_TINT: Record<Surface, [number, number, number]> = {
  asphalt: [0.62, 0.72, 0.98],
  sidewalk: [1.1, 1.3, 1.78],
  tiles: [1.05, 1.22, 1.64],
  industrial: [0.92, 1.1, 1.4],
  roof: [0.6, 0.72, 0.95],
  grass: [0.72, 1.12, 1.05],
  cobble: [0.72, 0.95, 1.5],
};

function applyWetness(m: THREE.MeshStandardMaterial, kind: Surface) {
  if (isPixel()) return;
  const base = kind === 'asphalt' ? 0.72 : kind === 'grass' ? 0.94 : 0.8;
  m.roughness = THREE.MathUtils.lerp(base, kind === 'grass' ? 0.65 : 0.18, wetness);
  m.envMapIntensity = 0.75 + wetness * 1.3;
  const [r, g, b] = SURFACE_TINT[kind];
  m.color.setRGB(r, g, b);
  // Wet stone and concrete darken more than asphalt, which is dark already
  m.color.multiplyScalar(1 - wetness * (kind === 'asphalt' ? 0.3 : kind === 'grass' ? 0.2 : 0.5));
}

/** 0 = dry, 1 = soaking wet (rainy night): glossy, reflective asphalt. */
export function setWetness(w: number) {
  wetness = w;
  for (const [key, m] of surfaceCache) {
    const kind = key.split('_')[1] as Surface;
    applyWetness(m, kind);
  }
}

let markingMat: THREE.MeshStandardMaterial | null = null;
let markingStyle = '';
function getMarkingMat() {
  if (markingMat && markingStyle === texStyle()) return markingMat;
  markingStyle = texStyle();
  markingMat = new THREE.MeshStandardMaterial({
    map: getRoadMarkingTexture(texStyle()),
    transparent: true,
    // Paint lies on the wet road: how much the road mirrors (its alpha) stays as it is
    blending: THREE.CustomBlending,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    roughness: 0.6,
    metalness: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  roadPaint(markingMat);
  return markingMat;
}

/** Creates a terrain-displaced horizontal surface mesh centered at (centerX, centerZ) in world coords. */
function makeTerrainPlane(
  w: number,
  d: number,
  segs: number,
  tile: number,
  centerX: number,
  centerZ: number,
  yOffset: number
): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d, segs, segs);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = centerX + lx;
    const wz = centerZ + lz;
    pos.setY(i, getTerrainHeight(wx, wz) + yOffset);
    if (tile > 0) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

/** Builds a raised sidewalk slab whose top hugs the rolling hills at +KERB_H and whose 4 sides reach down into the road. */
function makeTerrainSidewalk(inner: number, segs: number, centerX: number, centerZ: number): THREE.BufferGeometry {
  const top = makeTerrainPlane(inner, inner, segs, 36, centerX, centerZ, KERB_H);
  const half = inner / 2;
  const step = inner / segs;
  const wallPos: number[] = [];
  const wallUv: number[] = [];
  const addSkirtStrip = (x0: number, z0: number, x1: number, z1: number, u0: number, u1: number) => {
    const h0 = getTerrainHeight(centerX + x0, centerZ + z0);
    const h1 = getTerrainHeight(centerX + x1, centerZ + z1);
    const y0Top = h0 + KERB_H;
    const y1Top = h1 + KERB_H;
    const y0Bot = h0 - 3.5;
    const y1Bot = h1 - 3.5;
    wallPos.push(x0, y0Top, z0, x0, y0Bot, z0, x1, y1Top, z1, x1, y1Top, z1, x0, y0Bot, z0, x1, y1Bot, z1);
    wallUv.push(u0, 1, u0, 0, u1, 1, u1, 1, u0, 0, u1, 0);
  };
  for (let i = 0; i < segs; i++) {
    const a = -half + i * step;
    const b = a + step;
    const u0 = (i / segs) * (inner / 36);
    const u1 = ((i + 1) / segs) * (inner / 36);
    addSkirtStrip(a, half, b, half, u0, u1);
    addSkirtStrip(b, -half, a, -half, u0, u1);
    addSkirtStrip(half, b, half, a, u0, u1);
    addSkirtStrip(-half, a, -half, b, u0, u1);
  }
  const skirt = new THREE.BufferGeometry();
  skirt.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
  skirt.setAttribute('uv', new THREE.Float32BufferAttribute(wallUv, 2));
  skirt.computeVertexNormals();
  return mergeGeometries([nonIndexed(top), skirt], false)!;
}

export function buildDistrictGroundBlock(district: DistrictType, cx: number, cy: number): THREE.Group {
  const g = new THREE.Group();
  const centerX = cx * BLOCK_SIZE + BLOCK_SIZE / 2;
  const centerZ = cy * BLOCK_SIZE + BLOCK_SIZE / 2;
  g.position.set(centerX, 0, centerZ);

  const road = new THREE.Mesh(makeTerrainPlane(BLOCK_SIZE, BLOCK_SIZE, 16, 40, centerX, centerZ, 0), surfaceMat('asphalt'));
  road.receiveShadow = true;
  g.add(road);

  const marks = new THREE.Mesh(makeTerrainPlane(BLOCK_SIZE, BLOCK_SIZE, 16, 0, centerX, centerZ, 0.14), getMarkingMat());
  marks.receiveShadow = true;
  marks.renderOrder = 1;
  g.add(marks);

  const inner = BLOCK_SIZE - HALF_ROAD * 2;
  const sidewalk = new THREE.Mesh(
    makeTerrainSidewalk(inner, 10, centerX, centerZ),
    surfaceMat(district === 'farm' ? 'grass' : 'sidewalk')
  );
  sidewalk.receiveShadow = true;
  g.add(sidewalk);

  const plazaW = inner - 26;
  const plazaKind: Surface | null =
    district === 'farm'
      ? 'grass'
      : district === 'plaza'
        ? 'cobble'
        : district === 'industrial' || district === 'overpass'
          ? 'industrial'
          : 'tiles';
  if (plazaKind) {
    const plaza = new THREE.Mesh(
      makeTerrainPlane(plazaW, plazaW, 10, plazaKind === 'grass' ? 30 : 24, centerX, centerZ, KERB_H + 0.12),
      surfaceMat(plazaKind)
    );
    plaza.receiveShadow = true;
    g.add(plaza);
  }
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────
// Buildings
// ─────────────────────────────────────────────────────────────────────────────
const facadeMatCache = new Map<string, THREE.MeshStandardMaterial>();
const signMatCache = new Map<string, THREE.MeshBasicMaterial>();
export function resetBuildingCache() {
  facadeMatCache.clear();
  signMatCache.clear();
  markingMat = null;
}

/** Neon sign / billboard material, cached so streaming cells never grow the night-reactive registry. */
function signMat(word: string, color: string, day: number, night: number): THREE.MeshBasicMaterial {
  const key = `${texStyle()}_${word}_${color}_${day}_${night}`;
  const c = signMatCache.get(key);
  if (c) return c;
  const m = new THREE.MeshBasicMaterial({ map: getSignTexture(word, color, texStyle()) });
  registerNightReactive(m, 'colorScale', day, night);
  signMatCache.set(key, m);
  return m;
}

/** Big white shop windows stop short of glaring, so the goods and the name stay readable; thin coloured tubes keep their glow. */
function softenWhites(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
    float lit = dot(totalEmissiveRadiance, vec3(0.2126, 0.7152, 0.0722));
    if (lit > 0.6) totalEmissiveRadiance *= (0.6 + 0.42 * (1.0 - exp((0.6 - lit) / 0.42))) / lit;`
  );
}

function facadeMat(kind: FacadeKind, variant: number): THREE.MeshStandardMaterial {
  const key = `${texStyle()}_${kind}_${variant}`;
  const c = facadeMatCache.get(key);
  if (c) return c;
  const isGlass = kind === 'glass' || kind === 'neon';
  const real = bakedFacade(kind, variant);
  if (real) {
    const m = new THREE.MeshStandardMaterial({
      map: real.map,
      normalMap: real.normalMap,
      aoMap: real.ormMap,
      roughnessMap: real.ormMap,
      metalnessMap: real.ormMap,
      roughness: 1,
      metalness: 1,
      emissiveMap: real.emissiveMap,
      emissive: 0xffffff,
      color: new THREE.Color().setScalar(isGlass ? 1.5 : 1.15),
      envMapIntensity: isGlass ? 2.2 : 1,
    });
    if (kind === 'storefront') m.onBeforeCompile = softenWhites;
    registerNightReactive(m, 'emissiveIntensity', kind === 'storefront' ? 0.9 : 0.35, kind === 'storefront' ? 1.9 : 1.6);
    facadeMatCache.set(key, m);
    return m;
  }
  const set = getFacade(kind, texStyle(), variant);
  const m = new THREE.MeshStandardMaterial({
    map: set.map,
    emissiveMap: set.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 1,
    roughnessMap: isPixel() ? undefined : set.roughnessMap,
    roughness: isPixel() ? 0.9 : 1,
    // The facade paintings are very dark; lift them so walls read as walls at dusk
    color: isPixel() ? 0xffffff : new THREE.Color().setScalar(isGlass ? 2.6 : 1.9),
    metalness: isPixel() ? 0 : isGlass ? 0.35 : kind === 'warehouse' ? 0.2 : 0.04,
    envMapIntensity: isGlass ? 1.5 : 0.8,
    flatShading: isPixel(),
  });
  registerNightReactive(m, 'emissiveIntensity', kind === 'storefront' ? 0.55 : 0.08, kind === 'storefront' ? 2.2 : 1.7);
  facadeMatCache.set(key, m);
  return m;
}

function facadeFor(b: BuildingRect): FacadeKind {
  if (b.facade) return b.facade;
  if (b.district === 'industrial' || b.district === 'overpass') return 'warehouse';
  if (b.district === 'plaza') return b.variant % 2 === 0 ? 'brick' : 'apartment';
  if (b.district === 'neonstrip') return b.variant % 2 === 1 ? 'neon' : 'glass';
  return (['glass', 'office', 'glass', 'neon'] as FacadeKind[])[b.variant % 4];
}

export interface BuildingMeshInfo {
  group: THREE.Group;
}

export function buildBuildingMesh(b: BuildingRect): THREE.Group {
  const g = new THREE.Group();
  const w = b.halfW * 2;
  const d = b.halfH * 2;
  const h = b.height;
  const rnd = mulberry32(Math.floor(b.x * 13 + b.y * 7));

  // Solid concrete hillside foundation plinth so buildings never float on steep terrain slopes
  const plinth = new THREE.Mesh(
    cachedGeo(`plinth_${w}_${d}`, () => bx(w + 2.4, 28, d + 2.4, 0, -27.5, 0)),
    std(0x40444b, 0.92, 0.04, {}, 'plinth')
  );
  g.add(plinth);

  if (b.isBarn) {
    buildBarn(g, w, h, d);
  } else if (b.isSilo) {
    buildSilo(g, b.halfW, h);
  } else if (b.isOverpassPillar) {
    buildOverpassPillar(g, w, h, d);
  } else if (b.isContainer) {
    buildContainer(g, w, h, d, b.containerColor ?? 0xb91c1c);
  } else if (b.isGasStation) {
    buildGasStation(g, w, h, d);
  } else {
    const kind = facadeFor(b);
    const roll = rnd();
    // The terraces of one block were built together, and its shops keep to two kinds of front: fewer materials to draw
    const fv = b.facade ? b.variant % 3 : Math.floor(roll * 3);
    const home = cellHash(Math.floor(b.x / BLOCK_SIZE), Math.floor(b.y / BLOCK_SIZE), 1291);
    const hasPodium = kind !== 'warehouse';
    const podiumH = hasPodium ? STOREFRONT_H : 0;
    if (hasPodium) {
      const podium = new THREE.Mesh(
        cachedGeo(`podium_${w}_${d}`, () => facadeBox(w + 1.2, STOREFRONT_H, d + 1.2, FACADE_TILE_W, STOREFRONT_H, 0.5).translate(0, STOREFRONT_H / 2, 0)),
        facadeMat('storefront', Math.floor(home * SHOP_VARIANTS) + (rnd() < 0.5 ? 0 : 1))
      );
      g.add(podium);
    }
    // Main shaft (+ setback crown for towers)
    const crown = h > 170 && (kind === 'glass' || kind === 'office' || kind === 'neon');
    const shaftH = crown ? h * 0.78 - podiumH : h - podiumH;
    const shaft = new THREE.Mesh(
      cachedGeo(`shaft_${w}_${d}_${shaftH.toFixed(1)}`, () => facadeBox(w, shaftH, d, FACADE_TILE_W, FACADE_TILE_H, 0.25).translate(0, shaftH / 2, 0)),
      facadeMat(kind, fv)
    );
    shaft.position.y = podiumH;
    g.add(shaft);
    let topY = podiumH + shaftH;
    let topW = w;
    let topD = d;
    if (crown) {
      const cw = w * 0.72;
      const cd = d * 0.72;
      const ch = h - topY;
      const ledge = new THREE.Mesh(bx(w + 2, 2.6, d + 2, 0, topY - 1.3, 0), std(0x3a3f47, 0.7, 0.3));
      g.add(ledge);
      const crownMesh = new THREE.Mesh(
        cachedGeo(`crown_${cw}_${cd}_${ch.toFixed(1)}`, () => facadeBox(cw, ch, cd, FACADE_TILE_W, FACADE_TILE_H, 0.25).translate(0, ch / 2, 0)),
        facadeMat(kind, (fv + 1) % 3)
      );
      crownMesh.position.y = topY;
      g.add(crownMesh);
      topY = h;
      topW = cw;
      topD = cd;
    }
    // Floor ledges for brick/apartment
    if (kind === 'brick' || kind === 'apartment') {
      const ledges: Part[] = [];
      for (let y = podiumH + FACADE_TILE_H / 4; y < topY - 4; y += FACADE_TILE_H / 4) {
        ledges.push([bx(w + 1.0, 0.8, d + 1.0, 0, y, 0), kind === 'brick' ? 0x857b6e : 0xa8a196]);
      }
      if (ledges.length) g.add(new THREE.Mesh(merge(ledges), vcMat(0.8, 0, 'ledge')));
      // Balconies on apartments
      if (kind === 'apartment') {
        const balc: Part[] = [];
        for (let y = podiumH + FACADE_TILE_H / 4; y < topY - 10; y += FACADE_TILE_H / 4) {
          for (let x = -w / 2 + 8; x < w / 2 - 6; x += FACADE_TILE_W / 2) {
            balc.push([bx(8, 0.7, 3, x + 4, y, d / 2 + 1.5), 0xd9d4ca]);
            balc.push([bx(8, 3, 0.3, x + 4, y + 0.7, d / 2 + 2.9), 0x2b2f36]);
          }
        }
        if (balc.length) g.add(new THREE.Mesh(merge(balc), vcMat(0.7, 0.2, 'balc')));
      }
    }
    // Cornice + roof
    const roofParts: Part[] = [
      [bx(topW + 2.4, 3.2, topD + 2.4, 0, topY, 0), kind === 'glass' || kind === 'neon' ? 0x2c323b : 0x5a5650],
      [bx(topW - 1, 0.4, topD - 1, 0, topY + 0.2, 0), 0x3e4249],
    ];
    if (h > 120) {
      roofParts.push([cyl(0.5, 0.9, 26, 8, topW * 0.18, topY + 3, -topD * 0.12), 0xb9bec4]);
      roofParts.push([bx(topW * 0.3, 8, topD * 0.25, -topW * 0.18, topY + 3, topD * 0.15), 0x8a9097]);
    } else {
      roofParts.push([bx(topW * 0.26, 6, topD * 0.22, topW * 0.2, topY + 3, -topD * 0.16), 0x9aa1a8]);
      roofParts.push([bx(topW * 0.12, 4, topD * 0.12, -topW * 0.24, topY + 3, topD * 0.2), 0x9aa1a8]);
      if (kind === 'brick' || kind === 'apartment') {
        // Water tank on stilts
        roofParts.push([cyl(4.2, 4.2, 7, 12, -topW * 0.15, topY + 7, -topD * 0.1), 0x6b4a32]);
        roofParts.push([cyl(0.1, 4.6, 2.4, 12, -topW * 0.15, topY + 14, -topD * 0.1), 0x4a3424]);
        for (const [sx, sz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) roofParts.push([bx(0.6, 4, 0.6, -topW * 0.15 + sx, topY + 3, -topD * 0.1 + sz), 0x2a2a2a]);
      }
    }
    const roof = new THREE.Mesh(merge(roofParts), vcMat(0.75, 0.25, 'roof'));
    g.add(roof);
    if (h > 120) {
      const beacon = new THREE.Mesh(cachedGeo('beacon', () => new THREE.SphereGeometry(1.3, 8, 6)), glow(0xff2020, 5, 'beacon'));
      beacon.position.set(topW * 0.18, topY + 30, -topD * 0.12);
      beacon.name = 'beacon';
      g.add(beacon);
    }
    if (b.front !== undefined && kind !== 'warehouse') dressFront(g, b, kind, podiumH, topY);
    if (kind === 'warehouse') {
      // Saw-tooth skylights + roll-up doors
      const st: Part[] = [];
      for (let x = -w / 2 + 10; x < w / 2 - 6; x += 16) st.push([bx(2, 5, d * 0.9, x, h, 0), 0x6f767e]);
      const doors: Part[] = [
        [bx(18, 16, 0.6, -w * 0.2, 0, d / 2 + 0.3), 0x8a8f94],
        [bx(18, 16, 0.6, w * 0.22, 0, d / 2 + 0.3), 0x8a8f94],
      ];
      for (let y = 1; y < 16; y += 1.6) {
        doors.push([bx(18, 0.25, 0.2, -w * 0.2, y, d / 2 + 0.65), 0x5b6066]);
        doors.push([bx(18, 0.25, 0.2, w * 0.22, y, d / 2 + 0.65), 0x5b6066]);
      }
      g.add(new THREE.Mesh(merge([...st, ...doors]), vcMat(0.6, 0.4, 'wh')));
    }
    // Awnings (bazaar cafés)
    if (b.hasAwning && b.front === undefined) {
      const aw = awningMesh(w * 0.86, rnd() < 2 && home < 0.5 ? '#6e2024' : '#28452f');
      aw.position.z = d / 2 + 0.7;
      const arms: Part[] = [[bx(w * 0.86, 0.35, 0.35, 0, 14.0, d / 2 + 10.05), 0x3a3d42]];
      for (const s of [-1, 1]) arms.push([bx(0.35, 0.35, 9.4, s * w * 0.42, 14.0, d / 2 + 5.4), 0x3a3d42]);
      g.add(aw, new THREE.Mesh(merge(arms), vcMat(0.5, 0.6, 'awning')));
    }
    // Own dice for the cloth, so the rest of the street stays as it is
    const dice = Math.abs(Math.floor(b.x * 3 + b.y * 7));
    if (hasPodium && kind !== 'brick' && h > 50 && dice % 2 === 0) {
      // Shop banner on a bracket at the corner, clear of the sign in the middle, turned towards the traffic
      const face = dice % 4 ? 1 : -1;
      const side = dice % 8 > 3 ? 1 : -1;
      const z = face * (d / 2 + 4.6);
      const x = side * w * 0.44;
      // One street hangs out one series, which also is a single thing to draw
      const cloth = bannerMesh(Math.floor(home * 48));
      cloth.rotation.y = Math.PI / 2;
      cloth.position.set(x, STOREFRONT_H + 20, z);
      const rods: Part[] = [];
      for (const y of [20, 2.6]) rods.push([bx(0.35, 0.35, 8, x, STOREFRONT_H + y, z - face * 0.4), 0x26292e]);
      g.add(cloth, new THREE.Mesh(merge(rods), vcMat(0.5, 0.6, 'awning')));
    }
    if (kind === 'brick' && d > 40) {
      // Washing between the windows of the old houses, on the side walls where no sign hangs
      for (let i = 0; i < 2; i++) {
        const y = podiumH + (FACADE_TILE_H / 4) * (1 + ((dice >> i) % 3)) + 8.5;
        if (y > h - 6 || (dice + i) % 5 === 0) continue;
        const face = i ? -1 : 1;
        const line = washingMesh();
        const rope = new THREE.Mesh(cachedGeo('washing_line', () => mergeGeometries([bx(20.4, 0.12, 0.12, 0, -0.15, 0), bx(0.2, 0.2, 4, -10.2, -0.2, -2), bx(0.2, 0.2, 4, 10.2, -0.2, -2)])!), std(0x9a968c, 0.7, 0.2, {}, 'line'));
        for (const m of [line, rope]) {
          m.position.set(face * (w / 2 + 4.4), y, ((dice % 7) / 6 - 0.5) * Math.max(0, d - 26));
          m.rotation.y = (face * Math.PI) / 2;
        }
        g.add(line, rope);
      }
    }
    // Neon sign / billboard
    if (b.hasNeonSign && b.front === undefined) {
      const signW = Math.min(w * 0.7, 44);
      const signH = signW / 4;
      const sy = Math.min(h - signH - 6, podiumH + 6 + rnd() * Math.max(4, h * 0.25));
      const face = rnd() < 0.5 ? 1 : -1;
      const sign = signMesh(Math.floor(rnd() * SIGN_COUNT), signW, signH);
      sign.position.set(0, sy + signH / 2, face * (d / 2 + 1.4));
      if (face < 0) sign.rotation.y = Math.PI;
      const back = new THREE.Mesh(bx(signW + 1.6, signH + 1.6, 1.2, 0, sy - 0.8, face * (d / 2 + 0.6)), std(0x14161a, 0.6, 0.4));
      g.add(back, sign);
      // Rooftop billboard on neon strip towers
      if (b.district === 'neonstrip' || (h > 140 && rnd() < 0.5)) {
        const bw2 = Math.min(topW * 0.9, 56);
        const bh2 = bw2 / 4;
        const bb = signMesh(Math.floor(rnd() * SIGN_COUNT), bw2, bh2);
        bb.position.set(0, topY + 8 + bh2 / 2, topD * 0.3);
        const frame = new THREE.Mesh(
          merge([
            [bx(bw2 + 1, bh2 + 1, 0.8, 0, topY + 7.5, topD * 0.3 - 0.6), 0x1a1c20],
            [bx(0.8, 8, 0.8, -bw2 * 0.35, topY, topD * 0.3 - 1), 0x2a2c30],
            [bx(0.8, 8, 0.8, bw2 * 0.35, topY, topD * 0.3 - 1), 0x2a2c30],
          ]),
          vcMat(0.6, 0.4, 'frame')
        );
        g.add(frame, bb);
      }
    }
  }

  setShadows(g, true, true);
  g.position.set(b.x, groundHeightAt(b.x, b.y), b.y);
  return g;
}

/** One of the painted neon signs. They all share a single picture, so a block draws its signs in one go. */
function signMesh(pick: number, w: number, h: number): THREE.Mesh {
  const i = pick % SIGN_COUNT;
  const geo = cachedGeo(`sign_${i}_${w.toFixed(1)}_${h.toFixed(1)}`, () => {
    const p = new THREE.PlaneGeometry(w, h);
    const uv = p.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / (SIGN_COUNT / 4));
    return p;
  });
  const key = 'sign_atlas';
  let m = signMatCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ map: getSignAtlas() });
    registerNightReactive(m, 'colorScale', 1.1, 2.9);
    signMatCache.set(key, m);
  }
  return new THREE.Mesh(geo, m);
}

/** Steel stairs down the front of an old house: a landing on every floor and a ladder that ends above the shop. */
function fireEscape(floors: number): THREE.BufferGeometry {
  return cachedGeo(`escape_${floors}`, () => {
    const p: Part[] = [];
    const F = FACADE_TILE_H / 4;
    const iron = 0x15171a;
    for (let k = 0; k < floors; k++) {
      const y = k * F + 1.5;
      p.push([bx(14, 0.35, 4.4, 0, y, 2.3), 0x202327], [bx(14, 0.22, 0.22, 0, y + 5.4, 4.4), iron], [bx(14, 0.18, 0.18, 0, y + 2.8, 4.4), iron]);
      for (const x of [-7, -3.5, 0, 3.5, 7]) p.push([bx(0.2, 5.4, 0.2, x, y, 4.4), iron]);
      for (const x of [-7, 7]) p.push([bx(0.2, 0.22, 4.2, x, y + 5.4, 2.3), iron]);
      if (k + 1 < floors) {
        const s = k % 2 ? 1 : -1;
        const len = Math.hypot(9, F);
        for (const z of [1.5, 3]) p.push([new THREE.BoxGeometry(len, 0.55, 0.16).rotateZ(s * Math.atan2(F, 9)).translate(0, y + F / 2, z), iron]);
        for (let q = 1; q < 9; q++) p.push([bx(1.1, 0.14, 1.5, s * (q - 4.5), y + (q / 9) * F, 2.25), 0x24272b]);
      }
    }
    for (const x of [-6.4, -5]) p.push([bx(0.2, 9, 0.2, x, -6.5, 4.2), iron]);
    for (let q = 0; q < 6; q++) p.push([bx(1.4, 0.16, 0.16, -5.7, -6 + q * 1.4, 4.2), iron]);
    return merge(p);
  });
}

/** What hangs on the street side of a terraced house: awning, fire stairs, air conditioners, pipes and an upright neon sign. */
function dressFront(g: THREE.Group, b: BuildingRect, kind: FacadeKind, podiumH: number, topY: number) {
  const across = b.front === 0 || b.front === 1;
  const wide = (across ? b.halfW : b.halfH) * 2;
  const out = across ? b.halfH : b.halfW;
  const front = new THREE.Group();
  front.rotation.y = [Math.PI, 0, -Math.PI / 2, Math.PI / 2][b.front!];
  const rnd = mulberry32(Math.floor(b.x * 31 + b.y * 17));
  const F = FACADE_TILE_H / 4;
  const floors = Math.max(1, Math.floor((topY - podiumH - 3) / F));
  const signSide = rnd() < 0.5 ? 1 : -1;
  if (kind === 'brick' && rnd() < 0.75) {
    const stairs = new THREE.Mesh(fireEscape(Math.min(6, floors)), vcMat(0.7, 0.2, 'balc'));
    stairs.position.set(-signSide * Math.max(0, wide / 2 - 9.5) * 0.8, podiumH, out);
    front.add(stairs);
  }
  const bits: Part[] = [];
  const pipe = signSide * (wide / 2 - 1.2);
  bits.push([cyl(0.38, 0.38, topY - 1, 6, pipe, 0.5, out + 0.5), 0x3a3f42]);
  for (let k = 0; k < floors; k++) {
    if (rnd() > (kind === 'apartment' ? 0.55 : 0.28)) continue;
    const x = (rnd() - 0.5) * (wide - 9);
    const y = podiumH + k * F + 1.2;
    bits.push([bx(3.3, 2.3, 1.7, x, y, out + 1), 0x9b9a90], [bx(2, 1.7, 0.1, x - 0.3, y + 0.3, out + 1.88), 0x2b2d2e], [bx(0.16, k * F + 4, 0.16, x + 1.9, podiumH, out + 0.2), 0x1c1d1f]);
  }
  front.add(new THREE.Mesh(merge(bits), vcMat(0.7, 0.2, 'balc')));
  if (b.hasAwning) {
    // The shops of one street share the colour of their awnings
    const street = cellHash(Math.floor(b.x / BLOCK_SIZE), Math.floor(b.y / BLOCK_SIZE), 1291);
    const aw = awningMesh(wide * 0.86, rnd() < 2 && street < 0.5 ? '#6e2024' : '#28452f');
    aw.position.z = out + 0.7;
    const arms: Part[] = [[bx(wide * 0.86, 0.35, 0.35, 0, 14, out + 10.05), 0x3a3d42]];
    for (const s of [-1, 1]) arms.push([bx(0.35, 0.35, 9.4, s * wide * 0.42, 14, out + 5.4), 0x3a3d42]);
    front.add(aw, new THREE.Mesh(merge(arms), vcMat(0.5, 0.6, 'awning')));
  }
  if (b.hasNeonSign) {
    // Upright, square to the street: a driver reads it from far down the road
    const L = Math.min(34, Math.max(20, topY - podiumH - 8));
    const D = L / 4;
    const pick = Math.floor(rnd() * SIGN_COUNT);
    const y = podiumH + 3 + L / 2;
    const x = signSide * (wide / 2 - 4);
    const z = out + 1.6 + D / 2;
    for (const s of [-1, 1]) {
      const face = signMesh(pick, L, D);
      face.rotation.set(0, (s * Math.PI) / 2, Math.PI / 2, 'YXZ');
      face.position.set(x + s * 0.62, y, z);
      front.add(face);
    }
    front.add(
      new THREE.Mesh(
        merge([
          [bx(1.1, L + 1, D + 1, x, y - L / 2 - 0.5, z), 0x101215],
          [bx(0.4, 0.4, 2.4, x, y + L * 0.3, out + 1), 0x2a2c30],
          [bx(0.4, 0.4, 2.4, x, y - L * 0.3, out + 1), 0x2a2c30],
        ]),
        vcMat(0.6, 0.4, 'frame')
      )
    );
  }
  g.add(front);
}

function buildBarn(g: THREE.Group, w: number, h: number, d: number) {
  const wallH = h * 0.65;
  const roofH = h * 0.45;
  const parts: Part[] = [
    [bx(w, wallH, d, 0, 0, 0), 0x5c1515],
    [bx(2.2, wallH, 2.2, -w / 2, 0, -d / 2), 0x7d7466],
    [bx(2.2, wallH, 2.2, w / 2, 0, -d / 2), 0x7d7466],
    [bx(2.2, wallH, 2.2, -w / 2, 0, d / 2), 0x7d7466],
    [bx(2.2, wallH, 2.2, w / 2, 0, d / 2), 0x7d7466],
    [bx(w * 0.36, wallH * 0.72, 1.2, 0, 0, d / 2 + 0.5), 0x3d0d0d],
    [bx(w * 0.38, 1.4, 1.6, 0, wallH * 0.72, d / 2 + 0.5), 0x7d7466],
    [bx(1.4, wallH * 0.72, 1.6, -w * 0.18, 0, d / 2 + 0.5), 0x7d7466],
    [bx(1.4, wallH * 0.72, 1.6, w * 0.18, 0, d / 2 + 0.5), 0x7d7466],
    [bx(1.4, wallH * 0.72, 1.6, 0, 0, d / 2 + 0.5), 0x7d7466],
  ];
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-w / 2 - 3, wallH);
  roofShape.lineTo(0, wallH + roofH);
  roofShape.lineTo(w / 2 + 3, wallH);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: d + 4, bevelEnabled: false }).translate(0, 0, -(d + 4) / 2);
  parts.push([roofGeo, 0x3b3532]);
  g.add(new THREE.Mesh(merge(parts), vcMat(0.84, 0.1, 'barn')));
}

function buildSilo(g: THREE.Group, r: number, h: number) {
  const parts: Part[] = [
    [cyl(r, r * 1.04, h * 0.85, 18), 0xa8b0b8],
    [cyl(r * 1.03, r * 1.03, 0.9, 18, 0, h * 0.2), 0x646b73],
    [cyl(r * 1.03, r * 1.03, 0.9, 18, 0, h * 0.45), 0x646b73],
    [cyl(r * 1.03, r * 1.03, 0.9, 18, 0, h * 0.7), 0x646b73],
    [new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, h * 0.85, 0), 0x7f8892],
    [bx(2.2, h * 0.82, 1.4, r + 0.5, 0, 0), 0x373c42],
  ];
  g.add(new THREE.Mesh(merge(parts), vcMat(0.5, 0.55, 'silo')));
}

function buildOverpassPillar(g: THREE.Group, w: number, h: number, d: number) {
  const parts: Part[] = [
    [bx(w * 0.65, h, d * 0.65, 0, 0, 0), 0x868a90],
    [bx(w * 1.25, 8, d * 1.25, 0, h - 8, 0), 0x6c7178],
    [bx(w * 1.35, 3, d * 1.35, 0, h, 0), 0x3c4148],
    [bx(w * 0.7, 6, d * 0.7, 0, 2, 0), 0xeab308],
  ];
  g.add(new THREE.Mesh(merge(parts), vcMat(0.85, 0.15, 'overpass')));
  const sign = new THREE.Mesh(cachedGeo('hw_sign', () => new THREE.PlaneGeometry(34, 8.5)), signMat('OTOYOL', '#22d3ee', 1.1, 2.8));
  sign.position.set(0, h - 3, d * 0.65 + 1.2);
  g.add(sign);
}

function buildContainer(g: THREE.Group, w: number, h: number, d: number, color: number) {
  const pbr = realisticAssets.bundle.pbr.metal;
  const key = `cont_${color}`;
  let mat = facadeMatCache.get(`${texStyle()}_${key}`);
  if (!mat) {
    mat = isPixel()
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true })
      : new THREE.MeshStandardMaterial({
          // The photo of sheet metal is dark: lifted, so a red box is red and not brown
          color: new THREE.Color(color).multiplyScalar(pbr.map ? 2.8 : 1),
          map: pbr.map ?? undefined,
          normalMap: pbr.normal ?? undefined,
          roughness: 0.6,
          metalness: 0.2,
        });
    facadeMatCache.set(`${texStyle()}_${key}`, mat);
  }
  // Stack the container as real 8.6-unit-high boxes
  const unitH = 13;
  const levels = Math.max(1, Math.round(h / unitH));
  for (let i = 0; i < levels; i++) {
    const box = new THREE.Mesh(
      cachedGeo(`contbox_${w}_${d}`, () => worldUVBox(w - 0.4, unitH - 0.5, d - 0.4, 24, 24).translate(0, (unitH - 0.5) / 2, 0)),
      i % 2 === 0 ? mat : facadeMatCache.get(`${texStyle()}_${key}`)!
    );
    box.position.y = i * unitH;
    box.rotation.y = i % 2 ? 0.03 : -0.02;
    g.add(box);
  }
  const ribs: Part[] = [];
  for (let i = 0; i < levels; i++) {
    for (let x = -w / 2 + 2; x <= w / 2 - 2; x += 3.2) {
      ribs.push([bx(0.9, unitH - 1.2, d + 0.2, x, i * unitH + 0.3, 0), new THREE.Color(color).multiplyScalar(0.7).getHex()]);
    }
    ribs.push([bx(0.6, unitH - 1, d * 0.9, w / 2 + 0.1, i * unitH + 0.3, 0), 0x3b3f44]);
  }
  g.add(new THREE.Mesh(merge(ribs), vcMat(0.6, 0.45, 'ribs')));
}

function buildGasStation(g: THREE.Group, w: number, h: number, d: number) {
  const shop = new THREE.Mesh(
    cachedGeo(`gasshop_${w}_${d}_${h}`, () => facadeBox(w, h, d, FACADE_TILE_W, h, 0.5).translate(0, h / 2, 0)),
    facadeMat('storefront', 1)
  );
  g.add(shop);
  const canopyZ = d / 2 + 26;
  const canopy = new THREE.Mesh(
    merge([
      [bx(w + 22, 4.6, 46, 0, 24, canopyZ), 0x3b4048],
      [bx(3.2, 24, 3.2, -w * 0.38, 0, canopyZ + 12), 0x2d3238],
      [bx(3.2, 24, 3.2, w * 0.38, 0, canopyZ + 12), 0x2d3238],
      [bx(3.2, 24, 3.2, -w * 0.38, 0, canopyZ - 12), 0x2d3238],
      [bx(3.2, 24, 3.2, w * 0.38, 0, canopyZ - 12), 0x2d3238],
      [bx(w + 6, 2, d + 6, 0, h, 0), 0x22262d],
    ]),
    vcMat(0.62, 0.3, 'gas')
  );
  g.add(canopy);
  // Neon trim band + under-canopy downlights
  const trim = new THREE.Mesh(bx(w + 22.4, 1.6, 46.4, 0, 27.2, canopyZ), nightGlow(0xff2b5e, 1.6, 4.2, 'gastrim'));
  g.add(trim);
  const lights: Part[] = [];
  for (let x = -w * 0.4; x <= w * 0.4; x += w * 0.2) for (const z of [-14, 0, 14]) lights.push([bx(4, 0.3, 4, x, 23.6, canopyZ + z), 0xffffff]);
  const lm = glow(0xffffff, 1, 'canopylights');
  if (!lm.vertexColors) {
    lm.vertexColors = true;
    registerNightReactive(lm, 'colorScale', 1.4, 4.0);
  }
  g.add(new THREE.Mesh(merge(lights), lm));
  const poolM = additive(getLightPoolTexture(), 0xfff3dd, 0.5, 'gaspool');
  if (!(poolM as unknown as { _reg?: boolean })._reg) {
    registerNightReactive(poolM, 'opacity', 0, 0.42);
    (poolM as unknown as { _reg?: boolean })._reg = true;
  }
  const pool = new THREE.Mesh(UNIT_PLANE(), poolM);
  pool.scale.set(w + 40, 1, 70);
  pool.position.set(0, 0.35, canopyZ);
  pool.renderOrder = 3;
  g.add(pool);
  // Price sign pylon
  const sign = new THREE.Mesh(cachedGeo('petrol_sign', () => new THREE.PlaneGeometry(20, 5)), signMat('PETROL', '#ff2b5e', 1.1, 2.8));
  sign.position.set(-w / 2 - 6, 32, canopyZ + 26);
  sign.rotation.y = Math.PI / 2;
  const pylon = new THREE.Mesh(bx(1.6, 30, 1.6, -w / 2 - 6, 0, canopyZ + 26), std(0x30343a, 0.5, 0.5));
  g.add(pylon, sign);
  // Three flags towards the road
  const poles: Part[] = [];
  ['#a3262b', '#24466e', '#a3262b'].forEach((col, i) => {
    const x = w / 2 + 8 + i * 9;
    poles.push([cyl(0.28, 0.4, 44, 8, x, 0, canopyZ + 26), 0xb4b8bd], [new THREE.SphereGeometry(0.7, 8, 6).translate(x, 44.4, canopyZ + 26), 0xc9a24a]);
    const f = flagMesh(col);
    f.position.set(x + 0.35, 43, canopyZ + 26);
    g.add(f);
  });
  g.add(new THREE.Mesh(merge(poles), vcMat(0.35, 0.8, 'poles')));
}

// ─────────────────────────────────────────────────────────────────────────────
// Rubble left after a building collapses
// ─────────────────────────────────────────────────────────────────────────────
export function buildRubbleMesh(b: BuildingRect): THREE.Group {
  const g = new THREE.Group();
  const rnd = mulberry32(Math.floor(b.x * 3 + b.y * 11));
  const parts: Part[] = [];
  const n = Math.min(40, Math.floor((b.halfW * b.halfH) / 30));
  const cols = b.isContainer ? [b.containerColor ?? 0x8b1a1a, 0x3a3d42] : [0x6f6a63, 0x8a847b, 0x4d4a46, 0x9e978c, 0x3a3836];
  for (let i = 0; i < n; i++) {
    const s = 3 + rnd() * 8;
    const geo = new THREE.BoxGeometry(s * (0.6 + rnd()), s * (0.3 + rnd() * 0.5), s * (0.6 + rnd()));
    geo.rotateY(rnd() * Math.PI);
    geo.rotateX((rnd() - 0.5) * 0.8);
    const px = (rnd() - 0.5) * b.halfW * 1.8;
    const pz = (rnd() - 0.5) * b.halfH * 1.8;
    const dist = Math.hypot(px / b.halfW, pz / b.halfH);
    geo.translate(px, s * 0.2 + (1 - Math.min(1, dist)) * 4, pz);
    parts.push([geo, cols[Math.floor(rnd() * cols.length)]]);
  }
  // Twisted rebar
  for (let i = 0; i < 8; i++) {
    const geo = new THREE.CylinderGeometry(0.25, 0.25, 6 + rnd() * 8, 4);
    geo.rotateZ((rnd() - 0.5) * 1.6);
    geo.rotateX((rnd() - 0.5) * 1.2);
    geo.translate((rnd() - 0.5) * b.halfW, 4, (rnd() - 0.5) * b.halfH);
    parts.push([geo, 0x5a3a22]);
  }
  const m = new THREE.Mesh(merge(parts), vcMat(0.95, 0.05, 'rubble'));
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  g.position.set(b.x, groundHeightAt(b.x, b.y), b.y);
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────
// Trees
// ─────────────────────────────────────────────────────────────────────────────
function noisyBlob(r: number, seed: number, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const rnd = mulberry32(seed);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const offsets = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(2)}_${pos.getY(i).toFixed(2)}_${pos.getZ(i).toFixed(2)}`;
    let o = offsets.get(key);
    if (o === undefined) {
      o = 0.78 + rnd() * 0.4;
      offsets.set(key, o);
    }
    pos.setXYZ(i, pos.getX(i) * o, pos.getY(i) * o * 0.9, pos.getZ(i) * o);
  }
  g.computeVertexNormals();
  return g;
}

function treeGeo(kind: 'oak' | 'pine', variant: number): THREE.BufferGeometry {
  return cachedGeo(`tree_${kind}_${variant}_${isPixel()}`, () => {
    const det = isPixel() ? 0 : 1;
    const parts: Part[] = [];
    const leafCols = kind === 'pine' ? [0x142b1c, 0x1a3322, 0x1e3826] : [0x21361c, 0x2d3d1f, 0x3b3520, 0x24331d];
    if (kind === 'pine') {
      parts.push([cyl(1.0, 1.7, 12, 8), 0x4a3221]);
      for (let i = 0; i < 4; i++) {
        const cone = new THREE.ConeGeometry(9.6 - i * 2.1, 10, isPixel() ? 6 : 10);
        cone.translate(0, 13 + i * 6.2, 0);
        parts.push([cone, leafCols[(i + variant) % leafCols.length]]);
      }
    } else {
      parts.push([cyl(1.3, 2.2, 14, 8), 0x5a3b26]);
      const br1 = new THREE.CylinderGeometry(0.5, 0.9, 8, 6);
      br1.rotateZ(0.7);
      br1.translate(-2.5, 13, 0);
      const br2 = new THREE.CylinderGeometry(0.5, 0.9, 8, 6);
      br2.rotateZ(-0.7);
      br2.translate(2.5, 12.5, 1);
      parts.push([br1, 0x5a3b26], [br2, 0x5a3b26]);
      const blobs: [number, number, number, number][] = [
        [0, 19, 0, 8.2],
        [5, 17, 2, 6.0],
        [-5, 18, -1.5, 6.4],
        [1, 23, -2.5, 5.6],
        [-2, 16, 4, 5.2],
      ];
      blobs.forEach(([x, y, z, r], i) => {
        const bl = noisyBlob(r, variant * 31 + i, det);
        bl.translate(x, y, z);
        parts.push([bl, leafCols[(i + variant) % leafCols.length]]);
      });
    }
    return merge(parts);
  });
}

export function buildTreeMesh(x: number, y: number, kind: 'oak' | 'pine', scale = 1, groundY = 0): THREE.Group {
  const g = new THREE.Group();
  const variant = Math.abs(Math.floor(x * 7 + y * 3)) % 3;
  let m = cityTree(kind, variant);
  if (!m) {
    m = new THREE.Mesh(treeGeo(kind, variant), vcMat(0.9, 0, 'tree'));
    m.receiveShadow = true;
  }
  g.add(m);
  g.scale.setScalar(scale);
  g.rotation.y = x * 0.37 + y * 0.61;
  g.position.set(x, groundY, y);
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────
// Street lamps & traffic lights
// ─────────────────────────────────────────────────────────────────────────────
function lampGeo() {
  return cachedGeo('lamp', () => merge(lampPole().map((g, i): Part => [g, i > 2 ? 0x24272c : 0x33383e])));
}
const lampMetal = () => vcMat(0.45, 0.6, 'lamp');

/** All standing lamps of the city. */
export function buildStreetLamps(): StreetLamps {
  return new StreetLamps(lampGeo(), lampMetal(), nightGlow(0xffffff, 0.2, 1.15, 'lampbulb'));
}

/** One lamp torn off its footing: dark, and free to tumble. */
export function buildFallenLamp(x: number, y: number, rot: number, groundY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(lampGeo(), lampMetal()));
  g.position.set(x, groundY, y);
  g.rotation.y = rot;
  return g;
}

export interface TrafficLightRig {
  group: THREE.Group;
  redLamp: THREE.Mesh;
  yellowLamp: THREE.Mesh;
  greenLamp: THREE.Mesh;
}

export const signalMats = {
  redOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1a).multiplyScalar(4) }),
  redOff: new THREE.MeshStandardMaterial({ color: 0x2a0806, roughness: 0.3 }),
  yellowOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb01a).multiplyScalar(4) }),
  yellowOff: new THREE.MeshStandardMaterial({ color: 0x2a1c04, roughness: 0.3 }),
  greenOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1aff6a).multiplyScalar(3.5) }),
  greenOff: new THREE.MeshStandardMaterial({ color: 0x04220e, roughness: 0.3 }),
};

export function buildTrafficLightRig(x: number, y: number, rot: number, groundY = 0): TrafficLightRig {
  const group = new THREE.Group();
  const frame = new THREE.Mesh(
    cachedGeo(`tlframe_${isPixel()}`, () =>
      merge([
        [cyl(1.3, 1.7, 2, 10), 0x1f2328],
        [cyl(0.75, 0.95, 32, 10, 0, 2), 0x2a2e34],
        [bx(20, 1.1, 1.1, 10, 32, 0), 0x2a2e34],
        [bx(3.6, 10.5, 3.2, 17.5, 22.5, 0), 0x16181c],
        [bx(1.2, 10, 3.4, 15.4, 22.6, 0), 0x0c0d0f],
        // Visors
        [bx(1.6, 0.35, 3.0, 19.4, 31.0, 0), 0x16181c],
        [bx(1.6, 0.35, 3.0, 19.4, 27.6, 0), 0x16181c],
        [bx(1.6, 0.35, 3.0, 19.4, 24.2, 0), 0x16181c],
        // Pedestrian signal on the pole
        [bx(2.4, 4, 2.4, 1.6, 11, 0), 0x16181c],
      ])
    ),
    vcMat(0.5, 0.5, 'tl')
  );
  frame.castShadow = true;
  group.add(frame);
  const lensGeo = cachedGeo('tl_lens', () => new THREE.CylinderGeometry(1.15, 1.15, 0.5, 14).rotateZ(Math.PI / 2));
  const redLamp = new THREE.Mesh(lensGeo, signalMats.redOff);
  redLamp.position.set(19.4, 29.8, 0);
  const yellowLamp = new THREE.Mesh(lensGeo, signalMats.yellowOff);
  yellowLamp.position.set(19.4, 26.4, 0);
  const greenLamp = new THREE.Mesh(lensGeo, signalMats.greenOff);
  greenLamp.position.set(19.4, 23.0, 0);
  group.add(redLamp, yellowLamp, greenLamp);
  group.position.set(x, groundY, y);
  group.rotation.y = rot;
  return { group, redLamp, yellowLamp, greenLamp };
}

// ─────────────────────────────────────────────────────────────────────────────
// Smashable street furniture
// ─────────────────────────────────────────────────────────────────────────────
function propGeo(kind: SmashPropKind, accent: number): THREE.BufferGeometry {
  return cachedGeo(`prop_${kind}_${accent}_${isPixel()}`, () => {
    const p: Part[] = [];
    switch (kind) {
      case 'cone': {
        p.push([bx(4.6, 0.7, 4.6), 0x1a1a1a]);
        const c = new THREE.ConeGeometry(1.9, 6.6, 14);
        c.translate(0, 4.0, 0);
        p.push([c, 0xff6a13]);
        p.push([cyl(1.25, 1.45, 1.0, 14, 0, 3.4), 0xf5f5f5]);
        p.push([cyl(0.75, 0.95, 0.8, 14, 0, 5.2), 0xf5f5f5]);
        break;
      }
      case 'bench': {
        for (let i = 0; i < 4; i++) p.push([bx(14, 0.5, 1.0, 0, 3.2, -1.6 + i * 1.1), 0x8b5a2b]);
        for (let i = 0; i < 3; i++) p.push([bx(14, 0.9, 0.4, 0, 4.6 + i * 1.2, -2.4), 0x8b5a2b]);
        for (const sx of [-5.6, 5.6]) {
          p.push([bx(0.7, 3.2, 4.4, sx, 0, 0), 0x22262b]);
          p.push([bx(0.7, 4.4, 0.7, sx, 3.2, -2.4), 0x22262b]);
          p.push([bx(0.6, 0.5, 4.0, sx, 5.0, 0), 0x22262b]);
        }
        break;
      }
      case 'cafe_table': {
        p.push([cyl(2.4, 2.6, 0.4, 16), 0x2a2d31]);
        p.push([cyl(0.35, 0.35, 5.2, 8, 0, 0.4), 0x9ba1a7]);
        p.push([cyl(4.2, 4.2, 0.4, 20, 0, 5.4), 0xf1ede6]);
        p.push([cyl(0.25, 0.25, 9, 6, 0, 5.8), 0xc8ccd1]);
        const um = new THREE.ConeGeometry(9.2, 3.4, isPixel() ? 8 : 16, 1, true);
        um.translate(0, 15.6, 0);
        p.push([um, accent]);
        const fringe = new THREE.CylinderGeometry(9.2, 9.2, 0.9, isPixel() ? 8 : 16, 1, true);
        fringe.translate(0, 13.5, 0);
        p.push([fringe, new THREE.Color(accent).multiplyScalar(0.75).getHex()]);
        // Two chairs
        for (const sx of [-5.2, 5.2]) {
          p.push([bx(3, 0.4, 3, sx, 3.0, 0), 0x3a3f45]);
          p.push([bx(0.4, 3.2, 3, sx + Math.sign(sx) * 1.4, 3.2, 0), 0x3a3f45]);
          for (const lz of [-1.2, 1.2]) p.push([bx(0.3, 3, 0.3, sx, 0, lz), 0x2a2d31]);
        }
        break;
      }
      case 'kiosk': {
        p.push([bx(14, 12, 10, 0, 0, 0), 0x24384a]);
        p.push([bx(15, 1.2, 11, 0, 12, 0), 0x1a2633]);
        p.push([bx(16.5, 0.6, 13, 0, 13.4, 1.2), 0xc0262d]);
        p.push([bx(12, 3, 0.5, 0, 9.0, 5.2), 0xf2f2f2]);
        for (let i = 0; i < 6; i++) p.push([bx(1.6, 2.2, 1.6, -5 + i * 2, 3.5, 5.6), [0xe63946, 0xffbe0b, 0x3a86ff, 0x2a9d8f][i % 4]]);
        break;
      }
      case 'planter': {
        // A concrete tub nobody waters: dry grass, a few stalks still green, and what people threw into it
        const dice = mulberry32(77);
        p.push([bx(11, 0.5, 5.4), 0x33342f], [bx(11.4, 3.2, 5.8, 0, 0.5, 0), 0x6f6e68], [bx(11.9, 0.6, 6.3, 0, 3.3, 0), 0x7c7a73], [bx(10.4, 0.2, 4.8, 0, 3.8, 0), 0x1d1712]);
        for (let i = 0; i < 64; i++) {
          const h = 1.8 + dice() * 3.4;
          const blade = new THREE.CylinderGeometry(0, 0.16 + dice() * 0.12, h, 3, 1, true).translate(0, h / 2, 0);
          blade.rotateZ((dice() - 0.5) * 1.5).rotateX((dice() - 0.5) * 1.1);
          blade.translate((dice() - 0.5) * 9.4, 3.8, (dice() - 0.5) * 3.8);
          p.push([blade, [0x4d4a26, 0x5f5530, 0x2f3b1f, 0x3d4524, 0x6b5b36][i % 5]]);
        }
        p.push([cyl(0.42, 0.42, 1.5, 7, 3.6, 3.9, 1.9), 0x7a1a18], [bx(1.5, 0.9, 1.1, -3.9, 3.9, 1.8), 0x8d8876]);
        break;
      }
      case 'dumpster': {
        p.push([bx(14, 8, 9), 0x1f5f35]);
        const lid = new THREE.BoxGeometry(14.4, 0.8, 9.6);
        lid.rotateX(-0.12);
        lid.translate(0, 8.6, 0);
        p.push([lid, 0x174a29]);
        for (const sx of [-5.5, 5.5]) for (const sz of [-3.5, 3.5]) p.push([cyl(0.8, 0.8, 0.8, 8, sx, 0, sz), 0x111111]);
        p.push([bx(12, 0.8, 0.3, 0, 6.4, 4.6), 0x174a29]);
        break;
      }
      case 'mailbox': {
        p.push([bx(1.4, 4, 1.4), 0x22262b]);
        p.push([bx(4.6, 5.2, 4.0, 0, 4, 0), 0x1f4ed8]);
        const top = new THREE.CylinderGeometry(2.0, 2.0, 4.6, 12, 1, false, 0, Math.PI);
        top.rotateZ(Math.PI / 2);
        top.rotateY(Math.PI / 2);
        top.translate(0, 9.2, 0);
        p.push([top, 0x1f4ed8]);
        p.push([bx(2.6, 0.4, 0.2, 0, 7.6, 2.05), 0x0a0a0a]);
        break;
      }
      case 'barrier': {
        for (let i = 0; i < 5; i++) p.push([bx(3.6, 3, 1.6, -7.2 + i * 3.6, 4.4, 0), i % 2 ? 0xf5f5f5 : 0xe11d2a]);
        for (const sx of [-7, 7]) {
          p.push([bx(1.0, 4.4, 1.0, sx, 0, 0), 0x2a2d31]);
          p.push([bx(1.2, 0.6, 5, sx, 0, 0), 0x2a2d31]);
        }
        p.push([cyl(0.5, 0.5, 0.6, 8, -7, 7.6, 0), 0xffb01a]);
        break;
      }
      case 'trash_can':
        p.push([cyl(2.3, 2.0, 5.4, 12), 0x5b6168]);
        p.push([cyl(2.5, 2.5, 0.5, 12, 0, 5.4), 0x4a4f55]);
        break;
      case 'trash_bag':
        p.push([new THREE.SphereGeometry(2.1, 8, 6).scale(1, 0.8, 1).translate(0, 1.6, 0), 0x141414]);
        break;
      case 'tyre':
        p.push([new THREE.TorusGeometry(1.5, 0.6, 6, 14).rotateX(Math.PI / 2).translate(0, 0.6, 0), 0x161616]);
        break;
      case 'utility_box':
        p.push([bx(6, 7, 3.2, 0, 0, 0), 0x6f7a6c]);
        break;
      case 'crate':
        p.push([bx(4.2, 3.6, 4.2), 0x8b6a3e]);
        break;
      case 'cement_bag':
        p.push([bx(3.4, 0.9, 2.2), 0xb8b1a2]);
        break;
      case 'fence':
        for (const sx of [-18, 0, 18]) p.push([bx(1.4, 8.5, 1.4, sx, 0, 0), 0x6b4a2b]);
        p.push([bx(40, 1.2, 0.8, 0, 3.0, 0), 0x8c6239]);
        p.push([bx(40, 1.2, 0.8, 0, 6.4, 0), 0x8c6239]);
        break;
      case 'hay_bale': {
        const bale = new THREE.CylinderGeometry(4.4, 4.4, 7.2, 14);
        bale.rotateZ(Math.PI / 2);
        bale.translate(0, 4.4, 0);
        p.push([bale, 0xd4a438]);
        break;
      }
      case 'bus_stop': {
        p.push([bx(22, 0.8, 10, 0, 16, 0), 0x2a2f36]);
        for (const sx of [-10, 10]) p.push([bx(0.8, 16, 0.8, sx, 0, -4), 0x3a3f46]);
        p.push([bx(14, 0.8, 3, -1, 3.4, -2.6), 0x8b5a2b]);
        p.push([bx(1.6, 13, 8, 10.4, 1, 0), 0x2a2f36]);
        break;
      }
    }
    return merge(p);
  });
}

const REAL_PROP: Partial<Record<SmashPropKind, PropModel>> = {
  trash_can: 'trashCan',
  trash_bag: 'trashBag',
  tyre: 'tyre',
  utility_box: 'utilityBox',
  crate: 'crate',
  cement_bag: 'cementBag',
};

export function buildSmashPropMesh(kind: SmashPropKind, x: number, y: number, rot: number, accentColor?: number, groundY = 0): THREE.Group {
  const realKind = REAL_PROP[kind];
  if (realKind && !isPixel()) {
    // Real photoscanned prop (Poly Haven, CC0)
    const real = realisticAssets.createProp(realKind);
    if (real) {
      real.position.set(x, groundY, y);
      real.rotation.y = rot;
      return real;
    }
  }
  const g = new THREE.Group();
  const m = new THREE.Mesh(propGeo(kind, accentColor ?? 0xe11d48), vcMat(0.7, 0.15, 'prop'));
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  if (kind === 'bus_stop') {
    const back = new THREE.Mesh(cachedGeo('bs_glass', () => new THREE.BoxGeometry(19, 13, 0.4).translate(0, 8.5, -4.2)), glass(0x335566, 'busstop'));
    g.add(back);
    const ad = new THREE.Mesh(cachedGeo('bs_ad', () => new THREE.PlaneGeometry(6.8, 11).rotateY(-Math.PI / 2).translate(9.55, 7.5, 0)), signMat('OTOBÜS', '#22e1ff', 1.0, 2.2));
    g.add(ad);
  }
  if (kind === 'kiosk') {
    const lit = new THREE.Mesh(cachedGeo('kiosk_lit', () => new THREE.PlaneGeometry(11, 5).translate(0, 7.5, 5.05)), nightGlow(0xffe6a8, 0.9, 2.6, 'kiosk'));
    g.add(lit);
  }
  g.position.set(x, groundY, y);
  g.rotation.y = rot;
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────
// Ramps, hydrants, barrels, pumps, pickups
// ─────────────────────────────────────────────────────────────────────────────
export function buildHydrantMesh(x: number, y: number, groundY = 0): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    cachedGeo(`hydrant_${isPixel()}`, () => {
      const nozzle = new THREE.CylinderGeometry(0.8, 0.8, 5.4, 10);
      nozzle.rotateZ(Math.PI / 2);
      nozzle.translate(0, 5.2, 0);
      const cap = new THREE.SphereGeometry(1.9, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      cap.translate(0, 7.4, 0);
      return merge([
        [cyl(2.4, 2.6, 0.8, 14), 0xa01818],
        [cyl(1.8, 2.0, 6.6, 14, 0, 0.8), 0xc81e1e],
        [nozzle, 0xd8d8d8],
        [cap, 0xc81e1e],
        [cyl(0.6, 0.6, 1.0, 8, 0, 8.8), 0xd8d8d8],
      ]);
    }),
    vcMat(0.4, 0.35, 'hydrant')
  );
  m.castShadow = true;
  g.add(m);
  g.position.set(x, groundY, y);
  return g;
}

export function buildBarrelMesh(x: number, y: number, isGasPump = false, groundY = 0): THREE.Group {
  if (!isGasPump && !isPixel()) {
    // Real photoscanned steel drum (Poly Haven, CC0) at true 0.9 m height
    const real = realisticAssets.createProp('barrel');
    if (real) {
      real.position.set(x, groundY, y);
      real.rotation.y = (x * 0.37 + y * 0.11) % (Math.PI * 2);
      return real;
    }
  }
  const g = new THREE.Group();
  if (isGasPump) {
    const m = new THREE.Mesh(
      cachedGeo('pump', () =>
        merge([
          [bx(9, 1.2, 6.5), 0x9aa0a6],
          [bx(7, 13, 4.6, 0, 1.2, 0), 0xe5e7eb],
          [bx(7.4, 1.6, 5.0, 0, 14.2, 0), 0xd81b3c],
          [bx(1.4, 5, 1.4, 4.2, 5, 1.6), 0x1a1a1a],
          [bx(0.4, 0.4, 3.2, 4.2, 7.2, 3.0), 0x1a1a1a],
        ])
      ),
      vcMat(0.45, 0.3, 'pump')
    );
    const screen = new THREE.Mesh(cachedGeo('pump_screen', () => new THREE.PlaneGeometry(4.6, 3).translate(0, 10.6, 2.32)), nightGlow(0x9effb0, 1.0, 2.4, 'pumpscreen'));
    g.add(m, screen);
  } else {
    const m = new THREE.Mesh(
      cachedGeo(`barrel_${isPixel()}`, () =>
        merge([
          [cyl(3.8, 3.8, 10.4, 16), 0xc0261b],
          [cyl(3.95, 3.95, 0.6, 16, 0, 2.6), 0x8a1a12],
          [cyl(3.95, 3.95, 0.6, 16, 0, 7.2), 0x8a1a12],
          [cyl(3.3, 3.3, 0.25, 16, 0, 10.4), 0x6e140e],
          [bx(5.4, 2.6, 0.1, 0, 4.2, 3.8), 0xf4c20d],
        ])
      ),
      vcMat(0.45, 0.4, 'barrel')
    );
    g.add(m);
  }
  setShadows(g, true, false);
  g.position.set(x, groundY, y);
  return g;
}

export function buildFountainMesh(x: number, y: number, groundY = 0): THREE.Group {
  const g = new THREE.Group();
  // Real PBR weathered concrete fountain (never flat untextured white stone!)
  const stone = new THREE.Mesh(
    cachedGeo(`fountain_pbr`, () =>
      merge([
        [cyl(21, 23, 4.2, 28), 0x7a7670],
        [cyl(3.4, 4.6, 11, 16), 0x6b6761],
        [cyl(8.6, 3.2, 2.4, 20, 0, 10.5), 0x75706a],
        [cyl(1.4, 2.2, 5, 10, 0, 12.9), 0x66625c],
      ])
    ),
    surfaceMat('industrial')
  );
  stone.castShadow = true;
  stone.receiveShadow = true;
  const water = new THREE.Mesh(
    cachedGeo('fountain_water', () => new THREE.CylinderGeometry(19.2, 19.2, 0.3, 28).translate(0, 3.6, 0)),
    std(0x2b1014, 0.08, 0.25, { transparent: true, opacity: 0.88, emissive: 0x3b070a, emissiveIntensity: 0.45 }, 'water')
  );
  g.add(stone, water);
  g.position.set(x, groundY, y);
  return g;
}

// ─────────────────────────────────────────────────────────────────────────────
// Crazy-Taxi checkpoint gate: twin pylons, holographic ring, sky beam
// ─────────────────────────────────────────────────────────────────────────────
export function buildSkyBirds(): THREE.Group | null {
  return null;
}
