import { useEffect, useRef } from 'react';
import type { FaceEvent, FaceKind } from '../game/engine';
import type { ViolenceLevel } from '../game/settings';

/**
 * The driver's face in the HUD: a grotesque, detailed, lit pixel portrait drawn on a 64×76 canvas that
 * reacts to what happens in the run (kills, crashes, explosions, police, drifts, jumps, low health)
 * and keeps the marks: blood, soot, a broken nose, knocked-out teeth and bruises.
 */

export interface DriverFaceProps {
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

const W = 64;
const H = 76;

/** How long each reaction holds the face (s). */
const DURATION: Record<FaceKind, number> = {
  kill: 2.3,
  gore: 2.8,
  massacre: 3.2,
  'kill-animal': 2,
  hurt: 1,
  crash: 1.8,
  explosion: 1.8,
  'police-kill': 2.2,
  wanted: 2,
  escaped: 2.2,
  reward: 1.4,
  heal: 1.5,
  smash: 0.9,
  airtime: 1.2,
  nitro: 1.4,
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
/** Stable per-pixel noise 0..1. */
const noise = (x: number, y: number) => (((Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663)) >>> 0) % 1000) / 1000;
/** Smooth value noise 0..1 (bilinear, cell size s px) for soft blotches instead of per-pixel speckle. */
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
const gauss = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
/** Distance from a point to a segment. */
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

// Fixed "dna" of the face so pores, veins, teeth and splatters stay put between frames.
const R = rng(1313);
const PORES = Array.from({ length: 170 }, () => [Math.floor(R() * W), Math.floor(R() * H)] as const);
const SPLATS = Array.from({ length: 64 }, () => {
  const a = R() * Math.PI * 2;
  const d = Math.pow(R(), 0.7) * 23;
  return { x: 32 + Math.cos(a) * d, y: 38 + Math.sin(a) * d * 1.12, r: R() < 0.2 ? 2 : R() < 0.55 ? 1 : 0, drip: R() < 0.3 ? 1 + Math.floor(R() * 5) : 0, shade: R() };
});
const VEINS = Array.from({ length: 12 }, () => ({ side: R() < 0.5 ? -1 : 1, dy: Math.floor(R() * 3) - 1, len: 1 + Math.floor(R() * 3), kink: R() < 0.5 ? -1 : 1 }));
const CAPILLARIES = Array.from({ length: 14 }, () => {
  const onNose = R() < 0.45;
  return onNose
    ? { x: 29 + R() * 7, y: 40 + R() * 5, dx: R() < 0.5 ? 1 : -1, dy: R() < 0.5 ? 1 : 0 }
    : { x: (R() < 0.5 ? 18 : 41) + R() * 6, y: 40 + R() * 6, dx: R() < 0.5 ? 1 : -1, dy: R() < 0.5 ? 1 : -1 };
});
const TOOTH_COLS = ['#e8d891', '#dcc677', '#cbb05c', '#a8883f', '#6b4a20'].map(hex);
const TEETH = Array.from({ length: 20 }, (_, i) => (i === 6 ? -1 : R() < 0.12 ? 4 : R() < 0.25 ? 3 : Math.floor(R() * 3)));

// Albedo (surface colour before lighting).
const ALB_OK = hex('#b7966a');
const ALB_SICK = hex('#8e9966');
const ALB_DEAD = hex('#8d948a');
const ALB_RED = hex('#a64e3f');
const ALB_BAG = hex('#7a566a');
const ALB_STUBBLE = hex('#67614a');
const ALB_SCALP = hex('#c6a47a');
const ALB_VEST = hex('#c4bc9a');
const AMBIENT: RGB = [0.21, 0.17, 0.21];
const KEY: RGB = [0.95, 0.86, 0.72];
const RIM: RGB = [0.75, 0.16, 0.12];
const LK = (() => {
  const v = [-0.5, -0.62, 0.6];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n);
})();
const LR = (() => {
  const v = [0.92, -0.15, 0.3];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n);
})();
const HV = (() => {
  const v = [LK[0], LK[1], LK[2] + 1];
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / n);
})();

interface Live {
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
}

const freshLive = (): Live => ({
  t: 0,
  act: null,
  lastId: -1,
  blood: 0,
  stain: 0,
  soot: 0,
  nosebleed: 0,
  snot: 0,
  teethOut: [],
  cut: 0,
  still: 0,
  blinkAt: 2,
  blinkEnd: 0,
  gaze: [0, 0],
  gazeTo: [0, 0],
  gazeAt: 1,
  flesh: 0,
});

