// Fouls, cards and VAR. The referee sees most things right; close calls (the
// edge of the box, a red or not, a tight offside before a goal) can be wrong,
// and those are what the video referee looks at again. Not in the cage or in
// practice: street rules there.
import { V3, clamp, dirFromYaw } from './vec.js';
import { HALF_L, HALF_W, BOX_DEPTH, BOX_W, PEN_SPOT } from './constants.js';
import { ROLE } from './player.js';
import { sendOff } from './squad.js';
import { injure, impact } from './injuries.js';

const FEWEST = 7; // nobody else is sent off below this
export const VAR_TIME = 4.5; // seconds, unless the pictures are watched first
export const AFTER = 2.2; // from the verdict to the kick-off, as long as for a set piece (which has its own wait)

export const strict = (m) => !m.cage && !m.opts.practice;
const hasVar = (m) => strict(m) && m.opts.var;

/** What the foul deserves: 'red', 'yellow' or null. It depends on what you did, never on luck. */
function deserves(m, by, on, { slide, hadBall, hurt, rush }, inBox) {
  const dir = m.teams[on.team].attackDir;
  const f = dirFromYaw(on.yaw), dx = by.pos.x - on.pos.x, dz = by.pos.z - on.pos.z;
  const behind = f.x * dx + f.z * dz < -0.4 * Math.hypot(dx, dz);
  // Through on goal, nobody else back: a clear chance taken away.
  const toGoal = HALF_L - on.pos.x * dir;
  const through = hadBall && toGoal < 32 && Math.abs(on.pos.z) < 18
    && !m.teams[by.team].players.some((p) => p !== by && p.role !== ROLE.GK && p.pos.x * dir > on.pos.x * dir - 0.5 && Math.abs(p.pos.z - on.pos.z) < 12);
  if (hurt === 'injury') return slide && behind ? 'red' : 'yellow';
  if (through) return slide && behind && !inBox ? 'red' : 'yellow'; // taken out from behind
  if (hurt) return slide || behind ? 'yellow' : null;
  if (slide) return behind || rush > 14 ? 'yellow' : null;
  return behind && rush > 7 ? 'yellow' : null;
}

export function foul(m, by, on, how = {}) {
  if (m.state !== 'play') return;
  if (m.cage) { if (m.ball.owner === on) m.ball.owner = null; return; } // street rules: play on
  if (!m.opts.referee) { m.emit('whistle', {}); m.stats[by.team].fouls++; }
  how.rush = Math.hypot(by.vel.x - on.vel.x, by.vel.z - on.vel.z); // how fast they met
  how.hurt ??= injure(m, on, impact(by, on, how.slide));
  const at = on.pos.clone();
  at.z = clamp(at.z, -HALF_W + 0.5, HALF_W - 0.5);
  at.x = clamp(at.x, -HALF_L + 0.5, HALF_L - 0.5);
  const box = m.inOwnBox(by, at);
  const restart = () => {
    if (box) { const gx = m.goalX(by.team); m.award('penalty', on.team, new V3(gx - Math.sign(gx) * PEN_SPOT, 0, 0)); } else m.award('freekick', on.team, at);
  };
  // Going into the goalkeeper is a yellow card, always.
  const keeper = on.role === 'GK';
  let card = strict(m) ? deserves(m, by, on, how, box) || (keeper ? 'yellow' : null) : null;
  if (m.opts.referee) { m.incident = { kind: 'foul', time: m.time, by, on, at, box, card }; return; } // somebody else has the whistle: refCall
  // Already booked: one last warning, and then you're off.
  const warned = !keeper && card === 'yellow' && !how.hurt && by.yellow > 0 && !by.warned;
  if (warned) { card = null; by.warned = true; }
  // What the referee gives at first.
  let saidBox = box, saidCard = card, tight = false;
  if (hasVar(m)) {
    const inX = BOX_DEPTH - Math.abs(at.x - m.goalX(by.team)), inZ = BOX_W / 2 - Math.abs(at.z), edge = Math.min(inX, inZ);
    tight = Math.abs(edge) < 1.2;
    if (Math.abs(edge) < 0.5) saidBox = !box; // too close for the eye
    if (card === 'red' && !how.hurt) saidCard = 'yellow';
  }
  // A foul on the edge of the box is always checked for a penalty, and most of
  // those well inside it. Nobody hears "penalty" until that is settled.
  const boxCheck = (tight && (box || saidBox)) || (box && hasVar(m) && !!how.slide);
  m.emit('toast', { text: box && !boxCheck ? 'PENALTY!' : warned ? 'FOUL: LAST WARNING' : keeper ? 'FOUL ON THE KEEPER' : 'FOUL' });
  // A slide that took someone down gets a second look even when the first call was right.
  const redCheck = card === 'red' || saidCard === 'red' || (hasVar(m) && how.slide && !boxCheck && card === 'yellow');
  if (!hasVar(m) || !(boxCheck || redCheck)) { book(m, by, card); restart(); return; }
  const said = [];
  if (boxCheck) said.push(box ? 'Penalty given' : 'No penalty: outside the box');
  // No card has been shown yet, so say what it is, not that it "stands".
  if (redCheck) said.push(card === 'red' ? 'Red card' : !card ? 'No card: just a foul' : boxCheck ? 'Yellow card' : 'Yellow card, not red');
  review(m, {
    text: boxCheck ? 'Possible penalty' : 'Possible red card', time: m.time, player: on, verdict: said.join(' · '), changed: box !== saidBox || card !== saidCard,
    finish() { book(m, by, card); restart(); },
  });
}

