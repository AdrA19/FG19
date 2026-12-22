"""Makes the game's own sounds: ball, boots, net, posts, whistle, drum.
Each is built the way the real thing makes its noise: a slap, a thump and the
ringing of whatever was hit. Needs numpy and ffmpeg: python3 sounds/make.py"""
import subprocess
import sys
from pathlib import Path
import numpy as np

SR = 44100
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent
rng = np.random.default_rng(19)


def time(secs): return np.arange(int(secs * SR)) / SR
def near(v, by=0.05): return v * (1 + rng.uniform(-by, by))


def band(x, lo, hi):
    """Keep the frequencies from lo to hi, with soft edges."""
    f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-6
    return np.fft.irfft(np.fft.rfft(x) / np.sqrt(1 + (lo / f) ** 6) / np.sqrt(1 + (f / hi) ** 6), len(x))


def noise(t, lo, hi):
    x = band(rng.standard_normal(len(t)), lo, hi)
    return x / np.abs(x).max()


def ring(t, freqs, amps, lasts):
    """Something solid that was hit: each way it can vibrate dies out on its own."""
    return sum(a * np.sin(2 * np.pi * f * t + rng.uniform(0, 0.6)) * np.exp(-t / d) for f, a, d in zip(freqs, amps, lasts))


def thump(t, start, end, drop, last):
    f = end + (start - end) * np.exp(-t / drop)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / last)


def outside(x, secs=0.5, wet=0.12, dark=3500):
    """Sound coming back off the stands."""
    t = time(secs)
    tail = noise(t, 200, dark) * np.exp(-t / (secs / 5)) * np.minimum(1, t / 0.02)
    n = len(x) + len(tail)
    back = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(tail, n), n)
    out = np.pad(x, (0, len(tail)))
    return out + back / (np.abs(back).max() + 1e-9) * np.abs(x).max() * wet


def save(name, x, peak=0.9, rate='80k'):
    x = x * np.minimum(1, np.arange(len(x)) / 24) * np.minimum(1, np.arange(len(x))[::-1] / 400)
    x = np.concatenate([np.zeros(int(0.06 * SR)), x / np.abs(x).max() * peak])  # some browsers cut the first moments of an MP3
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', rate, str(OUT / f'{name}.mp3')], input=x.astype(np.float32).tobytes(), check=True)


def kick(hard):
    """Boot on ball: the slap of leather, the ball's hollow ring, and the thump you feel."""
    t = time(0.34)
    x = thump(t, near(170 + 40 * hard), near(74), 0.016, 0.042 + 0.012 * hard) * 0.6
    x += ring(t, [near(f) for f in (228, 372, 541, 765, 1010)], (0.6, 0.5, 0.36, 0.24, 0.15), (0.045, 0.034, 0.026, 0.018, 0.012))
    x += noise(t, 900, 4200 + 2600 * hard) * np.exp(-t / 0.006) * (0.55 + 1.1 * hard)
    x += noise(t, 220, 1300) * np.exp(-t / 0.02) * (0.75 + 0.4 * hard)
    x += noise(t, 120, 700) * np.exp(-t / 0.07) * 0.1
    return np.tanh(x * (1.1 + 0.9 * hard))


def grains(t, count, lo, hi, last, shape):
    """Many tiny ticks: grass, string, wire."""
    x = np.zeros(len(t))
    for at in rng.choice(len(t) - 900, count, p=shape[:len(t) - 900] / shape[:len(t) - 900].sum()):
        g = time(0.02)
        x[at:at + len(g)] += (noise(g, lo, hi) * np.exp(-g / near(last, 0.5)) * rng.uniform(0.2, 1))[:len(x) - at]
    return x / np.abs(x).max()


def whistle(blasts, total):
    """A referee's whistle: three chambers a little out of tune, so they beat, and the breath behind them."""
    t = time(total)
    x = np.zeros(len(t))
    for start, last in blasts:
        i = (t >= start) & (t < start + last + 0.05)
        s = t[i] - start
        blow = np.minimum(1, s / 0.012) * np.clip((last - s) / 0.045, 0, 1) * (1 - 0.12 * np.exp(-s / 0.05))
        push = 1 + 0.012 * np.minimum(1, s / 0.03) - 0.02 * np.clip((s - last + 0.07) / 0.07, 0, 1) + 0.0015 * np.cumsum(noise(s, 5, 40)) / SR * 40
        tones = sum(a * np.sin(2 * np.pi * np.cumsum(f * push) / SR + 0.35 * np.sin(2 * np.pi * 2 * np.cumsum(f * push) / SR)) for f, a in ((2870, 1), (3105, 0.85), (3390, 0.55)))
        flutter = 1 + 0.22 * np.sin(2 * np.pi * np.cumsum(47 + 5 * noise(s, 1, 9)) / SR)
        x[i] += blow * (tones * flutter * 0.4 + noise(s, 1800, 9000) * 0.14)
    return outside(np.tanh(x * 1.3), 1.1, 0.3, 5000)


