// Headless AI-vs-AI match: checks the simulation stays sane and produces football.
import { Match } from '../src/sim/match.js';
import { HALF_L, HALF_W } from '../src/sim/constants.js';

const seeds = process.argv[2] ? [Number(process.argv[2])] : [1, 2, 3];
let failed = false;
for (const seed of seeds) {
  const m = new Match({ halfSeconds: 300, humanTeam: null, seed });
  const counts = {};
  let steps = 0;
  while (m.state !== 'fulltime' && steps < 120 * 800) {
    m.update(1 / 120);
    steps++;
    for (const e of m.drainEvents()) counts[e.type] = (counts[e.type] || 0) + 1;
    const b = m.ball.pos;
    if (!b.isFinite() || Math.abs(b.x) > HALF_L + 8 || Math.abs(b.z) > HALF_W + 8 || b.y < 0) {
      console.error('ball out of world', seed, b, m.state); failed = true; break;
    }
    for (const p of m.players) if (!p.pos.isFinite()) { console.error('player NaN', seed); failed = true; }
  }
  const [a, c] = m.teams.map((t) => t.score);
  console.log(`seed ${seed}: ${m.state} ${a}-${c} sim ${(steps / 120).toFixed(0)}s`, JSON.stringify(counts), JSON.stringify(m.stats.map(s => ({...s, possession: Math.round(s.possession)}))));
  if (m.state !== 'fulltime') { console.error('match did not finish'); failed = true; }
  if ((counts.kick || 0) < 50) { console.error('too few kicks'); failed = true; }
}
process.exit(failed ? 1 : 0);
