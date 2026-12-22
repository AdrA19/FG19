"""The music of the cage: a samba written for this game, played on the free
FluidR3 instruments (MIT licence). Needs numpy, ffmpeg, fluidsynth and
FluidR3_GM.sf2: python3 sounds/samba.py [FluidR3_GM.sf2]"""
import struct
import subprocess
import sys
import tempfile
import numpy as np

SF2, sys.argv = (sys.argv + ['/usr/share/sounds/sf2/FluidR3_GM.sf2'])[1], sys.argv[:1]
sys.path.insert(0, str(__import__('pathlib').Path(__file__).parent))
from crowd import SR, save  # noqa: E402

BPM, BARS, PPQ = 100, 24, 480
rng = np.random.default_rng(5)
events = []  # (tick, status, a, b)
FEEL = (0, 0.06, -0.06, -0.1)  # the sway of the sixteenths, in sixteenths


def hit(ch, bar, step, note, vol, last=0.9):
    for lap in range(2):  # twice round: the second time the first one is still ringing
        t = ((lap * BARS + bar) * 16 + step + FEEL[int(step) % 4]) * PPQ / 4
        t = max(0, t + rng.normal(0, 3))
        v = int(np.clip(vol * 127 + rng.normal(0, 4), 1, 127))
        events.extend([(int(t), 0x90 | ch, note, v), (int(t + last * PPQ / 4), 0x80 | ch, note, 0)])


def beat(bar, line, note, vol, soft=0.6):
    """x: hit, o: softer, .: nothing"""
    for i, c in enumerate(line):
        if c != '.':
            hit(9, bar, i, note, vol * (soft if c == 'o' else 1))


GUITAR, CAVACO, BASS, FLUTE, BRASS = 0, 1, 2, 3, 4
Am, Dm, G7, C, F, Fm, Em, A7, D7, E7 = ('A2 G3 C4 E4', 'D3 F3 C4 E4', 'G2 F3 B3 E4', 'C3 G3 B3 E4', 'F2 A3 C4 E4', 'F2 G#3 C4 D4', 'E2 G3 B3 D4', 'A2 G3 C#4 E4', 'D3 F#3 C4 E4', 'E2 G#3 B3 D4')
PART_A = [Am, Dm, G7, C, F, Dm, E7, Am]
PART_B = [Dm, G7, C, A7, Dm, Fm, Em, E7]
# (bar, step, length, note)
TUNE_A = '''0 2 2 E5|0 4 1 A5|0 5 2 G5|0 7 2 E5|0 10 2 C5|0 12 1 D5|0 13 3 E5
1 2 2 F5|1 4 1 A5|1 5 2 G5|1 7 2 F5|1 10 5 D5
2 2 2 D5|2 4 1 G5|2 5 2 F5|2 7 2 D5|2 10 2 B4|2 12 1 C5|2 13 3 D5
3 2 2 E5|3 4 1 G5|3 5 2 E5|3 7 6 C5
4 2 2 A5|4 4 1 C6|4 5 2 B5|4 7 2 A5|4 10 2 E5|4 12 1 G5|4 13 3 F5
5 2 2 F5|5 4 1 A5|5 5 2 F5|5 7 2 D5|5 10 5 F5
6 0 2 E5|6 3 2 G#5|6 6 2 B5|6 9 1 A5|6 10 2 G#5|6 13 2 E5
7 0 3 A5|7 4 1 E5|7 5 2 C5|7 8 5 A4'''
TUNE_B = '''0 0 5 A5|0 6 1 F5|0 7 2 G5|0 10 5 A5
1 0 5 B5|1 6 1 G5|1 7 2 A5|1 10 5 G5
2 0 3 E5|2 3 3 G5|2 6 4 C6|2 11 4 B5
3 0 3 A5|3 3 3 G5|3 6 4 E5|3 11 4 C#5
4 0 5 F5|4 6 1 E5|4 7 2 F5|4 10 5 A5
5 0 5 G#5|5 6 1 F5|5 7 2 G#5|5 10 5 C6
6 0 3 B5|6 3 3 G5|6 6 4 E5|6 11 4 G5
7 0 2 G#5|7 3 2 B5|7 6 2 D6|7 9 2 B5|7 12 3 G#5'''


def key(name):
    return 'C C#D D#E F F#G G#A A#B '.index(name[:-1].ljust(2)) // 2 + 12 * (int(name[-1]) + 1)


