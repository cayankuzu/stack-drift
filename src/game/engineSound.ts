// The engine as it was recorded: short loops of a real motor at a few speeds, played faster or slower and faded into each other.
// tools/make_sounds.py cuts them; loops.json says how long each is and at which revs it was taken.

export type Voice = 'sport' | 'v8' | 'truck';
export interface LoopInfo {
  file: string;
  /** Length of the loop in seconds, without the 0.1 s it carries on either side. */
  len: number;
  rpm?: number;
}
export interface LoopFile {
  voices: Record<Voice, LoopInfo[]>;
  skid: LoopInfo;
  siren: LoopInfo;
}
const EDGE = 0.1;
/** How far above its fastest recording each motor may be played at the red line. */
const REACH: Record<Voice, number> = { sport: 1.06, v8: 2.2, truck: 1.3 };

/** How loud each recording plays at these revs: two neighbours share the sound, with the same power all the way. */
export function layerMix(revs: number[], rpm: number): number[] {
  const out = revs.map(() => 0);
  const last = revs.length - 1;
  if (rpm <= revs[0]) out[0] = 1;
  else if (rpm >= revs[last]) out[last] = 1;
  else {
    const i = revs.findIndex((r, k) => rpm >= r && rpm < revs[k + 1]);
    const t = Math.log(rpm / revs[i]) / Math.log(revs[i + 1] / revs[i]);
    out[i] = Math.cos((t * Math.PI) / 2);
    out[i + 1] = Math.sin((t * Math.PI) / 2);
  }
  return out;
}

export function loopSource(ctx: AudioContext, buffer: AudioBuffer, len: number): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.loop = true;
  s.loopStart = EDGE;
  s.loopEnd = EDGE + len;
  return s;
}

interface Layer {
  rpm: number;
  src: AudioBufferSourceNode;
  gain: GainNode;
}

export class EngineSound {
  private layers: Layer[] = [];
  private readonly tone: BiquadFilterNode;
  private readonly out: GainNode;
  private playing = '';
  private pitch = 1;
  /** Slow drift of the revs, so a held speed never sounds frozen. */
  private t = 0;

  constructor(private ctx: AudioContext, dst: AudioNode, private banks: Record<Voice, (LoopInfo & { buffer: AudioBuffer })[]>) {
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.Q.value = 0.6;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.tone.connect(this.out);
    this.out.connect(dst);
  }

  setVoice(voice: Voice, pitch: number) {
    this.pitch = pitch;
    if (this.playing === voice) return;
    this.playing = voice;
    const now = this.ctx.currentTime;
    for (const l of this.layers) {
      l.gain.gain.setTargetAtTime(0, now, 0.04);
      l.src.stop(now + 0.3);
    }
    this.layers = this.banks[voice].map((b) => {
      const src = loopSource(this.ctx, b.buffer, b.len);
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(this.tone);
      src.start(now, EDGE + Math.random() * b.len);
      return { rpm: b.rpm ?? 1000, src, gain };
    });
  }

  /** revs 0 (idle) .. 1 (red line), load 0..1 = foot on the pedal. */
  update(revs: number, load: number, nitro: boolean, shifting: boolean, dt: number) {
    if (!this.layers.length) return;
    const now = this.ctx.currentTime;
    this.t += dt;
    const low = this.layers[0].rpm;
    const top = this.layers[this.layers.length - 1].rpm * REACH[this.playing as Voice];
    const wobble = 1 + Math.sin(this.t * 5.3) * 0.004 + Math.sin(this.t * 13.7) * 0.003 + (nitro ? 0.05 : 0);
    const rpm = (low + (top - low) * Math.max(0, revs)) * wobble;
    const mix = layerMix(this.layers.map((l) => l.rpm), rpm);
    const quick = shifting ? 0.05 : 0.025;
    this.layers.forEach((l, i) => {
      l.src.playbackRate.setTargetAtTime((rpm / l.rpm) * this.pitch, now, quick);
      l.gain.gain.setTargetAtTime(mix[i], now, 0.03);
    });
    // Foot off: the intake shuts and only the exhaust is left, darker and quieter
    this.tone.frequency.setTargetAtTime(500 + revs * 1500 + load * (2600 + revs * 7000) + (nitro ? 2500 : 0), now, 0.05);
    this.out.gain.setTargetAtTime((0.3 + 0.24 * revs) * (0.52 + 0.48 * load) * (shifting ? 0.55 : 1), now, 0.045);
  }

  silence() {
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }
}
