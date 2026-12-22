"""The terraces singing: old tunes nobody owns, and shouts everybody knows. A few
free speech voices (espeak-ng, pico2wave) say each word; every singer in the
stand is one of them with another head size, pitch and sense of timing, sung
to the tune. Needs numpy, pyworld, ffmpeg and those two:
python3 sounds/chants.py [names...]"""
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
import pyworld as pw

NAMES, sys.argv = sys.argv[1:], sys.argv[:1]
sys.path.insert(0, str(Path(__file__).parent))
from crowd import SR, save, stand, fade  # noqa: E402
FS, HOP = 22050, 5.0  # the singers; ms between WORLD frames
SINGERS = 44
HERE = Path(__file__).parent
SPEAKERS = {
    'en': [f'espeak:en-gb+{v}' for v in ('m1', 'm2', 'm3', 'm4', 'm7', 'f2')] + ['pico:en-GB'],
    'es': [f'espeak:es+{v}' for v in ('m1', 'm2', 'm3', 'm4', 'm7', 'f2')] + ['pico:es-ES'],
}

# A line is a list of (word, its notes); a note is (semitones above the home note, beats). None: not sung, called out.
def w(word, *notes):
    return word, notes


def tune(*lines):
    return [x for line in lines for x in line]


SAINTS = tune(
    [w('Oh', (0, 1)), w('when', (4, 1)), w('the', (5, 1)), w('boys', (7, 5)), w('go', (0, 1)), w('marching', (4, 1), (5, 1)), w('in', (7, 5))],
    [w('Oh', (0, 1)), w('when', (4, 1)), w('the', (5, 1)), w('boys', (7, 2)), w('go', (4, 2)), w('marching', (0, 2), (4, 2)), w('in', (2, 5))],
    [w('I', (4, 1)), w('want', (4, 1)), w('to', (2, 1)), w('be', (0, 3)), w('in', (0, 1)), w('that', (4, 2)), w('number', (7, 2), (5, 4))],
    [w('when', (4, 1)), w('the', (5, 1)), w('boys', (7, 2)), w('go', (4, 2)), w('marching', (0, 2), (2, 2)), w('in', (0, 4))],
)
GLORY = tune(
    [w('Glory', (7, 1.5), (5, 0.5)), w('glory', (4, 0.5), (7, 0.5)), w('hallelujah', (12, 0.5), (14, 0.5), (16, 2), (12, 2))],
    [w('Glory', (9, 1.5), (11, 0.5)), w('glory', (12, 0.5), (11, 0.5)), w('hallelujah', (12, 0.5), (9, 0.5), (7, 2), (4, 2))],
    [w('Glory', (7, 1.5), (5, 0.5)), w('glory', (4, 0.5), (7, 0.5)), w('hallelujah', (12, 0.5), (14, 0.5), (16, 2), (12, 1))],
    [w('and', (12, 1)), w('the', (14, 1)), w('boys', (14, 1)), w('go', (12, 0.5)), w('marching', (12, 0.5), (11, 1)), w('on', (12, 3))],
)
CUCA = tune(
    [w('Vamos', (0, 0.5), (0, 0.5)), w('equipo', (0, 0.5), (5, 1.5), (9, 1))] * 2,
    [w('hoy', (5, 1.5)), w('venimos', (5, 0.5), (4, 0.5), (4, 0.5)), w('a', (2, 0.5)), w('cantar', (2, 0.5), (0, 2.5))],
    [w('Vamos', (0, 0.5), (0, 0.5)), w('equipo', (0, 0.5), (4, 1.5), (7, 1))] * 2,
    [w('hoy', (12, 1)), w('tenemos', (14, 0.5), (12, 0.5), (10, 0.5)), w('que', (9, 0.5)), w('ganar', (7, 0.5), (5, 2.5))],
)
lo = lambda *notes: [w('lo', n) for n in notes]  # noqa: E731
TORERO = tune(lo((12, 1), (14, 0.75), (12, 0.25), (9, 1), (9, 0.75), (7, 0.25), (9, 0.75), (10, 0.25), (9, 2), (None, 1),
                 (10, 1), (7, 0.75), (12, 0.25), (9, 2), (5, 1), (2, 0.75), (7, 0.25), (0, 2.5)))
