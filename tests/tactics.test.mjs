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
