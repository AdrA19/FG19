import { ROLE } from './player.js';

const { GK, DEF, MID, FWD } = ROLE;
const s = (role, x, z) => ({ role, x, z });

// Formation slots for a team attacking +x with the ball on the centre spot.
// Slot i is filled by the player with index i. Who that is, is worked out in places.js.
export const FORMATIONS = {
  '4-3-3': [s(GK, -50, 0), s(DEF, -31, -21), s(DEF, -34, -7), s(DEF, -34, 7), s(DEF, -31, 21),
    s(MID, -16, -13), s(MID, -20, 0), s(MID, -16, 13), s(FWD, 2, -20), s(FWD, 6, 0), s(FWD, 2, 20)],
  '4-4-2': [s(GK, -50, 0), s(DEF, -31, -21), s(DEF, -34, -7), s(DEF, -34, 7), s(DEF, -31, 21),
    s(MID, -14, -22), s(MID, -18, -6), s(MID, -18, 6), s(FWD, 4, -5), s(FWD, 4, 5), s(MID, -14, 22)],
  '4-2-3-1': [s(GK, -50, 0), s(DEF, -31, -21), s(DEF, -34, -7), s(DEF, -34, 7), s(DEF, -31, 21),
    s(MID, -22, -7), s(MID, -22, 7), s(MID, -8, 0), s(FWD, -4, -20), s(FWD, 6, 0), s(FWD, -4, 20)],
  '3-5-2': [s(GK, -50, 0), s(MID, -14, -26), s(DEF, -34, -11), s(DEF, -35, 0), s(DEF, -34, 11),
    s(MID, -18, -9), s(MID, -21, 0), s(MID, -18, 9), s(FWD, 4, -6), s(FWD, 4, 6), s(MID, -14, 26)],
  '5-3-2': [s(GK, -50, 0), s(DEF, -30, -24), s(DEF, -35, -10), s(DEF, -36, 0), s(DEF, -30, 24),
    s(MID, -19, -12), s(DEF, -35, 10), s(MID, -19, 12), s(FWD, 2, -6), s(FWD, 2, 6), s(MID, -21, 0)],
};

// Cage football: five a side in a diamond (metres on the small court).
export const CAGE_FORMATION = [s(GK, -19.4, 0), s(DEF, -11, 0), s(MID, -5, -7), s(MID, -5, 7), s(FWD, 1.5, 0)];

// Mentality presets (quick keys 1-5).
export const MENTALITY = [
  { key: -2, label: 'Park the bus' },
  { key: -1, label: 'Defensive' },
  { key: 0, label: 'Balanced' },
  { key: 1, label: 'Attacking' },
  { key: 2, label: 'All-out attack' },
];

export const BUILDUP = {
  possession: 'Possession — short, safe passing',
  balanced: 'Balanced',
  direct: 'Direct — long balls in behind',
  counter: 'Counter — break fast when we win it',
};

export const PRESS = ['Stand off — hold shape', 'Press in our half', 'High press — hunt the ball'];
export const LINE = ['Deep line', 'Normal line', 'High line'];
export const WIDTH = ['Narrow', 'Balanced', 'Wide'];

export function defaultTactics() {
  // shape, cageShape: players moved by hand, { slot: { x, z } }, on top of the formation
  return { formation: '4-3-3', shape: null, cageShape: null, mentality: 0, buildup: 'balanced', press: 1, line: 1, width: 1, crosses: true, takers: {} };
}
/** Who can be named for these in a plan's `takers`, by their place in the squad; nobody named: whoever it falls to. */
export const SET_PIECES = ['penalty', 'freekick', 'corner'];
/** Everyone a plan can name: those and the captain. */
export const NAMED = [...SET_PIECES, 'captain'];

export function describe(t, cage = false) {
  return `${cage ? '1-2-1' : t.formation}${(cage ? t.cageShape : t.shape) ? ' (your own)' : ''} · ${MENTALITY.find((m) => m.key === t.mentality).label} · ${t.buildup} · ${['low', 'mid', 'high'][t.press]} press`;
}

