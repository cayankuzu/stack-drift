import { CSSProperties, ReactElement, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Coins,
  Flame,
  Lock,
  Moon,
  Navigation,
  OctagonAlert,
  Play,
  RotateCcw,
  Settings,
  Share2,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sunset,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
  CloudFog,
  Timer,
} from 'lucide-react';
import { CockpitOverlay } from './components/CockpitOverlay';
import { DriverFace } from './components/DriverFace';
import { SettingsModal } from './components/SettingsModal';
import { CARS, CarSpec } from './game/cars';
import { EMPTY_INPUT, HudSnapshot, RunResult, StackDriftEngine } from './game/engine';
import {
  Atmosphere,
  ATMOSPHERE_LABELS,
  CAMERA_LABELS,
  GameSettings,
  loadSettings,
  nextCameraMode,
  saveSettings,
} from './game/settings';
import { arcadeSound } from './game/sound';
import { BLOCK_SIZE, ROAD_WIDTH } from './game/worldGen';

const SAVE_KEY = 'stack_drift_save_v2';

/** 83 → "1:23" */
function formatTime(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

interface SaveData {
  bestScore: number;
  /** Longest run survived (seconds). */
  bestSurvival: number;
  totalCoins: number;
  unlockedIds: string[];
  selectedCarId: CarSpec['id'];
}

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem('stack_drift_save_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        bestScore: Number(parsed.bestScore) || 0,
        bestSurvival: Number(parsed.bestSurvival) || 0,
        totalCoins: Number(parsed.totalCoins) || 0,
        unlockedIds: Array.isArray(parsed.unlockedIds) ? parsed.unlockedIds : ['apex-gt', 'taxi'],
        selectedCarId: parsed.selectedCarId || 'apex-gt',
      };
    }
  } catch {
    // ignore
  }
  return { bestScore: 0, bestSurvival: 0, totalCoins: 0, unlockedIds: ['apex-gt', 'taxi'], selectedCarId: 'apex-gt' };
}

/** Same rule as the .rotate-gate CSS: a touch phone held upright. */
const PORTRAIT_GATE_MQ = '(orientation: portrait) and (pointer: coarse) and (max-width: 820px)';

/** Fullscreen + landscape lock where the browser allows it (Android Chrome); iOS ignores it and relies on the rotate prompt. */
function lockLandscape() {
  if (typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches) return;
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  const lock = () => orientation?.lock?.('landscape').catch(() => undefined);
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) {
    el.requestFullscreen({ navigationUI: 'hide' }).then(lock, () => undefined);
  } else lock();
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  face: null,
  evade: 0,
  searching: false,
  paused: false,
  score: 0,
  coins: 0,
  hp: 100,
  maxHp: 100,
  nitro: 60,
  nitroActive: false,
  combo: 1,
  comboTimer: 0,
  wantedStars: 1,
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
  checkpointDistM: 120,
  checkpointRelAngle: 0,
  districtName: 'MERKEZ GÖKDELENLER',
  lastEvent: null,
  cameraMode: 'chase',
  realInterior: false,
  heading: 0,
  px: 0,
  py: 0,
  radar: [],
  violence: 'arcade',
  fps: 60,
  effectiveScale: 100,
};

const ATMOS_ICONS: Record<Atmosphere, ReactElement> = {
  sunset: <Sunset size={13} />,
  neon: <Moon size={13} />,
  rain: <CloudRain size={13} />,
  fog: <CloudFog size={13} />,
};

const LOADING_TIPS = [
  'Nitro açıkken binalara, polislere ve barikatlara dalarsan hepsi parçalanır.',
  'Rampalara sadece yükselen yüzünden gir — ters yönden çarparsan sekersin.',
  'Hidrant, fontan ya da tamir kiti ön camı temizler.',
  '3★ ve üstünde SWAT zırhlı araçları peşine düşer.',
  'C tuşu kamerayı, G tuşu grafik modunu değiştirir.',
];

