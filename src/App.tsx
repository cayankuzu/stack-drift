import { CSSProperties, ReactElement, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudFog,
  CloudRain,
  Coins,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Navigation,
  OctagonAlert,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Share2,
  Shield,
  Star,
  Sunset,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { CarPreview } from './components/CarPreview';
import { CockpitOverlay } from './components/CockpitOverlay';
import { DriverFace, DriverFacePreview } from './components/DriverFace';
import { ScreenGoreOverlay } from './components/ScreenGoreOverlay';
import { SettingsModal } from './components/SettingsModal';
import { CARS, CarId, CarSpec } from './game/cars';
import { DriverId, DRIVERS, getDriverById } from './game/drivers';
import { EMPTY_INPUT, HudSnapshot, RunResult, StackDriftEngine } from './game/engine';
import {
  Atmosphere,
  ATMOSPHERE_LABELS,
  CAMERA_LABELS,
  GameSettings,
  isTouchDevice,
  loadSettings,
  nextCameraMode,
  saveSettings,
} from './game/settings';
import { arcadeSound } from './game/sound';
import { canFullscreen, enterImmersive, exitImmersive, isFullscreen, isStandalone, onFullscreenChange } from './game/mobile';
import { BLOCK_SIZE, ROAD_WIDTH } from './game/worldGen';

const SAVE_KEY = 'stack_drift_save_v3';

function formatTime(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

interface SaveData {
  bestScore: number;
  bestSurvival: number;
  totalCoins: number;
  unlockedIds: string[];
  selectedCarId: CarId;
  selectedDriverId: DriverId;
}

const DEFAULT_UNLOCKED = CARS.filter((c) => c.unlockCoins === 0).map((c) => c.id);

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem('stack_drift_save_v2');
    if (raw) {
      const parsed = JSON.parse(raw);
      const validCar = CARS.some((c) => c.id === parsed.selectedCarId) ? (parsed.selectedCarId as CarId) : 'apex-gt';
      const validDriver = DRIVERS.some((d) => d.id === parsed.selectedDriverId) ? (parsed.selectedDriverId as DriverId) : 'butcher';
      const unlocked = Array.isArray(parsed.unlockedIds)
        ? Array.from(new Set([...DEFAULT_UNLOCKED, ...parsed.unlockedIds]))
        : DEFAULT_UNLOCKED;
      return {
        bestScore: Number(parsed.bestScore) || 0,
        bestSurvival: Number(parsed.bestSurvival) || 0,
        totalCoins: Number(parsed.totalCoins) || 0,
        unlockedIds: unlocked,
        selectedCarId: validCar,
        selectedDriverId: validDriver,
      };
    }
  } catch {
    // ignore
  }
  return {
    bestScore: 0,
    bestSurvival: 0,
    totalCoins: 0,
    unlockedIds: DEFAULT_UNLOCKED,
    selectedCarId: 'apex-gt',
    selectedDriverId: 'butcher',
  };
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  face: null,
  evade: 0,
  searching: false,
  paused: false,
  score: 0,
  coins: 0,
  hp: 110,
  maxHp: 110,
  nitro: 65,
  nitroActive: false,
  combo: 1,
  comboTimer: 0,
  wantedStars: 0,
  wreckedPolice: 0,
  splats: 0,
  checkpoints: 0,
  survivalSec: 0,
  driftPts: 0,
  driftAngle: 0,
  speedKmh: 0,
  rpm: 0,
  gear: 0,
  braking: false,
  airborne: false,
  steerVisual: 0,
  splatterAlpha: 0,
  screenSplatters: [],
  checkpointDistM: 120,
  checkpointRelAngle: 0,
  districtName: 'MERKEZ GÖKDELENLER',
  lastEvent: null,
  driverSpeech: null,
  hitFlash: 0,
  cameraMode: 'chase',
  realInterior: false,
  heading: 0,
  px: 0,
  py: 0,
  radar: [],
  violence: 'extreme',
  fps: 60,
  effectiveScale: 100,
};

const ATMOS_ICONS: Record<Atmosphere, ReactElement> = {
  sunset: <Sunset size={13} />,
  neon: <Moon size={13} />,
  rain: <CloudRain size={13} />,
  fog: <CloudFog size={13} />,
};

const RADAR_R = 56;
const RADAR_RANGE = 700;

