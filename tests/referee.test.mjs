// Cards, VAR and the bench.
import assert from 'node:assert/strict';
import { Match } from '../src/sim/match.js';
import { V3 } from '../src/sim/vec.js';
import { HALF_L, BOX_DEPTH } from '../src/sim/constants.js';
import { VAR_TIME, AFTER } from '../src/sim/referee.js';
import { injure, tend } from '../src/sim/injuries.js';
import { sendOff } from '../src/sim/squad.js';

const DT = 1 / 120;
const start = (opts = {}) => { const m = new Match({ humanTeam: 0, seed: 3, ...opts }); m.state = 'play'; m.restart = null; m.clock = 1; m.drainEvents(); return m; };
const run = (m, s) => { const seen = []; for (let i = 0; i < s / DT; i++) { m.update(DT); seen.push(...m.drainEvents()); } return seen; };
/** Fixed dice for the referee's decisions. */
const dice = (m, ...rolls) => { const rng = m.rng; m.rng = () => (rolls.length ? rolls.shift() : (m.rng = rng)()); };
const whole = (m, a, b) => { // sides are sound: a keeper first, no doubles, everyone accounted for
  assert.equal(m.teams[0].players.length, a); assert.equal(m.teams[1].players.length, b); assert.equal(m.players.length, a + b);
  for (const t of m.teams) {
    assert.equal(t.players[0].role, 'GK');
    assert.equal(t.players.filter((p) => p.role === 'GK').length, 1);
    assert.equal(new Set(t.players.map((p) => p.index)).size, t.players.length);
    const all = [...t.players, ...t.bench, ...t.off];
    assert.equal(new Set(all.map((p) => p.squad)).size, all.length, 'nobody is in two places');
  }
  assert.equal(m.players.filter((p) => p.isHuman).length, 1);
};

// Yellow, then a second one is a red: one player short, and play goes on.
{
  const m = start(), by = m.teams[1].players[6], on = m.teams[0].players[6];
  for (const p of [by, on]) p.pos.set(-10, 0, 0);
  dice(m, 0.1, 0.9, 0.9); m.foul(by, on, { slide: true });
  let e = m.drainEvents().filter((x) => x.type === 'card');
  assert.deepEqual(e.map((x) => [x.color, x.team]), [['yellow', 1]]); assert.equal(by.yellow, 1);
  m.state = 'play'; m.restart = null;
  dice(m, 0.1, 0.9, 0.9, 0.9); m.foul(by, on, { slide: true }); // 0.9: no last warning this time
  e = m.drainEvents().filter((x) => x.type === 'card');
  assert.ok(e[0].color === 'red' && e[0].second);
  whole(m, 11, 10); assert.ok(m.teams[1].off[0].red);
  run(m, 20); whole(m, 11, 10);
}

// Anyone can be sent off, the player you control and the keeper too.
for (let i = 0; i < 11; i++) for (const playerLock of [false, true]) {
  const m = start({ playerLock }), p = m.teams[0].players[i];
  if (p.role !== 'GK') m.setHuman(p);
  m.ball.owner = p;
  sendOff(m, p);
  whole(m, 10, 11); assert.notEqual(m.human.role, 'GK');
  assert.ok(m.teams[0].players.filter((q) => q.role === 'DEF').length === 4, 'the defence is filled first');
  m.setupKickoff(0); run(m, 1); m.setupKickoff(1); run(m, 12); whole(m, 10, 11);
}
{ // never below seven
  const m = start(), on = m.teams[0].players[5];
  for (let i = 0; i < 9; i++) {
    m.state = 'play'; const by = m.teams[1].players.at(-1); by.yellow = 1; by.pos.set(0, 0, 0); on.pos.set(0, 0, 0);
    dice(m, 0.1, 0.9, 0.9, 0.9); m.foul(by, on, { slide: true }); // 0.9: no last warning this time
  }
  assert.equal(m.teams[1].players.length, 7);
}