const RADAR_R = 64;
const RADAR_RANGE = 620;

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
  const clampR = RADAR_R - 6;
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
                    <circle r={6} className="blip-cp-ring" />
                    <circle r={3.2} className="blip-cp" />
                  </g>
                );
              if (b.kind === 'medkit') return <rect key={i} x={x - 2.5} y={y - 2.5} width={5} height={5} className="blip-med" />;
              return <circle key={i} cx={x} cy={y} r={b.kind === 'swat' ? 4 : 3.3} className={`blip-cop ${i % 2 ? 'alt' : ''}`} />;
            })}
          </g>
          <g transform={headingUp ? undefined : `rotate(${((hud.heading + Math.PI / 2) * 180) / Math.PI})`}>
            <path d="M0 -7 L5 5 L0 2.5 L-5 5 Z" className="radar-player" />
          </g>
        </g>
        <circle r={RADAR_R - 1} className="radar-rim" />
      </svg>
      <span className="radar-north" style={{ transform: `rotate(${rotDeg}deg) translateY(-${RADAR_R - 9}px)` }}>
        K
      </span>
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
  const [loading, setLoading] = useState<{ p: number; done: boolean }>({ p: 0, done: false });
  const [tip] = useState(() => LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)]);
  const [eventBanner, setEventBanner] = useState<HudSnapshot['lastEvent']>(null);
  const [lastRun, setLastRun] = useState<(RunResult & { isNewBest: boolean; isNewBestTime: boolean }) | null>(null);
  const [copied, setCopied] = useState(false);

  const saveRef = useRef(save);
  saveRef.current = save;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const selectedCar = CARS.find((c) => c.id === save.selectedCarId) ?? CARS[0];
  const selectedCarRef = useRef(selectedCar);
  selectedCarRef.current = selectedCar;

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

  // Push every settings change into the engine (it diffs internally)
  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  // A phone held upright shows the rotate prompt; the run waits behind it.
  const [portraitGate, setPortraitGate] = useState(() => window.matchMedia?.(PORTRAIT_GATE_MQ).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(PORTRAIT_GATE_MQ);
    if (!mq) return;
    const on = () => setPortraitGate(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Opening settings (or turning the phone upright) pauses the run
  useEffect(() => {
    if (hud.phase === 'playing') engineRef.current?.setPaused(settingsOpen || portraitGate);
  }, [settingsOpen, portraitGate, hud.phase]);

  // Brief arcade event banner
  useEffect(() => {
    if (!hud.lastEvent) return;
    setEventBanner(hud.lastEvent);
    const id = hud.lastEvent.id;
    const t = window.setTimeout(() => setEventBanner((cur) => (cur?.id === id ? null : cur)), 1550);
    return () => window.clearTimeout(t);
  }, [hud.lastEvent?.id]);

  // Mount the WebGL engine once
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

  const handleStart = () => {
    if (!loading.done) return;
    lockLandscape();
    setLastRun(null);
    setSettingsOpen(false);
    engineRef.current?.startRun(selectedCarRef.current);
  };
  const handleStartRef = useRef(handleStart);
  handleStartRef.current = handleStart;

  // Keyboard: A/D ←/→ steer · S/↓ brake · Space/Shift nitro · C camera · G graphics · Esc/P pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (hud.phase === 'playing') setSettingsOpen((o) => !o);
        else if (settingsOpen) setSettingsOpen(false);
        return;
      }
      if (settingsOpen) return;
      if (e.code === 'KeyC') {
        updateSettings({ cameraMode: nextCameraMode(settingsRef.current.cameraMode) });
        return;
      }
      if (e.code === 'KeyG') {
        updateSettings({ graphicsStyle: settingsRef.current.graphicsStyle === 'realistic' ? 'pixel' : 'realistic' });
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
  }, [hud.phase, settingsOpen]);

  const handleSelectCar = (car: CarSpec) => {
    const isUnlocked = save.unlockedIds.includes(car.id) || car.unlockCoins === 0;
    if (isUnlocked) {
      setSave((s) => ({ ...s, selectedCarId: car.id }));
      engineRef.current?.setCar(car);
      return;
    }
    if (save.totalCoins >= car.unlockCoins) {
      setSave((s) => ({ ...s, totalCoins: s.totalCoins - car.unlockCoins, unlockedIds: [...s.unlockedIds, car.id], selectedCarId: car.id }));
      engineRef.current?.setCar(car);
      arcadeSound.unlock();
      arcadeSound.playCoin(4);
    }
  };

  // Proportional analog thumb-slide steering on the [ < | > ] cluster
  const clusterPointerId = useRef<number | null>(null);
  const updateClusterSteer = (clientX: number) => {
    const el = steerClusterRef.current;
    const eng = engineRef.current;
    if (!el || !eng) return;
    const rect = el.getBoundingClientRect();
    const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1; // -1..+1
    const clamped = Math.max(-1, Math.min(1, norm));
    // Gentle 10% center deadzone for straight-line stability, smooth ramp to full lock
    const dead = 0.1;
    const analog =
      Math.abs(clamped) < dead
        ? 0
        : Math.sign(clamped) * ((Math.abs(clamped) - dead) / (1 - dead));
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
    const text = `STACK DRIFT · KAOS ŞEHRİ\nSkor: ${lastRun.score.toLocaleString('tr-TR')} | Kombo: ×${lastRun.maxCombo}\nPolis: ${lastRun.wreckedPolice} | Kaos: ${lastRun.splats} | Checkpoint: ${lastRun.checkpoints}`;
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

  const touchVars = {
    '--btn-scale': settings.buttonScale,
    '--btn-bottom': `${settings.bottomOffset}px`,
    '--btn-opacity': settings.buttonOpacity,
  } as CSSProperties;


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
        <ChevronLeft size={30} />
      </div>
      <div className="cluster-divider" />
      <div className={`cluster-half ${hud.steerVisual > 0.2 ? 'is-pressed' : ''}`}>
        <ChevronRight size={30} />
      </div>
    </div>
  );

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

  const renderActionCluster = () => (
    <div className={`action-cluster ${settings.autoGas ? 'is-autogas' : 'is-pedals'}`}>
      <button type="button" className="brake-pad hb-pad" aria-label="El freni drift" {...pedalProps('handbrake')}>
        <OctagonAlert size={16} />
        <span>DRİFT</span>
      </button>
      <button
        type="button"
        className={`nitro-pad ${nitroReady ? 'is-ready' : ''} ${hud.nitroActive ? 'is-firing' : ''}`}
        aria-label="Nitro (basılı tut)"
        {...pedalProps('nitro')}
      >
        <Zap size={18} />
        <span>{hud.nitroActive ? 'NİTRO!' : `%${hud.nitro}`}</span>
        <div className="nitro-fill-bar" style={{ width: `${hud.nitro}%` }} />
      </button>
      <button type="button" className={`brake-pad pedal-brake ${hud.braking ? 'is-on' : ''}`} aria-label="Fren / geri vites" {...pedalProps('brake')}>
        <span>FREN</span>
        <em>{hud.gear < 0 ? 'GERİ' : '▼'}</em>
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
      aria-label={dir === 'left' ? 'Sola dön' : 'Sağa dön'}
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
      {dir === 'left' ? <ChevronLeft size={30} /> : <ChevronRight size={30} />}
    </button>
  );

  return (
    <div className={`game-viewport atmos-${settings.atmosphere}`}>
      {/* Phones are played sideways: portrait shows a rotate prompt (CSS decides when). */}
      <div className="rotate-gate" aria-live="polite">
        <div className="rotate-phone" aria-hidden="true" />
        <strong>Telefonu yan çevir</strong>
        <span>STACK DRIFT telefonda yatay oynanır.</span>
      </div>
      <canvas ref={canvasRef} className={`game-canvas ${settings.graphicsStyle === 'realistic' ? 'is-realistic' : 'is-pixel'}`} />

      {/* LOADING */}
      {!loading.done && (
        <div className="loading-screen">
          <div className="loading-inner">
            <span className="edition-badge">YENİ NESİL · PBR · HDR · GERÇEK ZAMANLI GÖLGE</span>
            <h1 className="loading-title">STACK DRIFT</h1>
            <div className="loading-track">
              <div className="loading-fill" style={{ width: `${Math.round(loading.p * 100)}%` }} />
            </div>
            <div className="loading-meta">
              <span>Şehir yükleniyor… modeller, dokular, HDR gökyüzü</span>
              <strong>%{Math.round(loading.p * 100)}</strong>
            </div>
            <p className="loading-tip">
              <Sparkles size={13} /> {tip}
            </p>
          </div>
        </div>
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

      {/* IN-GAME HUD */}
      {hud.phase === 'playing' && (
        <>
          <header className="hud-top">
            <div className="hud-left-row">
            <div className="hud-left">
              <div className={`wanted-row ${hud.searching ? 'is-searching' : ''}`} aria-label={`Aranma ${hud.wantedStars}`}>
                {Array.from({ length: 5 }, (_, i) => (
                  <Star key={i} size={15} className={i < hud.wantedStars ? 'star-on' : 'star-off'} fill={i < hud.wantedStars ? '#facc15' : 'none'} />
                ))}
              </div>
              {hud.wantedStars > 0 && (
                <div className={`evade-box ${hud.searching ? 'is-searching' : 'is-seen'}`} title="Polisin göremeyeceği yerde kal, yıldızın düşsün">
                  <span>{hud.searching ? 'İZİ KAYBETTİR' : 'POLİS SENİ GÖRÜYOR'}</span>
                  <div className="evade-track">
                    <div className="evade-fill" style={{ width: `${Math.round(hud.evade * 100)}%` }} />
                  </div>
                </div>
              )}
              <div className="hp-box">
                <Shield size={13} />
                <div className="hp-track">
                  <div className={`hp-fill ${hpPct < 30 ? 'is-low' : hpPct < 60 ? 'is-mid' : ''}`} style={{ width: `${hpPct}%` }} />
                </div>
                <span className="hp-num">{hud.hp}</span>
              </div>
              <div className="hud-subrow">
                <div className="chaos-pill" title="Kaos">
                  <Skull size={12} /> {hud.splats}
                </div>
                <div className="chaos-pill is-cop" title="Patlatılan polis">
                  <Flame size={12} /> {hud.wreckedPolice}
                </div>
              </div>
            </div>
            <DriverFace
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
            />
            </div>

            <div className="hud-center">
              <div className="hud-score">{hud.score.toLocaleString('tr-TR')}</div>
              <div className={`survival-pill ${save.bestSurvival > 0 && hud.survivalSec > save.bestSurvival ? 'is-record' : ''}`} title="Hayatta kalma süresi">
                <Timer size={12} />
                <strong>{formatTime(hud.survivalSec)}</strong>
                {save.bestSurvival > 0 && <span>/ {hud.survivalSec > save.bestSurvival ? 'REKOR!' : formatTime(save.bestSurvival)}</span>}
              </div>
              {hud.combo > 1 && (
                <div className="combo-meter">
                  <span>×{hud.combo}</span>
                  <div className="combo-track">
                    <div className="combo-fill" style={{ width: `${hud.comboTimer * 100}%` }} />
                  </div>
                </div>
              )}
              <div className="compass-pill">
                <span className="compass-arrow" style={{ transform: `rotate(${arrowDeg.toFixed(0)}deg)` }}>
                  <Navigation size={13} fill="#22d3ee" />
                </span>
                <span>HEDEF {hud.checkpointDistM}m</span>
              </div>
              <div className="district-pill">{hud.districtName}</div>
            </div>

            <div className="hud-right">
              <div className="coin-pill">
                <Coins size={13} /> {hud.coins}
              </div>
              <button type="button" className="hud-cam-btn" onClick={() => updateSettings({ cameraMode: nextCameraMode(settings.cameraMode) })} title="Kamera Değiştir (C)">
                <Camera size={14} />
                <span>{CAMERA_LABELS[settings.cameraMode]}</span>
              </button>
              <button type="button" className="hud-icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Ayarlar" title="Ayarlar & Duraklat (Esc)">
                <Settings size={15} />
              </button>
            </div>
          </header>

          <Radar hud={hud} />
          {settings.showFps && (
            <div className="fps-pill" aria-label="Performans">
              {hud.fps} FPS · %{hud.effectiveScale}
            </div>
          )}
          {!isCockpit && <Speedometer hud={hud} accent={selectedCar.bodyColor} />}
          {hpPct < 30 && <div className="damage-vignette" />}
          {hud.airborne && <div className="air-tag">HAVADA!</div>}
          {hud.driftPts > 0 && (
            <div className="drift-meter" aria-live="off">
              <span>DRİFT · {hud.driftAngle}°</span>
              <strong>{hud.driftPts.toLocaleString('tr-TR')}</strong>
              {hud.combo > 1 && <em>×{hud.combo}</em>}
            </div>
          )}

          {eventBanner && (
            <div key={eventBanner.id} className={`event-callout tone-${eventBanner.tone}`}>
              {eventBanner.text}
            </div>
          )}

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
        </>
      )}

      {/* MENU & GARAGE */}
      {hud.phase === 'menu' && loading.done && !settingsOpen && (
        <div className="overlay-backdrop menu-backdrop">
          <div className="menu-card">
            <div className="menu-top-stats">
              <span className="stat-chip">
                <Trophy size={13} /> Rekor: {save.bestScore.toLocaleString('tr-TR')}
              </span>
              {save.bestSurvival > 0 && (
                <span className="stat-chip">
                  <Timer size={13} /> {formatTime(save.bestSurvival)}
                </span>
              )}
              <span className="stat-chip is-gold">
                <Coins size={13} /> {save.totalCoins} Altın
              </span>
              <div className="menu-icon-group">
                <button type="button" className="hud-icon-btn" onClick={() => updateSettings({ muted: !settings.muted })} aria-label="Ses">
                  {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </button>
                <button type="button" className="hud-icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Ayarlar" title="Ayarlar">
                  <Settings size={15} />
                </button>
              </div>
            </div>

            <div className="title-block">
              <span className="edition-badge">KAOS ŞEHRİ · CARMAGEDDON × CRAZY TAXI × GTA</span>
              <h1>STACK DRIFT</h1>
              <p>Drift at, binaları yık, polisi atlat, checkpoint kap — şehri ateşe ver.</p>
            </div>

            <div className="quick-style-row">
              <button type="button" className={`quick-cam-chip ${settings.graphicsStyle === 'realistic' ? 'is-active is-real' : ''}`} onClick={() => updateSettings({ graphicsStyle: 'realistic' })}>
                <Sparkles size={13} /> ULTRA GERÇEKÇİ
              </button>
              <button type="button" className={`quick-cam-chip ${settings.graphicsStyle === 'pixel' ? 'is-active' : ''}`} onClick={() => updateSettings({ graphicsStyle: 'pixel' })}>
                PİKSEL MOD
              </button>
            </div>

            <div className="quick-atmos-row">
              {(['sunset', 'neon', 'rain', 'fog'] as Atmosphere[]).map((a) => (
                <button key={a} type="button" className={`quick-cam-chip ${settings.atmosphere === a ? 'is-active' : ''}`} onClick={() => updateSettings({ atmosphere: a })}>
                  {ATMOS_ICONS[a]} {ATMOSPHERE_LABELS[a]}
                </button>
              ))}
            </div>

            <div className="quick-cam-row">
              {(['isometric', 'chase', 'cockpit'] as const).map((cam) => (
                <button key={cam} type="button" className={`quick-cam-chip ${settings.cameraMode === cam ? 'is-active' : ''}`} onClick={() => updateSettings({ cameraMode: cam })}>
                  <Camera size={12} /> {CAMERA_LABELS[cam]}
                </button>
              ))}
            </div>

            <div className="garage-grid">
              {CARS.map((car) => {
                const unlocked = save.unlockedIds.includes(car.id) || car.unlockCoins === 0;
                const active = selectedCar.id === car.id;
                const canBuy = !unlocked && save.totalCoins >= car.unlockCoins;
                return (
                  <button key={car.id} type="button" className={`car-card ${active ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}`} onClick={() => handleSelectCar(car)}>
                    <span className="car-swatch" style={{ background: car.bodyColor }} />
                    <div className="car-info">
                      <div className="car-head">
                        <strong>{car.name}</strong>
                        {!unlocked && (
                          <span className={`unlock-pill ${canBuy ? 'can-buy' : ''}`}>
                            <Lock size={10} /> {car.unlockCoins}
                          </span>
                        )}
                      </div>
                      <span>{car.subtitle}</span>
                      <div className="car-stats">
                        <i style={{ width: `${((car.maxSpeed - 280) / 90) * 100}%` }} title="Hız" />
                        <i style={{ width: `${(car.maxHp / 170) * 100}%` }} title="Zırh" className="is-armor" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="menu-cta-row">
              <button type="button" className="btn-play flex-1" onClick={handleStart}>
                <Play size={18} fill="currentColor" />
                SÜRÜŞE BAŞLA
              </button>
              <button type="button" className="btn-settings-pill" onClick={() => setSettingsOpen(true)}>
                <Settings size={16} />
                Ayarlar
              </button>
            </div>

            <div className="controls-hint">
              <kbd>W</kbd> Gaz · <kbd>S</kbd> Fren/Geri · <kbd>A</kbd>/<kbd>D</kbd> Yön · <kbd>Space</kbd> Drift · <kbd>Shift</kbd> Nitro · <kbd>C</kbd> Kamera · <kbd>G</kbd> Grafik
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER */}
      {hud.phase === 'gameover' && lastRun && !settingsOpen && (
        <div className="overlay-backdrop">
          <div className="menu-card gameover-card">
            {lastRun.isNewBest && <div className="new-best-pill">YENİ REKOR!</div>}
            <h2>ARAÇ PARÇALANDI!</h2>
            <div className="final-score">{lastRun.score.toLocaleString('tr-TR')}</div>
            <div className="summary-grid">
              <div className="sum-box">
                <span>Altın</span>
                <strong>+{lastRun.coins}</strong>
              </div>
              <div className="sum-box">
                <span>Patlatılan Polis</span>
                <strong>{lastRun.wreckedPolice}</strong>
              </div>
              <div className="sum-box">
                <span>Sokak Kaosu</span>
                <strong>{lastRun.splats}</strong>
              </div>
              <div className="sum-box">
                <span>Checkpoint</span>
                <strong>{lastRun.checkpoints}</strong>
              </div>
              <div className="sum-box">
                <span>Maks. Kombo</span>
                <strong>×{lastRun.maxCombo}</strong>
              </div>
              <div className={`sum-box ${lastRun.isNewBestTime ? 'is-best' : ''}`}>
                <span>{lastRun.isNewBestTime ? 'Hayatta Kalma · REKOR' : 'Hayatta Kalma'}</span>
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
                  {copied ? 'Kopyalandı!' : 'Skoru Kopyala'}
                </button>
                <button
                  type="button"
                  className="btn-secondary flex-1"
                  onClick={() => {
                    setLastRun(null);
                    engineRef.current?.returnToMenu();
                  }}
                >
                  Garaj
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {settingsOpen && <SettingsModal settings={settings} onChange={updateSettings} onClose={() => setSettingsOpen(false)} inGame={hud.phase === 'playing'} />}
    </div>
  );
}

export default App;