function Radar({ hud }: { hud: HudSnapshot }) {
  const s = RADAR_R / RADAR_RANGE;
  const headingUp = hud.cameraMode !== 'isometric';
  const rotDeg = headingUp ? ((-Math.PI / 2 - hud.heading) * 180) / Math.PI : 0;
  const roads: ReactElement[] = [];
  const k0x = Math.floor((hud.px - RADAR_RANGE) / BLOCK_SIZE);
  const k1x = Math.ceil((hud.px + RADAR_RANGE) / BLOCK_SIZE);
  for (let k = k0x; k <= k1x; k++) {
    const x = (k * BLOCK_SIZE - hud.px) * s;
    roads.push(<rect key={`vx${k}`} x={x - (ROAD_WIDTH * s) / 2} y={-RADAR_R * 1.5} width={ROAD_WIDTH * s} height={RADAR_R * 3} />);
  }
  const k0y = Math.floor((hud.py - RADAR_RANGE) / BLOCK_SIZE);
  const k1y = Math.ceil((hud.py + RADAR_RANGE) / BLOCK_SIZE);
  for (let k = k0y; k <= k1y; k++) {
    const y = (k * BLOCK_SIZE - hud.py) * s;
    roads.push(<rect key={`hy${k}`} x={-RADAR_R * 1.5} y={y - (ROAD_WIDTH * s) / 2} width={RADAR_R * 3} height={ROAD_WIDTH * s} />);
  }
  const clampR = RADAR_R - 5;
  return (
    <div className="radar" aria-label="Radar">
      <svg viewBox={`${-RADAR_R} ${-RADAR_R} ${RADAR_R * 2} ${RADAR_R * 2}`}>
        <defs>
          <clipPath id="radar-clip">
            <circle r={RADAR_R - 1} />
          </clipPath>
        </defs>
        <g clipPath="url(#radar-clip)">
          <circle r={RADAR_R} className="radar-bg" />
          <g transform={`rotate(${rotDeg.toFixed(1)})`}>
            <g className="radar-roads">{roads}</g>
            {hud.radar.map((b, i) => {
              let x = b.x * s;
              let y = b.y * s;
              const d = Math.hypot(x, y);
              if (d > clampR) {
                x = (x / d) * clampR;
                y = (y / d) * clampR;
              }
              if (b.kind === 'checkpoint')
                return (
                  <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
                    <circle r={5.5} className="blip-cp-ring" />
                    <circle r={3} className="blip-cp" />
                  </g>
                );
              if (b.kind === 'medkit')
                return (
                  <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
                    <circle r={4.4} className="blip-med-glow" />
                    <path d="M-2.7 -0.9 H-0.9 V-2.7 H0.9 V-0.9 H2.7 V0.9 H0.9 V2.7 H-0.9 V0.9 H-2.7 Z" className="blip-med" />
                  </g>
                );
              return <circle key={i} cx={x} cy={y} r={b.kind === 'swat' ? 3.8 : 3} className={`blip-cop ${i % 2 ? 'alt' : ''}`} />;
            })}
          </g>
          <g transform={headingUp ? undefined : `rotate(${((hud.heading + Math.PI / 2) * 180) / Math.PI})`}>
            <path d="M0 -6.5 L4.5 4.5 L0 2.2 L-4.5 4.5 Z" className="radar-player" />
          </g>
        </g>
        <circle r={RADAR_R - 1} className="radar-rim" />
      </svg>
    </div>
  );
}

