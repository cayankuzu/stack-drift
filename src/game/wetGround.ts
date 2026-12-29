// Wet streets: standing water in the low places and along the kerbs, a damp film between them, rings while it rains.
// The shader tells the screen pass how much a spot mirrors through the alpha channel (1 = dry, 0 = a mirror).
import * as THREE from 'three';
import { BLOCK_SIZE, HALF_ROAD } from './worldGen';

/** The hills of worldGen.getTerrainHeight, for shaders. Keep both the same. */
export const TERRAIN_GLSL = /* glsl */ `
  float groundHeight(vec2 g) {
    float t = clamp((length(g - vec2(${(BLOCK_SIZE / 2).toFixed(1)}, 0.0)) - 190.0) / 380.0, 0.0, 1.0);
    float env = 0.72 + 0.36 * sin(g.x * 0.00055 + 0.6) * cos(g.y * 0.00048 - 0.4);
    float raw = 13.0 * sin(g.x * 0.002 + 0.35) * cos(g.y * 0.0018 - 0.5) + 7.5 * sin(g.x * 0.0036 - g.y * 0.0029 + 1.2) + 4.0 * cos(g.y * 0.0046 + g.x * 0.0016);
    return raw * env * t * t * (3.0 - 2.0 * t);
  }
  vec3 groundNormal(vec2 g) {
    float h = groundHeight(g);
    return normalize(vec3(h - groundHeight(g + vec2(4.0, 0.0)), 4.0, h - groundHeight(g + vec2(0.0, 4.0))));
  }
`;

