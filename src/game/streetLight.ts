// Street lamps that really light the street. A light per lamp would cost far too much, but the lamps stand on a fixed grid:
// every lit surface works out from its own place which four lamps can reach it and reads their colour and height from a small
// table. So the price is the same for one lamp as for four hundred, and cars, people and house fronts are lit as well.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLOCK_SIZE, CityCell, groundHeightAt, LAMP_ARM, LAMP_HEIGHT, LAMP_IN, LampProp } from './worldGen';

/** x: how bright the lamps burn now, y: what a failing lamp gives at this moment, z: 1 = also the lamps across the road. */
const street = new Float32Array([0, 1, 1, 0]);
const SIDE = 64; // lamps repeat in the table every 64 quarter blocks, far beyond what is loaded at a time
const table = new Float32Array(SIDE * SIDE * 4);
const lampTable = new THREE.DataTexture(table, SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType);
lampTable.needsUpdate = true;
// Every material gets copies of the standard values; this table has to stay one and the same
lampTable.clone = () => lampTable;

const B = BLOCK_SIZE.toFixed(1);
const Q = BLOCK_SIZE / 4;
const CORNER = LAMP_IN - LAMP_ARM * Math.SQRT1_2;
const CURB = LAMP_IN - LAMP_ARM;
const FAILING = 1000;

THREE.ShaderChunk.lights_pars_begin += /* glsl */ `
#ifndef STREET_LIGHT
#define STREET_LIGHT
uniform vec4 uStreet;
uniform highp sampler2D uLamps;
vec3 lampAt(vec2 at, vec3 p, vec3 n) {
  vec4 l = texelFetch(uLamps, ivec2(floor((at + 20.0) / ${Q.toFixed(1)})) & ${SIDE - 1}, 0);
  if (l.a > ${(FAILING / 2).toFixed(1)}) { l.a -= ${FAILING.toFixed(1)}; l.rgb *= uStreet.y; }
  vec3 d = vec3(at.x, l.a, at.y) - p;
  float r2 = dot(d.xz, d.xz);
  float far = max(0.0, 1.0 - r2 / 36100.0);
  float len2 = r2 + d.y * d.y + 1.0;
  float inv = inversesqrt(len2);
  // The hood throws the light down: nothing above the lamp, little to the sides
  float cone = smoothstep(0.04, 0.5, d.y * inv);
  return l.rgb * (far * far * cone * clamp(dot(n, d) * inv * 0.88 + 0.12, 0.0, 1.0) * 5200.0 / (len2 + 1500.0));
}
vec3 streetLight(vec3 p, vec3 n) {
  vec2 c = floor(p.xz / ${B} + 0.5) * ${B};
  vec2 q = p.xz - c;
  vec2 s = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.0 ? -1.0 : 1.0);
  bool along = abs(q.x) < abs(q.y);
  vec2 mid = along ? vec2(${CURB.toFixed(2)}, ${(BLOCK_SIZE / 2).toFixed(1)}) : vec2(${(BLOCK_SIZE / 2).toFixed(1)}, ${CURB.toFixed(2)});
  vec3 e = lampAt(c + s * ${CORNER.toFixed(2)}, p, n) + lampAt(c + s * mid, p, n);
  if (uStreet.z > 0.5) {
    vec2 o = s * (along ? vec2(-1.0, 1.0) : vec2(1.0, -1.0));
    e += lampAt(c + o * ${CORNER.toFixed(2)}, p, n) + lampAt(c + o * mid, p, n);
  }
  return e * uStreet.x;
}
#endif
`;
THREE.ShaderChunk.lights_fragment_begin += /* glsl */ `
if (uStreet.x > 0.0) {
  vec3 lampLight = streetLight(((vec4(geometryPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz, normalize((vec4(geometryNormal, 0.0) * viewMatrix).xyz));
  #if defined( STANDARD )
    // Metal paint swallows plain light; without a little of it cars would drive black under the lamps
    reflectedLight.directDiffuse += lampLight * BRDF_Lambert(mix(material.diffuseContribution, material.diffuseColor, 0.35));
  #elif !defined( TOON )
    reflectedLight.directDiffuse += lampLight * BRDF_Lambert(material.diffuseColor);
  #endif
}
`;
for (const kind of ['standard', 'physical', 'lambert', 'phong', 'toon'])
  Object.assign(THREE.ShaderLib[kind].uniforms, { uStreet: { value: street }, uLamps: { value: lampTable } });

