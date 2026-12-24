// The three action buttons change meaning with the situation.
import { Match } from '../src/sim/match.js';
import { typicalAttrs } from '../src/sim/teams.js';
import { HumanController, ACTIONS } from '../src/controller.js';
import { V3 } from '../src/sim/vec.js';
import { HALF_L, HALF_W } from '../src/sim/constants.js';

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
  s.m.opts.playerLock = true; // only when you play one player
  give(s.m, s.m.teams[0].players[5]);
  check(s.c.readContext(s.h) === 'support', 'context should be support');
  s.inp.press('KeyK'); s.c.update(1 / 60, true);
  check(s.m.passRequest?.player === s.h, 'low button should call for the ball');
}

// Defend: holding pressure closes the carrier down and wins the ball, and the
// held button never becomes a shot.
{
  let wins = 0, kicked = false;
  for (let seed = 1; seed <= 30; seed++) {
    const s = setup(seed);
    s.h.attrs.defend = typicalAttrs('CB', { rating: 91 }).defend; // a defender
    s.foe.pos.set(12, 0, 6);
    give(s.m, s.foe, -0.5);
    s.tick();
    check(s.c.context === 'defend', 'context should be defend');
    s.inp.press('KeyJ');
    let won = false, stuck = 0;
    s.tick(60 * 6, () => {
      won ||= s.m.ball.owner === s.h;
      stuck = s.c.press && s.m.ball.owner === s.h ? stuck + 1 : 0;
      check(stuck < 3, 'pressure should end once the ball is won');
      if (s.c.charge || s.c.buffered) kicked = true;
    });
    if (won) wins++;
  }
  console.log({ pressureWins: `${wins}/30` });
  check(wins >= 18, 'pressure rarely wins the ball');
  check(!kicked, 'held pressure turned into a kick');
}

// Pressure jogs by itself and sprints only while Shift is held.
{
  const s = setup();
  s.foe.pos.set(30, 0, 6); give(s.m, s.foe, -0.5); s.tick();
  s.inp.press('KeyJ'); s.tick(10);
  check(s.c.press && !s.h.input.sprint, 'pressure should not sprint by itself');
  s.inp.press('ShiftLeft'); s.tick(2);
  check(s.c.press && s.h.input.sprint, 'Shift should sprint while pressing');
  s.inp.release('ShiftLeft'); s.tick(2);
  check(s.c.press && !s.h.input.sprint, 'letting go of Shift stops the sprint');
}

// Holding pressure carries on after any other button, a slide included.
for (const other of ['KeyK', 'Space', 'KeyX', 'ShiftLeft', 'KeyE', 'KeyS']) {
  const s = setup();
  s.foe.pos.set(30, 0, 6); give(s.m, s.foe, -0.5);
  s.tick();
  s.inp.press('KeyJ'); s.tick(30);
  s.inp.press(other); s.tick(4); s.inp.release(other);
  s.tick(65);
  check(s.c.press && s.h.stun <= 0 && s.h.vel.lenXZ() > 3, `${other} interrupted held pressure`);
  s.m.state = 'halftime'; s.m.stateTime = -9; s.c.update(1 / 60, true);
  check(!s.c.press, 'no pressing while play is stopped');
  s.m.state = 'play'; s.c.update(1 / 60, true);
  check(s.c.press, 'held pressure should resume when play does');
  s.inp.release('KeyJ'); s.c.update(1 / 60, true);
  check(!s.c.press, 'letting go stops the pressure');
}

// With Shift held you sprint straight on after a missed tackle or a slide.
for (const move of ['miss', 'slide']) {
  const s = setup();
  s.foe.pos.set(1.2, 0, 0); give(s.m, s.foe, -0.3); s.tick();
  s.inp.press('KeyW'); s.inp.press('ShiftLeft'); s.tick(2);
  if (move === 'miss') { const rng = s.m.rng; s.m.rng = () => 0.999; check(!s.m.tackle(s.h), 'this tackle should miss'); s.m.rng = rng; } else {
    s.foe.pos.set(-40, 0, 25); s.m.ball.reset(-30, 20);
    s.m.slideTackle(s.h);
    for (let i = 0; i < 80 && s.h.slide > 0; i++) s.tick();
  }
  check(s.h.stun <= 0, `${move} should not freeze you while sprinting`);
  s.foe.pos.set(-40, 0, 25); s.m.ball.reset(-30, 20);
  s.tick(30);
  check(s.h.input.sprint && s.h.vel.lenXZ() > 6.5, `no sprint after ${move}: ${s.h.vel.lenXZ().toFixed(1)} m/s`);
}

