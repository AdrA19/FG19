// Career: you run a small club in the Premier Division or the Liga Primera, and
// play its matches. Everybody in the league is a person here, with an age, a
// price and a contract, and nobody is above 80 when it starts. Plain data, so it
// can be saved as JSON. Money is in millions, wages in thousands a week.
import { CLUBS, LEAGUES, makeName, ratedAttrs } from './teams.js';
import { makeRng } from './vec.js';
import { FORMATIONS, positionName } from './tactics.js';
import { newLeague, readLeague, finished, fixture, position } from './league.js';

export const CAREER_LEAGUES = [1, 2]; // places in LEAGUES
export const START_MONEY = 20, BASE_MAX = 80, MOST = 30, LEAST = 16; // the size of your squad
const TOP = 94, START_REP = 70;
const POSITIONS = ['GK', 'RB', 'CB', 'LB', 'CDM', 'CM', 'CAM', 'RM', 'LM', 'RW', 'LW', 'ST'];
/** A squad at the start: where they play, and their numbers. */
const PLACES = ['GK', 'GK', 'RB', 'RB', 'CB', 'CB', 'CB', 'LB', 'LB', 'CDM', 'CM', 'CM', 'CM', 'CAM', 'RW', 'RW', 'LW', 'LW', 'ST', 'ST'];
const NUMBERS = [1, 13, 2, 12, 4, 5, 14, 3, 15, 6, 8, 16, 18, 10, 7, 17, 11, 20, 9, 19];
/** Yours, the same in every new career. */
const YOURS = [63, 57, 62, 57, 64, 62, 58, 61, 58, 63, 64, 62, 58, 60, 63, 58, 62, 59, 65, 60];
const YOUR_AGES = [27, 19, 24, 31, 29, 25, 18, 23, 28, 30, 26, 22, 17, 21, 25, 18, 24, 20, 28, 19];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cents = (v) => Math.round(v * 100) / 100;
function dice(c) { const rng = makeRng(c.seed + ++c.rolls * 7919); for (let i = 0; i < 8; i++) rng(); return rng; }
const any = (rng, list) => list[Math.floor(rng() * list.length)];

export const lineOf = (pos) => (pos === 'GK' ? 'GK' : /B$/.test(pos) ? 'DEF' : /M$/.test(pos) ? 'MID' : 'FWD');
const CLOSE = { LB: 'RB LM', RB: 'LB RM', LM: 'LW RM', RM: 'RW LM', LW: 'RW LM', RW: 'LW RM', CM: 'CDM CAM', CDM: 'CM', CAM: 'CM' };
/** How much worse someone is thought to be away from their own position. */
const off = (own, at) => (own === at ? 0 : own === 'GK' || at === 'GK' ? 45 : CLOSE[own]?.split(' ').includes(at) ? 2 : lineOf(own) === lineOf(at) ? 5 : 12);

const wageFor = (r) => Math.max(2, Math.round(8 * 1.125 ** (r - 62)));
/** What someone is worth, in millions. */
export function valueOf(p) {
  const v = 0.5 * 1.2 ** (p.r - 60) * (p.a <= 23 ? 1.2 : p.a <= 28 ? 1 : p.a <= 31 ? 0.75 : p.a <= 33 ? 0.45 : 0.25) * (1 + Math.max(0, p.t - p.r) * 0.035);
  return v < 1 ? Math.max(0.05, Math.round(v * 20) / 20) : v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
}
const price = (v) => (v < 10 ? Math.max(0.1, Math.round(v * 10) / 10) : Math.round(v));
/** A buyout clause of `times` what they are worth now. They may well get better than that. */
const clauseFor = (p, times) => price(valueOf(p) * times);

// r: how good (0 to 99), t: how good they can get, a: age, w: wage, c: seasons left,
// e: energy, m and g: matches and goals this season, k: number, l: for sale,
// x: buyout clause. Whoever pays that in a transfer window gets them, whatever their club says.
function person(c, rng, { p, r, a, t }) {
  const from = c.l.club >= 0 && LEAGUES[1].clubs.includes(c.l.club) ? 'british' : 'spanish';
  const can = t ?? (a < 25 ? r + rng() * (26 - a) * 2.2 : r + rng() * 2);
  const q = { id: c.ids++, n: makeName(rng, from), p, r, t: Math.round(clamp(can, r, TOP)), a, w: wageFor(r), c: 1 + Math.floor(rng() * 4), e: 100, inj: 0, ban: 0, m: 0, g: 0, k: 0, l: false, asked: 0 };
  return { ...q, x: clauseFor(q, 1.7 + rng()) };
}
function youngster(c, rng, p, r, more) { const a = 16 + Math.floor(rng() * 3); return person(c, rng, { p, r: Math.round(r), a, t: r + 10 + rng() * more }); }
const freeNumber = (squad) => { for (let k = 1; ; k++) if (!squad.some((q) => q.k === k)) return k; };
function freeAgents(c, rng) {
  c.free = Array.from({ length: 14 }, () => person(c, rng, { p: any(rng, PLACES), r: 57 + Math.floor(rng() * 14), a: 20 + Math.floor(rng() * 15) }));
}

export const mine = (c) => c.squads[c.l.club];
const mean = (list) => list.reduce((s, p) => s + p.r, 0) / (list.length || 1);
/** A keeper and the ten best of the rest. */
function best(squad) {
  const by = [...squad].sort((a, b) => b.r - a.r);
  return [...by.filter((p) => p.p === 'GK').slice(0, 1), ...by.filter((p) => p.p !== 'GK').slice(0, 10)];
}
/** How good a club is: the average of its best eleven. */
export const strength = (squad) => mean(best(squad));