function Speedometer({ hud, accent }: { hud: HudSnapshot; accent: string }) {
  const arc = 0.75;
  const C = 2 * Math.PI * 46;
  const rpmLen = C * arc * hud.rpm;
  return (
    <div className={`speedo ${hud.nitroActive ? 'is-nitro' : ''}`}>
      <svg viewBox="0 0 120 120" className="speedo-ring">
        <circle cx="60" cy="60" r="46" className="speedo-track" strokeDasharray={`${C * arc} ${C}`} transform="rotate(135 60 60)" />
        <circle
          cx="60"
          cy="60"
          r="46"
          className={`speedo-rpm ${hud.rpm > 0.86 ? 'is-red' : ''}`}
          style={{ stroke: hud.rpm > 0.86 ? undefined : accent }}
          strokeDasharray={`${rpmLen} ${C}`}
          transform="rotate(135 60 60)"
        />
      </svg>
      <div className="speedo-core">
        <strong>{hud.speedKmh}</strong>
        <span>KM/S</span>
        <em className="speedo-gear">{hud.gear > 0 ? hud.gear : hud.gear < 0 ? 'R' : 'N'}</em>
      </div>
      <div className="speedo-nitro">
        <Zap size={11} />
        <div className="speedo-nitro-track">
          <div className="speedo-nitro-fill" style={{ width: `${hud.nitro}%` }} />
        </div>
      </div>
    </div>
  );
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StackDriftEngine | null>(null);
  const steerClusterRef = useRef<HTMLDivElement | null>(null);

  const [save, setSave] = useState<SaveData>(loadSave);
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [driverPickerOpen, setDriverPickerOpen] = useState(false);
  const [carPickerOpen, setCarPickerOpen] = useState(false);
  const [loading, setLoading] = useState<{ p: number; done: boolean }>({ p: 0, done: false });
  const [eventBanner, setEventBanner] = useState<HudSnapshot['lastEvent']>(null);
  const [activeSpeech, setActiveSpeech] = useState<HudSnapshot['driverSpeech']>(null);
  const [lastRun, setLastRun] = useState<(RunResult & { isNewBest: boolean; isNewBestTime: boolean }) | null>(null);
  const [copied, setCopied] = useState(false);
  const [hasTouch] = useState(() => isTouchDevice());
  const [qaMode] = useState(() => typeof window !== 'undefined' && window.location.search.includes('qa=1'));
  const [fullscreen, setFullscreen] = useState(() => isFullscreen());
  const [fsSupported] = useState(() => canFullscreen() && !isStandalone());
  const [portrait, setPortrait] = useState(() => typeof window !== 'undefined' && window.innerHeight > window.innerWidth);

  // Track fullscreen + orientation (phones must be played in landscape)
  useEffect(() => {
    const offFs = onFullscreenChange(() => setFullscreen(isFullscreen()));
    const onOrient = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', onOrient);
    window.addEventListener('orientationchange', onOrient);
    return () => {
      offFs();
      window.removeEventListener('resize', onOrient);
      window.removeEventListener('orientationchange', onOrient);
    };
  }, []);
  const toggleFullscreen = () => {
    if (isFullscreen()) void exitImmersive();
    else void enterImmersive();
  };

  const saveRef = useRef(save);
  saveRef.current = save;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const selectedCar = CARS.find((c) => c.id === save.selectedCarId) ?? CARS[0];
  const selectedCarRef = useRef(selectedCar);
  selectedCarRef.current = selectedCar;
  const selectedDriver = getDriverById(save.selectedDriverId);

  const updateSettings = (patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  };

  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {
      // ignore
    }
  }, [save]);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setDriver(save.selectedDriverId);
  }, [save.selectedDriverId]);

  // Unlock WebAudio & start decoding all 66 real .mp3 buffers on the very first user gesture anywhere
  useEffect(() => {
    arcadeSound.preload();
    const unlockOnce = () => arcadeSound.unlock();
    window.addEventListener('pointerdown', unlockOnce, { once: true, capture: true });
    window.addEventListener('keydown', unlockOnce, { once: true, capture: true });
    window.addEventListener('touchstart', unlockOnce, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce, { capture: true });
      window.removeEventListener('keydown', unlockOnce, { capture: true });
      window.removeEventListener('touchstart', unlockOnce, { capture: true });
    };
  }, []);

  const rotateBlock = hasTouch && portrait;
  // Pause run when Settings, Driver Picker, In-Game Car Picker is open, or a phone is held upright
  useEffect(() => {
    if (hud.phase === 'playing') engineRef.current?.setPaused(settingsOpen || driverPickerOpen || carPickerOpen || rotateBlock);
  }, [settingsOpen, driverPickerOpen, carPickerOpen, hud.phase, rotateBlock]);

  // Brief arcade event banner
  useEffect(() => {
    if (!hud.lastEvent) return;
    setEventBanner(hud.lastEvent);
    const id = hud.lastEvent.id;
    const t = window.setTimeout(() => setEventBanner((cur) => (cur?.id === id ? null : cur)), 1450);
    return () => window.clearTimeout(t);
  }, [hud.lastEvent?.id]);

  // Live horror driver speech subtitle directly underneath the pixel portrait
  useEffect(() => {
    if (hud.phase !== 'playing') {
      setActiveSpeech(null);
      return;
    }
    if (!hud.driverSpeech) return;
    setActiveSpeech(hud.driverSpeech);
    const id = hud.driverSpeech.id;
    const ms = Math.max(1850, Math.min(4200, Math.round(hud.driverSpeech.duration * 1000)));
    const t = window.setTimeout(() => setActiveSpeech((cur) => (cur?.id === id ? null : cur)), ms);
    return () => window.clearTimeout(t);
  }, [hud.driverSpeech?.id, hud.phase]);

  // Mount WebGL Realistic PBR engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new StackDriftEngine(
      canvas,
      (snap) => setHud(snap),
      (final) => {
        const prev = saveRef.current;
        setLastRun({ ...final, isNewBest: final.score > prev.bestScore, isNewBestTime: final.survivalSec > prev.bestSurvival });
        setSave((s) => ({
          ...s,
          bestScore: Math.max(s.bestScore, final.score),
          bestSurvival: Math.max(s.bestSurvival, final.survivalSec),
          totalCoins: s.totalCoins + final.coins,
        }));
      },
      settingsRef.current,
      (p, done) => setLoading({ p, done })
    );
    engine.setCar(selectedCarRef.current);
    engine.setDriver(saveRef.current.selectedDriverId);
    engine.startLoop();
    engineRef.current = engine;
    if (import.meta.env.DEV) (window as unknown as { __engine?: StackDriftEngine }).__engine = engine;
    const onResize = () => engine.updateResolution();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.stopLoop();
      engineRef.current = null;
    };
  }, []);

  const goImmersive = () => {
    const s = settingsRef.current;
    const touchUi = s.touchControls === 'on' || (s.touchControls === 'auto' && hasTouch);
    if (touchUi && s.autoFullscreen) void enterImmersive();
  };

  const handleStart = () => {
    if (!loading.done) return;
    goImmersive();
    arcadeSound.unlock();
    setLastRun(null);
    setSettingsOpen(false);
    setDriverPickerOpen(false);
    setCarPickerOpen(false);
    engineRef.current?.setDriver(saveRef.current.selectedDriverId);
    engineRef.current?.startRun(selectedCarRef.current);
  };
  const handleStartRef = useRef(handleStart);
  handleStartRef.current = handleStart;

  const handleReset = () => {
    if (!loading.done) return;
    arcadeSound.unlock();
    setLastRun(null);
    setSettingsOpen(false);
    setDriverPickerOpen(false);
    setCarPickerOpen(false);
    engineRef.current?.setDriver(saveRef.current.selectedDriverId);
    engineRef.current?.startRun(selectedCarRef.current);
  };

  const handleOpenGarage = () => {
    setSettingsOpen(false);
    setDriverPickerOpen(false);
    setCarPickerOpen(false);
    setLastRun(null);
    engineRef.current?.returnToMenu();
  };

  // Keyboard: WASD/Arrows drive · Space drift · Shift/N nitro · C camera · R reset · Esc/P settings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (carPickerOpen) setCarPickerOpen(false);
        else if (driverPickerOpen) setDriverPickerOpen(false);
        else if (hud.phase === 'playing') setSettingsOpen((o) => !o);
        else if (settingsOpen) setSettingsOpen(false);
        return;
      }
      if (settingsOpen || driverPickerOpen || carPickerOpen) return;
      if (e.code === 'KeyC') {
        updateSettings({ cameraMode: nextCameraMode(settingsRef.current.cameraMode) });
        return;
      }
      if (e.code === 'KeyR' && hud.phase === 'playing' && !e.repeat) {
        handleStartRef.current();
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') eng.input.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') eng.input.right = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') eng.input.throttle = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') eng.input.brake = true;
      if (e.code.startsWith('Arrow')) e.preventDefault();
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyN') eng.input.nitro = true;
      if (e.code === 'Space') {
        e.preventDefault();
        if (hud.phase === 'playing') eng.input.handbrake = true;
        else if (!e.repeat) handleStartRef.current();
      }
      if (e.code === 'Enter' && hud.phase !== 'playing' && !e.repeat) handleStartRef.current();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') eng.input.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') eng.input.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') eng.input.throttle = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') eng.input.brake = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyN') eng.input.nitro = false;
      if (e.code === 'Space') eng.input.handbrake = false;
    };
    const onBlur = () => {
      const eng = engineRef.current;
      if (eng) eng.input = { ...EMPTY_INPUT };
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [hud.phase, settingsOpen, driverPickerOpen, carPickerOpen]);

  const handleSelectCar = (car: CarSpec, closeInGamePicker = false) => {
    const isUnlocked = save.unlockedIds.includes(car.id) || car.unlockCoins === 0;
    if (isUnlocked) {
      setSave((s) => ({ ...s, selectedCarId: car.id }));
      engineRef.current?.setCar(car);
      if (closeInGamePicker) setCarPickerOpen(false);
      return;
    }
    if (save.totalCoins >= car.unlockCoins) {
      setSave((s) => ({
        ...s,
        totalCoins: s.totalCoins - car.unlockCoins,
        unlockedIds: [...s.unlockedIds, car.id],
        selectedCarId: car.id,
      }));
      engineRef.current?.setCar(car);
      arcadeSound.unlock();
      arcadeSound.playCoin(4);
      if (closeInGamePicker) setCarPickerOpen(false);
    }
  };

  const handleSelectDriver = (id: DriverId) => {
    arcadeSound.unlock();
    setSave((s) => ({ ...s, selectedDriverId: id }));
    engineRef.current?.setDriver(id);
    setDriverPickerOpen(false);
  };

  // Proportional analog thumb-slide steering
  const clusterPointerId = useRef<number | null>(null);
  const updateClusterSteer = (clientX: number) => {
    const el = steerClusterRef.current;
    const eng = engineRef.current;
    if (!el || !eng) return;
    const rect = el.getBoundingClientRect();
    const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const clamped = Math.max(-1, Math.min(1, norm));
    const dead = 0.1;
    const analog = Math.abs(clamped) < dead ? 0 : Math.sign(clamped) * ((Math.abs(clamped) - dead) / (1 - dead));
    eng.input.steerAnalog = analog;
    eng.input.left = analog < -0.05;
    eng.input.right = analog > 0.05;
  };
  const clearClusterSteer = () => {
    clusterPointerId.current = null;
    if (engineRef.current) {
      engineRef.current.input.steerAnalog = 0;
      engineRef.current.input.left = false;
      engineRef.current.input.right = false;
    }
  };

  const handleShare = async () => {
    if (!lastRun) return;
    const text = `STACK DRIFT · Skor: ${lastRun.score.toLocaleString('tr-TR')} | ×${lastRun.maxCombo} | Polis: ${lastRun.wreckedPolice} | Kaos: ${lastRun.splats}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const nitroReady = hud.nitro >= 24 && !hud.nitroActive;
  const arrowDeg = (hud.checkpointRelAngle * 180) / Math.PI;
  const isCockpit = settings.cameraMode === 'cockpit';
  const showTouch = settings.touchControls === 'on' || (settings.touchControls === 'auto' && hasTouch);

  const touchVars = {
    '--btn-scale': settings.buttonScale,
    '--btn-bottom': `${settings.bottomOffset}px`,
    '--btn-opacity': settings.buttonOpacity,
  } as CSSProperties;

  const holdInput = (key: 'throttle' | 'brake' | 'handbrake' | 'nitro', v: boolean) => {
    if (engineRef.current) engineRef.current.input[key] = v;
  };
  const pedalProps = (key: 'throttle' | 'brake' | 'handbrake' | 'nitro') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      holdInput(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      holdInput(key, false);
    },
    onPointerCancel: () => holdInput(key, false),
    onLostPointerCapture: () => holdInput(key, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const renderSteerCluster = () => (
    <div
      ref={steerClusterRef}
      className="steer-cluster"
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        clusterPointerId.current = e.pointerId;
        updateClusterSteer(e.clientX);
      }}
      onPointerMove={(e) => {
        if (clusterPointerId.current === e.pointerId) updateClusterSteer(e.clientX);
      }}
      onPointerUp={(e) => {
        if (clusterPointerId.current === e.pointerId) clearClusterSteer();
      }}
      onPointerCancel={clearClusterSteer}
    >
      <div className={`cluster-half ${hud.steerVisual < -0.2 ? 'is-pressed' : ''}`}>
        <ChevronLeft size={28} />
      </div>
      <div className="cluster-divider" />
      <div className={`cluster-half ${hud.steerVisual > 0.2 ? 'is-pressed' : ''}`}>
        <ChevronRight size={28} />
      </div>
    </div>
  );

  const renderActionCluster = () => (
    <div className={`action-cluster ${settings.autoGas ? 'is-autogas' : 'is-pedals'}`}>
      <button type="button" className="brake-pad hb-pad" aria-label="Drift" {...pedalProps('handbrake')}>
        <OctagonAlert size={15} />
        <span>DRİFT</span>
      </button>
      <button
        type="button"
        className={`nitro-pad ${nitroReady ? 'is-ready' : ''} ${hud.nitroActive ? 'is-firing' : ''}`}
        aria-label="Nitro"
        {...pedalProps('nitro')}
      >
        <Zap size={16} />
        <span>{hud.nitroActive ? 'NİTRO' : `%${hud.nitro}`}</span>
        <div className="nitro-fill-bar" style={{ width: `${hud.nitro}%` }} />
      </button>
      <button type="button" className={`brake-pad pedal-brake ${hud.braking ? 'is-on' : ''}`} aria-label="Fren" {...pedalProps('brake')}>
        <span>FREN</span>
        <em>{hud.gear < 0 ? 'R' : '▼'}</em>
      </button>
      {!settings.autoGas && (
        <button type="button" className="gas-pad" aria-label="Gaz" {...pedalProps('throttle')}>
          <span>GAZ</span>
          <em>▲</em>
        </button>
      )}
    </div>
  );

  const splitSteer = (dir: 'left' | 'right') => (
    <button
      type="button"
      className={`split-steer-btn ${(dir === 'left' ? hud.steerVisual < -0.2 : hud.steerVisual > 0.2) ? 'is-pressed' : ''}`}
      aria-label={dir === 'left' ? 'Sol' : 'Sağ'}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (engineRef.current) engineRef.current.input[dir] = true;
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        if (engineRef.current) engineRef.current.input[dir] = false;
      }}
      onPointerLeave={() => {
        if (engineRef.current) engineRef.current.input[dir] = false;
      }}
      onPointerCancel={() => {
        if (engineRef.current) engineRef.current.input[dir] = false;
      }}
    >
      {dir === 'left' ? <ChevronLeft size={28} /> : <ChevronRight size={28} />}
    </button>
  );

  return (
    <div className={`game-viewport atmos-${settings.atmosphere} ${showTouch ? 'has-touch' : ''}`}>
      <canvas ref={canvasRef} className="game-canvas is-realistic" />

      {/* LOADING */}
      {!loading.done && (
        <div className="loading-screen">
          <div className="loading-inner">
            <h1 className="loading-title">STACK DRIFT</h1>
            <div className="loading-track">
              <div className="loading-fill" style={{ width: `${Math.round(loading.p * 100)}%` }} />
            </div>
            <div className="loading-meta">
              <span>Yükleniyor…</span>
              <strong>%{Math.round(loading.p * 100)}</strong>
            </div>
          </div>
        </div>
      )}

      {/* IMPACT DAMAGE CRIMSON FLASH */}
      {hud.phase === 'playing' && hud.hitFlash > 0.02 && (
        <div className="hit-flash-overlay" style={{ opacity: Math.min(0.75, hud.hitFlash * 0.72) }} aria-hidden="true" />
      )}

      {/* HEAVY SCREEN BLOOD + SPLATTERED STICKING ORGANS & SEVERED LIMBS (ALL CAMERA MODES!) */}
      {hud.phase === 'playing' && (
        <ScreenGoreOverlay splatterAlpha={hud.splatterAlpha} items={hud.screenSplatters} violence={hud.violence} />
      )}

      {/* COCKPIT OVERLAY */}
      {hud.phase === 'playing' && isCockpit && (
        <CockpitOverlay
          steerVisual={hud.steerVisual}
          speedKmh={hud.speedKmh}
          rpm={hud.rpm}
          gear={hud.gear}
          hpPct={hpPct}
          nitro={hud.nitro}
          nitroActive={hud.nitroActive}
          splatterAlpha={hud.splatterAlpha}
          accentColor={selectedCar.bodyColor}
          realInterior={hud.realInterior}
        />
      )}

      {/* CLEAN MINIMAL IN-GAME HUD */}
      {hud.phase === 'playing' && (
        <>
          <header className="hud-top clean-hud">
            {/* TOP-LEFT: Compact Score / Combo / Armor / Wanted / Compass */}
            <div className="hud-left">
              <div className="score-line">
                <span className="hud-score">{hud.score.toLocaleString('tr-TR')}</span>
                {hud.combo > 1 && (
                  <span className="combo-badge">
                    ×{hud.combo}
                    <i style={{ width: `${hud.comboTimer * 100}%` }} />
                  </span>
                )}
              </div>

              <div className="hp-box">
                <Shield size={12} />
                <div className="hp-track">
                  <div className={`hp-fill ${hpPct < 30 ? 'is-low' : hpPct < 60 ? 'is-mid' : ''}`} style={{ width: `${hpPct}%` }} />
                </div>
                <span className="hp-num">{hud.hp}</span>
              </div>

              <div className="hud-micro-row">
                {hud.wantedStars > 0 && (
                  <div className={`wanted-row ${hud.searching ? 'is-searching' : ''}`} aria-label={`Aranma ${hud.wantedStars}`}>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        size={12}
                        className={i < hud.wantedStars ? 'star-on' : 'star-off'}
                        fill={i < hud.wantedStars ? '#facc15' : 'none'}
                      />
                    ))}
                    {hud.searching && (
                      <span className="evade-mini">
                        <i style={{ width: `${Math.round(hud.evade * 100)}%` }} />
                      </span>
                    )}
                  </div>
                )}
                <div className="compass-pill">
                  <span className="compass-arrow" style={{ transform: `rotate(${arrowDeg.toFixed(0)}deg)` }}>
                    <Navigation size={11} fill="#22d3ee" />
                  </span>
                  <span>{hud.checkpointDistM}m</span>
                </div>
              </div>
            </div>

            {/* TOP-CENTER: Iconic Horrifying Pixel-Art Driver Portrait + Live Speech Subtitle */}
            <div className="hud-center">
              <button
                type="button"
                className="driver-face-trigger"
                onClick={() => setDriverPickerOpen((o) => !o)}
                title={`${selectedDriver.name} — Sürücü Değiştir`}
              >
                <DriverFace
                  driverId={save.selectedDriverId}
                  face={hud.face}
                  phase={hud.phase}
                  paused={hud.paused}
                  speedKmh={hud.speedKmh}
                  driftAngle={hud.driftAngle}
                  airborne={hud.airborne}
                  nitroActive={hud.nitroActive}
                  braking={hud.braking}
                  wantedStars={hud.wantedStars}
                  hp={hud.hp}
                  maxHp={hud.maxHp}
                  violence={hud.violence}
                  talking={Boolean(activeSpeech)}
                />
              </button>
              {activeSpeech && (
                <div key={activeSpeech.id} className="driver-subtitle" role="status" aria-live="polite">
                  “{activeSpeech.text}”
                </div>
              )}
            </div>

            {/* TOP-RIGHT: Live Selected Car Preview Pill + Compact Icon Controls */}
            <div className="hud-right">
              <button
                type="button"
                className={`hud-car-preview-btn ${carPickerOpen ? 'is-active-icon' : ''}`}
                onClick={() => {
                  setDriverPickerOpen(false);
                  setCarPickerOpen((o) => !o);
                }}
                aria-label={`Araç Değiştir (${selectedCar.name})`}
                title={`${selectedCar.name} — Araç Değiştir (Oyun Bozulmadan)`}
              >
                <CarPreview car={selectedCar} size="mini" />
              </button>
              <button
                type="button"
                className="hud-icon-btn"
                onClick={() => updateSettings({ cameraMode: nextCameraMode(settings.cameraMode) })}
                aria-label="Kamera"
                title={`Kamera: ${CAMERA_LABELS[settings.cameraMode]} (C)`}
              >
                <Camera size={15} />
              </button>
              <button
                type="button"
                className="hud-icon-btn"
                onClick={() => updateSettings({ muted: !settings.muted })}
                aria-label="Ses"
                title={settings.muted ? 'Sesi Aç' : 'Sesi Kapat'}
              >
                {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <button type="button" className="hud-icon-btn" onClick={handleReset} aria-label="Sıfırla" title="Sıfırla (R)">
                <RotateCcw size={14} />
              </button>
              {fsSupported && (
                <button type="button" className="hud-icon-btn" onClick={toggleFullscreen} aria-label="Tam Ekran" title="Tam Ekran">
                  {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
              )}
              <button type="button" className="hud-icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Ayarlar" title="Ayarlar (Esc)">
                <Settings size={15} />
              </button>
            </div>
          </header>

          {/* QUICK IN-GAME 12-CAR HOT-SWAP PICKER WITH LIVE PREVIEWS (NO RESET / NO MENU KICK!) */}
          {carPickerOpen && (
            <div className="driver-popover-backdrop" onClick={() => setCarPickerOpen(false)}>
              <div className="driver-popover car-popover" onClick={(e) => e.stopPropagation()}>
                <div className="car-popover-head">
                  <span>ARAÇ DEĞİŞTİR ({CARS.length})</span>
                  <strong>{selectedCar.name}</strong>
                </div>
                <div className="car-popover-hero">
                  <CarPreview car={selectedCar} size="hero" />
                  <div className="car-popover-hero-info">
                    <strong>{selectedCar.name}</strong>
                    <span>{selectedCar.subtitle}</span>
                    <div className="car-stats">
                      <i style={{ width: `${Math.min(100, ((selectedCar.maxSpeed - 280) / 95) * 100)}%` }} />
                      <i style={{ width: `${Math.min(100, (selectedCar.maxHp / 245) * 100)}%` }} className="is-armor" />
                    </div>
                  </div>
                </div>
                <div className="garage-grid car-popover-grid">
                  {CARS.map((car) => {
                    const unlocked = save.unlockedIds.includes(car.id) || car.unlockCoins === 0;
                    const active = selectedCar.id === car.id;
                    const canBuy = !unlocked && save.totalCoins >= car.unlockCoins;
                    return (
                      <button
                        key={car.id}
                        type="button"
                        className={`car-card ${active ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}`}
                        onClick={() => handleSelectCar(car, true)}
                      >
                        <CarPreview car={car} size="card" />
                        <div className="car-info">
                          <div className="car-head">
                            <strong>{car.name}</strong>
                            {!unlocked && (
                              <span className={`unlock-pill ${canBuy ? 'can-buy' : ''}`}>
                                <Lock size={9} /> {car.unlockCoins}
                              </span>
                            )}
                          </div>
                          <div className="car-stats">
                            <i style={{ width: `${Math.min(100, ((car.maxSpeed - 280) / 95) * 100)}%` }} />
                            <i style={{ width: `${Math.min(100, (car.maxHp / 245) * 100)}%` }} className="is-armor" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* QUICK IN-GAME 6-DRIVER PIXEL PICKER */}
          {driverPickerOpen && (
            <div className="driver-popover-backdrop" onClick={() => setDriverPickerOpen(false)}>
              <div className="driver-popover" onClick={(e) => e.stopPropagation()}>
                <div className="driver-popover-grid">
                  {DRIVERS.map((drv) => {
                    const active = save.selectedDriverId === drv.id;
                    return (
                      <button
                        key={drv.id}
                        type="button"
                        className={`driver-pick-card ${active ? 'is-selected' : ''}`}
                        onClick={() => handleSelectDriver(drv.id)}
                      >
                        <DriverFacePreview driverId={drv.id} active={active} />
                        <span>{drv.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <Radar hud={hud} />
          {settings.showFps && <div className="fps-pill">{hud.fps} FPS</div>}
          {qaMode && (() => {
            const p = (window as unknown as { __stackDriftPerf?: Record<string, number | string> }).__stackDriftPerf;
            const s = (window as unknown as { __sfx?: { state: string; total: number; fetched: number; decoded: number; zeroOscillators: boolean; enginePlaying?: boolean; engineGain?: number; engineRate?: number; activeScreams?: number; maxScreams?: number; screamsCapped?: number; mix?: { master: number; engine: number; sfx: number; scream: number }; playedCounts: Record<string, number> } }).__sfx;
            const played = s?.playedCounts ? Object.entries(s.playedCounts).map(([k, v]) => `${k}:${v}`).join(',') : '';
            const mixStr = s?.mix ? `${s.mix.master}/${s.mix.engine}/${s.mix.sfx}/${s.mix.scream}` : '?';
            return (
              <div
                id="qa-telemetry"
                style={{
                  position: 'fixed', left: 6, top: 96, zIndex: 99, pointerEvents: 'none',
                  background: 'rgba(0,0,0,0.82)', color: '#bef264', font: '700 10px monospace',
                  padding: '4px 6px', borderRadius: 4, maxWidth: 400, wordBreak: 'break-all',
                }}
              >
                {`FPS=${p?.fps ?? hud.fps} DC=${p?.drawCalls ?? '?'} CELLS=${p?.cellsLoaded ?? '?'} MK=${p?.medkitsRadar ?? 0} LIV=${p?.livingVisible ?? '?'}/${p?.livingTotal ?? '?'} BLDG=${p?.buildingsDestroyed ?? 0} LENS3D=${p?.lensGore ?? 0} HP=${hud.hp}/${hud.maxHp} SCORE=${hud.score} SPLATS=${hud.splats} POS=${Math.round(hud.px)},${Math.round(hud.py)} CAR=${selectedCar.id} DRV=${save.selectedDriverId} SFX=${s?.state ?? '?'}:${s?.decoded ?? 0}/${s?.total ?? 0} MIX=${mixStr} ENG=${s?.enginePlaying ? 'ON' : 'OFF'}(g=${s?.engineGain ?? 0},r=${s?.engineRate ?? 0}) SCR=${s?.activeScreams ?? 0}/${s?.maxScreams ?? 2}(cap=${s?.screamsCapped ?? 0}) ZERO_OSC=${s?.zeroOscillators ?? '?'} PLAYED=${played}`}
              </div>
            );
          })()}
          {!isCockpit && <Speedometer hud={hud} accent={selectedCar.bodyColor} />}
          {hpPct < 30 && <div className="damage-vignette" />}
          {hud.airborne && <div className="air-tag">HAVADA!</div>}
          {hud.driftPts > 0 && (
            <div className="drift-meter" aria-live="off">
              <span>DRİFT {hud.driftAngle}°</span>
              <strong>+{hud.driftPts.toLocaleString('tr-TR')}</strong>
            </div>
          )}

          {eventBanner && (
            <div key={eventBanner.id} className={`event-callout tone-${eventBanner.tone}`}>
              {eventBanner.text}
            </div>
          )}

          {showTouch && (
            <div className={`touch-dock layout-${settings.controlLayout}`} style={touchVars}>
              {settings.controlLayout === 'right-handed' && (
                <>
                  {renderSteerCluster()}
                  {renderActionCluster()}
                </>
              )}
              {settings.controlLayout === 'left-handed' && (
                <>
                  {renderActionCluster()}
                  {renderSteerCluster()}
                </>
              )}
              {settings.controlLayout === 'split' && (
                <>
                  {splitSteer('left')}
                  {renderActionCluster()}
                  {splitSteer('right')}
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* CLEAN MENU, 6-DRIVER SELECTOR & 12-CAR GARAGE */}
      {hud.phase === 'menu' && loading.done && !settingsOpen && (
        <div className="overlay-backdrop menu-backdrop">
          <div className="menu-card clean-menu-card">
            <div className="menu-col menu-col-left">
            <div className="menu-top-stats">
              <span className="stat-chip">
                <Trophy size={12} /> {save.bestScore.toLocaleString('tr-TR')}
              </span>
              <span className="stat-chip is-gold">
                <Coins size={12} /> {save.totalCoins}
              </span>
              <div className="menu-icon-group">
                <button type="button" className="hud-icon-btn" onClick={() => updateSettings({ muted: !settings.muted })} aria-label="Ses">
                  {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                {fsSupported && (
                  <button type="button" className="hud-icon-btn" onClick={toggleFullscreen} aria-label="Tam Ekran">
                    {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                  </button>
                )}
                <button type="button" className="hud-icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Ayarlar">
                  <Settings size={15} />
                </button>
              </div>
            </div>

            <div className="title-block compact-title">
              <h1>STACK DRIFT</h1>
            </div>

            {/* 6 HORROR PIXEL DRIVERS */}
            <div className="menu-section">
              <div className="section-head">
                <span>SÜRÜCÜ</span>
                <strong>{selectedDriver.name}</strong>
              </div>
              <div className="driver-strip">
                {DRIVERS.map((drv) => {
                  const active = save.selectedDriverId === drv.id;
                  return (
                    <button
                      key={drv.id}
                      type="button"
                      className={`driver-mini-btn ${active ? 'is-selected' : ''}`}
                      onClick={() => handleSelectDriver(drv.id)}
                      title={drv.name}
                    >
                      <DriverFacePreview driverId={drv.id} active={active} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* QUICK ATMOSPHERE CHIPS */}
            <div className="quick-atmos-row">
              {(['sunset', 'neon', 'rain', 'fog'] as Atmosphere[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  className={`quick-cam-chip ${settings.atmosphere === a ? 'is-active' : ''}`}
                  onClick={() => updateSettings({ atmosphere: a })}
                >
                  {ATMOS_ICONS[a]} {ATMOSPHERE_LABELS[a]}
                </button>
              ))}
            </div>

            </div>
            <div className="menu-col menu-col-right">
            {/* 12 REALISTIC 3D CARS */}
            <div className="menu-section">
              <div className="section-head">
                <span>GARAJ ({CARS.length})</span>
                <strong>{selectedCar.name}</strong>
              </div>
              <div className="garage-grid scrollable-garage">
                {CARS.map((car) => {
                  const unlocked = save.unlockedIds.includes(car.id) || car.unlockCoins === 0;
                  const active = selectedCar.id === car.id;
                  const canBuy = !unlocked && save.totalCoins >= car.unlockCoins;
                  return (
                    <button
                      key={car.id}
                      type="button"
                      className={`car-card ${active ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}`}
                      onClick={() => handleSelectCar(car)}
                    >
                      <CarPreview car={car} size="card" />
                      <div className="car-info">
                        <div className="car-head">
                          <strong>{car.name}</strong>
                          {!unlocked && (
                            <span className={`unlock-pill ${canBuy ? 'can-buy' : ''}`}>
                              <Lock size={9} /> {car.unlockCoins}
                            </span>
                          )}
                        </div>
                        <div className="car-stats">
                          <i style={{ width: `${Math.min(100, ((car.maxSpeed - 280) / 95) * 100)}%` }} />
                          <i style={{ width: `${Math.min(100, (car.maxHp / 245) * 100)}%` }} className="is-armor" />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="menu-cta-row">
              <button type="button" className="btn-play flex-1" onClick={handleStart}>
                <Play size={18} fill="currentColor" />
                OYNA
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER */}
      {hud.phase === 'gameover' && lastRun && !settingsOpen && (
        <div className="overlay-backdrop">
          <div className="menu-card gameover-card">
            {lastRun.isNewBest && <div className="new-best-pill">YENİ REKOR!</div>}
            <h2>ARAÇ PARÇALANDI</h2>
            <div className="final-score">{lastRun.score.toLocaleString('tr-TR')}</div>
            <div className="summary-grid">
              <div className="sum-box">
                <span>Altın</span>
                <strong>+{lastRun.coins}</strong>
              </div>
              <div className="sum-box">
                <span>Polis</span>
                <strong>{lastRun.wreckedPolice}</strong>
              </div>
              <div className="sum-box">
                <span>Kaos</span>
                <strong>{lastRun.splats}</strong>
              </div>
              <div className="sum-box">
                <span>Hedef</span>
                <strong>{lastRun.checkpoints}</strong>
              </div>
              <div className="sum-box">
                <span>Kombo</span>
                <strong>×{lastRun.maxCombo}</strong>
              </div>
              <div className={`sum-box ${lastRun.isNewBestTime ? 'is-best' : ''}`}>
                <span>Süre</span>
                <strong>{formatTime(lastRun.survivalSec)}</strong>
              </div>
            </div>
            <div className="gameover-actions">
              <button type="button" className="btn-play" onClick={handleStart}>
                <RotateCcw size={17} />
                TEKRAR OYNA
              </button>
              <div className="gameover-secondary-row">
                <button type="button" className="btn-secondary flex-1" onClick={handleShare}>
                  {copied ? <Check size={15} /> : <Share2 size={15} />}
                  {copied ? 'Kopyalandı' : 'Paylaş'}
                </button>
                <button type="button" className="btn-secondary flex-1" onClick={handleOpenGarage}>
                  Garaj
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {rotateBlock && (
        <div className="rotate-overlay" role="dialog" aria-label="Telefonu yatay çevir">
          <div className="rotate-phone" aria-hidden="true">
            <RotateCw size={34} />
          </div>
          <strong>TELEFONU YATAY ÇEVİR</strong>
          <span>STACK DRIFT yatay ekranda oynanır.</span>
          {fsSupported && (
            <button type="button" className="btn-play rotate-btn" onClick={() => void enterImmersive()}>
              <Maximize2 size={16} /> TAM EKRAN + YATAY
            </button>
          )}
        </div>
      )}

      {settingsOpen && <SettingsModal settings={settings} onChange={updateSettings} onClose={() => setSettingsOpen(false)} inGame={hud.phase === 'playing'} />}
    </div>
  );
}

export default App;
