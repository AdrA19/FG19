// Playing with a friend: the match runs on one side, the other sees the same
// one, from its own end, and what it does happens there too.
import { Match } from '../src/sim/match.js';
import { Host } from '../src/net/host.js';
import { Replica } from '../src/net/guest.js';
import { cleanPlan, readSnapshot, other } from '../src/net/wire.js';
import { Link } from '../src/net/link.js';
import { CLUBS } from '../src/sim/teams.js';

let ok = true;
const check = (cond, msg) => { if (!cond) { console.error('FAIL', msg); ok = false; } };
const SEAT = { autoSwitch: true, playerLock: false, position: 'ST', spot: 9 };

/** Two sides with a line between them that takes no time. */
function play(arena, together) {
  const flip = !together, clubs = [CLUBS[20], CLUBS[19]], opts = { arena, halfSeconds: 240, clubs, humanTeam: 0, autoSwitch: true, friendTeam: together ? 0 : 1 };
  let host = null;
  const sent = [], wire = (m) => JSON.parse(JSON.stringify(m));
  const m = new Match({ ...opts, seed: 7 });
  const g = new Replica({ ...opts, clubs: flip ? [...clubs].reverse() : clubs, seed: 99 }, { send: (x) => host.command(wire(x).c), sendFast: (a) => host.steer(wire(a), performance.now() / 1000) }, { flip, game: 1 });
  host = new Host(m, { send: (x) => { sent.push(x); g.tick_(wire(x)); }, sendFast: (b) => g.snapshot(b) }, { team: together ? 0 : 1, seat: SEAT });
  m.setAuto(true);
  const run = (secs, drive) => {
    for (let i = 0; i < secs * 60; i++) {
      drive?.();
      host.before(performance.now() / 1000);
      for (let k = 0; k < 2; k++) { m.update(1 / 120); g.update(1 / 120); }
      host.sent(m.drainEvents()); m.ball.events.length = g.ball.events.length = 0;
      host.due = 0; if (i % 2) host.after(performance.now() / 1000);
      g.after();
    }
  };
  const apart = () => {
    let worst = 0;
    const s = flip ? -1 : 1;
    for (const p of m.players) { const q = g.byId.get(other(p.id, flip)); worst = Math.max(worst, Math.hypot(q.pos.x * s - p.pos.x, q.pos.z * s - p.pos.z)); }
    return worst;
  };
  return { m, g, host, run, apart, sent, flip };
}

for (const [arena, together] of [['cage', false], ['cage', true], ['full', false], ['full', true]]) {
  const t = play(arena, together), { m, g, flip } = t, label = `${arena}, ${together ? 'together' : 'versus'}`;
  g.setAuto(true);
  t.run(20);
  check(m.friend.auto, `${label}: auto play should be on for the friend`);
  check(t.apart() < 1, `${label}: everyone in the same place, off by ${t.apart().toFixed(2)} m`);
  check(m.state === g.state && Math.abs(m.clock - g.clock) < 0.1, `${label}: the same moment, ${m.state} ${g.state}`);
  check(g.human && other(g.human.id, flip) === m.friend.human.id && g.human.team === 0, `${label}: you are the one the host says`);
  for (const p of m.players) { const q = g.byId.get(other(p.id, flip)); check(q.name === p.name && q.number === p.number, `${label}: ${p.name} is ${q.name}`); }
  check(g.teams[0].score === m.teams[flip ? 1 : 0].score, `${label}: score`);

  // They run, and it happens at the host's too.
  g.setAuto(false); m.setAuto(true);
  for (const p of m.players) if (p !== m.friend.human) p.stun = 5; // nobody in the way
  m.state = g.state = 'play'; m.restart = null; m.ball.owner = null; m.ball.reset(-15, 8);
  t.run(0.2);
  const h = m.friend.human, me = g.human; h.pos.set(0, 0, 0); h.stun = 0; t.run(0.2);
  t.run(0.6, () => { me.input.move.set(1, 0, 0); });
  check(m.friend.human !== h || h.pos.x * (flip ? -1 : 1) > 1.2, `${label}: running up the pitch should do that for the host too, ${h.pos.x.toFixed(1)}`);
  // Their plan is theirs.
  const team = together ? 0 : 1, before = m.teams[0].tactics.press;
  g.setTactics(0, { press: 2, mentality: 1 });
  check(m.teams[team].tactics.press === 2 && (together || m.teams[0].tactics.press === before), `${label}: tactics`);
  // A change of players.
  const [a, b] = [g.teams[0].players[1], g.teams[0].players[2]], names = [a.name, b.name];
  g.swapPlayers(0, a, b);
  check(m.teams[team].players[1].name === names[1] && g.teams[0].players[1].name === names[1], `${label}: players trade places`);
}

// Whatever comes over the line, it breaks nothing and changes nothing it shouldn't.
{
  const t = play('full', false), { m, host } = t;
  t.run(1);
  const id = m.friend.human.id, junk = [null, undefined, NaN, 1e99, -1, 'x', {}, [], { id }, { x: 'a' }, true];
  for (const k of ['kick', 'tackle', 'slide', 'flick', 'jump', 'ask', 'switch', 'auto', 'seat', 'plan', 'swap', 'constructor', '__proto__', 'nothing']) {
    for (const j of junk) host.command({ k, id, kind: 'shot', power: j, x: j, y: j, z: j, to: j, yaw: j, curl: j, patch: j, opts: j, a: j, b: j, on: j });
  }
  for (const j of junk) { host.steer(j, 0); host.steer([1e6, id, j, j, j, j, j, j], performance.now() / 1000); }
  t.run(2);
  check(m.players.every((p) => Number.isFinite(p.pos.x + p.pos.z + p.yaw)) && Number.isFinite(m.ball.pos.x), 'nonsense should not get into the match');
  check(m.teams.every((x) => x.players.length === 11), 'or change who plays');
  check(JSON.stringify(cleanPlan({ formation: '__proto__', press: 9, mentality: 'x', shape: { 2: { x: 1e9, z: 'a' }, a: 1 }, evil: 1 })) === '{"shape":{"2":{"x":52,"z":0}}}', 'a plan is only a plan');
  for (const buf of [null, 'x', new ArrayBuffer(3), new ArrayBuffer(24), new ArrayBuffer(100), new ArrayBuffer(4096)]) check(readSnapshot(buf, true) === null || buf.byteLength === 4096, 'no picture');
}

// The public server hangs up on messages that don't look like the PeerJS library's own.
{
  const l = new Link({}), out = [];
  l.tell = (m) => out.push(m); l.to = 'fg19-ABCDE'; l.talk = 'dc_1';
  l.pass('CANDIDATE', { candidate: { candidate: 'x' } });
  check(out[0].dst === l.to && out[0].payload.type === 'data' && out[0].payload.connectionId === 'dc_1', 'a message for the server');
}

if (!ok) process.exit(1);
console.log('online ok');
