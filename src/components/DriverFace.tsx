import { useEffect, useRef } from 'react';
import { DriverId, getDriverById } from '../game/drivers';
import type { FaceEvent, FaceKind } from '../game/engine';
import type { ViolenceLevel } from '../game/settings';

/**
 * Grotesque retro-horror pixel-art driver portrait (80×92 canvas) inspired by classic Doom & Carmageddon.
 * Supports 6 distinct horror characters, progressive gruesome HP damage (bruises, cuts, knocked-out teeth,
 * cracked skull bone, buzzing flies), police siren strobe lighting, and visceral reactions to every game state.
 */

export interface DriverFaceProps {
  driverId: DriverId;
  face: FaceEvent | null;
  phase: 'menu' | 'playing' | 'gameover';
  paused: boolean;
  speedKmh: number;
  driftAngle: number;
  airborne: boolean;
  nitroActive: boolean;
  braking: boolean;
  wantedStars: number;
  hp: number;
  maxHp: number;
  violence: ViolenceLevel;
  /** True while the driver is actively speaking a gritty horror voice line (syncs jaw & mouth animation). */
  talking?: boolean;
}

type Brow = 'flat' | 'angry' | 'up' | 'mad';
type Eyes = 'normal' | 'wide' | 'squint' | 'closed' | 'crazy' | 'x' | 'half' | 'wink' | 'rolled';
type Mouth = 'sneer' | 'grin' | 'scream' | 'grit' | 'tongue' | 'laugh' | 'lick' | 'o' | 'slack' | 'smirk' | 'dead';

interface Expr {
  brow: Brow;
  eyes: Eyes;
  mouth: Mouth;
  gx: number;
  gy: number;
  shake: number;
  bob: number;
  finger: boolean;
  sweat: boolean;
  label: string;
}

const W = 80;
const H = 92;
const CX = 40;

const DURATION: Record<FaceKind, number> = {
  kill: 2.3,
  gore: 2.8,
  massacre: 3.4,
  'kill-animal': 2.0,
  hurt: 1.1,
  crash: 1.9,
  explosion: 2.0,
  demolish: 2.2,
  'police-kill': 2.3,
  wanted: 2.1,
  escaped: 2.2,
  reward: 1.4,
  heal: 1.5,
  smash: 1.0,
  airtime: 1.2,
  nitro: 1.5,
  'drift-fail': 1.3,
  dead: 999,
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

type RGB = [number, number, number];
const HEX_CACHE = new Map<string, RGB>();
const hex = (h: string): RGB => {
  let c = HEX_CACHE.get(h);
  if (!c) {
    c = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    HEX_CACHE.set(h, c);
  }
  return c;
};
const noise = (x: number, y: number) => (((Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663)) >>> 0) % 1000) / 1000;
const snoise = (x: number, y: number, s: number) => {
  const gx = x / s;
  const gy = y / s;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let fx = gx - ix;
  let fy = gy - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = noise(ix, iy) + (noise(ix + 1, iy) - noise(ix, iy)) * fx;
  const b = noise(ix, iy + 1) + (noise(ix + 1, iy + 1) - noise(ix, iy + 1)) * fx;
  return a + (b - a) * fy;
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const gauss = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) =>
  Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);

function segD(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const vx = bx - ax;
  const vy = by - ay;
  const t = clamp01(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1));
  return Math.hypot(x - (ax + vx * t), y - (ay + vy * t));
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CharDna {
  pores: readonly (readonly [number, number])[];
  splats: { x: number; y: number; r: number; drip: number; shade: number }[];
  veins: { side: number; dy: number; len: number; kink: number }[];
  capillaries: { x: number; y: number; dx: number; dy: number }[];
  teeth: number[];
}

const DNA_CACHE = new Map<DriverId, CharDna>();
function getDna(driverId: DriverId): CharDna {
  let dna = DNA_CACHE.get(driverId);
  if (dna) return dna;
  const ch = getDriverById(driverId);
  const R = rng(ch.seed);
  const pores = Array.from({ length: 220 }, () => [Math.floor(R() * W), Math.floor(R() * H)] as const);
  const splats = Array.from({ length: 92 }, () => {
    const a = R() * Math.PI * 2;
    const d = Math.pow(R(), 0.68) * 28;
    return {
      x: CX + Math.cos(a) * d,
      y: 46 + Math.sin(a) * d * 1.12,
      r: R() < 0.24 ? 2 : R() < 0.58 ? 1 : 0,
      drip: R() < 0.36 ? 2 + Math.floor(R() * 7) : 0,
      shade: R(),
    };
  });
  const veins = Array.from({ length: 16 }, () => ({
    side: R() < 0.5 ? -1 : 1,
    dy: Math.floor(R() * 3) - 1,
    len: 1 + Math.floor(R() * 4),
    kink: R() < 0.5 ? -1 : 1,
  }));
  const capillaries = Array.from({ length: 18 }, () => {
    const onNose = R() < 0.45;
    return onNose
      ? { x: CX - 4 + R() * 8, y: 48 + R() * 6, dx: R() < 0.5 ? 1 : -1, dy: R() < 0.5 ? 1 : 0 }
      : { x: (R() < 0.5 ? 22 : 51) + R() * 7, y: 48 + R() * 8, dx: R() < 0.5 ? 1 : -1, dy: R() < 0.5 ? 1 : -1 };
  });
  const teeth = Array.from({ length: 24 }, (_, i) =>
    driverId === 'butcher' && i === 7 ? -1 : R() < 0.14 ? 4 : R() < 0.32 ? 3 : Math.floor(R() * 3)
  );
  dna = { pores, splats, veins, capillaries, teeth };
  DNA_CACHE.set(driverId, dna);
  return dna;
}

const TOOTH_COLS = ['#ece0a2', '#dfc87a', '#c9aa54', '#9c7c32', '#5c3c18'].map(hex);
const ALB_RED = hex('#a83c32');
const ALB_BAG = hex('#5e374e');
const ALB_STUBBLE = hex('#58503c');
const ALB_BONE = hex('#ddd5bc');
const AMBIENT: RGB = [0.19, 0.14, 0.18];
const KEY: RGB = [0.96, 0.85, 0.7];
const RIM_BLOOD: RGB = [0.85, 0.14, 0.1];
const LK = (() => {
  const v = [-0.48, -0.62, 0.62];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n);
})();
const LR = (() => {
  const v = [0.92, -0.14, 0.32];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n);
})();
const LL = (() => {
  const v = [-0.92, -0.14, 0.32];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n);
})();
const HV = (() => {
  const v = [LK[0], LK[1], LK[2] + 1];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n);
})();

export interface Live {
  t: number;
  act: { kind: FaceKind; t0: number; dur: number; power: number } | null;
  lastId: number;
  blood: number;
  stain: number;
  soot: number;
  nosebleed: number;
  snot: number;
  teethOut: number[];
  cut: number;
  still: number;
  blinkAt: number;
  blinkEnd: number;
  gaze: [number, number];
  gazeTo: [number, number];
  gazeAt: number;
  flesh: number;
  twitch: number;
  /** Head-slam timer after a hard brake / sudden stop. */
  lurch: number;
  prevSpeed: number;
}

export const freshLive = (): Live => ({
  t: 0,
  act: null,
  lastId: -1,
  blood: 0.16,
  stain: 0.25,
  soot: 0,
  nosebleed: 0,
  snot: 0,
  teethOut: [],
  cut: 0,
  still: 0,
  blinkAt: 2.2,
  blinkEnd: 0,
  gaze: [0, 0],
  gazeTo: [0, 0],
  gazeAt: 1,
  flesh: 0,
  twitch: 0,
  lurch: 0,
  prevSpeed: 0,
});