// VAR: a wrong first call is put right, after a look at the pictures.
{
  const make = () => {
    const m = start(), by = m.teams[1].players[2], on = m.teams[0].players[9], gx = m.goalX(1);
    for (const p of m.players) p.pos.x = -30 * Math.sign(gx);
    on.pos.set(gx - Math.sign(gx) * (BOX_DEPTH - 0.6), 0, 5); by.pos.copy(on.pos); // just inside
    return { m, by, on };
  };
  const a = make();
  dice(a.m, 0.9, 0.1); a.m.foul(a.by, a.on, { slide: true }); // 0.1: gives it outside
  assert.equal(a.m.state, 'var');
  let seen = run(a.m, VAR_TIME + 0.1);
  assert.equal(seen.find((e) => e.type === 'verdict').text, 'Penalty given');
  assert.equal(a.m.restart.type, 'penalty'); assert.equal(a.m.state, 'dead', 'the same wait as without VAR');
  const b = make();
  dice(b.m, 0.9, 0.9); b.m.foul(b.by, b.on, { slide: true });
  seen = run(b.m, VAR_TIME + 0.1);
  assert.equal(seen.find((e) => e.type === 'verdict').text, 'Penalty given');
  // Without VAR there is no wait and no mistake.
  const c = make(); c.m.opts.var = false; c.m.foul(c.by, c.on, { slide: true });
  assert.equal(c.m.restart.type, 'penalty');
}

// While a penalty is waited for: nobody else in the box, and the keeper stands still.
for (const team of [0, 1]) {
  const m = start(), gx = m.attackGoalX(team), taker = team === 0 ? m.human : m.teams[1].players[9];
  m.beginRestart('penalty', team, new V3(gx - Math.sign(gx) * 11, 0, 0), taker);
  const gk = m.teams[1 - team].players[0];
  for (let i = 0; i < 1.5 / DT; i++) {
    m.update(DT);
    assert.ok(gk.vel.lenXZ() < 0.05 && Math.abs(gk.pos.z) < 0.1, 'the keeper waits on the line');
    for (const p of m.players) if (p !== taker && p !== gk) assert.ok(Math.abs(p.pos.x - gx) > BOX_DEPTH, `${p.name} is in the box`);
  }
}

// An offside is checked before anyone says it is one; one by a mile is given at once.
for (const over of [0.8, 6, 18]) {
  const m = start(); m.opts.var = true; m.rng = () => 0.99;
  const fwd = m.teams[0].players[9]; m.ball.lastTouch = m.teams[0].players[6]; m.offsideFlags.add(fwd);
  m.nearLine = new Map([[fwd, { over, off: true, time: m.time, line: 10, at: fwd.pos.clone() }]]);
  assert.equal(m.checkOffside(fwd), true);
  const says = (seen) => seen.some((e) => e.type === 'toast' && e.text === 'OFFSIDE'), seen = m.drainEvents();
  assert.equal(says(seen), over > 15); assert.equal(seen.some((e) => e.type === 'var'), over < 15);
  if (over < 15) assert.ok(says(run(m, 12)), 'said once it is settled');
}
// A tight offside the flag missed: the goal is taken away. Onside: it stands.
for (const over of [0.8, -0.5]) {
  const m = start(), kicker = m.teams[0].players[6], fwd = m.teams[0].players[9];
  for (const p of m.teams[1].players) p.pos.x = p.role === 'GK' ? HALF_L - 1 : 20;
  for (const p of m.teams[0].players) p.pos.x = -5;
  kicker.pos.set(5, 0, 0); m.ball.reset(5.5, 0); m.ball.owner = kicker; m.lastOwnerTeam = 0;
  fwd.pos.set(20 + over, 0, 0);
  assert.ok(m.kick(kicker, { kind: 'pass', power: 0.5, target: fwd.pos.clone(), receiver: fwd }));
  dice(m, 0.1);
  assert.equal(m.checkOffside(fwd), false, 'play goes on');
  assert.equal(m.tight.off, over > 0.3);
  m.ball.lastTouch = fwd; m.scoreGoal(0);
  assert.equal(m.teams[0].score, 1); assert.equal(fwd.goals, 1);
  const seen = run(m, 1.7 + VAR_TIME + AFTER - 0.2);
  assert.ok(seen.some((e) => e.type === 'verdict')); assert.notEqual(m.state, 'restart', 'a moment to take it in, as at any set piece');
  seen.push(...run(m, 0.3));
  assert.ok(seen.some((e) => e.type === 'var' && e.line === 20));
  assert.equal(m.teams[0].score, over > 0.3 ? 0 : 1);
  assert.equal(m.goals.length, over > 0.3 ? 0 : 1); assert.equal(fwd.goals, over > 0.3 ? 0 : 1);
  assert.deepEqual([m.restart.type, m.restart.team], over > 0.3 ? ['freekick', 1] : ['kickoff', 1]);
}

