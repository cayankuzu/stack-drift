export type CameraMode = 'isometric' | 'chase' | 'cockpit';
export type ControlLayout = 'right-handed' | 'left-handed' | 'split';
export type QualityPreset = 'low' | 'medium' | 'high';
export type Atmosphere = 'sunset' | 'neon' | 'rain' | 'fog';
export type ViolenceLevel = 'extreme' | 'high' | 'arcade' | 'clean';
/** Stores with stricter content rules get a build that never goes above a given gore level (VITE_MAX_GORE=arcade). */
const ALL_GORE: ViolenceLevel[] = ['extreme', 'high', 'arcade', 'clean'];
export const GORE_LEVELS = ALL_GORE.slice(Math.max(0, ALL_GORE.indexOf(import.meta.env.VITE_MAX_GORE as ViolenceLevel)));
export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface GameSettings {
  cameraMode: CameraMode;
  controlLayout: ControlLayout;
  touchControls: TouchControlsMode;
  buttonScale: number; // 0.8 | 1.0 | 1.2 | 1.4
  bottomOffset: number; // 10..72 px
  buttonOpacity: number; // 0.45..0.95
  qualityPreset: QualityPreset;
  shadows: boolean;
  hdrReflections: boolean;
  bloom: boolean;
  atmosphere: Atmosphere;
  violence: ViolenceLevel;
  muted: boolean;
  /** Master volume 0..1. */
  volume: number;
  /** Engine & tire driving audio level 0..1. */
  engineVolume: number;
  /** Crashes, explosions & world effects level 0..1. */
  sfxVolume: number;
  /** Human screams level 0..1 (capped so they never drown out engine/impacts). */
  screamVolume: number;
  musicVolume: number;
  /** Record the last seconds of each run as a shareable vertical video. */
  clips: 'auto' | 'on' | 'off';
  /** 0 = pure simulation, 1 = full traction/stability assist. */
  drivingAssist: number;
  /** Automatic throttle (recommended on mobile/tablet; optional on desktop). */
  autoGas: boolean;
  /** Live dynamic FPS optimizer for smooth web play on every device. */
  autoOptimize: boolean;
  /** Manual resolution scale multiplier (0.5..1.0) for web performance tuning. */
  renderScale: number;
  /** Show live FPS counter badge in HUD. */
  showFps: boolean;
  /** Touch devices: go fullscreen + lock landscape when a run starts. */
  autoFullscreen: boolean;
}

/** Per-preset rendering budget for the Realistic PBR Three.js engine. */
export interface QualityProfile {
  /** Max device-pixel-ratio used for the renderer. */
  dpr: number;
  /** Streaming radius in city blocks: 1 → 3×3, 2 → 5×5. */
  gridRadius: number;
  /** 0 disables shadows entirely. */
  shadowMapSize: number;
  softShadows: boolean;
  particleLimit: number;
  envMapIntensity: number;
  /** MSAA samples for the post-processing render target. */
  msaa: number;
  rainDrops: number;
  /** Max distance at which animated creatures are ticked. */
  animDistance: number;
  fogScale: number;
}

export const QUALITY_PROFILES: Record<QualityPreset, QualityProfile> = {
  low: {
    dpr: 1.0,
    gridRadius: 2,
    shadowMapSize: 0,
    softShadows: false,
    particleLimit: 140,
    envMapIntensity: 0.75,
    msaa: 0,
    rainDrops: 450,
    animDistance: 520,
    fogScale: 0.94,
  },
  medium: {
    dpr: 1.25,
    gridRadius: 2,
    shadowMapSize: 1024,
    softShadows: false,
    particleLimit: 200,
    envMapIntensity: 0.9,
    msaa: 0,
    rainDrops: 850,
    animDistance: 620,
    fogScale: 1.0,
  },
  high: {
    dpr: 1.5,
    gridRadius: 2,
    shadowMapSize: 1536,
    softShadows: true,
    particleLimit: 280,
    envMapIntensity: 1.05,
    msaa: 0,
    rainDrops: 1200,
    animDistance: 720,
    fogScale: 1.05,
  },
};

const SETTINGS_KEY = 'stack_drift_settings_v8';

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
}

/** Integrated and phone chips run "medium" at twice the frame rate of "high". */
export function isWeakGpu(name: string): boolean {
  return /swiftshader|llvmpipe|basic render|mali|adreno|powervr|videocore/i.test(name) || (/intel/i.test(name) && !/\barc\b/i.test(name)) || /radeon(\(tm\))? (graphics|vega)/i.test(name);
}

function gpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

function detectDefaultPreset(): QualityPreset {
  if (typeof window === 'undefined') return 'high';
  const coarse = isTouchDevice();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  if (coarse && (small || cores <= 4)) return 'low';
  if (coarse || cores <= 4 || isWeakGpu(gpuName())) return 'medium';
  return 'high';
}