function pickExpr(p: DriverFaceProps, L: Live): Expr {
  const e: Expr = { brow: 'flat', eyes: 'normal', mouth: 'sneer', gx: L.gaze[0], gy: L.gaze[1], shake: 0, bob: 0, finger: false, sweat: false, label: 'Sürücü' };
  const hpK = p.hp / Math.max(1, p.maxHp);
  if (p.phase === 'gameover' || (p.phase === 'playing' && p.hp <= 0)) {
    return { ...e, brow: 'up', eyes: 'x', mouth: 'dead', gx: 0, gy: 0, label: 'Sürücü öldü' };
  }
  const a = L.act;
  if (a) {
    const k = (L.t - a.t0) / a.dur; // 0..1 through the reaction
    const wob = Math.sin(L.t * 9);
    switch (a.kind) {
      case 'kill':
        return k < 0.5
          ? { ...e, brow: 'angry', eyes: 'squint', mouth: 'laugh', bob: Math.round(Math.abs(wob)), label: 'Sürücü kahkaha atıyor' }
          : { ...e, brow: 'flat', eyes: 'half', mouth: 'lick', gx: -0.6, gy: -0.4, label: 'Sürücü dudaklarını yalıyor' };
      case 'gore':
        return { ...e, brow: 'mad', eyes: 'crazy', mouth: k < 0.55 ? 'laugh' : 'tongue', bob: Math.round(Math.abs(wob)), shake: 0.4, label: 'Sürücü çıldırmış' };
      case 'massacre':
        return { ...e, brow: 'mad', eyes: k < 0.7 ? 'crazy' : 'rolled', mouth: k < 0.6 ? 'laugh' : 'tongue', bob: Math.round(Math.abs(wob) * 2), shake: 0.6, label: 'Sürücü vecd halinde' };
      case 'kill-animal':
        return k < 0.45
          ? { ...e, brow: 'angry', eyes: 'wide', mouth: 'grin', label: 'Sürücü sırıtıyor' }
          : { ...e, brow: 'flat', eyes: 'half', mouth: 'lick', gx: 0.6, label: 'Sürücü dudaklarını yalıyor' };
      case 'hurt':
        return { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', shake: 1 - k, label: 'Sürücü acı çekiyor' };
      case 'crash':
        return k < 0.5
          ? { ...e, brow: 'up', eyes: 'closed', mouth: 'scream', shake: 2 * (1 - k), label: 'Sürücü çığlık atıyor' }
          : { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', shake: 0.6, label: 'Sürücü dişini sıkıyor' };
      case 'explosion':
        return { ...e, brow: 'up', eyes: 'wide', mouth: k < 0.6 ? 'o' : 'grin', shake: k < 0.4 ? 1.2 : 0, gx: 0, gy: 0, label: 'Sürücü patlamayla irkildi' };
      case 'police-kill':
        return { ...e, brow: 'angry', eyes: 'squint', mouth: 'laugh', bob: Math.round(Math.abs(wob)), label: 'Sürücü polisle alay ediyor' };
      case 'wanted':
        return { ...e, brow: 'up', eyes: 'wide', mouth: 'grit', gx: Math.sin(L.t * 7) > 0 ? 1 : -1, gy: 0, sweat: true, label: 'Sürücü paniğe kapıldı' };
      case 'escaped':
        return { ...e, brow: 'flat', eyes: 'wink', mouth: 'smirk', label: 'Sürücü göz kırpıyor' };
      case 'reward':
        return { ...e, brow: 'up', eyes: 'wide', mouth: 'grin', gy: -0.5, label: 'Sürücü açgözlüce sırıtıyor' };
      case 'heal':
        return { ...e, brow: 'up', eyes: 'half', mouth: 'slack', label: 'Sürücü rahatladı' };
      case 'smash':
        return { ...e, brow: 'angry', eyes: 'normal', mouth: 'grin', shake: 0.4, label: 'Sürücü sırıtıyor' };
      case 'airtime':
        return { ...e, brow: 'up', eyes: 'wide', mouth: 'o', gy: -0.8, label: 'Sürücü havada' };
      case 'nitro':
        return { ...e, brow: 'angry', eyes: 'wide', mouth: 'scream', shake: 0.5, gx: 0, gy: 0, label: 'Sürücü nitroyla bağırıyor' };
      case 'drift-fail':
        return { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', shake: 0.5, label: 'Sürücü öfkeli' };
      default:
        break;
    }
  }
  if (p.airborne) return { ...e, brow: 'up', eyes: 'wide', mouth: 'o', gy: -0.7, label: 'Sürücü havada' };
  if (p.driftAngle > 12) return { ...e, brow: 'mad', eyes: 'crazy', mouth: 'tongue', gx: 0, label: 'Sürücü drift atıyor' };
  if (p.nitroActive) return { ...e, brow: 'angry', eyes: 'wide', mouth: 'scream', shake: 0.3, gx: 0, gy: 0, label: 'Sürücü nitroyla bağırıyor' };
  if (p.speedKmh > 120) return { ...e, brow: 'angry', eyes: 'wide', mouth: 'grin', gx: 0, gy: 0, sweat: p.speedKmh > 170, label: 'Sürücü hızdan zevk alıyor' };
  if (p.wantedStars >= 2) return { ...e, brow: 'up', eyes: 'normal', mouth: 'grit', gx: Math.sin(L.t * 3.1) > 0 ? 1 : -1, sweat: true, label: 'Sürücü polisten kaçıyor' };
  if (hpK < 0.3) return { ...e, brow: 'up', eyes: 'half', mouth: 'slack', sweat: true, label: 'Sürücü ölmek üzere' };
  if (L.still > 4.5 && !p.paused) {
    const eat = (L.t % 6) > 4.6;
    return { ...e, brow: 'flat', eyes: 'half', mouth: eat ? 'lick' : 'slack', finger: !eat, gx: -0.5, gy: 0.4, label: 'Sürücü burnunu karıştırıyor' };
  }
  if (p.braking && p.speedKmh > 40) return { ...e, brow: 'angry', eyes: 'squint', mouth: 'grit', label: 'Sürücü fren yapıyor' };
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
  // open, wide, smile, extra lift on the right corner
  sneer: [0.14, 0.15, 0, 0.8],
  smirk: [0, 0, 0.1, 1],
  grin: [0.42, 1, 1, 0],
  laugh: [0.85, 0.9, 0.85, 0],
  tongue: [0.6, 0.85, 0.75, 0],
  scream: [1, 0.55, -0.45, 0],
  o: [0.62, 0.12, -0.1, 0],
  grit: [0.32, 0.95, -0.25, 0],
  lick: [0.06, 0.2, 0.25, 0],
  slack: [0.5, 0.35, -0.6, 0],
  dead: [0.58, 0.35, -0.7, 0],
};
const BROW_GEO: Record<Brow, [[number, number], [number, number]]> = {
  flat: [
    [0, 0],
    [0, 0],
  ],
  angry: [
    [2.2, -1],
    [2.2, -1],
  ],
  up: [
    [-2.2, 0],
    [-2.2, 0],
  ],
  mad: [
    [2.2, -1],
    [-2.4, 0.5],
  ],
};

function geoOf(ex: Expr, L: Live): Geo {
  const [open, wide, smile, smileR] = MOUTH_GEO[ex.mouth];
  const [bL, bR] = BROW_GEO[ex.brow];
  return { open, wide, smile, smileR, jaw: open * 3.6, cheek: Math.max(0, smile), bL, bR, noseX: 32 + (L.teethOut.length >= 2 ? 1 : 0) };
}

/** Height of the face surface (0 = silhouette edge), or NaN outside the head. */
function headH(x: number, y: number, G: Geo): number {
  const e1 = 1 - ((x - 32) / 19.5) ** 2 - ((y - 31) / 22.5) ** 2;
  const jy = 50 + G.jaw * 0.5;
  const jr = 12.5 + G.jaw * 0.5;
  const e2 = 1 - ((x - 32) / 17.5) ** 2 - ((y - jy) / jr) ** 2;
  if (e1 <= 0 && e2 <= 0) return NaN;
  let h = Math.max(e1 > 0 ? Math.sqrt(e1) : 0, e2 > 0 ? Math.sqrt(e2) * 0.93 : 0);
  // brow ridge, deep sockets, cheekbones
  h += 0.2 * gauss(x, y, 25, 28 + G.bL[0] * 0.45, 5, 1.7) + 0.2 * gauss(x, y, 39, 28 + G.bR[0] * 0.45, 5, 1.7) + 0.1 * gauss(x, y, 32, 28.8, 2.4, 1.6);
  h -= 0.28 * gauss(x, y, 25, 32.6, 4.3, 2.8) + 0.28 * gauss(x, y, 39, 32.6, 4.3, 2.8);
  h += 0.16 * gauss(x, y, 20, 40 - G.cheek * 2, 4.2, 3.5) + 0.16 * gauss(x, y, 44, 40 - G.cheek * 2, 4.2, 3.5);
  h += 0.13 * G.cheek * (gauss(x, y, 23, 44.5, 3.6, 2.6) + gauss(x, y, 41, 44.5, 3.6, 2.6));
  // the nose: bridge, bulb, wings
  h += 0.26 * gauss(x, y, 32, 36, 1.8, 5.5);
  h += 0.5 * gauss(x, y, G.noseX, 42.4, 3.6, 2.9);
  h += 0.2 * (gauss(x, y, G.noseX - 3.7, 44, 1.9, 1.6) + gauss(x, y, G.noseX + 3.7, 44, 1.9, 1.6));
  // folds from the nose to the mouth corners deepen with a grin
  const fold = 0.11 + 0.11 * G.cheek;
  const fy = 53 + G.jaw * 0.3 - G.cheek * 1.5;
  h -= fold * Math.exp(-(segD(x, y, 28, 45, 23.6 - G.wide * 1.5, fy) ** 2));
  h -= fold * Math.exp(-(segD(x, y, 36, 45, 40.4 + G.wide * 1.5, fy) ** 2));
  // lips, chin, sagging jowls
  h += 0.1 * gauss(x, y, 32, 50, 6 + G.wide * 3, 1.2);
  h += 0.14 * gauss(x, y, 32, 54.2 + G.jaw, 5 + G.wide * 2, 1.5);
  h += 0.18 * gauss(x, y, 32, 60 + G.jaw, 4.5, 2.8) - 0.05 * gauss(x, y, 32, 60.5 + G.jaw, 0.8, 0.8);
  h += 0.15 * (gauss(x, y, 18, 53, 5, 5) + gauss(x, y, 46, 53, 5, 5));
  // lumpy skull and a scar groove
  h += 0.05 * gauss(x, y, 26, 16, 3, 2.5) + 0.06 * gauss(x, y, 40, 19, 2.5, 2);
  h -= 0.07 * Math.exp(-((segD(x, y, 37, 11, 45, 23) / 0.8) ** 2));
  return h;
}

/** Ears, neck, shoulders. Region: 2 ear, 3 body skin, 4 vest. */
function bodyH(x: number, y: number): [number, number] {
  for (const ecx of [12.3, 51.7]) {
    const e = 1 - ((x - ecx) / 3.7) ** 2 - ((y - 37) / 6.6) ** 2;
    if (e > 0) return [Math.sqrt(e) * 0.45, 2];
  }
  if (y >= 55) {
    const neckW = 10.5 + Math.max(0, y - 64) * 2.7;
    const hw = Math.min(31, neckW);
    const dx = (x - 32) / hw;
    if (Math.abs(dx) < 1) {
      let h = Math.sqrt(1 - dx * dx) * (y < 64 ? 0.6 : 0.5);
      h += 0.14 * gauss(x, y, 32, 63, 1.8, 1.6); // adam's apple
      h += 0.09 * Math.exp(-(segD(x, y, 27, 56, 30, 66) ** 2)) + 0.09 * Math.exp(-(segD(x, y, 37, 56, 34, 66) ** 2)); // tendons
      const vest = y >= 67 && Math.abs(x - 32) < 8 + (y - 67) * 0.9;
      const strap = y >= 64 && (segD(x, y, 21, 64, 24, 76) < 1.3 || segD(x, y, 43, 64, 40, 76) < 1.3);
      return [h, vest || strap ? 4 : 3];
    }
  }
  return [NaN, 0];
}

function draw(ctx: CanvasRenderingContext2D, p: DriverFaceProps, L: Live, ex: Expr) {
  const t = L.t;
  const gore = p.violence === 'clean' ? 0 : p.violence === 'arcade' ? 0.5 : 1;
  const hpK = clamp01(p.hp / Math.max(1, p.maxHp));
  const dead = ex.eyes === 'x';
  const sickK = dead ? 0 : clamp01((0.65 - hpK) / 0.55);
  const baseAlb = dead ? ALB_DEAD : mix(ALB_OK, ALB_SICK, sickK);
  const bruise = clamp01((0.75 - hpK) / 0.6) + L.cut * 0.2;
  const sweat = ex.sweat || hpK < 0.3 ? 1 : 0;
  const G = geoOf(ex, L);

  const img = ctx.createImageData(W, H);
  const buf = img.data;
  const set = (x: number, y: number, c: RGB, a = 1) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    if (a >= 1) {
      buf[i] = c[0];
      buf[i + 1] = c[1];
      buf[i + 2] = c[2];
    } else {
      buf[i] += (c[0] - buf[i]) * a;
      buf[i + 1] += (c[1] - buf[i + 1]) * a;
      buf[i + 2] += (c[2] - buf[i + 2]) * a;
    }
    buf[i + 3] = 255;
  };

  // ── background: dark blood-red vignette, pulsing when he is dying ──
  const pulse = hpK < 0.3 && !dead ? 0.5 + 0.5 * Math.sin(t * 6) : 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const r = Math.hypot((x - 32) / 40, (y - 30) / 48);
      const c = mix(mix(hex('#3a0b0b'), hex('#070404'), clamp01(r * 1.2)), hex('#6a0c0c'), pulse * 0.35 * (1 - r));
      set(x, y, c);
    }

  const sx = ex.shake > 0 ? Math.round(Math.sin(t * 57) * ex.shake * 1.6) : 0;
  const sy = ex.shake > 0 ? Math.round(Math.cos(t * 43) * ex.shake) : 0;
  const ox = sx;
  const oy = sy + ex.bob;

  // ── height field → normals → light ──
  const hf = new Float32Array(W * H).fill(NaN);
  const reg = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const fx = x - ox;
      const fy = y - oy;
      const h = headH(fx, fy, G);
      const i = y * W + x;
      if (!Number.isNaN(h)) {
        hf[i] = h;
        reg[i] = 1;
        continue;
      }
      const [bh, br] = bodyH(fx, fy);
      if (br) {
        hf[i] = bh;
        reg[i] = br;
      }
    }
  const hAt = (x: number, y: number, fallback: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return fallback - 0.3;
    const v = hf[y * W + x];
    return Number.isNaN(v) ? fallback - 0.3 : v;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const h = hf[i];
      if (Number.isNaN(h)) continue;
      const r = reg[i];
      const fx = x - ox;
      const fy = y - oy;
      const gx = (hAt(x + 1, y, h) - hAt(x - 1, y, h)) * 0.5;
      const gy = (hAt(x, y + 1, h) - hAt(x, y - 1, h)) * 0.5;
      let nx = -gx * 9;
      let ny = -gy * 9;
      let nz = 1;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl;
      ny /= nl;
      nz /= nl;
      const diff = clamp01((nx * LK[0] + ny * LK[1] + nz * LK[2] + 0.15) / 1.15);
      const rim = Math.pow(clamp01(nx * LR[0] + ny * LR[1] + nz * LR[2]), 2.5);
      const hb = (hAt(x + 2, y, h) + hAt(x - 2, y, h) + hAt(x, y + 2, h) + hAt(x, y - 2, h)) * 0.25;
      const cavity = Math.min(0.45, Math.max(0, (hb - h) * 5));

      // surface colour
      let a: RGB;
      let stubble = 0;
      if (r === 4) {
        a = (x + (y >> 1)) % 2 ? ALB_VEST : mix(ALB_VEST, hex('#a59c7a'), 0.4);
        if ((x * 7 + y * 13) % 17 === 0 || (fx > 33 && fy > 71 && (x + y) % 3 === 0)) a = hex('#9c8a4a'); // stains
      } else {
        a = baseAlb;
        if (r === 1) {
          const wr = 0.8 * gauss(fx, fy, G.noseX, 42.4, 4, 3.3) + 0.42 * (gauss(fx, fy, 21, 44, 4, 3) + gauss(fx, fy, 43, 44, 4, 3));
          a = mix(a, ALB_RED, Math.min(0.85, wr));
          a = mix(a, ALB_BAG, Math.min(0.7, 0.6 * (gauss(fx, fy, 25, 36, 4.2, 1.3) + gauss(fx, fy, 39, 36, 4.2, 1.3))));
          if (fy < 21) a = mix(a, ALB_SCALP, clamp01((21 - fy) / 12) * 0.35);
          const lipZone = Math.abs(fx - 32) < 6.5 + G.wide * 4 && fy > 48 && fy < 56 + G.jaw;
          if (!lipZone) stubble = clamp01((fy - 45) / 5) * 0.4 + (fy > 46 && fy < 49 && Math.abs(fx - 32) < 6 ? 0.3 : 0);
          a = mix(a, ALB_STUBBLE, stubble);
        } else if (r === 2) a = mix(a, ALB_RED, 0.25);
      }
      const spec = r === 4 ? 0 : Math.pow(clamp01(nx * HV[0] + ny * HV[1] + nz * HV[2]), 16) * (0.14 + sweat * 0.3) * (1 - stubble);
      const k = 1 - cavity;
      let cr = (a[0] * (AMBIENT[0] + KEY[0] * diff * 0.85) * k + 255 * RIM[0] * rim * 0.55 + 255 * spec) | 0;
      let cg = (a[1] * (AMBIENT[1] + KEY[1] * diff * 0.85) * k + 255 * RIM[1] * rim * 0.55 + 255 * spec * 0.95) | 0;
      let cb = (a[2] * (AMBIENT[2] + KEY[2] * diff * 0.85) * k + 255 * RIM[2] * rim * 0.55 + 255 * spec * 0.8) | 0;
      // pixel-art finish: light ordered dither, then posterize
      // skin mottling breaks up the smooth gradient, then a light ordered dither + posterize
      const mott = r === 4 ? 1 : 0.94 + snoise(x + 3, y + 1, 3.5) * 0.1;
      const d = r === 4 ? (dither(x, y) - 0.5) * 6 : (dither(x, y) - 0.5) * 2.5;
      cr = Math.round((cr * mott + d) / 6) * 6;
      cg = Math.round((cg * mott + d) / 6) * 6;
      cb = Math.round((cb * mott + d) / 6) * 6;
      set(x, y, [cr, cg, cb]);
    }

  // From here on, features are drawn in face coordinates; P applies the shake offset.
  const P = (x: number, y: number, c: RGB | string, a = 1) => set(Math.round(x + ox), Math.round(y + oy), typeof c === 'string' ? hex(c) : c, a);
  const line = (x0: number, y0: number, x1: number, y1: number, c: RGB | string, a = 1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) P(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c, a);
  };
  const inHead = (x: number, y: number) => {
    const px = Math.round(x + ox);
    const py = Math.round(y + oy);
    return px >= 0 && py >= 0 && px < W && py < H && reg[py * W + px] === 1;
  };

  // ── hand-drawn form: the same crisp creases, rims and highlights as around the eyes, everywhere ──
  const shade = (x: number, y: number, f: number, a = 1) => {
    const px = Math.round(x + ox);
    const py = Math.round(y + oy);
    if (px < 0 || py < 0 || px >= W || py >= H || !reg[py * W + px]) return;
    const i = (py * W + px) * 4;
    const k = 1 + (f - 1) * a;
    buf[i] = Math.min(255, buf[i] * k);
    buf[i + 1] = Math.min(255, buf[i + 1] * k);
    buf[i + 2] = Math.min(255, buf[i + 2] * k * (f < 1 ? 1.04 : 1)); // shadows lean cool, lights warm
  };
  /** A skin fold: dark valley line with a lit lip on the side facing away from the light. */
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
  const mwF = 6.5 + G.wide * 4.5;
  const myF = 51.6 + G.jaw * 0.35;
  const strain = ex.brow === 'up' ? 1 : ex.brow === 'angry' || ex.brow === 'mad' ? 0.7 : 0.45;
  const squeeze = ex.eyes === 'squint' || ex.eyes === 'closed' || ex.mouth === 'grin' || ex.mouth === 'laugh' ? 1 : 0.5;

  // head silhouette: dark contour, and the jaw casts a hard shadow down the neck
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const r = reg[i];
      if (r === 1 || r === 2) {
        const edge = !reg[i - 1] || !reg[i + 1] || !reg[i - W] || !reg[i + W];
        if (edge) shade(x - ox, y - oy, x > 34 ? 0.78 : 0.55);
      } else if (r === 3 || r === 4) {
        for (let k = 1; k <= 4; k++)
          if (y - k >= 0 && reg[i - k * W] === 1) {
            shade(x - ox, y - oy, 0.48 + k * 0.11);
            break;
          }
      }
    }
  // forehead wrinkles (deeper when the brows go up) and frown furrows
  for (let w = 0; w < 3; w++) {
    const y0 = 19.5 + w * 2.6 - (ex.brow === 'up' ? 1 : 0);
    const pts: [number, number][] = [];
    for (let x = 22 + w; x <= 42 - w; x += 2) pts.push([x, y0 + Math.sin(x * 0.45 + w) * 0.6]);
    crease(pts, 0.74, 1.12, 0, 1, strain);
  }
  if (ex.brow === 'angry' || ex.brow === 'mad' || ex.mouth === 'grit' || ex.mouth === 'scream') {
    crease([[30.5, 26], [30, 31]], 0.6, 1.15, 1, 0);
    crease([[33.5, 26], [34, 31]], 0.6, 1.15, 1, 0);
    crease([[31, 25.5], [33, 25.5]], 0.75, 1.1, 0, 1);
  }
  // crow's feet and the bags under the eyes
  for (const side of [-1, 1]) {
    const ox2 = 32 + side * 13.2;
    for (let k = -1; k <= 1; k++) crease([[ox2, 33 + k * 0.8], [ox2 + side * 2.6, 32.5 + k * 1.9]], 0.72, 1.1, 0, 1, squeeze);
    const ecx = 32 + side * 7;
    crease([[ecx - 4, 36.4], [ecx - 1.5, 37.4], [ecx + 1.5, 37.4], [ecx + 4, 36.4]], 0.7, 1.15, 0, 1);
    crease([[ecx - 3, 38.6], [ecx + 3, 38.6]], 0.85, 1.08, 0, 1);
  }
  // cheekbone highlights
  for (const [hx2, hy2, f] of [[19, 39, 1.22], [20, 39, 1.2], [20, 40, 1.12], [44, 38.5, 1.1], [45, 39, 1.08]] as const) shade(hx2, hy2 - G.cheek * 2, f);
  // the nose: lit bridge, shadowed side, nostril-wing creases, hard cast shadow on the lip, glossy tip
  const nXs = G.noseX;
  crease([[nXs - 1.2, 31], [nXs - 1.4, 38.5]], 1.2, 1.1, -1, 0);
  crease([[nXs + 1.6, 32], [nXs + 2, 38.5]], 0.78, 0.9, 1, 0);
  crease([[nXs - 3.4, 41], [nXs - 4.8, 43.4], [nXs - 4.2, 45.4]], 0.55, 1.15, -1, 0);
  crease([[nXs + 3.4, 41], [nXs + 4.8, 43.4], [nXs + 4.2, 45.4]], 0.6, 1.08, 1, 0);
  for (let x = nXs - 4; x <= nXs + 4; x++) {
    shade(x, 46.2, 0.55);
    shade(x, 47.2, 0.72);
    if (Math.abs(x - nXs) < 2.5) shade(x, 48.2, 0.86);
  }
  for (const [tx, ty, f] of [[nXs - 1, 40.6, 1.45], [nXs, 40.6, 1.35], [nXs - 1, 41.6, 1.25], [nXs - 2, 39.6, 1.15]] as const) shade(tx, ty, f);
  for (let i = 0; i < 9; i++) shade(nXs - 3 + noise(i, 7) * 6, 41 + noise(i, 13) * 4, 0.8);
  // folds from nose to mouth, and marionette lines down from the corners
  for (const side of [-1, 1]) {
    const fx0 = 32 + side * 4.5;
    const fx1 = 32 + side * (mwF + 1.8);
    const fy1 = myF + 1.5 - G.cheek * 1.5;
    crease([[fx0, 45.5], [32 + side * (5.5 + G.wide), 48.5], [fx1, fy1]], 0.58, 1.18, -side, 0);
    crease([[32 + side * (mwF + 0.6), myF + 1.5], [32 + side * (mwF - 0.4), myF + 6.5]], 0.75, 1.1, -side, 0, 0.8);
  }
  // philtrum, the shadow under the lower lip and the chin dimple
  crease([[31, 47.5], [31, 49.2]], 0.82, 1.1, 1, 0);
  crease([[33, 47.5], [33, 49.2]], 0.86, 1.06, -1, 0);
  const lowerLipY = myF + 0.6 + G.open * 7 + 3.3;
  crease([[32 - mwF * 0.55, lowerLipY], [32, lowerLipY + 0.6], [32 + mwF * 0.55, lowerLipY]], 0.62, 1.12, 0, 1);
  crease([[30.5, 60.5 + G.jaw], [32, 61.2 + G.jaw], [33.5, 60.5 + G.jaw]], 0.75, 1.15, 0, 1);
  // ears: rolled rim, deep bowl, lit edge
  for (const ecx of [12.3, 51.7]) {
    const s2 = ecx < 32 ? -1 : 1;
    for (let a = -1.2; a <= 1.4; a += 0.12) shade(ecx + Math.sin(a) * 2.4 * s2, 37 - Math.cos(a) * 5.4, 0.62);
    for (let y = 34; y <= 39; y++) shade(ecx - s2 * 0.2, y, 0.6);
    shade(ecx + s2 * 0.8, 36, 0.55);
    for (let a = -1.0; a <= 0.4; a += 0.2) shade(ecx + Math.sin(a) * 3.2 * s2, 37 - Math.cos(a) * 6.1, s2 < 0 ? 1.25 : 1.1);
  }
  // neck: sagging folds under the chin, tendons, adam's apple; collarbones; ribbed vest edge
  crease([[25, 61 + G.jaw * 0.5], [32, 62.5 + G.jaw * 0.5], [39, 61 + G.jaw * 0.5]], 0.7, 1.1, 0, 1);
  crease([[27, 56], [30, 66]], 1.18, 0.75, 1, 0);
  crease([[37, 56], [34, 66]], 1.08, 0.72, 1, 0);
  shade(31.5, 62, 1.25);
  shade(32.5, 62, 1.18);
  shade(32, 64, 0.72);
  crease([[24, 68.5], [17, 70.5], [12, 71]], 1.15, 0.7, 0, 1);
  crease([[40, 68.5], [47, 70.5], [52, 71]], 1.08, 0.72, 0, 1);
  for (let y = 64; y < H; y++)
    for (let x = 14; x < 50; x++) {
      const i = y * W + x;
      if (reg[i] === 4 && (reg[i - W] === 3 || reg[i - 1] === 3 || reg[i + 1] === 3)) shade(x - ox, y - oy, 0.55);
    }

  // ── skin texture: pores, broken capillaries, moles, pustules, warts ──
  // pores only where real skin shows them: nose, cheeks; paired with a tiny highlight so they read as dents
  for (const [x, y] of PORES) {
    if (!inHead(x, y) || y < 36 || y > 48) continue;
    P(x, y, '#3a2a18', 0.22);
    P(x + 1, y - 1, '#e8c79a', 0.1);
  }
  for (const c of CAPILLARIES) {
    P(c.x, c.y, '#a8342e', 0.7);
    P(c.x + c.dx, c.y + c.dy, '#a8342e', 0.55);
    P(c.x + c.dx * 2, c.y, '#a8342e', 0.4);
  }
  for (const [mx, my] of [[20, 48], [45, 27]]) {
    P(mx, my, '#3a2412');
    P(mx + 1, my, '#4e331a');
    P(mx, my + 1, '#4e331a');
    P(mx + 1, my - 1, '#120a04');
    P(mx + 2, my - 2, '#120a04');
  }
  for (const [px2, py2, big] of [[38, 14, 1], [46, 41, 1], [24, 51, 0]] as const) {
    P(px2 - 1, py2, '#b0453a', 0.8);
    P(px2 + 1, py2, '#b0453a', 0.8);
    P(px2, py2 + 1, '#8a3328', 0.8);
    P(px2, py2 - 1, '#c46a50', 0.6);
    P(px2, py2, big ? '#f6f1b8' : '#e6d98a');
    if (big) P(px2 - 1, py2 - 1, '#fffbe0', 0.8);
  }
  for (const [wx, wy] of [[15, 29], [46, 49]]) {
    P(wx, wy, '#8c6a44');
    P(wx + 1, wy, '#b08b5e');
    P(wx, wy + 1, '#6b4e30');
    P(wx + 1, wy + 1, '#8c6a44');
    P(wx + 2, wy - 1, '#1f170c');
  }
  // stitched scar across the scalp
  for (let i = 0; i < 5; i++) {
    const x = 37.8 + i * 1.6;
    const y = 12 + i * 2.2;
    P(x - 1, y + 1, '#1e120a');
    P(x + 1, y - 1, '#1e120a');
    P(x, y, '#b36d62', 0.7);
  }
  // stubble grain + chest hair
  for (let y = 44; y < 64; y++)
    for (let x = 13; x < 52; x++) {
      if (!inHead(x, y)) continue;
      const lip = Math.abs(x - 32) < 6.5 + G.wide * 4 && y > 48.5 && y < 56 + G.jaw;
      if (lip || y < 46) continue;
      // shadow of the beard as a soft tint, then sparse single-pixel hairs in a slanted grain
      const dens = clamp01((y - 45) / 6);
      P(x, y, '#2c271a', 0.12 * dens * (0.7 + snoise(x, y, 3) * 0.6));
      if ((x * 3 + y * 5) % 7 === 0 && noise(x, y) < 0.7 * dens) P(x, y, '#1c180f', 0.55);
    }
  for (const [hx, hy] of [[27, 66], [30, 65], [33, 66], [36, 65], [29, 67], [35, 67], [32, 66]]) P(hx, hy, '#21190e', 0.85);
  // throbbing neck veins
  line(25, 58, 24, 66, '#58663c', 0.75);
  line(39, 59, 41, 66, '#58663c', 0.75);

  // bruises
  if (bruise > 0.05) {
    for (let y = 26; y <= 41; y++)
      for (let x = 32; x <= 48; x++)
        if (((x - 39.5) / 7) ** 2 + ((y - 33) / 7) ** 2 < 1) P(x, y, (x + y) % 3 ? '#4d2f55' : '#2e1a36', Math.min(0.75, bruise * 0.7) * (dither(x, y) < 0.8 ? 1 : 0.5));
    if (bruise > 0.45) for (let y = 45; y <= 50; y++) for (let x = 14; x <= 20; x++) P(x, y, '#5e4168', (bruise - 0.35) * 0.7);
  }
  // fresh cut over the left brow
  if (L.cut > 0.05 && gore) {
    line(15, 22, 22, 26, '#5e0808');
    line(16, 23, 21, 25.5, '#b3161c', 0.8);
    if (L.cut > 0.35) line(16, 24, 16, 24 + Math.round(L.cut * 7), '#a3121a');
  }
  // pustule-forehead vein when he strains
  if (ex.brow === 'angry' || ex.brow === 'mad' || ex.mouth === 'scream' || ex.mouth === 'grit') {
    const pulseV = Math.sin(t * 9) > 0 ? 0.95 : 0.6;
    line(29, 24, 27.5, 19, '#7f8f4c', pulseV);
    line(27.5, 19, 29.5, 14, '#7f8f4c', pulseV);
    line(28.5, 20, 26, 17, '#93a35c', pulseV * 0.8);
  }
  // soot
  if (L.soot > 0.02) {
    for (let y = 6; y < 66; y++)
      for (let x = 10; x < 54; x++) {
        if (!inHead(x, y)) continue;
        const n = (Math.sin(x * 1.3 + y * 0.7) + Math.sin(x * 0.5 - y * 1.1) + 2) / 4;
        const a = clamp01(L.soot * 1.1 - n * 0.6 + (dither(x, y) - 0.5) * 0.2);
        if (a > 0.05) P(x, y, n > 0.5 ? '#14110d' : '#26201a', Math.min(0.9, a));
      }
    for (let i = 0; i < 4; i++) {
      const sy2 = 7 - ((t * 11 + i * 6) % 14);
      if (sy2 > -2) P(22 + i * 6 + Math.sin(t * 3 + i) * 2, sy2, i % 2 ? '#7a7a7a' : '#555555', 0.8);
    }
  }

  // ── hair: a few long greasy strands combed over the bald crown, thick tufts above the ears ──
  for (let i = 0; i < 6; i++) {
    const y0 = 23 - i * 0.6;
    const x0 = 15 + i * 0.4;
    const x1 = 42 + i * 1.5;
    const y1 = 12.5 + i * 1.6;
    const cy = 8 + i * 1.3;
    let lx = x0;
    let ly = y0;
    for (let k = 1; k <= 28; k++) {
      const u = k / 28;
      const x = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * 26 + u * u * x1;
      const y = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * cy + u * u * y1;
      if (inHead(x, y)) {
        P(x, y, '#1c150d');
        if (i % 2 === 0) P(x, y - 1, '#3e3222', 0.75);
      }
      lx = x;
      ly = y;
    }
    if (inHead(lx, ly + 1)) P(lx, ly + 1, '#1c150d', 0.6);
  }
  for (const ecx of [14.4, 49.6]) {
    for (let y = 24; y <= 35; y++)
      for (let x = ecx - 2; x <= ecx + 2; x++) {
        const e = ((x - ecx) / 1.9) ** 2 + ((y - 29.5) / 5.2) ** 2;
        if (e > 1) continue;
        const n = noise(x * 3, y * 7);
        P(x, y, n < 0.25 ? '#3a2e1c' : n < 0.55 ? '#241b10' : '#17110a', e > 0.7 ? 0.7 : 1);
      }
  }
  // ear details + ring
  for (const ecx of [12.3, 51.7]) {
    const s = ecx < 32 ? 1 : -1;
    line(ecx + s * 0.5, 32, ecx + s * 1.2, 36, '#6a4632', 0.8);
    line(ecx + s * 1.2, 36, ecx + s * 0.4, 40, '#6a4632', 0.8);
    P(ecx + s * 0.8, 37, '#3a2214', 0.8);
  }
  P(11, 43, '#f2c14e');
  P(12, 44, '#b8862b');
  P(11, 44, '#ffe9a0');
  if (gore) {
    // torn right ear
    P(54, 34, '#5a0808');
    P(54, 35, '#a3121a');
    P(55, 35, '#2a0a0a');
  }

  // ── brows ──
  const brow = (innerX: number, outerX: number, inner: number, outer: number) => {
    const n = Math.abs(outerX - innerX);
    const dir = Math.sign(outerX - innerX);
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const x = innerX + dir * i;
      const y = 28 + inner + (outer - inner) * k - Math.sin(k * Math.PI) * 1.1;
      const thick = k < 0.6 ? 3 : 2;
      for (let j = 0; j < thick; j++) P(x, y - j, (i + j) % 4 === 0 ? '#4a3a24' : (i * 3 + j) % 7 === 0 ? '#7a7468' : '#1f160c');
      if (i % 3 === 1) P(x + dir, y - thick, '#1f160c', 0.7); // stray hairs
    }
  };
  brow(30, 19, G.bL[0], G.bL[1]);
  brow(34, 45, G.bR[0], G.bR[1]);
  for (let x = 31; x <= 33; x++) P(x, 28 + Math.max(G.bL[0], G.bR[0]) * 0.5, '#1f160c', 0.55); // unibrow fuzz
  if (ex.brow === 'angry' || ex.brow === 'mad') {
    line(31, 30, 31, 32, '#5e4428', 0.7);
    line(33, 30, 33, 32, '#5e4428', 0.7);
  }

  // ── eyes ──
  const blinking = t < L.blinkEnd;
  const swollen = bruise > 0.55;
  const drawEye = (cx: number, cy: number, mode: Eyes, side: -1 | 1) => {
    if (mode === 'x') {
      for (let i = -2; i <= 2; i++) {
        P(cx + i, cy + i, '#3a0606');
        P(cx + i, cy - i, '#3a0606');
        P(cx + i + 1, cy + i, '#5a0a0a', 0.7);
      }
      return;
    }
    if (mode === 'closed') {
      for (let x = cx - 5; x <= cx + 5; x++) {
        const s = (x - cx) / 5;
        const y = cy + Math.round(1.1 * (1 - s * s));
        P(x, y, '#2a1a10');
        if (x % 2 === 0 && Math.abs(s) < 0.9) P(x, y + 1, '#160d06', 0.8);
        P(x, y - 1, '#5a4228', 0.5);
      }
      // squeezed: crow's feet
      for (let k = -1; k <= 1; k++) line(cx + side * 6, cy + k, cx + side * 8, cy + k * 2, '#4a3420', 0.7);
      return;
    }
    const hTop = mode === 'wide' ? 3.5 : mode === 'squint' ? 1.1 : mode === 'half' ? 1.4 : 2.5;
    const tops: number[] = [];
    const bots: number[] = [];
    for (let x = cx - 5; x <= cx + 5; x++) {
      const s = (x - cx) / 5.4;
      const k = Math.pow(Math.max(0, 1 - s * s), 0.6);
      const top = cy - hTop * k;
      const bot = cy + hTop * 0.72 * k + 0.3;
      tops.push(top);
      bots.push(bot);
      for (let y = Math.ceil(top); y <= Math.floor(bot); y++) {
        let c = '#e8ddae';
        if (y - top < 1) c = '#c2b183';
        else if (Math.abs(s) > 0.72) c = '#d39b88';
        if (side * s < -0.8) c = '#c3685e';
        P(x, y, c);
      }
    }
    const veinN = 3 + Math.round((1 - hpK) * 5 + (ex.eyes === 'crazy' ? 4 : 0) + L.blood * 3);
    for (let i = 0; i < Math.min(veinN, VEINS.length); i++) {
      const v = VEINS[i];
      const ex0 = cx + v.side * 4;
      for (let k = 0; k < v.len; k++) {
        const y = cy + (hTop > 1.5 ? v.dy : 0) + (k === v.len - 1 ? v.kink * 0.6 : 0);
        const idx = Math.round(ex0 - v.side * k) - (cx - 5);
        if (idx < 0 || idx >= tops.length || y < tops[idx] || y > bots[idx]) continue;
        P(ex0 - v.side * k, y, '#b8322a', 0.85);
      }
    }
    if (mode === 'rolled') {
      for (let x = cx - 2; x <= cx + 2; x++) P(x, Math.ceil(tops[x - (cx - 5)]), '#4b5a2a');
    } else {
      const icx = cx + ex.gx * 2.4;
      const icy = cy + ex.gy * 1.1;
      const rI = mode === 'wide' ? 1.7 : 2.4;
      const rP = mode === 'wide' ? 0.55 : 0.95;
      for (let y = Math.floor(icy - rI); y <= Math.ceil(icy + rI); y++)
        for (let x = Math.floor(icx - rI); x <= Math.ceil(icx + rI); x++) {
          const idx = x - (cx - 5);
          if (idx < 0 || idx >= tops.length || y < Math.ceil(tops[idx]) || y > Math.floor(bots[idx])) continue;
          const d = Math.hypot(x - icx, y - icy);
          if (d > rI) continue;
          P(x, y, d < rP ? '#050505' : d > rI - 0.8 ? '#2e3a18' : y < icy ? '#5d7232' : '#7a8c3e');
        }
      const hx = Math.round(icx - 1);
      const hy = Math.round(icy - 1);
      const hIdx = hx - (cx - 5);
      if (hTop > 1.2 && hIdx >= 0 && hIdx < tops.length && hy >= Math.ceil(tops[hIdx])) P(hx, hy, '#f4fbe8');
    }
    // lids: dark upper rim with lashes, sore red lower rim
    for (let x = cx - 5; x <= cx + 5; x++) {
      const idx = x - (cx - 5);
      const s = (x - cx) / 5.4;
      P(x, Math.floor(tops[idx]) - (mode === 'wide' ? 0 : 0), '#24160c');
      if (x % 2 === 0 && Math.abs(s) < 0.85) P(x + side * 0.5, Math.floor(tops[idx]) - 1, '#160d06');
      P(x, Math.floor(tops[idx]) - 2, '#3a2814', 0.35); // crease
      if (Math.abs(s) < 0.85) P(x, Math.ceil(bots[idx]) + 1, '#b2483e', 0.9);
    }
    if (mode === 'half') {
      for (let x = cx - 5; x <= cx + 5; x++) {
        const idx = x - (cx - 5);
        for (let y = Math.ceil(tops[idx]); y < cy; y++) P(x, y, '#9c7d52');
        P(x, cy, '#24160c');
      }
    }
  };
  const leftMode: Eyes = blinking && ex.eyes !== 'x' ? 'closed' : ex.eyes === 'crazy' ? 'wide' : ex.eyes === 'wink' ? 'normal' : ex.eyes;
  let rightMode: Eyes = blinking && ex.eyes !== 'x' ? 'closed' : ex.eyes === 'crazy' ? 'squint' : ex.eyes === 'wink' ? 'closed' : ex.eyes;
  if (swollen && rightMode !== 'x' && rightMode !== 'closed') rightMode = 'squint';
  drawEye(25, 33, leftMode, -1);
  drawEye(39, 33, rightMode, 1);
  if (swollen) line(35, 29, 44, 29, '#3e2245', 0.8);

  // ── nose details: nostrils, hairs, nosebleed, snot ──
  const nX = G.noseX;
  for (const s of [-1, 1]) {
    const cx = nX + s * 2.4;
    P(cx, 45, '#1c0b08');
    P(cx + s, 45, '#1c0b08');
    P(cx, 45.8, '#2a120c', 0.8);
    P(cx + s * 0.5, 46.6, '#221a10');
  }
  P(nX - 1, 39, '#f2c6a8', 0.7);
  P(nX, 39.5, '#f7d7bd', 0.6);
  if (L.nosebleed > 0 && gore) {
    const len = Math.min(8, Math.round(L.nosebleed * 2.2));
    for (let i = 0; i <= len; i++) P(nX - 2.4 - (i > 4 ? 0.6 : 0), 46 + i, i % 3 === 0 ? '#e0262e' : i % 2 ? '#7a0b0b' : '#b3121a');
    if (len > 2) P(nX - 1.6, 47, '#8a0e12', 0.8);
  }
  if (L.snot > 0) {
    const len = Math.round(1 + L.snot * 4 + Math.sin(t * 2) * 0.8);
    for (let i = 0; i < len; i++) P(nX + 2.4, 46 + i, i === len - 1 ? '#d4ea6a' : '#9bbf3a', 0.9);
  }

  // ── mouth ──
  const mw = 6.5 + G.wide * 4.5;
  const my = 51.6 + G.jaw * 0.35;
  const dark = hex('#140303');
  const lipD = hex('#5e302e');
  const lipM = hex('#82493f');
  const lipL = hex('#a2675a');
  const toothAt = (i: number): RGB => {
    if (L.teethOut.includes(i % 20)) return gore ? hex('#3a0505') : dark;
    const v = TEETH[i % 20];
    return v < 0 ? hex('#f2c14e') : TOOTH_COLS[v];
  };
  const tops: Record<number, number> = {};
  const bots: Record<number, number> = {};
  for (let x = Math.floor(32 - mw - 1); x <= Math.ceil(32 + mw + 1); x++) {
    const s = (x - 32) / mw;
    if (Math.abs(s) > 1.04) continue;
    const k = Math.max(0, 1 - s * s);
    const lift = G.smile * 2.2 * s * s + (s > 0 ? G.smileR * 2.4 * s * s : 0);
    const top = my - 0.6 - G.open * 2.3 * k - lift;
    const bot = my + 0.6 + G.open * 7 * Math.pow(k, 0.75) - lift * 0.5;
    tops[x] = top;
    bots[x] = bot;
    if (G.open < 0.1) {
      const yl = Math.round(my - lift);
      P(x, yl, '#3a1418');
      P(x, yl - 1, lipD);
      P(x, yl + 1, lipM);
      P(x, yl + 2, Math.abs(s) < 0.5 ? lipL : lipM);
      continue;
    }
    for (let y = Math.round(top); y <= Math.round(bot); y++) P(x, y, Math.abs(s) < 0.6 && y > top + 1 ? dark : hex('#2a0707'));
    P(x, Math.round(top) - 1, lipD);
    P(x, Math.round(top) - 2, lipM, 0.7);
    P(x, Math.round(bot) + 1, lipM);
    P(x, Math.round(bot) + 2, Math.abs(s) < 0.55 ? lipL : lipM);
  }
  const xs = Object.keys(tops).map(Number);
  const mouthOpen = G.open >= 0.1;
  if (mouthOpen) {
    const showGum = ex.mouth === 'grin' || ex.mouth === 'laugh' || ex.mouth === 'grit' || ex.mouth === 'tongue';
    const clenched = ex.mouth === 'grit';
    for (const x of xs) {
      const s = (x - 32) / mw;
      const top = Math.round(tops[x]);
      const bot = Math.round(bots[x]);
      const ti = Math.floor((x - (32 - mw)) / 2.4);
      const gap = (x - (32 - mw)) % 2.4 < 0.9;
      const span = bot - top;
      if (span < 1 || Math.abs(s) > 0.92) continue;
      const upperH = clenched ? Math.ceil(span / 2) : Math.min(3, Math.max(1, Math.round(span * 0.35)));
      let y0 = top;
      if (showGum && !clenched) {
        P(x, y0, '#a8424f');
        y0++;
      }
      for (let k = 0; k < upperH && y0 + k <= bot; k++) {
        const c = toothAt(ti);
        P(x, y0 + k, gap ? mix(c, dark, 0.55) : k === upperH - 1 ? mix(c, hex('#4a3010'), 0.35) : c);
      }
      if (TEETH[ti % 20] < 0 && !L.teethOut.includes(ti % 20) && Math.sin(t * 2.5) > 0.8) P(x, y0, '#fffbe0');
      const lowerH = clenched ? span - upperH : G.open > 0.3 && Math.abs(s) < 0.72 ? 1 + (span > 6 ? 1 : 0) : 0;
      for (let k = 0; k < lowerH; k++) {
        const c = toothAt(ti + 10);
        P(x, bot - k, gap ? mix(c, dark, 0.55) : k === lowerH - 1 ? c : mix(c, hex('#4a3010'), 0.25));
      }
    }
    if (G.open > 0.45 && !clenched && ex.mouth !== 'tongue' && ex.mouth !== 'dead') {
      const by = Math.round(bots[32] ?? my + 3);
      for (let x = Math.round(32 - mw * 0.45); x <= Math.round(32 + mw * 0.45); x++) {
        P(x, by - 2, '#a63c50');
        P(x, by - 1, x % 3 === 0 ? '#c25a6c' : '#b04a5e');
      }
      P(31, by - 2, '#d77a8a');
    }
    if (ex.mouth === 'scream') {
      const ty = Math.round(tops[32] ?? my);
      P(32, ty + 2, '#7a1020');
      P(32, ty + 3, '#9a1a2c');
      line(32 - mw - 1, my - 1, 32 - mw - 3, my - 4, '#4a3420', 0.7);
      line(32 + mw + 1, my - 1, 32 + mw + 3, my - 4, '#4a3420', 0.7);
    }
    if (ex.mouth === 'tongue' || ex.mouth === 'dead') {
      const sway = ex.mouth === 'dead' ? 0 : Math.round(Math.sin(t * 6) * 1.3);
      const by = Math.round(bots[32] ?? my + 3);
      for (let i = 0; i <= 11; i++) {
        const y = by - 1 + i;
        const w = i < 7 ? 2.4 : 1.6 - (i - 7) * 0.3;
        const cxT = 34 + sway + i * 0.25;
        for (let x = Math.floor(cxT - w); x <= Math.ceil(cxT + w); x++) {
          const d = Math.abs(x - cxT);
          if (d > w) continue;
          P(x, y, d < 0.6 ? '#9a3446' : x < cxT ? '#e88a98' : '#c4485a');
        }
      }
      if (ex.mouth === 'dead') for (let i = 3; i < 11; i++) P(34 + i * 0.25, by + i, '#8a6a7a', 0.5);
    }
  }
  if (ex.mouth === 'lick') {
    const tx = 32 + Math.sin(t * 5) * 5;
    for (let y = my - 2; y <= my + 0.5; y++)
      for (let x = Math.floor(tx - 2.6); x <= Math.ceil(tx + 2.6); x++) if (Math.abs(x - tx) < 2.6 - (my - y) * 0.6) P(x, y, x < tx ? '#e07c8a' : '#c4485a');
    P(tx - 0.5, my - 2, '#f0a0ae');
  }
  // drool from the low corner
  const droolOn = ex.mouth === 'slack' || ex.mouth === 'tongue' || ex.mouth === 'laugh' || (ex.mouth === 'sneer' && Math.sin(t * 0.7) > 0.3);
  if (droolOn) {
    const dx0 = 32 - mw * 0.7;
    const dy0 = (bots[Math.round(dx0)] ?? my) + 1.5;
    const len = 3 + Math.round((Math.sin(t * 1.7) + 1) * 4);
    for (let i = 0; i < len; i++) P(dx0 + (i > 5 ? 0.6 : 0), dy0 + i, i === len - 1 ? '#f4f8e4' : '#cfd8b4', i === len - 1 ? 1 : 0.75);
  }

  // ── blood ──
  if (gore) {
    const fresh = Math.round(L.blood * SPLATS.length * gore);
    const dried = Math.round(L.stain * 24 * gore);
    for (let i = 0; i < SPLATS.length; i++) {
      const s = SPLATS[i];
      const isFresh = i < fresh;
      const isDried = !isFresh && i < fresh + dried;
      if (!isFresh && !isDried) continue;
      if (!inHead(s.x, s.y) && s.y < 58) continue;
      const c1 = isFresh ? (s.shade > 0.5 ? '#b3121a' : '#d01b22') : '#5a1a12';
      const c2 = isFresh ? '#6d080d' : '#3e120c';
      P(s.x, s.y, c1);
      if (s.r >= 1) {
        P(s.x + 1, s.y, c1);
        P(s.x, s.y + 1, c2);
        if (isFresh) P(s.x, s.y, '#ff4a4a', 0.35);
      }
      if (s.r >= 2) {
        P(s.x - 1, s.y, c2);
        P(s.x, s.y - 1, c1);
        P(s.x + 1, s.y + 1, c2);
        P(s.x - 1, s.y + 1, c1, 0.7);
      }
      if (isFresh && s.drip) {
        const n = Math.min(s.drip, Math.round(L.blood * 7));
        for (let k = 1; k <= n; k++) P(s.x, s.y + k + 1, k === n ? '#e0262e' : c2);
      }
    }
    if (L.flesh > 0) {
      const fx0 = 44;
      const fy0 = 40;
      P(fx0, fy0, '#d98a8a');
      P(fx0 + 1, fy0, '#c26a6a');
      P(fx0 + 2, fy0, '#e8b0a0');
      P(fx0, fy0 + 1, '#a03a3a');
      P(fx0 + 1, fy0 + 1, '#f0c8b8');
      P(fx0 + 2, fy0 + 1, '#7a1a1a');
      P(fx0 + 1, fy0 + 2, '#5a0a0a');
    }
  }

  // ── sweat ──
  if (sweat) {
    for (let i = 0; i < 3; i++) {
      const yy = 14 + ((t * 9 + i * 9) % 28);
      const xx = i === 0 ? 14.5 : i === 1 ? 49.5 : 21;
      P(xx, yy, '#bcd8f0', 0.85);
      P(xx, yy + 1, '#ffffff', 0.9);
      P(xx - 0.5, yy + 2, '#8fb0c8', 0.6);
    }
  }

  // ── a fat, hairy finger rooting in the right nostril ──
  if (ex.finger) {
    const reach = Math.round(Math.sin(t * 4) * 1.3);
    const tipX = nX + 2.4;
    const tipY = 44.5 + reach;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 30; i++) pts.push([54 - (54 - tipX) * (i / 30), 76 - (76 - tipY) * (i / 30)]);
    for (const [x, y] of pts) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dy * dy <= 7) P(x + dx, y + dy, '#2a1f0e');
    for (const [x, y] of pts)
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > 4) continue;
          const l = -(dx + dy) * 0.25;
          P(x + dx, y + dy, mix(baseAlb, ALB_RED, 0.2).map((c) => c * (0.65 + l * 0.5)) as RGB);
        }
    for (const k of [10, 18]) {
      const [x, y] = pts[k];
      line(x - 2, y + 0.5, x + 1, y - 0.5, '#4a3420', 0.8);
      P(x + 2, y - 2, '#1f170c');
    }
    P(tipX - 1, tipY + 1.5, '#e0d6a2');
    P(tipX, tipY + 1.5, '#cdbb7a');
    P(tipX - 1, tipY + 2.5, '#1b1208');
    P(tipX, tipY + 2.5, '#1b1208');
    if (Math.sin(t * 4) > 0.5) {
      P(tipX + 1, tipY + 3.5, '#9bbf3a');
      P(tipX + 1, tipY + 4.5, '#c8de5a');
    }
  }

  ctx.putImageData(img, 0, 0);

  // ── flies when he is rotting (drawn over everything) ──
  if (hpK < 0.35 || dead) {
    for (let i = 0; i < 4; i++) {
      const a = t * (2.2 + i * 0.6) + i * 2.1;
      const fx = 32 + Math.cos(a) * (19 + i * 2) + Math.sin(t * 11 + i) * 1.3;
      const fy = 30 + Math.sin(a * 1.3) * (13 + i * 3);
      ctx.fillStyle = '#050505';
      ctx.fillRect(Math.round(fx), Math.round(fy), 2, 1);
      ctx.fillStyle = Math.sin(t * 40 + i) > 0 ? '#aab3bd' : '#5d636a';
      ctx.fillRect(Math.round(fx), Math.round(fy) - 1, 1, 1);
    }
  }
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, 1);
  ctx.fillRect(0, H - 1, W, 1);
  ctx.fillRect(0, 0, 1, H);
  ctx.fillRect(W - 1, 0, 1, H);
}