// Pausing (or leaving the window) while charging does not kick the ball.
{
  const s = setup();
  give(s.m, s.h); s.tick();
  s.inp.press('KeyJ'); s.tick(10);
  check(s.c.charge, 'should be charging');
  s.inp.keys.clear(); s.inp.dropped = true; // what Input.releaseAll does
  s.tick(5);
  check(!s.c.charge && !s.c.buffered && s.m.ball.owner === s.h, 'pausing while charging kicked the ball');
}

// Holding the first button as they win the ball becomes Pressure, not a shot.
{
  const s = setup();
  give(s.m, s.m.teams[0].players[5]); s.tick();
  s.inp.press('KeyJ'); s.tick(5);
  check(s.c.charge, 'waiting for a pass, the button charges a first-time shot');
  s.foe.pos.set(12, 0, 0); give(s.m, s.foe, -0.5); s.tick(3);
  check(s.c.press && !s.c.charge && s.h.input.pressing, 'holding on should press once they have it');
}

// Holding pressure brings the teammates along.
{
  const spread = (pressing) => {
    let sum = 0, n = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const m = new Match({ humanTeam: 0, seed, autoSwitch: false });
      m.state = 'play'; m.restart = null;
      const foe = m.teams[1].players[6];
      give(m, foe);
      for (let i = 0; i < 120 * 3; i++) {
        m.human.input.pressing = pressing;
        foe.pos.set(0, 0, 0); give(m, foe); foe.ai.decide = 9; // keeps it, unmoved
        m.update(1 / 120);
        if (i < 120) continue;
        const near = m.teams[0].players.filter((p) => p !== m.human && p.role !== 'GK').map((p) => p.pos.distXZ(m.ball.pos)).sort((a, b) => a - b);
        sum += near[0] + near[1] + near[2] + near[3]; n += 4;
      }
    }
    return sum / n;
  };
  const alone = spread(false), together = spread(true);
  console.log(`nearest four teammates to the ball: ${alone.toFixed(1)} m, while you press ${together.toFixed(1)} m`);
  check(together < alone - 1, 'teammates should press with you');
}

// The switch button also takes you to a teammate on the ball, unless you play one player.
{
  const s = setup();
  give(s.m, s.m.teams[0].players[5]);
  s.inp.press('KeyK'); s.c.update(1 / 60, true);
  check(s.m.human === s.m.teams[0].players[5] && !s.m.passRequest, 'low button should switch to the ball carrier');
}

// Playing one player: the position you chose, or the nearest thing to it.
for (const [position, formation, index] of [['LB', '4-3-3', 1], ['RW', '4-3-3', 10], ['CDM', '4-3-3', 6], ['LW', '4-4-2', 5], ['ST', '4-3-3', 9], ['GK', '4-3-3', 9], ['??', '4-3-3', 9]]) {
  const m = new Match({ humanTeam: 0, playerLock: true, position, tactics: [{ formation }, null] });
  check(m.human.index === index, `${position} in a ${formation} should be player ${index}, not ${m.human.index}`);
  m.switchToBest();
  check(m.human.index === index, 'and stay so');
}
check(new Match({ arena: 'cage', humanTeam: 0, playerLock: true, position: 'CB' }).human.index === 1, 'cage positions');
new Match({ humanTeam: 0 }); // back to the full pitch

// Space with the ball: it goes up, you stay down. Then it is a volley, or it comes back to your feet.
{
  const s = setup();
  give(s.m, s.h); s.tick(2);
  s.inp.press('Space');
  let high = 0, jumped = 0;
  s.tick(70, () => { s.inp.release('Space'); high = Math.max(high, s.m.ball.pos.y); jumped = Math.max(jumped, s.h.pos.y); });
  check(high > 0.9 && high < 1.5 && jumped === 0, `the ball should go up, not you: ${high.toFixed(2)} ${jumped}`);
  check(s.m.ball.owner === s.h, 'and come back to your feet');
  const hit = (flick) => {
    s.h.noTouch = 0; give(s.m, s.h); s.m.ball.pos.x = s.h.pos.x + 0.5; s.tick(2); s.m.drainEvents();
    if (flick) { s.inp.press('Space'); s.tick(8); s.inp.release('Space'); }
    s.inp.press('KeyJ'); s.tick(18); s.inp.release('KeyJ');
    let kick; s.tick(4, () => { kick ||= s.m.drainEvents().find((e) => e.type === 'kick'); });
    return kick;
  };
  const plain = hit(false); s.tick(60);
  const volley = hit(true);
  check(plain && !plain.volley && volley?.volley && volley.strength > plain.strength, `a volley should be harder: ${plain?.strength} ${volley?.strength}`);
  s.m.ball.reset(20, 20); s.m.ball.owner = null; s.tick(30);
  s.inp.press('Space'); let up = 0; s.tick(20, () => { up = Math.max(up, s.h.pos.y); });
  check(up > 0.3, 'without the ball you jump');
}