export const DEFAULT_SETTINGS: GameSettings = {
  cameraMode: 'chase',
  controlLayout: 'right-handed',
  touchControls: 'auto',
  buttonScale: 1.0,
  bottomOffset: 20,
  buttonOpacity: 0.8,
  qualityPreset: 'high',
  shadows: true,
  hdrReflections: true,
  bloom: false,
  atmosphere: 'sunset',
  violence: GORE_LEVELS[0],
  muted: false,
  volume: 0.85,
  engineVolume: 0.85,
  sfxVolume: 0.8,
  screamVolume: 0.5,
  musicVolume: 0.45,
  clips: 'auto',
  drivingAssist: 0.6,
  autoGas: false,
  autoOptimize: true,
  renderScale: 1.0,
  showFps: false,
  autoFullscreen: true,
};

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function num(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

export function sanitizeSettings(p: Record<string, unknown>, base: GameSettings = DEFAULT_SETTINGS): GameSettings {
  const rawPreset = p.qualityPreset === 'ultra' ? 'high' : p.qualityPreset;
  return {
    cameraMode: pick(p.cameraMode, ['isometric', 'chase', 'cockpit'] as const, base.cameraMode),
    controlLayout: pick(p.controlLayout, ['right-handed', 'left-handed', 'split'] as const, base.controlLayout),
    touchControls: pick(p.touchControls, ['auto', 'on', 'off'] as const, base.touchControls),
    buttonScale: num(p.buttonScale, 0.75, 1.5, base.buttonScale),
    bottomOffset: num(p.bottomOffset, 8, 84, base.bottomOffset),
    buttonOpacity: num(p.buttonOpacity, 0.35, 1, base.buttonOpacity),
    qualityPreset: pick(rawPreset, ['low', 'medium', 'high'] as const, base.qualityPreset),
    shadows: typeof p.shadows === 'boolean' ? p.shadows : base.shadows,
    hdrReflections: typeof p.hdrReflections === 'boolean' ? p.hdrReflections : base.hdrReflections,
    bloom: typeof p.bloom === 'boolean' ? p.bloom : base.bloom,
    atmosphere: pick(p.atmosphere, ['sunset', 'neon', 'rain', 'fog'] as const, base.atmosphere),
    violence: pick(p.violence, GORE_LEVELS, base.violence),
    muted: typeof p.muted === 'boolean' ? p.muted : base.muted,
    volume: num(p.volume, 0, 1, base.volume),
    engineVolume: num(p.engineVolume, 0, 1, base.engineVolume),
    sfxVolume: num(p.sfxVolume, 0, 1, base.sfxVolume),
    screamVolume: num(p.screamVolume, 0, 1, base.screamVolume),
    musicVolume: num(p.musicVolume, 0, 1, base.musicVolume),
    clips: pick(p.clips, ['auto', 'on', 'off'] as const, base.clips),
    drivingAssist: num(p.drivingAssist, 0, 1, base.drivingAssist),
    autoGas: typeof p.autoGas === 'boolean' ? p.autoGas : base.autoGas,
    autoOptimize: typeof p.autoOptimize === 'boolean' ? p.autoOptimize : base.autoOptimize,
    renderScale: num(p.renderScale, 0.5, 1.0, base.renderScale),
    showFps: typeof p.showFps === 'boolean' ? p.showFps : base.showFps,
    autoFullscreen: typeof p.autoFullscreen === 'boolean' ? p.autoFullscreen : base.autoFullscreen,
  };
}

export function loadSettings(): GameSettings {
  const preset = detectDefaultPreset();
  const touch = isTouchDevice();
  const base: GameSettings = {
    ...DEFAULT_SETTINGS,
    ...applyQualityPreset(preset),
    autoGas: touch,
    renderScale: touch ? 0.85 : 1.0,
    buttonScale: touch ? 1.1 : DEFAULT_SETTINGS.buttonScale,
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return sanitizeSettings(JSON.parse(raw), base);
    const old = localStorage.getItem('stack_drift_settings_v7');
    if (old) return { ...sanitizeSettings(JSON.parse(old), base), autoGas: touch, autoOptimize: true };
  } catch {
    // ignore storage errors
  }
  return base;
}

export function saveSettings(s: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

/** Applying a preset also flips the dependent toggles to sensible values. */
export function applyQualityPreset(preset: QualityPreset): Partial<GameSettings> {
  return {
    qualityPreset: preset,
    shadows: preset !== 'low',
    hdrReflections: preset !== 'low',
    bloom: false,
    renderScale: preset === 'low' ? 0.85 : preset === 'medium' ? 0.95 : 1.0,
  };
}

export function nextCameraMode(current: CameraMode): CameraMode {
  if (current === 'chase') return 'cockpit';
  if (current === 'cockpit') return 'isometric';
  return 'chase';
}
