// Procedural canvas texture factory — every surface that is not a Poly Haven photo scan is painted here.
// Realistic mode paints high-resolution, linearly-filtered + mip-mapped textures (no pixel artifacts).
// Pixel mode paints low-resolution art and samples it with NearestFilter for crisp retro pixels.
import * as THREE from 'three';
import { BLOCK_SIZE, HALF_ROAD } from './worldGen';

export type TexStyle = 'realistic' | 'pixel';

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

let maxAniso = 8;
export function setMaxAnisotropy(v: number) {
  maxAniso = Math.max(1, Math.min(16, v));
}

export function toTexture(c: HTMLCanvasElement, style: TexStyle, srgb = true, wrap = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  if (style === 'pixel') {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapLinearFilter;
    t.anisotropy = 1;
  } else {
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = maxAniso;
  }
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// ─────────────────────────────────────────────────────────────────────────────
// FACADES: one texture tile = 4 bays × 4 floors  (FACADE_TILE_W × FACADE_TILE_H world units)
// ─────────────────────────────────────────────────────────────────────────────
export const FACADE_TILE_W = 64;
export const FACADE_TILE_H = 72;
export const STOREFRONT_H = 22;

export type FacadeKind = 'glass' | 'office' | 'brick' | 'apartment' | 'neon' | 'warehouse' | 'storefront';

export interface FacadeSet {
  map: THREE.Texture;
  emissiveMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const facadeCache = new Map<string, FacadeSet>();
let brickImage: CanvasImageSource | null = null;
let concreteImage: CanvasImageSource | null = null;
let metalImage: CanvasImageSource | null = null;

/** Feed photo-scanned Poly Haven diffuse images so realistic facades are painted on real brick/concrete. */
export function setFacadeBaseImages(brick: unknown, concrete: unknown, metal: unknown) {
  brickImage = (brick as CanvasImageSource) ?? null;
  concreteImage = (concrete as CanvasImageSource) ?? null;
  metalImage = (metal as CanvasImageSource) ?? null;
  // Facades depend on these photos → invalidate realistic cache.
  for (const key of [...facadeCache.keys()]) if (key.startsWith('realistic')) facadeCache.delete(key);
}

function tileImage(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource | null,
  w: number,
  h: number,
  tilePx: number,
  tint: string,
  tintAlpha: number
): boolean {
  if (!img) return false;
  for (let y = 0; y < h; y += tilePx) {
    for (let x = 0; x < w; x += tilePx) {
      ctx.drawImage(img, x, y, tilePx, tilePx);
    }
  }
  ctx.globalAlpha = tintAlpha;
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  return true;
}

function noiseFill(ctx: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, amount: number, size: number) {
  for (let i = 0; i < (w * h) / (size * size * 6); i++) {
    const v = Math.floor(rnd() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${amount * rnd()})`;
    ctx.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), size, size);
  }
}

const WARM_LIGHTS = ['#ffd59a', '#ffe3b3', '#ffc477', '#fff1cf'];
const COOL_LIGHTS = ['#cfe8ff', '#e6f2ff', '#b9dcff'];
const TV_LIGHTS = ['#7aa6ff', '#9b8cff'];

export function getFacade(kind: FacadeKind, style: TexStyle, variant = 0): FacadeSet {
  const key = `${style}_${kind}_${variant}`;
  const cached = facadeCache.get(key);
  if (cached) return cached;

  const pixel = style === 'pixel';
  const W = pixel ? 128 : 512;
  const H = kind === 'storefront' ? (pixel ? 48 : 176) : pixel ? 144 : 576;
  const [cm, c] = canvas(W, H);
  const [ce, e] = canvas(W, H);
  const [cr, r] = canvas(W, H);
  const rnd = mulberry32(1337 + kind.length * 97 + variant * 7919);
  const bays = 4;
  const floors = kind === 'storefront' ? 1 : 4;
  const bw = W / bays;
  const fh = H / floors;
  const px = (v: number) => Math.max(1, Math.round((v * W) / 512));

  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);

  const litWindow = (x: number, y: number, w: number, h: number, chance: number) => {
    if (rnd() > chance) return;
    const pal = rnd() < 0.7 ? WARM_LIGHTS : rnd() < 0.75 ? COOL_LIGHTS : TV_LIGHTS;
    const col = pal[Math.floor(rnd() * pal.length)];
    const g = e.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, col);
    g.addColorStop(1, shade(col, -0.35));
    e.fillStyle = g;
    e.fillRect(x, y, w, h);
    // Blinds / curtains silhouette
    if (rnd() < 0.45) {
      e.fillStyle = 'rgba(0,0,0,0.55)';
      const bh = h * (0.2 + rnd() * 0.5);
      e.fillRect(x, y, w, bh);
    }
    if (rnd() < 0.25) {
      e.fillStyle = 'rgba(0,0,0,0.6)';
      e.fillRect(x + w * (0.2 + rnd() * 0.5), y + h * 0.45, w * 0.18, h * 0.55);
    }
  };

  if (kind === 'glass' || kind === 'neon') {
    const isNeon = kind === 'neon';
    const base = isNeon ? ['#12101f', '#1a1430'] : variant % 2 === 0 ? ['#1d3347', '#2b4a63'] : ['#24313b', '#3d5566'];
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, base[0]);
    g.addColorStop(0.55, base[1]);
    g.addColorStop(1, base[0]);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // Sky reflection streaks on glass
    if (!pixel) {
      for (let i = 0; i < 6; i++) {
        const sx = rnd() * W;
        const rg = c.createLinearGradient(sx, 0, sx + W * 0.25, H);
        rg.addColorStop(0, 'rgba(255,255,255,0)');
        rg.addColorStop(0.5, `rgba(190,220,255,${0.05 + rnd() * 0.08})`);
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, W, H);
      }
    }
    r.fillStyle = '#141414';
    r.fillRect(0, 0, W, H);
    for (let f = 0; f < floors; f++) {
      const y0 = f * fh;
      // Spandrel (opaque band between floors)
      c.fillStyle = isNeon ? '#07060d' : '#16222c';
      c.fillRect(0, y0 + fh * 0.78, W, fh * 0.22);
      r.fillStyle = '#707070';
      r.fillRect(0, y0 + fh * 0.78, W, fh * 0.22);
      for (let b = 0; b < bays; b++) {
        const x0 = b * bw;
        for (let s = 0; s < 2; s++) {
          litWindow(x0 + px(3) + (s * bw) / 2, y0 + px(4), bw / 2 - px(6), fh * 0.72, isNeon ? 0.42 : 0.5);
        }
      }
    }
    // Mullions
    c.fillStyle = isNeon ? '#2a2540' : '#8e9aa5';
    r.fillStyle = '#5a5a5a';
    for (let x = 0; x <= W; x += bw / 2) {
      c.fillRect(x - px(2), 0, px(4), H);
      r.fillRect(x - px(2), 0, px(4), H);
    }
    if (isNeon) {
      // Vertical neon tubes painted into the emissive channel
      const neonCols = ['#ff2bd6', '#22e1ff', '#a855f7', '#ff4d6d'];
      const col = neonCols[variant % neonCols.length];
      for (const x of [px(2), W - px(6)]) {
        c.fillStyle = col;
        c.fillRect(x, 0, px(4), H);
        e.fillStyle = col;
        e.fillRect(x, 0, px(4), H);
      }
    }
  } else if (kind === 'office') {
    const hasPhoto = !pixel && tileImage(c, concreteImage, W, H, 256, variant % 2 ? '#c9c2b3' : '#a7b0b8', 0.45);
    if (!hasPhoto) {
      c.fillStyle = variant % 2 ? '#bdb6a7' : '#9aa4ad';
      c.fillRect(0, 0, W, H);
      noiseFill(c, W, H, rnd, 0.08, px(2));
    }
    r.fillStyle = '#d8d8d8';
    r.fillRect(0, 0, W, H);
    for (let f = 0; f < floors; f++) {
      const y0 = f * fh;
      // Horizontal ribbon windows
      const wy = y0 + fh * 0.18;
      const wh = fh * 0.5;
      c.fillStyle = '#1b2733';
      c.fillRect(0, wy, W, wh);
      const gg = c.createLinearGradient(0, wy, 0, wy + wh);
      gg.addColorStop(0, 'rgba(160,190,220,0.45)');
      gg.addColorStop(1, 'rgba(20,30,40,0.1)');
      c.fillStyle = gg;
      c.fillRect(0, wy, W, wh);
      r.fillStyle = '#1a1a1a';
      r.fillRect(0, wy, W, wh);
      for (let b = 0; b < bays * 2; b++) litWindow(b * (bw / 2) + px(2), wy + px(2), bw / 2 - px(4), wh - px(4), 0.45);
      c.fillStyle = 'rgba(40,40,40,0.9)';
      for (let x = 0; x <= W; x += bw / 2) c.fillRect(x - px(1), wy, px(2), wh);
      // Ledge shadow
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(0, wy + wh, W, px(4));
    }
  } else if (kind === 'brick' || kind === 'apartment') {
    const isBrick = kind === 'brick';
    const tint = isBrick ? (variant % 2 ? '#8a3b2a' : '#9c5236') : variant % 2 ? '#d9c7a3' : '#c9a98a';
    const hasPhoto = !pixel && tileImage(c, isBrick ? brickImage : concreteImage, W, H, isBrick ? 128 : 256, tint, isBrick ? 0.25 : 0.55);
    if (!hasPhoto) {
      c.fillStyle = tint;
      c.fillRect(0, 0, W, H);
      if (isBrick) {
        c.fillStyle = 'rgba(0,0,0,0.18)';
        const bh = px(6);
        for (let y = 0; y < H; y += bh) {
          c.fillRect(0, y, W, Math.max(1, px(1)));
          const off = (y / bh) % 2 ? px(8) : 0;
          for (let x = off; x < W; x += px(16)) c.fillRect(x, y, Math.max(1, px(1)), bh);
        }
      } else noiseFill(c, W, H, rnd, 0.1, px(2));
    }
    r.fillStyle = '#e0e0e0';
    r.fillRect(0, 0, W, H);
    // Floor cornice lines
    c.fillStyle = 'rgba(255,255,255,0.18)';
    for (let f = 0; f < floors; f++) c.fillRect(0, f * fh, W, px(3));
    for (let f = 0; f < floors; f++) {
      for (let b = 0; b < bays; b++) {
        const wx = b * bw + bw * 0.24;
        const wy = f * fh + fh * 0.2;
        const ww = bw * 0.52;
        const wh = fh * 0.58;
        // Lintel + sill
        c.fillStyle = isBrick ? '#d6cfc2' : '#efe6d6';
        c.fillRect(wx - px(4), wy - px(5), ww + px(8), px(5));
        c.fillRect(wx - px(5), wy + wh, ww + px(10), px(5));
        // Frame + glass
        c.fillStyle = '#f2efe8';
        c.fillRect(wx - px(2), wy - px(1), ww + px(4), wh + px(2));
        const gg = c.createLinearGradient(wx, wy, wx + ww, wy + wh);
        gg.addColorStop(0, '#2a3946');
        gg.addColorStop(0.5, '#3f5466');
        gg.addColorStop(1, '#1b2630');
        c.fillStyle = gg;
        c.fillRect(wx, wy, ww, wh);
        c.fillStyle = '#f2efe8';
        c.fillRect(wx + ww / 2 - px(1), wy, px(2), wh);
        c.fillRect(wx, wy + wh * 0.4, ww, px(2));
        r.fillStyle = '#202020';
        r.fillRect(wx, wy, ww, wh);
        litWindow(wx, wy, ww, wh, 0.48);
        e.fillStyle = '#000';
        e.fillRect(wx + ww / 2 - px(1), wy, px(2), wh);
        // Shutters on apartments
        if (!isBrick && (b + f + variant) % 3 === 0) {
          c.fillStyle = variant % 2 ? '#2f6b4f' : '#7a4a2a';
          c.fillRect(wx - px(12), wy, px(9), wh);
          c.fillRect(wx + ww + px(3), wy, px(9), wh);
        }
        // AC unit / flower box
        if ((b * 3 + f + variant) % 5 === 0) {
          c.fillStyle = '#d4d8dc';
          c.fillRect(wx + ww * 0.15, wy + wh + px(6), ww * 0.45, px(14));
          c.fillStyle = '#8f969c';
          c.fillRect(wx + ww * 0.2, wy + wh + px(9), ww * 0.35, px(2));
        } else if ((b + f * 2) % 4 === 1) {
          c.fillStyle = '#5b3a24';
          c.fillRect(wx - px(2), wy + wh + px(4), ww + px(4), px(7));
          c.fillStyle = '#d94a6b';
          for (let k = 0; k < 6; k++) c.fillRect(wx + (k * ww) / 6, wy + wh + px(1), px(4), px(4));
        }
      }
    }
  } else if (kind === 'warehouse') {
    const hasPhoto = !pixel && tileImage(c, metalImage, W, H, 256, variant % 2 ? '#5f6b73' : '#76695a', 0.35);
    if (!hasPhoto) {
      c.fillStyle = variant % 2 ? '#5f6b73' : '#76695a';
      c.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += px(8)) {
        c.fillStyle = 'rgba(0,0,0,0.22)';
        c.fillRect(x, 0, px(3), H);
        c.fillStyle = 'rgba(255,255,255,0.08)';
        c.fillRect(x + px(4), 0, px(2), H);
      }
    }
    r.fillStyle = '#9a9a9a';
    r.fillRect(0, 0, W, H);
    // Clerestory window strip
    for (let b = 0; b < bays; b++) {
      const wx = b * bw + bw * 0.12;
      const wy = fh * 0.3;
      c.fillStyle = '#1d2a33';
      c.fillRect(wx, wy, bw * 0.76, fh * 0.35);
      litWindow(wx, wy, bw * 0.76, fh * 0.35, 0.35);
    }
    // Rust streaks
    for (let i = 0; i < 14; i++) {
      c.fillStyle = `rgba(120,60,20,${0.08 + rnd() * 0.12})`;
      c.fillRect(rnd() * W, rnd() * H * 0.5, px(3), H * (0.2 + rnd() * 0.5));
    }
  } else {
    // Storefront podium: 4 shop bays with lit display windows + sign band
    c.fillStyle = '#1f232a';
    c.fillRect(0, 0, W, H);
    r.fillStyle = '#909090';
    r.fillRect(0, 0, W, H);
    const signCols = ['#e63946', '#2a9d8f', '#f4a261', '#3a86ff', '#8338ec', '#ffbe0b'];
    for (let b = 0; b < bays; b++) {
      const x0 = b * bw;
      const sc = signCols[Math.floor(rnd() * signCols.length)];
      // Sign band
      c.fillStyle = sc;
      c.fillRect(x0 + px(4), H * 0.04, bw - px(8), H * 0.18);
      e.fillStyle = shade(sc, 0.1);
      e.fillRect(x0 + px(4), H * 0.04, bw - px(8), H * 0.18);
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (let k = 0; k < 4; k++) c.fillRect(x0 + bw * 0.2 + k * bw * 0.16, H * 0.09, bw * 0.1, H * 0.08);
      // Display window
      const wy = H * 0.3;
      const wh = H * 0.62;
      const door = b % 2 === 0;
      const ww = door ? bw * 0.58 : bw - px(14);
      const g = c.createLinearGradient(0, wy, 0, wy + wh);
      g.addColorStop(0, '#2c3c48');
      g.addColorStop(1, '#121a20');
      c.fillStyle = g;
      c.fillRect(x0 + px(7), wy, ww, wh);
      r.fillStyle = '#151515';
      r.fillRect(x0 + px(7), wy, ww, wh);
      const lit = rnd() < 0.85;
      if (lit) {
        const lg = e.createLinearGradient(0, wy, 0, wy + wh);
        lg.addColorStop(0, '#fff2d6');
        lg.addColorStop(1, '#c98d4a');
        e.fillStyle = lg;
        e.fillRect(x0 + px(7), wy, ww, wh);
        // Goods silhouettes
        e.fillStyle = 'rgba(0,0,0,0.45)';
        for (let k = 0; k < 5; k++) e.fillRect(x0 + px(10) + k * (ww / 5), wy + wh * (0.45 + rnd() * 0.3), ww / 8, wh * 0.4);
      }
      if (door) {
        c.fillStyle = '#3d2a1e';
        c.fillRect(x0 + bw * 0.68, wy, bw * 0.24, wh + H * 0.08);
        c.fillStyle = '#c9a227';
        c.fillRect(x0 + bw * 0.71, wy + wh * 0.5, px(3), px(3));
      }
      // Pilaster
      c.fillStyle = '#3b4048';
      c.fillRect(x0, 0, px(6), H);
    }
  }

  const set: FacadeSet = {
    map: toTexture(cm, style),
    emissiveMap: toTexture(ce, style),
    roughnessMap: toTexture(cr, style, false),
  };
  facadeCache.set(key, set);
  return set;
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const rr = (n >> 16) & 255;
  const gg = (n >> 8) & 255;
  const bb = n & 255;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f(rr)},${f(gg)},${f(bb)})`;
}

// ─────────────────────────────────────────────────────────────────────────────
// NEON SIGNS / BILLBOARDS
// ─────────────────────────────────────────────────────────────────────────────
export const SIGN_WORDS = ['OTEL', 'KEBAP 24', 'BAR', 'SİNEMA', 'DİSKO', 'PİZZA', 'KUMARHANE', 'MARKET', 'SUSHİ', 'GARAJ', 'NEON', 'KULÜP', 'DÖNER', 'ECZANE'];
export const SIGN_COLORS = ['#ff2bd6', '#22e1ff', '#ffd23f', '#ff4d6d', '#7cff6b', '#a855f7', '#ff8c1a'];
const signCache = new Map<string, THREE.Texture>();

export function getSignTexture(word: string, color: string, style: TexStyle): THREE.Texture {
  const key = `${style}_${word}_${color}`;
  const cached = signCache.get(key);
  if (cached) return cached;
  const pixel = style === 'pixel';
  const W = pixel ? 128 : 512;
  const H = pixel ? 32 : 128;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#07070c';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = color;
  ctx.lineWidth = pixel ? 2 : 6;
  ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, W - ctx.lineWidth * 2, H - ctx.lineWidth * 2);
  ctx.font = `800 ${pixel ? 18 : 74}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!pixel) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 22;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(word, W / 2, H / 2 + (pixel ? 1 : 4), W * 0.9);
  ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  const t = toTexture(c, style, true, false);
  signCache.set(key, t);
  return t;
}

// ─────────────────────────────────────────────────────────────────────────────
// ROAD MARKINGS (transparent overlay for one city cell, shared by every cell)
// ─────────────────────────────────────────────────────────────────────────────
const markingCache = new Map<TexStyle, THREE.Texture>();

export function getRoadMarkingTexture(style: TexStyle): THREE.Texture {
  const cached = markingCache.get(style);
  if (cached) return cached;
  const pixel = style === 'pixel';
  const S = pixel ? 512 : 2048;
  const k = S / BLOCK_SIZE; // px per world unit
  const [c, ctx] = canvas(S, S);
  const rnd = mulberry32(42);
  const road = HALF_ROAD * k;
  const u = (v: number) => v * k;

  // Tire-wear lanes + subtle oil stains (alpha-darkening only)
  if (!pixel) {
    for (let i = 0; i < 160; i++) {
      const onX = rnd() < 0.5;
      const along = road + rnd() * (S - road * 2);
      const across = rnd() * road;
      const side = rnd() < 0.5 ? across : S - across;
      const rad = u(3 + rnd() * 9);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
      g.addColorStop(0, `rgba(5,6,8,${0.18 + rnd() * 0.22})`);
      g.addColorStop(1, 'rgba(5,6,8,0)');
      ctx.save();
      ctx.translate(onX ? along : side, onX ? side : along);
      ctx.scale(1, 0.6 + rnd());
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Wheel-path darkening per lane (3 wide drift lanes per direction across HALF_ROAD = 100)
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    for (const lane of [17, 50, 82]) {
      for (const off of [-6, 6]) {
        const p = u(lane + off);
        ctx.fillRect(road, p - u(2.0), S - road * 2, u(4.0));
        ctx.fillRect(road, S - p - u(2.0), S - road * 2, u(4.0));
        ctx.fillRect(p - u(2.0), road, u(4.0), S - road * 2);
        ctx.fillRect(S - p - u(2.0), road, u(4.0), S - road * 2);
      }
    }
  }

  const paint = (col: string, alpha = 0.92) => {
    ctx.fillStyle = col;
    ctx.globalAlpha = alpha;
  };

  // Double-yellow centre line (each cell paints its half at the cell edge)
  paint('#f2c230');
  const yw = Math.max(1, u(1.5));
  const yo = u(1.2);
  ctx.fillRect(road, yo, S - road * 2, yw); // top edge
  ctx.fillRect(road, S - yo - yw, S - road * 2, yw); // bottom edge
  ctx.fillRect(yo, road, yw, S - road * 2); // left edge
  ctx.fillRect(S - yo - yw, road, yw, S - road * 2); // right edge

  // White lane dashes (3 wide lanes per direction across HALF_ROAD = 100)
  paint('#eef1f4');
  const dash = u(18);
  const gap = u(16);
  const lw = Math.max(1, u(1.2));
  for (const lane of [33.5, 67]) {
    const p = u(lane);
    for (let a = road + u(26); a < S - road - u(26); a += dash + gap) {
      const len = Math.min(dash, S - road - u(26) - a);
      ctx.fillRect(a, p - lw / 2, len, lw);
      ctx.fillRect(a, S - p - lw / 2, len, lw);
      ctx.fillRect(p - lw / 2, a, lw, len);
      ctx.fillRect(S - p - lw / 2, a, lw, len);
    }
  }
  // Solid road edge line next to the kerb
  const ep = u(HALF_ROAD - 3);
  ctx.fillRect(road, ep, S - road * 2, lw);
  ctx.fillRect(road, S - ep - lw, S - road * 2, lw);
  ctx.fillRect(ep, road, lw, S - road * 2);
  ctx.fillRect(S - ep - lw, road, lw, S - road * 2);

  // Zebra crosswalks + stop bars on all 4 approaches of every corner
  const zebraLen = u(18);
  const stripeW = u(3.2);
  const stripeGap = u(3.2);
  const drawZebra = (horizontalRoad: boolean, at: number, flip: boolean) => {
    // horizontalRoad = road runs along X at top/bottom band; crosswalk spans across the band
    for (let s = u(2); s < road - u(2); s += stripeW + stripeGap) {
      const across = flip ? S - s - stripeW : s;
      if (horizontalRoad) ctx.fillRect(at, across, zebraLen, stripeW);
      else ctx.fillRect(across, at, stripeW, zebraLen);
    }
  };
  paint('#f4f6f8', 0.9);
  drawZebra(true, road + u(3), false);
  drawZebra(true, S - road - u(3) - zebraLen, false);
  drawZebra(true, road + u(3), true);
  drawZebra(true, S - road - u(3) - zebraLen, true);
  drawZebra(false, road + u(3), false);
  drawZebra(false, S - road - u(3) - zebraLen, false);
  drawZebra(false, road + u(3), true);
  drawZebra(false, S - road - u(3) - zebraLen, true);
  // Stop bars
  const sb = u(2.2);
  // (traffic drives on the right: +X in the top band, -X bottom, +Y left band, -Y right band)
  ctx.fillRect(S - road - u(3) - zebraLen - u(4) - sb, u(2.5), sb, road - u(4));
  ctx.fillRect(road + u(3) + zebraLen + u(4), S - road + u(1.5), sb, road - u(4));
  ctx.fillRect(u(2.5), S - road - u(3) - zebraLen - u(4) - sb, road - u(4), sb);
  ctx.fillRect(S - road + u(1.5), road + u(3) + zebraLen + u(4), road - u(4), sb);

  // Turn arrows painted in lanes approaching the intersection
  if (!pixel) {
    const arrow = (x: number, y: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, -u(7));
      ctx.lineTo(u(3), -u(2));
      ctx.lineTo(u(1), -u(2));
      ctx.lineTo(u(1), u(7));
      ctx.lineTo(-u(1), u(7));
      ctx.lineTo(-u(1), -u(2));
      ctx.lineTo(-u(3), -u(2));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    for (const lane of [17, 50, 82]) {
      arrow(S - road - u(54), u(lane), Math.PI / 2);
      arrow(road + u(54), S - u(lane), -Math.PI / 2);
      arrow(u(lane), S - road - u(54), Math.PI);
      arrow(S - u(lane), road + u(54), 0);
    }
  }
  ctx.globalAlpha = 1;

  // Manhole covers
  if (!pixel) {
    for (const [mx, my] of [
      [S * 0.3, u(40)],
      [S * 0.7, S - u(40)],
      [u(40), S * 0.62],
      [S - u(40), S * 0.38],
    ]) {
      ctx.fillStyle = 'rgba(30,30,32,0.85)';
      ctx.beginPath();
      ctx.arc(mx, my, u(3.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,90,95,0.8)';
      ctx.lineWidth = u(0.4);
      for (let rr = 1; rr < 3.2; rr += 0.8) {
        ctx.beginPath();
        ctx.arc(mx, my, u(rr), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  const t = toTexture(c, style, true, false);
  markingCache.set(style, t);
  return t;
}

// ─────────────────────────────────────────────────────────────────────────────
// PIXEL-MODE GROUND TILES (hand-painted pixel art, crisp NearestFilter)
// ─────────────────────────────────────────────────────────────────────────────
const pixelGroundCache = new Map<string, THREE.Texture>();
export function getPixelSurfaceTexture(kind: 'asphalt' | 'sidewalk' | 'grass' | 'cobble' | 'tiles' | 'industrial'): THREE.Texture {
  const cached = pixelGroundCache.get(kind);
  if (cached) return cached;
  const S = 32;
  const [c, ctx] = canvas(S, S);
  const rnd = mulberry32(kind.length * 31 + 7);
  const base: Record<string, string[]> = {
    asphalt: ['#2a2f38', '#252a33', '#30353f', '#22262e'],
    sidewalk: ['#8f98a6', '#848d9b', '#98a1ae', '#7b8492'],
    grass: ['#3d7a3a', '#356d33', '#448543', '#2f6430'],
    cobble: ['#9a8a72', '#8a7a63', '#a8977d', '#7d6e58'],
    tiles: ['#5b6678', '#525d6f', '#647084', '#4a5466'],
    industrial: ['#4a4f57', '#43484f', '#50565e', '#3c4148'],
  };
  const pal = base[kind];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      ctx.fillStyle = pal[Math.floor(rnd() * rnd() * pal.length)];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  if (kind === 'sidewalk' || kind === 'tiles') {
    for (let i = 0; i < S; i += 8) {
      ctx.fillRect(i, 0, 1, S);
      ctx.fillRect(0, i, S, 1);
    }
  } else if (kind === 'cobble') {
    for (let y = 0; y < S; y += 4) {
      ctx.fillRect(0, y, S, 1);
      for (let x = (y / 4) % 2 ? 3 : 0; x < S; x += 6) ctx.fillRect(x, y, 1, 4);
    }
  }
  const t = toTexture(c, 'pixel');
  pixelGroundCache.set(kind, t);
  return t;
}

// ─────────────────────────────────────────────────────────────────────────────
// SPRITES & DECALS
// ─────────────────────────────────────────────────────────────────────────────
const spriteCache = new Map<string, THREE.Texture>();

function cachedSprite(key: string, draw: () => HTMLCanvasElement, srgb = true): THREE.Texture {
  const cached = spriteCache.get(key);
  if (cached) return cached;
  const t = new THREE.CanvasTexture(draw());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  spriteCache.set(key, t);
  return t;
}

/** Soft particle sprite (white, alpha-gradient). */
export function getSoftParticleTexture(): THREE.Texture {
  return cachedSprite('soft', () => {
    const [c, ctx] = canvas(64, 64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return c;
  });
}

/** Puffy smoke sprite with noisy edges. */
export function getSmokeTexture(): THREE.Texture {
  return cachedSprite('smoke', () => {
    const [c, ctx] = canvas(128, 128);
    const rnd = mulberry32(9);
    for (let i = 0; i < 26; i++) {
      const x = 64 + (rnd() - 0.5) * 50;
      const y = 64 + (rnd() - 0.5) * 50;
      const rr = 18 + rnd() * 26;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    return c;
  });
}

export function getSkidTexture(): THREE.Texture {
  return cachedSprite('skid', () => {
    const [c, ctx] = canvas(64, 32);
    const g = ctx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 32);
    // Tread grain
    ctx.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < 64; x += 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x, 0, 1, 32);
    }
    return c;
  });
}

export function getSplatTexture(): THREE.Texture {
  return cachedSprite('splat', () => {
    const [c, ctx] = canvas(128, 128);
    const rnd = mulberry32(77);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 64, 26, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 22; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 20 + rnd() * 38;
      const rr = 3 + rnd() * 10 * (1 - d / 70);
      ctx.beginPath();
      ctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, Math.max(1.5, rr), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(64 + Math.cos(a) * 12, 64 + Math.sin(a) * 12, Math.cos(a) * (d - 12), 2);
    }
    return c;
  });
}

export function getScorchTexture(): THREE.Texture {
  return cachedSprite('scorch', () => {
    const [c, ctx] = canvas(128, 128);
    const rnd = mulberry32(31);
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.5})`;
      const a = rnd() * Math.PI * 2;
      const d = 30 + rnd() * 34;
      ctx.beginPath();
      ctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + rnd() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  });
}

