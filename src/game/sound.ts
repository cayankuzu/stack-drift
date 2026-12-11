// 100% Real Recorded Audio Web Audio Engine — ZERO synthetic oscillators, ZERO driver voice audio, ZERO animal SFX!
// Pro 3-Bus Mix: Engine & Driving Bus (front & center!) + Crashes/Collapse/Gore SFX Bus + Polyphony-Capped Scream Bus.
const SFX_BASE = import.meta.env.BASE_URL + 'assets/sfx/';

const SCREAM_FEMALE = ['scream_f1', 'scream_f2', 'scream_f3', 'scream_f4', 'scream_f5'] as const;
const SCREAM_MALE = ['scream_m1', 'scream_m2', 'scream_m3', 'scream_m4', 'scream_m5', 'scream_m6', 'scream_m7', 'scream_m8'] as const;
const SCREAM_ALL = [...SCREAM_FEMALE, ...SCREAM_MALE] as const;

const GORE_CRUNCH = ['gore_gib', 'gore_rip', 'gore_smash'] as const;
const GORE_WET = ['gore_squish1', 'gore_squish2', 'gore_splat'] as const;
const CRASH_METAL = ['crash_metal1', 'crash_metal2'] as const;
const CRASH_HIT = ['crash_hit1', 'crash_hit2'] as const;
const GLASS_BREAK = ['glass_1', 'glass_2'] as const;
const COLLAPSE_BOOMS = ['collapse_1', 'collapse_2'] as const;

const MAX_SCREAM_POLYPHONY = 2;
const SCREAM_COOLDOWN_SEC = 0.28;
const PANIC_COOLDOWN_SEC = 3.4;

const ALL_SFX = [
  ...SCREAM_ALL,
  ...GORE_CRUNCH,
  ...GORE_WET,
  ...CRASH_METAL,
  ...CRASH_HIT,
  ...GLASS_BREAK,
  ...COLLAPSE_BOOMS,
  'explosion_1',
  'ambience_horror',
  'thunder_1',
  // Real recorded continuous vehicle & world audio loops + foley one-shots (ZERO oscillators!)
  'engine_v8',
  'tire_skid',
  'police_siren',
  'rain_loop',
  'wind_loop',
  'nitro_fire',
  'ramp_jump',
  'hydrant_spray',
  'coin_pickup',
  'heal_pickup',
  'checkpoint_ding',
] as const;

type SfxKey = (typeof ALL_SFX)[number];
type MixBus = 'engine' | 'sfx' | 'scream';

interface LoopChannel {
  key: SfxKey;
  bus: MixBus;
  src: AudioBufferSourceNode | null;
  gain: GainNode | null;
  filter?: BiquadFilterNode | null;
  targetGain: number;
  targetRate: number;
}

class ArcadeSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private screamBus: GainNode | null = null;

  private muted = false;
  private volume = 0.85;
  private engineMix = 0.85;
  private sfxMix = 0.8;
  private screamMix = 0.5;

  private lastScreamAt = 0;
  private lastPanicAt = 0;
  private lastGoreAt = 0;
  private activeScreams = 0;
  private screamsBlockedByCap = 0;

  private rawBytes = new Map<SfxKey, ArrayBuffer>();
  private buffers = new Map<SfxKey, AudioBuffer>();
  private decoding = new Set<SfxKey>();
  private preloaded = false;
  private playedCounts: Record<string, number> = {};

  private engineCh: LoopChannel = { key: 'engine_v8', bus: 'engine', src: null, gain: null, filter: null, targetGain: 0, targetRate: 0.8 };
  private skidCh: LoopChannel = { key: 'tire_skid', bus: 'engine', src: null, gain: null, targetGain: 0, targetRate: 1.0 };
  private sirenCh: LoopChannel = { key: 'police_siren', bus: 'sfx', src: null, gain: null, targetGain: 0, targetRate: 1.0 };
  private rainCh: LoopChannel = { key: 'rain_loop', bus: 'sfx', src: null, gain: null, targetGain: 0, targetRate: 1.0 };
  private windCh: LoopChannel = { key: 'wind_loop', bus: 'engine', src: null, gain: null, targetGain: 0, targetRate: 1.0 };
  private ambienceCh: LoopChannel = { key: 'ambience_horror', bus: 'sfx', src: null, gain: null, targetGain: 0, targetRate: 1.0 };

  public preload(): Promise<void> {
    if (this.preloaded || typeof window === 'undefined' || typeof fetch === 'undefined') return Promise.resolve();
    this.preloaded = true;
    const jobs = ALL_SFX.map(async (key) => {
      try {
        const res = await fetch(`${SFX_BASE}${key}.mp3`);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        if (arr.byteLength < 512) return;
        this.rawBytes.set(key, arr);
        if (this.ctx) this.decodeOne(key);
      } catch {
        // ignore network hiccup
      }
    });
    return Promise.all(jobs).then(() => {
      this.exposeDebug();
    });
  }

  private decodeOne(key: SfxKey) {
    const ctx = this.ctx;
    if (!ctx || this.buffers.has(key) || this.decoding.has(key)) return;
    const raw = this.rawBytes.get(key);
    if (!raw) return;
    this.decoding.add(key);
    ctx
      .decodeAudioData(raw.slice(0))
      .then((buf) => {
        this.buffers.set(key, buf);
        this.decoding.delete(key);
        this.maybeStartLoop(key);
        this.exposeDebug();
      })
      .catch(() => {
        this.decoding.delete(key);
      });
  }

  private decodeAllFetched() {
    for (const key of this.rawBytes.keys()) this.decodeOne(key);
  }

  private maybeStartLoop(key: SfxKey) {
    if (!this.ctx) return;
    const loops = [this.engineCh, this.skidCh, this.sirenCh, this.rainCh, this.windCh, this.ambienceCh];
    for (const ch of loops) {
      if (ch.key === key && !ch.src && ch.gain) {
        const buf = this.buffers.get(key);
        if (!buf) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        // Trim tiny MP3 encoder padding (~35ms) on loop points for a rock-solid seamless continuous engine roar
        if (buf.duration > 0.4) {
          src.loopStart = 0.04;
          src.loopEnd = buf.duration - 0.04;
        }
        src.playbackRate.value = ch.targetRate;
        if (ch.filter) {
          src.connect(ch.filter);
          ch.filter.connect(ch.gain);
        } else {
          src.connect(ch.gain);
        }
        src.start(0, buf.duration > 0.4 ? 0.04 : 0);
        ch.src = src;
        ch.gain.gain.setTargetAtTime(ch.targetGain, this.ctx.currentTime, 0.08);
        this.exposeDebug();
      }
    }
  }

  private exposeDebug() {
    if (typeof window === 'undefined') return;
    (window as unknown as { __sfx?: unknown }).__sfx = {
      state: this.ctx?.state ?? 'uninitialized',
      total: ALL_SFX.length,
      fetched: this.rawBytes.size,
      decoded: this.buffers.size,
      playedCounts: this.playedCounts,
      zeroOscillators: true,
      driverVoiceMuted: true,
      enginePlaying: Boolean(this.engineCh.src),
      engineGain: +this.engineCh.targetGain.toFixed(2),
      engineRate: +this.engineCh.targetRate.toFixed(2),
      activeScreams: this.activeScreams,
      maxScreams: MAX_SCREAM_POLYPHONY,
      screamsCapped: this.screamsBlockedByCap,
      mix: {
        master: Math.round(this.volume * 100),
        engine: Math.round(this.engineMix * 100),
        sfx: Math.round(this.sfxMix * 100),
        scream: Math.round(this.screamMix * 100),
      },
    };
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.preloaded) this.preload();
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      this.ctx = ctx;

      // Clean safety limiter only (-3 dB) so impacts & screams NEVER duck or squash the car engine!
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.knee.value = 6;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(limiter);
      limiter.connect(ctx.destination);
      this.master = master;

      // 1. Engine & Driving Bus — loud, clear, punchy front-and-center!
      const engineBus = ctx.createGain();
      engineBus.gain.value = this.engineMix * 1.15;
      engineBus.connect(master);
      this.engineBus = engineBus;

      // 2. Crashes, Explosions, Collapse & Foley Bus
      const sfxBus = ctx.createGain();
      sfxBus.gain.value = this.sfxMix;
      sfxBus.connect(master);
      this.sfxBus = sfxBus;

      // 3. Dedicated Polyphony-Capped Scream Bus with its own soft compressor so screams NEVER overpower the car!
      const screamComp = ctx.createDynamicsCompressor();
      screamComp.threshold.value = -16;
      screamComp.ratio.value = 5;
      screamComp.attack.value = 0.004;
      screamComp.release.value = 0.15;

      const screamBus = ctx.createGain();
      screamBus.gain.value = this.screamMix * 0.72;
      screamBus.connect(screamComp);
      screamComp.connect(master);
      this.screamBus = screamBus;

      const mkLoop = (ch: LoopChannel, lpFreq?: number) => {
        ch.gain = ctx.createGain();
        ch.gain.gain.value = 0;
        const dst = ch.bus === 'engine' ? engineBus : sfxBus;
        ch.gain.connect(dst);
        if (lpFreq) {
          ch.filter = ctx.createBiquadFilter();
          ch.filter.type = 'lowpass';
          ch.filter.frequency.value = lpFreq;
        }
        this.maybeStartLoop(ch.key);
      };
      mkLoop(this.engineCh, 2600);
      mkLoop(this.skidCh);
      mkLoop(this.sirenCh);
      mkLoop(this.rainCh);
      mkLoop(this.windCh, 1100);
      mkLoop(this.ambienceCh);

      this.decodeAllFetched();
      this.exposeDebug();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          this.decodeAllFetched();
          for (const ch of [this.engineCh, this.skidCh, this.sirenCh, this.rainCh, this.windCh, this.ambienceCh]) {
            this.maybeStartLoop(ch.key);
          }
          this.exposeDebug();
        })
        .catch(() => {});
    } else {
      this.decodeAllFetched();
      this.maybeStartLoop('engine_v8');
      this.maybeStartLoop('tire_skid');
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.master && !this.muted) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  }

  public setMix(engineVol: number, sfxVol: number, screamVol: number) {
    this.engineMix = Math.max(0, Math.min(1, engineVol));
    this.sfxMix = Math.max(0, Math.min(1, sfxVol));
    this.screamMix = Math.max(0, Math.min(1, screamVol));
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.engineBus?.gain.setTargetAtTime(this.engineMix * 1.15, t, 0.05);
      this.sfxBus?.gain.setTargetAtTime(this.sfxMix, t, 0.05);
      this.screamBus?.gain.setTargetAtTime(this.screamMix * 0.72, t, 0.05);
    }
    this.exposeDebug();
  }

  public setHorrorAmbience(level: number) {
    this.ambienceCh.targetGain = Math.max(0, Math.min(1, level)) * 0.14;
    if (this.ctx && this.ambienceCh.gain) {
      this.maybeStartLoop(this.ambienceCh.key);
      this.ambienceCh.gain.gain.setTargetAtTime(this.ambienceCh.targetGain, this.ctx.currentTime, 0.7);
    }
  }

  public updateDrive(speedRatio: number, drifting: boolean, nitroActive: boolean, active: boolean, braking = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineCh.targetGain = 0;
      this.skidCh.targetGain = 0;
      this.windCh.targetGain = 0;
      this.sirenCh.targetGain = 0;
      this.engineCh.gain?.gain.setTargetAtTime(0, now, 0.08);
      this.skidCh.gain?.gain.setTargetAtTime(0, now, 0.06);
      this.windCh.gain?.gain.setTargetAtTime(0, now, 0.1);
      this.sirenCh.gain?.gain.setTargetAtTime(0, now, 0.15);
      this.exposeDebug();
      return;
    }
    const sr = Math.max(0, Math.min(1.25, speedRatio));
    this.engineCh.targetRate = 0.75 + sr * 1.15 + (nitroActive ? 0.28 : 0);
    this.engineCh.targetGain = 0.56 + sr * 0.28 + (nitroActive ? 0.1 : 0);
    this.skidCh.targetGain = drifting ? 0.58 : braking && sr > 0.35 ? 0.34 : 0;
    this.windCh.targetGain = sr * 0.14;
    this.maybeStartLoop('engine_v8');
    this.maybeStartLoop('tire_skid');
    this.maybeStartLoop('wind_loop');
    this.engineCh.src?.playbackRate.setTargetAtTime(this.engineCh.targetRate, now, 0.06);
    this.engineCh.filter?.frequency.setTargetAtTime(1600 + sr * 3800 + (nitroActive ? 1400 : 0), now, 0.06);
    this.engineCh.gain?.gain.setTargetAtTime(this.engineCh.targetGain, now, 0.06);
    this.skidCh.gain?.gain.setTargetAtTime(this.skidCh.targetGain, now, 0.04);
    this.windCh.gain?.gain.setTargetAtTime(this.windCh.targetGain, now, 0.12);
  }

  /** Loud, punchy real V8 engine loop modulated by live RPM, load, speed & nitro + crisp tire drift screech! */
  public updateEngine(rpm01: number, load: number, speed01: number, screech: number, nitroActive: boolean, shifting: boolean) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const r = Math.max(0, Math.min(1.1, rpm01));
    const rate = 0.72 + r * 1.38 + (nitroActive ? 0.24 : 0);
    // Always audible at idle (~0.52), roaring strongly under throttle/redline (~0.84) and nitro (~0.94)!
    const gain = (0.52 + r * 0.32 + (nitroActive ? 0.12 : 0)) * (0.78 + load * 0.22) * (shifting ? 0.8 : 1);
    this.engineCh.targetRate = rate;
    this.engineCh.targetGain = gain;
    this.skidCh.targetGain = Math.max(0, Math.min(1, screech)) * 0.62;
    this.windCh.targetGain = speed01 * 0.14;

    this.maybeStartLoop('engine_v8');
    this.maybeStartLoop('tire_skid');
    this.maybeStartLoop('wind_loop');

    this.engineCh.src?.playbackRate.setTargetAtTime(rate, now, shifting ? 0.07 : 0.04);
    this.engineCh.filter?.frequency.setTargetAtTime(1500 + r * 4000 * (0.65 + load * 0.35) + (nitroActive ? 1500 : 0), now, 0.05);
    this.engineCh.gain?.gain.setTargetAtTime(gain, now, 0.05);
    this.skidCh.src?.playbackRate.setTargetAtTime(0.9 + speed01 * 0.34, now, 0.05);
    this.skidCh.gain?.gain.setTargetAtTime(this.skidCh.targetGain, now, 0.04);
    this.windCh.gain?.gain.setTargetAtTime(this.windCh.targetGain, now, 0.14);
    this.exposeDebug();
  }

  public updateSiren(proximity: number) {
    this.sirenCh.targetGain = Math.max(0, Math.min(1, proximity)) * 0.2;
    if (!this.ctx || !this.sirenCh.gain) return;
    this.maybeStartLoop('police_siren');
    this.sirenCh.gain.gain.setTargetAtTime(this.sirenCh.targetGain, this.ctx.currentTime, 0.2);
  }

  public setRain(level: number) {
    this.rainCh.targetGain = Math.max(0, Math.min(1, level)) * 0.22;
    if (!this.ctx || !this.rainCh.gain) return;
    this.maybeStartLoop('rain_loop');
    this.rainCh.gain.gain.setTargetAtTime(this.rainCh.targetGain, this.ctx.currentTime, 0.45);
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    this.unlock();
    return this.ctx && this.master ? this.ctx : null;
  }

  private playSample(key: SfxKey, gain = 0.75, rate = 1, delay = 0, pan = 0, bus: MixBus = 'sfx'): AudioBufferSourceNode | null {
    const ctx = this.ready();
    const targetBus = bus === 'scream' ? this.screamBus : bus === 'engine' ? this.engineBus : this.sfxBus;
    if (!ctx || !targetBus) return null;
    const buf = this.buffers.get(key);
    if (!buf) {
      this.decodeOne(key);
      return null;
    }
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.55, Math.min(1.65, rate));
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    src.connect(g);
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      g.connect(p);
      p.connect(targetBus);
    } else {
      g.connect(targetBus);
    }
    src.start(t);
    this.playedCounts[key] = (this.playedCounts[key] ?? 0) + 1;
    this.exposeDebug();
    return src;
  }

  private pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  public playCoin(combo = 1) {
    this.playSample('coin_pickup', 0.48, 0.95 + Math.min(0.35, combo * 0.04));
  }

  public playJump() {
    this.playSample('ramp_jump', 0.72, 0.95 + Math.random() * 0.15);
  }

  public playNitro() {
    this.playSample('nitro_fire', 0.85, 0.92 + Math.random() * 0.16, 0, 0, 'engine');
  }

  public playCrash(heavy = false) {
    const r = 0.88 + Math.random() * 0.24;
    this.playSample(this.pick(CRASH_METAL), heavy ? 0.92 : 0.68, r, 0, (Math.random() - 0.5) * 0.4);
    this.playSample(this.pick(CRASH_HIT), heavy ? 0.86 : 0.58, 0.9 + Math.random() * 0.2, 0.02);
    if (heavy) this.playSample(this.pick(GLASS_BREAK), 0.72, 0.92 + Math.random() * 0.2, 0.04);
  }

  public playGlass() {
    this.playSample(this.pick(GLASS_BREAK), 0.72, 0.92 + Math.random() * 0.22);
  }

  public playSmash(heavy = false) {
    this.playSample(this.pick(CRASH_HIT), heavy ? 0.78 : 0.55, 0.9 + Math.random() * 0.28);
    if (heavy) this.playSample(this.pick(CRASH_METAL), 0.55, 0.95 + Math.random() * 0.2, 0.02);
  }

  public playSplat(clean = false) {
    if (clean) {
      this.playSample('crash_hit1', 0.5, 1.25);
      return;
    }
    this.playSample(this.pick(GORE_WET), 0.58, 0.88 + Math.random() * 0.28, 0, 0, 'scream');
  }

  /** Strictly polyphony-capped (max 2 overlapping) + 280ms cooldown so screams NEVER drown out the car engine! */
  public playScream(manic = false, gender?: 'female' | 'male', pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastScreamAt < SCREAM_COOLDOWN_SEC) {
      this.screamsBlockedByCap++;
      return;
    }
    if (this.activeScreams >= MAX_SCREAM_POLYPHONY) {
      this.screamsBlockedByCap++;
      return;
    }
    this.lastScreamAt = now;

    const pool = gender === 'female' ? SCREAM_FEMALE : gender === 'male' ? SCREAM_MALE : SCREAM_ALL;
    const key = this.pick(pool);
    const rate = 0.92 + Math.random() * 0.18 + (manic ? 0.05 : 0);
    const src = this.playSample(key, manic ? 0.42 : 0.34, rate, 0, pan, 'scream');
    if (src) {
      this.activeScreams++;
      src.onended = () => {
        this.activeScreams = Math.max(0, this.activeScreams - 1);
        this.exposeDebug();
      };
      this.exposeDebug();
    }
  }

  /** Subtle background fleeing shout — shares the same strict 2-voice cap and 3.4s cooldown. */
  public playPanicShout(gender?: 'female' | 'male', pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastPanicAt < PANIC_COOLDOWN_SEC || this.activeScreams >= MAX_SCREAM_POLYPHONY) return;
    this.lastPanicAt = now;
    const pool = gender === 'female' ? SCREAM_FEMALE : SCREAM_MALE;
    const src = this.playSample(this.pick(pool), 0.22, 0.98 + Math.random() * 0.14, 0, pan, 'scream');
    if (src) {
      this.activeScreams++;
      src.onended = () => {
        this.activeScreams = Math.max(0, this.activeScreams - 1);
        this.exposeDebug();
      };
      this.exposeDebug();
    }
  }

  public playGore(intensity = 0.65, pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastGoreAt < 0.09) return;
    this.lastGoreAt = now;

    const k = Math.max(0.35, Math.min(1, intensity));
    this.playSample(this.pick(GORE_CRUNCH), 0.52 + k * 0.24, 0.88 + Math.random() * 0.24, 0, pan, 'scream');
    this.playSample(this.pick(GORE_WET), 0.46 + k * 0.22, 0.85 + Math.random() * 0.3, 0.025, pan, 'scream');
  }

  public playExplosion(size = 1) {
    this.playSample('explosion_1', Math.min(1.0, 0.78 * size), 0.85 + Math.random() * 0.2);
    this.playSample(this.pick(COLLAPSE_BOOMS), Math.min(0.92, 0.68 * size), 0.9, 0.04);
  }

  public playCollapse() {
    this.playSample('collapse_1', 0.95, 0.82 + Math.random() * 0.14, 0);
    this.playSample('collapse_2', 0.85, 0.75 + Math.random() * 0.12, 0.08);
    this.playSample(this.pick(GLASS_BREAK), 0.78, 0.9 + Math.random() * 0.16, 0.05);
    this.playSample(this.pick(CRASH_METAL), 0.78, 0.78, 0.16);
  }

  public playHydrant() {
    this.playSample('hydrant_spray', 0.68, 0.95 + Math.random() * 0.15);
    this.playSample(this.pick(CRASH_METAL), 0.5, 1.15);
  }

  public playHeal() {
    this.playSample('heal_pickup', 0.65, 1.05);
  }

  public playCheckpoint() {
    this.playSample('checkpoint_ding', 0.68, 1.0);
  }

  public playThunder() {
    this.playSample('thunder_1', 0.78, 0.9 + Math.random() * 0.18);
  }

  public playWallHit() {
    this.playSample(this.pick(CRASH_HIT), 0.82, 0.85 + Math.random() * 0.2);
    this.playSample(this.pick(CRASH_METAL), 0.62, 0.9, 0.02);
  }
}

export const arcadeSound = new ArcadeSound();
