import { V3, clamp, angleDiff } from './vec.js';
import { ROLE, DIVE_BASE } from './player.js';
import { positionName } from './tactics.js';
import { HALF_L, HALF_W, GOAL_W, BOX_DEPTH, BOX_W, PEN_SPOT, CIRCLE_R, FK_DIST, SCALE as K, SHOOT_SCALE } from './constants.js';

const tmp = new V3();
const tmp2 = new V3();

/** `rest`: once there, stand still until the spot has moved this far (m), rather than shuffle after it. */
function moveTo(p, tx, tz, { sprint = false, arrive = 1.5, face = null, rest = 0.25 } = {}) {
  const dx = tx - p.pos.x, dz = tz - p.pos.z;
  const d = Math.hypot(dx, dz);
  p.ai.still = d < (p.ai.still ? rest : 0.25);
  if (p.ai.still) p.input.move.set(0, 0, 0);
  else {
    const s = Math.min(1, d / arrive);
    p.input.move.set((dx / d) * s, 0, (dz / d) * s);
  }
  p.input.sprint = sprint && d > 2;
  p.input.faceYaw = face;
}

function faceToward(p, x, z) { return Math.atan2(z - p.pos.z, x - p.pos.x); }

/**
 * Which way to stand off the ball: 0 = up the pitch, 1 = at the ball. A
 * possession side shows for the ball; a direct or counter-attacking one looks
 * for the space behind; without the ball it depends who has to win it back.
 */
function ballFocus(m, team, p, ours) {
  const T = team.tactics;
  let w;
  if (ours) {
    const breaking = T.buildup === 'counter' && m.time - team.wonAt < 6;
    w = breaking ? 0.05 : { possession: 0.95, balanced: 0.6, direct: 0.35, counter: 0.5 }[T.buildup];
    w -= T.mentality * 0.08;
    w += p.role === ROLE.FWD ? -0.15 : p.role === ROLE.DEF ? 0.15 : 0;
  } else if (p.role === ROLE.FWD) {
    // Up front: hunt it in a high press, otherwise wait on the shoulder for the break.
    w = T.press === 2 ? 1 : T.buildup === 'counter' || T.buildup === 'direct' ? 0.3 : 0.65;
  } else w = 0.95;
  return clamp(w, 0, 1);
}

// Earliest point where `p` can meet the loose ball.
export function interceptPoint(m, p, out) {
  const speed = 7.2;
  for (let t = 0; t <= 3; t += 0.15) {
    m.predictBall(t, out);
    if (out.y > (p.role === ROLE.GK ? 2.2 : 1.2)) continue; // over their head there: where it comes down
    const d = Math.hypot(out.x - p.pos.x, out.z - p.pos.z);
    if (d / speed <= t + 0.15) return t;
  }
  return 3;
}

/**
 * When `p` can get in the way of someone running with the ball, and where
 * (into `out`): a point on their way, so nobody chases from behind while the
 * ones in front look on.
 */
function cutOff(p, owner, goalDir, out) {
  const v = owner.vel;
  for (let t = 0; t <= 3; t += 0.2) {
    out.set(clamp(owner.pos.x + v.x * t, -HALF_L, HALF_L), 0, clamp(owner.pos.z + v.z * t, -HALF_W, HALF_W));
    if (p.pos.distXZ(out) / 7.4 <= t + 0.15) return t + ((p.pos.x - owner.pos.x) * goalDir < -1 ? 0.5 : 0);
  }
  return 3 + p.pos.distXZ(owner.pos) / 7;
}

export function distToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz || 1), 0, 1);
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

/**
 * Who goes with you while you hold Pressure, by where you play: midfielders for
 * a forward or a midfielder, the centre backs and the holding midfielder (without
 * one, the central ones) for a defender. Nobody else leaves their place.
 */
function calledBy(m, team, you) {
  const at = (p) => positionName(p, m.cage);
  if (you.role !== ROLE.DEF) return (p) => p.role === ROLE.MID;
  const holding = team.players.some((p) => at(p) === 'CDM') ? 'CDM' : 'CM';
  return (p) => ['CB', holding].includes(at(p));
}

function offsideLineX(m, team) {
  if (m.cage || m.opts.practice) return HALF_L; // no offside
  const dir = team.attackDir, them = m.opponents(team.id);
  if (them.length < 2) return NaN;
  let last = -Infinity, line = -Infinity; // the last of them, and the last but one
  for (const q of them) { const x = q.pos.x * dir; if (x > last) { line = last; last = x; } else if (x > line) line = x; }
  return Math.max(line, 0); // in local coordinates
}

// Formation target for an outfield player.
function formationTarget(m, team, p, inPoss, out) {
  const dir = team.attackDir;
  const b = m.ball.pos;
  const ballL = clamp(b.x * dir, -HALF_L, HALF_L);
  const T = team.tactics;
  const shift = inPoss ? 7 + T.mentality * 3.5 + (T.line - 1) * 2 : -4 + T.mentality * 1.5 + (T.line - 1) * 5;
  let x = p.home.x * 0.72 + ballL * 0.48 + shift * K;
  const width = inPoss ? [0.72, 0.92, 1.12][T.width] : [0.7, 0.82, 0.92][T.width];
  // home.z is in the team's own frame: mirror it for the team attacking -x
  let z = p.home.z * dir * width + b.z * 0.28;
  const line = inPoss ? offsideLineX(m, team) : 0, last = m.cage || m.opts.practice ? x : line;
  if (p.role === ROLE.FWD && inPoss) x += 4 * K + Math.max(0, last - x) * 0.75; // up towards the last defender
  if (p.role === ROLE.FWD && !inPoss && T.mentality <= -2) x -= 10 * K; // everyone back
  if (p.role === ROLE.DEF && !inPoss) x = Math.min(x + 6 * K, ballL - (4 - (T.line - 1) * 3) * K);
  if (p.role === ROLE.DEF && inPoss && T.mentality < 0) x = Math.min(x, -8 * K);
  // Attacking runs: in behind, bending toward goal, or back to feet to offer a pass.
  if (inPoss && p.ai.run > 0) {
    if (p.ai.runKind === 'check') {
      const away = 10 * K, dx = x - ballL, dz = z - b.z, d = Math.hypot(dx, dz) || 1;
      if (d > away) { const k = Math.max(away / d, 0.55); x = ballL + dx * k; z = b.z + dz * k; }
    } else { x = Math.max(x + 14 * K, last + 3); z *= 0.75; }
  }
  // Runs in behind are timed by eye: now and then someone goes a touch early.
  const early = p.ai.run > 0 && p.ai.runKind !== 'check' ? 2.7 + 2 * Math.sin(m.time * 1.7 + p.index * 2.1) : 0;
  if (inPoss) x = Math.min(x, Math.max(line - 0.6 + early, ballL - 1));
  x = clamp(x, -HALF_L + 4 * K, HALF_L - 5 * K);
  z = clamp(z, -HALF_W + 2, HALF_W - 2);
  return out.set(x * dir, 0, z);
}