// The dotted path is where the kick really goes, and another button calls it off.
for (const [key, action] of [['KeyJ', 'shot'], ['KeyC', 'lob'], ['KeyK', 'pass']]) {
  const s = setup();
  const dir = s.m.teams[0].attackDir;
  s.h.pos.set(dir * 30, 0, 4); s.c.yaw = dir > 0 ? 0 : Math.PI; s.c.pitch = 0;
  give(s.m, s.h, 0.5 * dir);
  s.inp.press(key);
  for (let i = 0; i < 25; i++) { s.c.update(1 / 60, true); s.inp.pressed.clear(); }
  check(s.c.path.length > 5, `${action} should show a path`);
  const before = JSON.stringify([s.m.ball.pos, s.m.ball.vel, s.m.time]);
  s.m.rng = () => 0.5; // struck perfectly
  const path = s.c.path.map((p) => p.clone());
  s.m.previewKick(s.h, s.c.kickSpec({ action, power: s.c.power, curl: 0 }, s.h, { x: dir, y: 0, z: 0 }, s.c.aimPoint, true), []);
  check(before === JSON.stringify([s.m.ball.pos, s.m.ball.vel, s.m.time]), 'looking ahead should not touch the match');
  const spec = s.c.kickSpec({ action, power: s.c.power, curl: 0 }, s.h, { x: dir, y: 0, z: 0 }, s.c.aimPoint, true);
  check(s.m.kick(s.h, spec), `${action} should be struck`);
  let worst = 0;
  for (let i = 1; i < path.length - 1; i++) { for (let n = 0; n < 4; n++) s.m.ball.step(1 / 120); worst = Math.max(worst, s.m.ball.pos.distXZ(path[i]), Math.abs(s.m.ball.pos.y - path[i].y)); }
  check(worst < 0.05, `${action} should follow its path, was ${worst.toFixed(2)} m off`);

  const off = setup();
  give(off.m, off.h); off.tick();
  give(off.m, off.h);
  off.inp.press(key); off.tick(6, () => give(off.m, off.h));
  check(off.c.charge?.action === action, 'charging');
  const other = key === 'KeyK' ? 'KeyC' : 'KeyK';
  off.inp.press(other); off.tick(2, () => give(off.m, off.h));
  check(!off.c.charge && off.c.path.length === 0, 'another button should cancel the kick');
  off.inp.release(other); off.inp.release(key); off.tick(3, () => give(off.m, off.h));
  check(off.m.lastKick.player !== off.h && !off.c.buffered, 'and letting go should not kick');
}

// Switching looks where the new player was looking, not where you were.
{
  const s = setup();
  give(s.m, s.foe); s.tick();
  s.c.yaw = 1; s.c.pitch = 0.5;
  const mate = s.m.teams[0].players[5];
  mate.yaw = -2;
  s.m.setHuman(mate); s.c.takeOver();
  check(s.c.yaw === -2 && s.c.pitch < 0, 'should look where the new player was looking');
  s.c.update(1 / 60, true);
  check(Math.abs(s.c.yaw + 2) < 1e-9, 'the look should not jump again');
}

