import { useEffect, useRef } from 'react';
import { DriverId, getDriverById } from '../game/drivers';
import type { FaceEvent, GamePhase } from '../game/engine';
import type { ViolenceLevel } from '../game/settings';
import { FaceAnimator, FaceInput } from '../face/faceAnim';
import { FacePose, NEUTRAL } from '../face/facePose';
import { faceReady, renderFace } from '../face/faceRenderer';

export const FACE_W = 96;
export const FACE_H = 112;

export interface DriverFaceProps {
  driverId: DriverId;
  face: FaceEvent | null;
  phase: GamePhase;
  paused: boolean;
  speedKmh: number;
  driftAngle: number;
  airborne: boolean;
  nitroActive: boolean;
  braking: boolean;
  wantedStars: number;
  hp: number;
  maxHp: number;
  violence: ViolenceLevel;
  talking?: boolean;
  frenzy?: boolean;
}

export const goreFor = (v: ViolenceLevel) => (v === 'extreme' ? 1 : v === 'high' ? 0.85 : v === 'arcade' ? 0.3 : 0);

/** Shown until the live face has compiled (a few seconds on slow computers). */
const stillUrl = (id: DriverId, v: ViolenceLevel) => `${import.meta.env.BASE_URL}assets/faces/${id}${v === 'arcade' ? '-light' : ''}.webp`;
const still = (id: DriverId, v: ViolenceLevel) => (v !== 'clean' ? { background: `center / 100% 100% url(${stillUrl(id, v)})`, imageRendering: 'pixelated' as const } : undefined);

/** Portrait of the current moment, reused by the share card and the clip recorder. */
export const liveFace: { canvas: HTMLCanvasElement | null } = { canvas: null };

export function DriverFace(props: DriverFaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    liveFace.canvas = canvas;
    // Until the shader is compiled the still fills in, so the clip never starts with an empty half
    const poster = new Image();
    poster.onload = () => !faceReady(anim.driverId) && ctx.drawImage(poster, 0, 0, FACE_W, FACE_H);
    if (propsRef.current.violence !== 'clean') poster.src = stillUrl(propsRef.current.driverId, propsRef.current.violence);
    const anim = new FaceAnimator(propsRef.current.driverId);
    let last = performance.now();
    let prevPhase = propsRef.current.phase;
    let lastId = propsRef.current.face?.id ?? -1;
    let raf = 0;
    let acc = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.12, (now - last) / 1000);
      last = now;
      acc += dt;
      const p = propsRef.current;
      if (acc < 1 / 24) return;
      const step = acc;
      acc = 0;
      if (p.driverId !== anim.driverId || (p.phase === 'playing' && prevPhase !== 'playing')) {
        anim.reset(p.driverId);
        lastId = p.face?.id ?? -1;
      }
      prevPhase = p.phase;
      if (p.face && p.face.id !== lastId) {
        lastId = p.face.id;
        anim.react(p.face.kind, p.face.power);
      }
      if (p.paused) return;
      const input: FaceInput = {
        phase: p.phase, paused: p.paused, speedKmh: p.speedKmh, driftAngle: p.driftAngle, airborne: p.airborne, nitroActive: p.nitroActive,
        braking: p.braking, wantedStars: p.wantedStars, hp: p.hp, maxHp: p.maxHp, talking: !!p.talking, frenzy: !!p.frenzy,
      };
      anim.update(step, input);
      const police = p.wantedStars > 0 && p.phase === 'playing' ? 0.35 + p.wantedStars * 0.12 : 0;
      const beat = Math.sin(anim.time * 9) > 0;
      const flash: [number, number, number] = p.frenzy ? [1.1, 0.04, 0.02] : police ? (beat ? [police * 1.6, 0.05, 0.08] : [0.06, 0.16, police * 2]) : [0, 0, 0];
      renderFace(ctx, FACE_W, FACE_H, { driverId: p.driverId, time: anim.time, pose: anim.shown(), gore: goreFor(p.violence), flash });
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (liveFace.canvas === canvas) liveFace.canvas = null;
    };
  }, []);

  const hpK = props.hp / Math.max(1, props.maxHp);
  return (
    <div
      className={`driver-face ${props.wantedStars > 0 ? 'is-wanted' : ''} ${hpK < 0.3 ? 'is-critical' : ''} ${props.frenzy ? 'is-frenzy' : ''} ${props.talking ? 'is-talking' : ''}`}
      role="img"
      aria-label={getDriverById(props.driverId).name}
    >
      <canvas ref={canvasRef} width={FACE_W} height={FACE_H} style={still(props.driverId, props.violence)} />
    </div>
  );
}

const PREVIEW: Partial<FacePose> = { blood: 0.22, stain: 0.5, browIn: -0.4, part: 0.4, smile: 0.25, vein: 0.5 };

/** Selector portrait: a still for the others, a living face for the chosen one. */
export function DriverFacePreview({ driverId, active, violence = 'extreme', big }: { driverId: DriverId; active?: boolean; violence?: ViolenceLevel; big?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, FACE_W, FACE_H);
    const gore = goreFor(violence);
    const anim = new FaceAnimator(driverId);
    let id = 0;
    let last = performance.now();
    let poke = 3;
    const draw = () => {
      // The still is enough for a driver nobody picked; compiling six shaders at once would stall the game start
      if (!active && gore > 0) return;
      if (!faceReady(driverId)) {
        id = window.setTimeout(draw, 160);
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.12, (now - last) / 1000);
      last = now;
      if (!active) {
        renderFace(ctx, FACE_W, FACE_H, { driverId, time: 2, pose: { ...NEUTRAL, ...PREVIEW }, gore });
        return;
      }
      poke -= dt;
      if (poke < 0) {
        poke = 5 + Math.random() * 4;
        anim.react((['gore', 'kill', 'massacre', 'wanted'] as const)[Math.floor(Math.random() * 4)]);
      }
      anim.update(dt, { phase: 'menu', paused: false, speedKmh: 0, driftAngle: 0, airborne: false, nitroActive: false, braking: false, wantedStars: 0, hp: 1, maxHp: 1, talking: false, frenzy: false });
      renderFace(ctx, FACE_W, FACE_H, { driverId, time: anim.time, pose: anim.shown(), gore });
      id = window.setTimeout(draw, 45);
    };
    draw();
    return () => window.clearTimeout(id);
  }, [driverId, active, violence]);

  return <canvas ref={canvasRef} width={FACE_W} height={FACE_H} className={`driver-preview-canvas ${big ? 'is-big' : ''}`} style={still(driverId, violence)} />;
}