def main():
    for i in (1, 2, 3): save(f'kick-{i}', kick(0.25 + 0.1 * i), 0.8)
    for i in (1, 2, 3): save(f'shot-{i}', outside(kick(0.9 + 0.1 * i), 0.45, 0.1), 0.95)
    t = time(0.12)
    for i in (1, 2, 3): save(f'tap-{i}', thump(t, near(210), near(105), 0.01, 0.022) + ring(t, [near(260), near(430)], (0.6, 0.4), (0.02, 0.014)) + noise(t, 400, 2300) * np.exp(-t / 0.007) * 0.8, 0.6)
    t = time(0.3)
    for i in (1, 2): save(f'bounce-{i}', thump(t, near(150), near(72), 0.014, 0.04) + ring(t, [near(215), near(350), near(520)], (0.6, 0.45, 0.25), (0.045, 0.03, 0.02)) + noise(t, 300, 1700) * np.exp(-t / 0.014) * 0.7, 0.7)
    for i in (1, 2, 3, 4):  # a boot in the grass: heel, then studs and blades
        t = time(0.17)
        crunch = grains(t, 45, 900, 5200, 0.0025, np.exp(-((t - 0.045) / 0.03) ** 2))
        save(f'step-{i}', thump(t, near(95), 52, 0.01, 0.022) * 0.55 + noise(t, 250, 1500) * np.exp(-((t - 0.02) / 0.018) ** 2) * 0.4 + crunch * 0.5, 0.5)
    for i in (1, 2):  # sliding in: turf tearing past
        t = time(0.75)
        go = np.minimum(1, t / 0.03) * np.exp(-t / 0.24)
        save(f'slide-{i}', (noise(t, 350, 3400) * (0.7 + 0.3 * noise(t, 6, 40)) + grains(t, 260, 1200, 6000, 0.003, go) * 0.7) * go + thump(t, 90, 50, 0.02, 0.06) * 0.2, 0.6)
    for i in (1, 2):  # the ball runs up the net and drops: a hiss of string and a soft pull
        t = time(0.7)
        sway = np.minimum(1, t / 0.012) * np.exp(-t / 0.12) + 0.35 * np.exp(-((t - 0.3) / 0.09) ** 2)
        save(f'net-{i}', noise(t, 1100, 6500) * sway * 0.55 + grains(t, 220, 1800, 8000, 0.002, sway) * 0.6 * sway + noise(t, 160, 700) * np.exp(-t / 0.05) * 0.6, 0.7)
    for i in (1, 2):  # a hollow metal post rings like a free bar, each note split in two
        t = time(1.7)
        base, x = near(318, 0.04), np.zeros(len(t))
        for k, a, d in ((1, 0.8, 0.5), (2.756, 1, 0.42), (5.404, 0.55, 0.24), (8.933, 0.3, 0.12), (13.34, 0.15, 0.06)): x += ring(t, (base * k, base * k * 1.004), (a * 0.6, a * 0.4), (d, d * 0.85))
        save(f'post-{i}', outside(np.tanh(x * 0.8 + noise(t, 700, 6000) * np.exp(-t / 0.003) + thump(t, 230, 90, 0.015, 0.05)), 0.8, 0.18), 0.9)
    for i in (1, 2):  # chain link: a jangle of loose wire on a frame
        t = time(0.9)
        shake = np.exp(-t / 0.16)
        x = sum(np.roll(ring(t, [near(f, 0.12) for f in (1150, 1870, 2900, 4300)], (0.5, 0.6, 0.5, 0.3), (0.05, 0.04, 0.03, 0.02)) * rng.uniform(0.3, 1), int(at * SR)) * (t >= at) * np.exp(-at / 0.14) for at in np.sort(rng.exponential(0.11, 26)) if at < 0.6)
        save(f'fence-{i}', x / np.abs(x).max() + noise(t, 1500, 7000) * shake * 0.25 + thump(t, 130, 62, 0.02, 0.08) * 0.6, 0.8)
    for i in (1, 2):  # ball into gloves
        t = time(0.24)
        save(f'catch-{i}', thump(t, near(160), 88, 0.012, 0.03) * 0.5 + noise(t, 350, 1900) * np.exp(-t / 0.018) * 1.3 + noise(t, 1500, 5200) * np.exp(-((t - 0.05) / 0.025) ** 2) * 0.16, 0.8)
    for i in (1, 2):  # shin pads and boots
        t = time(0.26)
        save(f'tackle-{i}', kick(0.35)[:len(t)] * 0.8 + ring(t, [near(640), near(980), near(1530)], (0.3, 0.25, 0.12), (0.018, 0.014, 0.01)) + grains(t, 60, 700, 4200, 0.003, np.exp(-t / 0.05)) * 0.4, 0.8)
    t = time(0.42)
    save('whoosh-1', noise(t, 300, 1500) * np.exp(-((t - 0.14) / 0.075) ** 2), 0.5)
    save('whistle-1', whistle([(0, 0.42)], 0.5), 0.6)
    save('whistle-2', whistle([(0, 0.3), (0.42, 0.3), (0.84, 1.0)], 1.95), 0.6)
    t = time(0.8)  # a big drum at the back of the stand
    save('drum-1', outside(np.tanh(1.4 * (thump(t, 112, 61, 0.03, 0.17) + ring(t, (61 * 1.59, 61 * 2.14, 61 * 2.3, 61 * 2.65), (0.4, 0.25, 0.2, 0.12), (0.11, 0.08, 0.07, 0.05)) + noise(t, 600, 2600) * np.exp(-t / 0.005) * 0.4)), 0.8, 0.3, 1800), 0.9)
    for i in (1, 2):  # a few hundred people clapping once, not quite together
        t = time(0.45)
        x = np.zeros(len(t))
        for at in np.abs(rng.normal(0.045, 0.022, 90)):
            c, f = time(0.03), rng.uniform(800, 2100)
            j = int(at * SR)
            x[j:j + len(c)] += noise(c, f * 0.7, f * 1.6) * np.exp(-c / near(0.006, 0.4)) * rng.uniform(0.15, 1)
        save(f'clap-{i}', outside(x, 0.7, 0.35, 3000), 0.8)
    t = time(0.05)
    save('click-1', ring(t, (1180, 1760, 2650), (0.6, 0.35, 0.15), (0.007, 0.005, 0.003)) + noise(t, 1500, 5000) * np.exp(-t / 0.001) * 0.3, 0.5)


main()