// Slide goes at the ball even when not looking straight at it, and mostly gets it.
{
  let hits = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = setup(seed);
    s.foe.pos.set(3, 0, 1.6);
    give(s.m, s.foe, -0.5);
    s.tick(); s.c.yaw = 0;
    s.foe.pos.set(3, 0, 1.6); give(s.m, s.foe, -0.5);
    s.inp.press('KeyK'); s.tick();
    check(s.h.slide > 0, 'low button should slide when defending');
    check(s.h.yaw > 0.2, 'slide should turn toward the ball');
    let hit = false;
    s.tick(40, () => { hit ||= s.m.lastTouch === s.h || s.m.ball.lastTouch === s.h || s.m.ball.owner !== s.foe; });
    if (hit) hits++;
  }
  console.log({ slideHits: `${hits}/30` });
  check(hits >= 17, 'slide should knock the ball loose');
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
// Passing, lofting or shooting leaves you where you are without smart switching,
// even when the button is pressed again straight after. With it you become the
// teammate who gets the ball.
for (const autoSwitch of [false, true]) for (const keyName of ['KeyJ', 'KeyK', 'KeyC']) {
  const s = setup();
  s.m.opts.autoSwitch = autoSwitch;
  give(s.m, s.h);
  s.inp.press(keyName); s.tick(12);
  s.inp.release(keyName); give(s.m, s.h); s.h.noTouch = 0; s.tick(2);
  check(s.m.lastKick.player === s.h, `${keyName} should have kicked`);
  s.inp.press(keyName); s.tick(5); s.inp.release(keyName);
  check(s.m.human === s.h, `${keyName} changed player straight away`);
  const mate = s.m.teams[0].players[5];
  for (let i = 0; i < 20; i++) { give(s.m, mate); s.tick(); }
  check(s.m.human === (autoSwitch ? mate : s.h), `wrong player after ${keyName} reached a teammate (auto-switch ${autoSwitch})`);
}
// The other team winning it straight after your kick does not turn a late press into a switch.
{
  const s = setup();
  give(s.m, s.foe);
  s.m.lastKick = { time: s.m.time, player: s.h, kind: 'lob', speed: 10 };
  s.inp.press('KeyC'); s.tick();
  check(s.m.human === s.h, 'late press after a kick switched player');
}
// Tab keeps your eyes on the ball until you press it again; with the ball at your feet you look where you like.
{
  const s = setup(), tab = () => { s.inp.pressed.add('Tab'); s.tick(); };
  const off = () => { const e = s.c.eye(), d = s.c.lookDir(), b = s.m.ball.pos, x = b.x - e.x, y = b.y - e.y, q = b.z - e.z; return Math.acos(Math.min(1, (x * d.x + y * d.y + q * d.z) / Math.hypot(x, y, q))); };
  const roll = (x, z0) => { s.m.ball.reset(s.h.pos.x + x, s.h.pos.z + z0); s.m.ball.vel.set(0, 0, 6); };
  roll(-15, 4); s.tick(20); check(off() > 1, 'unlocked: your own view');
  tab(); s.tick(40); check(off() < 0.08, `locked: eyes on the ball (${off().toFixed(2)})`);
  s.inp.mouse.dx = 300; s.tick(5); s.inp.mouse.dx = 0; check(off() < 0.08, 'the mouse does not pull you off it');
  give(s.m, s.h); s.inp.mouse.dx = 100; const yaw = s.c.yaw; s.tick(3); s.inp.mouse.dx = 0; check(Math.abs(s.c.yaw - yaw) > 0.3, 'your ball: look freely');
  check(s.c.locked, 'your ball: still locked');
  s.m.ball.owner = null; roll(15, -9); s.tick(20); check(off() < 0.08, 'and back on the ball once it has gone');
  tab(); roll(-15, 9); s.m.ball.vel.set(0, 0, 0); const was = s.c.yaw; s.tick(20); check(Math.abs(s.c.yaw - was) < 0.01, 'pressed again: unlocked');
}
// Auto play: the computer plays you, until you touch the controls and again a moment after.
{
  const m = new Match({ humanTeam: 0, seed: 11, autoSwitch: true }), inp = new FakeInput(), c = new HumanController(m, inp, { sensitivity: 1 });
  let far = 0, kicks = 0, was = m.human.pos.clone();
  const run = (secs) => { for (let i = 0; i < secs * 60; i++) { c.update(1 / 60, true); inp.pressed.clear(); m.update(1 / 120); m.update(1 / 120); far += Math.min(1, was.distXZ(m.human.pos)); was = m.human.pos.clone(); kicks += m.drainEvents().filter((e) => e.type === 'kick' && e.player.team === 0).length; } };
  run(4); check(far < 1 && m.state === 'restart', 'without it, your kick-off waits for you');
  inp.pressed.add('KeyG'); run(30); check(far > 40 && kicks > 2 && m.auto, `auto play plays (${far.toFixed(0)} m, ${kicks} kicks)`);
  inp.mouse.dx = 1; run(0.5); inp.mouse.dx = 0; check(m.auto, 'looking around leaves it on');
  let told = null; c.onAuto = (on) => { told = on; };
  inp.keys.add('KeyW'); run(0.1); check(!m.auto && !c.auto && m.human.isHuman && told === false, 'start playing and it is off');
  inp.pressed.add('KeyG'); run(0.5); check(m.auto, 'switched on with a key still held it stays on');
  inp.keys.clear(); run(0.1); inp.keys.add('KeyW'); run(0.1); inp.keys.clear(); run(3); check(!m.auto && m.human.isHuman, 'and off it stays');
  inp.pressed.add('KeyG'); run(0.1); check(m.auto, 'G: on'); inp.pressed.add('KeyG'); run(0.1); check(!m.auto && m.human.isHuman, 'G: off');
}
// A corner of your team is yours to take, however you switch.
for (const opts of [{ autoSwitch: true }, { autoSwitch: false }, { playerLock: true, position: 'LB' }]) {
  const m = new Match({ humanTeam: 0, seed: 4, ...opts }), dir = m.teams[0].attackDir;
  m.beginRestart('corner', 0, new V3(dir * (HALF_L - 0.4), 0, HALF_W - 0.4));
  check(m.restart.taker === m.human && m.human.isHuman, `a teammate takes your corner: ${JSON.stringify(opts)}`);
}
// Taking over someone who has just jumped for the ball: they come down, you only jump when you say so.
{
  const s = setup(), mate = s.m.teams[0].players[5];
  mate.pos.y = 0.1; mate.jumpV = 3; s.m.setHuman(mate);
  s.m.update(1 / 120); check(mate.pos.y < 0.1, 'a switch should not hand you a jump');
}
// Tackling is up to you: nothing happens next to someone with the ball until you press.
for (const press of [false, true]) {
  let went = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const s = setup(seed), tackle = s.m.tackle.bind(s.m);
    s.m.tackle = (p) => { if (p === s.h && p.tackleCd <= 0) went++; return tackle(p); };
    s.foe.pos.set(1.3, 0, 0); s.foe.yaw = Math.PI; give(s.m, s.foe, -0.4); s.tick();
    if (press) s.inp.press('KeyJ');
    s.tick(15);
  }
  check(press ? went >= 4 : went === 0, `tackles ${press ? 'with' : 'without'} Pressure: ${went}`);
}
// A tackle takes more out of you than running flat out for as long, and a slide the most.
{
  const cost = (act) => { const { m, h, foe } = setup(); give(m, foe); h.pos.set(foe.pos.x + 1, 0, foe.pos.z); h.stamina = 0.9; h.tackleCd = 0; act(m, h); return 0.9 - h.stamina; };
  const stand = cost((m, h) => m.tackle(h)), slide = cost((m, h) => m.slideTackle(h));
  check(Math.abs(cost((m, h) => { m.cage = true; m.tackle(h); }) * 3 - stand) < 1e-9 && Math.abs(cost((m, h) => { m.cage = true; m.slideTackle(h); }) * 3 - slide) < 1e-9, 'tackles should cost a third in the cage');
  const by = (role) => cost((m, h) => { h.role = role; m.tackle(h); });
  check(by('FWD') > by('MID') && by('MID') > by('DEF'), 'a tackle should take the most out of a striker');
  check(stand > 0.026 * 0.9 && slide > 0.026 * 1.4 && slide > stand, `tackles should cost more than sprinting: ${stand} ${slide}`);
}
// Smart switching.
{
  const smart = (place) => {
    const s = setup();
    s.m.opts.autoSwitch = true;
    const mates = s.m.teams[0].players, dir = s.m.teams[0].attackDir;
    for (const p of s.m.players) p.pos.set(-48 * dir, 0, p.index * 3 - 15);
    s.foe.pos.set(0, 0, 0); give(s.m, s.foe);
    s.m.time = 100; s.m.teams[1].wonAt = 90; s.m.lastKick = { time: 0, player: null };
    place(s, mates, dir);
    return { ...s, mates, dir };
  };
  const settle = (s) => { s.m.autoSwitch(); s.m.time += 0.2; s.m.autoSwitch(); };
  // Defending, or with the ball loose: whoever is closest, but not in a blink.
  const beaten = smart((s, t, dir) => { s.h.pos.set(25 * dir, 0, 0); t[5].pos.set(9 * dir, 0, 0); t[3].pos.set(-7 * dir, 0, 0); });
  beaten.m.autoSwitch();
  check(beaten.m.human === beaten.h, 'should wait until the lead is clear');
  settle(beaten);
  check(beaten.m.human === beaten.mates[3], 'should take over the closest player');
  const loose = smart((s, t, dir) => { s.h.pos.set(25 * dir, 0, 0); t[3].pos.set(-7 * dir, 0, 0); s.m.ball.owner = null; });
  settle(loose);
  check(loose.m.human === loose.mates[3], 'should take over the player closest to a loose ball');
  // Never the goalkeeper.
  const keeper = smart((s, t, dir) => { s.h.pos.set(25 * dir, 0, 0); t[0].pos.set(1, 0, 0); t[4].pos.set(-12 * dir, 0, 0); });
  settle(keeper);
  check(keeper.m.human === keeper.mates[4], 'should skip the goalkeeper');
  // A teammate on the ball, and the one a pass is on its way to once it is nearer them.
  const won = smart((s, t) => { t[6].pos.set(10, 0, 5); give(s.m, t[6]); });
  settle(won);
  check(won.m.human === won.mates[6], 'should take over the teammate on the ball');
  const pass = smart((s, t) => { s.h.pos.set(0, 0, 0); t[7].pos.set(20, 0, 0); t[6].pos.set(6, 0, 1); s.m.ball.owner = null; s.m.passTarget = t[7]; s.m.ball.reset(6, 0); });
  settle(pass);
  check(pass.m.human === pass.h, 'should not jump to someone the pass goes by');
  pass.m.ball.reset(13, 0); settle(pass);
  check(pass.m.human === pass.mates[7], 'should take over the receiver as the pass gets near');
  // A teammate who gets the ball is you on the very next step, however recent the last switch.
  const quick = smart(() => {}); quick.m.switchToBest(quick.mates[8]); quick.m.ball.owner = quick.mates[7]; quick.m.autoSwitch();
  check(quick.m.human === quick.mates[7], 'should be the teammate who just got the ball at once');
  // Pressure stays held across the switch.
  beaten.c.lastHuman = beaten.h; beaten.c.press = { slot: 0, near: 0 }; beaten.inp.keys.add('KeyJ');
  beaten.c.update(1 / 60, true);
  check(beaten.c.press && beaten.m.human.input.move.lenXZ() > 0.5, 'held pressure should carry over to the new player');
  // Level with a teammate: stay. Picked by hand: stay for a moment.
  const level = smart((s, t, dir) => { s.h.pos.set(4 * dir, 0, 0); t[3].pos.set(-3.5 * dir, 0, 0); });
  settle(level);
  check(level.m.human === level.h, 'should not flicker between two players side by side');
  const picked = smart((s, t, dir) => { s.h.pos.set(25 * dir, 0, 0); t[3].pos.set(-7 * dir, 0, 0); });
  picked.m.switchToBest(picked.mates[8]); settle(picked);
  check(picked.m.human === picked.mates[8], 'a hand-picked player should stay for a moment');
  picked.m.time += 2; settle(picked);
  check(picked.m.human === picked.mates[3], 'then the closest again');
  // By hand: best, then next best, never bouncing back; and the ball carrier when we have it.
  const tab = smart((s, t, dir) => { s.h.pos.set(25 * dir, 0, 0); t[3].pos.set(-7 * dir, 0, 0); t[4].pos.set(-12 * dir, 0, 0); });
  tab.m.switchToBest(); const first = tab.m.human;
  tab.m.switchToBest(); const second = tab.m.human;
  check(first === tab.mates[3] && second === tab.mates[4], 'switching should go to the best, then the next best');
  const ours = smart((s, t, dir) => { t[7].pos.set(20, 0, 20); t[3].pos.set(1 * dir, 0, 1); give(s.m, t[7]); });
  ours.m.switchToBest();
  check(ours.m.human === ours.mates[7], 'switching should go to the teammate with the ball');
  // Broadcast: the teammate under the cursor.
  const point = smart((s, t) => { t[6].pos.set(30, 0, 20); s.c.cursor = t[6].pos.clone(); });
  point.inp.press('Tab'); point.c.update(1 / 60, false);
  check(point.m.human === point.h, 'Tab does nothing');
  point.inp.press('KeyC'); point.c.update(1 / 60, false);
  check(point.m.human === point.mates[6], 'Switch should pick the teammate under the cursor');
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
  // The ball goes exactly where you point, curled or not, whoever is near it,
  // and the line on the grass ends there.
  for (const key of ['KeyK', 'KeyC']) for (const curve of [null, 'KeyQ', 'KeyE']) for (const [x, z] of [[8, -9], [20, 11], [-14, 6], [34, -16]]) {
    let path;
    const s = cast(key, at(x, 0, z), (t) => {
      const mate = t.m.teams[0].players[5]; mate.pos.set(x + 2, 0, z + 2); mate.vel.set(5, 0, -4); // running past the spot
      if (curve) t.inp.press(curve);
      const go = t.m.previewKick.bind(t.m); t.m.previewKick = (...a) => { const out = go(...a); path = out.map((q) => q.clone()); return out; };
    });
    const b = s.m.ball, spot = at(x, 0, z);
    check(path.at(-1).distXZ(spot) < 0.35, `${key} ${curve} line should end at the cursor at ${x},${z}, was ${path.at(-1).distXZ(spot).toFixed(2)} m off`);
    let near = 99;
    for (let i = 0; i < 480; i++) { b.step(1 / 120); if (key === 'KeyK' || b.pos.y < 0.3) near = Math.min(near, b.pos.distXZ(spot)); }
    check(near < 0.35, `${key} ${curve} should reach the cursor at ${x},${z}, was ${near.toFixed(2)} m off`);
  }
  for (const curve of [null, 'KeyQ', 'KeyE']) for (const z of [-3, 0, 3]) {
    const s = cast('KeyJ', at(52.5, 1.5, z), (t) => { t.h.pos.set(28, 0, -6); t.m.ball.pos.set(28.4, 0.11, -6); if (curve) t.inp.press(curve); });
    const b = s.m.ball; b.events.length = 0;
    let i = 0; while (b.pos.x < 52.5 && i++ < 600) b.step(1 / 120);
    check(Math.hypot(b.pos.z - z, b.pos.y - 1.5) < 0.4, `shot ${curve} should hit the spot in the goal, was ${b.pos.z.toFixed(2)},${b.pos.y.toFixed(2)} for ${z},1.5`);
  }
  const mate = cast('KeyK', at(8, 0, -9), (s) => s.m.teams[0].players[5].pos.set(8, 0, -10));
  check(mate.m.passTarget === mate.m.teams[0].players[5], 'pointing at a teammate should pass to them');
  // Help with your aim. Just past the post or over the bar still goes in.
  for (const [y, z] of [[1.5, 5.4], [1, -5.6], [4, 0]]) {
    const { m: { ball: b } } = cast('KeyJ', at(52.5, y, z), (t) => { t.h.pos.set(34, 0, 4); t.m.ball.pos.set(34.4, 0.11, 4); });
    let i = 0; while (b.pos.x < 52.5 && i++ < 600) b.step(1 / 120);
    check(Math.abs(b.pos.z) < 3.66 && b.pos.y < 2.44, `a near miss at ${z},${y} should go in, was ${b.pos.z.toFixed(2)},${b.pos.y.toFixed(2)}`);
  }
  // First person: the crosshair on a teammate who is running plays it to where they will be; short of them it goes to that spot.
  for (const [key, action] of [['KeyK', 'pass'], ['KeyC', 'lob']]) for (const pitch of [-0.04, -0.5]) {
    const s = setup(), mate = s.m.teams[0].players[5];
    give(s.m, s.h); mate.pos.set(20, 0, 1); mate.vel.set(0, 0, 5); s.c.update(1 / 60, true); s.c.yaw = Math.atan2(1, 20); s.c.pitch = pitch;
    s.inp.press(key); for (let i = 0; i < 20; i++) { s.c.update(1 / 60, true); s.inp.pressed.clear(); }
    s.inp.release(key); s.h.noTouch = 0; s.c.update(1 / 60, true);
    let near = 99; const b = s.m.ball;
    for (let i = 0; i < 400; i++) { b.step(1 / 120); if (b.pos.y < 1.2) near = Math.min(near, b.pos.distXZ(mate.pos.clone().addScaled(mate.vel, i / 120))); }
    check(s.m.lastKick.kind === action && (pitch > -0.1 ? near < 1.2 && s.m.passTarget === mate : near > 1.2), `${action} at ${pitch}: ${near.toFixed(1)} m from the runner`);
  }
  const goal = cast('KeyJ', at(52.5, 1.5, 3));
  check(goal.m.lastKick.kind === 'shot' && Math.abs(angle(goal) - Math.atan2(3, 52)) < 0.1, 'pointing at the goal should shoot there');
}