def tune(text, first, ch, vol, up=0):
    for note in text.replace('\n', '|').split('|'):
        bar, step, long, name = note.split()
        hit(ch, first + int(bar), int(step), key(name) + up, vol, int(long) * 0.9)


def band(first, chords, vol):
    for b, chord in enumerate(chords):
        root, *top = map(key, chord.split())
        fifth = root + 7 if root < 45 else root - 5
        for step, note, long in ((0, root, 2.6), (3, root, 0.8), (4, fifth, 3), (8, root, 2.6), (11, root, 0.8), (12, fifth, 3)):
            hit(BASS, first + b, step, note - (12 if note > 47 else 0), 0.75 * vol, long)
        for step, long in ((0, 1.6), (3, 1.4), (6, 1), (7, 1.8), (10, 1.6), (13, 1.8)):
            for n in top:
                hit(GUITAR, first + b, step, n, 0.62 * vol, long)
        for i, c in enumerate('xo.xoxx.xoxxoxx.'):
            if c != '.':
                for n in top:
                    hit(CAVACO, first + b, i, n + 12, (0.5 if c == 'x' else 0.32) * vol, 0.5)


for bar in range(BARS):
    solo = bar < 4 or bar >= 20  # drums alone
    full = bar >= 2
    beat(bar, 'o.......o......o', 86, 0.8)              # surdo, hand on the skin
    beat(bar, '....x.......x..o', 87, 1.0)              # surdo, open
    beat(bar, '....x.......x...', 41, 0.6)
    beat(bar, 'xooxxooxxooxxoox', 70, 0.6)              # ganzá
    beat(bar, 'xoxoxoxxoxoxoxxo', 54, 0.5, 0.45)        # pandeiro
    if full:
        beat(bar, 'x.x.xx.x.x.x.xx.', 65, 0.62)         # tamborim: teleco-teco
        beat(bar, 'xooxooxoxooxoxoo', 38, 0.2 if not solo else 0.34, 0.5)  # caixa
    if bar >= 3:
        beat(bar, 'x.x...xx....x...', 67, 0.5)          # agogô, high bell
        beat(bar, '....x....x.x..x.', 68, 0.5)          # and low
    if solo and bar % 2:
        beat(bar, 'x..x..x.........', 79, 0.62)         # cuíca laughing
        beat(bar, '..x..x..x.x.....', 78, 0.6)
beat(0, 'x...............', 72, 0.55)                   # the whistle that starts it all
beat(3, '........x.x.xx..', 71, 0.55)
beat(19, '........x.x.xx..', 71, 0.55)
beat(23, 'x.x.xx.x.x.xxxxx', 38, 0.6)
beat(23, '........x.x.xx..', 71, 0.55)
band(4, PART_A, 1)
band(12, PART_B, 1)
tune(TUNE_A, 4, FLUTE, 0.82)
tune(TUNE_B, 12, FLUTE, 0.8)
tune(TUNE_B, 12, BRASS, 0.5, -12)


def vary(n):
    out = [n & 0x7F]
    while n := n >> 7:
        out.insert(0, n & 0x7F | 0x80)
    return bytes(out)


track, now = b'\0\xff\x51\x03' + struct.pack('>I', 60_000_000 // BPM)[1:], 0
for ch, program, volume, pan in ((GUITAR, 24, 92, 44), (CAVACO, 25, 62, 90), (BASS, 32, 110, 64), (FLUTE, 73, 104, 70), (BRASS, 57, 70, 54), (9, 0, 112, 64)):
    track += bytes([0, 0xC0 | ch, program, 0, 0xB0 | ch, 7, volume, 0, 0xB0 | ch, 10, pan, 0, 0xB0 | ch, 91, 45])
for t, *msg in sorted(events, key=lambda e: (e[0], e[1] & 0x10)):
    track += vary(t - now) + bytes(msg)
    now = t
track += b'\x83\x60\xff\x2f\0'
with tempfile.TemporaryDirectory() as d:
    with open(f'{d}/samba.mid', 'wb') as f:
        f.write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, PPQ) + b'MTrk' + struct.pack('>I', len(track)) + track)
    subprocess.run(['fluidsynth', '-ni', '-g', '0.6', '-r', str(SR), '-F', f'{d}/samba.wav', SF2, f'{d}/samba.mid'], check=True, capture_output=True)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{d}/samba.wav', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
once = BARS * 4 * 60 / BPM
save('samba-1', x[int(once * SR):int((2 * once + 0.6) * SR)], 0.85, '88k')
print(f'samba-1: goes round every {once} s')
