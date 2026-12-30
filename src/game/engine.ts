// STACK DRIFT engine — AAA-style renderer (PBR, IBL, real-time shadows, bloom, atmospheres)
// wrapped around the arcade core: Carmageddon street chaos × Crazy Taxi checkpoints × GTA 1/2 wanted levels.
import type { FaceKind } from '../face/faceAnim';
import { num, T } from '../i18n';
import type { DailyMod } from './challenge';
import { buildCheckpointGate, buildCoinMesh, buildMedkitMesh, buildPowerCrate, buildRampMesh, CheckpointRig } from './streetItems';
import { buildHelicopter, HeliRig, POWER_KINDS, POWER_SECONDS, powerColor, PowerKind, powerName } from './extras';
import { ComboMeter, drivePoints, freshStats, nearMissPoints, RageMeter, RunStats, selfWreckPoints, stepBust } from './rules';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { calculateCrashArmorDamage, calculateVehicleCollisionDamage, evaluateBuildingImpact } from './buildingPhysics';
import { CARS, CarSpec } from './cars';
import { makeContactShadows, sceneDepth } from './contactShadows';
import { frameDepth, StreetRenderPass, StreetScreenPass } from './streetScreen';
import { setGroundDetail, setGroundWater, tickGroundWater } from './wetGround';
import { awningMesh, bannerMesh, flagMesh, stepCloth, washingMesh } from './cloth';
import { setCityMirror } from './cityMirror';
import { ClearView } from './clearView';
import { CameraShake, ease, PadInput, Spring, sway, hum, thump, turnWheel } from './driveFeel';
import { CarState, createCarState, PLAIN, stepCar, UNITS_PER_M } from './carPhysics';
import { InstancedCrowd } from './crowd';
import type { CrowdClipName } from './skinnedCrowd';
import { DriverLineCategory, pickDriverLine } from './driverLines';
import type { DriverId } from './drivers';
import {
  buildBarrelMesh,
  buildBuildingMesh,
  trimMat,
  isTrim,
  trimBatch,
  buildDistrictGroundBlock,
  buildFountainMesh,
  buildHydrantMesh,
  buildRubbleMesh,
  roomShard,
  roomShardsForWarmup,
  shardGeometry,
  buildSmashPropMesh,
  buildFallenLamp,
  buildStreetLamps,
  buildTrafficLightRig,
  buildTreeMesh,
  setWetness,
  signalMats,
  TrafficLightRig,
} from './cityBuilder';
import { disposeUncached, setNightFactor, setShadows } from './materials';
import { FxSystem } from './particles';
import { GoreSegment, HumanModel, realisticAssets, SEVER_BONES } from './realisticAssets';
import { createBloodGlobuleMesh, createOrganMesh, GoreSystem, OrganKind } from './gore';
import { Body, Contact, obbContact, OBB, rectObb, resolveContact } from './collision2d';
import {
  Atmosphere,
  CameraMode,
  DEFAULT_SETTINGS,
  GameSettings,
  QUALITY_PROFILES,
  QualityPreset,
  ViolenceLevel,
} from './settings';
import { Cabin } from './cabin';
import { dent, mend } from './dents';
import { Flyers } from './flyers';
import { Litter } from './litter';
import { music } from './music';
import { FrameGuard } from '../trouble';
import { arcadeSound } from './sound';
import { getHeadlightTexture, setFacadeBaseImages, setMaxAnisotropy, SKY_HAZE, SkyKind } from './textures';
import { buildPlayerCar, buildPoliceCar, buildTrafficCar, CarRig, sirenMats, VehicleKind, vehicleRadius } from './vehicles';
import {
  BLOCK_SIZE,
  BuildingRect,
  cellHash,
  CityCell,
  DISTRICT_LABELS,
  generateCityCell,
  getDistrictForCell,
  getTerrainHeight,
  getTerrainSlope,
  groundHeightAt,
  HALF_ROAD,
  RAMP_H,
  RAMP_HL,
  rampDeckHeightLocal,
  RampProp,
  resolveCircleRectCollision,
  SmashPropKind,
  TrafficLightProp,
} from './worldGen';

export interface HudEventCallout {
  id: number;
  text: string;
  tone: 'cyan' | 'gold' | 'red' | 'green';
}

export interface RadarBlip {
  /** World-space offset from the player (game units). */
  x: number;
  y: number;
  kind: 'police' | 'swat' | 'checkpoint' | 'medkit' | 'power' | 'heli';
}

export type GamePhase = 'menu' | 'playing' | 'gameover';
export type EndReason = 'wrecked' | 'busted' | 'time';

export interface RunOptions {
  /** Daily challenge: the run ends after this many seconds. */
  timeLimit?: number;
  mod?: DailyMod;
}

/** Things that happen to (or are done by) the driver; the HUD face reacts to each one. */
export type { FaceKind };

export interface FaceEvent {
  id: number;
  kind: FaceKind;
  /** 0..1 strength, e.g. damage size. */
  power: number;
}

export interface DriverSpeechEvent {
  id: number;
  text: string;
  duration: number;
}

export type ScreenGoreKind = 'blood_blast' | 'blood_streak' | 'blood_smear';

export interface ScreenSplatterItem {
  id: number;
  kind: ScreenGoreKind;
  x: number;
  y: number;
  scale: number;
  rot: number;
  alpha: number;
  slidePx: number;
  dripPx: number;
  slideSpeed: number;
  fadeRate: number;
}

interface StuckLensGore {
  obj: THREE.Object3D;
  startX: number;
  startY: number;
  startZ: number;
  x: number;
  y: number;
  z: number;
  baseScale: number;
  zFlatten: number;
  age: number;
  flyDur: number;
  maxAge: number;
  slideSpeed: number;
  rotZSpeed: number;
}

export interface HudSnapshot {
  phase: 'menu' | 'playing' | 'gameover';
  paused: boolean;
  score: number;
  coins: number;
  hp: number;
  maxHp: number;
  nitro: number;
  nitroActive: boolean;
  combo: number;
  comboTimer: number;
  wantedStars: number;
  /** 0..1: how close you are to losing the cops and dropping a star. */
  evade: number;
  /** Stars are on but no cop can see you: they are searching where you were last seen. */
  searching: boolean;
  wreckedPolice: number;
  splats: number;
  checkpoints: number;
  survivalSec: number;
  /** Points in the drift chain being built right now (0 when not drifting). */
  driftPts: number;
  /** Current drift angle (deg). */
  driftAngle: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  braking: boolean;
  airborne: boolean;
  steerVisual: number;
  splatterAlpha: number;
  screenSplatters: ScreenSplatterItem[];
  checkpointDistM: number;
  checkpointRelAngle: number;
  districtName: string;
  lastEvent: HudEventCallout | null;
  face: FaceEvent | null;
  driverSpeech: DriverSpeechEvent | null;
  hitFlash: number;
  cameraMode: CameraMode;
  realInterior: boolean;
  heading: number;
  px: number;
  py: number;
  radar: RadarBlip[];
  violence: ViolenceLevel;
  fps: number;
  effectiveScale: number;
  comboProgress: number;
  /** 0..1 rage meter; frenzy = seconds of rage mode left. */
  rage: number;
  frenzy: number;
  /** 0..1 arrest meter. */
  busted: number;
  buffs: Array<{ kind: PowerKind; left: number; max: number }>;
  timeLeft: number | null;
  stats: RunStats;
}

export interface RunResult {
  score: number;
  coins: number;
  wreckedPolice: number;
  splats: number;
  checkpoints: number;
  survivalSec: number;
  maxCombo: number;
  reason: EndReason;
  stats: RunStats;
}

export interface InputState {
  left: boolean;
  right: boolean;
  /** Optional proportional steering (-1..1) from touch-slide steering pad */
  steerAnalog: number;
  /** W / ↑ — gas pedal */
  throttle: boolean;
  /** S / ↓ — brake, reverse when stopped */
  brake: boolean;
  /** Space — handbrake */
  handbrake: boolean;
  /** Shift / N — nitrous (held) */
  nitro: boolean;
}

export const EMPTY_INPUT: InputState = {
  left: false,
  right: false,
  steerAnalog: 0,
  throttle: false,
  brake: false,
  handbrake: false,
  nitro: false,
};

/** Half length, half width (game units) and mass (kg) of every vehicle class. */
const VEHICLE_BODY: Record<VehicleKind, [number, number, number]> = {
  sedan: [13.5, 6.4, 1450],
  hatch: [13.5, 6.4, 1250],
  sport: [13.5, 6.4, 1400],
  muscle: [14.2, 6.6, 1720],
  taxi: [13.5, 6.4, 1450],
  suv: [13.5, 6.6, 2050],
  police: [13.5, 6.4, 1750],
  van: [17.2, 7.4, 2600],
  ambulance: [16.5, 6.8, 2550],
  pickup: [17.8, 7.8, 2300],
  monster: [16.5, 7.9, 2450],
  swat: [17.8, 8, 4200],
  rig: [19.5, 7.8, 3500],
  buggy: [12.5, 6.5, 1180],
  bus: [32, 9.2, 12500],
};

/** Street prop collision radius (game units) and mass (kg). */
const STREET_PROP_BODY: Record<SmashPropKind, [number, number]> = {
  cone: [2.4, 3],
  bench: [6, 55],
  cafe_table: [4.5, 22],
  dumpster: [8, 240],
  mailbox: [2.6, 48],
  barrier: [7, 38],
  bus_stop: [11, 210],
  kiosk: [8, 310],
  planter: [5, 175],
  fence: [12, 28],
  hay_bale: [4.8, 34],
  trash_can: [2.6, 14],
  trash_bag: [2.2, 6],
  tyre: [2.2, 11],
  utility_box: [4, 120],
  crate: [3, 16],
  cement_bag: [2, 22],
};

interface ActivePolice {
  /** Seconds the AI driver is dazed after a hit (no steering / throttle). */
  stun: number;
  spin: number;
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  kind: 'police' | 'swat';
  rig: CarRig;
  wheelSpin: number;
  /** Has a clear view of the player right now (re-checked a few times a second). */
  sees: boolean;
  losT: number;
  passSide?: number;
  touchedAt?: number;
}

interface ActiveTrafficCar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  laneAngle: number;
  axis: 'x' | 'y';
  dir: number;
  lanePerp: number;
  speed: number;
  cur: number;
  smashedTimer: number;
  spin: number;
  damaged: boolean;
  hp: number;
  maxHp: number;
  color: number;
  kind: VehicleKind;
  radius: number;
  rig: CarRig;
  wheelSpin: number;
  /** Signed distance along this car's axis last frame, for near-miss detection. */
  passSide?: number;
  touchedAt?: number;
}

interface FlyingCarPart {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  radius: number;
  isWheel: boolean;
}

interface ActiveLiving {
  id: string;
  cellKey: string;
  x: number;
  y: number;
  z: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  patrolAxis: 'x' | 'y';
  dir: number;
  /** Standing still in a dense crowd / topluluk until scared. */
  idle: boolean;
  face: number;
  animPhase: number;
  fleeing: boolean;
  alive: boolean;
  flying: number;
  spinX: number;
  spinZ: number;
  rotX: number;
  rotZ: number;
  archetypeIdx: number;
  scale: number;
  tint: THREE.Color;
  gender: 'female' | 'male';
  dead?: 'flying' | 'corpse' | 'shredded' | 'vanish';
  corpseAge?: number;
  severed?: Set<string>;
  crushCd?: number;
  /** What kind of person this is, 0..1: some freeze, some film, some run with their arms up. */
  mood: number;
  pose?: CrowdClipName;
  poseT: number;
  lieZ?: number;
  /** Seconds left of dragging its broken body across the asphalt (survived a slow hit). */
  crawl?: number;
  moanT?: number;
  trail?: number;
}

/**
 * Streamed city blocks hold thousands of objects that never move, and walking them all to refresh
 * matrices every frame cost ~10% of the main thread. Only blocks marked dirty and the few objects
 * registered as moving (spinning coins, knocked-over props) are refreshed.
 */
class StaticCellGroup extends THREE.Group {
  public dirty = true;
  public readonly moving = new Set<THREE.Object3D>();

  public override add(...objects: THREE.Object3D[]): this {
    this.dirty = true;
    return super.add(...objects);
  }

  public override updateMatrixWorld(force?: boolean) {
    if (!this.visible) return;
    if (this.dirty || force) {
      super.updateMatrixWorld(true);
      this.dirty = false;
      return;
    }
    for (const o of this.moving) {
      if (o.parent) o.updateMatrixWorld(true);
      else this.moving.delete(o);
    }
  }
}

interface CellRuntime {
  key: string;
  cell: CityCell;
  group: StaticCellGroup;
  midGroup: THREE.Group;
  clutterGroup: THREE.Group;
  detailLevel: 'horizon' | 'full';
  lastUsedFrame: number;
  fountainMesh: THREE.Group | null;
  buildingMeshes: Map<string, THREE.Group>;
  /** All intact buildings of the block merged per material (a handful of draw calls per block). */
  bldBatch: THREE.Group | null;
  /** The street stands, these houses are still to be put up. */
  houses?: BuildingRect[];
  treeMeshes: Map<string, THREE.Group>;
  lampMeshes: Map<string, THREE.Group>;
  coinMeshes: Map<string, THREE.Mesh>;
  rampMeshes: THREE.Object3D[];
  smashMeshes: Map<string, THREE.Group>;
  parkedRigs: Map<string, CarRig>;
  hydrantMeshes: Map<string, THREE.Group>;
  barrelMeshes: Map<string, THREE.Group>;
  medkitMeshes: Map<string, THREE.Group>;
  trafficLights: { prop: TrafficLightProp; rig: TrafficLightRig; axis: 'x' | 'y' }[];
}

interface BuildingShard {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  half: number;
  age: number;
  delay: number;
  settled: boolean;
}

interface Collapse {
  rt: CellRuntime;
  b: BuildingRect;
  mesh: THREE.Group;
  baseY: number;
  t: number;
  dur: number;
  dustTimer: number;
}

interface AtmosDef {
  sky: SkyKind;
  night: number;
  /** Street lamps: how bright they burn, how much of their light hangs in the air. */
  lamps: [number, number];
  fog: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  sun: number;
  sunI: number;
  sunDir: [number, number, number];
  env: number;
  exposure: number;
  bloom: number;
  bloomThreshold: number;
  wet: number;
  rain: number;
  headlight: number;
  /** The sky as puddles show it: over the roofs, and overhead. */
  water: [number, number];
  /** Sun shafts between the houses. */
  shaft: number;
  /** Low mist: colour, amount per unit of way, height, most it may cover. */
  mist: [number, number, number, number];
  /** Colour grading: tint of the shadows and of the lights, contrast, saturation. */
  grade: { shade: [number, number, number]; light: [number, number, number]; contrast: number; sat: number };
}

const hazeOf = (k: SkyKind) => parseInt(SKY_HAZE[k].slice(1), 16);
const ATMOS: Record<Atmosphere, AtmosDef> = {
  sunset: {
    sky: 'sunset', night: 0.6, lamps: [0.3, 0.02], fog: hazeOf('sunset'), fogNear: 420, fogFar: 1480,
    hemiSky: 0xd59a9c, hemiGround: 0x5a3c3a, hemi: 1.25, sun: 0xffb27a, sunI: 4.2, sunDir: [-0.72, 0.42, 0.56],
    env: 0.2, exposure: 1.12, bloom: 0.26, bloomThreshold: 1.15, wet: 0.14, rain: 0, headlight: 0.6,
    water: [0x84443a, 0x55241e], shaft: 0.5, mist: [0xb06a5a, 0.0007, 24, 0.24], grade: { shade: [0.93, 0.98, 1.1], light: [1.05, 1.0, 0.93], contrast: 1.07, sat: 1.05 },
  },
  neon: {
    sky: 'night', night: 1, lamps: [1, 0.05], fog: hazeOf('night'), fogNear: 300, fogFar: 1360,
    hemiSky: 0x7c8fae, hemiGround: 0x2c2524, hemi: 0.62, sun: 0x9db4d6, sunI: 0.5, sunDir: [0.45, 0.8, -0.38],
    env: 0.09, exposure: 1.2, bloom: 0.6, bloomThreshold: 0.95, wet: 0.86, rain: 0, headlight: 1,
    water: [0x55423c, 0x262b38], shaft: 0, mist: [0x2e2a30, 0.0009, 22, 0.34], grade: { shade: [0.92, 1.01, 1.07], light: [1.04, 1.0, 0.95], contrast: 1.1, sat: 1.0 },
  },
  rain: {
    sky: 'rain', night: 0.9, lamps: [0.85, 0.09], fog: hazeOf('rain'), fogNear: 300, fogFar: 1220,
    hemiSky: 0x9db2cc, hemiGround: 0x38424e, hemi: 0.98, sun: 0xb4c6e0, sunI: 1.1, sunDir: [0.3, 0.85, 0.42],
    env: 0.17, exposure: 1.12, bloom: 0.7, bloomThreshold: 0.9, wet: 1, rain: 1, headlight: 0.9,
    water: [0x3f4e60, 0x2a3746], shaft: 0, mist: [0x55687c, 0.0012, 24, 0.42], grade: { shade: [0.92, 1.0, 1.08], light: [1.0, 1.01, 0.98], contrast: 1.08, sat: 0.94 },
  },
  fog: {
    sky: 'fog', night: 0.7, lamps: [0.6, 0.2], fog: hazeOf('fog'), fogNear: 70, fogFar: 780,
    hemiSky: 0xc9cfca, hemiGround: 0x5c5f5a, hemi: 1.22, sun: 0xd8dcd2, sunI: 1.1, sunDir: [0.2, 0.9, 0.3],
    env: 0.22, exposure: 1.02, bloom: 0.6, bloomThreshold: 0.95, wet: 0.45, rain: 0, headlight: 0.9,
    water: [0x949a96, 0x868b87], shaft: 0.14, mist: [0x9ea39a, 0.0011, 20, 0.4], grade: { shade: [0.95, 1.01, 1.02], light: [1.02, 1.01, 0.96], contrast: 1.05, sat: 0.9 },
  },
};

/** The paints of a real street: greys and silvers first, a few strong colours between them. */
const TRAFFIC_COLORS = [0x343b45, 0x767e89, 0x8f2328, 0x28508a, 0x3a6b4c, 0x9c8260, 0xc4c7ca, 0x4a4f56, 0xa8482c, 0x8d949d];
const TRAFFIC_KINDS: [VehicleKind, number][] = [
  ['sedan', 30],
  ['hatch', 18],
  ['suv', 16],
  ['van', 11],
  ['taxi', 10],
  ['pickup', 8],
  ['bus', 6],
];
const UP = new THREE.Vector3(0, 1, 0);

/** Gravity for jumps: real g with a 1.55× arcade punch factor so flights feel soaring yet snappy. */
const JUMP_GRAVITY = 9.81 * UNITS_PER_M * 1.55;