check(ACTIONS.defend[2] === 'switch', 'switch slot');

// Out of energy with Shift still down: you jog, get some back and sprint on by yourself.
{
  const s = setup(4); s.foe.pos.set(-30, 0, 20);
  s.inp.press('ShiftLeft'); s.inp.press('KeyW');
  const run = () => { s.h.pos.set(0, 0, 0); s.tick(); return Math.hypot(s.h.vel.x, s.h.vel.z); };
  for (let i = 0; i < 60; i++) run();
  const fast = run();
  s.h.stamina = 0.03 * s.h.maxStamina;
  for (let i = 0; i < 60; i++) run();
  const slow = run();
  let secs = 1; while (run() < slow + 1 && secs < 20) secs += 1 / 60;
  console.log({ sprint: fast.toFixed(1), spent: slow.toFixed(1), againAfter: `${secs.toFixed(1)} s` });
  check(slow < fast - 1 && secs < 12 && s.h.breath > 0.13, 'holding Shift should sprint again once there is a good part of the energy back');
}

// Energy comes back one and a half times as fast as sprinting takes it, standing or jogging, on the grass and in the cage.
{
  for (const pant of [1, 3.5]) {
    const { h } = setup(4); h.pant = pant; h.attrs.stamina = 0.8; h.tire = 0; h.fit = 1; h.stamina = 0.7;
    const go = (sprint, x) => { h.input.move.set(x, 0, 0); h.input.sprint = sprint; for (let i = 0; i < 120; i++) h.step(1 / 120, false); const was = h.stamina; for (let i = 0; i < 60; i++) h.step(1 / 120, false); return h.stamina - was; };
    const lost = -go(true, 1), jog = go(false, 1), rest = go(false, 0);
    check(lost > 0 && Math.abs(jog / lost - 1.5) < 0.01 && Math.abs(rest / lost - 1.5) < 0.01, `energy: ${lost} lost, ${jog} back jogging, ${rest} standing`);
  }
}

