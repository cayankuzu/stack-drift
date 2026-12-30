// What a car's paint and windows see while it drives: the lit shops, dark fronts and street lamps it passes.
// The sky picture knows nothing about the street, so the shader follows each mirrored ray to the rows of houses along the
// road and paints a simple city there. It costs a few sums per pixel and slides over the bonnet without a jump.
import * as THREE from 'three';
import { BLOCK_SIZE, HALF_ROAD, LAMP_ARM, LAMP_HEIGHT, LAMP_IN } from './worldGen';

const shared = { uCityNight: { value: 1 }, uCityOn: { value: 1 }, uCityAir: { value: new THREE.Color(0x223044) }, uCityWet: { value: 0 } };

export function setCityMirror(on: boolean, night: number, air: THREE.Color, wet: number) {
  shared.uCityOn.value = on ? 1 : 0;
  shared.uCityNight.value = night;
  shared.uCityAir.value.copy(air);
  shared.uCityWet.value = wet;
}

const BLOCK = BLOCK_SIZE.toFixed(1);
const WALL = (HALF_ROAD + 30).toFixed(1);
const LAMP = (LAMP_IN - LAMP_ARM * Math.SQRT1_2).toFixed(1);
const CURB = `${(LAMP_IN - LAMP_ARM).toFixed(1)}, ${(BLOCK_SIZE / 2).toFixed(1)}`;

const CITY = /* glsl */ `
  uniform float uCityNight;
  uniform float uCityOn;
  uniform vec3 uCityAir;
  uniform float uCityWet;
  varying vec3 vCity;
  varying float vCityFloor;
  float cHash(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
  /** rgb = light seen along the ray, a = how much of the sky it hides. */
  vec4 cityLook(vec3 r, float blur) {
    vec3 p = vCity;
    float up = p.y - vCityFloor;
    // The wet road below sends the picture back upside down and weaker
    float below = step(r.y, 0.0);
    vec3 q = vec3(r.x, abs(r.y) + 0.002, r.z);
    vec2 d = p.xz - floor(p.xz / ${BLOCK} + 0.5) * ${BLOCK};
    vec2 s = vec2(q.x < 0.0 ? -1.0 : 1.0, q.z < 0.0 ? -1.0 : 1.0);
    vec2 t2 = (s * ${WALL} - d) / (s * max(abs(q.xz), vec2(0.002)));
    float t = clamp(max(t2.x, t2.y), 2.0, 900.0);
    vec3 h = p + q * t;
    float y = up + q.y * t;
    float u = t2.x > t2.y ? h.z : h.x;
    float row = floor(dot(floor(h.xz / ${BLOCK} + 0.5), vec2(3.0, 7.0))) + (t2.x > t2.y ? s.x : s.y * 2.0);
    float soft = 1.2 + t * (0.012 + blur * 0.9);
    float lot = floor(u / 74.0);
    float tall = cHash(vec2(lot, row));
    float roof = tall < 0.24 ? 3.0 : mix(44.0, 170.0, tall * tall);
    float inLot = abs(fract(u / 74.0) - 0.5) * 74.0;
    float house = smoothstep(roof + soft, roof - soft, y) * smoothstep(35.0 + soft, 35.0 - soft, inLot);
    vec3 col = mix(uCityAir * 0.5, uCityAir * 0.1, uCityNight) * (0.7 + 0.6 * tall);
    // Windows, some of them lit
    vec2 w = vec2(u / 11.0, y / 16.0);
    vec2 cell = floor(w);
    vec2 f = abs(fract(w) - 0.5);
    float aa = soft / 11.0;
    float pane = smoothstep(0.3 + aa, 0.3 - aa, f.x) * smoothstep(0.32 + aa, 0.32 - aa, f.y);
    col += vec3(1.0, 0.72, 0.4) * pane * step(0.7, cHash(cell + row)) * 1.5 * uCityNight / (1.0 + aa * 2.0);
    // Shop fronts: a band of coloured light at eye level
    float shop = smoothstep(21.0 + soft, 21.0 - soft, y) * smoothstep(1.0, 4.0 + soft, y);
    float kind = cHash(vec2(floor(u / 24.0), row + 5.0));
    vec3 lit = kind < 0.35 ? vec3(1.0, 0.8, 0.5) : kind < 0.55 ? vec3(1.0, 0.25, 0.3) : kind < 0.72 ? vec3(0.35, 0.85, 1.0) : kind < 0.85 ? vec3(0.6, 1.0, 0.65) : vec3(0.08);
    col = mix(col, lit * mix(0.5, 2.4, uCityNight), shop * 0.85);
    float air = 1.0 - exp(-t * 0.0016);
    col = mix(col, uCityAir, air);
    // Street lamps on their arms over the corners and halfway along the block
    float tl = (${LAMP_HEIGHT.toFixed(1)} - up) / q.y;
    vec2 lp = p.xz + q.xz * tl;
    lp = abs(lp - floor(lp / ${BLOCK} + 0.5) * ${BLOCK});
    lp = lp.x < lp.y ? lp : lp.yx;
    lp = lp.y > 185.0 ? lp - vec2(${CURB}) : lp - ${LAMP};
    float size = 5.0 + tl * (0.02 + blur * 0.6);
    float lamp = tl > 0.0 && tl < 700.0 ? exp(-dot(lp, lp) / (size * size)) * 25.0 / (size * size) : 0.0;
    float far = 1.0 - smoothstep(380.0, 860.0, t);
    vec4 o = vec4(col, house * far);
    o.rgb = mix(o.rgb, vec3(1.0, 0.72, 0.42) * 14.0, clamp(lamp, 0.0, 1.0) * uCityNight);
    o.a = max(o.a, clamp(lamp, 0.0, 1.0) * uCityNight);
    float road = below * (1.0 - 0.35 * uCityWet);
    o.rgb *= 1.0 - road * 0.94;
    o.a = mix(o.a, max(o.a, 0.9), below * 0.85);
    return o;
  }
`;

// A copied material keeps its notes but not its shader hook, so the list of finished ones is kept here
const done = new WeakSet<THREE.Material>();

/** Lets a shiny material mirror the street. Combines with a hook the material already has. */
export function mirrorCity<T extends THREE.MeshStandardMaterial>(m: T): T {
  if (done.has(m)) return m;
  done.add(m);
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCity;\nvarying float vCityFloor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCity = (modelMatrix * vec4(position, 1.0)).xyz;\nvCityFloor = modelMatrix[3].y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${CITY}`).replace(
      '#include <lights_fragment_maps>',
      `#include <lights_fragment_maps>
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        if (uCityOn > 0.0) {
          vec4 cl = cityLook(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness * material.roughness);
          radiance = mix(radiance, cl.rgb, cl.a * smoothstep(0.75, 0.25, material.roughness));
          #ifdef USE_CLEARCOAT
            cl = cityLook(inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix), material.clearcoatRoughness * material.clearcoatRoughness);
            clearcoatRadiance = mix(clearcoatRadiance, cl.rgb, cl.a);
          #endif
        }
      #endif`
    );
  };
  m.customProgramCacheKey = () => `${key.call(m)}|city`;
  return m;
}
