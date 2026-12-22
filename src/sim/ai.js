import { V3, clamp, angleDiff } from './vec.js';
import { ROLE } from './player.js';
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
export function ballFocus(m, team, p, ours) {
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
function interceptPoint(m, p, out) {
  const speed = 7.2;
  for (let t = 0; t <= 3; t += 0.15) {
    m.predictBall(t, out);
    const d = Math.hypot(out.x - p.pos.x, out.z - p.pos.z);
    if (d / speed <= t + 0.15) return t;
  }
  return 3;
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz || 1), 0, 1);
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

function offsideLineX(m, team) {
  if (m.cage || m.opts.practice) return HALF_L; // no offside
  const dir = team.attackDir;
  const opp = m.opponents(team.id).map((q) => q.pos.x * dir).sort((a, b) => b - a);
  return Math.max(opp[1], 0); // in local coordinates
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
  const early = p.ai.run > 0 && p.ai.runKind !== 'check' ? 0.9 + 0.9 * Math.sin(m.time * 1.7 + p.index * 2.1) : 0;
  if (inPoss) x = Math.min(x, Math.max(line - 0.6 + early, ballL - 1));
  x = clamp(x, -HALF_L + 4 * K, HALF_L - 5 * K);
  z = clamp(z, -HALF_W + 2, HALF_W - 2);
  return out.set(x * dir, 0, z);
}

function bestPass(m, p, team) {
  const dir = team.attackDir;
  const T = team.tactics;
  const countering = T.buildup === 'counter' && m.time - team.wonAt < 6;
  const gainW = T.buildup === 'possession' ? 0.035 : T.buildup === 'direct' ? 0.12 : countering ? 0.15 : 0.07;
  const lobPenalty = T.buildup === 'possession' ? 2.2 : T.buildup === 'direct' || countering ? 0 : 0.8;
  const maxD = T.buildup === 'possession' ? 30 : T.buildup === 'direct' ? 55 : 42;
  const distW = T.buildup === 'possession' ? 0.06 : 0.015;
  const opps = m.opponents(team.id);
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
    let score = gain * gainW + Math.min(open, 9) * 0.28 - d * distW;
    if (lane < 1.4 + d * 0.04) {
      if (d < 16 || m.cage) continue;
      kind = 'lob';
      score -= lobPenalty;
    }
    if (mate.role === ROLE.GK) score -= 2.5;
    if (Math.abs(tx) > HALF_L - 1 || Math.abs(tz) > HALF_W - 1) continue;
    if (m.offsideFlags && (mate.pos.x * dir > offsideLineX(m, team) + 0.2 && mate.pos.x * dir > p.pos.x * dir)) continue;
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
  const z = side * (GOAL_W / 2 - 0.35 - m.rng() * 0.5);
  const y = 0.25 + m.rng() * 1.7;
  return new V3(gx, y, z);
}