/** `brave` 0..1: how narrow a gap they would try. */
function bestPass(m, p, team, brave = 0) {
  const dir = team.attackDir;
  const T = team.tactics;
  const countering = T.buildup === 'counter' && m.time - team.wonAt < 6;
  const gainW = T.buildup === 'possession' ? 0.035 : T.buildup === 'direct' ? 0.12 : countering ? 0.15 : 0.07;
  const lobPenalty = T.buildup === 'possession' ? 6.5 : T.buildup === 'direct' || countering ? 3.2 : 5; // most long balls are given away
  const maxD = T.buildup === 'possession' ? 30 : T.buildup === 'direct' ? 55 : 42;
  const distW = T.buildup === 'possession' ? 0.07 : T.buildup === 'direct' ? 0.02 : 0.045;
  const opps = m.opponents(team.id);
  // Nobody sees the line perfectly: now and then a runner who has gone a little early gets the ball.
  const early = m.rng() < 0.75 ? 4 : 0.2;
  let best = null;
  for (const mate of team.players) {
    if (mate === p) continue;
    const d = p.pos.distXZ(mate.pos);
    if (d < (m.cage ? 3 : 6) || d > maxD) continue;
    const lead = d / 15;
    const tx = mate.pos.x + mate.vel.x * lead, tz = mate.pos.z + mate.vel.z * lead;
    let lane = 99, open = 99;
    for (const o of opps) {
      lane = Math.min(lane, distToSegment(o.pos.x, o.pos.z, p.pos.x, p.pos.z, tx, tz));
      open = Math.min(open, o.pos.distXZ(mate.pos));
    }
    const gain = (tx - p.pos.x) * dir;
    let kind = 'pass';
    let score = gain * gainW + Math.min(open, 9) * 0.28 - d * distW + Math.min(lane, 5) * 0.3 + (m.rng() - 0.5) * m.diff.decide * 5; // to feet, with nobody near the way there; the better they are, the better they see it
    if (lane < (1.4 + d * 0.05) * (1 - 0.55 * brave)) {
      if (m.cage ? brave < 1 || d < 7 || open < 2 : d < 16 || open < 4.5) continue; // over the top only to someone with room to bring it down
      kind = 'lob';
      score -= lobPenalty;
    }
    if (mate.role === ROLE.GK) score -= 2.5;
    if (mate.ai.run > 0 && mate.ai.runKind === 'behind' && gain > 4) score += mate.pos.x * dir > offsideLineX(m, team) - 8 ? (kind === 'lob' ? 3.5 : 5.5) : 1.5; // a runner to slip in
    if (Math.abs(tx) > HALF_L - 1 || Math.abs(tz) > HALF_W - 1) continue;
    if (m.offsideFlags && (mate.pos.x * dir > offsideLineX(m, team) + early && mate.pos.x * dir > p.pos.x * dir)) continue;
    if (mate.isHuman && m.passRequest && m.time - m.passRequest.time < 2.5) score += 3;
    if (!best || score > best.score) best = { mate, score, kind, lane, open };
  }
  return best;
}

function nearestOpp(m, p) {
  let d = 1e9, who = null;
  for (const o of m.opponents(p.team)) { const dd = o.pos.distXZ(p.pos); if (dd < d) { d = dd; who = o; } }
  return { d, who };
}

function shotTarget(m, team, p) {
  const gx = team.attackDir * HALF_L;
  const gk = m.teams[1 - team.id].players[0];
  // Aim for the side further from the keeper.
  const side = gk.pos.z > 0 ? -1 : 1;
  const z = side * (GOAL_W / 2 - 0.3 - m.rng() * 0.45);
  const y = m.rng() < 0.6 ? 0.15 + m.rng() * 0.35 : 1.4 + m.rng() * 0.6; // into a corner, low or high
  return new V3(gx, y, z);
}

/**
 * Going for your ankles: straight at you, then a hard cut to the side you are
 * not running to. True while they are at it. Only against people.
 */
function trick(m, team, p, dt) {
  const { ai } = p;
  if (!ai.trick) {
    if (m.time < (ai.nextTrick ?? 0) || p.breath < 0.1 || p.vel.lenXZ() < 0.8) return false;
    const atGoal = Math.hypot(team.attackDir * HALF_L - p.pos.x, p.pos.z) < 17; // there a shot comes first, unless you are right in the way
    for (const q of m.opponents(team.id)) {
      const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (!q.isHuman || d < 1.6 || d > (atGoal ? 4 : 9.5) || dx * team.attackDir < -0.45 * d || m.inView(p, q) < 0.2 || !m.canFall(q)) continue;
      ai.nextTrick = m.time + 0.4 + m.rng() * 0.4;
      if (m.rng() < m.diff.tricks) ai.trick = { q, time: 0, out: null };
      break;
    }
    if (!ai.trick) return false;
  }
  const t = ai.trick, dx = t.q.pos.x - p.pos.x, dz = t.q.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  t.time += dt;
  if (!t.out) {
    if (t.time > 1.9 || d > 10.5 || !m.canFall(t.q)) { ai.trick = null; return false; }
    if (d < 4.5 && !t.shown) { t.shown = true; m.skill(p, 1, p.pos.z > t.q.pos.z ? 1 : -1); } // a step-over on the way, for the eye
    const closing = (p.vel.x - t.q.vel.x) * ux + (p.vel.z - t.q.vel.z) * uz;
    if (d > 1.5 + Math.max(0, closing) * 0.2) { p.input.move.set(ux, 0, uz); p.input.sprint = true; p.input.closeControl = false; p.input.faceYaw = null; return true; }
    const across = t.q.vel.z * ux - t.q.vel.x * uz; // which way you are running, seen from them
    let side = Math.abs(across) > 0.8 ? -Math.sign(across) : Math.sign(-p.pos.z * ux) || 1; // else to where there is more pitch
    if (Math.abs(p.pos.z + side * ux * 4) > HALF_W - 1) side = -side;
    t.time = 0; t.out = { ux, uz, side };
  }
  const o = t.out, turn = t.time < 0.35 ? 1.45 : 0.7; // out, then on past you
  if (t.time > 0.75) { ai.trick = null; ai.nextTrick = m.time + 0.45; ai.decide = 0; return false; }
  const c = Math.cos(turn), s = Math.sin(turn) * o.side;
  p.input.move.set(o.ux * c - o.uz * s, 0, o.uz * c + o.ux * s);
  ai.target.copy(p.input.move);
  p.input.sprint = true; p.input.closeControl = true; p.input.faceYaw = null;
  return true;
}

/** How well the players of this level read the game: 0 amateur to 1 World class. */
const sense = (m) => clamp((0.45 - m.diff.decide) / 0.27, 0, 1);

