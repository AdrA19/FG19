// A game with a friend or a stranger, from finding each other to the final whistle:
// who is ready, who has paused, whether the other one is still there. The host decides; the
// guest asks. What the match itself needs goes through host.js and guest.js.
import { Link, cleanCode } from './link.js';
import { Host } from './host.js';
import { Replica } from './guest.js';
import { VERSION, cleanPlan, cleanSeat, num, tame } from './wire.js';
import { CLUBS, teamOverall } from '../sim/teams.js';

const PAUSE = 40; // seconds one match against each other can be paused for, together
const GOAL_WAIT = 9.2, HALF_WAIT = 60; // seconds before it goes on without waiting for the other
const SILENT = 2.5, GONE = 12; // seconds without a word: something is wrong; they are gone
const PLACES = 8, SHUN = 25; // where strangers meet; seconds to stay away from a place where nobody answered
const START = 30; // seconds two strangers have for their team sheets
const clock = () => performance.now() / 1000;
const club = (v, or) => (Number.isInteger(v) && CLUBS[v] ? v : or);
/** Who they say they are. */
const cleanWho = (m) => ({ name: String(m.name ?? '').replace(/\p{C}/gu, '').trim().slice(0, 14), record: [0, 1, 2].map((i) => Math.round(num(m.record?.[i], 0, 9999))), medals: [0, 1, 2].map((i) => Math.round(num(m.medals?.[i], 0, 9999))) });
const cleanRules = (r) => ({
  arena: r?.arena === 'cage' ? 'cage' : 'full', together: !!r?.together, half: num(r?.half, 60, 360, 240), var: !!r?.var, injuries: !!r?.injuries,
  home: club(r?.home, 0), away: club(r?.away, 1), difficulty: ['amateur', 'normal', 'pro', 'world'].includes(r?.difficulty) ? r.difficulty : 'pro', keeper: ['amateur', 'normal', 'pro', 'world'].includes(r?.keeper) ? r.keeper : 'pro',
});
/** Between strangers there is nothing to agree on. */
export const FIXED = { full: { half: 120, var: true, injuries: true }, cage: { half: 60 } };
/** home, away: clubs. Two of the same: the guest gets the one that is closest in strength. */
function fixedRules(arena, home, away) {
  const r = cleanRules({ ...FIXED[arena], arena, home, away }), far = (c) => Math.abs(teamOverall(c.id) - teamOverall(r.home));
  if (r.home === r.away) r.away = CLUBS.filter((c) => c.id !== r.home && c.league < 3).reduce((a, b) => (far(b) < far(a) ? b : a)).id;
  return r;
}

/**
 * ui: { me() -> { name, record, medals, club, plan, cagePlan, seat }, start(rules, plans), kickOff(), held(), changed(), redraw(), left(why), share(clubs), file(data), tick() }.
 * share: the clubs that look the way you have them, for the friend to see; file: how the friend's look.
 * tick: called while looking for a stranger, to show the time.
 * phase: 'making', 'waiting' (for the friend), 'joining', 'finding' (a stranger), 'lobby', 'match'.
 * matched: the other one is a stranger. They hear your name, club and game plan, and nothing else.
 */
export class Online {
  constructor(ui) {
    Object.assign(this, { ui, host: false, phase: 'joining', code: '', rules: null, friend: null, game: 0, match: null, side: null, heard: 0, trouble: false, matched: false });
    this.connect();
    this.beats = setInterval(() => this.beat(), 250);
    this.last = clock();
  }
  /** A fresh line. Whatever an older one still has to say is not heard. */
  connect() {
    const { ui } = this, only = (f) => (v) => { if (link === this.link && !this.over) f(v); };
    const link = this.link = new Link({
      code: only((code) => { if (this.matched) { this.waitHere(); return; } this.code = code; this.phase = 'waiting'; ui.changed(); }),
      open: only(() => {
        this.heard = clock(); this.phase = 'lobby';
        if (this.matched) { clearTimeout(this.next); this.slips = 0; this.host = link.hosting; }
        link.send({ t: 'hello', v: VERSION, ...this.card() });
        if (this.host && !this.matched) this.tellRules();
        this.share(); ui.changed();
      }),
      message: only((m) => this.message(this.matched ? tame(m) : m)),
      fast: only((d) => { this.heard = clock(); if (this.host) this.side?.steer(d, clock()); else if (this.match) this.match.snapshot(d); }),
      file: only((d) => { this.heard = clock(); if (!this.matched) ui.file?.(d); }),
      close: only((why) => this.end(why)),
    });
  }
  make(rules) { this.host = true; this.phase = 'making'; this.rules = cleanRules(rules); this.link.make(); }
  join(code) { this.code = cleanCode(code); this.link.join(this.code); }