/** Dice for the shader, rolled once: reading them is several times cheaper than working them out for every pixel. */
const dice = (() => {
  const d = new Uint8Array(256 * 256);
  let a = 20261;
  for (let i = 0; i < d.length; i++) d[i] = (a = (Math.imul(a, 1103515245) + 12345) >>> 0) >>> 16;
  const t = new THREE.DataTexture(d, 256, 256, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
})();
const shared = { uDice: { value: dice }, uWet: { value: 0 }, uRainOn: { value: 0 }, uWetTime: { value: 0 }, uSkyLow: { value: new THREE.Color() }, uSkyHigh: { value: new THREE.Color() } };

/** low / high: the sky just over the roofs and overhead, which is what still water shows where nothing stands in the way. */
export function setGroundWater(wet: number, rain: number, low: THREE.Color, high: THREE.Color) {
  shared.uSkyLow.value.copy(low);
  shared.uSkyHigh.value.copy(high);
  shared.uWet.value = wet;
  shared.uRainOn.value = rain;
}
let fine = true;
const grounds = new Set<THREE.Material>();
/** Weak devices leave out stains, tar patches and rain rings; their program does not even contain them. */
export function setGroundDetail(on: boolean) {
  if (fine === on) return;
  fine = on;
  for (const m of grounds) m.needsUpdate = true;
}
export function tickGroundWater(dt: number) {
  shared.uWetTime.value = (shared.uWetTime.value + dt) % 600;
}

const PUDDLES = /* glsl */ `
  uniform float uWet;
  uniform float uRainOn;
  uniform float uWetTime;
  uniform float uHolds; // how well this ground holds water
  uniform vec3 uSkyLow;
  uniform vec3 uSkyHigh;
  uniform sampler2D uDice;
  uniform float uSlab; // size of one paving slab, 0 = tar
  varying vec3 vGround;
  varying float vFlat;
  float wHash(vec2 p) { return texelFetch(uDice, ivec2(floor(p)) & 255, 0).r; }
  float wNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    return textureLod(uDice, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r;
  }
  float waterAt(vec2 g) {
    float n = wNoise(g * 0.021) * 0.56 + wNoise(g * 0.067 + 7.3) * 0.31;
    #ifdef FINE_GROUND
      n += wNoise(g * 0.23 + 3.1) * 0.13;
    #else
      n += 0.065;
    #endif
    // Rain runs to the kerb
    vec2 b = mod(g, ${BLOCK_SIZE.toFixed(1)});
    b = min(b, ${BLOCK_SIZE.toFixed(1)} - b);
    float kerb = min(b.x, b.y) < ${HALF_ROAD.toFixed(1)} ? smoothstep(16.0, 1.0, ${HALF_ROAD.toFixed(1)} - min(b.x, b.y)) : 0.0;
    float edge = mix(0.72, 0.5, uWet);
    return smoothstep(edge, edge + 0.17, n + kerb * 0.1);
  }
  vec2 rainRings(vec2 g) {
    vec2 sum = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      vec2 p = g * 0.42 + float(k) * 17.7;
      vec2 i = floor(p);
      float h = wHash(i);
      float age = fract(uWetTime * (0.9 + h * 0.5) + h * 9.0);
      vec2 d = fract(p) - 0.5 - (vec2(h, wHash(i + 3.7)) - 0.5) * 0.4;
      float r = length(d);
      float ring = sin((r - age * 0.46) * 46.0) * smoothstep(0.09, 0.0, abs(r - age * 0.46)) * (1.0 - age);
      sum += d / max(r, 0.02) * ring;
    }
    return sum;
  }
`;

/** Paving stones with joints, or tar with patches, joints and oil: the photo alone repeats and looks like sand from a car. */
const SURFACE = /* glsl */ `
  float gJoint = 0.0;
  vec2 gEdge = vec2(0.0);
  // Outside the branches: phones return garbage for a derivative taken inside one
  float gPixel = max(fwidth(vGround.x), fwidth(vGround.z));
  if (vFlat > 0.8) {
    vec2 g = vGround.xz;
    float gFar = smoothstep(520.0, 160.0, length(vViewPosition));
    float tone = wNoise(g * 0.03 + 4.0);
    #ifdef FINE_GROUND
    tone = tone * 0.33 + wNoise(g * 0.009) * 0.45 + wNoise(g * 0.21 + 9.0) * 0.22;
    #endif
    if (uSlab > 0.0) {
      vec2 s = g / uSlab;
      s.x += mod(floor(s.y), 2.0) * 0.5;
      vec2 id = floor(s);
      vec2 f = fract(s) - 0.5;
      float px = gPixel / uSlab;
      vec2 e = 0.5 - abs(f);
      float line = 0.022;
      gJoint = (1.0 - smoothstep(line, line + max(px, 0.012), min(e.x, e.y))) * clamp(1.3 - px * 3.0, 0.0, 1.0) * gFar;
      gEdge = (e.x < e.y ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y))) * smoothstep(line * 3.2, line, min(e.x, e.y)) * clamp(1.0 - px * 6.0, 0.0, 1.0);
      float one = wHash(id + 0.5);
      diffuseColor.rgb *= mix(1.0, 0.8 + 0.36 * one, gFar) * (0.72 + tone * 0.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.8, 0.74), step(0.86, one) * gFar);
      diffuseColor.rgb *= 1.0 - gJoint * 0.68;
      // Trodden gum and drips
      #ifdef FINE_GROUND
      vec2 sp = floor(g * 0.9);
      float dot1 = length(fract(g * 0.9) - 0.5 - (vec2(wHash(sp), wHash(sp + 5.1)) - 0.5) * 0.6);
      diffuseColor.rgb *= 1.0 - 0.42 * step(0.93, wHash(sp + 2.2)) * smoothstep(0.2, 0.12, dot1) * gFar;
      #endif
    } else {
      diffuseColor.rgb *= 0.7 + tone * 0.56;
      #ifdef FINE_GROUND
      // Squares cut out and filled with younger tar, their edges sealed
      vec2 pc = floor(g / 58.0);
      float ph = wHash(pc + 3.3);
      if (ph > 0.72) {
        vec2 half1 = vec2(6.0 + wHash(pc + 1.7) * 14.0, 3.5 + wHash(pc + 2.2) * 8.0);
        vec2 pf = abs(g - (pc + 0.5) * 58.0 - (vec2(wHash(pc), wHash(pc + 8.1)) - 0.5) * 14.0) - half1;
        float edge = max(pf.x, pf.y) + (wNoise(g * 1.4) - 0.5) * 0.7;
        diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.3, -0.3, edge) - 0.25 * smoothstep(0.7, 0.1, abs(edge)) * gFar;
      }
      // Oil drips down the lanes
      float oil = smoothstep(0.7, 0.86, wNoise(g * vec2(0.16, 0.16) + 31.0)) * smoothstep(0.45, 0.7, wNoise(g * 0.7 + 2.0));
      diffuseColor.rgb *= 1.0 - 0.38 * oil;
      #endif
    }
  }
`;

/**
 * Headlights graze the road so flatly that plain shading leaves it black. Real tar is rough and road paint is full of
 * glass beads: both send the beam back to the driver. Uses the beam as the light loop left it, shadows included.
 */
function throwBack(fragment: string, gain: number): string {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  const at = chunk.indexOf('RE_Direct(', chunk.indexOf('getSpotLightInfo('));
  const end = chunk.indexOf(';', at) + 1;
  return fragment.replace('#include <lights_fragment_begin>', `${chunk.slice(0, end)}\n reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor ) * ${gain.toFixed(2)} * smoothstep( 4.0, 75.0, distance( geometryPosition, spotLight.position ) );\n${chunk.slice(end)}`);
}
export function roadPaint(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = throwBack(s.fragmentShader, 1.1);
  };
  m.customProgramCacheKey = () => 'road-paint';
}