// Shift held through a replay or a menu still counts afterwards.
{
  const { Input } = await import('../src/input.js');
  const on = {}, add = (type, f) => { on[type] = f; };
  Object.assign(globalThis, { addEventListener: add, document: { addEventListener() {} } });
  const input = new Input({ addEventListener() {} });
  on.keydown({ code: 'ShiftLeft', shiftKey: true, target: {} });
  input.releaseAll();
  on.mousemove({ shiftKey: true });
  check(input.down('ShiftLeft'), 'Shift was forgotten');
  on.keyup({ code: 'ShiftLeft', shiftKey: false });
  check(!input.down('ShiftLeft'), 'Shift stuck');
}

// Good defenders are back on their feet sooner after a slide.
{
  const down = (defend) => {
    const s = setup(3); s.h.attrs.defend = defend;
    s.foe.pos.set(3, 0, 1.6); give(s.m, s.foe, -0.5); s.tick(); s.c.yaw = 0;
    s.inp.press('KeyK'); s.tick(); s.inp.release('KeyK');
    let n = 0; while ((s.h.slide > 0 || s.h.stun > 0) && n < 400) { s.tick(); n++; }
    return n;
  };
  const [good, poor] = [down(0.95), down(0.6)];
  console.log({ slideAndUp: `${good} ticks with 95, ${poor} with 60` });
  check(good < poor && poor < 400, 'defending should get you up faster');
}