  // ------------------------------------------------------- finding a stranger
  // There are a few places to meet, the same for everybody. You take the first
  // one that is free and wait there; if it is taken, you go in. Whoever waits
  // further down keeps going back to the start, so all end up in the same place.
  find(arena) { Object.assign(this, { matched: true, arena: arena === 'cage' ? 'cage' : 'full', phase: 'finding', from: clock(), shun: [], slips: 0 }); this.look(); }
  /** The first place from n on that is worth a try, or -1. */
  worth(n) { for (; n < PLACES; n++) if (!(this.shun[n] > clock())) return n; return -1; }
  look(n = 0) {
    clearTimeout(this.next);
    this.place = this.worth(n);
    if (this.place < 0) { this.later(2, 2); return; } // all busy: again in a moment
    this.connect();
    this.link.meet(`fg19-find-${VERSION}-${this.arena}-${this.place + 1}`);
  }
  /** After s seconds and a bit, never the same for two people. */
  later(s, bit, what = () => this.look()) { clearTimeout(this.next); this.next = setTimeout(what, (s + Math.random() * bit) * 1000); }
  /** The place is yours. The first one is where everybody comes; from any other, look there again soon. */
  waitHere() { this.slips = 0; if (this.place > 0) this.later(4, 4, () => this.moveUp()); }
  moveUp() {
    if (this.link.pc || this.worth(0) >= this.place) { this.later(2, 2, () => this.moveUp()); return; } // someone is coming in, or nothing to look at
    this.link.close(); this.look();
  }
  /** It came to nothing before the match had begun. True if you go on looking. */
  fell(why) {
    if (!this.matched || this.phase === 'match') return false;
    const { hosting } = this.link, met = this.phase === 'lobby';
    this.link.close();
    Object.assign(this, { phase: 'finding', host: false, friend: null, trouble: false });
    if (why === 'service') { if (!navigator.onLine || ++this.slips > 3) return false; this.later(this.slips * 2, 1); }
    else if (hosting) this.later(0.5, 1);
    else { if (why !== 'full') this.shun[this.place] = clock() + SHUN; this.look(this.place + 1); }
    if (met) this.ui.changed();
    return true;
  }
  /** Seconds you have been looking, and until two strangers' match begins by itself. */
  get looking() { return Math.floor(clock() - this.from); }
  get startsIn() { return Math.max(0, Math.ceil(this.startAt - clock())); }