/** What the board wants: { place, text }, by how good you are next to the others. */
function goalFor(c) {
  const us = strength(mine(c)), rank = 1 + Object.entries(c.squads).filter(([id, s]) => Number(id) !== c.l.club && strength(s) > us).length;
  return rank >= 15 ? 17 : rank >= 9 ? 12 : rank >= 5 ? 8 : rank >= 2 ? 4 : 1;
}
export const goalText = (place) => ({ 17: 'Stay out of the bottom three', 12: 'Finish 12th or higher', 8: 'Finish in the top eight', 4: 'Finish in the top four', 1: 'Win the league' })[place] || `Finish ${place} or higher`;

function tell(c, text) { c.news.unshift({ s: c.l.season, r: c.l.round, t: text }); c.news.length = Math.min(c.news.length, 30); }

export function newCareer({ club, legs = 2, seed = 1 }) {
  const c = { v: 1, seed, rolls: 0, ids: 100, l: newLeague({ club, legs, seed }), squads: {}, free: [], money: START_MONEY, rep: START_REP, board: 60, goal: 17, sacked: false,
    auto: true, eleven: [], bench: [], offers: [], talks: {}, no: {}, news: [], deals: [], past: [], last: null, focus: 'all', ground: 1, training: 1, youth: 1 };
  for (const id of LEAGUES[CLUBS[club].league].clubs) {
    const rng = dice(c), level = 62 + (CLUBS[id].rating - 74) * 0.75; // 62 for the weakest club, 75 for the best
    c.squads[id] = PLACES.map((p, i) => {
      const own = id === club, first = ![1, 3, 6, 8, 12, 15, 17, 19].includes(i);
      const r = own ? YOURS[i] : clamp(Math.round(level + (first ? 2 : -4) + (rng() + rng() - 1) * 5), 54, BASE_MAX);
      return { ...person(c, rng, { p, r, a: own ? YOUR_AGES[i] : 18 + Math.floor(rng() * 16) }), k: NUMBERS[i] };
    });
  }
  freeAgents(c, dice(c));
  c.goal = goalFor(c);
  tell(c, `Welcome to ${CLUBS[club].name}. You have ${START_MONEY} million to spend and the transfer window is open.`);
  return c;
}

// ------------------------------------------------------------- the windows
/** When players can move, in rounds played: before and just after the start, and halfway. */
export const windows = (c) => { const n = c.l.rounds.length, half = Math.round(n / 2); return [[0, Math.round(n * 0.1)], [half, half + Math.round(n * 0.08)]]; };
export const windowOpen = (c) => !finished(c.l) && !c.sacked && windows(c).some(([a, b]) => c.l.round >= a && c.l.round <= b);
export function windowText(c) {
  if (finished(c.l)) return 'The transfer window opens when the next season starts.';
  const w = windows(c), now = w.find(([a, b]) => c.l.round >= a && c.l.round <= b);
  if (now) { const left = now[1] - c.l.round; return left ? `The transfer window is open for ${left} more round${left > 1 ? 's' : ''}.` : 'Deadline day! The transfer window closes after your next match.'; }
  const next = w.find(([a]) => a > c.l.round);
  return next ? `The transfer window is closed. It opens again after round ${next[0]}.` : 'The transfer window is closed until next season.';
}

// -------------------------------------------------------------- your team
const fitToPlay = (p) => !p.inj && !p.ban;
function pickEleven(list, at) {
  const left = [...list];
  return at.map((pos) => {
    const score = (p) => p.r - off(p.p, pos) - (100 - p.e) * 0.12;
    const i = left.reduce((b, p, k) => (b < 0 || score(p) > score(left[b]) ? k : b), -1);
    return left.splice(i, 1)[0];
  }).filter(Boolean);
}
function pickBench(rest, have = []) {
  const by = rest.filter((p) => !have.includes(p)).sort((a, b) => b.r - a.r), out = [...have];
  const gk = !out.some((p) => p.p === 'GK') && by.find((p) => p.p === 'GK');
  if (gk && out.length < 7) out.push(gk);
  for (const p of by) if (out.length < 7 && !out.includes(p)) out.push(p);
  return out;
}
/** Who plays next, { eleven, bench }. at: the positions of your formation, in order. */
export function lineup(c, at) {
  let can = mine(c).filter(fitToPlay);
  if (can.length < 11) can = [...can, ...mine(c).filter((p) => !fitToPlay(p))]; // nobody else
  if (c.auto) { const eleven = pickEleven(can, at); return { eleven, bench: pickBench(can.filter((p) => !eleven.includes(p))) }; }
  const byId = (id) => can.find((p) => p.id === id), eleven = at.map((_, i) => byId(c.eleven[i]));
  const free = can.filter((p) => !eleven.includes(p));
  at.forEach((pos, i) => { if (!eleven[i]) { [eleven[i]] = pickEleven(free, [pos]); free.splice(free.indexOf(eleven[i]), 1); } });
  return { eleven, bench: pickBench(free, c.bench.map(byId).filter((p) => p && free.includes(p)).slice(0, 7)) };
}
/** Two of yours trade places, in the eleven, on the bench or left out. */
export function trade(c, at, a, b) {
  const { eleven, bench } = lineup(c, at), ids = [eleven.map((p) => p.id), bench.map((p) => p.id)], unfit = mine(c).find((p) => (p.id === a || p.id === b) && !fitToPlay(p));
  if (unfit) return `${unfit.n} can’t play now.`;
  c.auto = false;
  [c.eleven, c.bench] = ids.map((list) => list.map((id) => (id === a ? b : id === b ? a : id)));
  return '';
}
/** The positions of a computer club's formation. */
const theirPlaces = (club) => (FORMATIONS[CLUBS[club].plan.formation] || FORMATIONS['4-3-3']).map((s) => positionName({ role: s.role, home: s }));
/** Both match squads, the eleven in the order of their formation and then the bench: yours first. */
export function matchSquads(c, at) {
  const f = fixture(c.l), foe = f.home === c.l.club ? f.away : f.home, us = lineup(c, at);
  const eleven = pickEleven(c.squads[foe], theirPlaces(foe)), them = [...eleven, ...pickBench(c.squads[foe].filter((p) => !eleven.includes(p)))];
  return [[...us.eleven, ...us.bench], them].map((list) => list.map((p) => ({ id: p.id, name: p.n, number: p.k, natural: p.p, attrs: ratedAttrs(p.p, p.r, p.id), fit: 0.6 + 0.4 * p.e / 100 })));
}

