# Cuts the game's car sounds out of public recordings (sources and licences: public/assets/sfx/CREDITS.txt).
#   python tools/make_sounds.py <folder with the recordings> [names...]
# Engine loops: a full-throttle pull runs through all revs; each loop takes a short piece of it, is bent to one steady pitch and
# closed end to start. Loops carry 0.1 s of themselves on both sides, so the padding an MP3 adds can never be heard.
import json, os, subprocess, sys
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'sfx')
EDGE = 0.1


def load(path, t0=0.0, t1=None):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(t0)] + (['-t', str(t1 - t0)] if t1 else []) + ['-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).astype(np.float64)


def save(name, x, rate=80):
    x = np.clip(x, -1, 1).astype(np.float32).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', f'{rate}k', os.path.join(OUT, name)], input=x, check=True)


def highpass(x, hz):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X * (f / (f + hz)) ** 2, len(x))


def even(x, win=0.12):
    """Takes swells out of the loudness, so a loop does not pump."""
    # Averaged in steps of 5 ms: fast, and nobody hears the difference
    h = SR // 200
    blocks = np.add.reduceat(x * x, np.arange(0, len(x), h)) / h
    k = np.hanning(max(3, int(win * 200)) + 2)
    env = np.sqrt(np.convolve(np.pad(blocks, len(k), mode='edge'), k / k.sum(), 'same')[len(k):-len(k)])
    env = np.interp(np.arange(len(x)), np.arange(len(blocks)) * h + h / 2, env) + 1e-4
    return x * (np.median(env) / env)


def close(x, length, fade):
    """Loop of `length` samples: what follows its end is faded into its beginning."""
    k = np.linspace(0, 1, fade)
    y = x[:length].copy()
    y[:fade] = x[:fade] * np.sqrt(k) * 0 + x[:fade] * k + x[length:length + fade] * (1 - k)
    return y


def best_loop(x, lo, hi, fade=0.06):
    """Length between lo and hi seconds after which the sound looks most like its own beginning."""
    n = int(fade * SR)
    a = x[:n]
    end = min(int(hi * SR), len(x) - n)
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    dot = np.fft.irfft(np.fft.rfft(x, size) * np.conj(np.fft.rfft(a, size)), size)
    power = np.cumsum(np.r_[0, x * x])
    L = np.arange(int(lo * SR), end)
    c = dot[L] / np.sqrt((a @ a) * (power[L + n] - power[L]) + 1e-12)
    i = int(np.argmax(c))
    return int(L[i]), n, float(c[i])


def track(x, f0, f1):
    """Fundamental through a pull that goes from about f0 to f1 (Hz): follows the row of harmonics."""
    W, H = 4096, 1024
    ts, fs = [], []
    freqs = np.fft.rfftfreq(W * 2, 1 / SR)
    for i in range(0, len(x) - W, H):
        guess = f0 + (f1 - f0) * (i + W / 2) / len(x)
        S = np.log1p(300 * np.abs(np.fft.rfft(x[i:i + W] * np.hanning(W), W * 2)))
        cand = guess * np.linspace(0.86, 1.14, 57)
        score = sum(np.interp(cand * k, freqs, S) for k in range(2, 17)) - sum(np.interp(cand * (k + 0.5), freqs, S) for k in range(2, 17))
        ts.append((i + W / 2) / SR)
        fs.append(cand[int(np.argmax(score))])
    return np.polyfit(ts, fs, 2)


def steady(path, t0, t1, f0, f1, seconds=0.75):
    """A piece of a pull, bent to its middle pitch and closed on whole engine cycles."""
    pad = 0.12
    x = load(path, t0 - pad, t1 + pad)
    p = track(x, f0, f1)
    t = np.arange(len(x)) / SR
    f = np.polyval(p, t)
    phase = np.cumsum(f) / SR
    mid = float(np.polyval(p, len(x) / 2 / SR))
    want = np.arange(phase[0], phase[-1], mid / SR)
    y = even(np.interp(np.interp(want, phase, np.arange(len(x))), np.arange(len(x)), x))
    fade = int(3 / mid * SR)
    cycles = int(min(seconds, (len(y) - fade - 10) / SR) * mid)
    L = int(round(cycles / mid * SR))
    return close(y, L, fade), mid


