// The ball stays at the dribbler's feet, whatever they do.
import { Match } from '../src/sim/match.js';

function run({ sprint = false, close = false, seconds = 3 }) {
  const m = new Match({ humanTeam: 0, seed: 9 });
  m.state = 'play'; m.restart = null;
  for (const p of m.players) if (!p.isHuman) p.pos.set(-40, 0, p.index * 3 - 30 + p.team); // clear the way
  const h = m.human;
  h.pos.set(0, 0, 0); h.yaw = 0;
  m.ball.reset(0.5, 0);
  m.ball.owner = h;
  const gaps = [];
  let touches = 0;
  for (let i = 0; i < 120 * seconds; i++) {
    h.input.move.set(1, 0, 0); h.input.faceYaw = 0; h.input.sprint = sprint; h.input.closeControl = close;
    for (const p of m.players) if (!p.isHuman) { p.input.move.set(0, 0, 0); p.pos.set(-40, 0, p.index * 3 - 30 + p.team); }
    m.update(1 / 120);
    for (const e of m.drainEvents()) if (e.type === 'dribble' && e.player === h) touches++;
    gaps.push(m.ball.pos.x - h.pos.x);
  }
  return { touches, min: Math.min(...gaps.slice(60)), max: Math.max(...gaps.slice(60)), owner: m.ball.owner === h, x: h.pos.x };
}

const jog = run({}), sprint = run({ sprint: true }), close = run({ close: true });
console.log({ jog, sprint, close });
let ok = true;
const fail = (msg) => { console.error(msg); ok = false; };
if (!jog.owner || !sprint.owner || !close.owner) fail('lost the ball while dribbling in open space');
if (sprint.max > 1.1 || jog.min < 0.2) fail('the ball should stay just in front of the feet');
if (!(close.max < jog.max)) fail('close control should keep it tighter');
if (jog.touches < 5) fail('too few touches');

// Stopping or turning sharply must not send the ball running away.
for (const sprinting of [false, true]) {
  const m = new Match({ humanTeam: 0, seed: 9 });
  m.state = 'play'; m.restart = null;
  const h = m.human; h.pos.set(-20, 0, 0); h.yaw = 0;
  m.ball.reset(-19.5, 0); m.ball.owner = h;
  let far = 0;
  for (let i = 0; i < 720; i++) {
    for (const p of m.players) if (p !== h) p.pos.set(-45, 0, p.index * 3 - 30 + p.team);
    const go = i < 360;
    h.input.move.set(go && i < 180 ? 1 : 0, 0, go && i >= 180 ? 1 : 0);
    if (go) h.input.faceYaw = i < 180 ? 0 : Math.PI / 2;
    h.input.sprint = sprinting;
    m.update(1 / 120);
    far = Math.max(far, m.ball.pos.distXZ(h.pos));
  }
  console.log('furthest after turn and stop', far.toFixed(2));
  if (far > 1.1 || m.ball.owner !== h) fail('ball ran away on a turn or stop');
}

// Spinning round and round loses the ball, sooner with less control; an ordinary turn never does.
{
  const spin = (control, turn, rate = 9) => {
    const m = new Match({ humanTeam: 0, seed: 9 }), h = m.human; m.state = 'play'; m.restart = null;
    h.pos.set(0, 0, 0); h.yaw = 0; h.attrs = { ...h.attrs, control }; m.ball.reset(0.5, 0); m.ball.owner = h;
    let yaw = 0, gap = 0;
    for (let i = 0; i < 240; i++) {
      for (const p of m.players) if (p !== h) p.pos.set(-45, 0, p.index * 3 - 30 + p.team);
      if (yaw < turn) yaw += rate / 120;
      h.input.faceYaw = yaw; h.input.move.set(Math.cos(yaw), 0, Math.sin(yaw));
      m.update(1 / 120); gap = Math.max(gap, m.ball.pos.distXZ(h.pos));
      if (m.ball.owner !== h) return { lost: yaw, gap };
    }
    return { lost: null, gap };
  };
  const poor = spin(0.55, 20), good = spin(0.92, 20);
  console.log('spinning loses it after', poor.lost?.toFixed(1), 'and', good.lost?.toFixed(1), 'rad');
  if (!poor.lost || (good.lost && good.lost < poor.lost + 1.5)) fail('control should decide how much you can spin');
  if (spin(0.62, Math.PI / 2).lost || spin(0.8, Math.PI).lost) fail('a normal turn lost the ball');
  if (!(spin(0.95, 0).gap < spin(0.55, 0).gap - 0.05)) fail('more control should keep it closer');
}