// ------------------------------------------------------------- transfers
export function find(c, id) {
  const free = c.free.find((p) => p.id === id);
  if (free) return { p: free, club: null };
  for (const [club, squad] of Object.entries(c.squads)) { const p = squad.find((q) => q.id === id); if (p) return { p, club: Number(club) }; }
  return null;
}
/** The best player who would come to you: it grows as you win. */
export const reach = (c) => Math.floor(c.rep);
/** What their club wants for someone, in millions. */
function asking(c, p, club) {
  if (club === null) return 0;
  const v = valueOf(p) * (best(c.squads[club]).includes(p) ? 1.4 : 1.1) * (p.c <= 1 ? 0.8 : 1) * (1 + ((p.id * 37 + c.l.season * 13) % 11) / 60);
  return Math.min(price(v), p.x);
}
export const newWage = (p) => Math.max(p.w, Math.round(wageFor(p.r) * 1.1));
const stamp = (c) => c.l.season * 100 + c.l.round;
function moveTo(c, p, club) {
  for (const id of Object.keys(c.squads)) c.squads[id] = c.squads[id].filter((q) => q !== p);
  c.free = c.free.filter((q) => q !== p);
  Object.assign(p, { l: false, asked: 0, x: clauseFor(p, 2.2) });
  if (club === null) { c.free.push(p); return; }
  p.k = freeNumber(c.squads[club]);
  c.squads[club].push(p);
}
/** Remember a move, for the list of transfers. null: no club. */
function noted(c, p, from, to, fee, clause = false) { c.deals.unshift({ s: c.l.season, r: c.l.round, n: p.n, p: p.p, v: Math.round(p.r), from, to, fee, clause }); c.deals.length = Math.min(c.deals.length, 40); }
/** Room for whoever has come: the worst of a full squad has to go. */
function trim(c, club, keep) { const squad = c.squads[club]; if (squad.length <= 24) return; const out = squad.filter((q) => q.p !== 'GK' && q !== keep).sort((a, b) => a.r - b.r)[0]; if (out) moveTo(c, out, null); }
/** A club that let someone go finds somebody a bit worse in their place. */
function refill(c, rng, club, p) { if (c.squads[club].length < PLACES.length || p.p === 'GK') { const q = person(c, rng, { p: p.p, r: Math.round(clamp(p.r - 3 - rng() * 4, 50, 90)), a: 18 + Math.floor(rng() * 10) }); q.k = freeNumber(c.squads[club]); c.squads[club].push(q); } }

// -------------------------------------------------------------- talks
// First you and their club agree on a fee, then you and the player on a contract.
// Both open high and have a lowest they would take, which you don't see. Every
// offer they turn down costs patience, a silly one twice as much, and when that
// is gone they stop listening until after your next match.
const PATIENCE = 3;
export const CLAUSES = { low: 1.5, normal: 2.2, high: 3.5 }; // times what they are worth
const CLAUSE_PAY = { low: 0.9, normal: 1, high: 1.2 }; // a high one ties them down, so they want more
export const YEARS = [1, 2, 3, 4, 5];

/** Why there is nothing to talk about, or ''. Someone of yours: about a new contract. */
export function blocked(c, id) {
  const { p, club } = find(c, id);
  if (c.no[id] === stamp(c)) return `${club === null || club === c.l.club ? p.n : CLUBS[club].name} won’t talk any more until after your next match.`;
  if (club === c.l.club) return p.r > reach(c) + 8 ? `${p.n} doesn’t want to stay: they want a bigger club.` : '';
  if (club !== null && !windowOpen(c)) return windowText(c);
  if (mine(c).length >= MOST) return `Your squad is full (${MOST}). Let someone go first.`;
  if (p.r > reach(c) + 0.99) return `${p.n} wants to play for a bigger club. Win more matches and players like this will listen.`;
  return c.money < 0 ? 'The club is in debt. Sell someone first.' : '';
}
/**
 * The talks about someone, begun if they have not. Null if there can't be any.
 * ask: what the club wants, low: the least it takes, fee: agreed (null: not yet);
 * w, lw: the same for the wage, y: seasons they would like; left: patience.
 */
