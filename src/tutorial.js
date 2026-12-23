// The tutorial: short lessons on the practice pitch. Each one waits until you
// have done the thing, then the next one starts.
import { V3, clamp } from './sim/vec.js';
import { RUN_X, RUN_Z } from './sim/constants.js';

const k = (s) => `<kbd>${s}</kbd>`;
/** How a control is named: the key, or what to touch. */
const names = (touch) => (touch
  ? { move: 'Push the left stick', look: 'Drag on the right side of the screen', sprint: 'Push the stick right to its edge', hard: k('Hard'), low: k('Low'), lofted: k('Lofted'), press: k('Pressure'), slide: k('Slide'), swap: k('Switch'), call: k('Call'), plan: k('Tactics'), lock: k('Lock on'), auto: k('Auto'), replay: k('Replay'), ball: k('New ball'), jump: k('Jump'), flick: k('Flick') }
  : { move: `Use ${k('W')} ${k('A')} ${k('S')} ${k('D')}`, look: 'Move the mouse', sprint: `Hold ${k('Shift')} while you run`, hard: k('Left click'), low: k('Right click'), lofted: k('C'), press: k('Left click'), slide: k('Right click'), swap: k('C'), call: k('Right click'), plan: k('T'), lock: k('Tab'), auto: k('G'), replay: k('R'), ball: k('B'), jump: k('Space'), flick: k('Space') });

/**
 * The chapters for the way you play: [name, lessons]. `do` returns how far along
 * you are, 0 to 1. `tip` shows when it takes you a while; `act` is the button on
 * the screen that lights up; `on` who you practise against.
 */