function carrierThink(m, team, p, dt) {
  const dir = team.attackDir;
  const gx = dir * HALF_L;
  const distGoal = Math.hypot(gx - p.pos.x, p.pos.z);
  const pressure = nearestOpp(m, p);
  const ai = p.ai;

  if (m.carrier !== p) { m.carrier = p; ai.trick = null; ai.since = m.time; ai.decide = Math.max(ai.decide || 0, m.diff.decide * (1 + m.rng())); } // a touch to settle, and a look up
  if (trick(m, team, p, dt)) return;
  ai.decide -= dt * (pressure.d < 2.5 ? 1.6 : 1); // someone is on them: be quick about it
  if (ai.decide <= 0) {
    ai.decide = m.diff.decide * (0.7 + m.rng() * 0.6);
    const held = m.time - ai.since, hurry = clamp((held - 1.2) / 1.8, 0, 1), must = held > 2.8; // had it a while: time to do something with it, and then it has to go
    // Shooting
    const angleOk = Math.abs(p.pos.z) < distGoal * (0.9 + (m.cage ? hurry * 0.08 : 0));
    let blockers = 0;
    for (const o of m.opponents(team.id)) {
      if (o.role === ROLE.GK) continue;
      if (distToSegment(o.pos.x, o.pos.z, p.pos.x, p.pos.z, gx, 0) < 1.2 && (o.pos.x - p.pos.x) * dir > 0) blockers++;
    }
    const T = team.tactics;
    const range = (28 + T.mentality * 2) * SHOOT_SCALE;
    const clear = !m.cage || blockers === 0 || m.rng() < 0.15 + hurry * (blockers < 2 ? 0.35 : 0.12); // small court: wait for a gap, but not for ever
    // Close in, always. From further out with a clear sight of goal: the good ones would rather get nearer first.
    const wise = m.cage ? 0 : sense(m);
    if (angleOk && (clear || must) && (distGoal < (19 - 3 * wise) * SHOOT_SCALE || (distGoal < 26 * SHOOT_SCALE && blockers < 2 - wise && m.rng() < 0.8 - 0.55 * wise) || (distGoal < range + 2 && blockers === 0 && m.rng() < (0.3 + hurry * 0.4) * (1 - 0.85 * wise)) || (must && distGoal < range * (1 - 0.2 * wise)))) {
      const target = shotTarget(m, team, p);
      const power = clamp(0.7 + distGoal / 45 + m.rng() * 0.15, 0.7, 0.96);
      const curl = Math.abs(p.pos.z) > 6 ? -Math.sign(p.pos.z) * dir * (m.rng() * 0.6) : 0;
      if (m.kick(p, { kind: 'shot', power, target, curl })) return;
    }
    // Clearance in own third under pressure
    const localX = p.pos.x * dir;
    const option = bestPass(m, p, team, hurry);
    const wild = option?.kind === 'lob' && option.score < 1 && held < 4; // rather keep it than give it away
    if (localX < -32 * K && pressure.d < 2 && p.role !== ROLE.FWD && !(option && !wild && option.score > 0)) {
      const target = new V3(dir * 10, 0, Math.sign(p.pos.z || 1) * 20);
      if (m.kick(p, { kind: 'clear', power: 1, target })) return;
    }
    // Passing
    const humanCalling = m.passRequest && m.passRequest.player.team === team.id && m.passRequest.player !== p && m.time - m.passRequest.time < 2.5;
    if (humanCalling) {
      const h = m.passRequest.player;
      const d = h.pos.distXZ(p.pos);
      const kind = d > 26 ? 'lob' : 'pass';
      m.passRequest = null;
      if (m.kick(p, { kind, power: clamp(d / 40, 0.3, 0.8), target: h.pos.clone(), receiver: h })) return;
    }
    const patient = T.buildup === 'possession';
    const wantPass = option && !wild && (must ||
      (pressure.d < (patient ? 3 : 2.2) && option.score > 0.8) || (pressure.d < 1.5 && option.score > 0) ||
      (option.score > 2.4 && m.rng() < (option.kind === 'pass' ? 0.35 : 0.1)) ||
      (option.kind === 'pass' && m.rng() < (patient ? 0.22 : 0.08) + hurry * 0.5 && option.score > 0.5 - hurry * 1.5) ||
      (hurry === 1 && option.score > -1.5 && m.rng() < 0.6)
    );
    // Crosses from wide in the final third
    if (T.crosses && !m.cage && localX > 30 && Math.abs(p.pos.z) > BOX_W / 2 - 4) {
      const inBox = team.players.filter((q) => q !== p && q.pos.x * dir > HALF_L - BOX_DEPTH && Math.abs(q.pos.z) < BOX_W / 2);
      if (inBox.length && m.rng() < 0.5) {
        const r = inBox[Math.floor(m.rng() * inBox.length)];
        if (m.kick(p, { kind: 'lob', power: 0.7, target: r.pos.clone(), receiver: r, curl: Math.sign(p.pos.z) * dir * 0.5 })) return;
      }
    }
    if (wantPass) {
      const r = option.mate;
      if (m.kick(p, { kind: option.kind, power: clamp(0.35 + p.pos.distXZ(r.pos) / 60, 0.3, 0.85), target: r.pos.clone(), receiver: r })) return;
    }
    // Dribble direction: toward goal, away from opponents, back into the pitch.
    const corner = !angleOk && localX > HALF_L - 12 * K; // no way through here: back inside, in front of the goal
    let vx = gx - p.pos.x - (corner ? dir * 11 * K : 0), vz = -p.pos.z * (corner ? 1 : 0.5);
    const vl = Math.hypot(vx, vz) || 1; vx /= vl; vz /= vl;
    for (const o of m.opponents(team.id)) {
      const dx = p.pos.x - o.pos.x, dz = p.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 6 && d > 0.01) {
        const ahead = (o.pos.x - p.pos.x) * dir > -1;
        const w = (ahead ? 1.6 : 0.6) / (d * d) * 3;
        vx += (dx / d) * w; vz += (dz / d) * w;
      }
    }
    if (Math.abs(p.pos.z) > HALF_W - 4) vz -= Math.sign(p.pos.z) * 0.8;
    // Someone in the way: go round them, not back where you came from.
    const on = 0.35 + hurry * 0.25, l0 = Math.hypot(vx, vz) || 1;
    if (!corner && (vx * dir) / l0 < on && localX < HALF_L - 6 * K) {
      const side = Math.abs(vz) > 0.05 ? Math.sign(vz) : -Math.sign(p.pos.z) || 1;
      vx = dir * on; vz = side * Math.sqrt(1 - on * on);
    }
    const l = Math.hypot(vx, vz) || 1;
    ai.target.set(vx / l, 0, vz / l);
    let spaceAhead = true;
    for (const o of m.opponents(team.id)) {
      if ((o.pos.x - p.pos.x) * dir > 0 && o.pos.distXZ(p.pos) < 4) { spaceAhead = false; break; }
    }
    ai.sprint = spaceAhead && p.breath > 0.15;
  }
  // The ball comes along: just run where we want to go.
  p.input.move.set(ai.target.x, 0, ai.target.z);
  p.input.sprint = ai.sprint;
  p.input.faceYaw = null;
  p.input.closeControl = pressure.d < 2.2 && !ai.sprint;
}

/** At their back: the way they look, or the way they run. */
function behindOf(p, owner) {
  const dx = p.pos.x - owner.pos.x, dz = p.pos.z - owner.pos.z, edge = -0.4 * Math.hypot(dx, dz), v = owner.vel, run = v.lenXZ();
  return Math.cos(owner.yaw) * dx + Math.sin(owner.yaw) * dz < edge || (run > 1.5 && (v.x * dx + v.z * dz) / run < edge);
}

/**
 * Go for the ball at someone's feet: hard and often from the front or the side,
 * hardly ever through their back (but anything goes in the cage), and careful once booked. Just out of reach,
 * now and then a slide, when the ball is nearer than the player.
 */
function challenge(m, team, p, owner, dt) {
  if (owner.holding || p.tackleCd > 0 || p.stun > 0 || p.slide > 0) return;
  const d = p.pos.distXZ(m.ball.pos);
  if (d > 2.6) return;
  const behind = behindOf(p, owner);
  const keen = dt * (1 + team.tactics.press * 0.5) / m.diff.decide * (behind ? (m.cage ? 0.5 : p.yellow ? 0.02 : m.opts.referee ? 0.35 : 0.06) : m.cage ? 1.8 : 1.4);
  if (d <= 1.3) { if (m.rng() < keen && (d < 0.7 || m.duel(p, owner, d).edge > 0 || m.rng() < (m.opts.referee ? 0.4 : 0.08))) m.tackle(p); return; } // they wait for the moment, and now and then go too early
  const facing = Math.cos(p.yaw) * (m.ball.pos.x - p.pos.x) + Math.sin(p.yaw) * (m.ball.pos.z - p.pos.z) > 0.9 * d;
  if (!m.cage && !behind && facing && !p.yellow && p.vel.lenXZ() > 5 && d < p.pos.distXZ(owner.pos) - 0.25 && m.rng() < keen * (m.opts.referee ? 0.5 : 0.12)) m.slideTackle(p);
}

const MISREAD = 2.1; // metres a poor keeper can be out by
/** When the ball goes past a keeper, how far to their side (+: right) and how high, as they read it. */
function passing(m, gk) {
  const fx = Math.cos(gk.yaw), fz = Math.sin(gk.yaw);
  let t = 0, before = 0;
  for (; t < 1.8; t += 0.05) {
    m.predictBall(t, tmp2);
    const ahead = (tmp2.x - gk.pos.x) * fx + (tmp2.z - gk.pos.z) * fz;
    if (ahead <= 0) { if (before > 0) t -= 0.05 * (-ahead / (before - ahead)); break; }
    before = ahead;
  }
  t = Math.max(0, t);
  if (t === 0) { // past them already: the way it went by
    const { x, z } = m.ball.vel, l = x * x + z * z || 1, k = ((gk.pos.x - m.ball.pos.x) * x + (gk.pos.z - m.ball.pos.z) * z) / l;
    return { t, side: (m.ball.pos.z + z * k - gk.pos.z) * fx - (m.ball.pos.x + x * k - gk.pos.x) * fz, y: Math.max(0.15, m.ball.pos.y) };
  }
  m.predictBall(t, tmp2);
  return { t, side: (tmp2.z - gk.pos.z) * fx - (tmp2.x - gk.pos.x) * fz + (gk.ai.missZ || 0), y: Math.max(0.15, tmp2.y + (gk.ai.missY || 0)) };
}
/** Dive so that the gloves, or the body if it is close, are where the ball will be. */
export function leapAt(gk, { t, side, y }) {
  const REACH = 1.8, by = Math.max(t, 0.12), wide = Math.abs(side), s = Math.sign(side);
  const fly = clamp((wide - REACH) / (by * (1 - 1.1 * by)), 0.8, 4.6 + 3 * gk.attrs.keeper); // the feet only make up what the arms can't
  const inReach = Math.max(0.3, wide - fly * by * (1 - 1.1 * by)), up = clamp(y - 1.15, 0, 1.1);
  const lean = clamp(Math.atan2(inReach, y - up - DIVE_BASE), 0.35, 1.5);
  gk.startDive(-Math.sin(gk.yaw) * s * fly, Math.cos(gk.yaw) * s * fly, lean, up > 0.05 ? Math.min(4.6, up / by + 4.9 * by) : 0.3);
}