def finish(name, y, rms, hp=0, rate=80):
    if hp:
        y = np.tile(y, 3)
        y = highpass(y, hp)[len(y) // 3:2 * len(y) // 3]
    y = y * (rms / np.sqrt((y * y).mean()))
    y = np.tanh(y * 1.15) / 1.15
    e = int(EDGE * SR)
    wrapped = np.concatenate([np.resize(y[-e:], e) if len(y) >= e else np.tile(y, 9)[-e:], y, np.tile(y, 9)[:e]])
    save(name, wrapped, rate)
    jump = abs(y[0] - y[-1]) / (np.abs(np.diff(y)).max() + 1e-9)
    print(f'{name:22s} {len(y) / SR:6.3f} s  dikis {jump:4.2f} (1 = sesin kendi en buyuk adimi)')
    return round(len(y) / SR, 6)


def shot(name, path, t0, t1, peak=0.9, hp=0, rate=80):
    x = load(path, t0, t1)
    if hp:
        x = highpass(x, hp)
    n = int(0.004 * SR)
    m = min(int(0.12 * SR), len(x) // 3)
    x[:n] *= np.linspace(0, 1, n)
    x[-m:] *= np.linspace(1, 0, m) ** 1.5
    x *= peak / np.abs(x).max()
    save(name, x, rate)
    print(f'{name:22s} {len(x) / SR:6.3f} s')
    return name


def main(src, only):
    at = lambda n: os.path.join(src, n + '.mp3')
    loops = {'voices': {'sport': [], 'v8': [], 'truck': []}}
    path = os.path.join(OUT, 'loops.json')
    if os.path.exists(path):
        loops = json.load(open(path))

    def bank(voice, i, y, rpm, rms, hp=30):
        rows = loops['voices'][voice] = [r for r in loops['voices'][voice] if r['file'] != f'eng_{voice}_{i}.mp3']
        n = f'eng_{voice}_{i}.mp3'
        rows.append({'file': n, 'len': finish(n, y, rms, hp), 'rpm': round(rpm)})
        rows.sort(key=lambda r: r['rpm'])

    def plain(name, t0, t1, lo, hi, level=0.25):
        x = even(load(at(name), t0, t1), level)
        L, n, c = best_loop(x, lo, hi)
        print(f'   {name} {L / SR:.3f} s, uclar {c:.2f} benzer')
        return close(x, L, n)

    if not only or 'sport' in only:
        # Mercedes 190E 2.3-16, full throttle under the bonnet. Hz here is one engine cycle = two turns, so rpm = Hz * 120
        for i, (t0, t1, f0, f1) in enumerate([(2.1, 2.7, 30, 40), (2.8, 3.4, 42, 51.5), (3.5, 4.1, 53, 60)], 3):
            y, hz = steady(at('merc_hizlan'), t0, t1, f0, f1)
            bank('sport', i, y, hz * 120, 0.2)
        bank('sport', 1, plain('merc500_ic', 0.3, 7.9, 1.2, 2.4), 1010, 0.16, 25)
        bank('sport', 2, plain('merc2500', 0.1, 3.9, 0.9, 1.6), 2430, 0.18, 45)
    if not only or 'v8' in only:
        bank('v8', 1, plain('v8_acik', 98.4, 102.2, 1.0, 1.9), 840, 0.17)
        # Four bangs a turn: rpm = Hz * 15
        y, hz = steady(at('v8b'), 0.5, 1.3, 75, 84, 0.7)
        bank('v8', 2, y, hz * 15, 0.2)
    if not only or 'truck' in only:
        for i, (t, rpm) in enumerate([(20, 990), (100, 2010), (165, 2940)], 1):
            bank('truck', i, plain('ranger', t, t + 3.2, 1.0, 1.7), rpm, [0.17, 0.19, 0.2][i - 1])
    if not only or 'loop' in only:
        loops['skid'] = {'file': 'skid.mp3', 'len': finish('skid.mp3', plain('kay2', 2.0, 6.5, 1.8, 3.0, 0.4), 0.2, 250)}
        loops['siren'] = {'file': 'siren.mp3', 'len': finish('siren.mp3', plain('siren1', 1.0, 15.5, 3.5, 9.5, 0.5), 0.2, 300, 64)}
    json.dump(loops, open(path, 'w'), indent=1)

    if not only or 'shot' in only:
        man_path = os.path.join(OUT, 'manifest.json')
        man = json.load(open(man_path))
        man['crash'] = [shot('crash_01.mp3', at('carp1'), 0, 2.3), shot('crash_02.mp3', at('carp3'), 0, 0.9), shot('crash_03.mp3', at('metal1'), 0, 1.4), shot('crash_04.mp3', at('carp2'), 0, 2.4)]
        man['bang'] = [shot('bang_01.mp3', at('kapi'), 0, 0.44), shot('bang_02.mp3', at('metal2'), 0, 1.1, hp=60)]
        man['glass'] = [shot('glass_01.mp3', at('cam1'), 0, 1.25), shot('glass_02.mp3', at('cam2'), 0, 1.9), shot('glass_03.mp3', at('cam3'), 0, 1.05)]
        json.dump(man, open(man_path, 'w'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
