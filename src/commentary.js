// Two commentators, in writing at the side of the screen. One is a fan of the
// home side, the other of the away side, and neither can hide it. Their words are in lines.js.
import { LINES } from './lines.js';
import { SILLY_LINES } from './memeLines.js';
import { fun } from './fun.js';

export const STAYS = 9, MOST = 4;
const WAIT = 3.2; // seconds between two remarks. Above: how long one stays, and how many at once

const last = (p) => (typeof p === 'string' ? p : p?.name || 'someone').replace(/^\S\.\s*/, '');

export class Commentary {
  /** onSay(team, text) hears every remark as it appears. */
  constructor(el, onSay = null) { this.el = el; this.onSay = onSay; this.start(null, false); }
  /** flip: the home side is the match's second team. */
  start(match, flip) {
    Object.assign(this, { match, flip, lines: [], queue: [], quiet: 0, calm: 0, used: [], turn: 0, began: false, since: 0, side: null, tired: new Set(), behind: [false, false], before: [false, false] });
    this.draw();
  }

  /** `good`: the team it went well for. */
  say(what, good, words = {}, big = false, idle = false) {
    const m = this.match;
    if (!m || (!big && this.quiet > 0)) return;
    if (idle && LINES[what].good.concat(LINES[what].bad).filter((l) => !this.used.includes(l)).length < 3) { this.calm = 0; return; } // better quiet than the same again
    if (big) this.queue = [];
    const say = (team, delay) => {
      const silly = fun.on && Math.random() < 0.6 && SILLY_LINES[what], side = team === good ? 'good' : 'bad', pool = silly && !silly[side].every((l) => this.used.slice(-60).includes(l)) ? silly[side] : LINES[what][side], fresh = pool.filter((l) => !this.used.includes(l)), line = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
      this.used.push(line); if (this.used.length > 260) this.used.shift();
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
        const k = m.lastKick, theirKick = !own && k?.player === e.scorer ? k : null, turned = mine - theirs === 1 && this.behind[e.team];
        const how = !theirKick ? '' : theirKick.set === 'penalty' ? 'pen_goal' : theirKick.set === 'freekick' ? 'free_goal' : theirKick.volley ? 'volley_goal' : theirKick.kind === 'header' ? 'header' : !m.cage && theirKick.from > 24 ? 'far' : '';
        this.say(own ? 'own' : e.scorer.goals === 3 ? 'hattrick' : late ? 'late' : mine === theirs ? 'equaliser' : turned ? 'comeback' : how || (mine - theirs >= 4 ? 'rout' : e.scorer.goals > 1 ? 'second_goal' : m.half === 1 && m.minute <= 6 ? 'early' : 'goal'), e.team, words, true);
        this.before = this.behind;
        this.behind = [a < b, b < a].map((now, i) => now || (this.behind[i] && a === b)); // still so while it is level: the next one turns it round
        break;
      }
      case 'spot': // a kick of a shoot-out
        if (e.won || e.saved) break; // the end comes with the whistle, a save with the save
        this.quiet = Math.min(this.quiet, 0); this.say(e.good ? 'spot_in' : 'spot_out', e.good ? team : 1 - team, { p: last(p) });
        break;
      case 'shot': if (m.shootout) break; this.say(m.lastKick?.volley ? 'volley' : 'shot', team, { p: last(p) }); break;
      case 'miss': this.quiet = Math.min(this.quiet, 0); this.say(e.by < 1.5 ? 'close' : 'miss', 1 - team, { p: last(p) }); break;
      case 'post': { const k = m.lastKick; if (k?.player && k.kind !== 'pass' && !m.shootout) { this.quiet = Math.min(this.quiet, 0); this.say('post', 1 - k.player.team, { p: last(k.player) }); } break; }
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
      case 'disallowed': this.behind = this.before; this.say('disallowed', 1 - e.team, {}, true); break;
      case 'toast':
        if (e.text === 'PENALTY SHOOT-OUT') this.say('shootout', this.flip ? 1 : 0, {}, true);
        else if (/ADDED TIME/.test(e.text)) this.say('added', a === b ? Math.round(Math.random()) : a < b ? 0 : 1);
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
    if (m.half === 2 && m.minute >= 80 && Math.abs(a - b) <= 1 && Math.random() < 0.6) return this.say('ending', a === b ? Math.round(Math.random()) : a < b ? 0 : 1, {}, false, true);
    if (m.cage && Math.random() < 0.3) return this.say('cage', Math.round(Math.random()), {}, false, true);
    // A number now and then, once there is one to talk about.
    const [x, y] = m.stats, ball = x.possession + y.possession, share = ball ? Math.round((x.possession / ball) * 100) : 50, most = x.shots > y.shots ? 0 : 1;
    if (m.minute > 20 && Math.random() < 0.25) {
      if (Math.abs(x.shots - y.shots) >= 4) return this.say('facts_shots', most, { n: m.stats[most].shots }, false, true);
      if (Math.abs(share - 50) >= 10) return this.say('facts_ball', share > 50 ? 0 : 1, { n: Math.max(share, 100 - share) }, false, true);
    }
    return this.say(a === b ? 'level' : Math.abs(a - b) >= 3 ? 'cruise' : 'lead', a === b ? Math.round(Math.random()) : a > b ? 0 : 1, {}, false, true);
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