// A sharp cut in front of a defender puts some of them on the grass, more often with a better dribbler; running straight never does.
{
  const tries = (skill, defend, cut, slot = 2, turn = 1.3, team = 1) => {
    let down = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = new Match({ humanTeam: 0, seed }), h = m.human, foe = m.teams[team].players[slot]; m.state = 'play'; m.restart = null;
      h.pos.set(-20, 0, 0); h.yaw = 0; h.vel.set(6, 0, 0); h.attrs = { ...h.attrs, control: skill, dribble: skill }; foe.attrs = { ...foe.attrs, defend, keeper: defend };
      m.ball.reset(-19.5, 0); m.ball.owner = h;
      for (let i = 0; i < 120; i++) {
        for (const p of m.players) if (p !== h) p.pos.set(-45, 0, p.index * 3 - 30 + p.team);
        if (foe.trip <= 0) foe.pos.set(-14, 0, 0.3);
        const yaw = cut && h.pos.x > -16.2 ? turn : 0;
        h.input.faceYaw = yaw; h.input.move.set(Math.cos(yaw), 0, Math.sin(yaw)); h.input.sprint = true;
        m.update(1 / 120);
      }
      down += m.drainEvents().some((e) => e.type === 'ankles');
    }
    return down;
  };
  const good = tries(0.95, 0.6, true), poor = tries(0.6, 0.9, true), straight = tries(0.95, 0.6, false), slight = tries(0.95, 0.6, true, 2, 0.45), own = tries(0.95, 0.6, true, 2, 1.3, 0);
  console.log(`ankles broken in 60 dodges: ${good} by a good dribbler, ${poor} by a poor one, ${straight} running straight on, ${slight} turning 26 degrees, ${own} teammates`);
  if (good < 55 || poor < 25 || poor >= good || straight || slight || own || !tries(0.95, 0.6, true, 0)) fail('ankle breaking is off');
}

// Pressed, you spin and go round them: that always does it. Running straight past, or spinning on the spot, doesn't.
{
  const round = (path) => {
    let down = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const m = new Match({ humanTeam: 0, seed }), h = m.human, foe = m.teams[1].players[2]; m.state = 'play'; m.restart = null;
      m.rng = () => 0.999; // no lucky dodge
      h.pos.set(-3, 0, 0); h.yaw = 0; h.vel.set(4, 0, 0); h.attrs = { ...h.attrs, control: 0.85, dribble: 0.85 };
      m.ball.reset(-2.5, 0); m.ball.owner = h;
      let hit = false;
      for (let i = 0; i < 200 && !hit; i++) {
        for (const p of m.players) if (p !== h) p.pos.set(-45, 0, p.index * 3 - 30 + p.team);
        foe.tackleCd = 1; if (foe.trip <= 0) { foe.pos.set(0, 0, 0); foe.vel.set(0, 0, 0); }
        const [yaw, go] = path(h, i);
        h.input.faceYaw = yaw; h.input.move.set(Math.cos(yaw) * go, 0, Math.sin(yaw) * go);
        m.update(1 / 120);
        hit = foe.trip > 0;
      }
      down += hit;
    }
    return down;
  };
  const circle = (h) => { const a = Math.atan2(h.pos.z, h.pos.x), d = Math.hypot(h.pos.x, h.pos.z); return h.pos.x < -1.7 ? [0, 1] : [a - Math.PI / 2 + (d - 1.6) * -0.8, 1]; };
  const got = { round: round(circle), straight: round((h) => [h.pos.x < 0 ? -0.3 : 0.1, 1]), spot: round((h, i) => [h.pos.x < -1.7 ? 0 : i / 20, h.pos.x < -1.7 ? 1 : 0]) };
  console.log('going round someone:', JSON.stringify(got));
  if (got.round < 12 || got.straight || got.spot) fail('spinning round someone who presses is off');
}

