import { CSSProperties, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Maximize2, OctagonAlert, RotateCw, Zap } from 'lucide-react';
import { CarPreview } from './components/CarPreview';
import { DriverFace, DriverFacePreview, goreFor } from './components/DriverFace';
import { GameOver, Outcome } from './components/GameOver';
import { Hud, Target } from './components/Hud';
import { Menu } from './components/Menu';
import { ScreenGoreOverlay } from './components/ScreenGoreOverlay';
import { SettingsModal } from './components/SettingsModal';
import { warmFace } from './face/faceRenderer';
import { CARS, CarSpec } from './game/cars';
import { challengeUrl, Daily, dailyFor, DAILY_SECONDS, dayKey, modLabel, nextStreak, parseChallenge, Rival, shareText } from './game/challenge';
import { DriverId, DRIVERS } from './game/drivers';
import { EMPTY_INPUT, HudSnapshot, RunResult, StackDriftEngine } from './game/engine';
import { canFullscreen, enterImmersive, exitImmersive, isFullscreen, isStandalone, onFullscreenChange } from './game/mobile';
import { applyUpgrades, buyUpgrade, completeMissions, missionAt, missionProgress, missionText, OLD_SAVE_KEY, parseSave, rankFor, SAVE_KEY, SaveData, scoreCoins, upgradesOf } from './game/progress';
import { freshStats } from './game/rules';
import { GameSettings, isTouchDevice, loadSettings, nextCameraMode, saveSettings } from './game/settings';
import { thumbSteer } from './game/driveFeel';
import { arcadeSound } from './game/sound';
import { showTrouble, watchCard } from './trouble';
import { T } from './i18n';
import { IS_ANDROID_APP, publicUrl } from './platform';
import { carName, driverName } from './labels';
import { makeCard } from './share/card';
import { Clip, ClipRecorder, Highlight, shareFile, shareLabel, shareLink } from './share/clip';
import { useLang } from './useLang';

function loadSave(): SaveData {
  try {
    return parseSave(localStorage.getItem(SAVE_KEY), localStorage.getItem(OLD_SAVE_KEY));
  } catch {
    return parseSave(null, null);
  }
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu', face: null, evade: 0, searching: false, paused: false, score: 0, coins: 0, hp: 110, maxHp: 110, nitro: 65, nitroActive: false,
  combo: 1, comboTimer: 0, comboProgress: 0, rage: 0, frenzy: 0, busted: 0, buffs: [], timeLeft: null, stats: freshStats(), wantedStars: 0, wreckedPolice: 0,
  splats: 0, checkpoints: 0, survivalSec: 0, driftPts: 0, driftAngle: 0, speedKmh: 0, rpm: 0, gear: 0, braking: false, airborne: false, steerVisual: 0,
  splatterAlpha: 0, screenSplatters: [], checkpointDistM: 120, checkpointRelAngle: 0, districtName: '', lastEvent: null, driverSpeech: null, hitFlash: 0,
  cameraMode: 'chase', realInterior: false, heading: 0, px: 0, py: 0, radar: [], violence: 'extreme', fps: 60, effectiveScale: 100,
};

type Modal = 'settings' | 'driver' | 'car' | null;
interface Mode {
  daily: Daily | null;
  rival: Rival | null;
}
const FREE: Mode = { daily: null, rival: null };
const PANEL_DELAY = { wrecked: 1700, busted: 1500, time: 900 };

