// Cage football and practice mode.
import { Match } from '../src/sim/match.js';
import { HALF_L, HALF_W, GOAL_W, CAGE_H, setArena } from '../src/sim/constants.js';

let ok = true;
const check = (cond, msg) => { if (!cond) { console.error('FAIL', msg); ok = false; } };
const DT = 1 / 120;

// Cage: full matches, five a side, ball never leaves, never a throw-in.
let goals = 0;
for (const seed of [1, 2]) {
  const m = new Match({ arena: 'cage', halfSeconds: 150, humanTeam: null, seed });
  check(m.players.length === 10, 'cage should be 5v5');
  let escaped = 0, badRestart = 0;
  for (let n = 0; m.state !== 'fulltime' && n < 120 * 600; n++) {
    m.update(DT);
    const b = m.ball.pos;
    if (Math.abs(b.z) > HALF_W || b.y > CAGE_H || (Math.abs(b.x) > HALF_L && Math.abs(b.z) > GOAL_W / 2 + 0.2)) escaped++;
    for (const e of m.drainEvents()) if (e.type === 'restart' && ['throw', 'corner', 'goalkick'].includes(e.kind)) badRestart++;
    // A shove can push a player's centre a few centimetres into the fence for a tick.
    for (const p of m.players) if (Math.abs(p.pos.x) > HALF_L + 0.1 || Math.abs(p.pos.z) > HALF_W + 0.1) escaped++;
  }
  check(m.state === 'fulltime', 'cage match should finish');
  check(escaped === 0, `something left the cage ${escaped} times`);
  check(badRestart === 0, 'the ball cannot go out in the cage');
  goals += m.teams[0].score + m.teams[1].score;
  console.log(`cage seed ${seed}: ${m.teams.map((t) => t.score).join('-')}`);
}
check(goals > 0, 'no goals in the cage');

// Wall rebound
{
  const m = new Match({ arena: 'cage', humanTeam: 0, seed: 1 });
  const b = m.ball;
  b.reset(5, 9); b.vel.set(0, 0, 15);
  for (let i = 0; i < 60; i++) b.step(DT);
  check(b.vel.z < -5, 'ball should rebound off the cage');
}

// Practice: no clock, a new ball after it goes out, on demand, and after a goal.
for (const arena of ['full', 'cage']) for (const practice of ['keeper', 'defenders']) {
  const m = new Match({ arena, practice, humanTeam: 0, seed: 3, halfSeconds: 5 });
  const h = m.human;
  check(m.state === 'play' && m.ball.owner === h, 'practice should start with the ball at your feet');
  check(m.teams[1].players.length === (practice === 'keeper' ? 1 : arena === 'cage' ? 3 : 5), 'wrong practice opponents');
  for (let i = 0; i < 120 * 12; i++) m.update(DT);
  check(m.clock === 0 && m.state === 'play', 'practice should have no clock');
  m.ball.owner = null; m.ball.reset(0, 0);
  m.newBall();
  check(m.ball.owner === h && m.ball.pos.distXZ(h.pos) < 1.2, 'new ball should be at your feet');
  if (arena === 'full') {
    m.ball.owner = null; h.noTouch = 5;
    m.ball.pos.set(20, 0.11, HALF_W + 1); m.update(DT);
    check(m.state === 'play' && m.ball.pos.distXZ(h.pos) < 1.5, 'ball should come back after going out');
  }
  m.scoreGoal(0);
  for (let i = 0; i < 120 * 2 && m.state !== 'play'; i++) m.update(DT); // look at once: a defender may win it back
  check(m.state === 'play' && m.teams[0].score === 1 && m.lastOwnerTeam === 0, 'practice should carry on after a goal');
}

// Your team's kick-offs wait for you, also after a goal against you, whoever you were and wherever you play.
for (const opts of [{}, { arena: 'cage' }, { playerLock: true, position: 'CB' }, { playerLock: true, position: 'CM' }]) {
  const m = new Match({ humanTeam: 0, seed: 3, ...opts }), name = JSON.stringify(opts);
  const waits = () => { for (let i = 0; i < 120 * 3; i++) m.update(DT); return m.state === 'restart' && m.restart.type === 'kickoff' && m.restart.taker === m.human; };
  check(waits(), `first kick-off should be yours ${name}`);
  m.state = 'play'; m.restart = null;
  if (!opts.playerLock) m.setHuman(m.teams[0].players[2]);
  const before = m.human;
  m.scoreGoal(1);
  for (let i = 0; i < 120 * 4; i++) m.update(DT);
  check(waits(), `kick-off after conceding should be yours ${name}`);
  check(!opts.playerLock || m.human === before, 'a fixed player should not change');
  m.setHuman(before); m.state = 'play'; m.restart = null; m.scoreGoal(0);
  for (let i = 0; i < 120 * 3.5; i++) m.update(DT);
  check(m.human === before, 'the other team’s kick-off should not switch you');
}

setArena('full');
if (!ok) process.exit(1);
console.log('modes ok');
