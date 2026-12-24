// What a celebration looks like, as joint angles for Animator. Only what is
// named moves; the rest goes on standing or running.
//
// t: seconds since the goal; time: a clock that runs on. Left arm and leg are 0.
const { sin, cos, abs, max, min, PI } = Math;
const TAU = PI * 2, HIP = 0.95; // height of the hips, for turning over around them
const ease = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Both arms the same: out (in, once they are up), twist inwards, swing, elbow. */
const arms = (o, w, s, e) => ({ a0o: o, a0w: -w, a0s: s, a0e: e, a1o: o, a1w: w, a1s: s, a1e: e });
/** Both legs the same: out, hip, knee, ankle. */
const legs = (a, h, k, f) => ({ l0a: a, l0w: 0, l0h: h, l0k: k, l0f: f, l0t: 0, l1a: -a, l1w: 0, l1h: h, l1k: k, l1f: f, l1t: 0 });
/** Moves the feet stay under: the body goes down or over by `by`, `bend`, and the legs fold to match. */
const crouch = (deep) => ({ by: -0.85 * (1 - cos(deep)), ...legs(0.12, deep, -2 * deep, deep) });

const CHEERS = {
  aeroplane: (t, time) => ({ ...arms(1.45, 0, 0.1, 0.1), brx: sin(time * 3) * 0.2, cz: -0.12 }),
  pump: (t, time) => { const beat = abs(sin(time * 6.5)); return { a0o: 0.3, a1o: 0.35, a0s: 0.4, a1s: 2.1 + beat * 0.7, a0e: 1.2, a1e: 0.5 + beat * 0.6, cz: 0.12, sz: 0.06, by: beat * 0.1 }; },
  jump: (t, time) => { const beat = abs(sin(time * 6.5)); return { ...arms(-0.25, 0, 2.75, 0.25), cz: 0.16, sz: 0.08, by: beat * 0.24 }; },
  /** Sliding on the knees, chest out and arms wide. */
  knees: (t) => { const up = ease(0.3, 0.7, t); return { by: -0.4, brz: 0.1, px: 0, py: 0, pz: 0, sy: 0, cy: 0, sz: 0.12, cz: 0.16, ...legs(0.16, 0.08, -1.72, -1.2), ...arms(0.5 + 0.75 * up, 0, 0.5, 0.5 - 0.3 * up) }; },
  /** Up with a full turn in the air, down with the legs apart and the arms thrown out. */
  spin(t) {
    const u = (t - 0.35) / 0.65;
    if (u < 0) return { ...crouch(0.45 * ease(0.05, 0.35, t)), ...arms(0.25, 0, -0.7, 0.4) };
    if (u < 1) return { by: 3.0 * u * (1 - u), bry: -TAU * ease(0, 1, u), ...legs(0.06, 0.1, -0.35, -0.5), ...arms(0.15, 0.3, 1.9, 0.5) };
    const land = ease(1, 1.25, u);
    return { by: -0.07, sz: 0.06, cz: 0.16 * land, ...legs(0.36, 0.1, -0.2, 0.1), l0w: 0.3, l1w: -0.3, ...arms(0.75 * land + 0.1, 0, 1.9 - 2.4 * land, 0.12) };
  },
  /** A backflip, knees tucked in. */
  flip(t) {
    const u = (t - 0.4) / 0.8;
    if (u < 0) return { ...crouch(0.6 * ease(0.05, 0.38, t)), ...arms(0.15, 0, -1.0 * ease(0.1, 0.4, t), 0.2) };
    if (u < 1) {
      const a = TAU * ease(0, 1, u), tuck = sin(PI * u);
      return { brz: a, bx: HIP * sin(a), by: HIP * (1 - cos(a)) + 3.4 * u * (1 - u), sz: -0.2 * tuck, cz: -0.15 * tuck, ...legs(0.08, 0.1 + 1.6 * tuck, -0.3 - 1.7 * tuck, -0.4), ...arms(0.2, 0, 2.6 - 1.7 * tuck, 0.3 + 0.6 * tuck) };
    }
    return { ...crouch(0.5 * (1 - ease(1, 1.4, u))), ...arms(0.3 - 0.6 * ease(1, 1.3, u), 0, 2.75 * ease(1, 1.3, u), 0.15), cz: 0.14 };
  },
  /** Hips from side to side, one arm up after the other. */
  dance(t, time) {
    const s = sin(time * 7), up = max(0, s), down = max(0, -s);
    return { by: 0.01 + 0.015 * cos(time * 14), px: 0.16 * s, py: 0.2 * s, sx: -0.2 * s, cx: -0.1 * s, a0o: 0.5, a0w: 0, a0s: 0.7 + 1.7 * up, a0e: 1.3, a1o: 0.5, a1w: 0, a1s: 0.7 + 1.7 * down, a1e: 1.3, l0h: 0.2 + 0.25 * up, l0k: -0.4 - 0.5 * up, l0f: 0.2, l1h: 0.2 + 0.25 * down, l1k: -0.4 - 0.5 * down, l1f: 0.2 };
  },
  /** Stiff, one move after the other. */
  robot(t) {
    const n = Math.floor(t / 0.42), k = ease(0, 0.4, (t / 0.42) % 1), at = (i) => [[0.1, 1.57, 0.1, 0], [0.1, 0, 0.1, 1.57], [1.4, 1.57, 1.4, 0], [1.4, 0, 1.4, 1.57]][(i + 4) % 4], a = at(n - 1), b = at(n), g = (i) => a[i] + (b[i] - a[i]) * k;
    return { a0o: g(0), a0w: 0, a0s: 0, a0e: g(1), a1o: g(2), a1w: 0, a1s: 0, a1e: g(3), sy: (n % 2 ? 1 : -1) * 0.35 * (2 * k - 1), cy: 0, cz: 0.04, sz: 0.04 };
  },
  folded: () => ({ a0o: 0.1, a0w: -1.1, a0s: 0.45, a0e: 1.2, a1o: 0.1, a1w: 1.1, a1s: 0.7, a1e: 1.05, sz: 0.05, cz: 0.1 }),
  /** A finger to the lips. */
  hush: (t, time) => ({ a0o: 0.18, a0w: 0, a0s: -0.1, a0e: 0.4, a1o: 0.05, a1w: 0.95, a1s: 1.05, a1e: 2.2, sz: 0.03, cz: 0.06, sy: sin(time * 1.5) * 0.3 }),
  sky: (t, time) => ({ ...arms(-0.14, 0, 2.95, 0.05 + 0.08 * abs(sin(time * 3))), sz: 0.08, cz: 0.18 }),
  /** Rocking a baby. */
  baby: (t, time) => { const s = sin(time * 4.5); return { a0o: 0.12, a0w: -0.6, a0s: 0.35, a0e: 1.35, a1o: 0.12, a1w: 0.6, a1s: 0.5, a1e: 1.3, sy: 0.32 * s, cy: 0.18 * s, px: 0.06 * s, cz: -0.08 }; },
  salute: (t) => { const k = ease(0.1, 0.35, t); return { by: 0.02, ...legs(0, 0.02, -0.03, 0.01), a0o: 0.06, a0w: 0, a0s: 0, a0e: 0.05, a1o: 0.06 * (1 - k), a1w: -1.1 * k, a1s: 1.6 * k, a1e: 2.55 * k, sz: 0.03, cz: 0.08 }; },
  /** One arm across the belly, down, and up again. */
  bow: (t) => { const k = sin(PI * ((t * 0.55) % 1)) ** 0.7; return { pz: -0.35 * k, sz: -0.4 * k, cz: -0.35 * k, l0a: 0.05, l1a: -0.05, l0h: 0.35 * k, l1h: 0.35 * k, l0k: 0, l1k: 0, l0f: 0, l1f: 0, a0o: 0.3 + 0.5 * k, a0w: 0, a0s: -0.7 * k, a0e: 0.2, a1o: 0.1, a1w: 0.8, a1s: 0.45, a1e: 1.45 }; },
  pressups(t) {
    const down = ease(0, 0.45, t), dip = t < 0.6 ? 0 : 0.5 - 0.5 * cos((t - 0.6) * 7.5);
    return { by: 0.16 * down, bx: -0.7 * down, brz: (-1.16 - 0.17 * dip) * down, px: 0, py: 0, pz: 0, sz: 0, cz: 0, ...legs(0.06, 0, -0.04, 0.05), ...arms(0.22 + 0.3 * dip, 0, 1.4 - 1.05 * dip, 0.05 + 1.35 * dip) };
  },
  /** Both hands over the head, making a heart. */
  heart: (t, time) => ({ ...arms(0, -1.4, 2.5, 1.35), brx: sin(time * 3) * 0.08, cz: 0.1, sz: 0.05 }),
  clap: (t, time) => ({ ...arms(0.05, 0.28 + 0.24 * sin(time * 17), 1.05, 0.75), cz: 0.05 }),
  hug: (t, time) => ({ ...arms(1.05, 0, 0.75, 0.35), cz: 0.1, by: abs(sin(time * 6)) * 0.06 }),
  /** Hands on the head. */
  despair: () => ({ ...arms(0, -1.3, 2.2, 2.1), sz: -0.03, cz: 0.05 }),
  hips: () => ({ ...arms(0, 1.2, -0.8, 1.5), sz: -0.08, cz: -0.16 }),
};
// ------------------------------------------- the silly ones, with the meme sounds on
const wave = (time, beat, late = 0) => sin(time * beat - late);
const SILLY = {
  /** Straight arms past the hips, the hips the other way. */
  floss(t, time) {
    const s = max(-1, min(1, 1.6 * wave(time, 9))), front = 0.5 * wave(time, 4.5);
    return { by: -0.02, px: -0.14 * s, sx: 0.16 * s, cx: 0.06 * s, sz: 0, cz: 0, a0o: -0.55 * s, a0w: 0, a0s: front, a0e: 0.05, a1o: 0.55 * s, a1w: 0, a1s: front, a1e: 0.05, l0h: 0.16, l0k: -0.32, l0f: 0.16, l1h: 0.16, l1k: -0.32, l1f: 0.16 };
  },
  /** Heels up in turn, arms swinging; then the glasses. */
  griddy(t, time) {
    const s = wave(time, 10), a = max(0, s), b = max(0, -s), eyes = ease(0.85, 1, (t % 2.6) / 2.6 + 0.25);
    return { by: 0.04 * abs(s), pz: -0.05, sz: -0.12, cz: -0.08, l0h: 0.1 + 0.75 * a, l0k: -0.15 - 1.15 * a, l0f: 0.3 * a, l1h: 0.1 + 0.75 * b, l1k: -0.15 - 1.15 * b, l1f: 0.3 * b,
      ...arms(0.2 - 0.25 * eyes, 0, (0.2 + 0.8 * wave(time, 5)) * (1 - eyes) + 1.75 * eyes, 0.7 + 1.6 * eyes) };
  },
  /** One arm out and up, the face in the other elbow; and to the other side. */
  dab(t) {
    const n = Math.floor(t / 0.8), k = ease(0, 0.3, (t / 0.8) % 1), side = n % 2 ? 1 : 0, o = 1 - side, d = side ? 1 : -1;
    return { by: -0.03, sz: -0.12 * k, cz: -0.3 * k, sy: -0.25 * d * k, cy: -0.25 * d * k, [`a${side}o`]: 2.1 * k, [`a${side}w`]: 0, [`a${side}s`]: 0.1, [`a${side}e`]: 0.05, [`a${o}o`]: 0.1, [`a${o}w`]: 0.75 * d * k, [`a${o}s`]: 1.95 * k, [`a${o}e`]: 1.7 * k };
  },
  /** Arms straight out, and slowly up into the air. */
  ascend: (t) => ({ by: 0.9 * ease(0.4, 3.2, t), px: 0, py: 0, pz: 0, sx: 0, sy: 0, sz: 0, cx: 0, cy: 0, cz: 0, ...legs(0.03, 0, -0.02, -0.5 * ease(0.4, 1, t)), ...arms(1.55, 0, 0, 0) }),
  /** Round and round, arms out. */
  twirl: (t) => ({ by: 0.05 * abs(sin(t * 9)), bry: -((t * 9) % TAU), brx: 0.12 * sin(t * 2.2), ...legs(0.06, 0.1, -0.2, 0.1), l1h: 0.9, l1k: -1.7, ...arms(1.5, 0, 0, 0.1), sz: 0.05, cz: 0.05 }),
  /** Hands in the armpits, elbows flapping, the head going to and fro. */
  chicken: (t, time) => { const f = 0.5 + 0.5 * wave(time, 16); return { by: -0.05, pz: -0.25, sz: -0.12, cz: 0.12 * wave(time, 8), ...arms(0.35 + 0.75 * f, 0, -0.2, 2.35), l0h: 0.45, l0k: -0.45, l0f: 0.05, l1h: 0.45, l1k: -0.45, l1f: 0.05 }; },
  /** Flat on the belly, a wave going through. */
  worm(t, time) {
    const k = ease(0, 0.4, t);
    return { bx: -0.8 * k, by: (0.27 + 0.05 * wave(time, 8)) * k, brz: -1.52 * k, px: 0, py: 0, pz: 0.12 * wave(time, 8, 1.2) * k, sz: (0.14 + 0.16 * wave(time, 8, 0.6)) * k, cz: (0.14 + 0.2 * wave(time, 8)) * k, ...legs(0.05, -0.12 + 0.14 * wave(time, 8, 1.8), -0.3 + 0.3 * wave(time, 8, 2.4), -0.9), ...arms(0.3, 0, 2.6 * k, 0.45) };
  },
  /** Fainted: straight over backwards, arms and legs wide. */
  dead(t) {
    const k = ease(0.25, 0.75, t) ** 1.6;
    return { bx: 0.75 * k, by: 0.13 * k, brz: 1.55 * k, px: 0, py: 0, pz: 0, sx: 0, sy: 0, sz: 0, cx: 0, cy: 0, cz: 0, ...legs(0.32 * k, 0, -0.05, -0.2), ...arms(0.2 + 1.25 * k, 0, 0, 0.15) };
  },
  /** On the knees, hammering on the grass. */
  why(t, time) {
    const k = ease(0.1, 0.5, t), fold = ease(0, 0.35, t), hit = 0.5 + 0.5 * wave(time, 7);
    return { by: -0.42 * k, brz: 0, px: 0, py: 0, pz: -0.35 * k, sz: (-0.5 + 0.35 * hit) * k, cz: (-0.35 + 0.25 * hit) * k, ...legs(0.14, 0.35 * k + 0.5 * (fold - k), -1.85 * fold, -1.2 * fold), ...arms(0.15, 0, (1.2 + 1.5 * hit) * k, 0.5 * k) };
  },
};
/** What somebody does instead, by what they would have done. */
const INSTEAD = {
  aeroplane: 'chicken', pump: 'floss', jump: 'griddy', knees: 'worm', spin: 'twirl', dance: 'floss', robot: 'dab', folded: 'dab', hush: 'griddy', sky: 'ascend', baby: 'chicken', salute: 'ascend', bow: 'worm', pressups: 'worm', heart: 'twirl',
  clap: 'floss', hug: 'griddy', despair: 'dead', hips: 'why',
};
export const sillier = (kind) => INSTEAD[kind] || kind;
export const sillyPose = (kind, t, time) => SILLY[kind](t, time);

/** The whole body goes over or down: not for someone whose eyes you look through. */
const WHOLE = new Set(['knees', 'spin', 'flip', 'pressups', 'bow', 'ascend', 'twirl', 'worm', 'dead', 'why']);
export const isWhole = (kind) => WHOLE.has(kind);
export const cheerPose = (kind, t, time) => (CHEERS[kind] || SILLY[kind])(t, time);
