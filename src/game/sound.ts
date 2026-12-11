// Procedural Web Audio engine — zero audio files. Unlocked on the first user gesture (AudioContext.resume()).
// Layers: multi-oscillator engine with gear simulation, tyre screech, wind, police siren, rain ambience
// and synthesized one-shots (crashes, explosions, glass, water, pickups, thunder…).

class ArcadeSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.85;
  private lastScreamAt = 0;
  private lastAnimalAt = 0;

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
  private gearPhase = 0;

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.master = master;

      const sr = ctx.sampleRate;
      const buf = ctx.createBuffer(1, sr * 2, sr);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      // ── Meaty V8 Engine: fundamental saw + deep sub-square + muscular fifth harmonic + detuned saw ──
      const ef = ctx.createBiquadFilter();
      ef.type = 'lowpass';
      ef.frequency.value = 420;
      ef.Q.value = 3.2;
      const eg = ctx.createGain();
      eg.gain.value = 0;
      ef.connect(eg);
      eg.connect(master);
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
      wg.connect(master);
      wo.start();
      this.whineOsc = wo;
      this.whineGain = wg;

      // ── Tyre screech: two resonant band-passes over noise ──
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
        n.start();
      }
      sg.connect(master);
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
      wgn.connect(master);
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
      sgn.connect(master);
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
      rg.connect(master);
      rn.start();
      this.rainGain = rg;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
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
  }

  public updateDrive(speedRatio: number, drifting: boolean, nitroActive: boolean, active: boolean, braking = false) {
    if (!this.ctx || !this.engineGain || !this.engineFilter || !this.screechGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.06);
      this.windGain.gain.setTargetAtTime(0, now, 0.1);
      this.whineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.15);
      return;
    }
    // Gear simulation: rpm climbs within each of 5 gears, drops on shift
    const sr = Math.max(0, Math.min(1.25, speedRatio));
    const gearF = Math.min(4.999, sr * 5);
    const gear = Math.floor(gearF);
    const rpm = gearF - gear;
    this.gearPhase += (rpm - this.gearPhase) * 0.3;
    const base = 52 + this.gearPhase * 120 + gear * 10 + (nitroActive ? 28 : 0);
    this.engineOscs[0].frequency.setTargetAtTime(base, now, 0.04);
    this.engineOscs[1].frequency.setTargetAtTime(base * 0.5, now, 0.04);
    this.engineOscs[2].frequency.setTargetAtTime(base * 1.014, now, 0.04);
    this.engineOscs[3]?.frequency.setTargetAtTime(base * 1.5, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(320 + this.gearPhase * 1500 + (nitroActive ? 900 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.05 + sr * 0.035, now, 0.08);
    this.whineOsc?.frequency.setTargetAtTime(base * 5.2, now, 0.05);
    this.whineGain?.gain.setTargetAtTime(nitroActive ? 0.03 : 0.004 * sr, now, 0.1);
    this.screechGain.gain.setTargetAtTime(drifting ? 0.07 : braking && sr > 0.3 ? 0.035 : 0, now, 0.05);
    this.windFilter?.frequency.setTargetAtTime(300 + sr * 1400, now, 0.1);
    this.windGain.gain.setTargetAtTime(sr * 0.06, now, 0.15);
  }

  /**
   * Engine driven by the real drivetrain: rpm (0..1 idle→redline), throttle load,
   * road speed (wind), tyre screech amount and gear-shift dips.
   */
  public updateEngine(rpm01: number, load: number, speed01: number, screech: number, nitroActive: boolean, shifting: boolean) {
    if (!this.ctx || !this.engineGain || !this.engineFilter || !this.screechGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    const r = Math.max(0, Math.min(1.05, rpm01));
    // Firing frequency of a V8-ish engine: ~ rpm/60 * 4 → 30 Hz idle … 520 Hz redline
    const base = 34 + r * 190 + (nitroActive ? 18 : 0);
    const k = shifting ? 0.09 : 0.03;
    this.engineOscs[0].frequency.setTargetAtTime(base, now, k);
    this.engineOscs[1].frequency.setTargetAtTime(base * 0.5, now, k);
    this.engineOscs[2].frequency.setTargetAtTime(base * 1.014, now, k);
    this.engineOscs[3]?.frequency.setTargetAtTime(base * 1.5, now, k);
    const open = 0.38 + load * 0.62;
    this.engineFilter.frequency.setTargetAtTime((280 + r * 2000) * open + (nitroActive ? 950 : 0), now, 0.05);
    this.engineGain.gain.setTargetAtTime((0.042 + r * 0.036) * (0.55 + load * 0.45) * (shifting ? 0.6 : 1), now, 0.05);
    this.whineOsc?.frequency.setTargetAtTime(base * 5.2, now, 0.05);
    this.whineGain?.gain.setTargetAtTime(nitroActive ? 0.035 : 0.003 + 0.005 * r * load, now, 0.1);
    this.screechGain.gain.setTargetAtTime(Math.max(0, Math.min(1, screech)) * 0.095, now, 0.04);
    this.windFilter?.frequency.setTargetAtTime(300 + speed01 * 1500, now, 0.1);
    this.windGain.gain.setTargetAtTime(speed01 * 0.065, now, 0.15);
  }

  /** proximity 0..1 (1 = cop right behind you). */
  public updateSiren(proximity: number) {
    if (!this.ctx || !this.sirenGain) return;
    this.sirenGain.gain.setTargetAtTime(Math.max(0, Math.min(1, proximity)) * 0.045, this.ctx.currentTime, 0.2);
  }

  public setRain(level: number) {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(level * 0.07, this.ctx.currentTime, 0.5);
  }

  // ── One-shot helpers ──
  private ready(): AudioContext | null {
    if (this.muted) return null;
    this.unlock();
    return this.ctx && this.master ? this.ctx : null;
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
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
    g.connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, q = 1, delay = 0) {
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
    g.connect(this.master!);
    n.start(t, Math.random());
    n.stop(t + dur + 0.02);
  }

  public playCoin(combo = 1) {
    const p = 880 + Math.min(700, combo * 60);
    this.tone('triangle', p, p, 0.07, 0.07);
    this.tone('triangle', p * 1.5, p * 1.5, 0.16, 0.06, 0.06);
  }

  public playJump() {
    this.noise(0.5, 0.09, 'bandpass', 400, 2400, 2);
    this.tone('sine', 180, 520, 0.3, 0.06);
  }

  public playNitro() {
    this.noise(0.7, 0.14, 'bandpass', 300, 3200, 1.5);
    this.tone('sawtooth', 120, 460, 0.45, 0.06);
  }

  public playCrash(heavy = false) {
    this.noise(heavy ? 0.5 : 0.25, heavy ? 0.32 : 0.18, 'lowpass', heavy ? 2200 : 3200, 180, 0.8);
    this.tone('square', heavy ? 180 : 260, heavy ? 60 : 110, heavy ? 0.35 : 0.18, heavy ? 0.06 : 0.04);
    this.tone('triangle', 1170, 1100, 0.3, heavy ? 0.035 : 0.02);
    this.tone('triangle', 1730, 1650, 0.22, heavy ? 0.025 : 0.015);
  }

  public playGlass() {
    for (let i = 0; i < 5; i++) this.tone('sine', 2400 + Math.random() * 2600, 2000, 0.18 + Math.random() * 0.2, 0.025, i * 0.025);
    this.noise(0.25, 0.08, 'highpass', 4000, 6000, 0.7);
  }

  public playSplat(clean = false) {
    if (clean) {
      this.tone('sine', 520, 180, 0.18, 0.09);
      this.tone('triangle', 1300, 1300, 0.08, 0.03, 0.04);
      return;
    }
    this.noise(0.22, 0.2, 'lowpass', 900, 120, 1.2);
    this.tone('sine', 140, 50, 0.2, 0.12);
  }

  /** Formant-synthesized horror/arcade vocal screams (5 distinct variations: shriek, guttural yell, panic wail, manic horror, gasp). */
  public playScream(manic = false) {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastScreamAt < 0.085) return;
    this.lastScreamAt = now;

    const variant = Math.floor(Math.random() * 5);
    const presets: [number, number, number, number, number, number][] = [
      // [f0, f1, formant1, formant2, dur, vibHz]
      [620, 440, 1150, 2650, 0.55, 16], // high-pitched terrified shriek
      [230, 155, 760, 1850, 0.5, 12],   // deep guttural agony yell
      [480, 740, 1020, 2350, 0.62, 22], // frantic rising terror wail
      [740, 320, 1320, 2850, 0.42, 18], // sudden blood-curdling horror yelp
      [350, 210, 900, 2100, 0.68, 14],  // long agonizing Carmageddon scream
    ];
    const [baseF0, baseF1, form1, form2, dur, vibHz] = presets[variant];
    const pitchJitter = 0.88 + Math.random() * 0.28 + (manic ? 0.12 : 0);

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
    env.gain.linearRampToValueAtTime(0.16, now + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    for (const [ff, q, gAmt] of [[form1, 4.5, 0.7], [form2, 6.0, 0.45]] as const) {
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

    env.connect(this.master!);
    src.start(now);
    vib.start(now);
    rasp.start(now, Math.random());
    src.stop(now + dur + 0.03);
    vib.stop(now + dur + 0.03);
    rasp.stop(now + dur + 0.03);
  }

  /** Distinct animal vocalizations on scatter or impact (horse, cow, sheep, dog, cat, rat, pigeon). */
  public playAnimal(kind: 'horse' | 'cow' | 'sheep' | 'dog' | 'cat' | 'rat' | 'pigeon') {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastAnimalAt < 0.08) return;
    this.lastAnimalAt = now;

    if (kind === 'cow') {
      // Resonant farm cow moo (low sawtooth through nasal formant)
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(145, now);
      o.frequency.exponentialRampToValueAtTime(92, now + 0.62);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(420, now);
      f.frequency.linearRampToValueAtTime(280, now + 0.62);
      f.Q.value = 4.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      o.connect(f);
      f.connect(g);
      g.connect(this.master!);
      o.start(now);
      o.stop(now + 0.68);
    } else if (kind === 'horse') {
      // Panic horse whinny/neigh with rapid vibrato drop
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(920, now);
      o.frequency.exponentialRampToValueAtTime(340, now + 0.55);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 18;
      const lg = ctx.createGain();
      lg.gain.value = 85;
      lfo.connect(lg);
      lg.connect(o.frequency);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 3.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      o.connect(bp);
      bp.connect(g);
      g.connect(this.master!);
      o.start(now);
      lfo.start(now);
      o.stop(now + 0.6);
      lfo.stop(now + 0.6);
    } else if (kind === 'sheep') {
      // Fast tremolo sheep bleat
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(420, now);
      o.frequency.linearRampToValueAtTime(370, now + 0.42);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 26;
      const lg = ctx.createGain();
      lg.gain.value = 38;
      lfo.connect(lg);
      lg.connect(o.frequency);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 4.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      o.connect(bp);
      bp.connect(g);
      g.connect(this.master!);
      o.start(now);
      lfo.start(now);
      o.stop(now + 0.46);
      lfo.stop(now + 0.46);
    } else if (kind === 'dog') {
      // Startled bark/yelp
      this.tone('sawtooth', 580, 230, 0.16, 0.14);
      this.noise(0.12, 0.12, 'bandpass', 1200, 600, 2.5);
    } else if (kind === 'cat') {
      this.tone('sawtooth', 1100, 1680, 0.12, 0.1);
      this.tone('sawtooth', 1680, 720, 0.24, 0.09, 0.11);
    } else if (kind === 'rat') {
      this.tone('sine', 3300, 5100, 0.08, 0.08);
      this.tone('sine', 4600, 2900, 0.07, 0.07, 0.07);
    } else {
      this.noise(0.24, 0.09, 'bandpass', 1600, 900, 2);
    }
  }

  /** Visceral multi-layer wet crunch + arterial splat + bone snap; intensity 0..1. */
  public playGore(intensity = 0.5) {
    const k = Math.max(0.25, Math.min(1, intensity));
    // Wet meaty crunch + low sub impact
    this.noise(0.22 + k * 0.3, 0.22 + k * 0.22, 'lowpass', 950, 95, 1.5);
    this.tone('sine', 125, 34, 0.26, 0.19 * k);
    // Crisp bone-crack transients
    this.noise(0.045, 0.18 * k, 'bandpass', 2800, 1400, 6.5, 0.015);
    this.noise(0.04, 0.14 * k, 'bandpass', 3600, 1900, 8, 0.065);
    // Liquid splatter & visceral squelch
    this.noise(0.36, 0.16 * k, 'bandpass', 1400, 320, 2.2, 0.04);
    if (k > 0.65) {
      this.noise(0.45, 0.18, 'lowpass', 620, 100, 2.4, 0.08);
    }
  }

  public playExplosion(size = 1) {
    this.noise(1.6 * size, 0.44, 'lowpass', 1600, 60, 0.7);
    this.tone('sine', 90, 28, 0.9 * size, 0.3);
    this.noise(0.18, 0.22, 'highpass', 2000, 900, 0.5);
  }

  /** Thunderous building collapse + cascading structural cracks + shattering glass booms! */
  public playCollapse() {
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
    this.noise(1.4, 0.12, 'bandpass', 2400, 1800, 0.8);
    this.tone('square', 220, 120, 0.12, 0.04);
  }

  public playHeal() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.06, i * 0.06));
  }

  public playCheckpoint() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.15, 0.04, i * 0.055));
    this.noise(0.8, 0.05, 'highpass', 6000, 9000, 0.5, 0.1);
  }

  public playThunder() {
    this.noise(3.5, 0.35, 'lowpass', 900, 50, 0.6, 0.15);
    this.noise(0.4, 0.2, 'lowpass', 3000, 400, 0.5);
  }

  public playWallHit() {
    this.tone('square', 140, 70, 0.14, 0.05);
    this.noise(0.18, 0.18, 'lowpass', 1800, 300, 0.7);
  }
}

export const arcadeSound = new ArcadeSound();