/** How far a player can be moved by hand; the keeper stays in goal. */
const ROOM = { full: { back: -42, front: 6, side: 30 }, cage: { back: -15, front: 1.5, side: 9 } };
/** A slot anywhere on the pitch. How far up it is decides what kind of player that is. */
export function slotAt(x, z, cage = false) {
  const r = cage ? ROOM.cage : ROOM.full, [def, fwd] = cage ? [-8, -1.5] : [-26, -6];
  x = Math.min(r.front, Math.max(r.back, x)); z = Math.min(r.side, Math.max(-r.side, z));
  return s(x < def ? DEF : x > fwd ? FWD : MID, x, z);
}
/** The slots of a game plan: its formation, with anyone moved by hand where they were put. */
export function slotsOf(t, cage = false) {
  const own = cage ? t.cageShape : t.shape;
  return (cage ? CAGE_FORMATION : FORMATIONS[t.formation] || FORMATIONS['4-3-3']).map((slot, i) => {
    const to = i > 0 && own?.[i];
    return to && Number.isFinite(to.x) && Number.isFinite(to.z) ? slotAt(to.x, to.z, cage) : slot;
  });
}

// Re-assign player slots/roles for a team's current formation.
export function applyFormation(team) {
  const f = slotsOf(team.tactics, !!team.slots);
  team.players.forEach((p) => { // p.index, not the position: practice squads have gaps
    p.home = { x: f[p.index].x, z: f[p.index].z };
    p.role = f[p.index].role;
  });
}

/** A player's position as football shorthand (LB, CDM, ST...), from their slot. */
export function positionName({ role, home: { x, z } }, cage = false) {
  const wide = Math.abs(z) >= (cage ? 5 : 20), side = z < 0 ? 'L' : 'R';
  if (role === GK) return 'GK';
  if (role === DEF) return wide ? `${side}B` : 'CB';
  if (role === FWD) return wide ? `${side}W` : 'ST';
  if (wide) return `${side}M`;
  if (cage) return 'CM';
  return x <= -20 ? 'CDM' : x > -10 ? 'CAM' : 'CM';
}

// Not every formation has every position: the nearest thing to it.
const NEAREST = {
  LB: ['LM'], RB: ['RM'], LM: ['LW', 'LB'], RM: ['RW', 'RB'], LW: ['LM'], RW: ['RM'],
  CM: ['CDM', 'CAM', 'LM'], CDM: ['CM', 'CB'], CAM: ['CM', 'ST'], CB: [], ST: [],
};
/** Who plays `position` (LB, CDM, ST...) or the closest to it; undefined if nobody does. */
export function playerAt(players, position, cage = false, spot = -1) {
  const same = players.find((q) => q.index === spot && positionName(q, cage) === position);
  if (same) return same;
  for (const want of [position, ...(NEAREST[position] || [])]) {
    const p = players.find((q) => positionName(q, cage) === want);
    if (p) return p;
  }
  return undefined;
}

// The AI opponent adapts its plan to the score and clock.
export function adaptAI(match, team) {
  const t = team.tactics;
  const diff = team.score - match.teams[1 - team.id].score;
  const late = match.half === 2 && match.clock > match.opts.halfSeconds * 0.55;
  let want = 0;
  if (diff < 0) want = late ? 2 : 1;
  else if (diff > 0 && late) want = -1;
  if (want !== t.mentality) {
    t.mentality = want;
    t.press = want > 0 ? 2 : want < 0 ? 0 : team.plan?.press ?? 1;
    t.line = want > 0 ? 2 : want < 0 ? 0 : team.plan?.line ?? 1;
    if (want === 2 && !team.slots && t.formation !== '4-2-3-1') { t.formation = '4-2-3-1'; match.arrange(team); applyFormation(team); }
    match.emit('tactics', { team: team.id, text: `${team.club ? team.club.short : 'Opponent'}: ${MENTALITY.find((m) => m.key === want).label}` });
  }
}
