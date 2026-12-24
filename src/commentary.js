// Two commentators, in writing at the side of the screen. One is a fan of the
// home side, the other of the away side, and neither can hide it.

/**
 * What they say, by what happened: `good` for the one whose side it went well
 * for, `bad` for the other. {p} the player, {q} the other player, {t} their
 * own side, {o} the opponents, {s} the score, {n} a number.
 */
const LINES = {
  start: { good: ['Here we go! Come on, {t}!', '{t} against {o}. Only one winner today, if you ask me.', 'I’ve waited all week for this. {t} look ready.'], bad: ['Welcome, everyone. {t} will teach them a lesson.', '{o} look nervous already. Lovely.', 'A big day for {t}. I’m totally neutral, of course.'] },
  second: { good: ['Second half! {t} to finish the job.', 'Back under way. More of the same, {t}!'], bad: ['Here come {t} again. Watch this.', 'New half, new {t}. I can feel it.'] },
  goal: { good: ['GOOOAL! {p}! What a player!', 'YES! {p} scores for {t}! {s}!', 'It’s in! {p}, I love you!', 'Get in there! {p} makes it {s}!', '{p}! Cool as you like. {t} are on fire!'], bad: ['Oh no. {p} scores. I can’t watch.', 'Where was the defending? {s}.', 'Lucky. Very lucky. {s}.', 'That can’t count. Somebody check it!', 'Fine. Good goal. I didn’t say that.'] },
  second_goal: { good: ['{p} AGAIN! {n} goals now! Unstoppable!', 'That’s {n} for {p}! Give them the match ball!'], bad: ['{p} again?! Will somebody please mark them!', '{n} goals for {p}. This is painful.'] },
  equaliser: { good: ['ALL LEVEL! {p}! We’re back in this!', '{p} equalises! {s}! I never doubted it!'], bad: ['And we’ve thrown the lead away. {s}. Typical.', 'Level again. My heart can’t take this.'] },
  late: { good: ['AT THE VERY END! {p}! SCENES!', '{p}, right at the death! I’m on the table!'], bad: ['No! Not now! Not in the last minutes!', 'So late. That one hurts.'] },
  rout: { good: ['{s}! Somebody stop the count!', 'This is a party now. {p} joins in, {s}!'], bad: ['{s}. Can we go home?', 'I’m turning my microphone off. {s}.'] },
  own: { good: ['Own goal! Thank you very much, {q}!', '{q} scores for US! What a gift!'], bad: ['{q}… that’s our own net.', 'Own goal by {q}. I have no words.'] },
  shot: { good: ['{p} shoots!', '{p} lets fly!', 'Go on, {p}! Hit it!'], bad: ['Watch out, {p} shoots!', 'Block it! Somebody!', 'Danger here, {p}…'] },
  volley: { good: ['{p} on the volley! Oh, the technique!'], bad: ['A volley? Show-off.'] },
  miss: { good: ['Ha! Miles away!', '{p} misses. Phew!', 'The fans behind the goal will enjoy that ball.', 'Never in danger. I was calm all along.'], bad: ['{p} has to do better than that!', 'The goal moved. I saw it.', 'Next time, {p}. Next time.'] },
  close: { good: ['{p} just misses. Phew!', 'That was close. Too close.', 'My heart stopped there for a second.'], bad: ['Ooh, so close, {p}!', 'A hair’s width! Unlucky, {p}!', 'I was already cheering!'] },
  save: { good: ['What a save by {q}! What a keeper!', '{q} says NO!', 'You shall not pass! {q} is a wall!'], bad: ['How did {q} keep that out?', '{p} was robbed there.', 'Great shot by {p}, silly save.'] },
  tackle: { good: ['{p} takes the ball. Clean as a whistle.', 'Lovely tackle, {p}!', 'Thank you, says {p}. Our ball.', '{p} just reads the game.'], bad: ['Hey! Was that a foul?', '{q} loses it. Careful!', 'Come on, {q}, stronger!'] },
  slide: { good: ['{p} slides in and gets it all!', 'What a slide by {p}! Frame it!'], bad: ['Studs! Surely! No? Fine.', '{q} is taken down, and we play on?!'] },
  ankles: { good: ['{p} sends {q} to the shops!', 'Somebody call a doctor for {q}’s ankles!', 'Did you SEE that from {p}?', '{q} is still looking for the ball!'], bad: ['Get up, {q}. Everyone saw it.', 'The grass is slippery there. That’s all it was.', '{q} fell. I blame the boots.'] },
  dance: { good: ['{n} pairs of ankles now! {t} are dancing!', 'Another one down! That’s {n}!'], bad: ['{n} of ours on the floor. Is this ice skating?', 'Stay on your feet! Please!'] },
  yellow: { good: ['Yellow for {q}. About time!', 'Into the book goes {q}. Quite right.'], bad: ['A yellow for that? {p} barely touched anyone!', 'The referee is having a bad day.'] },
  red: { good: ['RED! Off you go, {q}!', '{q} is off! {o} are a player down!'], bad: ['Never a red! Never! Poor {p}!', '{p} is sent off. This is a scandal.'] },
  penalty: { good: ['PENALTY! Yes! Clear as day!', 'Penalty to {t}! I can hardly breathe.'], bad: ['Penalty? For THAT?', 'Oh, come on. That’s a dive.'] },
  shootout: { good: ['Penalties! {t} will hold their nerve. I won’t.', 'It all comes down to penalties. Come on, {t}!'], bad: ['Penalties. I need to sit down.', 'A shoot-out. My poor heart.'] },
  spot_in: { good: ['{p} scores! Easy!', 'Right in the corner, {p}!', 'Ice cold from {p}!'], bad: ['In. The keeper was close.', '{p} scores. Fine.'] },
  spot_out: { good: ['{p} misses! Oh, thank you!', 'Not in! Yes!'], bad: ['Oh, {p}! Not now!', '{p} misses. I can’t look.'] },
  spot_won: { good: ['{t} WIN IT ON PENALTIES! {s}! Unbelievable!', 'IT’S OVER! {s} on penalties! I’m crying!'], bad: ['Out on penalties, {s}. The cruellest way.', '{s} on penalties. I’m going home.'] },
  freekick: { good: ['Free kick to {t}. This is a good spot.', 'A foul, and {t} get the free kick.'], bad: ['Free kick to {o}. Soft, if you ask me.', 'That’s never a foul.'] },
  corner: { good: ['Corner for {t}. Everybody up!', 'A corner. I have a good feeling.'], bad: ['Corner to {o}. Mark your player!', 'Clear this one, please.'] },
  offside: { good: ['Offside! Keep your eyes open, {o}!', 'Flag’s up! Perfect line by {t}.'], bad: ['Offside? By a toenail!', 'Onside for me. By a mile.'] },
  var: { good: ['VAR is having a look. Nothing wrong there, surely.', 'They’re checking. I’ve already decided: fine by me.'], bad: ['VAR! Yes, look at it again. Slowly.', 'Check it. Check it twice.'] },
  disallowed: { good: ['NO GOAL! Justice!', 'It doesn’t count! I love VAR!'], bad: ['They took it away?! I hate VAR!', 'That was a perfectly good goal!'] },
  hurt: { good: ['{q} is hurt. You never want to see that.', 'Hope {q} is all right.'], bad: ['Oh no, {p} is hurt.', '{p} is down. We need a change.'] },
  sub: { good: ['{p} comes on for {t}. Fresh legs!', 'Here’s {p}. This changes everything.'], bad: ['{o} make a change. They need it.', 'They bring on {q}. Should I be worried?'] },
  half_up: { good: ['Half time, {s}. I could get used to this.', '{t} lead at the break. Lovely football.'], bad: ['Half time. {s}. The tea had better be good.', 'We’re behind, but it’s only half time.'] },
  half_level: { good: ['{s} at the break. We’ve been better, honestly.', 'Level at half time. All to play for.'], bad: ['{s}. A fair score? Not from where I sit.', 'Still level. {t} will find a way.'] },
  full_up: { good: ['It’s over! {t} win it, {s}! Sing with me!', 'FULL TIME! {s}! What a day to be a {t} fan!'], bad: ['It’s over. {s}. I blame everyone.', 'We lost. Same time next week, then.'] },
  full_level: { good: ['It ends {s}. A point is a point.', 'A draw, {s}. We deserved more.'], bad: ['{s}. They’ll be happier with that than us.', 'Honours even. I need to lie down.'] },
  // When not much is going on.
  hold: { good: ['{t} just pass it around. {o} are only watching.', 'Patient from {t}. Beautiful.', '{t} have had the ball for ages.', 'Keep it moving, {t}. Tire them out.', 'One touch, two touch. Poetry.', '{o} haven’t had a kick for a while.'], bad: ['Can we have the ball back, please?', 'Pass, pass, pass. Very pretty. Now shoot.', 'Let them have it. We’ll take it when we want to.', 'They’re passing us dizzy.', 'Somebody win the ball, please!', 'All that passing, and no goal. Ha.'] },
  attack: { good: ['{p} drives forward. Go on!', '{t} are coming! Look at {p}!', 'Space for {p}. This could be something.', '{p} in their half, and they’re worried.', 'Here comes {p}!', 'This looks good. {p} has options.'], bad: ['Somebody close {p} down!', 'I don’t like the look of this.', 'Get back, get back!', 'Why is {p} all alone?!', 'Careful with {p}!', 'Defenders! Hello? Anybody?'] },
  lead: { good: ['{s}. I’m enjoying this very much.', 'Never in doubt, this one.', '{t} are just better today.', 'Can we play like this every week?', 'I could watch this all day.', 'Another one, {t}! Don’t stop now!', 'We’re ahead, and I’m singing.'], bad: ['Plenty of time left. Plenty.', '{s}. We’ve come back from worse.', 'One goal changes everything.', 'We’re only warming up.', 'Wake up, {t}!', 'I’ve seen better days. Many.', 'It’s a trick. We’re letting them relax.'] },
  level: { good: ['{s}. The next goal is ours, I can smell it.', '{t} have been the better side. Clearly.', 'You can feel it coming for {t}.', '{o} are holding on. Just.', 'I’d put my house on {t} today.', 'One moment of magic, that’s all we need.', 'Lovely evening for a {t} win.'], bad: ['Tight game. We just need one chance.', 'Is it hot in here? I’m so nervous.', 'I’ve got no nails left.', 'Come on, {t}, give me something!', 'Nobody wants to lose this one.', 'It’s all very close out there.', 'I’d take one lucky goal right now.'] },
  tired: { good: ['{q} can hardly run anymore. Now, {t}!'], bad: ['{p} looks tired. A drink for that player!'] },
};
export const STAYS = 9, MOST = 4;
const WAIT = 3.2; // seconds between two remarks. Above: how long one stays, and how many at once