  // ----------------------------------------------------------------- before it
  /** What the other one hears about you: a stranger not how you have done. */
  card() { const { record, medals, ...me } = this.ui.me(); return this.matched ? me : { record, medals, ...me }; }
  setRules(rules) { this.rules = cleanRules(rules); this.tellRules(); this.share(); this.ui.changed(); }
  tellRules() { this.link.send({ t: 'rules', rules: this.rules }); }
  /** Your club, plan or way of switching is another one now. */
  tellMe() { if (this.phase === 'lobby') { this.link.send({ t: 'me', ...this.card() }); this.share(); } }
  /** Your own club looks the way you have it, for both of you; playing together, both clubs look the host's way. */
  share() { if (this.phase === 'lobby' && !this.matched) this.ui.share?.(this.host && !this.versus ? [this.ui.me().club, this.rules.away] : [this.ui.me().club]); }
  /** What to call the other one. */
  get name() { return this.friend?.name || (this.matched ? 'Your opponent' : 'Your friend'); }
  /** The same, in the middle of a sentence. */
  get them() { return this.friend?.name || (this.matched ? 'your opponent' : 'your friend'); }
  get versus() { return !this.rules?.together; }
  /** Host: on to the team sheets. */
  start() {
    if (!this.host || this.phase === 'joining' || !this.friend) return;
    const me = this.ui.me(), r = this.matched ? fixedRules(this.arena, me.club, this.friend.club) : cleanRules({ ...this.rules, home: me.club, away: this.versus ? this.friend.club : this.rules.away });
    if (r.home === r.away) r.away = (r.home + 1) % CLUBS.length;
    this.rules = r; this.game++;
    const planOf = (who) => (r.arena === 'cage' && who.cagePlan) || who.plan, plans = [planOf(me), this.versus ? planOf(this.friend) : null];
    this.link.send({ t: 'match', g: this.game, rules: r, plans });
    this.begin(r, plans);
  }
  begin(rules, plans) {
    Object.assign(this, { phase: 'match', rules, ready: [false, false], held: null, left: this.versus ? PAUSE : null, going: false, again: [false, false], seen: [false, false], was: '', since: 0, startAt: clock() + START });
    this.match = this.ui.start(rules, plans);
    if (this.host) this.side = new Host(this.match, this.link, { team: this.versus ? 1 : 0, seat: this.friend.seat, game: this.game });
    this.ui.changed();
  }
  /** Guest: the match to look at. */
  copy(opts) { return new Replica(opts, this.link, { flip: this.versus, game: this.game, stranger: this.matched }); }

  // ---------------------------------------------------------------- what is said
  message(m) {
    this.heard = clock();
    if (this.trouble) { this.trouble = false; this.ui.changed(); }
    const g = m.g === undefined || m.g === this.game;
    if (m.t === 'bye') { this.end('left'); return; }
    if (m.t === 'hello' || m.t === 'me') {
      if (m.t === 'hello' && m.v !== VERSION) { this.end('version'); return; }
      this.friend = { ...cleanWho(m), club: club(m.club, 1), plan: cleanPlan(m.plan), cagePlan: m.cagePlan ? cleanPlan(m.cagePlan) : null, seat: cleanSeat(m.seat) };
      this.ui.changed();
      if (this.matched && this.host && this.phase === 'lobby') this.start();
      return;
    }
    if (this.host) {
      if (!this.match || !g) return;
      if (m.t === 'do') { if (this.side?.command(m.c || {})) this.ui.redraw(); } else if (['ready', 'hold', 'go', 'seen', 'again'].includes(m.t)) this.said(m.t, 1);
      return;
    }
    if (this.matched && m.t === 'match') {
      if (!this.friend || !Number.isInteger(m.g) || (this.match && this.match.state !== 'fulltime')) return;
      this.game = m.g; this.begin(fixedRules(this.arena, m.rules?.home, m.rules?.away), [cleanPlan(m.plans?.[0]), cleanPlan(m.plans?.[1])]);
    } else if (m.t === 'rules') { if (this.matched) return; this.rules = cleanRules(m.rules); this.ui.changed(); }
    else if (m.t === 'match') { this.game = m.g; this.begin(cleanRules(m.rules), [cleanPlan(m.plans?.[0]), m.plans?.[1] ? cleanPlan(m.plans[1]) : null]); }
    else if (!this.match || !g) return;
    else if (m.t === 'tick') { if (this.match.tick_(m)) this.ui.redraw(); }
    else if (m.t === 'state') this.setState(m);
  }
  /** One of you (0: host, 1: guest) wants something. The guest's own wishes go to the host. */
  say(what) { if (this.phase !== 'match') return; if (this.host) this.said(what, 0); else { if (what === 'again') this.link.send({ t: 'me', ...this.card() }); this.link.send({ t: what, g: this.game }); } }
  said(what, who) {
    const m = this.match;
    if (what === 'ready') { this.ready[who] = true; if (!this.going && this.ready.every(Boolean)) { this.going = true; this.ready = [false, false]; this.ui.kickOff(); } }
    else if (what === 'hold') { if (!this.going || this.held || this.left === 0 || ['halftime', 'fulltime'].includes(m.state)) return; this.held = { by: who, ok: [false, false] }; }
    else if (what === 'go') { if (!this.held) return; this.held.ok[who] = true; if (this.held.ok.every(Boolean)) this.held = null; }
    else if (what === 'seen') this.seen[who] = true;
    else if (what === 'again') { this.again[who] = true; if (m.state === 'fulltime' && this.again.every(Boolean)) { this.start(); return; } }
    this.tellState();
  }
  tellState() {
    const { ready, held, going, again } = this, left = this.left === null ? null : Math.ceil(this.left);
    this.link.send({ t: 'state', g: this.game, ready, held, left, going, again });
    this.ui.held(); this.ui.changed();
  }
  setState(m) {
    const two = (v) => [!!v?.[0], !!v?.[1]];
    this.ready = two(m.ready); this.again = two(m.again);
    this.held = m.held ? { by: m.held.by ? 1 : 0, ok: two(m.held.ok) } : null;
    this.left = m.left === null ? null : num(m.left, 0, PAUSE);
    if (m.going && !this.going) { this.going = true; this.ui.kickOff(); }
    this.ui.held(); this.ui.changed();
  }
  /** Which of the two you are. */
  get me() { return this.host ? 0 : 1; }
  get frozen() { return !this.going || !!this.held; }