// Someone in front follows your feint, then has to turn right back: they always slip. Not without a cut, and not when you look away.
{
  const feint = (cut, look = 0) => {
    let down = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const m = new Match({ humanTeam: 0, seed }), h = m.human, foe = m.teams[1].players[2]; m.state = 'play'; m.restart = null; m.rng = () => 0.999; // no luck
      h.pos.set(-20, 0, 0); h.yaw = 0; h.vel.set(5, 0, 0); h.attrs = { ...h.attrs, control: 0.95, dribble: 0.95 }; m.ball.reset(-19.5, 0); m.ball.owner = h;
      let z = -1;
      for (let i = 0; i < 100; i++) {
        for (const p of m.players) if (p !== h) p.pos.set(-45, 0, p.index * 3 - 30 + p.team);
        const v = i < 45 ? 3 : Math.max(-3, 3 - (i - 45) * 0.3); z += v / 120;
        foe.tackleCd = 1; if (foe.trip <= 0) { foe.pos.set(h.pos.x + 2, 0, h.pos.z + z); foe.vel.set(0, 0, v); }
        const yaw = i > 40 ? (cut ? -1.25 : 0) + look : 0;
        h.input.faceYaw = yaw; h.input.move.set(Math.cos(yaw), 0, Math.sin(yaw)); h.input.sprint = true;
        m.update(1 / 120);
      }
      down += m.drainEvents().some((e) => e.type === 'ankles');
    }
    return down;
  };
  const got = { cut: feint(true), straight: feint(false), away: feint(true, -1.9) };
  console.log('wrong-footed in front of you:', JSON.stringify(got));
  if (got.cut < 12 || got.straight || got.away) fail('wrong-footing someone in front is off');
}

// Someone running behind you keeps their ankles, however you cut or spin.
{
  let down = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const m = new Match({ humanTeam: 0, seed }), h = m.human, foe = m.teams[1].players[2]; m.state = 'play'; m.restart = null; m.rng = () => 0.001; // every chance taken
    h.pos.set(-20, 0, 0); h.yaw = 0; h.vel.set(6, 0, 0); h.attrs = { ...h.attrs, control: 0.95, dribble: 0.95 }; m.ball.reset(-19.5, 0); m.ball.owner = h;
    for (let i = 0; i < 130; i++) {
      for (const p of m.players) if (p !== h) p.pos.set(-45, 0, p.index * 3 - 30 + p.team);
      const l = Math.max(1, h.vel.lenXZ()); foe.tackleCd = 1;
      foe.pos.set(h.pos.x - (h.vel.x / l) * 1.3, 0, h.pos.z - (h.vel.z / l) * 1.3); foe.vel.copy(h.vel);
      const yaw = i > 40 ? (seed % 2 ? 1.3 : -1.3) * (1 + (i > 85)) : 0;
      h.input.faceYaw = yaw; h.input.move.set(Math.cos(yaw), 0, Math.sin(yaw)); h.input.sprint = true;
      m.update(1 / 120);
    }
    down += foe.trip > 0;
  }
  // Chased, you turn right round to them and back again.
  for (let seed = 1; seed <= 12; seed++) {
    const m = new Match({ humanTeam: 0, seed }), h = m.human, foe = m.teams[1].players[2]; m.state = 'play'; m.restart = null; m.rng = () => 0.001;
    h.pos.set(-20, 0, 0); h.yaw = 0; h.vel.set(5, 0, 0); h.attrs = { ...h.attrs, control: 0.95, dribble: 0.95 }; m.ball.reset(-19.5, 0); m.ball.owner = h;
    for (let i = 0; i < 150; i++) {
      for (const p of m.players) if (p !== h) p.pos.set(-45, 0, p.index * 3 - 30 + p.team);
      foe.tackleCd = 1; if (i < 50) foe.pos.set(h.pos.x - 1.4, 0, 0.2); else foe.pos.set(foe.keep.x, 0, foe.keep.z);
      foe.keep = { x: foe.pos.x, z: foe.pos.z }; foe.vel.set(0, 0, 0);
      const yaw = i > 50 ? (i - 50) / 12 : 0; h.input.faceYaw = yaw; h.input.move.set(Math.cos(yaw), 0, Math.sin(yaw));
      m.update(1 / 120);
    }
    down += foe.trip > 0;
  }
  console.log('ankles broken behind you:', down);
  if (down) fail('someone behind you had their ankles broken');
}

// Players grip the turf: short stops and tight turns, no gliding.
{
  const m = new Match({ humanTeam: 0, seed: 9 }), p = m.human;
  const go = (x, z, n) => { p.input.move.set(x, 0, z); p.input.sprint = true; for (let i = 0; i < n; i++) p.step(1 / 120, false); };
  p.pos.set(0, 0, 0); go(1, 0, 240);
  const v = p.vel.x, x0 = p.pos.x;
  go(0, 0, 60);
  console.log('sprint', v.toFixed(1), 'stops in', (p.pos.x - x0).toFixed(2));
  if (v < 7.5 || p.vel.lenXZ() > 0.01 || p.pos.x - x0 > 1.4) fail('player glides to a stop');
  p.vel.set(v, 0, 0); const x1 = p.pos.x; go(0, 1, 90);
  if (p.pos.x - x1 > 1.4) fail('player drifts wide on a turn');
}

