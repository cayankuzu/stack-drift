// What a city drops at night: papers, cups, boxes and leaves along the kerbs. One draw call for all of it. A car that rushes
// past tears the light things up in its wake; that happens in the vertex shader, nothing is simulated.
import * as THREE from 'three';
import { mulberry32 } from './textures';
import { BLOCK_SIZE, cellHash, CityCell, groundHeightAt, HALF_ROAD } from './worldGen';

const PER_CELL = 46;
const CELLS = 25;

function sheet(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S * 4;
  canvas.height = S * 2;
  const c = canvas.getContext('2d')!;
  const rnd = mulberry32(404);
  const cell = (i: number, draw: () => void) => {
    c.save();
    c.translate((i % 4) * S, Math.floor(i / 4) * S);
    c.beginPath();
    c.rect(1, 1, S - 2, S - 2);
    c.clip();
    draw();
    c.restore();
  };
  // A torn outline, so nothing looks cut with scissors
  const torn = (x: number, y: number, w: number, h: number, rough: number) => {
    c.beginPath();
    for (let k = 0; k < 40; k++) {
      const t = k / 10;
      const side = Math.floor(t);
      const f = t - side;
      const px = side === 0 ? x + f * w : side === 1 ? x + w : side === 2 ? x + w - f * w : x;
      const py = side === 0 ? y : side === 1 ? y + f * h : side === 2 ? y + h : y + h - f * h;
      c.lineTo(px + (rnd() - 0.5) * rough, py + (rnd() - 0.5) * rough);
    }
    c.closePath();
    c.fill();
  };
  const lines = (x: number, y: number, w: number, n: number, step: number) => {
    for (let k = 0; k < n; k++) c.fillRect(x, y + k * step, w * (0.6 + rnd() * 0.4), 2.2);
  };
  cell(0, () => {
    // Newspaper, spread open
    c.fillStyle = '#a7a08c';
    torn(8, 16, 112, 92, 7);
    c.fillStyle = 'rgba(30,28,24,.75)';
    c.fillRect(18, 24, 90, 9);
    lines(18, 40, 26, 11, 5);
    lines(50, 66, 26, 7, 5);
    lines(82, 40, 26, 11, 5);
    c.fillRect(50, 40, 26, 20);
    c.fillStyle = 'rgba(0,0,0,.3)';
    c.fillRect(62, 16, 3, 92);
  });
  cell(1, () => {
    // Crumpled flyer of the bar
    c.fillStyle = '#8f2a24';
    torn(28, 14, 70, 98, 9);
    c.fillStyle = 'rgba(240,220,180,.8)';
    c.font = '900 26px Impact, sans-serif';
    c.fillText('BAR', 42, 54);
    lines(40, 66, 46, 5, 8);
  });
  cell(2, () => {
    // Flattened cup
    c.fillStyle = '#b9b3a4';
    c.beginPath();
    c.moveTo(34, 26);
    c.lineTo(94, 26);
    c.lineTo(82, 104);
    c.lineTo(46, 104);
    c.fill();
    c.fillStyle = '#5b2a1a';
    c.fillRect(38, 48, 52, 22);
    c.fillStyle = '#2a2623';
    c.fillRect(30, 20, 68, 8);
  });
  cell(3, () => {
    // Piece of a cardboard box
    c.fillStyle = '#6d5334';
    torn(6, 22, 116, 82, 10);
    c.fillStyle = 'rgba(30,20,10,.4)';
    c.fillRect(60, 22, 3, 82);
    c.fillRect(6, 60, 116, 2);
    c.fillStyle = 'rgba(30,20,10,.55)';
    c.fillRect(74, 34, 30, 14);
  });
  cell(4, () => {
    // Crushed can
    c.fillStyle = '#7c8186';
    c.fillRect(44, 24, 40, 80);
    c.fillStyle = '#7a1b1b';
    c.fillRect(44, 38, 40, 52);
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fillRect(50, 24, 5, 80);
  });
  cell(5, () => {
    // Wet leaves
    for (let k = 0; k < 16; k++) {
      c.fillStyle = ['#4a3416', '#5b3a14', '#38301a', '#64401a'][k % 4];
      c.save();
      c.translate(16 + rnd() * 96, 16 + rnd() * 96);
      c.rotate(rnd() * 6);
      c.beginPath();
      c.ellipse(0, 0, 13, 6, 0, 0, 7);
      c.fill();
      c.restore();
    }
  });
  cell(6, () => {
    // Plastic bag
    c.fillStyle = 'rgba(190,196,198,.82)';
    torn(24, 24, 78, 80, 22);
    c.strokeStyle = 'rgba(70,76,80,.5)';
    for (let k = 0; k < 9; k++) {
      c.beginPath();
      c.moveTo(30 + rnd() * 66, 30 + rnd() * 66);
      c.lineTo(30 + rnd() * 66, 30 + rnd() * 66);
      c.stroke();
    }
  });
  cell(7, () => {
    // Broken glass
    for (let k = 0; k < 34; k++) {
      const x = 12 + rnd() * 104;
      const y = 12 + rnd() * 104;
      const r = 3 + rnd() * 8;
      c.fillStyle = `rgba(${150 + rnd() * 80},${190 + rnd() * 50},${190 + rnd() * 40},${0.5 + rnd() * 0.4})`;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + r, y + rnd() * r);
      c.lineTo(x + rnd() * r, y + r);
      c.fill();
    }
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Litter {
  public readonly mesh: THREE.InstancedMesh;
  private readonly spots = new Map<string, Float32Array>();
  private readonly kind: THREE.InstancedBufferAttribute;
  private readonly wake = { uCarAt: { value: new THREE.Vector4() }, uBreeze: { value: 0 } };
  private at = '';

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2);
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(PER_CELL * CELLS), 1);
    geo.setAttribute('aKind', this.kind);
    const m = new THREE.MeshStandardMaterial({
      map: sheet(),
      roughness: 0.75,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.wake);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aKind;\nuniform vec4 uCarAt;\nuniform float uBreeze;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vec2(mod(aKind, 4.0), 1.0 - floor(aKind / 4.0)) + uv * 0.98 + 0.01) / vec2(4.0, 2.0);')
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `#include <begin_vertex>
          float size = length(instanceMatrix[0].xyz);
          float seed = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71);
          // Paper never lies quite flat
          transformed.y += (abs(position.x) + abs(position.z) * 0.6) * 0.09 * seed;
          vec2 off = instanceMatrix[3].xz - uCarAt.xy;
          float near = smoothstep(46.0, 9.0, length(off)) * uCarAt.z * step(aKind, 6.5) * (aKind == 3.0 ? 0.35 : aKind == 4.0 ? 0.2 : 1.0);
          float beat = uBreeze * (5.0 + seed * 4.0) + seed * 20.0;
          transformed.y += near * (3.0 + seed * 7.0 + sin(beat) * 1.6) / size;
          transformed.y += near * (position.x * sin(beat * 1.3) + position.z * cos(beat)) * 0.8;
          transformed.xz += near * vec2(sin(beat * 0.7), cos(beat * 0.9)) * 4.0 / size;`
        );
    };
    this.mesh = new THREE.InstancedMesh(geo, m, PER_CELL * CELLS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Six numbers per piece: place, height, turn, size and kind. Most of it gathers where the kerb stops it. */
  private lay(cell: CityCell): Float32Array {
    const { cx, cy } = cell;
    const d = new Float32Array(PER_CELL * 6);
    const rnd = mulberry32(Math.floor(cellHash(cx, cy, 777) * 1e6));
    const ox = cx * BLOCK_SIZE;
    const oy = cy * BLOCK_SIZE;
    for (let i = 0; i < PER_CELL; i++) {
      const along = 108 + rnd() * (BLOCK_SIZE - 216);
      const r = rnd();
      const depth = r < 0.55 ? HALF_ROAD - 1.5 - rnd() * rnd() * 14 : r < 0.85 ? HALF_ROAD + 2 + rnd() * 20 : rnd() * HALF_ROAD;
      const side = Math.floor(rnd() * 4);
      const x = side === 0 ? ox + depth : side === 1 ? ox + BLOCK_SIZE - depth : ox + along;
      const y = side === 2 ? oy + depth : side === 3 ? oy + BLOCK_SIZE - depth : oy + along;
      const k = rnd();
      const kind = k < 0.2 ? 0 : k < 0.36 ? 1 : k < 0.5 ? 2 : k < 0.62 ? 3 : k < 0.74 ? 4 : k < 0.86 ? 5 : k < 0.95 ? 6 : 7;
      const size = [4.2, 2, 1.5, 6, 1.3, 5.5, 3, 5][kind] * (0.8 + rnd() * 0.5);
      d.set([x, y, groundHeightAt(x, y) + 0.12, rnd() * 6.28, size, kind], i * 6);
    }
    return d;
  }

  public update(dt: number, cells: ReadonlyMap<string, { cell: CityCell }>, x: number, y: number, speed: number) {
    this.wake.uBreeze.value = (this.wake.uBreeze.value + dt) % 1000;
    this.wake.uCarAt.value.set(x, y, Math.min(1, Math.max(0, speed - 60) / 260), 0);
    if (!this.mesh.visible) return;
    const cx = Math.floor(x / BLOCK_SIZE);
    const cy = Math.floor(y / BLOCK_SIZE);
    // Again whenever the block changes or a neighbour has just been loaded
    let loaded = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (cells.has(`${cx + i},${cy + j}`)) loaded++;
    const at = `${cx},${cy},${loaded}`;
    if (at === this.at) return;
    this.at = at;
    if (this.spots.size > 90) this.spots.clear();
    let n = 0;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const key = `${cx + i},${cy + j}`;
        const rt = cells.get(key);
        if (!rt) continue;
        let d = this.spots.get(key);
        if (!d) this.spots.set(key, (d = this.lay(rt.cell)));
        for (let k = 0; k < PER_CELL; k++) {
          const o = k * 6;
          m4.makeRotationY(d[o + 3]).scale(v3.set(d[o + 4], d[o + 4], d[o + 4])).setPosition(d[o], d[o + 2], d[o + 1]);
          this.mesh.setMatrixAt(n, m4);
          this.kind.array[n++] = d[o + 5];
        }
      }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.kind.needsUpdate = true;
  }
}
const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
