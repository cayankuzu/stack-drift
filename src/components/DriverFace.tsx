import { useEffect, useRef } from 'react';
import type { FaceEvent, FaceKind } from '../game/engine';
import type { ViolenceLevel } from '../game/settings';

/**
 * The driver's face in the HUD: a grotesque, detailed pixel portrait drawn on a 48×56 canvas that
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

const W = 48;
const H = 56;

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
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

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

// Fixed "dna" of the face so pores, veins and splatters stay put between frames.
const R = rng(1313);
const PORES = Array.from({ length: 70 }, () => [Math.floor(R() * W), Math.floor(R() * H)] as const);
const SPLATS = Array.from({ length: 46 }, () => {
  const a = R() * Math.PI * 2;
  const d = Math.pow(R(), 0.7) * 17;
  return { x: 24 + Math.cos(a) * d * 1.05, y: 27 + Math.sin(a) * d * 1.15, r: R() < 0.22 ? 2 : R() < 0.55 ? 1 : 0, drip: R() < 0.3 ? 1 + Math.floor(R() * 4) : 0, shade: R() };
});
const VEINS = Array.from({ length: 10 }, () => ({ side: R() < 0.5 ? -1 : 1, row: Math.floor(R() * 3) - 1, len: 1 + Math.floor(R() * 3) }));

// Skin tones: healthy-ish (still sickly), dying, dead.
const SKIN_OK = ['#e3cf8f', '#c2a865', '#987d45', '#634e29'].map(hex);
const SKIN_SICK = ['#c4c995', '#9aa56c', '#6f7a48', '#454c2c'].map(hex);
const SKIN_DEAD = ['#b4bcb0', '#8f988c', '#6a7068', '#434842'].map(hex);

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

function draw(ctx: CanvasRenderingContext2D, p: DriverFaceProps, L: Live, ex: Expr) {
  const t = L.t;
  const gore = p.violence === 'clean' ? 0 : p.violence === 'arcade' ? 0.5 : 1;
  const hpK = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
  const dead = ex.eyes === 'x';
  const sickK = dead ? 0 : Math.max(0, Math.min(1, (0.65 - hpK) / 0.55));
  const skin = SKIN_OK.map((c, i) => (dead ? SKIN_DEAD[i] : mix(c, SKIN_SICK[i], sickK)));
  const bruise = Math.max(0, Math.min(1, (0.75 - hpK) / 0.6)) + L.cut * 0.2;

  // ── background ──
  for (let y = 0; y < H; y++) {
    const k = y / H;
    const pulse = hpK < 0.3 && !dead ? 0.5 + 0.5 * Math.sin(t * 6) : 0;
    ctx.fillStyle = css(mix(mix(hex('#2a0707'), hex('#060404'), k), hex('#5a0a0a'), pulse * 0.35));
    ctx.fillRect(0, y, W, 1);
  }

  const sx = ex.shake > 0 ? Math.round(Math.sin(t * 57) * ex.shake * 1.4) : 0;
  const sy = ex.shake > 0 ? Math.round(Math.cos(t * 43) * ex.shake * 0.8) : 0;
  const ox = sx;
  const oy = sy + ex.bob;
  const P = (x: number, y: number, c: string) => {
    const px = Math.round(x + ox);
    const py = Math.round(y + oy);
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    ctx.fillStyle = c;
    ctx.fillRect(px, py, 1, 1);
  };
  const box = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) P(x, y, c);
  };
  const line = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) P(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  };

  // Face silhouette: cranium + heavy jowls.
  const inHead = (x: number, y: number) => {
    const a = ((x - 24) / 15) ** 2 + ((y - 24) / 18.5) ** 2 < 1;
    const b = ((x - 24) / 14.5) ** 2 + ((y - 36) / 9.5) ** 2 < 1;
    return a || b;
  };
  const shadeAt = (x: number, y: number) => {
    const nx = (x - 24) / 15;
    const ny = (y - 26) / 20;
    let l = 0.62 - 0.42 * nx - 0.3 * ny - 0.45 * (nx * nx + ny * ny);
    if (y > 33 && Math.abs(x - 24) > 9) l -= 0.15; // jowl fold
    return l;
  };
  const tone = (l: number, x: number, y: number) => {
    const v = l * 3 + (dither(x, y) - 0.5) * 0.55;
    const i = v > 2.4 ? 0 : v > 1.5 ? 1 : v > 0.6 ? 2 : 3;
    return skin[i];
  };

  // ── shoulders, stained vest, neck ──
  for (let y = 46; y < H; y++) {
    const hw = 10 + (y - 46) * 2.4;
    for (let x = Math.floor(24 - hw); x <= 24 + hw; x++) {
      const vest = Math.abs(x - 24) < 9 + (y - 46) * 0.6 && y > 48;
      if (vest) {
        const stain = ((x * 7 + y * 13) % 11 === 0 || (x > 26 && y > 52 && (x + y) % 3 === 0)) ? '#8a7a3a' : y > 53 ? '#bfb48e' : '#d7cfac';
        P(x, y, stain);
      } else P(x, y, css(tone(0.55 - Math.abs(x - 24) * 0.02, x, y)));
    }
  }
  // vest straps + chest hair
  line(15, 47, 18, 55, '#cfc6a0');
  line(33, 47, 30, 55, '#cfc6a0');
  for (const [hx, hy] of [[21, 48], [24, 47], [27, 48], [23, 49], [26, 49]]) P(hx, hy, '#2d2416');
  for (let y = 38; y < 50; y++)
    for (let x = 17; x <= 31; x++) {
      if (inHead(x, y)) continue;
      P(x, y, css(tone(0.3 - Math.abs(x - 24) * 0.03, x, y)));
    }
  // throbbing neck veins
  const vein = '#55603a';
  line(19, 42, 18, 49, vein);
  line(29, 43, 31, 49, vein);
  P(24, 45, css(skin[1]));
  P(24, 46, css(skin[2]));

  // ── ears (left with a ring, right torn) ──
  for (const [cx, torn] of [[9, false], [39, true]] as const) {
    for (let y = 22; y <= 33; y++)
      for (let x = cx - 3; x <= cx + 3; x++) {
        if (((x - cx) / 3) ** 2 + ((y - 27.5) / 5.5) ** 2 > 1) continue;
        if (torn && y >= 24 && y <= 25 && x >= cx + 1) continue;
        P(x, y, css(tone(0.35 + (cx < 24 ? 0.15 : -0.1), x, y)));
      }
    P(cx, 26, css(skin[3]));
    P(cx, 27, css(skin[3]));
    P(cx + (cx < 24 ? 1 : -1), 29, css(skin[3]));
  }
  P(8, 33, '#f2c14e');
  P(9, 34, '#b8862b');
  if (gore) {
    P(41, 24, '#7d0a10');
    P(41, 25, '#a3121a');
  }

  // ── head ──
  for (let y = 4; y < 47; y++)
    for (let x = 6; x < 42; x++) {
      if (!inHead(x, y)) continue;
      P(x, y, css(tone(shadeAt(x, y), x, y)));
    }
  // pores and blotches
  for (const [x, y] of PORES) if (inHead(x, y) && y > 10) P(x, y, css(skin[3]));
  for (const [cx, cy] of [[14, 33], [34, 33]]) {
    for (let y = cy - 2; y <= cy + 2; y++)
      for (let x = cx - 3; x <= cx + 3; x++) if (dither(x, y) < 0.45) P(x, y, '#b5604a');
  }
  // greasy comb-over strands on a bald, lumpy scalp
  for (let i = 0; i < 6; i++) line(12 + i * 3, 9 - (i % 2), 22 + i * 3, 7 + (i % 3), '#2b2213');
  P(14, 12, css(skin[0]));
  P(15, 12, css(skin[0]));
  // stitched scalp scar
  line(28, 8, 35, 17, '#a8665c');
  for (let i = 0; i < 4; i++) {
    const x = 29 + i * 1.8;
    const y = 9 + i * 2.2;
    P(x - 1, y + 1, '#2a1a12');
    P(x + 1, y - 1, '#2a1a12');
  }
  // warts with hairs
  for (const [wx, wy] of [[12, 21], [35, 37]]) {
    P(wx, wy, '#8c6a44');
    P(wx + 1, wy, '#a8835a');
    P(wx, wy + 1, '#6b4e30');
    P(wx + 1, wy + 1, '#8c6a44');
    P(wx + 1, wy - 1, '#1f170c');
  }
  // stubble on the jowls
  for (let y = 35; y < 47; y++)
    for (let x = 11; x < 38; x++) {
      if (!inHead(x, y)) continue;
      if (Math.abs(x - 24) < 7 && y < 43) continue;
      if (dither(x * 3, y * 5) < 0.3) P(x, y, '#3e321c');
    }
  // bruises (persist while hurt)
  if (bruise > 0.05) {
    for (let y = 18; y <= 30; y++)
      for (let x = 26; x <= 37; x++)
        if (((x - 31.5) / 6) ** 2 + ((y - 24) / 6) ** 2 < 1 && dither(x, y) < bruise * 0.85) P(x, y, (x + y) % 3 ? '#5b3a5e' : '#3c2440');
    if (bruise > 0.5) for (let y = 34; y <= 37; y++) for (let x = 11; x <= 15; x++) if (dither(x, y) < bruise - 0.3) P(x, y, '#6a4a6e');
  }
  // weeping pustules
  for (const [px2, py2, big] of [[30, 13, 1], [13, 28, 0], [36, 31, 1], [19, 37, 0], [33, 42, 0]] as const) {
    P(px2 - 1, py2, '#a8463c');
    P(px2 + 1, py2, '#a8463c');
    P(px2, py2 + 1, '#8a3a2c');
    P(px2, py2, big ? '#f4f0b0' : '#e8dc8a');
    if (big) P(px2, py2 - 1, '#c9a24a');
  }
  // a fat vein crawling up the forehead when he strains
  if (ex.brow === 'angry' || ex.brow === 'mad' || ex.mouth === 'scream' || ex.mouth === 'grit') {
    const vc = '#7f8f4c';
    const pulse = Math.sin(t * 9) > 0 ? 1 : 0;
    line(20, 15, 19, 12, vc);
    line(19, 12, 21, 9, vc);
    P(21 + pulse, 8, vc);
    line(20, 13, 18, 11, '#9aab5e');
  }
  // a fresh cut over the brow from a crash
  if (L.cut > 0.05 && gore) {
    line(10, 15, 16, 18, '#7a0d0d');
    if (L.cut > 0.4) line(11, 16, 11, 16 + Math.round(L.cut * 6), '#a3121a');
  }
  // soot from explosions
  if (L.soot > 0.02) {
    for (let y = 4; y < 47; y++)
      for (let x = 6; x < 42; x++) {
        if (!inHead(x, y)) continue;
        const n = (Math.sin(x * 1.7 + y * 0.9) + Math.sin(x * 0.6 - y * 1.3) + 2) / 4; // 0..1 blotches
        if (n * 0.8 + dither(x, y) * 0.35 < L.soot * 0.85) P(x, y, n > 0.5 ? '#1b1712' : '#2c261d');
      }
    // smoke curling off the scalp
    for (let i = 0; i < 3; i++) {
      const sy = 4 - ((t * 10 + i * 7) % 12);
      const sx2 = 18 + i * 6 + Math.sin(t * 3 + i) * 2;
      if (sy > -1) P(sx2, sy + 2, i % 2 ? '#6d6d6d' : '#4a4a4a');
    }
  }

  // ── brows ──
  const browC = '#21180d';
  const browRow = (cx: number, inner: number, outer: number, side: -1 | 1) => {
    for (let i = 0; i < 9; i++) {
      const k = i / 8; // 0 = inner end, 1 = outer end
      const x = cx - side * 4 + side * i;
      const y = 17 + inner + (outer - inner) * k;
      P(x, y, browC);
      P(x, y + 1, browC);
      if (i % 2 === 0) P(x, y - 1, browC);
    }
  };
  const browSet: Record<Brow, [number, number, number, number]> = {
    flat: [0, 0, 0, 0],
    angry: [2, -1, 2, -1],
    up: [-2, 0, -2, 0],
    mad: [2, -1, -2, 1],
  };
  const b = browSet[ex.brow];
  browRow(17, b[0], b[1], -1);
  browRow(31, b[2], b[3], 1);
  for (let x = 22; x <= 26; x++) if (x % 2 === 0) P(x, 18 + Math.max(b[0], b[2]) * 0.5, browC); // unibrow
  if (ex.brow === 'angry' || ex.brow === 'mad') {
    P(23, 20, css(skin[3]));
    P(25, 20, css(skin[3]));
  }

  // ── eyes ──
  const blinking = t < L.blinkEnd;
  const swollen = bruise > 0.55;
  const drawEye = (cx: number, cy: number, mode: Eyes, side: -1 | 1) => {
    // sunken socket + purple bags
    for (let y = cy - 3; y <= cy + 4; y++)
      for (let x = cx - 5; x <= cx + 5; x++) if (((x - cx) / 5.5) ** 2 + ((y - cy - 0.5) / 4) ** 2 < 1) P(x, y, css(skin[2]));
    for (let x = cx - 3; x <= cx + 3; x++) {
      P(x, cy + 3, '#6e4f63');
      if (Math.abs(x - cx) < 2) P(x, cy + 4, '#5b4252');
    }
    if (mode === 'x') {
      for (let i = -2; i <= 2; i++) {
        P(cx + i, cy + i, '#3a0606');
        P(cx + i, cy - i, '#3a0606');
      }
      return;
    }
    if (mode === 'closed') {
      line(cx - 4, cy, cx + 4, cy, '#2a1d10');
      line(cx - 4, cy - 1, cx - 2, cy + 1, '#3b2a16');
      line(cx + 2, cy + 1, cx + 4, cy - 1, '#3b2a16');
      P(cx + side * 5, cy - 1, '#3b2a16');
      P(cx + side * 5, cy + 1, '#3b2a16');
      return;
    }
    const h = mode === 'wide' ? 3 : mode === 'squint' || mode === 'half' ? 1 : 2;
    const rx = mode === 'wide' ? 4 : 3.6;
    for (let y = cy - h; y <= cy + h; y++)
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        if (((x - cx) / (rx + 0.4)) ** 2 + ((y - cy) / (h + 0.5)) ** 2 > 1) continue;
        P(x, y, (x + y) % 5 === 0 ? '#d6c788' : '#e8dda6');
      }
    // bloodshot veins creeping in from the corners
    const veinN = 3 + Math.round((1 - hpK) * 4 + (ex.eyes === 'crazy' ? 3 : 0));
    for (let i = 0; i < Math.min(veinN, VEINS.length); i++) {
      const v = VEINS[i];
      const edge = cx + v.side * Math.floor(rx);
      for (let k = 0; k < v.len; k++) P(edge - v.side * k, cy + (h > 1 ? v.row : 0), '#c0392b');
    }
    if (mode === 'rolled') {
      // pupils rolled back: only the white and a sliver of iris at the top
      for (let x = cx - 1; x <= cx + 1; x++) P(x, cy - h, '#4b6e2e');
    } else {
      const ix = Math.round(cx + ex.gx * (rx - 2));
      const iy = Math.round(cy + ex.gy * Math.max(0, h - 1));
      const small = mode === 'wide';
      if (small) {
        P(ix, iy, '#3d5c24');
        P(ix + 1, iy, '#4b6e2e');
        P(ix, iy, '#000');
      } else {
        for (let y = iy - 1; y <= iy + 1; y++) for (let x = ix - 1; x <= ix + 1; x++) if (Math.abs(y - cy) <= h) P(x, y, '#4b6e2e');
        P(ix, iy, '#050505');
        if (h > 1) P(ix - 1, iy - 1, '#c9e8b0');
      }
    }
    // heavy upper lid, red raw lower rim
    line(cx - 4, cy - h - 1, cx + 4, cy - h - 1, '#2a1d10');
    if (mode === 'half') line(cx - 4, cy - 1, cx + 4, cy - 1, css(skin[2]));
    line(cx - 3, cy + h + 1, cx + 3, cy + h + 1, '#a8463c');
  };
  const leftMode: Eyes = blinking && ex.eyes !== 'x' ? 'closed' : ex.eyes === 'crazy' ? 'wide' : ex.eyes === 'wink' ? 'normal' : ex.eyes;
  let rightMode: Eyes = blinking && ex.eyes !== 'x' ? 'closed' : ex.eyes === 'crazy' ? 'squint' : ex.eyes === 'wink' ? 'closed' : ex.eyes;
  if (swollen && rightMode !== 'x' && rightMode !== 'closed') rightMode = 'squint';
  drawEye(17, 24, leftMode, -1);
  drawEye(31, 24, rightMode, 1);
  if (swollen) for (let x = 27; x <= 35; x++) P(x, 20, '#4a2c4e');

  // ── nose: bulbous, red, broken ──
  for (let y = 24; y <= 29; y++) {
    P(23, y, css(skin[1]));
    P(24, y, css(skin[0]));
    P(25, y, css(skin[2]));
  }
  for (let y = 27; y <= 34; y++)
    for (let x = 19; x <= 29; x++) {
      const d = ((x - 24.3) / 4.6) ** 2 + ((y - 30.5) / 3.6) ** 2;
      if (d > 1) continue;
      const l = 0.7 - (x - 24) * 0.09 - (y - 30) * 0.12;
      P(x, y, l > 0.9 ? '#e4a088' : l > 0.55 ? '#c4705a' : l > 0.25 ? '#a2533f' : '#743428');
    }
  for (const [x, y] of [[21, 30], [27, 29], [25, 32], [22, 32]]) P(x, y, '#8a3a2c');
  P(22, 33, '#1e0c08');
  P(21, 33, '#1e0c08');
  P(26, 33, '#1e0c08');
  P(27, 33, '#1e0c08');
  P(21, 34, '#2a2012');
  P(27, 34, '#2a2012');
  // nosebleed
  if (L.nosebleed > 0 && gore) {
    const len = Math.min(6, Math.round(L.nosebleed * 2));
    for (let i = 0; i <= len; i++) P(21 + (i > 3 ? -1 : 0), 34 + i, i % 2 ? '#7a0b0b' : '#c81414');
    if (len > 2) P(22, 35, '#a3121a');
  }
  // snot from the other nostril when things go bad
  if (L.snot > 0) {
    const len = Math.round(1 + L.snot * 3 + Math.sin(t * 2) * 0.8);
    for (let i = 0; i < len; i++) P(27, 34 + i, i === len - 1 ? '#c8de5a' : '#9bbf3a');
  }

  // ── mouth ──
  const lip = '#7e4049';
  const lipHi = '#a2626a';
  const dark = '#170404';
  const gum = '#b14a5a';
  const tongue = '#c4485a';
  const tongueHi = '#e07c8a';
  const toothCol = (i: number) => {
    if (L.teethOut.includes(i)) return gore ? '#3a0505' : dark;
    if (i === 5) return '#f5c542'; // gold tooth
    return i % 3 === 0 ? '#b59a3a' : i % 4 === 1 ? '#8a6a2a' : '#ddcc72';
  };
  const teethRow = (x0: number, x1: number, y: number, h: number, offset: number) => {
    let i = offset;
    for (let x = x0; x <= x1; x += 2, i++) {
      const c = toothCol(i);
      for (let k = 0; k < h; k++) {
        P(x, y + k, c);
        if (x + 1 <= x1) P(x + 1, y + k, k === h - 1 && c !== dark ? '#5a3a1a' : c);
      }
      if (i === 5 && !L.teethOut.includes(5) && Math.sin(t * 2.5) > 0.85) P(x, y, '#ffffff');
    }
  };
  const drool = (x: number, y: number) => {
    const len = 2 + Math.round((Math.sin(t * 1.7) + 1) * 3.5);
    for (let i = 0; i < len; i++) P(x + (i > 4 ? 1 : 0), y + i, i === len - 1 ? '#f0f5dc' : '#cdd6b0');
  };
  switch (ex.mouth) {
    case 'sneer': {
      line(17, 40, 23, 40, lip);
      line(23, 40, 30, 38, lip);
      box(24, 39, 29, 39, dark);
      teethRow(25, 29, 39, 1, 4);
      line(17, 41, 30, 41, lipHi);
      if (Math.sin(t * 0.7) > 0.4) drool(18, 42);
      break;
    }
    case 'smirk': {
      line(18, 40, 25, 40, lip);
      line(25, 40, 30, 38, lip);
      line(18, 41, 29, 40, lipHi);
      P(31, 37, css(skin[3]));
      break;
    }
    case 'grin':
    case 'laugh':
    case 'tongue': {
      const tall = ex.mouth === 'laugh' ? 6 : 4;
      for (let x = 14; x <= 34; x++) {
        const k = 1 - ((x - 24) / 10.5) ** 2;
        const top = Math.round(38 - k * 1.2);
        const bot = Math.round(38 + k * tall);
        for (let y = top; y <= bot; y++) P(x, y, dark);
        P(x, top - 1, lip);
        P(x, bot + 1, lipHi);
      }
      box(15, 37, 33, 37, gum);
      teethRow(15, 33, 38, 2, 0);
      teethRow(17, 31, 37 + tall - 1, 1, 10);
      if (ex.mouth === 'laugh') {
        box(22, 41, 26, 42, tongue);
        P(24, 40, '#5a0f1a');
      }
      if (ex.mouth === 'tongue') {
        const sway = Math.round(Math.sin(t * 6) * 1.2);
        for (let y = 40; y <= 48; y++) {
          const w = y < 46 ? 2 : 1;
          for (let x = 27 - w + sway; x <= 27 + w + sway; x++) P(x + (y - 40) * 0.25, y, x === 27 + sway ? tongueHi : tongue);
        }
        drool(30 + sway, 48);
      }
      break;
    }
    case 'scream':
    case 'o': {
      const rx = ex.mouth === 'scream' ? 5.5 : 3;
      const ry = ex.mouth === 'scream' ? 5 : 3;
      const cy = ex.mouth === 'scream' ? 41 : 40;
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++)
        for (let x = Math.floor(24 - rx - 1); x <= 24 + rx + 1; x++) {
          const d = ((x - 24) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (d <= 1) P(x, y, dark);
          else if (d <= 1.45) P(x, y, y < cy ? lip : lipHi);
        }
      if (ex.mouth === 'scream') {
        teethRow(20, 28, cy - ry + 1, 1, 2);
        teethRow(20, 28, cy + ry - 1, 1, 12);
        box(22, cy + 1, 26, cy + 2, tongue);
        P(24, cy - 2, '#7a1020'); // uvula
        line(17, cy - 2, 15, cy - 4, css(skin[3]));
        line(31, cy - 2, 33, cy - 4, css(skin[3]));
      }
      break;
    }
    case 'grit': {
      box(16, 38, 32, 41, dark);
      box(16, 37, 32, 37, gum);
      teethRow(16, 32, 38, 2, 0);
      teethRow(16, 32, 40, 2, 9);
      line(15, 36, 33, 36, lip);
      line(15, 42, 33, 42, lipHi);
      if (Math.sin(t * 13) > 0.6) P(33 + Math.round(Math.sin(t * 5)), 39, '#dfe8c8'); // spit
      break;
    }
    case 'lick': {
      line(17, 40, 31, 40, lip);
      line(17, 41, 31, 41, lipHi);
      const tx = Math.round(24 + Math.sin(t * 5) * 5);
      box(tx - 2, 38, tx + 2, 40, tongue);
      P(tx, 38, tongueHi);
      P(tx - 1, 39, tongueHi);
      break;
    }
    case 'slack':
    case 'dead': {
      for (let x = 18; x <= 30; x++) {
        const k = 1 - ((x - 24) / 6.5) ** 2;
        const bot = Math.round(40 + k * 4);
        for (let y = 39; y <= bot; y++) P(x, y, dark);
        P(x, 38, lip);
        P(x, bot + 1, lipHi);
      }
      teethRow(19, 29, 39, 1, 3);
      if (ex.mouth === 'dead') {
        for (let y = 42; y <= 50; y++) for (let x = 22; x <= 26; x++) P(x + (y > 46 ? 1 : 0), y, x === 24 ? tongueHi : '#9a6a7a');
      } else drool(27, 45);
      break;
    }
  }

  // ── blood: fresh splatter with drips, dried stains, a chunk of someone ──
  if (gore) {
    const fresh = Math.round(L.blood * SPLATS.length * gore);
    const dried = Math.round(L.stain * 18 * gore);
    for (let i = 0; i < SPLATS.length; i++) {
      const s = SPLATS[i];
      const isFresh = i < fresh;
      const isDried = !isFresh && i < fresh + dried;
      if (!isFresh && !isDried) continue;
      const c1 = isFresh ? (s.shade > 0.5 ? '#b3121a' : '#d01b22') : '#5a1a12';
      const c2 = isFresh ? '#7d0a10' : '#43130d';
      if (!inHead(s.x, s.y) && s.y < 46) continue;
      P(s.x, s.y, c1);
      if (s.r >= 1) {
        P(s.x + 1, s.y, c1);
        P(s.x, s.y + 1, c2);
      }
      if (s.r >= 2) {
        P(s.x - 1, s.y, c2);
        P(s.x, s.y - 1, c1);
        P(s.x + 1, s.y + 1, c2);
      }
      if (isFresh && s.drip) {
        const n = Math.min(s.drip, Math.round(L.blood * 10));
        for (let k = 1; k <= n; k++) P(s.x, s.y + k + 1, k === n ? '#e0262e' : c2);
      }
    }
    if (L.flesh > 0) {
      P(34, 30, '#d98a8a');
      P(35, 30, '#c26a6a');
      P(34, 31, '#a03a3a');
      P(35, 31, '#e8b0a0');
      P(35, 32, '#7a1a1a');
    }
  }

  // ── sweat ──
  if (ex.sweat || hpK < 0.3) {
    for (let i = 0; i < 2; i++) {
      const yy = 12 + ((t * 9 + i * 11) % 22);
      const xx = i ? 37 : 10;
      P(xx, yy, '#cfe8ff');
      P(xx, yy + 1, '#ffffff');
    }
    P(20, 12, '#f4f0d0');
    P(27, 11, '#f4f0d0');
  }

  // ── a dirty finger rooting in the nostril ──
  if (ex.finger) {
    // a fat, hairy finger shoved up the right nostril, wiggling
    const reach = Math.round(Math.sin(t * 4) * 1.2);
    const tipX = 27;
    const tipY = 33 + reach;
    const pts: [number, number][] = [];
    for (let i = 0; i <= 22; i++) pts.push([40 - (40 - tipX) * (i / 22), 56 - (56 - tipY) * (i / 22)]);
    for (const [x, y] of pts) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5) P(x + dx, y + dy, '#2a1f0e');
    for (const [x, y] of pts)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if (dx * dx + dy * dy <= 2) P(x + dx, y + dy, css(dx + dy < 0 ? skin[0] : dx + dy > 0 ? skin[2] : skin[1]));
    // knuckle wrinkles, hairs, a black-rimmed nail half inside the nose
    for (const k of [7, 13]) {
      const [x, y] = pts[k];
      P(x - 1, y, css(skin[3]));
      P(x, y, css(skin[3]));
      P(x + 1, y - 1, '#1f170c');
    }
    P(tipX - 1, tipY + 1, '#d9cf9a');
    P(tipX, tipY + 1, '#cdbb7a');
    P(tipX, tipY + 2, '#1b1208');
    P(tipX - 1, tipY + 2, '#1b1208');
    if (Math.sin(t * 4) > 0.5) P(tipX + 1, tipY + 3, '#9bbf3a'); // what he dug out
  }

  // ── flies when he is rotting ──
  if (hpK < 0.35 || dead) {
    for (let i = 0; i < 3; i++) {
      const a = t * (2.2 + i * 0.7) + i * 2.1;
      const fx = 24 + Math.cos(a) * (14 + i * 2) + Math.sin(t * 11 + i) * 1.2;
      const fy = 20 + Math.sin(a * 1.3) * (10 + i * 3);
      ctx.fillStyle = '#050505';
      ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
      ctx.fillStyle = Math.sin(t * 40 + i) > 0 ? '#9aa3ad' : '#5d636a';
      ctx.fillRect(Math.round(fx) + 1, Math.round(fy) - 1, 1, 1);
    }
  }

  // frame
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
