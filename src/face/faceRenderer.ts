import { DriverId, getDriverById } from '../game/drivers';
import { faceFrag, FACE_VERT } from './faceShader';
import { FacePose, POSE_KEYS } from './facePose';

const IDS: DriverId[] = ['butcher', 'rotskull', 'psycho', 'clown', 'plague', 'revenant'];
/** fat, gaunt */
const TRAITS: Record<DriverId, [number, number]> = {
  butcher: [1, 0], rotskull: [0, 0.75], psycho: [0.12, 0.3], clown: [0.3, 0.2], plague: [0, 0], revenant: [0, 1],
};
const UNDER: Record<DriverId, [number, number, number]> = {
  butcher: [0.62, 0.12, 0.08], rotskull: [0.34, 0.42, 0.14], psycho: [0.36, 0.2, 0.55], clown: [0.62, 0.1, 0.3], plague: [0.16, 0.5, 0.24], revenant: [0.16, 0.34, 0.5],
};

const lin = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.pow(v / 255, 2.2);
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
};

type Prog = { p: WebGLProgram; ready: boolean; loc: Record<string, WebGLUniformLocation | null> };
const UNIFORMS = ['uRes', 'uT', 'P', 'uHead', 'uFlash', 'uSkin', 'uEye', 'uHair', 'uCloth', 'uUnder', 'uTrait', 'uLevels', 'uNoise'];

let canvas: HTMLCanvasElement | null = null;
let gl: WebGL2RenderingContext | null = null;
let parallel: { COMPLETION_STATUS_KHR: number } | null = null;
let failed = false;
let programs = new Map<DriverId, Prog>();
const buf = new Float32Array(POSE_KEYS.length);

function start(): WebGL2RenderingContext | null {
  if (gl || failed || typeof document === 'undefined') return gl;
  canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 150;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    canvas = gl = null;
    programs = new Map();
  });
  gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) {
    failed = true;
    return null;
  }
  parallel = gl.getExtension('KHR_parallel_shader_compile');
  // Two lattice slices per texel (R = this z, G = next z), so one bilinear fetch is a 3D noise sample
  const N = 256;
  const g = new Uint8Array(N * N);
  let seed = 9176;
  for (let i = 0; i < g.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    g[i] = (seed >> 15) & 255;
  }
  const data = new Uint8Array(N * N * 2);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      data[(y * N + x) * 2 + 1] = g[y * N + x];
      data[(y * N + x) * 2] = g[((y + 239) % N) * N + ((x + 37) % N)];
    }
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, N, N, 0, gl.RG, gl.UNSIGNED_BYTE, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindVertexArray(gl.createVertexArray());
  return gl;
}

/** Starts the asynchronous shader build for a driver; safe to call repeatedly. */
export function warmFace(id: DriverId) {
  const g = start();
  if (!g || programs.has(id)) return;
  const mk = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    return s;
  };
  const p = g.createProgram()!;
  g.attachShader(p, mk(g.VERTEX_SHADER, FACE_VERT));
  g.attachShader(p, mk(g.FRAGMENT_SHADER, faceFrag(IDS.indexOf(id))));
  g.linkProgram(p);
  programs.set(id, { p, ready: false, loc: {} });
}

export function faceReady(id: DriverId): boolean {
  warmFace(id);
  const e = programs.get(id);
  if (!e || !gl || failed) return false;
  if (e.ready) return true;
  if (parallel && !gl.getProgramParameter(e.p, parallel.COMPLETION_STATUS_KHR)) return false;
  if (!gl.getProgramParameter(e.p, gl.LINK_STATUS)) {
    failed = true;
    console.error('face shader failed', gl.getProgramInfoLog(e.p), (gl.getAttachedShaders(e.p) ?? []).map((s) => gl!.getShaderInfoLog(s)).join('\n'));
    return false;
  }
  for (const n of UNIFORMS) e.loc[n] = gl.getUniformLocation(e.p, n);
  e.ready = true;
  return true;
}

export interface FaceLook {
  driverId: DriverId;
  time: number;
  pose: FacePose;
  /** 0 = no gore at all, 1 = everything. */
  gore: number;
  flash?: [number, number, number];
  /** Tonal steps per channel; lower = chunkier palette. */
  levels?: number;
}

/** Renders one portrait into a 2D canvas of any size. Returns false while the shader is still building. */
export function renderFace(ctx: CanvasRenderingContext2D, w: number, h: number, look: FaceLook): boolean {
  // Not compiled yet: leave whatever still is already on the canvas
  if (!faceReady(look.driverId) || !gl || !canvas) return false;
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
  }
  const d = getDriverById(look.driverId);
  const { p: program, loc } = programs.get(look.driverId)!;
  gl.useProgram(program);
  const p = look.pose;
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cx = Math.cos(p.pitch), sx = Math.sin(p.pitch), cz = Math.cos(p.roll), sz = Math.sin(p.roll);
  // inverse head rotation (world -> head), column-major
  const m = [
    cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
    cx * sz, cx * cz, -sx,
    -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
  ];
  for (let i = 0; i < POSE_KEYS.length; i++) buf[i] = p[POSE_KEYS[i]];
  gl.viewport(0, 0, w, h);
  gl.uniform2f(loc.uRes, w, h);
  gl.uniform1f(loc.uT, look.time % 600);
  gl.uniform1fv(loc.P, buf);
  gl.uniformMatrix3fv(loc.uHead, false, m);
  const f = look.flash ?? [0, 0, 0];
  gl.uniform3f(loc.uFlash, f[0], f[1], f[2]);
  gl.uniform3fv(loc.uSkin, lin(d.skinHex));
  gl.uniform3fv(loc.uEye, lin(d.eyeHex));
  gl.uniform3fv(loc.uHair, lin(d.hairHex));
  gl.uniform3fv(loc.uCloth, lin(d.outfitHex));
  gl.uniform3fv(loc.uUnder, UNDER[d.id]);
  gl.uniform4f(loc.uTrait, TRAITS[d.id][0], TRAITS[d.id][1], (d.seed % 97) * 0.13, look.gore);
  gl.uniform1f(loc.uLevels, look.levels ?? 13);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  return true;
}