/** How often a keeper goes long, by the way their team builds up. */
const LONG = { possession: 0.15, balanced: 0.5, counter: 0.6, direct: 0.85 };
/** Do they kick this one long? They decide once for each ball: more often when their defenders are being pressed. */
function goesLong(m, team, gk) {
  if (m.cage || m.opts.practice) return false;
  const { ai } = gk, ball = m.restart || m.lastKick;
  if (ai.longFor !== ball) {
    const near = m.opponents(team.id).filter((q) => q.pos.distXZ(gk.pos) < 32).length;
    ai.longFor = ball; ai.long = m.rng() < LONG[team.tactics.buildup] + (near > 2 ? 0.2 : near ? 0 : -0.1);
  }
  return ai.long;
}
/** Who gets a long one: up the pitch, onside and with the most room. */
function longBall(m, team, gk) {
  const dir = team.attackDir, line = offsideLineX(m, team), free = (q) => Math.min(9, nearestOpp(m, q).d) + q.pos.x * dir * 0.08;
  const up = team.players.filter((q) => q !== gk && q.role !== ROLE.DEF && q.pos.distXZ(gk.pos) > 32 && !(q.pos.x * dir > line)).sort((p, q) => free(q) - free(p))[0];
  return up ? { kind: 'lob', power: 0.9, target: up.pos.clone(), receiver: up } : { kind: 'clear', power: 1, target: new V3(dir * 5, 0, (m.rng() - 0.5) * 40) };
}

function keeperThink(m, team, gk, dt) {
  const b = m.ball;
  const dir = team.attackDir;
  const gx = -dir * HALF_L;
  gk.input.closeControl = false;
  gk.input.faceYaw = null;

  if (gk.holding || b.owner === gk) {
    // A few steps out with it on the big pitch; in the cage back to the goal, which is never far from trouble.
    const more = (m.cage ? 1.4 : 9) - Math.abs(gk.pos.x - gx);
    gk.input.move.set(Math.abs(more) < 0.3 ? 0 : dir * clamp(more, m.cage ? -0.6 : 0, 0.3), 0, m.cage && Math.abs(gk.pos.z) > 1 ? -Math.sign(gk.pos.z) * 0.4 : 0);
    gk.input.faceYaw = dir > 0 ? 0 : Math.PI;
    if (gk.holding && gk.ai.hold < 1.2) return;
    if (goesLong(m, team, gk)) { if (!gk.holding || gk.ai.hold > 1.8) m.kick(gk, longBall(m, team, gk)); return; } // with a moment for the others to get up there
    // Give it to someone with room, or wait a moment for one. With the ball at our feet there is no waiting.
    const opt = bestPass(m, gk, team), near = opt && opt.mate.pos.distXZ(gk.pos) < 35;
    if (near && opt.kind === 'pass' && opt.lane > 3 && opt.open > 4) m.kick(gk, { kind: 'pass', power: 0.6, target: opt.mate.pos.clone(), receiver: opt.mate });
    else if (near && opt.open > 7) m.kick(gk, { kind: 'lob', power: 0.6, target: opt.mate.pos.clone(), receiver: opt.mate });
    else if (!gk.holding || gk.ai.hold > (m.cage ? 1.8 : nearestOpp(m, gk).d < 6 ? 2.2 : 3.6)) {
      m.kick(gk, longBall(m, team, gk)); // nobody near is free
    }
    return;
  }
  if (gk.dive > 0) return;

  // Our own free kick or throw: back on the line, out of the taker's way.
  if (m.restart?.team === team.id) {
    const beside = Math.hypot(b.pos.x - gx, b.pos.z) < 5 ? -Math.sign(b.pos.z || 1) * (GOAL_W / 2 - 0.4) : 0;
    moveTo(gk, gx + dir * 0.6, beside, { arrive: 0.7, rest: 0.5, face: faceToward(gk, b.pos.x, b.pos.z) });
    return;
  }

  // Incoming shot?
  if (!b.owner && b.vel.x * -dir > 5) {
    const t = (gx - b.pos.x) / b.vel.x;
    if (gk.ai.shot !== m.lastKick) { // a new one: the better they are, the better they read it
      gk.ai.shot = m.lastKick;
      // No dice: you fool them by running one way and shooting the other, or with curl, which they read as if it flew straight.
      // And they come a bit short of a ball in the corner. The better they are, the less of all this.
      const by = m.lastKick.player, run = by ? by.vel.lenXZ() : 0, fast = b.vel.lenXZ() || 1, poor = Math.max(0.08, 1.02 - gk.attrs.keeper) * clamp(b.vel.len() / 22, 0.4, 1.3);
      const wrongWay = run > 2.5 ? by.vel.z / run - b.vel.z / fast : 0, bends = clamp(b.pos.z + b.vel.z * Math.max(0, t) - m.predictBall(clamp(t, 0, 2), tmp2).z, -2.5, 2.5);
      const wide = clamp((b.pos.z + b.vel.z * Math.max(0, t) - gk.pos.z) / 2, -1, 1);
      gk.ai.missZ = clamp(wrongWay * 1.1 + bends * 0.7 - wide * 0.45, -1.5, 1.5) * MISREAD * (m.cage ? 1.1 : 1.4) * poor * dir; gk.ai.missY = -Math.abs(gk.ai.missZ) * 0.3;
      gk.ai.set = clamp(gk.pos.distXZ(b.pos) / 13, 0.25, 1); // up close they see it coming and go with the kick
    }
    if (t > 0 && t < 1.8 && m.time - m.lastKick.time > gk.ai.set * Math.max(0.1, (m.managed(gk.team) ? m.diff : m.keeperDiff).react * ((m.time - m.takenAt < 1.5 ? 1.3 : 0.92) - gk.attrs.keeper * 0.5))) { // a penalty is harder to read
      const pr = m.predictBall(Math.max(0, t - 0.05), tmp);
      if (Math.abs(pr.z) < GOAL_W / 2 + 0.6 && pr.y < 3) {
        const meet = passing(m, gk), wide = Math.abs(meet.side);
        if (wide > (gk.ai.set < 0.6 ? 0.4 : 0.55) && meet.t < 0.5 && gk.onGround && (meet.y < 2.7 || meet.t === 0)) { // any sooner and the leap is over before the ball comes
          leapAt(gk, meet);
          m.emit('dive', { player: gk });
          return;
        }
        if (meet.y > 2.5 || meet.t === 0) { moveTo(gk, gx + dir * 0.3, clamp(pr.z, -GOAL_W / 2, GOAL_W / 2), { sprint: true, arrive: 0.2, rest: 0.1 }); return; } // over them: turn and run back
        // Straight across, rather than back to the line: that is the shortest way.
        const at = m.predictBall(clamp((gk.pos.x - b.pos.x) / b.vel.x, 0, 2), tmp2);
        moveTo(gk, gk.pos.x, clamp(at.z, -GOAL_W / 2, GOAL_W / 2), { sprint: true, arrive: 0.4, rest: 0.15, face: faceToward(gk, b.pos.x, b.pos.z) });
        if (meet.y > 2.0 && wide < 0.9 && gk.onGround && meet.t < 0.4) gk.jump();
        return;
      }
    }
  }

  // Come out for a loose ball, but only to get there first: in the box with
  // the hands, and beyond it to sweep up a long ball behind the defence.
  const ballInBox = Math.abs(b.pos.x - gx) < BOX_DEPTH && Math.abs(b.pos.z) < BOX_W / 2;
  if (!b.owner && m.state === 'play' && Math.hypot(b.pos.x - gx, b.pos.z) < 35 && b.vel.lenXZ() < 16) {
    const mine = interceptPoint(m, gk, tmp), depth = Math.abs(tmp.x - gx), hands = depth < (m.cage ? 4.5 : BOX_DEPTH - 0.5) && Math.abs(tmp.z) < BOX_W / 2 - 0.5;
    const first = (list) => list.reduce((s, p) => (p === gk || p.stun > 0 ? s : Math.min(s, interceptPoint(m, p, tmp2))), 9);
    const theirs = first(m.opponents(team.id)), ours = first(hands ? team.players.filter((q) => !q.isHuman) : team.players); // you may not be going for it
    const go = hands && m.headedIn(1 - team.id) ? true : hands ? mine < theirs + (tmp.y > 1.3 ? 0.3 : 0.2) && !(ours < mine - 0.3 && ours < theirs - 0.8)
      : !m.cage && depth < 24 && mine < theirs - 0.8 && mine < ours - 0.3;
    if (go && mine < 3) { moveTo(gk, tmp.x, tmp.z, { sprint: true, arrive: 0.5 }); return; }
  }
  // Close down a striker through on goal, less so with a defender on them. With
  // nobody left to beat, come out to meet them before they are in the box.
  const range = Math.hypot(b.pos.x - gx, b.pos.z), foe = b.owner && b.owner.team !== team.id ? b.owner : null;
  const alone = foe && !m.cage && range < 26 && Math.abs(b.pos.z) < 16 && !team.players.some((p) => p !== gk && p.stun <= 0 && Math.abs(p.pos.x - gx) < Math.abs(b.pos.x - gx) + 0.5 && Math.abs(p.pos.z - b.pos.z) < 7);
  if (alone && range > 11) {
    const t = clamp(1 - 9 / range, 0.25, 0.6);
    moveTo(gk, gx + (b.pos.x - gx) * t, b.pos.z * t, { sprint: true, arrive: 0.8, rest: 0.3, face: faceToward(gk, b.pos.x, b.pos.z) });
    return;
  }
  if (foe && ballInBox && range < 16) {
    // Once they are close, all the way: at the ball, before they can pick a corner.
    const d = gk.pos.distXZ(b.pos), close = d < (m.cage ? 3 : 4.5) || range < (m.cage ? 3 : 8), helped = team.players.some((p) => p !== gk && p.stun <= 0 && p.pos.distXZ(b.pos) < 1.6);
    const t = close && (!helped || d < 2) ? 1 : helped ? 0.4 : 0.6;
    moveTo(gk, gx + (b.pos.x - gx) * t, b.pos.z * t, { sprint: true, arrive: 0.6, face: faceToward(gk, b.pos.x, b.pos.z) });
    gk.ai.close = d < 1.45 ? (gk.ai.close || 0) + dt : 0;
    if (gk.ai.close > (m.managed(gk.team) ? m.diff : m.keeperDiff).react * 0.6 && gk.tackleCd <= 0 && gk.stun <= 0 && gk.onGround) { // down at their feet, with the hands
      m.smother(gk); gk.ai.close = 0;
      if (gk.tackleCd > 0) leapAt(gk, { t: 0.2, side: (b.pos.z - gk.pos.z) * Math.cos(gk.yaw) - (b.pos.x - gk.pos.x) * Math.sin(gk.yaw), y: 0.2 });
    }
    return;
  }
  // Positioning: where both posts are equally far to either side of the ball's
  // way in, so tighter to the near post the wider it is. Further out the
  // further away it is, but not for a chip while someone is lining one up.
  const bx = b.pos.x - gx, near1 = Math.hypot(bx, b.pos.z - GOAL_W / 2), near2 = Math.hypot(bx, b.pos.z + GOAL_W / 2);
  const mid = (GOAL_W / 2) * (near2 - near1) / (near1 + near2), bz = b.pos.z - mid;
  const bd = Math.hypot(bx, bz) || 1;
  const out = clamp(0.7 + bd * 0.14, 0.7, m.cage ? 2.2 : bd > 45 ? 7 : bd > 24 ? 4 : 3.6);
  let tx = gx + (bx / bd) * out, tz = mid + (bz / bd) * out;
  tz = clamp(tz, -GOAL_W / 2 - 0.3, GOAL_W / 2 + 0.3);
  const near = bd < 25;
  moveTo(gk, tx, tz, { sprint: near && Math.hypot(tx - gk.pos.x, tz - gk.pos.z) > 1.8, arrive: 0.7, rest: near ? 0.35 : 1.2, face: faceToward(gk, b.pos.x, b.pos.z) });
}