// Close to goal with the ball: teammates get out of the way of your shot, and leave it alone once it is on its way.
{
  const s = setup(), m = s.m, dir = m.teams[0].attackDir, mate = m.teams[0].players[8];
  for (const p of m.players) if (p !== s.h) p.pos.set(-40 * dir, 0, p.index * 3 - 15);
  s.h.pos.set(34 * dir, 0, 3); mate.pos.set(44 * dir, 0, 1); give(m, s.h, 0.5 * dir);
  const off = () => Math.abs(mate.pos.z - 3 * (1 - (mate.pos.x * dir - 34) / 18.5));
  for (let i = 0; i < 180; i++) m.update(1 / 120);
  check(off() > 3, `a teammate stands in the way of your shot: ${off().toFixed(1)} m off the line`);
  // Yours to run for before they touch it, not at the touch.
  const w = setup(), t = w.m.teams[0].players[8];
  w.m.opts.autoSwitch = true;
  for (const p of w.m.players) if (p !== w.h) p.pos.set(-45, 0, p.index * 3 - 30);
  w.m.time = 100; w.m.lastOwnerTeam = 0; w.h.pos.set(0, 0, 0); t.pos.set(9, 0, 0); w.m.ball.owner = null; w.m.ball.reset(3, 0); w.m.ball.vel.set(8, 0, 0);
  for (let i = 0; i < 12; i++) w.m.update(1 / 120);
  check(w.m.human === t && w.m.ball.owner !== t, 'should be the teammate who gets to a loose ball first before they touch it');
}
// A keeper is solid, also when the gloves miss it: nothing rolls through a diving one.
for (const at of [0.25, 0.9, 1.5]) {
  const { m } = setup(), gk = m.teams[1].players[0], gx = m.goalX(1), out = -Math.sign(gx);
  for (const p of m.players) if (p !== gk) { p.pos.set(-gx * 0.9, 0, p.index * 3 - 30); p.stun = 9; }
  gk.pos.set(gx + out * 2, 0, 0); gk.vel.set(0, 0, 0); gk.yaw = out > 0 ? 0 : Math.PI; gk.startDive(0, 0.8, 1.5, 0.3);
  for (let i = 0; i < 24; i++) m.update(1 / 120);
  m.rng = () => 0.999; m.lastKick = { time: m.time, player: m.teams[0].players[9], kind: 'shot' };
  m.ball.owner = null; m.ball.reset(gk.pos.x + out * 1.2, gk.pos.z + at); m.ball.vel.set(-out * 15, 0, 0); m.ball.pos.y = 0.35;
  let behind = false; for (let i = 0; i < 24; i++) { m.update(1 / 120); behind ||= (m.ball.pos.x - gk.pos.x) * out < -0.6; }
  check(!behind, `the ball went through a diving keeper ${at} m from the feet`);
}

if (!ok) process.exit(1);
console.log('controls ok');
