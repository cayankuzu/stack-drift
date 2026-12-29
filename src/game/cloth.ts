// Cloth simulation: awnings, shop banners, flags and washing. Points joined by threads, moved by gravity and gusts
// (Verlet integration). Every kind is simulated once and all its copies in the city share that one sheet, so a hundred
// awnings cost as much as one, also on a phone.
import * as THREE from 'three';
import { cachedGeo, std } from './materials';
import { SIGN_WORDS } from './textures';

type V3 = [number, number, number];
interface Sheet {
  nx: number;
  ny: number;
  /** Where the point sits at rest; u runs across, v from the top down. */
  at: (u: number, v: number) => V3;
  pin: (i: number, j: number) => boolean;
  color?: number;
}

const STEP = 1 / 60;

class Cloth {
  readonly geo: THREE.BufferGeometry;
  /** Last time a copy of this cloth was drawn; out of sight it does not move. */
  seen = 0;
  private p: Float32Array;
  private q: Float32Array;
  private pin: Uint8Array;
  private a: Uint16Array;
  private b: Uint16Array;
  private rest: Float32Array;
  private nrm: THREE.BufferAttribute;
  private pos: THREE.BufferAttribute;

  constructor(sheets: Sheet[], private weight: number, private catchWind: number, slack = 1.02) {
    const p: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const pin: number[] = [];
    const idx: number[] = [];
    const link: number[][] = [];
    const c = new THREE.Color();
    for (const s of sheets) {
      const base = pin.length;
      c.set(s.color ?? 0xffffff);
      for (let j = 0; j < s.ny; j++)
        for (let i = 0; i < s.nx; i++) {
          const u = i / (s.nx - 1);
          const v = j / (s.ny - 1);
          p.push(...s.at(u, v));
          uv.push(u, 1 - v);
          col.push(c.r, c.g, c.b);
          pin.push(s.pin(i, j) ? 1 : 0);
          const k = base + j * s.nx + i;
          if (i + 1 < s.nx) link.push([k, k + 1]);
          if (j + 1 < s.ny) link.push([k, k + s.nx]);
          if (i + 1 < s.nx && j + 1 < s.ny) {
            link.push([k, k + s.nx + 1], [k + 1, k + s.nx]);
            idx.push(k, k + s.nx, k + 1, k + 1, k + s.nx, k + s.nx + 1);
          }
          // Every second point too: cloth resists sharp folds
          if (i + 2 < s.nx) link.push([k, k + 2]);
          if (j + 2 < s.ny) link.push([k, k + 2 * s.nx]);
        }
    }
    this.p = new Float32Array(p);
    this.q = this.p.slice();
    this.pin = new Uint8Array(pin);
    this.a = new Uint16Array(link.map((l) => l[0]));
    this.b = new Uint16Array(link.map((l) => l[1]));
    this.rest = new Float32Array(link.map(([m, n]) => Math.hypot(p[m * 3] - p[n * 3], p[m * 3 + 1] - p[n * 3 + 1], p[m * 3 + 2] - p[n * 3 + 2]) * slack));
    const g = (this.geo = new THREE.BufferGeometry());
    this.pos = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.nrm = (g.getAttribute('normal') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    // Fixed bounds with room for the swing
    g.computeBoundingSphere();
    // Room to blow about: what leaves this ball would vanish at the edge of the screen
    g.boundingSphere!.radius *= 2.4;
  }

  step(t: number, wx: number, wz: number) {
    const { p, q, pin, a, b, rest } = this;
    const n = this.nrm.array as Float32Array;
    const dt2 = STEP * STEP;
    for (let k = 0, i = 0; k < pin.length; k++, i += 3) {
      if (pin[k]) continue;
      const x = p[i];
      const y = p[i + 1];
      const z = p[i + 2];
      // Gusts travel along the cloth, so it ripples instead of swinging as a board
      const gust = 0.55 + 0.45 * Math.sin(t * 2.3 + x * 0.35) + 0.3 * Math.sin(t * 5.1 - y * 0.6 + x * 0.8) + 0.22 * Math.sin(t * 8.7 + z * 0.9 - x * 0.5);
      const vx = (x - q[i]) / STEP;
      const vy = (y - q[i + 1]) / STEP;
      const vz = (z - q[i + 2]) / STEP;
      const push = (n[i] * (wx * gust - vx) + n[i + 1] * -vy + n[i + 2] * (wz * gust - vz)) * this.catchWind;
      q[i] = x;
      q[i + 1] = y;
      q[i + 2] = z;
      p[i] = x + vx * STEP * 0.985 + n[i] * push * dt2;
      p[i + 1] = y + vy * STEP * 0.985 + (n[i + 1] * push - this.weight) * dt2;
      p[i + 2] = z + vz * STEP * 0.985 + n[i + 2] * push * dt2;
    }
    for (let it = 0; it < 3; it++)
      for (let l = 0; l < rest.length; l++) {
        const i = a[l] * 3;
        const j = b[l] * 3;
        const dx = p[j] - p[i];
        const dy = p[j + 1] - p[i + 1];
        const dz = p[j + 2] - p[i + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const far = d - rest[l];
        if (far < 0 && far > -rest[l] * 0.12) continue; // threads pull, they hardly push: that is where folds come from
        const pi = pin[a[l]];
        const pj = pin[b[l]];
        if (pi && pj) continue;
        const k = (far / d) * (pi || pj ? 1 : 0.5) * (far < 0 ? 0.3 : 1);
        if (!pi) {
          p[i] += dx * k;
          p[i + 1] += dy * k;
          p[i + 2] += dz * k;
        }
        if (!pj) {
          p[j] -= dx * k;
          p[j + 1] -= dy * k;
          p[j + 2] -= dz * k;
        }
      }
  }

  upload() {
    this.pos.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.nrm.needsUpdate = true;
  }
}

// Awning, one unit wide per unit of scale: hung from the wall, laid over a bar, with a loose valance
const AW_ROWS = 10;
const AW_BAR = 6;
const awning = () =>
  new Cloth(
    [
      {
        nx: 17,
        ny: AW_ROWS,
        at: (u, v) => {
          const j = v * (AW_ROWS - 1);
          const x = (u - 0.5) * 40;
          if (j <= AW_BAR) return [x, 17.6 - (j / AW_BAR) * 3.4, (j / AW_BAR) * 9.4];
          // Scalloped hem
          return [x, 14.2 - ((j - AW_BAR) / (AW_ROWS - 1 - AW_BAR)) * (1.7 + 0.5 * Math.abs(Math.sin(u * Math.PI * 11))), 9.4];
        },
        pin: (i, j) => j === 0 || j === AW_BAR || (j < AW_BAR && (i === 0 || i === 16)),
      },
    ],
    46,
    1.7,
    1.012
  );

const flag = () =>
  new Cloth([{ nx: 17, ny: 10, at: (u, v) => [u * 13, -v * 8, 0], pin: (i, j) => i === 0 && (j === 0 || j === 5 || j === 9) }], 26, 2.3);

const banner = () =>
  new Cloth([{ nx: 7, ny: 17, at: (u, v) => [(u - 0.5) * 6, -v * 17, 0], pin: (i, j) => j === 0 || (j === 16 && (i === 0 || i === 6)) }], 38, 1.9, 1.03);

const LINE = 20;
const sag = (x: number) => -1.1 * (1 - (x / (LINE / 2)) ** 2);
/** A washing line: sheets, towels and shirts, each held by its pegs. */
const washing = () => {
  const things: [number, number, number, number][] = [
    [-7.4, 3.4, 5.6, 0xe9e4d8],
    [-3.6, 2.4, 3.4, 0x7d2b2b],
    [-0.6, 2.4, 3.8, 0x3c5670],
    [3.0, 3.6, 5.0, 0xd8d2c0],
    [7.2, 2.8, 3.6, 0x8c8f6a],
  ];
  return new Cloth(
    things.map(([cx, w, h, color]) => ({ nx: 7, ny: 7, color, at: (u, v) => [cx + (u - 0.5) * w, sag(cx + (u - 0.5) * w) - v * h, 0] as V3, pin: (i, j) => j === 0 && i % 3 === 0 })),
    30,
    2.4
  );
};

const KINDS = { awning, flag, banner, washing };
export type ClothKind = keyof typeof KINDS;
const live = new Map<ClothKind, Cloth>();

export function clothGeometry(kind: ClothKind): THREE.BufferGeometry {
  return cachedGeo(`cloth_${kind}`, () => {
    const c = KINDS[kind]();
    live.set(kind, c);
    // Settled before anyone sees it
    for (let i = 0; i < 90; i++) c.step(i * STEP, 9, 11);
    c.upload();
    return c.geo;
  });
}

let time = 0;
let rest = 0;
let turn = 0;
let clock = 0;
/** wind: units per second; rush: 0..1, how hard the player's car tears past; calm: half the steps, for weak devices. */
export function stepCloth(dt: number, wind: number, rush: number, calm = false) {
  const all = [...live.values()].filter((c) => clock - c.seen < 20);
  clock++;
  if (!all.length) return;
  rest = Math.min(rest + (calm ? dt * 0.5 : dt), STEP * 3);
  let moved = false;
  while (rest >= STEP) {
    rest -= STEP;
    time += STEP;
    const w = wind * (0.75 + 0.35 * Math.sin(time * 0.37) + 0.25 * Math.sin(time * 0.91 + 2)) + rush * 34;
    for (const c of all) c.step(time, w * 0.8, w * (0.6 + 0.5 * Math.sin(time * 0.53)));
    moved = true;
  }
  if (!moved) return;
  // New shapes go to the graphics card in turns: two kinds a frame are enough for the eye
  for (let i = 0; i < Math.min(2, all.length); i++) all[turn++ % all.length].upload();
}

function canvas(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  const c = el.getContext('2d')!;
  paint(c);
  // Weave, sun-bleached folds and street dirt creeping up from the hem
  for (let y = 0; y < h; y += 2) {
    c.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.04})`;
    c.fillRect(0, y, w, 1);
  }
  for (let i = 0; i < 26; i++) {
    c.fillStyle = `rgba(${i % 3 ? '40,30,20' : '255,245,225'},${0.03 + Math.random() * 0.05})`;
    c.fillRect(Math.random() * w, 0, 1 + Math.random() * w * 0.05, h);
  }
  const dirt = c.createLinearGradient(0, h * 0.62, 0, h);
  dirt.addColorStop(0, 'rgba(50,40,28,0)');
  dirt.addColorStop(1, 'rgba(50,40,28,0.34)');
  c.fillStyle = dirt;
  c.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Thin cloth lets the sun through: the side turned away glows. */
function lightThrough(m: THREE.MeshStandardMaterial, amount: number) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += directLight.color * max(0.0, -dot(normal, directLight.direction)) * BRDF_Lambert(diffuseColor.rgb) * ${amount.toFixed(2)};
      #endif`
    );
  };
  m.customProgramCacheKey = () => `cloth${amount}`;
}

