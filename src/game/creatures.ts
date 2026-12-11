// Human-only character rig builder (ZERO animals, ZERO hand-modeled blocky fallback characters).
// Primary high-density street crowds use GPU-instanced real Quaternius GLBs via src/game/crowd.ts.
import * as THREE from 'three';
import { AnimatedInstance, realisticAssets } from './realisticAssets';
import type { LivingSpawn } from './worldGen';

export interface LivingRig {
  root: THREE.Group;
  anim?: AnimatedInstance;
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function buildLivingRig(s: LivingSpawn): LivingRig {
  const root = new THREE.Group();
  const anim = realisticAssets.createHuman(s.primaryColor, hashId(s.id));
  if (anim) {
    root.add(anim.object);
    return { root, anim };
  }
  return { root };
}
