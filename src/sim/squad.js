// The bench: substitutions, swapping positions and covering for a sent-off
// player. The people change, the slots stay: a Player object is a place on the
// pitch, and who fills it is the handful of fields below.
import { BENCH, SQUAD_NUMBERS, makeAttrs, makeName, squadNumbers } from './teams.js';
import { makeRng } from './vec.js';
import { ROLE, fullStamina } from './player.js';

const WHO = ['name', 'number', 'squad', 'natural', 'attrs', 'stamina', 'fit', 'yellow', 'warned', 'goals', 'hurt', 'hurtFor', 'halved'];
const identity = (p) => Object.fromEntries(WHO.map((k) => [k, p[k]]));
export const SUBS = 5;
const AI_SUBS = 3;
const ROLE_OF = { GK: 'GK', CB: 'DEF', LB: 'DEF', RB: 'DEF', CDM: 'MID', CM: 'MID', CAM: 'MID', LM: 'MID', RM: 'MID' };
const roleOf = (pos) => ROLE_OF[pos] || 'FWD';

export function makeBench(m, team, quality, names, list, keeper) {
  const rng = makeRng(m.opts.seed * 31 + team.id + 5); // its own dice: the match plays the same with or without a bench
  for (let i = 0; i < 8; i++) rng();
  const numbers = squadNumbers(team.club?.id ?? -1);
  return (list || BENCH).map(([pos, number]) => {
    const squad = SQUAD_NUMBERS.indexOf(number), attrs = makeAttrs(pos, rng, quality - 0.03);
    if (pos === 'GK' && keeper) attrs.keeper = keeper - 0.05;
    return { name: names ? names[squad] : makeName(rng), number: numbers[squad], squad, natural: pos, attrs, stamina: fullStamina(attrs), fit: 1, yellow: 0, warned: false, goals: 0, hurt: null, hurtFor: 0, halved: false };
  });
}

/** Who on the bench can play there: someone of that kind, or anyone but a keeper. */
const cover = (team, role, not = []) => {
  const fit = team.bench.filter((q) => q.hurt !== 'injury' && !not.includes(q.squad));
  return fit.find((q) => roleOf(q.natural) === role) || (role === ROLE.GK ? null : fit.find((q) => q.natural !== 'GK'));
};
/** Before the match: those injured or suspended (places in the squad) make way for someone from the bench. */
export function leaveOut(team, hurt, banned) {
  const out = [...hurt, ...banned];
  for (const squad of out) {
    const p = team.players.find((q) => q.squad === squad), on = p ? cover(team, p.role, out) : team.bench.find((q) => q.squad === squad);
    if (!on) continue; // nobody else: plays anyway
    team.bench.splice(team.bench.indexOf(on), 1);
    team.off.push({ ...(p ? identity(p) : on), ...(banned.includes(squad) ? { red: 'banned' } : { hurt: 'injury' }) });
    if (p) Object.assign(p, on);
  }
}

/**
 * Who wears the armband: the one the game plan names if they are on the pitch,
 * or whoever has had it so far. When the captain goes off, the best one left
 * takes over. The team-mates near the captain get their energy back sooner (see match.js).
 */
export function armband(m, team) {
  if (m.cage || m.opts.practice) return;
  const on = team.players, was = team.captain ?? null, fresh = was === null || (m.half === 1 && m.clock === 0), by = (id) => on.find((p) => p.squad === id);
  const good = (p) => Object.values(p.attrs).reduce((s, v) => s + (v || 0), 0);
  const p = by(team.tactics.takers?.captain) || (fresh ? on.find((q) => q.index === 6) : by(was)) || on.filter((q) => q.role !== ROLE.GK).sort((a, b) => good(b) - good(a))[0] || on[0];
  for (const q of on) q.captain = q === p;
  team.captain = p?.squad ?? null;
  if (!fresh && p && p.squad !== was) m.emit('captain', { team: team.id, name: p.name });
}

/** Changes cost nothing before the first kick-off, nor in the cage. */
export const freeChanges = (m) => m.cage || (m.half === 1 && m.clock === 0);

/**
 * Two of your players trade places, or one comes on for another. Each of `a`
 * and `b` is a Player on the pitch or an entry of the bench. Returns what is
 * wrong, or null once it is done.
 */
