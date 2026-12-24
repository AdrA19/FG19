// Instant replay: remembers what the last few seconds looked like and shows
// them again. The match itself is never rewound; for each replay frame the old
// values are lent to the players and the ball, drawn, and taken back.
import { STAYS, MOST } from './commentary.js';

const SECONDS = 10, RATE = 60; // remembered time, frames per second
const EVERY = 120 / RATE; // match ticks per frame
const TAU = Math.PI * 2;
// Everything the renderer reads. Numbers that glide between frames come first.
const GLIDE = ['animPhase', 'slide', 'dive', 'stun', 'trip', 'kickAnim', 'celebrate', 'skill'];
const JUMP = ['kickSide', 'kickKind', 'holding', 'watch', 'cheer', 'skillKind'];
const P = 10 + GLIDE.length; // pos, vel, yaw, diveDir, then GLIDE
const B = 9; // ball pos, vel, spin

function readBall(b, out, i) {
  for (const v of [b.pos, b.vel, b.spin]) { out[i++] = v.x; out[i++] = v.y; out[i++] = v.z; }
}
function readPlayer(p, out, i) {
  for (const v of [p.pos, p.vel, p.diveDir]) { out[i++] = v.x; out[i++] = v.y; out[i++] = v.z; }
  out[i++] = p.yaw;
  for (const k of GLIDE) out[i++] = p[k];
}
function writeBall(b, s, i) { b.pos.set(s[i], s[i + 1], s[i + 2]); b.vel.set(s[i + 3], s[i + 4], s[i + 5]); b.spin.set(s[i + 6], s[i + 7], s[i + 8]); }
function writePlayer(p, s, i) {
  p.pos.set(s[i], s[i + 1], s[i + 2]); p.vel.set(s[i + 3], s[i + 4], s[i + 5]); p.diveDir.set(s[i + 6], s[i + 7], s[i + 8]);
  p.yaw = s[i + 9];
  GLIDE.forEach((k, n) => { p[k] = s[i + 10 + n]; });
}

/** Your eyes between two frames. */
function between(a, b, k) {
  if (!a || !b) return a || null;
  const out = { p: a.p };
  for (const i of ['x', 'y', 'z', 'rx', 'rz', 'fov']) out[i] = a[i] + (b[i] - a[i]) * k;
  const d = b.ry - a.ry;
  out.ry = a.ry + (d - Math.round(d / TAU) * TAU) * k;
  return out;
}

export class Replay {
  /** `clip` is something kept earlier; without one it remembers the match as it goes. */
  constructor(match, clip = null) {
    this.m = match;
    this.kept = !!clip;
    this.players = clip?.players ?? [...match.players];
    const n = this.players.length, make = (Numbers) => ({ t: -1, num: new Numbers(B + n * P), etc: new Array(n * JUMP.length) });
    this.frames = clip?.frames ?? Array.from({ length: SECONDS * RATE }, () => make(Float32Array));
    this.live = make(Float64Array); // full precision: the match must get back exactly what it lent
    this.shown = make(Float32Array);
    this.count = clip ? clip.frames.length : 0; // frames ever written
    this.sounds = clip?.sounds ?? []; // { t, clip } to be heard again
    this.words = clip?.words ?? []; // { t, text, secs } that stood on the screen
    this.talk = clip?.talk ?? []; // { t, team, text } from the commentators
    this.refs = clip?.refs ?? []; // the referee, once a picture: see official.js
    this.now = []; // those to be read at this moment
    this.on = false;
  }

  /** This is on the screen now, for so long. */
  said(text, secs) {
    if (this.kept) return;
    const { time } = this.m;
    this.words = this.words.filter((w) => w.t > time - SECONDS);
    this.words.push({ t: time, text, secs });
  }
  /** What stood on the screen at this moment of the replay, or ''. */
  get word() { return this.words.findLast((w) => w.t <= this.time && this.time < w.t + w.secs)?.text ?? ''; }

  /** One of the commentators says this now. */
  spoke(team, text) {
    if (this.kept) return;
    const { time } = this.m;
    this.talk = this.talk.filter((l) => l.t > time - SECONDS - STAYS);
    this.talk.push({ t: time, team, text });
  }
  /** What they had said at this moment of the replay. The same list until something changes. */
  get talking() {
    const now = this.talk.filter((l) => l.t <= this.time && this.time < l.t + STAYS).slice(-MOST);
    if (now.length !== this.now.length || now.some((l, i) => l !== this.now[i])) this.now = now;
    return this.now;
  }

  /** The referee is here now. */
  passed(s) {
    if (this.kept || s.t <= (this.refs.at(-1)?.t ?? -1)) return;
    this.refs.push({ ...s });
    if (this.refs.length > 400 && this.refs[200].t < s.t - SECONDS) this.refs.splice(0, 200);
  }
  /** Where the referee was at this moment of the replay, or null. */
  get referee() {
    const i = this.refs.findLastIndex((s) => s.t <= this.time), a = this.refs[i], b = this.refs[i + 1];
    if (!a || !b || Math.hypot(b.x - a.x, b.z - a.z) > 1.5) return a ?? null;
    const k = (this.time - a.t) / (b.t - a.t), out = { ...a };
    for (const v of ['x', 'z', 'vx', 'vz', 'yaw', 'phase', 'arm', 'lift']) out[v] += (b[v] - a[v]) * k;
    return out;
  }

