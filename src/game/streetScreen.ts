// What the finished frame gets on top of the drawn city: the wet road mirrors what stands on it, the low sun throws
// shafts between the houses, mist lies in the streets, and speed smears the world past the car.
//
// Surfaces say how wet they are through the alpha channel (1 = dry, 0 = a mirror, see wetGround.ts). Everything that is
// drawn over a puddle raises that alpha again, so cars, blood and paint never shine like water.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { TERRAIN_GLSL } from './wetGround';

/** Depth of the city as it was drawn in this frame; the composer swaps its buffers, so the first pass notes it down. */
export const frameDepth: { tex: THREE.DepthTexture | null; readers: THREE.IUniform[] } = { tex: null, readers: [] };

export class StreetRenderPass extends RenderPass {
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    frameDepth.tex = readBuffer.depthTexture;
    for (const u of frameDepth.readers) u.value = frameDepth.tex;
  }
}

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const DEPTH_GLSL = /* glsl */ `
  uniform sampler2D tDepth;
  uniform mat4 uProj;
  uniform mat4 uProjInv;
  uniform mat4 uCamWorld;
  vec3 viewPos(vec2 uv, float d) { vec4 p = uProjInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  float viewZ(float d) { return -uProj[3][2] / (d * 2.0 - 1.0 + uProj[2][2]); }
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

const TRACE = /* glsl */ `
  uniform sampler2D tColor;
  uniform mat4 uView;
  uniform vec2 uFog;
  uniform float uTime;
  uniform float uRain;
  varying vec2 vUv;
  ${DEPTH_GLSL}
  ${TERRAIN_GLSL}
  void main() {
    gl_FragColor = vec4(0.0);
    float wet = 1.0 - texture2D(tColor, vUv).a;
    float d = texture2D(tDepth, vUv).x;
    if (wet < 0.03 || d >= 1.0) return;
    vec3 p = viewPos(vUv, d);
    float far = 1.0 - smoothstep(uFog.x, uFog.y * 0.85, -p.z);
    if (far <= 0.0) return;
    vec3 w = (uCamWorld * vec4(p, 1.0)).xyz;
    vec3 n = groundNormal(w.xz);
    // The film of water is never a perfect mirror: a slow swell, and rings while it rains
    vec2 q = w.xz * 0.55;
    n.xz += vec2(sin(q.x * 1.7 + q.y + uTime * 1.3), cos(q.y * 1.9 - q.x * 0.6 + uTime * 1.1)) * (0.004 + uRain * 0.012);
    vec3 vn = normalize(mat3(uView) * n);
    vec3 r = reflect(normalize(p), vn);
    p += vn * (0.25 - p.z * 0.0022);
    float grow = pow(320.0, 1.0 / float(STEPS));
    float t = 1.1 * (1.0 + ign(gl_FragCoord.xy) * (grow - 1.0));
    float prev = 0.0;
    for (int i = 0; i < STEPS; i++) {
      vec3 s = p + r * t;
      if (s.z > -0.8) break;
      vec4 c = uProj * vec4(s, 1.0);
      vec2 uv = c.xy / c.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      float gap = viewZ(texture2D(tDepth, uv).x) - s.z;
      if (gap > 0.0 && gap < max(5.0, (t - prev) * 1.6)) {
        float a = prev;
        float b = t;
        for (int k = 0; k < 5; k++) {
          float m = (a + b) * 0.5;
          vec4 e = uProj * vec4(p + r * m, 1.0);
          vec2 eu = e.xy / e.w * 0.5 + 0.5;
          if (viewZ(texture2D(tDepth, eu).x) - (p + r * m).z > 0.0) { b = m; uv = eu; } else a = m;
        }
        vec4 hit = texture2D(tColor, uv);
        if (hit.a > 0.55) { // the road does not mirror itself
          float edge = smoothstep(0.0, 0.07, uv.x) * smoothstep(1.0, 0.93, uv.x) * smoothstep(1.0, 0.86, uv.y) * smoothstep(0.0, 0.04, uv.y);
          float k = edge * far * (1.0 - smoothstep(200.0, 330.0, t));
          gl_FragColor = vec4(min(hit.rgb, vec3(7.0)) * k, k);
          return;
        }
      }
      prev = t;
      t *= grow;
    }
  }
