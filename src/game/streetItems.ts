// The things a player looks for on the road: repair spots, money, ramps, power cases and the checkpoint. They do what they
// always did, but each is something that could really stand in this street at night. Light is kept to thin tubes and lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T } from '../i18n';
import { bx, cyl, merge, Part, UNIT_PLANE, vcMat } from './cityBuilder';
import { powerColor, PowerKind, powerLabel } from './extras';
import { additive, cachedGeo, glow, nightGlow, setShadows, std } from './materials';
import { getBeamTexture, getLightPoolTexture, mulberry32 } from './textures';
import { getTerrainHeight, getTerrainSlope, RAMP_CREST, RAMP_H, RAMP_HL, RAMP_HW } from './worldGen';
import { roadPaint } from './wetGround';

const textures = new Map<string, THREE.CanvasTexture>();
function drawn(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const hit = textures.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  textures.set(key, t);
  return t;
}
const tube = (pts: [number, number][], r: number, closed = true) => {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const v = pts.map(([x, y]) => new THREE.Vector3(x, y, 0));
  for (let i = 0; i < v.length - (closed ? 0 : 1); i++) path.add(new THREE.LineCurve3(v[i], v[(i + 1) % v.length]));
  return new THREE.TubeGeometry(path, v.length * 3, r, 5, closed);
};
const pool = (color: number, strength: number, key: string, size: number) => {
  const m = new THREE.Mesh(UNIT_PLANE(), additive(getLightPoolTexture(), color, strength, key));
  m.scale.set(size, 1, size);
  m.position.y = 0.42;
  m.renderOrder = 3;
  return m;
};

