/**
 * Procedural phonk: distorted 808, cowbell melody, hats and claps, sequenced live so the arrangement follows the chase.
 * No files to download, and every atmosphere gets its own riff.
 */
export interface MusicState {
  playing: boolean;
  stars: number;
  frenzy: boolean;
  /** 0..1 */
  speed: number;
}

const ROOTS: Record<string, number> = { sunset: 41.2, neon: 43.65, rain: 38.89, fog: 36.71 };
// semitones above the root, -1 = rest. Phrygian flavour keeps it uneasy.
const RIFFS: Record<string, number[][]> = {
  sunset: [[0, -1, 0, 3, -1, 0, -1, 7, 0, -1, 8, -1, 7, -1, 3, 1], [0, -1, 0, 3, -1, 0, -1, 7, 10, -1, 8, 7, -1, 3, 1, -1]],
  neon: [[12, -1, 10, -1, 7, 8, -1, 7, 12, -1, 10, -1, 3, -1, 1, -1], [12, -1, 13, -1, 12, 8, -1, 7, 10, -1, 8, -1, 7, 3, -1, 1]],
  rain: [[0, -1, -1, 7, -1, 8, -1, 7, -1, 3, -1, 1, 0, -1, -1, -1], [0, -1, -1, 7, -1, 10, -1, 8, -1, 7, -1, 3, 1, -1, 0, -1]],
  fog: [[0, -1, 1, -1, -1, 0, -1, -1, 6, -1, 1, -1, 0, -1, -1, 1], [0, -1, 1, -1, -1, 6, -1, 7, 6, -1, 1, -1, 0, -1, 1, -1]],
};
const KICKS = [[0, 7, 10], [0, 3, 10, 14]];
const BASS = [[0, -1, -1, 0, -1, -1, 0, -1, 0, -1, 3, -1, 1, -1, -1, -1], [0, -1, -1, 0, -1, -1, 0, -1, -2, -1, -2, -1, 1, -1, 3, -1]];

class PhonkMusic {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private drive: WaveShaperNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private step = 0;
  private nextAt = 0;
  private volume = 0.45;
  private mood = 'sunset';
  private state: MusicState = { playing: false, stars: 0, frenzy: false, speed: 0 };

  public attach(ctx: AudioContext, out: AudioNode, noise: AudioBuffer) {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    this.noise = noise;
    this.bus = ctx.createGain();
    this.bus.gain.value = this.volume * 0.62;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 900;
    this.drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(((i - 512) / 512) * 5.5) * 0.8;
    this.drive.curve = curve;
    this.drive.connect(this.tone);
    this.tone.connect(this.bus);
    this.bus.connect(out);
  }

  public setVolume(v: number) {
    this.volume = v;
    if (this.ctx && this.bus) this.bus.gain.setTargetAtTime(v * 0.62, this.ctx.currentTime, 0.1);
  }

  public setMood(m: string) {
    if (RIFFS[m]) this.mood = m;
  }

  public setState(s: MusicState) {
    this.state = s;
    if (!this.ctx || !this.tone) return;
    const open = !s.playing ? 750 : s.frenzy ? 12000 : 2400 + s.stars * 1300 + s.speed * 2600;
    this.tone.frequency.setTargetAtTime(open, this.ctx.currentTime, 0.35);
    if (!this.timer && this.ctx.state === 'running') this.start();
  }

