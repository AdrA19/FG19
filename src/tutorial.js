// The tutorial: short lessons on the practice pitch. Each one waits until you
// have done the thing, then the next one starts.
import { V3, clamp } from './sim/vec.js';
import { RUN_X, RUN_Z } from './sim/constants.js';

const k = (s) => `<kbd>${s}</kbd>`;
/** How a control is named: the key, or what to touch. */
const names = (touch) => (touch
  ? { move: 'Push the left stick', look: 'Drag on the right side of the screen', sprint: 'Push the stick right to its edge', hard: k('Hard'), low: k('Low'), lofted: k('Lofted'), press: k('Pressure'), slide: k('Slide'), swap: k('Switch'), call: k('Call'), plan: k('Tactics') }
  : { move: `Use ${k('W')} ${k('A')} ${k('S')} ${k('D')}`, look: 'Move the mouse', sprint: `Hold ${k('Shift')} while you run`, hard: k('Left click'), low: k('Right click'), lofted: k('C'), press: k('Left click'), slide: k('Right click'), swap: k('C'), call: k('Right click'), plan: k('T') });

/** The lessons for the way you play. `do` returns how far along you are, 0 to 1. */
function lessons({ touch, solo, fps }) {
  const n = names(touch);
  const kicked = (...kinds) => (t) => (t.seen.some((e) => e.type === 'kick' && e.player.team === 0 && kinds.includes(e.kind)) ? 1 : 0);
  const mine = (t) => { if (t.match.ball.owner?.team !== 0) t.lost += t.dt; else t.lost = 0; if (t.lost > 5) { t.lost = 0; t.match.newBall(); } };
  const theirs = (t) => { if (t.match.ball.owner?.team !== 1) t.lost += t.dt; else t.lost = 0; if (t.lost > 1.6) t.give(1, 9); };
  return [
    fps && { name: 'Look around', text: `${n.look} to look. You see through your player’s eyes, and the crosshair is where you aim.`, do: (t) => (t.sum += Math.abs(t.turned)) / 2.5 },
    { name: 'Move', text: `${n.move} to run.`, do: (t) => (t.sum += t.moved) / 10 },
    { name: 'Sprint', text: `${n.sprint}. It uses energy: the green bar on your card. The better a player’s stamina, the longer the bar and the faster it refills.`, do: (t) => (t.sum += t.me.input.sprint && t.speed > 5.5 ? t.dt : 0) / 1.4 },
    { name: 'Dribble', text: 'The ball stays at your feet. Take it for a run.', start: (t) => t.match.newBall(), do: (t) => { mine(t); return (t.sum += t.match.ball.owner === t.me ? t.moved : 0) / 12; } },
    { name: 'Low pass', text: `Aim at a teammate, hold ${n.low} and let go. Hold longer for a harder pass. The orange line shows where it will go.`, start: (t) => t.match.newBall(), do: (t) => { mine(t); return kicked('pass')(t); } },
    { name: 'Lofted ball', text: `${n.lofted} lifts it over people. Hold it for more distance.`, start: (t) => t.match.newBall(), do: (t) => { mine(t); return kicked('lob')(t); } },
    solo && { name: 'Call for the ball', text: `A teammate has it. Press ${n.call} to ask for a pass.`, start: (t) => t.give(0, 12), do: (t) => { if (t.match.ball.owner === t.me) t.give(0, 12); return t.seen.some((e) => e.type === 'call') ? 1 : 0; } },
    { name: 'Shoot', text: `Aim at the goal, hold ${n.hard} and let go. ${touch ? 'Another button' : 'Any other kick button'} cancels it.`, start: (t) => t.match.setupPractice(), do: (t) => { mine(t); return kicked('shot')(t); } },
    !touch && { name: 'Curve it', text: `Hold ${k('Q')} or ${k('E')} while you kick to bend the ball left or right.`, start: (t) => t.match.setupPractice(), do: (t) => { mine(t); return t.curled > 0 ? kicked('shot', 'pass', 'lob')(t) : 0; } },
    { name: 'Volley', text: `${touch ? 'Flick' : k('Space')} lifts the ball off your foot. Before it lands, hold ${n.hard} and let go to volley it.${touch ? '' : ` Without the ball, ${k('Space')} jumps for a header.`}`, start: (t) => t.match.setupPractice(), do: (t) => { mine(t); return t.seen.some((e) => e.type === 'kick' && e.volley && e.player.team === 0) ? 1 : 0; } },
    { name: 'Score', text: 'Now beat the goalkeeper. The corners are hardest to reach.', start: (t) => t.match.setupPractice(), do: (t) => { mine(t); return t.seen.some((e) => e.type === 'goal' && e.team === 0) ? 1 : 0; } },
    { on: 'defenders', name: 'Pressure', text: `They have the ball. Hold ${n.press} to close them down and take it. Teammates press with you${touch ? '' : `, and ${k('Shift')} makes you sprint`}.`, start: (t) => t.give(1, 9), do: (t) => { theirs(t); return t.seen.some((e) => e.type === 'tackle' && e.player.team === 0) ? 1 : 0; } },
    { on: 'defenders', name: 'Slide tackle', text: `${n.slide} slides in. It reaches further, but miss the ball and it’s a foul.`, start: (t) => t.give(1, 6), do: (t) => { theirs(t); return t.me.slide > 0 ? 1 : 0; } },
    !solo && { on: 'defenders', name: 'Switch player', text: `Press ${n.swap} to become a teammate who is better placed.`, start: (t) => t.give(1, 14), do: (t) => { theirs(t); return t.swapped ? 1 : 0; } },
    { name: 'Tactics', text: `Press ${n.plan} to change your formation, how you play and who plays. Drag the cards to move players. Close it to carry on.`, do: (t) => (t.seen.some((e) => e.type === 'plan') ? 1 : 0) },
    !touch && { name: 'Camera', text: `Press ${k('V')} to change between first person and the TV view.`, do: (t) => (t.fps !== t.fpsAtStart ? 1 : 0) },
  ].filter(Boolean);
}

