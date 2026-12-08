// Pedestrians & street animals.
// Realistic mode → skinned GLB models with real Walk / Run clips (AnimationMixer).
// Pixel mode (and fallback while GLBs stream in) → articulated low-poly rigs animated procedurally.
import * as THREE from 'three';
import { cachedGeo, isPixel, shadowBlob, std } from './materials';
import { AnimatedInstance, realisticAssets } from './realisticAssets';
import { LivingSpawn } from './worldGen';

export interface LivingRig {
  root: THREE.Group;
  anim?: AnimatedInstance;
  legL?: THREE.Group;
  legR?: THREE.Group;
  armL?: THREE.Group;
  armR?: THREE.Group;
  head?: THREE.Group;
  fl?: THREE.Mesh;
  fr?: THREE.Mesh;
  bl?: THREE.Mesh;
  br?: THREE.Mesh;
  tail?: THREE.Mesh;
  wingL?: THREE.Mesh;
  wingR?: THREE.Mesh;
}

const eyeMat = () => std(0x0f172a, 0.4, 0, {}, 'eye');
const shoeMat = () => std(0x18181b, 0.85, 0.05);

function addBlob(root: THREE.Group, size: number) {
  const blob = new THREE.Mesh(cachedGeo('unit_plane_flat', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), shadowBlob(0.42));
  blob.scale.set(size, 1, size);
  blob.position.y = 0.15;
  blob.renderOrder = 1;
  root.add(blob);
}

export function buildLivingRig(spawn: LivingSpawn): LivingRig {
  const root = new THREE.Group();
  const shSize = spawn.kind === 'human' ? 7 : spawn.kind === 'pigeon' ? 3.2 : spawn.kind === 'rat' ? 2 : spawn.kind === 'horse' ? 16 : 6;
  addBlob(root, shSize);

  if (!isPixel()) {
    const hash = Math.abs(spawn.id.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7));
    let anim: AnimatedInstance | null = null;
    if (spawn.kind === 'rat') {
      const rat = realisticAssets.createProp('rat');
      if (rat) {
        rat.rotation.y = Math.PI / 2; // scan faces -Z → face +X
        const holder = new THREE.Group();
        holder.add(rat);
        root.add(holder);
        return { root, head: holder };
      }
      return buildRat(root);
    }
    if (spawn.kind === 'human') anim = realisticAssets.createHuman(spawn.primaryColor, hash);
    else if (spawn.kind === 'dog' || spawn.kind === 'cat') anim = realisticAssets.createQuadruped(spawn.kind, spawn.primaryColor);
    else if (spawn.kind === 'horse') anim = realisticAssets.createHorse();
    else anim = realisticAssets.createBird();
    if (anim) {
      root.add(anim.object);
      return { root, anim };
    }
  }

  if (spawn.kind === 'rat') return buildRat(root);
  if (spawn.kind === 'dog' || spawn.kind === 'cat') return buildQuadruped(root, spawn);
  if (spawn.kind === 'horse') {
    const r = buildQuadruped(root, { ...spawn, kind: 'dog' });
    r.root.children.forEach((c, i) => i > 0 && c.scale.setScalar(2.6));
    return r;
  }
  if (spawn.kind === 'pigeon') return buildPigeon(root);
  return buildHuman(root, spawn);
}

function buildQuadruped(root: THREE.Group, spawn: LivingSpawn): LivingRig {
  const isDog = spawn.kind === 'dog';
  const s = isDog ? 1 : 0.72;
  const coat = std(spawn.primaryColor, 0.85, 0);
  const body = new THREE.Mesh(new THREE.BoxGeometry(6.6 * s, 3.0 * s, 3.0 * s), coat);
  body.position.set(0, 3.7 * s, 0);
  root.add(body);
  const head = new THREE.Group();
  head.position.set(3.8 * s, 5.4 * s, 0);
  head.add(new THREE.Mesh(new THREE.BoxGeometry(2.8 * s, 2.5 * s, 2.6 * s), coat));
  const snout = new THREE.Mesh(new THREE.BoxGeometry(2.0 * s, 1.3 * s, 1.6 * s), coat);
  snout.position.set(1.8 * s, -0.35 * s, 0);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.6 * s, 0.6 * s, 0.8 * s), isDog ? eyeMat() : std(0xf472b6, 0.4, 0));
  nose.position.set(2.85 * s, -0.1 * s, 0);
  head.add(nose);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.4 * s, 0.45 * s, 0.45 * s), isDog ? eyeMat() : std(0x4ade80, 0.2, 0, { emissive: 0x4ade80, emissiveIntensity: 1.5 }));
    eye.position.set(1.3 * s, 0.35 * s, side * 0.85 * s);
    head.add(eye);
    const ear = isDog
      ? new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.6), std(0x292524, 0.85, 0))
      : new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 4), coat);
    ear.position.set(isDog ? -0.3 : 0, isDog ? -0.1 : 1.45 * s, side * (isDog ? 1.45 : 0.72) * s);
    head.add(ear);
  }
  if (isDog) {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.8, 2.4), std(0xdc2626, 0.5, 0));
    collar.position.set(-1.3, -1.1, 0);
    head.add(collar);
  }
  root.add(head);
  const legGeo = new THREE.BoxGeometry(1.0 * s, 2.6 * s, 1.0 * s);
  const mk = (x: number, z: number) => {
    const m = new THREE.Mesh(legGeo, coat);
    m.position.set(x * s, 1.3 * s, z * s);
    root.add(m);
    return m;
  };
  const fl = mk(2.2, -1.0);
  const fr = mk(2.2, 1.0);
  const bl = mk(-2.2, -1.0);
  const br = mk(-2.2, 1.0);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(isDog ? 2.6 : 0.65, isDog ? 0.8 : 3.8, isDog ? 0.8 : 0.65), coat);
  tail.position.set(isDog ? -4.2 : -3.0 * s, isDog ? 4.9 : 4.6 * s, 0);
  tail.rotation.z = isDog ? -0.7 : 0.35;
  root.add(tail);
  root.traverse((o) => ((o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material).transparent ? ((o as THREE.Mesh).castShadow = true) : null));
  return { root, fl, fr, bl, br, tail, head };
}