const SODIUM = new THREE.Color(5.6, 2.75, 0.95);
const LED = new THREE.Color(2.9, 3.4, 4.1);
const MERCURY = new THREE.Color(2.5, 3.9, 2.9);
const RED = new THREE.Color(4.6, 0.5, 0.35);
const BULB = new THREE.Color(4.8, 2.9, 1.3);

interface Lamp {
  prop: LampProp;
  x: number;
  y: number;
  ground: number;
  color: THREE.Color;
  failing: boolean;
  gone: boolean;
  /** The pole across the road fell and took the wires with it. */
  cut: boolean;
}

/** The hood and the pole, about 8 m high as in a real street. */
export function lampPole(): THREE.BufferGeometry[] {
  const h = LAMP_HEIGHT;
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, h - 7, 0), new THREE.Vector3(0.6, h + 0.6, 0), new THREE.Vector3(LAMP_ARM - 2, h + 1.1, 0));
  return [
    new THREE.CylinderGeometry(1.15, 1.45, 5, 8).translate(0, 2.5, 0),
    new THREE.CylinderGeometry(0.48, 0.85, h - 11, 7).translate(0, 4.6 + (h - 11) / 2, 0),
    new THREE.TubeGeometry(curve, 7, 0.36, 5, false),
    new THREE.BoxGeometry(6.4, 0.9, 2.5).translate(LAMP_ARM, h + 1.1, 0),
    new THREE.BoxGeometry(2.6, 1.3, 1.7).translate(LAMP_ARM - 3.6, h + 1.3, 0),
  ];
}

