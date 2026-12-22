// Tactics must visibly change how the AI team plays.
import { Match } from '../src/sim/match.js';

function avgLine(mentality, press) {
  let sum = 0, n = 0;
  for (const seed of [11, 12]) {
    const m = new Match({ halfSeconds: 120, humanTeam: null, seed, aiAdapts: false, tactics: [{ mentality, press, line: mentality > 0 ? 2 : 0 }, null] });
    for (let i = 0; i < 120 * 100; i++) {
      m.update(1 / 120);
      m.drainEvents();
      if (i % 60 === 0 && m.state === 'play') {
        const t = m.teams[0];
        for (const p of t.players) if (p.role !== 'GK') { sum += p.pos.x * t.attackDir; n++; }
      }
    }
  }
  return sum / n;
}
const bus = avgLine(-2, 0), allOut = avgLine(2, 2);
console.log(`avg team position: park the bus ${bus.toFixed(1)}m, all-out attack ${allOut.toFixed(1)}m`);
if (!(allOut - bus > 6)) { console.error('tactics did not move the team'); process.exit(1); }

// Formation change on the fly re-assigns roles.
const m = new Match({ humanTeam: 0, seed: 3 });
m.setTactics(0, { formation: '5-3-2' });
const defs = m.teams[0].players.filter((p) => p.role === 'DEF').length;
if (defs !== 5) { console.error('formation change failed', defs); process.exit(1); }
console.log('formation switch ok');

// With smart switching off, passing and set pieces keep the same player.
{
  const m2 = new Match({ humanTeam: 0, seed: 5 });
  m2.setHuman(m2.teams[0].players[2]); // an idle defender: the AI kicks off and plays around them
  const start = m2.human;
  let teamKicks = 0;
  for (let i = 0; i < 120 * 90; i++) {
    m2.update(1 / 120);
    for (const e of m2.drainEvents()) if (e.type === 'kick' && e.player.team === 0) teamKicks++;
  }
  if (teamKicks < 5) { console.error('AI teammates did not play'); process.exit(1); }
  if (m2.human !== start) { console.error('human was auto-switched'); process.exit(1); }
  m2.switchToBest();
  if (m2.human === start) { console.error('manual switch failed'); process.exit(1); }
  console.log('manual switching ok');
}

// Position names on the player card.
{
  const { FORMATIONS, CAGE_FORMATION, positionName } = await import('../src/sim/tactics.js');
  const names = (f, cage) => f.map((s) => positionName({ role: s.role, home: s }, cage)).join(' ');
  const got = [names(FORMATIONS['4-3-3']), names(FORMATIONS['4-2-3-1']), names(CAGE_FORMATION, true)];
  const want = ['GK LB CB CB RB CM CDM CM LW ST RW', 'GK LB CB CB RB CDM CDM CAM LW ST RW', 'GK CB LM RM ST'];
  if (got.join() !== want.join()) { console.error('wrong position names', got); process.exit(1); }
}

// Off the ball, players look where the plan needs them to: a possession side
// shows for the ball, a counter-attacking one looks up the pitch and runs.
{
  const look = (buildup) => {
    let n = 0, atBall = 0, watching = 0, behind = 0;
    for (const seed of [1, 2]) {
      const m3 = new Match({ halfSeconds: 200, humanTeam: null, seed, aiAdapts: false, stickyBall: true, tactics: [{ buildup }, null] });
      for (let i = 0; i < 120 * 90; i++) {
        m3.update(1 / 120);
        m3.drainEvents();
        const o = m3.ball.owner;
        if (m3.state !== 'play' || !o || o.team !== 0) continue;
        for (const p of m3.teams[0].players) {
          if (p === o || p.role === 'GK' || p.role === 'DEF') continue;
          const dx = m3.ball.pos.x - p.pos.x, dz = m3.ball.pos.z - p.pos.z;
          n++;
          if (dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw) > 0.7 * Math.hypot(dx, dz)) atBall++;
          if (p.watch) watching++;
          if (p.ai.run > 0 && p.ai.runKind === 'behind') behind++;
        }
      }
    }
    return { atBall: atBall / n, watching: watching / n, behind: behind / n };
  };
  const keep = look('possession'), counter = look('counter');
  console.log('possession', keep, 'counter', counter);
  if (!(keep.watching > counter.watching + 0.3)) { console.error('possession players should watch the ball more'); process.exit(1); }
  if (!(keep.atBall > counter.atBall)) { console.error('possession players should face the ball more'); process.exit(1); }
  if (!(counter.behind > keep.behind + 0.1)) { console.error('counter-attackers should run in behind'); process.exit(1); }
}