/** Warm radial light pool painted on the ground under street lamps / headlights. */
export function getLightPoolTexture(): THREE.Texture {
  return cachedSprite('pool', () => {
    const [c, ctx] = canvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return c;
  });
}

/** Volumetric beam gradient: bright at the apex (v=1) and fading to the base. */
export function getBeamTexture(): THREE.Texture {
  return cachedSprite('beam', () => {
    const [c, ctx] = canvas(32, 128);
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.25)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 128);
    const hg = ctx.createLinearGradient(0, 0, 32, 0);
    hg.addColorStop(0, 'rgba(0,0,0,1)');
    hg.addColorStop(0.5, 'rgba(0,0,0,0)');
    hg.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, 32, 128);
    return c;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SKY DOMES (equirectangular canvases)
// ─────────────────────────────────────────────────────────────────────────────
export type SkyKind = 'night' | 'rain' | 'fog' | 'sunset';

export function paintSkyCanvas(kind: SkyKind, style: TexStyle): HTMLCanvasElement {
  const pixel = style === 'pixel';
  const W = pixel ? 512 : 2048;
  const H = pixel ? 256 : 1024;
  const [c, ctx] = canvas(W, H);
  const rnd = mulberry32(2024);
  const stops: Record<SkyKind, [number, string][]> = {
    night: [
      [0, '#03050d'],
      [0.32, '#081026'],
      [0.46, '#1a1840'],
      [0.5, '#3b2152'],
      [0.53, '#121022'],
      [1, '#05060a'],
    ],
    rain: [
      [0, '#06080c'],
      [0.35, '#10151d'],
      [0.48, '#1f2630'],
      [0.5, '#2a2e36'],
      [0.53, '#0c0e12'],
      [1, '#05060a'],
    ],
    fog: [
      [0, '#0c0f0d'],
      [0.35, '#1b211d'],
      [0.48, '#2c342e'],
      [0.5, '#353d36'],
      [0.53, '#1d221e'],
      [1, '#0b0d0b'],
    ],
    sunset: [
      [0, '#0c1230'],
      [0.25, '#273a78'],
      [0.4, '#8a4a8c'],
      [0.47, '#f08a4b'],
      [0.5, '#ffc47a'],
      [0.53, '#3a2a35'],
      [1, '#120e14'],
    ],
  };
  const g = ctx.createLinearGradient(0, 0, 0, H);
  for (const [o, col] of stops[kind]) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (kind === 'night' || kind === 'sunset') {
    const n = pixel ? 220 : 1600;
    for (let i = 0; i < n; i++) {
      const y = rnd() * H * 0.42;
      const a = (1 - y / (H * 0.45)) * (0.35 + rnd() * 0.65) * (kind === 'sunset' ? 0.35 : 1);
      ctx.fillStyle = `rgba(${220 + rnd() * 35},${225 + rnd() * 30},255,${a})`;
      const s = pixel ? 1 : rnd() < 0.05 ? 2 : 1;
      ctx.fillRect(rnd() * W, y, s, s);
    }
  }
  if (kind === 'night') {
    // Moon with halo
    const mx = W * 0.7;
    const my = H * 0.2;
    const mr = pixel ? 5 : 16;
    const halo = ctx.createRadialGradient(mx, my, mr, mx, my, mr * 8);
    halo.addColorStop(0, 'rgba(200,215,255,0.35)');
    halo.addColorStop(1, 'rgba(200,215,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - mr * 8, my - mr * 8, mr * 16, mr * 16);
    ctx.fillStyle = '#f4f1e4';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,175,160,0.5)';
    ctx.beginPath();
    ctx.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.25, 0, Math.PI * 2);
    ctx.arc(mx + mr * 0.35, my + mr * 0.3, mr * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  if (kind === 'rain' || kind === 'fog') {
    // Heavy cloud banks
    for (let i = 0; i < (pixel ? 60 : 260); i++) {
      const x = rnd() * W;
      const y = H * (0.08 + rnd() * 0.38);
      const rr = (pixel ? 10 : 40) + rnd() * (pixel ? 30 : 140);
      const cg = ctx.createRadialGradient(x, y, 0, x, y, rr);
      const v = kind === 'fog' ? '70,82,72' : '58,64,76';
      cg.addColorStop(0, `rgba(${v},${0.12 + rnd() * 0.12})`);
      cg.addColorStop(1, `rgba(${v},0)`);
      ctx.fillStyle = cg;
      ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  }
  if (kind === 'sunset') {
    const sx = W * 0.28;
    const sy = H * 0.49;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.25);
    sg.addColorStop(0, 'rgba(255,230,170,0.95)');
    sg.addColorStop(0.15, 'rgba(255,170,90,0.55)');
    sg.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
  }

  // Distant 360° skyline silhouette with lit windows + city light-pollution glow
  const horizon = H * 0.5;
  const glow = ctx.createLinearGradient(0, horizon - H * 0.12, 0, horizon);
  const glowCol = kind === 'fog' ? '120,140,110' : kind === 'sunset' ? '255,150,90' : '255,120,170';
  glow.addColorStop(0, `rgba(${glowCol},0)`);
  glow.addColorStop(1, `rgba(${glowCol},${kind === 'sunset' ? 0.25 : 0.3})`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, horizon - H * 0.12, W, H * 0.12);

  const unit = pixel ? 1 : 4;
  let x = 0;
  while (x < W) {
    const bw = (4 + Math.floor(rnd() * 10)) * unit;
    const bh = (6 + Math.floor(Math.pow(rnd(), 2) * 34)) * unit * (pixel ? 1 : 0.9);
    const shadeV = kind === 'sunset' ? 18 + rnd() * 14 : 8 + rnd() * 10;
    ctx.fillStyle = `rgb(${shadeV},${shadeV + 2},${shadeV + 10})`;
    ctx.fillRect(x, horizon - bh, bw, bh + 2);
    if (rnd() < 0.3) {
      ctx.fillRect(x + bw * 0.4, horizon - bh - 6 * unit, unit, 6 * unit);
      ctx.fillStyle = '#ff3b3b';
      ctx.fillRect(x + bw * 0.4, horizon - bh - 6 * unit, unit, unit);
    }
    for (let wy = horizon - bh + 2 * unit; wy < horizon - unit; wy += 3 * unit) {
      for (let wx = x + unit; wx < x + bw - unit; wx += 2 * unit) {
        if (rnd() < (kind === 'sunset' ? 0.12 : 0.28)) {
          ctx.fillStyle = rnd() < 0.8 ? 'rgba(255,214,140,0.85)' : 'rgba(150,200,255,0.85)';
          ctx.fillRect(wx, wy, unit, unit);
        }
      }
    }
    x += bw + Math.floor(rnd() * 3) * unit;
  }
  ctx.fillStyle = kind === 'sunset' ? '#151018' : '#06070b';
  ctx.fillRect(0, horizon, W, H - horizon);
  return c;
}
