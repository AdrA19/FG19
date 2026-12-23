// A game with a friend, from the code to the final whistle: who is ready, who
// has paused, whether the other one is still there. The host decides; the
// guest asks. What the match itself needs goes through host.js and guest.js.
import { Link, cleanCode } from './link.js';
import { Host } from './host.js';
import { Replica } from './guest.js';
import { VERSION, cleanPlan, cleanSeat, num } from './wire.js';
import { CLUBS } from '../sim/teams.js';

const PAUSE = 40; // seconds one match against each other can be paused for, together
const GOAL_WAIT = 9.2, HALF_WAIT = 60; // seconds before it goes on without waiting for the other
const SILENT = 2.5, GONE = 12; // seconds without a word: something is wrong; they are gone
const clock = () => performance.now() / 1000;
const club = (v, or) => (Number.isInteger(v) && CLUBS[v] ? v : or);
/** Who they say they are. */
const cleanWho = (m) => ({ name: String(m.name ?? '').trim().slice(0, 14), record: [0, 1, 2].map((i) => Math.round(num(m.record?.[i], 0, 9999))) });
const cleanRules = (r) => ({
  arena: r?.arena === 'cage' ? 'cage' : 'full', together: !!r?.together, half: num(r?.half, 60, 360, 240), var: !!r?.var, injuries: !!r?.injuries,
  home: club(r?.home, 0), away: club(r?.away, 1), difficulty: ['amateur', 'normal', 'pro', 'world'].includes(r?.difficulty) ? r.difficulty : 'pro', keeper: ['amateur', 'normal', 'pro', 'world'].includes(r?.keeper) ? r.keeper : 'pro',
});

/**
 * ui: { me() -> { name, record, club, plan, cagePlan, seat }, start(rules, plans), kickOff(), held(), changed(), redraw(), left(why), share(clubs), file(data) }.
 * share: the clubs that look the way you have them, for the friend to see; file: how the friend's look.
 * phase: 'making', 'waiting' (for the friend), 'joining', 'lobby', 'match'.
 */
export class Online {
  constructor(ui) {
    Object.assign(this, { ui, host: false, phase: 'joining', code: '', rules: null, friend: null, game: 0, match: null, side: null, heard: 0, trouble: false });
    this.link = new Link({
      code: (code) => { this.code = code; this.phase = 'waiting'; ui.changed(); },
      open: () => { this.heard = clock(); this.phase = 'lobby'; this.link.send({ t: 'hello', v: VERSION, ...ui.me() }); if (this.host) this.tellRules(); this.share(); ui.changed(); },
      message: (m) => this.message(m),
      fast: (d) => { this.heard = clock(); if (this.host) this.side?.steer(d, clock()); else if (this.match) this.match.snapshot(d); },
      file: (d) => { this.heard = clock(); ui.file?.(d); },
      close: (why) => this.end(why),
    });
    this.beats = setInterval(() => this.beat(), 250);
    this.last = clock();
  }
  make(rules) { this.host = true; this.phase = 'making'; this.rules = cleanRules(rules); this.link.make(); }
  join(code) { this.code = cleanCode(code); this.link.join(this.code); }