function buildRat(root: THREE.Group): LivingRig {
  const fur = std(0x4a4038, 0.9, 0);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 0.8), fur);
  body.position.y = 0.4;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), std(0xc79a8a, 0.7, 0));
  tail.position.set(-1.5, 0.3, 0);
  root.add(body, tail);
  return { root, tail };
}

function buildPigeon(root: THREE.Group): LivingRig {
  const feather = std(0x94a3b8, 0.78, 0);
  const wingMat = std(0x475569, 0.78, 0);
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.0, 2.1), feather);
  body.position.set(0, 2.1, 0);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 1.3), std(0x10b981, 0.4, 0.3));
  neck.position.set(1.5, 3.0, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 1.2), feather);
  head.position.set(1.9, 3.9, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 4), std(0xf59e0b, 0.5, 0));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(2.9, 3.8, 0);
  const wingGeo = new THREE.BoxGeometry(2.6, 0.4, 2.8);
  const wingL = new THREE.Mesh(wingGeo, wingMat);
  wingL.position.set(-0.2, 2.5, -1.6);
  const wingR = new THREE.Mesh(wingGeo, wingMat);
  wingR.position.set(-0.2, 2.5, 1.6);
  root.add(body, neck, head, beak, wingL, wingR);
  return { root, wingL, wingR };
}

function buildHuman(root: THREE.Group, spawn: LivingSpawn): LivingRig {
  const shirt = std(spawn.primaryColor, 0.75, 0);
  const pants = std(spawn.secondaryColor, 0.85, 0);
  const skin = std(spawn.skinColor, 0.7, 0);
  const hair = std(spawn.hairColor, 0.8, 0);
  const body = new THREE.Group();
  body.scale.setScalar(0.85);
  root.add(body);

  const makeLeg = (z: number) => {
    const hip = new THREE.Group();
    hip.position.set(0, 5.2, z);
    const pant = new THREE.Mesh(new THREE.BoxGeometry(1.75, 4.3, 1.65), pants);
    pant.position.y = -2.15;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.0, 1.75), shoeMat());
    shoe.position.set(0.35, -4.65, 0);
    hip.add(pant, shoe);
    return hip;
  };
  const legL = makeLeg(-1.05);
  const legR = makeLeg(1.05);
  body.add(legL, legR);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.7, 4.1), shoeMat());
  belt.position.y = 5.4;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.6, 4.3), shirt);
  torso.position.y = 7.9;
  body.add(belt, torso);
  if (spawn.humanStyle === 'business') {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 0.7), std(0xdc2626, 0.5, 0));
    tie.position.set(1.4, 8.2, 0);
    body.add(tie);
  } else if (spawn.humanStyle === 'tourist') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.6, 3.4), std(0xf59e0b, 0.8, 0));
    pack.position.set(-2.0, 8.0, 0);
    body.add(pack);
  } else if (spawn.humanStyle === 'hoodie') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 3.4), shirt);
    hood.position.set(-1.4, 10.3, 0);
    body.add(hood);
  }
  const makeArm = (z: number) => {
    const sh = new THREE.Group();
    sh.position.set(0, 9.7, z);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(1.35, 3.1, 1.35), shirt);
    sleeve.position.y = -1.4;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.3, 1.15), skin);
    hand.position.y = -3.45;
    sh.add(sleeve, hand);
    return sh;
  };
  const armL = makeArm(-2.85);
  const armR = makeArm(2.85);
  body.add(armL, armR);
  const head = new THREE.Group();
  head.position.set(0, 11.4, 0);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.2), skin);
  neck.position.y = -0.8;
  head.add(neck, new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.7, 2.5), skin));
  for (const s of [-0.65, 0.65]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.42, 0.42), eyeMat());
    eye.position.set(1.25, 0.25, s);
    head.add(eye);
  }
  if (spawn.humanStyle === 'punk') {
    const mohawk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.8), std(0xec4899, 0.6, 0));
    mohawk.position.set(0, 1.85, 0);
    head.add(mohawk);
  } else if (spawn.humanStyle === 'casual') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.1, 2.7), hair);
    cap.position.set(0, 1.3, 0);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 2.6), hair);
    brim.position.set(1.6, 0.95, 0);
    head.add(cap, brim);
  } else {
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.0, 2.75), hair);
    top.position.set(-0.1, 1.35, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 2.7), hair);
    back.position.set(-1.15, 0.3, 0);
    head.add(top, back);
  }
  body.add(head);
  body.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null));
  return { root, legL, legR, armL, armR, head };
}