export function talkOf(c, id) {
  if (blocked(c, id)) return null;
  const now = stamp(c), { p, club } = find(c, id);
  for (const [k, t] of Object.entries(c.talks)) if (t.at !== now) delete c.talks[k];
  if (c.talks[id]) return c.talks[id];
  const rng = dice(c), base = asking(c, p, club), pays = newWage(p), theirs = club !== null && club !== c.l.club;
  const ask = Math.min(price(base * (1.1 + rng() * 0.15)), p.x);
  c.talks[id] = { at: now, ask, low: Math.min(price(base * (0.88 + rng() * 0.08)), ask), fee: theirs ? null : 0,
    w: Math.round(pays * (1.1 + rng() * 0.2)), lw: Math.max(1, Math.round(pays * 0.95)), y: p.a <= 23 ? 4 : p.a <= 29 ? 3 : p.a <= 32 ? 2 : 1, left: PATIENCE };
  return c.talks[id];
}
/** What they think of an offer: 'yes', 'more', 'hurt' (far too little) or 'gone' (no patience left). */
function hear(t, rng, offer, ask, low) {
  if (offer >= ask * 0.995 || (offer >= low && rng() < 0.6 * (offer - low) / (ask - low || 1))) return 'yes';
  const silly = offer < low * 0.75;
  t.left -= silly ? 2 : 1;
  return t.left <= 0 ? 'gone' : silly ? 'hurt' : 'more';
}
const nearer = (ask, offer, low) => Math.max(low, ask - (ask - offer) * 0.4);
function walkOut(c, id) { delete c.talks[id]; c.no[id] = stamp(c); }

