// Local CC0 / open-licensed asset pipeline: Poly Haven PBR scans + HDRI, Three.js / Khronos GLB models.
// Everything is served from /public/assets — no runtime dependency on external CORS hosts.
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned, retargetClip } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CarRig, WheelRig } from './vehicles';

/** Public asset root; follows Vite's base so the game also works under a sub-path (GitHub Pages). */
const ASSET = import.meta.env.BASE_URL + 'assets/';

export interface PbrSet {
  map: THREE.Texture | null;
  normal: THREE.Texture | null;
}

export interface RealisticAssetBundle {
  loaded: boolean;
  envMap: THREE.Texture | null;
  skyTexture: THREE.Texture | null;
  pbr: Record<'asphalt' | 'brick' | 'concrete' | 'cobble' | 'grass' | 'metal', PbrSet>;
  ferrari: GLTF | null;
  soldier: GLTF | null;
  cesium: GLTF | null;
  fox: GLTF | null;
  parrot: GLTF | null;
  stork: GLTF | null;
  horse: GLTF | null;
  michelle: GLTF | null;
  rpmMan: GLTF | null;
  concept: GLTF | null;
  props: Record<PropModel, GLTF | null>;
}

export type PropModel = 'rat' | 'trashCan' | 'barrel' | 'trashBag' | 'tyre' | 'utilityBox' | 'crate' | 'cementBag' | 'coveredCar';
const PROP_FILES: Record<PropModel, string> = {
  rat: 'street_rat',
  trashCan: 'metal_trash_can',
  barrel: 'barrel_01',
  trashBag: 'trashbag',
  tyre: 'old_tyre',
  utilityBox: 'utility_box_01',
  crate: 'wooden_crate_01',
  cementBag: 'cement_bag',
  coveredCar: 'covered_car',
};
/** Real-world size of each prop's longest dimension in game units (5.9 u/m). */
const PROP_SIZE: Record<PropModel, number> = {
  rat: 1.6,
  trashCan: 5.6,
  barrel: 5.4,
  trashBag: 4.2,
  tyre: 4.0,
  utilityBox: 7.5,
  crate: 4.8,
  cementBag: 3.6,
  coveredCar: 27,
};

export type HumanModel = 'soldier' | 'michelle' | 'rpm';
/** Body segments a pedestrian can be torn into (Mixamo skeleton). */
export type GoreSegment =
  | 'head'
  | 'neck'
  | 'chest'
  | 'pelvis'
  | 'upperArmL'
  | 'foreArmL'
  | 'upperArmR'
  | 'foreArmR'
  | 'thighL'
  | 'shinL'
  | 'thighR'
  | 'shinR';

const SEGMENT_RULES: [RegExp, GoreSegment][] = [
  [/(Head|HeadTop_End|Eye)$/, 'head'],
  [/Neck$/, 'neck'],
  [/(Spine1|Spine2)$/, 'chest'],
  [/(Hips|Spine)$/, 'pelvis'],
  [/(LeftShoulder|LeftArm)$/, 'upperArmL'],
  [/(LeftForeArm|LeftHand.*)$/, 'foreArmL'],
  [/(RightShoulder|RightArm)$/, 'upperArmR'],
  [/(RightForeArm|RightHand.*)$/, 'foreArmR'],
  [/LeftUpLeg$/, 'thighL'],
  [/(LeftLeg|LeftFoot|LeftToe.*)$/, 'shinL'],
  [/RightUpLeg$/, 'thighR'],
  [/(RightLeg|RightFoot|RightToe.*)$/, 'shinR'],
];

function segmentForBone(name: string): GoreSegment {
  const n = name.replace(/^mixamorig:?/, '');
  for (const [re, seg] of SEGMENT_RULES) if (re.test(n)) return seg;
  return 'chest';
}

export interface GoreSegmentData {
  parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** Centroid in character-local space (wrapper space, unrotated). */
  center: THREE.Vector3;
}

/** Bone names that, when collapsed, remove a body part from the living skinned mesh. */
export const SEVER_BONES: Record<'head' | 'armL' | 'armR' | 'foreArmL' | 'foreArmR' | 'legL' | 'legR' | 'shinL' | 'shinR', string> = {
  head: 'Head',
  armL: 'LeftArm',
  armR: 'RightArm',
  foreArmL: 'LeftForeArm',
  foreArmR: 'RightForeArm',
  legL: 'LeftUpLeg',
  legR: 'RightUpLeg',
  shinL: 'LeftLeg',
  shinR: 'RightLeg',
};

export interface AnimatedInstance {
  object: THREE.Group;
  mixer: THREE.AnimationMixer;
  walk: THREE.AnimationAction | null;
  run: THREE.AnimationAction | null;
  idle: THREE.AnimationAction | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  /** Set for skinned humans: which source model (for gore segments) and a bone lookup by Mixamo name. */
  model?: HumanModel;
  bones?: Map<string, THREE.Bone>;
  /** The scaled/rotated GLB root inside `object`. */
  raw?: THREE.Object3D;
  /** All meshes, for cheap per-frame shadow LOD. */
  meshes?: THREE.Mesh[];
}

export interface FerrariInstance {
  object: THREE.Group;
  wheels: WheelRig[];
  steeringWheel?: THREE.Object3D;
  glass: THREE.Object3D[];
  brakeMat: THREE.MeshBasicMaterial;
  eye: THREE.Vector3;
}


