export type CameraMode = 'isometric' | 'chase' | 'cockpit';
export type ControlLayout = 'right-handed' | 'left-handed' | 'split';
export type PixelQuality = 'retro' | 'high' | 'ultra';
export type GraphicsStyle = 'pixel' | 'realistic';
export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra';
export type Atmosphere = 'sunset' | 'neon' | 'rain' | 'fog';
export type ViolenceLevel = 'extreme' | 'high' | 'arcade' | 'clean';

export interface GameSettings {
  graphicsStyle: GraphicsStyle;
  cameraMode: CameraMode;
  controlLayout: ControlLayout;
  buttonScale: number; // 0.8 | 1.0 | 1.2 | 1.4
  bottomOffset: number; // 10..72 px
  buttonOpacity: number; // 0.45..0.95
  pixelQuality: PixelQuality;
  qualityPreset: QualityPreset;
  shadows: boolean;
  hdrReflections: boolean;
  bloom: boolean;
  atmosphere: Atmosphere;
  violence: ViolenceLevel;
  muted: boolean;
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
}

/** Per-preset rendering budget. Everything heavy in the engine reads from here. */
export interface QualityProfile {
  /** Max device-pixel-ratio used for the realistic renderer. */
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
    dpr: 0.85,
    gridRadius: 1,
    shadowMapSize: 0,
    softShadows: false,
    particleLimit: 120,
    envMapIntensity: 0.8,
    msaa: 0,
    rainDrops: 500,
    animDistance: 260,
    fogScale: 0.75,
  },
  medium: {
    dpr: 1.0,
    gridRadius: 1,
    shadowMapSize: 1024,
    softShadows: false,
    particleLimit: 180,
    envMapIntensity: 1.0,
    msaa: 0,
    rainDrops: 900,
    animDistance: 340,
    fogScale: 0.85,
  },
  high: {
    dpr: 1.25,
    gridRadius: 2,
    shadowMapSize: 1024,
    softShadows: true,
    particleLimit: 240,
    envMapIntensity: 1.2,
    msaa: 4,
    rainDrops: 1400,
    animDistance: 460,
    fogScale: 1.0,
  },
  ultra: {
    dpr: 1.5,
    gridRadius: 2,
    shadowMapSize: 2048,
    softShadows: true,
    particleLimit: 320,
    envMapIntensity: 1.4,
    msaa: 4,
    rainDrops: 2200,
    animDistance: 560,
    fogScale: 1.1,
  },
};

const SETTINGS_KEY = 'stack_drift_settings_v7';

function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
}

function detectDefaultPreset(): QualityPreset {
  if (typeof window === 'undefined') return 'high';
  const coarse = isTouchDevice();
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  if (coarse && (small || cores <= 4)) return 'low';
  if (coarse || cores <= 4) return 'medium';
  return 'high';
}

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsStyle: 'realistic',
  cameraMode: 'chase',
  controlLayout: 'right-handed',
  buttonScale: 1.0,
  bottomOffset: 22,
  buttonOpacity: 0.78,
  pixelQuality: 'high',
  qualityPreset: 'high',
  shadows: true,
  hdrReflections: true,
  bloom: true,
  atmosphere: 'neon',
  violence: 'extreme',
  muted: false,
  drivingAssist: 0.6,
  autoGas: false,
  autoOptimize: true,
  renderScale: 1.0,
  showFps: false,
};

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function num(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && value >= min && value <= max ? value : fallback;
}

export function sanitizeSettings(p: Record<string, unknown>, base: GameSettings = DEFAULT_SETTINGS): GameSettings {
  return {
    graphicsStyle: pick(p.graphicsStyle, ['pixel', 'realistic'] as const, base.graphicsStyle),
    cameraMode: pick(p.cameraMode, ['isometric', 'chase', 'cockpit'] as const, base.cameraMode),
    controlLayout: pick(p.controlLayout, ['right-handed', 'left-handed', 'split'] as const, base.controlLayout),
    buttonScale: num(p.buttonScale, 0.75, 1.5, base.buttonScale),
    bottomOffset: num(p.bottomOffset, 8, 84, base.bottomOffset),
    buttonOpacity: num(p.buttonOpacity, 0.35, 1, base.buttonOpacity),
    pixelQuality: pick(p.pixelQuality, ['retro', 'high', 'ultra'] as const, base.pixelQuality),
    qualityPreset: pick(p.qualityPreset, ['low', 'medium', 'high', 'ultra'] as const, base.qualityPreset),
    shadows: typeof p.shadows === 'boolean' ? p.shadows : base.shadows,
    hdrReflections: typeof p.hdrReflections === 'boolean' ? p.hdrReflections : base.hdrReflections,
    bloom: typeof p.bloom === 'boolean' ? p.bloom : base.bloom,
    atmosphere: pick(p.atmosphere, ['sunset', 'neon', 'rain', 'fog'] as const, base.atmosphere),
    violence: pick(p.violence, ['extreme', 'high', 'arcade', 'clean'] as const, base.violence),
    muted: typeof p.muted === 'boolean' ? p.muted : base.muted,
    drivingAssist: num(p.drivingAssist, 0, 1, base.drivingAssist),
    autoGas: typeof p.autoGas === 'boolean' ? p.autoGas : base.autoGas,
    autoOptimize: typeof p.autoOptimize === 'boolean' ? p.autoOptimize : base.autoOptimize,
    renderScale: num(p.renderScale, 0.5, 1.0, base.renderScale),
    showFps: typeof p.showFps === 'boolean' ? p.showFps : base.showFps,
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
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return sanitizeSettings(JSON.parse(raw), base);
    const old = localStorage.getItem('stack_drift_settings_v6');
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
    bloom: preset === 'high' || preset === 'ultra',
    renderScale: preset === 'low' ? 0.75 : preset === 'medium' ? 0.9 : 1.0,
  };
}

export const CAMERA_LABELS: Record<CameraMode, string> = {
  isometric: '2.5D KLASİK',
  chase: 'TAKİP 3B',
  cockpit: 'KOKPİT',
};

export const QUALITY_LABELS: Record<QualityPreset, string> = {
  low: 'Düşük',
  medium: 'Orta',
  high: 'Yüksek',
  ultra: 'Ultra',
};

export const ATMOSPHERE_LABELS: Record<Atmosphere, string> = {
  sunset: 'Gün Batımı',
  neon: 'Neon Gece',
  rain: 'Yağmurlu Gece',
  fog: 'Sisli Karanlık',
};

export const VIOLENCE_LABELS: Record<ViolenceLevel, string> = {
  extreme: 'ULTRA VAHŞET',
  high: 'Kanlı',
  arcade: 'Klasik Arcade',
  clean: 'Hafif / Temiz',
};

export function nextCameraMode(current: CameraMode): CameraMode {
  if (current === 'isometric') return 'chase';
  if (current === 'chase') return 'cockpit';
  return 'isometric';
}