const last = (p) => (typeof p === 'string' ? p : p?.name || 'someone').replace(/^\S\.\s*/, '');

export class Commentary {
  /** onSay(team, text) hears every remark as it appears. */
  constructor(el, onSay = null) { this.el = el; this.onSay = onSay; this.start(null, false); }
  /** flip: the home side is the match's second team. */
  start(match, flip) {
    Object.assign(this, { match, flip, lines: [], queue: [], quiet: 0, calm: 0, used: [], turn: 0, began: false, since: 0, side: null, tired: new Set() });
    this.draw();
  }

  /** `good`: the team it went well for. */
  say(what, good, words = {}, big = false, idle = false) {
    const m = this.match;
    if (!m || (!big && this.quiet > 0)) return;
    if (idle && LINES[what].good.concat(LINES[what].bad).filter((l) => !this.used.includes(l)).length < 3) { this.calm = 0; return; } // better quiet than the same again
    if (big) this.queue = [];
    const say = (team, delay) => {
      const pool = LINES[what][team === good ? 'good' : 'bad'], fresh = pool.filter((l) => !this.used.includes(l)), line = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
      this.used.push(line); if (this.used.length > 90) this.used.shift();
      const [h, a] = this.flip ? [1, 0] : [0, 1], fill = { t: m.teams[team].club.name, o: m.teams[1 - team].club.name, s: `${m.teams[h].score} - ${m.teams[a].score}`, ...words };
      this.queue.push({ team, delay, text: line.replace(/\{(\w)\}/g, (_, k) => fill[k] ?? '') });
    };
    this.quiet = WAIT; this.calm = 0;
    if (big) { say(good, 0); say(1 - good, 1.7); this.quiet += 1.7; return; }
    this.turn++;
    say(this.turn % 2 ? good : 1 - good, 0); // by turns
    if (Math.random() < 0.35) { say(this.turn % 2 ? 1 - good : good, 1.5); this.quiet += 1.5; } // and sometimes an answer
  }