// The bench.
{
  const m = start(), t = m.teams[0], [, a, b] = t.players, on = t.bench[1], names = [a.name, b.name], home = { ...a.home };
  assert.equal(t.bench.length, 7); whole(m, 11, 11);
  assert.equal(m.swapPlayers(0, a, b), null);
  assert.deepEqual([b.name, a.name], names); assert.deepEqual(a.home, home); // same slots, other people
  const off = a.name;
  assert.equal(m.swapPlayers(0, on, a), null); // either order
  assert.equal(a.name, on.name); assert.equal(t.subs, 4); assert.equal(t.off[0].name, off); whole(m, 11, 11);
  assert.ok(m.swapPlayers(0, a, t.off[0]), 'no way back');
  assert.ok(m.swapPlayers(0, t.bench[0], t.bench[1]), 'two from the bench');
  for (let i = 0; i < 4; i++) assert.equal(m.swapPlayers(0, t.players[3 + i], t.bench.at(-1)), null);
  assert.ok(m.swapPlayers(0, a, t.bench[0]), 'five are enough'); whole(m, 11, 11);
  const early = new Match({ humanTeam: 0, seed: 1 });
  early.swapPlayers(0, early.teams[0].players[5], early.teams[0].bench[3]);
  assert.equal(early.teams[0].subs, 5, 'free before kick-off'); assert.equal(early.teams[0].bench.length, 7);
  const cage = start({ arena: 'cage' });
  cage.swapPlayers(0, cage.teams[0].players[2], cage.teams[0].bench[0]);
  assert.equal(cage.teams[0].bench.length, 3, 'rolling changes in the cage');
}
for (const how of ['foul', 'hands']) for (let seed = 1; seed <= 12; seed++) { // into the keeper: always at least a yellow
  const m = start({ seed }), by = m.teams[0].players[9], gk = m.teams[1].players[0]; m.opts.var = false;
  if (how === 'foul') m.foul(by, gk, { hadBall: true });
  else { m.ball.owner = gk; gk.holding = true; m.ball.pos.copy(gk.pos); by.pos.copy(gk.pos); by.pos.x += 0.8; by.tackleCd = by.stun = by.slide = 0; m.tackle(by); }
  assert.equal(m.cards.length, 1, `${how} ${seed}`); assert.equal(m.restart.team, 1);
}
{ // street rules: play on, and nothing else comes of it
  const m = start({ arena: 'cage' }); m.foul(m.teams[1].players[2], m.teams[0].players[3], { slide: true, hadBall: true });
  assert.equal(m.state, 'play'); assert.equal(m.restart, null);
  assert.ok(!m.drainEvents().some((e) => ['card', 'injury', 'var', 'whistle', 'restart'].includes(e.type)));
}
// The full-time screen: who scored, from whom, and who was booked.
{
  const m = start(), [a, b] = [m.teams[0].players[6], m.teams[0].players[9]];
  m.touch(a); m.touch(b); m.scoreGoal(0);
  assert.deepEqual([m.goals[0].name, m.goals[0].assist], [b.name, a.name]);
  m.time += 1; m.played[1] = m.time; m.touch(m.teams[1].players[3]); m.scoreGoal(0); // an own goal: a defender had it, and put it in
  assert.deepEqual([m.goals[1].index, m.goals[1].name, m.goals[1].assist], [null, m.teams[1].players[3].name, null]);
  m.state = 'play'; m.opts.var = false; const by = m.teams[1].players[6], on = m.teams[0].players[6];
  for (const p of [by, on]) p.pos.set(-10, 0, 0);
  dice(m, 0.1); m.foul(by, on, { slide: true });
  assert.deepEqual(m.cards.map((c) => [c.team, c.color, c.name]), [[1, 'yellow', by.name]]); assert.equal(m.stats[1].fouls, 1);
}
// Free kicks: a small wall in front of goal, and nobody else crowding the ball.
for (const [x, z, wall] of [[30, 6, 3], [0, 10, 0], [-20, -12, 0]]) {
  const m = start(), at = new V3(x, 0, z);
  m.beginRestart('freekick', 0, at, m.human); run(m, 4);
  const d = m.teams[1].players.filter((p) => p.role !== 'GK').map((p) => p.pos.distXZ(at));
  assert.equal(d.filter((q) => q < 11).length, wall, `${wall} in the wall at ${x},${z}`);
}
console.log('referee ok');