if (import.meta.env.DEV) {
  // Lets a test page render any expression synchronously (timers are throttled in background tabs).
  (window as unknown as { __faceLib?: unknown }).__faceLib = { draw, pickExpr, freshLive, DURATION };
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

      // new event from the run
      const f = p.face;
      if (f && f.id !== L.lastId) {
        L.lastId = f.id;
        const cur = L.act;
        const busy = cur && L.t - cur.t0 < cur.dur * 0.35 && (f.kind === 'smash' || f.kind === 'reward');
        if (!busy) L.act = { kind: f.kind, t0: L.t, dur: DURATION[f.kind], power: f.power };
        switch (f.kind) {
          case 'kill':
            L.blood = Math.min(1, L.blood + 0.45);
            L.stain = Math.min(1, L.stain + 0.12);
            break;
          case 'gore':
            L.blood = Math.min(1, L.blood + 0.7);
            L.stain = Math.min(1, L.stain + 0.18);
            L.flesh = 6;
            break;
          case 'massacre':
            L.blood = 1;
            L.stain = Math.min(1, L.stain + 0.25);
            L.flesh = 8;
            break;
          case 'kill-animal':
            L.blood = Math.min(1, L.blood + 0.3);
            L.stain = Math.min(1, L.stain + 0.06);
            break;
          case 'hurt':
            L.nosebleed = Math.max(L.nosebleed, 2 + f.power * 4);
            break;
          case 'crash':
            L.nosebleed = 7;
            L.cut = Math.min(1, L.cut + 0.6);
            if (L.teethOut.length < 5) {
              const free = [1, 2, 3, 5, 6, 7, 8, 11, 13].filter((i) => !L.teethOut.includes(i));
              L.teethOut.push(free[Math.floor(Math.random() * free.length)]);
            }
            break;
          case 'explosion':
            L.soot = Math.min(1, L.soot + 0.55 * Math.max(0.5, f.power));
            break;
          case 'heal':
            L.nosebleed = 0;
            L.cut = Math.max(0, L.cut - 0.5);
            break;
          default:
            break;
        }
      }
      if (L.act && L.t - L.act.t0 > L.act.dur) L.act = null;
      if (p.hp > prevHp + 10) L.cut = Math.max(0, L.cut - 0.3);
      prevHp = p.hp;

      // slow fades
      L.blood = Math.max(0, L.blood - dt * 0.035);
      L.soot = Math.max(0, L.soot - dt * 0.03);
      L.nosebleed = Math.max(0, L.nosebleed - dt);
      L.flesh = Math.max(0, L.flesh - dt);
      L.cut = Math.max(0, L.cut - dt * 0.01);
      L.snot = p.hp / Math.max(1, p.maxHp) < 0.4 ? Math.min(1, L.snot + dt * 0.3) : Math.max(0, L.snot - dt * 0.2);
      L.still = p.phase === 'playing' && p.speedKmh < 3 ? L.still + dt : 0;

      // idle eyes: blink and look around
      if (L.t > L.blinkAt) {
        L.blinkEnd = L.t + 0.13;
        L.blinkAt = L.t + 1.6 + Math.random() * 3.2;
      }
      if (L.t > L.gazeAt) {
        L.gazeTo = [Math.round((Math.random() * 2 - 1) * 1.2) / 1.2, Math.random() < 0.7 ? 0 : Math.random() < 0.5 ? -1 : 1];
        L.gazeAt = L.t + 0.6 + Math.random() * 2.2;
      }
      L.gaze = [L.gaze[0] + (L.gazeTo[0] - L.gaze[0]) * Math.min(1, dt * 14), L.gaze[1] + (L.gazeTo[1] - L.gaze[1]) * Math.min(1, dt * 14)];

      const ex = pickExpr(p, L);
      draw(ctx, p, L, ex);
      if (labelRef.current && labelRef.current.textContent !== ex.label) labelRef.current.textContent = ex.label;
    };
    tick();
    const id = window.setInterval(tick, 80);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="driver-face" role="img" aria-label="Sürücünün yüzü">
      <canvas ref={canvasRef} width={W} height={H} />
      <span ref={labelRef} className="sr-only" aria-live="off" />
    </div>
  );
}
