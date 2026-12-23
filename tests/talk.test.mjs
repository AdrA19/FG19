// Long balls arrive, the computer plays football instead of hoofing it, and the
// two commentators always have something sensible to say.
import { Match } from '../src/sim/match.js';
import { CLUBS } from '../src/sim/teams.js';
import { Commentary } from '../src/commentary.js';

let failed = 0;
const check = (ok, what) => { if (!ok) { failed++; console.error('FAIL', what); } };

// A lofted ball to a teammate with room gets there most of the time.
{
  let ok = 0, n = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const m = new Match({ humanTeam: 0, seed, difficulty: 'normal' }), h = m.human, r = m.teams[0].players[7 + seed % 4];
    m.state = 'play'; m.restart = null;
    if (r === h) continue;
    h.pos.set(-20, 0, 0); r.pos.set(12, 0, (seed % 5) * 5 - 10); r.vel.set(0, 0, 0);
    for (const q of m.teams[1].players) if (q.pos.distXZ(r.pos) < 7) q.pos.x += 9;
    for (const q of m.players) if (q !== h && q !== r && q.role !== 'GK' && q.pos.x < 0 && Math.abs(q.pos.z) < 14) q.pos.z = 20 + q.index; // nobody right in front of you
    m.ball.reset(-19.5, 0); m.ball.owner = h;
    m.kick(h, { kind: 'lob', power: 0.6, target: r.pos.clone(), receiver: r, exact: true }); n++;
    let got = null;
    for (let i = 0; i < 120 * 5 && !got; i++) { h.input.move.set(0, 0, 0); m.update(1 / 120); if (i > 30) got = m.ball.owner; }
    ok += got === r;
  }
  console.log(`long balls that arrive: ${ok} of ${n}`);
  check(ok > n * 0.6, 'long balls don’t reach the one they are for');
}

// World class sides pass; and the commentators talk about it, one for each side.
{
  let said = [];
  globalThis.document = { createElement: () => ({ style: { setProperty() {} }, append(...t) { this.text = t.at(-1); } }) };
  const talk = new Commentary({ replaceChildren(...l) { said.push(...l.map((p) => p.text)); } });
  const count = { pass: 0, lob: 0, clear: 0 }, sides = [0, 0];
  for (const seed of [3, 4]) {
    const m = new Match({ humanTeam: null, seed, clubs: [CLUBS[1], CLUBS[2]], halfSeconds: 120, difficulty: 'world', keeper: 'world' });
    talk.start(m, seed === 4);
    for (let i = 0; i < 120 * 200 && m.state !== 'fulltime'; i++) {
      m.update(1 / 120);
      for (const e of m.drainEvents()) { if (e.type === 'kick' && e.player.role !== 'GK' && e.kind in count) count[e.kind]++; talk.event(e); }
      const was = talk.lines.length; talk.update(1 / 120);
      if (talk.lines.length > was) sides[talk.lines.at(-1).team]++;
    }
  }
  // Every other thing that can happen.
  const m = talk.match, [p, q] = [m.teams[0].players[5], m.teams[1].players[5]];
  for (const e of [{ type: 'goal', team: 0, scorer: null, by: q }, { type: 'goal', team: 1, scorer: q, by: q }, { type: 'card', team: 0, color: 'red', name: p.name }, { type: 'card', team: 1, color: 'yellow', name: q.name }, { type: 'injury', team: 0, name: p.name }, { type: 'squad', team: 1, on: q.name, off: p.name },
    { type: 'var', text: 'Possible offside', player: p }, { type: 'disallowed', team: 0 }, { type: 'ankles', player: q, by: p, times: 3 }, { type: 'miss', player: p }, { type: 'save', player: q }, { type: 'restart', kind: 'penalty', team: 1 }, { type: 'fulltime' }]) { talk.quiet = 0; talk.event(e); for (let i = 0; i < 40; i++) talk.update(0.1); }
  said = [...new Set(said)];
  console.log(JSON.stringify(count), 'lines from each side', sides, 'different lines', said.length);
  check(count.pass > 4 * count.lob, 'more long balls than passing');
  check(Math.min(...sides) > 5 && said.length > 25, 'the commentators are too quiet');
  check(!said.some((t) => /[{}]|undefined|NaN|null/.test(t)), `a line with a hole in it: ${said.find((t) => /[{}]|undefined|NaN|null/.test(t))}`);
}
process.exit(failed ? 1 : 0);