// Injuries: slower until they are changed, the computer changes them itself, and a league match can be missed.
{
  const m = start({ injuries: true }), on = m.teams[1].players[9], { shot } = on.attrs, fast = () => { on.input.sprint = true; return on.maxSpeed(false); }, well = fast();
  for (const p of m.players) if (p !== on) p.pos.x = 0;
  m.opts.var = false;
  const by = m.teams[0].players[5]; by.vel.set(16, 0, 0); // how hard it was decides, never luck
  on.stamina = 0.5 * on.maxStamina; m.foul(by, on, { slide: true });
  assert.ok(m.drainEvents().some((e) => e.type === 'injury' && e.bad && e.team === 1));
  assert.equal(on.hurt, 'injury'); assert.ok(fast() < 0.7 * well); assert.equal(on.attrs.shot, shot / 2); assert.ok(Math.abs(on.breath - 0.5) < 1e-9);
  const { name } = on; run(m, 6); assert.equal(on.name, name, 'limps on for a while'); on.hurtFor = 0; m.state = 'play'; m.award('freekick', 0, new V3(0, 0, 0)); run(m, 1);
  assert.ok(m.teams[1].off.some((p) => p.name === name), 'taken off when play stops'); assert.equal(on.hurt, null); whole(m, 11, 11);
  // A knock goes away.
  const q = m.teams[0].players[4], { pass } = q.attrs;
  injure(m, q, 0.5); assert.equal(q.hurt, null); injure(m, q, 0.85); injure(m, q, 0.85); assert.equal(q.hurt, 'knock'); assert.equal(q.attrs.pass, pass / 2); for (let i = 0; i < 39 / DT; i++) { q.step(DT, false); tend(m, DT); } assert.equal(q.hurt, 'knock'); for (let i = 0; i < 30 / DT; i++) { q.step(DT, false); tend(m, DT); } assert.equal(q.hurt, null); assert.equal(q.attrs.pass, pass); assert.ok(m.drainEvents().some((e) => e.type === 'medic'));
  for (const opts of [{ injuries: false }, { arena: 'cage' }]) { const c = start(opts), p = c.teams[0].players[3]; injure(c, p, 1); assert.equal(p.hurt, null); }
  start();
  const l = new Match({ humanTeam: 0, seed: 3, out: [9, 0], banned: [12] }), t = l.teams[0]; // the striker, the keeper and one on the bench
  whole(l, 11, 11); assert.equal(t.bench.length, 4); assert.equal(t.players[0].natural, 'GK');
  assert.deepEqual(t.off.map((p) => p.squad).sort((a, b) => a - b), [0, 9, 12]); assert.equal(t.off.find((p) => p.red)?.squad, 12); assert.ok(!t.players.some((p) => [0, 9, 12].includes(p.squad)));
}
// Penalties and free kicks in range are yours to take, however you switch players.
for (const opts of [{ autoSwitch: true }, {}, { playerLock: true, position: 'CB' }]) for (const type of ['penalty', 'freekick']) {
  const m = start(opts), gx = m.attackGoalX(0); m.human.pos.set(-gx * 0.6, 0, 20);
  m.award(type, 0, new V3(gx - Math.sign(gx) * (type === 'penalty' ? 11 : 24), 0, type === 'penalty' ? 0 : 6)); run(m, 4);
  assert.equal(m.restart?.type, type); assert.ok(m.restart.taker.isHuman, `${type} ${JSON.stringify(opts)}`);
}
{ // hurting someone brings a card far more often
  const cards = (speed) => { let n = 0; for (let seed = 1; seed <= 60; seed++) {
    const m = start({ injuries: true, var: false, seed }), by = m.teams[1].players[5], on = m.teams[0].players[6];
    on.pos.set(0, 0, 0); by.pos.set(0.5, 0, 0.8); by.vel.set(0, 0, speed);
    m.foul(by, on, {}); if (by.yellow || by.sentOff || m.drainEvents().some((e) => e.type === 'card')) n++;
  } return n; };
  const calm = cards(5), hurt = cards(18);
  assert.ok(hurt > 45 && calm < 15, `cards in 60 fouls: ${calm} when fine, ${hurt} when hurt`);
}