/** Offer their club `fee`. Returns { agreed, text }. */
export function bid(c, id, fee) {
  const { p, club } = find(c, id), why = blocked(c, id), t = why ? null : talkOf(c, id);
  if (!t || t.fee !== null) return { text: why };
  if (!(fee > 0)) return { text: 'Type how much you offer.' };
  if (fee > c.money) return { text: 'You don’t have that much.' };
  const their = CLUBS[club].name, clause = fee >= p.x, said = clause ? 'yes' : hear(t, dice(c), fee, t.ask, t.low);
  if (said === 'gone') { walkOut(c, id); return { text: `${their} have had enough and end the talks. Try again after your next match.` }; }
  if (said === 'hurt') return { text: `${their} are insulted. They still want ${t.ask} million.` };
  if (said === 'more') { t.ask = price(nearer(t.ask, fee, t.low)); return { text: `${their} say no to ${fee} million, but they would take ${t.ask} million.` }; }
  Object.assign(t, { fee, left: PATIENCE });
  return { agreed: true, text: clause ? `That is the buyout clause, so ${their} can’t say no. Now talk to ${p.n}.` : `${their} accept ${fee} million! Now talk to ${p.n}.` };
}
/** The wage they ask for with these terms: they like the length they had in mind. */
export const wageAsked = (t, years, clause) => Math.round(t.w * (1 + 0.05 * Math.abs(years - t.y)) * CLAUSE_PAY[clause]);
/** Offer someone a contract, a new player or one of yours: { w, years, clause }. Returns { done, text }. */
export function offerTerms(c, id, { w, years, clause }) {
  const { p, club } = find(c, id), why = blocked(c, id), t = why ? null : talkOf(c, id), ours = club === c.l.club;
  if (!t || t.fee === null) return { text: why };
  if (!(w >= 1)) return { text: 'Type what you want to pay them a week.' };
  if (ours && years < p.c) return { text: `${p.n} already has a contract for longer than that.` };
  if (t.fee > c.money) return { text: 'You don’t have the money for the fee any more.' };
  const ask = wageAsked(t, years, clause), part = ask / t.w, said = hear(t, dice(c), w, ask, t.lw * part);
  if (said === 'gone') { walkOut(c, id); return { text: `${p.n} has had enough and ends the talks. Try again after your next match.` }; }
  if (said === 'hurt') return { text: `${p.n} is insulted by that. They still want ${ask}K a week for this contract.` };
  if (said === 'more') { t.w = Math.round(nearer(ask, w, t.lw * part) / part); return { text: `${p.n} says no, but would sign this contract for ${wageAsked(t, years, clause)}K a week.` }; }
  const { fee } = t, bought = !ours && club !== null && fee >= p.x;
  delete c.talks[id];
  if (!ours) {
    c.money = cents(c.money - fee);
    noted(c, p, club, c.l.club, fee, bought);
    moveTo(c, p, c.l.club);
    if (club !== null) refill(c, dice(c), club, p);
    tell(c, club === null ? `${p.n} joins you on a free transfer.` : bought ? `You pay the buyout clause of ${p.n}, ${fee} million, and ${CLUBS[club].name} have to let them go.` : `${p.n} joins you from ${CLUBS[club].name} for ${fee} million.`);
  }
  Object.assign(p, { w: Math.round(w), c: years, x: clauseFor(p, CLAUSES[clause]) });
  return { done: true, text: `${p.n} ${ours ? 'signs a new contract' : 'is yours'}: ${years} season${years > 1 ? 's' : ''} at ${p.w}K a week, with a buyout clause of ${p.x} million.` };
}
/** Why someone can't leave, or ''. */
export function needed(c, p) {
  if (mine(c).length <= LEAST) return `You need at least ${LEAST} players.`;
  return p.p === 'GK' && mine(c).filter((q) => q.p === 'GK').length < 2 ? 'You need a goalkeeper.' : '';
}
/** The other clubs, and those of them that could use someone. */
const theOthers = (c) => Object.keys(c.squads).map(Number).filter((id) => id !== c.l.club);
const wanting = (c, p) => theOthers(c).filter((id) => c.squads[id].some((q) => lineOf(q.p) === lineOf(p.p) && q.r < p.r));
function offerFor(c, rng, p) {
  const others = theOthers(c), want = wanting(c, p);
  const fee = valueOf(p) * (p.l ? 0.85 + rng() * 0.3 : 1.1 + rng() * 0.5) * (want.length ? 1 : 0.75);
  c.offers = c.offers.filter((o) => o.id !== p.id);
  c.offers.push({ id: p.id, club: any(rng, want.length ? want : others), top: price(fee * (1.05 + rng() * 0.4)), left: 2, fee: fee < 10 ? Math.max(0.05, cents(Math.round(fee * 20) / 20)) : Math.round(fee) });
}
/** Somebody pays the clause of one of yours, and there is nothing you can do. The lower it is for what they are worth, the likelier. */
function poached(c, rng) {
  for (const p of [...mine(c)]) {
    const v = valueOf(p), dear = p.x / v;
    if (v < 0.8 || rng() >= (dear <= 1.15 ? 0.25 : dear <= 1.6 ? 0.06 : dear <= 2.5 ? 0.006 : 0) || needed(c, p)) continue;
    const want = wanting(c, p);
    if (!want.length) continue;
    const to = any(rng, want), fee = p.x;
    c.money = cents(c.money + fee);
    c.offers = c.offers.filter((o) => o.id !== p.id);
    noted(c, p, c.l.club, to, fee, true);
    moveTo(c, p, to); trim(c, to, p);
    tell(c, `${CLUBS[to].name} paid the buyout clause of ${p.n}, ${fee} million. They are gone.`);
    return; // one a round is bad enough
  }
}
/** Put someone up for sale, or take that back. Clubs may ring at once. */
export function forSale(c, id) {
  const p = mine(c).find((q) => q.id === id);
  p.l = !p.l;
  if (!p.l) return `${p.n} is no longer for sale.`;
  if (windowOpen(c) && p.asked !== stamp(c)) { p.asked = stamp(c); const rng = dice(c); if (rng() < 0.7) { offerFor(c, rng, p); return `There is an offer for ${p.n}. It is on the Transfers page.`; } }
  return `${p.n} is for sale. Offers come in while the transfer window is open.`;
}
/** Ask a club that wants one of yours for `more`. top: the most they would pay, which you don't see. */
export function askMore(c, id, more) {
  const o = c.offers.find((q) => q.id === id);
  if (!o) return '';
  const their = CLUBS[o.club].name;
  if (!(more > o.fee)) return `Ask for more than the ${o.fee} million they offer.`;
  if (more <= o.top) { o.fee = o.top = price(more); o.left = 0; return `${their} agree to ${o.fee} million. Sell them if you’re happy with that.`; }
  if (o.left <= 0 || more > o.top * 1.6) { c.offers = c.offers.filter((q) => q !== o); return `That was too much for ${their}. They take their offer back.`; }
  o.fee = Math.max(o.fee, price(o.fee + (o.top - o.fee) * 0.6)); o.left--;
  return `${their} say no, but go up to ${o.fee} million.${o.left ? '' : ' That is their last offer.'}`;
}
export function answer(c, id, yes) {
  const o = c.offers.find((q) => q.id === id), p = mine(c).find((q) => q.id === id);
  if (!o || !p) return '';
  const why = yes ? needed(c, p) : '';
  if (why) return why;
  c.offers = c.offers.filter((q) => q !== o);
  if (!yes) return `You turned ${CLUBS[o.club].name} down.`;
  c.money = cents(c.money + o.fee);
  noted(c, p, c.l.club, o.club, o.fee);
  moveTo(c, p, o.club); trim(c, o.club, p);
  tell(c, `${p.n} leaves for ${CLUBS[o.club].name}, who pay ${o.fee} million.`);
  return `${p.n} was sold.`;
}
export function release(c, id) {
  const p = mine(c).find((q) => q.id === id), why = needed(c, p);
  if (why) return why;
  c.offers = c.offers.filter((o) => o.id !== id);
  moveTo(c, p, null);
  tell(c, `You let ${p.n} go.`);
  return `${p.n} has left the club.`;
}
/** The other clubs trade too. One takes a better player, mostly the better club, and sends money and one of its own; now and then it pays the clause. */
function othersDeal(c, rng) {
  const ids = theOthers(c);
  let [a, b] = [any(rng, ids), any(rng, ids)].sort((x, y) => strength(c.squads[y]) - strength(c.squads[x]));
  if (a === b) return;
  if (rng() < 0.35) [a, b] = [b, a];
  const p = any(rng, c.squads[b]), worse = c.squads[a].filter((q) => q.p === p.p && q.r < p.r).sort((x, y) => x.r - y.r)[0];
  if (!worse || p.r < 60) return;
  const clause = rng() < 0.3 || p.x < valueOf(p), fee = clause ? p.x : price(valueOf(p) * (1 + rng() * 0.3));
  noted(c, p, b, a, fee, clause);
  moveTo(c, worse, b); moveTo(c, p, a);
  if (fee >= 8) tell(c, clause ? `${CLUBS[a].name} pay the ${fee} million buyout clause of ${p.n} at ${CLUBS[b].name}.` : `${p.n} moves from ${CLUBS[b].name} to ${CLUBS[a].name} for ${fee} million.`);
}
/** One of them signs somebody without a club, in place of someone worse. */
function othersSign(c, rng) {
  const p = c.free.length ? any(rng, c.free) : null, to = p && any(rng, theOthers(c)), worse = p && c.squads[to].filter((q) => q.p === p.p && q.r < p.r).sort((x, y) => x.r - y.r)[0];
  if (!worse) return;
  noted(c, p, null, to, 0);
  moveTo(c, worse, null); moveTo(c, p, to);
  p.c = 2; p.w = wageFor(p.r);
}

