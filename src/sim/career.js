// Career: you run a small club in the Premier Division or the Liga Primera, and
// play its matches. Everybody in the league is a person here, with an age, a
// price and a contract, and nobody is above 80 when it starts. Plain data, so it
// can be saved as JSON. Money is in millions, wages in thousands a week.
import { CLUBS, LEAGUES, makeName, ratedAttrs, NATURAL } from './teams.js';
import { peopleOf, peopleBefore, FACES } from './squads.js';
import { makeRng } from './vec.js';
import { FORMATIONS, NAMED, positionName } from './tactics.js';
import { lineOf, off } from './places.js';
import { newLeague, readLeague, finished, fixture, position, table } from './league.js';
import { PRESS } from './press.js';
import { shootOut, through, isPens } from './shootout.js';

export const CAREER_LEAGUES = [1, 2]; // places in LEAGUES
export const START_MONEY = 20, BASE_MAX = 80, MOST = 30, LEAST = 16; // the size of your squad
const TOP = 94, START_REP = 70, START_MOOD = 70;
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

export { lineOf };

export const PRONE = ['Very low', 'Low', 'Average', 'High', 'Very high'];
/** How easily somebody gets hurt, 1 to 5. They are born with it, and from 33 on it is one more. */
export function proneOf(c, p) {
  const rng = makeRng(((c.seed + p.id * 104729) >>> 0) || 1);
  for (let i = 0; i < 8; i++) rng();
  const v = rng();
  return Math.min(5, (v < 0.12 ? 1 : v < 0.4 ? 2 : v < 0.72 ? 3 : v < 0.9 ? 4 : 5) + (p.a >= 33 ? 1 : 0));
}
/** The same for a match on the pitch: by their id. */
export const proneIn = (c) => (id) => proneOf(c, find(c, id)?.p || { id, a: 26 });
/** One of the team, for a match nobody plays: twice as prone, about twice as likely. */
function whoIsHurt(c, rng, eleven) {
  const odds = eleven.map((p) => [0.4, 0.7, 1, 1.5, 2.2][proneOf(c, p) - 1]);
  let at = rng() * odds.reduce((s, v) => s + v, 0);
  return eleven[Math.max(0, odds.findIndex((v) => (at -= v) < 0))];
}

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
// m and g: matches and goals this season, k: number, l: for sale,
// h: mood (0 to 100), u: wants to leave, gl: goals in the league, b: times best player of a match,
// o: one of those you started with: they can get to 99, quicker than others, and stay loyal to you.
// y: seasons they have been at the club, x: buyout clause. Whoever pays that in a transfer window gets them, whatever their club says.
function person(c, rng, { p, r, a, t }) {
  const from = countryOf(c.l.club) === 1 ? 'british' : 'spanish';
  const can = t ?? (a < 25 ? r + rng() * (26 - a) * 2.2 : r + rng() * 2);
  const q = { id: c.ids++, n: makeName(rng, from), p, r, t: Math.round(clamp(can, r, TOP)), a, w: wageFor(r), c: 1 + Math.floor(rng() * 4), inj: 0, ban: 0, m: 0, g: 0, gl: 0, b: 0, h: START_MOOD, u: false, k: 0, l: false, asked: 0, y: 0 };
  return { ...q, x: clauseFor(q, 1.7 + rng()) };
}
function youngster(c, rng, p, r, more) { const a = 16 + Math.floor(rng() * 3); return person(c, rng, { p, r: Math.round(r), a, t: r + 10 + rng() * more }); }
const freeNumber = (squad) => { for (let k = 1; ; k++) if (!squad.some((q) => q.k === k)) return k; };
function freeAgents(c, rng) {
  c.free = Array.from({ length: 14 }, () => person(c, rng, { p: any(rng, PLACES), r: 57 + Math.floor(rng() * 14), a: 20 + Math.floor(rng() * 15) }));
}

export const mine = (c) => c.squads[c.l.club];
/** How good someone plays: a bit better when happy, worse when not. (The other clubs' players are neither.) */
const now = (p) => p.r + (p.h - START_MOOD) / 20;
const mean = (list) => list.reduce((s, p) => s + now(p), 0) / (list.length || 1);
/** Your captain, if you have named one. */
export const captainOf = (c) => mine(c).find((p) => p.id === c.takers.captain) || null;
/** What the captain does for everybody's mood after a match: most when happy and at the club for a season or more. */
export function leads(c) { const p = captainOf(c); return !p ? 0 : p.u ? -1 : p.h < 55 ? 0 : p.y ? 1 : 0.5; }
/** A keeper and the ten best of the rest. */
function best(squad) {
  const by = [...squad].sort((a, b) => b.r - a.r);
  return [...by.filter((p) => p.p === 'GK').slice(0, 1), ...by.filter((p) => p.p !== 'GK').slice(0, 10)];
}
/** How good a club is: the average of its best eleven. */
export const strength = (squad) => mean(best(squad));

// ----------------------------------------------------------- divisions
/** Which country a club plays in: 1 or 2, the place of its first division in LEAGUES. The second one is two further. */
const countryOf = (club) => (CLUBS[club].league % 2 ? 1 : 2);
/** The clubs in your division, and which one that is: 1 or 2. */
export const inLeague = (c) => c.l.rounds[0].flatMap((m) => [m.home, m.away]);
export const division = (c) => (c.l.rounds[0].length === LEAGUES[countryOf(c.l.club)].clubs.length / 2 ? 1 : 2);
const elsewhere = (c) => { const here = inLeague(c); return Object.keys(c.squads).map(Number).filter((id) => !here.includes(id)); };
export const leagueName = (c) => LEAGUES[countryOf(c.l.club) + (division(c) === 1 ? 0 : 2)].name;
export const MOVERS = 3; // go up, and go down
/** Medals, as in medals.js, by country. */
const KEYS = { 1: { 1: 'prem', 2: 'prem2', cup: 'crown' }, 2: { 1: 'liga', 2: 'liga2', cup: 'corona' } };

/** What the board wants: the place to finish in, by how good you are next to the others. */
function goalFor(c) {
  const us = strength(mine(c)), rank = 1 + inLeague(c).filter((id) => id !== c.l.club && strength(c.squads[id]) > us).length;
  if (division(c) === 2) return rank <= 4 ? 3 : rank <= 8 ? 6 : 9;
  return rank >= 15 ? 17 : rank >= 9 ? 12 : rank >= 5 ? 8 : rank >= 2 ? 4 : 1;
}
export const goalText = (place) => ({ 17: 'Stay out of the bottom three', 12: 'Finish 12th or higher', 9: 'Finish ninth or higher', 8: 'Finish in the top eight', 6: 'Finish in the top half', 4: 'Finish in the top four', 3: 'Finish in the top three and go up', 1: 'Win the league' })[place] || `Finish ${place} or higher`;

const FIRST_TEAM = { o: true, t: 99 };
/** A club's first squad. ours: just as weak in every career, whoever they are. */
function firstSquad(c, id, ours) {
  const rng = dice(c), level = levelOf(id), known = known18(id);
  return PLACES.map((p, i) => {
    const r = ours ? YOURS[i] : clamp(Math.round(level + (FIRST(i) ? 2 : -4) + (rng() + rng() - 1) * 5), 50, BASE_MAX);
    return { ...person(c, rng, { p, r, a: ours ? YOUR_AGES[i] : 18 + Math.floor(rng() * 16) }), k: NUMBERS[i], ...known(p), ...(ours && FIRST_TEAM) };
  });
}
/** Hands out a club's own people by position, { n, q: how they look }, until there are none left. */
function known18(id, list = peopleOf(id)) {
  const left = (list || []).map((who, i) => ({ ...who, at: NATURAL[i] })); // as they came: your 99 players are for casual matches
  return (p) => {
    let i = left.findIndex((q) => q.at === p);
    if (i < 0) i = left.findLastIndex((q) => (q.at === 'GK') === (p === 'GK') && lineOf(q.at) === lineOf(p) && (p === 'CAM' || p === 'LW')); // from the bench: the striker is still to come
    if (i < 0) return null;
    const [{ name, look }] = left.splice(i, 1);
    return { n: name, q: look };
  };
}
/**
 * A career from when everybody had a made-up name: the players who were there at
 * the start get theirs, wherever they play now. Their ids say who they are: they
 * were handed out club by club, in the order of PLACES.
 */