// Stop moving: the ball is trapped and stays near.
{
  const m = new Match({ humanTeam: 0, seed: 9 });
  m.state = 'play'; m.restart = null;
  const h = m.human; h.pos.set(0, 0, 0); h.yaw = 0;
  m.ball.reset(3, 0); m.ball.vel.set(-6, 0, 0); // pass arriving
  for (let i = 0; i < 240; i++) {
    h.input.move.set(0, 0, 0);
    for (const p of m.players) if (!p.isHuman) { p.input.move.set(0, 0, 0); p.pos.set(-40, 0, p.index * 3 - 30 + p.team); }
    m.update(1 / 120); m.drainEvents();
  }
  const d = m.ball.pos.distXZ(h.pos);
  console.log('trap distance', d.toFixed(2));
  if (d > 1.6 || m.ball.owner !== h) fail('first touch trap failed');
}
// The other side does something with the ball, also with you on top of them: nobody runs around with it for long.
{
  let longest = 0;
  for (const [seed, arena] of [[51, 'cage'], [53, 'cage'], [55, 'full']]) {
    const m = new Match({ humanTeam: 0, seed, arena, difficulty: 'normal' }), dir = m.teams[1].attackDir;
    let who = null, since = 0;
    for (let i = 0; i < 120 * 40; i++) {
      const h = m.human, o = m.ball.owner;
      h.input.move.set(0, 0, 0);
      if (o?.team === 1) { const x = o.pos.x + dir * 1.5 - h.pos.x, z = o.pos.z - h.pos.z, d = Math.hypot(x, z); if (d > 0.4) h.input.move.set(x / d, 0, z / d); h.input.sprint = d > 4; }
      if (o === h || (m.state === 'restart' && m.restart.taker === h && m.takerReady())) m.kick(h, { kind: 'pass', power: 0.6, target: m.teams[0].players.at(-2).pos.clone() });
      m.update(1 / 120); m.drainEvents();
      const c = m.state === 'play' && m.ball.owner?.team === 1 && m.ball.owner.role !== 'GK' ? m.ball.owner : null;
      if (c !== who) { who = c; since = m.time; }
      if (c) longest = Math.max(longest, m.time - since);
    }
  }
  console.log('longest an opponent keeps the ball', longest.toFixed(1));
  if (longest > 4.5) fail('an opponent runs around with the ball');
}

// The computer goes for your ankles too: often if you run right at them, seldom if you stand your ground.
{
  const meet = (rush) => {
    let tried = 0, down = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const m = new Match({ humanTeam: 0, seed, difficulty: 'world', playerLock: true }), h = m.human, foe = m.teams[1].players[9], d = m.teams[1].attackDir;
      m.state = 'play'; m.restart = null; let at = false, fell = false;
      foe.pos.set(0, 0, 0); foe.vel.set(d * 5, 0, 0); foe.yaw = d > 0 ? 0 : Math.PI; h.pos.set(d * 7, 0, 0.5); m.ball.reset(d * 0.5, 0); m.ball.owner = foe;
      for (let i = 0; i < 300 && !fell && m.ball.owner === foe; i++) {
        for (const p of m.players) if (p !== h && p !== foe) { p.pos.set(-d * 45, 0, p.index * 3 - 30 + p.team); p.vel.set(0, 0, 0); }
        const x = foe.pos.x - h.pos.x, z = foe.pos.z - h.pos.z, l = Math.hypot(x, z) || 1;
        h.input.move.set(rush ? x / l : 0, 0, rush ? z / l : 0); h.input.sprint = rush; h.input.faceYaw = Math.atan2(z, x);
        m.update(1 / 120); at ||= !!foe.ai.trick; fell = m.drainEvents().some((e) => e.type === 'ankles' && e.player === h);
      }
      tried += at; down += fell;
    }
    return { tried, down };
  };
  const rush = meet(true), stand = meet(false);
  console.log('they go for your ankles:', JSON.stringify({ rush, stand }));
  if (rush.tried < 25 || rush.down < 12 || rush.down > 30 || stand.down > rush.down / 2) fail('the computer’s tricks are off');
}
process.exit(ok ? 0 : 1);
