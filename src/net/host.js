// The match itself runs on one side only, the one that made the game. This
// sends it to the friend and does what they ask.
import { snapshot, pack, cleanPlan, cleanSeat, num, angle, LOCAL } from './wire.js';
import { V3 } from '../sim/vec.js';

const RATE = 1 / 30; // seconds between snapshots
const KICKS = ['shot', 'pass', 'lob'];
const near = (v) => Math.round(v * 1000) / 1000;
const who = (p) => ({ squad: p.squad, number: p.number, natural: p.natural, attrs: Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, near(v)])), fit: Math.round(p.fit * 50) / 50, yellow: p.yellow, goals: p.goals, hurt: p.hurt, ...(p.red && { red: p.red }) });
const where = (v) => [near(v.x), near(v.z)];
const refOf = (p) => p?.id ?? -1;

export class Host {
  /** team: the friend's; seat: how they switch players. */
  constructor(match, link, { team, seat, game = 1 }) {
    Object.assign(this, { m: match, link, game, ack: 0, input: null, due: 0, news: [], sentRoster: '', sentMeta: '', checked: 0 });
    match.addFriend(team, cleanSeat(seat));
    this.flush(true);
  }

  // ------------------------------------------------------------- what they do
  /** [seq, player, x, z, sprint, close control, pressing, yaw or null] */
  steer(a, now) {
    if (!Array.isArray(a) || !Number.isFinite(a[0]) || a[0] <= this.ack) return;
    this.ack = a[0];
    this.input = { id: a[1], x: num(a[2], -1, 1), z: num(a[3], -1, 1), sprint: !!a[4], close: !!a[5], press: !!a[6], yaw: angle(a[7]), at: now };
  }
  /** Before the match moves on: their player does what they want. */
  before(now) {
    const { friend } = this.m, h = friend?.human, a = this.input;
    if (!h || !h.isHuman) { this.kick = null; return; }
    if (!a || now - a.at > 0.5) { h.input.move.set(0, 0, 0); h.input.sprint = h.input.pressing = false; } // nothing heard: stand still
    else if (a.id === h.id) {
      const l = Math.max(1, Math.hypot(a.x, a.z));
      h.input.move.set(a.x / l, 0, a.z / l);
      Object.assign(h.input, { sprint: a.sprint, closeControl: a.close, pressing: a.press, faceYaw: a.yaw });
    }
    // Their kick can come a moment before the ball does here.
    const k = this.kick;
    if (k && (this.m.time > k.until || k.id !== h.id || this.m.kick(h, k.spec))) this.kick = null;
  }
  /** Something they did. True if the open game plan here may look different now. */
  command(c) {
    const { m } = this, { friend } = m, h = friend?.human;
    if (!friend || !h) return false;
    const mine = c.id === h.id, team = m.teams[friend.team], from = m.events.length;
    switch (c.k) {
      case 'kick':
        if (mine && KICKS.includes(c.kind)) {
          const p = m.players.find((q) => q.id === c.to && q.team === h.team && q !== h) || null;
          this.kick = { id: c.id, until: m.time + 0.3, spec: { kind: c.kind, power: num(c.power, 0, 1), target: new V3(num(c.x, -90, 90), num(c.y, 0, 12), num(c.z, -90, 90)), receiver: p, curl: num(c.curl, -1, 1), exact: !!c.exact, open: !!c.open } };
        }
        break;
      case 'tackle': if (mine) m.tackle(h); break;
      case 'slide': if (mine) { h.yaw = angle(c.yaw) ?? h.yaw; m.slideTackle(h); } break;
      case 'flick': if (mine) m.flickUp(h); break;
      case 'skill': if (mine && [1, 2, 3, 4].includes(c.kind) && Math.abs(c.side) === 1) m.skill(h, c.kind, c.side); break;
      case 'jump': if (mine && m.state === 'play' && m.ball.owner !== h) m.jump(h); break;
      case 'ask': if (mine) m.requestPass(h); break;
      case 'switch': { const p = team.players.find((q) => q.id === c.to && q.role !== 'GK'); if (mine) m.switchToBest(p || null, friend); break; }
      case 'auto': m.setAuto(!!c.on, friend); break;
      case 'leap': if (mine) m.leap(h, num(c.z, -9, 9), num(c.y, 0, 4)); break;
      case 'lets': m.setLets(!!c.on, friend); break;
      case 'seat': m.setSwitching(cleanSeat(c.opts), friend); break;
      case 'plan': m.setTactics(friend.team, cleanPlan(c.patch)); break;
      case 'swap': {
        const at = (r) => (r?.p !== undefined ? team.players.find((q) => q.id === r.p) : team.bench.find((q) => q.squad === r?.b)), a = at(c.a), b = at(c.b);
        if (a && b) m.swapPlayers(friend.team, a, b);
        break;
      }
      default: return false;
    }
    if (['flick', 'swap', 'plan', 'seat', 'auto'].includes(c.k)) for (const e of m.events.slice(from)) e.theirs = true; // they know
    if (!['plan', 'swap'].includes(c.k)) return false;
    this.checked = -1; // the squads go out with the next frame: once, however many of these came
    return true;
  }

  // --------------------------------------------------------- what they get to see
  /** The events of this frame, before they are handled here. */
  sent(list) { for (const e of list) if (!e.theirs && !LOCAL.has(e.type)) this.news.push(e.type === 'fulltime' ? { ...e, stats: this.m.stats } : e.type === 'restart' ? { ...e, yaw: this.m.friend?.human?.yaw } : e); }

  after(now) {
    this.flush(now > this.checked + 0.5);
    if (now < this.due) return;
    this.due = Math.max(this.due + RATE, now - RATE);
    this.link.sendFast(snapshot(this.m, this.game, this.ack));
  }
  /** The state of play, the squads and what happened: only what is new, and always in this order. */
  flush(squads) {
    const { m } = this, out = { t: 'tick', g: this.game };
    if (squads || this.news.some((e) => ['squad', 'injury', 'card', 'goal'].includes(e.type))) {
      this.checked = performance.now() / 1000;
      const roster = m.teams.map((t) => ({ tactics: t.tactics, subs: t.subs, players: t.players.map((p) => ({ id: p.id, index: p.index, role: p.role, home: where(p.home), ...who(p) })), bench: t.bench.map(who), off: t.off.map(who) })), text = JSON.stringify(roster);
      if (text !== this.sentRoster) { this.sentRoster = text; out.roster = roster; }
    }
    const r = m.restart, k = m.lastKick;
    const meta = {
      state: m.state, half: m.half, added: m.added, scores: m.teams.map((t) => t.score), dirs: m.teams.map((t) => t.attackDir),
      restart: r && { type: r.type, team: r.team, at: where(r.at), taker: refOf(r.taker) }, target: refOf(m.passTarget), last: m.lastOwnerTeam ?? null, touch: refOf(m.ball.lastTouch),
      kick: { time: k.time, player: refOf(k.player), kind: k.kind, speed: k.speed, volley: !!k.volley, set: k.set || null, from: k.from }, you: refOf(m.friend?.human), them: refOf(m.human), goals: m.goals, cards: m.cards,
    }, text = JSON.stringify(meta);
    if (text !== this.sentMeta) { this.sentMeta = text; out.meta = meta; out.since = m.stateTime; }
    if (this.news.length) { out.events = pack(this.news); this.news = []; }
    if (out.roster || out.meta || out.events) this.link.send(out);
  }
}
