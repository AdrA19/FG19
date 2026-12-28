// The tutorial: short lessons on the practice pitch. Each one waits until you
// have done the thing, then the next one starts. What can't be tried here is
// a short text to read (`info`).
import { keyName } from './keys.js';
import { V3, clamp } from './sim/vec.js';
import { RUN_X, RUN_Z } from './sim/constants.js';

const k = (s) => `<kbd>${s}</kbd>`, key = (action) => k(keyName(action, true)); // the key you have it on
/** How a control is named: the key, or what to touch. */
const names = (touch) => (touch
  ? { move: 'Push the left stick', look: 'Drag on the right side of the screen', sprint: 'Push the stick past its ring', hard: k('Hard'), low: k('Low'), lofted: k('Lofted'), press: k('Pressure'), slide: k('Slide'), swap: k('Switch'), call: k('Call'), plan: k('Tactics'), lock: k('Lock on'), auto: k('Auto'), replay: k('Replay'), ball: k('New ball'), jump: k('Jump'), flick: k('Flick'), skill: k('Skill'), dive: k('Dive') }
  : { move: `Use ${key('KeyW')} ${key('KeyA')} ${key('KeyS')} ${key('KeyD')}`, look: 'Move the mouse', sprint: `Hold ${key('ShiftLeft')} while you run`, hard: key('Mouse0'), low: key('Mouse2'), lofted: key('KeyC'), press: key('Mouse0'), slide: key('Mouse2'), swap: key('KeyC'), call: key('Mouse2'), plan: key('KeyT'), lock: key('Tab'), auto: key('KeyG'), replay: key('KeyR'), ball: key('KeyB'), jump: key('Space'), flick: key('Space'), skill: key('KeyF'), dive: key('Mouse0') });

/**
 * The chapters for the way you play: [name, lessons]. `do` returns how far along
 * you are, 0 to 1. `tip` shows when it takes you a while; `act` is the button on
 * the screen that lights up; `on` who you practise against ('goal': you are the keeper).
 */