  /** This sound is playing now. */
  heard(clip) {
    if (this.kept) return;
    const { time } = this.m;
    this.sounds = this.sounds.filter((s) => s.t > time - SECONDS);
    this.sounds.push({ t: time, clip });
  }

  /** Call after every match tick. */
  record() {
    if (!this.kept && this.m.tick % EVERY === 0) this.read(this.frames[this.count++ % this.frames.length]);
  }

  /** A copy of `from`..`to`, with who was on the pitch, to show again later. */
  keep(from, to) {
    const frames = [];
    for (let n = this.oldest; n < this.count; n++) {
      const f = this.at(n);
      if (f.t >= from && f.t <= to) frames.push({ t: f.t, eye: f.eye, num: f.num.slice(), etc: [...f.etc] });
    }
    return { frames, sounds: this.sounds.filter((s) => s.t >= from && s.t <= to), words: this.words.filter((w) => w.t >= from && w.t <= to), talk: this.talk.filter((l) => l.t > from - STAYS && l.t <= to), refs: this.refs.filter((s) => s.t >= from && s.t <= to), players: this.players, who: this.players.map(({ name, number, squad, natural, attrs }) => ({ name, number, squad, natural, attrs })) };
  }

  read(f) {
    f.t = this.m.time;
    f.eye = this.m.eye; // what you saw, if through a player's eyes: { p, x, y, z, rx, ry, rz, fov }
    readBall(this.m.ball, f.num, 0);
    this.players.forEach((p, i) => {
      readPlayer(p, f.num, B + i * P);
      JUMP.forEach((k, j) => { f.etc[i * JUMP.length + j] = p[k]; });
    });
  }
  write(f) {
    writeBall(this.m.ball, f.num, 0);
    this.players.forEach((p, i) => {
      writePlayer(p, f.num, B + i * P);
      JUMP.forEach((k, j) => { p[k] = f.etc[i * JUMP.length + j]; });
    });
  }

  at(n) { return this.frames[n % this.frames.length]; }
  get oldest() { return Math.max(0, this.count - this.frames.length); }

  /** Play match time `from`..`to`, slowing down from `slowAt` until `slowTo`. False if there is too little to show. */
  start({ from, to, slowAt = Infinity, slowTo = Infinity, focus = null }) {
    if (this.count - this.oldest < RATE / 2) return false;
    this.end = Math.min(to, this.at(this.count - 1).t);
    this.time = Math.max(from, this.at(this.oldest).t);
    this.from = this.time;
    if (this.end - this.time < 0.5) return false;
    Object.assign(this, { on: true, slowAt, slowTo, focus, speed: 1 });
    return true;
  }

  /** Is some of it through your eyes: as `player`, or (null) as anyone? */
  sawAs(player) {
    for (let n = this.oldest; n < this.count; n++) { const f = this.at(n); if (f.t >= this.from && f.t <= this.end && f.eye && (!player || f.eye.p === player)) return true; }
    return false;
  }

  /** Move on by `dt` seconds of real time; false once it is over. */
  advance(dt) {
    this.speed = this.time >= this.slowAt && this.time < this.slowTo ? 0.4 : 1;
    const was = this.time;
    this.time += dt * this.speed;
    this.due = this.sounds.filter((s) => s.t >= was && s.t < this.time).map((s) => s.clip); // to play in this frame
    if (this.time >= this.end) this.on = false;
    return this.on;
  }

  /** Lend the old values to the match, run `draw`, take them back. */
  show(draw) {
    this.read(this.live);
    try { this.write(this.frameAt(this.time)); draw(); } finally { this.write(this.live); }
  }

  frameAt(t) {
    let n = this.oldest;
    let hi = this.count - 1;
    while (n < hi) { const mid = (n + hi + 1) >> 1; if (this.at(mid).t <= t) n = mid; else hi = mid - 1; }
    const a = this.at(n), b = this.at(Math.min(n + 1, this.count - 1)), out = this.shown;
    const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    const A = a.num, C = b.num, O = out.num;
    // Players and ball are put back in place at restarts: cut, don't slide them there.
    const glide = (i, len) => {
      const cut = Math.hypot(C[i] - A[i], C[i + 2] - A[i + 2]) > 1.5;
      for (let j = i; j < i + len; j++) O[j] = cut ? A[j] : A[j] + (C[j] - A[j]) * k;
      return cut;
    };
    glide(0, B);
    for (let i = B; i < O.length; i += P) {
      if (glide(i, P)) continue;
      const y = i + 9; let d = C[y] - A[y];
      d -= Math.round(d / TAU) * TAU;
      O[y] = A[y] + d * k;
    }
    out.etc = a.etc;
    out.eye = this.eye = between(a.eye, b.eye, k);
    return out;
  }
}