// ------------------------------------------------------------- the club
export const UPGRADES = { ground: 'Stadium', training: 'Training ground', youth: 'Youth academy' };
export const upgradeCost = (c, what) => [0, 8, 18, 35, 60][c[what]] ?? null; // null: as good as it gets
export function upgrade(c, what) {
  const cost = upgradeCost(c, what);
  if (cost === null) return 'It can’t get any better.';
  if (cost > c.money) return 'You don’t have enough money for that.';
  c.money = cents(c.money - cost); c[what]++;
  tell(c, `The ${UPGRADES[what].toLowerCase()} is now level ${c[what]}.`);
  return `${UPGRADES[what]}: level ${c[what]}.`;
}
const PAYS = { amateur: 0.6, normal: 1, pro: 1.4, world: 2 };
/** What the level you play at does for your money and your name: the opponents count twice, their keeper once. */
export const boostFor = (difficulty, keeper) => Math.round((2 * (PAYS[difficulty] ?? 1) + (PAYS[keeper] ?? 1)) / 3 * 100) / 100;
/** What comes in and goes out each round, in millions. Shorter seasons pay more a match. */
export function budget(c, boost = 1) {
  const scale = 38 / c.l.rounds.length, pay = scale * boost;
  return { tv: 0.4 * pay, gate: (0.5 + 0.25 * (c.ground - 1)) * pay, win: 0.3 * pay, wages: mine(c).reduce((s, p) => s + p.w, 0) / 1000 * scale };
}
export const prizeMoney = (place) => Math.max(5, cents(45 - (place - 1) * 2.1));

/** They get better while they are young and play. In a season: about a third of what they still have in them. */
function grow(c, p, played, ours) {
  if (p.a >= 30 || p.r >= p.t) return;
  const n = c.l.rounds.length, focus = !ours ? 1.2 : c.focus === lineOf(p.p) ? 1.6 : c.focus === 'all' ? 1.15 : 0.9;
  p.r = cents(Math.min(p.t, p.r + ((p.t - p.r) * 0.33 / n) * (played ? 1.2 : 0.5) * (p.a <= 21 ? 1.3 : p.a <= 25 ? 1 : 0.6) * focus * (ours ? 1 + 0.12 * (c.training - 1) : 1)));
}
function goals(rng, average) { let k = 0; for (let p = rng(), limit = Math.exp(-average); p > limit; p *= rng()) k++; return k; }
function score(rng, team, n) {
  const w = team.map((p) => ({ GK: 0, DEF: 0.6, MID: 2, FWD: 5 })[lineOf(p.p)]), all = w.reduce((a, b) => a + b, 0) || 1;
  for (; n > 0; n--) { let x = rng() * all; const i = w.findIndex((v) => (x -= v) < 0); if (team[i]) team[i].g++; }
}

/**
 * Finish the round. at: your formation's positions. result: { for, against,
 * scorers, played, hurt, red } from your match, all ids; without it yours is worked out too.
 * boost: from boostFor.
 */