function chapters({ touch, solo, fps }) {
  const n = names(touch), saw = (type, ok = () => true) => (t) => (t.seen.some((e) => e.type === type && ok(e)) ? 1 : 0);
  const kicked = (...kinds) => saw('kick', (e) => e.player.team === 0 && kinds.includes(e.kind));
  const lost = (t, team, secs, again) => { t.lost = t.match.ball.owner?.team === team ? 0 : t.lost + t.dt; if (t.lost > secs) { t.lost = 0; again(); } };
  const mine = (t) => lost(t, 0, 5, () => t.match.newBall()), theirs = (t) => lost(t, 1, 1.6, () => t.give(1, 9));
  const withBall = { start: (t) => t.match.newBall() }, atGoal = { start: (t) => t.match.setupPractice() };
  const keep = (done) => (t) => { mine(t); return done(t); };
  /** A set piece, given again until you have taken it. */
  const piece = (type, x, z, done) => ({ start: (t) => t.piece(type, x, z), do: (t) => { if (t.match.state !== 'restart' && (t.lost += t.dt) > 3) t.piece(type, x, z); return done(t); } });
  const twice = (on) => (t) => { if (on(t)) t.sum = Math.max(t.sum, 0.5); else if (t.sum >= 0.5) t.sum = 1; return t.sum; }; // turned on, and off again
  return [
    ['Getting around', [
      fps && { name: 'Look around', text: `${n.look} to look. You see through your player’s eyes, and the crosshair is where you aim. Look down and you see yourself.`, do: (t) => (t.sum += Math.abs(t.turned)) / 2.5 },
      { name: 'Move', text: `${n.move} to run.`, do: (t) => (t.sum += t.moved) / 10 },
      { name: 'Sprint', text: `${n.sprint}. It uses energy: the green bar on your card. More stamina means a longer bar that refills faster.`, do: (t) => (t.sum += t.me.input.sprint && t.speed > 5.5 ? t.dt : 0) / 1.4 },
      !touch && { name: 'Zoom', text: `Turn the ${k('scroll wheel')} to zoom in and out.`, do: saw('zoom') },
      fps && { name: 'Lock on to the ball', text: `Press ${n.lock} and your eyes follow the ball. With the ball at your feet you still look around freely. Press it again to let go.`, tip: 'It says “locked on the ball” under the crosshair while it is on.', start: (t) => t.serve(14, 3), do: (t) => { if ((t.lost += t.dt) > 4) t.serve(14, 3); return twice((q) => q.control.locked)(t); } },
      !touch && { name: 'Camera', text: `Press ${k('V')} for the TV view, and ${k('V')} again to come back.`, do: (t) => twice((q) => q.fps !== q.fpsAtStart)(t) },
    ]],
    ['On the ball', [
      { name: 'Dribble', text: `The ball stays at your feet. Take it for a run. Spin around too sharply and you lose it, unless your control is good. ${n.ball} gives you a new ball.`, ...withBall, do: (t) => { mine(t); return (t.sum += t.match.ball.owner === t.me ? t.moved : 0) / 12; } },
      !touch && { name: 'Close control', text: `Hold ${k('X')} while you run: the ball stays even closer and is harder to take.`, ...withBall, do: (t) => { mine(t); return (t.sum += t.match.ball.owner === t.me && t.me.input.closeControl ? t.moved : 0) / 6; } },
      { on: 'defenders', name: 'Break ankles', text: 'Run at the defender and cut sharply to the side, right in front of them. Do it well and they fall over. Three sharp cuts will do too.', tip: 'Get some speed first, then turn at least a quarter of the way round, about two steps from them.', start: (t) => t.face(8),
        do: (t) => { lost(t, 0, 1.5, () => t.face(8)); if (saw('ankles', (e) => e.by.team === 0)(t)) return 1; if (t.me.cutAt > (t.cut ?? t.since)) { t.cut = t.me.cutAt; t.sum++; } return t.sum / 3; } },
    ]],
    ['Kicking', [
      { name: 'Low pass', text: `Aim at a teammate, hold ${n.low} and let go. Hold longer for a harder pass. The orange line shows where it will go.`, act: 1, ...withBall, do: keep(kicked('pass')) },
      { name: 'Lofted ball', text: `${n.lofted} lifts it over people. Hold it for more distance.`, act: 2, ...withBall, do: keep(kicked('lob')) },
      { name: 'Shoot', text: `Aim at the goal, hold ${n.hard} and let go.`, act: 0, ...atGoal, do: keep(kicked('shot')) },
      { name: 'Change your mind', text: `Hold ${n.hard}, and before you let go press ${n.low} or ${n.lofted}. The kick is called off.`, act: 0, ...withBall, do: keep((t) => (t.called ? 1 : 0)) },
      !touch && { name: 'Curve it', text: `Hold ${k('Q')} or ${k('E')} while you kick to bend the ball left or right. The better the curl stat, the more it bends.`, ...atGoal, do: keep((t) => (t.curled > 0 ? kicked('shot', 'pass', 'lob')(t) : 0)) },
      { name: 'Volley', text: `${n.flick} lifts the ball off your foot. Before it lands, hold ${n.hard} and let go to volley it.`, tip: `Press ${n.hard} right after the flick, and let go while the ball is still in the air.`, ...atGoal, do: keep(saw('kick', (e) => e.volley && e.player.team === 0)) },
      { name: 'Header', text: `A high ball is coming to you. ${n.jump} jumps, and ${n.hard} heads it. Two jumps will do too.`, start: (t) => t.serve(11, 7.4), do: (t) => { if ((t.lost += t.dt) > 3 || t.match.ball.owner) t.serve(11, 7.4); if (t.jumped) t.sum += 0.5; return saw('kick', (e) => e.header && e.player.team === 0)(t) || t.sum; } },
      { name: 'Score', text: 'Now beat the goalkeeper. The corners are hardest to reach.', act: 0, ...atGoal, do: keep(saw('goal', (e) => e.team === 0)) },
    ]],
    ['Defending', [
      { on: 'defenders', name: 'Pressure', text: `They have the ball. Hold ${n.press} to close them down and take it. Teammates press with you${touch ? '' : `, and ${k('Shift')} makes you sprint`}.`, act: 0, start: (t) => t.give(1, 9), do: (t) => { theirs(t); return saw('tackle', (e) => e.player.team === 0)(t); } },
      { on: 'defenders', name: 'Slide tackle', text: `${n.slide} slides in. It reaches further but costs more energy. Miss the ball and it’s a foul, maybe a card.`, act: 1, start: (t) => t.give(1, 6), do: (t) => { theirs(t); return t.me.slide > 0 ? 1 : 0; } },
      !solo && { on: 'defenders', name: 'Switch player', text: `Press ${n.swap} to become a teammate who is better placed.`, act: 2, start: (t) => t.give(1, 14), do: (t) => { theirs(t); return t.swapped ? 1 : 0; } },
    ]],
    ['Set pieces', [
      { on: 'defenders', name: 'Free kick', text: `You get one after a foul. Shoot with ${n.hard}, or cross it with ${n.lofted}.${touch ? '' : ` ${k('Q')} and ${k('E')} bend it round people.`}`, ...piece('freekick', 24, 6, kicked('shot', 'lob', 'pass')) },
      { on: 'defenders', name: 'Corner', text: `Lift it in front of the goal with ${n.lofted}.`, act: 2, ...piece('corner', 0, 0, kicked('lob', 'pass', 'shot')) },
      { on: 'defenders', name: 'Throw-in', text: `The ball is in your hands. Aim at a teammate and throw with any kick button.`, ...piece('throw', 22, 99, kicked('throw')) },
      { name: 'Penalty', text: `Just you and the goalkeeper. Pick a corner and shoot with ${n.hard}.`, act: 0, ...piece('penalty', 0, 0, kicked('shot')) },
    ]],
    ['Your team', [
      solo && { name: 'Call for the ball', text: `A teammate has it. Press ${n.call} to ask for a pass.`, act: 1, start: (t) => t.give(0, 12), do: (t) => { if (t.match.ball.owner === t.me) t.give(0, 12); return saw('call')(t); } },
      { name: 'Tactics', text: `Press ${n.plan} to change your formation, how you play and who plays. Drag the cards to move players. Close it to carry on.`, do: saw('plan') },
      !touch && { name: 'Attack or defend', text: `Keys ${k('1')} to ${k('5')} change it at once: 1 is park the bus, 5 is all-out attack.`, do: saw('tactics', (e) => e.team === 0) },
      { name: 'Auto play', text: `Press ${n.auto} and the computer plays for you. Press it again to play yourself.`, ...withBall, do: (t) => twice((q) => q.control.auto)(t) },
      { name: 'Replay', text: `Press ${n.replay} to see the last few seconds again. ${touch ? 'Tap' : `Click or press ${k('Space')}`} to come back.`, do: saw('replay') },
    ]],
  ].map(([name, list]) => [name, list.filter(Boolean)]);
}