// ── Repair spot: a street mechanic's tool cabinet under a small green neon cross ──
function sprayedRing(): THREE.MeshStandardMaterial {
  const m = std(0xffffff, 0.8, 0, {}, 'spray_ring');
  if (m.map) return m;
  m.map = drawn('spray', 256, 256, (c) => {
    const rnd = mulberry32(51);
    c.strokeStyle = 'rgba(72,214,128,.5)';
    c.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      c.lineWidth = 9 - k * 2;
      for (let a = 0; a < 6.28; a += 0.5) {
        if (rnd() < 0.12) continue;
        c.beginPath();
        c.arc(128, 128, 104 + (rnd() - 0.5) * 6, a, a + 0.46);
        c.stroke();
      }
    }
    c.fillStyle = 'rgba(72,214,128,.35)';
    for (let i = 0; i < 260; i++) {
      const a = rnd() * 6.28;
      const r = 104 + (rnd() - 0.5) * 44;
      c.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1.6, 1.6);
    }
  });
  Object.assign(m, {
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  roadPaint(m);
  return m;
}

export function buildMedkitMesh(x: number, y: number): THREE.Group {
  const g = new THREE.Group();
  const tools = new THREE.Mesh(
    cachedGeo('repair_tools', () => {
      const p: Part[] = [
        [bx(8, 6.3, 4.6, 0, 1.1, 0), 0x7a1613],
        [bx(8.4, 0.5, 5, 0, 7.4, 0), 0x24272c],
        [bx(8.1, 0.5, 4.7, 0, 0.8, 0), 0x17191c],
        [cyl(0.14, 0.14, 13.6, 6, -3.2, 7.8, -1.7), 0x2b2e33],
        [bx(4.4, 0.24, 0.55, 0.6, 7.9, 0.7), 0x9aa0a6],
        [bx(1.1, 0.3, 1.1, 2.7, 7.9, 0.7), 0x9aa0a6],
        [bx(1.7, 1.1, 1.1, 2.4, 7.9, -1.3), 0xb8860b],
        // Jerrycan and an old car battery next to it
        [bx(3, 4.1, 1.5, 7, 0, 0.5), 0x3b442b],
        [bx(1.7, 0.5, 0.4, 7, 4.3, 0.5), 0x2c3320],
        [bx(3.1, 0.25, 1.55, 7, 1.9, 0.5), 0x2c3320],
        [bx(3, 1.9, 1.8, -6.8, 0, 0.7), 0x14161a],
        [bx(0.4, 0.4, 0.4, -7.7, 1.9, 0.7), 0xa01c14],
        [bx(0.4, 0.4, 0.4, -5.9, 1.9, 0.7), 0x3a3d42],
      ];
      for (let i = 0; i < 5; i++) {
        const h = 1.5 + i * 1.18;
        p.push([bx(7.4, 0.1, 0.12, 0, h, 2.3), 0x1c0504], [bx(4.6, 0.22, 0.3, 0, h + 0.62, 2.38), 0x9a9fa5]);
      }
      for (const [wx, wz] of [[-3.2, -1.7], [3.2, -1.7], [-3.2, 1.7], [3.2, 1.7]]) p.push([bx(0.5, 1, 1, wx, 0, wz), 0x0d0e10]);
      return merge(p);
    }),
    vcMat(0.42, 0.35, 'repair')
  );
  tools.castShadow = true;
  const sign = new THREE.Group();
  sign.name = 'spin';
  const a = 1.15;
  const b = 3.6;
  const cross: [number, number][] = [[a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a], [-a, b]];
  sign.add(new THREE.Mesh(cachedGeo('repair_cross', () => tube(cross, 0.24)), nightGlow(0x14ff72, 1.4, 1.9, 'medcross')));
  // The plate is lit green by its tube: without the glow of the higher settings the cross would read as black
  const plate = new THREE.Mesh(cachedGeo('repair_plate', () => mergeGeometries([bx(6.2, 1.5, 0.3, 0, -0.75, 0), bx(1.5, 6.2, 0.3, 0, -3.1, 0)])!), std(0x0b130f, 0.5, 0.3, { emissive: 0x12b45c, emissiveIntensity: 0.75 }, 'medplate'));
  sign.add(plate);
  sign.position.set(-3.2, 24, -1.7);
  const ring = new THREE.Mesh(UNIT_PLANE(), sprayedRing());
  ring.scale.set(32, 1, 32);
  ring.position.y = 0.3;
  ring.renderOrder = 2;
  // From far down the road only the lit cross can be made out
  const halo = pool(0x2be07a, 0.32, 'medhalo', 40);
  g.userData.near = [tools, plate, ring, halo];
  g.add(tools, sign, ring, halo);
  g.position.set(x, 0, y);
  return g;
}

// ── Money: bundles of old notes with a paper band ──
function noteTexture() {
  return drawn('note', 512, 384, (c) => {
    const rnd = mulberry32(9);
    c.fillStyle = '#a9b79a';
    c.fillRect(0, 0, 512, 256);
    c.strokeStyle = 'rgba(38,66,44,.55)';
    c.lineWidth = 1;
    for (let k = 0; k < 26; k++) {
      c.beginPath();
      for (let x = 0; x <= 512; x += 8) c.lineTo(x, 128 + Math.sin(x * 0.03 + k * 0.5) * (14 + k * 4.2));
      c.stroke();
    }
    c.strokeStyle = '#2c4733';
    c.lineWidth = 7;
    c.strokeRect(12, 12, 488, 232);
    c.lineWidth = 2;
    c.strokeRect(24, 24, 464, 208);
    c.fillStyle = '#2c4733';
    c.font = '900 58px Georgia, serif';
    c.textAlign = 'center';
    for (const [x, y] of [[82, 80], [430, 80], [82, 222], [430, 222]]) c.fillText('100', x, y);
    // The house portrait: a skull
    c.beginPath();
    c.ellipse(256, 116, 62, 66, 0, 0, 7);
    c.fill();
    c.fillRect(222, 164, 68, 40);
    c.fillStyle = '#a9b79a';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(256 + s * 25, 118, 16, 19, 0, 0, 7);
      c.fill();
    }
    for (let k = 0; k < 4; k++) c.fillRect(230 + k * 15, 178, 3, 26);
    // Dirt of many hands, then the paper band of the bank
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(52,40,22,${rnd() * 0.13})`;
      c.beginPath();
      c.ellipse(rnd() * 512, rnd() * 256, 10 + rnd() * 50, 8 + rnd() * 30, rnd() * 3, 0, 7);
      c.fill();
    }
    c.fillStyle = '#c9ab63';
    c.fillRect(150, 0, 58, 256);
    c.fillStyle = 'rgba(60,40,10,.35)';
    c.fillRect(150, 0, 4, 256);
    c.fillRect(204, 0, 4, 256);
    // Edges of the pile: a hundred sheets, never quite flush
    c.fillStyle = '#8d9a80';
    c.fillRect(0, 256, 512, 128);
    for (let y = 256; y < 384; y += 3) {
      c.fillStyle = `rgba(${rnd() < 0.5 ? '40,56,40' : '205,214,190'},${0.25 + rnd() * 0.4})`;
      c.fillRect(rnd() * 14, y, 512, 1.6);
    }
    c.fillStyle = '#c9ab63';
    c.fillRect(150, 256, 58, 128);
  });
}

export function buildCoinMesh(x: number, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    cachedGeo('cash', () => {
      const bundle = (): THREE.BufferGeometry => {
        const g = new THREE.BoxGeometry(7.4, 1.25, 3.7);
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) {
          const top = i >= 8 && i < 16;
          uv.setY(i, top ? 1 / 3 + uv.getY(i) * (2 / 3) : uv.getY(i) / 3);
        }
        return g;
      };
      return mergeGeometries([
        bundle().rotateY(0.1).translate(0.2, -1.35, 0.1),
        bundle().rotateY(-0.16).translate(-0.3, 0, -0.1),
        bundle().rotateY(0.34).translate(0.2, 1.35, 0.1),
      ])!.rotateX(0.32);
    }),
    std(0xffffff, 0.82, 0, { map: noteTexture(), emissiveMap: noteTexture(), emissive: 0xffe9b0, emissiveIntensity: 0.34 }, 'cash')
  );
  mesh.position.set(x, 7, y);
  mesh.castShadow = true;
  return mesh;
}

// ── Launch ramp: worn steel plate with a warning stripe along the edges ──
function plateTexture() {
  const t = drawn('plate', 512, 512, (c) => {
    const rnd = mulberry32(77);
    c.fillStyle = '#4b4e50';
    c.fillRect(0, 0, 512, 512);
    // Raised tread
    for (let y = 0; y < 512; y += 16)
      for (let x = 0; x < 512; x += 16) {
        const s = (x + y) % 32 ? 1 : -1;
        c.save();
        c.translate(x + 8, y + 8);
        c.rotate(s * 0.78);
        c.fillStyle = 'rgba(12,13,14,.6)';
        c.fillRect(-5, -0.6, 11, 3.4);
        c.fillStyle = 'rgba(158,162,164,.75)';
        c.fillRect(-5.5, -1.8, 11, 2.6);
        c.restore();
      }
    // Welded seams
    c.fillStyle = 'rgba(14,14,15,.8)';
    for (const x of [0, 170, 341]) c.fillRect(x, 0, 3, 512);
    c.fillRect(0, 250, 512, 3);
    // Stripe at the foot and at the crest
    const stripe = (y0: number, h: number) => {
      c.save();
      c.beginPath();
      c.rect(0, y0, 512, h);
      c.clip();
      c.fillStyle = '#b3860f';
      c.fillRect(0, y0, 512, h);
      c.fillStyle = '#151617';
      for (let x = -h; x < 560; x += 64) {
        c.beginPath();
        c.moveTo(x, y0 + h);
        c.lineTo(x + 32, y0 + h);
        c.lineTo(x + 32 + h, y0);
        c.lineTo(x + h, y0);
        c.fill();
      }
      c.restore();
    };
    stripe(436, 58);
    stripe(8, 44);
    // Rust, scraped paint and the black lines of many tyres
    for (let i = 0; i < 150; i++) {
      c.fillStyle = `rgba(${96 + rnd() * 40},${46 + rnd() * 18},18,${0.05 + rnd() * 0.16})`;
      c.beginPath();
      c.ellipse(rnd() * 512, rnd() * 512, 4 + rnd() * 34, 3 + rnd() * 20, rnd() * 3, 0, 7);
      c.fill();
    }
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(170,172,172,${0.1 + rnd() * 0.3})`;
      c.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 8 + rnd() * 60);
    }
    for (let i = 0; i < 9; i++) {
      c.strokeStyle = `rgba(8,8,9,${0.25 + rnd() * 0.3})`;
      c.lineWidth = 12 + rnd() * 10;
      const x = 60 + rnd() * 390;
      c.beginPath();
      c.moveTo(x, 512);
      c.quadraticCurveTo(x + (rnd() - 0.5) * 60, 256, x + (rnd() - 0.5) * 50, 0);
      c.stroke();
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function buildRampMesh(x: number, y: number, angle: number): THREE.Group {
  const g = new THREE.Group();
  // Driveable up and off from all four sides
  const deck = new THREE.Mesh(
    cachedGeo('ramp_foursided_deck', () => {
      const d = new THREE.CylinderGeometry(RAMP_CREST * Math.SQRT2, RAMP_HL * Math.SQRT2, RAMP_H, 4, 6, true).rotateY(Math.PI / 4).translate(0, RAMP_H / 2, 0).toNonIndexed();
      // The plate lies straight on every side: sideways from the middle, upwards from the foot
      const p = d.attributes.position;
      const uv = d.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i += 3) {
        const mx = p.getX(i) + p.getX(i + 1) + p.getX(i + 2);
        const mz = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2);
        for (let k = i; k < i + 3; k++) uv.setXY(k, 0.5 + (Math.abs(mx) > Math.abs(mz) ? p.getZ(k) : p.getX(k)) / (RAMP_HL * 2), p.getY(k) / RAMP_H);
      }
      d.computeVertexNormals();
      return d;
    }),
    std(0xffffff, 0.5, 0.45, { map: plateTexture(), flatShading: true }, 'ramp')
  );
  const e = RAMP_CREST;
  const skirt = new THREE.Mesh(
    cachedGeo('ramp_foursided_skirt', () =>
      merge([
        // Foundation below ground so the ramp sits flush on the hills
        [bx(RAMP_HL * 2, 8, RAMP_HW * 2, 0, -8, 0), 0x262a31],
        [bx(RAMP_HL * 2 + 0.6, 0.7, 1.2, 0, 0, RAMP_HW), 0x1a1e24],
        [bx(RAMP_HL * 2 + 0.6, 0.7, 1.2, 0, 0, -RAMP_HW), 0x1a1e24],
        [bx(1.2, 0.7, RAMP_HW * 2 + 0.6, RAMP_HL, 0, 0), 0x1a1e24],
        [bx(1.2, 0.7, RAMP_HW * 2 + 0.6, -RAMP_HL, 0, 0), 0x1a1e24],
        [bx(e * 2, 0.3, e * 2, 0, RAMP_H - 0.1, 0), 0x3b3e41],
      ])
    ),
    vcMat(0.45, 0.65, 'rampframe')
  );
  // Red marker lamps along the crest, as on a crane
  const lamps = new THREE.Mesh(
    cachedGeo('ramp_lamps', () => {
      const l: THREE.BufferGeometry[] = [];
      for (const s of [-1, 1]) for (const k of [-0.75, 0, 0.75]) l.push(bx(1.5, 0.35, 0.5, k * e, RAMP_H + 0.1, s * e), bx(0.5, 0.35, 1.5, s * e, RAMP_H + 0.1, k * e));
      return mergeGeometries(l)!;
    }),
    nightGlow(0xff2412, 1.4, 4, 'rampcrest')
  );
  g.add(deck, skirt, lamps);
  setShadows(g, true, true);
  g.position.set(x, getTerrainHeight(x, y), y);
  const { dhdx, dhdy } = getTerrainSlope(x, y);
  g.rotation.order = 'YXZ';
  g.rotation.y = -angle;
  g.rotation.z = Math.atan(dhdx * Math.cos(angle) + dhdy * Math.sin(angle));
  g.rotation.x = Math.atan(-dhdx * Math.sin(angle) + dhdy * Math.cos(angle));
  return g;
}