export class Tutorial {
  /** stage(kind): start practice against 'keeper' or 'defenders'. */
  constructor({ input, controllerOf, matchOf, touch, solo, fps, stage, tick, el }) {
    Object.assign(this, { input, controllerOf, matchOf, stage, tick, el, seen: [], at: -1, on: 'keeper', done: 0 });
    this.list = lessons({ touch, solo, fps });
    el.querySelector('.ls-skip').innerHTML = `Skip this${touch ? '' : k('N')}`;
  }

  get match() { return this.matchOf(); }
  get me() { return this.match.human; }
  get lesson() { return this.list[this.at]; }
  get finished() { return this.at >= this.list.length; }

  next() {
    this.at++;
    this.done = 0; this.sum = 0; this.lost = 0; this.curled = 0; this.seen = []; this.last = null; this.fpsAtStart = undefined;
    const l = this.lesson;
    this.el.classList.remove('passed');
    this.el.classList.toggle('over', this.finished);
    this.el.querySelector('small').textContent = l ? `Lesson ${this.at + 1} of ${this.list.length}` : 'Tutorial';
    this.el.querySelector('b').textContent = l ? l.name : 'That’s everything!';
    this.el.querySelector('p').innerHTML = l ? l.text : 'Keep playing here as long as you like, or start a match. The controls are always listed on the right.';
    this.bar(0);
    if (!l) return;
    const on = l.on || 'keeper';
    if (on !== this.on) { this.on = on; this.stage(on); }
    l.start?.(this);
  }
  bar(v) { this.el.querySelector('s').style.width = `${Math.round(clamp(v, 0, 1) * 100)}%`; }

  /** Everything that happens in the match, as it happens. */
  event(e) { this.seen.push(e); }
  skip() { if (!this.finished) this.next(); }

  update(dt, fps) {
    if (this.finished) { this.seen.length = 0; return; }
    if (this.done > 0) { if ((this.done -= dt) <= 0) this.next(); return; }
    const h = this.me, c = this.controllerOf();
    if (!h) return;
    const { last } = this;
    // Only what you did yourself counts: not a change of player.
    const same = last && last.h === h;
    this.dt = dt; this.fps = fps;
    this.fpsAtStart ??= fps;
    this.moved = same ? Math.min(0.5, Math.hypot(h.pos.x - last.x, h.pos.z - last.z)) : 0;
    this.turned = same ? c.yaw - last.yaw : 0;
    this.speed = Math.hypot(h.vel.x, h.vel.z);
    this.curled = this.input.down('KeyQ') || this.input.down('KeyE') ? 0.8 : this.curled - dt;
    this.swapped = last && last.actions.some((a, i) => a === 'switch' && c.slotHit(i));
    this.last = { h, x: h.pos.x, z: h.pos.z, yaw: c.yaw, actions: [...c.actions] };
    const got = this.lesson.do(this);
    this.seen.length = 0;
    this.bar(got);
    if (got >= 1) { this.done = 0.8; this.el.classList.add('passed'); this.tick(); }
  }

  /** Put the ball at the feet of someone of `team`, `far` metres in front of you. */
  give(team, far) {
    const m = this.match, h = m.human, f = h.facing;
    const p = m.teams[team].players.find((q) => q.role !== 'GK' && q !== h);
    if (!p) return;
    this.lost = 0;
    for (const q of m.players) { q.holding = false; q.ai.hold = 0; }
    p.pos.copy(new V3(clamp(h.pos.x + f.x * far, -RUN_X + 2, RUN_X - 2), 0, clamp(h.pos.z + f.z * far, -RUN_Z + 2, RUN_Z - 2)));
    p.vel.set(0, 0, 0); p.yaw = Math.atan2(h.pos.z - p.pos.z, h.pos.x - p.pos.x); p.stun = p.slide = p.noTouch = 0;
    m.ball.reset(p.pos.x + Math.cos(p.yaw) * 0.5, p.pos.z + Math.sin(p.yaw) * 0.5);
    m.ball.owner = m.ball.lastTouch = p;
    m.lastOwnerTeam = team; m.passTarget = m.passRequest = m.restart = null;
    m.state = 'play'; m.stateTime = 0;
  }
}