/** Makes a ground material hold water. holds: 1 = road, 0.5 = paving, 0 = grass. slab: size of a paving stone, 0 = tar. */
export function wetGround(m: THREE.MeshStandardMaterial, holds: number, slab = 0) {
  const uHolds = { value: holds };
  const uSlab = { value: slab };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uHolds, uSlab });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;\nvarying float vFlat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xyz;\nvFlat = normalize(mat3(modelMatrix) * normal).y;');
    s.fragmentShader = throwBack(s.fragmentShader, 2.3)
      .replace('#include <common>', `#include <common>\n${fine ? '#define FINE_GROUND\n' : ''}${PUDDLES}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${SURFACE}`)
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `#include <roughnessmap_fragment>
        float wPool = 0.0;
        float wShine = 0.0;
        if (uWet > 0.0 && uHolds > 0.0 && vFlat > 0.8) {
          wPool = waterAt(vGround.xz) * min(1.0, uWet * 4.0) * uHolds;
          wPool = max(wPool, gJoint * uWet * 0.55);
          wShine = max(wPool, uWet * uHolds * (0.42 + 0.3 * wNoise(vGround.xz * 0.05 + 11.0)));
          roughnessFactor = mix(roughnessFactor, 0.045, wPool);
          diffuseColor.rgb *= 1.0 - wPool * 0.34;
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        if (dot(gEdge, gEdge) > 0.0) normal = normalize(normal + mat3(viewMatrix) * vec3(gEdge.x, 0.0, gEdge.y) * 0.35);
        if (wPool > 0.01) {
          vec3 wUp = nonPerturbedNormal;
          #ifdef FINE_GROUND
          if (uRainOn > 0.0) wUp = normalize(wUp + mat3(viewMatrix) * vec3(rainRings(vGround.xz), 0.0).xzy * 0.16 * uRainOn);
          #endif
          normal = normalize(mix(normal, wUp, wPool * 0.96));
        }`
      )
      .replace(
        '#include <lights_fragment_maps>',
        /* glsl */ `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          if (wShine > 0.0) {
            vec3 wr = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
            radiance = mix(radiance, mix(uSkyLow, uSkyHigh, smoothstep(0.0, 0.7, wr.y)), min(1.0, wShine * 1.6));
          }
        #endif`
      )
      // A mirror of water throws moon and police lamps back hundreds of times too bright: the glare levels off instead of burning a white hole
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular /= 1.0 + max3(reflectedLight.directSpecular) / 0.8;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 1.0 - wShine;');
  };
  m.customProgramCacheKey = () => (fine ? 'wet-ground' : 'wet-ground-plain');
  grounds.add(m);
}