function pickExpr(p: DriverFaceProps, L: Live): Expr {
  const e: Expr = {
    brow: 'flat',
    eyes: 'normal',
    mouth: 'sneer',
    gx: L.gaze[0],
    gy: L.gaze[1],
    shake: 0,
    bob: 0,
    finger: false,
    sweat: false,
    label: 'Sürücü',
  };
  const hpK = p.hp / Math.max(1, p.maxHp);
  if (p.phase === 'gameover' || (p.phase === 'playing' && p.hp <= 0)) {
    return { ...e, brow: 'up', eyes: 'x', mouth: 'dead', gx: 0, gy: 0, label: 'Sürücü öldü' };
  }
  const a = L.act;
  if (a) {
    const k = (L.t - a.t0) / a.dur;
    const wob = Math.sin(L.t * 11);
    switch (a.kind) {
      case 'kill':
        return k < 0.55
          ? { ...e, brow: 'mad', eyes: 'crazy', mouth: 'laugh', bob: Math.round(Math.abs(wob) * 1.4), shake: 0.35, label: 'Sürücü kahkaha atıyor' }
          : { ...e, brow: 'angry', eyes: 'half', mouth: 'lick', gx: -0.6, gy: -0.3, label: 'Sürücü kan tadıyor' };
      case 'gore':
        return { ...e, brow: 'mad', eyes: 'crazy', mouth: k < 0.55 ? 'laugh' : 'tongue', bob: Math.round(Math.abs(wob) * 1.6), shake: 0.7, label: 'Sürücü kanla çıldırdı' };
      case 'massacre':
        return { ...e, brow: 'mad', eyes: k < 0.65 ? 'crazy' : 'rolled', mouth: k < 0.55 ? 'laugh' : 'tongue', bob: Math.round(Math.abs(wob) * 2.2), shake: 1.0, label: 'Sürücü katliam vecdinde' };
      case 'kill-animal':
        return k < 0.5
          ? { ...e, brow: 'angry', eyes: 'wide', mouth: 'grin', shake: 0.3, label: 'Sürücü sırıtıyor' }
          : { ...e, brow: 'flat', eyes: 'half', mouth: 'lick', gx: 0.6, label: 'Sürücü dudaklarını yalıyor' };
      case 'hurt':
        return { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', shake: 1.2 * (1 - k), label: 'Sürücü acı çekiyor' };
      case 'crash':
        return k < 0.5
          ? { ...e, brow: 'up', eyes: 'closed', mouth: 'scream', shake: 2.3 * (1 - k), label: 'Sürücü çarpıştı' }
          : { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', shake: 0.8, label: 'Sürücü dişlerini sıkıyor' };
      case 'explosion':
        return { ...e, brow: 'mad', eyes: 'wide', mouth: k < 0.5 ? 'scream' : 'laugh', shake: k < 0.5 ? 1.8 : 0.4, gx: 0, gy: 0, label: 'Patlama!' };
      case 'demolish':
        return { ...e, brow: 'mad', eyes: 'crazy', mouth: k < 0.45 ? 'grit' : 'laugh', shake: 1.6 * (1 - k * 0.5), bob: Math.round(Math.abs(wob)), label: 'Bina yıkıldı!' };
      case 'police-kill':
        return { ...e, brow: 'mad', eyes: 'squint', mouth: 'laugh', bob: Math.round(Math.abs(wob) * 1.5), shake: 0.4, label: 'Polis parçalandı' };
      case 'wanted':
        return { ...e, brow: 'up', eyes: 'wide', mouth: 'grit', gx: Math.sin(L.t * 9) > 0 ? 1 : -1, gy: 0, sweat: true, shake: 0.3, label: 'Polis peşinde' };
      case 'escaped':
        return { ...e, brow: 'flat', eyes: 'wink', mouth: 'smirk', label: 'Polisi atlattı' };
      case 'reward':
        return { ...e, brow: 'up', eyes: 'wide', mouth: 'grin', gy: -0.4, label: 'Sürücü açgözlüce sırıtıyor' };
      case 'heal':
        return { ...e, brow: 'up', eyes: 'half', mouth: 'smirk', label: 'Tamir edildi' };
      case 'smash':
        return { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', shake: 0.7, label: 'Bina darbesi' };
      case 'airtime':
        return { ...e, brow: 'up', eyes: 'wide', mouth: 'scream', gy: -0.85, shake: 0.4, label: 'Havada panik!' };
      case 'nitro':
        return { ...e, brow: 'mad', eyes: 'crazy', mouth: 'scream', shake: 1.0, gx: 0, gy: 0, label: 'Nitro cinneti!' };
      case 'drift-fail':
        return { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', shake: 0.6, label: 'Öfkeli' };
      default:
        break;
    }
  }
  if (L.lurch > 0) {
    // Hard brake: skull slams forward into the wheel, then snaps back
    const k = L.lurch / 0.7;
    return { ...e, brow: 'up', eyes: k > 0.5 ? 'wide' : 'squint', mouth: k > 0.5 ? 'scream' : 'grit', gy: 1, bob: Math.round(k * 3), shake: 1.6 * k, label: 'Sert fren!' };
  }
  if (p.airborne) return { ...e, brow: 'up', eyes: 'wide', mouth: 'scream', gy: -0.8, shake: 0.35, label: 'Havada' };
  if (p.nitroActive) return { ...e, brow: 'mad', eyes: 'crazy', mouth: 'scream', shake: 0.9, gx: 0, gy: 0, label: 'Nitro cinneti' };
  if (p.driftAngle > 12) return { ...e, brow: 'mad', eyes: 'crazy', mouth: p.driftAngle > 28 ? 'tongue' : 'grin', gx: Math.sin(L.t * 4) * 0.5, label: 'Drift sırıtışı' };
  if (hpK < 0.25) return { ...e, brow: 'up', eyes: 'wide', mouth: 'slack', sweat: true, shake: 0.45, label: 'Ölmek üzere' };
  if (p.speedKmh > 170) {
    const flap = Math.sin(L.t * 13) > 0;
    return { ...e, brow: 'mad', eyes: 'crazy', mouth: flap ? 'tongue' : 'laugh', gx: 0, gy: -0.2, sweat: true, shake: 0.55, label: 'Hız cinneti' };
  }
  if (p.speedKmh > 130) return { ...e, brow: 'angry', eyes: 'wide', mouth: 'grin', gx: 0, gy: 0, sweat: p.speedKmh > 150, shake: 0.25, label: 'Hız deliliği' };
  if (p.wantedStars >= 2) return { ...e, brow: 'angry', eyes: 'wide', mouth: 'grit', gx: Math.sin(L.t * 4.5) > 0 ? 1 : -1, sweat: true, label: 'Polis takibi' };
  if (L.still > 5.0 && !p.paused && p.driverId === 'butcher') {
    const eat = L.t % 6 > 4.6;
    return { ...e, brow: 'flat', eyes: 'half', mouth: eat ? 'lick' : 'slack', finger: !eat, gx: -0.5, gy: 0.4, label: 'Bekliyor' };
  }
  if (p.braking && p.speedKmh > 40) return { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', label: 'Fren' };
  // Creepy idle twitch
  if (Math.sin(L.t * 1.9) > 0.92) return { ...e, brow: 'mad', eyes: 'crazy', mouth: 'grin', shake: 0.3, label: 'Sürücü tik geçiriyor' };
  return e;
}

interface Geo {
  open: number;
  wide: number;
  smile: number;
  smileR: number;
  jaw: number;
  cheek: number;
  bL: [number, number];
  bR: [number, number];
  noseX: number;
}

const MOUTH_GEO: Record<Mouth, [number, number, number, number]> = {
  sneer: [0.18, 0.22, 0.05, 0.85],
  smirk: [0.06, 0.12, 0.2, 1.0],
  grin: [0.48, 1.05, 1.05, 0],
  laugh: [0.9, 1.0, 0.9, 0],
  tongue: [0.68, 0.92, 0.8, 0],
  scream: [1.05, 0.65, -0.45, 0],
  o: [0.65, 0.16, -0.1, 0],
  grit: [0.36, 1.0, -0.25, 0],
  lick: [0.1, 0.28, 0.3, 0],
  slack: [0.56, 0.4, -0.62, 0],
  dead: [0.64, 0.42, -0.75, 0],
};

const BROW_GEO: Record<Brow, [[number, number], [number, number]]> = {
  flat: [[0, 0], [0, 0]],
  angry: [[2.6, -1.2], [2.6, -1.2]],
  up: [[-2.5, 0], [-2.5, 0]],
  mad: [[2.8, -1.2], [-2.8, 0.6]],
};

function geoOf(ex: Expr, L: Live, driverId: DriverId): Geo {
  const [open, wide, smile, smileR] = MOUTH_GEO[ex.mouth];
  const [bL, bR] = BROW_GEO[ex.brow];
  const extraWide = driverId === 'clown' || driverId === 'psycho' || driverId === 'rotskull' ? 0.25 : 0;
  return {
    open,
    wide: wide + extraWide,
    smile,
    smileR,
    jaw: open * 4.2,
    cheek: Math.max(0, smile),
    bL,
    bR,
    noseX: CX + (L.teethOut.length >= 2 ? 1.2 : 0),
  };
}

function headH(x: number, y: number, G: Geo, id: DriverId): number {
  const gaunt = id === 'rotskull' || id === 'revenant' ? 0.91 : id === 'butcher' ? 1.04 : 0.98;
  const rx = 23.5 * gaunt;
  const ry = 27.5;
  const e1 = 1 - ((x - CX) / rx) ** 2 - ((y - 37) / ry) ** 2;
  const jy = 60 + G.jaw * 0.55;
  const jr = 15 + G.jaw * 0.55;
  const jw = (id === 'rotskull' || id === 'revenant' ? 17.5 : id === 'butcher' ? 22.5 : 20.5);
  const e2 = 1 - ((x - CX) / jw) ** 2 - ((y - jy) / jr) ** 2;

  // Plague doctor has an outer hood silhouette
  if (id === 'plague') {
    const hood = 1 - ((x - CX) / 28.5) ** 2 - ((y - 42) / 34) ** 2;
    if (hood <= 0 && e1 <= 0 && e2 <= 0) return NaN;
    let h = Math.max(e1 > 0 ? Math.sqrt(e1) : 0, e2 > 0 ? Math.sqrt(e2) * 0.85 : 0, hood > 0 ? Math.sqrt(hood) * 0.62 : 0);
    // Pronounced curved leather bird beak projecting down center
    const beakW = Math.max(1.2, 8.5 - Math.max(0, y - 42) * 0.26);
    if (y >= 36 && y <= 73) {
      const bx = (x - CX) / beakW;
      if (Math.abs(bx) < 1) {
        const taper = 1 - Math.abs((y - 52) / 22);
        h += Math.sqrt(1 - bx * bx) * Math.max(0, taper) * 0.72;
      }
    }
    // Goggle sockets
    h += 0.22 * gauss(x, y, CX - 9.2, 39, 5.2, 4.6) + 0.22 * gauss(x, y, CX + 9.2, 39, 5.2, 4.6);
    h -= 0.16 * gauss(x, y, CX - 9.2, 39, 3.6, 3.2) + 0.16 * gauss(x, y, CX + 9.2, 39, 3.6, 3.2);
    return h;
  }

  if (e1 <= 0 && e2 <= 0) return NaN;
  let h = Math.max(e1 > 0 ? Math.sqrt(e1) : 0, e2 > 0 ? Math.sqrt(e2) * 0.94 : 0);

  // Brow ridge, deep horror sockets, sharp cheekbones
  h += 0.24 * gauss(x, y, CX - 8.8, 33 + G.bL[0] * 0.5, 6, 2.0) + 0.24 * gauss(x, y, CX + 8.8, 33 + G.bR[0] * 0.5, 6, 2.0);
  const sockDepth = id === 'rotskull' || id === 'revenant' ? 0.44 : 0.34;
  h -= sockDepth * gauss(x, y, CX - 8.8, 39.2, 5.2, 3.6) + sockDepth * gauss(x, y, CX + 8.8, 39.2, 5.2, 3.6);
  const cheekH = id === 'rotskull' || id === 'revenant' ? 0.26 : 0.18;
  h += cheekH * gauss(x, y, CX - 14.5, 48 - G.cheek * 2.2, 5.0, 4.0) + cheekH * gauss(x, y, CX + 14.5, 48 - G.cheek * 2.2, 5.0, 4.0);
  if (id === 'rotskull' || id === 'revenant') {
    // Hollowed gaunt sub-cheek pits
    h -= 0.22 * (gauss(x, y, CX - 13, 56, 4.5, 4.5) + gauss(x, y, CX + 13, 56, 4.5, 4.5));
  }
  // Nose
  if (id === 'rotskull') {
    h -= 0.3 * gauss(x, y, CX, 50, 3.2, 4.2); // sunken skull nasal cavity
  } else {
    const bulb = id === 'clown' ? 0.68 : 0.52;
    h += 0.28 * gauss(x, y, CX, 43, 2.1, 6.5);
    h += bulb * gauss(x, y, G.noseX, 51, id === 'clown' ? 4.8 : 4.2, id === 'clown' ? 4.2 : 3.4);
    h += 0.22 * (gauss(x, y, G.noseX - 4.4, 53, 2.2, 1.9) + gauss(x, y, G.noseX + 4.4, 53, 2.2, 1.9));
  }
  // Nasolabial horror creases
  const fold = 0.14 + 0.12 * G.cheek;
  const fy = 64 + G.jaw * 0.35 - G.cheek * 1.6;
  h -= fold * Math.exp(-(segD(x, y, CX - 5, 54, CX - 10.5 - G.wide * 2, fy) ** 2) * 0.7);
  h -= fold * Math.exp(-(segD(x, y, CX + 5, 54, CX + 10.5 + G.wide * 2, fy) ** 2) * 0.7);
  // Lips, jaw, chin
  h += 0.12 * gauss(x, y, CX, 60, 7 + G.wide * 3.5, 1.4);
  h += 0.15 * gauss(x, y, CX, 65.5 + G.jaw, 6 + G.wide * 2.5, 1.7);
  h += 0.2 * gauss(x, y, CX, 72.5 + G.jaw, 5.2, 3.2);
  if (id === 'butcher') {
    h += 0.18 * (gauss(x, y, CX - 17, 64, 6, 6) + gauss(x, y, CX + 17, 64, 6, 6)); // bloated jowls
  }
  // Skull scar groove
  h -= 0.09 * Math.exp(-((segD(x, y, CX + 6, 13, CX + 16, 28) / 0.95) ** 2));
  return h;
}

function bodyH(x: number, y: number, id: DriverId): [number, number] {
  if (id !== 'plague') {
    for (const ecx of [14.5, 65.5]) {
      const e = 1 - ((x - ecx) / 4.4) ** 2 - ((y - 44.5) / 7.8) ** 2;
      if (e > 0) return [Math.sqrt(e) * 0.46, 2];
    }
  }
  if (y >= 66) {
    const neckW = (id === 'plague' ? 18 : 13) + Math.max(0, y - 76) * 3.1;
    const hw = Math.min(39, neckW);
    const dx = (x - CX) / hw;
    if (Math.abs(dx) < 1) {
      let h = Math.sqrt(1 - dx * dx) * (y < 76 ? 0.62 : 0.52);
      h += 0.15 * gauss(x, y, CX, 75, 2.2, 1.9);
      h += 0.1 * Math.exp(-(segD(x, y, CX - 6, 68, CX - 2.5, 80) ** 2)) + 0.1 * Math.exp(-(segD(x, y, CX + 6, 68, CX + 2.5, 80) ** 2));
      const outfit = id === 'plague' || y >= 79 || (y >= 76 && Math.abs(x - CX) > 10);
      return [h, outfit ? 4 : 3];
    }
  }
  return [NaN, 0];
}

export function drawDriverPortrait(ctx: CanvasRenderingContext2D, p: DriverFaceProps, L: Live, ex: Expr) {
  const ch = getDriverById(p.driverId);
  const dna = getDna(p.driverId);
  const t = L.t;
  const gore = p.violence === 'clean' ? 0 : p.violence === 'arcade' ? 0.7 : 1;
  const hpK = clamp01(p.hp / Math.max(1, p.maxHp));
  const dead = ex.eyes === 'x';
  const sickK = dead ? 0 : clamp01((0.68 - hpK) / 0.58);
  const albOk = hex(ch.skinHex);
  const albSick = hex(ch.sickHex);
  const albDead = hex(ch.deadHex);
  const albOutfit = hex(ch.outfitHex);
  const albHair = hex(ch.hairHex);
  const albEye = hex(ch.eyeHex);
  const baseAlb = dead ? albDead : mix(albOk, albSick, sickK);
  const bruise = clamp01((0.74 - hpK) / 0.55) + L.cut * 0.25;
  const skullCrack = clamp01((0.42 - hpK) / 0.34);
  const sweat = ex.sweat || hpK < 0.32 ? 1 : 0;
  const G = geoOf(ex, L, p.driverId);
  // Lip-sync talking mouth animation whenever the horror driver is shouting a voice line!
  if (p.talking && !dead) {
    const syllable = Math.abs(Math.sin(t * 17.5) * 0.72 + Math.sin(t * 29.3) * 0.28);
    G.open = Math.max(G.open * 0.45, 0.22 + syllable * 0.85);
    G.jaw = G.open * 4.4;
    G.wide = Math.max(G.wide, 0.55 + syllable * 0.45);
  }

  const img = ctx.createImageData(W, H);
  const buf = img.data;
  const set = (x: number, y: number, c: RGB, a = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
    const i = (iy * W + ix) * 4;
    if (a >= 1) {
      buf[i] = Math.max(0, Math.min(255, c[0]));
      buf[i + 1] = Math.max(0, Math.min(255, c[1]));
      buf[i + 2] = Math.max(0, Math.min(255, c[2]));
    } else {
      buf[i] = Math.max(0, Math.min(255, buf[i] + (c[0] - buf[i]) * a));
      buf[i + 1] = Math.max(0, Math.min(255, buf[i + 1] + (c[1] - buf[i + 1]) * a));
      buf[i + 2] = Math.max(0, Math.min(255, buf[i + 2] + (c[2] - buf[i + 2]) * a));
    }
    buf[i + 3] = 255;
  };

  // Police siren strobe (red/blue harsh rim light when wanted!)
  const sirenOn = p.wantedStars > 0 && p.phase === 'playing' && !dead;
  const sirenPhase = sirenOn ? (Math.sin(t * 14) > 0 ? 1 : -1) : 0;
  const rimR: RGB = sirenPhase > 0 ? [1.0, 0.12, 0.1] : sirenPhase < 0 ? [0.14, 0.42, 1.0] : p.nitroActive ? [1.0, 0.38, 0.08] : RIM_BLOOD;
  const rimL: RGB = sirenPhase < 0 ? [1.0, 0.12, 0.1] : sirenPhase > 0 ? [0.14, 0.42, 1.0] : [0.35, 0.06, 0.08];

  // Background: ominous dark horror crimson vignette + siren glow / low-HP heartbeat pulse
  const pulse = hpK < 0.3 && !dead ? 0.5 + 0.5 * Math.sin(t * 7.5) : 0;
  const bgCore = p.driverId === 'plague' ? hex('#142818') : hex('#3e090b');
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r = Math.hypot((x - CX) / 48, (y - 38) / 56);
      let c = mix(bgCore, hex('#060304'), clamp01(r * 1.18));
      if (pulse > 0) c = mix(c, hex('#880d0d'), pulse * 0.42 * (1 - clamp01(r)));
      if (sirenOn) {
        const sideK = sirenPhase > 0 ? clamp01((x - CX) / CX) : clamp01((CX - x) / CX);
        c = mix(c, sirenPhase > 0 ? hex('#a01414') : hex('#143aa8'), sideK * 0.38);
      }
      set(x, y, c);
    }
  }

  const sx = ex.shake > 0 ? Math.round(Math.sin(t * 61) * ex.shake * 2.0) : 0;
  const sy = ex.shake > 0 ? Math.round(Math.cos(t * 47) * ex.shake * 1.4) : 0;
  const ox = sx;
  const oy = sy + ex.bob;

  // Height field & regions (1=head, 2=ear, 3=neck, 4=outfit)
  const hf = new Float32Array(W * H).fill(NaN);
  const reg = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const fx = x - ox;
      const fy = y - oy;
      const h = headH(fx, fy, G, p.driverId);
      const i = y * W + x;
      if (!Number.isNaN(h)) {
        hf[i] = h;
        reg[i] = 1;
        continue;
      }
      const [bh, br] = bodyH(fx, fy, p.driverId);
      if (br) {
        hf[i] = bh;
        reg[i] = br;
      }
    }
  }

  const hAt = (x: number, y: number, fallback: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return fallback - 0.3;
    const v = hf[y * W + x];
    return Number.isNaN(v) ? fallback - 0.3 : v;
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const h = hf[i];
      if (Number.isNaN(h)) continue;
      const r = reg[i];
      const fx = x - ox;
      const fy = y - oy;
      const gx = (hAt(x + 1, y, h) - hAt(x - 1, y, h)) * 0.5;
      const gy = (hAt(x, y + 1, h) - hAt(x, y - 1, h)) * 0.5;
      let nx = -gx * 9.5;
      let ny = -gy * 9.5;
      let nz = 1;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl;
      ny /= nl;
      nz /= nl;

      const diff = clamp01((nx * LK[0] + ny * LK[1] + nz * LK[2] + 0.14) / 1.14);
      const rimRight = Math.pow(clamp01(nx * LR[0] + ny * LR[1] + nz * LR[2]), 2.4);
      const rimLeft = Math.pow(clamp01(nx * LL[0] + ny * LL[1] + nz * LL[2]), 2.4);
      const hb = (hAt(x + 2, y, h) + hAt(x - 2, y, h) + hAt(x, y + 2, h) + hAt(x, y - 2, h)) * 0.25;
      const cavity = Math.min(0.52, Math.max(0, (hb - h) * 5.4));

      let a: RGB = baseAlb;
      let stubble = 0;
      if (r === 4) {
        a = (x + (y >> 1)) % 2 ? albOutfit : mix(albOutfit, hex('#1a1212'), 0.32);
        if (p.driverId === 'butcher' && ((x * 7 + y * 13) % 15 === 0 || (fx > 38 && fy > 82))) {
          a = mix(a, hex('#7e1414'), 0.65); // blood-soaked butcher apron
        }
        if (p.driverId === 'clown') {
          // Ruffled blood-stained clown collar
          a = Math.sin(fx * 0.55) > 0 ? hex('#d9d2c5') : hex('#991b1b');
        }
      } else if (r === 1) {
        if (p.driverId === 'plague') {
          // Hood around the outer edge, dark stitched leather mask inside
          const maskCore = Math.hypot((fx - CX) / 19, (fy - 44) / 22) < 1 || (Math.abs(fx - CX) < 9.5 && fy >= 36 && fy <= 74);
          a = maskCore ? baseAlb : albHair;
          if (maskCore && Math.abs(fx - CX) < 9 && fy > 44) {
            // Worn oily leather beak
            a = mix(a, hex('#2b221a'), clamp01((fy - 44) / 30) * 0.5);
          }
        } else if (p.driverId === 'rotskull') {
          // Half exposed bone, half hanging necrotic greenish-purple rotten flesh on left side
          const rotPatch = fx < CX - 3 + Math.sin(fy * 0.18) * 5 && fy > 28 && fy < 66 && snoise(fx, fy, 4) > 0.38;
          a = rotPatch ? hex('#5e6945') : baseAlb;
          if (rotPatch && snoise(fx + 9, fy, 2.5) > 0.62) a = hex('#6c2832'); // raw rotting edge
        } else if (p.driverId === 'psycho') {
          // Patchwork stitched mortuary skin panels
          const panel = (fx < CX ? 1 : 0) + (fy < 44 ? 2 : 0);
          const patches: RGB[] = [hex('#b5aa94'), hex('#928b80'), hex('#a89a8e'), hex('#8a927d')];
          a = dead ? albDead : mix(patches[panel], albSick, sickK * 0.5);
        } else if (p.driverId === 'clown') {
          // Cracked chalk-white greasepaint revealing sickly skin beneath
          const crack = snoise(fx, fy, 3.2) > 0.72 || fy < 16;
          a = crack ? hex('#99836a') : baseAlb;
          // Grotesque dark purple eye triangles
          const inTriL = Math.abs(fx - (CX - 9)) < Math.max(0, 6.2 - Math.abs(fy - 39) * 0.55);
          const inTriR = Math.abs(fx - (CX + 9)) < Math.max(0, 6.2 - Math.abs(fy - 39) * 0.55);
          if (inTriL || inTriR) a = mix(a, hex('#2a1530'), 0.72);
          // Bulbous crimson nose
          const nr = gauss(fx, fy, G.noseX, 51, 5.2, 4.4);
          a = mix(a, hex('#c4161e'), Math.min(0.95, nr * 1.15));
        } else {
          // Butcher / Revenant
          const wr = 0.78 * gauss(fx, fy, G.noseX, 51, 4.5, 3.6) + 0.45 * (gauss(fx, fy, CX - 13, 52, 4.8, 3.6) + gauss(fx, fy, CX + 13, 52, 4.8, 3.6));
          a = mix(a, p.driverId === 'revenant' ? hex('#4e2b3b') : ALB_RED, Math.min(0.85, wr));
          a = mix(a, ALB_BAG, Math.min(0.82, 0.72 * (gauss(fx, fy, CX - 9, 43.5, 5.0, 1.8) + gauss(fx, fy, CX + 9, 43.5, 5.0, 1.8))));
          if (p.driverId === 'butcher') {
            const lipZone = Math.abs(fx - CX) < 8 + G.wide * 4.5 && fy > 58 && fy < 68 + G.jaw;
            if (!lipZone) stubble = clamp01((fy - 54) / 6) * 0.44;
            a = mix(a, ALB_STUBBLE, stubble);
          }
        }
      } else if (r === 2) {
        a = mix(a, ALB_RED, 0.28);
      }

      const spec = r === 4 ? 0 : Math.pow(clamp01(nx * HV[0] + ny * HV[1] + nz * HV[2]), 15) * (0.16 + sweat * 0.34) * (1 - stubble);
      const k = 1 - cavity;
      let cr = (a[0] * (AMBIENT[0] + KEY[0] * diff * 0.88) * k + 255 * rimR[0] * rimRight * 0.65 + 255 * rimL[0] * rimLeft * 0.45 + 255 * spec) | 0;
      let cg = (a[1] * (AMBIENT[1] + KEY[1] * diff * 0.88) * k + 255 * rimR[1] * rimRight * 0.65 + 255 * rimL[1] * rimLeft * 0.45 + 255 * spec * 0.94) | 0;
      let cb = (a[2] * (AMBIENT[2] + KEY[2] * diff * 0.88) * k + 255 * rimR[2] * rimRight * 0.65 + 255 * rimL[2] * rimLeft * 0.45 + 255 * spec * 0.82) | 0;

      const mott = r === 4 ? 1 : 0.92 + snoise(x + 3, y + 1, 3.6) * 0.14;
      const d = (dither(x, y) - 0.5) * 4.2;
      cr = Math.round((cr * mott + d) / 7) * 7;
      cg = Math.round((cg * mott + d) / 7) * 7;
      cb = Math.round((cb * mott + d) / 7) * 7;
      set(x, y, [cr, cg, cb]);
    }
  }

  const P = (x: number, y: number, c: RGB | string, a = 1) => set(x + ox, y + oy, typeof c === 'string' ? hex(c) : c, a);
  const line = (x0: number, y0: number, x1: number, y1: number, c: RGB | string, a = 1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) P(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c, a);
  };
  const inHead = (x: number, y: number) => {
    const px = Math.round(x + ox);
    const py = Math.round(y + oy);
    return px >= 0 && py >= 0 && px < W && py < H && reg[py * W + px] === 1;
  };
  const shade = (x: number, y: number, f: number, a = 1) => {
    const px = Math.round(x + ox);
    const py = Math.round(y + oy);
    if (px < 0 || py < 0 || px >= W || py >= H || !reg[py * W + px]) return;
    const i = (py * W + px) * 4;
    const k = 1 + (f - 1) * a;
    buf[i] = Math.min(255, buf[i] * k);
    buf[i + 1] = Math.min(255, buf[i + 1] * k);
    buf[i + 2] = Math.min(255, buf[i + 2] * k * (f < 1 ? 1.04 : 1));
  };
  const crease = (pts: [number, number][], dark: number, hi: number, hx: number, hy: number, a = 1) => {
    for (let s2 = 0; s2 < pts.length - 1; s2++) {
      const [x0, y0] = pts[s2];
      const [x1, y1] = pts[s2 + 1];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const y = y0 + ((y1 - y0) * i) / n;
        shade(x, y, dark, a);
        shade(x + hx, y + hy, hi, a);
      }
    }
  };

  // Silhouette horror contour + jaw shadow on neck
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const r = reg[i];
      if (r === 1 || r === 2) {
        const edge = !reg[i - 1] || !reg[i + 1] || !reg[i - W] || !reg[i + W];
        if (edge) shade(x - ox, y - oy, 0.36);
      } else if (r === 3 || r === 4) {
        for (let k = 1; k <= 5; k++) {
          if (y - k >= 0 && reg[i - k * W] === 1) {
            shade(x - ox, y - oy, 0.42 + k * 0.1);
            break;
          }
        }
      }
    }
  }

  const strain = ex.brow === 'up' ? 1 : ex.brow === 'angry' || ex.brow === 'mad' ? 0.85 : 0.55;
  if (p.driverId !== 'plague') {
    // Deep forehead furrows, angry frown creases, eye-bag shadows & crow's feet
    for (let w = 0; w < 3; w++) {
      const y0 = 22 + w * 3.1 - (ex.brow === 'up' ? 1.2 : 0);
      const pts: [number, number][] = [];
      for (let x = 25 + w; x <= 55 - w; x += 2) pts.push([x, y0 + Math.sin(x * 0.42 + w) * 0.75]);
      crease(pts, 0.58, 1.18, 0, 1, strain);
    }
    if (ex.brow === 'angry' || ex.brow === 'mad' || ex.mouth === 'grit' || ex.mouth === 'scream') {
      crease([[CX - 2, 30], [CX - 2.6, 38.5]], 0.46, 1.18, 1, 0);
      crease([[CX + 2, 30], [CX + 2.6, 38.5]], 0.46, 1.18, -1, 0);
      // Throbbing swollen forehead temple vein
      const pv = Math.sin(t * 10) > 0 ? 0.95 : 0.65;
      line(34, 29, 32, 22, '#6c7c42', pv);
      line(32, 22, 34, 16, '#6c7c42', pv);
      line(33, 23, 30, 20, '#889a56', pv * 0.85);
    }
    // Deep sunken bags under eyes & gnarled crow's feet
    for (const side of [-1, 1]) {
      const ox2 = CX + side * 16;
      for (let k = -1; k <= 1; k++) crease([[ox2, 39.5 + k], [ox2 + side * 3.5, 39 + k * 2.2]], 0.64, 1.12, 0, 1, 0.9);
      const ecx = CX + side * 9;
      crease([[ecx - 5, 44.2], [ecx - 1.5, 45.6], [ecx + 1.5, 45.6], [ecx + 5, 44.2]], 0.56, 1.16, 0, 1);
      crease([[ecx - 4, 47], [ecx + 4, 47]], 0.72, 1.1, 0, 1);
    }
    // Deep gaunt nasolabial & cheek folds + bulging neck tendons
    for (const side of [-1, 1]) {
      crease([[CX + side * 5, 54], [CX + side * (7.5 + G.wide), 59], [CX + side * (11.5 + G.wide * 2), 66]], 0.5, 1.2, -side, 0);
      crease([[CX + side * 6.5, 70], [CX + side * 3, 82]], 1.22, 0.68, side, 0);
    }
    // Pores, pustules, oozing boils & broken capillaries
    for (const [x, y] of dna.pores) {
      if (!inHead(x, y) || y < 40 || y > 62) continue;
      P(x, y, '#2b190f', 0.28);
      P(x + 1, y - 1, '#e8caa0', 0.12);
    }
    if (p.driverId === 'butcher' || p.driverId === 'psycho' || p.driverId === 'clown') {
      for (const [px2, py2] of [[47, 17], [56, 49], [28, 60]] as const) {
        if (!inHead(px2, py2)) continue;
        P(px2 - 1, py2, '#9e2a24', 0.85);
        P(px2 + 1, py2, '#9e2a24', 0.85);
        P(px2, py2 + 1, '#6e1914', 0.85);
        P(px2, py2, '#f2ec9e'); // yellow oozing pustule head
        P(px2 - 1, py2 - 1, '#ffffff', 0.75);
      }
    }
    if (p.driverId === 'butcher' || p.driverId === 'psycho') {
      for (const c of dna.capillaries) {
        P(c.x, c.y, '#a41e1a', 0.75);
        P(c.x + c.dx, c.y + c.dy, '#a41e1a', 0.58);
      }
    }
  }

  // ── CHARACTER-SPECIFIC HORROR ANATOMY & ACCESSORIES ──
  if (p.driverId === 'butcher') {
    // Greasy balding comb-over + ragged ear tufts + forehead cleaver stitch scar
    for (let i = 0; i < 7; i++) {
      const x0 = 18 + i * 0.5;
      const y0 = 27 - i * 0.8;
      const x1 = 52 + i * 1.5;
      const y1 = 15 + i * 1.8;
      for (let k = 0; k <= 32; k++) {
        const u = k / 32;
        const x = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * 34 + u * u * x1;
        const y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * (9 + i * 1.4) + u * u * y1;
        if (inHead(x, y)) P(x, y, '#181109');
      }
    }
    for (const ecx of [17, 63]) {
      for (let y = 28; y <= 42; y++)
        for (let x = ecx - 2; x <= ecx + 2; x++) if (noise(x * 3, y * 5) < 0.72) P(x, y, '#1b140b');
    }
    // Deep stitched cleaver scar
    line(45, 13, 56, 28, '#4a0608');
    line(46, 13, 57, 28, '#9e161d', 0.8);
    for (let i = 0; i < 6; i++) {
      const sx2 = 46 + i * 2;
      const sy2 = 15 + i * 2.5;
      line(sx2 - 1.5, sy2 + 1.2, sx2 + 1.5, sy2 - 1.2, '#140c08');
    }
    // Rusted meat-hook ear ring
    P(13, 51, '#d9a441');
    P(14, 52, '#9a681e');
    P(13, 53, '#7a1212');
  } else if (p.driverId === 'psycho') {
    // Patchwork black X-sutures across forehead, vertical nose bridge, and cheeks
    const suture = (ax: number, ay: number, bx: number, by: number, count: number) => {
      line(ax, ay, bx, by, '#2a090d');
      for (let i = 0; i <= count; i++) {
        const u = i / count;
        const x = ax + (bx - ax) * u;
        const y = ay + (by - ay) * u;
        const nx2 = -(by - ay);
        const ny2 = bx - ax;
        const nl2 = Math.hypot(nx2, ny2) || 1;
        line(x - (nx2 / nl2) * 2.2, y - (ny2 / nl2) * 2.2, x + (nx2 / nl2) * 2.2, y + (ny2 / nl2) * 2.2, '#120d12');
        P(x + (nx2 / nl2) * 2, y + (ny2 / nl2) * 2, '#94a3b8', 0.7);
      }
    };
    suture(22, 23, 58, 25, 9);
    suture(CX, 14, CX, 46, 7);
    // Glasgow smile staples extending from mouth corners
    suture(20, 56, 30, 62, 4);
    suture(50, 62, 60, 56, 4);
  } else if (p.driverId === 'clown') {
    // Wild spiky toxic-green + dried-blood hair tufts on both sides
    for (const side of [-1, 1]) {
      for (let k = 0; k < 14; k++) {
        const bx = CX + side * (20 + (k % 3) * 2.5);
        const by = 18 + k * 2.3;
        const tx = bx + side * (6 + Math.sin(k * 1.9 + t * 2) * 2.5);
        const ty = by - 4 + (k % 4) * 2;
        line(bx, by, tx, ty, k % 3 === 0 ? '#14532d' : '#22c55e');
        line(bx, by + 1, tx, ty + 1, k % 4 === 0 ? '#7f1d1d' : '#15803d');
      }
    }
    // Cracked makeup lines
    line(27, 25, 29, 34, '#4a3a30', 0.7);
    line(53, 24, 50, 32, '#4a3a30', 0.7);
  } else if (p.driverId === 'revenant') {
    // Twisted barbed wire wrapped around forehead digging into skull & dripping blood!
    for (let x = 18; x <= 62; x++) {
      const wy = 24 + Math.sin(x * 0.25) * 1.6;
      if (!inHead(x, wy)) continue;
      P(x, wy, '#26262c');
      P(x, wy - 1, '#71717a', 0.75);
      P(x, wy + 1, '#5a080c', 0.85);
      if (x % 7 === 0) {
        // Sharp barb + fresh blood trickle
        line(x - 1.5, wy - 2.5, x + 1.5, wy + 2.5, '#d4d4d8');
        line(x + 1.5, wy - 2.5, x - 1.5, wy + 2.5, '#52525b');
        if (gore) line(x, wy + 2, x, wy + 7 + (x % 5), '#b91c1c', 0.9);
      }
    }
    // Spiked collar studs
    for (let x = 22; x <= 58; x += 6) {
      P(x, 83, '#cbd5e1');
      P(x, 82, '#ffffff');
      P(x, 84, '#475569');
    }
  } else if (p.driverId === 'rotskull') {
    // Rusted steel jaw bolts + skull sutures + exposed bone cracks
    for (const side of [-1, 1]) {
      const bx = CX + side * 17;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) P(bx + dx, 62 + dy, dx === 0 ? '#94a3b8' : '#3f3f46');
    }
    // Cranial zigzag fracture
    line(33, 15, 37, 22, '#2a221c');
    line(37, 22, 34, 29, '#2a221c');
    line(37, 22, 43, 25, '#2a221c');
    // Nasal cavity bone pit
    for (let y = 47; y <= 55; y++) {
      const w = (y - 46) * 0.48;
      for (let x = CX - w; x <= CX + w; x++) P(x, y, Math.abs(x - CX) < 0.7 ? '#3d3328' : '#090404');
    }
  }

  // ── PROGRESSIVE GRUESOME HP DAMAGE (Bruise, fresh brow cut, exposed cracked skull bone) ──
  if (bruise > 0.08 && p.driverId !== 'plague') {
    for (let y = 31; y <= 49; y++)
      for (let x = 41; x <= 60; x++)
        if (((x - 49) / 8.5) ** 2 + ((y - 40) / 8) ** 2 < 1 && inHead(x, y))
          P(x, y, (x + y) % 3 ? '#4b2452' : '#261030', Math.min(0.75, bruise * 0.72) * (dither(x, y) < 0.8 ? 1 : 0.45));
  }
  if (L.cut > 0.05 && gore) {
    line(19, 25, 29, 31, '#4f0507');
    line(20, 26, 28, 30.5, '#c8141c', 0.9);
    if (L.cut > 0.3) line(21, 27, 21, 27 + Math.round(L.cut * 11), '#b3121a');
  }
  // Jagged bloody claw/glass gashes across the cheek below 58% HP
  if (hpK < 0.58 && gore) {
    for (let g = 0; g < 3; g++) {
      line(48 + g * 2.5, 48 + g * 2, 57 + g * 2, 58 + g * 2, '#4a0406');
      line(49 + g * 2.5, 48 + g * 2, 58 + g * 2, 58 + g * 2, '#c8141c', 0.85);
    }
  }
  // Cracked skull exposing bone + arterial ooze when HP < 42%!
  if (skullCrack > 0.05 && gore) {
    for (let y = 16; y <= 27; y++) {
      for (let x = 26; x <= 38; x++) {
        const d = ((x - 32) / 5.5) ** 2 + ((y - 21) / 4.5) ** 2;
        if (d < skullCrack && inHead(x, y)) {
          P(x, y, d > skullCrack * 0.6 ? '#7f0b0e' : ALB_BONE, 0.92);
        }
      }
    }
    line(29, 18, 35, 24, '#1a0202');
    line(33, 21, 31, 29 + skullCrack * 9, '#b91c1c', 0.95);
  }
  // Soot from explosions & building collapses
  if (L.soot > 0.03) {
    for (let y = 8; y < 80; y++) {
      for (let x = 12; x < 68; x++) {
        if (!inHead(x, y)) continue;
        const n = (Math.sin(x * 1.1 + y * 0.7) + Math.sin(x * 0.5 - y * 1.1) + 2) / 4;
        const a = clamp01(L.soot * 1.05 - n * 0.58 + (dither(x, y) - 0.5) * 0.18);
        if (a > 0.06) P(x, y, n > 0.5 ? '#12100d' : '#26211c', Math.min(0.88, a));
      }
    }
  }

  // ── PLAGUE DOCTOR BEAK & CRACKED GLOWING GOGGLES ──
  if (p.driverId === 'plague') {
    // Stitched leather seam down center of beak + brass rivets
    line(CX, 38, CX, 73, '#17110d');
    for (let y = 40; y <= 71; y += 4) {
      P(CX - 2, y, '#8c7440');
      P(CX + 2, y, '#8c7440');
      line(CX - 1, y, CX + 1, y, '#241a12');
    }
    // Lower jaw beak cracks open on nitro / scream / massacre / low HP!
    if (G.open > 0.45 || skullCrack > 0.2) {
      for (let y = 63; y <= 72; y++) {
        const w = Math.max(1, 5 - (y - 63) * 0.45);
        for (let x = CX - w; x <= CX + w; x++) P(x, y, '#140303');
        if (y === 64 || y === 69) {
          for (let x = CX - w + 1; x <= CX + w - 1; x += 2) P(x, y, '#e8dca2');
        }
      }
    }
    // Glowing cracked toxic goggles
    const drawGoggle = (gx: number, gy: number, mode: Eyes) => {
      for (let y = gy - 6; y <= gy + 6; y++) {
        for (let x = gx - 6; x <= gx + 6; x++) {
          const d = Math.hypot(x - gx, y - gy);
          if (d > 6.2) continue;
          if (d > 4.6) {
            P(x, y, y < gy ? '#a88948' : '#4a391a'); // brass bezel
          } else {
            const glowCol = dead ? hex('#1b1d1b') : p.nitroActive ? hex('#ff5018') : ex.eyes === 'crazy' ? hex('#d9f99d') : albEye;
            const ring = clamp01(1 - d / 4.8);
            let col = mix(hex('#0a1a0e'), glowCol, 0.35 + ring * 0.65);
            if (mode === 'squint' && Math.abs(y - gy) > 1.6) col = hex('#141414');
            if (mode === 'closed' && Math.abs(y - gy) > 0.6) col = hex('#141414');
            P(x, y, col);
          }
        }
      }
      if (dead) {
        for (let i = -3; i <= 3; i++) {
          P(gx + i, gy + i, '#050505');
          P(gx + i, gy - i, '#050505');
        }
      } else {
        // Pupil glint behind goggle lens
        const px2 = gx + ex.gx * 1.8;
        const py2 = gy + ex.gy * 1.2;
        P(px2, py2, '#050805');
        P(px2 - 1, py2 - 1, '#ecfccb');
        // Cracked glass line
        line(gx - 3, gy - 2, gx + 1, gy + 1, '#102014', 0.8);
        line(gx + 1, gy + 1, gx + 4, gy - 1, '#102014', 0.7);
      }
    };
    drawGoggle(CX - 9.5, 39, ex.eyes);
    drawGoggle(CX + 9.5, 39, ex.eyes);

    // Toxic green vapor puffing out of beak vents on nitro / kill / scream
    if (p.nitroActive || ex.mouth === 'laugh' || ex.mouth === 'scream') {
      for (let i = 0; i < 6; i++) {
        const vx = CX + (i % 2 === 0 ? -1 : 1) * (5 + ((t * 14 + i * 5) % 10));
        const vy = 64 - ((t * 12 + i * 4) % 12);
        P(vx, vy, '#4ade80', 0.65);
        P(vx + 1, vy, '#bbf7d0', 0.45);
      }
    }
  } else {
    // ── BROWS ──
    const brow = (innerX: number, outerX: number, inner: number, outer: number) => {
      if (p.driverId === 'rotskull') return;
      const n = Math.abs(outerX - innerX);
      const dir = Math.sign(outerX - innerX);
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const x = innerX + dir * i;
        const y = 33 + inner + (outer - inner) * k - Math.sin(k * Math.PI) * 1.4;
        const thick = k < 0.6 ? 3 : 2;
        for (let j = 0; j < thick; j++) P(x, y - j, p.driverId === 'clown' ? '#7f1d1d' : (i + j) % 4 === 0 ? '#4a3622' : '#18110a');
      }
    };
    brow(CX - 3, CX - 16, G.bL[0], G.bL[1]);
    brow(CX + 3, CX + 16, G.bR[0], G.bR[1]);

    // ── HORROR EYES ──
    const blinking = t < L.blinkEnd && p.driverId !== 'rotskull';
    const swollen = bruise > 0.58;
    const drawEye = (cx: number, cy: number, mode: Eyes, side: -1 | 1) => {
      if (p.driverId === 'rotskull' || p.driverId === 'revenant') {
        // Pitch-black sunken skull hollows with glowing demonic ember eyes!
        for (let y = cy - 5; y <= cy + 5; y++) {
          for (let x = cx - 6; x <= cx + 6; x++) {
            const d = ((x - cx) / 5.6) ** 2 + ((y - cy) / 4.4) ** 2;
            if (d <= 1) P(x, y, '#070203');
          }
        }
        if (mode === 'x') return;
        const ix = cx + ex.gx * 2.2;
        const iy = cy + ex.gy * 1.2;
        const pulseGlow = 0.75 + 0.25 * Math.sin(t * 10 + side);
        const rad = mode === 'wide' || mode === 'crazy' ? 2.4 : mode === 'squint' ? 1.4 : 1.9;
        for (let y = Math.floor(iy - rad); y <= Math.ceil(iy + rad); y++) {
          for (let x = Math.floor(ix - rad); x <= Math.ceil(ix + rad); x++) {
            const dd = Math.hypot(x - ix, y - iy);
            if (dd > rad) continue;
            P(x, y, dd < 0.85 ? '#fff1b8' : mix(hex('#7f0a0a'), albEye, pulseGlow));
          }
        }
        // Dark ichor tears for revenant
        if (p.driverId === 'revenant') {
          line(cx + side * 1.5, cy + 4, cx + side * 2, cy + 12, '#1c050a', 0.85);
        }
        return;
      }

      if (mode === 'x') {
        for (let i = -3; i <= 3; i++) {
          P(cx + i, cy + i, '#3a0404');
          P(cx + i, cy - i, '#3a0404');
          P(cx + i + 1, cy + i, '#6a0a0a', 0.75);
        }
        return;
      }
      if (mode === 'closed') {
        for (let x = cx - 6; x <= cx + 6; x++) {
          const s = (x - cx) / 6;
          const y = cy + Math.round(1.2 * (1 - s * s));
          P(x, y, '#24140c');
          if (x % 2 === 0) P(x, y + 1, '#120804', 0.85);
        }
        return;
      }

      // Sewn Psycho's right eye is milky/blind with stitches across the lid!
      const isMilkyBlind = p.driverId === 'psycho' && side > 0;
      const hTop = mode === 'wide' || mode === 'crazy' ? 4.3 : mode === 'squint' ? 1.4 : mode === 'half' ? 1.8 : 3.0;
      const tops: number[] = [];
      const bots: number[] = [];
      for (let x = cx - 6; x <= cx + 6; x++) {
        const s = (x - cx) / 6.3;
        const k = Math.pow(Math.max(0, 1 - s * s), 0.6);
        const top = cy - hTop * k;
        const bot = cy + hTop * 0.75 * k + 0.4;
        tops.push(top);
        bots.push(bot);
        for (let y = Math.ceil(top); y <= Math.floor(bot); y++) {
          let c = isMilkyBlind ? '#c8d0cc' : '#ebe0b4';
          if (y - top < 1.1) c = '#b8a478';
          else if (Math.abs(s) > 0.68) c = '#cc6d62';
          P(x, y, c);
        }
      }
      // Heavy bloodshot veins in sclera!
      const veinN = 5 + Math.round((1 - hpK) * 6 + (ex.eyes === 'crazy' || p.nitroActive ? 5 : 0) + L.blood * 4);
      for (let i = 0; i < Math.min(veinN, dna.veins.length); i++) {
        const v = dna.veins[i];
        const ex0 = cx + v.side * 5;
        for (let k = 0; k < v.len; k++) {
          const y = cy + (hTop > 1.6 ? v.dy : 0) + (k === v.len - 1 ? v.kink * 0.6 : 0);
          const idx = Math.round(ex0 - v.side * k) - (cx - 6);
          if (idx < 0 || idx >= tops.length || y < tops[idx] || y > bots[idx]) continue;
          P(ex0 - v.side * k, y, '#c41e1e', 0.9);
        }
      }
      if (mode !== 'rolled') {
        const icx = cx + ex.gx * 2.6;
        const icy = cy + ex.gy * 1.2;
        const rI = isMilkyBlind ? 2.5 : mode === 'wide' ? 1.85 : 2.6;
        const rP = isMilkyBlind ? 0.5 : mode === 'wide' ? 0.65 : 1.05;
        for (let y = Math.floor(icy - rI); y <= Math.ceil(icy + rI); y++) {
          for (let x = Math.floor(icx - rI); x <= Math.ceil(icx + rI); x++) {
            const idx = x - (cx - 6);
            if (idx < 0 || idx >= tops.length || y < Math.ceil(tops[idx]) || y > Math.floor(bots[idx])) continue;
            const d = Math.hypot(x - icx, y - icy);
            if (d > rI) continue;
            if (isMilkyBlind) {
              P(x, y, d < rP ? '#6b7280' : '#9ca3af');
            } else if (p.driverId === 'clown') {
              // Slit predator pupil!
              const slit = Math.abs(x - icx) < 0.65 && Math.abs(y - icy) < rI * 0.85;
              P(x, y, slit ? '#050505' : d > rI - 0.7 ? '#854d0e' : albEye);
            } else {
              P(x, y, d < rP ? '#050505' : d > rI - 0.75 ? '#263012' : albEye);
            }
          }
        }
        const hx = Math.round(icx - 1);
        const hy = Math.round(icy - 1);
        const hIdx = hx - (cx - 6);
        if (hTop > 1.3 && hIdx >= 0 && hIdx < tops.length && hy >= Math.ceil(tops[hIdx])) P(hx, hy, '#ffffff');
      }
      // Lids + sore red lower rim
      for (let x = cx - 6; x <= cx + 6; x++) {
        const idx = x - (cx - 6);
        P(x, Math.floor(tops[idx]), '#1c1008');
        P(x, Math.ceil(bots[idx]) + 1, '#b8322a', 0.92);
      }
      if (isMilkyBlind) {
        // Vertical stitch across the blind eyelid
        line(cx - 2, cy - 4, cx - 2, cy + 4, '#111111');
        line(cx + 2, cy - 4, cx + 2, cy + 4, '#111111');
      }
    };

    const leftMode: Eyes = blinking && ex.eyes !== 'x' ? 'closed' : ex.eyes === 'crazy' ? 'wide' : ex.eyes === 'wink' ? 'normal' : ex.eyes;
    let rightMode: Eyes = blinking && ex.eyes !== 'x' ? 'closed' : ex.eyes === 'crazy' ? 'squint' : ex.eyes === 'wink' ? 'closed' : ex.eyes;
    if (swollen && rightMode !== 'x' && rightMode !== 'closed') rightMode = 'squint';
    drawEye(CX - 9, 39.5, leftMode, -1);
    drawEye(CX + 9, 39.5, rightMode, 1);

    // ── NOSE DETAILS & NOSEBLEED ──
    const nX = G.noseX;
    if (p.driverId !== 'rotskull') {
      for (const s of [-1, 1]) {
        P(nX + s * 2.8, 53.5, '#190806');
        P(nX + s * 3.6, 53.5, '#190806');
      }
      if (p.driverId === 'clown') {
        P(nX - 1.5, 48.5, '#ff9aa2');
        P(nX - 0.5, 48.5, '#ffe4e6');
      }
      if (L.nosebleed > 0 && gore) {
        const len = Math.min(11, Math.round(L.nosebleed * 2.5));
        for (let i = 0; i <= len; i++) P(nX - 2.8, 54.5 + i, i % 3 === 0 ? '#ef232b' : '#8c0a0f');
      }
    }

    // ── DERANGED HORROR MOUTH & JAGGED TEETH ──
    const mw = (p.driverId === 'clown' ? 10.5 : 8.5) + G.wide * 5.2;
    const my = 62.5 + G.jaw * 0.35;
    const dark = hex('#120202');
    const lipD = p.driverId === 'clown' ? hex('#990c14') : p.driverId === 'rotskull' ? hex('#3a2c22') : hex('#5a2626');
    const lipM = p.driverId === 'clown' ? hex('#dc1822') : p.driverId === 'rotskull' ? hex('#5c4a38') : hex('#854038');
    const toothAt = (i: number): RGB => {
      if (L.teethOut.includes(i % 24)) return gore ? hex('#3a0404') : dark;
      if (p.driverId === 'rotskull') return i % 3 === 0 ? hex('#c9be9a') : hex('#ded4b4');
      const v = dna.teeth[i % 24];
      return v < 0 ? hex('#f5c542') : TOOTH_COLS[v];
    };
    const tops: Record<number, number> = {};
    const bots: Record<number, number> = {};
    for (let x = Math.floor(CX - mw - 2); x <= Math.ceil(CX + mw + 2); x++) {
      const s = (x - CX) / mw;
      if (Math.abs(s) > 1.06) continue;
      const k = Math.max(0, 1 - s * s);
      const clownLift = p.driverId === 'clown' ? 4.4 * s * s : 0;
      const lift = G.smile * 2.8 * s * s + (s > 0 ? G.smileR * 2.6 * s * s : 0) + clownLift;
      const openAmt = p.driverId === 'rotskull' ? Math.max(0.38, G.open) : G.open;
      const top = my - 0.8 - openAmt * 2.8 * k - lift;
      const bot = my + 0.8 + openAmt * 8.2 * Math.pow(k, 0.72) - lift * 0.45;
      tops[x] = top;
      bots[x] = bot;
      for (let y = Math.round(top); y <= Math.round(bot); y++) P(x, y, Math.abs(s) < 0.65 && y > top + 1 ? dark : hex('#2c0506'));
      // Smeared clown mouth paint extends outside lips
      if (p.driverId === 'clown') {
        P(x, Math.round(top) - 1, '#c8121c');
        P(x, Math.round(top) - 2, '#990c14', 0.85);
        P(x, Math.round(bot) + 1, '#c8121c');
        P(x, Math.round(bot) + 2, '#990c14', 0.85);
      } else {
        P(x, Math.round(top) - 1, lipD);
        P(x, Math.round(bot) + 1, lipM);
      }
    }

    const xs = Object.keys(tops).map(Number);
    for (const x of xs) {
      const s = (x - CX) / mw;
      const top = Math.round(tops[x]);
      const bot = Math.round(bots[x]);
      const span = bot - top;
      if (span < 1 || Math.abs(s) > 0.94) continue;
      const ti = Math.floor((x - (CX - mw)) / 2.4);
      const gap = (x - (CX - mw)) % 2.4 < 0.85;
      const fang = p.driverId === 'revenant' || p.driverId === 'clown' ? ((ti % 2 === 0 && !gap) ? 1 : 0) : 0;
      const upperH = Math.min(4, Math.max(1, Math.round(span * 0.36) + fang));
      let y0 = top;
      if (p.driverId !== 'rotskull' && span > 3) {
        P(x, y0, '#9c2d3c'); // raw gums
        y0++;
      }
      for (let k = 0; k < upperH && y0 + k <= bot; k++) {
        const c = toothAt(ti);
        P(x, y0 + k, gap ? mix(c, dark, 0.62) : c);
      }
      const lowerH = G.open > 0.25 && Math.abs(s) < 0.78 ? 1 + (span > 6 ? 1 : 0) + (p.driverId === 'revenant' ? fang : 0) : 0;
      for (let k = 0; k < lowerH; k++) {
        const c = toothAt(ti + 12);
        P(x, bot - k, gap ? mix(c, dark, 0.62) : c);
      }
    }

    // Wet glistening saliva/blood strings stretching across wide open jaws!
    if (G.open > 0.48) {
      for (const sx3 of [CX - 5, CX + 3, CX + 6]) {
        const tY = tops[sx3];
        const bY = bots[sx3];
        if (tY !== undefined && bY !== undefined && bY - tY > 4) {
          const strCol = L.blood > 0.45 && gore ? '#d92632' : '#d8e0c4';
          line(sx3, tY + 2, sx3 + Math.sin(t * 5 + sx3) * 0.6, bY - 1, strCol, 0.72);
        }
      }
    }
    // Lolling tongue on gore / massacre / drift / dead
    if (ex.mouth === 'tongue' || ex.mouth === 'dead') {
      const sway = ex.mouth === 'dead' ? 0 : Math.round(Math.sin(t * 7) * 1.6);
      const by = Math.round(bots[CX] ?? my + 4);
      for (let i = 0; i <= 13; i++) {
        const y = by - 1 + i;
        const w = i < 8 ? 2.8 : 1.9 - (i - 8) * 0.35;
        const cxT = CX + 2 + sway + i * 0.28;
        for (let x = Math.floor(cxT - w); x <= Math.ceil(cxT + w); x++) {
          const d = Math.abs(x - cxT);
          if (d > w) continue;
          P(x, y, d < 0.6 ? '#8f2438' : x < cxT ? '#e8788a' : '#c03d52');
        }
      }
    }
    // Dripping blood/saliva drool from mouth corner
    if (ex.mouth === 'laugh' || ex.mouth === 'tongue' || ex.mouth === 'scream' || ex.mouth === 'slack') {
      const dx0 = CX - mw * 0.68;
      const dy0 = (bots[Math.round(dx0)] ?? my) + 1.5;
      const len = 4 + Math.round((Math.sin(t * 2.1) + 1) * 5);
      const bloodyDrool = L.blood > 0.35 && gore > 0;
      for (let i = 0; i < len; i++)
        P(dx0, dy0 + i, bloodyDrool ? (i === len - 1 ? '#ef232b' : '#990e14') : i === len - 1 ? '#f4f8e4' : '#cbd4b0', 0.85);
    }
  }

  // ── CRIMSON BLOOD SPLATTERS, DRIPS & STUCK FLESH CHUNKS ──
  if (gore) {
    const baseGore = Math.max(L.blood, p.driverId === 'butcher' || p.driverId === 'clown' ? 0.22 : 0.08);
    const fresh = Math.round(baseGore * dna.splats.length * gore);
    const dried = Math.round(L.stain * 30 * gore);
    for (let i = 0; i < dna.splats.length; i++) {
      const s = dna.splats[i];
      const isFresh = i < fresh;
      const isDried = !isFresh && i < fresh + dried;
      if (!isFresh && !isDried) continue;
      if (!inHead(s.x, s.y) && s.y < 70) continue;
      const c1 = isFresh ? (s.shade > 0.5 ? '#b80f18' : '#dc1822') : '#52150e';
      const c2 = isFresh ? '#6c060a' : '#360d08';
      P(s.x, s.y, c1);
      if (s.r >= 1) {
        P(s.x + 1, s.y, c1);
        P(s.x, s.y + 1, c2);
        if (isFresh) P(s.x, s.y, '#ff4d4d', 0.38);
      }
      if (s.r >= 2) {
        P(s.x - 1, s.y, c2);
        P(s.x, s.y - 1, c1);
        P(s.x + 1, s.y + 1, c2);
      }
      if (isFresh && s.drip) {
        const n = Math.min(s.drip, Math.round(baseGore * 9));
        for (let k = 1; k <= n; k++) P(s.x, s.y + k + 1, k === n ? '#ef232b' : c2);
      }
    }
    if (L.flesh > 0) {
      const fx0 = 54;
      const fy0 = 49;
      P(fx0, fy0, '#df8484');
      P(fx0 + 1, fy0, '#c25a5a');
      P(fx0 + 2, fy0, '#efc0b0');
      P(fx0, fy0 + 1, '#9c2c2c');
      P(fx0 + 1, fy0 + 1, '#f4ccc0');
      P(fx0 + 2, fy0 + 1, '#6e1010');
      P(fx0 + 1, fy0 + 2, '#4f0606');
    }
    const plagueMask = p.driverId === 'plague';
    // Nosebleed streaming from both nostrils over the lip
    if (!plagueMask && p.driverId !== 'rotskull' && (L.blood > 0.3 || hpK < 0.62)) {
      const len = Math.round(3 + Math.min(1, L.blood + (1 - hpK) * 0.6) * 7);
      for (const nx0 of [G.noseX - 2.6, G.noseX + 2.6]) {
        for (let k = 0; k < len; k++) {
          const wob = Math.round(Math.sin(k * 0.9 + nx0) * 0.6);
          P(nx0 + wob, 55 + k, k === len - 1 ? '#ef232b' : k % 3 ? '#8e0a10' : '#5a0507', 0.92);
        }
      }
    }
    // Bloody tears running from the eye sockets (heavy carnage / dying)
    if (!plagueMask && (L.blood > 0.55 || hpK < 0.4 || dead)) {
      const k0 = Math.min(1, Math.max(L.blood - 0.45, (0.4 - hpK) * 2, dead ? 1 : 0));
      const len = Math.round(5 + k0 * 16 + Math.sin(t * 1.3) * 1.5);
      for (const [ex0, ph] of [[CX - 9.5, 0], [CX + 9.2, 1.7]] as const) {
        for (let k = 0; k < len; k++) {
          const xx = ex0 + Math.round(Math.sin(k * 0.45 + ph) * 0.8);
          P(xx, 44 + k, k > len - 2 ? '#ff2a33' : '#7a0509', 0.9);
          if (k % 4 === 1) P(xx + 1, 44 + k, '#3a0204', 0.7);
        }
      }
    }
    // Windshield glass shards embedded in the face after crashes
    if (hpK < 0.78 && !plagueMask) {
      const shardN = Math.min(7, Math.round((0.78 - hpK) * 12) + 1);
      for (let i = 0; i < shardN; i++) {
        const s = dna.splats[(i * 13 + 5) % dna.splats.length];
        if (!inHead(s.x, s.y) || Math.abs(s.x - CX) < 4) continue;
        P(s.x - 1, s.y + 1, '#5a0507');
        P(s.x + 1, s.y + 1, '#7a0509');
        P(s.x, s.y + 2, '#b80f18', 0.85);
        P(s.x, s.y, '#e6f4ff');
        P(s.x, s.y - 1, '#b9d8f0');
        if (i % 2) P(s.x + 1, s.y - 2, '#f8fdff');
        else P(s.x - 1, s.y - 2, '#9ec6e8');
      }
    }
    // Torn cheek: flesh ripped open showing raw muscle and molars
    if ((hpK < 0.34 || dead) && !plagueMask) {
      const tcx = CX + 14;
      const tcy = 58;
      for (let y = tcy - 4; y <= tcy + 4; y++) {
        for (let x = tcx - 5; x <= tcx + 4; x++) {
          const d = ((x - tcx) / 5) ** 2 + ((y - tcy) / 4) ** 2;
          if (d > 1 || !inHead(x, y)) continue;
          const c = d > 0.62 ? '#5e0a10' : (x + y) % 2 ? '#a0242c' : '#c4434a';
          P(x, y, c);
          if (d < 0.5 && Math.abs(y - tcy) <= 1 && x % 2 === 0) P(x, y, y === tcy ? '#e4d6a0' : '#b39a5e');
        }
      }
      line(tcx - 5, tcy - 3, tcx + 3, tcy - 4, '#2a0204');
      P(tcx - 1, tcy + 5, '#d1222b');
      P(tcx - 1, tcy + 6 + Math.round((t * 3) % 4), '#ef232b');
    }
    // Maggots wriggling inside the wounds (rot-skull always, others when dying)
    if (p.driverId === 'rotskull' || hpK < 0.3 || dead) {
      const nests: Array<[number, number]> = [
        [CX + 14, 58],
        [32, 22],
        [CX - 14, 50],
      ];
      const n = p.driverId === 'rotskull' ? 9 : dead ? 8 : 5;
      for (let i = 0; i < n; i++) {
        const [mx, my] = nests[i % nests.length];
        const a = t * (1.6 + (i % 3) * 0.5) + i * 2.3;
        const px = mx + Math.cos(a) * (1.5 + (i % 2)) ;
        const py = my + Math.sin(a * 1.4) * 1.6;
        if (!inHead(Math.round(px), Math.round(py))) continue;
        P(px, py, '#f2ead0');
        P(px + (Math.sin(a * 3) > 0 ? 1 : -1), py, '#d8cca4');
        P(px, py + 1, '#8f8466', 0.6);
      }
    }
  }

  // Permanent festering sores: swollen boils weeping yellow-green pus (they throb)
  if (gore && p.driverId !== 'plague') {
    for (let i = 0; i < 7; i++) {
      const s = dna.splats[(i * 29 + 11) % dna.splats.length];
      const bx = s.x;
      const by = s.y;
      if (!inHead(bx, by) || Math.abs(bx - CX) < 5 || (by > 36 && by < 46)) continue;
      const throb = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.7);
      P(bx - 1, by, '#7a2a22');
      P(bx + 1, by, '#7a2a22');
      P(bx, by - 1, '#93402e');
      P(bx, by, throb > 0.5 ? '#e8d65a' : '#c9b843');
      P(bx, by + 1, '#5c1c14');
      if (i % 2 === 0) {
        const ooze = 1 + Math.round(((t * 0.7 + i) % 3) * throb);
        for (let k = 1; k <= ooze; k++) P(bx, by + 1 + k, '#b6c24a', 0.85);
      }
    }
  }
  // Speed wind: blood, spit and snot ripped sideways off the face
  if (p.speedKmh > 110 && !dead && p.driverId !== 'plague') {
    const k = Math.min(1, (p.speedKmh - 110) / 90);
    const n = 2 + Math.round(k * 5);
    for (let i = 0; i < n; i++) {
      const y0 = 60 + (i % 3) * 3 + Math.round(Math.sin(t * 9 + i) * 1.5);
      const len = 3 + Math.round(k * 9 + ((t * 23 + i * 7) % 5));
      const x0 = CX + 9 + (i % 2) * 2;
      const bloody = gore && (L.blood > 0.3 || i % 2 === 0);
      for (let j = 0; j < len; j++) P(x0 + j, y0 - Math.round(j * 0.25), bloody ? (j === len - 1 ? '#ef232b' : '#8e0a10') : '#cbd4b0', 0.8 - j / (len * 1.6));
    }
  }

  // Sweat drops
  if (sweat && p.driverId !== 'plague') {
    for (let i = 0; i < 3; i++) {
      const yy = 16 + ((t * 10 + i * 11) % 34);
      const xx = i === 0 ? 18 : i === 1 ? 62 : 25;
      P(xx, yy, '#bcd8f0', 0.85);
      P(xx, yy + 1, '#ffffff', 0.92);
    }
  }

  ctx.putImageData(img, 0, 0);

  // Buzzing flies (always on Rot-Skull, or when any driver is low HP / dead)
  {
    const flyN = dead ? 7 : hpK < 0.36 ? 5 : p.driverId === 'rotskull' || L.blood > 0.6 ? 3 : 1;
    for (let i = 0; i < flyN; i++) {
      const a = t * (2.5 + i * 0.6) + i * 2.1;
      const fx = CX + Math.cos(a) * (22 + i * 2.5) + Math.sin(t * 13 + i) * 1.5;
      const fy = 36 + Math.sin(a * 1.3) * (16 + i * 3);
      ctx.fillStyle = '#050505';
      ctx.fillRect(Math.round(fx), Math.round(fy), 2, 1);
      ctx.fillStyle = Math.sin(t * 44 + i) > 0 ? '#cbd5e1' : '#64748b';
      ctx.fillRect(Math.round(fx), Math.round(fy) - 1, 1, 1);
    }
  }

  // Crisp pixel horror border
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, 1);
  ctx.fillRect(0, H - 1, W, 1);
  ctx.fillRect(0, 0, 1, H);
  ctx.fillRect(W - 1, 0, 1, H);
}