rest = lambda n: w('', (None, n))  # noqa: E731
COME_ON = [w('Come', (0, 0.75)), w('on', (2, 1.25)), rest(2), w('Come', (0, 0.75)), w('on', (2, 1.25)), rest(2)] * 2
SI_SE = [w('Sí', (3, 1)), w('se', (0, 0.5)), w('puede', (3, 1), (0, 1)), rest(1.5)] * 4

# name: words, language, beats a minute, home note (MIDI), claps and drum (beats into a bar, and how long that is), called out?
CHANTS = {
    'english-1': (SAINTS, 'en', 168, 48, None, (2, 4), False),
    'english-2': (GLORY, 'en', 104, 43, None, (1, 4), False),
    'english-3': (COME_ON, 'en', 126, 52, (2, 2.5, 3, 3.5), (0, 4), True),
    'spanish-1': (CUCA, 'es', 132, 47, (1, 2, 2.5), (0, 3), False),
    'spanish-2': (TORERO, 'es', 112, 45, (1, 3), (0, 4), False),
    'spanish-3': (SI_SE, 'es', 138, 52, (3, 3.5, 4), (0, 5), True),
}


def say(word, voice):
    kind, v = voice.split(':')
    with tempfile.TemporaryDirectory() as d:
        f = f'{d}/x.wav'
        subprocess.run(['espeak-ng', '-v', v, '-s', '120', '-a', '150', '-w', f, word] if kind == 'espeak' else ['pico2wave', '-l', v, '-w', f, word], check=True, capture_output=True)
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(FS), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    loud = np.flatnonzero(np.abs(x) > 0.02 * np.abs(x).max())
    x = x[max(0, loud[0] - 200):loud[-1] + 200]
    x = x / np.sqrt((x ** 2).mean()) * 0.1 + np.random.default_rng(1).normal(0, 1e-5, len(x))
    f0, t = pw.harvest(x, FS, f0_floor=55, f0_ceil=450, frame_period=HOP)
    return f0, pw.cheaptrick(x, f0, t, FS), pw.d4c(x, f0, t, FS)


def sing(args):
    """One singer, all the way through. (at, seconds) of each word are the same for everyone, more or less."""
    words, said, bpm, home, called, seed, secs = args
    rng = np.random.default_rng(seed)
    beat, head, late = 60 / bpm, rng.uniform(0.86, 1.1), abs(rng.normal(0, 0.035))
    woman = said['woman'] or rng.random() < 0.12
    if woman:
        head = rng.uniform(0.98, 1.14) if said['woman'] else 1.17
    off, out, at = rng.normal(0, 0.28), np.zeros(int((secs + 1.5) * FS)), 0
    for word, notes in words:
        long = sum(n for _, n in notes) * beat
        begin, at = at, at + long
        if not word or notes[0][0] is None:
            continue
        f0, sp, ap = said[word]
        voiced, n = f0 > 0, int(long * 1000 / HOP * (0.93 if long > 0.35 else 1))
        # Vowels are held, consonants are not.
        want = np.where(voiced, max(0.15, (n - (~voiced).sum()) / max(1, voiced.sum())), 1.0)
        path = np.cumsum(want) - want[0]
        i = np.interp(np.arange(n), path, np.arange(len(f0)))
        a, b, k = i.astype(int), np.minimum(i.astype(int) + 1, len(f0) - 1), (i % 1)[:, None]
        env = np.exp(np.log(sp[a]) * (1 - k) + np.log(sp[b]) * k)
        bins = np.arange(env.shape[1])
        env = np.array([np.interp(bins / head, bins, e) for e in env])
        air = ap[a] * (1 - k) + ap[b] * k
        # The tune, sliding into each note, a little off and a little unsteady.
        t, pitch, start = np.arange(n) * HOP / 1000, np.zeros(n), 0
        for semis, beats in notes:
            pitch[t >= start] = semis
            start += beats * beat
        soft = np.exp(-np.arange(-30, 31) ** 2 / (2 * 5 ** 2))
        pitch = np.convolve(np.pad(pitch, 30, mode='edge'), soft / soft.sum(), mode='valid')
        if called:
            pitch = pitch + rng.normal(0, 1.6) - 3.5 * np.clip(t / long, 0, 1) ** 2
        else:
            pitch += off * rng.uniform(0.6, 1.2) + rng.normal(0, 0.12)
        pitch += 0.12 * np.sin(2 * np.pi * rng.uniform(4.5, 6) * t + rng.uniform(0, 6)) * np.clip(t / 0.4, 0, 1)
        hz = 440 * 2 ** ((home + (12 if woman else 0) + pitch - 69) / 12)
        y = pw.synthesize(np.where(voiced[a], hz, 0.0), env.copy(order='C'), np.clip(air, 0, 1).copy(order='C'), FS, HOP)
        m = np.minimum(1, np.arange(len(y)) / (0.012 * FS)) * np.minimum(1, np.arange(len(y))[::-1] / (0.05 * FS))
        p = int(max(0, begin + 0.15 + late + rng.normal(0, 0.018)) * FS)
        y = (y * m)[:len(out) - p]
        out[p:p + len(y)] += y
    out = np.append(out[0], out[1:] - 0.72 * out[:-1])  # nobody whispers up there
    side = rng.uniform(0.1, 0.9)
    return out[:, None] / (np.sqrt((out ** 2).mean()) + 1e-9) * rng.uniform(0.5, 1) * np.array([np.cos(side * np.pi / 2), np.sin(side * np.pi / 2)])