/** What the lessons can’t show, for the end. */
const GOOD_TO_KNOW = [
  ['Offside', 'don’t pass to a teammate behind the last defender. VAR checks the close ones.'],
  ['Cards', 'a second yellow is a red. In the league a red means two matches out.'],
  ['Injuries', 'a red cross means half as good. Change them on the bench in Tactics.'],
  ['Positions', 'each has its own stats: strikers shoot best, centre-backs tackle best.'],
];

export class Tutorial {
  /** stage(kind): start practice against 'keeper' or 'defenders'. learned: names of lessons done before; save(): keep them. menu(): show the list of lessons. */
  constructor({ input, controllerOf, matchOf, touch, solo, fps, stage, tick, el, learned, save, menu }) {
    Object.assign(this, { input, controllerOf, matchOf, stage, tick, el, learned, save, menu, touch, seen: [], at: -1, on: 'keeper', done: 0 });
    this.chapters = chapters({ touch, solo, fps });
    this.list = this.chapters.flatMap(([, l]) => l);
    el.querySelector('.ls-skip').innerHTML = `Skip${touch ? '' : k('N')}`;
    el.querySelector('.ls-menu').innerHTML = `Lessons, exit${touch ? '' : k('M')}`;
  }

  get match() { return this.matchOf(); }
  get me() { return this.match.human; }
  get control() { return this.controllerOf(); }
  get lesson() { return this.list[this.at]; }
  get finished() { return this.at >= this.list.length; }

  next() {
    this.go(this.at + 1);
    if (this.finished) this.menu();
  }
  go(at) {
    this.at = at;
    this.done = 0; this.sum = 0; this.lost = 0; this.curled = 0; this.took = 0; this.seen = []; this.last = null; this.fpsAtStart = this.cut = undefined;
    if (this.control) this.control.auto = false;
    const l = this.lesson, [name, list] = (l && this.chapters.find((c) => c[1].includes(l))) || [], q = (s) => this.el.querySelector(s);
    this.el.classList.remove('passed', 'slow');
    this.el.classList.toggle('over', this.finished);
    q('small').textContent = l ? `${name} · ${list.indexOf(l) + 1} of ${list.length}` : 'Tutorial';
    q('b').textContent = l ? l.name : 'Free practice';
    q('p').innerHTML = l ? l.text : `Play here as long as you like. ${names(this.touch).ball} gives you a new ball.`;
    q('i').innerHTML = l?.tip ? `Tip: ${l.tip}` : '';
    this.bar(0);
    if (!l) { for (const b of document.querySelectorAll('#actions .learn')) b.classList.remove('learn'); return; }
    const on = l.on || 'keeper';
    if (on !== this.on) { this.on = on; this.stage(on); }
    for (const b of document.querySelectorAll('#actions .act')) b.classList.toggle('learn', b.dataset.slot === String(l.act));
    this.since = this.match.time;
    l.start?.(this);
  }
  bar(v) { this.el.querySelector('s').style.width = `${Math.round(clamp(v, 0, 1) * 100)}%`; }

