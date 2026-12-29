import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

/**
 * Ambient occlusion in street scale (5.9 units = 1 m). It reads the depth the city has just been drawn with, so the
 * scene is not drawn a second time; glows, blood mist and light cones write no depth and so cast no shade.
 */
class StreetAO extends GTAOPass {
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    this.gtaoMaterial.uniforms.tDepth.value = readBuffer.depthTexture;
    this.pdMaterial.uniforms.tDepth.value = readBuffer.depthTexture;
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

/** The composer's target needs a depth texture for the pass above. */
export const sceneDepth = () => new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);

export function makeContactShadows(scene: THREE.Scene, camera: THREE.Camera): GTAOPass {
  const pass = new StreetAO(scene, camera, 512, 512, { depthTexture: sceneDepth() });
  pass.updateGtaoMaterial({ radius: 7, distanceExponent: 1.5, thickness: 7, scale: 1.25, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  pass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1.5, rings: 2, samples: 10 });
  pass.blendIntensity = 0.85;
  return pass;
}