// ── Power pick-ups: a hard case, its light tells what is inside ──
export function buildPowerCrate(kind: PowerKind): THREE.Group {
  const color = powerColor(kind);
  const g = new THREE.Group();
  const box = new THREE.Group();
  box.name = 'gem';
  const body = new THREE.Mesh(
    cachedGeo('power_case', () => {
      const p: Part[] = [
        [bx(12, 3.4, 8, 0, -3.6, 0), 0x1b1e21],
        [bx(12, 2.8, 8, 0, 0.5, 0), 0x202427],
        [bx(3.6, 0.5, 0.8, 0, 0.4, 4.6), 0x0c0d0f],
      ];
      for (const s of [-1, 1]) {
        p.push([bx(1.1, 1.8, 0.5, s * 3.6, -0.9, 4.1), 0x8d9297]);
        for (const z of [-1, 1]) p.push([bx(1.5, 7.2, 1.5, s * 5.6, -3.75, z * 3.6), 0x0e1012]);
        for (const k of [-0.5, 0.5]) p.push([bx(0.7, 7, 8.3, s * 2.2 + k * 1.6, -3.65, 0), 0x15181a]);
      }
      return merge(p);
    }),
    vcMat(0.55, 0.25, 'powercase')
  );
  body.castShadow = true;
  const seam = new THREE.Mesh(
    cachedGeo('power_seam', () => mergeGeometries([bx(12.15, 0.5, 8.15, 0, -0.12, 0), bx(4.4, 0.12, 2.6, 0, 3.3, 0)])!),
    glow(color, 2.6, 'powerseam')
  );
  box.add(body, seam);
  box.position.y = 11;
  const beam = new THREE.Mesh(
    cachedGeo('power_beam', () => new THREE.CylinderGeometry(1.4, 4.2, 110, 12, 1, true).translate(0, 55, 0)),
    additive(getBeamTexture(), color, 0.22, 'powerbeam')
  );
  beam.renderOrder = 15;
  const label = powerLabel(kind);
  label.scale.set(24, 9, 1);
  label.position.y = 25;
  g.add(box, beam, label, pool(color, 0.4, 'powerpool', 34));
  return g;
}

