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
    for (const e of m2.drainEvents()) {
      if (e.type === 'kick' && e.player.team === 0) teamKicks++;
      // Conceding makes you the striker for the kick-off, on purpose: back to the defender.
      if (e.type === 'restart' && e.kind === 'kickoff' && e.team === 0) m2.setHuman(start);
    }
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
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const m3 = new Match({ halfSeconds: 200, humanTeam: null, seed, aiAdapts: false, tactics: [{ buildup }, null] });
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

// Players moved by hand: they play there, as what that place makes them.
{
  const { FORMATIONS, positionName, defaultTactics } = await import('../src/sim/tactics.js');
  const { sendOff } = await import('../src/sim/squad.js');
  const must = (ok, text) => { if (!ok) { console.error('FAIL', text); process.exit(1); } };
  const m4 = new Match({ humanTeam: 0, seed: 2, tactics: [{ shape: { 9: { x: -18, z: 3 }, 0: { x: 0, z: 0 }, 5: { x: 'far', z: 1 } } }, null] });
  const [t] = m4.teams, st = t.players[9];
  must(st.home.x === -18 && st.role === 'MID' && positionName(st) === 'CM', 'a striker dropped into midfield');
  must(t.players[0].role === 'GK' && t.players[0].home.x === -50, 'the keeper stays put');
  must(t.players[5].home.x === FORMATIONS['4-3-3'][5].x, 'nonsense is ignored');
  m4.setTactics(0, { shape: { 1: { x: 90, z: -90 } } });
  must(t.players[1].role === 'FWD' && t.players[1].home.x === 6 && t.players[1].home.z === -30 && st.home.x === 6, 'kept on the pitch, and the others back in formation');
  m4.setTactics(0, { formation: '4-3-3', shape: null });
  must(positionName(t.players[1]) === 'LB', 'a formation puts everyone back');
  // However odd the shape, the match goes on.
  for (const x of [-40, 5]) {
    const shape = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, { x, z: i * 6 - 27 }]));
    const odd = new Match({ humanTeam: 0, seed: 4, halfSeconds: 60, tactics: [{ ...defaultTactics(), shape }, null] });
    for (let i = 0; i < 120 * 30; i++) { if (i === 1200) sendOff(odd, odd.teams[0].players[0]); odd.update(1 / 120); odd.drainEvents(); }
    must(odd.players.length === 21 && odd.players.every((p) => Number.isFinite(p.pos.x)), `all at ${x}`);
  }
  const cage = new Match({ humanTeam: 0, arena: 'cage', tactics: [{ cageShape: { 4: { x: -5, z: 0 } }, shape: { 4: { x: 0, z: 0 } } }, null] });
  must(positionName(cage.teams[0].players[4], true) === 'CM', 'the cage has its own');
  console.log('moved by hand ok');
}

// Named takers: they take it, you play them, and it can change while it waits.
{
  const must = (ok, what) => { if (!ok) { console.error('takers:', what); process.exit(1); } };
  const at = { penalty: [41.5, 0], freekick: [25, 8], corner: [52, 33] }, start = (opts, takers) => new Match({ humanTeam: 0, seed: 5, tactics: [{ takers }, null], ...opts });
  for (const type of Object.keys(at)) for (const autoSwitch of [true, false]) {
    const m5 = start({ autoSwitch }, { [type]: 3 }), t = m5.teams[0], p = t.players.find((q) => q.squad === 3), other = t.players.find((q) => q.squad === 5), [x, z] = at[type];
    const spot = m5.ball.pos.clone().set(x * t.attackDir, 0, z);
    m5.award(type, 0, spot);
    for (let i = 0; i < 120 * 20 && m5.state !== 'restart'; i++) m5.update(1 / 120);
    must(m5.restart?.taker === p && m5.human === p, `${type} by the one named`);
    m5.setTactics(0, { takers: { [type]: 5 } });
    must(m5.restart.taker === other && m5.human === other && other.pos.distXZ(m5.ball.pos) < 1.5 && p.pos.distXZ(m5.ball.pos) > 1.5, `${type}: someone else after all`);
  }
  const alone = start({ playerLock: true, position: 'ST' }, { penalty: 3 }), me = alone.human, spot = alone.ball.pos.clone();
  spot.set(41.5 * alone.teams[0].attackDir, 0, 0);
  must(alone.pickTaker('penalty', 0, spot).squad === 3 && alone.human === me, 'one player only: a teammate takes it');
  must(alone.pickTaker('corner', 0, spot) === me, 'nobody named: you');
  alone.beginRestart('penalty', 0, spot);
  for (let i = 0; i < 120 * 15 && alone.state === 'restart'; i++) alone.update(1 / 120);
  must(alone.state !== 'restart', 'and really does');
  const back = start({}, { freekick: 10, penalty: 0, corner: 17 }), own = spot.clone().set(-30 * back.teams[0].attackDir, 0, 0);
  must(back.pickTaker('freekick', 0, own).squad !== 10, 'not in your own half');
  must(back.pickTaker('penalty', 0, spot).role !== 'GK' && back.pickTaker('corner', 0, spot), 'never the keeper, and someone if they are on the bench');
  console.log('set-piece takers ok');
}