type ConceptPart = 'paint' | 'paint2' | 'glass' | 'brake' | 'head' | 'other';
interface ConceptTemplate {
  body: { geometry: THREE.BufferGeometry; material: THREE.Material; role: ConceptPart }[];
  wheels: { name: string; centre: THREE.Vector3; radius: number; front: boolean; parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] }[];
  length: number;
  width: number;
}

let sirenRedMat: THREE.MeshBasicMaterial | null = null;
let sirenBlueMat: THREE.MeshBasicMaterial | null = null;
let sirenHook: { red: THREE.MeshBasicMaterial; blue: THREE.MeshBasicMaterial } | null = null;
/** The engine flashes these (shared with the procedural police cars). */
export function useSirenMaterials(mats: { red: THREE.MeshBasicMaterial; blue: THREE.MeshBasicMaterial }) {
  sirenHook = mats;
}
function sirenRed() {
  return sirenHook?.red ?? (sirenRedMat ??= new THREE.MeshBasicMaterial({ color: 0xff2020 }));
}
function sirenBlue() {
  return sirenHook?.blue ?? (sirenBlueMat ??= new THREE.MeshBasicMaterial({ color: 0x2050ff }));
}

const fleshCache = new WeakMap<THREE.Material, THREE.Material>();
/**
 * Double-sided copy of a skin/clothing material whose BACK faces render as raw, wet flesh —
 * so torn-off limbs and stumps show meat inside instead of an empty shell.
 */
