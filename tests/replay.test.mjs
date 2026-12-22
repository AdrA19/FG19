// Replays show what happened and leave the match exactly as it was.
import { Match } from '../src/sim/match.js';
import { Replay } from '../src/replay.js';

let ok = true;
const check = (cond, msg) => { if (!cond) { console.error('FAIL', msg); ok = false; } };
const DT = 1 / 120;
const run = (withReplays) => {
  const m = new Match({ humanTeam: null, seed: 4, halfSeconds: 200 });
  m.players.forEach((p, i) => { p.animPhase = i; }); // otherwise random
  const r = new Replay(m), seen = new Map();
  let shown = 0;
  for (let i = 1; i <= 120 * 40; i++) {
    m.update(DT); r.record(); m.drainEvents();
    if (i % 2 === 0) seen.set(i, [m.ball.pos.x, m.ball.pos.z, m.players[7].pos.x, m.players[7].yaw, m.time]);
    if (!withReplays || i % 1200) continue;
    check(r.start({ from: m.time - 6, to: m.time, slowAt: m.time - 1 }), 'replay should start');
    const before = JSON.stringify([m.ball.pos, m.ball.vel, m.players.map((p) => [p.pos, p.vel, p.yaw, p.kickKind])]);
    const first = r.time;
    while (r.advance(1 / 60)) r.show(() => { shown++; });
    check(Math.abs(first - (m.time - 6)) < 0.02, 'should start six seconds back');
    // A known moment: exactly what was on the pitch then.
    const [bx, bz, px, yaw, t] = seen.get(i - 240);
    r.time = t + 1e-9;
    r.show(() => {
      const p = m.players[7];
      check(Math.hypot(m.ball.pos.x - bx, m.ball.pos.z - bz) < 0.01, 'ball should be where it was');
      check(Math.abs(p.pos.x - px) < 0.01 && Math.abs(p.yaw - yaw) < 0.01, 'player should be where they were');
    });
    const after = JSON.stringify([m.ball.pos, m.ball.vel, m.players.map((p) => [p.pos, p.vel, p.yaw, p.kickKind])]);
    check(before === after, 'the match should be untouched');
  }
  if (withReplays) check(shown > 800, 'replay should have drawn frames');
  return JSON.stringify([m.ball.pos, m.teams.map((t) => t.score), m.players.map((p) => p.pos)]);
};
check(run(true) === run(false), 'watching replays should not change the match');
// A goal kept for the score sheet can be watched as often as you like.
{
  const m = new Match({ humanTeam: null, seed: 4 }), r = new Replay(m);
  for (let i = 0; i < 900; i++) { m.update(1 / 120); r.record(); }
  const clip = r.keep(m.time - 5, m.time - 1), before = JSON.stringify(clip.frames[0].num);
  for (let i = 0; i < 2; i++) {
    const again = new Replay(m, clip);
    check(again.start({ from: clip.frames[0].t, to: clip.frames.at(-1).t }), `showing it ${i ? 'a second' : 'the first'} time`);
    for (let k = 0; k < 900; k++) { m.update(1 / 120); again.record(); } // the match goes on being drawn after it
  }
  check(JSON.stringify(clip.frames[0].num) === before, 'the kept pictures should not change');
}
if (!ok) process.exit(1);
console.log('replays ok');
