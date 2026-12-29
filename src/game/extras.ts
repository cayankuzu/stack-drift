import * as THREE from 'three';
import { getLang } from '../i18n';

export type PowerKind = 'mega' | 'shield' | 'x2' | 'emp';
export const POWER_KINDS: PowerKind[] = ['mega', 'shield', 'x2', 'emp'];
export const POWER_SECONDS: Record<PowerKind, number> = { mega: 10, shield: 12, x2: 15, emp: 0 };
const POWER_LOOK: Record<PowerKind, [color: number, tr: string, en: string]> = {
  mega: [0xff5a1f, 'DEV', 'GIANT'],
  shield: [0x36c5ff, 'KALKAN', 'SHIELD'],
  x2: [0xffc531, '×2', '×2'],
  emp: [0xb45cff, 'EMP', 'EMP'],
};
export const powerColor = (k: PowerKind) => POWER_LOOK[k][0];
export const powerName = (k: PowerKind) => POWER_LOOK[k][getLang() === 'tr' ? 1 : 2];

const labels = new Map<string, THREE.SpriteMaterial>();
function labelMat(kind: PowerKind): THREE.SpriteMaterial {
  const text = powerName(kind);
  const key = `${kind}_${text}`;
  const hit = labels.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.font = '900 60px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 14;
  g.strokeStyle = 'rgba(0,0,0,.85)';
  g.strokeText(text, 128, 50, 240);
  g.fillStyle = '#fff';
  g.fillText(text, 128, 50, 240);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false, toneMapped: false });
  labels.set(key, m);
  return m;
}

let crateGeo: THREE.BufferGeometry | null = null;
let beamGeo: THREE.BufferGeometry | null = null;
const crateMats = new Map<PowerKind, [THREE.Material, THREE.Material]>();

export function buildPowerCrate(kind: PowerKind): THREE.Group {
  crateGeo ??= new THREE.OctahedronGeometry(6.4, 0);
  beamGeo ??= new THREE.CylinderGeometry(3.2, 6.5, 120, 12, 1, true).translate(0, 60, 0);
  let mats = crateMats.get(kind);
  if (!mats) {
    const color = powerColor(kind);
    mats = [
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.4, flatShading: true }),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    ];
    crateMats.set(kind, mats);
  }
  const g = new THREE.Group();
  const gem = new THREE.Mesh(crateGeo, mats[0]);
  gem.position.y = 11;
  gem.name = 'gem';
  const beam = new THREE.Mesh(beamGeo, mats[1]);
  const label = new THREE.Sprite(labelMat(kind));
  label.scale.set(26, 9.75, 1);
  label.position.y = 27;
  g.add(gem, beam, label);
  return g;
}

export interface HeliRig {
  root: THREE.Group;
  rotor: THREE.Object3D;
  tail: THREE.Object3D;
  strobe: THREE.MeshBasicMaterial;
  beam: THREE.Mesh;
  pool: THREE.Mesh;
}

/** Police helicopter: lathe-turned fuselage, boom, skids, blurred rotor discs and a light cone. */
export function buildHelicopter(): HeliRig {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0x141c2b, roughness: 0.35, metalness: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: 0xdde3ea, roughness: 0.45, metalness: 0.2 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1a26, roughness: 0.06, metalness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.5, metalness: 0.8 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  };
  const prof = [[0, -17], [3.2, -15.6], [5.6, -12], [6.6, -6], [6.4, 1], [4.8, 7], [2.2, 12], [1.5, 15]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(prof, 20).rotateZ(Math.PI / 2), paint);
  add(new THREE.SphereGeometry(6.3, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateZ(-Math.PI / 2).scale(1.35, 0.98, 0.98), glass, 7.6, 0.5, 0);
  add(new THREE.BoxGeometry(12, 2.2, 13.3), white, -2, -0.6, 0);
  add(new THREE.CylinderGeometry(0.7, 1.7, 26, 10).rotateZ(Math.PI / 2), paint, -26, 1.8, 0);
  add(new THREE.BoxGeometry(5, 10, 0.7), white, -38, 5.6, 0);
  add(new THREE.BoxGeometry(4, 0.5, 11), paint, -34, 2.4, 0);
  add(new THREE.CylinderGeometry(3, 4.6, 4, 12), paint, -1, 7.4, 0);
  add(new THREE.CylinderGeometry(0.6, 0.6, 4, 8), steel, -1, 10.8, 0);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.45, 0.45, 26, 8).rotateZ(Math.PI / 2), steel, 0, -10, s * 6.4);
    for (const x of [-6, 6]) add(new THREE.CylinderGeometry(0.35, 0.35, 6, 6).rotateX(s * 0.45), steel, x, -7.4, s * 5.2);
  }
  const bladeMat = new THREE.MeshBasicMaterial({ color: 0x0a0c10, transparent: true, opacity: 0.55, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
  const rotor = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(33, 0.3, 1.9).translate(16.5, 0, 0), bladeMat);
    b.rotation.y = (i * Math.PI) / 2;
    rotor.add(b);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(33, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x10141c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }));
  rotor.add(disc);
  rotor.position.set(-1, 12.8, 0);
  const tail = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6, 0.2).translate(0, 3, 0), bladeMat);
    b.rotation.z = (i * Math.PI * 2) / 3;
    tail.add(b);
  }
  tail.position.set(-38, 5, 0.9);
  root.add(rotor, tail);
  const strobe = new THREE.MeshBasicMaterial({ color: 0xff2030, toneMapped: false });
  add(new THREE.SphereGeometry(0.9, 8, 6), strobe, -2, -6.6, 0);
  // Unit cone pointing down -Y from the lamp; the engine stretches it to the ground
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 1, 1, 24, 1, true).translate(0, -0.5, 0), beamMat);
  beam.frustumCulled = false;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(235,244,255,.85)');
  gr.addColorStop(0.7, 'rgba(200,222,255,.5)');
  gr.addColorStop(1, 'rgba(180,210,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })
  );
  return { root, rotor, tail, strobe, beam, pool };
}