export function App() {
  useLang();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StackDriftEngine | null>(null);
  const steerClusterRef = useRef<HTMLDivElement | null>(null);

  const [save, setSave] = useState<SaveData>(loadSave);
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [modal, setModal] = useState<Modal>(null);
  const [mode, setMode] = useState<Mode>(FREE);
  const [rival, setRival] = useState<Rival | null>(() => parseChallenge(window.location.search));
  const [loading, setLoading] = useState<{ p: number; done: boolean }>({ p: 0, done: false });
  const [eventBanner, setEventBanner] = useState<HudSnapshot['lastEvent']>(null);
  const [speech, setSpeech] = useState<HudSnapshot['driverSpeech']>(null);
  const [toasts, setToasts] = useState<Array<{ id: number; text: string; gold: string }>>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [panel, setPanel] = useState(false);
  const [clip, setClip] = useState<Clip | null>(null);
  const [clipPending, setClipPending] = useState(false);
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null);
  const [note, setNote] = useState('');
  const [hasTouch] = useState(() => isTouchDevice());
  const [qaMode] = useState(() => window.location.search.includes('qa=1'));
  const [fullscreen, setFullscreen] = useState(() => isFullscreen());
  const [fsSupported] = useState(() => canFullscreen() && !isStandalone());
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);

  // Latest values for callbacks that outlive a render
  const saveRef = useRef(save);
  saveRef.current = save;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const speechRef = useRef('');
  if (speech) speechRef.current = speech.text;
  const recorder = useRef<ClipRecorder | null>(null);
  const highlight = useRef<Highlight | null>(null);
  const runId = useRef(0);
  const slowFrames = useRef(0);
  const toasted = useRef(new Set<string>());

  const selectedCar = CARS.find((c) => c.id === save.selectedCarId) ?? CARS[0];
  const today = dailyFor(dayKey());
  const inGame = hud.phase === 'playing';
  const isCockpit = settings.cameraMode === 'cockpit';
  const showTouch = settings.touchControls === 'on' || (settings.touchControls === 'auto' && hasTouch);
  const rotateBlock = hasTouch && portrait;
  const activeCar = (inGame && mode.daily && CARS.find((c) => c.id === mode.daily!.carId)) || selectedCar;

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
  const toggleFullscreen = () => void (isFullscreen() ? exitImmersive() : enterImmersive());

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
      // private mode: progress lasts for this visit only
    }
  }, [save]);

  // The daily challenge brings its own sky, the player's choice stays untouched
  const sky = mode.daily?.atmosphere ?? settings.atmosphere;
  useEffect(() => {
    engineRef.current?.applySettings({ ...settings, atmosphere: sky });
  }, [settings, sky]);

  useEffect(() => {
    engineRef.current?.setDriver(save.selectedDriverId);
  }, [save.selectedDriverId]);

  // WebAudio may only start on a user gesture
  useEffect(() => {
    arcadeSound.preload();
    const unlock = () => arcadeSound.unlock();
    const kinds = ['pointerdown', 'keydown', 'touchstart'] as const;
    kinds.forEach((k) => window.addEventListener(k, unlock, { once: true, capture: true }));
    return () => kinds.forEach((k) => window.removeEventListener(k, unlock, { capture: true }));
  }, []);

  useEffect(() => {
    if (!inGame) return;
    const paused = modal !== null || rotateBlock;
    engineRef.current?.setPaused(paused);
    recorder.current?.setPaused(paused);
  }, [modal, inGame, rotateBlock]);

  // Leaving the game pauses the run instead of letting the police arrest a parked car, and nothing plays on behind
  useEffect(() => {
    const onHide = () => {
      arcadeSound.setAway(document.hidden);
      if (document.hidden && hudRef.current.phase === 'playing') setModal((m) => m ?? 'settings');
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  useEffect(() => {
    if (!hud.lastEvent) return;
    setEventBanner(hud.lastEvent);
    const id = hud.lastEvent.id;
    const t = window.setTimeout(() => setEventBanner((cur) => (cur?.id === id ? null : cur)), 1500);
    return () => window.clearTimeout(t);
  }, [hud.lastEvent?.id, hud.lastEvent?.text]);

  useEffect(() => {
    if (hud.phase === 'menu') {
      setSpeech(null);
      return;
    }
    if (!hud.driverSpeech) return;
    setSpeech(hud.driverSpeech);
    const id = hud.driverSpeech.id;
    const ms = Math.max(1900, Math.min(4400, Math.round(hud.driverSpeech.duration * 1000)));
    const t = window.setTimeout(() => setSpeech((cur) => (cur?.id === id ? null : cur)), ms);
    return () => window.clearTimeout(t);
  }, [hud.driverSpeech?.id, hud.phase]);

  const toast = (key: string, text: string, gold = '') => {
    if (toasted.current.has(key)) return;
    toasted.current.add(key);
    const id = Date.now() + Math.random();
    setToasts((l) => [...l.slice(-2), { id, text, gold }]);
    window.setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), 3600);
  };

  const target: Target | null = mode.rival
    ? { label: mode.rival.name || T('Rakip', 'Rival'), score: mode.rival.score }
    : mode.daily
      ? save.daily.day === mode.daily.day && save.daily.best > 0
        ? { label: T('Bugünkü en iyin', 'Your best today'), score: save.daily.best }
        : null
      : save.bestScore > 0
        ? { label: T('Rekorun', 'Your best'), score: save.bestScore }
        : null;

  // Live goals: missions and the score to beat
  useEffect(() => {
    if (!inGame) return;
    for (const n of save.missions) {
      const m = missionAt(n);
      if (missionProgress(m, hud.stats) >= 1) toast(`m${n}`, missionText(m), `+${m.reward}`);
    }
    if (target && hud.score > target.score) toast('target', mode.rival ? T(`${target.label} geçildi!`, `You passed ${target.label}!`) : T('Yeni rekor!', 'New record!'));
  }, [hud, inGame]);

  const settle = (final: RunResult) => {
    const prev = saveRef.current;
    const { daily, rival: against } = modeRef.current;
    const earned = scoreCoins(final.score);
    let next: SaveData = {
      ...prev,
      runs: prev.runs + 1,
      totalCoins: prev.totalCoins + final.coins + earned,
      bestSurvival: Math.max(prev.bestSurvival, final.survivalSec),
      bestScore: daily ? prev.bestScore : Math.max(prev.bestScore, final.score),
    };
    const missions = completeMissions(next, final.stats);
    next = missions.save;
    let dailyOut: Outcome['daily'] = null;
    if (daily) {
      const first = prev.daily.day !== daily.day;
      const best = first ? final.score : Math.max(prev.daily.best, final.score);
      dailyOut = { daily, best, newBest: first || final.score > prev.daily.best, streak: 0, bonus: 0 };
      // An old challenge from a friend's link is playable, but does not touch today's streak
      if (daily.day >= prev.daily.day && daily.day === dayKey()) {
        dailyOut.streak = nextStreak(prev.daily, daily.day);
        dailyOut.bonus = first ? 50 + 10 * Math.min(10, dailyOut.streak) : 0;
        next = { ...next, totalCoins: next.totalCoins + dailyOut.bonus, daily: { day: daily.day, best, streak: dailyOut.streak } };
      }
    }
    const rank = rankFor(next.missionsDone);
    setSave(next);
    setOutcome({
      ...final,
      newBest: !daily && final.score > prev.bestScore,
      prevBest: prev.bestScore,
      scoreCoins: earned,
      missionIds: prev.missions,
      missionCoins: missions.done.reduce((a, m) => a + m.reward, 0),
      daily: dailyOut,
      rival: against,
      rankUp: rank.level > rankFor(prev.missionsDone).level ? rank.title : null,
      quote: '',
    });

    const id = runId.current;
    const alive = () => id === runId.current;
    window.setTimeout(() => alive() && setPanel(true), PANEL_DELAY[final.reason]);
    if (recorder.current?.active) {
      setClipPending(true);
      void recorder.current.finish().then((c) => {
        if (!alive()) return;
        setClip(c);
        setClipPending(false);
      });
    }
    // The last words arrive with the next HUD snapshot
    window.setTimeout(() => {
      if (!alive()) return;
      const badge = daily ? T(`GÜNÜN AVI #${daily.number}`, `DAILY HUNT #${daily.number}`) : final.reason === 'busted' ? T('YAKALANDI', 'BUSTED') : T('HURDA OLDU', 'WRECKED');
      void makeCard({ stats: final.stats, driverId: prev.selectedDriverId, gore: goreFor(settingsRef.current.violence), quote: speechRef.current, shot: highlight.current?.has ? highlight.current.canvas : null, badge })
        .then((blob) => blob && alive() && setCard({ blob, url: URL.createObjectURL(blob) }))
        .catch((e) => console.warn('share card failed', e));
    }, 700);
  };
  const settleRef = useRef(settle);
  settleRef.current = settle;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    recorder.current ??= new ClipRecorder();
    highlight.current ??= new Highlight();
    let engine: StackDriftEngine;
    try {
      engine = new StackDriftEngine(canvas, (snap) => setHud(snap), (final) => settleRef.current(final), settingsRef.current, (p, done) => setLoading({ p, done }));
    } catch (e) {
      showTrouble('card', e);
      return;
    }
    watchCard(canvas);
    engine.setCar(CARS.find((c) => c.id === saveRef.current.selectedCarId) ?? CARS[0]);
    engine.setDriver(saveRef.current.selectedDriverId);
    engine.onFrame = (c) => {
      const h = hudRef.current;
      if (h.phase === 'menu' || h.paused) return;
      recorder.current!.frame(c, { score: h.score, combo: h.combo, caption: speechRef.current });
      if (h.phase === 'playing') highlight.current!.frame(c, h.score);
    };
    engine.startLoop();
    engineRef.current = engine;
    if (import.meta.env.DEV || import.meta.env.VITE_QA) Object.assign(window, { __engine: engine, __cars: CARS });
    const onResize = () => engine.updateResolution();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.stopLoop();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => warmFace(save.selectedDriverId), [save.selectedDriverId]);

  // Recording must never cost the player a smooth game
  useEffect(() => {
    if (!inGame || hud.paused || settings.clips !== 'auto' || !recorder.current?.active || hud.survivalSec < 5) return;
    slowFrames.current = hud.fps < 27 ? slowFrames.current + 1 : Math.max(0, slowFrames.current - 1);
    if (slowFrames.current > 80) recorder.current.cancel();
  }, [hud]);

  // Between the garage and the street: the picture is cut dark and torn away, which also hides the moment the city is set up
  const [cut, setCut] = useState(0);

  // One listener for every button there is
  useEffect(() => {
    let last: Element | null = null;
    const button = (e: Event) => (e.target instanceof Element ? e.target.closest('button:not(:disabled)') : null);
    const over = (e: PointerEvent) => {
      const b = e.pointerType === 'mouse' && !e.buttons ? button(e) : null;
      if (b && b !== last) arcadeSound.playUi('over');
      last = b;
    };
    const click = (e: MouseEvent) => {
      const b = button(e);
      if (b) arcadeSound.playUi(b.classList.contains('play') ? 'go' : 'tap');
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('click', click, true);
    };
  }, []);

  const start = (next: Mode) => {
    const engine = engineRef.current;
    if (!loading.done || !engine) return;
    const s = settingsRef.current;
    if (showTouch && s.autoFullscreen) void enterImmersive();
    arcadeSound.unlock();
    setCut((n) => n + 1);
    runId.current++;
    toasted.current.clear();
    slowFrames.current = 0;
    speechRef.current = '';
    if (clip) URL.revokeObjectURL(clip.url);
    if (card) URL.revokeObjectURL(card.url);
    setClip(null);
    setCard(null);
    setClipPending(false);
    setNote('');
    setToasts([]);
    setOutcome(null);
    setPanel(false);
    setModal(null);
    setMode(next);
    modeRef.current = next;
    const sv = saveRef.current;
    const own = CARS.find((c) => c.id === sv.selectedCarId) ?? CARS[0];
    engine.applySettings({ ...s, atmosphere: next.daily?.atmosphere ?? s.atmosphere });
    engine.setDriver(sv.selectedDriverId);
    if (next.daily) {
      const loaner = CARS.find((c) => c.id === next.daily!.carId) ?? own;
      engine.startRun(loaner, { timeLimit: DAILY_SECONDS, mod: next.daily.mod });
    } else {
      const spec = applyUpgrades(own, upgradesOf(sv, own.id));
      engine.startRun(spec);
    }
    highlight.current?.reset();
    recorder.current?.cancel();
    if (s.clips === 'on' || (s.clips === 'auto' && (navigator.hardwareConcurrency || 8) > 4)) recorder.current?.begin(arcadeSound.captureStream());
  };
  const startRef = useRef(start);
  startRef.current = start;
  const retry = () => start(modeRef.current);

  const toMenu = () => {
    setCut((n) => n + 1);
    runId.current++;
    recorder.current?.cancel();
    setModal(null);
    setOutcome(null);
    setPanel(false);
    setToasts([]);
    setMode(FREE);
    engineRef.current?.returnToMenu();
    engineRef.current?.setCar(selectedCar);
  };

  const acceptRival = () => {
    if (rival) start({ daily: rival.day ? dailyFor(rival.day) : null, rival });
  };

  // WASD/arrows drive, Space drift, Shift/N nitro, C camera, R restart, Esc/P pause
  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement && e.target.type !== 'range';
    const onKeyDown = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng || typing(e)) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (modal) setModal(null);
        else if (hud.phase === 'playing') setModal('settings');
        return;
      }
      if (modal) return;
      if (e.code === 'KeyC') {
        updateSettings({ cameraMode: nextCameraMode(settingsRef.current.cameraMode) });
        return;
      }
      if (e.code === 'KeyR' && !e.repeat && (hud.phase === 'playing' || panel)) {
        startRef.current(modeRef.current);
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
        else if (!e.repeat && (hud.phase === 'menu' || panel)) startRef.current(modeRef.current);
      }
      // A focused button handles Enter itself
      if (e.code === 'Enter' && !e.repeat && (hud.phase === 'menu' || panel) && !(e.target instanceof HTMLButtonElement)) startRef.current(modeRef.current);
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
  }, [hud.phase, modal, panel]);

  // Android's back button (MainActivity): closes what is open, pauses a run, and only leaves from the menu
  useEffect(() => {
    if (!IS_ANDROID_APP) return;
    (window as unknown as { stackDriftBack: () => boolean }).stackDriftBack = () => {
      if (modal) setModal(null);
      else if (hud.phase === 'playing') setModal('settings');
      else if (hud.phase !== 'menu') toMenu();
      else return false;
      return true;
    };
  });

  const owned = (car: CarSpec) => car.unlockCoins === 0 || save.unlockedIds.includes(car.id);
  const selectCar = (car: CarSpec) => {
    setSave((s) => ({ ...s, selectedCarId: car.id }));
    engineRef.current?.setCar(applyUpgrades(car, upgradesOf(saveRef.current, car.id)));
  };
  const buyCar = (car: CarSpec) => {
    if (owned(car) || save.totalCoins < car.unlockCoins) return;
    setSave((s) => ({ ...s, totalCoins: s.totalCoins - car.unlockCoins, unlockedIds: [...s.unlockedIds, car.id], selectedCarId: car.id }));
    engineRef.current?.setCar(car);
    arcadeSound.playCoin(4);
  };
  const selectDriver = (id: DriverId) => {
    setSave((s) => ({ ...s, selectedDriverId: id }));
    setModal(null);
  };

  // Proportional analog thumb-slide steering
  const clusterPointerId = useRef<number | null>(null);
  const updateClusterSteer = (clientX: number) => {
    const el = steerClusterRef.current;
    const eng = engineRef.current;
    if (!el || !eng) return;
    const rect = el.getBoundingClientRect();
    const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const analog = thumbSteer(norm);
    // The knob is the wheel in the player's hand: it goes where the thumb goes
    el.style.setProperty('--thumb', String(Math.max(-1, Math.min(1, norm))));
    eng.input.steerAnalog = analog;
    eng.input.left = analog < -0.05;
    eng.input.right = analog > 0.05;
  };
  const clearClusterSteer = () => {
    clusterPointerId.current = null;
    steerClusterRef.current?.style.setProperty('--thumb', '0');
    steerClusterRef.current?.classList.remove('is-held');
    if (engineRef.current) {
      engineRef.current.input.steerAnalog = 0;
      engineRef.current.input.left = false;
      engineRef.current.input.right = false;
    }
  };

  const runText = () => (outcome ? shareText(outcome.stats, { daily: outcome.daily?.daily, busted: outcome.reason === 'busted' }) : '');
  const myLink = () => challengeUrl(publicUrl(), { score: outcome?.score ?? 0, name: save.name, day: outcome?.daily?.daily.day });
  const tell = (label: string) => {
    setNote(label);
    window.setTimeout(() => setNote((n) => (n === label ? '' : n)), 3200);
  };

  const nitroReady = hud.nitro >= 24 && !hud.nitroActive;
  const rage = hud.frenzy > 0 ? hud.frenzy / 8 : hud.rage;
  const stage = inGame ? 'is-hud' : panel ? 'is-result' : 'is-death';

  const touchVars = {
    '--btn-scale': settings.buttonScale,
    '--btn-bottom': `${settings.bottomOffset}px`,
    '--btn-opacity': settings.buttonOpacity,
  } as CSSProperties;

  /** A pedal under glass still clicks. */
  const tick = () => {
    if (settings.haptics) navigator.vibrate?.(6);
  };
  const holdInput = (key: 'throttle' | 'brake' | 'handbrake' | 'nitro', v: boolean) => {
    if (engineRef.current) engineRef.current.input[key] = v;
  };
  const pedalProps = (key: 'throttle' | 'brake' | 'handbrake' | 'nitro') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      tick();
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
        e.currentTarget.classList.add('is-held');
        tick();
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
      <div className="cluster-knob" />
      <div className={`cluster-half ${hud.steerVisual > 0.2 ? 'is-pressed' : ''}`}>
        <ChevronRight size={28} />
      </div>
    </div>
  );

  const renderActionCluster = () => (
    <div className={`action-cluster ${settings.autoGas ? 'is-autogas' : 'is-pedals'}`}>
      <button type="button" className="brake-pad hb-pad" aria-label="Drift" {...pedalProps('handbrake')}>
        <OctagonAlert size={15} />
        <span>DRIFT</span>
      </button>
      <button
        type="button"
        className={`nitro-pad ${nitroReady ? 'is-ready' : ''} ${hud.nitroActive ? 'is-firing' : ''}`}
        aria-label="Nitro"
        {...pedalProps('nitro')}
      >
        <Zap size={16} />
        <span>{hud.nitroActive ? 'NITRO' : T(`%${hud.nitro}`, `${hud.nitro}%`)}</span>
        <div className="nitro-fill-bar" style={{ width: `${hud.nitro}%` }} />
      </button>
      <button type="button" className={`brake-pad pedal-brake ${hud.braking ? 'is-on' : ''}`} aria-label={T('Fren', 'Brake')} {...pedalProps('brake')}>
        <span>{T('FREN', 'BRAKE')}</span>
        <em>{hud.gear < 0 ? 'R' : '▼'}</em>
      </button>
      {!settings.autoGas && (
        <button type="button" className="gas-pad" aria-label={T('Gaz', 'Gas')} {...pedalProps('throttle')}>
          <span>{T('GAZ', 'GAS')}</span>
          <em>▲</em>
        </button>
      )}
    </div>
  );

  const splitSteer = (dir: 'left' | 'right') => (
    <button
      type="button"
      className={`split-steer-btn ${(dir === 'left' ? hud.steerVisual < -0.2 : hud.steerVisual > 0.2) ? 'is-pressed' : ''}`}
      aria-label={dir === 'left' ? T('Sol', 'Left') : T('Sağ', 'Right')}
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
    <div className={`game-viewport ${showTouch ? 'has-touch' : ''}`}>
      <canvas ref={canvasRef} className="game-canvas is-realistic" />

      {cut > 0 && (
        <div key={cut} className="cut" aria-hidden="true">
          <i />
          <b />
        </div>
      )}

      {!loading.done && (
        <div className="loading">
          <h1 className="logo">
            STACK <b>DRIFT</b>
          </h1>
          <div className="loading-bar" role="progressbar" aria-valuenow={Math.round(loading.p * 100)}>
            <i style={{ transform: `scaleX(${loading.p})` }} />
          </div>
          <p>{T('Yoğun kan ve şiddet içerir.', 'Contains intense blood and violence.')}</p>
        </div>
      )}

      {inGame && hud.hitFlash > 0.02 && <div className="hit-flash-overlay" style={{ opacity: Math.min(0.75, hud.hitFlash * 0.72) }} aria-hidden="true" />}
      {inGame && <ScreenGoreOverlay splatterAlpha={hud.splatterAlpha} items={hud.screenSplatters} violence={hud.violence} />}

      {inGame && (
        <>
          <Hud
            hud={hud}
            car={activeCar}
            target={target}
            missions={save.missions}
            brief={mode.daily ? modLabel(mode.daily.mod) : null}
            showHints={save.runs < 3}
            showTouch={showTouch}
            muted={settings.muted}
            isCockpit={isCockpit}
            carLocked={!!mode.daily}
            fullscreen={fsSupported ? fullscreen : null}
            onCar={() => setModal('car')}
            onCamera={() => updateSettings({ cameraMode: nextCameraMode(settings.cameraMode) })}
            onMute={() => updateSettings({ muted: !settings.muted })}
            onFullscreen={toggleFullscreen}
            onPause={() => setModal('settings')}
          />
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
                {`FPS=${p?.fps ?? hud.fps} DC=${p?.drawCalls ?? '?'} CELLS=${p?.cellsLoaded ?? '?'} MK=${p?.medkitsRadar ?? 0} LIV=${p?.livingVisible ?? '?'}/${p?.livingTotal ?? '?'} BLDG=${p?.buildingsDestroyed ?? 0} LENS3D=${p?.lensGore ?? 0} HP=${hud.hp}/${hud.maxHp} SCORE=${hud.score} SPLATS=${hud.splats} POS=${Math.round(hud.px)},${Math.round(hud.py)} CAR=${activeCar.id} DRV=${save.selectedDriverId} SFX=${s?.state ?? '?'}:${s?.decoded ?? 0}/${s?.total ?? 0} MIX=${mixStr} ENG=${s?.enginePlaying ? 'ON' : 'OFF'}(g=${s?.engineGain ?? 0},r=${s?.engineRate ?? 0}) SCR=${s?.activeScreams ?? 0}/${s?.maxScreams ?? 2}(cap=${s?.screamsCapped ?? 0}) ZERO_OSC=${s?.zeroOscillators ?? '?'} PLAYED=${played}`}
              </div>
            );
          })()}
          {eventBanner && (
            <div key={eventBanner.id} className={`callout tone-${eventBanner.tone}`}>
              {eventBanner.text}
            </div>
          )}
          <div className="toasts" role="status">
            {toasts.map((t) => (
              <div key={t.id} className="toast">
                <span>{t.text}</span>
                {t.gold && <b>{t.gold}</b>}
              </div>
            ))}
          </div>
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

      {/* The driver never leaves: small in the HUD, in your face when you die, beside the result */}
      {hud.phase !== 'menu' && (
        <div className={`stage ${stage} ${hud.frenzy > 0 ? 'is-frenzy' : ''} ${panel && (clip || (card && !clipPending)) ? 'is-gone' : ''}`}>
          <button
            type="button"
            className="stage-face"
            style={{ '--rage': rage } as CSSProperties}
            tabIndex={inGame ? 0 : -1}
            onClick={() => inGame && setModal('driver')}
            aria-label={T('Sürücü değiştir', 'Change driver')}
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
              talking={!!speech}
              frenzy={hud.frenzy > 0}
            />
          </button>
          {hud.frenzy > 0 && <b className="stage-rage">{T('ÖFKE MODU', 'RAGE MODE')}</b>}
          {speech && !panel && (
            <p key={speech.id} className="stage-line" role="status">
              {speech.text}
            </p>
          )}
        </div>
      )}

      {inGame && modal === 'car' && (
        <div className="overlay-backdrop" onClick={() => setModal(null)}>
          <div className="picker" onClick={(e) => e.stopPropagation()}>
            <h2>{T('Araç değiştir', 'Change car')}</h2>
            <div className="picker-cars cars">
              {CARS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={!owned(c)}
                  className={`${c.id === selectedCar.id ? 'is-on' : ''} ${owned(c) ? '' : 'is-locked'}`}
                  onClick={() => {
                    selectCar(c);
                    setModal(null);
                  }}
                >
                  <CarPreview car={c} size="card" />
                  <span>{carName(c)}</span>
                  {!owned(c) && <em><Lock size={10} />{c.unlockCoins}</em>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {inGame && modal === 'driver' && (
        <div className="overlay-backdrop" onClick={() => setModal(null)}>
          <div className="picker" onClick={(e) => e.stopPropagation()}>
            <h2>{T('Sürücü değiştir', 'Change driver')}</h2>
            <div className="picker-drivers">
              {DRIVERS.map((d) => (
                <button key={d.id} type="button" className={d.id === save.selectedDriverId ? 'is-on' : ''} onClick={() => selectDriver(d.id)}>
                  <DriverFacePreview driverId={d.id} violence={settings.violence} />
                  <span>{driverName(d.id)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {hud.phase === 'menu' && loading.done && modal === null && (
        <Menu
          save={save}
          daily={today}
          rival={rival}
          atmosphere={settings.atmosphere}
          violence={settings.violence}
          muted={settings.muted}
          fullscreen={fsSupported ? fullscreen : null}
          onPlay={() => start(FREE)}
          onDaily={() => start({ daily: today, rival: null })}
          onRival={acceptRival}
          onDriver={selectDriver}
          onCar={selectCar}
          onPeek={(c) => engineRef.current?.setCar(c)}
          onBuyCar={buyCar}
          onUpgrade={(kind) => {
            const next = buyUpgrade(save, save.selectedCarId, kind);
            if (next === save) return;
            setSave(next);
            arcadeSound.playCoin(3);
          }}
          onSky={(a) => updateSettings({ atmosphere: a })}
          onMute={() => updateSettings({ muted: !settings.muted })}
          onFullscreen={toggleFullscreen}
          onSettings={() => setModal('settings')}
        />
      )}

      {hud.phase === 'gameover' && outcome && panel && (
        <GameOver
          out={outcome}
          clip={clip}
          clipPending={clipPending}
          cardUrl={card?.url ?? null}
          name={save.name}
          note={note}
          onName={(name) => setSave((s) => ({ ...s, name: name.slice(0, 14) }))}
          onRetry={retry}
          onMenu={() => {
            setRival(null);
            toMenu();
          }}
          onShareClip={() => clip && void shareFile(clip.blob, `stack-drift-${outcome.score}.${clip.ext}`, runText(), myLink()).then((r) => tell(shareLabel(r)))}
          onShareCard={() => card && void shareFile(card.blob, `stack-drift-${outcome.score}.jpg`, runText(), myLink()).then((r) => tell(shareLabel(r)))}
          onChallenge={() => void shareLink(runText(), myLink()).then((r) => tell(shareLabel(r)))}
        />
      )}

      {rotateBlock && (
        <div className="rotate-overlay" role="dialog" aria-label={T('Telefonu yatay çevir', 'Turn your phone sideways')}>
          <div className="rotate-phone" aria-hidden="true">
            <RotateCw size={34} />
          </div>
          <strong>{T('TELEFONU YATAY ÇEVİR', 'TURN YOUR PHONE SIDEWAYS')}</strong>
          {fsSupported && (
            <button type="button" className="play is-small" onClick={() => void enterImmersive()}>
              <Maximize2 size={16} /> {T('TAM EKRAN', 'FULLSCREEN')}
            </button>
          )}
        </div>
      )}

      {modal === 'settings' && <SettingsModal settings={settings} onChange={updateSettings} onClose={() => setModal(null)} inGame={inGame} onRestart={retry} onQuit={toMenu} />}
    </div>
  );
}

export default App;