function carrierThink(m, team, p, dt) {
  const dir = team.attackDir;
  const gx = dir * HALF_L;
  const distGoal = Math.hypot(gx - p.pos.x, p.pos.z);
  const pressure = nearestOpp(m, p);
  const ai = p.ai;

  ai.decide -= dt * (pressure.d < 2.5 ? 1.6 : 1); // someone is on them: be quick about it
  if (ai.decide <= 0) {
    ai.decide = m.diff.decide * (0.7 + m.rng() * 0.6);
    // Shooting
    const angleOk = Math.abs(p.pos.z) < distGoal * 0.9;
    let blockers = 0;
    for (const o of m.opponents(team.id)) {
      if (o.role === ROLE.GK) continue;
      if (distToSegment(o.pos.x, o.pos.z, p.pos.x, p.pos.z, gx, 0) < 1.2 && (o.pos.x - p.pos.x) * dir > 0) blockers++;
    }
    const T = team.tactics;
    const range = (28 + T.mentality * 2) * SHOOT_SCALE;
    const clear = !m.cage || blockers === 0 || m.rng() < 0.15; // small court: wait for a gap
    if (angleOk && clear && (distGoal < 19 * SHOOT_SCALE || (distGoal < 28 * SHOOT_SCALE && blockers < 2 && m.rng() < 0.9) || (distGoal < range + 2 && blockers === 0 && m.rng() < 0.85) || (distGoal < range + 5 * SHOOT_SCALE && m.rng() < 0.05 + T.mentality * 0.03))) {
      const target = shotTarget(m, team, p);
      const power = clamp(0.7 + distGoal / 45 + m.rng() * 0.15, 0.7, 0.96);
      const curl = Math.abs(p.pos.z) > 6 ? -Math.sign(p.pos.z) * dir * (m.rng() * 0.6) : 0;
      if (m.kick(p, { kind: 'shot', power, target, curl })) return;
    }
    // Clearance in own third under pressure
    const localX = p.pos.x * dir;
    if (localX < -32 * K && pressure.d < 3 && p.role !== ROLE.FWD) {
      const target = new V3(dir * 10, 0, Math.sign(p.pos.z || 1) * 20);
      if (m.kick(p, { kind: 'clear', power: 1, target })) return;
    }
    // Passing
    const option = bestPass(m, p, team);
    const humanCalling = m.passRequest && m.passRequest.player.team === team.id && m.passRequest.player !== p && m.time - m.passRequest.time < 2.5;
    if (humanCalling) {
      const h = m.passRequest.player;
      const d = h.pos.distXZ(p.pos);
      const kind = d > 26 ? 'lob' : 'pass';
      m.passRequest = null;
      if (m.kick(p, { kind, power: clamp(d / 40, 0.3, 0.8), target: h.pos.clone(), receiver: h })) return;
    }
    const patient = T.buildup === 'possession';
    const wantPass = option && (
      (pressure.d < (patient ? 3.5 : 2.6) && option.score > -0.5) ||
      (option.score > 2.4 && m.rng() < 0.35) ||
      (m.rng() < (patient ? 0.22 : 0.08) && option.score > 0.5)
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
    let vx = (gx - p.pos.x), vz = (0 - p.pos.z) * 0.5;
    const vl = Math.hypot(vx, vz); vx /= vl; vz /= vl;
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

/**
 * Go for the ball at someone's feet: hard and often from the front or the side,
 * less so from behind, and careful once booked. Just out of reach, sometimes a slide.
 */
function challenge(m, team, p, owner, dt) {
  if (p.tackleCd > 0 || p.stun > 0 || p.slide > 0) return;
  const d = p.pos.distXZ(m.ball.pos), dx = p.pos.x - owner.pos.x, dz = p.pos.z - owner.pos.z;
  if (d > 2.6) return;
  const behind = Math.cos(owner.yaw) * dx + Math.sin(owner.yaw) * dz < -0.4 * Math.hypot(dx, dz);
  const keen = dt * (1 + team.tactics.press * 0.5) / m.diff.decide * (behind ? (p.yellow ? 0.15 : 0.7) : 1.4);
  if (d <= 1.55) { if (m.rng() < keen) m.tackle(p); return; }
  const facing = Math.cos(p.yaw) * (m.ball.pos.x - p.pos.x) + Math.sin(p.yaw) * (m.ball.pos.z - p.pos.z) > 0.9 * d;
  if (!m.cage && !behind && facing && !p.yellow && p.vel.lenXZ() > 5 && m.rng() < keen * 0.12) m.slideTackle(p);
}

function keeperThink(m, team, gk, dt) {
  const b = m.ball;
  const dir = team.attackDir;
  const gx = -dir * HALF_L;
  gk.input.closeControl = false;
  gk.input.faceYaw = null;

  if (gk.holding || b.owner === gk) {
    gk.input.move.set(dir * 0.3, 0, 0);
    gk.input.faceYaw = dir > 0 ? 0 : Math.PI;
    if (gk.holding && gk.ai.hold < 1.2) return;
    // Give it to someone with room, or wait a moment for one. With the ball at our feet there is no waiting.
    const opt = bestPass(m, gk, team), near = opt && opt.mate.pos.distXZ(gk.pos) < 35;
    if (near && opt.kind === 'pass' && opt.lane > 3 && opt.open > 4) m.kick(gk, { kind: 'pass', power: 0.6, target: opt.mate.pos.clone(), receiver: opt.mate });
    else if (near && opt.open > 7) m.kick(gk, { kind: 'lob', power: 0.6, target: opt.mate.pos.clone(), receiver: opt.mate });
    else if (!gk.holding || gk.ai.hold > 2.6) m.kick(gk, { kind: 'clear', power: 1, target: new V3(dir * 5, 0, (m.rng() - 0.5) * 40) });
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
    if (t > 0 && t < 1.8 && m.time - m.lastKick.time > Math.max(0.13, m.diff.react * ((m.time - m.takenAt < 1.5 ? 1.3 : 1.02) - gk.attrs.keeper * 0.5))) { // a penalty is harder to read
      const pr = m.predictBall(Math.max(0, t - 0.05), tmp);
      if (Math.abs(pr.z) < GOAL_W / 2 + 0.6 && pr.y < 3) {
        // Where along our line will it be when it reaches the keeper's x?
        const tk = clamp((gk.pos.x - b.pos.x) / b.vel.x, 0, 2);
        const at = m.predictBall(tk, tmp2);
        const lateral = Math.abs(at.z - gk.pos.z);
        if (lateral > 0.8 && tk < 0.55 && gk.onGround) { // any sooner and the leap is over before the ball comes
          // Dive!
          const leap = 7 + 1.9 * gk.attrs.keeper;
          gk.diveDir.set((at.x - gk.pos.x) * 0.5, 0, clamp((at.z - gk.pos.z) / Math.max(tk, 0.25), -leap, leap));
          gk.dive = 0.85;
          gk.jumpV = clamp(at.y * 2.2, 0.5, 4.5);
          gk.input.move.set(0, 0, 0);
          m.emit('dive', { player: gk });
          return;
        }
        // Straight across, rather than back to the line: that is the shortest way.
        moveTo(gk, gk.pos.x, clamp(at.z, -GOAL_W / 2, GOAL_W / 2), { sprint: true, arrive: 0.4, rest: 0.15, face: faceToward(gk, b.pos.x, b.pos.z) });
        if (at.y > 2.0 && lateral < 0.9 && gk.onGround && tk < 0.4) gk.jump();
        return;
      }
    }
  }

  // Come out for a loose ball, but only to get there first: in the box with
  // the hands, and beyond it to sweep up a long ball behind the defence.
  const ballInBox = Math.abs(b.pos.x - gx) < BOX_DEPTH && Math.abs(b.pos.z) < BOX_W / 2;
  if (!b.owner && m.state === 'play' && Math.hypot(b.pos.x - gx, b.pos.z) < 35 && b.vel.lenXZ() < 16) {
    const mine = interceptPoint(m, gk, tmp), depth = Math.abs(tmp.x - gx), hands = depth < BOX_DEPTH - 0.5 && Math.abs(tmp.z) < BOX_W / 2 - 0.5;
    const first = (list) => list.reduce((s, p) => (p === gk || p.stun > 0 ? s : Math.min(s, interceptPoint(m, p, tmp2))), 9);
    const theirs = first(m.opponents(team.id)), ours = first(team.players);
    const go = hands && ballInBox ? mine < theirs + (tmp.y > 1.3 ? 0.3 : 0) && !(ours < mine - 0.3 && ours < theirs - 0.8)
      : !m.cage && depth < 24 && mine < theirs - 0.8 && mine < ours - 0.3;
    if (go && mine < 3) { moveTo(gk, tmp.x, tmp.z, { sprint: true, arrive: 0.5 }); return; }
  }
  // Close down a striker through on goal, less so with a defender on them.
  if (b.owner && b.owner.team !== team.id && ballInBox && Math.hypot(b.pos.x - gx, b.pos.z) < 16) {
    const t = team.players.some((p) => p !== gk && p.stun <= 0 && p.pos.distXZ(b.pos) < 1.6) ? 0.4 : 0.6;
    moveTo(gk, gx + (b.pos.x - gx) * t, b.pos.z * t, { sprint: true, arrive: 0.6, face: faceToward(gk, b.pos.x, b.pos.z) });
    if (gk.pos.distXZ(b.pos) < 1.6 && m.rng() < dt * (3 + 6 * gk.attrs.keeper)) m.tackle(gk);
    return;
  }
  // Positioning: on the line between ball and goal centre.
  const bx = b.pos.x - gx, bz = b.pos.z;
  const bd = Math.hypot(bx, bz) || 1;
  const out = clamp(0.7 + bd * 0.115, 0.7, m.cage ? 2.2 : bd > 45 ? 14 : 5.5);
  let tx = gx + (bx / bd) * out, tz = (bz / bd) * out;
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
  if (p.role === ROLE.GK) return null;
  const { team, taker } = m.restart, gx = m.attackGoalX(team), away = -Math.sign(gx);
  const stays = (q) => q.team === team && q.role === ROLE.DEF;
  if (stays(p)) return out.set(-away * 4 * K, 0, p.home.z * 0.7 * m.teams[team].attackDir);
  const line = (id) => m.teams[id].players.filter((q) => q !== taker && q.role !== ROLE.GK && !stays(q));
  const theirs = line(1 - team).length, i = line(p.team).indexOf(p);
  // Every other place is for the side taking it.
  const place = p.team === team ? i + Math.floor((theirs - line(team).length) / 2) + 0.5 : i;
  const z = clamp((place - (theirs - 1) / 2) * 4, 1 - HALF_W, HALF_W - 1);
  return out.set(gx + away * (BOX_DEPTH + (Math.abs(z) < CIRCLE_R ? CIRCLE_R * 0.52 : 1.5)), 0, z);
}

// How long a computer player takes over it, once the ball is down (seconds).
const TAKE = { kickoff: 1, throw: 2, corner: 3.2, freekick: 3.2, goalkick: 3, penalty: 3.4 };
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
      if (m.stateTime < TAKE[r.type]) continue;
      if (r.type === 'goalkick' && !m.cage && m.stateTime < 6 && m.opponents(team.id).some((q) => Math.abs(q.pos.x + dir * HALF_L) < BOX_DEPTH && Math.abs(q.pos.z) < BOX_W / 2)) continue; // wait for the box to empty
      // Execute
      if (r.type === 'penalty') {
        const t = shotTarget(m, team, p); t.y = 0.3 + m.rng() * 1.2;
        m.kick(p, { kind: 'shot', power: 0.75, target: t });
      } else if (r.type === 'kickoff') {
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
      } else {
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
  const rally = theirs && m.human?.team === team.id && m.human.input.pressing;

  // Chase assignment
  let presser = null, cover = null, presser2 = null;
  if (!inPoss) {
    const ranked = [];
    for (const p of team.players) {
      if (p.role === ROLE.GK) continue;
      const t = owner ? p.pos.distXZ(owner.pos) / 7 : (interceptPoint(m, p, tmp), p.pos.distXZ(tmp) / 7);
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
      // The three nearest go, and keep going while it is passed around: one goal
      // side, one from the other side, one across the easy pass.
      presser = ai[0]?.p; presser2 = ai[1]?.p; cover = ai[2]?.p;
    } else if (owner && presser) {
      // How far up the pitch do we hunt the ball?
      const pressFrom = [-4, 18, 99][T.press] * K;
      if (ballL > pressFrom && presser.pos.distXZ(owner.pos) > 6) { cover = presser; presser = null; }
    }
    if (!rally && owner && T.press === 2 && presser) { presser2 = cover; cover = ai[2]?.p; }
    if (owner && owner.holding) presser = cover = presser2 = null; // give the keeper room
    if (!owner && !rally) cover = null; // loose ball: just the closest goes
  }

  for (const p of team.players) {
    if (p.isHuman) continue;
    p.input.closeControl = false;
    p.ai.run = Math.max(0, p.ai.run - dt);
    p.watch = true;
    if (p.role === ROLE.GK) { keeperThink(m, team, p, dt); continue; }
    if (p === owner) { carrierThink(m, team, p, dt); continue; }
    if (m.freeKick && m.freeKick.team !== team.id && m.time - m.freeKick.time < REACT) { p.input.move.set(0, 0, 0); continue; }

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

    if (rally && (p === presser2 || p === cover)) {
      if (owner) {
        // Close right in; the third stands off a little, on the way back to their goal.
        const off = p === cover ? 3 : p.pos.distXZ(owner.pos) > 3 ? 1 : 0.6;
        tmp.set(owner.pos.x + owner.vel.x * 0.25 + dir * off, 0, owner.pos.z + owner.vel.z * 0.25 - Math.sign(owner.pos.z) * (p === cover ? 2 : 0));
      } else interceptPoint(m, p, tmp);
      const d = p.pos.distXZ(tmp);
      moveTo(p, tmp.x, tmp.z, { sprint: d > 2.5, arrive: 0.6, face: d < 4 ? faceToward(p, b.pos.x, b.pos.z) : null });
      if (owner) challenge(m, team, p, owner, dt);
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
        const tx = d > 2.2 ? ox + (gdx / gl) * 1.2 : ox, tz = d > 2.2 ? oz + (gdz / gl) * 1.2 : oz;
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
    if (owner && !inPoss && !owner.holding) challenge(m, team, p, owner, dt); // whoever he runs past
    if (p === cover) {
      const gx = -dir * HALF_L;
      const t = 0.25;
      const tx = b.pos.x + (gx - b.pos.x) * t, tz = b.pos.z * (1 - t);
      moveTo(p, tx, tz, { sprint: p.pos.distXZ(tmp.set(tx, 0, tz)) > 5, arrive: 1, face: faceToward(p, b.pos.x, b.pos.z) });
      continue;
    }

    // Off-ball
    const T2 = team.tactics;
    const counterRun = T2.buildup === 'counter' && m.time - team.wonAt < 4 && p.role === ROLE.FWD;
    const runRate = 0.45 * (1 + T2.mentality * 0.4) * (T2.buildup === 'direct' ? 1.6 : 1);
    // A pass on its way to a teammate is still our ball: keep looking that way,
    // and finish a run that has started.
    const ours = inPoss || (!owner && m.passTarget?.team === team.id);
    if (inPoss && p.role !== ROLE.DEF && p.ai.run <= 0 && (counterRun || m.rng() < dt * runRate)) {
      p.ai.run = 2.5 + m.rng() * 2;
      const short = { possession: 0.7, balanced: 0.4, direct: 0.1, counter: 0.25 }[T2.buildup] - T2.mentality * 0.1;
      p.ai.runKind = !counterRun && m.rng() < short ? 'check' : 'behind';
    }
    if (!ours) p.ai.run = 0;
    formationTarget(m, team, p, inPoss || p.ai.run > 0, tmp);
    let mark = null;
    if (rally) { // squeeze up around the ball, the back line less so
      const k = p.role === ROLE.DEF ? 0.25 : 0.6;
      tmp.x += (b.pos.x - tmp.x) * k; tmp.z += (b.pos.z - tmp.z) * k;
    }
    // Mark nearest attacker when defending in our half
    if (!inPoss && p.role === ROLE.DEF) {
      let md = (rally ? 14 : 9) * K;
      for (const o of m.opponents(team.id)) {
        const d = o.pos.distXZ(tmp);
        if (d < md && o !== owner) { md = d; mark = o; }
      }
      if (mark) {
        const gx = -dir * HALF_L;
        tmp.x = mark.pos.x + Math.sign(gx - mark.pos.x) * 1.5;
        tmp.z = mark.pos.z * 0.9;
      }
    }
    if (owner && owner.holding && !inPoss) tmp.x = dir * Math.min(tmp.x * dir, HALF_L - BOX_DEPTH - 3 * K);
    const gap = p.pos.distXZ(tmp);
    const focus = ballFocus(m, team, p, ours);
    const checking = p.ai.run > 0 && p.ai.runKind === 'check', behind = p.ai.run > 0 && !checking;
    // Running in behind: eyes and body forward, with a glance over the shoulder.
    p.watch = checking || (!behind && focus >= 0.55);
    let face = null;
    if (checking ? gap < 6 : !behind && gap < 4) {
      const ahead = dir > 0 ? 0 : Math.PI, toBall = faceToward(p, b.pos.x, b.pos.z);
      face = checking ? toBall : ahead + angleDiff(ahead, toBall) * focus;
      if (mark) face = toBall + clamp(angleDiff(toBall, faceToward(p, mark.pos.x, mark.pos.z)) * 0.4, -0.6, 0.6); // ball and man
    }
    // Out of place: sprint until nearly there, sooner when they have the ball.
    p.ai.hurry = gap > (p.ai.hurry ? 2.5 : rally ? 3 : ours ? 5 : 8);
    moveTo(p, tmp.x, tmp.z, { sprint: p.ai.hurry || behind || (checking && gap > 4), arrive: 2, rest: 1, face });
  }
}
