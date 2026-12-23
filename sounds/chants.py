"""The terraces singing: old tunes nobody owns, and shouts everybody knows. The
singers are 47 men (and a few women) from the recordings behind the Piper
speech voices, each with their own way of saying every word, sung to the tune
the way a stand does it: late, a bit off, drifting, and louder than they can.
Needs numpy, pyworld, piper-tts, ffmpeg and the voices (README.md):
python3 sounds/chants.py FOLDER [names...]
FOLDER holds en_GB-vctk-medium, es_ES-sharvard-medium, es_ES-davefx-medium and
es_MX-claude-high, each an .onnx and its .json"""
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
import pyworld as pw

VOICES, NAMES, sys.argv = Path(sys.argv[1]), sys.argv[2:], sys.argv[:1]
sys.path.insert(0, str(Path(__file__).parent))
from crowd import SR, save, stand, fade  # noqa: E402
FS, HOP = 22050, 5.0  # the singers; ms between WORLD frames
SINGERS = 60
HERE = Path(__file__).parent
MEN = 'p226 p227 p232 p237 p241 p243 p245 p246 p247 p251 p252 p254 p255 p256 p258 p259 p260 p263 p270 p271 p272 p273 p274 p275 p278 p279 p281 p284 p285 p286 p287 p292 p298 p302 p304 p311 p316 p326 p334 p345 p347 p360 p363 p364 p374 p376'.split()
WOMEN = 'p225 p229 p233 p240 p250 p268'.split()
# Spanish sounds for the British to sing, as near as theirs get.
NEAR = {'β': 'v', 'ɣ': 'ɡ', 'r': 'ɹ', 'ɾ': 'ɹ', 'o': 'ɔ', 'x': 'h', 'ʝ': 'j', 'ʎ': 'j'}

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


loaded = {}


def voice(name):
    """One for each process, kept."""
    if name not in loaded:
        import onnxruntime
        from piper import PiperVoice
        loaded[name] = PiperVoice.load(VOICES / f'{name}.onnx' if (VOICES / f'{name}.onnx').exists() else next(VOICES.glob(f'*{name}/{name}.onnx')))
        quiet = onnxruntime.SessionOptions()
        quiet.intra_op_num_threads = 1
        loaded[name].session = onnxruntime.InferenceSession(loaded[name].session._model_path, quiet, providers=['CPUExecutionProvider'])
    return loaded[name]


def say(word, who, lang, long):
    """The word as this person says it when it has to last `long` seconds: (f0, envelope, breath)."""
    from piper.config import SynthesisConfig
    name, speaker = who
    v = voice(name)
    v.config.espeak_voice = {'en': 'en-gb-x-rp', 'es': 'es'}[lang]
    sounds = [q for part in v.phonemize(word) for q in part]
    if lang == 'es' and name.startswith('en'):
        sounds = [NEAR.get(q, q) for q in sounds]
    ids, x, scale = v.phonemes_to_ids(sounds + ['!']), None, 1.0
    if isinstance(speaker, str):
        speaker = v.config.speaker_id_map[speaker]
    for _ in range(2):  # said once to hear how long it takes, then slower
        x = v.phoneme_ids_to_audio(ids, SynthesisConfig(speaker_id=speaker, length_scale=scale, noise_scale=0.8, noise_w_scale=0.6))
        x = np.asarray(x[0] if isinstance(x, tuple) else x, float).flatten()
        loud = np.flatnonzero(np.abs(x) > 0.03 * np.abs(x).max())
        x = x[max(0, loud[0] - 300):loud[-1] + 300]
        scale = float(np.clip(long / (len(x) / FS), 0.6, 3.2))
    x = x / np.sqrt((x ** 2).mean()) * 0.1 + np.random.default_rng(1).normal(0, 1e-5, len(x))
    f0, t = pw.harvest(x, FS, f0_floor=60, f0_ceil=420, frame_period=HOP)
    return f0, pw.cheaptrick(x, f0, t, FS), pw.d4c(x, f0, t, FS)


def soften(x, width):
    k = np.exp(-np.arange(-3 * width, 3 * width + 1) ** 2 / (2 * width ** 2))
    return np.convolve(np.pad(x, 3 * width, mode='edge'), k / k.sum(), mode='valid')