  /** Everything that happens in the match, as it happens. */
  event(e) { this.seen.push(e); }
  skip() { if (!this.finished) this.next(); }

  update(dt, fps) {
    if (this.finished) { this.seen.length = 0; return; }
    if (this.done > 0) { if ((this.done -= dt) <= 0) this.next(); return; }
    const h = this.me, c = this.control;
    if (!h) return;
    const { last } = this;
    // Only what you did yourself counts: not a change of player.
    const same = last && last.h === h;
    this.dt = dt; this.fps = fps;
    this.fpsAtStart ??= fps;
    this.moved = same ? Math.min(0.5, Math.hypot(h.pos.x - last.x, h.pos.z - last.z)) : 0;
    this.turned = same ? c.yaw - last.yaw : 0;
    this.speed = Math.hypot(h.vel.x, h.vel.z);
    this.jumped = same && last.ground && !h.onGround;
    this.called = same && last.charge !== null && !c.charge && [0, 1, 2].some((i) => i !== last.charge && c.slotHit(i));
    this.curled = this.input.down('KeyQ') || this.input.down('KeyE') ? 0.8 : this.curled - dt;
    this.swapped = last && last.actions.some((a, i) => a === 'switch' && c.slotHit(i));
    this.last = { h, x: h.pos.x, z: h.pos.z, yaw: c.yaw, ground: h.onGround, charge: c.charge ? c.charge.slot : null, actions: [...c.actions] };
    if ((this.took += dt) > 12) this.el.classList.add('slow');
    const got = this.lesson.do(this);
    this.seen.length = 0;
    this.bar(got);
    if (got >= 1) {
      this.done = 0.8; this.el.classList.add('passed'); this.tick();
      if (!this.learned.includes(this.lesson.name)) { this.learned.push(this.lesson.name); this.save(); }
    }
  }

  /** The list of lessons, and what you can do from there: [title, line, html]. */
  sheet() {
    const did = this.list.filter((l) => this.learned.includes(l.name)).length, all = did === this.list.length;
    return [this.finished ? (all ? 'That’s everything!' : 'That was the last lesson') : 'Tutorial', `${did} of ${this.list.length} lessons done. Pick any of them to do it now.`,
      this.chapters.map(([name, list]) => `<h3>${name}</h3><div class="ls-list">${list.map((l) => `<button data-at="${this.list.indexOf(l)}" class="${this.learned.includes(l.name) ? 'did' : ''}"${l === this.lesson ? ' aria-current="step"' : ''}>${l.name}</button>`).join('')}</div>`).join('')
      + (this.finished ? `<h3>Good to know</h3><ul>${GOOD_TO_KNOW.map(([a, b]) => `<li><b>${a}:</b> ${b}</li>`).join('')}</ul>` : '')];
  }

  /** You with the ball and someone of theirs `far` metres in front of you. */
  face(far) {
    const m = this.match, q = m.teams[1].players.find((p) => p.role !== 'GK');
    m.newBall(); this.lost = 0;
    if (!q) return;
    const h = m.human, f = h.facing, to = Math.abs(h.pos.x + f.x * far) > RUN_X - 3 || Math.abs(h.pos.z + f.z * far) > RUN_Z - 3; // no room there: from the middle
    if (to) { h.pos.set(0, 0, 0); m.newBall(); }
    q.pos.set(h.pos.x + f.x * far, 0, h.pos.z + f.z * far); q.vel.set(0, 0, 0); q.stun = q.slide = q.trip = 0; q.yaw = Math.atan2(-f.z, -f.x);
  }
  /** A ball through the air to you, from `far` metres in front, thrown up at `up` m/s. */
  serve(far, up) {
    const m = this.match, h = m.human, f = h.facing, b = m.ball;
    this.lost = 0;
    m.newBall();
    b.reset(clamp(h.pos.x + f.x * far, -RUN_X + 1, RUN_X - 1), clamp(h.pos.z + f.z * far, -RUN_Z + 1, RUN_Z - 1));
    b.owner = b.lastTouch = null; b.pos.y = 0.6;
    const secs = up > 5 ? 1.2 : 1.6;
    b.vel.set((h.pos.x - b.pos.x) / secs, up, (h.pos.z - b.pos.z) / secs);
  }
  /** One of your set pieces, `x` metres from their goal line and `z` from the middle. */
  piece(type, x, z) {
    this.lost = 0;
    this.match.drill(type, x, z);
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