// Post FX: speed blur, colour grading, film grain, vignette, damage pulse & nitro chromatic speed-split (after tone mapping).
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.55 },
    uDamage: { value: 0 },
    uNitro: { value: 0 },
    tDepth: { value: null as THREE.Texture | null },
    uProjInv: { value: new THREE.Matrix4() },
    uThen: { value: new THREE.Matrix4() },
    uCar: { value: new THREE.Matrix4() },
    uCarHalf: { value: new THREE.Vector2(14, 7) },
    uBlur: { value: 0 },
    uAspect: { value: 1.78 },
    uTime: { value: 0 },
    uShade: { value: new THREE.Vector3(1, 1, 1) },
    uLight: { value: new THREE.Vector3(1, 1, 1) },
    uTone: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uDamage;
    uniform float uNitro;
    uniform sampler2D tDepth;
    uniform mat4 uProjInv;
    uniform mat4 uThen;  // where this frame's view space was on the screen one frame ago
    uniform mat4 uCar;   // view space to the player's car, which rides with the camera and stays sharp
    uniform vec2 uCarHalf;
    uniform float uBlur;
    uniform float uAspect;
    uniform float uTime;
    uniform vec3 uShade;
    uniform vec3 uLight;
    uniform vec2 uTone;
    varying vec2 vUv;
    vec3 viewAt(vec2 uv) { vec4 p = uProjInv * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    bool onCar(vec3 p) { vec3 q = (uCar * vec4(p, 1.0)).xyz; return abs(q.x) < uCarHalf.x + 2.0 && abs(q.z) < uCarHalf.y + 1.5 && q.y > 0.35 && q.y < 14.0; }
    vec3 smear(vec3 here) {
      vec3 p = viewAt(vUv);
      if (onCar(p) || -p.z < 9.0) return here;
      vec4 then = uThen * vec4(p, 1.0);
      if (then.w <= 0.0) return here;
      vec2 v = (vUv - (then.xy / then.w * 0.5 + 0.5)) * uBlur;
      float l = length(v * vec2(uAspect, 1.0));
      if (l < 0.0012) return here;
      v *= min(1.0, 0.045 / l);
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      vec3 sum = here;
      float w = 1.0;
      for (int i = 0; i < 7; i++) {
        vec2 uv = vUv + v * ((float(i) + j + 0.5) / 7.0 - 0.5);
        if (onCar(viewAt(uv))) continue; // the car does not bleed into the street
        sum += texture2D(tDiffuse, uv).rgb;
        w += 1.0;
      }
      return sum / w;
    }
    void main() {
      vec2 d = vUv - 0.5;
      float r = length(d);
      vec4 c = texture2D(tDiffuse, vUv);
      if (uBlur > 0.0) c.rgb = smear(c.rgb);
      if (uNitro > 0.001) {
        vec2 off = d * r * 0.007 * uNitro; // only a breath at the rim: more reads as a broken picture
        // Only the shift is added: taking the sharp picture over would undo the speed blur in red and blue
        vec3 raw = texture2D(tDiffuse, vUv).rgb;
        float part = uBlur > 0.0 ? 0.5 : 1.0;
        c.r = max(0.0, c.r + (texture2D(tDiffuse, vUv + off).r - raw.r) * part);
        c.b = max(0.0, c.b + (texture2D(tDiffuse, vUv - off).b - raw.b) * part);
      }
      float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(lum), c.rgb, uTone.y) * mix(uShade, uLight, smoothstep(0.05, 0.75, lum));
      c.rgb = clamp((c.rgb - 0.42) * uTone.x + 0.42, 0.0, 1.0);
      float v = smoothstep(0.95, 0.25, r * 1.18);
      c.rgb *= mix(1.0, v, uVignette);
      // Grain hides the bands in smooth skies and dark walls
      c.rgb += (fract(sin(dot(gl_FragCoord.xy + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
      float edge = smoothstep(0.32, 0.78, r);
      c.rgb = mix(c.rgb, vec3(0.55, 0.02, 0.02), edge * uDamage * 0.6);
      gl_FragColor = vec4(c.rgb, 1.0);
    }
  `,
};

// GPU rain: static streak buffer animated entirely in the vertex shader around the camera.
function buildRain(count: number): THREE.LineSegments {
  const pos = new Float32Array(count * 6);
  const end = new Float32Array(count * 2);
  const seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 520 - 260;
    const y = Math.random() * 320;
    const z = Math.random() * 520 - 260;
    const s = Math.random();
    pos.set([x, y, z, x, y, z], i * 6);
    end[i * 2] = 0;
    end[i * 2 + 1] = 1;
    seed[i * 2] = s;
    seed[i * 2 + 1] = s;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Color(0.55, 0.62, 0.75) },
      uOpacity: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      attribute float aEnd;
      attribute float aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      varying float vA;
      void main() {
        float speed = 520.0 + aSeed * 260.0;
        float y = mod(position.y - uTime * speed, 320.0);
        vec3 w = vec3(uCenter.x + position.x, uCenter.y - 110.0 + y, uCenter.z + position.z);
        float len = 10.0 + aSeed * 8.0;
        w += vec3(-0.12, 1.0, 0.05) * len * aEnd;
        vA = 1.0 - aEnd * 0.85;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vA;
      void main() { gl_FragColor = vec4(uColor, uOpacity * vA); }
    `,
    transparent: true,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(g, m);
  lines.frustumCulled = false;
  lines.renderOrder = 20;
  return lines;
}

function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function pickWeighted<T>(list: [T, number][]): T {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [v, w] of list) {
    r -= w;
    if (r <= 0) return v;
  }
  return list[0][0];
}

export class StackDriftEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer!: EffectComposer;
  private renderPass!: StreetRenderPass;
  /** Mirrors in wet streets, sun shafts, mist; null on the lighter levels. */
  private screenPass: StreetScreenPass | null = null;
  private lastView = new THREE.Matrix4();
  private lastCam = new THREE.Vector3();
  private speedBlur = true;
  private bloomPass!: UnrealBloomPass;
  private gradePass!: ShaderPass;
  private renderW = 1;
  private renderH = 1;

  private onHud: (snap: HudSnapshot) => void;
  private onGameOver: (final: RunResult) => void;
  private onLoading?: (progress: number, done: boolean) => void;

  public input: InputState = { ...EMPTY_INPUT };

  private phase: 'menu' | 'playing' | 'gameover' = 'menu';
  private paused = false;
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private selectedCar: CarSpec = CARS[0];
  private selectedDriverId: DriverId = 'butcher';
  private worldReady = false;
  private disposed = false;

  // Lighting rig (constant light count → no shader recompiles at runtime)
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sunDir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();
  private headlight: THREE.SpotLight;
  private copRed: THREE.PointLight;
  private copBlue: THREE.PointLight;
  private flashLight: THREE.PointLight;
  private cpLight: THREE.PointLight;
  private flashLevel = 0;
  private lightning = 0;
  private lightningTimer = 8;
  private skyKey = '';
  private rain: THREE.LineSegments | null = null;
  private horizonFloor: THREE.Mesh;

  // World groups
  private worldGroup = new THREE.Group();
  private readonly lamps = buildStreetLamps();
  private readonly litter = new Litter();
  private readonly flyers = new Flyers();
  private steamClock = 0;
  private entityGroup = new THREE.Group();
  private crowd = new InstancedCrowd();
  private fx = new FxSystem();
  private gore = new GoreSystem();

  // Player state
  private px = 0;
  private py = 0;
  private pvx = 0;
  private pvy = 0;
  private pz = 0;
  private pvz = 0;
  private pGround = 0;
  private pAngle = 0;
  private hp = 100;
  private maxHp = 100;
  private nitro = 65;
  private nitroActive = false;
  private invulnTimer = 0;
  private rampCooldown = 0;
  /** True while the wheels are on a ramp deck (driving, not flying). */
  private rampOn = false;
  private steerVisual = 0;
  private bloodTireTimer = 0;
  private splatterAlpha = 0;
  private screenSplatters: ScreenSplatterItem[] = [];
  private lensGoreGroup = new THREE.Group();
  private lensGore: StuckLensGore[] = [];
  private braking = false;
  private wheelSpin = 0;
  // The body leans, dives and squats on springs: it overshoots and settles like a real car
  private mist = new THREE.Color();
  private pops = 0;
  private popIn = 0;
  private lastGas = 0;
  private wasShift = false;
  private bodyRoll = new Spring(1.75, 0.42);
  private bodyPitch = new Spring(1.95, 0.44);
  private camRoll = new Spring(1.3, 0.8);
  private fovKick = new Spring(1.5, 0.55);
  /** Dip of the camera after a landing. */
  private camDip = new Spring(2.1, 0.5);
  /** The driver's head: thrown forward by the brakes and outwards in bends. */
  private headLong = new Spring(1.8, 0.6);
  private headLat = new Spring(1.6, 0.65);
  private wheelDroop = new Spring(4, 0.6);
  private airPitch = 0;
  private tyreAt = [{ x: 0, y: 0, on: false }, { x: 0, y: 0, on: false }];
  private rootSlope = 0;
  private pad = new PadInput();
  private lastForward = 0;
  private playerRig: CarRig | null = null;
  private carState: CarState = createCarState();
  private nitroBurst = 0;
  private kerbJolt = 0;
  /** Shaped driver inputs (keyboard / touch → smooth, analogue-like). */
  private steerIn = 0;
  private camLong = 0;
  private camLat = 0;
  private throttleIn = 0;
  private brakeIn = 0;
  private suspBounce = 0;
  private suspVel = 0;
  // GTA-style heat: police only show up once you commit crimes
  private heat = 0;
  private crimeQuiet = 0;
  // Evading: cops chase what they can see; out of sight they search your last known spot.
  private evade = 0;
  private lastSeenX = 0;
  private lastSeenY = 0;
  private seenAgo = 99;
  private maxStarsRun = 0;

  // Live cross-device Web Auto-FPS Optimizer
  private fpsEma = 60;
  private dynScale = 1.0;
  private aoPass: Pass | null = null;
  private lowFpsAccum = 0;
  private highFpsAccum = 0;

  // Score & loop stats
  private score = 0;
  private runCoins = 0;
  private readonly comboM = new ComboMeter();
  private readonly rage = new RageMeter();
  private stats: RunStats = freshStats();
  private runOpts: RunOptions = {};
  private bust = 0;
  private copsNear = 0;
  private buffs: Partial<Record<PowerKind, number>> = {};
  private megaK = 1;
  private powers: Array<{ x: number; y: number; kind: PowerKind; mesh: THREE.Group }> = [];
  private powerTimer = 6;
  private heli: { rig: HeliRig; x: number; y: number; z: number; spotX: number; spotY: number; orbit: number; leaving: boolean } | null = null;
  private heliCooldown = 0;
  private nearChain = 0;
  private nearTimer = 0;
  private airT = 0;
  private stillT = 0;
  private slowT = 0;
  private slowK = 1;
  private slowCooldown = 0;
  private scoreFrac = 0;
  private get combo(): number {
    return this.comboM.level;
  }
  private driftAccum = 0;
  private driftChain = 0;
  private driftGap = 0;
  private wreckedPolice = 0;
  private splats = 0;
  private checkpointsCleared = 0;
  private survivalSec = 0;
  private wantedStars = 1;
  private eventCounter = 0;
  private lastEvent: HudEventCallout | null = null;
  private faceEvent: FaceEvent | null = null;
  private faceCounter = 0;
  private faceFrame = -1;
  private driverSpeech: DriverSpeechEvent | null = null;
  private speechCounter = 0;
  private lastCaptionAt = 0;
  private cruiseLineTimer = 8.5;
  private hitFlash = 0;
  private buildingsDestroyed = 0;
  private lastVisibleLiving = 0;
  private crowdVisLast = 0;
  private crowdPanicBoost = 0;
  private crowdVisRadius = 420;
  private readonly crowdFrustum = new THREE.Frustum();
  private readonly crowdProj = new THREE.Matrix4();
  private readonly crowdSphere = new THREE.Sphere();
  private frameNo = 0;

  // Crazy Taxi checkpoint
  private checkpointX = BLOCK_SIZE * 2;
  private checkpointY = 0;
  private checkpoint: CheckpointRig | null = null;

  // Dynamic entities & AAA Two-Ring (7x7 Horizon + 5x5 Full) Hysteresis LRU Streaming
  private cells = new Map<string, CellRuntime>();
  private cellCache = new Map<string, CellRuntime>();
  private streamCx = 0;
  private streamCy = 0;
  private streamInit = false;
  private collectedIds = new Set<string>();
  private livingCells = new Set<string>();
  /** The place around which every street is finished: until the car leaves it there is nothing to do. */
  private streamDone = '';
  private streamAt = 0;
  private police: ActivePolice[] = [];
  private traffic: ActiveTrafficCar[] = [];
  private carParts: FlyingCarPart[] = [];
  private carPartGeos: { panel: THREE.BoxGeometry; hood: THREE.BoxGeometry; bumper: THREE.BoxGeometry; wheel: THREE.CylinderGeometry; engine: THREE.BoxGeometry } | null = null;
  private living: ActiveLiving[] = [];
  private collapses: Collapse[] = [];
  private shards: BuildingShard[] = [];
  private nextPoliceId = 1;
  private policeSpawnTimer = 2.4;

  // Camera smoothing
  private view = new ClearView();
  private camPos = new THREE.Vector3(0, 60, 120);
  private camTarget = new THREE.Vector3(0, 0, 0);
  private chaseYaw = 0;
  private camBoom = 1;
  private shake = new CameraShake();
  private hitStopTimer = 0;
  private smokeTimer = 0;
  private menuOrbit = 0;

  // Timing
  private rafId = 0;
  /** Short landscape phone screen: touch controls cover the lower corners, so the cockpit eye sits higher. */
  private compactView = false;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private elapsed = 0;
  private tmpV = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpV3 = new THREE.Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    onHud: (snap: HudSnapshot) => void,
    onGameOver: (final: RunResult) => void,
    initial?: GameSettings,
    onLoading?: (progress: number, done: boolean) => void
  ) {
    this.onHud = onHud;
    this.onGameOver = onGameOver;
    this.onLoading = onLoading;
    if (initial) this.settings = { ...initial };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(1);
    // Reading back every program log stalls the first frame; errors only matter while developing
    this.renderer.debug.checkShaderErrors = !!import.meta.env?.DEV;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setMaxAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x221218, 560, 1480);
    this.camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.6, 3400);
    // Attach camera to scene with balanced low-key horror close-range lights (range 7.5u = zero bleed onto car/road)
    // so REAL 3D severed human limbs, 3D sculpted organs & dark wet crimson 3D blood droplets stay dark, glossy & realistic!
    const lensKeyLight = new THREE.PointLight(0xffe6dc, 3.2, 7.5, 1.2);
    lensKeyLight.position.set(0.85, 1.15, -0.45);
    const lensFillLight = new THREE.PointLight(0x8a2024, 1.1, 7.0, 1.2);
    lensFillLight.position.set(-1.1, -0.65, -0.55);
    this.camera.add(lensKeyLight, lensFillLight);
    this.camera.add(this.lensGoreGroup);
    this.scene.add(this.camera);

    // Continuous distant dark ground skirt underneath streamed 5x5 city blocks so the road/world NEVER ends in a black void cliff!
    this.horizonFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x180d12 })
    );
    this.horizonFloor.position.set(0, -28, 0);
    this.horizonFloor.frustumCulled = false;
    this.scene.add(this.horizonFloor);

    this.hemi = new THREE.HemisphereLight(0x7c484c, 0x181014, 0.64);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 1100;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.55;
    this.headlight = new THREE.SpotLight(0xfff1d6, 0, 420, 0.6, 0.35, 1.55);
    this.headlight.map = getHeadlightTexture();
    // Starts in front of the bumper, so the car does not stand in its own light
    this.headlight.shadow.camera.near = 5;
    this.headlight.shadow.mapSize.set(1024, 1024);
    this.headlight.shadow.bias = -0.0015;
    this.headlight.shadow.normalBias = 0.25;
    this.copRed = new THREE.PointLight(0xff2020, 0, 170, 1.5);
    this.copBlue = new THREE.PointLight(0x2050ff, 0, 170, 1.5);
    this.flashLight = new THREE.PointLight(0xffa048, 0, 420, 1.3);
    this.cpLight = new THREE.PointLight(0xdc2626, 0, 220, 1.4);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.headlight, this.headlight.target, this.copRed, this.copBlue, this.flashLight, this.cpLight);

    this.scene.add(this.worldGroup, this.lamps.group, this.litter.mesh, this.flyers.mesh, this.entityGroup, this.crowd.group, this.fx.group, this.gore.group);

    this.buildComposer();
    this.applyQuality();
    this.applyAtmosphere();
    arcadeSound.preload();
    arcadeSound.setMuted(this.settings.muted);
    arcadeSound.setVolume(this.settings.volume);
    arcadeSound.setMix(this.settings.engineVolume, this.settings.sfxVolume, this.settings.screamVolume);
    music.setVolume(this.settings.musicVolume);
    music.setMood(this.settings.atmosphere);
    this.updateResolution();

    const finishLoading = () => {
      if (this.disposed) return;
      const pbr = realisticAssets.bundle.pbr;
      setFacadeBaseImages(pbr.brick.map?.image, pbr.concrete.map?.image, pbr.metal.map?.image);
      this.rebuildWorld();
      this.applyAtmosphere();
      try {
        this.prewarm();
      } catch (err) {
        console.warn('prewarm failed', err);
      }
      this.onLoading?.(1, true);
    };
    this.onLoading?.(0, false);
    Promise.all([realisticAssets.loadAll(this.renderer, this.profile.fineFacades, (p) => this.onLoading?.(p, false)), this.loadSky()]).then(finishLoading);
  }

  /**
   * Draws one hidden frame containing everything that normally appears for the first time mid-run
   * (police, explosions, gore, decals), so shader compilation happens behind the loading bar.
   */
  private prewarm() {
    arcadeSound.prepare();
    const x = this.px;
    const y = this.py;
    const h = this.pGround;
    const extras = new THREE.Group();
    for (const kind of ['police', 'police', 'swat'] as const) extras.add(buildPoliceCar(kind).root);
    for (const [kind] of TRAFFIC_KINDS) extras.add(buildTrafficCar(kind, TRAFFIC_COLORS[0]).root);
    extras.add(this.view.glazed(buildPoliceCar('swat')), this.view.glazed(buildPoliceCar('police')), this.view.glazed(buildTrafficCar('taxi', TRAFFIC_COLORS[0])));
    for (const kind of POWER_KINDS) extras.add(buildPowerCrate(kind));
    const heli = buildHelicopter();
    extras.add(heli.root, heli.beam, heli.pool);
    // Torn limbs and the drops on the lens: without these the very first hit froze for half a second
    extras.add(realisticAssets.prepareGore(), createBloodGlobuleMesh());
    // The rooms a house falls into
    extras.add(roomShardsForWarmup());
    // Cloth hangs still and settled before the first house with an awning comes up
    for (const c of [awningMesh(40, '#6e2024'), flagMesh('#a3262b'), bannerMesh(0), washingMesh()]) {
      const drawn = new THREE.InstancedMesh(c.geometry, c.material, 1);
      drawn.setMatrixAt(0, c.matrix);
      extras.add(drawn);
    }
    extras.position.set(x + 60, h, y);
    this.scene.add(extras);
    this.fx.explosion(x + 40, y, h + 4, true);
    for (const k of ['blood', 'water', 'dust', 'star', 'nitro', 'leaf'] as const) this.fx.sprite(k, x + 40, y, h + 5, 0, 0, 0, 4, 1, 0xffffff);
    this.fx.decal('splat', x + 40, y, 8, 8, 0, 0x5a0507);
    this.fx.decal('skid', x + 40, y, 3, 8, 0, 0x0a0b0d);
    this.shedCarParts(x + 40, y, 0, 0, 0x661a1d, 5);
    this.gore.spillOrgans(x + 40, y, h + 6, 0, 0, 6, 20);
    this.gore.addPool(x + 40, y, 12, 1);
    this.fx.update(0.016);
    this.updateGore(0.016);
    const culled: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (o.frustumCulled && (extras === o.parent || extras === o.parent?.parent || o.parent === this.entityGroup)) {
        o.frustumCulled = false;
        culled.push(o);
      }
    });
    // The inside of the car is drawn once too, or the first look through the windscreen stutters
    const inside = (this.playerRig?.showInCockpit ?? []).filter((o) => !o.visible);
    for (const o of inside) o.visible = true;
    // Same target as a real frame: a program made for the screen would be compiled a second time in the run
    const composed = this.settings.bloom;
    if (composed) this.renderer.setRenderTarget(this.composer.renderTarget2);
    this.renderer.compile(this.scene, this.camera);
    this.renderer.render(this.scene, this.camera);
    if (composed) {
      this.renderer.setRenderTarget(null);
      this.composer.render(0.016);
    }
    for (const o of culled) o.frustumCulled = true;
    for (const o of inside) o.visible = false;
    this.scene.remove(extras);
    for (const cp of this.carParts) this.entityGroup.remove(cp.mesh);
    this.carParts = [];
    this.fx.clear();
    this.gore.clear();
  }

  // ───────────────────────────── Settings / quality ─────────────────────────────
  private get profile() {
    return QUALITY_PROFILES[this.settings.qualityPreset];
  }

  /** Undoes everything `lightenLoad` took away. */
  private restoreEffects() {
    this.bloomPass.enabled = this.settings.bloom;
    if (this.aoPass) this.aoPass.enabled = true;
    this.speedBlur = true;
    if (this.screenPass) this.screenPass.mirror = this.screenPass.shafts = true;
    this.sun.shadow.intensity = this.headlight.shadow.intensity = 1;
    this.headlight.shadow.autoUpdate = true;
    this.renderer.shadowMap.autoUpdate = true;
  }

  /**
   * One step down for a machine that cannot keep up. Every step must leave the shader programs alone: leaving the
   * composer or switching the shadow map off changes all of them at once, and compiling them froze the game for seconds.
   */
  private lightenLoad() {
    if (this.aoPass?.enabled) {
      this.aoPass.enabled = false;
    } else if (this.screenPass && this.speedBlur) {
      this.speedBlur = false;
      this.headlight.shadow.intensity = 0;
      this.headlight.shadow.autoUpdate = false;
    } else if (this.screenPass?.mirror) {
      this.screenPass.mirror = this.screenPass.shafts = false;
    } else if (this.bloomPass.enabled) {
      this.bloomPass.enabled = false;
    } else if (this.dynScale > 0.78) {
      this.dynScale = Math.max(0.78, +(this.dynScale - 0.1).toFixed(2));
      this.updateResolution();
    } else if (this.renderer.shadowMap.enabled && this.sun.shadow.intensity > 0) {
      this.sun.shadow.intensity = this.headlight.shadow.intensity = 0;
      this.renderer.shadowMap.autoUpdate = false;
    }
  }

  private buildComposer() {
    const samples = this.profile.msaa;
    const rt = new THREE.WebGLRenderTarget(Math.max(1, this.renderW), Math.max(1, this.renderH), { type: THREE.HalfFloatType, samples, depthTexture: this.profile.ao || this.profile.mirrorSteps ? sceneDepth() : null });
    if (this.composer) this.composer.dispose();
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(1);
    this.renderPass = new StreetRenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.max(1, this.renderW), Math.max(1, this.renderH)), 0.8, 0.55, 0.86);
    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.renderPass);
    this.aoPass = this.profile.ao ? makeContactShadows(this.scene, this.camera) : null;
    if (this.aoPass) this.composer.addPass(this.aoPass);
    this.screenPass?.dispose();
    this.screenPass = this.profile.mirrorSteps ? new StreetScreenPass(this.camera, this.profile.mirrorSteps, this.scene.fog as THREE.Fog) : null;
    if (this.screenPass) this.composer.addPass(this.screenPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.gradePass);
    frameDepth.readers = [this.gradePass.uniforms.tDepth];
    this.composer.setSize(Math.max(1, this.renderW), Math.max(1, this.renderH));
  }

  /** Applies every changed setting; cheap to call with an unchanged object. */
  public applySettings(next: GameSettings) {
    const prev = this.settings;
    this.settings = { ...next };
    if (prev.muted !== next.muted) arcadeSound.setMuted(next.muted);
    if (prev.volume !== next.volume) arcadeSound.setVolume(next.volume);
    if (prev.engineVolume !== next.engineVolume || prev.sfxVolume !== next.sfxVolume || prev.screamVolume !== next.screamVolume) {
      arcadeSound.setMix(next.engineVolume, next.sfxVolume, next.screamVolume);
    }
    if (prev.musicVolume !== next.musicVolume) music.setVolume(next.musicVolume);
    if (prev.atmosphere !== next.atmosphere) music.setMood(next.atmosphere);
    if (prev.qualityPreset !== next.qualityPreset) {
      this.dynScale = 1.0;
      this.buildComposer();
      this.applyQuality();
      this.applyAtmosphere();
      this.updateResolution();
    } else if (prev.shadows !== next.shadows || prev.hdrReflections !== next.hdrReflections || prev.bloom !== next.bloom) {
      this.applyQuality();
      this.applyAtmosphere();
    }
    if (prev.atmosphere !== next.atmosphere) this.applyAtmosphere();
    if (prev.renderScale !== next.renderScale || prev.autoOptimize !== next.autoOptimize) {
      if (!next.autoOptimize) {
        this.dynScale = 1.0;
        this.restoreEffects();
      }
      this.updateResolution();
    }
    if (prev.cameraMode !== next.cameraMode) this.setCameraMode(next.cameraMode);
  }

  public setQuality(preset: QualityPreset) {
    this.applySettings({ ...this.settings, qualityPreset: preset });
  }
  public setAtmosphere(a: Atmosphere) {
    this.applySettings({ ...this.settings, atmosphere: a });
  }
  public setViolence(v: ViolenceLevel) {
    this.settings.violence = v;
  }

  private applyQuality() {
    const p = this.profile;
    const shadows = this.settings.shadows && p.shadowMapSize > 0;
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    this.headlight.castShadow = shadows && p.beamShadows;
    // The beam picture costs a lookup on every surface: weak devices get a plain cone
    this.headlight.map = this.settings.qualityPreset === 'low' ? null : getHeadlightTexture();
    this.headlight.penumbra = this.headlight.map ? 0.35 : 0.9;
    if (shadows) {
      const size = p.shadowMapSize;
      if (this.sun.shadow.mapSize.x !== size) {
        this.sun.shadow.mapSize.set(size, size);
        this.sun.shadow.map?.dispose();
        (this.sun.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
      }
      const ext = size >= 3000 ? 260 : size >= 1536 ? 175 : 140;
      const cam = this.sun.shadow.camera;
      cam.left = -ext;
      cam.right = ext;
      cam.top = ext;
      cam.bottom = -ext;
      cam.updateProjectionMatrix();
      this.sun.shadow.radius = p.softShadows ? 2.4 : 1;
      this.sun.shadow.blurSamples = p.softShadows ? 8 : 4;
    }
    this.fx.setParticleLimit(p.particleLimit);
    setGroundDetail(this.settings.qualityPreset !== 'low');
    this.restoreEffects();
    // Re-mount missing / drop extra blocks for the new streaming radius.
    if (this.worldReady) this.streamChunks();
    if (this.rain) {
      this.scene.remove(this.rain);
      this.rain.geometry.dispose();
      this.rain = null;
    }
  }

  /** Hangs the photographed sky for this weather; until it has arrived the last one (or plain haze) stays up. */
  private loadSky(): Promise<void> {
    const kind = ATMOS[this.settings.atmosphere].sky;
    const key = kind + (this.settings.qualityPreset === 'ultra' ? '' : '_s');
    if (this.skyKey === key) return Promise.resolve();
    this.skyKey = key;
    return new Promise((done) => {
      new THREE.TextureLoader().load(
        `${import.meta.env.BASE_URL}assets/sky/${key}.webp`,
        (t) => {
          if (this.disposed || this.skyKey !== key) t.dispose();
          else {
            t.mapping = THREE.EquirectangularReflectionMapping;
            t.colorSpace = THREE.SRGBColorSpace;
            t.generateMipmaps = false;
            t.minFilter = THREE.LinearFilter;
            const old = this.scene.background;
            this.scene.background = t;
            if (old instanceof THREE.Texture) old.dispose();
          }
          done();
        },
        undefined,
        () => {
          this.scene.background = new THREE.Color(ATMOS[this.settings.atmosphere].fog);
          done();
        }
      );
    });
  }

  private applyAtmosphere() {
    const a = ATMOS[this.settings.atmosphere];
    const p = this.profile;
    setNightFactor(a.night);
    this.lamps.setLook(a.lamps[0], this.settings.qualityPreset === 'low' ? 0 : a.lamps[1], this.settings.qualityPreset !== 'low');
    setWetness(a.wet);
    setGroundWater(a.wet, a.rain, new THREE.Color(a.water[0]), new THREE.Color(a.water[1]));
    void this.loadSky();
    this.scene.backgroundIntensity = 1;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(a.fog);
    (this.horizonFloor.material as THREE.MeshBasicMaterial).color.setHex(a.fog).multiplyScalar(0.72);
    const hasEnv = this.settings.hdrReflections && !!realisticAssets.bundle.envMap;
    this.scene.environment = hasEnv ? realisticAssets.bundle.envMap : null;
    this.scene.environmentIntensity = a.env * p.envMapIntensity;
    this.hemi.color.setHex(a.hemiSky);
    this.hemi.groundColor.setHex(a.hemiGround);
    // Without the composer there is no grading pass to lift the shaded sides
    // (at night less of it, or the street lamps have nothing left to do)
    this.hemi.userData.base = a.hemi * (hasEnv ? 1 : 1.9 - 0.45 * a.night) * (this.settings.bloom ? 1 : 1.4 - 0.15 * a.night);
    this.hemi.intensity = this.hemi.userData.base;
    this.sun.color.setHex(a.sun);
    this.sun.intensity = a.sunI;
    this.sunDir.set(a.sunDir[0], a.sunDir[1], a.sunDir[2]).normalize();
    this.renderer.toneMappingExposure = a.exposure;
    this.bloomPass.strength = a.bloom;
    this.bloomPass.threshold = a.bloomThreshold;
    this.bloomPass.radius = 0.55;
    this.headlight.userData.base = a.headlight;
    this.updateFogRange();
    setCityMirror(this.settings.hdrReflections && this.settings.qualityPreset !== 'low', a.night, new THREE.Color(a.fog).multiplyScalar(0.8), a.wet);
    this.screenPass?.setLook({ shaft: a.shaft, sun: new THREE.Color(a.sun), sunDir: this.sunDir, mist: new THREE.Color(a.mist[0]), density: a.mist[1], height: a.mist[2], most: a.mist[3], rain: a.rain });
    const g = this.gradePass.uniforms;
    g.uShade.value.fromArray(a.grade.shade);
    g.uLight.value.fromArray(a.grade.light);
    g.uTone.value.set(a.grade.contrast, a.grade.sat);
    // Rain
    if (a.rain > 0) {
      if (!this.rain) {
        this.rain = buildRain(p.rainDrops);
        this.scene.add(this.rain);
      }
      this.rain.visible = true;
      arcadeSound.setRain(1);
    } else {
      if (this.rain) this.rain.visible = false;
      arcadeSound.setRain(0);
    }
  }

  private updateFogRange() {
    const a = ATMOS[this.settings.atmosphere];
    const p = this.profile;
    const fog = this.scene.fog as THREE.Fog;
    const cap = 520 + BLOCK_SIZE * (p.gridRadius + 0.55);
    const iso = this.settings.cameraMode === 'isometric' ? 320 : 0;
    const far = Math.min(a.fogFar * p.fogScale, cap) + iso;
    fog.far = far;
    fog.near = Math.min(a.fogNear * p.fogScale + iso, far * 0.55);
  }

  public updateResolution() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.compactView = h < 520 && w > h;
    const scale = Math.max(0.76, Math.min(1.0, (this.settings.renderScale || 1) * this.dynScale));
    const dpr = Math.min(window.devicePixelRatio || 1, this.profile.dpr) * scale;
    const rw = Math.max(480, Math.min(Math.round(w * dpr), 2560));
    const rh = Math.max(320, Math.min(Math.round(h * dpr), 1600));
    this.renderW = rw;
    this.renderH = rh;
    this.renderer.setSize(rw, rh, false);
    this.composer.setSize(rw, rh);
    this.bloomPass.resolution.set(rw, rh);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fx.setViewScale(rh, this.camera.fov);
  }

  public setCameraMode(mode: CameraMode) {
    this.settings.cameraMode = mode;
    this.syncCockpitMeshVisibility();
    this.updateFogRange();
    this.snapCameraImmediate();
    this.emitHud();
  }

  private syncCockpitMeshVisibility() {
    const rig = this.playerRig;
    if (!rig) return;
    const cockpit = this.settings.cameraMode === 'cockpit';
    for (const o of rig.hideInCockpit) o.visible = !cockpit;
    for (const o of rig.showInCockpit) o.visible = cockpit;
    rig.fromInside?.(cockpit);
    // Volumetric beam cones read as fog from inside the cabin; the real spotlight still lights the road.
    rig.headlights.visible = !cockpit;
    // 0.5 still clears the cabin; a larger near plane keeps depth precision on 16-bit mobile depth buffers.
    this.camera.near = cockpit ? 0.5 : 0.6;
    this.camera.updateProjectionMatrix();
  }

  public setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      arcadeSound.updateDrive(0, false, false, false);
      arcadeSound.updateSiren(0);
    }
    this.emitHud();
  }

  public setCar(spec: CarSpec) {
    const prevRatio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.selectedCar = spec;
    arcadeSound.setEngine(...spec.motor);
    this.maxHp = spec.maxHp;
    this.hp = this.phase === 'playing' ? Math.max(1, Math.round(spec.maxHp * prevRatio)) : spec.maxHp;
    if (this.worldReady) this.rebuildPlayerCar();
    this.emitHud();
  }

  public setDriver(id: DriverId) {
    const changed = this.selectedDriverId !== id;
    this.selectedDriverId = id;
    if (changed && this.phase === 'playing') {
      this.speak('start', true);
      this.emitHud();
    }
  }

  /** Text-only grotesque driver caption directly under the pixel portrait (ZERO driver voice audio!). */
  private speak(category: DriverLineCategory, urgent = false) {
    const nowSec = typeof performance !== 'undefined' ? performance.now() / 1000 : this.elapsed;
    const minGap = urgent ? 1.6 : 3.2;
    // Last words are never swallowed by the line before them
    if (category !== 'dead' && category !== 'busted' && nowSec - this.lastCaptionAt < minGap) return;
    this.lastCaptionAt = nowSec;
    this.cruiseLineTimer = 9.0 + Math.random() * 6.0;
    const res = pickDriverLine(this.selectedDriverId, category, { kills: this.splats, police: this.wreckedPolice, speedKmh: (Math.hypot(this.pvx, this.pvy) / UNITS_PER_M) * 3.6 });
    this.speechCounter++;
    this.driverSpeech = { id: this.speechCounter, text: res.text, duration: res.duration };
  }

  private panFor(worldX: number, worldY: number): number {
    const dx = worldX - this.px;
    const dy = worldY - this.py;
    const d = Math.hypot(dx, dy) || 1;
    const rightX = -Math.sin(this.pAngle);
    const rightY = Math.cos(this.pAngle);
    return Math.max(-0.85, Math.min(0.85, (dx * rightX + dy * rightY) / d));
  }

  private cabin: Cabin | null = null;

  private rebuildPlayerCar() {
    if (this.playerRig) this.entityGroup.remove(this.playerRig.root);
    const rig = buildPlayerCar(this.selectedCar);
    setShadows(rig.root, true, false);
    if ((this.cabin ??= Cabin.create())) {
      this.cabin.fit(rig.eye, rig.width, this.selectedCar.style === 'buggy', rig.glass);
      rig.body.add(this.cabin.root);
      rig.showInCockpit.push(this.cabin.root);
      rig.realInterior = true;
    }
    this.playerRig = rig;
    this.syncCockpitMeshVisibility();
    this.entityGroup.add(rig.root);
    this.syncPlayerMesh(0);
  }

  public triggerNitro() {
    if (this.phase !== 'playing' || this.paused) return;
    if (this.nitro >= 24 && !this.nitroActive) {
      this.nitroActive = true;
      this.nitroBurst = 1.6;
      arcadeSound.playNitro();
      this.pushEvent(T('NİTRO!', 'NITRO!'), 'cyan');
      this.face('nitro');
      this.speak('nitro');
      this.addShake(0.22, 3.5);
    }
  }

  // ───────────────────────────── World (re)build ─────────────────────────────
  private clearDynamic() {
    const allCells = new Set<CellRuntime>([...this.cells.values(), ...this.cellCache.values()]);
    for (const c of allCells) {
      this.worldGroup.remove(c.group);
      disposeUncached(c.group);
    }
    this.cells.clear();
    this.cellCache.clear();
    this.lamps.clear();
    this.streamInit = false;
    this.livingCells.clear();
    for (const p of this.police) this.entityGroup.remove(p.rig.root);
    this.police = [];
    for (const cp of this.carParts) {
      this.entityGroup.remove(cp.mesh);
      (cp.mesh.material as THREE.Material).dispose();
    }
    this.carParts = [];
    this.gore.clear();
    this.clearLensGore();
    this.crowd.clear();
    this.living = [];
    for (const t of this.traffic) this.entityGroup.remove(t.rig.root);
    this.traffic = [];
    this.collapses = [];
    for (const sh of this.shards) this.entityGroup.remove(sh.mesh);
    this.shards = [];
    this.clearExtras();
    this.fx.clear();
  }

  private rebuildWorld() {
    this.clearDynamic();
    if (this.checkpoint) this.scene.remove(this.checkpoint.group);
    this.checkpoint = buildCheckpointGate();
    this.scene.add(this.checkpoint.group);
    this.positionCheckpoint();
    this.crowd.initFromAssets();
    this.worldReady = true;
    this.rebuildPlayerCar();
    this.streamChunks(true);
    this.spawnInitialTraffic();
    this.snapCameraImmediate();
  }

  public startRun(spec: CarSpec, opts: RunOptions = {}) {
    arcadeSound.unlock();
    this.selectedCar = spec;
    arcadeSound.setEngine(...spec.motor);
    this.phase = 'playing';
    this.paused = false;

    this.px = BLOCK_SIZE * 0.5;
    this.py = 13;
    this.pAngle = 0;
    this.chaseYaw = this.pAngle;
    this.pvx = 0;
    this.pvy = 0;
    this.carState = createCarState(this.px, this.py, 0);
    this.nitroBurst = 0;
    this.input = { ...EMPTY_INPUT };
    this.shake.stop();
    mend(this.playerRig);
    this.heat = 0;
    this.crimeQuiet = 0;
    this.evade = 0;
    this.seenAgo = 99;
    this.maxStarsRun = 0;
    this.pz = 0;
    this.pvz = 0;
    this.pGround = groundHeightAt(this.px, this.py);
    this.maxHp = opts.mod === 'glass' ? Math.round(spec.maxHp / 2) : spec.maxHp;
    this.hp = this.maxHp;
    this.nitro = 65;
    this.nitroActive = false;
    this.invulnTimer = 1.2;
    this.rampCooldown = 0;
    this.rampOn = false;
    this.steerVisual = 0;
    this.steerIn = 0;
    this.throttleIn = 0;
    this.brakeIn = 0;
    this.bloodTireTimer = 0;
    this.splatterAlpha = 0;
    this.screenSplatters = [];
    this.clearLensGore();

    this.score = 0;
    this.runCoins = 0;
    this.comboM.reset();
    this.rage.reset();
    this.stats = freshStats();
    this.runOpts = opts;
    this.bust = this.copsNear = this.nearChain = this.nearTimer = this.airT = this.stillT = this.slowT = this.slowCooldown = this.scoreFrac = 0;
    this.buffs = opts.mod === 'giant' ? { mega: 25 } : {};
    this.megaK = 1;
    this.powerTimer = 5;
    this.heliCooldown = 0;
    this.driftAccum = 0;
    this.driftChain = 0;
    this.driftGap = 0;
    this.wreckedPolice = 0;
    this.splats = 0;
    this.checkpointsCleared = 0;
    this.survivalSec = 0;
    this.wantedStars = 0;
    this.lastEvent = null;
    this.faceEvent = null;
    this.driverSpeech = null;
    this.lastCaptionAt = -10;
    this.cruiseLineTimer = 8.0;
    this.hitFlash = 0;
    this.buildingsDestroyed = 0;
    this.policeSpawnTimer = 2.6;
    this.collectedIds.clear();

    if (this.worldReady) {
      this.clearDynamic();
      this.rebuildPlayerCar();
      this.streamChunks(true);
      this.spawnInitialTraffic();
    }
    this.placeNextCheckpoint(true);
    this.snapCameraImmediate();
    if (opts.mod === 'manhunt') this.crime(StackDriftEngine.STAR_HEAT[3], true);
    arcadeSound.setHorrorAmbience(1);
    this.speak('start', true);
    this.emitHud();
  }

  /** The garage camera orbits low around a car cruising the centre line: ramps, coins and medkits beside it would cover it. */
  private blocksGarageView(o: THREE.Object3D): boolean {
    return this.phase === 'menu' && Math.hypot(o.position.x - this.px, o.position.z - this.py) < 190;
  }

  /** Back to the garage: attract-mode cruise, no cops. */
  public returnToMenu() {
    this.phase = 'menu';
    this.paused = false;
    this.px = BLOCK_SIZE * Math.round(this.px / BLOCK_SIZE) + 40;
    this.py = 0;
    this.pz = 0;
    this.pvz = 0;
    this.pGround = groundHeightAt(this.px, this.py);
    this.hp = this.maxHp;
    mend(this.playerRig);
    this.nitroActive = false;
    this.splatterAlpha = 0;
    this.screenSplatters = [];
    this.clearLensGore();
    if (this.worldReady) {
      for (const p of this.police) this.entityGroup.remove(p.rig.root);
      this.police = [];
      this.clearExtras();
      this.rebuildPlayerCar();
      this.streamChunks();
    }
    arcadeSound.updateSiren(0);
    arcadeSound.setHorrorAmbience(0);
    this.hitFlash = 0;
    this.driverSpeech = null;
    this.snapCameraImmediate();
    this.emitHud();
  }

  public onFrame: ((canvas: HTMLCanvasElement) => void) | null = null;

  public startLoop() {
    this.lastTime = performance.now();
    const guard = new FrameGuard();
    const tick = (now: number) => {
      if (guard.run(() => frame(now))) this.rafId = requestAnimationFrame(tick);
    };
    const frame = (now: number) => {
      const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
      let dt = Math.min(0.05, rawDt);
      if (this.slowT > 0 && !this.paused) {
        this.slowT -= rawDt;
        dt *= this.slowK;
      }
      this.lastTime = now;

      // Rolling FPS telemetry + automatic cross-device web performance scaler
      const instFps = Math.min(120, 1 / rawDt);
      this.fpsEma += (instFps - this.fpsEma) * 0.08;
      if (this.settings.autoOptimize && this.phase === 'playing' && !this.paused && this.worldReady) {
        if (this.fpsEma < 38) {
          this.lowFpsAccum += dt;
          this.highFpsAccum = 0;
          if (this.lowFpsAccum >= 2.5) {
            this.lowFpsAccum = 0;
            this.lightenLoad();
          }
        } else if (this.fpsEma > 55 && this.dynScale < 1.0) {
          this.highFpsAccum += dt;
          this.lowFpsAccum = 0;
          if (this.highFpsAccum >= 5.0) {
            this.highFpsAccum = 0;
            this.dynScale = Math.min(1.0, +(this.dynScale + 0.1).toFixed(2));
            this.updateResolution();
          }
        } else {
          this.lowFpsAccum = Math.max(0, this.lowFpsAccum - dt * 0.5);
        }
      }

      this.pad.buttons(this.phase === 'playing');
      this.update(dt);
      tickGroundWater(dt);
      if (this.cabin && this.settings.cameraMode === 'cockpit' && this.playerRig?.realInterior) {
        // Slow machines keep a dark mirror: it draws the street a second time
        if (this.settings.qualityPreset === 'low' || this.dynScale < 0.9) this.cabin.darkMirror();
        else if (!this.paused) this.cabin.drawMirror(this.renderer, this.scene, this.playerRig.root, this.px, this.pz + getTerrainHeight(this.px, this.py) + 9.5, this.py, this.pAngle);
      }
      if (!this.paused) stepCloth(dt, this.settings.atmosphere === 'rain' ? 15 : this.settings.atmosphere === 'fog' ? 4 : 8, Math.min(1, Math.max(0, Math.hypot(this.pvx, this.pvy) - 90) / 420), this.settings.qualityPreset === 'low');
      if (this.settings.bloom) {
        this.aimSpeedBlur(rawDt);
        this.composer.render(dt);
        this.lastView.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
        this.lastCam.copy(this.camera.position);
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      // The drawing buffer is only valid until the end of this task: recorder and highlight copy it here
      this.onFrame?.(this.renderer.domElement);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  /** Tells the last pass how the camera moved since the frame before; the smear stands for a shutter open 1/110 s. */
  private aimSpeedBlur(rawDt: number) {
    const u = this.gradePass.uniforms;
    u.uTime.value = this.elapsed % 97;
    if (this.screenPass) this.screenPass.ground = this.pGround;
    const cam = this.camera;
    const jump = cam.position.distanceToSquared(this.lastCam) > 90 * 90;
    const on = !!this.screenPass && this.speedBlur && this.settings.motionBlur && this.phase === 'playing' && !this.paused && !jump && this.settings.cameraMode !== 'isometric';
    u.uBlur.value = on ? Math.min(1, 1 / 110 / rawDt) : 0;
    if (!on) return;
    cam.updateMatrixWorld();
    u.uAspect.value = cam.aspect;
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uThen.value.multiplyMatrices(this.lastView, cam.matrixWorld);
    const rig = this.playerRig;
    if (rig) {
      rig.root.updateMatrixWorld();
      u.uCar.value.copy(rig.root.matrixWorld).invert().multiply(cam.matrixWorld);
      u.uCarHalf.value.set(rig.length * 0.5, rig.width * 0.5);
    }
  }

  public stopLoop() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    arcadeSound.updateDrive(0, false, false, false);
    arcadeSound.updateSiren(0);
    arcadeSound.setRain(0);
    arcadeSound.setHorrorAmbience(0);
    this.composer.dispose();
    this.renderer.dispose();
  }

  /** Tell the HUD face what just happened; a stronger reaction is not overridden by a weaker one in the same frame. */
  private face(kind: FaceKind, power = 1) {
    const rank: Record<FaceKind, number> = {
      dead: 12, busted: 12, frenzy: 11, helicopter: 6, 'near-miss': 4, massacre: 8, demolish: 8, crash: 7, gore: 7, explosion: 6, kill: 6, 'police-kill': 6, hurt: 5, 'kill-animal': 5,
      wanted: 4, 'drift-fail': 4, escaped: 3, airtime: 3, nitro: 3, heal: 2, reward: 2, smash: 2,
    };
    const cur = this.faceEvent;
    if (cur && cur.id === this.faceCounter && this.faceFrame === this.frameNo && rank[cur.kind] > rank[kind]) return;
    this.faceCounter++;
    this.faceFrame = this.frameNo;
    this.faceEvent = { id: this.faceCounter, kind, power: Math.max(0, Math.min(1, power)) };
  }

  /** Minor events never cover a headline that is still being read. */
  private pushEvent(text: string, tone: HudEventCallout['tone'], minor = false) {
    if (minor && this.elapsed < this.headlineUntil) return;
    if (!minor) this.headlineUntil = this.elapsed + 1.1;
    this.lastEvent = { id: ++this.eventCounter, text, tone };
  }

  private headlineUntil = 0;
  private killCall = { id: -1, n: 0, pts: 0, at: -9 };
  /** A crowd becomes one growing headline instead of twenty flickering ones. */
  private pushKill(one: string, pts: number) {
    const k = this.killCall;
    const same = this.elapsed - k.at < 0.9 && this.lastEvent?.id === k.id;
    if (!same && this.elapsed < this.headlineUntil) return;
    this.killCall = { id: same ? k.id : ++this.eventCounter, n: same ? k.n + 1 : 1, pts: (same ? k.pts : 0) + pts, at: this.elapsed };
    const { n, id, pts: sum } = this.killCall;
    const clean = this.settings.violence === 'clean';
    const text = n < 2 ? one : n >= 8 ? `${T('KATLİAM!', 'MASSACRE!')} ${n} ${T('KİŞİ', 'PEOPLE')}` : clean ? T(`${n} KİŞİ DEVRİLDİ!`, `${n} BOWLED OVER!`) : T(`${n} KİŞİ EZİLDİ!`, `${n} CRUSHED!`);
    this.lastEvent = { id, text: `${text} +${num(sum)}`, tone: 'red' };
  }

  private addShake(duration: number, magnitude: number) {
    this.shake.add(duration, magnitude);
    if (magnitude > 1.5) thump(magnitude / 9, this.settings.haptics);
  }

  private addHitStop(duration: number) {
    this.hitStopTimer = Math.max(this.hitStopTimer, Math.min(0.055, duration));
  }

  /** Aligns any 3D vehicle root cleanly to both its heading and the rolling hill slope underneath. */
  private alignToTerrain(obj: THREE.Object3D, x: number, y: number, angle: number) {
    const { dhdx, dhdy } = getTerrainSlope(x, y);
    const slopeAlong = dhdx * Math.cos(angle) + dhdy * Math.sin(angle);
    const slopeAcross = -dhdx * Math.sin(angle) + dhdy * Math.cos(angle);
    obj.rotation.order = 'YXZ';
    obj.rotation.y = -angle;
    obj.rotation.z = Math.atan(slopeAlong);
    obj.rotation.x = Math.atan(slopeAcross);
  }

  /** weight: how much of a combo level this action is worth. */
  private bumpCombo(weight = 1, hold = 3.2) {
    this.comboM.add(weight, hold);
  }

  /** Every point goes through here so rage mode and boosters apply everywhere. Returns what was actually added. */
  private addScore(points: number): number {
    const mul = (this.rage.frenzy > 0 ? 2 : 1) * (this.buffs.x2 ? 2 : 1) * (this.runOpts.mod === 'glass' ? 2 : 1);
    const v = Math.round(points * mul);
    this.score += v;
    return v;
  }

  private addRage(x: number) {
    if (this.phase !== 'playing') return;
    if (!this.rage.add(x * (this.runOpts.mod === 'rage' ? 2 : 1))) return;
    this.stats.frenzies++;
    this.nitro = 100;
    this.slowMo(0.55, 0.3, true);
    this.pushEvent(T('ÖFKE MODU! HASAR YOK · PUAN ×2', 'RAGE MODE! NO DAMAGE · SCORE ×2'), 'red');
    this.face('frenzy');
    this.speak('frenzy', true);
    this.addShake(0.5, 7);
    arcadeSound.playRage();
  }

  private slowMo(seconds: number, k: number, force = false) {
    if (!force && this.slowCooldown > 0) return;
    this.slowT = seconds;
    this.slowK = k;
    this.slowCooldown = 7;
  }

  private flash(x: number, y: number, h: number, power: number) {
    this.flashLight.position.set(x, h, y);
    this.flashLevel = Math.max(this.flashLevel, power);
  }

  // ───────────────────────────── Checkpoints ─────────────────────────────
  private positionCheckpoint() {
    if (!this.checkpoint) return;
    const gy = getTerrainHeight(this.checkpointX, this.checkpointY);
    this.checkpoint.group.position.set(this.checkpointX, gy, this.checkpointY);
    this.cpLight.position.set(this.checkpointX, gy + 30, this.checkpointY);
  }

  private placeNextCheckpoint(initial = false) {
    const curCx = Math.round(this.px / BLOCK_SIZE);
    const curCy = Math.round(this.py / BLOCK_SIZE);
    if (initial) {
      this.checkpointX = BLOCK_SIZE * 3;
      this.checkpointY = 0;
    } else {
      const dirs = [
        [2, 0], [-2, 0], [0, 2], [0, -2], [3, 0], [0, -3], [-3, 0], [0, 3],
        [2, 1], [-2, -1], [1, -2], [-1, 2], [2, -2], [-2, 2],
      ];
      const pick = dirs[Math.floor(Math.random() * dirs.length)];
      this.checkpointX = (curCx + pick[0]) * BLOCK_SIZE;
      this.checkpointY = (curCy + pick[1]) * BLOCK_SIZE;
    }
    if (this.checkpoint) {
      this.checkpoint.group.rotation.y = Math.random() > 0.5 ? 0 : Math.PI / 2;
      this.positionCheckpoint();
    }
  }

  // ───────────────────────────── Traffic (Bustling Dense Multi-Lane City Traffic!) ─────────────────────────────
  private targetTrafficCount(): number {
    const base = this.settings.qualityPreset === 'low' ? 42 : this.settings.qualityPreset === 'medium' ? 54 : 66;
    return this.phase === 'playing' && this.runOpts.mod === 'crowded' ? Math.round(base * 1.4) : base;
  }

  private spawnInitialTraffic() {
    const target = this.targetTrafficCount();
    for (let i = 0; i < target; i++) this.spawnOneTrafficCar(true);
  }

  private spawnOneTrafficCar(initial: boolean) {
    const fwdX = Math.cos(this.pAngle);
    const fwdY = Math.sin(this.pAngle);
    for (let attempt = 0; attempt < 14; attempt++) {
      const pcx = Math.round(this.px / BLOCK_SIZE);
      const pcy = Math.round(this.py / BLOCK_SIZE);
      // Bias 65% of traffic onto the player's current & immediately adjacent avenues so streets always look alive!
      const nearAvenue = Math.random() < 0.65;
      const axis: 'x' | 'y' = Math.random() > 0.5 ? 'x' : 'y';
      const dir = Math.random() > 0.5 ? 1 : -1;
      const lane = Math.random() < 0.34 ? 18 : Math.random() < 0.67 ? 50 : 82;
      const kOff = nearAvenue ? Math.floor(Math.random() * 3) - 1 : Math.floor(Math.random() * 5) - 2;
      const k = (axis === 'x' ? pcy : pcx) + kOff;
      const along = initial
        ? (Math.random() - 0.5) * 1400
        : (Math.random() < 0.68 ? 1 : -1) * (320 + Math.random() * 540);
      let x: number;
      let y: number;
      let lanePerp: number;
      if (axis === 'x') {
        lanePerp = k * BLOCK_SIZE + dir * lane;
        x = this.px + (initial ? along : along * (Math.abs(fwdX) > 0.25 ? Math.sign(fwdX) : 1));
        y = lanePerp;
      } else {
        lanePerp = k * BLOCK_SIZE - dir * lane;
        x = lanePerp;
        y = this.py + (initial ? along : along * (Math.abs(fwdY) > 0.25 ? Math.sign(fwdY) : 1));
      }
      // Keep clear of the player's bumper and other cars in the lane.
      if (Math.hypot(x - this.px, y - this.py) < (initial ? 85 : 220)) continue;
      if (this.traffic.some((t) => Math.hypot(t.x - x, t.y - y) < 42)) continue;
      const kind = pickWeighted(TRAFFIC_KINDS);
      const color =
        kind === 'taxi' ? 0xf5c518 : kind === 'bus' ? (Math.random() < 0.5 ? 0xd7262e : 0x1f6fd1) : TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
      const rig = buildTrafficCar(kind, color);
      setShadows(rig.root, true, false);
      const angle = axis === 'x' ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      rig.root.position.set(x, getTerrainHeight(x, y), y);
      this.alignToTerrain(rig.root, x, y, angle);
      this.entityGroup.add(rig.root);
      const speed = kind === 'bus' ? 64 : kind === 'van' ? 76 : 80 + Math.random() * 38; // ≈ 40–72 km/h city traffic
      const maxHp = kind === 'bus' ? 165 : kind === 'van' || kind === 'suv' || kind === 'pickup' ? 108 : 80;
      this.traffic.push({
        x, y, vx: 0, vy: 0, angle, laneAngle: angle, axis, dir, lanePerp, speed, cur: speed,
        smashedTimer: 0, spin: 0, damaged: false, hp: maxHp, maxHp, color, kind, radius: vehicleRadius(kind), rig, wheelSpin: 0,
      });
      return;
    }
  }

  /** Signal phase per road axis (12 s cycle: 4.8 s green + 1.2 s amber each way). */
  private signalState(axis: 'x' | 'y'): 'green' | 'yellow' | 'red' {
    const t = this.elapsed % 12;
    const local = axis === 'x' ? t : (t + 6) % 12;
    if (local < 4.8) return 'green';
    if (local < 6) return 'yellow';
    return 'red';
  }

  private updateTraffic(dt: number, collide: boolean) {
    const targetTraffic = this.targetTrafficCount();
    let spawnBudget = 3;
    while (this.traffic.length < targetTraffic && spawnBudget-- > 0) {
      this.spawnOneTrafficCar(false);
    }
    const recycle = BLOCK_SIZE * (this.profile.gridRadius + 0.9);
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const car = this.traffic[i];
      let braking = false;
      if (car.smashedTimer > 0) {
        car.smashedTimer -= dt;
        const k = Math.pow(0.12, dt);
        car.vx *= k;
        car.vy *= k;
        car.angle += car.spin * dt;
        car.spin *= Math.pow(0.08, dt);
        if (Math.hypot(car.vx, car.vy) < 3) car.vx = car.vy = 0;
        car.cur = 0;
        if (car.smashedTimer <= 0) {
          car.angle = car.laneAngle;
          car.cur = 0;
        }
      } else {
        let desired = car.damaged ? car.speed * 0.55 : car.speed;
        const along = car.axis === 'x' ? car.x : car.y;
        const sig = this.signalState(car.axis);
        if (sig !== 'green') {
          const nextK = car.dir > 0 ? Math.ceil((along + HALF_ROAD + 6) / BLOCK_SIZE) : Math.floor((along - HALF_ROAD - 6) / BLOCK_SIZE);
          const stopAt = nextK * BLOCK_SIZE - car.dir * (HALF_ROAD + 9);
          const d = (stopAt - along) * car.dir;
          if (d > -2 && d < 95) desired = Math.min(desired, Math.max(0, (d - 2) * 2.1));
        }
        for (const o of this.traffic) {
          if (o === car || o.axis !== car.axis || o.dir !== car.dir) continue;
          const perp = car.axis === 'x' ? o.y - car.y : o.x - car.x;
          if (Math.abs(perp) > 11) continue;
          const ahead = ((car.axis === 'x' ? o.x : o.y) - along) * car.dir;
          if (ahead > 0 && ahead < 70) desired = Math.min(desired, Math.max(0, (ahead - car.radius - o.radius - 6) * 2.6));
        }
        if (this.phase === 'playing') {
          const perp = car.axis === 'x' ? this.py - car.y : this.px - car.x;
          const ahead = ((car.axis === 'x' ? this.px : this.py) - along) * car.dir;
          if (Math.abs(perp) < 14 && ahead > 0 && ahead < 60) desired = Math.min(desired, Math.max(0, (ahead - 28) * 2.4));
        }
        const delta = desired - car.cur;
        car.cur += THREE.MathUtils.clamp(delta, -280 * dt, 95 * dt);
        braking = delta < -4 || car.cur < 3;
        // Ease back into the lane centre after a shunt.
        const target = car.lanePerp;
        if (car.axis === 'x') car.y += (target - car.y) * Math.min(1, dt * 1.6);
        else car.x += (target - car.x) * Math.min(1, dt * 1.6);
        car.angle += wrapAngle(car.laneAngle - car.angle) * Math.min(1, dt * 3);
        car.vx = Math.cos(car.angle) * car.cur;
        car.vy = Math.sin(car.angle) * car.cur;
      }
      car.x += car.vx * dt;
      car.y += car.vy * dt;
      const rig = car.rig;
      rig.root.position.set(car.x, getTerrainHeight(car.x, car.y), car.y);
      this.alignToTerrain(rig.root, car.x, car.y, car.angle);
      // Menu: the road the showcased car stands on stays empty, otherwise traffic drives through it and the camera
      rig.root.visible = this.phase !== 'menu' || Math.abs(car.axis === 'x' ? this.py - car.y : this.px - car.x) > 75;
      const fwd = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
      car.wheelSpin += (fwd * dt) / 2.6;
      for (const w of rig.wheels) w.spin.rotation[w.axis] = w.dir * car.wheelSpin;
      if (rig.brakeMat) rig.brakeMat.color.setRGB(braking ? 2.6 : 0.85, braking ? 0.07 : 0.03, braking ? 0.03 : 0.015);
      if (car.damaged && Math.random() < dt * 6) {
        this.fx.sprite('smoke', car.x + Math.cos(car.angle) * 10, car.y + Math.sin(car.angle) * 10, 7, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 22, 10, 1.6, 0x3a3a3e, -4);
      }

      const dist = Math.hypot(car.x - this.px, car.y - this.py);
      if (dist > recycle) {
        this.entityGroup.remove(car.rig.root);
        this.traffic.splice(i, 1);
        this.spawnOneTrafficCar(false);
        continue;
      }

      if (collide && dist < 80) this.checkNearMiss(car, car.kind);
      if (collide && this.pz < 6 && dist < 60) {
        const hit = this.collidePlayerWithVehicle(car, car.kind, car.spin, car.rig);
        if (hit) car.touchedAt = this.elapsed;
        if (hit && hit.closing > 8) {
          // The AI driver loses it for a moment instead of bulldozing through the player.
          car.cur = 0;
          car.spin = hit.spin;
          car.smashedTimer = Math.max(car.smashedTimer, 0.5 + Math.min(2.2, hit.dvB / 90));
          const c = hit.contact;
          if (hit.closing > 45) {
            const mult = (this.selectedCar.heavy ? 1.55 : 1.0) * (this.selectedCar.hasSpikes ? 1.35 : 1.0) * (this.nitroActive ? 1.65 : 1.0) * (this.megaK > 1.3 ? 3 : 1);
            const carDmg = Math.round(hit.closing * 0.68 * mult);
            car.hp -= carDmg;
            car.damaged = true;
            this.crime(hit.closing > 140 ? 14 : 6);
            this.bumpCombo(0.45);
            this.addRage(0.02);
            this.addShake(Math.min(0.28, 0.07 + hit.dvA * 0.0014), Math.min(6.2, 1.6 + hit.dvA * 0.022));
            this.kerbJolt = Math.min(1, this.kerbJolt + Math.min(0.85, hit.dvA * 0.006));
            const dmg = this.ownCrashDamage(hit.dvA, hit.fault, false);
            if (dmg > 0 && this.invulnTimer <= 0) {
              this.applyPlayerDamage(dmg);
              this.invulnTimer = 0.28;
            }
            if (car.hp <= 0 || hit.closing > 185) {
              // TOTAL VEHICLE SHATTER — car blows apart into flying panels, doors, hood, engine & detached bouncing wheels!
              let pts = Math.round((260 + hit.closing * 0.7) * this.combo);
              pts = this.addScore(pts);
              this.nitro = Math.min(100, this.nitro + 16);
              this.stats.cars++;
              this.addRage(0.05);
              this.shatterCar(car.x, car.y, car.vx + this.pvx * 0.35, car.vy + this.pvy * 0.35, car.color, car.kind, true);
              this.entityGroup.remove(car.rig.root);
              this.traffic.splice(i, 1);
              this.spawnOneTrafficCar(false);
              this.pushEvent(`${T('ARAÇ PARÇALANDI!', 'CAR DESTROYED!')} +${num(pts)}`, 'gold', true);
              this.face('smash', 0.9);
              this.addHitStop(0.028);
              continue;
            } else {
              // STAGE 1 BREAK-APART: doors, bumpers, hood & a wheel rip off and fly across the street!
              let pts = Math.round((75 + hit.closing * 0.55) * this.combo);
              pts = this.addScore(pts);
              arcadeSound.playCrash(hit.closing > 110);
              arcadeSound.playGlass();
              this.fx.sparks(c.cx, c.cy, 5, Math.min(28, hit.closing * 0.1));
              this.fx.sprite('glow', c.cx, c.cy, 6, 0, 0, 0, 30, 0.18, 0xffd8a0);
              this.shedCarParts(c.cx, c.cy, car.vx + c.nx * 65, car.vy + c.ny * 65, car.color, hit.closing > 100 ? 4 : 2);
              if (hit.closing > 105) this.pushEvent(`${T('ARAÇ DAĞILDI!', 'CAR SMASHED!')} +${num(pts)}`, 'gold', true);
            }
          } else if (hit.closing > 12) {
            this.fx.sparks(c.cx, c.cy, 4, 4);
          }
        }
      }
    }
  }

  // ───────────────────────────── AAA Two-Ring (7x7 Horizon + 5x5 Full) Hysteresis LRU Streaming ─────────────────────────────
  private streamChunks(immediate = false) {
    // Hysteresis deadband (±0.62 blocks): prevents chunk thrashing/flickering while drifting near block boundaries!
    const rawCx = Math.floor(this.px / BLOCK_SIZE);
    const rawCy = Math.floor(this.py / BLOCK_SIZE);
    if (!this.streamInit) {
      this.streamCx = rawCx;
      this.streamCy = rawCy;
      this.streamInit = true;
    } else {
      const centerX = (this.streamCx + 0.5) * BLOCK_SIZE;
      const centerY = (this.streamCy + 0.5) * BLOCK_SIZE;
      if (Math.abs(this.px - centerX) > BLOCK_SIZE * 0.62) this.streamCx = rawCx;
      if (Math.abs(this.py - centerY) > BLOCK_SIZE * 0.62) this.streamCy = rawCy;
    }
    const pcx = this.streamCx;
    const pcy = this.streamCy;
    if (!immediate && this.streamDone === `${pcx},${pcy}` && this.cells.size === 49) return;
    // New streets come up more than two blocks away, so they can be put up over several frames: seven at once were a jerk
    // at every crossing. One piece of work per frame, and more only while a fifth of the frame is not used up.
    const began = performance.now();
    const budget = THREE.MathUtils.clamp((began - this.streamAt) * 0.2, 3, 12);
    this.streamAt = began;
    let jobs = 0;
    let done = true;
    const room = () => {
      if (!immediate && jobs > 0 && performance.now() - began > budget) return (done = false);
      jobs++;
      return true;
    };
    const fullR = 2; // 5x5 = 25 full-detail city blocks around the player
    const horizonR = 3; // 7x7 = 49 continuous blocks (roads + skyline buildings reach 1,890+ units past fogFar!)

    const needed = new Set<string>();
    const livingNeeded = new Set<string>();
    const orderedOffsets: [number, number][] = [];
    for (let dx = -horizonR; dx <= horizonR; dx++) {
      for (let dy = -horizonR; dy <= horizonR; dy++) orderedOffsets.push([dx, dy]);
    }
    // Mount closest cells first so immediate streets & horizon always populate instantaneously
    orderedOffsets.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));

    for (const [dx, dy] of orderedOffsets) {
      const cx = pcx + dx;
      const cy = pcy + dy;
      const key = `${cx},${cy}`;
      const wantFull = Math.abs(dx) <= fullR && Math.abs(dy) <= fullR;
      needed.add(key);
      if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) livingNeeded.add(key);

      let rt = this.cells.get(key);
      if (!rt) {
        const cached = this.cellCache.get(key);
        if (cached) {
          // Instant 0.01ms LRU cache restore — ZERO rebuild stutter, ZERO pop-in!
          rt = cached;
          rt.group.visible = true;
          this.cells.set(key, rt);
        } else {
          if (!room() && !wantFull) continue;
          rt = this.mountCell(cx, cy, key, immediate && wantFull, immediate || wantFull);
          this.cellCache.set(key, rt);
        }
      }
      rt.lastUsedFrame = this.frameNo;
      if (rt.houses) {
        // A street that has come close is finished whatever it costs
        while (rt.houses.length && (wantFull || room())) this.buildHouse(rt, rt.houses.pop()!);
        if (!rt.houses.length && (wantFull || room())) this.rebuildBuildingBatch(rt);
      }
      if (wantFull && rt.detailLevel !== 'full' && room()) this.upgradeCellToFull(rt);
    }

    // Move out-of-range cells to warm LRU cache (hidden, NOT immediately destroyed -> zero boundary GC freeze!)
    for (const [key, rt] of this.cells.entries()) {
      if (!needed.has(key)) {
        rt.group.visible = false;
        rt.lastUsedFrame = this.frameNo;
        this.cells.delete(key);
        this.collapses = this.collapses.filter((c) => c.rt !== rt);
      }
    }
    // Evict oldest inactive LRU cached cells only above 76 total cells
    if (this.cellCache.size > 76) {
      const inactive = [...this.cellCache.entries()]
        .filter(([k]) => !this.cells.has(k))
        .sort((a, b) => a[1].lastUsedFrame - b[1].lastUsedFrame);
      while (this.cellCache.size > 72 && inactive.length > 0) {
        const [evictKey, evictRt] = inactive.shift()!;
        this.worldGroup.remove(evictRt.group);
        disposeUncached(evictRt.group);
        this.cellCache.delete(evictKey);
        this.lamps.remove(evictKey);
      }
    }

    for (const key of [...this.livingCells]) {
      if (!livingNeeded.has(key)) this.livingCells.delete(key);
    }
    for (let i = this.living.length - 1; i >= 0; i--) {
      if (!livingNeeded.has(this.living[i].cellKey)) {
        this.living.splice(i, 1);
      }
    }
    for (const key of livingNeeded) {
      if (!this.livingCells.has(key)) {
        const rt = this.cells.get(key);
        if (!rt || !room()) {
          done = false;
          continue;
        }
        this.spawnLivingForCell(rt);
        this.livingCells.add(key);
      }
    }
    this.streamDone = done ? `${pcx},${pcy}` : '';
  }

  private mountCell(cx: number, cy: number, key: string, full: boolean, houses: boolean): CellRuntime {
    const cell = generateCityCell(cx, cy);
    const group = new StaticCellGroup();
    group.add(buildDistrictGroundBlock(cell.district, cx, cy));

    const rampMeshes = cell.ramps.map((r) => buildRampMesh(r.x, r.y, r.angle));
    if (rampMeshes.length) group.add(...rampMeshes);

    const midGroup = new THREE.Group();
    const clutterGroup = new THREE.Group();
    group.add(midGroup, clutterGroup);

    const rt: CellRuntime = {
      key,
      cell,
      group,
      midGroup,
      clutterGroup,
      detailLevel: 'horizon',
      lastUsedFrame: this.frameNo,
      fountainMesh: null,
      buildingMeshes: new Map(),
      houses: [...cell.buildings],
      bldBatch: null,
      treeMeshes: new Map(),
      lampMeshes: new Map(),
      coinMeshes: new Map(),
      rampMeshes,
      smashMeshes: new Map(),
      parkedRigs: new Map(),
      hydrantMeshes: new Map(),
      barrelMeshes: new Map(),
      medkitMeshes: new Map(),
      trafficLights: [],
    };
    if (houses) {
      while (rt.houses!.length) this.buildHouse(rt, rt.houses!.pop()!);
      this.rebuildBuildingBatch(rt);
    }
    if (full) this.upgradeCellToFull(rt);
    this.worldGroup.add(group);
    this.cells.set(key, rt);
    this.lamps.add(key, cell, this.collectedIds);
    return rt;
  }

  private buildHouse(rt: CellRuntime, b: BuildingRect) {
    if (this.collectedIds.has(b.id)) {
      b.destroyed = true;
      rt.group.add(buildRubbleMesh(b));
    } else rt.buildingMeshes.set(b.id, buildBuildingMesh(b));
  }

  /** Merges every intact building of a block into one mesh per material; rebuilt when one is demolished. */
  private rebuildBuildingBatch(rt: CellRuntime) {
    rt.houses = undefined;
    if (rt.bldBatch) {
      rt.group.remove(rt.bldBatch);
      // Cloth is one moving sheet shared by the whole city
      rt.bldBatch.traverse((o) => (o.userData.cloth ? (o as THREE.InstancedMesh).dispose() : (o as THREE.Mesh).geometry?.dispose()));
      rt.bldBatch = null;
    }
    const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean; order: number }>();
    const loose: THREE.Object3D[] = [];
    const cloths = new Map<string, THREE.Mesh[]>();
    const trims: THREE.Mesh[] = [];
    for (const grp of rt.buildingMeshes.values()) {
      grp.updateMatrixWorld(true);
      grp.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        // Cloth moves, so it cannot be baked into the block; equal pieces are drawn together
        if (m.userData.cloth && !Array.isArray(m.material)) {
          const k = `${m.geometry.uuid}|${m.material.uuid}`;
          const same = cloths.get(k);
          if (same) same.push(m);
          else cloths.set(k, [m]);
          return;
        }
        if (Array.isArray(m.material) || (m as unknown as THREE.InstancedMesh).isInstancedMesh) {
          const c = m.clone();
          c.onBeforeRender = m.onBeforeRender;
          c.matrixAutoUpdate = false;
          c.matrix.copy(m.matrixWorld);
          loose.push(c);
          return;
        }
        if (isTrim(m)) {
          trims.push(m);
          return;
        }
        const g = m.geometry;
        const mat = m.material;
        const sig = Object.keys(g.attributes)
          .sort()
          .map((k) => `${k}${g.attributes[k].itemSize}`)
          .join(',');
        const key = `${mat.uuid}|${sig}|${g.index ? 'i' : 'n'}|${m.renderOrder}`;
        let b = buckets.get(key);
        if (!b) buckets.set(key, (b = { mat, geos: [], cast: false, receive: false, order: m.renderOrder }));
        const cg = g.clone();
        cg.applyMatrix4(m.matrixWorld);
        cg.morphAttributes = {};
        b.geos.push(cg);
        b.cast ||= m.castShadow;
        b.receive ||= m.receiveShadow;
      });
    }
    const batch = new THREE.Group();
    for (const b of buckets.values()) {
      const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
      if (!merged) {
        for (const g of b.geos) batch.add(new THREE.Mesh(g, b.mat));
        continue;
      }
      if (merged !== b.geos[0]) for (const g of b.geos) g.dispose();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.castShadow = b.cast;
      mesh.receiveShadow = b.receive;
      mesh.renderOrder = b.order;
      mesh.matrixAutoUpdate = false;
      batch.add(mesh);
    }
    if (trims.length) {
      const mesh = new THREE.Mesh(trimBatch(trims), trimMat());
      mesh.geometry.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      batch.add(mesh);
    }
    for (const same of cloths.values()) {
      const [m] = same;
      const all = new THREE.InstancedMesh(m.geometry, m.material as THREE.Material, same.length);
      same.forEach((c, i) => all.setMatrixAt(i, c.matrixWorld));
      all.userData.cloth = m.userData.cloth;
      all.onBeforeRender = m.onBeforeRender;
      all.castShadow = m.castShadow;
      all.receiveShadow = m.receiveShadow;
      all.matrixAutoUpdate = false;
      batch.add(all);
    }
    for (const l of loose) batch.add(l);
    batch.matrixAutoUpdate = false;
    rt.group.add(batch);
    rt.bldBatch = batch;
  }

  private upgradeCellToFull(rt: CellRuntime) {
    if (rt.detailLevel === 'full') return;
    rt.detailLevel = 'full';
    const { cell, group, midGroup, clutterGroup } = rt;
    const { cx, cy } = cell;

    if (cell.hasFountain && !this.collectedIds.has(`fnt_${cx}_${cy}`)) {
      rt.fountainMesh = buildFountainMesh(cell.fountainX, cell.fountainY, groundHeightAt(cell.fountainX, cell.fountainY));
      midGroup.add(rt.fountainMesh);
    } else if (cell.hasFountain) cell.fountainDestroyed = true;

    for (const t of cell.trees) {
      if (this.collectedIds.has(t.id)) {
        t.hit = true;
        continue;
      }
      const m = buildTreeMesh(t.x, t.y, t.kind, t.scale, groundHeightAt(t.x, t.y));
      midGroup.add(m);
      rt.treeMeshes.set(t.id, m);
    }

    for (const l of cell.lamps) {
      if (this.collectedIds.has(l.id)) {
        l.hit = true;
        continue;
      }
    }

    for (const tl of cell.trafficLights) {
      if (this.collectedIds.has(tl.id)) {
        tl.hit = true;
        continue;
      }
      const rig = buildTrafficLightRig(tl.x, tl.y, tl.rot, groundHeightAt(tl.x, tl.y));
      rig.group.userData.tall = true;
      clutterGroup.add(rig.group);
      rt.trafficLights.push({ prop: tl, rig, axis: Math.abs(Math.cos(tl.rot)) > 0.5 ? 'y' : 'x' });
    }

    for (const c of cell.coins) {
      if (this.collectedIds.has(c.id)) continue;
      const m = buildCoinMesh(c.x, c.y);
      m.position.y += groundHeightAt(c.x, c.y);
      clutterGroup.add(m);
      rt.coinMeshes.set(c.id, m);
    }

    for (const sp of cell.smashProps) {
      const m = buildSmashPropMesh(sp.kind, sp.x, sp.y, sp.rot, sp.accentColor, groundHeightAt(sp.x, sp.y));
      setShadows(m, false, false);
      clutterGroup.add(m);
      rt.smashMeshes.set(sp.id, m);
    }

    for (const pc of cell.parkedCars) {
      if (pc.shattered || this.collectedIds.has(pc.id)) {
        pc.shattered = true;
        continue;
      }
      const rig = buildTrafficCar(pc.kind, pc.color);
      setShadows(rig.root, false, false);
      rig.root.position.set(pc.x, getTerrainHeight(pc.x, pc.y), pc.y);
      this.alignToTerrain(rig.root, pc.x, pc.y, pc.angle);
      rig.root.userData.parked = true;
      clutterGroup.add(rig.root);
      rt.parkedRigs.set(pc.id, rig);
    }

    for (const h of cell.hydrants) {
      if (this.collectedIds.has(h.id)) {
        h.smashed = true;
        continue;
      }
      const m = buildHydrantMesh(h.x, h.y, groundHeightAt(h.x, h.y));
      setShadows(m, false, false);
      clutterGroup.add(m);
      rt.hydrantMeshes.set(h.id, m);
    }

    for (const br of cell.barrels) {
      if (this.collectedIds.has(br.id)) {
        br.exploded = true;
        continue;
      }
      const m = buildBarrelMesh(br.x, br.y, br.isGasPump, groundHeightAt(br.x, br.y));
      setShadows(m, false, false);
      clutterGroup.add(m);
      rt.barrelMeshes.set(br.id, m);
    }

    for (const mk of cell.medkits) {
      if (this.collectedIds.has(mk.id)) {
        mk.collected = true;
        continue;
      }
      const m = buildMedkitMesh(mk.x, mk.y);
      setShadows(m, false, false);
      m.position.y = groundHeightAt(mk.x, mk.y);
      group.add(m);
      rt.medkitMeshes.set(mk.id, m);
      group.moving.add(m);
    }
    for (const m of rt.coinMeshes.values()) group.moving.add(m);
    group.dirty = true;
  }

  private spawnLivingForCell(rt: CellRuntime) {
    // MASSIVE GPU-instanced human-only crowds & groups (topluluklar) — 30 draw calls TOTAL at 60 FPS!
    const preset = this.settings.qualityPreset;
    const maxLiving = preset === 'high' || preset === 'ultra' ? 900 : preset === 'medium' ? 600 : 340;
    const perCellCap = preset === 'high' || preset === 'ultra' ? 96 : preset === 'medium' ? 66 : 40;
    const spawns = [...rt.cell.livingSpawns].sort(
      (a, b) => Math.hypot(a.x - this.px, a.y - this.py) - Math.hypot(b.x - this.px, b.y - this.py)
    );
    const archCount = Math.max(1, this.crowd.archetypeCount);
    let spawned = 0;
    for (const ls of spawns) {
      if (spawned >= perCellCap || this.living.length >= maxLiving) break;
      if (this.collectedIds.has(ls.id)) continue;
      let h = 2166136261;
      for (let ci = 0; ci < ls.id.length; ci++) h = Math.imul(h ^ ls.id.charCodeAt(ci), 16777619);
      h = h >>> 0;
      const archetypeIdx = h % archCount;
      // Subtle gritty clothing/lighting tint variation per human so every group of 15 looks organic & diverse
      const tint = new THREE.Color(0xffffff).lerp(new THREE.Color(ls.primaryColor), 0.24);
      const shade = 0.86 + ((h >> 8) % 100) * 0.0022;
      tint.multiplyScalar(shade);
      this.living.push({
        id: ls.id,
        cellKey: rt.key,
        x: ls.x,
        y: ls.y,
        z: 0,
        ox: ls.x,
        oy: ls.y,
        vx: 0,
        vy: 0,
        vz: 0,
        angle: ls.idle ? ls.face ?? 0 : ls.patrolAxis === 'x' ? (ls.dir > 0 ? 0 : Math.PI) : ls.dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        patrolAxis: ls.patrolAxis,
        dir: ls.dir,
        idle: !!ls.idle,
        face: ls.face ?? 0,
        animPhase: Math.random() * Math.PI * 2,
        fleeing: false,
        alive: true,
        flying: 0,
        spinX: 0,
        spinZ: 0,
        rotX: 0,
        rotZ: 0,
        archetypeIdx,
        scale: 0.92 + ((h >> 4) % 9) * 0.022,
        tint,
        gender: this.crowd.getGender(archetypeIdx),
        mood: Math.random(),
        poseT: 0,
      });
      spawned++;
    }
  }

  // ───────────────────────────── Destruction & chaos ─────────────────────────────
  private detonateBarrel(brX: number, brY: number, depth = 0) {
    this.crime(depth === 0 ? 25 : 8);
    arcadeSound.playExplosion(1.2);
    this.fx.explosion(brX, brY, 4, true);
    if (Math.hypot(brX - this.px, brY - this.py) < 140) this.face('explosion', 0.8);
    this.flash(brX, brY, 20, 1.2);
    this.addShake(0.35, 7.5);

    for (let i = this.police.length - 1; i >= 0; i--) {
      const cop = this.police[i];
      if (Math.hypot(cop.x - brX, cop.y - brY) < 120) this.wreckPoliceAtIndex(i, T('PATLAMA ZİNCİRİ! +450', 'CHAIN EXPLOSION! +450'));
    }
    for (const lv of this.living) {
      if (lv.alive && Math.hypot(lv.x - brX, lv.y - brY) < 95) this.hitLiving(lv, false, brX, brY, 260);
    }
    for (const t of this.traffic) {
      const d = Math.hypot(t.x - brX, t.y - brY);
      if (d < 110) {
        t.vx = ((t.x - brX) / (d || 1)) * 220;
        t.vy = ((t.y - brY) / (d || 1)) * 220;
        t.spin = 4;
        t.smashedTimer = 3;
        t.damaged = true;
      }
    }
    const chain: { x: number; y: number }[] = [];
    for (const rt of this.cells.values()) {
      for (const b of rt.cell.buildings) {
        if (b.destroyed) continue;
        const bd = Math.hypot(b.x - brX, b.y - brY) - Math.min(b.halfW, b.halfH);
        if (bd < 135) {
          // Blast damage falls off with distance from the facade
          b.hp -= Math.max(0, 145 - Math.max(0, bd)) * 1.1;
          const bm = rt.buildingMeshes.get(b.id);
          if (bm && b.hp > 0) bm.position.y = groundHeightAt(b.x, b.y) - Math.min(b.height * 0.08, (1 - b.hp / b.maxHp) * b.height * 0.08);
          if (b.hp <= 0) this.demolishBuilding(rt, b);
        }
      }
      for (const other of rt.cell.barrels) {
        if (other.exploded) continue;
        if (Math.hypot(other.x - brX, other.y - brY) < 100) {
          other.exploded = true;
          this.collectedIds.add(other.id);
          const m = rt.barrelMeshes.get(other.id);
          if (m) {
            m.parent?.remove(m);
            rt.barrelMeshes.delete(other.id);
          }
          chain.push({ x: other.x, y: other.y });
        }
      }
    }
    if (depth < 4) for (const c of chain) this.detonateBarrel(c.x, c.y, depth + 1);
  }

  private demolishBuilding(rt: CellRuntime, b: BuildingRect, impactVx = 0, impactVy = 0) {
    if (b.destroyed) return;
    b.destroyed = true;
    this.buildingsDestroyed++;
    this.crime(b.isContainer || b.isBarn ? 18 : 65);
    this.collectedIds.add(b.id);
    const baseY = groundHeightAt(b.x, b.y);
    const mesh = rt.buildingMeshes.get(b.id);
    rt.buildingMeshes.delete(b.id);
    // The building physically breaks into heavy facade-textured slabs that topple, tumble and pile up.
    if (mesh) {
      this.shatterBuildingIntoShards(b, mesh, impactVx, impactVy);
      rt.group.remove(mesh);
      this.rebuildBuildingBatch(rt);
      disposeUncached(mesh);
    }
    rt.group.add(buildRubbleMesh(b));
    arcadeSound.playCollapse();
    this.addHitStop(0.048);
    this.face('demolish', 1);
    this.speak('building_smash', true);
    if (b.isGasStation || b.isContainer || b.isSilo) {
      arcadeSound.playExplosion(b.isGasStation ? 1.5 : 1.0);
      this.fx.explosion(b.x, b.y, baseY + 10, true);
      this.flash(b.x, b.y, baseY + 34, 1.5);
    }
    this.addShake(0.68, 12.0);
    this.fx.dustBurst(b.x, b.y, baseY + 6, 44, Math.max(b.halfW, b.halfH) * 2.2, b.isBarn ? 0x5c3726 : 0x56504b);
    const rubbleColors = b.isContainer
      ? [b.containerColor ?? 0x7c1d1d, 0x262c36, 0x181c22]
      : b.isBarn
        ? [0x5c1515, 0x4a311e, 0x6f6659, 0x2a2422]
        : [0x4c515a, 0x686e78, 0x5e4236, 0x6488a8, 0x323740];
    // Massive exploding 3D concrete / brick / glass slabs blasted along the impact vector!
    const impSpd = Math.hypot(impactVx, impactVy);
    const dirX = impSpd > 10 ? impactVx / impSpd : 0;
    const dirY = impSpd > 10 ? impactVy / impSpd : 0;
    for (let i = 0; i < this.fx.n(64); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      const fwdPush = Math.min(180, impSpd * 0.55) * (0.4 + Math.random() * 0.6);
      this.fx.chunk(
        b.x + (Math.random() - 0.5) * b.halfW * 1.75,
        b.y + (Math.random() - 0.5) * b.halfH * 1.75,
        baseY + 6 + Math.random() * Math.min(95, b.height * 0.78),
        Math.cos(ang) * spd + dirX * fwdPush,
        Math.sin(ang) * spd + dirY * fwdPush,
        105 + Math.random() * 220,
        rubbleColors[i % rubbleColors.length],
        2.8 + Math.random() * 5.6,
        3.8
      );
    }
    // Collapse shockwave blasts nearby cops & pedestrians!
    const blastR = Math.max(b.halfW, b.halfH) + 75;
    for (let i = this.police.length - 1; i >= 0; i--) {
      if (Math.hypot(this.police[i].x - b.x, this.police[i].y - b.y) < blastR) {
        this.wreckPoliceAtIndex(i, T('POLİS ENKAZ ALTINDA!', 'COP BURIED IN RUBBLE!'));
      }
    }
    for (const lv of this.living) {
      if (lv.alive && Math.hypot(lv.x - b.x, lv.y - b.y) < blastR) this.hitLiving(lv, false, b.x, b.y, 240);
    }
    const basePts = b.isContainer || b.isBarn || b.isSilo ? 500 : b.isGasStation ? 900 : 1000;
    let pts = basePts * this.combo;
    pts = this.addScore(pts);
    this.nitro = Math.min(100, this.nitro + 25);
    this.bumpCombo(1.6, 3.8);
    this.addRage(0.2);
    this.stats.buildings++;
    const msg = b.isContainer
      ? `${T('KONTEYNER PARÇALANDI!', 'CONTAINER CRUSHED!')} +${num(pts)}`
      : b.isBarn
        ? `${T('AHIR YIKILDI!', 'BARN FLATTENED!')} +${num(pts)}`
        : b.isSilo
          ? `${T('SİLO PATLADI!', 'SILO EXPLODED!')} +${num(pts)}`
          : b.isGasStation
            ? `${T('BENZİNLİK UÇTU!', 'GAS STATION GONE!')} +${num(pts)}`
            : `${T('BİNA PARÇALANDI!', 'BUILDING DEMOLISHED!')} +${num(pts)}`;
    this.pushEvent(msg, 'gold');
  }

  private shatterBuildingIntoShards(b: BuildingRect, mesh: THREE.Object3D, impactVx: number, impactVy: number) {
    // Facade material = the biggest mesh of the building; roof/trim = second biggest.
    const ranked: { m: THREE.Material; v: number }[] = [];
    mesh.traverse((o) => {
      const mm = o as THREE.Mesh;
      if (!mm.isMesh || Array.isArray(mm.material)) return;
      const mat = mm.material as THREE.Material & { transparent?: boolean; blending?: number };
      if (mat.transparent || mat.blending === THREE.AdditiveBlending) return;
      mm.geometry.computeBoundingBox();
      const bb = mm.geometry.boundingBox!;
      ranked.push({ m: mat, v: (bb.max.x - bb.min.x) * (bb.max.y - bb.min.y) * (bb.max.z - bb.min.z) });
    });
    ranked.sort((a, c) => c.v - a.v);
    // The plinth has no windows: a house shows its walls
    const facade = ranked.find((r) => (r.m as THREE.MeshStandardMaterial).emissiveMap)?.m ?? ranked[0]?.m ?? new THREE.MeshStandardMaterial({ color: 0x6c6560, roughness: 0.9 });
    const trim = ranked[1]?.m ?? facade;
    const baseY = groundHeightAt(b.x, b.y);
    const nx = b.halfW > 26 ? 3 : 2;
    const nz = b.halfH > 26 ? 3 : 2;
    // Sheds, silos and containers burst into sheets of metal and wood; houses into rooms
    const house = !(b.isContainer || b.isBarn || b.isSilo || b.isGasStation || b.isOverpassPillar);
    const budget = this.settings.qualityPreset === 'low' ? 30 : this.settings.qualityPreset === 'medium' ? 48 : this.settings.qualityPreset === 'high' ? 72 : 110;
    const ny = Math.max(2, Math.min(7, Math.round(b.height / 20), Math.floor(budget / (nx * nz))));
    const sx = (b.halfW * 2) / nx;
    const sy = b.height / ny;
    const sz = (b.halfH * 2) / nz;
    const impSpd = Math.hypot(impactVx, impactVy);
    const dirX = impSpd > 5 ? impactVx / impSpd : 0;
    const dirY = impSpd > 5 ? impactVy / impSpd : 0;
    for (let k = 0; k < ny; k++) {
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < nz; j++) {
          const lx = (i + 0.5) / nx - 0.5;
          const lz = (j + 0.5) / nz - 0.5;
          const x = b.x + lx * b.halfW * 2;
          const y = b.y + lz * b.halfH * 2;
          const z = baseY + (k + 0.5) * sy;
          const jitter = 0.72 + Math.random() * 0.32;
          const thin = j === 0 || j === nz - 1;
          const m = house
            ? roomShard(sx, sy, sz, { px: i === nx - 1, nx: i === 0, pz: j === nz - 1, nz: j === 0 }, facade)
            : new THREE.Mesh(shardGeometry(thin ? sx * jitter : 2, sy * (0.7 + Math.random() * 0.3), thin ? 2 : sz * jitter), Math.random() < 0.85 ? facade : trim);
          m.castShadow = k < 2;
          m.receiveShadow = false;
          m.position.set(x, z, y);
          m.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * 0.3, (Math.random() - 0.5) * 0.2);
          this.entityGroup.add(m);
          const out = 18 + Math.random() * 40;
          const lowK = 1 - k / ny; // ground floors get rammed out, upper floors pancake down
          const push = Math.min(260, impSpd * 0.75) * lowK * (0.5 + Math.random() * 0.7);
          this.shards.push({
            mesh: m,
            x,
            y,
            z,
            vx: lx * out * 2 + dirX * push + (Math.random() - 0.5) * 20,
            vy: lz * out * 2 + dirY * push + (Math.random() - 0.5) * 20,
            vz: Math.random() * 30 + (k === 0 ? 25 : 0),
            wx: (Math.random() - 0.5) * 3.2,
            wy: (Math.random() - 0.5) * 2.0,
            wz: (Math.random() - 0.5) * 3.2,
            half: Math.min(sx, sy, sz) * 0.42,
            age: 0,
            // Upper floors hang for a heartbeat, then the whole thing comes down.
            delay: k * 0.06 + Math.random() * 0.08,
            settled: false,
          });
        }
      }
    }
    // Cap live shards so repeated demolitions never stack up.
    while (this.shards.length > 220) {
      const old = this.shards.shift()!;
      this.entityGroup.remove(old.mesh);
    }
  }

  private updateShards(dt: number) {
    const g = JUMP_GRAVITY * 0.82;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      if (s.delay > 0) {
        s.delay -= dt;
        continue;
      }
      if (!s.settled) {
        s.vz -= g * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.mesh.rotation.x += s.wx * dt;
        s.mesh.rotation.y += s.wy * dt;
        s.mesh.rotation.z += s.wz * dt;
        const ground = groundHeightAt(s.x, s.y) + s.half;
        if (s.z < ground) {
          s.z = ground;
          const impact = -s.vz;
          if (impact > 60 && Math.random() < 0.35) {
            this.fx.dustBurst(s.x, s.y, ground, 4, 30, 0x58524c);
            if (Math.hypot(s.x - this.px, s.y - this.py) < 260 && Math.random() < 0.25) arcadeSound.playWallHit();
          }
          s.vz = impact > 40 ? impact * 0.18 : 0;
          s.vx *= 0.45;
          s.vy *= 0.45;
          s.wx *= 0.4;
          s.wy *= 0.4;
          s.wz *= 0.4;
          if (Math.abs(s.vz) < 1 && Math.hypot(s.vx, s.vy) < 6) s.settled = true;
        }
        // Falling slabs crush anyone underneath.
        if (s.vz < -40) {
          for (const lv of this.living) {
            if (!lv.alive) continue;
            if (Math.abs(lv.x - s.x) < s.half * 1.6 && Math.abs(lv.y - s.y) < s.half * 1.6 && s.z - s.half < 14) {
              this.hitLiving(lv, false, s.x, s.y, 300);
            }
          }
        }
        s.mesh.position.set(s.x, s.z, s.y);
      }
      // A slab tumbling between the lens and the car would hide the whole road
      const cp = this.camera.position;
      const clear = s.half + 24;
      s.mesh.visible = (s.x - cp.x) ** 2 + (s.z - cp.y) ** 2 + (s.y - cp.z) ** 2 > clear * clear;
      // Debris lingers, then sinks into the rubble pile.
      if (s.age > 11) {
        s.mesh.position.y -= dt * 6;
        if (s.age > 14) {
          this.entityGroup.remove(s.mesh);
          this.shards.splice(i, 1);
        }
      }
    }
    // Driving into the debris pile shoves the car and scrapes it.
    if (this.phase === 'playing' && this.pz < 6) {
      for (const s of this.shards) {
        if (s.delay > 0) continue;
        const dx = this.px - s.x;
        const dy = this.py - s.y;
        const r = s.half + 7;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r && s.z - s.half < 10) {
          const d = Math.sqrt(d2) || 1;
          const sp = Math.hypot(this.pvx, this.pvy);
          s.vx -= (dx / d) * sp * 0.5;
          s.vy -= (dy / d) * sp * 0.5;
          s.vz += sp * 0.12;
          s.settled = false;
          s.wx += (Math.random() - 0.5) * 3;
          s.wz += (Math.random() - 0.5) * 3;
          this.pvx *= 0.93;
          this.pvy *= 0.93;
          this.kerbJolt = Math.min(1, this.kerbJolt + 0.25);
        }
      }
    }
  }

  private updateCollapses(dt: number) {
    for (let i = this.collapses.length - 1; i >= 0; i--) {
      const c = this.collapses[i];
      c.t += dt;
      const k = Math.min(1, c.t / c.dur);
      const ease = k * k;
      c.mesh.position.y = c.baseY - c.b.height * 1.04 * ease;
      c.mesh.position.x = c.b.x + Math.sin(c.t * 45) * 2.2 * (1 - k);
      c.mesh.position.z = c.b.y + Math.cos(c.t * 39) * 2.2 * (1 - k);
      c.mesh.rotation.z = Math.sin(c.t * 3.5) * 0.08 * k;
      c.dustTimer -= dt;
      if (c.dustTimer <= 0) {
        c.dustTimer = 0.07;
        const edge = Math.random() < 0.5 ? -1 : 1;
        this.fx.dustBurst(
          c.b.x + (Math.random() < 0.5 ? edge * c.b.halfW : (Math.random() - 0.5) * c.b.halfW * 2),
          c.b.y + (Math.random() < 0.5 ? edge * c.b.halfH : (Math.random() - 0.5) * c.b.halfH * 2),
          c.baseY + 4,
          5,
          52
        );
      }
      if (k >= 1) {
        c.rt.group.remove(c.mesh);
        disposeUncached(c.mesh);
        c.rt.group.add(buildRubbleMesh(c.b));
        this.fx.dustBurst(c.b.x, c.b.y, c.baseY + 4, 18, Math.max(c.b.halfW, c.b.halfH) * 1.5);
        this.collapses.splice(i, 1);
      }
    }
  }

  private ensureCarPartGeos() {
    if (this.carPartGeos) return this.carPartGeos;
    const wheel = new THREE.CylinderGeometry(2.3, 2.3, 2.0, 12);
    wheel.rotateX(Math.PI / 2);
    this.carPartGeos = {
      panel: new THREE.BoxGeometry(5.8, 0.55, 4.0),
      hood: new THREE.BoxGeometry(6.4, 0.5, 5.8),
      bumper: new THREE.BoxGeometry(1.7, 1.35, 8.2),
      wheel,
      engine: new THREE.BoxGeometry(3.8, 2.8, 3.6),
    };
    return this.carPartGeos;
  }

  /** Tears flying charred doors, hoods, bumpers & detached rubber wheels off a struck car! */
  private shedCarParts(x: number, y: number, baseVx: number, baseVy: number, bodyColor: number, count: number) {
    const geos = this.ensureCarPartGeos();
    const gy = getTerrainHeight(x, y);
    const kinds = ['panel', 'hood', 'bumper', 'wheel', 'engine'] as const;
    const charredBody = new THREE.Color(bodyColor).multiplyScalar(0.56);
    for (let i = 0; i < count; i++) {
      if (this.carParts.length >= 36) {
        const old = this.carParts.shift()!;
        this.entityGroup.remove(old.mesh);
        (old.mesh.material as THREE.Material).dispose();
      }
      const k = kinds[i % kinds.length];
      const isWheel = k === 'wheel';
      const col = isWheel ? 0x12151c : k === 'engine' ? 0x333840 : k === 'bumper' ? 0x1a2029 : charredBody;
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: isWheel ? 0.88 : 0.48,
        metalness: isWheel ? 0.12 : 0.58,
      });
      const mesh = new THREE.Mesh(geos[k], mat);
      const a = Math.random() * Math.PI * 2;
      const sp = 42 + Math.random() * 115;
      const px = x + (Math.random() - 0.5) * 10;
      const py = y + (Math.random() - 0.5) * 10;
      const pz = gy + 4 + Math.random() * 6;
      mesh.position.set(px, pz, py);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.entityGroup.add(mesh);
      this.carParts.push({
        mesh,
        x: px,
        y: py,
        z: pz,
        vx: baseVx * 0.55 + Math.cos(a) * sp,
        vy: baseVy * 0.55 + Math.sin(a) * sp,
        vz: 48 + Math.random() * 105,
        rx: (Math.random() - 0.5) * 11,
        ry: (Math.random() - 0.5) * 11,
        rz: (Math.random() - 0.5) * 11,
        life: 0,
        maxLife: 4.5 + Math.random() * 2.5,
        radius: isWheel ? 2.5 : 1.6,
        isWheel,
      });
    }
  }

  /** Total car shatter: blasts any vehicle into flying car panels, wheels, glass shower, fireball & charred scorch! */
  private shatterCar(x: number, y: number, baseVx: number, baseVy: number, bodyColor: number, kind: VehicleKind, bigExplosion = true) {
    const gy = getTerrainHeight(x, y);
    const pieceCount = kind === 'bus' || kind === 'swat' ? 12 : 9;
    this.shedCarParts(x, y, baseVx, baseVy, bodyColor, pieceCount);
    this.fx.explosion(x, y, gy + 6, bigExplosion);
    this.flash(x, y, gy + 16, 1.15);
    this.fx.sparks(x, y, gy + 6, 32);
    this.fx.decal('scorch', x, y, 22, 22, Math.random() * Math.PI, 0x121010);
    for (let k = 0; k < this.fx.n(14); k++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 75 + Math.random() * 135;
      this.fx.chunk(
        x, y, gy + 7,
        baseVx * 0.4 + Math.cos(a) * sp,
        baseVy * 0.4 + Math.sin(a) * sp,
        70 + Math.random() * 135,
        k % 3 === 0 ? 0x7da2bf : k % 2 === 0 ? bodyColor : 0x1c2028,
        1.0 + Math.random() * 1.8
      );
    }
    arcadeSound.playExplosion(bigExplosion ? 1.05 : 0.78);
    arcadeSound.playGlass();
    arcadeSound.playCrash(true);
  }

  private updateCarParts(dt: number) {
    const g = 9.81 * UNITS_PER_M * 1.5;
    for (let i = this.carParts.length - 1; i >= 0; i--) {
      const p = this.carParts[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.entityGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.carParts.splice(i, 1);
        continue;
      }
      p.vz -= g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const floor = getTerrainHeight(p.x, p.y) + p.radius;
      if (p.z <= floor) {
        p.z = floor;
        p.vz = Math.abs(p.vz) > 16 ? -p.vz * (p.isWheel ? 0.56 : 0.34) : 0;
        const drag = Math.pow(p.isWheel ? 0.58 : 0.24, dt);
        p.vx *= drag;
        p.vy *= drag;
        p.rx *= drag;
        p.ry *= drag;
        p.rz *= drag;
      }
      p.mesh.position.set(p.x, p.z, p.y);
      // Hide any debris shard momentarily passing inside the chase camera lens sphere so it never fills the screen!
      const camDx = p.x - this.camera.position.x;
      const camDy = p.z - this.camera.position.y;
      const camDz = p.y - this.camera.position.z;
      p.mesh.visible = camDx * camDx + camDy * camDy + camDz * camDz > 196;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;
      if (p.life < 1.8 && Math.random() < dt * 5) {
        this.fx.sprite('smoke', p.x, p.y, p.z + 1, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 16, 6.5, 0.75, 0x26262a, -4);
      }
    }
  }

  private clearLensGore() {
    for (const g of this.lensGore) this.lensGoreGroup.remove(g.obj);
    this.lensGore = [];
  }

  /**
   * 100% REAL 3D CAMERA-LENS GORE:
   * Launches REAL 3D severed human limbs (`buildGorePiece` — actual GLB head/arm/hand/leg),
   * sculpted multi-part 3D anatomical organs (`heart`, `brain`, `intestine`, `eye`, `lung`, `liver`, `bone`),
   * AND glossy 3D wet liquid blood globules straight from the impact into the camera glass (z = -11 -> -2.55),
   * where they slap flat in 3D PBR lighting and slowly ooze/slide down the lens! ZERO 2D flat stickers!
   */
  private addScreenGore(model: HumanModel, kmh: number, extreme: boolean, gory: boolean) {
    if (this.settings.violence === 'clean' || this.settings.violence === 'arcade') return;
    const zLens = -2.35;
    const halfH = Math.abs(zLens) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const halfW = halfH * Math.max(0.48, this.camera.aspect);

    // Frame the screen perimeter cleanly (avoiding center driving lane & corner HUD clusters)
    const pickLensPos = (forLimb: boolean): [number, number] => {
      const zone = Math.random();
      if (zone < 0.36) {
        // Left windshield edge (clear of road center & top score HUD)
        return [-(0.52 + Math.random() * (forLimb ? 0.32 : 0.38)) * halfW, (-0.28 + Math.random() * 0.64) * halfH];
      }
      if (zone < 0.72) {
        // Right windshield edge (clear of road center & bottom pedals)
        return [(0.52 + Math.random() * (forLimb ? 0.32 : 0.38)) * halfW, (-0.18 + Math.random() * 0.7) * halfH];
      }
      if (zone < 0.88) {
        // Upper brow flanking the pixel driver portrait
        const side = Math.random() < 0.5 ? -1 : 1;
        return [side * (0.34 + Math.random() * 0.42) * halfW, (0.54 + Math.random() * 0.28) * halfH];
      }
      // Lower flanking edges (never blocking car rear)
      const side = Math.random() < 0.5 ? -1 : 1;
      return [side * (0.42 + Math.random() * 0.32) * halfW, -(0.46 + Math.random() * 0.26) * halfH];
    };

    const launchOntoLens = (
      obj: THREE.Object3D,
      lx: number,
      ly: number,
      zOff: number,
      baseScale: number,
      zFlatten: number,
      slideSpeed: number,
      maxAge: number
    ) => {
      obj.traverse((o) => {
        o.frustumCulled = false;
        o.castShadow = false;
        o.renderOrder = 100;
      });
      const startX = lx * 0.35;
      const startY = ly * 0.35 - 0.85;
      const startZ = -9.5 - Math.random() * 3.0;
      obj.position.set(startX, startY, startZ);
      obj.scale.setScalar(baseScale);
      this.lensGoreGroup.add(obj);
      this.lensGore.push({
        obj,
        startX,
        startY,
        startZ,
        x: lx,
        y: ly,
        z: zLens + zOff,
        baseScale,
        zFlatten,
        age: 0,
        flyDur: 0.13 + Math.random() * 0.08,
        maxAge,
        slideSpeed,
        rotZSpeed: (Math.random() - 0.5) * 0.25,
      });
    };

    // 1. REAL 3D SEVERED HUMAN LIMBS torn straight off the hit pedestrian's actual GLB mesh!
    const limbPools: GoreSegment[][] = [
      ['head'],
      ['upperArmL', 'foreArmL'],
      ['upperArmR', 'foreArmR'],
      ['foreArmL'],
      ['foreArmR'],
      ['thighL', 'shinL'],
      ['thighR', 'shinR'],
      ['shinL'],
      ['shinR'],
    ];
    const limbCount = extreme ? (gory || kmh > 50 ? 2 : 1) : 1;
    for (let i = 0; i < limbCount; i++) {
      const segs = limbPools[Math.floor(Math.random() * limbPools.length)];
      const piece = realisticAssets.buildGorePiece(model, segs);
      if (!piece) continue;
      const [lx, ly] = pickLensPos(true);
      const isHead = segs[0] === 'head';
      const baseScale = isHead ? 0.2 + Math.random() * 0.05 : 0.13 + Math.random() * 0.04;
      piece.object.rotation.set(
        (Math.random() - 0.5) * 0.65,
        (Math.random() - 0.5) * 1.1,
        (Math.random() - 0.5) * 2.0
      );
      launchOntoLens(piece.object, lx, ly, (Math.random() - 0.5) * 0.08, baseScale, 0.58, 0.24 + Math.random() * 0.14, 1.9 + Math.random() * 0.8);
    }

    // 2. REAL SCULPTED MULTI-PART 3D ANATOMICAL ORGANS (heart, brain, intestines, eyeball, lungs, liver, bone)
    const organKinds: OrganKind[] = ['heart', 'intestine', 'brain', 'eye', 'lung', 'liver', 'bone', 'meat'];
    const organCount = extreme ? (gory || kmh > 45 ? 2 : 1) : 1;
    for (let i = 0; i < organCount; i++) {
      const kind = organKinds[Math.floor(Math.random() * organKinds.length)];
      const organObj = createOrganMesh(kind);
      const [ox, oy] = pickLensPos(true);
      const baseScale =
        kind === 'intestine'
          ? 0.15 + Math.random() * 0.04
          : kind === 'eye'
            ? 0.22 + Math.random() * 0.05
            : kind === 'bone'
              ? 0.16 + Math.random() * 0.04
              : 0.17 + Math.random() * 0.05;
      // Face eyeballs straight toward the camera (+Z) so iris/pupil & dangling optic nerve read gruesomely!
      if (kind === 'eye') {
        organObj.rotation.set((Math.random() - 0.5) * 0.28, (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.6);
      } else {
        organObj.rotation.set((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2.0);
      }
      launchOntoLens(organObj, ox, oy, 0.05 + (Math.random() - 0.5) * 0.06, baseScale, 0.64, 0.26 + Math.random() * 0.16, 1.7 + Math.random() * 0.8);
    }

    // 3. REAL 3D GLOSSY DARK-CRIMSON LIQUID BLOOD DROPLETS splashing & running down the lens
    const dropCount = extreme ? 7 : 4;
    for (let i = 0; i < dropCount; i++) {
      const drop = createBloodGlobuleMesh();
      const [bx, by] = pickLensPos(false);
      drop.rotation.set((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.45);
      launchOntoLens(drop, bx, by, 0.1, 0.18 + Math.random() * 0.16, 0.38, 0.34 + Math.random() * 0.22, 1.5 + Math.random() * 0.8);
    }

    // Cap active 3D lens pieces cleanly for crisp visibility & locked 60 FPS
    while (this.lensGore.length > 14) {
      const old = this.lensGore.shift()!;
      this.lensGoreGroup.remove(old.obj);
    }
  }

  private updateLensGore(dt: number) {
    if (!this.lensGore.length) return;
    const rainMul = this.settings.atmosphere === 'rain' ? 2.2 : 1.0;
    for (let i = this.lensGore.length - 1; i >= 0; i--) {
      const g = this.lensGore[i];
      g.age += dt * rainMul;
      if (g.age < g.flyDur) {
        // Real 3D ballistic flight straight from the road impact into the camera lens!
        const t = g.age / g.flyDur;
        const ease = 1 - (1 - t) * (1 - t);
        g.obj.position.set(
          THREE.MathUtils.lerp(g.startX, g.x, ease),
          THREE.MathUtils.lerp(g.startY, g.y, ease),
          THREE.MathUtils.lerp(g.startZ, g.z, ease)
        );
        g.obj.rotation.x += 5.5 * dt;
        g.obj.rotation.z += g.rotZSpeed * 4 * dt;
        g.obj.scale.setScalar(g.baseScale);
      } else {
        // Slapped flat onto the glass, slides briskly down & peels off cleanly in ~2s!
        const stuckT = g.age - g.flyDur;
        const slapK = stuckT < 0.1 ? 1.28 - (stuckT / 0.1) * 0.28 : 1.0;
        const rem = g.maxAge - g.age;
        const peelDrop = rem < 0.5 ? 1 + (0.5 - rem) * 14.0 : 1;
        const exitK = rem < 0.35 ? Math.max(0.01, rem / 0.35) : 1;
        g.y -= g.slideSpeed * peelDrop * dt * rainMul;
        g.obj.position.set(g.x, g.y, g.z);
        g.obj.rotation.z += g.rotZSpeed * dt;
        g.obj.scale.set(g.baseScale * slapK * exitK, g.baseScale * slapK * exitK, g.baseScale * g.zFlatten * slapK * exitK);
      }
      if (g.age >= g.maxAge || g.y < -2.4) {
        this.lensGoreGroup.remove(g.obj);
        this.lensGore.splice(i, 1);
      }
    }
  }

  private updateScreenSplatters(dt: number) {
    this.updateLensGore(dt);
    if (!this.screenSplatters.length) return;
    const rainMul = this.settings.atmosphere === 'rain' ? 2.4 : 1.0;
    for (let i = this.screenSplatters.length - 1; i >= 0; i--) {
      const s = this.screenSplatters[i];
      s.slidePx += s.slideSpeed * dt * rainMul;
      s.dripPx = Math.min(200, s.dripPx + s.slideSpeed * 1.2 * dt * rainMul);
      s.alpha -= s.fadeRate * dt * rainMul;
      if (s.alpha <= 0.02 || s.slidePx > 280) {
        this.screenSplatters.splice(i, 1);
      }
    }
  }

  /** self: the cruiser destroyed itself (wall, pile-up) without the player's help. */
  private wreckPoliceAtIndex(i: number, label: string, self = false) {
    const cop = this.police[i];
    const col = cop.kind === 'swat' ? 0x1e293b : 0xf1f5f9;
    this.shatterCar(cop.x, cop.y, cop.vx + this.pvx * 0.3, cop.vy + this.pvy * 0.3, col, cop.kind, true);
    this.entityGroup.remove(cop.rig.root);
    this.police.splice(i, 1);
    if (this.phase !== 'playing') return;
    if (self) {
      const pts = selfWreckPoints((Math.hypot(this.pvx, this.pvy) / UNITS_PER_M) * 3.6, Math.hypot(cop.x - this.px, cop.y - this.py));
      if (pts) this.pushEvent(`${label} +${num(this.addScore(pts))}`, 'cyan');
      return;
    }
    this.wreckedPolice++;
    this.face('police-kill');
    this.speak('police_kill', true);
    this.crime(95);
    const pts = this.addScore(350 * this.combo);
    this.nitro = Math.min(100, this.nitro + 24);
    this.bumpCombo(1);
    this.addRage(0.16);
    this.addHitStop(0.036);
    this.slowMo(0.32, 0.35);
    this.pushEvent(`${label} +${num(pts)}`, 'gold');
    this.addShake(0.32, 7.5);
  }

  /** Human crowd impact: visceral Carmageddon gore, real human screams, dismemberment, blood pools & hit-stop! */
  private hitLiving(lv: ActiveLiving, fromCar: boolean, srcX: number, srcY: number, force: number) {
    if (!lv.alive) return;
    lv.alive = false;
    lv.dead = 'flying';
    lv.corpseAge = 0;
    this.collectedIds.add(lv.id);
    this.crime(48);
    const v = this.settings.violence;
    const dx = lv.x - srcX;
    const dy = lv.y - srcY;
    const d = Math.hypot(dx, dy) || 1;
    const kmh = (force / UNITS_PER_M) * 3.6;
    const throwK = Math.min(1.5, 0.4 + kmh / 110);
    lv.flying = 2.4;
    lv.vx = (dx / d) * force * 0.28 + (fromCar ? this.pvx * 0.88 * throwK : 0);
    lv.vy = (dy / d) * force * 0.28 + (fromCar ? this.pvy * 0.88 * throwK : 0);
    lv.vz = 16 + Math.min(54, kmh * 0.48) * (0.7 + Math.random() * 0.55);
    lv.spinX = (Math.random() - 0.5) * 16 * throwK;
    lv.spinZ = (5 + Math.random() * 9) * throwK;

    const pan = this.panFor(lv.x, lv.y);
    arcadeSound.playBodyImpact(kmh / 120, pan);
    arcadeSound.playScream(kmh > 85 || this.combo >= 4, lv.gender, pan);
    // Slow hits leave broken survivors who drag themselves across the road, moaning, leaving a blood trail.
    lv.crawl = fromCar && kmh < 42 && Math.random() < 0.6 ? 9 + Math.random() * 14 : 0;
    if (!lv.crawl) arcadeSound.playDeathGurgle(pan);

    const gy = groundHeightAt(lv.x, lv.y);
    const h = gy + 6.5;
    const impactAngle = Math.atan2(lv.vy, lv.vx);
    if (v === 'clean') {
      for (let i = 0; i < this.fx.n(8); i++)
        this.fx.sprite('star', lv.x, lv.y, h + 4, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80, 60 + Math.random() * 50, 5, 0.7, 0xfff1a8, 120);
      arcadeSound.playSplat(true);
      lv.dead = 'vanish';
    } else if (v === 'arcade') {
      for (let i = 0; i < this.fx.n(24); i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 35 + Math.random() * 110;
        this.fx.sprite('blood', lv.x, lv.y, h, Math.cos(a) * s + this.pvx * 0.25, Math.sin(a) * s + this.pvy * 0.25, 45 + Math.random() * 125, 3.0, 0.9, 0x990a0d, 320);
      }
      this.fx.decal('splat', lv.x, lv.y, 20, 28, Math.random() * Math.PI * 2, 0x72080a);
      arcadeSound.playGore(0.65, pan);
      lv.dead = 'vanish';
    } else {
      this.goreImpact(lv, fromCar, force, kmh, impactAngle, v === 'extreme', pan);
    }

    const nearBlast = !fromCar && Math.hypot(lv.x - this.px, lv.y - this.py) < 165;
    if ((fromCar || nearBlast) && v !== 'clean') {
      if (fromCar) this.bloodTireTimer = 11.0;
      const big = (v === 'extreme' ? 0.84 : v === 'high' ? 0.68 : 0.4) * (fromCar ? 1 : 0.55);
      this.splatterAlpha = Math.min(1, this.splatterAlpha + big);
      const isGory = (lv.dead as string) === 'shredded' || (lv.severed?.size ?? 0) > 0;
      const hitModel = this.crowd.getModelKey(lv.archetypeIdx);
      this.addScreenGore(hitModel, fromCar ? kmh : 120, v === 'extreme', isGory);
    }

    this.splats++;
    // Witnesses: the crowd around the kill shrieks in terror
    if (v !== 'clean') {
      this.crowdPanicBoost = Math.min(1, this.crowdPanicBoost + 0.32);
      let wit: ActiveLiving | null = null;
      let bestD = 150;
      for (const o of this.living) {
        if (!o.alive || o === lv) continue;
        const d = Math.abs(o.x - lv.x) + Math.abs(o.y - lv.y);
        if (d < bestD && Math.random() < 0.5) {
          bestD = d;
          wit = o;
        }
      }
      if (wit) {
        const w = wit;
        window.setTimeout(() => arcadeSound.playPanicShout(w.gender, this.panFor(w.x, w.y)), 160 + Math.random() * 380);
      }
    }
    this.bumpCombo(0.4);
    this.addRage(0.035);
    this.nitro = Math.min(100, this.nitro + 10);
    if (this.selectedCar.style === 'ambulance') this.hp = Math.min(this.maxHp, this.hp + 2);
    let pts = 180 * this.combo;
    pts = this.addScore(pts);
    if (fromCar) {
      const gory = (lv.dead as string) === 'shredded' || (lv.severed?.size ?? 0) > 0;
      this.face(this.killsRecent >= 3 && this.elapsed - this.lastKillAt < 2.2 ? 'massacre' : gory ? 'gore' : 'kill', 1);
      this.killsRecent = this.elapsed - this.lastKillAt < 2.2 ? this.killsRecent + 1 : 1;
      this.lastKillAt = this.elapsed;
      const many = this.killsRecent >= 4;
      this.speak(many ? 'multi_kill' : lv.crawl > 0 ? 'crawler' : gory ? 'gore' : 'kill', many);
      if (gory || this.combo >= 5) {
        this.addHitStop(this.combo >= 5 ? 0.032 : 0.02);
      }
    }
    const torn = (lv.dead as string) === 'shredded';
    this.pushKill(torn ? T('PARÇALANDI!', 'TORN APART!') : (lv.severed?.size ?? 0) > 0 ? T('UZUV KOPTU!', 'LIMB TORN OFF!') : v === 'clean' ? T('ÇARPTI!', 'BUMPED!') : T('EZİLDİ!', 'CRUSHED!'), pts);
    this.addShake(0.18, 4.2);
  }

  private static readonly SEVER_SEGMENTS: Record<keyof typeof SEVER_BONES, GoreSegment[]> = {
    head: ['head'],
    armL: ['upperArmL', 'foreArmL'],
    armR: ['upperArmR', 'foreArmR'],
    foreArmL: ['foreArmL'],
    foreArmR: ['foreArmR'],
    legL: ['thighL', 'shinL'],
    legR: ['thighR', 'shinR'],
    shinL: ['shinL'],
    shinR: ['shinR'],
  };

  /** Amplified Carmageddon dismemberment, internal organs, arterial spray bursts & huge crimson blood pools. */
  private goreImpact(lv: ActiveLiving, fromCar: boolean, force: number, kmh: number, impactAngle: number, extreme: boolean, pan = 0) {
    const blood = 0x7a0406;
    const gy = groundHeightAt(lv.x, lv.y);
    const model = this.crowd.getModelKey(lv.archetypeIdx);
    const n = (k: number) => this.fx.n(extreme ? k : k * 0.72);
    // Massive directional dark arterial crimson spray + crimson mist cloud
    for (let i = 0; i < n(48); i++) {
      const a = impactAngle + (Math.random() - 0.5) * 1.7;
      const s = 48 + Math.random() * (75 + kmh * 1.9);
      this.fx.sprite('blood', lv.x, lv.y, gy + 3 + Math.random() * 8, Math.cos(a) * s, Math.sin(a) * s, 35 + Math.random() * 130, 2.8 + Math.random() * 3.8, 1.0 + Math.random() * 0.6, Math.random() < 0.5 ? blood : 0x450204, 340);
    }
    for (let i = 0; i < n(10); i++)
      this.fx.sprite('smoke', lv.x, lv.y, gy + 5, Math.cos(impactAngle) * 35 + (Math.random() - 0.5) * 35, Math.sin(impactAngle) * 35 + (Math.random() - 0.5) * 35, 12 + Math.random() * 24, 12 + Math.random() * 10, 1.05, 0x5f0407, -2);
    this.gore.spatter(this.fx, lv.x, lv.y, impactAngle, 34 + kmh * 0.7, extreme ? 38 : 22);

    lv.severed = new Set();
    const shred = kmh > (extreme ? 62 : 92) || (!fromCar && force >= 180) || (this.nitroActive && kmh > 48) || (!!this.selectedCar.hasSpikes && kmh > 65);
    if (shred) {
      lv.dead = 'shredded';
      const groups: GoreSegment[][] = [['head'], ['chest', 'neck'], ['pelvis'], ['upperArmL', 'foreArmL'], ['upperArmR', 'foreArmR'], ['thighL', 'shinL'], ['thighR', 'shinR']];
      for (const segs of groups) {
        const piece = realisticAssets.buildGorePiece(model, segs);
        if (!piece) continue;
        const a = impactAngle + (Math.random() - 0.5) * 1.5;
        const sp = 18 + Math.random() * (26 + kmh * 0.45);
        this.gore.throwPiece(
          piece.object,
          lv.x + (Math.random() - 0.5) * 3,
          lv.y + (Math.random() - 0.5) * 3,
          gy + 4 + Math.random() * 5,
          lv.vx * 0.48 + Math.cos(a) * sp,
          lv.vy * 0.48 + Math.sin(a) * sp,
          20 + Math.random() * 44,
          segs[0] === 'chest' ? 3 : 1.6,
          5
        );
      }
      this.gore.spillOrgans(lv.x, lv.y, gy + 7, lv.vx * 0.6, lv.vy * 0.6, extreme ? 14 : 7, 120);
      if (Math.random() < 0.78) this.gore.burstHead(lv.x, lv.y, gy + 10, lv.vx * 0.5, lv.vy * 0.5);
      this.gore.addPool(lv.x + Math.cos(impactAngle) * 10, lv.y + Math.sin(impactAngle) * 10, 26, 4.5);
      for (let i = 0; i < n(34); i++)
        this.fx.sprite('blood', lv.x, lv.y, gy + 6, (Math.random() - 0.5) * 240 + lv.vx * 0.45, (Math.random() - 0.5) * 240 + lv.vy * 0.45, 45 + Math.random() * 180, 3.6 + Math.random() * 3.4, 1.2, 0x6b0406, 330);
      arcadeSound.playGore(1, pan);
      arcadeSound.playSplat(false);
      this.addShake(0.24, 5.8);
      return;
    }

    const parts: (keyof typeof SEVER_BONES)[] = [];
    const roll = Math.random;
    if (kmh > 25 || extreme) {
      const pool: (keyof typeof SEVER_BONES)[] =
        kmh > 55 ? ['armL', 'armR', 'legL', 'legR', 'head', 'foreArmL', 'foreArmR', 'shinL', 'shinR'] : ['armL', 'armR', 'legL', 'legR', 'foreArmL', 'shinR'];
      const count = kmh < 40 ? 1 : 1 + Math.floor(roll() * (kmh > 60 ? 3 : 2));
      for (let i = 0; i < count; i++) {
        const p = pool[Math.floor(roll() * pool.length)];
        if (!parts.includes(p)) parts.push(p);
      }
    }
    for (const p of parts) this.severPart(lv, p, impactAngle, kmh);
    if (extreme && kmh > 35) {
      this.gore.spillOrgans(lv.x, lv.y, gy + 6, lv.vx * 0.45, lv.vy * 0.45, kmh > 60 ? 7 : 4, 65);
    }
    this.gore.addPool(lv.x, lv.y, 22 + Math.random() * 8, 5);
    arcadeSound.playGore(Math.min(1, 0.45 + kmh / 100), pan);
  }

  /** Detach a real sculpted GLB limb: hides it on the instanced body and blasts the limb flying across the road! */
  private severPart(lv: ActiveLiving, part: keyof typeof SEVER_BONES, impactAngle: number, kmh: number) {
    if (lv.severed?.has(part)) return;
    if (!lv.severed) lv.severed = new Set();
    lv.severed.add(part);
    const model = this.crowd.getModelKey(lv.archetypeIdx);
    const piece = realisticAssets.buildGorePiece(model, StackDriftEngine.SEVER_SEGMENTS[part]);
    const gy = groundHeightAt(lv.x, lv.y);
    if (piece) {
      const a = impactAngle + (Math.random() - 0.5) * 1.8;
      const sp = 50 + Math.random() * (30 + kmh);
      this.gore.throwPiece(
        piece.object,
        lv.x + (Math.random() - 0.5) * 2,
        lv.y + (Math.random() - 0.5) * 2,
        gy + lv.z + 5,
        lv.vx * 0.5 + Math.cos(a) * sp,
        lv.vy * 0.5 + Math.sin(a) * sp,
        20 + Math.random() * 45,
        part === 'head' ? 1.4 : 2,
        5
      );
      if (part === 'head' && Math.random() < 0.4) this.gore.burstHead(lv.x, lv.y, gy + lv.z + 8, lv.vx * 0.4, lv.vy * 0.4);
    }
  }

  // ───────────────────────────── Main loop ─────────────────────────────
  private update(dt: number) {
    this.frameNo++;
    if (!this.worldReady) return;
    if (this.paused) {
      this.updateCamera(0);
      return;
    }
    if (this.hitStopTimer > 0 && this.phase === 'playing') {
      this.hitStopTimer -= dt;
      this.shake.step(dt);
      this.updateCamera(dt * 0.25);
      return;
    }
    this.elapsed += dt;

    this.updateWorldAnimations(dt);
    this.updateCollapses(dt);
    this.updateShards(dt);
    this.flyers.update(dt);

    if (this.phase === 'menu') {
      // Attract mode: cruise the centre line smoothly over the rolling hills while the camera orbits.
      this.menuOrbit += dt * 0.16;
      this.pAngle = 0;
      this.pvx = 120;
      this.pvy = 0;
      this.px += this.pvx * dt;
      this.py = 0;
      this.pGround = groundHeightAt(this.px, this.py);
      this.wheelSpin += (this.pvx * dt) / 2.4;
      this.streamChunks();
      this.syncPlayerMesh(0);
      this.updateLiving(dt, false);
      this.updateTraffic(dt, false);
      this.updatePolice(dt, false, 0);
      this.updateCamera(dt);
      this.fx.update(dt);
      this.updateLights(dt);
      arcadeSound.updateDrive(0, false, false, false);
      return;
    }

    if (this.phase !== 'playing') {
      // Burning wreck after game over
      const burn = this.endReason === 'wrecked';
      if (burn && Math.random() < dt * 30) this.fx.sprite('fire', this.px + (Math.random() - 0.5) * 8, this.py + (Math.random() - 0.5) * 8, this.pGround + 6, 0, 0, 30, 10 + Math.random() * 6, 0.7, 0xff8a2a, -20);
      if (burn && Math.random() < dt * 14) this.fx.sprite('smoke', this.px, this.py, this.pGround + 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 35, 16, 2.6, 0x1c1c1e, -4);
      this.menuOrbit += dt * 0.2;
      this.updateLiving(dt, false);
      this.updateTraffic(dt, false);
      this.fx.update(dt);
      this.updateCamera(dt);
      this.updateLights(dt);
      return;
    }

    // Active play timers
    {
      // Survival milestones: every full minute alive pays out and is announced
      const before = Math.floor(this.survivalSec / 60);
      this.survivalSec += dt;
      const mins = Math.floor(this.survivalSec / 60);
      if (mins > before) {
        let bonus = 1000 * mins;
        bonus = this.addScore(bonus);
        this.nitro = Math.min(100, this.nitro + 25);
        arcadeSound.playCoin(3);
        this.pushEvent(`${mins} ${T('DAKİKA HAYATTA!', 'MIN SURVIVED!')} +${num(bonus)}`, 'gold');
        this.face('reward');
      }
    }
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.4);
    if (this.rampCooldown > 0) this.rampCooldown -= dt;
    this.cruiseLineTimer -= dt;
    if (this.cruiseLineTimer <= 0) {
      this.speak('cruising', false);
    }
    if (this.bloodTireTimer > 0) this.bloodTireTimer -= dt;
    if (this.splatterAlpha > 0) this.splatterAlpha = Math.max(0, this.splatterAlpha - dt * (this.settings.atmosphere === 'rain' ? 0.72 : 0.38));
    this.updateScreenSplatters(dt);
    this.shake.step(dt);

    this.updateWanted(dt);

    this.pad.read(this.input);
    // ── Real vehicle dynamics (responsive bicycle model, crisp turn-in & controllable drift)
    const digitalSteer = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const steerDir = Math.abs(this.input.steerAnalog) > 0.04 ? this.input.steerAnalog : digitalSteer;
    const airborne = this.pz > 1.5 && !this.rampOn;
    const wantNitro = this.input.nitro && this.nitro > 0;
    const effectiveThrottle =
      this.input.throttle ||
      (this.settings.autoGas && !this.input.brake) ||
      wantNitro ||
      this.nitroBurst > 0;
    {
      const kmhNow = (Math.hypot(this.pvx, this.pvy) / UNITS_PER_M) * 3.6;
      this.steerIn = turnWheel(this.steerIn, steerDir, kmhNow, this.feel.answer, dt);
      const wantT = effectiveThrottle ? 1 : 0;
      this.throttleIn += THREE.MathUtils.clamp(wantT - this.throttleIn, -14 * dt, 10 * dt);
      const wantB = this.input.brake ? 1 : 0;
      this.brakeIn += THREE.MathUtils.clamp(wantB - this.brakeIn, -16 * dt, 12 * dt);
    }

    if (wantNitro && !this.nitroActive) {
      if (this.nitro >= 8) {
        this.nitroActive = true;
        arcadeSound.playNitro();
        this.addShake(0.16, 2.5);
      }
    } else if (!wantNitro && this.nitroActive && this.nitroBurst <= 0) this.nitroActive = false;
    if (this.nitroBurst > 0) this.nitroBurst -= dt;
    if (this.nitroActive) {
      this.nitro -= dt * 26;
      if (this.nitro <= 0) {
        this.nitro = 0;
        this.nitroActive = false;
        this.nitroBurst = 0;
      }
    }

    const cs = this.carState;
    cs.x = this.px;
    cs.y = this.py;
    cs.vx = this.pvx;
    cs.vy = this.pvy;
    cs.angle = this.pAngle;
    const wet = this.runOpts.mod === 'ice' ? 0.55 : this.settings.atmosphere === 'rain' ? 0.78 : this.settings.atmosphere === 'fog' ? 0.94 : 1;
    const offRoad = groundHeightAt(this.px, this.py) > 0.5 ? 0.92 : 1;
    const bloodSlick = this.bloodTireTimer > 0 ? 0.92 : 1;
    const report = stepCar(
      this.selectedCar.physics,
      cs,
      {
        throttle: this.throttleIn,
        brake: this.brakeIn,
        steer: this.steerIn,
        handbrake: this.input.handbrake,
        nitro: this.nitroActive,
      },
      dt,
      wet * offRoad * bloodSlick,
      airborne,
      this.settings.drivingAssist
    );
    this.px = cs.x;
    this.py = cs.y;
    this.pvx = cs.vx;
    this.pvy = cs.vy;
    this.pAngle = cs.angle;
    // Reflect true driver steering input clearly on the cockpit steering wheel at every speed!
    this.steerVisual += (this.steerIn - this.steerVisual) * Math.min(1, dt * 18);

    const fx = Math.cos(this.pAngle);
    const fy = Math.sin(this.pAngle);
    const rx = -fy;
    const ry = fx;
    const lateralSpeed = report.lateralMs * UNITS_PER_M;
    const clampedFwd = report.forwardMs * UNITS_PER_M;
    this.braking = report.braking || this.input.handbrake;

    // Rolling hills + kerb height: car smoothly follows continuous terrain & gets gentle downhill boost / crest airtime!
    const prevGround = this.pGround;
    const gTarget = groundHeightAt(this.px, this.py);
    const prevTerrain = getTerrainHeight(this.px - this.pvx * dt, this.py - this.pvy * dt);
    const curTerrain = getTerrainHeight(this.px, this.py);
    const kerbDelta = (gTarget - curTerrain) - (prevGround - prevTerrain);
    if (kerbDelta > 0.6 && report.speedMs > 4 && !airborne) {
      this.kerbJolt = Math.min(1, this.kerbJolt + 0.5);
      if (report.speedMs > 14) this.addShake(0.08, 1.6);
    }
    // Gentle hill gravity along slope (downhill boost, uphill load)
    if (!airborne && report.speedMs > 1.5) {
      const { dhdx, dhdy } = getTerrainSlope(this.px, this.py);
      const slopeFwd = dhdx * fx + dhdy * fy;
      const slopeBoost = -slopeFwd * 24 * dt;
      this.pvx += fx * slopeBoost;
      this.pvy += fy * slopeBoost;
    }
    this.pGround = curTerrain + (this.pGround - prevTerrain + (gTarget - curTerrain - (this.pGround - prevTerrain)) * Math.min(1, dt * 18));

    // Natural hill-crest airtime when flying over a steep hilltop at high speed!
    if (!this.rampOn && this.pz <= 0.1 && this.pvz <= 0) {
      const groundDrop = prevGround - this.pGround;
      if (groundDrop > 0.9 && report.speedMs > 28) {
        this.pz = Math.min(6, groundDrop * 0.9);
        this.pvz = Math.min(26, groundDrop / Math.max(dt, 0.016) * 0.45);
      }
    }

    // 4-Sided Launch Ramps: wheels follow all 4 sloped faces cleanly; past the crest the car soars ballistically!
    this.updateRamps(dt);
    if (!this.rampOn && (this.pz > 0 || this.pvz > 0)) {
      this.pz += this.pvz * dt;
      this.pvz -= JUMP_GRAVITY * dt;
      if (this.pz <= 0) {
        this.pz = 0;
        this.landImpact(this.pvz);
        this.pvz = 0;
      }
    }

    const speed = Math.hypot(this.pvx, this.pvy);
    const driftDeg = Math.abs(cs.beta) * (180 / Math.PI);
    const drifting = !airborne && cs.drift > 0.4 && driftDeg > 9 && report.speedMs > 7;
    this.lastForward = clampedFwd;
    void lateralSpeed;

    const bloody = this.bloodTireTimer > 0 && this.settings.violence !== 'clean';
    if (drifting) {
      // Drift chain: points grow with angle × speed; banked when the slide ends cleanly
      this.driftAccum += dt;
      this.driftGap = 0;
      if (this.comboM.level > 1) this.comboM.timer = Math.max(this.comboM.timer, 2.6);
      this.driftChain += dt * Math.min(55, driftDeg) * (report.speedMs * 3.6) * 0.06;
      this.nitro = Math.min(100, this.nitro + dt * 16 * this.selectedCar.nitroRate);
    } else if (this.driftChain > 0) {
      this.driftGap += dt;
      if (this.driftGap > 0.6) this.bankDrift();
    }
    const tyreMarks = report.skidding || report.wheelspin || (report.braking && report.speedMs > 8 && this.input.brake);
    const marking = !airborne && (tyreMarks || (bloody && speed > 30));
    if (!marking) this.tyreAt[0].on = this.tyreAt[1].on = false;
    else {
      const back = (this.playerRig?.length ?? 26) * 0.32;
      const side = (this.playerRig?.width ?? 12) * 0.38;
      const col = bloody ? 0x5a0606 : 0x0a0b0d;
      // Each piece runs from where the last one ended: pieces that overlap show as the rungs of a ladder
      for (const [i, s] of [-side, side].entries()) {
        const x = this.px - fx * back + rx * s;
        const y = this.py - fy * back + ry * s;
        const last = this.tyreAt[i];
        const way = last.on ? Math.hypot(x - last.x, y - last.y) : 0;
        if (last.on && way < 4) continue;
        if (last.on && way < 60) this.fx.decal('skid', (x + last.x) / 2, (y + last.y) / 2, 3.4, way + 0.12, Math.atan2(y - last.y, x - last.x), col);
        last.x = x;
        last.y = y;
        last.on = true;
      }
      // Tyre smoke: thick when the rubber really slides, only a puff on a clean launch. Laid along the way, so it is one cloud at any frame rate
      const slideK = Math.min(1, Math.abs(report.lateralMs) / 9 + (report.wheelspin ? 0.4 : 0)) * (wet < 0.9 ? 0.35 : 1);
      if (drifting || report.wheelspin) {
        const night = this.settings.atmosphere === 'neon' ? 0.42 : this.settings.atmosphere === 'rain' ? 0.62 : 0.86;
        const mist = this.mist.set(bloody ? 0x7a3a3a : 0xc9ccd2).multiplyScalar(night);
        if (this.scene.fog) mist.lerp(this.scene.fog.color, 0.22);
        // The tail lamps shine into it
        if (this.braking) mist.r += 0.16;
        for (let k = this.fx.n((14 + 62 * slideK) * dt); k > 0; k--) {
          const at = side * (Math.random() < 0.5 ? -1 : 1) + (Math.random() - 0.5) * 2;
          const ago = Math.random() * dt;
          this.fx.sprite('tyre', this.px - fx * back + rx * at - this.pvx * ago, this.py - fy * back + ry * at - this.pvy * ago, this.pGround + 1.2 + Math.random(), this.pvx * 0.16 + (Math.random() - 0.5) * 20, this.pvy * 0.16 + (Math.random() - 0.5) * 20, 5 + Math.random() * 9, 3.6 + 3.4 * slideK + Math.random() * 2.4, 1.1 + slideK * (0.9 + Math.random() * 0.8), mist, -2);
        }
      }
      if (bloody && speed > 30 && Math.random() < 0.3) {
        this.fx.sprite('blood', this.px - fx * back + rx * side, this.py - fy * back + ry * side, this.pGround + 1, -this.pvx * 0.2, -this.pvy * 0.2, 25, 1.8, 0.5, 0x6a0505, 300);
      }
    }

    // Wet streets: the wheels throw a veil of water up behind the car
    const wetRoad = this.settings.atmosphere === 'rain' ? 1 : this.settings.atmosphere === 'neon' ? 0.35 : 0;
    if (wetRoad > 0 && !airborne && speed > 70) {
      const back = (this.playerRig?.length ?? 26) * 0.36;
      const side = (this.playerRig?.width ?? 12) * 0.42;
      const k = Math.min(1, (speed - 70) / 260) * wetRoad;
      for (const at of [-side, side]) {
        if (Math.random() > k * dt * 50) continue;
        const out = Math.sign(at) * (8 + Math.random() * 16);
        this.fx.sprite('smoke', this.px - fx * back + rx * at, this.py - fy * back + ry * at, this.pGround + 1.2, this.pvx * 0.5 + rx * out, this.pvy * 0.5 + ry * out, 9 + Math.random() * 12, 3.5 + k * 5, 0.5 + 0.25 * k, 0x77828e, 26);
      }
    }

    if (this.nitroActive) {
      const back = (this.playerRig?.length ?? 26) * 0.5;
      for (const s of [-2.6, 2.6]) {
        this.fx.sprite('nitro', this.px - fx * back + rx * s, this.py - fy * back + ry * s, this.pGround + this.pz + 3, this.pvx * 0.82 - fx * 40 + (Math.random() - 0.5) * 12, this.pvy * 0.82 - fy * 40 + (Math.random() - 0.5) * 12, 2, 2 + Math.random() * 1.3, 0.1, Math.random() > 0.4 ? 0x1f7fd0 : 0x7fb4d8);
      }
    }

    this.backfire(dt, cs, fx, fy, rx, ry);
    if (!airborne) hum(Math.min(1, Math.abs(report.lateralMs) / 9 + (offRoad < 1 ? 0.25 : 0)) * Math.min(1, report.speedMs / 14), this.settings.haptics);

    // Engine damage: smoke below 60 %, fire below 30 %
    this.smokeTimer += dt;
    const hpRatio = this.hp / Math.max(1, this.maxHp);
    if (hpRatio < 0.6 && this.smokeTimer > 0.06) {
      this.smokeTimer = 0;
      const front = (this.playerRig?.length ?? 26) * 0.32;
      const hx = this.px + fx * front;
      const hy = this.py + fy * front;
      const hh = this.pGround + this.pz + 6;
      this.fx.sprite('smoke', hx, hy, hh, (Math.random() - 0.5) * 14 - this.pvx * 0.15, (Math.random() - 0.5) * 14 - this.pvy * 0.15, 26 + Math.random() * 20, 9 + Math.random() * 6, 1.5, hpRatio < 0.3 ? 0x1e1e20 : 0x5b5b60, -3);
      if (hpRatio < 0.3) this.fx.sprite('fire', hx, hy, hh - 1, (Math.random() - 0.5) * 10 - this.pvx * 0.1, (Math.random() - 0.5) * 10 - this.pvy * 0.1, 22, 6 + Math.random() * 4, 0.35, 0xff8a2a, -20);
    }

    if (this.comboM.tick(dt)) this.driftAccum = 0;
    this.tickRun(dt, airborne);
    this.streamChunks();

    // Crazy Taxi checkpoint
    if (Math.hypot(this.px - this.checkpointX, this.py - this.checkpointY) < 48) {
      this.checkpointsCleared++;
      let bonus = Math.min(1200, 450 + this.checkpointsCleared * 75);
      bonus = this.addScore(bonus);
      this.runCoins += 8;
      this.hp = Math.min(this.maxHp, this.hp + 20);
      this.nitro = Math.min(100, this.nitro + 35);
      arcadeSound.playCheckpoint();
      this.pushEvent(`${T('KONTROL NOKTASI!', 'CHECKPOINT!')} +${num(bonus)} · +20 HP`, 'cyan');
      this.face('reward');
      for (let i = 0; i < this.fx.n(30); i++) {
        const a = Math.random() * Math.PI * 2;
        this.fx.sprite('star', this.checkpointX, this.checkpointY, 20 + Math.random() * 20, Math.cos(a) * 90, Math.sin(a) * 90, 40 + Math.random() * 80, 4, 1.0, 0x67e8f9, 60);
      }
      this.placeNextCheckpoint(false);
    }

    this.handleWorldCollisions(dt, airborne);
    this.updateLiving(dt, true);
    this.updateTraffic(dt, true);
    this.updatePolice(dt, airborne, speed);
    this.fx.update(dt);

    this.syncPlayerMesh(dt, drifting);
    this.updateCamera(dt);
    this.updateLights(dt);

    const ph = this.selectedCar.physics;
    arcadeSound.updateEngine(
      Math.max(0, Math.min(1.05, (this.carState.rpm - ph.idleRpm) / (ph.redline - ph.idleRpm))),
      this.input.throttle || this.nitroBurst > 0 ? 1 : 0,
      Math.min(1, report.speedMs / 70),
      report.skidding || report.wheelspin ? Math.min(1, 0.5 + Math.abs(report.lateralMs) / 10) : report.braking && report.speedMs > 8 && this.input.brake ? 0.5 : 0,
      this.nitroActive,
      this.carState.shiftTimer > 0
    );

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  /** Distance LOD for real modelled cars: wide cull so traffic NEVER pops in down the street. */
  private carLod(rig: CarRig, dist: number, cull: number) {
    const vis = dist < cull;
    rig.root.visible = vis;
    if (!vis) return;
    const far = rig.root.userData.farMesh as THREE.Mesh | undefined;
    if (far) {
      const want = dist > 170 ? 1 : 0;
      if (rig.root.userData.lodLevel !== want) {
        rig.root.userData.lodLevel = want;
        for (const c of rig.root.children) c.visible = c === far ? want === 1 : want === 0;
      }
      if (want === 1) return;
    }
    const lod = rig.root.userData.lod as { small: THREE.Object3D[]; shadow: THREE.Mesh[]; level?: number } | undefined;
    if (!lod) return;
    const level = dist < 240 ? 0 : dist < 560 ? 1 : 2;
    if (lod.level === level) return;
    lod.level = level;
    for (const o of lod.small) o.visible = level < 2;
    for (const m of lod.shadow) m.castShadow = level === 0;
  }

  private updateGore(dt: number) {
    this.gore.update(dt, this.fx, groundHeightAt, 9.81 * UNITS_PER_M * 1.5, this.px, this.py);
    if (this.phase === 'playing' && this.pz < 4 && Math.hypot(this.pvx, this.pvy) > 25) {
      const hits = this.gore.crush(this.px, this.py, 10, this.pvx, this.pvy, this.fx);
      if (hits > 0) {
        this.bloodTireTimer = 3;
        this.kerbJolt = Math.min(1, this.kerbJolt + 0.25);
        arcadeSound.playGore(0.2);
      }
    }
    // Keep at most 55 road corpses lying around
    let corpses = 0;
    for (let i = this.living.length - 1; i >= 0; i--) {
      const lv = this.living[i];
      if (lv.dead !== 'corpse') continue;
      corpses++;
      if (corpses > 55) {
        this.living.splice(i, 1);
      }
    }
  }

  /** Ambient animation that runs in every phase: signals, pickups, geysers, rain, shattered car parts. */
  private updateWorldAnimations(dt: number) {
    this.updateGore(dt);
    this.updateCarParts(dt);
    const xs = this.signalState('x');
    const ys = this.signalState('y');
    const carCull = this.settings.cameraMode === 'isometric' ? 1400 : 1350;
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;
    this.camera.getWorldDirection(this.tmpV);
    const cfx = this.tmpV.x;
    const cfz = this.tmpV.z;
    const cfLen = Math.hypot(cfx, cfz) || 1;
    const fxCam = cfx / cfLen;
    const fzCam = cfz / cfLen;
    const guard = this.phase === 'playing' && this.settings.cameraMode === 'chase';
    if (guard) this.view.aim(this.camera.position, this.px, this.pGround + this.pz, this.py, this.pAngle, this.playerRig?.length ?? 26, this.playerRig?.width ?? 11);
    for (const t of this.traffic) {
      this.carLod(t.rig, Math.hypot(t.x - camX, t.y - camZ), carCull);
      if (guard) this.view.look(t.rig);
    }
    for (const p of this.police) {
      this.carLod(p.rig, Math.hypot(p.x - camX, p.y - camZ), carCull + 200);
      if (guard) this.view.look(p.rig);
    }
    this.lamps.update(dt, camX, camZ, guard);
    this.litter.update(dt, this.cells, this.px, this.py, Math.hypot(this.pvx, this.pvy));
    this.drainSteam(dt);
    const pcxNow = Math.floor(this.px / BLOCK_SIZE);
    const pcyNow = Math.floor(this.py / BLOCK_SIZE);
    for (const rt of this.cells.values()) {
      const cellCenterX = rt.cell.cx * BLOCK_SIZE + BLOCK_SIZE * 0.5;
      const cellCenterZ = rt.cell.cy * BLOCK_SIZE + BLOCK_SIZE * 0.5;
      const cdx = cellCenterX - camX;
      const cdz = cellCenterZ - camZ;
      const cDist = Math.hypot(cdx, cdz);
      // 3-Tier AAA Culling: ALL 49 (7x7) blocks draw roads & buildings ahead; inner 3x3 draws full street clutter -> ~260 DC @ 60 FPS!
      const cellVisible =
        cDist < 2200 &&
        (cDist < 600 || this.settings.cameraMode === 'isometric' || (cdx * fxCam + cdz * fzCam) / cDist > -0.22);
      rt.group.visible = cellVisible;
      if (!cellVisible || rt.detailLevel !== 'full') continue;
      const inInner = Math.abs(rt.cell.cx - pcxNow) <= 1 && Math.abs(rt.cell.cy - pcyNow) <= 1;
      rt.midGroup.visible = inInner || cDist < 940;
      rt.clutterGroup.visible = inInner || cDist < 700;
      // Per-object distance culling of street furniture (staggered across frames).
      if (inInner || (this.frameNo + rt.cell.cx * 3 + rt.cell.cy * 7) % 5 === 0) {
        const lowQ = this.settings.qualityPreset === 'low';
        const propR = lowQ ? 230 : 330;
        const treeR = lowQ ? 480 : 640;
        if (rt.clutterGroup.visible) {
          for (const ch of rt.clutterGroup.children) {
            if (ch.userData.parked) continue;
            const pp = ch.position;
            const bx = pp.x !== 0 || pp.z !== 0 ? pp : (ch.children[0]?.position ?? pp);
            const d = Math.hypot(bx.x - camX, bx.z - camZ);
            ch.visible = d < (ch.userData.tall ? propR * 1.8 : propR);
          }
        }
        if (rt.midGroup.visible) {
          for (const ch of rt.midGroup.children) {
            const pp = ch.position.x !== 0 || ch.position.z !== 0 ? ch.position : (ch.children[0]?.position ?? ch.position);
            const td = Math.hypot(pp.x - camX, pp.z - camZ);
            ch.visible = td < treeR && (td > 30 || this.phase !== 'playing' || this.settings.cameraMode !== 'chase');
          }
        }
      }
      if (rt.clutterGroup.visible) {
        for (const pr of rt.parkedRigs.values()) {
          const pp = pr.root.position;
          this.carLod(pr, Math.hypot(pp.x - camX, pp.z - camZ), 900);
          if (guard) this.view.look(pr);
        }
      }

      for (const ramp of rt.rampMeshes) ramp.visible = !this.blocksGarageView(ramp);
      for (const c of rt.cell.coins) {
        const cm = rt.coinMeshes.get(c.id);
        if (!cm) continue;
        cm.rotation.y += dt * 3.8;
        cm.visible = !this.blocksGarageView(cm);
      }
      for (const mk of rt.cell.medkits) {
        const m = rt.medkitMeshes.get(mk.id);
        if (m) {
          m.visible = !this.blocksGarageView(m);
          const close = Math.hypot(mk.x - camX, mk.y - camZ) < 760;
          for (const part of m.userData.near as THREE.Object3D[]) part.visible = close;
          const spin = m.getObjectByName('spin');
          if (spin) {
            spin.rotation.y += dt * 2.4;
          }
        }
      }
      for (const tl of rt.trafficLights) {
        if (tl.prop.hit) continue;
        const s = tl.axis === 'x' ? xs : ys;
        tl.rig.redLamp.material = s === 'red' ? signalMats.redOn : signalMats.redOff;
        tl.rig.yellowLamp.material = s === 'yellow' ? signalMats.yellowOn : signalMats.yellowOff;
        tl.rig.greenLamp.material = s === 'green' ? signalMats.greenOn : signalMats.greenOff;
      }
      const cell = rt.cell;
      if (cell.fountainDestroyed && cell.fountainGeyserTimer > 0) {
        cell.fountainGeyserTimer -= dt;
        this.fx.waterJet(cell.fountainX, cell.fountainY, 4, 230);
        this.fx.waterJet(cell.fountainX + 6, cell.fountainY - 4, 4, 180);
      }
      for (const h of cell.hydrants) {
        if (h.smashed && h.geyserTimer > 0) {
          h.geyserTimer -= dt;
          this.fx.waterJet(h.x, h.y, groundHeightAt(h.x, h.y) + 3, 200);
          // Driving through the jet washes blood & organs off the windshield
          if (Math.hypot(this.px - h.x, this.py - h.y) < 24) {
            this.splatterAlpha = Math.max(0, this.splatterAlpha - dt * 1.4);
            if (this.splatterAlpha < 0.08) {
              this.screenSplatters = [];
              this.clearLensGore();
            }
          }
        }
      }
    }
    this.view.step(dt);
    if (this.checkpoint) {
      const cp = this.checkpoint;
      cp.arrow.rotation.y += dt * 2.2;
      cp.arrow.position.y = 72 + Math.sin(this.elapsed * 3) * 4;
      (cp.beam.material as THREE.MeshBasicMaterial).opacity = 0.24 + Math.sin(this.elapsed * 4) * 0.06;
    }
    if (this.rain && this.rain.visible) {
      const m = this.rain.material as THREE.ShaderMaterial;
      m.uniforms.uTime.value = this.elapsed;
      m.uniforms.uCenter.value.copy(this.camera.position);
      m.uniforms.uOpacity.value = 0.42 + this.lightning * 0.4;
      // Splashes on the road around the car
      for (let i = 0; i < this.fx.n(2); i++) {
        this.fx.sprite('water', this.px + (Math.random() - 0.5) * 240, this.py + (Math.random() - 0.5) * 240, 0.4, 0, 0, 14, 0.9, 0.18, 0x6f8296, 80);
      }
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 7 + Math.random() * 12;
        this.lightning = 1;
        window.setTimeout(() => arcadeSound.playThunder(), 300 + Math.random() * 900);
      }
    }
  }

  /** Warm air from the drains stands over the cold street; a passing car drags it along. */
  private drainSteam(dt: number) {
    const night = ATMOS[this.settings.atmosphere].night;
    if (night < 0.7 || this.settings.qualityPreset === 'low') return;
    this.steamClock -= dt;
    if (this.steamClock > 0) return;
    this.steamClock = 0.16;
    const cx = Math.round(this.px / BLOCK_SIZE);
    const cy = Math.round(this.py / BLOCK_SIZE);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        if (cellHash(cx + i, cy + j, 88) < 0.45) continue;
        const along = cellHash(cx + i, cy + j, 89) > 0.5;
        const far = 130 + cellHash(cx + i, cy + j, 90) * 260;
        const side = cellHash(cx + i, cy + j, 91) > 0.5 ? 92 : -92;
        const x = (cx + i) * BLOCK_SIZE + (along ? far : side);
        const y = (cy + j) * BLOCK_SIZE + (along ? side : far);
        const d = Math.hypot(x - this.px, y - this.py);
        if (d > 520) continue;
        const pull = Math.max(0, 1 - d / 70);
        this.fx.sprite('smoke', x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.5) * 3, getTerrainHeight(x, y) + 1.5, 5 + Math.random() * 5 + this.pvx * 0.25 * pull, (Math.random() - 0.5) * 6 + this.pvy * 0.25 * pull, 13 + Math.random() * 7, 7 + Math.random() * 5, 2.6 + Math.random(), this.steamTint, -2);
      }
  }
  private readonly steamTint = new THREE.Color(0x4a4744);

  private updateLights(dt: number) {
    // Keep continuous distant ground skirt centered under the player so there is NEVER a world-edge void cliff.
    this.horizonFloor.position.set(this.px, this.pGround - 36, this.py);

    // Sun / moon shadow frustum follows the player with texel snapping (no shimmering).
    const lead = this.settings.cameraMode === 'isometric' ? 0.15 : 0.35;
    const cx = this.px + this.pvx * lead;
    const cz = this.py + this.pvy * lead;
    const d = this.sunDir;
    const r = this.tmpV.crossVectors(UP, d).normalize();
    const u = this.tmpV2.crossVectors(d, r);
    const size = Math.max(512, this.sun.shadow.mapSize.x);
    const ext = this.sun.shadow.camera.right;
    const texel = (2 * ext) / size;
    const a = Math.round((cx * r.x + cz * r.z) / texel) * texel;
    const b = Math.round((cx * u.x + cz * u.z) / texel) * texel;
    const c = cx * d.x + cz * d.z;
    const center = this.tmpV3.set(0, 0, 0).addScaledVector(r, a).addScaledVector(u, b).addScaledVector(d, c);
    this.sun.target.position.copy(center);
    this.sun.position.copy(center).addScaledVector(d, 520);

    // Lightning & explosion flashes
    if (this.lightning > 0) this.lightning = Math.max(0, this.lightning - dt * 2.8);
    const flick = this.lightning > 0 ? this.lightning * (0.6 + Math.random() * 0.4) : 0;
    this.hemi.intensity = (this.hemi.userData.base ?? 0.6) + flick * 3.5;
    this.scene.backgroundIntensity = 1 + flick * 2.5;
    this.flashLevel = Math.max(0, this.flashLevel - dt * 3.2);
    this.flashLight.intensity = this.flashLevel * this.flashLevel * 1300;

    // Player headlights (stronger at night)
    const fx = Math.cos(this.pAngle);
    const fy = Math.sin(this.pAngle);
    const hy = this.pGround + this.pz + 3.5;
    this.headlight.position.set(this.px + fx * 12, hy, this.py + fy * 12);
    this.headlight.target.position.set(this.px + fx * 140, this.pGround, this.py + fy * 140);
    this.headlight.intensity = (this.headlight.userData.base ?? 1) * (this.phase === 'gameover' ? 0 : 900);

    // Checkpoint glow
    this.cpLight.intensity = this.phase === 'playing' ? 1800 + Math.sin(this.elapsed * 5) * 400 : 0;

    // Police light bar: flash the shared light-bar materials, and light the street around the nearest cruiser.
    let nearest: ActivePolice | null = null;
    let nd = Infinity;
    for (const p of this.police) {
      const dd = Math.hypot(p.x - this.px, p.y - this.py);
      if (dd < nd) {
        nd = dd;
        nearest = p;
      }
    }
    const t = this.elapsed * 7.5;
    const phaseA = Math.sin(t * Math.PI) > 0;
    const strobe = Math.sin(t * Math.PI * 4) > 0.2;
    sirenMats.red.color.copy(phaseA && strobe ? sirenMats.redOn : sirenMats.redOff);
    sirenMats.blue.color.copy(!phaseA && strobe ? sirenMats.blueOn : sirenMats.blueOff);
    if (nearest && nd < 600) {
      const yy = getTerrainHeight(nearest.x, nearest.y) + 14;
      this.copRed.position.set(nearest.x - Math.sin(nearest.angle) * 4, yy, nearest.y + Math.cos(nearest.angle) * 4);
      this.copBlue.position.set(nearest.x + Math.sin(nearest.angle) * 4, yy, nearest.y - Math.cos(nearest.angle) * 4);
      // Next to the player's car the lamps would flood the whole picture
      const far = THREE.MathUtils.clamp(nd / 230, 0.13, 1);
      this.copRed.intensity = (phaseA ? 2400 : 180) * far;
      this.copBlue.intensity = (phaseA ? 180 : 2400) * far;
      if (this.phase === 'playing') arcadeSound.updateSiren(Math.max(0, 1 - nd / 520));
    } else {
      this.copRed.intensity = 0;
      this.copBlue.intensity = 0;
      arcadeSound.updateSiren(0);
    }

    // Post FX inputs
    const u2 = this.gradePass.uniforms;
    const hpRatio = this.hp / Math.max(1, this.maxHp);
    u2.uDamage.value = this.phase === 'playing' && hpRatio < 0.3 ? 0.55 + Math.sin(this.elapsed * 6) * 0.35 : 0;
    const nitroTarget = this.nitroActive ? 1 : 0;
    u2.uNitro.value += (nitroTarget - u2.uNitro.value) * Math.min(1, dt * 5);
    u2.uVignette.value = this.settings.cameraMode === 'cockpit' ? 0.35 : 0.55;
  }

  // ───────────────────────────── Rigid-body contacts ─────────────────────────────
  private playerObb(): OBB {
    const hl = (this.playerRig?.length ?? (this.selectedCar.heavy ? 31.6 : 26.8)) * 0.5;
    const hw = (this.playerRig?.width ?? (this.selectedCar.heavy ? 14.4 : 12.2)) * 0.5;
    const k = this.megaK;
    return { x: this.px, y: this.py, angle: this.pAngle, hl: hl * k, hw: hw * k };
  }

  private playerBody(): Body {
    const p = this.selectedCar.physics;
    // Nitro rams hit like a heavier car (more momentum through the same bumper).
    const m = p.massKg * (this.nitroActive ? 1.5 : 1) * (1 + (this.megaK - 1) * 7);
    return { x: this.px, y: this.py, vx: this.pvx, vy: this.pvy, w: this.carState.yawRate, mass: m, inertia: m * p.cgToFront * p.cgToRear * 1.15 * UNITS_PER_M * UNITS_PER_M };
  }

  private applyPlayerBody(b: Body) {
    this.px = b.x;
    this.py = b.y;
    this.pvx = b.vx;
    this.pvy = b.vy;
    // A hit can rotate the car, but never into an uncatchable flat spin.
    this.carState.yawRate = THREE.MathUtils.clamp(b.w, -2.4, 2.4);
  }

  /** Player ↔ vehicle contact. Returns the impulse result or null when not touching. */
  /** Bends the bodywork where it was hit. nx, ny: the way the metal gives; closing: how fast they met (units/s). */
  private crumple(rig: CarRig | null, x: number, y: number, angle: number, cx: number, cy: number, nx: number, ny: number, closing: number) {
    const power = Math.min(1, (closing - 38) / 190);
    if (!rig || power <= 0) return;
    if (rig === this.playerRig) {
      // The seat belt: the view jumps forward and is caught again
      this.fovKick.v -= 34 * power;
      this.camDip.v -= 9 * power;
      if (power > 0.45) this.addHitStop(0.03 + power * 0.025);
    }
    if (power > 0.24) this.flyers.glass(cx, cy, nx, ny, this.pvx, this.pvy, this.fx.n(5 + power * 22));
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    dent(rig, (cx - x) * c + (cy - y) * s, -(cx - x) * s + (cy - y) * c, nx * c + ny * s, -nx * s + ny * c, power, this.elapsed);
  }

  /** Metal along a wall: a tail of sparks for as long as they touch. nx, ny point from the car to the wall. */
  private scrape(cx: number, cy: number, nx: number, ny: number) {
    const along = this.pvx * -ny + this.pvy * nx;
    const speed = Math.abs(along);
    if (speed < 55 || this.phase !== 'playing') return;
    const tx = -ny * Math.sign(along);
    const ty = nx * Math.sign(along);
    const h = groundHeightAt(cx, cy) + 3 + Math.random() * 3;
    for (let k = 0; k < this.fx.n(Math.min(4, speed / 60)); k++) {
      const back = -speed * (0.05 + Math.random() * 0.4);
      const off = -(12 + Math.random() * 46);
      this.fx.sprite('spark', cx, cy, h, tx * back + nx * off, ty * back + ny * off, 10 + Math.random() * 70, 1.3 + Math.random() * 1.2, 0.3 + Math.random() * 0.45, 0xffb060, 300);
    }
    this.flash(cx, cy, h + 3, 0.16 + Math.random() * 0.14);
  }

  private collidePlayerWithVehicle(o: { x: number; y: number; vx: number; vy: number; angle: number }, kind: VehicleKind, spin: number, rig: CarRig) {
    const [hl, hw, mass] = VEHICLE_BODY[kind];
    const c = obbContact(this.playerObb(), { x: o.x, y: o.y, angle: o.angle, hl, hw });
    if (!c) return null;
    const A = this.playerBody();
    const B: Body = { x: o.x, y: o.y, vx: o.vx, vy: o.vy, w: spin, mass, inertia: mass * hl * hl * 0.36 };
    // Who hit whom: how much of the closing speed came from the player driving into the other car.
    const mine = Math.max(0, A.vx * c.nx + A.vy * c.ny);
    const theirs = Math.max(0, -(B.vx * c.nx + B.vy * c.ny));
    const fault = mine + theirs > 1e-3 ? mine / (mine + theirs) : 0;
    const r = resolveContact(A, B, c, 0.18, 0.28);
    // The lighter one folds more
    const share = mass / (mass + A.mass);
    this.crumple(this.playerRig, this.px, this.py, this.pAngle, c.cx, c.cy, -c.nx, -c.ny, r.closing * (0.5 + share * 0.7));
    this.crumple(rig, o.x, o.y, o.angle, c.cx, c.cy, c.nx, c.ny, r.closing * (1.7 - share * 0.7));
    this.applyPlayerBody(A);
    o.x = B.x;
    o.y = B.y;
    o.vx = B.vx;
    o.vy = B.vy;
    return { ...r, spin: B.w, contact: c, fault };
  }

  /** Contact between the player's body box and a round post (tree trunk, pole) of radius r. */
  private postContact(x: number, y: number, r: number): Contact | null {
    const ob = this.playerObb();
    const c = Math.cos(ob.angle);
    const sn = Math.sin(ob.angle);
    const dx = x - ob.x;
    const dy = y - ob.y;
    const lx = dx * c + dy * sn;
    const ly = -dx * sn + dy * c;
    const qx = THREE.MathUtils.clamp(lx, -ob.hl, ob.hl);
    const qy = THREE.MathUtils.clamp(ly, -ob.hw, ob.hw);
    const ex = lx - qx;
    const ey = ly - qy;
    const d = Math.hypot(ex, ey);
    if (d >= r) return null;
    let nlx: number;
    let nly: number;
    if (d > 1e-3) {
      nlx = ex / d;
      nly = ey / d;
    } else {
      const dl = Math.hypot(lx, ly) || 1;
      nlx = lx / dl;
      nly = ly / dl;
    }
    const wx = ob.x + qx * c - qy * sn;
    const wy = ob.y + qx * sn + qy * c;
    return { nx: nlx * c - nly * sn, ny: nlx * sn + nly * c, depth: r - d, cx: wx, cy: wy };
  }

  /**
   * Hit a breakable post. Below `breakMs` the post holds and the car bounces off it;
   * above, it snaps and the car loses `absorb` of its closing speed. Returns closing speed
   * (units/s) when it broke, 0 when it held, -1 when not touching.
   */
  private hitPost(x: number, y: number, r: number, breakMs: number, absorb: number): number {
    const c = this.postContact(x, y, r);
    if (!c) return -1;
    const closing = this.pvx * c.nx + this.pvy * c.ny;
    if (closing / UNITS_PER_M < breakMs) {
      const A = this.playerBody();
      const res = resolveContact(A, { x, y, vx: 0, vy: 0, w: 0, mass: Infinity, inertia: Infinity }, c, 0.15, 0.35);
      this.applyPlayerBody(A);
      if (res.closing > 25) {
        this.crumple(this.playerRig, this.px, this.py, this.pAngle, c.cx, c.cy, -c.nx, -c.ny, res.closing);
        this.fx.sparks(c.cx, c.cy, 4, Math.min(16, res.closing * 0.1));
        arcadeSound.playWallHit();
        this.addShake(Math.min(0.2, 0.05 + res.dvA * 0.0012), Math.min(4.5, 1.2 + res.dvA * 0.02));
        this.kerbJolt = Math.min(1, this.kerbJolt + Math.min(0.8, res.dvA * 0.006));
        const dmg = this.crashDamage(res.dvA);
        if (dmg > 0 && this.invulnTimer <= 0) {
          this.applyPlayerDamage(dmg);
          this.invulnTimer = 0.28;
        }
      }
      return 0;
    }
    const dv = closing * absorb * (this.nitroActive ? 0.5 : 1);
    this.pvx -= c.nx * dv;
    this.pvy -= c.ny * dv;
    // Off-centre strikes twist the car a little
    const rx = c.cx - this.px;
    const ry = c.cy - this.py;
    this.carState.yawRate = THREE.MathUtils.clamp(this.carState.yawRate - (rx * c.ny - ry * c.nx) * dv * 0.0009, -2.4, 2.4);
    this.kerbJolt = Math.min(1, this.kerbJolt + Math.min(0.8, dv * 0.008));
    this.addShake(Math.min(0.22, 0.06 + dv * 0.0015), Math.min(5, 1.4 + dv * 0.025));
    const dmg = this.crashDamage(dv);
    if (dmg > 0 && this.invulnTimer <= 0) {
      this.applyPlayerDamage(dmg);
      this.invulnTimer = 0.28;
    }
    return closing;
  }

  /** Deck height of any 4-sided launch ramp under (x, y), 0 when there is none. */
  private rampDeckAt(x: number, y: number, near: RampProp[]): number {
    let h = 0;
    for (const r of near) {
      const dx = x - r.x;
      const dy = y - r.y;
      const c = Math.cos(r.angle);
      const sn = Math.sin(r.angle);
      const u = dx * c + dy * sn;
      const v = -dx * sn + dy * c;
      h = Math.max(h, rampDeckHeightLocal(u, v));
    }
    return h;
  }

  private updateRamps(dt: number) {
    const near: RampProp[] = [];
    for (const rt of this.cells.values())
      for (const r of rt.cell.ramps) if (Math.abs(r.x - this.px) < RAMP_HL + 50 && Math.abs(r.y - this.py) < RAMP_HL + 50) near.push(r);
    const wasOn = this.rampOn;
    this.rampOn = false;
    if (!near.length) return;
    const fx = Math.cos(this.pAngle);
    const fy = Math.sin(this.pAngle);
    const hC = this.rampDeckAt(this.px, this.py, near);
    const hF = this.rampDeckAt(this.px + fx * 11, this.py + fy * 11, near);
    const hR = this.rampDeckAt(this.px - fx * 11, this.py - fy * 11, near);
    const support = Math.max(hC, (hF + hR) / 2);
    const speed = Math.hypot(this.pvx, this.pvy);

    // If cresting at high speed, launch smoothly off the top of the 4-sided pyramid instead of being glued to the back slope!
    if (wasOn && this.pvz > 22 && hF < hC - 0.35 && speed > 105) {
      this.pvz = Math.min(Math.max(this.pvz * 1.15, speed * 0.44), 10.5 * UNITS_PER_M);
      if (this.rampCooldown <= 0) {
        this.rampCooldown = 0.9;
        let bonus = 300 * this.combo;
        bonus = this.addScore(bonus);
        this.nitro = Math.min(100, this.nitro + 18);
        arcadeSound.playJump();
        this.pushEvent(`${T('RAMPA UÇUŞU!', 'RAMP JUMP!')} +${num(bonus)}`, 'cyan');
        this.face('airtime');
        this.speak('ramp_jump');
      }
      return;
    }

    if (support > 0.05 && this.pz <= support + 1.4) {
      const prev = this.pz;
      if (!wasOn && this.pvz < -50) this.landImpact(this.pvz);
      this.pz = support;
      const climb = (support - prev) / Math.max(dt, 1e-3);
      if (!wasOn) this.pvz = Math.max(0, climb);
      else if (climb > 0) this.pvz += (climb - this.pvz) * Math.min(1, dt * 32);
      else if (hC < RAMP_H - 0.1) this.pvz += (climb - this.pvz) * Math.min(1, dt * 18);
      this.rampOn = true;
      return;
    }

    if (wasOn && this.pvz > 0) {
      this.pvz = Math.min(this.pvz * 0.92, 10.5 * UNITS_PER_M);
    }
    if (wasOn && this.pz > 3.5 && this.pvz > 14 && this.rampCooldown <= 0) {
      this.rampCooldown = 0.9;
      let bonus = 300 * this.combo;
      bonus = this.addScore(bonus);
      this.nitro = Math.min(100, this.nitro + 18);
      arcadeSound.playJump();
      this.pushEvent(`${T('HAVA GÖSTERİSİ!', 'BIG AIR!')} +${num(bonus)}`, 'cyan');
      this.face('airtime');
      this.speak('ramp_jump');
    }
  }

  /** Touchdown after a jump: suspension, dust, and damage for really hard landings. */
  private landImpact(vz: number) {
    const ms = -vz / UNITS_PER_M;
    if (ms < 3) return;
    this.kerbJolt = Math.min(1.6, ms / 7);
    this.camDip.v -= Math.min(34, ms * 2.6);
    if (ms > 6) {
      this.addShake(Math.min(0.22, 0.04 + ms * 0.012), Math.min(4, 1 + ms * 0.25));
      arcadeSound.playCrash(ms > 12);
      this.fx.dustBurst(this.px, this.py, 1, Math.min(10, 3 + ms * 0.5), 20 + ms * 2, 0x6f6a64);
    }
    if (ms > 13 && this.invulnTimer <= 0) {
      this.applyPlayerDamage(Math.min(25, Math.round((ms - 13) * 2)));
      this.invulnTimer = 0.3;
    }
  }

  /** Reliable armor damage from wall, building, pole, and hard crash impacts. */
  private crashDamage(dv: number): number {
    return calculateCrashArmorDamage(dv, !!this.selectedCar.heavy, !!this.selectedCar.hasSpikes, this.nitroActive);
  }

  /** Vehicle crashes: BOTH ramming cars AND getting rammed by police/traffic reliably drop armor HP! */
  private ownCrashDamage(dv: number, fault: number, attackerIsPolice = false): number {
    return calculateVehicleCollisionDamage(dv, fault, !!this.selectedCar.heavy, !!this.selectedCar.hasSpikes, this.nitroActive, attackerIsPolice);
  }

  private handleWorldCollisions(dt: number, airborne: boolean) {
    const pzWorld = this.pz;
    const pcx = Math.floor(this.px / BLOCK_SIZE);
    const pcy = Math.floor(this.py / BLOCK_SIZE);
    const impactOpts = {
      massKg: this.selectedCar.physics.massKg * (1 + (this.megaK - 1) * 7),
      heavy: !!this.selectedCar.heavy,
      hasSpikes: !!this.selectedCar.hasSpikes,
      nitroActive: this.nitroActive,
    };
    for (const rt of this.cells.values()) {
      const cell = rt.cell;
      if (Math.abs(cell.cx - pcx) > 1 || Math.abs(cell.cy - pcy) > 1) continue;

      // 1. 100% Destructible Buildings — SOLID zero-phasing OBB collision + visceral 2-stage crack & instant shatter!
      for (const b of cell.buildings) {
        if (b.destroyed || pzWorld > b.height - 4) continue;
        const pad = b.isGasStation ? 62 : 34;
        if (Math.abs(this.px - b.x) > b.halfW + pad || Math.abs(this.py - b.y) > b.halfH + pad) continue;

        const A = this.playerBody();
        const vxBefore = this.pvx;
        const vyBefore = this.pvy;
        let res = evaluateBuildingImpact(A, this.playerObb(), b, impactOpts);

        // Also collide solidly with Gas Station canopy columns so hitting them collapses the station!
        if (!res.hit && b.isGasStation) {
          const canopyZ = b.y + b.halfH + 26;
          const colX = b.halfW * 0.76;
          const pillars: [number, number][] = [
            [b.x - colX, canopyZ + 12],
            [b.x + colX, canopyZ + 12],
            [b.x - colX, canopyZ - 12],
            [b.x + colX, canopyZ - 12],
          ];
          for (const [pxC, pyC] of pillars) {
            const pc = obbContact(this.playerObb(), rectObb(pxC, pyC, 2.2, 2.2));
            if (pc) {
              const fakeB: BuildingRect = { ...b, x: pxC, y: pyC, halfW: 2.2, halfH: 2.2 };
              res = evaluateBuildingImpact(A, this.playerObb(), fakeB, impactOpts);
              b.hp = fakeB.hp;
              break;
            }
          }
        }
        if (!res.hit || !res.contact) continue;

        const c = res.contact;
        const baseY = groundHeightAt(b.x, b.y);
        if (res.demolished) {
          this.applyPlayerBody(A);
          this.demolishBuilding(rt, b, vxBefore, vyBefore);
          if (res.armorDmg > 0 && this.invulnTimer <= 0) {
            this.applyPlayerDamage(res.armorDmg);
            this.invulnTimer = 0.28;
          }
          continue;
        }

        // Solid push-out: car NEVER enters or phases through intact buildings!
        this.applyPlayerBody(A);
        const residual = obbContact(this.playerObb(), rectObb(b.x, b.y, b.halfW + 0.8, b.halfH + 0.8));
        if (residual) {
          this.px -= residual.nx * (residual.depth + 0.25);
          this.py -= residual.ny * (residual.depth + 0.25);
        }

        if (res.structDmg > 0) {
          const bm = rt.buildingMeshes.get(b.id);
          const frac = Math.max(0, Math.min(1, 1 - b.hp / b.maxHp));
          if (bm) {
            bm.position.y = baseY - Math.min(b.height * 0.08, frac * b.height * 0.08);
            bm.rotation.z = (Math.random() - 0.5) * 0.035 * frac;
            bm.rotation.x = (Math.random() - 0.5) * 0.035 * frac;
          }
          this.fx.decal('scorch', c.cx, c.cy, 8 + res.closingMs * 0.5, 7 + res.closingMs * 0.4, Math.random() * Math.PI, 0x221f1c);
          this.fx.dustBurst(c.cx, c.cy, baseY + 6, Math.min(16, 5 + res.closingMs * 0.4), 24 + res.closingMs * 0.9);
          for (let k = 0; k < this.fx.n(Math.min(20, 5 + Math.round(res.closingMs * 0.45))); k++)
            this.fx.chunk(
              c.cx,
              c.cy,
              baseY + 6 + Math.random() * 24,
              -c.nx * 65 + (Math.random() - 0.5) * 140,
              -c.ny * 65 + (Math.random() - 0.5) * 140,
              65 + Math.random() * 115,
              k % 3 === 0 ? 0x7da2bf : b.isContainer ? b.containerColor ?? 0x6c727a : 0x6c727a,
              1.1 + Math.random() * 2.2
            );
          if (res.closingMs > 7) {
            arcadeSound.playGlass();
            this.crime(b.isContainer ? 4 : 8);
            const pct = Math.round(frac * 100);
            this.pushEvent(T(`BİNA ÇATLADI %${pct}`, `BUILDING CRACKED ${pct}%`), 'gold', true);
            this.face('smash', 0.8);
          }
        }

        this.scrape(c.cx, c.cy, c.nx, c.ny);
        if (res.closingMs > 3.2) {
          this.crumple(this.playerRig, this.px, this.py, this.pAngle, c.cx, c.cy, -c.nx, -c.ny, res.closingMs * UNITS_PER_M);
          this.fx.sparks(c.cx, c.cy, 4, Math.min(30, res.closingMs * 0.9));
          arcadeSound.playWallHit();
          this.kerbJolt = Math.min(1, this.kerbJolt + Math.min(0.9, res.dvA * 0.006));
          this.addShake(Math.min(0.28, 0.07 + res.dvA * 0.0014), Math.min(6.0, 1.5 + res.dvA * 0.024));
          if (res.armorDmg > 0 && this.invulnTimer <= 0) {
            this.applyPlayerDamage(res.armorDmg);
            this.invulnTimer = 0.26;
            arcadeSound.playCrash(res.armorDmg >= 10);
          }
        }
      }

      // 3. Fountain → 6.5 s geyser, washes the windshield
      if (cell.hasFountain && !cell.fountainDestroyed && !airborne && Math.hypot(this.px - cell.fountainX, this.py - cell.fountainY) < 28) {
        cell.fountainDestroyed = true;
        cell.fountainGeyserTimer = 6.5;
        this.crime(12);
        this.collectedIds.add(`fnt_${cell.cx}_${cell.cy}`);
        if (rt.fountainMesh) {
          rt.fountainMesh.parent?.remove(rt.fountainMesh);
          rt.fountainMesh = null;
        }
        arcadeSound.playHydrant();
        arcadeSound.playCrash(true);
        this.addShake(0.24, 5.5);
        this.splatterAlpha = 0;
        this.screenSplatters = [];
        this.clearLensGore();
        let pts = 250 * this.combo;
        pts = this.addScore(pts);
        this.pushEvent(`${T('HAVUZ PARÇALANDI!', 'FOUNTAIN SMASHED!')} +${num(pts)}`, 'cyan', true);
        for (let k = 0; k < this.fx.n(14); k++) {
          const a = Math.random() * Math.PI * 2;
          this.fx.chunk(cell.fountainX, cell.fountainY, 6, Math.cos(a) * 130, Math.sin(a) * 130, 90 + Math.random() * 100, 0xa8a29e, 1.4 + Math.random() * 2);
        }
      }

      // 4. Trees, 5. lamps, 6. traffic lights → fly away
      for (const t of cell.trees) {
        const tm = rt.treeMeshes.get(t.id);
        if (!tm) continue;
        // Trees snap easily at ~28 km/h and topple dramatically
        const tc = !t.hit && !airborne && Math.abs(this.px - t.x) < 30 && Math.abs(this.py - t.y) < 30 ? this.hitPost(t.x, t.y, 2.2, 7.5, 0.25) : -1;
        if (tc > 0) {
          t.hit = true;
          this.collectedIds.add(t.id);
          t.vx = this.pvx * 0.25;
          t.vy = this.pvy * 0.25;
          t.vz = 8 + Math.random() * 8;
          t.z = groundHeightAt(t.x, t.y);
          this.crime(4);
          let pts = 90 * this.combo;
          pts = this.addScore(pts);
          arcadeSound.playCrash(false);
          this.pushEvent(`${T('AĞAÇ DEVRİLDİ!', 'TREE DOWN!')} +${num(pts)}`, 'green', true);
          this.face('smash', 0.5);
          for (let k = 0; k < this.fx.n(16); k++)
            this.fx.sprite('leaf', t.x, t.y, 16 + Math.random() * 14, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 20 + Math.random() * 70, 3, 2.2, k % 3 === 0 ? 0x8b5a2b : 0x3f7d3a, 40);
        }
        if (t.hit) {
          rt.group.moving.add(tm);
          this.flyProp(t, tm, dt, 9.81 * UNITS_PER_M * 1.4, 4);
        }
      }
      for (const l of cell.lamps) {
        let lm = rt.lampMeshes.get(l.id);
        if (l.hit && !lm) continue;
        // Breakaway lamp post: snaps at ~20 km/h, costs the car a little speed
        const lc = !l.hit && !airborne && Math.abs(this.px - l.x) < 30 && Math.abs(this.py - l.y) < 30 ? this.hitPost(l.x, l.y, 1.2, 5.5, 0.14) : -1;
        if (lc > 0) {
          l.hit = true;
          this.collectedIds.add(l.id);
          l.vx = this.pvx * 0.75 + (Math.random() - 0.5) * 30;
          l.vy = this.pvy * 0.75 + (Math.random() - 0.5) * 30;
          l.vz = 18 + Math.random() * 22;
          l.z = groundHeightAt(l.x, l.y);
          l.spin = (Math.random() > 0.5 ? 1 : -1) * 6;
          this.crime(5);
          this.addScore(85 * this.combo);
          arcadeSound.playCrash(false);
          arcadeSound.playGlass();
          this.fx.sparks(l.x, l.y, 44, 22, 0xfff0b0);
          // It goes dark, and from here on it is a loose piece of steel
          this.lamps.knock(rt.key, l.id);
          lm = buildFallenLamp(l.x, l.y, l.rot, l.z);
          rt.midGroup.add(lm);
          rt.lampMeshes.set(l.id, lm);
        }
        if (l.hit && lm) {
          rt.group.moving.add(lm);
          this.flyProp(l, lm, dt, 9.81 * UNITS_PER_M * 1.4, l.spin);
        }
      }
      for (const tlObj of rt.trafficLights) {
        const tl = tlObj.prop;
        const tlc = !tl.hit && !airborne && Math.abs(this.px - tl.x) < 30 && Math.abs(this.py - tl.y) < 30 ? this.hitPost(tl.x, tl.y, 1.4, 7, 0.2) : -1;
        if (tlc > 0) {
          tl.hit = true;
          this.collectedIds.add(tl.id);
          tl.vx = this.pvx * 0.7 + (Math.random() - 0.5) * 30;
          tl.vy = this.pvy * 0.7 + (Math.random() - 0.5) * 30;
          tl.vz = 18 + Math.random() * 20;
          tl.z = groundHeightAt(tl.x, tl.y);
          tl.spin = (Math.random() > 0.5 ? 1 : -1) * 5;
          this.crime(8);
          let pts = 110 * this.combo;
          pts = this.addScore(pts);
          arcadeSound.playCrash(false);
          arcadeSound.playGlass();
          this.pushEvent(`${T('TRAFİK IŞIĞI DEVRİLDİ!', 'TRAFFIC LIGHT DOWN!')} +${num(pts)}`, 'gold', true);
          this.face('smash', 0.5);
          this.fx.sparks(tl.x, tl.y, 24, 18);
          tlObj.rig.redLamp.material = signalMats.redOff;
          tlObj.rig.yellowLamp.material = signalMats.yellowOff;
          tlObj.rig.greenLamp.material = signalMats.greenOff;
        }
        if (tl.hit) {
          rt.group.moving.add(tlObj.rig.group);
          this.flyProp(tl, tlObj.rig.group, dt, 340, tl.spin);
        }
      }

      // Coins
      for (const c of cell.coins) {
        if (this.collectedIds.has(c.id)) continue;
        if (Math.hypot(this.px - c.x, this.py - c.y) < 22) {
          this.collectedIds.add(c.id);
          const m = rt.coinMeshes.get(c.id);
          if (m) {
            m.parent?.remove(m);
            rt.coinMeshes.delete(c.id);
          }
          this.runCoins++;
          this.addScore(60 * this.combo);
          this.nitro = Math.min(100, this.nitro + 6);
          arcadeSound.playCoin(this.combo);
          this.flyers.notes(c.x, c.y, this.pvx, this.pvy, this.fx.n(26));
        }
      }

      // Repair kits: +35 HP & a clean windshield
      for (const mk of cell.medkits) {
        if (mk.collected) continue;
        if (Math.hypot(this.px - mk.x, this.py - mk.y) < 24) {
          mk.collected = true;
          this.collectedIds.add(mk.id);
          const m = rt.medkitMeshes.get(mk.id);
          if (m) {
            rt.group.remove(m);
            rt.medkitMeshes.delete(mk.id);
          }
          this.hp = Math.min(this.maxHp, this.hp + 35);
          mend(this.playerRig);
          this.addScore(200);
          arcadeSound.playHeal();
          this.pushEvent(T('TAMİR KİTİ! +35 HP', 'REPAIR KIT! +35 HP'), 'green');
          this.face('heal');
          this.speak('heal');
          for (let k = 0; k < this.fx.n(14); k++)
            this.fx.sprite('glow', mk.x, mk.y, 6, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50, 50 + Math.random() * 40, 4, 0.8, 0x4ade80, 0);
        }
      }

      // Hydrants
      for (const h of cell.hydrants) {
        if (h.smashed) continue;
        if (!airborne && Math.hypot(this.px - h.x, this.py - h.y) < 16) {
          h.smashed = true;
          h.geyserTimer = 5.5;
          this.crime(6);
          this.collectedIds.add(h.id);
          const m = rt.hydrantMeshes.get(h.id);
          if (m) {
            m.parent?.remove(m);
            rt.hydrantMeshes.delete(h.id);
          }
          this.splatterAlpha = Math.max(0, this.splatterAlpha - 0.7);
          this.addScore(150 * this.combo);
          arcadeSound.playHydrant();
          this.pushEvent(`${T('HİDRANT PATLADI!', 'HYDRANT BURST!')} +${num(150 * this.combo)}`, 'cyan', true);
          this.face('smash', 0.5);
          this.addShake(0.12, 2.5);
        }
      }

      // Fuel barrels & gas pumps (chain reactions)
      for (const br of cell.barrels) {
        if (br.exploded) continue;
        if (!airborne && Math.hypot(this.px - br.x, this.py - br.y) < 20) {
          br.exploded = true;
          this.collectedIds.add(br.id);
          const m = rt.barrelMeshes.get(br.id);
          if (m) {
            m.parent?.remove(m);
            rt.barrelMeshes.delete(br.id);
          }
          this.detonateBarrel(br.x, br.y);
          if (br.isGasPump) this.pushEvent(T('BENZİN İSTASYONU PATLADI!', 'GAS STATION EXPLODED!'), 'gold');
          if (this.invulnTimer <= 0) {
            this.applyPlayerDamage(this.selectedCar.heavy ? 6 : 11);
            this.invulnTimer = 0.28;
          }
        }
      }

      // Street props: momentum exchange by real masses (a bin flies, a kiosk stops you dead)
      const pob = this.playerObb();
      const pc0 = Math.cos(this.pAngle);
      const ps0 = Math.sin(this.pAngle);
      for (const sp of cell.smashProps) {
        const sm = rt.smashMeshes.get(sp.id);
        if (!sm) continue;
        // Small clutter is invisible beyond ~70 m anyway: skip its draw calls
        const pdx = sp.x - this.px;
        const pdy = sp.y - this.py;
        const pd2 = pdx * pdx + pdy * pdy;
        const small = STREET_PROP_BODY[sp.kind][1] < 60;
        sm.visible = pd2 < (small ? 240 * 240 : 380 * 380);
        if (pd2 > 60 * 60 && !sp.hit) continue;
        if (!sp.hit && !airborne) {
          const [rad, massKg] = STREET_PROP_BODY[sp.kind];
          const dx = sp.x - this.px;
          const dy = sp.y - this.py;
          const lx = dx * pc0 + dy * ps0;
          const ly = -dx * ps0 + dy * pc0;
          if (Math.abs(lx) < pob.hl + rad && Math.abs(ly) < pob.hw + rad) {
            const d = Math.hypot(dx, dy) || 1;
            const nx = dx / d;
            const ny = dy / d;
            const closing = this.pvx * nx + this.pvy * ny;
            const carM = this.selectedCar.physics.massKg * (this.nitroActive ? 1.5 : 1);
            const heavy = massKg >= 240;
            if (heavy && closing < 32) {
              // Too slow to tear it loose: it's a solid obstacle
              const A = this.playerBody();
              const cx = sp.x - nx * rad;
              const cy = sp.y - ny * rad;
              resolveContact(A, { x: sp.x, y: sp.y, vx: 0, vy: 0, w: 0, mass: Infinity, inertia: Infinity }, { nx, ny, depth: Math.min(4, pob.hw + rad - Math.abs(ly)), cx, cy }, 0.15, 0.3);
              this.applyPlayerBody(A);
              continue;
            }
            if (closing < 4) continue;
            sp.hit = true;
            const e = 0.3;
            const vProp = (closing * (1 + e) * carM) / (carM + massKg);
            const dvCar = (closing * (1 + e) * massKg) / (carM + massKg);
            // Thrown along the bumper normal blended with the car's travel
            const sp2 = Math.hypot(this.pvx, this.pvy) || 1;
            const dirX = nx * 0.45 + (this.pvx / sp2) * 0.55;
            const dirY = ny * 0.45 + (this.pvy / sp2) * 0.55;
            const dl = Math.hypot(dirX, dirY) || 1;
            sp.vx = (dirX / dl) * vProp + (Math.random() - 0.5) * vProp * 0.25;
            sp.vy = (dirY / dl) * vProp + (Math.random() - 0.5) * vProp * 0.25;
            sp.vz = Math.min(55, vProp * (massKg < 40 ? 0.24 : 0.12)) + Math.random() * 8;
            sp.z = groundHeightAt(sp.x, sp.y);
            sp.spin = (Math.random() > 0.5 ? 1 : -1) * Math.min(14, 2 + vProp * (massKg < 40 ? 0.05 : 0.02));
            this.pvx -= nx * dvCar;
            this.pvy -= ny * dvCar;
            if (heavy) {
              this.addShake(0.14, 3.2);
              this.kerbJolt = Math.min(1, this.kerbJolt + 0.5);
              const dmg = this.crashDamage(dvCar);
              if (dmg > 0 && this.invulnTimer <= 0) {
                this.applyPlayerDamage(dmg);
                this.invulnTimer = 0.28;
              }
            } else {
              this.kerbJolt = Math.min(1, this.kerbJolt + 0.15);
            }
            const big = sp.kind === 'bus_stop' || sp.kind === 'cafe_table' || sp.kind === 'kiosk';
            this.crime(big ? 10 : sp.kind === 'utility_box' ? 6 : 3);
            let pts = (big ? 120 : 55) * this.combo;
            pts = this.addScore(pts);
            arcadeSound.playCrash(heavy);
            if (sp.kind === 'bus_stop' || sp.kind === 'kiosk') arcadeSound.playGlass();
            this.face('smash', heavy ? 0.6 : 0.3);
            if (sp.kind === 'cafe_table') this.pushEvent(`${T('KAFE DAĞITILDI!', 'CAFE TRASHED!')} +${num(pts)}`, 'gold', true);
            else if (sp.kind === 'bus_stop') this.pushEvent(`${T('DURAK YIKILDI!', 'BUS STOP FLATTENED!')} +${num(pts)}`, 'gold', true);
            else if (sp.kind === 'utility_box') {
              // Live electrical cabinet: sparks shower
              this.fx.sparks(sp.x, sp.y, 6, 26, 0x9fd8ff);
              this.flash(sp.x, sp.y, 10, 0.6);
            }
            if (sp.kind === 'trash_can' || sp.kind === 'trash_bag') {
              // Rubbish everywhere
              for (let k = 0; k < this.fx.n(8); k++)
                this.fx.chunk(sp.x, sp.y, 3, sp.vx * 0.6 + (Math.random() - 0.5) * 70, sp.vy * 0.6 + (Math.random() - 0.5) * 70, 20 + Math.random() * 40, k % 3 === 0 ? 0x524c44 : k % 3 === 1 ? 0x242426 : 0x4d3f2b, 0.5 + Math.random() * 0.8);
            }
            const debrisCol = sp.kind === 'cafe_table' ? 0x991b1b : sp.kind === 'bench' || sp.kind === 'crate' ? 0x5c360c : sp.kind === 'cement_bag' ? 0x5a564e : 0x4b5563;
            for (let k = 0; k < this.fx.n(sp.kind === 'cement_bag' ? 3 : 5); k++)
              this.fx.chunk(sp.x, sp.y, 4, (Math.random() - 0.5) * 90 + this.pvx * 0.25, (Math.random() - 0.5) * 90 + this.pvy * 0.25, 30 + Math.random() * 50, debrisCol, 0.6 + Math.random() * 1.2);
            if (sp.kind === 'cement_bag') this.fx.dustBurst(sp.x, sp.y, 2, 5, 14, 0xd6d0c2);
          }
        }
        if (sp.hit) {
          rt.group.moving.add(sm);
          this.flyProp(sp, sm, dt, 9.81 * UNITS_PER_M * 1.4, sp.spin);
        }
      }

      // Parked cars: real rigid-body shunts + 2-stage break-apart & total shattering into flying car parts!
      for (const pc of cell.parkedCars) {
        if (pc.shattered) continue;
        const rig = rt.parkedRigs.get(pc.id);
        if (!rig) continue;
        const dist = Math.hypot(this.px - pc.x, this.py - pc.y);
        if (!airborne && dist < 60) {
          const hit = this.collidePlayerWithVehicle(pc, pc.kind, pc.spin ?? 0, rig);
          if (hit && hit.closing > 0) {
            pc.spin = hit.spin;
            const c = hit.contact;
            if (hit.closing > 40) {
              const mult = (this.selectedCar.heavy ? 1.55 : 1.0) * (this.selectedCar.hasSpikes ? 1.35 : 1.0) * (this.nitroActive ? 1.65 : 1.0);
              if (pc.hp === undefined) pc.hp = pc.kind === 'van' || pc.kind === 'suv' ? 95 : 70;
              pc.hp -= Math.round(hit.closing * 0.72 * mult);
              this.addShake(Math.min(0.24, 0.06 + hit.dvA * 0.0012), Math.min(5.2, 1.4 + hit.dvA * 0.02));
              this.kerbJolt = Math.min(1, this.kerbJolt + Math.min(0.75, hit.dvA * 0.006));
              const dmg = this.ownCrashDamage(hit.dvA, hit.fault, false);
              if (dmg > 0 && this.invulnTimer <= 0) {
                this.applyPlayerDamage(dmg);
                this.invulnTimer = 0.28;
              }
              if (pc.hp <= 0 || hit.closing > 165) {
                pc.shattered = true;
                this.collectedIds.add(pc.id);
                rt.clutterGroup.remove(rig.root);
                rt.parkedRigs.delete(pc.id);
                this.shatterCar(pc.x, pc.y, pc.vx + this.pvx * 0.35, pc.vy + this.pvy * 0.35, pc.color, pc.kind, true);
                this.crime(14);
                let pts = 240 * this.combo;
                pts = this.addScore(pts);
                this.nitro = Math.min(100, this.nitro + 14);
                this.bumpCombo(0.5);
                this.stats.cars++;
                this.pushEvent(`${T('PARK HALİNDEKİ ARAÇ EZİLDİ!', 'PARKED CAR CRUSHED!')} +${num(pts)}`, 'gold', true);
                this.face('smash', 0.85);
                this.addHitStop(0.024);
                continue;
              } else {
                this.fx.sparks(c.cx, c.cy, 5, Math.min(22, hit.closing * 0.08));
                this.shedCarParts(c.cx, c.cy, pc.vx + c.nx * 55, pc.vy + c.ny * 55, pc.color, hit.closing > 95 ? 3 : 2);
                arcadeSound.playCrash(hit.closing > 110);
                if (!pc.hit) {
                  pc.hit = true;
                  this.crime(8);
                  this.addScore(110 * this.combo);
                  arcadeSound.playGlass();
                }
              }
            }
          }
        }
        if (Math.abs(pc.vx) > 1 || Math.abs(pc.vy) > 1 || Math.abs(pc.spin ?? 0) > 0.02) {
          pc.x += pc.vx * dt;
          pc.y += pc.vy * dt;
          // Locked wheels: ~0.8 g of scrub plus a little viscous loss
          const sp = Math.hypot(pc.vx, pc.vy);
          const k = sp > 0 ? Math.max(0, sp - 0.8 * 9.81 * UNITS_PER_M * dt) / sp : 0;
          pc.vx *= k * Math.pow(0.5, dt);
          pc.vy *= k * Math.pow(0.5, dt);
          pc.angle += (pc.spin ?? 0) * dt;
          pc.spin = (pc.spin ?? 0) * Math.pow(0.05, dt);
          rig.root.position.set(pc.x, getTerrainHeight(pc.x, pc.y), pc.y);
          this.alignToTerrain(rig.root, pc.x, pc.y, pc.angle);
          rt.group.moving.add(rig.root);
        }
      }
    }
  }

  private flyProp(p: { x: number; y: number; z: number; vx: number; vy: number; vz: number; rot?: number }, obj: THREE.Object3D, dt: number, gravity: number, spin = 7) {
    const ground = groundHeightAt(p.x, p.y);
    if (Math.abs(p.vx) + Math.abs(p.vy) + Math.abs(p.vz) < 4 && p.z <= ground + 0.1) return;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vz -= gravity * dt;
    const onGround = p.z <= ground + 0.05;
    if (p.z <= ground) {
      p.z = ground;
      p.vz = Math.abs(p.vz) > 18 ? -p.vz * 0.3 : 0;
    }
    // Light air drag in flight; on the ground it scrapes/tumbles to a stop (~0.6 g)
    const hs = Math.hypot(p.vx, p.vy);
    if (hs > 0) {
      const k = onGround ? Math.max(0, hs - 0.6 * 9.81 * UNITS_PER_M * dt) / hs : Math.pow(0.85, dt);
      p.vx *= k;
      p.vy *= k;
    }
    const rot = (p.rot ?? 0) + spin * dt * Math.min(1, (Math.abs(p.vx) + Math.abs(p.vy)) / 120);
    p.rot = rot;
    obj.position.set(p.x, p.z, p.y);
    // Settle onto its side when it comes to rest
    obj.rotation.set(Math.min(Math.PI / 2, Math.abs(rot) * 0.6), rot, Math.sin(rot) * 0.4);
  }

  // ───────────────────────────── GPU-Instanced Human-Only Crowds (300+ packed people, 30 draw calls!) ─────────────────────────────
  /** The car is close. Everyone is afraid in their own way. */
  private panic(lv: ActiveLiving, dx: number, dy: number, dist: number, dt: number) {
    const speed = Math.hypot(this.pvx, this.pvy);
    if (lv.pose === 'dive') {
      // In the air, then flat on the ground for a moment
      lv.poseT += dt;
      const slow = Math.exp(-dt * (lv.poseT > 0.42 ? 9 : 0.6));
      lv.vx *= slow;
      lv.vy *= slow;
      if (lv.poseT < 1.1) return;
      lv.pose = 'cower';
      lv.poseT = 0.9;
    }
    const look = Math.atan2(-dy, -dx);
    if (lv.pose === 'cower' && lv.poseT > 0) {
      lv.poseT -= dt;
      lv.vx = lv.vy = 0;
      return;
    }
    // Rooted to the spot until it is almost too late
    if (lv.mood < 0.12 && dist > 48 && lv.poseT < 2.6) {
      lv.pose = 'shock';
      lv.poseT += dt;
      lv.vx = lv.vy = 0;
      lv.angle += wrapAngle(look - lv.angle) * Math.min(1, dt * 7);
      return;
    }
    if (lv.mood > 0.12 && lv.mood < 0.24 && dist > 88 && speed < 170) {
      lv.pose = 'film';
      lv.vx = lv.vy = 0;
      lv.angle += wrapAngle(look - lv.angle) * Math.min(1, dt * 6);
      return;
    }
    lv.pose = lv.mood > 0.62 ? 'run' : undefined; // undefined: arms up, screaming
    const rx = -Math.sin(this.pAngle);
    const ry = Math.cos(this.pAngle);
    const off = dx * rx + dy * ry;
    const side = Math.sign(off) || 1;
    const ahead = (dx * this.pvx + dy * this.pvy) / (speed || 1);
    if (speed > 95 && ahead > 14 && ahead < 44 && Math.abs(off) < 11 && Math.random() < dt * 1.5) {
      lv.pose = 'dive';
      lv.poseT = 0;
      lv.vx = rx * side * 74;
      lv.vy = ry * side * 74;
      lv.angle = Math.atan2(lv.vy, lv.vx);
      return;
    }
    const fleeSpd = 36 + lv.mood * 16;
    const ax = dx / dist + rx * side * 0.8;
    const ay = dy / dist + ry * side * 0.8;
    const al = Math.hypot(ax, ay) || 1;
    // Nobody turns on the spot at full speed
    const k = Math.min(1, dt * 7);
    lv.vx += ((ax / al) * fleeSpd - lv.vx) * k;
    lv.vy += ((ay / al) * fleeSpd - lv.vy) * k;
    lv.angle += wrapAngle(Math.atan2(lv.vy, lv.vx) - lv.angle) * Math.min(1, dt * 11);
  }

  private updateLiving(dt: number, collide: boolean) {
    const animDist = this.profile.animDistance;
    const airborne = this.pz > 1.5;
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;
    const iso = this.settings.cameraMode === 'isometric';
    // Crowd is GPU-skinned (~6k tris/person): keep visible people inside a real frustum,
    // and adapt the draw radius so the on-screen count stays within the quality budget.
    const q = this.settings.qualityPreset;
    const visBudget = q === 'ultra' ? 300 : q === 'high' ? 230 : q === 'medium' ? 160 : 100;
    if (this.crowdVisLast > visBudget) this.crowdVisRadius = Math.max(170, this.crowdVisRadius - 18);
    else if (this.crowdVisLast < visBudget * 0.8) this.crowdVisRadius = Math.min(560, this.crowdVisRadius + 6);
    const maxVis = Math.min(animDist * 0.85, this.crowdVisRadius);
    this.camera.updateMatrixWorld();
    this.crowdProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.crowdFrustum.setFromProjectionMatrix(this.crowdProj);
    const sph = this.crowdSphere;
    let visCount = 0;
    let fleeNear = 0;

    this.crowd.beginFrame();

    for (let i = this.living.length - 1; i >= 0; i--) {
      const lv = this.living[i];

      if (!lv.alive) {
        const keepDraw = this.updateDeadLiving(lv, i, dt, collide && !airborne);
        if (keepDraw) {
          const dxCam = lv.x - camX;
          const dzCam = lv.y - camZ;
          const camD = Math.hypot(dxCam, dzCam);
          sph.center.set(lv.x, groundHeightAt(lv.x, lv.y) + 2, lv.y);
          sph.radius = 9;
          if (camD < Math.max(maxVis, 260) && (iso || camD < 60 || this.crowdFrustum.intersectsSphere(sph))) {
            this.crowd.pushHuman(lv, groundHeightAt(lv.x, lv.y));
            visCount++;
          }
        }
        continue;
      }

      const dx = lv.x - this.px;
      const dy = lv.y - this.py;
      const dist = Math.hypot(dx, dy);
      const wasFleeing = lv.fleeing;

      const awake = this.phase !== 'menu' && dist > 0.1;
      if (awake && dist < 135) {
        fleeNear++;
        if (!wasFleeing && Math.random() < 0.22) arcadeSound.playPanicShout(lv.gender, this.panFor(lv.x, lv.y));
        lv.fleeing = true;
        lv.idle = false;
        this.panic(lv, dx, dy, dist, dt);
      } else if (awake && dist < 240 && lv.mood > 0.12 && lv.mood < 0.3 && (this.heat > 0 || this.splats > 0)) {
        // Too far away to be afraid: this has to be on video
        lv.fleeing = false;
        lv.pose = 'film';
        lv.vx = lv.vy = 0;
        lv.angle += wrapAngle(Math.atan2(-dy, -dx) - lv.angle) * Math.min(1, dt * 5);
      } else {
        if (wasFleeing) {
          lv.ox = lv.x;
          lv.oy = lv.y;
          // The danger is past, but the legs do not hold everyone
          lv.pose = lv.mood < 0.45 ? 'cower' : undefined;
          lv.poseT = lv.pose ? 2 + lv.mood * 6 : 0;
        }
        lv.fleeing = false;
        if (lv.pose === 'cower' && lv.poseT > 0) {
          lv.poseT -= dt;
          lv.vx = lv.vy = 0;
        } else if (lv.idle) {
          // Dense crowd / topluluk member: stays put in cluster, chatting & glancing around
          lv.pose = lv.mood > 0.68 ? 'talk' : lv.mood > 0.46 ? 'phone' : undefined;
          lv.vx = 0;
          lv.vy = 0;
          const ta = lv.face + Math.sin(this.elapsed * 0.45 + lv.mood * 40) * (lv.pose === 'phone' ? 0.1 : 0.45);
          lv.angle += wrapAngle(ta - lv.angle) * Math.min(1, dt * 2.2);
        } else {
          lv.pose = undefined;
          const walkSpd = 9.0;
          const off = lv.patrolAxis === 'x' ? lv.x - lv.ox : lv.y - lv.oy;
          if (off * lv.dir > 60) lv.dir = -lv.dir;
          lv.vx = lv.patrolAxis === 'x' ? lv.dir * walkSpd : 0;
          lv.vy = lv.patrolAxis === 'y' ? lv.dir * walkSpd : 0;
          const ta = Math.atan2(lv.vy, lv.vx);
          lv.angle += wrapAngle(ta - lv.angle) * Math.min(1, dt * 6);
        }
      }

      lv.x += lv.vx * dt;
      lv.y += lv.vy * dt;
      if (lv.fleeing) {
        const rt = this.cells.get(lv.cellKey);
        if (rt)
          for (const b of rt.cell.buildings) {
            if (b.destroyed) continue;
            const col = resolveCircleRectCollision(lv.x, lv.y, 3, b);
            if (col.hit) {
              lv.x += col.pushX;
              lv.y += col.pushY;
            }
          }
      }
      lv.animPhase += dt * (lv.pose ? (lv.fleeing || lv.pose === 'cower' ? 4.6 : 1.7) : lv.fleeing ? 9.6 : lv.idle ? 3.2 : 6.1);

      const dxCam = lv.x - camX;
      const dzCam = lv.y - camZ;
      const camD = Math.hypot(dxCam, dzCam);
      let inCone = iso || camD < 40;
      if (!inCone && camD < maxVis) {
        sph.center.set(lv.x, groundHeightAt(lv.x, lv.y) + 5, lv.y);
        sph.radius = 8;
        inCone = this.crowdFrustum.intersectsSphere(sph);
      }
      if (camD < maxVis && inCone) {
        this.crowd.pushHuman(lv, groundHeightAt(lv.x, lv.y));
        visCount++;
      }

      if (collide && this.pz < 9 && lv.z < 12 && dist < 38) {
        const c = Math.cos(this.pAngle);
        const sn = Math.sin(this.pAngle);
        const lx = (lv.x - this.px) * c + (lv.y - this.py) * sn;
        const ly = -(lv.x - this.px) * sn + (lv.y - this.py) * c;
        const halfL = (this.playerRig?.length ?? 26) / 2 + 2.2;
        const halfW = (this.playerRig?.width ?? 12) / 2 + 2.2;
        if (Math.abs(lx) < halfL && Math.abs(ly) < halfW) {
          const sp = Math.hypot(this.pvx, this.pvy);
          if (sp < 12) {
            const nx = (lv.x - this.px) / (dist || 1);
            const ny = (lv.y - this.py) / (dist || 1);
            lv.x += nx * 2;
            lv.y += ny * 2;
          } else {
            this.hitLiving(lv, true, this.px, this.py, sp);
          }
        }
      }
    }
    this.crowd.endFrame();
    // Crowd terror soundscape: fleeing people nearby + fresh carnage push the panic level up
    this.crowdPanicBoost = Math.max(0, this.crowdPanicBoost - dt * 0.12);
    const spdK = Math.min(1, Math.hypot(this.pvx, this.pvy) / 70);
    arcadeSound.updateCrowdPanic(this.phase === 'playing' ? Math.min(1, (fleeNear / 16) * (0.25 + 0.75 * spdK) + this.crowdPanicBoost) : 0, dt);
    this.lastVisibleLiving = visCount;
    this.crowdVisLast = visCount;
  }

  /** Ragdoll flight → corpse that stays on the street (and can be run over again). Returns true if still drawn. */
  private updateDeadLiving(lv: ActiveLiving, index: number, dt: number, collide: boolean): boolean {
    lv.corpseAge = (lv.corpseAge ?? 0) + dt;
    if (lv.dead === 'vanish' || lv.dead === 'shredded') {
      lv.flying -= dt;
      if (lv.dead === 'vanish') {
        lv.x += lv.vx * dt;
        lv.y += lv.vy * dt;
        lv.z += lv.vz * dt;
        lv.vz -= 420 * dt;
        if (lv.z < 0) {
          lv.z = 0;
          lv.vz = Math.abs(lv.vz) > 60 ? -lv.vz * 0.3 : 0;
          lv.vx *= 0.55;
          lv.vy *= 0.55;
        }
        lv.rotX += lv.spinX * dt;
        lv.rotZ += lv.spinZ * dt;
      }
      if (lv.flying <= 0) {
        if (this.settings.violence === 'clean') this.fx.dustBurst(lv.x, lv.y, groundHeightAt(lv.x, lv.y) + 2, 4, 14, 0xd6d3d1);
        this.living.splice(index, 1);
        return false;
      }
      return lv.dead === 'vanish';
    }

    const g = groundHeightAt(lv.x, lv.y);
    const ox = lv.x;
    const oy = lv.y;
    if (lv.dead === 'flying') {
      lv.x += lv.vx * dt;
      lv.y += lv.vy * dt;
      lv.z += lv.vz * dt;
      lv.vz -= 9.81 * UNITS_PER_M * 1.3 * dt;
      lv.rotX += lv.spinX * dt;
      lv.rotZ += lv.spinZ * dt;
      if (lv.z <= 0) {
        lv.z = 0;
        if (lv.vz < -70) {
          this.fx.decal('splat', lv.x, lv.y, 9 + Math.random() * 6, 11 + Math.random() * 8, Math.atan2(lv.vy, lv.vx), 0x5e0507);
          for (let k = 0; k < this.fx.n(8); k++)
            this.fx.sprite('blood', lv.x, lv.y, g + 2, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 20 + Math.random() * 50, 2.4, 0.6, 0x6a0606, 320);
          arcadeSound.playGore(0.25, this.panFor(lv.x, lv.y));
          lv.vz = -lv.vz * 0.18;
          lv.spinX *= 0.35;
          lv.spinZ *= 0.35;
        } else {
          lv.vz = 0;
          lv.dead = 'corpse';
          lv.lieZ = lv.crawl ? -Math.PI / 2 : Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2;
          if (this.settings.violence === 'extreme' || this.settings.violence === 'high')
            this.gore.addPool(lv.x, lv.y, 13 + Math.random() * 7, 9);
        }
      }
    } else {
      lv.x += lv.vx * dt;
      lv.y += lv.vy * dt;
      const f = Math.pow(0.03, dt);
      lv.vx *= f;
      lv.vy *= f;
    }
    const moved = Math.hypot(lv.x - ox, lv.y - oy);
    if (lv.z < 2 && moved > 0) {
      lv.trail = (lv.trail ?? 0) + moved;
      if (lv.trail > 4) {
        lv.trail = 0;
        if (this.settings.violence !== 'arcade') this.fx.decal('splat', lv.x, lv.y, 3.5 + Math.random() * 2, 6 + Math.random() * 4, Math.atan2(lv.vy, lv.vx), 0x560406);
      }
    }
    if (lv.dead === 'corpse' && lv.crawl && lv.crawl > 0) {
      // Agonised crawl: slow jerky pulls away from the road, bleeding out.
      lv.crawl -= dt;
      lv.corpseAge = 1.5;
      const pull = Math.max(0, Math.sin(this.elapsed * 3.1 + lv.animPhase)) * 5.5;
      lv.vx = Math.cos(lv.angle) * pull;
      lv.vy = Math.sin(lv.angle) * pull;
      lv.moanT = (lv.moanT ?? 2 + Math.random() * 3) - dt;
      if (lv.moanT <= 0) {
        lv.moanT = 3 + Math.random() * 4;
        if (Math.hypot(lv.x - this.px, lv.y - this.py) < 220) arcadeSound.playPanicShout(lv.gender, this.panFor(lv.x, lv.y));
      }
      if (Math.random() < dt * 1.5 && this.settings.violence !== 'arcade')
        this.fx.sprite('blood', lv.x, lv.y, g + 1, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 6, 1.6, 0.6, 0x5a0306, 200);
      if (lv.crawl <= 0) {
        lv.vx = lv.vy = 0;
        lv.corpseAge = 2;
        arcadeSound.playDeathGurgle(this.panFor(lv.x, lv.y));
        this.gore.addPool(lv.x, lv.y, 12 + Math.random() * 6, 3);
      }
    }
    if (lv.dead === 'corpse') {
      const k = Math.min(1, dt * 9);
      lv.rotX += (0 - lv.rotX) * k;
      lv.rotZ += ((lv.lieZ ?? Math.PI / 2) - lv.rotZ) * k;
    }

    // Running over a road corpse again!
    if (lv.crushCd && lv.crushCd > 0) lv.crushCd -= dt;
    if (collide && lv.dead === 'corpse' && !(lv.crushCd && lv.crushCd > 0)) {
      const dist = Math.hypot(lv.x - this.px, lv.y - this.py);
      const sp = Math.hypot(this.pvx, this.pvy);
      if (dist < 12 && sp > 25) {
        lv.crushCd = 0.5;
        if (Math.random() < 0.3) this.speak('corpse');
        const kmh = (sp / UNITS_PER_M) * 3.6;
        lv.vx = this.pvx * 0.35 + (Math.random() - 0.5) * 30;
        lv.vy = this.pvy * 0.35 + (Math.random() - 0.5) * 30;
        this.kerbJolt = Math.min(1, this.kerbJolt + 0.7);
        this.bloodTireTimer = 4.5;
        if (this.settings.violence !== 'clean' && this.settings.violence !== 'arcade') {
          for (let k = 0; k < this.fx.n(12); k++)
            this.fx.sprite('blood', lv.x, lv.y, g + 2, this.pvx * 0.3 + (Math.random() - 0.5) * 90, this.pvy * 0.3 + (Math.random() - 0.5) * 90, 20 + Math.random() * 60, 2.6, 0.7, 0x690606, 320);
          this.gore.spatter(this.fx, lv.x, lv.y, Math.atan2(this.pvy, this.pvx), 20, 8);
          if (this.settings.violence === 'extreme' && kmh > 40) {
            const remaining = (['armL', 'armR', 'legL', 'legR'] as const).filter((p) => !lv.severed?.has(p));
            if (remaining.length && Math.random() < 0.6) this.severPart(lv, remaining[Math.floor(Math.random() * remaining.length)], Math.atan2(this.pvy, this.pvx), kmh);
            if (Math.random() < 0.5) this.gore.spillOrgans(lv.x, lv.y, g + 2, this.pvx * 0.3, this.pvy * 0.3, 2, 40);
          }
          this.splatterAlpha = Math.min(1, this.splatterAlpha + 0.08);
        }
        arcadeSound.playGore(0.55, this.panFor(lv.x, lv.y));
        this.addShake(0.1, 2);
        this.addScore(40 * this.combo);
      }
    }
    return true;
  }

  // ───────────────────────────── Wanted level (GTA 1/2 heat) ─────────────────────────────
  private static readonly STAR_HEAT = [0, 1, 90, 230, 430, 700];

  /** Register a crime. Police are only dispatched once the heat is above zero. */
  private starAt = -9;
  /** Stars climb one at a time, so every level of the chase gets its moment. */
  private crime(amount: number, jump = false) {
    if (this.phase !== 'playing') return;
    const before = this.wantedStars;
    this.heat = Math.min(900, this.heat + amount);
    this.crimeQuiet = 0;
    let stars = 0;
    for (let i = 1; i < StackDriftEngine.STAR_HEAT.length; i++) if (this.heat >= StackDriftEngine.STAR_HEAT[i]) stars = i;
    if (!jump && stars > before) stars = this.elapsed - this.starAt > 2.5 ? before + 1 : before;
    if (stars > before) this.starAt = this.elapsed;
    this.wantedStars = Math.max(this.wantedStars, stars);
    this.maxStarsRun = Math.max(this.maxStarsRun, this.wantedStars);
    if (this.wantedStars > before) {
      // A new star means someone called it in: the police know exactly where you are again.
      this.lastSeenX = this.px;
      this.lastSeenY = this.py;
      this.seenAgo = 0;
      this.evade = 0;
    } else this.evade *= 0.6;
    if (this.wantedStars > before) {
      if (before === 0) {
        this.pushEvent(T('İHBAR EDİLDİN! POLİS YOLDA', 'YOU\'VE BEEN REPORTED! COPS INCOMING'), 'red');
        this.policeSpawnTimer = Math.min(this.policeSpawnTimer, 3.5);
      } else this.pushEvent(`${T('ARANMA SEVİYESİ', 'WANTED LEVEL')} ${'★'.repeat(this.wantedStars)}`, 'red');
      this.face('wanted', this.wantedStars / 5);
      this.speak('police_chase', before === 0);
    }
  }

  private updateWanted(dt: number) {
    if (this.wantedStars <= 0) {
      this.evade = 0;
      this.seenAgo = 99;
      return;
    }
    this.crimeQuiet += dt;
    const sight = 300 + this.wantedStars * 25;
    let seen = false;
    for (const p of this.police) {
      p.losT -= dt;
      if (p.losT <= 0) {
        p.losT = 0.2;
        const d = Math.hypot(p.x - this.px, p.y - this.py);
        p.sees = p.stun <= 0 && (d < 70 || (d < sight && this.lineOfSight(p.x, p.y, this.px, this.py)));
      }
      if (p.sees) seen = true;
    }
    if (this.heli && !this.heli.leaving && Math.hypot(this.heli.spotX - this.px, this.heli.spotY - this.py) < 46) seen = true;
    if (seen) {
      this.seenAgo = 0;
      this.lastSeenX = this.px;
      this.lastSeenY = this.py;
      this.evade = Math.max(0, this.evade - dt * 0.8);
      return;
    }
    this.seenAgo += dt;
    if (this.crimeQuiet < 2) return;
    // Out of sight: the escape meter fills; more stars take longer to shake off.
    this.evade += dt / (3 + this.wantedStars * 2.5);
    if (this.evade < 1) return;
    this.evade = 0;
    this.wantedStars--;
    this.heat = StackDriftEngine.STAR_HEAT[this.wantedStars] ?? 0;
    if (this.wantedStars === 0) {
      this.heat = 0;
      this.stats.escapes++;
      let bonus = 300 * this.maxStarsRun * this.combo;
      bonus = this.addScore(bonus);
      this.maxStarsRun = 0;
      this.pushEvent(`${T('POLİSİ ATLATTIN!', 'YOU LOST THE COPS!')} +${num(bonus)}`, 'green');
      this.face('escaped');
      this.speak('escaped', true);
      arcadeSound.updateSiren(0);
    } else {
      this.pushEvent(`${T('İZİNİ KAYBETTİRDİN', 'LOSING THEM')} ${'★'.repeat(this.wantedStars)}`, 'cyan');
      this.face('escaped', 0.5);
    }
  }

  /** True when no standing building blocks the straight line between two points. */
  private lineOfSight(ax: number, ay: number, bx: number, by: number): boolean {
    const minX = Math.min(ax, bx);
    const maxX = Math.max(ax, bx);
    const minY = Math.min(ay, by);
    const maxY = Math.max(ay, by);
    const len = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(len / 12));
    for (const rt of this.cells.values()) {
      for (const b of rt.cell.buildings) {
        if (b.destroyed) continue;
        if (b.x + b.halfW < minX || b.x - b.halfW > maxX || b.y + b.halfH < minY || b.y - b.halfH > maxY) continue;
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const x = ax + (bx - ax) * t;
          const y = ay + (by - ay) * t;
          if (Math.abs(x - b.x) < b.halfW && Math.abs(y - b.y) < b.halfH) return false;
        }
      }
    }
    return true;
  }

  private updatePolice(dt: number, airborne: boolean, _playerSpeed: number) {
    const playing = this.phase === 'playing';
    if (playing) {
      const maxPolice = this.wantedStars === 0 ? 0 : Math.min(9, Math.round(this.wantedStars * 1.7));
      this.policeSpawnTimer -= dt;
      if (this.police.length < maxPolice && this.policeSpawnTimer <= 0) {
        this.policeSpawnTimer = Math.max(2.2, 5.2 - this.wantedStars * 0.65);
        // Spawn on a road behind/beside the player, out of view
        const back = this.pAngle + Math.PI + (Math.random() - 0.5) * 1.6;
        const dist = 380 + Math.random() * 100;
        const sx = Math.round((this.px + Math.cos(back) * dist) / BLOCK_SIZE) * BLOCK_SIZE;
        const sy = this.py + Math.sin(back) * dist;
        const kind: 'police' | 'swat' = this.wantedStars >= 3 && Math.random() < 0.35 ? 'swat' : 'police';
        const rig = buildPoliceCar(kind);
        setShadows(rig.root, true, false);
        rig.root.position.set(sx, getTerrainHeight(sx, sy), sy);
        this.entityGroup.add(rig.root);
        this.police.push({ id: this.nextPoliceId++, x: sx, y: sy, vx: 0, vy: 0, angle: Math.atan2(this.py - sy, this.px - sx), hp: kind === 'swat' ? 70 : 35, kind, rig, wheelSpin: 0, stun: 0, spin: 0, sees: false, losT: Math.random() * 0.2 });
      }
    }

    let near = 0;
    for (let i = this.police.length - 1; i >= 0; i--) {
      const cop = this.police[i];
      const dx = this.px - cop.x;
      const dy = this.py - cop.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 760 || !playing || (this.wantedStars === 0 && dist > 420)) {
        if (!playing && this.phase === 'gameover') {
          // Cruisers surround the wreck
          cop.vx *= Math.pow(0.05, dt);
          cop.vy *= Math.pow(0.05, dt);
          cop.x += cop.vx * dt;
          cop.y += cop.vy * dt;
          cop.rig.root.position.set(cop.x, getTerrainHeight(cop.x, cop.y), cop.y);
          this.alignToTerrain(cop.rig.root, cop.x, cop.y, cop.angle);
          continue;
        }
        this.entityGroup.remove(cop.rig.root);
        this.police.splice(i, 1);
        continue;
      }

      let diff = 0;
      if (cop.stun > 0) {
        // Dazed after a hit: coast, slide and spin, no throttle.
        cop.stun -= dt;
        const spin = cop.spin;
        cop.angle += spin * dt;
        cop.spin = spin * Math.pow(0.1, dt);
        const k = Math.pow(0.25, dt);
        cop.vx *= k;
        cop.vy *= k;
        cop.x += cop.vx * dt;
        cop.y += cop.vy * dt;
      } else {
      const giveUp = this.wantedStars === 0;
      // Radio: a cop that sees you shares your position for a moment; otherwise they sweep the last known spot.
      const hunting = cop.sees || this.seenAgo < 1.2;
      const sweepA = cop.id * 2.1 + this.survivalSec * 0.35;
      const sweepR = 50 + (cop.id % 3) * 55;
      // A parked player gets boxed in and arrested instead of rammed
      const box = hunting && !giveUp && dist < 300 && Math.hypot(this.pvx, this.pvy) < 55;
      const boxA = cop.id * 2.4;
      const leadX = box ? this.px + Math.cos(boxA) * 40 : giveUp ? cop.x + Math.cos(cop.angle) * 100 : hunting ? this.px + this.pvx * 0.32 : this.lastSeenX + Math.cos(sweepA) * sweepR;
      const leadY = box ? this.py + Math.sin(boxA) * 40 : giveUp ? cop.y + Math.sin(cop.angle) * 100 : hunting ? this.py + this.pvy * 0.32 : this.lastSeenY + Math.sin(sweepA) * sweepR;
      const targetAngle = Math.atan2(leadY - cop.y, leadX - cop.x);
      diff = wrapAngle(targetAngle - cop.angle);
      const copSpd = Math.hypot(cop.vx, cop.vy);
      // Real cars can only turn as hard as their tyres allow (~1.1 g).
      const maxYaw = Math.min(2.6, (1.1 * 9.81 * UNITS_PER_M) / Math.max(40, copSpd));
      cop.angle += Math.max(-maxYaw * dt, Math.min(maxYaw * dt, diff));
      const cornering = Math.abs(diff) > 0.9 ? 0.55 : 1;
      const slotD = Math.hypot(leadX - cop.x, leadY - cop.y);
      const copSpeed = box ? (slotD < 12 || dist < 34 ? 0 : 14 + slotD * 1.3) : giveUp ? 120 : ((cop.kind === 'swat' ? 0.9 : 1) * (190 + this.wantedStars * 34) + Math.min(80, dist * 0.08)) * cornering * (hunting ? 1 : 0.72);
      const accel = copSpeed > copSpd ? 2.0 : box ? 6 : 3.5;
      cop.vx += (Math.cos(cop.angle) * copSpeed - cop.vx) * Math.min(1, dt * accel);
      cop.vy += (Math.sin(cop.angle) * copSpeed - cop.vy) * Math.min(1, dt * accel);
      cop.x += cop.vx * dt;
      cop.y += cop.vy * dt;
      }

      let wreckedByWall = false;
      for (const rt of this.cells.values()) {
        for (const b of rt.cell.buildings) {
          if (b.destroyed) continue;
          const col = resolveCircleRectCollision(cop.x, cop.y, 12, b);
          if (col.hit) {
            cop.x += col.pushX;
            cop.y += col.pushY;
            const imp = -(cop.vx * col.nx + cop.vy * col.ny);
            if (imp > 150) {
              cop.hp -= 40;
              this.fx.sparks(cop.x, cop.y, 5, 10);
              if (cop.hp <= 0) wreckedByWall = true;
            }
            cop.vx *= 0.45;
            cop.vy *= 0.45;
          }
        }
      }
      if (wreckedByWall) {
        this.wreckPoliceAtIndex(i, T('POLİS DUVARA GİRDİ', 'COP HIT A WALL'), true);
        continue;
      }

      // Cruisers plough through civilian traffic
      for (const t of this.traffic) {
        const d = Math.hypot(t.x - cop.x, t.y - cop.y);
        if (d < t.radius + 11 && t.smashedTimer <= 0) {
          const nx = (t.x - cop.x) / (d || 1);
          const ny = (t.y - cop.y) / (d || 1);
          t.vx = nx * 160 + cop.vx * 0.4;
          t.vy = ny * 160 + cop.vy * 0.4;
          t.spin = 3;
          t.smashedTimer = 2;
          t.damaged = true;
          cop.vx *= 0.6;
          cop.vy *= 0.6;
          cop.hp -= 8;
          this.fx.sparks((t.x + cop.x) / 2, (t.y + cop.y) / 2, 5, 12);
        }
      }

      cop.rig.root.position.set(cop.x, getTerrainHeight(cop.x, cop.y), cop.y);
      this.alignToTerrain(cop.rig.root, cop.x, cop.y, cop.angle);
      if (cop.hp < (cop.kind === 'swat' ? 50 : 25) && Math.random() < dt * 8) {
        this.fx.sprite('smoke', cop.x + Math.cos(cop.angle) * 10, cop.y + Math.sin(cop.angle) * 10, getTerrainHeight(cop.x, cop.y) + 7, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 24, 10, 1.5, 0x26262a, -4);
      }
      const fwd = cop.vx * Math.cos(cop.angle) + cop.vy * Math.sin(cop.angle);
      cop.wheelSpin += (fwd * dt) / 2.6;
      for (const w of cop.rig.wheels) {
        w.spin.rotation[w.axis] = w.dir * cop.wheelSpin;
        if (w.front) w.pivot.rotation.y = -THREE.MathUtils.clamp(diff, -0.5, 0.5);
      }

      if (dist < 64 && cop.stun <= 0) near++;
      this.checkNearMiss(cop, cop.kind);
      if (!airborne && dist < 70) {
        const copSpin = cop.stun > 0 ? cop.spin : 0;
        const hit = this.collidePlayerWithVehicle(cop, cop.kind, copSpin, cop.rig);
        if (hit && hit.closing > 20) {
          cop.spin = hit.spin;
          cop.stun = Math.max(cop.stun, 0.35 + Math.min(1.6, hit.dvB / 120));
          if (hit.fault > 0.25) this.crime(hit.closing > 60 ? 15 : 4);
          cop.touchedAt = this.elapsed;
          const c = hit.contact;
          this.fx.sparks(c.cx, c.cy, 5, Math.min(24, hit.closing * 0.08));
          // Consistent damage dealing to police/SWAT cruisers!
          cop.hp -= Math.round(hit.dvB * 0.38 * (hit.fault < 0.25 ? 0.35 : 1) * (this.megaK > 1.3 ? 3 : 1) * (this.nitroActive ? 1.65 : 1) * (this.selectedCar.hasSpikes ? 1.3 : 1));
          if (cop.hp <= 0) {
            this.wreckPoliceAtIndex(i, T('POLİS PARÇALANDI!', 'COP DESTROYED!'), hit.fault < 0.25);
            continue;
          }
          if (hit.closing > 45) {
            arcadeSound.playCrash(hit.closing > 120);
            if (hit.closing > 120) arcadeSound.playGlass();
            this.addShake(Math.min(0.26, 0.07 + hit.dvA * 0.0013), Math.min(6.0, 1.6 + hit.dvA * 0.022));
            this.kerbJolt = Math.min(1, this.kerbJolt + Math.min(0.8, hit.dvA * 0.006));
            const dmg = this.ownCrashDamage(hit.dvA, hit.fault, true);
            if (dmg > 0 && this.invulnTimer <= 0) {
              this.applyPlayerDamage(dmg);
              this.invulnTimer = 0.28;
            }
          }
        }
      }
    }

    this.copsNear = near;

    // Takedowns: cruisers colliding at speed wreck each other
    for (let i = this.police.length - 1; i >= 0; i--) {
      for (let j = i - 1; j >= 0; j--) {
        const a = this.police[i];
        const b = this.police[j];
        if (!a || !b) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < 20 && Math.hypot(a.vx - b.vx, a.vy - b.vy) > 140) {
          this.wreckPoliceAtIndex(i, T('POLİSLER ÇARPIŞTI', 'COPS COLLIDED'), true);
          break;
        }
      }
    }
  }

  /** Close the current drift chain and pay it out. */
  private bankDrift() {
    let pts = Math.round(this.driftChain * this.combo);
    const secs = this.driftAccum;
    this.driftChain = 0;
    this.driftAccum = 0;
    this.driftGap = 0;
    if (pts < 40) return;
    pts = this.addScore(pts);
    this.bumpCombo(pts > 700 ? 1 : 0.5, 2.6);
    this.addRage(Math.min(0.2, pts / 9000));
    this.stats.driftBest = Math.max(this.stats.driftBest, pts);
    if (secs > 2.5) this.nitro = Math.min(100, this.nitro + 10);
    const label = pts > 4000 ? T('EFSANE DRİFT', 'LEGENDARY DRIFT') : pts > 1800 ? T('MÜKEMMEL DRİFT', 'PERFECT DRIFT') : pts > 700 ? T('GÜZEL DRİFT', 'NICE DRIFT') : T('DRİFT', 'DRIFT');
    this.pushEvent(`${label} +${num(pts)}`, 'cyan');
    this.face('reward', 0.7);
    if (pts >= 700) this.speak('drift');
  }

  private applyPlayerDamage(dmg: number) {
    if (dmg <= 0 || this.phase !== 'playing' || this.rage.frenzy > 0 || this.buffs.shield || this.megaK > 1.3) return;
    if (this.driftChain > 0 && dmg >= 3) {
      this.driftChain = 0;
      this.driftAccum = 0;
      this.pushEvent(T('DRİFT BOZULDU', 'DRIFT LOST'), 'red', true);
      this.face('drift-fail', 0.6);
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlash = Math.min(1, this.hitFlash + 0.52 + Math.min(0.48, dmg * 0.025));
    if (dmg >= 2) this.face(dmg >= 10 ? 'crash' : 'hurt', Math.min(1, dmg / 22));
    const hpRatio = this.hp / Math.max(1, this.maxHp);
    if (this.hp > 0 && dmg >= 6) {
      this.speak(hpRatio < 0.3 ? 'low_hp' : 'heavy_damage', hpRatio < 0.3);
    }
    if (this.hp <= 0) this.endRun('wrecked');
  }

  private syncStats(): RunStats {
    const st = this.stats;
    st.score = this.score;
    st.kills = this.splats;
    st.policeKO = this.wreckedPolice;
    st.checkpoints = this.checkpointsCleared;
    st.survival = Math.round(this.survivalSec);
    st.combo = this.comboM.best;
    st.maxStars = Math.max(st.maxStars, this.wantedStars);
    return st;
  }

  private endRun(reason: EndReason) {
    if (this.phase !== 'playing') return;
    if (this.driftChain > 0 && reason !== 'wrecked') this.bankDrift();
    this.phase = 'gameover';
    if (reason === 'wrecked') {
      this.face('dead');
      this.speak('dead', true);
      this.fx.explosion(this.px, this.py, this.pGround + 4, true);
      this.flash(this.px, this.py, 16, 1.6);
      arcadeSound.playExplosion(1.6);
      this.slowMo(1.7, 0.28, true);
      if (this.playerRig) this.playerRig.body.rotation.z = 0.08;
    } else if (reason === 'busted') {
      this.face('busted');
      this.speak('busted', true);
      arcadeSound.playBusted();
    } else {
      this.face('reward');
      arcadeSound.playCheckpoint();
    }
    this.endReason = reason;
    arcadeSound.updateDrive(0, false, false, false);
    arcadeSound.updateSiren(0);
    arcadeSound.updateHeli(0);
    arcadeSound.setHorrorAmbience(0);
    this.pvx = 0;
    this.pvy = 0;
    this.nitroActive = false;
    this.emitHud();
    this.onGameOver({
      score: this.score,
      coins: this.runCoins,
      wreckedPolice: this.wreckedPolice,
      splats: this.splats,
      checkpoints: this.checkpointsCleared,
      survivalSec: Math.round(this.survivalSec),
      maxCombo: this.comboM.best,
      reason,
      stats: { ...this.syncStats() },
    });
  }

  private endReason: EndReason = 'wrecked';
  private killsRecent = 0;
  private lastKillAt = -9;

  // ───────────────────────────── Risk, rage, power-ups, helicopter ─────────────────────────────
  private tickRun(dt: number, airborne: boolean) {
    const speed = Math.hypot(this.pvx, this.pvy);
    const kmh = (speed / UNITS_PER_M) * 3.6;
    this.stats.topSpeed = Math.max(this.stats.topSpeed, Math.round(kmh));
    this.scoreFrac += drivePoints(kmh, dt);
    if (this.scoreFrac >= 1) {
      const whole = Math.floor(this.scoreFrac);
      this.scoreFrac -= whole;
      this.addScore(whole);
    }
    if (airborne) {
      this.airT += dt;
      this.stats.airBest = Math.max(this.stats.airBest, +this.airT.toFixed(1));
    } else this.airT = 0;
    this.slowCooldown = Math.max(0, this.slowCooldown - dt);
    this.nearTimer -= dt;
    if (this.nearTimer <= 0) this.nearChain = 0;

    this.stillT = kmh < 5 ? this.stillT + dt : 0;
    if (this.stillT > 6) {
      this.stillT = -12;
      this.speak('idle');
    }

    if (this.rage.tick(dt)) this.pushEvent(T('ÖFKE GEÇTİ', 'RAGE IS OVER'), 'cyan');
    if (this.rage.frenzy > 0) this.nitro = 100;
    for (const k of POWER_KINDS) {
      const left = this.buffs[k];
      if (left === undefined) continue;
      if (left - dt <= 0) {
        delete this.buffs[k];
        // Shrinking back must not drop the player straight into a hit
        if (k === 'mega' || k === 'shield') this.invulnTimer = Math.max(this.invulnTimer, 0.8);
      } else this.buffs[k] = left - dt;
    }
    this.megaK += ((this.buffs.mega ? 1.85 : 1) - this.megaK) * Math.min(1, dt * 6);
    this.updatePowers(dt);
    this.updateHeli(dt);

    const before = this.bust;
    this.bust = stepBust(this.bust, dt, { speedKmh: kmh, stars: this.wantedStars, copsNear: this.copsNear, immune: this.rage.frenzy > 0 || !!this.buffs.shield || !!this.buffs.mega });
    if (before < 0.25 && this.bust >= 0.25) this.face('wanted', 1);
    if (this.bust >= 1) {
      this.endRun('busted');
      return;
    }
    if (this.runOpts.timeLimit && this.survivalSec >= this.runOpts.timeLimit) this.endRun('time');
  }

  /** Passing a moving car within arm's reach without touching it. */
  private checkNearMiss(o: { x: number; y: number; vx: number; vy: number; angle: number; passSide?: number; touchedAt?: number }, kind: VehicleKind) {
    if (this.phase !== 'playing') return;
    const dx = this.px - o.x;
    const dy = this.py - o.y;
    const c = Math.cos(this.pAngle);
    const n = Math.sin(this.pAngle);
    const along = dx * c + dy * n;
    const prev = o.passSide;
    o.passSide = along;
    // The car goes from in front of us to behind us within one frame
    if (prev === undefined || prev > 0 || along <= 0 || along > 40) return;
    const relKmh = (Math.hypot(this.pvx - o.vx, this.pvy - o.vy) / UNITS_PER_M) * 3.6;
    const kmh = (Math.hypot(this.pvx, this.pvy) / UNITS_PER_M) * 3.6;
    if (kmh < 55 || relKmh < 35 || this.pz > 8) return;
    const body = VEHICLE_BODY[kind];
    const cross = Math.abs(Math.sin(o.angle - this.pAngle));
    const reach = body[1] + (body[0] - body[1]) * cross + (this.playerRig?.width ?? 12.2) * 0.5 * this.megaK;
    const gap = Math.abs(-dx * n + dy * c) - reach;
    if (gap > 9 || gap < -1 || this.elapsed - (o.touchedAt ?? -9) < 0.8) return;
    this.nearChain++;
    this.nearTimer = 5;
    this.stats.nearMiss++;
    this.stats.nearChain = Math.max(this.stats.nearChain, this.nearChain);
    const pts = this.addScore(nearMissPoints(kmh, this.nearChain) * this.combo);
    this.bumpCombo(0.5);
    this.addRage(gap < 3.5 ? 0.11 : 0.075);
    this.nitro = Math.min(100, this.nitro + 7);
    arcadeSound.playWhoosh(this.panFor(o.x, o.y));
    this.pushEvent(`${gap < 3.5 ? T('KIL PAYI!', 'HAIR\'S BREADTH!') : T('MAKAS!', 'NEAR MISS!')}${this.nearChain > 1 ? ` ×${this.nearChain}` : ''} +${num(pts)}`, 'cyan', true);
    this.face('near-miss');
    if (this.nearChain === 1 || this.nearChain % 3 === 0) this.speak('near_miss');
  }

  private clearExtras() {
    for (const p of this.powers) this.entityGroup.remove(p.mesh);
    this.powers = [];
    if (this.heli) this.entityGroup.remove(this.heli.rig.root, this.heli.rig.beam, this.heli.rig.pool);
    this.heli = null;
    arcadeSound.updateHeli(0);
  }

  private updatePowers(dt: number) {
    this.powerTimer -= dt;
    if (this.powerTimer <= 0 && this.powers.length < 3) {
      this.powerTimer = 9 + Math.random() * 5;
      const c = Math.cos(this.pAngle);
      const n = Math.sin(this.pAngle);
      const lane = [-50, -18, 18, 50][Math.floor(Math.random() * 4)];
      const ahead = 300 + Math.random() * 220;
      const alongX = Math.abs(c) > Math.abs(n);
      const x = alongX ? this.px + Math.sign(c) * ahead : Math.round(this.px / BLOCK_SIZE) * BLOCK_SIZE + lane;
      const y = alongX ? Math.round(this.py / BLOCK_SIZE) * BLOCK_SIZE + lane : this.py + Math.sign(n) * ahead;
      const kind = this.wantedStars >= 3 && Math.random() < 0.45 ? 'emp' : POWER_KINDS[Math.floor(Math.random() * POWER_KINDS.length)];
      const mesh = buildPowerCrate(kind);
      mesh.position.set(x, getTerrainHeight(x, y), y);
      this.entityGroup.add(mesh);
      this.powers.push({ x, y, kind, mesh });
    }
    for (let i = this.powers.length - 1; i >= 0; i--) {
      const p = this.powers[i];
      const gem = p.mesh.children[0];
      gem.rotation.y += dt * 2.6;
      gem.position.y = 11 + Math.sin(this.elapsed * 3 + p.x) * 1.4;
      const d = Math.hypot(p.x - this.px, p.y - this.py);
      if (d < 21 * this.megaK) this.takePower(p.kind, p.x, p.y);
      else if (d < 1100) continue;
      this.entityGroup.remove(p.mesh);
      this.powers.splice(i, 1);
    }
  }

  private takePower(kind: PowerKind, x: number, y: number) {
    this.stats.powerups++;
    this.addRage(0.08);
    arcadeSound.playPower();
    const col = powerColor(kind);
    for (let i = 0; i < this.fx.n(26); i++) {
      const a = Math.random() * Math.PI * 2;
      this.fx.sprite('star', x, y, 8, Math.cos(a) * 95 + this.pvx * 0.5, Math.sin(a) * 95 + this.pvy * 0.5, 30 + Math.random() * 70, 4, 0.8, col, 70);
    }
    if (kind !== 'emp') {
      this.buffs[kind] = POWER_SECONDS[kind];
      const txt = { mega: T('DEV ARABA! EZ GEÇ', 'GIANT CAR! CRUSH THEM'), shield: T('KALKAN! HASAR YOK', 'SHIELD! NO DAMAGE'), x2: T('PUAN ×2', 'SCORE ×2') }[kind];
      this.pushEvent(txt, 'gold');
      this.face(kind === 'mega' ? 'demolish' : 'reward');
      return;
    }
    // EMP: everything with a badge dies nearby, the rest stall
    this.flash(this.px, this.py, 30, 1.8);
    this.addShake(0.4, 7);
    this.fx.sprite('glow', this.px, this.py, this.pGround + 8, 0, 0, 0, 190, 0.35, 0x7a3cff);
    let n = 0;
    for (let i = this.police.length - 1; i >= 0; i--) {
      const c = this.police[i];
      if (Math.hypot(c.x - this.px, c.y - this.py) < 300) {
        n++;
        this.wreckPoliceAtIndex(i, powerName(kind));
      } else c.stun = Math.max(c.stun, 4);
    }
    if (this.heli) this.heli.leaving = true;
    this.pushEvent(n ? `EMP! ${T(`${n} POLİS HURDA`, `${n} COPS FRIED`)}` : T('EMP! POLİS TELSİZLERİ SUSTU', 'EMP! POLICE RADIOS DOWN'), 'gold');
  }

  /** At four stars a helicopter joins: its light keeps you "seen" unless you outrun or out-turn the beam. */
  private updateHeli(dt: number) {
    this.heliCooldown -= dt;
    if (!this.heli) {
      if (this.wantedStars < 4 || this.heliCooldown > 0) return;
      const a = this.pAngle + Math.PI + (Math.random() - 0.5);
      const rig = buildHelicopter();
      const x = this.px + Math.cos(a) * 620;
      const y = this.py + Math.sin(a) * 620;
      this.heli = { rig, x, y, z: 170, spotX: x, spotY: y, orbit: a, leaving: false };
      this.entityGroup.add(rig.root, rig.beam, rig.pool);
      this.pushEvent(T('POLİS HELİKOPTERİ! IŞIKTAN KAÇ', 'POLICE HELICOPTER! ESCAPE THE LIGHT'), 'red');
      this.face('helicopter');
      this.speak('helicopter', true);
    }
    const h = this.heli;
    if (this.wantedStars < 3) h.leaving = true;
    h.orbit += dt * 0.32;
    // Hovers in front of the car, inside the chase camera's view, with the beam pointing back at the player
    const ahead = this.chaseYaw + Math.sin(h.orbit * 1.7) * 0.42;
    const tx = h.leaving ? h.x + Math.cos(h.orbit) * 400 : this.px + Math.cos(ahead) * 260;
    const ty = h.leaving ? h.y + Math.sin(h.orbit) * 400 : this.py + Math.sin(ahead) * 260;
    const k = Math.min(1, dt * 0.95);
    // Matches the car's speed, then corrects its position; otherwise it trails behind at full throttle
    const vx = (tx - h.x) * k + (h.leaving ? 0 : this.pvx * dt);
    const vy = (ty - h.y) * k + (h.leaving ? 0 : this.pvy * dt);
    h.x += vx;
    h.y += vy;
    h.z += ((h.leaving ? 420 : 78) - h.z) * Math.min(1, dt * (h.leaving ? 0.8 : 0.6));
    const sx = this.px - h.spotX;
    const sy = this.py - h.spotY;
    const sd = Math.hypot(sx, sy) || 1;
    h.spotX += this.pvx * dt * 0.8;
    h.spotY += this.pvy * dt * 0.8;
    const step = Math.min(sd, dt * (60 + sd * 0.55));
    if (!h.leaving) {
      h.spotX += (sx / sd) * step;
      h.spotY += (sy / sd) * step;
    }
    const ground = getTerrainHeight(h.spotX, h.spotY);
    const base = getTerrainHeight(this.px, this.py);
    const { root, rotor, tail, strobe, beam, pool } = h.rig;
    root.position.set(h.x, base + h.z, h.y);
    root.rotation.order = 'YXZ';
    root.rotation.y = -Math.atan2(this.py - h.y, this.px - h.x);
    root.rotation.z = -Math.min(0.28, Math.hypot(vx, vy) * 0.05);
    rotor.rotation.y += dt * 34;
    tail.rotation.z += dt * 40;
    strobe.color.setHex(Math.sin(this.elapsed * 12) > 0 ? 0xff2030 : 0x2050ff);
    beam.visible = pool.visible = !h.leaving;
    const from = this.tmpV.set(h.x, base + h.z - 7, h.y);
    const to = this.tmpV2.set(h.spotX, ground, h.spotY);
    const len = from.distanceTo(to);
    beam.position.copy(from);
    beam.scale.set(19, len, 19);
    beam.quaternion.setFromUnitVectors(this.tmpV3.set(0, -1, 0), to.sub(from).normalize());
    pool.position.set(h.spotX, ground + 0.6, h.spotY);
    pool.scale.set(30, 1, 30);
    const d = Math.hypot(h.x - this.px, h.y - this.py);
    arcadeSound.updateHeli(Math.max(0, 1 - Math.hypot(d, h.z * 0.6) / 420));
    if (h.leaving && h.z > 380) {
      this.entityGroup.remove(root, beam, pool);
      this.heli = null;
      this.heliCooldown = 14;
      arcadeSound.updateHeli(0);
    }
  }

  // ───────────────────────────── Player visual sync ─────────────────────────────
  /** Unburnt fuel goes off in the pipes: a lick of flame on a hard shift, a few cracks when the foot comes off at high revs. */
  private backfire(dt: number, cs: CarState, fx: number, fy: number, rx: number, ry: number) {
    const ph = this.selectedCar.physics;
    const hot = (cs.rpm - ph.idleRpm) / (ph.redline - ph.idleRpm);
    const shift = cs.shiftTimer > 0.05;
    if (this.selectedCar.motor[0] !== 'truck') {
      if (shift && !this.wasShift && hot > 0.6 && cs.gear > 1) this.pops = Math.max(this.pops, 1);
      if (this.lastGas > 0.8 && this.throttleIn < 0.5 && hot > 0.72 && !this.input.throttle) this.pops = 2 + Math.floor(Math.random() * 3);
    }
    this.wasShift = shift;
    this.lastGas = this.throttleIn;
    this.popIn -= dt;
    if (this.pops <= 0 || this.popIn > 0) return;
    this.pops--;
    this.popIn = 0.06 + Math.random() * 0.13;
    const back = (this.playerRig?.length ?? 26) * 0.5;
    for (const s of [-2.6, 2.6]) {
      const x = this.px - fx * back + rx * s;
      const y = this.py - fy * back + ry * s;
      const h = this.pGround + this.pz + 2.6;
      for (let i = 0; i < 3; i++) this.fx.sprite('fire', x, y, h, this.pvx - fx * (20 + i * 26), this.pvy - fy * (20 + i * 26), 2, 2.4 + Math.random() * 1.8 - i * 0.5, 0.09 + Math.random() * 0.05, i ? 0xff7a22 : 0x9fc4ff);
      this.fx.sprite('glow', x, y, h, this.pvx, this.pvy, 0, 9, 0.09, 0x7a3410);
    }
    arcadeSound.playPop(hot);
  }

  private get feel() {
    return this.selectedCar.physics.feel ?? PLAIN;
  }

  private syncPlayerMesh(dt: number, drifting = false) {
    const rig = this.playerRig;
    if (!rig) return;
    rig.root.position.set(this.px, this.pGround + this.pz, this.py);
    rig.root.scale.setScalar(this.phase === 'playing' ? this.megaK : 1);
    const airborne = this.pz > 1.5 && !this.rampOn;
    if (!airborne && !this.rampOn) {
      this.alignToTerrain(rig.root, this.px, this.py, this.pAngle);
      this.rootSlope = rig.root.rotation.z;
    } else {
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.y = -this.pAngle;
      rig.root.rotation.x *= Math.pow(0.08, Math.max(0.016, dt));
      this.rootSlope *= Math.pow(0.08, Math.max(0.016, dt));
    }

    void drifting;
    const cs = this.carState;
    const playing = this.phase === 'playing';
    const targetRoll = playing && !airborne ? THREE.MathUtils.clamp((-cs.accelLat / 9.81) * 0.056 * this.feel.lean, -0.13, 0.13) : 0;
    const flying = airborne || this.rampOn;
    // In the air the whole car tilts with its path, wheels included; on the road only the body moves on its springs
    const airPitch = flying ? THREE.MathUtils.clamp(Math.atan2(this.pvz, Math.max(40, Math.hypot(this.pvx, this.pvy))), -0.4, 0.34) : 0;
    this.airPitch += (airPitch - this.airPitch) * (dt > 0 ? ease(dt, flying ? 12 : 20) : 1);
    rig.root.rotation.z = this.rootSlope + this.airPitch;
    const targetPitch = playing && !flying
      ? THREE.MathUtils.clamp((cs.accelLong / 9.81) * 0.05 * this.feel.lean, -0.09, 0.075) + (this.nitroActive ? 0.012 : 0)
      : 0;
    this.bodyRoll.hz = this.bodyPitch.hz = this.feel.spring;
    if (dt > 0) {
      this.bodyRoll.step(dt, targetRoll);
      this.bodyPitch.step(dt, targetPitch);
    } else {
      this.bodyRoll.snap(targetRoll);
      this.bodyPitch.snap(targetPitch);
    }
    if (dt > 0) {
      // The road is never quite smooth: patches and joints reach the body, more the faster it goes
      const way = (this.px + this.py) * 0.09;
      if (playing && !airborne) this.suspVel += (sway(way, 5) * 0.7 + sway(way * 3.1, 6) * 0.45) * Math.min(1, Math.abs(this.lastForward) / 260) * 34 * dt;
      this.suspVel += (-this.suspBounce * 260 - this.suspVel * 14) * dt - this.kerbJolt * 18;
      this.kerbJolt = 0;
      this.suspBounce += this.suspVel * dt;
      this.suspBounce = THREE.MathUtils.clamp(this.suspBounce, -1.15, 0.9);
      this.wheelDroop.step(dt, airborne ? 0.75 : 0);
    }
    if (this.phase !== 'gameover') {
      rig.body.rotation.x = this.bodyRoll.x;
      rig.body.rotation.z = this.bodyPitch.x + this.suspVel * 0.002;
      rig.body.position.y = (rig.bodyBaseY ?? 0) + this.suspBounce;
    }

    if (rig.hoodBlood) {
      const m = rig.hoodBlood.material as THREE.MeshPhysicalMaterial;
      m.opacity = this.settings.violence === 'clean' ? 0 : Math.min(0.92, this.splatterAlpha * 1.15);
      // Gore-soaked bumper keeps dripping blood and bits of meat onto the road
      if (m.opacity > 0.25 && this.phase === 'playing' && Math.random() < m.opacity * 0.55) {
        const fwdX = Math.cos(this.pAngle);
        const fwdY = Math.sin(this.pAngle);
        const off = rig.length * 0.46;
        const lat = (Math.random() - 0.5) * rig.width * 0.8;
        const dx = this.px + fwdX * off - fwdY * lat;
        const dy = this.py + fwdY * off + fwdX * lat;
        this.fx.sprite('blood', dx, dy, this.pGround + 2.5, this.pvx * 0.85, this.pvy * 0.85, -4, 1.1 + Math.random() * 1.4, 0.7, Math.random() < 0.6 ? 0x6b0406 : 0x3d0203, 280);
        if (Math.random() < 0.06) this.fx.decal('splat', dx, dy, 3 + Math.random() * 4, 4 + Math.random() * 5, Math.random() * Math.PI * 2, 0x5a0507);
      }
    }

    // Wheels: spin with the driven wheel speed, front pair shows the real road-wheel angle
    if (playing) this.wheelSpin += cs.wheelOmega * dt;
    else this.wheelSpin += (this.lastForward * dt) / 2.3;
    for (const w of rig.wheels) {
      w.spin.rotation[w.axis] = w.dir * this.wheelSpin;
      if (w.front) w.pivot.rotation.y = playing ? -cs.steer : 0;
      // Wheels hang down while the car flies
      const base = (w.pivot.userData.baseY ??= w.pivot.position.y) as number;
      w.pivot.position.y = base - Math.max(-0.2, this.wheelDroop.x);
    }
    if (rig.realInterior && this.settings.cameraMode === 'cockpit') {
      const ph = this.selectedCar.physics;
      const night = ATMOS[this.settings.atmosphere].night;
      this.cabin?.update(
        dt,
        {
          steer: this.steerVisual,
          kmh: (Math.hypot(this.pvx, this.pvy) / UNITS_PER_M) * 3.6,
          rpm: playing ? cs.rpm : ph.redline * 0.12,
          redline: ph.redline,
          gear: playing ? cs.gear : 0,
          hp: this.hp / this.maxHp,
          nitro: this.nitro,
          nitroOn: this.nitroActive,
          gLong: playing ? cs.accelLong / 9.81 : 0,
          gLat: playing ? cs.accelLat / 9.81 : 0,
          bump: Math.min(1, Math.abs(this.shake.roll) * 40),
          rain: this.settings.atmosphere === 'rain',
          night,
        },
        320
      );
    }
    if (rig.brakeMat) {
      const on = this.braking && this.phase === 'playing';
      rig.brakeMat.color.setRGB(on ? 2.8 : 0.9, on ? 0.08 : 0.03, on ? 0.03 : 0.015);
    }
    if (rig.underglow) (rig.underglow.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.elapsed * 6) * 0.15;
  }

  private snapCameraImmediate() {
    this.chaseYaw = this.pAngle;
    this.updateCamera(1, true);
  }

  // ───────────────────────────── Cameras ─────────────────────────────
  private setFov(target: number, dt: number, rate: number) {
    if (Math.abs(this.camera.fov - target) < 0.05) return;
    this.camera.fov = dt >= 1 ? target : this.camera.fov + (target - this.camera.fov) * ease(dt, rate);
    this.camera.updateProjectionMatrix();
    this.fx.setViewScale(this.renderH, this.camera.fov);
  }

  /** Fraction of the chase boom (0.35..1) that keeps the lens out of standing buildings. */
  private clearBoom(cyw: number, syw: number, dist: number, camH: number): number {
    for (let k = 0.4; k <= 1.001; k += 0.12) {
      const x = this.px - cyw * dist * k;
      const y = this.py - syw * dist * k;
      for (const rt of this.cells.values()) {
        if (Math.abs(rt.cell.cx * BLOCK_SIZE + BLOCK_SIZE / 2 - x) > BLOCK_SIZE || Math.abs(rt.cell.cy * BLOCK_SIZE + BLOCK_SIZE / 2 - y) > BLOCK_SIZE) continue;
        for (const b of rt.cell.buildings) {
          if (b.destroyed || camH > groundHeightAt(b.x, b.y) + b.height + 3) continue;
          if (Math.abs(x - b.x) < b.halfW + 4 && Math.abs(y - b.y) < b.halfH + 4) return Math.max(0.35, k - 0.16);
        }
      }
    }
    return 1;
  }

  private updateCamera(dt: number, snap = false) {
    const shakeX = this.paused ? 0 : this.shake.x;
    const shakeY = this.paused ? 0 : this.shake.y;
    const cars = this.carState;
    if (snap) for (const s of [this.camRoll, this.fovKick, this.camDip, this.headLong, this.headLat]) s.snap();
    else if (dt > 0) {
      this.camRoll.step(dt, THREE.MathUtils.clamp(-cars.accelLat / 9.81, -1.3, 1.3) * 0.02);
      this.fovKick.step(dt, this.nitroActive ? 10 : 0);
      this.camDip.step(dt, 0);
      this.headLong.step(dt, THREE.MathUtils.clamp(-cars.accelLong / 9.81, -1, 1.2) * 0.42);
      this.headLat.step(dt, THREE.MathUtils.clamp(-cars.accelLat / 9.81, -1.2, 1.2) * 0.34);
    }
    const isPortrait = this.camera.aspect < 0.85;
    const curSpeed = Math.hypot(this.pvx, this.pvy);
    const base = this.pGround + this.pz;
    const lp = snap ? 1 : ease(dt, 8.6);
    const lt = snap ? 1 : ease(dt, 11);

    if (this.phase === 'menu' || this.phase === 'gameover') {
      // Cinematic orbit
      const a = this.menuOrbit + (this.phase === 'menu' ? -0.6 : 0);
      const dist = this.phase === 'menu' ? (isPortrait ? 78 : 62) : 95;
      const h = this.phase === 'menu' ? 17 : 48;
      this.setFov(isPortrait ? 62 : 48, snap ? 1 : dt, 4);
      const desired = this.tmpV.set(this.px + Math.cos(a) * dist, base + h, this.py + Math.sin(a) * dist);
      this.camPos.lerp(desired, snap ? 1 : ease(dt, 3));
      this.camTarget.lerp(this.tmpV2.set(this.px + 8, base + 5, this.py), snap ? 1 : ease(dt, 5));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

    const mode = this.settings.cameraMode;
    if (mode === 'isometric') {
      this.setFov(isPortrait ? 52 : 44, snap ? 1 : dt, 6);
      const speedPull = Math.min(62, curSpeed * 0.16) + (this.nitroActive ? 28 : 0);
      const leadX = this.px + this.pvx * 0.24;
      const leadY = this.py + this.pvy * 0.24;
      const desired = this.tmpV.set(
        leadX + shakeX,
        this.pGround + (isPortrait ? 320 : 285) + speedPull + this.pz * 0.55,
        leadY + (isPortrait ? 185 : 165) + speedPull * 0.55 + shakeY
      );
      this.camPos.lerp(desired, lp);
      this.camTarget.lerp(this.tmpV2.set(leadX, this.pGround + 4 + this.pz * 0.35, leadY), lt);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
    } else if (mode === 'chase') {
      // Racing-game chase camera: yaw lags the car on a spring, the boom stretches with speed and
      // squats/extends with acceleration, FOV widens with speed, and lateral g swings the view out.
      const kmh = (curSpeed / UNITS_PER_M) * 3.6;
      const cs = this.carState;
      const baseFov = (isPortrait ? 64 : 54) + Math.min(11, kmh * 0.055);
      this.setFov(baseFov + this.fovKick.x, snap ? 1 : dt, 9);
      if (!snap) {
        const fwdV = this.pvx * Math.cos(this.pAngle) + this.pvy * Math.sin(this.pAngle);
        const travel = curSpeed > 45 && fwdV > 10 ? Math.atan2(this.pvy, this.pvx) : this.pAngle;
        // In a slide the lens looks where the car is going, so its flank comes into view
        const camAim = this.pAngle + wrapAngle(travel - this.pAngle) * (0.26 + 0.3 * cs.drift);
        this.chaseYaw += wrapAngle(camAim - this.chaseYaw) * ease(dt, 7.2 + Math.min(3.6, kmh / 45));
        this.camLong += (THREE.MathUtils.clamp(cs.accelLong, -12, 12) - this.camLong) * ease(dt, 5);
        this.camLat += (THREE.MathUtils.clamp(cs.accelLat, -12, 12) - this.camLat) * ease(dt, 5);
      } else {
        this.chaseYaw = this.pAngle;
      }
      // A tall truck hides the road from the usual low chase spot (worst on short landscape phones): sit higher and further back.
      const tall = this.selectedCar.heavy ? 1 : 0;
      const backDist = (isPortrait ? 50 : 44) + tall * 7 + Math.min(8, kmh * 0.035) + this.camLong * 0.42 + this.fovKick.x * 0.7 + (this.megaK - 1) * 34;
      const camH = (isPortrait ? 24 : 19.5) + tall * (this.compactView ? 8 : 5.5) - Math.min(2.2, kmh * 0.01) + this.pz * 0.55 + this.pGround + (this.megaK - 1) * 19;
      const cyw = Math.cos(this.chaseYaw);
      const syw = Math.sin(this.chaseYaw);
      const side = -this.camLat * 0.14;
      const vib = kmh > 65 ? sway(this.elapsed * 21, 9) * Math.min(0.17, (kmh - 65) * 0.001) : 0;
      const boomWant = this.clearBoom(cyw, syw, backDist, camH);
      this.camBoom += (boomWant - this.camBoom) * (snap ? 1 : ease(dt, boomWant < this.camBoom ? 18 : 3));
      const boom = backDist * this.camBoom;
      const desired = this.tmpV.set(
        this.px - cyw * boom - syw * side + shakeX,
        camH + (1 - this.camBoom) * 9 + shakeY * 0.4 + vib + this.camDip.x,
        this.py - syw * boom + cyw * side
      );
      this.camPos.lerp(desired, snap ? 1 : ease(dt, 16));
      const look = 48;
      this.camTarget.lerp(
        this.tmpV2.set(this.px + cyw * (look + tall * 14), 7 + tall * 2 + this.pz * 0.6 + this.pGround, this.py + syw * (look + tall * 14)),
        snap ? 1 : ease(dt, 18.5)
      );
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      this.camera.rotateZ(this.camRoll.x + this.shake.roll);
    } else {
      const compact = this.compactView;
      const baseFov = isPortrait ? 80 : compact ? 80 : 72;
      this.setFov(baseFov + this.fovKick.x, snap ? 1 : dt, 10);
      const fx = Math.cos(this.pAngle);
      const fy = Math.sin(this.pAngle);
      const rx = -fy;
      const ry = fx;
      const rig = this.playerRig;
      if (rig && rig.realInterior) {
        // Real modelled interior: sit behind its steering wheel.
        rig.root.updateMatrixWorld(true);
        const eye = this.tmpV.copy(rig.eye);
        rig.body.localToWorld(eye);
        // On a phone the wheel and the touch pedals would hide the road: lean in and look a little lower.
        const lean = compact ? 0.6 : 0;
        const lift = compact ? 0.35 : 0;
        const ex = eye.x + fx * (lean + this.headLong.x) + rx * this.headLat.x;
        const ez = eye.z + fy * (lean + this.headLong.x) + ry * this.headLat.x;
        this.camera.position.set(ex + shakeX * 0.1, eye.y + lift + shakeY * 0.08 + this.camDip.x * 0.12, ez);
        this.camera.lookAt(ex + fx * 95, base + rig.lookHeight - (compact ? 7 : 0) + this.pvz * 0.03, ez + fy * 95);
      } else {
        const isTruck = !!this.selectedCar.heavy;
        const eyeX = this.px - fx * 2.2 - rx * 2.0 + shakeX * 0.14;
        const eyeY = base + (isTruck ? 12.2 : 10.8) + (compact ? 0.6 : 0) + shakeY * 0.1;
        const eyeZ = this.py - fy * 2.2 - ry * 2.0;
        this.camera.position.set(eyeX, eyeY, eyeZ);
        this.camera.lookAt(this.px + fx * 95 - rx * 1.4, base + (isTruck ? 8.1 : 7.0) - (compact ? 4 : 0) + this.pvz * 0.032, this.py + fy * 95 - ry * 1.4);
      }
      this.camera.rotateZ(-this.bodyRoll.x * 0.7 + this.shake.roll * 0.6);
    }
  }

  // ───────────────────────────── HUD ─────────────────────────────
  private emitHud() {
    const speed = Math.hypot(this.pvx, this.pvy);
    const speedKmh = Math.round((speed / UNITS_PER_M) * 3.6);
    const ph = this.selectedCar.physics;
    const playingNow = this.phase === 'playing';
    const gear = playingNow ? this.carState.gear : 0;
    const rpm = playingNow ? Math.max(0, Math.min(1, this.carState.rpm / ph.redline)) : 0.12;
    const cpDx = this.checkpointX - this.px;
    const cpDy = this.checkpointY - this.py;
    const cpDistM = Math.round(Math.hypot(cpDx, cpDy) / UNITS_PER_M);
    const worldCpAngle = Math.atan2(cpDy, cpDx);
    const refAngle = this.settings.cameraMode === 'isometric' ? -Math.PI / 2 : this.pAngle;
    const relAngle = worldCpAngle - refAngle;
    const curDistrict = getDistrictForCell(Math.floor(this.px / BLOCK_SIZE), Math.floor(this.py / BLOCK_SIZE));

    const radar: RadarBlip[] = [];
    const range = 700;
    for (const p of this.police) {
      const x = p.x - this.px;
      const y = p.y - this.py;
      if (Math.abs(x) < range && Math.abs(y) < range) radar.push({ x, y, kind: p.kind });
    }
    radar.push({ x: cpDx, y: cpDy, kind: 'checkpoint' });
    for (const p of this.powers) if (Math.abs(p.x - this.px) < range && Math.abs(p.y - this.py) < range) radar.push({ x: p.x - this.px, y: p.y - this.py, kind: 'power' });
    if (this.heli) radar.push({ x: this.heli.x - this.px, y: this.heli.y - this.py, kind: 'heli' });
    for (const rt of this.cells.values())
      for (const mk of rt.cell.medkits) {
        if (mk.collected) continue;
        const x = mk.x - this.px;
        const y = mk.y - this.py;
        if (Math.abs(x) < range * 0.96 && Math.abs(y) < range * 0.96) radar.push({ x, y, kind: 'medkit' });
      }

    if (typeof window !== 'undefined') {
      (window as unknown as { __stackDriftPerf?: unknown }).__stackDriftPerf = {
        fps: Math.round(this.fpsEma),
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        cellsLoaded: this.cells.size,
        medkitsRadar: radar.filter((r) => r.kind === 'medkit').length,
        livingTotal: this.living.length,
        livingVisible: this.lastVisibleLiving,
        buildingsDestroyed: this.buildingsDestroyed,
        lensGore: this.lensGore.length,
        screenBlood: this.screenSplatters.length,
        hp: Math.round(this.hp),
        maxHp: this.maxHp,
        score: this.score,
        splats: this.splats,
        phase: this.phase,
        px: Math.round(this.px),
        py: Math.round(this.py),
      };
    }

    music.setState({ playing: this.phase === 'playing', stars: this.wantedStars, frenzy: this.rage.frenzy > 0, speed: Math.min(1, speedKmh / 240) });
    this.onHud({
      phase: this.phase,
      paused: this.paused,
      score: this.score,
      coins: this.runCoins,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      nitro: Math.round(this.nitro),
      nitroActive: this.nitroActive,
      combo: this.combo,
      comboTimer: Math.max(0, Math.min(1, this.comboM.timer / 3.5)),
      comboProgress: this.comboM.progress,
      rage: this.rage.value,
      frenzy: this.rage.frenzy,
      busted: this.bust,
      buffs: POWER_KINDS.filter((k) => this.buffs[k]).map((k) => ({ kind: k, left: this.buffs[k]!, max: POWER_SECONDS[k] })),
      timeLeft: this.runOpts.timeLimit ? Math.max(0, this.runOpts.timeLimit - this.survivalSec) : null,
      stats: this.syncStats(),
      wantedStars: this.wantedStars,
      evade: this.evade,
      searching: this.wantedStars > 0 && this.seenAgo > 1.2,
      wreckedPolice: this.wreckedPolice,
      splats: this.splats,
      checkpoints: this.checkpointsCleared,
      survivalSec: Math.round(this.survivalSec),
      driftPts: this.phase === 'playing' ? Math.round(this.driftChain * this.combo) : 0,
      driftAngle: Math.round(Math.abs(this.carState.beta) * (180 / Math.PI)),
      speedKmh,
      rpm,
      gear,
      braking: this.braking,
      airborne: this.pz > 3,
      steerVisual: this.steerVisual,
      splatterAlpha: this.settings.violence === 'clean' ? 0 : this.splatterAlpha,
      screenSplatters: this.settings.violence === 'clean' ? [] : this.screenSplatters.map((s) => ({ ...s })),
      checkpointDistM: cpDistM,
      checkpointRelAngle: relAngle,
      districtName: DISTRICT_LABELS[curDistrict],
      lastEvent: this.lastEvent,
      face: this.faceEvent,
      driverSpeech: this.driverSpeech,
      hitFlash: this.hitFlash,
      cameraMode: this.settings.cameraMode,
      realInterior: !!this.playerRig?.realInterior,
      heading: this.pAngle,
      px: this.px,
      py: this.py,
      radar,
      violence: this.settings.violence,
      fps: Math.round(this.fpsEma),
      effectiveScale: Math.round((this.settings.renderScale || 1) * this.dynScale * 100),
    });
  }
}

export { HALF_ROAD };