/** Where the slack wire hangs, u = 0 at this pole and 1 at the one across the road. */
const SPAN = LAMP_IN * 2;
const sag = (u: number, top: number, deep: number) => top - deep * 4 * u * (1 - u);
function spanWires(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const [top, deep, side] of [[41, 6, 0], [38, 4, 0.8], [36.5, 7.5, -0.9]]) {
    const pts = Array.from({ length: 13 }, (_, i) => new THREE.Vector3((i / 12) * SPAN, sag(i / 12, top, deep), side));
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.13, 3, false));
  }
  return painted(mergeGeometries(parts)!, 0x0c0d0f);
}
function spanLights(): THREE.BufferGeometry {
  return mergeGeometries(
    Array.from({ length: 15 }, (_, i) => {
      const u = (i + 1) / 16;
      return new THREE.OctahedronGeometry(0.75, 0).translate(u * SPAN, sag(u, 41, 6) - 1.1, 0);
    })
  )!;
}
function painted(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

const MAX = 420;

/** All lamps of the loaded city in three draw calls: poles, bulbs and the light hanging in the damp air. */
export class StreetLamps {
  public readonly group = new THREE.Group();
  private readonly cells = new Map<string, Lamp[]>();
  private readonly poles: THREE.InstancedMesh;
  private readonly bulbs: THREE.InstancedMesh;
  private readonly beams: THREE.InstancedMesh;
  private readonly wires: THREE.InstancedMesh;
  private readonly lanterns: THREE.InstancedMesh;
  private readonly air: THREE.ShaderMaterial;
  private readonly at = new THREE.Vector2(1e9, 0);
  private readonly m = new THREE.Matrix4();
  private readonly flat = new THREE.Matrix4();
  private near: Lamp | null = null;
  private failing: { i: number; color: THREE.Color }[] = [];
  private changed = true;
  private flicker = 1;
  private next = 0;

  constructor(pole: THREE.BufferGeometry, metal: THREE.Material, bulb: THREE.Material) {
    this.poles = new THREE.InstancedMesh(pole, metal, MAX);
    this.bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 0.4, 1.8).translate(LAMP_ARM, LAMP_HEIGHT + 0.5, 0), bulb, MAX);
    this.air = new THREE.ShaderMaterial({
      uniforms: { uAir: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vTint;
        varying float vUp;
        varying float vEdge;
        varying float vFar;
        void main() {
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vec4 v = viewMatrix * w;
          vec3 n = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vEdge = abs(dot(n, normalize(v.xyz)));
          vUp = uv.y;
          vFar = smoothstep(900.0, 260.0, -v.z) * smoothstep(12.0, 60.0, -v.z);
          vTint = instanceColor;
          gl_Position = projectionMatrix * v;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAir;
        varying vec3 vTint;
        varying float vUp;
        varying float vEdge;
        varying float vFar;
        void main() {
          float a = vEdge * vEdge * vUp * vUp * vFar * uAir;
          gl_FragColor = vec4(vTint * a, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    const h = LAMP_HEIGHT;
    this.beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.4, 36, h, 14, 1, true).translate(LAMP_ARM, h / 2, 0), this.air, MAX);
    this.beams.renderOrder = 6;
    this.wires = new THREE.InstancedMesh(spanWires(), metal, 160);
    this.lanterns = new THREE.InstancedMesh(spanLights(), bulb, 160);
    for (const m of [this.poles, this.bulbs, this.beams, this.wires, this.lanterns]) {
      m.frustumCulled = false; // they stand all around the player
      m.count = 0;
      m.matrixAutoUpdate = false;
      this.group.add(m);
    }
    for (const m of [this.bulbs, this.beams, this.lanterns]) m.setColorAt(0, new THREE.Color(1, 1, 1));
  }

  /** burn: 0 = day, 1 = night. air: how much of the light hangs in the air. wide: also light from across the road. */
  public setLook(burn: number, air: number, wide: boolean) {
    street[0] = burn;
    street[2] = wide ? 1 : 0;
    this.air.uniforms.uAir.value = air * burn;
    this.beams.visible = air * burn > 0;
  }

  public add(key: string, cell: CityCell, gone: ReadonlySet<string>) {
    if (this.cells.has(key)) return;
    const list = cell.lamps.map((prop): Lamp => {
      const ground = groundHeightAt(prop.x, prop.y);
      const kind = prop.kind;
      return {
        prop,
        x: prop.x + Math.cos(prop.rot) * LAMP_ARM,
        y: prop.y - Math.sin(prop.rot) * LAMP_ARM,
        ground,
        color: kind === 'led' ? LED : kind === 'mercury' ? MERCURY : SODIUM,
        failing: prop.state === 'failing',
        gone: gone.has(prop.id),
        cut: false,
      };
    });
    this.cells.set(key, list);
    for (const l of list) this.write(l);
    this.changed = true;
  }

  public remove(key: string) {
    if (this.cells.delete(key)) this.changed = true;
  }

  public clear() {
    this.cells.clear();
    table.fill(0);
    lampTable.needsUpdate = true;
    this.changed = true;
  }

  /** Knocked over: its light goes out and the caller takes over the falling pole. */
  public knock(key: string, id: string) {
    const l = this.cells.get(key)?.find((o) => o.prop.id === id);
    if (!l) return;
    l.gone = true;
    for (const list of this.cells.values())
      for (const o of list)
        if (o.prop.span && Math.hypot(o.prop.x + Math.cos(o.prop.rot) * SPAN - l.prop.x, o.prop.y - Math.sin(o.prop.rot) * SPAN - l.prop.y) < 9) o.cut = true;
    this.write(l);
    this.changed = true;
  }

  private write(l: Lamp) {
    const i = ((Math.floor((l.x + 20) / Q) & (SIDE - 1)) + (Math.floor((l.y + 20) / Q) & (SIDE - 1)) * SIDE) * 4;
    const on = !l.gone && l.prop.state !== 'dead';
    table[i] = on ? l.color.r : 0;
    table[i + 1] = on ? l.color.g : 0;
    table[i + 2] = on ? l.color.b : 0;
    table[i + 3] = l.ground + LAMP_HEIGHT + (l.failing ? FAILING : 0);
    lampTable.needsUpdate = true;
  }

  /** close: hide a pole that stands right in front of the lens. */
  public update(dt: number, camX: number, camZ: number, close: boolean) {
    // A failing lamp stutters, stays dark for a moment and catches again
    this.next -= dt;
    if (this.next <= 0) {
      this.flicker = this.flicker > 0.5 ? Math.random() * 0.35 : 0.75 + Math.random() * 0.25;
      this.next = this.flicker > 0.5 ? (Math.random() < 0.6 ? 0.04 + Math.random() * 0.12 : 0.6 + Math.random() * 2.4) : Math.random() < 0.8 ? 0.03 + Math.random() * 0.08 : 0.4 + Math.random();
      street[1] = this.flicker;
      if (this.failing.length) {
        for (const f of this.failing) {
          tint.copy(f.color).multiplyScalar(this.flicker);
          this.bulbs.setColorAt(f.i, tint);
          this.beams.setColorAt(f.i, tint);
        }
        this.bulbs.instanceColor!.needsUpdate = this.beams.instanceColor!.needsUpdate = true;
      }
    }
    let near: Lamp | null = null;
    if (close)
      for (const list of this.cells.values()) {
        const p = list[0]?.prop;
        if (!p || Math.abs(p.x - camX) > BLOCK_SIZE || Math.abs(p.y - camZ) > BLOCK_SIZE) continue;
        for (const l of list) if (Math.hypot(l.prop.x - camX, l.prop.y - camZ) < 26) near = l;
      }
    if (!this.changed && near === this.near && Math.hypot(this.at.x - camX, this.at.y - camZ) < 90) return;
    this.changed = false;
    this.near = near;
    this.at.set(camX, camZ);
    this.failing = [];
    let poles = 0;
    let lit = 0;
    let wires = 0;
    let lanterns = 0;
    for (const list of this.cells.values())
      for (const l of list) {
        const d = Math.hypot(l.prop.x - camX, l.prop.y - camZ);
        if (l.gone || d > 1250) continue;
        // The poles halfway along the block carry the wires over to the other side of the road
        if (l.prop.span && !l.cut && d < 900 && wires < 160) {
          this.m.makeRotationY(l.prop.rot).setPosition(l.prop.x, l.ground, l.prop.y);
          this.wires.setMatrixAt(wires++, this.m);
          if (l.prop.span !== 'wire') {
            this.lanterns.setMatrixAt(lanterns, this.m);
            this.lanterns.setColorAt(lanterns++, l.prop.span === 'red' ? RED : BULB);
          }
        }
        if (l === near) continue;
        this.m.makeRotationY(l.prop.rot).setPosition(l.prop.x, l.ground, l.prop.y);
        if (d < 850 && poles < MAX) this.poles.setMatrixAt(poles++, this.m);
        if (l.prop.state === 'dead' || lit >= MAX) continue;
        this.bulbs.setMatrixAt(lit, this.m);
        this.beams.setMatrixAt(lit, this.m);
        tint.copy(l.color).multiplyScalar(l.failing ? this.flicker : 1);
        this.bulbs.setColorAt(lit, tint);
        this.beams.setColorAt(lit, tint);
        if (l.failing) this.failing.push({ i: lit, color: l.color });
        lit++;
      }
    this.poles.count = poles;
    this.bulbs.count = this.beams.count = lit;
    this.wires.count = wires;
    this.lanterns.count = lanterns;
    this.wires.instanceMatrix.needsUpdate = this.lanterns.instanceMatrix.needsUpdate = this.lanterns.instanceColor!.needsUpdate = true;
    this.poles.instanceMatrix.needsUpdate = this.bulbs.instanceMatrix.needsUpdate = this.beams.instanceMatrix.needsUpdate = true;
    this.bulbs.instanceColor!.needsUpdate = this.beams.instanceColor!.needsUpdate = true;
    this.group.matrixWorld.copy(this.flat);
  }
}
const tint = new THREE.Color();

// Without a sky picture (weak cards) window panes and paint would be black holes: they mirror the colour of the sky instead.
THREE.ShaderChunk.lights_fragment_maps += /* glsl */ `
#if defined( STANDARD ) && defined( RE_IndirectSpecular ) && ! defined( USE_ENVMAP ) && NUM_HEMI_LIGHTS > 0
{
  float skyUp = smoothstep(-0.15, 0.75, inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix).y);
  vec3 skyMirror = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, skyUp) * 0.55;
  radiance += skyMirror;
  #ifdef USE_CLEARCOAT
    clearcoatRadiance += skyMirror;
  #endif
}
#endif
`;
