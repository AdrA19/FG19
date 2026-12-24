// What goes over the line. `snapshot` is where everyone and the ball are,
// thirty times a second and as small as it gets; the rest is plain objects.
import { Player } from '../sim/player.js';
import { FORMATIONS, MENTALITY, BUILDUP, NAMED } from '../sim/tactics.js';

export const VERSION = 7; // two different ones don't play together
const KINDS = ['shot', 'pass', 'lob', 'clear', 'touch', 'tackle', 'header', 'volley', 'throw'];
const HOLDING = [false, true, 'over'];
// Per player: number, multiplier (as whole numbers they fit in two bytes each).
const FIELDS = [
  ['x', 200], ['y', 1000], ['z', 200], ['vx', 200], ['vz', 200], ['yaw', 10000], ['dx', 1000], ['dy', 1000], ['dz', 1000],
  ['slide', 1000], ['dive', 1000], ['stun', 1000], ['trip', 1000], ['kickAnim', 1000], ['celebrate', 1000], ['jumpV', 1000], ['stamina', 10000], ['skill', 1000],
];
const BALL = [['x', 200], ['y', 200], ['z', 200], ['vx', 200], ['vy', 200], ['vz', 200], ['sx', 100], ['sy', 100], ['sz', 100]];
const HEAD = 24, EACH = 2 + FIELDS.length; // bytes, then two-byte numbers
const turn = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const id = (p) => p?.id ?? -1;
const FAR = 1e6; // no time or angle in a match is more than this
/** An angle from the other side, within one turn; null if it is none. (Turning the short way round to a huge one would never end.) */
export const angle = (v) => (Number.isFinite(v) && Math.abs(v) <= FAR ? turn(v) : null);
/** Your own side of things: these happen there by themselves and are never sent. */
export const LOCAL = new Set(['switch', 'dribble', 'call', 'reset', 'tactics', 'captain']);

/** game: which match of the evening; ack: the last input of the friend's that is in here. */
export function snapshot(m, game, ack) {
  const n = m.players.length, buf = new ArrayBuffer(HEAD + 2 * (4 + BALL.length + n * EACH)), top = new Float64Array(buf, 0, 3), out = new Int16Array(buf, HEAD);
  top[0] = m.time; top[1] = m.clock; top[2] = ack;
  let i = 0;
  const put = (v, k) => { out[i++] = Math.max(-32767, Math.min(32767, Math.round(v * k))); };
  for (const v of [game, id(m.ball.owner), id(m.flick?.p), n]) put(v, 1);
  const { pos, vel, spin } = m.ball;
  for (const [j, v] of [pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, spin.x, spin.y, spin.z].entries()) put(v, BALL[j][1]);
  for (const p of m.players) {
    put(p.id, 1);
    put(Math.max(0, KINDS.indexOf(p.kickKind)) + 16 * HOLDING.indexOf(p.holding) + 64 * (p.kickSide > 0) + 128 * !!p.watch + 256 * p.cheer + 8192 * (p.skillKind & 3), 1); // two bits: a drag-back (4) goes as none with time left
    const of = { x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: p.vel.x, vz: p.vel.z, yaw: turn(p.yaw), dx: p.diveDir.x, dy: p.diveDir.y, dz: p.diveDir.z, slide: p.slide, dive: p.dive, stun: p.stun, trip: p.trip, kickAnim: p.kickAnim, celebrate: p.celebrate, jumpV: p.jumpV, stamina: p.stamina, skill: p.skill };
    for (const [k, by] of FIELDS) put(of[k], by);
  }
  return buf;
}
/** Back to numbers, seen from the other end of the pitch if `flip`. Null if it makes no sense. */
export function readSnapshot(buf, flip) {
  if (!(buf instanceof ArrayBuffer) || buf.byteLength % 2 || buf.byteLength < HEAD + 2 * (4 + BALL.length)) return null;
  const top = new Float64Array(buf, 0, 3), a = new Int16Array(buf, HEAD), s = flip ? -1 : 1;
  const out = { time: top[0], clock: top[1], ack: top[2], game: a[0], owner: other(a[1], flip), flick: other(a[2], flip), players: [] };
  if (a.length !== 4 + BALL.length + a[3] * EACH || ![out.time, out.clock, out.ack].every((v) => Math.abs(v) < 1e9)) return null;
  let i = 4;
  const ball = out.ball = {};
  for (const [k, by] of BALL) ball[k] = a[i++] / by;
  for (const k of ['x', 'z', 'vx', 'vz', 'sx', 'sz']) ball[k] *= s;
  for (let n = 0; n < a[3]; n++) {
    const p = { id: other(a[i++], flip) }, bits = a[i++];
    p.kickKind = KINDS[bits & 15] || 'shot'; p.holding = HOLDING[(bits >> 4) & 3] || false; p.kickSide = bits & 64 ? 1 : -1; p.watch = !!(bits & 128); p.cheer = (bits >> 8) & 31; p.skillKind = (bits >> 13) & 3;
    for (const [k, by] of FIELDS) p[k] = a[i++] / by;
    if (!p.skillKind && p.skill) p.skillKind = 4;
    for (const k of ['x', 'z', 'vx', 'vz', 'dx', 'dz']) p[k] *= s;
    if (flip) p.yaw += Math.PI;
    out.players.push(p);
  }
  return out;
}
/** Players are numbered by place: 0 and up for one team, 20 and up for the other. */
export const other = (n, flip) => (!flip || n < 0 ? n : n < 20 ? n + 20 : n - 20);

