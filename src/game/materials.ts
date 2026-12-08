// Style-aware material & geometry factory with caching.
// Realistic → PBR (MeshStandard / MeshPhysical clearcoat), Pixel → flat-shaded retro materials.
import * as THREE from 'three';
import { GraphicsStyle } from './settings';

let style: GraphicsStyle = 'realistic';
export function setRenderStyle(s: GraphicsStyle) {
  style = s;
}
export function getRenderStyle(): GraphicsStyle {
  return style;
}
export const isPixel = () => style === 'pixel';

const matCache = new Map<string, THREE.Material>();
const geoCache = new Map<string, THREE.BufferGeometry>();

export function clearMaterialCache() {
  matCache.clear();
  reactive.length = 0;
}

export function cachedGeo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  const g = geoCache.get(key);
  if (g) return g as T;
  const ng = make();
  geoCache.set(key, ng);
  return ng;
}

function cachedMat<T extends THREE.Material>(key: string, make: () => T): T {
  const k = `${style}|${key}`;
  const m = matCache.get(k);
  if (m) return m as T;
  const nm = make();
  matCache.set(k, nm);
  return nm;
}

// ── Night-reactive materials (lit windows, lamp bulbs, light pools) ──
interface Reactive {
  mat: THREE.Material;
  prop: 'emissiveIntensity' | 'opacity' | 'colorScale';
  day: number;
  night: number;
  base?: THREE.Color;
}
const reactive: Reactive[] = [];
let nightFactor = 1;

export function registerNightReactive(mat: THREE.Material, prop: Reactive['prop'], day: number, night: number) {
  const r: Reactive = { mat, prop, day, night };
  if (prop === 'colorScale') r.base = (mat as THREE.MeshBasicMaterial).color.clone();
  reactive.push(r);
  applyReactive(r);
}

function applyReactive(r: Reactive) {
  const v = r.day + (r.night - r.day) * nightFactor;
  if (r.prop === 'emissiveIntensity') (r.mat as THREE.MeshStandardMaterial).emissiveIntensity = v;
  else if (r.prop === 'opacity') (r.mat as THREE.MeshBasicMaterial).opacity = v;
  else if (r.base) (r.mat as THREE.MeshBasicMaterial).color.copy(r.base).multiplyScalar(v);
}

export function setNightFactor(f: number) {
  nightFactor = f;
  for (const r of reactive) applyReactive(r);
}
export function getNightFactor() {
  return nightFactor;
}

// ── Basic factories ──
export function std(
  color: number,
  roughness = 0.7,
  metalness = 0,
  extra: THREE.MeshStandardMaterialParameters = {},
  key = ''
): THREE.MeshStandardMaterial {
  return cachedMat(`std_${color}_${roughness}_${metalness}_${key}`, () => {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: style === 'pixel' ? Math.max(0.6, roughness) : roughness,
      metalness: style === 'pixel' ? Math.min(0.3, metalness) : metalness,
      flatShading: style === 'pixel',
      ...extra,
    });
    return m;
  });
}

/** Glossy car paint: clearcoat physical material in realistic mode. */
export function paint(color: number | string, key = ''): THREE.MeshStandardMaterial {
  const c = new THREE.Color(color);
  return cachedMat(`paint_${c.getHexString()}_${key}`, () => {
    if (style === 'pixel') {
      return new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.15, flatShading: true });
    }
    return new THREE.MeshPhysicalMaterial({
      color: c,
      metalness: 0.55,
      roughness: 0.32,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
  });
}

/** Self-illuminated HDR material (feeds the bloom pass). */
export function glow(color: number, intensity = 3, key = ''): THREE.MeshBasicMaterial {
  return cachedMat(`glow_${color}_${intensity}_${key}`, () => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
    return m;
  });
}

/** Glow material that brightens at night (lamp bulbs, signs). */
export function nightGlow(color: number, day: number, night: number, key = ''): THREE.MeshBasicMaterial {
  return cachedMat(`nglow_${color}_${day}_${night}_${key}`, () => {
    const m = new THREE.MeshBasicMaterial({ color });
    registerNightReactive(m, 'colorScale', day, night);
    return m;
  });
}

export function glass(tint = 0x0d1520, key = ''): THREE.MeshStandardMaterial {
  return cachedMat(`glass_${tint}_${key}`, () => {
    if (style === 'pixel') return new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.3, metalness: 0.4, flatShading: true });
    return new THREE.MeshStandardMaterial({
      color: tint,
      roughness: 0.04,
      metalness: 0.9,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 1.6,
    });
  });
}

/** Unlit additive sprite material for fake volumetric light (beams, pools). */
export function additive(map: THREE.Texture, color: number, opacity: number, key = ''): THREE.MeshBasicMaterial {
  return cachedMat(`add_${color}_${opacity}_${key}`, () => {
    return new THREE.MeshBasicMaterial({
      map,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
  });
}

export function shadowBlob(opacity = 0.45): THREE.MeshBasicMaterial {
  return cachedMat(`blob_${opacity}`, () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity, depthWrite: false });
  });
}

/** Enables shadow casting/receiving on an object tree. */
export function setShadows(obj: THREE.Object3D, cast: boolean, receive: boolean) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const mat = m.material as THREE.Material;
      const isFx = mat && ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial || mat.transparent);
      m.castShadow = cast && !isFx;
      m.receiveShadow = receive && !isFx;
    }
  });
}

/** Frees GPU geometry of a streamed-out object, keeping shared (cached) geometry alive. */
export function disposeUncached(obj: THREE.Object3D) {
  const shared = new Set(geoCache.values());
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !shared.has(m.geometry) && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh) {
      m.geometry.dispose();
    }
  });
}