def sing(args):
    """One singer, all the way through."""
    words, who, woman, lang, bpm, home, called, seed, secs = args
    rng = np.random.default_rng(seed)
    beat, head = 60 / bpm, rng.uniform(0.95, 1.05) if who[0].startswith('en') else rng.uniform(0.87, 1.1)
    # The far end of the stand hears it later, and some are always behind; nobody keeps time all song long.
    late, wander = abs(rng.normal(0, 0.05)), 0.0
    off, tuneless = rng.normal(0, 0.2), rng.random() < 0.08
    out, at, said = np.zeros(int((secs + 1.8) * FS)), 0, {}
    breath = rng.random(4096) < 0.045  # words they don't sing: out of breath, or laughing
    for w_, (word, notes) in enumerate(words):
        long = sum(n for _, n in notes) * beat
        begin, at = at, at + long
        if not word or notes[0][0] is None or breath[w_]:
            continue
        key = (word, round(long, 2))
        if key not in said:
            said[key] = say(word, who, lang, long * 0.98)
        f0, sp, ap = said[key]
        voiced, n = f0 > 0, int(long * 1000 / HOP * rng.uniform(0.94, 1.06))
        want = np.where(voiced, max(0.3, (n - (~voiced).sum()) / max(1, voiced.sum())), 1.0)
        path = np.cumsum(want) - want[0]
        i = np.interp(np.arange(n), path, np.arange(len(f0)))
        a, b, k = i.astype(int), np.minimum(i.astype(int) + 1, len(f0) - 1), (i % 1)[:, None]
        env = np.exp(np.log(sp[a]) * (1 - k) + np.log(sp[b]) * k)
        bins = np.arange(env.shape[1])
        env = np.array([np.interp(bins / head, bins, e) for e in env])
        air = ap[a] * (1 - k) + ap[b] * k
        # How their own voice trembles and moves when they say it: kept, on top of the tune.
        ln = np.log2(np.where(voiced, f0, np.nan))
        ln = np.interp(np.arange(len(ln)), np.flatnonzero(voiced), ln[voiced]) if voiced.any() else np.zeros(len(f0))
        own = 12 * (ln - soften(ln, 14))[a]
        own_slow = 12 * (soften(ln, 14) - ln.mean())[a]
        t, pitch, start = np.arange(n) * HOP / 1000, np.zeros(n), 0
        for semis, beats in notes:
            pitch[t >= start] = semis
            start += beats * beat
        pitch = soften(pitch, int(rng.uniform(5, 10)))
        if called:
            pitch = pitch + rng.normal(0, 2.2) - 4 * np.clip(t / long, 0, 1) ** 2 + 0.6 * own_slow
        else:
            if tuneless:
                pitch = pitch * 0.55 + 2
            pitch += off + rng.normal(0, 0.14) + 0.12 * own_slow - rng.uniform(0.4, 2.2) * np.exp(-t / 0.05) - rng.uniform(0, 0.8) * np.clip((t - long * 0.75) / (long * 0.25), 0, 1)
        pitch += np.clip(own, -0.7, 0.7) + soften(rng.normal(0, 1, n), 12) * 0.8
        hz = 440 * 2 ** ((home + (12 if woman else 0) + pitch - 69) / 12)
        # Singing at the top of your voice is rough: more air in it, and not every beat of the vocal cords alike.
        hz *= 1 + rng.normal(0, 0.012, n)
        rough = np.clip(np.linspace(0, 1, air.shape[1]) * 1.6, 0, 1) * rng.uniform(0.1, 0.5)
        air = np.clip(air + rough[None, :] * (1 - air), 0, 1)
        y = pw.synthesize(np.where(voiced[a], hz, 0.0), env.copy(order='C'), air.copy(order='C'), FS, HOP)
        swell = 1 + 0.25 * soften(rng.normal(0, 1, len(y) // 110 + 2), 9).repeat(110)[:len(y)] * 4
        m = np.minimum(1, np.arange(len(y)) / (0.015 * FS)) * np.minimum(1, np.arange(len(y))[::-1] / (0.07 * FS))
        wander = 0.8 * wander + rng.normal(0, 0.022)
        p = int(max(0, begin + 0.2 + late + wander) * FS)
        y = (y * m * np.clip(swell, 0.3, 2) * rng.uniform(0.7, 1.15))[:max(0, len(out) - p)]
        out[p:p + len(y)] += y
    out = np.append(out[0], out[1:] - rng.uniform(0.5, 0.75) * out[:-1])  # nobody whispers up there
    side = rng.uniform(0.08, 0.92)
    return out[:, None] / (np.sqrt((out ** 2).mean()) + 1e-9) * rng.uniform(0.35, 1) * np.array([np.cos(side * np.pi / 2), np.sin(side * np.pi / 2)])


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
    singers = []
    for i in range(SINGERS):
        woman = i % 14 == 13
        if lang == 'es' and i % 2 == 0 and not woman:
            who = [('es_ES-sharvard-medium', 'M'), ('es_ES-davefx-medium', None), ('es_MX-claude-high', None)][i // 2 % 3]
        else:
            who = ('en_GB-vctk-medium', (WOMEN[i // 14 % len(WOMEN)] if woman else MEN[(i * 7 + seed) % len(MEN)]))
        singers.append((words, who, woman, lang, bpm, home, called, seed + i, secs))
    parts = pool.map(sing, singers)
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
    # Most of them are far away: what reaches you is as much the ground as the voices.
    x = stand(x, 0.95, 2.2)
    crowd = load_bed(len(x))
    # The rest of the ground joins in without words: the real crowd, swelling along with the song.
    n = int(0.12 * SR)
    level = np.convolve((x ** 2).mean(axis=1), np.ones(n) / n, mode='same') ** 0.5
    level = level[:, None] / level.max()
    x += crowd / crowd.std() * x.std() * (0.18 + 0.2 * level)
    # From across a stadium: the air takes the top off, and there is little below a man's voice.
    f = np.fft.rfftfreq(len(x), 1 / SR)
    far = 1 / np.sqrt(1 + (f / 2600) ** 2) / np.sqrt(1 + (f / 5200) ** 4) * np.sqrt((f / 170) ** 2 / (1 + (f / 170) ** 2) + 0.05)
    x = np.fft.irfft(np.fft.rfft(x, axis=0) * far[:, None], len(x), axis=0)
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