// ── Checkpoint: a steel gantry with a running board of lamps ──
export interface CheckpointRig {
  group: THREE.Group;
  arrow: THREE.Mesh;
  beam: THREE.Mesh;
}

export function buildCheckpointGate(): CheckpointRig {
  const g = new THREE.Group();
  const steel: Part[] = [];
  const strut = (ax: number, ay: number, az: number, bxx: number, by: number, bz: number, r: number): THREE.BufferGeometry => {
    const from = new THREE.Vector3(ax, ay, az);
    const to = new THREE.Vector3(bxx, by, bz);
    const len = from.distanceTo(to);
    return new THREE.CylinderGeometry(r, r, len, 5)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()))
      .translate((ax + bxx) / 2, (ay + by) / 2, (az + bz) / 2);
  };
  const w = 1.9;
  for (const z of [-38, 38]) {
    steel.push([bx(9, 1.6, 9, 0, 0, z), 0x3a3d40]);
    for (const sx of [-w, w]) for (const sz of [-w, w]) steel.push([strut(sx, 1, z + sz, sx, 50, z + sz, 0.36), 0x53585d]);
    for (let y = 2; y < 48; y += 6) {
      const f = (y / 6) % 2 < 1 ? 1 : -1;
      for (const s of [-w, w]) {
        steel.push([strut(s, y, z - w * f, s, y + 6, z + w * f, 0.2), 0x474b50]);
        steel.push([strut(-w * f, y, z + s, w * f, y + 6, z + s, 0.2), 0x474b50]);
      }
    }
  }
  for (const y of [46.5, 50]) for (const sx of [-w, w]) steel.push([strut(sx, y, -40, sx, y, 40, 0.34), 0x53585d]);
  for (let z = -36; z < 36; z += 6) for (const sx of [-w, w]) steel.push([strut(sx, 46.5, z, sx, 50, z + 6, 0.2), 0x474b50]);
  steel.push([bx(1.4, 9.6, 50, 0, 36.6, 0), 0x0c0d0f]);
  const frame = new THREE.Mesh(merge(steel), vcMat(0.45, 0.7, 'gantry'));
  frame.castShadow = true;
  g.add(frame);
  const text = T('KONTROL NOKTASI', 'CHECKPOINT');
  const board = drawn(`board_${text}`, 1024, 176, (c) => {
    // Every lamp of the board is one dot: write small, then blow it up through a mask of round holes
    const s = document.createElement('canvas');
    s.width = 128;
    s.height = 22;
    const m = s.getContext('2d', { willReadFrequently: true })!;
    m.fillStyle = '#fff';
    m.font = '900 17px Arial, sans-serif';
    m.textAlign = 'center';
    m.textBaseline = 'middle';
    m.fillText(text, 64, 12, 122);
    const px = m.getImageData(0, 0, 128, 22).data;
    c.fillStyle = '#050403';
    c.fillRect(0, 0, 1024, 176);
    for (let y = 0; y < 22; y++)
      for (let x = 0; x < 128; x++) {
        const on = px[(y * 128 + x) * 4 + 3] > 110;
        c.fillStyle = on ? '#ffab2e' : '#1d1206';
        c.beginPath();
        c.arc(x * 8 + 4, y * 8 + 4, on ? 3.5 : 2.4, 0, 7);
        c.fill();
      }
  });
  const lampMat = new THREE.MeshBasicMaterial({ map: board, color: new THREE.Color(2.4, 2.4, 2.4) });
  for (const s of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(48, 8.25), lampMat);
    face.position.set(s * 0.75, 41.4, 0);
    face.rotation.y = (s * Math.PI) / 2;
    g.add(face);
  }
  // Light tubes up the legs, and a burning flare at each foot
  g.add(new THREE.Mesh(mergeGeometries([-38, 38].flatMap((z) => [bx(0.35, 42, 0.35, 2.4, 3, z), bx(0.35, 42, 0.35, -2.4, 3, z)]))!, glow(0x22d3ee, 2.6, 'cpcyan')));
  g.add(new THREE.Mesh(mergeGeometries([-32, 32].map((z) => bx(2.6, 0.5, 0.5, 0, 0.6, z)))!, glow(0xff3a1c, 5, 'cpflare')));
  for (const z of [-32, 32]) {
    const p = pool(0xff4a22, 0.5, 'cpflarepool', 36);
    p.position.z = z;
    g.add(p);
  }
  const floor = pool(0x22d3ee, 0.42, 'cpfloor', 96);
  g.add(floor);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 12, 520, 24, 1, true),
    new THREE.MeshBasicMaterial({ map: getBeamTexture(), color: 0x22d3ee, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false })
  );
  (beam.material as THREE.MeshBasicMaterial).map!.wrapT = THREE.ClampToEdgeWrapping;
  beam.rotation.x = Math.PI; // bright at the ground, fading up
  beam.position.y = 260;
  beam.renderOrder = 15;
  g.add(beam);
  const arrow = new THREE.Mesh(tube([[0, -7], [8, 2], [3.2, 2], [3.2, 9], [-3.2, 9], [-3.2, 2], [-8, 2]], 0.45), glow(0xffb020, 3, 'cparrow'));
  arrow.position.y = 72;
  g.add(arrow);
  return { group: g, arrow, beam };
}