`;

const SHAFTS = /* glsl */ `
  uniform sampler2D tColor;
  uniform vec2 uSun;
  varying vec2 vUv;
  ${DEPTH_GLSL}
  void main() {
    vec2 dir = (uSun - vUv) / float(TAPS) * 0.92;
    vec2 uv = vUv + dir * ign(gl_FragCoord.xy);
    float sum = 0.0;
    float w = 1.0;
    float all = 0.0;
    for (int i = 0; i < TAPS; i++) {
      float open = step(0.99999, texture2D(tDepth, uv).x);
      vec2 toSun = (uv - uSun) * vec2(1.6, 1.0);
      sum += open * w * exp(-dot(toSun, toSun) * 5.0);
      all += w;
      w *= 0.965;
      uv += dir;
    }
    gl_FragColor = vec4(vec3(sum / all), 1.0);
  }
`;

const MIX = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tMirror;
  uniform sampler2D tShafts;
  uniform vec2 uPixel;
  uniform float uMirror;
  uniform float uShaft;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uMistColor;
  uniform vec4 uMist; // density, height, ground level, most
  varying vec2 vUv;
  ${DEPTH_GLSL}
  void main() {
    vec4 c = texture2D(tColor, vUv);
    float d = texture2D(tDepth, vUv).x;
    vec3 p = viewPos(vUv, d);
    vec3 ray = mat3(uCamWorld) * normalize(p);
    float wet = clamp(1.0 - c.a, 0.0, 1.0) * uMirror;
    if (wet > 0.02 && d < 1.0) {
      // Rough wet asphalt pulls lights into long streaks, standing water keeps them sharp
      float still = smoothstep(0.5, 0.95, wet);
      float reach = mix(5.5, 0.9, still) * uPixel.y;
      vec4 m = vec4(0.0);
      float sum = 0.0;
      for (int i = -4; i <= 4; i++) {
        float f = float(i);
        float g = exp(-f * f * 0.11);
        m += texture2D(tMirror, vUv + vec2(sin(f * 2.4) * uPixel.x * mix(1.6, 0.4, still), f * reach)) * g;
        sum += g;
      }
      m /= sum;
      float graze = pow(1.0 - clamp(-ray.y, 0.0, 1.0), 4.0);
      float k = wet * (0.06 + 0.94 * graze) * 1.25;
      c.rgb = c.rgb * (1.0 - min(1.0, k) * m.a * 0.7) + m.rgb * k;
    }
    // Mist lies low and thickens with distance; towards the sun it glows
    float dist = min(length(p), 1400.0);
    float camY = uCamWorld[3].y - uMist.z;
    float dy = ray.y * dist;
    float low = abs(dy) < 0.5 ? exp(-max(camY, 0.0) / uMist.y) : uMist.y * (exp(-max(camY, 0.0) / uMist.y) - exp(-max(camY + dy, 0.0) / uMist.y)) / dy;
    float mist = min(uMist.w, 1.0 - exp(-uMist.x * dist * max(low, 0.0)));
    float toSun = max(dot(ray, uSunDir), 0.0);
    vec3 glow = uSunColor * (pow(toSun, 6.0) * 0.5 + pow(toSun, 48.0) * 0.6);
    c.rgb = mix(c.rgb, uMistColor + glow * uShaft, d < 1.0 ? mist : mist * 0.35);
    if (uShaft > 0.0) c.rgb += uSunColor * texture2D(tShafts, vUv).r * uShaft * (0.25 + 0.75 * toSun);
    gl_FragColor = vec4(c.rgb, 1.0);
  }
`;

export interface AirLook {
  /** Strength of the sun shafts, 0 = no sun to see. */
  shaft: number;
  sun: THREE.Color;
  sunDir: THREE.Vector3;
  mist: THREE.Color;
  /** Mist per unit of way, how high it reaches, and the most it may cover. */
  density: number;
  height: number;
  most: number;
  rain: number;
}

