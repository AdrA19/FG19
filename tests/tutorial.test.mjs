// Every lesson of the tutorial can be done, by someone who does what it says.
import { Match } from '../src/sim/match.js';
import { HumanController } from '../src/controller.js';
import { Tutorial } from '../src/tutorial.js';
import { angleDiff } from '../src/sim/vec.js';

globalThis.document = { querySelectorAll: () => [] };
const cls = { add() {}, remove() {}, toggle() {} };
const parts = {}, el = { classList: cls, querySelector: (q) => (parts[q] ||= { style: {} }) };
class Keys {
  held = new Set(); pressed = new Set(); stick = { x: 0, y: 0, sprint: false }; mouse = { dx: 0, dy: 0 };
  down(c) { return this.held.has(c); }
  hit(c) { return this.pressed.has(c); }
  btn() { return false; }
  btnHit() { return false; }
  press(c) { if (!this.held.has(c)) { this.held.add(c); this.pressed.add(c); } }
  up(...c) { for (const x of c) this.held.delete(x); }
}

let failed = 0;
function run(solo) {
  let match, control, opened = 0, saved = 0;
  const input = new Keys();
  const stage = (practice) => { match = new Match({ humanTeam: 0, seed: 11, practice, playerLock: solo, autoSwitch: !solo }); match.setupPractice(); control = new HumanController(match, input, { sensitivity: 1, invertY: false }); };
  let fps = true;
  const t = new Tutorial({ input, controllerOf: () => control, matchOf: () => match, touch: false, solo, fps: true, stage, tick() {}, el, learned: [], save: () => saved++, menu: () => opened++ });
  stage('keeper');
  t.go(0);
  const HARD = 'KeyJ', LOW = 'KeyK', LOFT = 'KeyL';
  const look = (x, z, y = null) => { const e = control.eye(); control.yaw += angleDiff(control.yaw, Math.atan2(z - e.z, x - e.x)); if (y !== null) control.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
  const hold = (key, i, n = 20) => { const at = i % 90; if (at === 30) input.press(key); if (at === 30 + n) input.up(key); };
  const goal = (i) => { const gx = match.attackGoalX(0); look(gx, i % 180 < 90 ? 3 : -3, 1.2); };
  const toBall = () => look(match.ball.pos.x, match.ball.pos.z, 0.3);
  // What a player would do, frame by frame.
  const doIt = {
    'Look around': () => { control.yaw += 0.05; }, Move: () => input.press('KeyW'), Sprint: () => { input.press('KeyW'); input.press('ShiftLeft'); },
    Zoom: () => t.event({ type: 'zoom' }), 'Lock on to the ball': (i) => { if (i === 20 || i === 60) input.press('Tab'); else input.up('Tab'); }, Camera: (i) => { fps = i < 20 || i > 40; },
    Dribble: () => input.press('KeyW'), 'Close control': () => { input.press('KeyW'); input.press('KeyX'); },
    'Break ankles': (i) => { input.press('KeyW'); if (i % 80 === 60) control.yaw += 1.5; },
    'Low pass': (i) => hold(LOW, i), 'Lofted ball': (i) => hold(LOFT, i), Shoot: (i) => { goal(i); hold(HARD, i); }, Score: (i) => { goal(i); if (i % 90 < 30) input.press('KeyW'); else input.up('KeyW'); hold(HARD, i, 30); },
    'Change your mind': (i) => { if (i === 10) input.press(HARD); if (i === 25) input.press(LOW); if (i === 30) input.up(HARD, LOW); },
    'Curve it': (i) => { goal(i); input.press('KeyE'); hold(HARD, i); }, Volley: (i) => { goal(i); if (i % 90 === 20) input.press('Space'); else input.up('Space'); hold(HARD, i, 10); },
    Header: (i) => { toBall(); if (i % 60 === 50) input.press('Space'); else input.up('Space'); },
    Pressure: () => { toBall(); input.press(HARD); }, 'Slide tackle': (i) => { toBall(); hold(LOW, i, 3); }, 'Switch player': (i) => hold(LOFT, i, 3),
    'Free kick': (i) => { goal(i); hold(HARD, i); }, Corner: (i) => { look(match.attackGoalX(0) * 0.85, 0, 0); hold(LOFT, i); }, 'Throw-in': (i) => { look(match.attackGoalX(0) * 0.6, 0, 0); hold(LOW, i); }, Penalty: (i) => { goal(i); hold(HARD, i); },
    'In goal': (i) => { input.press('KeyD'); hold(HARD, i, 3); },
    'Call for the ball': (i) => hold(LOW, i, 3), Tactics: () => t.event({ type: 'plan' }), 'Attack or defend': (i) => { if (i === 5) match.setTactics(0, { mentality: 2 }); }, 'Auto play': (i) => { if (i === 20 || i === 80) input.press('KeyG'); else input.up('KeyG'); }, 'First-time kick': (i) => { toBall(); if (match.ball.owner !== match.human && t.lost > 0.9) input.press(HARD); else input.up(HARD); },
    'Watch again': (i) => t.event({ type: i ? 'angle' : 'replay' }), 'Save a replay': () => t.event({ type: 'film' }), 'Pause and settings': () => t.event({ type: 'pause' }), 'Controls panel': () => t.event({ type: 'help' }),
  };
  for (let l = 0; l < t.list.length; l++) {
    const { name, info } = t.list[l], act = doIt[name];
    if (info) { t.skip(); continue; }
    let i = 0;
    for (; i < 60 * 45 && t.at === l && !(t.done > 0); i++) {
      act(i);
      control.update(1 / 60, fps);
      match.update(1 / 120); match.update(1 / 120);
      for (const e of match.drainEvents()) t.event(e);
      t.update(1 / 60, fps); input.pressed.clear();
    }
    if (t.at === l && !(t.done > 0)) { console.error('FAIL', solo ? 'one player:' : 'whole team:', name, 'could not be done'); failed++; } else console.log(name, `${(i / 60).toFixed(1)} s`);
    input.held.clear(); input.pressed.clear(); fps = true;
    if (t.at === l) t.next();
  }
  if (!t.finished || opened !== 1) { console.error('FAIL the end does not open the list'); failed++; }
  const [title, , html] = t.sheet();
  if (!failed && title !== 'That’s everything!') { console.error('FAIL', title); failed++; }
  if ((html.match(/data-at/g) || []).length !== t.list.length || saved !== t.learned.length) { console.error('FAIL the list of lessons'); failed++; }
}
run(false); run(true);
process.exit(failed ? 1 : 0);
