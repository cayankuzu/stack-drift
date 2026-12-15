// GPU-skinned instanced human crowd.
// Every pedestrian is a real rigged Quaternius human driven by real Mixamo motion-capture clips
// (idle / walk / run) plus baked panic, ragdoll and death-twitch poses. All bone matrices of all
// frames live in one float texture per archetype, so each archetype draws in ONE call no matter
// how many people are on screen, and every one of them is properly animated (no T-pose).
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type CrowdClipName = 'idle' | 'walk' | 'run' | 'panic' | 'dead' | 'flail';

export interface CrowdClip {
  start: number;
  count: number;
}

export interface SkinnedArchetype {
  key: string;
  gender: 'female' | 'male';
  geometry: THREE.BufferGeometry;
  animTex: THREE.DataTexture;
  clips: Record<CrowdClipName, CrowdClip>;
}

/** Bits for body parts that can be torn off (match engine sever keys). */
export const SEVER_BIT: Record<string, number> = {
  head: 1,
  armL: 2,
  armR: 4,
  foreArmL: 8,
  foreArmR: 16,
  legL: 32,
  legR: 64,
  shinL: 128,
  shinR: 256,
};

type Seg = 'head' | 'upperArmL' | 'lowerArmL' | 'upperArmR' | 'lowerArmR' | 'thighL' | 'shinL' | 'thighR' | 'shinR' | 'body';

function segOf(bone: string): Seg {
  const n = bone.replace(/\./g, '');
  if (/^Head/.test(n)) return 'head';
  if (/^UpperArmL$/.test(n)) return 'upperArmL';
  if (/^(LowerArmL|HandL|(Index|Middle|Ring|Pinky|Thumb)\d+L)$/.test(n)) return 'lowerArmL';
  if (/^UpperArmR$/.test(n)) return 'upperArmR';
  if (/^(LowerArmR|HandR|(Index|Middle|Ring|Pinky|Thumb)\d+R)$/.test(n)) return 'lowerArmR';
  if (/^UpperLegL$/.test(n)) return 'thighL';
  if (/^(LowerLegL|FootL|ToeL)$/.test(n)) return 'shinL';
  if (/^UpperLegR$/.test(n)) return 'thighR';
  if (/^(LowerLegR|FootR|ToeR)$/.test(n)) return 'shinR';
  return 'body';
}

const SEG_MASK: Record<Seg, number> = {
  head: SEVER_BIT.head,
  upperArmL: SEVER_BIT.armL,
  lowerArmL: SEVER_BIT.armL | SEVER_BIT.foreArmL,
  upperArmR: SEVER_BIT.armR,
  lowerArmR: SEVER_BIT.armR | SEVER_BIT.foreArmR,
  thighL: SEVER_BIT.legL,
  shinL: SEVER_BIT.legL | SEVER_BIT.shinL,
  thighR: SEVER_BIT.legR,
  shinR: SEVER_BIT.legR | SEVER_BIT.shinR,
  body: 0,
};

/** Joint the segment collapses into (own root) and the limb root (shoulder / hip). */
const SEG_ANCHORS: Record<Seg, [string, string]> = {
  head: ['Head', 'Head'],
  upperArmL: ['UpperArmL', 'UpperArmL'],
  lowerArmL: ['LowerArmL', 'UpperArmL'],
  upperArmR: ['UpperArmR', 'UpperArmR'],
  lowerArmR: ['LowerArmR', 'UpperArmR'],
  thighL: ['UpperLegL', 'UpperLegL'],
  shinL: ['LowerLegL', 'UpperLegL'],
  thighR: ['UpperLegR', 'UpperLegR'],
  shinR: ['LowerLegR', 'UpperLegR'],
  body: ['Hips', 'Hips'],
};

const FRAME_RATE = 30;

/**
 * Bakes one rigged GLB + retargeted clips into a single skinned crowd archetype.
 * `scale` normalises the model to game units; models face +X after baking.
 */