export class StreetScreenPass extends Pass {
  /** Switched by the automatic optimiser: takes the costly part away without new shader programs. */
  mirror = true;
  shafts = true;
  ground = 0;
  private camera: THREE.PerspectiveCamera;
  private quad = new FullScreenQuad();
  private trace: THREE.ShaderMaterial;
  private sun: THREE.ShaderMaterial;
  private mix: THREE.ShaderMaterial;
  private mirrorRT: THREE.WebGLRenderTarget;
  private shaftRT: THREE.WebGLRenderTarget;
  private look: AirLook | null = null;
  private time = 0;
  private v = new THREE.Vector3();
  private oldClear = new THREE.Color();

  constructor(camera: THREE.PerspectiveCamera, steps: number, private fog: THREE.Fog) {
    super();
    this.camera = camera;
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.mirrorRT = rt();
    this.shaftRT = rt();
    const shared = { tColor: { value: null }, tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() } };
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, number> = {}) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...shared, ...uniforms }, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.trace = make(TRACE, { uView: { value: new THREE.Matrix4() }, uFog: { value: new THREE.Vector2(400, 1200) }, uTime: { value: 0 }, uRain: { value: 0 } }, { STEPS: steps });
    this.sun = make(SHAFTS, { uSun: { value: new THREE.Vector2() } }, { TAPS: 26 });
    this.mix = make(MIX, {
      tMirror: { value: this.mirrorRT.texture },
      tShafts: { value: this.shaftRT.texture },
      uPixel: { value: new THREE.Vector2(1, 1) },
      uMirror: { value: 1 },
      uShaft: { value: 0 },
      uSunColor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMistColor: { value: new THREE.Color() },
      uMist: { value: new THREE.Vector4(0, 20, 0, 0) },
    });
  }

  setLook(look: AirLook) {
    this.look = look;
  }

  setSize(w: number, h: number) {
    this.mirrorRT.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.shaftRT.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    // One tap of the blur is a fixed share of the picture, so every resolution shows the same streaks
    this.mix.uniforms.uPixel.value.set((1 / w) * (h / 900) * 2, 2 / 900);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number) {
    const look = this.look;
    const cam = this.camera;
    const u = this.trace.uniforms;
    this.time = (this.time + deltaTime) % 1000;
    u.tColor.value = readBuffer.texture;
    u.tDepth.value = frameDepth.tex;
    u.uProj.value.copy(cam.projectionMatrix);
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uView.value.copy(cam.matrixWorldInverse);
    u.uFog.value.set(this.fog.near, this.fog.far);
    u.uTime.value = this.time;
    u.uRain.value = look?.rain ?? 0;
    const m = this.mix.uniforms;
    m.uMirror.value = this.mirror ? 1 : 0;

    const auto = renderer.autoClear;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.oldClear);
    renderer.autoClear = false;
    const draw = (mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
      renderer.setRenderTarget(to);
      this.quad.material = mat;
      this.quad.render(renderer);
    };
    if (this.mirror) draw(this.trace, this.mirrorRT);

    let shaft = 0;
    if (look && look.shaft > 0) {
      // Fades out as the sun leaves the picture and is gone behind the back
      const s = this.v.copy(look.sunDir).transformDirection(cam.matrixWorldInverse);
      if (s.z < -0.05) {
        const px = (s.x / -s.z) * cam.projectionMatrix.elements[0] * 0.5 + 0.5;
        const py = (s.y / -s.z) * cam.projectionMatrix.elements[5] * 0.5 + 0.5;
        const off = Math.max(0, Math.abs(px - 0.5) - 0.5, Math.abs(py - 0.5) - 0.5);
        shaft = look.shaft * Math.max(0, 1 - off / 0.7);
        this.sun.uniforms.uSun.value.set(px, py);
      }
      m.uSunColor.value.copy(look.sun);
      m.uSunDir.value.copy(look.sunDir);
    }
    if (shaft > 0.01 && this.shafts) draw(this.sun, this.shaftRT);
    else shaft = 0;
    m.uShaft.value = shaft;
    if (look) {
      m.uMistColor.value.copy(look.mist);
      m.uMist.value.set(look.density, look.height, this.ground, look.most);
    }
    draw(this.mix, this.renderToScreen ? null : writeBuffer);
    renderer.autoClear = auto;
    renderer.setClearColor(this.oldClear, alpha);
  }

  dispose() {
    this.mirrorRT.dispose();
    this.shaftRT.dispose();
    this.trace.dispose();
    this.sun.dispose();
    this.mix.dispose();
    this.quad.dispose();
  }
}