/** Call when a copy of this cloth is on screen: it keeps moving for the next few frames. */
export function clothDrawn(kind: ClothKind) {
  live.get(kind)!.seen = clock;
}

function hang(kind: ClothKind, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(clothGeometry(kind), material);
  m.userData.cloth = kind;
  m.onBeforeRender = () => clothDrawn(kind);
  return m;
}

function clothMat(key: string, map: () => THREE.Texture | null, vertexColors = false) {
  const m = std(0xffffff, 0.94, 0, { side: THREE.DoubleSide, vertexColors, envMapIntensity: 0.55 }, `cloth_${key}`);
  if (!m.userData.cloth) {
    m.userData.cloth = true;
    m.map = map();
    lightThrough(m, 0.55);
  }
  return m;
}

export function awningMesh(width: number, col: string): THREE.Mesh {
  const m = hang(
    'awning',
    clothMat(`awning${col}`, () =>
      canvas(704, 128, (c) => {
        for (let i = 0; i < 11; i++) {
          c.fillStyle = i % 2 ? '#e6dfcd' : col;
          c.fillRect(i * 64, 0, 64, 128);
        }
      })
    )
  );
  m.scale.x = width / 40;
  return m;
}

export function flagMesh(col: string): THREE.Mesh {
  return hang(
    'flag',
    clothMat(`flag${col}`, () =>
      canvas(256, 160, (c) => {
        c.fillStyle = col;
        c.fillRect(0, 0, 256, 160);
        c.fillStyle = '#efe9da';
        c.fillRect(0, 58, 256, 44);
        c.fillStyle = col;
        c.font = 'bold 36px "Arial Narrow", Arial, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('PETROL', 128, 81);
      })
    )
  );
}

const BANNER_COLORS = ['#7e1d1f', '#1f3f52', '#8a5a16', '#2f4a30'];
export function bannerMesh(pick: number): THREE.Mesh {
  const word = SIGN_WORDS[pick % SIGN_WORDS.length];
  const col = BANNER_COLORS[pick % BANNER_COLORS.length];
  return hang(
    'banner',
    clothMat(`banner${word}${col}`, () =>
      canvas(144, 408, (c) => {
        c.fillStyle = col;
        c.fillRect(0, 0, 144, 408);
        c.strokeStyle = '#e8dcc0';
        c.lineWidth = 5;
        c.strokeRect(11, 11, 122, 386);
        c.translate(72, 204);
        c.rotate(-Math.PI / 2);
        c.fillStyle = '#efe4c8';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = 'bold 84px "Arial Narrow", Arial, sans-serif';
        c.fillText(word, 0, 4, 350);
        c.setTransform(1, 0, 0, 1, 0, 0);
      })
    )
  );
}

export function washingMesh(): THREE.Mesh {
  return hang('washing', clothMat('washing', () => canvas(64, 64, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); }), true));
}