  event(e) {
    const m = this.match;
    if (!m || m.opts.practice) return;
    const p = e.player, team = p?.team, [a, b] = m.teams.map((t) => t.score);
    switch (e.type) {
      case 'restart':
        if (e.kind === 'kickoff') { if (!this.began) { this.began = true; this.half = m.half; this.say('start', this.flip ? 1 : 0, {}, true); } else if (m.half !== this.half) { this.half = m.half; this.lines = []; this.draw(); this.say('second', this.flip ? 1 : 0, {}, true); } }
        else if (e.kind === 'penalty') { if (!m.shootout) this.say('penalty', e.team, {}, true); }
        else if (e.kind === 'freekick' || e.kind === 'corner') this.say(e.kind, e.team);
        break;
      case 'goal': {
        const own = !e.scorer, mine = m.teams[e.team].score, theirs = m.teams[1 - e.team].score, words = { p: last(e.scorer), q: last(e.by), n: e.scorer?.goals };
        const late = m.half === 2 && m.minute >= 85 && Math.abs(mine - theirs) <= 1;
        this.say(own ? 'own' : late ? 'late' : mine === theirs ? 'equaliser' : e.scorer.goals > 1 ? 'second_goal' : mine - theirs >= 4 ? 'rout' : 'goal', e.team, words, true);
        break;
      }
      case 'spot': // a kick of a shoot-out
        if (e.won || e.saved) break; // the end comes with the whistle, a save with the save
        this.quiet = Math.min(this.quiet, 0); this.say(e.good ? 'spot_in' : 'spot_out', e.good ? team : 1 - team, { p: last(p) });
        break;
      case 'shot': if (m.shootout) break; this.say(m.lastKick?.volley ? 'volley' : 'shot', team, { p: last(p) }); break;
      case 'miss': this.quiet = Math.min(this.quiet, 0); this.say(e.by < 1.5 ? 'close' : 'miss', 1 - team, { p: last(p) }); break;
      case 'save': { // picking up a ball that rolls by is no save
        const k = m.lastKick;
        if (k?.shot && k.player && k.player.team !== team) { this.quiet = Math.min(this.quiet, 0); this.say('save', team, { q: last(p), p: last(k.player) }); }
        break;
      }
      case 'tackle': if (e.from && Math.random() < 0.6) this.say(e.slide ? 'slide' : 'tackle', team, { p: last(p), q: last(e.from) }); break;
      case 'ankles': this.quiet = 0; this.say(e.times > 1 ? 'dance' : 'ankles', e.by.team, { p: last(e.by), q: last(p), n: e.times }); break;
      case 'card': { const name = last(e.name); this.quiet = 0; this.say(e.color, 1 - e.team, { p: name, q: name }, e.color === 'red'); break; }
      case 'injury': this.say('hurt', 1 - e.team, { p: last(e.name), q: last(e.name) }); break;
      case 'squad': if (e.on) this.say('sub', e.team, { p: last(e.on), q: last(e.on) }); break;
      case 'var': this.quiet = 0; this.say('var', m.state === 'var' && p && /offside|goal/i.test(e.text) ? p.team : 1 - (p?.team ?? 0)); break;
      case 'disallowed': this.say('disallowed', 1 - e.team, {}, true); break;
      case 'toast':
        if (e.text === 'PENALTY SHOOT-OUT') this.say('shootout', this.flip ? 1 : 0, {}, true);
        else if (e.text === 'OFFSIDE' && m.restart) this.say('offside', m.restart.team);
        else if (e.text === 'HALF TIME') this.say(a === b ? 'half_level' : 'half_up', a === b ? (this.flip ? 1 : 0) : a > b ? 0 : 1, {}, true);
        break;
      case 'fulltime':
        if (m.pens) { const won = m.margin > 0 ? 0 : 1; this.say('spot_won', won, { s: (this.flip ? [...m.pens].reverse() : m.pens).join('-') }, true); break; }
        this.say(a === b ? 'full_level' : 'full_up', a === b ? (this.flip ? 1 : 0) : a > b ? 0 : 1, {}, true); break;
    }
  }