export function playCareer(c, at, result = null, boost = 1) {
  const { l } = c;
  if (finished(l) || c.sacked) return;
  const rng = dice(c), us = l.club, my = fixture(l), home = my.home === us, foe = home ? my.away : my.home;
  const { eleven } = lineup(c, at), teams = Object.fromEntries(Object.entries(c.squads).map(([id, s]) => [id, Number(id) === us ? eleven : best(s)]));
  const gapTo = mean(teams[foe]) - mean(eleven);
  for (const m of l.rounds[l.round]) {
    if (result && m === my) {
      m.hg = home ? result.for : result.against; m.ag = home ? result.against : result.for;
      for (const id of result.scorers) { const who = find(c, id); if (who) who.p.g++; }
      continue;
    }
    const gap = (mean(teams[m.home]) - mean(teams[m.away])) * 0.07;
    m.hg = goals(rng, 1.45 * Math.exp(gap)); m.ag = goals(rng, 1.15 * Math.exp(-gap));
    score(rng, teams[m.home], m.hg); score(rng, teams[m.away], m.ag);
  }
  // Legs, injuries and getting better.
  const played = result ? new Set(result.played) : new Set(eleven.map((p) => p.id));
  for (const p of mine(c)) {
    p.inj = Math.max(0, p.inj - 1); p.ban = Math.max(0, p.ban - 1);
    p.e = clamp(p.e + (played.has(p.id) ? -7 : 24) + (c.focus === 'fitness' ? 3 : 0), 50, 100);
    if (played.has(p.id)) p.m++;
  }
  const hurt = result ? result.hurt : rng() < 0.12 ? [any(rng, eleven).id] : [];
  for (const p of mine(c)) {
    if (hurt.includes(p.id)) { p.inj = 1 + Math.floor(rng() * 4); tell(c, `${p.n} is injured and misses ${p.inj} match${p.inj > 1 ? 'es' : ''}.`); }
    if (result?.red.includes(p.id)) { p.ban = 2; tell(c, `${p.n} is suspended for 2 matches.`); }
  }
  for (const [id, squad] of Object.entries(c.squads)) for (const p of squad) grow(c, p, Number(id) === us ? played.has(p.id) : teams[id].includes(p), Number(id) === us);
  // Money, the board and your name.
  const [f, a] = home ? [my.hg, my.ag] : [my.ag, my.hg], won = f > a, drew = f === a, b = budget(c, boost), scale = 38 / l.rounds.length, bigger = gapTo > 3;
  const income = b.tv + (home ? b.gate : 0) + (won ? b.win : drew ? b.win / 3 : 0);
  c.money = cents(c.money + income - b.wages);
  c.last = { income: cents(income), wages: cents(b.wages) };
  c.board = clamp(c.board + (won ? (bigger ? 6 : 4) : drew ? (bigger ? 1.5 : -1) : bigger ? -1.5 : -4) - (c.money < 0 ? 3 : 0), 0, 100);
  c.rep = cents(clamp(c.rep + (won ? 0.35 * boost : drew ? 0.08 * boost : -0.12) * scale, 62, 99));
  l.round++;
  tell(c, `${won ? 'You beat' : drew ? 'You drew with' : 'You lost to'} ${CLUBS[foe].name} ${f}-${a}.`);
  const open = windowOpen(c), [, winter] = windows(c);
  c.offers = open ? c.offers.filter((o) => mine(c).some((p) => p.id === o.id) && rng() < 0.6) : [];
  if (open) {
    if (l.round === winter[0]) { freeAgents(c, rng); tell(c, 'The winter transfer window is open.'); }
    for (const p of mine(c)) if (rng() < (p.l ? 0.6 : 0.03)) { offerFor(c, rng, p); if (!p.l) tell(c, `${CLUBS[c.offers.at(-1).club].name} want to buy ${p.n}.`); }
    poached(c, rng);
    for (let i = 0; i < 4; i++) othersDeal(c, rng);
    othersSign(c, rng);
  }
  if (c.board <= 0) { c.sacked = true; tell(c, 'The board has lost its patience. You’re sacked.'); }
  if (finished(l)) seasonOver(c);
}
function seasonOver(c) {
  const place = position(c.l), money = prizeMoney(place), clubs = Object.keys(c.squads).length;
  if (place === 1) c.l.titles++;
  c.money = cents(c.money + money);
  c.rep = cents(clamp(c.rep + (place === 1 ? 4 : place <= 4 ? 2 : place <= clubs / 2 ? 1 : place > clubs - 3 ? -3 : 0), 62, 99));
  c.past.push({ s: c.l.season, place });
  tell(c, place === 1 ? `Champions! That is worth ${money} million.` : `You finished in place ${place}, which is worth ${money} million.`);
  if (c.sacked) return;
  const met = place <= c.goal;
  c.board = clamp(c.board + (met ? 20 : -25), 0, 100);
  if (c.board <= 0) { c.sacked = true; tell(c, 'That was not what the board wanted. You’re sacked.'); }
}

/** On to the next season: a year older, contracts, youngsters and a new window. */
export function nextCareerSeason(c, { legs = c.l.legs, seed }) {
  const rng = dice(c), us = c.l.club;
  c.l = newLeague({ club: us, legs, seed, season: c.l.season + 1, titles: c.l.titles });
  c.offers = []; c.no = {}; c.talks = {}; c.last = null;
  freeAgents(c, rng);
  for (const id of Object.keys(c.squads).map(Number)) {
    const ours = id === us;
    for (const p of [...c.squads[id]]) {
      p.a++; p.c--;
      if (p.a >= 31) p.r = cents(Math.max(45, p.r - Math.min(3, (p.a - 30) * 0.6) * (0.5 + rng())));
      Object.assign(p, { e: 100, inj: 0, ban: 0, m: 0, g: 0, l: false, asked: 0 });
      if (!ours) { if (p.c <= 0) { p.c = 3; p.w = wageFor(p.r); p.x = clauseFor(p, 2.2); } if (p.a >= 36) { c.squads[id] = c.squads[id].filter((q) => q !== p); refill(c, rng, id, p); } continue; }
      if (p.a >= 37 && !needed(c, p)) { c.squads[id] = c.squads[id].filter((q) => q !== p); tell(c, `${p.n} has stopped playing.`); } else if (p.c <= 0) {
        if (needed(c, p)) p.c = 1; else { moveTo(c, p, null); tell(c, `${p.n}’s contract ran out and they left.`); }
      }
    }
    const extra = ours ? 2 + (c.youth >= 3 ? 1 : 0) : 1;
    for (let i = 0; i < extra && c.squads[id].length < MOST; i++) {
      const pos = any(rng, PLACES), y = ours ? youngster(c, rng, pos, 50 + c.youth * 2 + rng() * 6, 10 + c.youth * 3) : youngster(c, rng, pos, 56 + rng() * 8, 20);
      y.c = 3; y.k = freeNumber(c.squads[id]); c.squads[id].push(y);
      if (ours) tell(c, `${y.n} (${y.p}, ${y.a}) comes up from the youth academy.`);
      else if (c.squads[id].length > 24) { const out = c.squads[id].filter((q) => q.p !== 'GK' && q !== y).sort((x, z) => x.r - z.r)[0]; c.squads[id] = c.squads[id].filter((q) => q !== out); }
    }
  }
  for (let i = 0; i < 12; i++) othersDeal(c, rng);
  c.goal = goalFor(c); c.board = Math.max(c.board, 50);
  tell(c, `Season ${c.l.season} begins. The summer transfer window is open.`);
}