  // ----------------------------------------------------------------- before it
  setRules(rules) { this.rules = cleanRules(rules); this.tellRules(); this.share(); this.ui.changed(); }
  tellRules() { this.link.send({ t: 'rules', rules: this.rules }); }
  /** Your club, plan or way of switching is another one now. */
  tellMe() { if (this.phase === 'lobby') { this.link.send({ t: 'me', ...this.ui.me() }); this.share(); } }
  /** Your own club looks the way you have it, for both of you; playing together, both clubs look the host's way. */
  share() { if (this.phase === 'lobby') this.ui.share?.(this.host && !this.versus ? [this.ui.me().club, this.rules.away] : [this.ui.me().club]); }
  /** What to call the other one. */
  get name() { return this.friend?.name || 'Your friend'; }
  get versus() { return !this.rules?.together; }
  /** Host: on to the team sheets. */
  start() {
    if (!this.host || this.phase === 'joining' || !this.friend) return;
    const me = this.ui.me(), r = cleanRules({ ...this.rules, home: me.club, away: this.versus ? this.friend.club : this.rules.away });
    if (r.home === r.away) r.away = (r.home + 1) % CLUBS.length;
    this.rules = r; this.game++;
    const planOf = (who) => (r.arena === 'cage' && who.cagePlan) || who.plan, plans = [planOf(me), this.versus ? planOf(this.friend) : null];
    this.link.send({ t: 'match', g: this.game, rules: r, plans });
    this.begin(r, plans);
  }
  begin(rules, plans) {
    Object.assign(this, { phase: 'match', rules, ready: [false, false], held: null, left: this.versus ? PAUSE : null, going: false, again: [false, false], seen: [false, false], was: '', since: 0 });
    this.match = this.ui.start(rules, plans);
    if (this.host) this.side = new Host(this.match, this.link, { team: this.versus ? 1 : 0, seat: this.friend.seat, game: this.game });
    this.ui.changed();
  }
  /** Guest: the match to look at. */
  copy(opts) { return new Replica(opts, this.link, { flip: this.versus, game: this.game }); }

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
      return;
    }
    if (this.host) {
      if (!this.match || !g) return;
      if (m.t === 'do') { if (this.side?.command(m.c || {})) this.ui.redraw(); } else if (['ready', 'hold', 'go', 'seen', 'again'].includes(m.t)) this.said(m.t, 1);
      return;
    }
    if (m.t === 'rules') { this.rules = cleanRules(m.rules); this.ui.changed(); }
    else if (m.t === 'match') { this.game = m.g; this.begin(cleanRules(m.rules), [cleanPlan(m.plans?.[0]), m.plans?.[1] ? cleanPlan(m.plans[1]) : null]); }
    else if (!this.match || !g) return;
    else if (m.t === 'tick') { if (this.match.tick_(m)) this.ui.redraw(); }
    else if (m.t === 'state') this.setState(m);
  }
  /** One of you (0: host, 1: guest) wants something. The guest's own wishes go to the host. */
  say(what) { if (this.phase !== 'match') return; if (this.host) this.said(what, 0); else { if (what === 'again') this.link.send({ t: 'me', ...this.ui.me() }); this.link.send({ t: what, g: this.game }); } }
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
    if (m.state === 'goal' && !this.seen.every(Boolean) && clock() - this.since < GOAL_WAIT) m.stateTime = Math.min(m.stateTime, 3.1);
    if (m.state === 'halftime') m.stateTime = this.ready.every(Boolean) || clock() - this.since > HALF_WAIT ? 9 : Math.min(m.stateTime, 2.5);
    this.side?.before(clock());
  }
  events(list) { if (this.host) this.side?.sent(list); }
  after() { if (this.host) this.side?.after(clock()); else this.match.after(); }

  beat() {
    const now = clock(), dt = now - this.last;
    this.last = now;
    if (!['lobby', 'match'].includes(this.phase)) return;
    this.beatAt = (this.beatAt || 0) + dt;
    if (this.beatAt > 1) { this.beatAt = 0; this.link.send({ t: 'alive' }); }
    if (this.host && this.held && this.left !== null) {
      const was = Math.ceil(this.left);
      this.left = Math.max(0, this.left - dt);
      if (this.left === 0) this.held = null; // used up: the match goes on
      if (Math.ceil(this.left) !== was) this.tellState();
    }
    const quiet = now - this.heard;
    // Long asleep yourself (a laptop closed): give them a moment to be heard first.
    if (dt > 5) { this.heard = Math.max(this.heard, now - SILENT); return; }
    if (quiet > GONE) { this.end('lost'); return; }
    if ((quiet > SILENT) !== this.trouble) { this.trouble = quiet > SILENT; this.ui.changed(); }
  }

  /** You go. */
  leave() { if (this.over) return; this.link.send({ t: 'bye' }); this.over = true; clearInterval(this.beats); this.link.close(); }
  /** It ends: why, as in link.js, or 'version' or 'lost'. */
  end(why) { if (this.over) return; this.over = true; clearInterval(this.beats); this.link.close(); this.ui.left(why); }
}