  // ----------------------------------------------------------------- during it
  /** Host: some moments wait for the other one. Before the match moves on. */
  before() {
    if (!this.host) return;
    const m = this.match;
    if (m.state !== this.was) {
      this.was = m.state; this.since = clock(); this.seen = [false, false];
      if (m.state === 'halftime') this.ready = [false, false];
    }
    if (m.state === 'goal' && !this.seen.every(Boolean) && clock() - this.since < GOAL_WAIT) m.stateTime = Math.min(m.stateTime, 4.3);
    if (m.state === 'halftime') m.stateTime = this.ready.every(Boolean) || clock() - this.since > HALF_WAIT ? 9 : Math.min(m.stateTime, 2.5);
    this.side?.before(clock());
  }
  events(list) { if (this.host) this.side?.sent(list); }
  after() { if (this.host) this.side?.after(clock()); else this.match.after(); }

  beat() {
    const now = clock(), dt = now - this.last;
    this.last = now;
    if (this.phase === 'finding') { if (navigator.onLine) this.ui.tick?.(); else this.end('service'); return; }
    if (!['lobby', 'match'].includes(this.phase)) return;
    this.beatAt = (this.beatAt || 0) + dt;
    if (this.beatAt > 1) { this.beatAt = 0; this.link.send({ t: 'alive' }); }
    if (this.host && this.held && this.left !== null) {
      const was = Math.ceil(this.left);
      this.left = Math.max(0, this.left - dt);
      if (this.left === 0) this.held = null; // used up: the match goes on
      if (Math.ceil(this.left) !== was) this.tellState();
    }
    if (this.matched && this.phase === 'match' && !this.going && this.startsIn !== this.shown) {
      this.shown = this.startsIn; this.ui.changed();
      if (this.host && !this.shown) for (const who of [0, 1]) if (!this.going) this.said('ready', who); // a stranger may never press it
    }
    const quiet = now - this.heard;
    // Long asleep yourself (a laptop closed): give them a moment to be heard first.
    if (dt > 5) { this.heard = Math.max(this.heard, now - SILENT); return; }
    if (quiet > GONE) { this.end('lost'); return; }
    if ((quiet > SILENT) !== this.trouble) { this.trouble = quiet > SILENT; this.ui.changed(); }
  }

  /** You go. */
  leave() { if (this.over) return; this.link.send({ t: 'bye' }); this.over = true; clearInterval(this.beats); clearTimeout(this.next); this.link.close(); }
  /** It ends: why, as in link.js, or 'version' or 'lost'. */
  end(why) { if (this.over || this.fell(why)) return; this.over = true; clearInterval(this.beats); clearTimeout(this.next); this.link.close(); this.ui.left(why); }
}