function nameAll(c, clubs) {
  const all = new Map([...Object.values(c.squads).flat(), ...c.free].map((p) => [p.id, p])), was = new Map();
  clubs.forEach((club, k) => {
    const known = known18(club);
    PLACES.forEach((place, i) => {
      const who = known(place), p = all.get(100 + k * PLACES.length + i);
      if (!who || !p || p.n === who.n) return;
      was.set(p.n, was.has(p.n) ? null : who.n); // two of the same name: leave the old news alone
      Object.assign(p, who);
    });
  });
  rename(c, was);
}
/**
 * Careers used to start with the names you gave to your 99 players. Whoever was there at the
 * start and has a name that was never on their club's list gets the one from the list back.
 */
function ownNames(c, clubs) {
  const all = new Map([...Object.values(c.squads).flat(), ...c.free].map((p) => [p.id, p])), taken = new Set([...all.values()].map((p) => p.n)), was = new Map();
  clubs.forEach((club, k) => {
    const list = peopleBefore(club);
    if (!list) return;
    const theirs = new Set([...list, ...(peopleOf(club) || [])].map((q) => q.name)), known = known18(club, list), rng = makeRng(c.seed + club);
    PLACES.forEach((place, i) => {
      const who = known(place), p = all.get(100 + k * PLACES.length + i);
      if (!who || !p || theirs.has(p.n)) return;
      const at = list.findIndex((q, j) => !taken.has(q.name) && lineOf(NATURAL[j]) === lineOf(place) && (NATURAL[j] === 'GK') === (place === 'GK')), own = !taken.has(who.n) ? who : at >= 0 ? { n: list[at].name, q: list[at].look } : { n: makeName(rng, ['mixed', 'british', 'spanish'][CLUBS[club].league]) };
      was.set(p.n, was.has(p.n) ? null : own.n); taken.add(own.n);
      Object.assign(p, own);
    });
  });
  rename(c, was);
}
/** In what was written about them too. `was`: old name to new; null: there were two of them, so leave it. */
function rename(c, was) {
  const now = (text) => { for (const [old, name] of was) if (name && text) text = text.replace(new RegExp(`(?<!\\p{L})${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'gu'), () => name); return text; };
  if (!was.size) return;
  for (const n of c.news) n.t = now(n.t);
  for (const d of c.deals) d.n = was.get(d.n) || d.n;
  for (const y of c.past) { y.boot = now(y.boot); y.star = now(y.star); }
}
/** The names in a career match that was left, `m` from kept.js, as they are in the career now. */
export function sameNames(c, m) {
  const all = new Map(Object.values(c.squads).flat().map((p) => [p.id, p.n])), was = new Map();
  for (const t of m.teams) for (const p of [...t.players, ...t.bench, ...t.off]) { const n = all.get(p.squad); if (n && n !== p.name) { was.set(p.name, n); p.name = n; } }
  for (const g of m.goals) { g.name = was.get(g.name) || g.name; g.assist = was.get(g.assist) || g.assist; }
  for (const d of m.cards) d.name = was.get(d.name) || d.name;
}
/** Let everybody look like themselves: for the career on show. */
export function showFaces(c) {
  for (const id of [...FACES.keys()]) if (id < 1e6) FACES.delete(id); // those from abroad are the same in every career
  for (const p of c ? [...Object.values(c.squads).flat(), ...c.free, ...c.found] : []) if (p.q) FACES.set(p.id, p.q);
}
const levelOf = (id) => 62 + (CLUBS[id].rating - 74) * 0.75; // 54 for the weakest club of a second division, 75 for the best of all
const FIRST = (i) => ![1, 3, 6, 8, 12, 15, 17, 19].includes(i);
const guests = new Map(); // squads from abroad, worked out when they are needed: the same ones all season
/** The players of any club, those from abroad too (their ids are above everybody else's). */
export function squadOf(c, id) {
  if (c.squads[id]) return c.squads[id];
  const key = [c.seed, c.l.season, id].join();
  if (!guests.has(key)) {
    const known = known18(id), rng = makeRng(c.seed + id * 997 + c.l.season * 31), level = levelOf(id) + Math.min(9, c.l.season - 1), from = ['mixed', 'british', 'spanish'][CLUBS[id].league] || 'mixed';
    for (let i = 0; i < 8; i++) rng();
    guests.set(key, PLACES.map((p, i) => ({ id: 1e6 + id * 100 + i, n: makeName(rng, from), p, r: clamp(Math.round(level + (FIRST(i) ? 2 : -4) + (rng() + rng() - 1) * 4), 50, 92), a: 26, h: START_MOOD, inj: 0, ban: 0, g: 0, gl: 0, b: 0, k: NUMBERS[i], ...known(p) })));
  }
  for (const p of guests.get(key)) if (p.q) FACES.set(p.id, p.q);
  return guests.get(key);
}

// ---------------------------------------------------------------- cups
// Played in the middle of the league season: the national cup with everybody of
// both divisions, and for the first four of the first division European Nights,
// against the best from abroad. That one begins with a table: six matches each,
// then the first eight play on, at home and away, up to one final.
// steps: a round of the table (T), a first or second leg (1, 2), or one match that decides (K).
const CUP = {
  cup: { steps: 'KKKKK', size: 32, at: [0.12, 0.3, 0.5, 0.7, 0.93], pays: [0.5, 1, 1.5, 3, 6] },
  nights: { steps: 'TTTTTT1212K', size: 16, at: [0.07, 0.15, 0.23, 0.31, 0.39, 0.47, 0.58, 0.64, 0.75, 0.81, 0.96], pays: [2, 2, 2, 2, 2, 2, 0, 5, 0, 8, 20] },
  euro: { steps: 'KKKK', size: 16, at: [0.2, 0.4, 0.6, 0.8], pays: [3, 5, 8, 20] }, // as it was before: a season saved then is played to its end
};
const PHASE = 6; // rounds of the table
export const GO_ON = 8; // places in it that play on
const formOf = (b) => CUP[b.k === 'euro' && b.table ? 'nights' : b.k];
const stepOf = (b, round = b.round) => formOf(b).steps[round];
const decides = (step) => step === 'K' || step === '2';
export const cupName = (c, kind) => (kind === 'euro' ? 'European Nights' : countryOf(c.l.club) === 1 ? 'Crown Cup' : 'Copa Corona');
const ROUND = ['Final', 'Semi-final', 'Quarter-final', 'Last 16', 'Last 32'];
/** Its rounds, a letter each: T in the table, K one match, 1 and 2 the two legs. */
export const stepsOf = (b) => [...formOf(b).steps];
export function roundName(b, round = b.round) {
  const { steps } = formOf(b), step = steps[round];
  if (step === 'T') return `League phase, match ${round + 1} of ${PHASE}`;
  const left = [...steps.slice(round + 1)].filter(decides).length; // ties still to come after this one
  return step === 'K' ? ROUND[left] : `${ROUND[step === '1' ? left - 1 : left]}, ${step === '1' ? 'first' : 'second'} leg`;
}
/** The table of European Nights, as a league to draw. Null if there isn't one. */
export const phaseOf = (c, b) => (b?.table ? { club: c.l.club, season: c.l.season, round: Math.min(b.round, PHASE), rounds: b.rounds.slice(0, PHASE) } : null);
/** The first leg of the i-th match of a round, if that is a second one. */
export const firstLeg = (b, round, i) => (stepOf(b, round) === '2' ? b.rounds[round - 1][i] : null);
/** Goals of a match, home side first, with those of the first leg. */
export const total = (m, first) => (first ? [m.hg + first.ag, m.ag + first.hg] : [m.hg, m.ag]);
const pair = (clubs) => Array.from({ length: clubs.length / 2 }, (_, i) => ({ home: clubs[i * 2], away: clubs[i * 2 + 1] }));
function draw(rng, kind, clubs) { const a = [...clubs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return { k: kind, round: 0, rounds: [pair(a)] }; }
/** The league phase: everybody meets six others, as few as possible from their own country. */
function drawPhase(rng, clubs, club) {
  const from = (id) => (CLUBS[id].league ? countryOf(id) : 0);
  let best = null, least = Infinity;
  for (let i = 0; i < 60; i++) {
    const rounds = newLeague({ club, clubs, seed: Math.floor(rng() * 1e9) }).rounds.slice(0, PHASE);
    const same = rounds.flat().reduce((n, m) => n + (from(m.home) === from(m.away) ? (m.home === club || m.away === club ? 6 : 1) : 0), 0);
    if (same < least) { least = same; best = rounds; }
  }
  return { k: 'euro', table: true, round: 0, rounds: best };
}
export const cupDone = (b) => b.round >= formOf(b).steps.length;
/** Your tie in the round that is next, if you're still in. */
export const tieIn = (c, b) => (b && !cupDone(b) && b.rounds[b.round].find((m) => m.home === c.l.club || m.away === c.l.club)) || null;
/** After how many league rounds the next round of a cup is played. */
const dueAt = (c, b) => Math.max(1, Math.floor(c.l.rounds.length * formOf(b).at[b.round]));
const cupsOf = (c) => [c.cup, c.euro].filter(Boolean);
/**
 * Your next match, or null when the season is over: { kind: 'league', 'cup' or 'euro', home, away, m }.
 * In a cup also its cup `b`, `golden` if there has to be a winner, and `before`: your goals and theirs in the first leg.
 */
export function nextMatch(c) {
  if (c.sacked) return null;
  for (const b of cupsOf(c)) { const m = tieIn(c, b); if (m && c.l.round >= dueAt(c, b)) {
    const was = firstLeg(b, b.round, b.rounds[b.round].indexOf(m));
    return { kind: b.k, home: m.home, away: m.away, m, b, golden: decides(stepOf(b)), before: was && (was.home === c.l.club ? [was.hg, was.ag] : [was.ag, was.hg]) };
  } }
  const m = fixture(c.l);
  return m && { kind: 'league', home: m.home, away: m.away, m };
}
/** Play a round of a cup; `result` is for your own tie. */
function playTies(c, b, rng, result = null) {
  const my = tieIn(c, b), step = stepOf(b), ties = b.rounds[b.round];
  for (const [i, m] of ties.entries()) {
    const level = () => { const [x, y] = total(m, firstLeg(b, b.round, i)); return decides(step) && x === y; };
    if (m === my && result) { const home = m.home === c.l.club; m.hg = home ? result.for : result.against; m.ag = home ? result.against : result.for; if (level()) m.pens = !isPens(result.pens) ? shootOut(rng) : home ? [...result.pens] : [...result.pens].reverse(); }
    else {
      const [h, a] = [m.home, m.away].map((id) => best(id === c.l.club ? mine(c).filter(fitToPlay) : squadOf(c, id))), gap = (mean(h) - mean(a)) * 0.07;
      m.hg = goals(rng, 1.45 * Math.exp(gap)); m.ag = goals(rng, 1.15 * Math.exp(-gap));
      score(rng, h, m.hg); score(rng, a, m.ag);
      if (level()) m.pens = shootOut(rng, gap);
    }
  }
  const on = ties.map((m, i) => through(m, total(m, firstLeg(b, b.round, i))));
  b.round++;
  if (step === '1') b.rounds.push(ties.map((m) => ({ home: m.away, away: m.home })));
  else if (step === 'T') {
    if (b.round < PHASE) return;
    // First against eighth and so on, the better one at home in the second leg. The first two can only meet in the final.
    const t = table(phaseOf(c, b)).map((r) => r.club);
    b.rounds.push([[7, 0], [4, 3], [6, 1], [5, 2]].map(([home, away]) => ({ home: t[home], away: t[away] })));
  } else if (!cupDone(b)) b.rounds.push(pair(on)); else tell(c, `${CLUBS[on[0]].name} win ${b.k === 'euro' ? 'the final of European Nights' : `the ${cupName(c, 'cup')}`}.`);
}
/** The cup rounds without you, once their time has come. */
function catchUp(c, rng) { for (const b of cupsOf(c)) while (!cupDone(b) && !tieIn(c, b) && (c.l.round >= dueAt(c, b) || finished(c.l))) playTies(c, b, rng); }
/** Draw this season's cups. top: the first four of last season. */
function newCups(c, rng, top) {
  c.cup = draw(rng, 'cup', Object.keys(c.squads).map(Number));
  c.euro = null;
  if (!top.includes(c.l.club)) return;
  const first = (i, n) => [...LEAGUES[i].clubs].sort((a, b) => CLUBS[b].rating - CLUBS[a].rating).slice(0, n);
  c.euro = drawPhase(rng, [...top, ...first(3 - countryOf(c.l.club), 6), ...first(0, 6)], c.l.club);
  tell(c, `You are in European Nights! ${PHASE} matches first, then the first ${GO_ON} of the table go on.`);
}

function tell(c, text) { c.news.unshift({ s: c.l.season, r: c.l.round, t: text }); c.news.length = Math.min(c.news.length, 30); }

/** How this season has gone, for how much your first team gets better at its end: league matches, points for results, and the levels they were played at. */
const newRun = () => ({ n: 0, points: 0, boost: 0 });

export function newCareer({ club, legs = 2, seed = 1 }) {
  const c = { v: 1, named: true, first: true, seed, rolls: 0, n: 1, ids: 100, l: newLeague({ club, legs, seed }), squads: {}, free: [], found: [], scout: null, money: START_MONEY, rep: START_REP, board: 60, goal: 17, sacked: false, cup: null, euro: null, press: null, won: [], takers: {},
    auto: true, eleven: [], bench: [], offers: [], talks: {}, no: {}, news: [], deals: [], past: [], last: null, focus: 'all', ground: 1, training: 1, youth: 1, books: { now: {}, before: null }, level: null, run: newRun() };
  const at = CLUBS[club].league;
  for (const id of [...LEAGUES[at].clubs, ...LEAGUES[at + 2].clubs]) c.squads[id] = firstSquad(c, id, id === club);
  freeAgents(c, dice(c));
  newCups(c, dice(c), []);
  c.goal = goalFor(c);
  tell(c, `Welcome to ${CLUBS[club].name}. You have ${START_MONEY} million in the bank and the transfer window is open.`);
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
    const score = (p) => now(p) - off(p.p, pos);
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
  const f = nextMatch(c), foe = f.home === c.l.club ? f.away : f.home, theirs = squadOf(c, foe), us = lineup(c, at);
  const eleven = pickEleven(theirs, theirPlaces(foe)), them = [...eleven, ...pickBench(theirs.filter((p) => !eleven.includes(p)))];
  return [[...us.eleven, ...us.bench], them].map((list) => list.map((p) => ({ id: p.id, name: p.n, number: p.k, natural: p.p, attrs: ratedAttrs(p.p, now(p), p.id), fit: 1 })));
}

// ------------------------------------------------------------- transfers
export function find(c, id) {
  const free = c.free.find((p) => p.id === id) || c.found.find((p) => p.id === id);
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
export const newWage = (p) => Math.max(p.w, Math.round(wageFor(p.o ? Math.min(p.r, 82) : p.r) * 1.1)); // your first team never asks for a star's wage
const stamp = (c) => c.n; // matches played, so that something can last until the next one
function moveTo(c, p, club) {
  for (const id of Object.keys(c.squads)) c.squads[id] = c.squads[id].filter((q) => q !== p);
  c.free = c.free.filter((q) => q !== p); c.found = c.found.filter((q) => q !== p);
  Object.assign(p, { l: false, asked: 0, y: 0, h: START_MOOD, u: false, x: clauseFor(p, 2.2) });
  if (club !== c.l.club) { if (p.o) { p.o = false; p.t = Math.round(clamp(p.r + 4, p.r, 99)); } }
  if (club === null) { c.free.push(p); return; }
  if (club !== c.l.club) p.inj = p.ban = 0;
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
  if (club === c.l.club && p.u) return `${p.n} is unhappy and won’t sign anything. Let them play more, or sell them.`;
  if (club === c.l.club) return !p.o && p.r > reach(c) + 8 ? `${p.n} doesn’t want to stay: they want a bigger club.` : '';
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
  if (fee > spending(c)) return { text: `That is over your spending budget of ${spending(c)} million.` };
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
  if (ours && (years < p.c || (years === p.c && w <= p.w))) return { text: `That is no better than the contract ${p.n} already has.` };
  if (t.fee > spending(c)) return { text: `The fee of ${t.fee} million is over your spending budget now.` };
  if (!ours && mine(c).length >= LEAST && wageBill(c) + w > wageBudget(c)) return { text: `That is over your wage budget: you pay ${wageBill(c)}K a week and may go up to ${wageBudget(c)}K. Offer less, or let someone go first.` };
  const ask = wageAsked(t, years, clause), part = ask / t.w, said = hear(t, dice(c), w, ask, t.lw * part);
  if (said === 'gone') { walkOut(c, id); return { text: `${p.n} has had enough and ends the talks. Try again after your next match.` }; }
  if (said === 'hurt') return { text: `${p.n} is insulted by that. They still want ${ask}K a week for this contract.` };
  if (said === 'more') { t.w = Math.round(nearer(ask, w, t.lw * part) / part); return { text: `${p.n} says no, but would sign this contract for ${wageAsked(t, years, clause)}K a week.` }; }
  const { fee } = t, bought = !ours && club !== null && fee >= p.x;
  delete c.talks[id];
  if (!ours) {
    book(c, 'buys', -fee);
    noted(c, p, club, c.l.club, fee, bought);
    moveTo(c, p, c.l.club);
    if (club !== null) refill(c, dice(c), club, p);
    tell(c, club === null ? `${p.n} joins you on a free transfer.` : bought ? `You pay the buyout clause of ${p.n}, ${fee} million, and ${CLUBS[club].name} have to let them go.` : `${p.n} joins you from ${CLUBS[club].name} for ${fee} million.`);
  }
  Object.assign(p, { w: Math.round(w), c: years + (finished(c.l) ? 1 : 0), x: clauseFor(p, CLAUSES[clause]) });
  return { done: true, text: `${p.n} ${ours ? 'signs a new contract' : 'is yours'}: ${years} season${years > 1 ? 's' : ''} at ${p.w}K a week, with a buyout clause of ${p.x} million.` };
}
/** Why someone can't leave, or ''. */
export function needed(c, p) {
  if (mine(c).length <= LEAST) return `You need at least ${LEAST} players.`;
  return p.p === 'GK' && mine(c).filter((q) => q.p === 'GK').length < 2 ? 'You need a goalkeeper.' : '';
}
/** The other clubs, and those of them that could use someone. */
const theOthers = (c) => Object.keys(c.squads).map(Number).filter((id) => id !== c.l.club);
const wanting = (c, p) => theOthers(c).filter((id) => strength(c.squads[id]) > p.r - 9 && c.squads[id].some((q) => lineOf(q.p) === lineOf(p.p) && q.r < p.r));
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
    if (p.o || v < 0.8 || rng() >= (dear <= 1.15 ? 0.25 : dear <= 1.6 ? 0.06 : dear <= 2.5 ? 0.006 : 0) || needed(c, p)) continue;
    const want = wanting(c, p);
    if (!want.length) continue;
    const to = any(rng, want), fee = p.x;
    book(c, 'sales', fee);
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
  book(c, 'sales', o.fee);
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
  if (cost > spending(c)) return 'That is over your spending budget.';
  book(c, 'buildings', -cost); c[what]++;
  tell(c, `The ${UPGRADES[what].toLowerCase()} is now level ${c[what]}.`);
  return `${UPGRADES[what]}: level ${c[what]}.`;
}
const PAYS = { amateur: 0.6, normal: 1, pro: 1.4, world: 2 };
const KEEPER_ALLOWS = { amateur: 0.6, normal: 1, pro: 2, world: 2 };
/** What the level you play at does for your money, your name and how fast your players get better (never for what things cost): that of the opponents, as long as their keeper is good enough. Pro and World class need a keeper on Pro or World class. */
export const boostFor = (difficulty, keeper) => Math.min(PAYS[difficulty] ?? 1, KEEPER_ALLOWS[keeper] ?? 1);
/** What comes in and goes out each round, in millions. Shorter seasons pay more a match. */
export function budget(c, boost = 1) {
  const scale = 38 / c.l.rounds.length, pay = scale * boost * (division(c) === 1 ? 1 : 0.6); // less in the second division
  return { tv: 0.4 * pay, gate: (0.5 + 0.25 * (c.ground - 1)) * pay, win: 0.3 * pay, wages: wageBill(c) / 1000 * scale };
}
/** What comes in and goes out, by kind, for this season and the last one. */
export const BOOKS = { tickets: 'Tickets', tv: 'TV', wins: 'Win bonuses', prizes: 'Prize money', sales: 'Players sold', wages: 'Wages', buys: 'Players bought', buildings: 'Buildings', scouts: 'Scouting' };
function book(c, kind, sum) { if (!sum) return; c.money = cents(c.money + sum); c.books.now[kind] = cents((c.books.now[kind] || 0) + sum); }
/** Wages of the whole squad, in thousands a week. */
export const wageBill = (c) => mine(c).reduce((s, p) => s + p.w, 0);
/** What the board keeps back: the wages of the next four rounds, or eight when they are not happy with you. */
export const keptBack = (c) => cents(budget(c).wages * (c.board < 40 ? 8 : 4));
/** Your spending budget: for players, buildings and scouts. */
export const spending = (c) => Math.max(0, cents(c.money - keptBack(c)));
/** The most you may pay in wages a week, in thousands: what the club can afford, and no more than a big squad of players at your level costs. */
export function wageBudget(c) {
  const n = c.l.rounds.length, b = budget(c), round = b.tv + b.gate / 2 + b.win / 2 + (prizeMoney(c.goal, division(c)) + Math.max(0, c.money)) / n;
  return Math.round(Math.min(round * n / 38 * 1000, 22 * wageFor(reach(c))) / 5) * 5;
}
export const prizeMoney = (place, div = 1) => (div === 1 ? Math.max(5, cents(45 - (place - 1) * 2.1)) : Math.max(2, 14 - place));

/**
 * How the season's money will probably turn out: by kind, what has come in and gone
 * out so far and what the matches left should bring. How often you win goes by your
 * results so far and, early on, by how good both teams are. Cup prizes, transfers
 * and buildings still to come are not guessed.
 * Returns { kinds, earned, spent, profit, end (in the bank), place, wins, left }.
 */
export function forecast(c, boost = 1) {
  const { l } = c, us = l.club, b = budget(c, boost), kinds = { ...c.books.now }, add = (k, v) => { kinds[k] = (kinds[k] || 0) + v; };
  const rows = table(l), me = rows.find((r) => r.club === us), n = me.p, sure = n / (n + 8), all = new Map(inLeague(c).map((id) => [id, strength(c.squads[id])])), left = l.rounds.length - l.round;
  let wins = 0, draws = 0;
  for (let r = l.round; r < l.rounds.length; r++) {
    const m = fixture(l, r);
    if (!m) continue;
    const home = m.home === us, gap = all.get(us) - all.get(home ? m.away : m.home), guess = clamp(0.37 + gap * 0.03 + (home ? 0.05 : -0.05), 0.08, 0.85), drawn = Math.min(0.26, 1 - guess);
    wins += n ? guess * (1 - sure) + me.w / n * sure : guess; draws += n ? drawn * (1 - sure) + me.d / n * sure : drawn;
    if (home) add('tickets', b.gate);
  }
  add('tv', left * b.tv); add('wins', wins * b.win + draws * b.win / 3); add('wages', -left * b.wages);
  // Where you end up: where you are by now, or early on where your squad would be.
  const now = rows.indexOf(me) + 1, rank = [...all.values()].filter((v) => v > all.get(us)).length + 1, place = Math.round(now * sure + rank * (1 - sure));
  if (left) add('prizes', prizeMoney(place, division(c)) * (c.run.boost + left * boost) / (c.run.n + left));
  const sum = (sign) => Object.values(kinds).reduce((s, v) => s + Math.max(0, v * sign), 0), earned = sum(1), spent = sum(-1);
  const coming = earned - spent - Object.values(c.books.now).reduce((s, v) => s + v, 0);
  return { kinds, earned, spent, profit: earned - spent, end: c.money + coming, place, wins: Math.round(wins), left };
}

/** They get better while they are young and play. In a season: about a third of what they still have in them. Yours go by your level too, and your first team keeps going for longer. */
function grow(c, p, played, ours, boost) {
  if (p.a >= (p.o ? 36 : 30) || p.r >= p.t) return;
  const n = c.l.rounds.length, focus = !ours ? 1.2 : c.focus === lineOf(p.p) ? 1.6 : c.focus === 'all' ? 1.15 : 0.9;
  p.r = cents(Math.min(p.t, p.r + ((p.o ? (p.t - p.r + 6) * 0.2 : (p.t - p.r) * 0.33) / n) * (played ? 1.2 : 0.5) * (p.a <= 21 ? 1.3 : p.a <= 25 ? 1 : 0.6) * focus * (ours ? (1 + 0.12 * (c.training - 1)) * boost : 1)));
}
/** The level you have played this season at, 1 for Normal. */
const seasonBoost = (c) => (c.run.n ? c.run.boost / c.run.n : 1);
/** The end of a season: the better it went, the more your first team gains. Returns how much. */
function firstTeamGrows(c) {
  const { n, points } = c.run, more = Math.round((0.5 + 4.5 * (n ? points / n : 0)) * seasonBoost(c) * 10) / 10;
  const team = mine(c).filter((p) => p.o && p.r < p.t);
  for (const p of team) p.r = cents(Math.min(p.t, p.r + more));
  if (team.length) tell(c, `Your first team learns from this season: the ${team.length} who started with you get up to ${more} better.`);
}
function goals(rng, average) { let k = 0; for (let p = rng(), limit = Math.exp(-average); p > limit; p *= rng()) k++; return k; }
/** Share out n goals. league: they count for the top scorers. Returns who scored. */
function score(rng, team, n, league = false) {
  const w = team.map((p) => ({ GK: 0, DEF: 0.6, MID: 2, FWD: 5 })[lineOf(p.p)]), all = w.reduce((a, b) => a + b, 0) || 1, who = [];
  for (; n > 0; n--) { let x = rng() * all; const p = team[w.findIndex((v) => (x -= v) < 0)]; if (p) { p.g++; if (league) p.gl++; who.push(p); } }
  return who;
}

/**
 * Finish your next match, and the league round with it if it is a league match.
 * at: your formation's positions. result: { for, against, scorers, played, hurt,
 * red, best, pens } from your match, all ids (pens: [yours, theirs] if it took a shoot-out); without it yours is worked out too.
 * boost: from boostFor. Returns a line about it for the full-time screen.
 */
export function playCareer(c, at, result = null, boost = 1) {
  const next = nextMatch(c);
  if (!next) return '';
  const { l } = c, { m: my, kind, b } = next, rng = dice(c), us = l.club, home = my.home === us, foe = home ? my.away : my.home;
  const { eleven } = lineup(c, at), teams = Object.fromEntries(Object.entries(c.squads).map(([id, s]) => [id, Number(id) === us ? eleven : best(s)]));
  const gapTo = mean(teams[foe] || best(squadOf(c, foe))) - mean(eleven);
  c.n++; c.press = null;
  if (result) for (const id of result.scorers) { const who = find(c, id); if (who) { who.p.g++; if (kind === 'league') who.p.gl++; } }
  if (kind === 'league') {
    for (const m of l.rounds[l.round]) {
      if (result && m === my) { m.hg = home ? result.for : result.against; m.ag = home ? result.against : result.for; continue; }
      const gap = (mean(teams[m.home]) - mean(teams[m.away])) * 0.07;
      m.hg = goals(rng, 1.45 * Math.exp(gap)); m.ag = goals(rng, 1.15 * Math.exp(-gap));
      const by = [score(rng, teams[m.home], m.hg, true), score(rng, teams[m.away], m.ag, true)], side = m.hg === m.ag ? Math.floor(rng() * 2) : m.hg > m.ag ? 0 : 1;
      any(rng, by[side].length ? by[side] : teams[side ? m.away : m.home]).b++;
    }
    l.round++;
  } else playTies(c, b, rng, result);
  const paid = b && formOf(b).pays[b.round - 1], step = b && stepOf(b, b.round - 1);
  const [f, a] = home ? [my.hg, my.ag] : [my.ag, my.hg], win = f > a, drew = f === a, bigger = gapTo > 3;
  // Injuries, moods and getting better.
  const played = result ? new Set(result.played) : new Set(eleven.map((p) => p.id)), star = result && find(c, result.best)?.p;
  if (star) star.b++;
  for (const p of c.free) { p.inj = Math.max(0, p.inj - 1); p.ban = Math.max(0, p.ban - 1); }
  const hurt = result ? result.hurt : rng() < 0.12 ? [whoIsHurt(c, rng, eleven).id] : [], regular = [...mine(c)].sort((x, y) => y.r - x.r).slice(0, 14);
  const lead = leads(c), captain = captainOf(c);
  for (const p of mine(c)) {
    const on = played.has(p.id);
    p.inj = Math.max(0, p.inj - 1); p.ban = Math.max(0, p.ban - 1);
    if (on) p.m++;
    p.h = clamp(p.h + (on ? 3 : p.inj || p.ban ? 0 : regular.includes(p) ? -5 : p.a <= 20 ? 0 : -2) + (win ? 1 : drew ? 0 : -1) + (p === star ? 5 : 0) + (p === captain ? 0 : lead), 0, 100);
    if (p.h < 25 && !p.u) { p.u = true; tell(c, `${p.n} is unhappy at the club and asks to leave.`); } else if (p.h >= 50 && p.u) { p.u = false; tell(c, `${p.n} is happy here again.`); }
    if (hurt.includes(p.id)) { p.inj = 1 + Math.floor(rng() * (1 + proneOf(c, p))); tell(c, `${p.n} is injured and misses ${p.inj} match${p.inj > 1 ? 'es' : ''}.`); }
    if (result?.red.includes(p.id)) { p.ban = 2; tell(c, `${p.n} is suspended for 2 matches.`); }
  }
  if (kind === 'league') for (const [id, squad] of Object.entries(c.squads)) for (const p of squad) grow(c, p, Number(id) === us ? played.has(p.id) : teams[id].includes(p), Number(id) === us, boost);
  if (kind === 'league') { c.run.n++; c.run.points += win ? 1 : drew ? 0.4 : 0; c.run.boost += boost; }
  // Money, the board and your name.
  const pay = budget(c, boost), scale = 38 / l.rounds.length;
  const league = kind === 'league', comes = { tv: league ? pay.tv : 0, tickets: home ? pay.gate : 0, wins: !league ? 0 : win ? pay.win : drew ? pay.win / 3 : 0, prizes: league ? 0 : step === 'T' ? (win ? paid : drew ? paid / 3 : 0) : goneOn(c, b) ? paid : 0 };
  comes.prizes *= boost;
  const income = Object.values(comes).reduce((s, v) => s + v, 0);
  for (const [k, v] of Object.entries(comes)) book(c, k, cents(v));
  if (league) book(c, 'wages', -cents(pay.wages));
  c.last = { income: cents(income), wages: kind === 'league' ? cents(pay.wages) : 0 };
  c.board = clamp(c.board + (kind !== 'league' ? (win ? 3 : drew || bigger ? 0 : -2) : win ? (bigger ? 6 : 4) : drew ? (bigger ? 1.5 : -1) : bigger ? -1.5 : -4) - (c.money < 0 ? 3 : 0), 0, 100);
  c.rep = cents(clamp(c.rep + (win ? (kind === 'euro' ? 0.6 : 0.35) * boost : drew ? 0.08 * boost : -0.12) * scale, 62, 99));
  const line = `${win ? 'You beat' : drew ? 'You drew with' : 'You lost to'} ${CLUBS[foe].name} ${f}-${a}${kind === 'league' ? '.' : ` in ${cupName(c, kind) === 'European Nights' ? 'European Nights' : `the ${cupName(c, kind)}`}.`}`;
  tell(c, line);
  const more = kind === 'league' ? '' : cupAfter(c, b);
  talkToPress(c, rng, { win, drew, foe, star });
  scouting(c, rng);
  const open = windowOpen(c), [, winter] = windows(c);
  c.offers = open ? c.offers.filter((o) => mine(c).some((p) => p.id === o.id) && rng() < 0.6) : [];
  if (open && kind === 'league') {
    if (l.round === winter[0]) { freeAgents(c, rng); tell(c, 'The winter transfer window is open.'); }
    for (const p of mine(c)) if (rng() < (p.l ? 0.6 : p.u ? 0.35 : 0.03)) { offerFor(c, rng, p); if (!p.l) tell(c, `${CLUBS[c.offers.at(-1).club].name} want to buy ${p.n}.`); }
    poached(c, rng);
    for (let i = 0; i < 4; i++) othersDeal(c, rng);
    othersSign(c, rng);
  }
  catchUp(c, rng);
  if (c.board <= 0) { c.sacked = true; tell(c, 'The board has lost its patience. You’re sacked.'); }
  if (finished(l) && kind === 'league') seasonOver(c); // once
  return more ? `${line} ${more}` : line;
}
/** Has your last cup match taken you to the next round, or won you the cup? */
function goneOn(c, b) {
  if (!cupDone(b)) return !!tieIn(c, b);
  const [m] = b.rounds.at(-1);
  return through(m) === c.l.club;
}
/** Your cup match is over: on to the next round, a medal, or out. */
function cupAfter(c, b) {
  const step = stepOf(b, b.round - 1), last = formOf(b).steps.length, name = b.k === 'euro' ? 'European Nights' : `the ${cupName(c, 'cup')}`, on = goneOn(c, b);
  if (step === '1') return 'The second leg decides who goes on.';
  if (step === 'T') {
    const place = position(phaseOf(c, b));
    if (b.round < PHASE) return `You are in place ${place} of the table.`;
    const text = on ? `You finish the league phase in place ${place}. The quarter-final is next.` : `You finish the league phase in place ${place}, and only the first ${GO_ON} go on.`;
    tell(c, text);
    return text;
  }
  const place = b.round === last ? (on ? 1 : 2) : !on && b.round === last - 1 ? 3 : 0, i = b.rounds[b.round - 1].findIndex((m) => m.home === c.l.club || m.away === c.l.club);
  if (place) c.won.push({ key: b.k === 'euro' ? 'euro' : KEYS[countryOf(c.l.club)].cup, place });
  if (place === 1) { c.rep = cents(clamp(c.rep + (b.k === 'euro' ? 5 : 2), 62, 99)); c.board = clamp(c.board + 20, 0, 100); }
  const tie = b.rounds[b.round - 1][i], yours = (list) => [...list].sort((x, y) => (on ? y - x : x - y)).join('-');
  const both = `${step === '2' ? `, ${yours(total(tie, firstLeg(b, b.round - 1, i)))} over both legs` : ''}${tie.pens ? `, ${yours(tie.pens)} on penalties` : ''}`;
  const text = place === 1 ? `You win ${name}${tie.pens ? both : ''}!` : on ? `You are through${both}: ${ROUND[[...formOf(b).steps.slice(b.round)].filter(decides).length - 1].toLowerCase()} next.` : `You are out of ${name}${both}${place === 2 ? ', after losing the final' : ''}.`;
  tell(c, text);
  return text;
}
function seasonOver(c) {
  const place = position(c.l), div = division(c), money = cents(prizeMoney(place, div) * seasonBoost(c)), clubs = inLeague(c), us = c.l.club;
  const down = div === 1 && place > clubs.length - MOVERS, up = div === 2 && place <= MOVERS;
  if (place === 1 && div === 1) c.l.titles++;
  book(c, 'prizes', money);
  c.rep = cents(clamp(c.rep + (down ? -4 : up ? 3 : div === 2 ? 0 : place === 1 ? 4 : place <= 4 ? 2 : place <= clubs.length / 2 ? 1 : 0), 62, 99));
  // The prizes of the season, for anybody in the division.
  const all = clubs.flatMap((club) => c.squads[club].map((p) => ({ p, club }))), first = (points) => all.reduce((x, y) => (points(y.p) > points(x.p) ? y : x));
  const boot = first((p) => p.gl + p.r / 1000), star = first((p) => p.gl + p.b * 2 + (p.r - 60) * 0.4);
  if (place <= 3) c.won.push({ key: KEYS[countryOf(us)][div], place });
  if (boot.club === us) c.won.push({ key: 'boot' });
  if (star.club === us) c.won.push({ key: 'star' });
  c.past.push({ s: c.l.season, place, div, boot: `${boot.p.n}, ${boot.p.gl}`, star: star.p.n, ours: [boot.club === us, star.club === us] });
  tell(c, `Golden boot: ${boot.p.n} of ${CLUBS[boot.club].name}, with ${boot.p.gl} goals. Player of the season: ${star.p.n} of ${CLUBS[star.club].name}.`);
  tell(c, `${place === 1 ? 'Champions!' : `You finished in place ${place}.`} That is worth ${money} million.${down ? ' You go down to the second division.' : up ? ' You go up to the first division!' : ''}`);
  firstTeamGrows(c);
  if (c.sacked) return;
  c.board = clamp(c.board + (place <= c.goal ? 20 : -25), 0, 100);
  if (c.board <= 0) { c.sacked = true; tell(c, 'That was not what the board wanted. You’re sacked.'); }
}

// ----------------------------------------------------- press and scouts
/** After about half of the matches somebody has a question for you. */
function talkToPress(c, rng, { win, drew, star }) {
  const bench = [...mine(c)].filter((p) => !p.inj && !p.ban).sort((a, b) => b.r - a.r).slice(8, 18).sort((a, b) => a.m - b.m)[0], ours = star && mine(c).includes(star) ? star : null;
  const can = PRESS.map((q, i) => ({ q, i })).filter(({ q }) => ['any', win ? 'won' : drew ? 'drew' : 'lost'].includes(q.when) && (!q.about || (q.bench ? bench : ours)));
  if (rng() < 0.45 || !can.length) return;
  const { q, i } = any(rng, can);
  c.press = { i, id: q.about ? (q.bench ? bench : ours).id : null };
}
/** The question that is waiting: { ask, answers }, or null. */
export function pressAsks(c) {
  const q = c.press && PRESS[c.press.i];
  if (!q) return null;
  const star = mine(c).find((p) => p.id === c.press.id)?.n || 'Your player', m = c.news.find((n) => /^You (beat|drew with|lost to) /.test(n.t)), foe = m ? m.t.replace(/^You (beat|drew with|lost to) /, '').replace(/ \d+-\d+.*$/, '') : 'them';
  return { ask: q.q({ star, foe }), answers: q.a.map(([text]) => text) };
}
export function tellPress(c, k) {
  const answer = c.press && PRESS[c.press.i].a[k];
  if (!answer) return '';
  const [, does, comes] = answer;
  for (const p of mine(c)) p.h = clamp(p.h + (does.team || 0) + (p.id === c.press.id ? does.star || 0 : 0), 0, 100);
  c.board = clamp(c.board + (does.board || 0), 1, 100); // words alone don't get you sacked
  c.rep = cents(clamp(c.rep + (does.rep || 0), 62, 99));
  c.press = null;
  return comes;
}
export const SCOUT_COST = 0.5;
const SCOUT_TIME = 3, FOUND_FOR = 6; // matches
/** Send your scout to look for young talents. line: 'GK', 'DEF', 'MID', 'FWD' or 'all'. */
export function sendScout(c, line) {
  if (c.scout) return 'Your scout is still away.';
  if (SCOUT_COST > spending(c)) return 'That is over your spending budget.';
  book(c, 'scouts', -SCOUT_COST);
  c.scout = { line, left: SCOUT_TIME };
  return `Your scout is on the way and back in ${SCOUT_TIME} matches.`;
}
function scouting(c, rng) {
  for (const p of [...c.found]) if (--p.f <= 0) { // too late: somebody else has heard of them
    const to = any(rng, theOthers(c));
    noted(c, p, null, to, 0); tell(c, `${p.n}, whom your scout found, has signed for ${CLUBS[to].name}.`);
    moveTo(c, p, to); p.c = 3; trim(c, to, p);
  }
  if (!c.scout || --c.scout.left > 0) return;
  const places = PLACES.filter((p) => c.scout.line === 'all' || lineOf(p) === c.scout.line);
  for (let i = 0; i < 3; i++) { const p = youngster(c, rng, any(rng, places), 52 + c.youth + rng() * 8, 14 + rng() * 14); c.found.push({ ...p, f: FOUND_FOR }); }
  c.scout = null;
  tell(c, 'Your scout is back with three young talents. They are on the Transfers page.');
}

/** On to the next season: a year older, contracts, youngsters and a new window. */
export function nextCareerSeason(c, { legs = c.l.legs, seed }) {
  const rng = dice(c), us = c.l.club, div = division(c);
  // Three go up and three go down. Your own division was played, the other one goes by how good they are, and some luck.
  const here = table(c.l).map((q) => q.club), there = elsewhere(c).map((id) => [id, strength(c.squads[id]) + rng() * 5]).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const [one, two] = div === 1 ? [here, there] : [there, here], top = [...one.slice(0, -MOVERS), ...two.slice(0, MOVERS)], low = [...two.slice(MOVERS), ...one.slice(-MOVERS)];
  c.l = newLeague({ club: us, legs, seed, season: c.l.season + 1, titles: c.l.titles, clubs: top.includes(us) ? top : low });
  tell(c, `Up: ${two.slice(0, MOVERS).map((id) => CLUBS[id].name).join(', ')}. Down: ${one.slice(-MOVERS).map((id) => CLUBS[id].name).join(', ')}.`);
  c.offers = []; c.no = {}; c.talks = {}; c.last = null; c.press = null; c.n++;
  c.books = { now: {}, before: c.books.now }; c.level = null; c.run = newRun(); // a new season, a new level
  freeAgents(c, rng);
  for (const id of Object.keys(c.squads).map(Number)) {
    const ours = id === us;
    for (const p of [...c.squads[id]]) {
      p.a++; p.c--; p.y = (p.y || 0) + 1;
      const peak = p.o ? 34 : 30;
      if (p.a > peak) p.r = cents(Math.max(45, p.r - Math.min(3, (p.a - peak) * 0.6) * (0.5 + rng())));
      Object.assign(p, { inj: 0, ban: 0, m: 0, g: 0, gl: 0, b: 0, h: p.u ? p.h : Math.max(p.h, 60), l: false, asked: 0 });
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
  newCups(c, rng, one.slice(0, 4));
  c.goal = goalFor(c); c.board = Math.max(c.board, 50);
  tell(c, `Season ${c.l.season} begins. The summer transfer window is open.`);
}

/** Who scored most in the league. */
export const careerScorers = (c, n = 5) => inLeague(c).flatMap((club) => c.squads[club].filter((p) => p.gl).map((p) => ({ club, name: p.n, goals: p.gl }))).sort((a, b) => b.goals - a.goals).slice(0, n);

// -------------------------------------------------------------- kept, or in a file
const num = (v, lo, hi, or = lo) => (Number.isFinite(v) ? clamp(v, lo, hi) : or), int = (v, lo, hi, or) => Math.round(num(v, lo, hi, or));
const plain = (s, n) => String(s ?? '').replace(/[<>&"`]/g, '').slice(0, n);
function readPlayer(p) {
  if (!p || !POSITIONS.includes(p.p) || !Number.isInteger(p.id) || p.id < 100) return null;
  const q = { id: p.id, n: plain(p.n, 24) || 'Player', p: p.p, r: num(p.r, 40, 99), t: num(p.t, 40, 99), a: int(p.a, 15, 45), w: int(p.w, 1, 9999), c: int(p.c, 0, 6), inj: int(p.inj, 0, 9), ban: int(p.ban, 0, 9), m: int(p.m, 0, 99), g: int(p.g, 0, 999), gl: int(p.gl ?? p.g, 0, 999), b: int(p.b, 0, 99), h: num(p.h, 0, 100, START_MOOD), u: p.u === true, k: int(p.k, 1, 99), l: p.l === true, asked: int(p.asked, 0, 1e7), y: int(p.y, 0, 30, 0) };
  const look = p.q && { skin: int(p.q.skin, 0, 2), hair: int(p.q.hair, 0, 4), ...(/^#[0-9a-f]{6}$/.test(p.q.hairColour) && { hairColour: p.q.hairColour }) };
  return { ...q, x: num(p.x, 0.1, 1e4, clauseFor(q, 2.2)), ...(p.o === true && { o: true }), ...(look && { q: look }) };
}
const readBooks = (b) => Object.fromEntries(Object.keys(BOOKS).filter((k) => Number.isFinite(b?.[k])).map((k) => [k, num(b[k], -1e5, 1e5)]));
/** A cup of a career, or null if it isn't whole. */
function readCup(b, kind) {
  const whole = (v, hi) => Number.isInteger(v) && v >= 0 && v <= hi;
  if (!b || b.k !== kind) return null;
  const d = { k: kind, ...(kind === 'euro' && b.table === true && { table: true }), round: b.round }, { steps, size } = formOf(d), drawn = d.table ? PHASE : 1;
  if (!whole(b.round, steps.length) || !Array.isArray(b.rounds) || b.rounds.length !== Math.max(drawn, Math.min(b.round + 1, steps.length))) return null;
  let left = size; // clubs still in
  for (const [r, ms] of b.rounds.entries()) {
    const played = r < b.round;
    if (!Array.isArray(ms) || ms.length !== left / 2 || !ms.every((m) => m && whole(m.home, CLUBS.length - 1) && whole(m.away, CLUBS.length - 1) && (!played || (whole(m.hg, 99) && whole(m.ag, 99))))) return null;
    const clubs = new Set(ms.flatMap((m) => [m.home, m.away])), all = b.rounds[0].flatMap((m) => [m.home, m.away]);
    if (clubs.size !== left || ![...clubs].every((id) => all.includes(id))) return null;
    if (steps[r] === '2' && !ms.every((m, i) => m.home === b.rounds[r - 1][i].away && m.away === b.rounds[r - 1][i].home)) return null;
    if (played && decides(steps[r]) && ms.some((m, i) => { const [x, y] = total(m, firstLeg({ ...d, rounds: b.rounds }, r, i)); return x === y && !isPens(m.pens); })) return null;
    if (steps[r] === 'T' ? r === PHASE - 1 : decides(steps[r])) left = steps[r] === 'T' ? GO_ON : left / 2;
  }
  return { ...d, rounds: b.rounds.map((ms, r) => ms.map((m) => ({ home: m.home, away: m.away, ...(r < b.round && { hg: m.hg, ag: m.ag, ...(isPens(m.pens) && { pens: [m.pens[0], m.pens[1]] }) }) }))) };
}
/** A career from the browser or a file, copied field by field. Null if it isn't a complete one. */
export function readCareer(d) {
  if (d?.v !== 1 || !Array.isArray(d.l?.rounds?.[0]) || !CLUBS[d.l.club]) return null;
  const at = CLUBS[d.l.club].league, every = CAREER_LEAGUES.includes(at) ? [...LEAGUES[at].clubs, ...LEAGUES[at + 2].clubs] : [], here = [...new Set(d.l.rounds[0].flatMap((m) => [m?.home, m?.away]))].filter((id) => every.includes(id));
  if (![LEAGUES[at]?.clubs.length, LEAGUES[at + 2]?.clubs.length].includes(here.length) || !here.includes(d.l.club)) return null;
  const l = readLeague(d.l, here);
  if (!l) return null;
  const people = (list) => (Array.isArray(list) ? list.map(readPlayer).filter(Boolean).slice(0, 40) : []), squads = {};
  for (const id of every) { const s = people(d.squads?.[id]); if (s.length >= 11) squads[id] = s; else if (LEAGUES[at].clubs.includes(id)) return null; }
  const free = people(d.free), found = (Array.isArray(d.found) ? d.found : []).slice(0, 12).map((p) => { const q = readPlayer(p); return q && { ...q, f: int(p.f, 1, 9) }; }).filter(Boolean);
  const all = [...Object.values(squads).flat(), ...free, ...found], ids = (list) => (Array.isArray(list) ? list.filter(Number.isInteger).slice(0, 11) : []);
  if (new Set(all.map((p) => p.id)).size !== all.length) return null;
  const list = (v) => (Array.isArray(v) ? v : []);
  const c = { v: 1, named: true, seed: int(d.seed, 0, 1e10), n: int(d.n, 1, 1e7, l.season * 100 + l.round), rolls: int(d.rolls, 0, 1e7), ids: Math.max(int(d.ids, 100, 1e9), ...all.map((p) => p.id + 1)), l, squads, free, found, scout: d.scout ? { line: ['GK', 'DEF', 'MID', 'FWD'].includes(d.scout.line) ? d.scout.line : 'all', left: int(d.scout.left, 1, 9) } : null, cup: readCup(d.cup, 'cup'), euro: readCup(d.euro, 'euro'),
    press: Number.isInteger(d.press?.i) && PRESS[d.press.i] ? { i: d.press.i, id: Number.isInteger(d.press.id) ? d.press.id : null } : null, won: [],
    takers: Object.fromEntries(Object.entries(d.takers || {}).filter(([k, v]) => NAMED.includes(k) && Number.isInteger(v))),
    money: num(d.money, -1e4, 1e5, 0), rep: num(d.rep, 62, 99), board: num(d.board, 0, 100, 60), goal: int(d.goal, 1, 20, 17), sacked: d.sacked === true, auto: d.auto !== false, eleven: ids(d.eleven), bench: ids(d.bench),
    offers: list(d.offers).filter((o) => o && squads[l.club].some((p) => p.id === o.id) && Number(o.club) !== l.club && Object.hasOwn(squads, o.club) && Number.isFinite(o.fee)).map((o) => ({ id: o.id, club: Number(o.club), fee: num(o.fee, 0, 1e4), top: num(o.top, 0, 1e5, o.fee), left: int(o.left, 0, 2) })),
    talks: Object.fromEntries(Object.entries(d.talks || {}).filter(([k, t]) => t && all.some((p) => p.id === Number(k)) && ['at', 'ask', 'low', 'w', 'lw', 'y', 'left'].every((f) => Number.isFinite(t[f]) && t[f] >= 0) && (t.fee === null || Number.isFinite(t.fee)))
      .map(([k, t]) => [k, { at: t.at, ask: t.ask, low: t.low, fee: t.fee, w: t.w, lw: t.lw, y: t.y, left: int(t.left, 1, PATIENCE) }])),
    no: Object.fromEntries(Object.entries(d.no || {}).filter(([k, v]) => Number.isInteger(Number(k)) && Number.isInteger(v))), news: list(d.news).slice(0, 30).map((n) => ({ s: int(n?.s, 1, 9999), r: int(n?.r, 0, 99), t: plain(n?.t, 200) })),
    deals: list(d.deals).slice(0, 40).filter((m) => m && POSITIONS.includes(m.p) && [m.from, m.to].every((id) => id === null || Object.hasOwn(squads, id))).map((m) => ({ s: int(m.s, 1, 9999), r: int(m.r, 0, 99), n: plain(m.n, 24), p: m.p, v: int(m.v, 0, 99), from: m.from, to: m.to, fee: num(m.fee, 0, 1e4), clause: m.clause === true })),
    past: list(d.past).slice(-200).map((s) => ({ s: int(s?.s, 1, 9999), place: int(s?.place, 1, 20), div: s?.div === 2 ? 2 : 1, boot: plain(s?.boot, 40), star: plain(s?.star, 30), ours: [s?.ours?.[0] === true, s?.ours?.[1] === true] })), last: d.last ? { income: num(d.last.income, 0, 1e4), wages: num(d.last.wages, 0, 1e4) } : null,
    focus: ['all', 'GK', 'DEF', 'MID', 'FWD'].includes(d.focus) ? d.focus : 'all', ground: int(d.ground, 1, 5), training: int(d.training, 1, 5), youth: int(d.youth, 1, 5), books: { now: readBooks(d.books?.now), before: d.books?.before ? readBooks(d.books.before) : null },
    first: true, level: d.level && Object.hasOwn(PAYS, d.level.difficulty) && Object.hasOwn(PAYS, d.level.keeper) ? { difficulty: d.level.difficulty, keeper: d.level.keeper } : null, run: { n: int(d.run?.n, 0, 99), points: num(d.run?.points, 0, 99), boost: num(d.run?.boost, 0, 198) } };
  if (d.first !== true) { // from before the first team was special: those with the first numbers your club gave out
    const from = 100 + LEAGUES[at].clubs.indexOf(l.club) * PLACES.length;
    for (const p of mine(c)) if (p.id >= from && p.id < from + PLACES.length) Object.assign(p, FIRST_TEAM);
  }
  if (d.named !== true) nameAll(c, LEAGUES[at].clubs);
  ownNames(c, LEAGUES[at].clubs);
  // From before there was a second division, or cups.
  const lacking = every.filter((id) => !squads[id]);
  for (const id of lacking) squads[id] = firstSquad(c, id, false);
  if (!c.cup && lacking.length && !finished(l)) { c.cup = draw(dice(c), 'cup', every); while (!cupDone(c.cup) && l.round > dueAt(c, c.cup)) playTies(c, c.cup, dice(c)); }
  return c;
}