  /** Something to say when nothing happens. */
  chat() {
    const m = this.match, o = m.ball.owner, [a, b] = m.teams.map((t) => t.score);
    const worn = m.players.find((p) => p.role !== 'GK' && p.breath < 0.12 && !this.tired.has(p));
    if (o && o.role !== 'GK' && o.pos.x * m.teams[o.team].attackDir > 18) return this.say('attack', o.team, { p: last(o) }, false, true);
    if (o && this.since > 9) return this.say('hold', o.team, {}, false, true);
    if (worn && Math.random() < 0.5) { this.tired.add(worn); return this.say('tired', 1 - worn.team, { p: last(worn), q: last(worn) }); }
    return this.say(a === b ? 'level' : 'lead', a === b ? Math.round(Math.random()) : a > b ? 0 : 1, {}, false, true);
  }

  update(dt) {
    const m = this.match;
    if (!m) return;
    this.quiet -= dt;
    let changed = false;
    if (m.state === 'play') {
      const side = m.ball.owner ? m.ball.owner.team : this.side;
      this.since = side === this.side ? this.since + dt : 0; this.side = side;
      if ((this.calm += dt) > 8 && this.quiet <= 0 && !m.opts.practice) this.chat();
    }
    for (const q of [...this.queue]) if ((q.delay -= dt) <= 0) { this.queue.splice(this.queue.indexOf(q), 1); this.lines.push({ team: q.team, text: q.text, left: STAYS }); this.onSay?.(q.team, q.text); changed = true; }
    for (const l of this.lines) l.left -= dt;
    const stay = this.lines.filter((l) => l.left > 0).slice(-MOST);
    if (stay.length !== this.lines.length) { this.lines = stay; changed = true; }
    if (changed) this.draw();
  }

  /** The name and colour of a team's commentator. */
  who(team) { const { club } = this.match.teams[team]; return { name: `${(team === 1) !== this.flip ? 'Away' : 'Home'} · ${club.short}`, colour: club.main || club.shirt }; }

  /** lines: others than those of now, in a replay. */
  draw(lines = this.lines) {
    this.el.replaceChildren(...lines.map(({ team, text }) => {
      const { name, colour } = this.who(team), line = document.createElement('p'), who = document.createElement('b');
      line.style.setProperty('--c', colour);
      who.textContent = name;
      line.append(who, text);
      return line;
    }));
    while (this.el.scrollHeight > this.el.clientHeight + 1) this.el.firstChild.remove(); // no room for all of them: the oldest goes
  }
}