/**
 * Defending a free kick: a wall of three on the near post side if they could
 * shoot, and everyone else well back, off the ball's way to goal and out of the
 * passes to feet. `at` is where the shape would put `p`, and is moved.
 */
const WALL = 3;
function giveRoom(m, team, p, at) {
  const { at: b } = m.restart, gx = -team.attackDir * HALF_L, toGoal = Math.hypot(gx - b.x, b.z);
  m.restart.wall ||= toGoal > 28 ? [] : team.players.filter((q) => q.role !== ROLE.GK && !q.isHuman)
    .sort((q, r) => q.pos.distXZ(b) - r.pos.distXZ(b)).slice(0, WALL); // whoever is nearest, settled once
  const wall = m.restart.wall.indexOf(p);
  if (wall >= 0) {
    const tz = Math.sign(b.z || 1) * GOAL_W * 0.25 - b.z, l = Math.hypot(gx - b.x, tz) || 1, ux = (gx - b.x) / l, uz = tz / l, side = (wall - 1) * 0.65;
    at.set(b.x + ux * (FK_DIST + 0.2) - uz * side, 0, b.z + uz * (FK_DIST + 0.2) + ux * side);
    return;
  }
  // Not in the lane to goal...
  const ux = (gx - b.x) / toGoal, uz = -b.z / toGoal, along = (at.x - b.x) * ux + (at.z - b.z) * uz, off = (at.z - b.z) * ux - (at.x - b.x) * uz;
  if (along > 0 && along < toGoal - 7 && Math.abs(off) < 4) { const k = (off < 0 ? -4 : 4) - off; at.x -= uz * k; at.z += ux * k; }
  // ...nor on the way to one of their players near the ball...
  for (const q of m.opponents(team.id)) {
    const d = q.pos.distXZ(b);
    if (q === m.restart.taker || d > 32 || distToSegment(at.x, at.z, b.x, b.z, q.pos.x, q.pos.z) > 2.5) continue;
    at.x = q.pos.x + Math.sign(gx - q.pos.x) * 2.5; at.z = q.pos.z * 0.95; // goal side of them instead
    break;
  }
  // ...and a few steps further off than they must be.
  const room = FK_DIST + 4, d = at.distXZ(b) || 1;
  if (d < room) { at.x = b.x + ((at.x - b.x) / d) * room; at.z = b.z + ((at.z - b.z) / d) * room; }
}
const REACT = 0.35; // seconds to see where a free kick is going

/**
 * Where to wait while a penalty is taken: both sides in a line outside the box
 * and the arc, the taker's own defenders back near halfway. Null for keepers.
 */
export function penaltySpot(m, p, out) {
  const { team, taker } = m.restart, gx = m.attackGoalX(team), away = -Math.sign(gx);
  if (m.shootout || m.keeping) { // everybody on the halfway line, and the other keeper beside the box
    if (p.role === ROLE.GK) return p.team === team ? out.set(gx + away * BOX_DEPTH * 0.5, 0, BOX_W / 2 + 2) : null;
    return out.set(0, 0, (p.team ? 1 : -1) * (1.5 + m.teams[p.team].players.indexOf(p) * 1.1));
  }
  if (p.role === ROLE.GK) return null;
  const stays = (q) => q.team === team && q.role === ROLE.DEF;
  if (stays(p)) return out.set(-away * 4 * K, 0, p.home.z * 0.7 * m.teams[team].attackDir);
  const line = (id) => m.teams[id].players.filter((q) => q !== taker && q.role !== ROLE.GK && !stays(q));
  const theirs = line(1 - team).length, i = line(p.team).indexOf(p);
  // Every other place is for the side taking it.
  const place = p.team === team ? i + Math.floor((theirs - line(team).length) / 2) + 0.5 : i;
  const z = clamp((place - (theirs - 1) / 2) * 4, 1 - HALF_W, HALF_W - 1);
  return out.set(gx + away * (BOX_DEPTH + (Math.abs(z) < CIRCLE_R ? CIRCLE_R * 0.52 : 1.5)), 0, z);
}

/** A corner for a penalty: the open side if the keeper leaves one, else either. Now and then straight down the middle. */
function penaltyAim(m, team) {
  const gk = m.teams[1 - team.id].players[0], side = Math.abs(gk.pos.z) > 0.5 ? -Math.sign(gk.pos.z) : m.rng() < 0.5 ? -1 : 1;
  const wide = m.rng() < 0.12 ? 0.3 : GOAL_W / 2 - 0.35 - m.rng() * 0.9;
  return new V3(team.attackDir * HALF_L, 0.25 + m.rng() * 1.4, side * wide);
}
/** The shoot-out and keeper practice, while a kick is on its way: the keeper goes for it, and everybody else watches. */
export function standBy(m, team, dt) {
  for (const p of team.players) {
    if (p.isHuman) continue;
    if (p.role === ROLE.GK && team.attackDir !== (m.shootout || m.keeping).end) { keeperThink(m, team, p, dt); continue; }
    p.input.move.set(0, 0, 0); p.input.sprint = false; p.input.faceYaw = faceToward(p, m.ball.pos.x, m.ball.pos.z);
  }
}