function chapters({ touch, solo, fps }) {
  const letters = !!globalThis.document?.body?.classList?.contains('ascii'), n = names(touch), saw = (type, ok = () => true) => (t) => (t.seen.some((e) => e.type === type && ok(e)) ? 1 : 0);
  const kicked = (...kinds) => saw('kick', (e) => e.player.team === 0 && kinds.includes(e.kind));
  const lost = (t, team, secs, again) => { t.lost = t.match.ball.owner?.team === team ? 0 : t.lost + t.dt; if (t.lost > secs) { t.lost = 0; again(); } };
  const mine = (t) => lost(t, 0, 5, () => t.match.newBall()), theirs = (t) => lost(t, 1, 1.6, () => t.give(1, 9));
  const withBall = { start: (t) => t.match.newBall() }, atGoal = { start: (t) => t.match.setupPractice() };
  const keep = (done) => (t) => { mine(t); return done(t); };
  /** A set piece, given again until you have taken it. */
  const piece = (type, x, z, done) => ({ start: (t) => t.piece(type, x, z), do: (t) => { if (t.match.state !== 'restart' && (t.lost += t.dt) > 3) t.piece(type, x, z); return done(t); } });
  /** Something to read: Next goes on. */
  const read = (name, text, mark) => ({ name, text, mark, info: true, do: () => 0 });
  const twice = (on) => (t) => { if (on(t)) t.sum = Math.max(t.sum, 0.5); else if (t.sum >= 0.5) t.sum = 1; return t.sum; }; // turned on, and off again
  return [
    ['Welcome', [
      read('How this works', `The tutorial has two parts. First short lessons here on the practice pitch: do what this card says and the next one starts. Then a tour of the menus. ${touch ? k('Lessons, exit') : key('KeyM')} shows all lessons, and lets you leave. ${touch ? 'Tap' : 'Press'} ${touch ? k('Next') : key('KeyN')} to go on.`),
      read('You', 'This is who you are now: name, position and number. The green bar is your energy. It goes down when you sprint and tackle, and fills up when you walk.', '#player-card'),
      read('The map', `The whole pitch from above. ${letters ? 'O is your team, X is theirs, @ is you and * is the ball' : 'The dots are the players of both teams and the ball'}. If you can’t see the ball, the orange arrow shows which way it is.`, '#minimap'),
      read('Three buttons', `Three buttons do nearly everything. What they do changes: with the ball you kick, without it you defend. ${touch ? '' : `They are ${key('Mouse0')}, ${key('Mouse2')} and ${key('KeyC')}.`}`, '#actions'),
      !touch && read('If you forget', 'All the buttons for what you are doing right now are in this list.', '#controls-panel'),
      !touch && read('Your own keys', 'Don’t like a button? In the menu, go to Settings, then Controls. Click a key there and press the key or mouse button you want. If that one was taken, the two swap. These lessons always show the keys you chose.'),
    ]],
    ['Getting around', [
      fps && { name: 'Look around', text: `${n.look} to look. You see through your player’s eyes, and the crosshair is where you aim. Look down and you see yourself.`, do: (t) => (t.sum += Math.abs(t.turned)) / 2.5 },
      { name: 'Move', text: `${n.move} to run.`, do: (t) => (t.sum += t.moved) / 10 },
      { name: 'Sprint', text: `${n.sprint}. It uses energy: the green bar on your card. It comes back faster than you use it. More stamina means a bigger bar.${touch ? '' : ' Would you rather press Shift once than hold it? Choose that in Settings, under Sprint.'}`, mark: '#player-card', do: (t) => (t.sum += t.me.input.sprint && t.speed > 5.5 ? t.dt : 0) / 1.4 },
      !touch && { name: 'Zoom', text: `Turn the ${k('scroll wheel')} to zoom in and out.`, do: saw('zoom') },
      fps && { name: 'Lock on to the ball', text: `Press ${n.lock} and your eyes follow the ball. Look around yourself and the lock lets go for a moment. With the ball at your feet you always look freely. Press it again to let go.`, tip: 'It says “locked on the ball” under the crosshair while it is on.', start: (t) => t.serve(14, 3), do: (t) => { if ((t.lost += t.dt) > 4) t.serve(14, 3); return twice((q) => q.control.locked)(t); } },
      !touch && { name: 'Camera', text: `Press ${key('KeyV')} for the TV view, and ${key('KeyV')} again to come back.`, do: (t) => twice((q) => q.fps !== q.fpsAtStart)(t) },
    ]],
    ['On the ball', [
      { name: 'Dribble', text: `The ball stays at your feet. Take it for a run. Spin around too sharply and you lose it, unless your control is good. ${n.ball} gives you a new ball.`, ...withBall, do: (t) => { mine(t); return (t.sum += t.match.ball.owner === t.me ? t.moved : 0) / 12; } },
      { name: 'Close control', text: `${touch ? 'Push the stick only a little way out' : `Hold ${key('KeyX')} while you run`}: the ball stays even closer and is harder to take.`, ...withBall, do: (t) => { mine(t); return (t.sum += t.match.ball.owner === t.me && t.me.input.closeControl ? t.moved : 0) / 6; } },
      { on: 'defenders', name: 'Break ankles', text: `Sprint at the defender, and about two steps from them turn hard to the side${fps ? ': your run follows where you look' : ''}. Do it well and they fall over, and it says “ANKLES BROKEN!”. Only opponents in front of you can fall. Three sharp cuts will do too.`, tip: 'Get some speed first, then turn at least a quarter of the way round, about two steps from them. Best of all, right after they lunge for the ball and miss.', start: (t) => t.face(8),
        do: (t) => { lost(t, 0, 1.5, () => t.face(8)); if (saw('ankles', (e) => e.by.team === 0)(t)) return 1; if (t.me.cutAt > (t.cut ?? t.since)) { t.cut = t.me.cutAt; t.sum++; } return t.sum / 3; } },
      { on: 'defenders', name: 'Skill moves', text: `Press ${n.skill} with the ball. Standing still or without steering it is a step-over: cut right after it and they fall more easily. ${touch ? 'Stick forward' : `With ${key('KeyW')}`}: a rainbow flick over their head. ${touch ? 'To a side' : `With ${key('KeyA')} or ${key('KeyD')}`}: a roulette, which keeps your body in front of the ball. ${touch ? 'Back' : `With ${key('KeyS')}`}: a drag-back, and whoever runs at you runs past. Try all four.`, tip: 'Wait a moment between one move and the next. Use the rainbow two or three steps from them, and keep running to get there first.', start: (t) => { t.did = new Set(); t.face(8); },
        do: (t) => { lost(t, 0, 2.5, () => t.face(8)); if (t.me.skill) t.did.add(t.me.skillKind); return t.did.size / 4; } },
    ]],
    ['Kicking', [
      { name: 'Low pass', text: `Aim at a teammate, hold ${n.low} and let go. Point at them and it goes to them, or ahead of them if they are running. Point at empty grass and it goes exactly there. The orange line shows the way. Hold longer for a harder pass.`, act: 1, ...withBall, do: keep(kicked('pass')) },
      { name: 'Lofted ball', text: `${n.lofted} lifts it over people. Hold it for more distance: it comes down where the line ends.`, act: 2, ...withBall, do: keep(kicked('lob')) },
      { name: 'Shoot', text: `Aim at the goal, hold ${n.hard} and let go.${touch && fps ? ' Drag your thumb while you hold it to aim.' : ''} Longer is harder and higher. If you point just beside or over the goal, the shot still goes in the frame.`, act: 0, ...atGoal, do: keep(kicked('shot')) },
      { name: 'Change your mind', text: `Hold ${n.hard}, and before you let go press ${n.low} or ${n.lofted}. The kick is called off.`, act: 0, ...withBall, do: keep((t) => (t.called ? 1 : 0)) },
      { name: 'Curve it', text: `${touch ? 'Tap one of the bent arrows, then kick, to bend the ball that way.' : `Hold ${key('KeyQ')} or ${key('KeyE')} while you kick to bend the ball left or right.`} The better the curl stat, the more it bends.`, ...atGoal, do: keep((t) => (t.curled > 0 ? kicked('shot', 'pass', 'lob')(t) : 0)) },
      { name: 'Volley', text: `${n.flick} lifts the ball off your foot. Before it lands, hold ${n.hard} and let go to volley it.`, tip: `Press ${n.hard} right after the flick, and let go while the ball is still in the air.`, ...atGoal, do: keep(saw('kick', (e) => e.volley && e.player.team === 0)) },
      { name: 'First-time kick', text: `A ball is coming to you. Press ${n.hard} before it arrives and you hit it at once, without stopping it.`, tip: 'Press when the ball is about two steps away.', act: 0, start: (t) => t.serve(14, 3),
        do: (t) => { if ((t.lost += t.dt) > 3.5) t.serve(14, 3); return t.own < 0.15 ? kicked('shot', 'pass', 'lob')(t) : 0; } },
      { name: 'Header', text: `A high ball is coming to you. ${n.jump} jumps, and ${n.hard} heads it. Two jumps will do too.`, start: (t) => t.serve(11, 7.4), do: (t) => { if ((t.lost += t.dt) > 3 || t.match.ball.owner) t.serve(11, 7.4); if (t.jumped) t.sum += 0.5; return saw('kick', (e) => e.header && e.player.team === 0)(t) || t.sum; } },
      { name: 'Score', text: 'Now beat the goalkeeper. The corners are hardest to reach.', act: 0, ...atGoal, do: keep(saw('goal', (e) => e.team === 0)) },
    ]],
    ['Defending', [
      { on: 'defenders', name: 'Pressure', text: `They have the ball. Hold ${n.press} to close them down and take it. Midfielders press with you, or the centre backs and the CDM if you are a defender${touch ? '' : `, and ${key('ShiftLeft')} makes you sprint`}. Close to the ball you tackle by yourself, and it is easier with a teammate next to you.`, act: 0, start: (t) => t.give(1, 9), do: (t) => { theirs(t); return saw('tackle', (e) => e.player.team === 0)(t); } },
      { on: 'defenders', name: 'Slide tackle', text: `${n.slide} slides in. Reach the ball and it always goes away from them, a few metres on. It costs more energy than a tackle. Miss the ball and hit the player, and it’s a foul. A hard slide can injure them, and that is always a card.`, act: 1, start: (t) => t.give(1, 6), do: (t) => { theirs(t); return t.me.slide > 0 ? 1 : 0; } },
      !solo && { on: 'defenders', name: 'Switch player', text: `Press ${n.swap} to become a teammate who is better placed.`, act: 2, start: (t) => t.give(1, 14), do: (t) => { theirs(t); return t.swapped ? 1 : 0; } },
      read('High balls', `A ball in the air belongs to nobody. A mark on the grass shows where it will come down. Hold ${n.press} and you run there.`),
    ]],
    ['Set pieces', [
      { on: 'defenders', name: 'Free kick', text: `You get one after a foul. Shoot with ${n.hard}, or cross it with ${n.lofted}.${touch ? '' : ` ${key('KeyQ')} and ${key('KeyE')} bend it round people.`}`, ...piece('freekick', 24, 6, kicked('shot', 'lob', 'pass')) },
      { on: 'defenders', name: 'Corner', text: `Lift it in front of the goal with ${n.lofted}.`, act: 2, ...piece('corner', 0, 0, kicked('lob', 'pass', 'shot')) },
      { on: 'defenders', name: 'Throw-in', text: `The ball is in your hands. Aim at a teammate and throw with any kick button.`, ...piece('throw', 22, 99, kicked('throw')) },
      { name: 'Penalty', text: `Just you and the goalkeeper. Pick a corner and shoot with ${n.hard}.`, act: 0, ...piece('penalty', 0, 0, kicked('shot')) },
      { on: 'goal', name: 'In goal', text: `At a penalty against you, you are the goalkeeper. The kicker turns to a corner just before the kick. ${touch ? `Push the stick to that side and tap ${n.dive}` : `Hold ${key('KeyA')} or ${key('KeyD')} for that side, or aim there, and press ${n.dive}`} to dive. Save one, or dive three times.`, tip: 'Watch the kicker, not the ball. Dive when they kick.', act: 0,
        do: (t) => { if (t.control.lets) return 0; const dives = t.me.dive > 0; if (dives && !t.dived) t.sum++; t.dived = dives; return saw('spot', (e) => e.saved)(t) || t.sum / 3; } },
      read('Kick-offs and goal kicks', 'Whoever let the goal in kicks off. At a goal kick, and when a keeper has the ball in their hands, the other team walks away and has to wait until it is gone. The clock slows down until the ball is back in play.'),
    ]],
    ['Your team', [
      solo && { name: 'Call for the ball', text: `A teammate has it. Press ${n.call} to ask for a pass.`, act: 1, start: (t) => t.give(0, 12), do: (t) => { if (t.match.ball.owner === t.me) t.give(0, 12); return saw('call')(t); } },
      { name: 'Tactics', text: `Press ${n.plan} to change your formation, how you play and who plays. Drag the cards to move players. It also opens before kick-off and at half time, and 11v11 and the cage each keep their own plan. Close it to carry on.`, do: saw('plan') },
      !touch && { name: 'Attack or defend', text: `Keys ${k('1')} to ${k('5')} change it at once: 1 is park the bus, 5 is all-out attack.`, do: saw('tactics', (e) => e.team === 0) },
      { name: 'Auto play', text: `Press ${n.auto} and the computer plays for you. Press it again, or just start playing, and it is off. It is in Settings too.`, ...withBall, do: (t) => twice((q) => q.control.auto)(t) },
      read('Game plan', 'In Tactics you also choose how you build up (possession, direct, counter), how hard you press, how high and how wide you play. Possession players come to the ball, direct ones run in behind. Your keeper follows it too: direct teams kick it long, possession teams pass it out short.'),
      read('Save your tactics', 'At the top of the game plan, type a name and press Save. Later pick it there and press Load: before a match, in the middle of one, or for another club or career. The cage has a list of its own. Your captain and takers are not saved with it, because every team has other players.'),
      read('Captain and takers', 'At the bottom of the game plan you choose your captain: team-mates near them get their energy back faster. You also choose who takes your penalties, free kicks and corners. You can change that when one is given too: press ' + n.plan + ' before it is taken.'),
      read('Substitutions', 'Next to the pitch in Tactics are your subs. Pick two players and they trade places. Bring on fresh legs when a green bar is short, or when someone is injured. You have five changes in a match, and as many as you like in the cage.'),
      read('Positions and stats', 'Each position is good at something: strikers shoot, wingers are quick, midfielders pass and run all day, centre-backs tackle. Better clubs have better numbers. Above every head you see the number and position, in the team’s colours.'),
    ]],
    ['The match', [
      read('Offside and VAR', 'Don’t pass to a teammate who is behind the last defender. VAR checks the close ones, and penalties, and shows you the picture with the line.'),
      read('Cards', 'Bad tackles get a yellow, very bad ones a red. The referee on the pitch comes over and shows it. Two yellows make a red, and then you play on with one player fewer. In the league a red costs two matches. Cards show here, on the player card.', '#player-card'),
      read('Injuries', 'They are rare: only a very hard tackle hurts someone, or sprinting on and on late in the match with no energy left. After each one, the next takes a harder hit. A message at the top says who it is and how bad, and a red cross stays over them, on both teams. They are only half as good at everything. In single matches you can turn injuries and VAR off.'),
      read('Knock or injury', 'A knock lasts 40 seconds. Then the medic runs on, sees to them, and they are fine again. An injury lasts until you change the player: they also miss the next match in a league, and sometimes more in a career. In a career some players get hurt more easily: look at the crosses next to “Injury prone”.'),
      read('Time', 'Every half has added time, and the referee waits until an attack is over: nobody blows while you are about to score. If a cup match is level at the end, there is a penalty shoot-out: five kicks each, then one each until somebody misses.', '#scoreboard'),
      read('Your own ankles', 'Opponents go for your ankles too: they run at you, then cut the other way. They don’t always manage it. Don’t rush at them or tackle too early. Stand your ground, then take the ball.'),
      read('Goalkeepers', `The computer plays your keeper, except at penalties. If you don’t want to dive yourself, ${touch ? 'press AI dives' : `press ${key('Mouse2')}`} then and the AI does it. You can dribble round their keeper, or even break their ankles. In 11v11 that takes a very good cut, and a step-over first helps. In the cage it is as easy as with anyone. To train in goal: Practice, Goalkeeping.`),
      read('Leaving a match', 'Leave in the middle and the match waits for you: same score, same players, same cards. Your team is locked until you finish it, so no swaps, transfers or new tactics. Or you forfeit it, and that is a defeat.'),
      read('Full time', 'The score sheet shows who scored and who got cards. Click a goal or a card to see it again, with the celebration.'),
    ]],
    ['Replays', [
      { name: 'Watch again', text: `Press ${n.replay} to see the last few seconds again. While it runs, ${touch ? 'tap the view button' : `press ${key('KeyV')}`} to change the view: from the side, behind the goal or through the player’s eyes. ${touch ? 'Tap' : `Click or press ${key('Space')}`} to come back.`, tip: 'Change the view at least once.', do: (t) => { if (saw('replay')(t)) t.sum = 0.5; return saw('angle')(t) || t.sum; } },
      { name: 'Save a replay', text: `Press ${n.replay}, then ${touch ? k('Save') : key('KeyF')}: it is saved from every view when it ends. Press again to change your mind.`, do: saw('film') },
    ]],
    ['Menus', [
      { name: 'Pause and settings', text: `${touch ? `Tap ${k('Pause')}` : `Press ${k('Esc')} or ${key('KeyP')}`} to pause. All settings are there. ${touch ? 'Then resume.' : `${k('Esc')} again takes you back.`}`, do: saw('pause') },
      !touch && { name: 'Controls panel', text: `Press ${key('KeyH')} to hide or show the list of buttons at the side.`, do: saw('help') },
      read('Next: the menus', 'You know how to play now. Go on for a tour of the menus: careers, leagues, cups, online, your own clubs and kits, replays, music and how the game looks.'),
    ]],
  ].map(([name, list]) => [name, list.filter(Boolean)]);
}

