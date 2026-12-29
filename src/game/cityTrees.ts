// Street trees modelled in Blender (tools/build_trees.py): photographed leaf sprigs on real branches, one draw call each.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const UNITS = 5.9; // game units per metre
const trees = new Map<string, THREE.BufferGeometry>();
let material: THREE.MeshStandardMaterial | null = null;

export function setCityTrees(gltf: GLTF | null, map: THREE.Texture | null) {
  if (!gltf || !map) return;
  map.flipY = false;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;
  material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.82, metalness: 0, alphaTest: 0.42, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  // The sprigs carry the crown's normals: both faces of a card must shade the same, so the usual back-face flip is left out
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;');
  };
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld).scale(UNITS, UNITS, UNITS);
    g.computeBoundingSphere();
    trees.set(m.name, g);
  });
}

export function cityTree(kind: 'oak' | 'pine', variant: number): THREE.Mesh | null {
  const g = trees.get(`${kind}_${variant % (kind === 'oak' ? 3 : 2)}`);
  if (!g || !material) return null;
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