/** Events, with players by number. */
export function pack(v) {
  if (v instanceof Player) return { $: v.id };
  if (Array.isArray(v)) return v.map(pack);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)]));
  return v;
}
export function unpack(v, find) {
  if (Array.isArray(v)) return v.map((x) => unpack(x, find));
  if (v && typeof v === 'object') return '$' in v ? find(v.$) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpack(x, find)]));
  return v;
}

const num = (v, a, b, or = 0) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : or);
export { num };
/** What the other one sends: numbers that are numbers, short words, lists with an end. */
export function tame(v, deep = 0) {
  if (typeof v === 'number') return num(v, -1e6, 1e6);
  if (typeof v === 'string') return v.replace(/\p{C}/gu, '').slice(0, 60);
  if (typeof v !== 'object' || !v) return v;
  if (deep > 9) return null;
  if (Array.isArray(v)) return v.slice(0, 200).map((x) => tame(x, deep + 1));
  return Object.fromEntries(Object.entries(v).slice(0, 60).map(([k, x]) => [k, tame(x, deep + 1)]));
}
/** Only what really is a game plan. */
export function cleanPlan(t) {
  const out = {};
  if (!t || typeof t !== 'object') return out;
  if (Object.hasOwn(FORMATIONS, t.formation)) out.formation = t.formation;
  if (MENTALITY.some((m) => m.key === t.mentality)) out.mentality = t.mentality;
  if (Object.hasOwn(BUILDUP, t.buildup)) out.buildup = t.buildup;
  for (const k of ['press', 'line', 'width']) if ([0, 1, 2].includes(t[k])) out[k] = t[k];
  if (typeof t.crosses === 'boolean') out.crosses = t.crosses;
  if (t.takers && typeof t.takers === 'object') out.takers = Object.fromEntries(NAMED.filter((k) => Number.isInteger(t.takers[k]) && t.takers[k] >= 0 && t.takers[k] < 30).map((k) => [k, t.takers[k]]));
  for (const k of ['shape', 'cageShape']) {
    if (!(k in t)) continue;
    const s = t[k];
    out[k] = s && typeof s === 'object' ? Object.fromEntries(Object.entries(s).filter(([i, at]) => /^\d{1,2}$/.test(i) && at).map(([i, at]) => [i, { x: num(at.x, -52, 52), z: num(at.z, -34, 34) }])) : null;
  }
  return out;
}
/** How someone switches players. */
export const cleanSeat = (o) => ({ autoSwitch: !!o?.autoSwitch, playerLock: !!o?.playerLock, position: String(o?.position || 'ST').slice(0, 3), spot: num(o?.spot, 0, 10, 9) });