export class Tutorial {
  /** stage(kind): start practice against 'keeper' or 'defenders'. learned: names of lessons done before; save(): keep them. menu(): show the list of lessons. point(at): a frame around that part of the screen. */
  constructor({ input, controllerOf, matchOf, touch, solo, fps, stage, tick, el, learned, save, menu, point = () => {} }) {
    Object.assign(this, { input, controllerOf, matchOf, stage, tick, el, learned, save, menu, point, touch, seen: [], at: -1, on: 'keeper', done: 0 });
    this.chapters = chapters({ touch, solo, fps });
    this.list = this.chapters.flatMap(([, l]) => l);
    el.querySelector('.ls-menu').innerHTML = `Lessons, exit${touch ? '' : key('KeyM')}`;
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
    this.done = 0; this.sum = 0; this.own = 0; this.lost = 0; this.curled = 0; this.took = 0; this.seen = []; this.last = null; this.fpsAtStart = this.cut = undefined;
    if (this.control) this.control.auto = false;
    const l = this.lesson, [name, list] = (l && this.chapters.find((c) => c[1].includes(l))) || [], q = (s) => this.el.querySelector(s);
    this.el.classList.remove('passed', 'slow');
    this.el.classList.toggle('over', this.finished);
    this.el.classList.toggle('info', !!l?.info);
    q('.ls-skip').innerHTML = `${l?.info ? 'Next' : 'Skip'}${this.touch ? '' : key('KeyN')}`;
    q('small').textContent = l ? `${name} · ${list.indexOf(l) + 1} of ${list.length}` : 'Tutorial';
    q('b').textContent = l ? l.name : 'Free practice';
    q('p').innerHTML = l ? l.text : `Play here as long as you like. ${names(this.touch).ball} gives you a new ball.`;
    q('i').innerHTML = l?.tip ? `Tip: ${l.tip}` : '';
    this.bar(0);
    this.point(l?.mark);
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
  skip() {
    if (this.finished) return;
    if (this.lesson.info) this.learn(); // read is done
    this.next();
  }
  learn() { if (!this.learned.includes(this.lesson.name)) { this.learned.push(this.lesson.name); this.save(); } }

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
    this.curled = this.input.down('KeyQ') || this.input.down('KeyE') || this.input.curl ? 0.8 : this.curled - dt;
    this.swapped = last && last.actions.some((a, i) => a === 'switch' && c.slotHit(i));
    this.last = { h, x: h.pos.x, z: h.pos.z, yaw: c.yaw, ground: h.onGround, charge: c.charge ? c.charge.slot : null, actions: [...c.actions] };
    if (this.match.ball.owner === h) this.own += dt;
    if ((this.took += dt) > 12) this.el.classList.add('slow');
    const got = this.lesson.do(this);
    this.seen.length = 0;
    this.bar(got);
    if (got >= 1) {
      this.done = 0.8; this.el.classList.add('passed'); this.tick();
      this.learn();
    }
  }

  /** The list of lessons, and what you can do from there: [title, line, html]. */
  sheet() {
    const did = this.list.filter((l) => this.learned.includes(l.name)).length, all = did === this.list.length;
    return [this.finished ? (all ? 'That’s everything!' : 'That was the last lesson') : 'Tutorial', `${did} of ${this.list.length} lessons done. Pick any of them to do it now.`,
      this.chapters.map(([name, list]) => `<h3>${name}</h3><div class="ls-list">${list.map((l) => `<button data-at="${this.list.indexOf(l)}" class="${this.learned.includes(l.name) ? 'did' : ''}"${l === this.lesson ? ' aria-current="step"' : ''}>${l.name}</button>`).join('')}</div>`).join('')];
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
    this.own = 0;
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
