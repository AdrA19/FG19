"""Cuts the crowd out of real recordings (sources and licences: README.md), and
builds the groan and the booing, which none of them have, from many voices
over a real crowd. Needs numpy and ffmpeg: python3 sounds/crowd.py FOLDER
FOLDER holds cheer-01.mp3 ... cheer-10.mp3 (the pack's numbers) and applause.wav"""
import subprocess
import sys
from pathlib import Path
import numpy as np

SR = 44100
SRC, OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '.'), Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parent
rng = np.random.default_rng(90)


def load(name, start, secs):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(secs), '-i', str(SRC / name), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def loudness(x, secs):
    n = int(secs * SR)
    p = np.pad((x ** 2).mean(axis=1), (n // 2, n - n // 2 - 1), mode='reflect')
    c = np.cumsum(np.insert(p, 0, 0))
    return np.sqrt((c[n:] - c[:-n]) / n)[:len(x)] + 1e-6


def even(x, secs=1.2, how=0.85):
    """Take the swells out, so a loop doesn't pump."""
    return x / (loudness(x, secs) ** how)[:, None]


def loop(x, period, blend=2.0):
    """Goes round without a seam. A little more than one round, so the player can skip what MP3 adds at the ends."""
    n, b = int(period * SR), int(blend * SR)
    w = np.sqrt(np.linspace(0, 1, b))[:, None]
    out = x[:n].copy()
    out[:b] = x[:b] * w + x[n:n + b] * w[::-1]
    return np.concatenate([out, out[:int(0.6 * SR)]])


def fade(x, up, down):
    n = len(x)
    i = np.arange(n) / SR
    return x * (np.minimum(1, i / up) * np.minimum(1, i[::-1] / down) ** 1.5)[:, None]


def save(name, x, peak=0.9, rate='80k'):
    x = np.tanh(x / np.percentile(np.abs(x), 99.7) * 0.8)
    x = x / np.abs(x).max() * peak
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', rate, str(OUT / f'{name}.mp3')], input=x.astype(np.float32).tobytes(), check=True)


def mouth(x, formants):
    """Shape a sound with a vowel."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    shape = sum(a / (1 + ((f - c) / w) ** 2) for c, w, a in formants) + 0.004
    return np.fft.irfft(np.fft.rfft(x, axis=0) * shape[:, None], len(x), axis=0)


OO = ((330, 70, 1), (850, 100, 0.4), (2300, 200, 0.05))
OH = ((540, 90, 1), (930, 110, 0.6), (2500, 220, 0.08))


def voices(secs, count, tune, spread, late, last):
    """Many people on one vowel: each with their own pitch, wobble, start and end, and place in the stand."""
    t = np.arange(int(secs * SR)) / SR
    out = np.zeros((len(t), 2))
    for _ in range(count):
        man = rng.random() < 0.75
        start, size = abs(rng.normal(0, late)), rng.uniform(0.4, 1)
        s = np.clip(t - start, 0, None)
        wander = np.interp(t, np.arange(0, secs + 0.2, 0.09), np.cumsum(rng.normal(0, 0.006, len(np.arange(0, secs + 0.2, 0.09)))))
        pitch = (1 if man else 1.7) * tune(s) * 2 ** rng.normal(0, spread) * (1 + wander + 0.008 * np.sin(2 * np.pi * rng.uniform(4.5, 6.5) * t + rng.uniform(0, 6)))
        phase = 2 * np.pi * np.cumsum(pitch) / SR + rng.uniform(0, 6)
        x = sum(np.sin(k * phase + rng.uniform(0, 6)) / k ** 1.15 for k in range(1, 15))
        end = last * rng.uniform(0.7, 1.15)
        x *= np.minimum(1, s / rng.uniform(0.06, 0.16)) * np.clip((start + end - t) / rng.uniform(0.25, 0.6), 0, 1)
        side = rng.uniform(0.15, 0.85)
        out += x[:, None] * size * np.array([np.cos(side * np.pi / 2), np.sin(side * np.pi / 2)])
    return out / np.sqrt((out ** 2).mean())


def stand(x, wet=0.5, secs=1.4):
    """The sound of a big bowl of seats around it."""
    t = np.arange(int(secs * SR)) / SR
    tail = rng.standard_normal((len(t), 2)) * (np.exp(-t / (secs / 5)) * np.minimum(1, t / 0.03))[:, None]
    n = len(x) + len(tail)
    back = np.fft.irfft(np.fft.rfft(x, n, axis=0) * np.fft.rfft(tail, n, axis=0), n, axis=0)
    return np.pad(x, ((0, len(tail)), (0, 0))) + back / back.std() * x.std() * wet


def shout(secs, count, tune, spread, late, last, before, after, bed):
    v = voices(secs, count, tune, spread, late, last)
    t = np.arange(len(v)) / SR
    mix = np.clip(t / (last * 0.45), 0, 1)[:, None]
    v = mouth(v, before) * (1 - mix) + mouth(v, after) * mix
    crowd = even(bed)[:len(v)]
    real = mouth(crowd, after) * 0.75 / mouth(crowd, after).std() + crowd / crowd.std() * 0.4
    env = np.minimum(1, t / 0.18) * np.clip((last * 1.15 - t) / (last * 0.6), 0, 1)
    return stand(v / v.std() + real * env[:, None])


def main():
    save('calm-1', loop(even(load('cheer-10.mp3', 13, 14)), 12), 0.7)
    save('loud-1', loop(even(load('cheer-07.mp3', 9.5, 10.5), 0.8), 8.5), 0.8)
    save('roar-1', fade(load('cheer-03.mp3', 4.7, 13), 0.12, 6))
    save('roar-2', fade(load('cheer-02.mp3', 3.6, 11), 0.12, 5))
    save('cheer-1', fade(load('cheer-05.mp3', 7.4, 6.5), 0.15, 3.5), 0.8)
    save('cheer-2', fade(load('cheer-06.mp3', 6.6, 5.5), 0.15, 3), 0.8)
    save('chant-1', fade(load('cheer-08.mp3', 5.5, 9.5), 0.8, 3), 0.8)
    save('applause-1', fade(even(load('applause.wav', 4, 9), 1, 0.6), 0.5, 3), 0.7)
    bed = load('cheer-07.mp3', 9, 7)
    for i, top in ((1, 205), (2, 220)):  # up as it flies in, then down as it stays out
        save(f'ooh-{i}', shout(2.6, 80, lambda s: top * (0.8 + 0.25 * np.exp(-((s - 0.35) / 0.3) ** 2) - 0.1 * np.clip(s, 0, 2)), 0.2, 0.09, 1.7, OO, OH, bed), 0.85)
    save('groan-1', shout(3, 80, lambda s: 165 * (1.05 - 0.19 * np.clip(s, 0, 2.4)), 0.2, 0.13, 2.2, OH, OO, bed), 0.85)
    boo = shout(4.2, 90, lambda s: 128 * (1 + 0.05 * np.clip(s, 0, 0.5) - 0.02 * s), 0.17, 0.35, 3.3, OO, OO, bed)
    t = np.arange(len(boo)) / SR
    for _ in range(9):  # and whistling, with fingers
        at, last, f, side = rng.uniform(0, 2.4), rng.uniform(0.35, 0.9), rng.uniform(1700, 2600), rng.uniform(0.1, 0.9)
        s = np.clip((t - at) / last, 0, 1)
        w = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.22 * np.sin(np.pi * s) + 0.01 * np.sin(2 * np.pi * 7 * t))) / SR) * np.sin(np.pi * s) ** 0.6
        boo += stand(w[:, None] * np.array([1 - side, side]), 1.2)[:len(boo)] * 0.35 * boo.std() / 0.3
    save('boo-1', boo, 0.8)


if __name__ == '__main__':
    main()