def hits(name, times, secs, rng, people=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(HERE / f'{name}-1.mp3'), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x, out = np.frombuffer(raw, np.float32).reshape(-1, 2), np.zeros((int(secs * SR), 2))
    x = x[np.argmax(np.abs(x[:, 0]) > 0.03):]
    for t in times:
        for _ in range(people):
            p = int(max(0, t + 0.15 + rng.normal(0, 0.014 * (people > 1))) * SR)
            y = x[:max(0, len(out) - p)]
            out[p:p + len(y)] += y * rng.uniform(0.8, 1)
    return out


def chant(name, pool):
    words, lang, bpm, home, claps, drum, called = CHANTS[name]
    seed = sum(map(ord, name)) * 1000
    rng, beat = np.random.default_rng(seed), 60 / bpm
    beats = sum(n for _, notes in words for _, n in notes)
    secs = beats * beat
    said = []
    for v in SPEAKERS[lang]:
        said.append({'woman': 'f2' in v or 'pico' in v, **{word: say(word, v) for word, _ in words if word}})
    who = [0, 1, 2, 3, 4, 0, 1, 2, 3, 6, 5]
    parts = pool.map(sing, [(words, said[who[i % len(who)]], bpm, home, called, seed + i, secs) for i in range(SINGERS)])
    x = sum(parts)
    n = int(len(x) * SR / FS)
    x = np.stack([np.interp(np.arange(n) * FS / SR, np.arange(len(x)), x[:, c]) for c in (0, 1)], axis=1)
    x /= np.sqrt((x ** 2).mean())
    total = len(x) / SR
    bar = drum[1]
    every = lambda spots: [(b + s) * beat for b in np.arange(0, beats, bar) for s in spots if b + s < beats]  # noqa: E731
    thump = hits('drum', every((drum[0],) if bar % 2 else (drum[0], drum[0] + 2)) if not called else every((0,)), total, rng)
    x += thump / np.abs(thump).max() * 2.2
    if claps:
        c = hits('clap', every(claps), total, rng, 3)
        x += c / np.abs(c).max() * 2.4
    x = stand(x, 0.6, 1.6)
    crowd = load_bed(len(x))
    x += crowd / crowd.std() * x.std() * 0.22
    save(name, fade(x, 0.1, 1.2), 0.85, '72k')
    return f'{name}: {len(x) / SR:.1f} s'


def load_bed(n):
    """The real crowd under it."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-stream_loop', '-1', '-i', str(HERE / 'loud-1.mp3'), '-t', str(n / SR + 1), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)[:n].astype(float)


if __name__ == '__main__':
    with ProcessPoolExecutor() as pool:
        for name in NAMES or CHANTS:
            print(chant(name, pool), flush=True)