// How long a computer player takes over it, once the ball is down (seconds).
const TAKE = { kickoff: 1, throw: 2, corner: 3.2, freekick: 3.2, goalkick: 3, penalty: 3 };
function restartThink(m, team, dt) {
  const r = m.restart;
  const b = m.ball;
  const dir = team.attackDir;
  for (const p of team.players) {
    if (p.isHuman) continue;
    if (p === r.taker) {
      p.input.move.set(0, 0, 0);
      p.input.faceYaw = null;
      if (m.state === 'dead') { moveTo(p, r.at.x, r.at.z, { arrive: 1.5, rest: 1 }); continue; } // walks over to where it will be
      if (r.type === 'penalty') {
        // They make up their mind a moment before, and it shows: the body turns to that corner and leans the other way. A good one shows it later.
        r.wait ||= TAKE.penalty + m.rng() * 1.2;
        if (m.stateTime < r.wait - 0.3 - m.diff.react) continue;
        r.aim ||= penaltyAim(m, team);
        const far = HALF_L - r.at.x * dir, mid = Math.atan2(-r.at.z, far), off = clamp((Math.atan2(r.aim.z - r.at.z, far) - mid) * 2.2, -1, 1); // in keeper practice it can lie anywhere
        p.input.faceYaw = Math.atan2(Math.sin(mid + off), dir * Math.cos(mid + off));
        p.input.move.set(0, 0, -Math.sign(off) * 0.2);
        if (m.stateTime >= r.wait) m.kick(p, { kind: 'shot', power: r.power || 0.62, curl: r.curl || 0, target: r.aim });
        if (m.restart !== r) return;
        continue;
      }
      if (m.stateTime < TAKE[r.type]) continue;
      if (r.type === 'goalkick' && !m.cage && m.stateTime < 6 && m.opponents(team.id).some((q) => Math.abs(q.pos.x + dir * HALF_L) < BOX_DEPTH && Math.abs(q.pos.z) < BOX_W / 2)) continue; // wait for the box to empty
      // Execute
      if (r.type === 'kickoff') {
        const mate = team.players.find((q) => q !== p && q.index === 6) || team.players.find((q) => q !== p && q.role !== ROLE.GK);
        m.kick(p, { kind: 'pass', power: 0.4, target: mate.pos.clone(), receiver: mate });
      } else if (r.type === 'corner') {
        const inBox = team.players.filter((q) => q !== p && q.pos.x * dir > HALF_L - BOX_DEPTH);
        const rcv = inBox.length ? inBox[Math.floor(m.rng() * inBox.length)] : null;
        const tgt = rcv ? rcv.pos.clone() : new V3(dir * (HALF_L - PEN_SPOT), 0, 0);
        m.kick(p, { kind: 'lob', power: 0.6, target: tgt, receiver: rcv, curl: -Math.sign(r.at.z) * dir * 0.6 });
      } else if (r.type === 'freekick' && !m.cage && Math.hypot(dir * HALF_L - r.at.x, r.at.z) < 28) {
        const t = shotTarget(m, team, p); t.y = 1.6 + m.rng() * 0.6;
        m.kick(p, { kind: 'shot', power: 0.78, target: t, curl: (r.at.z > 0 ? 1 : -1) * dir * 0.8 });
      } else if (r.type === 'goalkick' && goesLong(m, team, p)) m.kick(p, longBall(m, team, p));
      else {
        const opt = bestPass(m, p, team);
        if (opt) m.kick(p, { kind: r.type === 'throw' ? 'throw' : opt.kind, power: 0.5, target: opt.mate.pos.clone(), receiver: opt.mate });
        else m.kick(p, { kind: 'lob', power: 0.8, target: new V3(b.pos.x + dir * 25, 0, b.pos.z * 0.5) });
      }
      if (m.restart !== r) return; // taken: it is open play again
      continue;
    }
    if (r.type === 'penalty') { // everyone waits, the keeper on the line
      if (penaltySpot(m, p, tmp)) moveTo(p, tmp.x, tmp.z, { arrive: 1, rest: 1, face: faceToward(p, b.pos.x, b.pos.z) });
      else { p.input.move.set(0, 0, 0); p.input.sprint = false; p.input.faceYaw = faceToward(p, b.pos.x, b.pos.z); }
      continue;
    }
    if (p.role === ROLE.GK) { keeperThink(m, team, p, dt); continue; }
    const attacking = r.team === team.id;
    formationTarget(m, team, p, attacking, tmp);
    if (r.type === 'corner' || (r.type === 'freekick' && Math.abs(r.at.x - dir * HALF_L) < 30 && attacking)) {
      // Crowd the box
      const gx = (attacking ? dir : -dir) * HALF_L;
      if (p.role !== ROLE.DEF || !attacking || p.index === 2 || p.index === 3) {
        tmp.x = gx - Math.sign(gx) * (5 + (p.index % 4) * 2.5);
        tmp.z = ((p.index * 7) % 11 - 5) * 1.6;
      }
    }
    if (r.type === 'freekick' && !attacking && !m.cage) giveRoom(m, team, p, tmp);
    if (r.type === 'goalkick' && !attacking && !m.cage) { // out of their box, back into shape and spread across the pitch
      const x = Math.min(tmp.x * dir, HALF_L - BOX_DEPTH - 6 - (p.index % 3) * 5);
      moveTo(p, x * dir, clamp(p.home.z * dir, -HALF_W + 3, HALF_W - 3), { sprint: true, arrive: 2, face: p.pos.x * dir > x + 4 ? null : faceToward(p, b.pos.x, b.pos.z) });
      continue;
    }
    if (r.type === 'kickoff') {
      const slotX = Math.min(p.home.x * 0.95, -1.5);
      tmp.set(slotX * dir, 0, p.home.z * dir);
    }
    moveTo(p, tmp.x, tmp.z, { arrive: 2, face: faceToward(p, b.pos.x, b.pos.z) });
  }
}

/**
 * Nobody stands and watches: every couple of seconds everyone looks for a
 * better spot near `out`, where they belong. With the ball that is open grass
 * a pass can reach; without it, a few steps across and back.
 */
function roam(m, team, p, ours, line, dt, out) {
  const ai = p.ai, dir = team.attackDir, b = m.ball.pos;
  ai.roamFor = (ai.roamFor ?? m.rng() * 2) - dt;
  if (ai.roamFor <= 0 || ai.roamOurs !== ours) {
    ai.roamFor = 1.2 + m.rng() * 1.8; ai.roamOurs = ours;
    const far = (ours ? (p.role === ROLE.DEF ? 5 : 9) : 3.5) * K, foes = m.opponents(team.id);
    let best = -1e9;
    for (let i = 0; i < 6; i++) {
      const a = m.rng() * Math.PI * 2, r = far * (0.4 + 0.6 * m.rng()), dx = Math.cos(a) * r, dz = Math.sin(a) * r, x = out.x + dx, z = out.z + dz;
      let score = m.rng();
      if (ours) {
        let room = 9, lane = 3;
        for (const o of foes) { room = Math.min(room, Math.hypot(o.pos.x - x, o.pos.z - z)); lane = Math.min(lane, distToSegment(o.pos.x, o.pos.z, b.x, b.z, x, z)); }
        score += room * 0.5 + lane - (x * dir > line - 0.6 ? 6 : 0);
      }
      if (score > best) { best = score; ai.roamX = dx; ai.roamZ = dz; }
    }
  }
  out.x = clamp(out.x + ai.roamX, -HALF_L + 2, HALF_L - 2); out.z = clamp(out.z + ai.roamZ, -HALF_W + 1.5, HALF_W - 1.5);
}

/**
 * You are close to goal with a shot on: nobody of yours stands in the way of it,
 * or runs across. Moves `out` clear of everything between `from` and the posts,
 * on the side `p` is on already. True if `p` has to hurry out of there.
 */
function clearShot(p, from, dir, out) {
  const gap = HALF_L - from.x * dir;
  if (gap < 0.5 || Math.hypot(gap, from.z) > Math.max(30 * K, 15) || Math.abs(from.z) > gap * 1.6 + GOAL_W / 2) return false; // too far out, or no angle: a cross is more like it
  const lane = (x) => { const k = clamp((x * dir - from.x * dir) / gap, 0, 1); return { mid: from.z * (1 - k), half: GOAL_W / 2 * k + 1.8 }; };
  const here = lane(p.pos.x), there = lane(out.x), ahead = p.pos.x * dir > from.x * dir - 0.5;
  const off = p.pos.z - here.mid, side = Math.sign(off || out.z - there.mid || 1), inIt = ahead && Math.abs(off) < here.half;
  if (out.x * dir > from.x * dir - 0.5 && (out.z - there.mid) * side < there.half) {
    out.z = there.mid + side * there.half;
    if (inIt) out.x = p.pos.x; // straight out of it
  }
  return inIt;
}