export function goreFleshBackface(src: THREE.MeshStandardMaterial): THREE.Material {
  const hit = fleshCache.get(src);
  if (hit) return hit;
  const m = src.clone();
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      if (!gl_FrontFacing) {
        float n = fract(sin(dot(floor(vViewPosition.xy * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb = mix(vec3(0.32, 0.015, 0.02), vec3(0.62, 0.12, 0.1), n * 0.5);
      }`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      if (!gl_FrontFacing) roughnessFactor = 0.22;`
    );
  };
  m.customProgramCacheKey = () => 'flesh-backface';
  fleshCache.set(src, m);
  return m;
}

const FERRARI_SCALE = 6.1;
export const HUMAN_HEIGHT = 10.6; // ≈ 1.8 m at 5.9 units / m

class RealisticAssetManager {
  public bundle: RealisticAssetBundle = {
    loaded: false,
    envMap: null,
    skyTexture: null,
    pbr: {
      asphalt: { map: null, normal: null },
      brick: { map: null, normal: null },
      concrete: { map: null, normal: null },
      cobble: { map: null, normal: null },
      grass: { map: null, normal: null },
      metal: { map: null, normal: null },
    },
    ferrari: null,
    soldier: null,
    cesium: null,
    fox: null,
    parrot: null,
    stork: null,
    horse: null,
    michelle: null,
    rpmMan: null,
    concept: null,
    props: { rat: null, trashCan: null, barrel: null, trashBag: null, tyre: null, utilityBox: null, crate: null, cementBag: null, coveredCar: null },
  };
  private retargeted = new Map<string, THREE.AnimationClip[]>();
  private goreCache = new Map<HumanModel, Map<GoreSegment, GoreSegmentData>>();
  private conceptTemplate: ConceptTemplate | null = null;
  private propTemplates = new Map<PropModel, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>();
  private paintCache = new Map<string, THREE.MeshPhysicalMaterial>();

  public progress = 0;
  private loadingPromise: Promise<RealisticAssetBundle> | null = null;
  private humanScale = new Map<string, number>();

  public loadAll(renderer: THREE.WebGLRenderer, onProgress?: (p: number) => void): Promise<RealisticAssetBundle> {
    if (this.loadingPromise) return this.loadingPromise;
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => {
      this.progress = total > 0 ? loaded / total : 0;
      onProgress?.(this.progress);
    };

    this.loadingPromise = (async () => {
      const texLoader = new THREE.TextureLoader(manager);
      const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const loadTex = (url: string, srgb: boolean): Promise<THREE.Texture | null> =>
        new Promise((resolve) => {
          texLoader.load(
            url,
            (t) => {
              t.wrapS = THREE.RepeatWrapping;
              t.wrapT = THREE.RepeatWrapping;
              if (srgb) t.colorSpace = THREE.SRGBColorSpace;
              t.anisotropy = aniso;
              resolve(t);
            },
            undefined,
            () => resolve(null)
          );
        });

      const loadHdr = new Promise<THREE.DataTexture | null>((resolve) => {
        new HDRLoader(manager).load(
          ASSET + 'textures/sunset_env.hdr',
          (tex) => {
            tex.mapping = THREE.EquirectangularReflectionMapping;
            resolve(tex);
          },
          undefined,
          () => resolve(null)
        );
      });

      const gltfLoader = new GLTFLoader(manager);
      const draco = new DRACOLoader();
      draco.setDecoderPath(ASSET + 'draco/');
      gltfLoader.setDRACOLoader(draco);
      const loadGlb = (url: string): Promise<GLTF | null> =>
        new Promise((resolve) => gltfLoader.load(url, (g) => resolve(g), undefined, () => resolve(null)));

      const names = ['asphalt', 'brick', 'concrete', 'cobble', 'grass', 'metal'] as const;
      const texPromises = names.flatMap((n) => [loadTex(`${ASSET}textures/${n}_diff.jpg`, true), loadTex(`${ASSET}textures/${n}_nor.jpg`, false)]);
      const propKeys = Object.keys(PROP_FILES) as PropModel[];
      const propPromise = Promise.all(propKeys.map((k) => loadGlb(`${ASSET}models/props/${PROP_FILES[k]}.glb`)));
      const [hdr, ferrari, soldier, cesium, fox, parrot, stork, michelle, rpmMan, concept, horse, ...texes] = await Promise.all([
        loadHdr,
        loadGlb(ASSET + 'models/ferrari.glb'),
        loadGlb(ASSET + 'models/soldier.glb'),
        loadGlb(ASSET + 'models/cesiumman.glb'),
        loadGlb(ASSET + 'models/fox.glb'),
        loadGlb(ASSET + 'models/parrot.glb'),
        loadGlb(ASSET + 'models/stork.glb'),
        loadGlb(ASSET + 'models/michelle.glb'),
        loadGlb(ASSET + 'models/rpm_man.glb'),
        loadGlb(ASSET + 'models/carconcept_lite.glb'),
        loadGlb(ASSET + 'models/horse.glb'),
        ...texPromises,
      ]);
      const props = await propPromise;
      propKeys.forEach((k, i) => (this.bundle.props[k] = props[i]));
      draco.dispose();

      if (hdr) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        this.bundle.envMap = pmrem.fromEquirectangular(hdr as THREE.DataTexture).texture;
        this.bundle.skyTexture = hdr as THREE.DataTexture;
        pmrem.dispose();
      }
      names.forEach((n, i) => {
        this.bundle.pbr[n] = { map: texes[i * 2] as THREE.Texture | null, normal: texes[i * 2 + 1] as THREE.Texture | null };
      });
      this.bundle.ferrari = ferrari as GLTF | null;
      this.bundle.soldier = soldier as GLTF | null;
      this.bundle.cesium = cesium as GLTF | null;
      this.bundle.fox = fox as GLTF | null;
      this.bundle.parrot = parrot as GLTF | null;
      this.bundle.stork = stork as GLTF | null;
      this.bundle.horse = horse as GLTF | null;
      this.bundle.michelle = michelle as GLTF | null;
      this.bundle.rpmMan = rpmMan as GLTF | null;
      this.bundle.concept = concept as GLTF | null;
      for (const g of [soldier, cesium, fox, michelle, rpmMan] as (GLTF | null)[]) {
        g?.scene.traverse((o) => {
          const m = o as THREE.SkinnedMesh;
          if (m.isMesh) {
            m.frustumCulled = false; // skinned bounds are bind-pose only
            m.castShadow = true;
          }
        });
      }
      this.bundle.loaded = true;
      this.progress = 1;
      onProgress?.(1);
      return this.bundle;
    })();
    return this.loadingPromise;
  }

  // ── Player car: real Ferrari 458 Italia with clearcoat paint, spinning wheels & live steering wheel ──
  public createFerrari(bodyColorHex: string): FerrariInstance | null {
    const src = this.bundle.ferrari?.scene;
    if (!src) return null;
    const raw = src.clone(true);
    const wrapper = new THREE.Group();

    const bodyPaint = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(bodyColorHex),
      metalness: 0.6,
      roughness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1118,
      metalness: 0.9,
      roughness: 0.04,
      transparent: true,
      opacity: 0.62,
    });
    const brakeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1a).multiplyScalar(1.6) });
    const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4dc).multiplyScalar(2.5) });
    const glass: THREE.Object3D[] = [];

    raw.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const name = (m.name || '').toLowerCase();
      if (name === 'body') m.material = bodyPaint;
      else if (name === 'glass') {
        m.material = glassMat;
        glass.push(m);
      } else if (name === 'lights_red') m.material = brakeMat;
      else if (name === 'lights') m.material = headMat;
      m.castShadow = name !== 'glass';
      m.receiveShadow = false;
    });

    // Ferrari GLB faces -Z → rotate -π/2 so the FRONT faces +X (rear lights face the chase camera).
    raw.scale.setScalar(FERRARI_SCALE);
    raw.rotation.y = -Math.PI / 2;
    raw.position.y = 0.05;
    wrapper.add(raw);
    wrapper.updateMatrixWorld(true);

    const wheels: WheelRig[] = [];
    for (const n of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) {
      const w = raw.getObjectByName(n);
      if (!w) continue;
      w.rotation.order = 'YXZ';
      wheels.push({ pivot: w, spin: w, front: n.includes('_f'), radius: 0.36 * FERRARI_SCALE, axis: 'x', dir: -1 });
    }
    const steeringWheel = raw.getObjectByName('steering_wheel') ?? undefined;
    const eye = new THREE.Vector3(-1.6, 6.25, -2.15);
    if (steeringWheel) {
      const p = new THREE.Vector3();
      steeringWheel.getWorldPosition(p);
      eye.set(p.x - 3.4, p.y + 1.35, p.z);
    }
    return { object: wrapper, wheels, steeringWheel, glass, brakeMat, eye };
  }

  private normalizedScale(key: string, root: THREE.Object3D, targetHeight: number): number {
    const cached = this.humanScale.get(key);
    if (cached) return cached;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root, true);
    const h = Math.max(0.001, box.max.y - box.min.y);
    const s = targetHeight / h;
    this.humanScale.set(key, s);
    return s;
  }

  private instantiate(gltf: GLTF, key: string, height: number, yaw: number): { raw: THREE.Object3D; wrapper: THREE.Group; mixer: THREE.AnimationMixer } {
    const raw = cloneSkinned(gltf.scene);
    const wrapper = new THREE.Group();
    const s = this.normalizedScale(key, gltf.scene, height);
    raw.scale.multiplyScalar(s);
    raw.rotation.y = yaw;
    wrapper.add(raw);
    const mixer = new THREE.AnimationMixer(raw);
    return { raw, wrapper, mixer };
  }

  private humanGltf(model: HumanModel): GLTF | null {
    return model === 'michelle' ? this.bundle.michelle : model === 'rpm' ? this.bundle.rpmMan : this.bundle.soldier;
  }

  /** Soldier's Mixamo Idle/Walk/Run clips re-targeted onto any Mixamo-rigged character (rotation tracks only). */
  private clipsFor(model: HumanModel): THREE.AnimationClip[] {
    const cached = this.retargeted.get(model);
    if (cached) return cached;
    const src = this.bundle.soldier?.animations ?? [];
    if (model === 'soldier') {
      this.retargeted.set(model, src);
      return src;
    }
    // World-space retarget (rest-pose aware) from the Soldier's Mixamo skeleton onto the target rig.
    const findSkinned = (root: THREE.Object3D) => {
      let found: THREE.SkinnedMesh | null = null;
      root.traverse((o) => {
        if (!found && (o as THREE.SkinnedMesh).isSkinnedMesh) found = o as THREE.SkinnedMesh;
      });
      return found as THREE.SkinnedMesh | null;
    };
    const tgtGltf = this.humanGltf(model);
    const tgt = tgtGltf ? findSkinned(cloneSkinned(tgtGltf.scene)) : null;
    const srcSk = this.bundle.soldier ? findSkinned(cloneSkinned(this.bundle.soldier.scene)) : null;
    const out: THREE.AnimationClip[] = [];
    if (tgt && srcSk) {
      const base = (n: string) => n.replace(/^mixamorig:?/, '');
      const names: Record<string, string> = {};
      for (const bone of tgt.skeleton.bones) {
        const sb = srcSk.skeleton.bones.find((x) => base(x.name) === base(bone.name));
        if (sb) names[bone.name] = sb.name;
      }
      const hip = tgt.skeleton.bones.find((x) => /Hips$/.test(x.name))?.name ?? 'Hips';
      for (const clip of src) {
        if (clip.name.toLowerCase() === 'tpose') continue;
        try {
          const rc = retargetClip(tgt, srcSk, clip, { names, hip, fps: 30, useFirstFramePosition: true });
          const tracks = rc.tracks
            .filter((t) => t.name.endsWith('.quaternion'))
            .map((t) => {
              const nt = t.clone();
              nt.name = t.name.replace(/^\.bones\[(.+)\]\.quaternion$/, '$1.quaternion');
              return nt;
            });
          out.push(new THREE.AnimationClip(clip.name, rc.duration, tracks));
        } catch {
          // keep going with the clips that did retarget
        }
      }
    }
    this.retargeted.set(model, out);
    return out;
  }

  private static readonly HUMAN_MODELS: HumanModel[] = ['soldier', 'michelle', 'rpm'];

  /** Animated, skinned pedestrian: real scanned/rigged GLB characters (soldier, michelle, rpm_man, cesiumman). */
  public createHuman(tintHex: number, variant: number): AnimatedInstance | null {
    // 1 in 4 pedestrians uses CesiumMan with its native walk clip for maximum crowd variety
    if (variant % 4 === 3 && this.bundle.cesium) {
      const gltf = this.bundle.cesium;
      const { raw, wrapper, mixer } = this.instantiate(gltf, 'cesium', HUMAN_HEIGHT * (0.94 + ((variant >> 3) % 5) * 0.02), Math.PI / 2);
      const tint = new THREE.Color(tintHex);
      const meshes: THREE.Mesh[] = [];
      raw.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = (mesh.material as THREE.MeshStandardMaterial).clone();
        m.color = m.color.clone().lerp(tint, 0.45);
        m.roughness = 0.72;
        mesh.material = m;
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        meshes.push(mesh);
      });
      const clip = gltf.animations[0];
      const walk = clip ? mixer.clipAction(clip) : null;
      if (walk) {
        walk.timeScale = 0.95 + (variant % 4) * 0.06;
        walk.play();
        walk.time = Math.random() * walk.getClip().duration;
      }
      return { object: wrapper, mixer, walk, run: walk, idle: walk, armL: null, armR: null, raw, meshes };
    }
    const avail = RealisticAssetManager.HUMAN_MODELS.filter((m) => this.humanGltf(m));
    if (!avail.length) return null;
    const model = avail[variant % avail.length];
    const gltf = this.humanGltf(model)!;
    const { raw, wrapper, mixer } = this.instantiate(gltf, model, HUMAN_HEIGHT * (0.93 + ((variant >> 3) % 7) * 0.02), -Math.PI / 2);
    const tint = new THREE.Color(tintHex);
    const meshes: THREE.Mesh[] = [];
    raw.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const cloned = mats.map((orig) => {
        const m = (orig as THREE.MeshStandardMaterial).clone();
        const n = (orig.name || mesh.name || '').toLowerCase();
        // Only re-colour clothing, never skin / hair / eyes
        const clothing = model === 'soldier' || /outfit|top|shirt|bottom|pants|footwear|shoe/.test(n);
        if (clothing) m.color = m.color.clone().lerp(tint, model === 'soldier' ? 0.38 : 0.3);
        m.roughness = Math.max(0.55, m.roughness ?? 0.8);
        m.metalness = Math.min(0.1, m.metalness ?? 0);
        return m;
      });
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      meshes.push(mesh);
    });
    const clips = this.clipsFor(model);
    const find = (n: string) => clips.find((c) => c.name.toLowerCase() === n) ?? null;
    const walkClip = find('walk');
    const runClip = find('run');
    const idleClip = find('idle');
    const walk = walkClip ? mixer.clipAction(walkClip) : null;
    const run = runClip ? mixer.clipAction(runClip) : null;
    const idle = idleClip ? mixer.clipAction(idleClip) : null;
    if (walk) walk.timeScale = 0.9 + (variant % 5) * 0.05;
    walk?.play();
    if (walk) walk.time = Math.random() * walk.getClip().duration;
    const bones = new Map<string, THREE.Bone>();
    raw.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.set(o.name.replace(/^mixamorig:?/, ''), o as THREE.Bone);
    });
    return { object: wrapper, mixer, walk, run, idle, armL: bones.get('LeftArm') ?? null, armR: bones.get('RightArm') ?? null, model, bones, raw, meshes };
  }

  /**
   * Tear-off pieces baked from the REAL character mesh: every triangle is assigned to the body
   * segment of its dominant bone, positioned in bind pose. Cached per model.
   */
  public goreSegments(model: HumanModel): Map<GoreSegment, GoreSegmentData> | null {
    const hit = this.goreCache.get(model);
    if (hit) return hit;
    const gltf = this.humanGltf(model);
    if (!gltf) return null;
    const holder = new THREE.Group();
    const raw = cloneSkinned(gltf.scene);
    raw.scale.multiplyScalar(this.normalizedScale(model, gltf.scene, HUMAN_HEIGHT));
    raw.rotation.y = -Math.PI / 2;
    holder.add(raw);
    holder.updateMatrixWorld(true);
    const buckets = new Map<GoreSegment, { geometry: THREE.BufferGeometry; material: THREE.Material }[]>();
    const v = new THREE.Vector3();
    raw.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (!sm.isSkinnedMesh) return;
      const g = sm.geometry;
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      const uv = g.attributes.uv;
      const si = g.attributes.skinIndex;
      const sw = g.attributes.skinWeight;
      if (!pos || !si || !sw) return;
      const vSeg: GoreSegment[] = [];
      for (let i = 0; i < pos.count; i++) {
        let best = 0;
        let bw = -1;
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(i, k);
          if (w > bw) {
            bw = w;
            best = si.getComponent(i, k);
          }
        }
        vSeg.push(segmentForBone(sm.skeleton.bones[best]?.name ?? ''));
      }
      const baked = new Float32Array(pos.count * 3);
      const bakedN = new Float32Array(pos.count * 3);
      const nm = new THREE.Matrix3().getNormalMatrix(sm.matrixWorld);
      // At the bind pose the skinning transform cancels out: world = matrixWorld · position.
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        v.applyMatrix4(sm.matrixWorld);
        baked.set([v.x, v.y, v.z], i * 3);
        if (nor) {
          v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
          bakedN.set([v.x, v.y, v.z], i * 3);
        }
      }
      const index = g.index ? Array.from(g.index.array as ArrayLike<number>) : [...Array(pos.count).keys()];
      const perSeg = new Map<GoreSegment, number[]>();
      for (let t = 0; t < index.length; t += 3) {
        const a = index[t];
        const b = index[t + 1];
        const c = index[t + 2];
        const seg = vSeg[a] === vSeg[b] || vSeg[a] === vSeg[c] ? vSeg[a] : vSeg[b] === vSeg[c] ? vSeg[b] : vSeg[a];
        let arr = perSeg.get(seg);
        if (!arr) perSeg.set(seg, (arr = []));
        arr.push(a, b, c);
      }
      const mat = goreFleshBackface((Array.isArray(sm.material) ? sm.material[0] : sm.material) as THREE.MeshStandardMaterial);
      for (const [seg, idx] of perSeg) {
        const used = new Map<number, number>();
        const P: number[] = [];
        const N: number[] = [];
        const U: number[] = [];
        const I: number[] = [];
        for (const id of idx) {
          let ni = used.get(id);
          if (ni === undefined) {
            ni = used.size;
            used.set(id, ni);
            P.push(baked[id * 3], baked[id * 3 + 1], baked[id * 3 + 2]);
            N.push(bakedN[id * 3], bakedN[id * 3 + 1], bakedN[id * 3 + 2]);
            if (uv) U.push(uv.getX(id), uv.getY(id));
          }
          I.push(ni);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        geo.setIndex(I);
        geo.computeBoundingSphere();
        let list = buckets.get(seg);
        if (!list) buckets.set(seg, (list = []));
        list.push({ geometry: geo, material: mat });
      }
    });
    const out = new Map<GoreSegment, GoreSegmentData>();
    for (const [seg, parts] of buckets) {
      const box = new THREE.Box3();
      for (const p of parts) {
        p.geometry.computeBoundingBox();
        box.union(p.geometry.boundingBox!);
      }
      out.set(seg, { parts, center: box.getCenter(new THREE.Vector3()) });
    }
    this.goreCache.set(model, out);
    return out;
  }

  /** Build a flying chunk from one or more segments, centred on the first segment. */
  public buildGorePiece(model: HumanModel, segments: GoreSegment[]): { object: THREE.Group; center: THREE.Vector3 } | null {
    const data = this.goreSegments(model);
    if (!data) return null;
    const first = segments.map((s) => data.get(s)).find(Boolean);
    if (!first) return null;
    const center = first.center.clone();
    const group = new THREE.Group();
    for (const s of segments) {
      const d = data.get(s);
      if (!d) continue;
      for (const p of d.parts) {
        const m = new THREE.Mesh(p.geometry, p.material);
        m.position.copy(center).multiplyScalar(-1);
        m.castShadow = true;
        group.add(m);
      }
    }
    return { object: group, center };
  }

  // ── Traffic / police: Khronos "Car Concept" (CC-BY 4.0, from a CC0 Sketchfab model), interior stripped & decimated ──
  private buildConceptTemplate(): ConceptTemplate | null {
    if (this.conceptTemplate) return this.conceptTemplate;
    const src = this.bundle.concept?.scene;
    if (!src) return null;
    const scene = src.clone(true);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const lengthAxis: 'x' | 'z' = size.x >= size.z ? 'x' : 'z';
    const head = scene.getObjectByName('BodyHeadlights');
    const center = box.getCenter(new THREE.Vector3());
    const hp = new THREE.Vector3();
    head?.getWorldPosition(hp);
    // Rotate so the front (headlights) points to +X, wheels on the ground, length = 27 u (4.6 m)
    let yaw = 0;
    if (lengthAxis === 'x') yaw = hp.x >= center.x ? 0 : Math.PI;
    else yaw = hp.z >= center.z ? Math.PI / 2 : -Math.PI / 2;
    const scale = 27 / Math.max(size.x, size.z);
    const orient = new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
    orient.premultiply(new THREE.Matrix4().makeTranslation(0, -box.min.y * scale, 0));
    const shift = center.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)));
    orient.premultiply(new THREE.Matrix4().makeTranslation(-shift.x, 0, -shift.z));

    const wheelRe = /^Wheel(Front|Rear)(L|R)/;
    const wheelOf = (o: THREE.Object3D): string | null => {
      for (let p: THREE.Object3D | null = o; p; p = p.parent) {
        const m = p.name.match(wheelRe);
        if (m) return `${m[1]}${m[2]}`;
        // Unnamed wheel groups: look at siblings' names
        if (!p.name && p.children.some((c) => wheelRe.test(c.name))) {
          const c = p.children.find((ch) => wheelRe.test(ch.name))!;
          const mm = c.name.match(wheelRe)!;
          return `${mm[1]}${mm[2]}`;
        }
      }
      return null;
    };
    const bodyByMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const wheels = new Map<string, { geos: { g: THREE.BufferGeometry; m: THREE.Material }[]; centre: THREE.Vector3 }>();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(orient, mesh.matrixWorld));
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      const mat = mesh.material as THREE.Material;
      const w = wheelOf(mesh);
      if (w) {
        let entry = wheels.get(w);
        if (!entry) wheels.set(w, (entry = { geos: [], centre: new THREE.Vector3() }));
        entry.geos.push({ g, m: mat });
      } else {
        let list = bodyByMat.get(mat);
        if (!list) bodyByMat.set(mat, (list = []));
        list.push(g);
      }
    });
    // Make sure the FRONT wheels end up on +X (headlight node origins are unreliable)
    let frontX = 0;
    let nf = 0;
    for (const [name, w] of wheels)
      if (name.startsWith('Front'))
        for (const { g } of w.geos) {
          g.computeBoundingBox();
          frontX += (g.boundingBox!.min.x + g.boundingBox!.max.x) / 2;
          nf++;
        }
    if (nf && frontX / nf < 0) {
      const flip = new THREE.Matrix4().makeRotationY(Math.PI);
      for (const geos of bodyByMat.values()) for (const g of geos) g.applyMatrix4(flip);
      for (const w of wheels.values()) for (const { g } of w.geos) g.applyMatrix4(flip);
    }
    const body: ConceptTemplate['body'] = [];
    for (const [mat, geos] of bodyByMat) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const n = (mat.name || '').toLowerCase();
      const role: ConceptPart = /paint 1/.test(n) ? 'paint' : /paint 2|panel sides/.test(n) ? 'paint2' : /glass/.test(n) ? 'glass' : /brakelight/.test(n) ? 'brake' : /headlight/.test(n) ? 'head' : 'other';
      if (mat instanceof THREE.MeshStandardMaterial) mat.envMapIntensity = 1.2;
      body.push({ geometry: merged, material: mat, role });
    }
    const wheelList: ConceptTemplate['wheels'] = [];
    for (const [name, w] of wheels) {
      const box2 = new THREE.Box3();
      for (const { g } of w.geos) {
        g.computeBoundingBox();
        box2.union(g.boundingBox!);
      }
      const c = box2.getCenter(new THREE.Vector3());
      const parts = w.geos.map(({ g, m }) => {
        g.translate(-c.x, -c.y, -c.z);
        g.computeBoundingSphere();
        return { geometry: g, material: m };
      });
      wheelList.push({ name, centre: c, radius: (box2.max.y - box2.min.y) / 2, front: name.startsWith('Front'), parts });
    }
    this.conceptTemplate = { body, wheels: wheelList, length: 27, width: size.x >= size.z ? size.z * scale : size.x * scale };
    return this.conceptTemplate;
  }

  private paint(hex: number, kind: string): THREE.MeshPhysicalMaterial {
    const key = `${hex}_${kind}`;
    let m = this.paintCache.get(key);
    if (!m) {
      m = new THREE.MeshPhysicalMaterial({ color: hex, metalness: kind === 'matte' ? 0.1 : 0.55, roughness: kind === 'matte' ? 0.6 : 0.3, clearcoat: kind === 'matte' ? 0.2 : 1, clearcoatRoughness: 0.08 });
      this.paintCache.set(key, m);
    }
    return m;
  }

  /** A real modelled car (CarRig-compatible) painted per spawn. Returns null until the GLB is loaded. */
  public createConceptCar(colorHex: number, livery: 'civil' | 'taxi' | 'police' = 'civil'): CarRig | null {
    const t = this.buildConceptTemplate();
    if (!t) return null;
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const cabinGroup = new THREE.Group();
    body.add(cabinGroup);
    const main = livery === 'police' ? this.paint(0xf2f4f7, 'gloss') : this.paint(colorHex, 'gloss');
    const second = livery === 'police' ? this.paint(0x0b2a6b, 'gloss') : livery === 'taxi' ? this.paint(0x111111, 'gloss') : main;
    const lodSmall: THREE.Object3D[] = [];
    const lodShadow: THREE.Mesh[] = [];
    for (const part of t.body) {
      const mat = part.role === 'paint' ? main : part.role === 'paint2' ? second : part.material;
      const mesh = new THREE.Mesh(part.geometry, mat);
      const big = part.role === 'paint' || part.role === 'glass' || (part.geometry.index?.count ?? 0) > 9000;
      mesh.castShadow = big && part.role !== 'glass';
      if (mesh.castShadow) lodShadow.push(mesh);
      if (!big) lodSmall.push(mesh);
      body.add(mesh);
    }
    const wheels: WheelRig[] = [];
    for (const w of t.wheels) {
      const pivot = new THREE.Group();
      pivot.position.copy(w.centre);
      const spin = new THREE.Group();
      w.parts.forEach((p, i) => {
        const m = new THREE.Mesh(p.geometry, p.material);
        m.castShadow = false;
        spin.add(m);
        // Far away only the tyre itself is drawn
        if (i > 0 && (p.geometry.index?.count ?? 0) < 6000) lodSmall.push(m);
      });
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ pivot, spin, front: w.front, radius: w.radius, axis: 'z', dir: -1 });
    }
    root.userData.lod = { small: lodSmall, shadow: lodShadow };
    const roofY = 8.6;
    if (livery === 'police') {
      const barMat = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.5, metalness: 0.4 });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, t.width * 0.62), barMat);
      bar.position.set(-1.5, roofY, 0);
      cabinGroup.add(bar);
      const red = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, t.width * 0.28), sirenRed());
      red.position.set(-1.5, roofY + 0.7, -t.width * 0.16);
      const blue = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, t.width * 0.28), sirenBlue());
      blue.position.set(-1.5, roofY + 0.7, t.width * 0.16);
      cabinGroup.add(red, blue);
    } else if (livery === 'taxi') {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 4.6), new THREE.MeshStandardMaterial({ color: 0xffe27a, emissive: 0xffc400, emissiveIntensity: 0.9 }));
      sign.position.set(-1.5, roofY + 0.5, 0);
      cabinGroup.add(sign);
    }
    return {
      root,
      body,
      cabinGroup,
      wheels,
      hideInCockpit: [cabinGroup],
      showInCockpit: [],
      realInterior: false,
      eye: new THREE.Vector3(-2.2, 7.4, -2.0),
      lookHeight: 6.6,
      length: t.length,
      width: t.width,
      headlights: new THREE.Object3D(),
    };
  }

  private propTemplate(kind: PropModel) {
    const hit = this.propTemplates.get(kind);
    if (hit) return hit;
    const gltf = this.bundle.props[kind];
    if (!gltf) return null;
    const scene = gltf.scene.clone(true);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const s = PROP_SIZE[kind] / Math.max(size.x, size.y, size.z);
    const c = box.getCenter(new THREE.Vector3());
    const m4 = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
    const parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m4, mesh.matrixWorld));
      g.computeBoundingSphere();
      parts.push({ geometry: g, material: mesh.material as THREE.Material });
    });
    // One draw call per material: merge parts that share a material (the bin is 8 meshes / 2 materials)
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const p of parts) {
      const list = byMat.get(p.material) ?? [];
      list.push(p.geometry);
      byMat.set(p.material, list);
    }
    const mergedParts: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    for (const [material, geos] of byMat) {
      let geometry = geos[0];
      if (geos.length > 1) {
        const norm = geos.map((g) => (g.index ? g.toNonIndexed() : g));
        const keys = Object.keys(norm[0].attributes);
        for (const g of norm) for (const k of Object.keys(g.attributes)) if (!keys.includes(k)) g.deleteAttribute(k);
        const common = norm.map((g) => {
          for (const k of keys) if (!g.getAttribute(k)) return null;
          return g;
        });
        const merged = common.every(Boolean) ? mergeGeometries(common as THREE.BufferGeometry[], false) : null;
        if (merged) {
          merged.computeBoundingSphere();
          geometry = merged;
        } else {
          for (const g of geos) mergedParts.push({ geometry: g, material });
          continue;
        }
      }
      mergedParts.push({ geometry, material });
    }
    this.propTemplates.set(kind, mergedParts);
    return mergedParts;
  }

  /** A real scanned Poly Haven prop (CC0), scaled to real-world size, sitting on y = 0. */
  public createProp(kind: PropModel): THREE.Group | null {
    const parts = this.propTemplate(kind);
    if (!parts) return null;
    const g = new THREE.Group();
    for (const p of parts) {
      const m = new THREE.Mesh(p.geometry, p.material);
      m.castShadow = kind !== 'rat';
      m.receiveShadow = true;
      g.add(m);
    }
    return g;
  }

  /** Stray dog / cat built from the rigged Khronos Fox (Walk / Run / Survey). */
  public createQuadruped(kind: 'dog' | 'cat', coatHex: number): AnimatedInstance | null {
    const gltf = this.bundle.fox;
    if (!gltf) return null;
    const height = kind === 'dog' ? 4.6 : 3.0;
    const { raw, wrapper, mixer } = this.instantiate(gltf, 'fox', height, Math.PI / 2);
    const coat = new THREE.Color(coatHex);
    raw.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      m.color = new THREE.Color(1, 1, 1).lerp(coat, 0.75);
      m.roughness = 0.9;
      mesh.material = m;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
    });
    const clips = gltf.animations;
    const find = (n: string) => clips.find((c) => c.name.toLowerCase() === n) ?? null;
    const walk = find('walk') ? mixer.clipAction(find('walk')!) : null;
    const run = find('run') ? mixer.clipAction(find('run')!) : null;
    const idle = find('survey') ? mixer.clipAction(find('survey')!) : null;
    walk?.play();
    if (walk) walk.time = Math.random() * walk.getClip().duration;
    return { object: wrapper, mixer, walk, run, idle, armL: null, armR: null };
  }

  /** Pigeon from the morph-animated Parrot (grey-tinted), flapping via its own clip. */
  public createBird(): AnimatedInstance | null {
    const gltf = this.bundle.parrot;
    if (!gltf) return null;
    const raw = gltf.scene.clone(true);
    const wrapper = new THREE.Group();
    raw.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      // The parrot's plumage is in vertex colours: drop them so the pigeon grey shows
      m.vertexColors = false;
      m.color = new THREE.Color(0x8a929c);
      m.roughness = 0.85;
      m.metalness = 0;
      mesh.material = m;
      mesh.castShadow = true;
    });
    raw.scale.setScalar(0.034);
    raw.rotation.y = Math.PI / 2;
    raw.position.y = 1.6;
    wrapper.add(raw);
    const mixer = new THREE.AnimationMixer(raw);
    const fly = gltf.animations[0] ? mixer.clipAction(gltf.animations[0]) : null;
    fly?.play();
    return { object: wrapper, mixer, walk: fly, run: fly, idle: null, armL: null, armR: null };
  }

  /** Horse (three.js example model, morph-target gallop) walking the park paths. */
  public createHorse(): AnimatedInstance | null {
    const gltf = this.bundle.horse;
    if (!gltf) return null;
    const { raw, wrapper, mixer } = this.instantiate(gltf, 'horse', 2.15 * 5.9, Math.PI / 2);
    const meshes: THREE.Mesh[] = [];
    raw.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      // Chestnut coat: tone the model's bright orange vertex colours down
      m.color = new THREE.Color(0.62, 0.42, 0.3);
      m.roughness = 0.8;
      m.metalness = 0;
      mesh.material = m;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      meshes.push(mesh);
    });
    const clip = gltf.animations[0];
    const gallop = clip ? mixer.clipAction(clip) : null;
    gallop?.play();
    if (gallop) gallop.time = Math.random() * gallop.getClip().duration;
    return { object: wrapper, mixer, walk: gallop, run: gallop, idle: null, armL: null, armR: null, meshes };
  }

  /** Ambient stork flock circling high above the skyline. */
  public createStork(): AnimatedInstance | null {
    const gltf = this.bundle.stork;
    if (!gltf) return null;
    const raw = gltf.scene.clone(true);
    const wrapper = new THREE.Group();
    raw.scale.setScalar(0.09);
    raw.rotation.y = Math.PI / 2;
    wrapper.add(raw);
    const mixer = new THREE.AnimationMixer(raw);
    const fly = gltf.animations[0] ? mixer.clipAction(gltf.animations[0]) : null;
    fly?.play();
    return { object: wrapper, mixer, walk: fly, run: fly, idle: null, armL: null, armR: null };
  }
}

export const realisticAssets = new RealisticAssetManager();