/** Who scored most in the league. */
export const careerScorers = (c, n = 5) => Object.entries(c.squads).flatMap(([club, s]) => s.filter((p) => p.g).map((p) => ({ club: Number(club), name: p.n, goals: p.g }))).sort((a, b) => b.goals - a.goals).slice(0, n);

// -------------------------------------------------------------- kept, or in a file
const num = (v, lo, hi, or = lo) => (Number.isFinite(v) ? clamp(v, lo, hi) : or), int = (v, lo, hi, or) => Math.round(num(v, lo, hi, or));
const plain = (s, n) => String(s ?? '').replace(/[<>&"`]/g, '').slice(0, n);
function readPlayer(p) {
  if (!p || !POSITIONS.includes(p.p) || !Number.isInteger(p.id) || p.id < 100) return null;
  const q = { id: p.id, n: plain(p.n, 24) || 'Player', p: p.p, r: num(p.r, 40, 99), t: num(p.t, 40, 99), a: int(p.a, 15, 45), w: int(p.w, 1, 9999), c: int(p.c, 0, 5), e: num(p.e, 0, 100, 100), inj: int(p.inj, 0, 9), ban: int(p.ban, 0, 9), m: int(p.m, 0, 99), g: int(p.g, 0, 999), k: int(p.k, 1, 99), l: p.l === true, asked: int(p.asked, 0, 1e7) };
  return { ...q, x: num(p.x, 0.1, 1e4, clauseFor(q, 2.2)) };
}
/** A career from the browser or a file, copied field by field. Null if it isn't a complete one. */
export function readCareer(d) {
  const l = d?.v === 1 && readLeague(d.l), at = l && CLUBS[l.club].league;
  if (!l || !CAREER_LEAGUES.includes(at)) return null;
  const people = (list) => (Array.isArray(list) ? list.map(readPlayer).filter(Boolean).slice(0, 40) : []), squads = {};
  for (const id of LEAGUES[at].clubs) { squads[id] = people(d.squads?.[id]); if (squads[id].length < 11) return null; }
  const free = people(d.free), all = [...Object.values(squads).flat(), ...free], ids = (list) => (Array.isArray(list) ? list.filter(Number.isInteger).slice(0, 11) : []);
  if (new Set(all.map((p) => p.id)).size !== all.length) return null;
  const list = (v) => (Array.isArray(v) ? v : []);
  return { v: 1, seed: int(d.seed, 0, 1e10), rolls: int(d.rolls, 0, 1e7), ids: Math.max(int(d.ids, 100, 1e9), ...all.map((p) => p.id + 1)), l, squads, free,
    money: num(d.money, -1e4, 1e5, 0), rep: num(d.rep, 62, 99), board: num(d.board, 0, 100, 60), goal: int(d.goal, 1, 20, 17), sacked: d.sacked === true, auto: d.auto !== false, eleven: ids(d.eleven), bench: ids(d.bench),
    offers: list(d.offers).filter((o) => o && squads[l.club].some((p) => p.id === o.id) && o.club !== l.club && squads[o.club] && Number.isFinite(o.fee)).map((o) => ({ id: o.id, club: Number(o.club), fee: num(o.fee, 0, 1e4), top: num(o.top, 0, 1e5, o.fee), left: int(o.left, 0, 2) })),
    talks: Object.fromEntries(Object.entries(d.talks || {}).filter(([k, t]) => t && all.some((p) => p.id === Number(k)) && ['at', 'ask', 'low', 'w', 'lw', 'y', 'left'].every((f) => Number.isFinite(t[f]) && t[f] >= 0) && (t.fee === null || Number.isFinite(t.fee)))
      .map(([k, t]) => [k, { at: t.at, ask: t.ask, low: t.low, fee: t.fee, w: t.w, lw: t.lw, y: t.y, left: int(t.left, 1, PATIENCE) }])),
    no: Object.fromEntries(Object.entries(d.no || {}).filter(([k, v]) => Number.isInteger(Number(k)) && Number.isInteger(v))), news: list(d.news).slice(0, 30).map((n) => ({ s: int(n?.s, 1, 9999), r: int(n?.r, 0, 99), t: plain(n?.t, 200) })),
    deals: list(d.deals).slice(0, 40).filter((m) => m && POSITIONS.includes(m.p) && [m.from, m.to].every((id) => id === null || squads[id])).map((m) => ({ s: int(m.s, 1, 9999), r: int(m.r, 0, 99), n: plain(m.n, 24), p: m.p, v: int(m.v, 0, 99), from: m.from, to: m.to, fee: num(m.fee, 0, 1e4), clause: m.clause === true })),
    past: list(d.past).slice(-200).map((s) => ({ s: int(s?.s, 1, 9999), place: int(s?.place, 1, 20) })), last: d.last ? { income: num(d.last.income, 0, 1e4), wages: num(d.last.wages, 0, 1e4) } : null,
    focus: ['all', 'GK', 'DEF', 'MID', 'FWD', 'fitness'].includes(d.focus) ? d.focus : 'all', ground: int(d.ground, 1, 5), training: int(d.training, 1, 5), youth: int(d.youth, 1, 5) };
}
