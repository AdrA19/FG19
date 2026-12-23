// Cage football and practice mode.
import { CLUBS, SQUAD_NUMBERS } from '../src/sim/teams.js';
import { beatTheBest, cleanStars, notYet } from '../src/sim/stars.js';
import { Match } from '../src/sim/match.js';
import { V3 } from '../src/sim/vec.js';
import { HALF_L, HALF_W, GOAL_W, CAGE_H, FK_DIST, setArena } from '../src/sim/constants.js';

let ok = true;
const check = (cond, msg) => { if (!cond) { console.error('FAIL', msg); ok = false; } };
const DT = 1 / 120;

// Cage: full matches, five a side, ball never leaves, never a throw-in.
let goals = 0;
for (const seed of [1, 2, 3, 4, 5]) {
  const m = new Match({ arena: 'cage', halfSeconds: 150, humanTeam: null, seed });
  check(m.players.length === 10, 'cage should be 5v5');
  let escaped = 0, badRestart = 0;
  for (let n = 0; m.state !== 'fulltime' && n < 120 * 700; n++) {
    m.update(DT);
    const b = m.ball.pos;
    if (Math.abs(b.z) > HALF_W || b.y > CAGE_H || (Math.abs(b.x) > HALF_L && Math.abs(b.z) > GOAL_W / 2 + 0.2)) escaped++;
    for (const e of m.drainEvents()) if (e.type === 'restart' && ['throw', 'corner', 'goalkick'].includes(e.kind)) badRestart++;
    for (const p of m.players) if (Math.abs(p.pos.x) > HALF_L || Math.abs(p.pos.z) > HALF_W) escaped++;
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

// Rules and numbers.
{
  const m = new Match({ humanTeam: null, seed: 1 });
  const ahead = (type) => { // a forward far beyond the defence as the ball is played
    m.beginRestart(type, 0, new V3(10, 0, HALF_W - 0.2)); m.stateTime = 1;
    const fwd = m.teams[0].players.find((p) => p !== m.restart.taker && p.role === 'FWD');
    for (const q of m.teams[1].players) if (q.role !== 'GK') q.pos.x = 5;
    fwd.pos.set(30, 0, 10);
    m.kick(m.restart.taker, { kind: type === 'throw' ? 'throw' : 'pass', power: 0.5, target: fwd.pos.clone(), receiver: fwd });
    return m.offsideFlags.has(fwd);
  };
  check(!ahead('throw') && !ahead('corner'), 'no offside from a throw-in or corner');
  check(ahead('freekick'), 'offside from a free kick');

  // One shot, saved and then in: one on target.
  m.state = 'play'; m.restart = null;
  const s = m.teams[0].players[9], before = { ...m.stats[0] };
  s.stun = s.noTouch = 0; m.ball.reset(s.pos.x + 0.4, s.pos.z); m.ball.owner = s;
  check(m.kick(s, { kind: 'shot', power: 0.5, target: new V3(HALF_L, 1, 0) }), 'shot should be taken');
  m.countOnTarget(0); m.countOnTarget(0); m.scoreGoal(0);
  check(m.stats[0].shots === before.shots + 1 && m.stats[0].onTarget === before.onTarget + 1, 'a shot counts on target once');
}

// The better the curl, the more a curved shot bends; it still goes where you aimed.
{
  const bend = (curl) => {
    const m = new Match({ humanTeam: 0, seed: 3 }), h = m.human, path = [], end = new V3(26, 1, 0);
    m.state = 'play'; m.restart = null; h.pos.set(0, 0, 0); h.yaw = 0; h.attrs.curl = curl; m.ball.reset(0.5, 0); m.ball.owner = h;
    m.previewKick(h, { kind: 'shot', power: 0.6, target: end, exact: true, curl: 1 }, path);
    const there = path.reduce((a, q) => (Math.abs(q.x - end.x) < Math.abs(a.x - end.x) ? q : a));
    if (Math.abs(there.z) > 0.4) throw new Error(`a curved shot misses by ${there.z.toFixed(2)} m`);
    return Math.max(...path.filter((q) => q.x < end.x).map((q) => Math.abs(q.z)));
  };
  const [poor, good] = [bend(0.46), bend(0.92)];
  console.log('a curved shot bends', poor.toFixed(2), 'to', good.toFixed(2), 'm');
  if (!(good > poor * 1.6)) throw new Error('curl makes no difference');
}
// Lining up a curled pass must not change how the others read the ball.
{
  const read = (preview) => {
    const m = new Match({ humanTeam: 0, seed: 1 }); m.state = 'play'; m.restart = null;
    m.human.pos.set(0, 0, 0); m.ball.reset(0.5, 0);
    if (preview) m.previewKick(m.human, { kind: 'pass', power: 0.5, target: new V3(20, 0, 0), curl: 1 }, []);
    m.ball.vel.set(15, 0, 0); m.ball.spin.y = -20; m.tick = 99;
    return m.predictBall(2, new V3()).z;
  };
  check(read(false) === read(true), 'a kick preview changed the prediction');
}

// A keeper with the ball in hand gets the room of a free kick: opponents walk off, no jumps, and stay off. Their own side may stay.
for (const arena of ['full', 'cage']) {
  const m = new Match({ arena, humanTeam: 0, seed: 3 }), gk = m.teams[1].players[0], h = m.human, foe = m.teams[0].players.find((p) => p !== h && p.role !== 'GK'), out = -Math.sign(m.goalX(1));
  m.state = 'play'; m.restart = null;
  gk.pos.set(m.goalX(1) + out * 2, 0, 0); m.ball.reset(gk.pos.x, 0); m.ball.owner = gk; gk.holding = true;
  h.pos.set(gk.pos.x + out * 1.5, 0, 0.5); foe.pos.set(gk.pos.x - out * 0.5, 0, -1.5);
  let step = 0;
  for (let i = 0; i < 420; i++) {
    const was = [h, foe].map((p) => p.pos.clone());
    gk.ai.hold = 0; h.input.move.set(-out, 0, 0); h.input.sprint = true;
    m.update(1 / 120);
    if (i) step = Math.max(step, ...[h, foe].map((p, k) => p.pos.distXZ(was[k])));
  }
  const at = [h, foe].map((p) => p.pos.distXZ(gk.pos));
  console.log(`${arena}: keeper has it, you end up ${at[0].toFixed(1)} m off, a computer player ${at[1].toFixed(1)} m, fastest ${(step * 120).toFixed(1)} m/s`);
  check(m.keeperWithBall === gk, `${arena}: the keeper should still have it`);
  check(Math.min(...at) > FK_DIST - 0.3, `${arena}: an opponent stayed too close to the keeper`);
  check(step * 120 < 9, `${arena}: an opponent was thrown out instead of walking`);
}

// Beating World class with its World class keeper earns a player who is 99 at everything.
{
  const stars = [3, 16], won = (opts, a, b) => { const m = new Match({ humanTeam: 0, seed: 2, difficulty: 'world', keeper: 'world', stars, ...opts }); m.teams[0].score = a; m.teams[1].score = b; return m; };
  const m = won({}, 2, 1), all = [...m.teams[0].players, ...m.teams[0].bench], is = (p) => Object.values(p.attrs).every((v) => v === 0.99);
  check(all.filter(is).map((p) => p.squad).join() === '3,16', 'the two stars, one of them on the bench');
  check(![...m.teams[1].players, ...m.teams[1].bench].some(is), 'none for the others');
  check(beatTheBest(m) && !beatTheBest(won({}, 1, 1)) && !beatTheBest(won({ keeper: 'pro' }, 2, 0)) && !beatTheBest(won({ difficulty: 'pro' }, 2, 0)) && !beatTheBest(won({ practice: 'keeper' }, 2, 0)), 'only for a win, with both on World class');
  check(notYet(m.teams[0], stars).length === all.length - 2, 'never the same one twice');
  check(JSON.stringify(cleanStars({ 0: [3, 3, 'x', -1], 9999: [1], a: 2 }, CLUBS)) === '{"0":[3]}', 'only real stars are read back');
}

setArena('full');
// Your 99 players come along into the cage, in a place that suits them.
{
  const five = (stars) => new Match({ humanTeam: 0, seed: 1, arena: 'cage', stars, clubs: [CLUBS[1], CLUBS[2]] }).teams[0], say = (what) => { console.error(what); process.exit(1); };
  const all = Array.from({ length: SQUAD_NUMBERS.length }, (_, i) => i);
  for (const s of all) { const p = five([s]).players.find((q) => q.squad === s); if (!p || p.attrs.shot !== 0.99) say(`your 99 player ${s} is not in the cage`); if ((p.role === 'GK') !== (s === 0 || s === 11)) say(`99 player ${s} plays as ${p.role}`); }
  for (const s of all) if (!new Match({ humanTeam: 0, seed: 1, arena: 'cage', practice: 'keeper', stars: [s], clubs: [CLUBS[1], CLUBS[2]] }).teams[0].players.some((q) => q.squad === s)) say(`your 99 player ${s} is not in cage practice`);
  const many = five(all), on = [...many.players, ...many.bench].map((p) => p.squad);
  if (many.players.length !== 5 || new Set(on).size !== on.length || on.length !== all.length) say(`a cage full of 99 players: ${on}`);
  if (five([]).players.map((p) => p.squad).join() !== '0,2,5,8,9') say('the usual five changed');
  console.log('99 players in the cage ok');
}
if (!ok) process.exit(1);
console.log('modes ok');