export function thinkTeam(m, team, dt) {
  const b = m.ball;
  if (m.state === 'restart' || m.state === 'dead') { restartThink(m, team, dt); return; }
  if (m.state !== 'play') return;

  const owner = b.owner;
  const inPoss = owner && owner.team === team.id;
  const dir = team.attackDir;

  // You are holding Pressure: the team hunts the ball with you.
  // It carries on while they pass it around.
  const theirs = owner ? owner.team !== team.id && !owner.holding : m.lastOwnerTeam === 1 - team.id;
  let line = null; // of the last defender but one
  const rally = theirs && m.hunting(team.id);

  // You are running at our goal with nobody in their way: stopping you comes before marking.
  const toGoal = owner ? Math.hypot(owner.pos.x + dir * HALF_L, owner.pos.z) : 99;
  const danger = owner?.isHuman && !inPoss && !owner.holding && toGoal < 40 * K && owner.vel.x * dir < -3.5
    && !team.players.some((p) => p.role !== ROLE.GK && p.stun <= 0 && (owner.pos.x - p.pos.x) * dir > 0.5 && p.pos.distXZ(owner.pos) < 5);

  const shot = m.goingIn(team.id) ? b.pos : null; // our own shot, on its way in: leave it alone
  // Chase assignment
  let presser = null, cover = null, presser2 = null, goes = null; // goes: is this one called to press with you?
  if (!inPoss) {
    const ranked = [];
    for (const p of team.players) {
      if (p.role === ROLE.GK) continue;
      let t = owner ? (danger || rally ? cutOff(p, owner, -dir, tmp) : p.pos.distXZ(owner.pos) / 7) : (interceptPoint(m, p, tmp), p.pos.distXZ(tmp) / 7);
      if (rally && owner && (owner.pos.x - p.pos.x) * dir < -1) t += 1; // beaten already: rather somebody who is still in front
      ranked.push({ p, t });
    }
    ranked.sort((a, c) => a.t - c.t);
    const ai = ranked.filter((r) => !r.p.isHuman);
    const human = ranked.find((r) => r.p.isHuman);
    presser = ai[0] && (!human || ai[0].t < human.t + 0.6) ? ai[0].p : null;
    cover = presser ? ai[1]?.p : ai[0]?.p;
    const T = team.tactics;
    const ballL = b.pos.x * dir;
    if (rally) {
      // Two go with you, and keep going while it is passed around: one gets in
      // front of them, one closes the side you leave open. A third waits behind
      // those, in case they get through. In the cage only one goes.
      // Who that is depends on your position; anyone goes for a loose ball, or when they run free at our goal.
      const you = m.people.find((h) => h.team === team.id && h.isHuman && h.input.pressing);
      goes = owner && !danger ? calledBy(m, team, you) : () => true;
      const mates = ai.filter(({ p }) => goes(p));
      presser = mates[0]?.p; presser2 = m.cage || !owner ? null : mates[1]?.p; cover = mates[presser2 ? 2 : 1]?.p;
    } else if (owner && presser) {
      // How far up the pitch do we hunt the ball?
      const pressFrom = [-4, 18, 99][T.press] * K;
      if (ballL > pressFrom && presser.pos.distXZ(owner.pos) > 6) { cover = presser; presser = null; }
    }
    if (!rally && owner && T.press === 2 && presser) { presser2 = cover; cover = ai[2]?.p; }
    if (owner && owner.holding) presser = cover = presser2 = null; // give the keeper room
    if (!owner && !rally) cover = null; // loose ball: just the closest goes
    if (shot) presser = cover = presser2 = null;
  }
  team.chaser = owner ? null : presser;
  // Whoever you run or pass towards comes out to meet it. One of them, or two
  // at the higher levels, besides the one already on the ball, so the rest keep their shape.
  const stepping = new Map();
  if (theirs && !rally && (owner || m.lastKick?.player)?.isHuman && m.freeKick?.team !== 1 - team.id) {
    const near = [], reach = (8 * K + 3) * (0.35 + 0.65 * sense(m)); // sooner at the higher levels
    for (const p of team.players) {
      if (p.role === ROLE.GK || p.isHuman || p === presser || p === presser2 || p.stun > 0 || p.pos.distXZ(b.pos) > (owner ? reach : 30 * K)) continue;
      const at = new V3();
      if (owner) {
        if ((owner.pos.x - p.pos.x) * dir < 0.3) continue; // they are past already
        const t = cutOff(p, owner, -dir, at);
        if (t < 1.6) near.push({ p, at, t });
      } else {
        const t = interceptPoint(m, p, at), other = m.passTarget;
        if (t < 2 && (!other || other.team === team.id || t * 7 < other.pos.distXZ(at) + 2)) near.push({ p, at, t }); // there before the one it is meant for, or nearly
      }
    }
    near.sort((a, c) => a.t - c.t);
    for (const { p, at } of near.slice(0, owner && m.diff.decide < 0.2 ? 2 : 1)) stepping.set(p, at);
  }

  const taken = new Set(); // while you press: who is marked already
  const held = m.keeperWithBall, away = held && held.team !== team.id ? held : null;
  for (const p of team.players) {
    if (p.isHuman) continue;
    p.input.closeControl = false;
    p.ai.run = Math.max(0, p.ai.run - dt);
    p.watch = true;
    if (p.role === ROLE.GK) { keeperThink(m, team, p, dt); continue; }
    if (p === owner) { carrierThink(m, team, p, dt); continue; }
    if (m.freeKick && m.freeKick.team !== team.id && m.time - m.freeKick.time < REACT) { p.input.move.set(0, 0, 0); continue; }

    // Their keeper has it in hand: whoever is near turns and walks off, as at a free kick, and waits there.
    if (!away) p.ai.leaving = false;
    else if (p.ai.leaving ||= p.pos.distXZ(away.pos) < FK_DIST + 2 * K) {
      const far = FK_DIST + 4 * K, way = m.wayOut(away, p, tmp);
      const x = away.pos.x + way.x * far, z = clamp(away.pos.z + way.z * far, -HALF_W + 1, HALF_W - 1);
      moveTo(p, x, z, { arrive: 2, rest: 1, face: p.pos.distXZ(away.pos) > FK_DIST ? faceToward(p, b.pos.x, b.pos.z) : null });
      continue;
    }

    // Expected pass receiver goes to meet the ball.
    if (m.passTarget === p && !owner) {
      interceptPoint(m, p, tmp);
      moveTo(p, tmp.x, tmp.z, { sprint: true, arrive: 0.6 });
      if (b.pos.y > 1.3 && b.pos.distXZ(p.pos) < 1.2 && b.vel.y < 0 && p.onGround) p.jump();
      // first-time finish on a cross
      if (m.canReach(p) && b.pos.y > 0.3 && p.pos.x * dir > HALF_L - BOX_DEPTH) {
        m.kick(p, { kind: 'shot', power: 0.7, target: shotTarget(m, team, p) });
      }
      continue;
    }

    if (rally && p === presser2) {
      // Never through their back: a step on our goal's side of them, and on the side nobody closes yet.
      const d = p.pos.distXZ(owner.pos);
      if (d < 3 || cutOff(p, owner, -dir, tmp) >= 3) tmp.set(owner.pos.x + owner.vel.x * 0.25, 0, owner.pos.z + owner.vel.z * 0.25);
      const gx = -dir * HALF_L - tmp.x, gl = Math.hypot(gx, tmp.z) || 1, ux = gx / gl, uz = -tmp.z / gl;
      const you = m.people.find((h) => h.team === team.id && h.input.pressing), other = you && you.pos.distXZ(owner.pos) < 8 ? you : presser;
      const side = uz * (owner.pos.x - other.pos.x) - ux * (owner.pos.z - other.pos.z); // which side of them the other one is on
      if (!p.ai.flank || Math.abs(side) > 0.6) p.ai.flank = side < 0 ? -1 : 1; // no hopping from one to the other
      const wide = d > 3 ? 1.6 : 0.6, off = d > 3 ? 1.4 : 0.4;
      moveTo(p, tmp.x + ux * off + uz * p.ai.flank * wide, tmp.z + uz * off - ux * p.ai.flank * wide, { sprint: d > 2, arrive: 0.5, face: d < 4 ? faceToward(p, b.pos.x, b.pos.z) : null });
      challenge(m, team, p, owner, dt);
      continue;
    }
    if (p === presser2 && owner) {
      // Second presser cuts off the easiest pass back / inside.
      const tx = owner.pos.x - dir * 4, tz = owner.pos.z * 0.6;
      moveTo(p, tx, tz, { sprint: true, arrive: 1, face: faceToward(p, b.pos.x, b.pos.z) });
      challenge(m, team, p, owner, dt);
      continue;
    }
    if (p === presser) {
      if (owner) {
        // Goal-side approach then tackle
        const gx = -dir * HALF_L;
        const ox = owner.pos.x + owner.vel.x * 0.25, oz = owner.pos.z + owner.vel.z * 0.25;
        const gdx = gx - ox, gdz = -oz; const gl = Math.hypot(gdx, gdz) || 1;
        const d = p.pos.distXZ(owner.pos);
        let tx = d > 2.2 ? ox + (gdx / gl) * 1.2 : ox, tz = d > 2.2 ? oz + (gdz / gl) * 1.2 : oz;
        if (d > 3 && (danger || rally || (owner.isHuman && owner.vel.lenXZ() > 3)) && cutOff(p, owner, -dir, tmp) < 3) { tx = tmp.x + (gdx / gl) * 0.8; tz = tmp.z + (gdz / gl) * 0.8; } // to where they are heading
        moveTo(p, tx, tz, { sprint: d > 1.4, arrive: 0.2, face: d < 4 ? faceToward(p, b.pos.x, b.pos.z) : null });
        challenge(m, team, p, owner, dt);
      } else {
        interceptPoint(m, p, tmp);
        moveTo(p, tmp.x, tmp.z, { sprint: true, arrive: 0.4 });
        if (b.pos.y > 1.3 && b.pos.distXZ(p.pos) < 1.0 && p.onGround && b.vel.y < 0) p.jump();
        if (m.canReach(p) === 'head') {
          // Defensive header away / attacking header at goal
          const atk = p.pos.x * dir > HALF_L - BOX_DEPTH;
          m.kick(p, atk ? { kind: 'shot', power: 0.8, target: shotTarget(m, team, p) } : { kind: 'clear', power: 0.7, target: new V3(p.pos.x + dir * 20, 0, p.pos.z) });
        }
      }
      continue;
    }
    const meet = stepping.get(p);
    if (meet) { // straight at them, a step on the goal side, or into the way of the pass
      if (owner) {
        const gx = -dir * HALF_L - meet.x, gl = Math.hypot(gx, meet.z) || 1, off = p.pos.distXZ(owner.pos) > 2.2 ? 0.8 : 0;
        moveTo(p, meet.x + (gx / gl) * off, meet.z - (meet.z / gl) * off, { sprint: true, arrive: 0.3, face: p.pos.distXZ(owner.pos) < 3 ? faceToward(p, b.pos.x, b.pos.z) : null });
        challenge(m, team, p, owner, dt);
      } else moveTo(p, meet.x, meet.z, { sprint: true, arrive: 0.4 });
      continue;
    }
    if (owner && !inPoss && !owner.holding) challenge(m, team, p, owner, dt); // whoever he runs past
    if (p === cover) {
      const gx = -dir * HALF_L;
      const t = danger ? clamp(6 / toGoal, 0.15, 0.4) : 0.25; // in their way
      const tx = b.pos.x + (gx - b.pos.x) * t, tz = b.pos.z * (1 - t);
      moveTo(p, tx, tz, { sprint: p.pos.distXZ(tmp.set(tx, 0, tz)) > (danger ? 1.5 : 5), arrive: danger ? 0.5 : 1, face: p.pos.distXZ(tmp) < 2 ? faceToward(p, b.pos.x, b.pos.z) : null });
      continue;
    }

    // Off-ball
    line ??= offsideLineX(m, team);
    const T2 = team.tactics;
    const counterRun = T2.buildup === 'counter' && m.time - team.wonAt < 4 && p.role === ROLE.FWD;
    const runRate = 0.45 * (1 + T2.mentality * 0.4) * (T2.buildup === 'direct' ? 1.6 : 1) * (1 + 0.6 * sense(m));
    // A pass on its way to a teammate is still our ball: keep looking that way,
    // and finish a run that has started.
    const ours = inPoss || (!owner && m.passTarget?.team === team.id);
    if (inPoss && p.role !== ROLE.DEF && p.ai.run <= 0 && (counterRun || m.rng() < dt * runRate)) {
      p.ai.run = 3.5 + m.rng() * 2.5;
      const short = { possession: 0.7, balanced: 0.4, direct: 0.1, counter: 0.25 }[T2.buildup] - T2.mentality * 0.1;
      p.ai.runKind = !counterRun && m.rng() < short ? 'check' : 'behind';
    }
    if (!ours) p.ai.run = 0;
    formationTarget(m, team, p, inPoss || p.ai.run > 0, tmp);
    let mark = null;
    if (p.ai.run <= 0 && !rally && (ours || !owner?.isHuman || b.pos.distXZ(p.pos) > 28 * K)) roam(m, team, p, ours, line, dt, tmp); // no strolling about with you this close
    if (goes?.(p)) { tmp.x += (b.pos.x - tmp.x) * 0.25; tmp.z += (b.pos.z - tmp.z) * 0.25; } // up a bit, no swarm
    // Mark nearest attacker when defending in our half. While you press, everybody takes one, so there is nobody to pass to.
    if (!inPoss && (rally || p.role === ROLE.DEF)) {
      let md = (rally ? 14 : 9) * K;
      for (const o of m.opponents(team.id)) {
        const d = o.pos.distXZ(tmp);
        if (d < md && o !== owner && !(rally && (taken.has(o) || o.role === ROLE.GK))) { md = d; mark = o; }
      }
      if (rally && mark) taken.add(mark);
      if (rally && mark && p.role !== ROLE.DEF) { // in the way of the pass
        const d = mark.pos.distXZ(b.pos) || 1, off = Math.min(2.5, d / 3);
        tmp.set(mark.pos.x + ((b.pos.x - mark.pos.x) / d) * off, 0, mark.pos.z + ((b.pos.z - mark.pos.z) / d) * off);
      } else if (mark) {
        const gx = -dir * HALF_L;
        tmp.x = mark.pos.x + Math.sign(gx - mark.pos.x) * 1.5;
        tmp.z = mark.pos.z * 0.9;
      }
      if (danger && !mark) { // squeeze in between the ball and the goal
        const gx = -dir * HALF_L, k = 0.5, on = clamp((tmp.x - gx) / (owner.pos.x - gx || 1), 0.15, 0.75);
        tmp.x += (gx + (owner.pos.x - gx) * on - tmp.x) * k;
        tmp.z += (owner.pos.z * on - tmp.z) * k;
      }
    }
    if (owner && owner.holding && !inPoss) tmp.x = dir * Math.min(tmp.x * dir, HALF_L - BOX_DEPTH - 3 * K);
    const shooter = inPoss && owner.isHuman ? owner.pos : shot, blocking = shooter && clearShot(p, shooter, dir, tmp);
    const gap = p.pos.distXZ(tmp);
    const focus = ballFocus(m, team, p, ours);
    const checking = p.ai.run > 0 && p.ai.runKind === 'check', behind = p.ai.run > 0 && !checking;
    // Running in behind: eyes and body forward, with a glance over the shoulder.
    p.watch = checking || (!behind && focus >= 0.55);
    let face = null;
    if (checking ? gap < 6 : !behind && gap < (ours ? 4 : 1.5)) { // defending, turn and run there rather than step sideways
      const ahead = dir > 0 ? 0 : Math.PI, toBall = faceToward(p, b.pos.x, b.pos.z);
      face = checking ? toBall : ahead + angleDiff(ahead, toBall) * focus;
      if (mark) face = toBall + clamp(angleDiff(toBall, faceToward(p, mark.pos.x, mark.pos.z)) * 0.4, -0.6, 0.6); // ball and man
    }
    // Out of place: sprint until nearly there, sooner when they have the ball.
    p.ai.hurry = gap > (p.ai.hurry ? 2.5 : rally ? 3 : ours ? 5 : 8);
    moveTo(p, tmp.x, tmp.z, { sprint: p.ai.hurry || behind || blocking || (checking && gap > 4), arrive: 2, rest: 1, face });
  }
}