export function bakeSkinnedArchetype(
  key: string,
  gender: 'female' | 'male',
  gltf: GLTF,
  clips: THREE.AnimationClip[],
  scale: number
): SkinnedArchetype | null {
  const holder = new THREE.Group();
  const raw = cloneSkinned(gltf.scene);
  raw.scale.multiplyScalar(scale);
  raw.rotation.y = Math.PI / 2;
  holder.add(raw);
  holder.updateMatrixWorld(true);

  const meshes: THREE.SkinnedMesh[] = [];
  raw.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.geometry.attributes.skinIndex) meshes.push(sm);
  });
  if (!meshes.length) return null;

  // Unified matrix table: (bone, inverse-bind) pairs shared by all primitives.
  const entries: { bone: THREE.Bone; inv: THREE.Matrix4 }[] = [];
  const entryFor = (bone: THREE.Bone, inv: THREE.Matrix4): number => {
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.bone !== bone) continue;
      let same = true;
      for (let k = 0; k < 16; k++) {
        if (Math.abs(e.inv.elements[k] - inv.elements[k]) > 1e-4) {
          same = false;
          break;
        }
      }
      if (same) return i;
    }
    entries.push({ bone, inv: inv.clone() });
    return entries.length - 1;
  };
  const boneByName = new Map<string, THREE.Bone>();
  raw.traverse((o) => {
    if ((o as THREE.Bone).isBone) boneByName.set(o.name.replace(/\./g, ''), o as THREE.Bone);
  });

  // ── Merge geometry (bind space) ──
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const bIdx: number[] = [];
  const bW: number[] = [];
  const anc1: number[] = [];
  const anc2: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  const nm = new THREE.Matrix3();
  const restPos = (boneName: string): [THREE.Vector3, number] => {
    const bone = boneByName.get(boneName) ?? boneByName.get('Hips')!;
    // Rest position of the joint in bind space = translation of inverse(boneInverse)
    const sk = meshes[0].skeleton;
    let bi = sk.bones.indexOf(bone);
    if (bi < 0) bi = 0;
    const inv = sk.boneInverses[bi];
    const p = new THREE.Vector3().setFromMatrixPosition(inv.clone().invert());
    return [p, entryFor(sk.bones[bi], inv)];
  };
  const anchorCache = new Map<Seg, [THREE.Vector3, number, THREE.Vector3, number]>();
  const anchorsFor = (seg: Seg) => {
    let a = anchorCache.get(seg);
    if (!a) {
      const [p1, i1] = restPos(SEG_ANCHORS[seg][0]);
      const [p2, i2] = restPos(SEG_ANCHORS[seg][1]);
      a = [p1, i1, p2, i2];
      anchorCache.set(seg, a);
    }
    return a;
  };

  for (const sm of meshes) {
    const g = sm.geometry;
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const SI = g.attributes.skinIndex;
    const SW = g.attributes.skinWeight;
    const base = pos.length / 3;
    nm.getNormalMatrix(sm.bindMatrix);
    const mats = Array.isArray(sm.material) ? sm.material : [sm.material];
    const vColor: THREE.Color[] = new Array(P.count);
    const pick = (m: THREE.Material | undefined) => {
      const sm2 = m as THREE.MeshStandardMaterial | undefined;
      c.copy(sm2?.color ?? new THREE.Color(0x777777));
      const lum = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
      if (lum > 0.62) c.multiplyScalar(0.62 / lum);
      else if (lum < 0.05) c.offsetHSL(0, 0, 0.04);
      return c.clone();
    };
    if (g.groups.length && mats.length > 1) {
      const idx = g.index;
      for (const gr of g.groups) {
        const cc = pick(mats[gr.materialIndex ?? 0]);
        for (let k = gr.start; k < gr.start + gr.count; k++) {
          const vi = idx ? idx.getX(k) : k;
          vColor[vi] = cc;
        }
      }
    }
    const fallback = pick(mats[0]);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(sm.bindMatrix);
      pos.push(v.x, v.y, v.z);
      if (N) n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      else n.set(0, 1, 0);
      nor.push(n.x, n.y, n.z);
      const vc = vColor[i] ?? fallback;
      col.push(vc.r, vc.g, vc.b);
      let best = 0;
      let bestW = -1;
      const ids = [0, 0, 0, 0];
      const ws = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const j = SI.getComponent(i, k);
        const w = SW.getComponent(i, k);
        const bone = sm.skeleton.bones[j];
        ids[k] = bone ? entryFor(bone, sm.skeleton.boneInverses[j]) : 0;
        ws[k] = bone ? w : 0;
        if (w > bestW && bone) {
          bestW = w;
          best = j;
        }
      }
      const sum = ws[0] + ws[1] + ws[2] + ws[3] || 1;
      const seg = segOf(sm.skeleton.bones[best]?.name ?? '');
      const [p1, i1, p2, i2] = anchorsFor(seg);
      bIdx.push(ids[0], ids[1], ids[2], ids[3]);
      // w4 is implied (1 - x - y - z); its slot carries the sever mask.
      bW.push(ws[0] / sum, ws[1] / sum, ws[2] / sum, SEG_MASK[seg]);
      anc1.push(p1.x, p1.y, p1.z, i1);
      anc2.push(p2.x, p2.y, p2.z, i2);
    }
    if (g.index) {
      const ia = g.index;
      for (let k = 0; k < ia.count; k++) indices.push(base + ia.getX(k));
    } else {
      for (let k = 0; k < P.count; k++) indices.push(base + k);
    }
  }

  // ── Bake frames ──
  const rest = new Map<THREE.Bone, { q: THREE.Quaternion; p: THREE.Vector3 }>();
  for (const b of boneByName.values()) rest.set(b, { q: b.quaternion.clone(), p: b.position.clone() });
  const resetPose = () => {
    for (const [b, r] of rest) {
      b.quaternion.copy(r.q);
      b.position.copy(r.p);
    }
  };
  const find = (name: string) => clips.find((cl) => cl.name.toLowerCase() === name) ?? null;
  const mixer = new THREE.AnimationMixer(raw);
  const frames: Float32Array[] = [];
  const tmp = new THREE.Matrix4();
  const capture = () => {
    holder.updateMatrixWorld(true);
    const row = new Float32Array(entries.length * 16);
    for (let i = 0; i < entries.length; i++) {
      tmp.multiplyMatrices(entries[i].bone.matrixWorld, entries[i].inv);
      row.set(tmp.elements, i * 16);
    }
    frames.push(row);
  };
  const out: Partial<Record<CrowdClipName, CrowdClip>> = {};
  const bakeClip = (
    name: CrowdClipName,
    clip: THREE.AnimationClip | null,
    count: number,
    timeAt: (f: number, dur: number) => number,
    post?: (f: number) => void
  ) => {
    const start = frames.length;
    mixer.stopAllAction();
    resetPose();
    const action = clip ? mixer.clipAction(clip) : null;
    action?.reset().play();
    for (let f = 0; f < count; f++) {
      resetPose();
      if (clip && action) {
        mixer.setTime(timeAt(f, clip.duration));
      }
      post?.(f);
      capture();
    }
    action?.stop();
    out[name] = { start, count };
  };

  const idle = find('idle');
  const walk = find('walk');
  const run = find('run');
  const rot = (boneName: string, x: number, y: number, z: number) => {
    const b = boneByName.get(boneName);
    if (!b) return;
    b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ')));
  };

  const loopT = (count: number) => (f: number, dur: number) => (f / count) * dur;
  bakeClip('idle', idle, 24, loopT(24));
  bakeClip('walk', walk, Math.max(12, Math.round((walk?.duration ?? 1) * FRAME_RATE)), loopT(Math.max(12, Math.round((walk?.duration ?? 1) * FRAME_RATE))));
  const runCount = Math.max(12, Math.round((run?.duration ?? 0.7) * FRAME_RATE));
  bakeClip('run', run, runCount, loopT(runCount));
  // Panic sprint: running legs, arms thrown up and flailing over the head.
  bakeClip('panic', run, runCount, loopT(runCount), (f) => {
    const s = Math.sin((f / runCount) * Math.PI * 4);
    rot('UpperArmL', 0, 0, 0);
    rot('UpperArmL', -1.1 + s * 0.35, 0.2, 0.9 + s * 0.3);
    rot('UpperArmR', -1.1 - s * 0.35, -0.2, -0.9 + s * 0.3);
    rot('LowerArmL', 0, 0, 0.9 + s * 0.4);
    rot('LowerArmR', 0, 0, -0.9 + s * 0.4);
    rot('Head', 0.35 * s, 0, 0.25);
  });
  // Ragdoll in the air: limbs whipping around.
  bakeClip('flail', run, 16, (f, dur) => ((f * 0.37) % 1) * dur, (f) => {
    const a = Math.sin(f * 1.7);
    const b = Math.cos(f * 2.3);
    rot('UpperArmL', a * 1.4, 0, 1.2 + b * 0.6);
    rot('UpperArmR', b * 1.4, 0, -1.2 + a * 0.6);
    rot('LowerArmL', 0, 0, 1.3 * Math.abs(b));
    rot('LowerArmR', 0, 0, -1.3 * Math.abs(a));
    rot('UpperLegL', a * 0.9, 0, 0.3);
    rot('UpperLegR', -b * 0.9, 0, -0.3);
    rot('LowerLegL', -1.2 * Math.abs(a), 0, 0);
    rot('LowerLegR', -1.2 * Math.abs(b), 0, 0);
    rot('Head', b * 0.9, a * 0.6, 0);
  });
  // Broken body on the asphalt: sprawled, twisted neck, slow agonal twitching.
  bakeClip('dead', run, 20, (_f, dur) => dur * 0.24, (f) => {
    const tw = Math.sin((f / 20) * Math.PI * 2);
    const tw2 = Math.sin((f / 20) * Math.PI * 6);
    rot('UpperArmL', 0.4, 0, 1.15 + tw * 0.12);
    rot('UpperArmR', -0.3, 0, -0.7 + tw2 * 0.18);
    rot('LowerArmL', 0, 0, 1.6);
    rot('LowerArmR', 0, 0, -0.2 - tw2 * 0.3);
    rot('UpperLegL', 0.25, 0, 0.35);
    rot('UpperLegR', -0.15, 0.6, -0.2);
    rot('LowerLegR', -1.4 + tw * 0.2, 0, 0);
    rot('Head', 0.2, 1.1 + tw2 * 0.08, 0.5);
    rot('Neck', 0, 0.3, 0.2);
  });
  mixer.stopAllAction();
  resetPose();

  // Put the feet on the ground using the first idle frame.
  {
    const row = frames[out.idle!.start];
    let minY = Infinity;
    const m = new THREE.Matrix4();
    const acc = new THREE.Matrix4();
    for (let i = 0; i < pos.length / 3; i += 3) {
      acc.makeScale(0, 0, 0);
      const e = acc.elements;
      e[15] = 0;
      const w0 = bW[i * 4];
      const w1 = bW[i * 4 + 1];
      const w2 = bW[i * 4 + 2];
      const ws = [w0, w1, w2, Math.max(0, 1 - w0 - w1 - w2)];
      for (let k = 0; k < 4; k++) {
        if (ws[k] <= 0) continue;
        m.fromArray(row, bIdx[i * 4 + k] * 16);
        for (let q = 0; q < 16; q++) e[q] += m.elements[q] * ws[k];
      }
      v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(acc);
      if (v.y < minY) minY = v.y;
    }
    if (Number.isFinite(minY)) {
      const lift = new THREE.Matrix4().makeTranslation(0, -minY, 0);
      for (const row2 of frames) {
        for (let i = 0; i < entries.length; i++) {
          m.fromArray(row2, i * 16);
          m.premultiply(lift);
          row2.set(m.elements, i * 16);
        }
      }
    }
  }

  // ── Animation texture: width = matrices × 4 texels, height = frames ──
  const width = entries.length * 4;
  const height = frames.length;
  const data = new Float32Array(width * height * 4);
  for (let r = 0; r < height; r++) data.set(frames[r], r * width * 4);
  const animTex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  animTex.minFilter = THREE.NearestFilter;
  animTex.magFilter = THREE.NearestFilter;
  animTex.generateMipmaps = false;
  animTex.needsUpdate = true;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geometry.setAttribute('aBoneIdx', new THREE.Float32BufferAttribute(bIdx, 4));
  geometry.setAttribute('aBoneW', new THREE.Float32BufferAttribute(bW, 4));
  geometry.setAttribute('aAnc1', new THREE.Float32BufferAttribute(anc1, 4));
  geometry.setAttribute('aAnc2', new THREE.Float32BufferAttribute(anc2, 4));
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 12);

  return { key, gender, geometry, animTex, clips: out as Record<CrowdClipName, CrowdClip> };
}