export function swapPlayers(m, teamId, a, b) {
  const team = m.teams[teamId];
  if (m.state === 'fulltime') return 'The match is over.';
  if (!team.players.includes(a)) [a, b] = [b, a];
  if (!team.players.includes(a)) return 'Pick someone on the pitch as well.';
  const was = identity(a);
  if (team.players.includes(b)) {
    Object.assign(a, identity(b)); Object.assign(b, was);
    armband(m, team);
    m.emit('squad', { team: teamId, changed: [a, b] });
    return null;
  }
  const i = team.bench.indexOf(b), free = freeChanges(m);
  if (i < 0) return 'They can’t come back on.';
  if (!free && team.subs <= 0) return 'No substitutions left.';
  Object.assign(a, b);
  if (free) team.bench[i] = was;
  else { team.bench.splice(i, 1); team.off.push(was); team.subs--; }
  armband(m, team);
  m.emit('squad', { team: teamId, changed: [a], on: b.name, off: was.name });
  return null;
}

/** When play stops, the computer takes off the injured (who limp on for a while first: see hurtFor), and rests tired legs in the second half. */
export function aiSubs(m) {
  if (m.cage || m.opts.practice) return;
  for (const team of m.teams) {
    if (m.managed(team.id)) continue;
    for (const p of team.players.filter((q) => q.hurt === 'injury' && q.hurtFor <= 0)) { const on = team.subs > 0 && cover(team, p.role); if (on) swapPlayers(m, team.id, p, on); }
  }
  if (m.half !== 2) return;
  for (const team of m.teams) {
    const made = SUBS - team.subs;
    if (m.managed(team.id) || made >= AI_SUBS || m.clock / m.opts.halfSeconds < 0.15 + made * 0.2) continue;
    const tired = team.players.filter((p) => p.role !== ROLE.GK && p.fit < 0.94 && team.bench.some((q) => roleOf(q.natural) === p.role))
      .sort((p, q) => p.fit - p.yellow * 0.05 - (q.fit - q.yellow * 0.05))[0];
    if (tired) swapPlayers(m, team.id, tired, team.bench.find((q) => roleOf(q.natural) === tired.role));
  }
}

/** Sent off: the side plays on one short, with goal and defence filled first. */
export function sendOff(m, p) {
  const team = m.teams[p.team], changed = [];
  team.off.push({ ...identity(p), red: true });
  // Someone further up makes way if the hole would be at the back.
  const spare = () => [...team.players].reverse().sort((a, b) => m.people.includes(a) - m.people.includes(b))
    .find((q) => q !== p && q.role === ROLE.FWD) || team.players.findLast((q) => q !== p && q.role === ROLE.MID);
  let out = p;
  if (p.role === ROLE.GK) {
    out = spare() || team.players.findLast((q) => q !== p);
    const keeper = team.bench.find((q) => q.natural === 'GK');
    if (keeper && team.subs > 0) {
      team.off.push(identity(out));
      team.bench.splice(team.bench.indexOf(keeper), 1); team.subs--;
      Object.assign(p, keeper);
    } else Object.assign(p, identity(out)); // gloves on
    changed.push(p);
  } else if (p.role === ROLE.DEF && spare()) {
    const q = spare();
    for (const k of ['index', 'home', 'role']) [p[k], q[k]] = [q[k], p[k]];
  }
  team.players.splice(team.players.indexOf(out), 1);
  m.players.splice(m.players.indexOf(out), 1);
  const b = m.ball;
  if (b.owner === out) b.owner = null;
  if (m.passTarget === out) m.passTarget = null;
  m.passRequest = null;
  m.offsideFlags.delete(out);
  for (const seat of m.seats) seat.switchSeen = seat.leftPlayer = seat.nearer = null;
  for (const seat of m.seats.filter((s) => s.human === out)) {
    const near = team.players.filter((q) => q.role !== ROLE.GK && !m.people.includes(q)).sort((x, y) => x.pos.distXZ(b.pos) - y.pos.distXZ(b.pos))[0];
    const same = seat.opts.playerLock && m.atPosition(seat.opts.position, seat.opts.spot, team.id);
    m.setHuman(same && !m.people.includes(same) ? same : near, seat);
  }
  armband(m, team);
  m.emit('squad', { team: team.id, changed, gone: out });
}