export function DriverFace(props: DriverFaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const liveRef = useRef<Live>(freshLive());
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    let last = performance.now();
    let prevPhase = propsRef.current.phase;
    let prevHp = propsRef.current.hp;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      let L = liveRef.current;
      if (p.phase === 'playing' && prevPhase !== 'playing') {
        L = liveRef.current = { ...freshLive(), lastId: p.face?.id ?? -1 };
      }
      prevPhase = p.phase;
      if (!p.paused) L.t += dt;

      const f = p.face;
      if (f && f.id !== L.lastId) {
        L.lastId = f.id;
        const cur = L.act;
        const busy = cur && L.t - cur.t0 < cur.dur * 0.32 && (f.kind === 'smash' || f.kind === 'reward');
        if (!busy) L.act = { kind: f.kind, t0: L.t, dur: DURATION[f.kind], power: f.power };
        switch (f.kind) {
          case 'kill':
            L.blood = Math.min(1, L.blood + 0.5);
            L.stain = Math.min(1, L.stain + 0.14);
            break;
          case 'gore':
            L.blood = Math.min(1, L.blood + 0.78);
            L.stain = Math.min(1, L.stain + 0.22);
            L.flesh = 7;
            break;
          case 'massacre':
            L.blood = 1;
            L.stain = Math.min(1, L.stain + 0.3);
            L.flesh = 9;
            break;
          case 'kill-animal':
            L.blood = Math.min(1, L.blood + 0.36);
            L.stain = Math.min(1, L.stain + 0.08);
            break;
          case 'hurt':
            L.nosebleed = Math.max(L.nosebleed, 2.5 + f.power * 4);
            break;
          case 'crash':
            L.nosebleed = 8;
            L.cut = Math.min(1, L.cut + 0.65);
            if (L.teethOut.length < 6) {
              const free = [1, 2, 3, 5, 6, 8, 9, 12, 14, 15].filter((i) => !L.teethOut.includes(i));
              if (free.length) L.teethOut.push(free[Math.floor(Math.random() * free.length)]);
            }
            break;
          case 'explosion':
          case 'demolish':
            L.soot = Math.min(1, L.soot + 0.6 * Math.max(0.5, f.power));
            break;
          case 'heal':
            L.nosebleed = 0;
            L.cut = Math.max(0, L.cut - 0.55);
            break;
          default:
            break;
        }
      }
      // Sudden deceleration (hard brake / impact) -> head slam + fresh nosebleed
      if (!p.paused && p.phase === 'playing') {
        const decel = (L.prevSpeed - p.speedKmh) / Math.max(0.03, dt);
        if (L.lurch <= 0 && L.prevSpeed > 55 && decel > (p.braking ? 110 : 260)) {
          L.lurch = 0.7;
          L.nosebleed = Math.max(L.nosebleed, 3 + Math.min(5, L.prevSpeed / 40));
          L.blood = Math.min(1, L.blood + 0.12);
          if (L.prevSpeed > 120) L.cut = Math.min(1, L.cut + 0.25);
        }
      }
      L.prevSpeed = p.speedKmh;
      L.lurch = Math.max(0, L.lurch - dt);
      if (L.act && L.t - L.act.t0 > L.act.dur) L.act = null;
      if (p.hp > prevHp + 10) L.cut = Math.max(0, L.cut - 0.35);
      prevHp = p.hp;

      L.blood = Math.max(0.12, L.blood - dt * 0.025);
      L.soot = Math.max(0, L.soot - dt * 0.03);
      L.nosebleed = Math.max(0, L.nosebleed - dt);
      L.flesh = Math.max(0, L.flesh - dt);
      L.cut = Math.max(0, L.cut - dt * 0.01);
      L.still = p.phase === 'playing' && p.speedKmh < 3 ? L.still + dt : 0;

      if (L.t > L.blinkAt) {
        L.blinkEnd = L.t + 0.13;
        L.blinkAt = L.t + 1.5 + Math.random() * 3.0;
      }
      if (L.t > L.gazeAt) {
        L.gazeTo = [Math.round((Math.random() * 2 - 1) * 1.2) / 1.2, Math.random() < 0.7 ? 0 : Math.random() < 0.5 ? -1 : 1];
        L.gazeAt = L.t + 0.5 + Math.random() * 2.0;
      }
      L.gaze = [
        L.gaze[0] + (L.gazeTo[0] - L.gaze[0]) * Math.min(1, dt * 14),
        L.gaze[1] + (L.gazeTo[1] - L.gaze[1]) * Math.min(1, dt * 14),
      ];

      const ex = pickExpr(p, L);
      drawDriverPortrait(ctx, p, L, ex);
      if (labelRef.current && labelRef.current.textContent !== ex.label) labelRef.current.textContent = ex.label;
    };

    tick();
    const id = window.setInterval(tick, 75);
    return () => window.clearInterval(id);
  }, []);

  const ch = getDriverById(props.driverId);
  return (
    <div
      className={`driver-face ${props.wantedStars > 0 ? 'is-wanted' : ''} ${props.hp / Math.max(1, props.maxHp) < 0.3 ? 'is-critical' : ''} ${props.talking ? 'is-talking' : ''}`}
      role="img"
      aria-label={ch.name}
    >
      <canvas ref={canvasRef} width={W} height={H} />
      <span ref={labelRef} className="sr-only" aria-live="off" />
    </div>
  );
}