/** Standard PBR material with GPU bone-texture skinning, limb severing and blood soaking. */
export function createCrowdMaterial(animTex: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.74,
    metalness: 0.03,
    envMapIntensity: 0.32,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAnimTex = { value: animTex };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform highp sampler2D uAnimTex;
attribute vec4 aBoneIdx;
attribute vec4 aBoneW;
attribute vec4 aAnc1;
attribute vec4 aAnc2;
attribute vec3 aCrowd;
varying vec3 vCPos;
varying float vBlood;
mat4 crowdBone(float idx, int row) {
  int x = int(idx + 0.5) * 4;
  return mat4(
    texelFetch(uAnimTex, ivec2(x, row), 0),
    texelFetch(uAnimTex, ivec2(x + 1, row), 0),
    texelFetch(uAnimTex, ivec2(x + 2, row), 0),
    texelFetch(uAnimTex, ivec2(x + 3, row), 0));
}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `int cRow = int(aCrowd.x + 0.5);
float cW4 = max(0.0, 1.0 - aBoneW.x - aBoneW.y - aBoneW.z);
mat4 cSkin = aBoneW.x * crowdBone(aBoneIdx.x, cRow) + aBoneW.y * crowdBone(aBoneIdx.y, cRow)
  + aBoneW.z * crowdBone(aBoneIdx.z, cRow) + cW4 * crowdBone(aBoneIdx.w, cRow);
vec3 objectNormal = normalize(mat3(cSkin) * normal);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = (cSkin * vec4(position, 1.0)).xyz;
int cHit = int(aCrowd.y + 0.5) & int(aBoneW.w + 0.5);
if (cHit != 0) {
  vec4 an = (cHit & 102) != 0 ? aAnc2 : aAnc1;
  transformed = (crowdBone(an.w, cRow) * vec4(an.xyz, 1.0)).xyz;
}
vCPos = position;
vBlood = aCrowd.z;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vCPos;
varying float vBlood;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float cbn = fract(sin(dot(floor(vCPos * 0.9), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
float cbn2 = fract(sin(dot(floor(vCPos * 2.7), vec3(39.346, 11.135, 83.155))) * 24634.6345);
float crowdBlood = clamp(smoothstep(1.0 - vBlood, 1.15 - vBlood, cbn * 0.7 + cbn2 * 0.3), 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.09, 0.003, 0.004), vec3(0.24, 0.012, 0.014), cbn2), crowdBlood * 0.93);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.32, crowdBlood);`
      );
  };
  mat.customProgramCacheKey = () => 'skinned-crowd-v1';
  return mat;
}