  public start() {
    if (!this.ctx || this.timer) return;
    this.nextAt = this.ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.pump(), 70);
  }

  public stop() {
    window.clearInterval(this.timer);
    this.timer = 0;
  }

  private pump() {
    const ctx = this.ctx!;
    if (this.volume <= 0.01 || ctx.state !== 'running') {
      this.nextAt = ctx.currentTime + 0.08;
      return;
    }
    // After a background tab wakes up, continue from now instead of replaying the gap
    if (this.nextAt < ctx.currentTime) this.nextAt = ctx.currentTime + 0.03;
    while (this.nextAt < ctx.currentTime + 0.24) {
      this.play(this.step, this.nextAt);
      const bpm = this.state.frenzy ? 152 : this.state.playing ? 132 + this.state.stars * 2 : 118;
      const swing = this.step % 2 ? 0.94 : 1.06;
      this.nextAt += (60 / bpm / 4) * swing;
      this.step = (this.step + 1) % 128;
    }
  }

  private play(step: number, t: number) {
    const s = this.state;
    const i = step % 16;
    const bar = Math.floor(step / 16);
    const v = bar % 4 === 3 ? 1 : 0;
    const root = ROOTS[this.mood] * (s.frenzy ? 1.122 : 1);
    const heat = s.frenzy ? 6 : s.stars;
    if (s.playing) {
      if (KICKS[v].includes(i)) this.kick(t, 0.95);
      const b = BASS[v][i];
      if (b !== -1) this.bass(t, root * 2 ** (b / 12), heat >= 3 ? 0.62 : 0.5, i === 0 ? 0.42 : 0.24);
      if (i === 4 || i === 12) this.clap(t, heat >= 1 ? 0.5 : 0.3);
      if (i % 2 === 0 || heat >= 3) this.hat(t, i % 4 === 2 ? 0.2 : 0.11, i === 14);
      if (v && i >= 13) this.hat(t + 0.045, 0.1, false);
    } else if (i === 0 && bar % 2 === 0) this.bass(t, root, 0.4, 1.4);
    const r = RIFFS[this.mood][v ? 1 : 0][i];
    if (r !== -1 && (s.playing ? heat >= 1 || bar % 8 >= 4 : bar % 4 !== 1)) this.cowbell(t, root * 8 * 2 ** (r / 12), s.playing ? 0.17 + Math.min(0.09, heat * 0.018) : 0.11);
  }

  private env(t: number, peak: number, dur: number, attack = 0.002): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }

  private kick(t: number, vol: number) {
    const o = this.ctx!.createOscillator();
    o.frequency.setValueAtTime(165, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    const g = this.env(t, vol, 0.26);
    o.connect(g);
    g.connect(this.bus!);
    o.start(t);
    o.stop(t + 0.28);
  }

  private bass(t: number, f: number, vol: number, dur: number) {
    const o = this.ctx!.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f * 1.5, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    const g = this.env(t, vol, dur + 0.12, 0.006);
    o.connect(g);
    g.connect(this.drive!);
    o.start(t);
    o.stop(t + dur + 0.15);
  }

  private cowbell(t: number, f: number, vol: number) {
    const bp = this.ctx!.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(4200, f * 2.4);
    bp.Q.value = 0.9;
    const g = this.env(t, vol, 0.24);
    bp.connect(g);
    g.connect(this.tone!);
    for (const k of [1, 1.504]) {
      const o = this.ctx!.createOscillator();
      o.type = 'square';
      o.frequency.value = f * k;
      o.connect(bp);
      o.start(t);
      o.stop(t + 0.26);
    }
  }

  private burst(t: number, type: BiquadFilterType, f: number, vol: number, dur: number) {
    const n = this.ctx!.createBufferSource();
    n.buffer = this.noise;
    const hp = this.ctx!.createBiquadFilter();
    hp.type = type;
    hp.frequency.value = f;
    const g = this.env(t, vol, dur);
    n.connect(hp);
    hp.connect(g);
    g.connect(this.bus!);
    n.start(t, Math.random() * 2);
    n.stop(t + dur + 0.02);
  }

  private hat(t: number, vol: number, open: boolean) {
    this.burst(t, 'highpass', 7800, vol, open ? 0.18 : 0.045);
  }

  private clap(t: number, vol: number) {
    for (const d of [0, 0.011, 0.023]) this.burst(t + d, 'bandpass', 1500, vol * 0.7, 0.05);
    this.burst(t + 0.03, 'bandpass', 1300, vol, 0.17);
  }
}

export const music = new PhonkMusic();
