import { music } from './music';
import { EngineSound, loopSource, type LoopFile, type LoopInfo, type Voice } from './engineSound';
// Hybrid Web Audio engine: procedural engine/drift/crashes + real recorded human screams & flesh — zero audio file cutouts, zero loop seams, instant zero-latency response.
// Layers: meaty multi-oscillator V8 engine with 5-gear RPM + turbo whine, dual-bandpass tire drift screech,
// road wind roar, wailing police siren, rain ambience, formant-synthesized horror/arcade screams & panic shouts,
// multi-layer wet gore/bone-crack, heavy metal crashes, glass shatter, thunderous building collapses & explosions.
// Routed cleanly through 4 real-time Settings mixer controls: Master, Engine & Drift, Crashes & SFX, Screams & Gore.

type MixBus = 'engine' | 'sfx' | 'scream';

const MAX_SCREAM_POLYPHONY = 6;
const SCREAM_COOLDOWN_SEC = 0.09;
const PANIC_COOLDOWN_SEC = 0.9;

/** Real recorded human voice / flesh samples (CC0 + CC-BY, see public/assets/sfx/CREDITS.txt). */
type SampleKind = 'screamF' | 'screamM' | 'death' | 'pain' | 'gore' | 'splat' | 'crash' | 'bang' | 'glass';
type SampleManifest = Partial<Record<SampleKind, string[]>>;
const SFX_BASE = `${(import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}assets/sfx/`;

class ArcadeSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private screamBus: GainNode | null = null;

  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.85;
  private engineMix = 0.85;
  private sfxMix = 0.8;
  private screamMix = 0.5;

  private lastScreamAt = 0;
  private lastPanicAt = 0;
  private lastGoreAt = 0;
  private activeScreams = 0;

  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineOscs: OscillatorNode[] = [];
  private whineOsc: OscillatorNode | null = null;
  private whineGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private sirenGain: GainNode | null = null;
  public sirenOsc: OscillatorNode | null = null;
  private rainGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private gearPhase = 0;
  private engineOut: GainNode | null = null;
  private recorded: EngineSound | null = null;
  private voice: [Voice, number] = ['sport', 1];
  private loopsRaw: { info: LoopFile; data: Map<string, ArrayBuffer> } | null = null;
  private skidLoop: AudioBufferSourceNode | null = null;
  private skidSynth: AudioNode[] = [];
  private lastHitAt = 0;

  private engineTargetGain = 0;
  private engineTargetFreq = 52;
  private screechTargetGain = 0;
  private playedCounts: Record<string, number> = {};

  private rawSamples: Partial<Record<SampleKind, ArrayBuffer[]>> = {};
  private samples: Partial<Record<SampleKind, AudioBuffer[]>> = {};
  private lastSampleIdx: Partial<Record<SampleKind, number>> = {};
  private samplesDecoding = false;
  private preloadPromise: Promise<void> | null = null;
  private crowdLevel = 0;
  private crowdNextAt = 0;
  private crowdBed: GainNode | null = null;

  /** Engine/drift stay procedural; human voices and flesh impacts come from real recordings. */
  public preload(): Promise<void> {
    this.exposeDebug();
    if (this.preloadPromise) return this.preloadPromise;
    this.preloadPromise = (async () => {
      try {
        const res = await fetch(`${SFX_BASE}manifest.json`);
        if (!res.ok) return;
        const man = (await res.json()) as SampleManifest;
        const jobs: Promise<void>[] = [this.fetchLoops()];
        for (const [kind, files] of Object.entries(man) as [SampleKind, string[]][]) {
          this.rawSamples[kind] = [];
          for (const f of files) {
            jobs.push(
              fetch(`${SFX_BASE}${f}`)
                .then((r) => (r.ok ? r.arrayBuffer() : null))
                .then((ab) => {
                  if (ab) this.rawSamples[kind]!.push(ab);
                })
                .catch(() => undefined),
            );
          }
        }
        await Promise.all(jobs);
        if (this.ctx) {
          this.decodeSamples();
          void this.startLoops();
        }
      } catch {
        /* procedural fallback stays active */
      }
    })();
    return this.preloadPromise;
  }

  private async fetchLoops() {
    try {
      const info = (await (await fetch(`${SFX_BASE}loops.json`)).json()) as LoopFile;
      const data = new Map<string, ArrayBuffer>();
      await Promise.all(
        [...Object.values(info.voices).flat(), info.skid, info.siren].map(async (l) => {
          const r = await fetch(`${SFX_BASE}${l.file}`);
          if (r.ok) data.set(l.file, await r.arrayBuffer());
        }),
      );
      this.loopsRaw = { info, data };
    } catch {
      /* the synthesized engine stays */
    }
  }

  /** Real recordings take over from the synthesized engine, tyres and siren as soon as all of them are there. */
  private async startLoops() {
    const ctx = this.ctx;
    const raw = this.loopsRaw;
    if (!ctx || !raw || this.recorded || !this.engineOut || !this.screechGain) return;
    this.loopsRaw = null;
    try {
      const get = async (l: LoopInfo) => ({ ...l, buffer: await ctx.decodeAudioData(raw.data.get(l.file)!) });
      const { sport, v8, truck } = raw.info.voices;
      const banks = { sport: await Promise.all(sport.map(get)), v8: await Promise.all(v8.map(get)), truck: await Promise.all(truck.map(get)) };
      const [skid, siren] = await Promise.all([get(raw.info.skid), get(raw.info.siren)]);
      this.recorded = new EngineSound(ctx, this.engineOut, banks);
      this.recorded.setVoice(...this.voice);
      for (const o of [...this.engineOscs, this.whineOsc]) o?.stop();
      this.engineGain?.disconnect();
      this.whineGain?.disconnect();
      for (const n of this.skidSynth) n.disconnect();
      this.skidLoop = loopSource(ctx, skid.buffer, skid.len);
      this.skidLoop.connect(this.screechGain);
      this.skidLoop.start();
      if (this.sirenOsc && this.sirenGain) {
        this.sirenOsc.disconnect();
        const s = loopSource(ctx, siren.buffer, siren.len);
        s.connect(this.sirenGain);
        s.start();
      }
    } catch {
      /* a recording could not be read: keep what plays */
    }
  }

  /** Which motor the chosen car has, and how deep it sounds. */
  public setEngine(voice: Voice, pitch: number) {
    this.voice = [voice, pitch];
    this.recorded?.setVoice(voice, pitch);
  }

  private decodeSamples() {
    const ctx = this.ctx;
    if (!ctx || this.samplesDecoding) return;
    const kinds = Object.keys(this.rawSamples) as SampleKind[];
    if (!kinds.length) return;
    this.samplesDecoding = true;
    for (const kind of kinds) {
      const list = this.rawSamples[kind] ?? [];
      this.samples[kind] = this.samples[kind] ?? [];
      for (const ab of list) {
        ctx
          .decodeAudioData(ab.slice(0))
          .then((buf) => this.samples[kind]!.push(buf))
          .catch(() => undefined);
      }
    }
    this.rawSamples = {};
    this.samplesDecoding = false;
  }

  private hasSamples(kind: SampleKind) {
    return (this.samples[kind]?.length ?? 0) > 0;
  }

  /** Plays a random recording of `kind` (never the same one twice in a row). */
  private playSample(
    kind: SampleKind,
    vol: number,
    opts: { rate?: number; pan?: number; bus?: MixBus; delay?: number; lowpass?: number; onEnd?: () => void } = {},
  ): boolean {
    const ctx = this.ready();
    const list = this.samples[kind];
    if (!ctx || !list || !list.length) return false;
    let idx = Math.floor(Math.random() * list.length);
    if (list.length > 1 && idx === this.lastSampleIdx[kind]) idx = (idx + 1) % list.length;
    this.lastSampleIdx[kind] = idx;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = list[idx];
    src.playbackRate.value = opts.rate ?? 1;
    const g = ctx.createGain();
    g.gain.value = vol;
    let node: AudioNode = src;
    if (opts.lowpass && opts.lowpass < 18000) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.lowpass;
      src.connect(lp);
      node = lp;
    }
    node.connect(g);
    this.connectOutput(ctx, g, opts.bus ?? 'scream', opts.pan ?? 0);
    if (opts.onEnd) src.onended = opts.onEnd;
    src.start(t);
    return true;
  }

  /**
   * Distant crowd terror: while people are fleeing, overlapping real screams/shouts are
   * scattered around the stereo field (pitched, filtered by distance) over a panicked murmur bed.
   * level: 0 = calm, 1 = full-blown massacre panic.
   */
  public updateCrowdPanic(level: number, dt: number) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    this.crowdLevel += (Math.max(0, Math.min(1, level)) - this.crowdLevel) * Math.min(1, dt * 1.5);
    const lv = this.crowdLevel;
    if (this.crowdBed) this.crowdBed.gain.setTargetAtTime(lv * 0.05, ctx.currentTime, 0.4);
    if (lv < 0.04) return;
    const now = ctx.currentTime;
    if (now < this.crowdNextAt) return;
    this.crowdNextAt = now + (0.95 - lv * 0.75) * (0.55 + Math.random() * 0.9);
    const female = Math.random() < 0.55;
    const kind: SampleKind = Math.random() < 0.18 ? 'pain' : female ? 'screamF' : 'screamM';
    const far = Math.random();
    const ok = this.playSample(kind, (0.07 + lv * 0.16) * (1 - far * 0.55), {
      rate: (female ? 1.0 : 0.92) * (0.86 + Math.random() * 0.3),
      pan: (Math.random() * 2 - 1) * 0.85,
      lowpass: 1400 + (1 - far) * 5200,
    });
    if (!ok) this.fireFormantScream(0.025 + lv * 0.03, false, female ? 'female' : 'male', (Math.random() * 2 - 1) * 0.8);
  }

  private exposeDebug() {
    if (typeof window === 'undefined') return;
    (window as unknown as { __sfx?: unknown }).__sfx = {
      engine: 'procedural_classic',
      state: this.ctx?.state ?? 'uninitialized',
      enginePlaying: this.engineOscs.length > 0 && this.ctx?.state === 'running',
      engineGain: +this.engineTargetGain.toFixed(3),
      engineFreq: Math.round(this.engineTargetFreq),
      screechGain: +this.screechTargetGain.toFixed(3),
      activeScreams: this.activeScreams,
      maxScreams: MAX_SCREAM_POLYPHONY,
      playedCounts: this.playedCounts,
      samples: Object.fromEntries(Object.entries(this.samples).map(([k, v]) => [k, v?.length ?? 0])),
      crowdLevel: +this.crowdLevel.toFixed(2),
      mix: {
        master: Math.round(this.volume * 100),
        engine: Math.round(this.engineMix * 100),
        sfx: Math.round(this.sfxMix * 100),
        scream: Math.round(this.screamMix * 100),
      },
    };
  }

  private comp: DynamicsCompressorNode | null = null;
  private capture: MediaStreamAudioDestinationNode | null = null;
  /** The mixed game audio as a stream, for the clip recorder. */
  public captureStream(): MediaStream | null {
    if (!this.ctx || !this.comp) return null;
    if (!this.capture) {
      this.capture = this.ctx.createMediaStreamDestination();
      this.comp.connect(this.capture);
    }
    return this.capture.stream;
  }

  private busNode(bus: MixBus): GainNode | null {
    if (bus === 'engine') return this.engineBus;
    if (bus === 'scream') return this.screamBus;
    return this.sfxBus;
  }

  /** Builds the whole audio graph while the loading screen is up; it stays suspended until a user gesture. */
  public prepare() {
    this.build();
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    this.build();
    if (this.ctx?.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => this.exposeDebug())
        .catch(() => {});
    }
  }

  /** Silent while the player is somewhere else: home screen, a phone call, a minimised window. */
  public setAway(away: boolean) {
    if (!this.ctx) return;
    if (away && this.ctx.state === 'running') {
      this.away = true;
      this.ctx.suspend().catch(() => {});
    } else if (!away && this.away) {
      this.away = false;
      this.ctx.resume().catch(() => {});
    }
  }
  private away = false;

  private build() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      this.ctx = ctx;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -6;
      comp.knee.value = 12;
      comp.ratio.value = 2.5;
      comp.attack.value = 0.01;
      comp.release.value = 0.3;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.master = master;

      // Dedicated real-time 3-bus sub-mixer feeding Master -> Compressor
      const engineBus = ctx.createGain();
      engineBus.gain.value = this.engineMix * 1.7;
      engineBus.connect(master);
      this.engineBus = engineBus;

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = this.sfxMix;
      sfxBus.connect(master);
      this.sfxBus = sfxBus;

      const screamBus = ctx.createGain();
      screamBus.gain.value = this.screamMix * 0.62;
      screamBus.connect(master);
      this.screamBus = screamBus;

      // 3-second seamless white noise buffer for tire screech, wind, rain, crashes & formant rasp
      const sr = ctx.sampleRate;
      const buf = ctx.createBuffer(1, sr * 3, sr);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      music.attach(ctx, master, buf);
      this.comp = comp;

      // Panicked crowd murmur bed (voice-band noise with a nervous wobble), driven by updateCrowdPanic
      {
        const bed = this.noiseSource(true);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 820;
        bp.Q.value = 1.4;
        const wob = ctx.createGain();
        wob.gain.value = 0.7;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 3.3;
        const lfoG = ctx.createGain();
        lfoG.gain.value = 0.3;
        lfo.connect(lfoG);
        lfoG.connect(wob.gain);
        const bedG = ctx.createGain();
        bedG.gain.value = 0;
        bed.connect(bp);
        bp.connect(wob);
        wob.connect(bedG);
        bedG.connect(screamBus);
        bed.start();
        lfo.start();
        this.crowdBed = bedG;
      }
      this.engineOut = engineBus;
      if (this.preloadPromise) this.preloadPromise.then(() => (this.decodeSamples(), this.startLoops()));

      // ── Meaty V8 Engine: fundamental saw + deep sub-square + detuned saw + muscular fifth harmonic ──
      const ef = ctx.createBiquadFilter();
      ef.type = 'lowpass';
      ef.frequency.value = 420;
      ef.Q.value = 3.2;
      const eg = ctx.createGain();
      eg.gain.value = 0;
      ef.connect(eg);
      eg.connect(engineBus);

      const specs: [OscillatorType, number, number][] = [
        ['sawtooth', 1, 0.52],
        ['square', 0.5, 0.42],
        ['sawtooth', 1.014, 0.34],
        ['sawtooth', 1.5, 0.24],
      ];
      for (const [type, , vol] of specs) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = 60;
        const g = ctx.createGain();
        g.gain.value = vol;
        o.connect(g);
        g.connect(ef);
        o.start();
        this.engineOscs.push(o);
      }
      this.engineGain = eg;
      this.engineFilter = ef;

      // Turbo / nitro whine
      const wo = ctx.createOscillator();
      wo.type = 'sine';
      const wg = ctx.createGain();
      wg.gain.value = 0;
      wo.connect(wg);
      wg.connect(engineBus);
      wo.start();
      this.whineOsc = wo;
      this.whineGain = wg;

      // ── Silky Continuous Tyre Drift Screech: two resonant band-passes over seamless noise ──
      const sg = ctx.createGain();
      sg.gain.value = 0;
      for (const f of [1750, 2650]) {
        const n = this.noiseSource(true);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = 6;
        n.connect(bp);
        bp.connect(sg);
        this.skidSynth.push(bp);
        n.start();
      }
      sg.connect(engineBus);
      this.screechGain = sg;

      // ── Wind / road roar ──
      const wn = this.noiseSource(true);
      const wf = ctx.createBiquadFilter();
      wf.type = 'lowpass';
      wf.frequency.value = 400;
      const wgn = ctx.createGain();
      wgn.gain.value = 0;
      wn.connect(wf);
      wf.connect(wgn);
      wgn.connect(engineBus);
      wn.start();
      this.windGain = wgn;
      this.windFilter = wf;

      // ── Police siren (wailing triangle) ──
      const so = ctx.createOscillator();
      so.type = 'triangle';
      so.frequency.value = 900;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.42;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 330;
      lfo.connect(lfoGain);
      lfoGain.connect(so.frequency);
      const sgn = ctx.createGain();
      sgn.gain.value = 0;
      const sf = ctx.createBiquadFilter();
      sf.type = 'lowpass';
      sf.frequency.value = 2400;
      so.connect(sf);
      sf.connect(sgn);
      sgn.connect(sfxBus);
      so.start();
      lfo.start();
      this.sirenGain = sgn;
      this.sirenOsc = so;

      // ── Rain ambience ──
      const rn = this.noiseSource(true);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1200;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 7000;
      const rg = ctx.createGain();
      rg.gain.value = 0;
      rn.connect(hp);
      hp.connect(lp);
      lp.connect(rg);
      rg.connect(sfxBus);
      rn.start();
      this.rainGain = rg;

      // ── Subtle dark horror drone ambience (zero loop seams) ──
      const ambGain = ctx.createGain();
      ambGain.gain.value = 0;
      const ambLp = ctx.createBiquadFilter();
      ambLp.type = 'lowpass';
      ambLp.frequency.value = 160;
      for (const freq of [38, 56.5]) {
        const ao = ctx.createOscillator();
        ao.type = 'triangle';
        ao.frequency.value = freq;
        ao.connect(ambLp);
        ao.start();
      }
      ambLp.connect(ambGain);
      ambGain.connect(sfxBus);
      this.ambienceGain = ambGain;

      this.exposeDebug();
    }
  }

  private noiseSource(loop: boolean): AudioBufferSourceNode {
    const n = this.ctx!.createBufferSource();
    n.buffer = this.noiseBuf;
    n.loop = loop;
    if (loop) n.loopStart = Math.random();
    return n;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.master && !this.muted) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    this.exposeDebug();
  }

  public setMix(engineVol: number, sfxVol: number, screamVol: number) {
    this.engineMix = Math.max(0, Math.min(1, engineVol));
    this.sfxMix = Math.max(0, Math.min(1, sfxVol));
    this.screamMix = Math.max(0, Math.min(1, screamVol));
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.engineBus?.gain.setTargetAtTime(this.engineMix * 1.7, t, 0.05);
      this.sfxBus?.gain.setTargetAtTime(this.sfxMix, t, 0.05);
      this.screamBus?.gain.setTargetAtTime(this.screamMix * 0.62, t, 0.05);
    }
    this.exposeDebug();
  }

  public setHorrorAmbience(level: number) {
    if (!this.ctx || !this.ambienceGain) return;
    this.ambienceGain.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.022, this.ctx.currentTime, 0.6);
  }

  public updateDrive(speedRatio: number, drifting: boolean, nitroActive: boolean, active: boolean, braking = false) {
    if (!this.ctx || !this.engineGain || !this.engineFilter || !this.screechGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineTargetGain = 0;
      this.screechTargetGain = 0;
      this.recorded?.silence();
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.06);
      this.windGain.gain.setTargetAtTime(0, now, 0.1);
      this.whineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.15);
      this.exposeDebug();
      return;
    }
    const sr = Math.max(0, Math.min(1.25, speedRatio));
    const gearF = Math.min(4.999, sr * 5);
    const gear = Math.floor(gearF);
    const rpm = gearF - gear;
    this.gearPhase += (rpm - this.gearPhase) * 0.3;
    const base = 52 + this.gearPhase * 120 + gear * 10 + (nitroActive ? 28 : 0);
    this.engineTargetFreq = base;
    this.engineTargetGain = 0.11 + sr * 0.09;
    this.screechTargetGain = drifting ? 0.14 : braking && sr > 0.3 ? 0.07 : 0;

    this.engineOscs[0].frequency.setTargetAtTime(base, now, 0.04);
    this.engineOscs[1].frequency.setTargetAtTime(base * 0.5, now, 0.04);
    this.engineOscs[2].frequency.setTargetAtTime(base * 1.014, now, 0.04);
    this.engineOscs[3]?.frequency.setTargetAtTime(base * 1.5, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(340 + this.gearPhase * 1650 + (nitroActive ? 950 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(this.engineTargetGain, now, 0.08);
    this.whineOsc?.frequency.setTargetAtTime(base * 5.2, now, 0.05);
    this.whineGain?.gain.setTargetAtTime(nitroActive ? 0.036 : 0.005 * sr, now, 0.1);
    this.screechGain.gain.setTargetAtTime(this.screechTargetGain, now, 0.05);
    this.windFilter?.frequency.setTargetAtTime(300 + sr * 1400, now, 0.1);
    this.windGain.gain.setTargetAtTime(sr * 0.065, now, 0.15);
    this.exposeDebug();
  }

  /**
   * Engine driven by the live drivetrain: rpm (0..1 idle→redline), throttle load,
   * road speed (wind), silky continuous tyre drift screech and gear-shift dips.
   */
  public updateEngine(rpm01: number, load: number, speed01: number, screech: number, nitroActive: boolean, shifting: boolean) {
    if (!this.ctx || !this.engineGain || !this.engineFilter || !this.screechGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    const r = Math.max(0, Math.min(1.05, rpm01));
    const base = 36 + r * 192 + (nitroActive ? 20 : 0);
    const k = shifting ? 0.09 : 0.03;

    this.engineTargetFreq = base;
    this.engineTargetGain = (0.11 + r * 0.1) * (0.7 + load * 0.3) * (shifting ? 0.7 : 1);
    this.screechTargetGain = Math.max(0, Math.min(1, screech)) * 0.16;

    this.engineOscs[0].frequency.setTargetAtTime(base, now, k);
    this.engineOscs[1].frequency.setTargetAtTime(base * 0.5, now, k);
    this.engineOscs[2].frequency.setTargetAtTime(base * 1.014, now, k);
    this.engineOscs[3]?.frequency.setTargetAtTime(base * 1.5, now, k);
    const open = 0.42 + load * 0.58;
    this.engineFilter.frequency.setTargetAtTime((300 + r * 2150) * open + (nitroActive ? 1000 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(this.engineTargetGain, now, 0.05);
    this.whineOsc?.frequency.setTargetAtTime(base * 5.2, now, 0.05);
    this.whineGain?.gain.setTargetAtTime(nitroActive ? 0.04 : 0.004 + 0.006 * r * load, now, 0.1);
    this.screechGain.gain.setTargetAtTime(this.screechTargetGain, now, 0.04);
    this.windFilter?.frequency.setTargetAtTime(300 + speed01 * 1500, now, 0.1);
    this.windGain.gain.setTargetAtTime(speed01 * 0.065, now, 0.15);
    this.recorded?.update(r, load, nitroActive, shifting, 1 / 60);
    if (this.skidLoop) {
      // Rubber sings higher the harder it is dragged
      this.skidLoop.playbackRate.setTargetAtTime(0.82 + 0.34 * Math.min(1, screech), now, 0.08);
      this.screechGain.gain.setTargetAtTime(this.screechTargetGain * 2.1, now, screech > 0 ? 0.05 : 0.12);
    }
    this.exposeDebug();
  }

  /** proximity 0..1 (1 = cop right behind you). */
  public updateSiren(proximity: number) {
    if (!this.ctx || !this.sirenGain) return;
    this.sirenGain.gain.setTargetAtTime(Math.max(0, Math.min(1, proximity)) * (this.recorded ? 0.2 : 0.052), this.ctx.currentTime, 0.2);
  }

  public setRain(level: number) {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(level * 0.075, this.ctx.currentTime, 0.5);
  }

  // ── One-shot helpers ──
  private ready(): AudioContext | null {
    if (this.muted) return null;
    this.unlock();
    return this.ctx && this.master ? this.ctx : null;
  }

  private connectOutput(ctx: AudioContext, node: AudioNode, bus: MixBus, pan = 0) {
    const dst = this.busNode(bus) ?? this.master!;
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(p);
      p.connect(dst);
    } else {
      node.connect(dst);
    }
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0, bus: MixBus = 'sfx', pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g);
    this.connectOutput(ctx, g, bus, pan);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, delay = 0, bus: MixBus = 'sfx', pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const n = this.noiseSource(false);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    n.connect(f);
    f.connect(g);
    this.connectOutput(ctx, g, bus, pan);
    n.start(t, Math.random());
    n.stop(t + dur + 0.02);
  }

  private bumpCount(tag: string) {
    this.playedCounts[tag] = (this.playedCounts[tag] ?? 0) + 1;
  }

  /** Buttons are metal too: 'tap' a switch, 'go' a heavy door. */
  public playUi(kind: 'over' | 'tap' | 'go') {
    if (kind === 'go') this.playSample('bang', 0.42, { rate: 0.55, lowpass: 2600 });
    else this.playSample('bang', kind === 'tap' ? 0.085 : 0.018, { rate: kind === 'tap' ? 2.7 : 3.6, lowpass: 6500 });
  }

  public playCoin(combo = 1) {
    this.bumpCount('coin');
    const p = 880 + Math.min(700, combo * 60);
    this.tone('triangle', p, p, 0.07, 0.075);
    this.tone('triangle', p * 1.5, p * 1.5, 0.16, 0.065, 0.06);
  }

  public playJump() {
    this.bumpCount('jump');
    this.noise(0.5, 0.1, 'bandpass', 400, 2400, 2);
    this.tone('sine', 180, 520, 0.3, 0.065);
  }

  public playNitro() {
    this.bumpCount('nitro');
    this.noise(0.7, 0.15, 'bandpass', 300, 3200, 1.5, 0, 'engine');
    this.tone('sawtooth', 120, 460, 0.45, 0.068, 0, 'engine');
  }

  public playCrash(heavy = false) {
    this.bumpCount('crash');
    // Scraping along a wall reports a hit every few frames: one crash at a time
    const now = this.ctx?.currentTime ?? 0;
    if (this.hasSamples('crash')) {
      if (now - this.lastHitAt < (heavy ? 0.07 : 0.13)) return;
      this.lastHitAt = now;
      this.playSample('bang', heavy ? 0.95 : 0.5, { rate: (heavy ? 0.62 : 0.95) + Math.random() * 0.2 });
      this.playSample('crash', heavy ? 0.85 : 0.34, { rate: (heavy ? 0.78 : 1.05) + Math.random() * 0.24, lowpass: heavy ? 9000 : 5200 });
      return;
    }
    this.noise(heavy ? 0.5 : 0.25, heavy ? 0.34 : 0.2, 'lowpass', heavy ? 2200 : 3200, 180, 0.8);
    this.tone('square', heavy ? 180 : 260, heavy ? 60 : 110, heavy ? 0.35 : 0.18, heavy ? 0.068 : 0.045);
    this.tone('triangle', 1170, 1100, 0.3, heavy ? 0.04 : 0.022);
    this.tone('triangle', 1730, 1650, 0.22, heavy ? 0.028 : 0.016);
  }

  /** Crack in the exhaust: a short knock of sheet metal, played high. */
  public playPop(hot: number) {
    this.playSample('bang', 0.1 + 0.14 * hot, { rate: 2 + Math.random() * 0.9, bus: 'engine' });
  }

  public playGlass() {
    this.bumpCount('glass');
    if (this.playSample('glass', 0.42, { rate: 0.88 + Math.random() * 0.3 })) return;
    for (let i = 0; i < 5; i++) this.tone('sine', 2400 + Math.random() * 2600, 2000, 0.18 + Math.random() * 0.2, 0.028, i * 0.025);
    this.noise(0.25, 0.09, 'highpass', 4000, 6000, 0.7);
  }

  public playSmash(heavy = false) {
    this.playCrash(heavy);
  }

  public playSplat(clean = false) {
    this.bumpCount('splat');
    if (clean) {
      this.tone('sine', 520, 180, 0.18, 0.09, 0, 'sfx');
      this.tone('triangle', 1300, 1300, 0.08, 0.03, 0.04, 'sfx');
      return;
    }
    if (this.playSample('splat', 0.55, { rate: 0.85 + Math.random() * 0.3 })) return;
    this.noise(0.22, 0.22, 'lowpass', 900, 120, 1.2, 0, 'scream');
    this.tone('sine', 140, 50, 0.2, 0.13, 0, 'scream');
  }

  /** Classic Formant-Synthesized Horror/Arcade Vocal Screams (5 distinct Carmageddon-style variations, zero cutouts!). */
  private fireFormantScream(gainPeak: number, manic: boolean, gender?: 'female' | 'male', pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    if (this.activeScreams >= MAX_SCREAM_POLYPHONY) return;
    const now = ctx.currentTime;

    const presets: [number, number, number, number, number, number][] = [
      // [f0, f1, formant1, formant2, dur, vibHz]
      [620, 440, 1150, 2650, 0.95, 16], // high-pitched terrified shriek
      [230, 155, 760, 1850, 0.85, 12],  // deep guttural agony yell
      [480, 740, 1020, 2350, 1.05, 22], // frantic rising terror wail
      [740, 320, 1320, 2850, 0.6, 18],  // sudden blood-curdling yelp
      [350, 210, 900, 2100, 1.2, 14],   // long agonizing scream
      [900, 520, 1500, 3100, 0.75, 26], // shrill hysterical shriek
      [180, 120, 640, 1600, 1.1, 9],    // choking, dying groan
      [560, 280, 980, 2450, 0.9, 30],   // gargled sobbing howl
    ];
    const poolIdx = gender === 'female' ? [0, 2, 3, 5, 7] : gender === 'male' ? [1, 4, 2, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
    const variant = poolIdx[Math.floor(Math.random() * poolIdx.length)];
    const [baseF0, baseF1, form1, form2, dur, vibHz] = presets[variant];
    const genderShift = gender === 'female' ? 1.14 : gender === 'male' ? 0.86 : 1.0;
    const pitchJitter = (0.9 + Math.random() * 0.24 + (manic ? 0.1 : 0)) * genderShift;

    const src = ctx.createOscillator();
    src.type = variant % 2 === 0 ? 'sawtooth' : 'square';
    src.frequency.setValueAtTime(baseF0 * pitchJitter, now);
    src.frequency.exponentialRampToValueAtTime(Math.max(80, baseF1 * pitchJitter), now + dur);

    // Vocal vibrato / panic quiver
    const vib = ctx.createOscillator();
    vib.frequency.value = vibHz;
    const vibG = ctx.createGain();
    vibG.gain.value = baseF0 * 0.065;
    vib.connect(vibG);
    vibG.connect(src.frequency);

    // Dual parallel vocal formant filters + breathy scream noise
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    for (const [ff, q, gAmt] of [
      [form1, 4.5, 0.7],
      [form2, 6.0, 0.45],
    ] as const) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(ff * (0.94 + Math.random() * 0.14), now);
      bp.Q.value = q;
      const fg = ctx.createGain();
      fg.gain.value = gAmt;
      src.connect(bp);
      bp.connect(fg);
      fg.connect(env);
    }

    // Raspy glottal shriek noise layer
    const rasp = this.noiseSource(false);
    const rbp = ctx.createBiquadFilter();
    rbp.type = 'bandpass';
    rbp.frequency.value = form2;
    rbp.Q.value = 3;
    const rg = ctx.createGain();
    rg.gain.value = 0.22;
    rasp.connect(rbp);
    rbp.connect(rg);
    rg.connect(env);

    this.connectOutput(ctx, env, 'scream', pan);
    this.activeScreams++;
    this.bumpCount('scream');
    src.onended = () => {
      this.activeScreams = Math.max(0, this.activeScreams - 1);
    };
    src.start(now);
    vib.start(now);
    rasp.start(now, Math.random());
    src.stop(now + dur + 0.03);
    vib.stop(now + dur + 0.03);
    rasp.stop(now + dur + 0.03);
  }

  public playScream(manic = false, gender?: 'female' | 'male', pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastScreamAt < SCREAM_COOLDOWN_SEC) return;
    this.lastScreamAt = now;
    const kind: SampleKind = (gender ?? (Math.random() < 0.5 ? 'female' : 'male')) === 'female' ? 'screamF' : 'screamM';
    if (this.hasSamples(kind) && this.activeScreams < MAX_SCREAM_POLYPHONY) {
      this.activeScreams++;
      this.bumpCount('scream');
      const done = () => {
        this.activeScreams = Math.max(0, this.activeScreams - 1);
      };
      const rate = (0.9 + Math.random() * 0.2) * (manic ? 1.08 : 1);
      if (this.playSample(kind, manic ? 0.95 : 0.8, { rate, pan, onEnd: done })) {
        // A second, agonised voice layered on top for the really sick hits
        if (manic && this.hasSamples('pain')) this.playSample('pain', 0.5, { rate: 0.85 + Math.random() * 0.2, pan, delay: 0.12 + Math.random() * 0.2 });
        return;
      }
      done();
    }
    this.fireFormantScream(manic ? 0.18 : 0.15, manic, gender, pan);
  }

  /** Background panic shout from fleeing pedestrians using the same clean formant vocal engine. */
  public playPanicShout(gender?: 'female' | 'male', pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastPanicAt < PANIC_COOLDOWN_SEC) return;
    this.lastPanicAt = now;
    const kind: SampleKind = (gender ?? (Math.random() < 0.5 ? 'female' : 'male')) === 'female' ? 'screamF' : 'screamM';
    if (this.playSample(kind, 0.32, { rate: 0.95 + Math.random() * 0.25, pan, lowpass: 4200 })) return;
    this.fireFormantScream(0.05, false, gender, pan);
  }

  /** Visceral multi-layer wet crunch + arterial splat + bone snap; intensity 0..1. */
  public playGore(intensity = 0.5, pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastGoreAt < 0.065) return;
    this.lastGoreAt = now;
    this.bumpCount('gore');

    const k = Math.max(0.25, Math.min(1, intensity));
    // Real wet flesh: squelch + splatter recordings on top of the synthetic bone crunch
    this.playSample('gore', 0.55 + k * 0.45, { rate: 0.8 + Math.random() * 0.35, pan });
    if (k > 0.5) this.playSample('splat', 0.45 + k * 0.4, { rate: 0.75 + Math.random() * 0.3, pan, delay: 0.04 + Math.random() * 0.08 });
    this.noise(0.22 + k * 0.3, 0.22 + k * 0.22, 'lowpass', 950, 95, 1.5, 0, 'scream', pan);
    this.tone('sine', 125, 34, 0.26, 0.19 * k, 0, 'scream', pan);
    // Crisp bone-crack transients
    this.noise(0.045, 0.18 * k, 'bandpass', 2800, 1400, 6.5, 0.015, 'scream', pan);
    this.noise(0.04, 0.14 * k, 'bandpass', 3600, 1900, 8, 0.065, 'scream', pan);
    // Liquid splatter & visceral squelch
    this.noise(0.36, 0.16 * k, 'bandpass', 1400, 320, 2.2, 0.04, 'scream', pan);
    if (k > 0.65) {
      this.noise(0.45, 0.18, 'lowpass', 620, 100, 2.4, 0.08, 'scream', pan);
    }
  }

  /** Wet, choking death rattle of a crushed pedestrian. */
  public playDeathGurgle(pan = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    this.bumpCount('gurgle');
    if (this.playSample('death', 0.7, { rate: 0.85 + Math.random() * 0.2, pan, delay: 0.2 + Math.random() * 0.25 })) return;
    const now = ctx.currentTime + 0.25;
    const n = this.noiseSource(false);
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 1.3);
    lp.Q.value = 3.5;
    const am = ctx.createGain();
    am.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(11 + Math.random() * 5, now);
    lfo.frequency.linearRampToValueAtTime(5, now + 1.3);
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.5;
    lfo.connect(lfoG);
    lfoG.connect(am.gain);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 1.4);
    n.connect(lp);
    lp.connect(am);
    am.connect(env);
    this.connectOutput(ctx, env, 'scream', pan);
    n.start(now, Math.random());
    lfo.start(now);
    n.stop(now + 1.45);
    lfo.stop(now + 1.45);
  }

  /** Body hitting the bonnet/grille: dull meat thump + ribs cracking. */
  public playBodyImpact(speed01: number, pan = 0) {
    this.bumpCount('bodyhit');
    const k = Math.max(0.3, Math.min(1, speed01));
    this.playSample('splat', 0.4 + k * 0.5, { rate: 0.7 + Math.random() * 0.3, pan, bus: 'sfx' });
    this.tone('sine', 95, 40, 0.18, 0.22 * k, 0, 'sfx', pan);
    this.noise(0.12, 0.2 * k, 'lowpass', 1400, 200, 1.2, 0, 'sfx', pan);
    for (let i = 0; i < 3; i++) this.noise(0.03, 0.12 * k, 'bandpass', 2200 + Math.random() * 1800, 1500, 7, 0.02 + i * 0.03 + Math.random() * 0.02, 'sfx', pan);
  }

  public playExplosion(size = 1) {
    this.bumpCount('explosion');
    this.noise(1.6 * size, 0.44, 'lowpass', 1600, 60, 0.7);
    this.tone('sine', 90, 28, 0.9 * size, 0.3);
    this.noise(0.18, 0.22, 'highpass', 2000, 900, 0.5);
  }

  /** Thunderous building collapse + cascading structural cracks + shattering glass booms! */
  public playCollapse() {
    this.bumpCount('collapse');
    this.noise(2.9, 0.46, 'lowpass', 720, 38, 0.65);
    this.tone('sine', 62, 22, 2.4, 0.32);
    this.playGlass();
    this.noise(0.35, 0.24, 'highpass', 3200, 6500, 0.8, 0.12);
    for (let i = 0; i < 8; i++) {
      this.noise(0.32, 0.16, 'bandpass', 280 + Math.random() * 680, 110, 2.2, 0.16 + i * 0.22);
    }
    window.setTimeout(() => this.playGlass(), 240);
  }

  public playHydrant() {
    this.bumpCount('hydrant');
    this.noise(1.4, 0.13, 'bandpass', 2400, 1800, 0.8);
    this.tone('square', 220, 120, 0.12, 0.045);
  }

  public playHeal() {
    this.bumpCount('heal');
    [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.07, i * 0.06));
  }

  public playWhoosh(pan = 0) {
    this.noise(0.32, 0.34, 'bandpass', 420, 2600, 1.4, 0, 'sfx', pan);
    this.noise(0.22, 0.2, 'bandpass', 1900, 340, 1.2, 0.1, 'sfx', -pan * 0.6);
  }

  public playPower() {
    for (let i = 0; i < 4; i++) this.tone('square', 330 * Math.pow(1.335, i), 330 * Math.pow(1.335, i), 0.09, 0.1, i * 0.055);
    this.tone('sine', 90, 45, 0.3, 0.4);
  }

  /** Detuned roar plus sub drop when the driver loses it. */
  public playRage() {
    for (const f of [58, 61, 87, 92]) this.tone('sawtooth', f * 1.8, f, 1.1, 0.16);
    this.noise(1.2, 0.3, 'lowpass', 1600, 140, 2);
    this.tone('sine', 120, 28, 0.9, 0.7);
  }

  public playBusted() {
    for (const [d, f] of [[0, 1500], [0.09, 1900], [0.42, 1450], [0.5, 1850]] as const) this.noise(0.05, 0.4, 'bandpass', f, f * 1.2, 6, d);
    this.tone('sawtooth', 150, 62, 1.1, 0.24, 0.65);
  }

  private heliGain: GainNode | null = null;
  /** Rotor thump, 0 = silent. */
  public updateHeli(level: number) {
    const ctx = this.ready();
    if (!ctx) return;
    if (!this.heliGain) {
      if (level <= 0) return;
      const src = this.noiseSource(true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 230;
      const chop = ctx.createGain();
      chop.gain.value = 0.5;
      const lfo = ctx.createOscillator();
      lfo.type = 'sawtooth';
      lfo.frequency.value = 13;
      const depth = ctx.createGain();
      depth.gain.value = 0.5;
      lfo.connect(depth).connect(chop.gain);
      this.heliGain = ctx.createGain();
      this.heliGain.gain.value = 0;
      src.connect(lp).connect(chop).connect(this.heliGain);
      this.connectOutput(ctx, this.heliGain, 'sfx');
      src.start();
      lfo.start();
    }
    this.heliGain.gain.setTargetAtTime(level * 0.9, ctx.currentTime, 0.2);
  }

  public playCheckpoint() {
    this.bumpCount('checkpoint');
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.15, 0.045, i * 0.055));
    this.noise(0.8, 0.055, 'highpass', 6000, 9000, 0.5, 0.1);
  }

  public playThunder() {
    this.bumpCount('thunder');
    this.noise(3.5, 0.35, 'lowpass', 900, 50, 0.6, 0.15);
    this.noise(0.4, 0.2, 'lowpass', 3000, 400, 0.5);
  }

  public playWallHit() {
    this.bumpCount('wall');
    this.tone('square', 140, 70, 0.14, 0.055);
    this.noise(0.18, 0.19, 'lowpass', 1800, 300, 0.7);
  }
}

export const arcadeSound = new ArcadeSound();