/**
 * In referee mode: you blew the whistle. said: 'foul', 'penalty' or 'offside'; card:
 * 'yellow', 'red' or null. It is given, right or wrong. Returns what it really was:
 * { truth: 'foul', 'penalty', 'offside' or 'none', needs: the card it deserved, by }.
 */
export function refCall(m, said, card) {
  const i = m.incident, clash = m.clash && m.time - m.clash.time < 5 ? m.clash : null, last = m.ball.owner || m.ball.lastTouch || m.players[0];
  const { by = null, on, at } = i || clash || { on: last, at: last.pos };
  const truth = !i ? 'none' : i.kind === 'offside' ? 'offside' : i.box ? 'penalty' : 'foul', spot = new V3(clamp(at.x, -HALF_L + 1, HALF_L - 1), 0, clamp(at.z, -HALF_W + 1, HALF_W - 1));
  if (m.state === 'goal') { // then it doesn't count
    const g = m.goals.pop(), scorer = g && m.teams[g.team].players.find((p) => p.squad === g.index);
    if (g) m.teams[g.team].score--;
    if (scorer) scorer.goals--;
    for (const p of m.players) p.celebrate = 0;
    m.emit('disallowed', { team: g?.team ?? on.team });
  }
  m.incident = m.clash = null;
  if (by && said !== 'offside') { m.stats[by.team].fouls++; book(m, by, card); }
  if (said === 'offside') m.award('freekick', 1 - (truth === 'offside' ? on : last).team, spot);
  else if (said === 'penalty') { const gx = m.goalX(1 - on.team); m.award('penalty', on.team, new V3(gx - Math.sign(gx) * PEN_SPOT, 0, 0)); } else m.award('freekick', on.team, spot);
  return { truth, needs: i?.card ?? null, by };
}

function book(m, p, card) {
  if (!card) return;
  const team = m.teams[p.team], second = card === 'yellow' && p.yellow > 0;
  const off = (card === 'red' || second) && team.players.length > FEWEST;
  m.cards.push({ team: p.team, color: off ? 'red' : 'yellow', name: p.name, minute: m.minute, when: m.minuteText });
  m.emit('card', { team: p.team, color: off ? 'red' : 'yellow', second: second && off, name: p.name, number: p.number, attrs: p.attrs, mine: p === m.human, friends: p === m.friend?.human });
  if (off) sendOff(m, p); else p.yellow = 1;
}

/** Play stands still while the pictures are looked at. */
function review(m, v) {
  m.state = 'var'; m.stateTime = 0; m.review = v;
  m.emit('var', { text: v.text, time: v.time, player: v.player, line: v.line });
}
export function endReview(m) {
  const v = m.review;
  if (v.said) { m.review = null; v.finish(); return; }
  m.emit('verdict', { text: v.verdict, changed: v.changed });
  if (v.wait) { v.said = true; m.stateTime = VAR_TIME - v.wait; return; }
  m.review = null;
  v.finish();
}

/** A pass just reached `p`, level with the last defender or nearly: is the flag missed? */
export function closeCall(m, p, near, flagged) {
  if (!near || !hasVar(m)) return false;
  if (flagged && near.over > 0.5) return false; // well seen: only the really close ones are missed
  if (near.over < -3) { m.onside = { ...near, team: p.team, player: p }; return false; } // clearly on
  if (!m.tight?.off) m.tight = { ...near, off: flagged, team: p.team, player: p };
  return flagged;
}

/** The flag is up and it was tight: look at the line before the free kick. */
export function offsideCheck(m, p, near, give) {
  if (!hasVar(m) || !near || near.over > 15) return false;
  review(m, { text: 'Possible offside', time: near.time, player: p, line: near.line, changed: false, verdict: 'Offside', finish: give });
  return true;
}

/**
 * Look at a goal again: after a tight offside on the way to it, a ball won with
 * a challenge from behind, or a pass in behind that was fine.
 */
export function goalReview(m, teamId, scorer) {
  const { tight, missed, onside } = m;
  m.tight = m.missed = m.onside = null;
  if (!hasVar(m)) return null;
  const recent = (t, s) => t && t.team === teamId && m.time - t.time <= s;
  const look = (text, t, wrong, verdict) => () => review(m, {
    text, time: t.time, player: t.player, line: t.line, changed: wrong, verdict, wait: wrong ? 0 : AFTER,
    finish() {
      if (!wrong) { if (m.golden) m.blowUp(); else m.setupKickoff(m.kickoffTeam); return; } // the golden goal: that was it
      m.teams[teamId].score--; m.goals.pop();
      if (scorer) scorer.goals--;
      for (const p of m.players) p.celebrate = 0;
      m.emit('disallowed', { team: teamId });
      m.award('freekick', 1 - teamId, new V3(t.at.x, 0, clamp(t.at.z, -HALF_W + 1, HALF_W - 1)));
    },
  });
  if (recent(tight, 15)) return look('Possible offside', tight, tight.off, tight.off ? 'No goal: offside' : 'Goal stands: onside');
  if (recent(missed, 12)) return look('Possible foul before the goal', missed, missed.foul, missed.foul ? 'No goal: foul in the build-up' : 'Goal stands: fair challenge');
  if (recent(onside, 15)) return look('Possible offside', onside, false, 'Goal stands: onside');
  return null;
}