/** Compact live pixel-art horror preview for the 6-character selector in Garage / Driver picker. */
export function DriverFacePreview({ driverId, active }: { driverId: DriverId; active?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const L = freshLive();
    L.blood = 0.35;
    L.stain = 0.4;
    const baseProps: DriverFaceProps = {
      driverId,
      face: null,
      phase: 'menu',
      paused: false,
      speedKmh: 0,
      driftAngle: 0,
      airborne: false,
      nitroActive: false,
      braking: false,
      wantedStars: 0,
      hp: 100,
      maxHp: 100,
      violence: 'extreme',
    };

    const renderOnce = (t: number) => {
      L.t = t;
      const ex: Expr = active
        ? { brow: 'mad', eyes: 'crazy', mouth: 'grin', gx: Math.sin(t * 2.2) * 0.6, gy: 0, shake: 0, bob: 0, finger: false, sweat: false, label: '' }
        : { brow: 'angry', eyes: 'normal', mouth: 'sneer', gx: 0, gy: 0, shake: 0, bob: 0, finger: false, sweat: false, label: '' };
      drawDriverPortrait(ctx, baseProps, L, ex);
    };

    renderOnce(0.5);
    if (!active) return;
    let t = 0.5;
    const id = window.setInterval(() => {
      t += 0.14;
      renderOnce(t);
    }, 140);
    return () => window.clearInterval(id);
  }, [driverId, active]);

  return <canvas ref={canvasRef} width={W} height={H} className="driver-preview-canvas" />;
}
