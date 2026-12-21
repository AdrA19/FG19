// The three action buttons change meaning with the situation.
import { Match } from '../src/sim/match.js';
import { HumanController, ACTIONS } from '../src/controller.js';

let ok = true;
const check = (cond, msg) => { if (!cond) { console.error('FAIL', msg); ok = false; } };

class FakeInput {
  keys = new Set(); pressed = new Set(); stick = { x: 0, y: 0, sprint: false };
  mouse = { dx: 0, dy: 0 };
  down(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  btn() { return false; }
  btnHit() { return false; }
  press(c) { this.keys.add(c); this.pressed.add(c); }
  release(c) { this.keys.delete(c); }
}

function setup(seed = 5) {
  const m = new Match({ humanTeam: 0, seed });
  m.state = 'play'; m.restart = null;
  const inp = new FakeInput();
  const c = new HumanController(m, inp, { sensitivity: 1, invertY: false });
  const h = m.human;
  const foe = m.teams[1].players[9];
  // Everyone else is parked out of the way.
  const park = () => { for (const p of m.players) if (p !== h && p !== foe) { p.pos.set(-45, 0, p.index * 3 - 30 + p.team); p.vel.set(0, 0, 0); } };
  const tick = (n = 1, each) => {
    for (let i = 0; i < n; i++) {
      park();
      c.update(1 / 60, true); inp.pressed.clear();
      if (each) each();
      m.update(1 / 120); m.update(1 / 120);
    }
  };
  h.pos.set(0, 0, 0); foe.pos.set(-40, 0, 25);
  return { m, inp, c, h, foe, tick };
}
const give = (m, p, dx = 0.5) => { m.ball.reset(p.pos.x + dx, p.pos.z); m.ball.owner = p; m.lastOwnerTeam = p.team; };

// Attack: the same three buttons are hard, low and lofted kicks.
for (const [keyName, action] of [['KeyJ', 'shot'], ['KeyK', 'pass'], ['KeyC', 'lob']]) {
  const s = setup();
  give(s.m, s.h);
  s.tick();
  check(s.c.context === 'attack', 'context should be attack');
  give(s.m, s.h);
  s.inp.press(keyName); s.tick(12);
  check(s.c.charge?.action === action, `${keyName} should charge ${action}`);
  s.inp.release(keyName); give(s.m, s.h); s.tick(2);
  check(s.m.ball.vel.len() > 5, `${action} should strike the ball`);
  if (action === 'lob') check(s.m.ball.vel.y > 2, 'lofted kick should rise');
  if (action === 'pass') check(s.m.ball.vel.y < 2, 'low kick should stay low');
}

// Support: a teammate has it.
{
  const s = setup();
  give(s.m, s.m.teams[0].players[5]);
  check(s.c.readContext(s.h) === 'support', 'context should be support');
  s.inp.press('KeyK'); s.c.update(1 / 60, true);
  check(s.m.passRequest?.player === s.h, 'low button should call for the ball');
}

// Defend: holding pressure closes the carrier down and wins the ball, and the
// held button never becomes a shot.
{
  let wins = 0, kicked = false;
  for (let seed = 1; seed <= 10; seed++) {
    const s = setup(seed);
    s.foe.pos.set(12, 0, 6);
    give(s.m, s.foe, -0.5);
    s.tick();
    check(s.c.context === 'defend', 'context should be defend');
    s.inp.press('KeyJ');
    let won = false;
    s.tick(60 * 6, () => { won ||= s.m.ball.owner === s.h; if (s.c.charge || s.c.buffered) kicked = true; });
    if (won) wins++;
    check(!won || s.c.press === null, 'pressure should end once the ball is won');
  }
  console.log({ pressureWins: `${wins}/10` });
  check(wins >= 6, 'pressure rarely wins the ball');
  check(!kicked, 'held pressure turned into a kick');
}

// Slide goes at the ball even when not looking straight at it.
{
  const s = setup();
  s.foe.pos.set(3, 0, 1.6);
  give(s.m, s.foe, -0.5);
  s.tick(); s.c.yaw = 0;
  s.foe.pos.set(3, 0, 1.6); give(s.m, s.foe, -0.5);
  s.inp.press('KeyK'); s.tick();
  check(s.h.slide > 0, 'low button should slide when defending');
  check(s.h.yaw > 0.2, 'slide should turn toward the ball');
  let hit = false;
  s.tick(40, () => { hit ||= s.m.lastTouch === s.h || s.m.ball.lastTouch === s.h || s.m.ball.owner !== s.foe; });
  check(hit, 'slide should knock the ball loose');
}

// Third button switches player when defending, and only on a press.
{
  const s = setup();
  give(s.m, s.foe);
  s.tick(30);
  check(s.m.human === s.h, 'player changed without a press');
  s.inp.press('KeyC'); s.tick();
  check(s.m.human !== s.h, 'third button should switch player');
}
// Passing, lofting or shooting never changes the player, even when the button
// is pressed again straight after, or with auto-switch on.
for (const autoSwitch of [false, true]) for (const keyName of ['KeyJ', 'KeyK', 'KeyC']) {
  const s = setup();
  s.m.opts.autoSwitch = autoSwitch;
  give(s.m, s.h);
  s.inp.press(keyName); s.tick(12);
  s.inp.release(keyName); give(s.m, s.h); s.h.noTouch = 0; s.tick(2);
  check(s.m.lastKick.player === s.h, `${keyName} should have kicked`);
  s.inp.press(keyName); s.tick(5); s.inp.release(keyName);
  s.tick(60);
  give(s.m, s.m.teams[0].players[5]); // a teammate receives it
  s.inp.press(keyName); s.tick(5); s.inp.release(keyName); s.tick(60);
  check(s.m.human === s.h, `${keyName} changed player (auto-switch ${autoSwitch})`);
}
// The other team winning it straight after your kick does not turn a late press into a switch.
{
  const s = setup();
  give(s.m, s.foe);
  s.m.lastKick = { time: s.m.time, player: s.h, kind: 'lob', speed: 10 };
  s.inp.press('KeyC'); s.tick();
  check(s.m.human === s.h, 'late press after a kick switched player');
}
// Broadcast view: kicks go to the mouse cursor.
{
  const cast = (key, cursor, ready) => {
    const s = setup();
    if (ready) ready(s);
    give(s.m, s.h);
    s.c.cursor = cursor;
    s.inp.press(key);
    for (let i = 0; i < 20; i++) { s.c.update(1 / 60, false); s.inp.pressed.clear(); }
    s.inp.release(key); s.h.noTouch = 0;
    s.c.update(1 / 60, false);
    return s;
  };
  const angle = (s) => Math.atan2(s.m.ball.vel.z, s.m.ball.vel.x);
  const at = (x, y, z) => s0.set(x, y, z).clone();
  const s0 = setup().h.pos.clone();
  const pass = cast('KeyK', at(5, 0, 12));
  check(Math.abs(angle(pass) - Math.atan2(12, 4.5)) < 0.15, 'low kick should go toward the cursor');
  const drive = cast('KeyJ', at(-10, 0, -10));
  check(Math.abs(angle(drive) - Math.atan2(-10, -10.5)) < 0.15, 'shot should go toward the cursor, even backwards');
  const mate = cast('KeyK', at(8, 0, -9), (s) => s.m.teams[0].players[5].pos.set(8, 0, -10));
  check(mate.m.passTarget === mate.m.teams[0].players[5], 'pointing at a teammate should pass to them');
  const goal = cast('KeyJ', at(52.5, 1.5, 3));
  check(goal.m.lastKick.kind === 'shot' && Math.abs(angle(goal) - Math.atan2(3, 52)) < 0.1, 'pointing at the goal should shoot there');
}

check(ACTIONS.defend[2] === 'switch', 'switch slot');

if (!ok) process.exit(1);
console.log('controls ok');
