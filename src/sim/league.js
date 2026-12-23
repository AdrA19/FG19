// A league season: fixtures, results, table and top scorers. Plain data, so it
// can be saved as JSON; you play your match and the rest are worked out here.
import { CLUBS, LEAGUES, SQUAD_NUMBERS, squadNames, squadNumbers } from './teams.js';
import { makeRng } from './vec.js';

// How often each position scores when a match is worked out (squad order, the first eleven).
const SCORER_WEIGHT = [0, 0.3, 0.5, 0.5, 0.3, 1.2, 0.8, 2, 3, 5, 3];

const INJURED = 1, BANNED = 2; // matches missed

/** The club decides which league it is, unless you say who is in it. legs: 1 = play everyone once, 2 = home and away. */
export function newLeague({ club, legs = 1, seed = 1, season = 1, titles = 0, clubs = LEAGUES[CLUBS[club].league].clubs }) {
  const rng = makeRng(seed);
  for (let i = 0; i < 8; i++) rng();
  const order = [...clubs];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  // Circle method: the first club stays put while the others rotate round it.
  const n = order.length, rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const ring = [order[0], ...order.slice(1).map((_, i, a) => a[(i + r) % a.length])];
    rounds.push(Array.from({ length: n / 2 }, (_, i) => {
      const a = ring[i], b = ring[n - 1 - i];
      return (i ? i : r) % 2 ? { home: b, away: a } : { home: a, away: b };
    }));
  }
  if (legs === 2) rounds.push(...rounds.map((ms) => ms.map((m) => ({ home: m.away, away: m.home }))));
  return { v: 1, club, legs, seed, season, titles, round: 0, rounds, goals: {}, out: {}, banned: {} };
}

/** Is this really a saved league (and not something older or broken)? */
export const isLeague = (l) => !!l && l.v === 1 && !!CLUBS[l.club] && Array.isArray(l.rounds) && l.rounds.length > 0
  && l.round >= 0 && l.round <= l.rounds.length && !!l.goals
  && l.rounds.every((ms) => Array.isArray(ms) && ms.every((m) => m && CLUBS[m.home] && CLUBS[m.away]));

const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
/**
 * A league read from a file, copied field by field so that nothing else in the
 * file gets into the game. Null if it isn't a complete, sensible season.
 * among: the clubs in it, if not those of the club's own league.
 */
export function readLeague(l, among = null) {
  if (!l || typeof l !== 'object' || l.v !== 1 || !whole(l.club, 0, CLUBS.length - 1) || !Array.isArray(l.rounds)) return null;
  const clubs = among || LEAGUES[CLUBS[l.club].league].clubs, legs = l.legs === 2 ? 2 : 1;
  if (l.rounds.length !== (clubs.length - 1) * legs || !whole(l.round, 0, l.rounds.length) || !whole(l.season, 1, 9999) || !whole(l.titles, 0, 9999) || !whole(l.seed, 0, 1e10)) return null;
  const rounds = [];
  for (const [i, ms] of l.rounds.entries()) {
    if (!Array.isArray(ms) || ms.length !== clubs.length / 2) return null;
    if (new Set(ms.flatMap((m) => [m?.home, m?.away]).filter((c) => clubs.includes(c))).size !== clubs.length) return null; // everyone plays once
    if (i < l.round && !ms.every((m) => whole(m.hg, 0, 99) && whole(m.ag, 0, 99))) return null;
    rounds.push(ms.map((m) => (i < l.round ? { home: m.home, away: m.away, hg: m.hg, ag: m.ag } : { home: m.home, away: m.away })));
  }
  const goals = {};
  for (const [key, n] of Object.entries(l.goals || {})) {
    const [club, index, more] = key.split(':').map(Number);
    if (more === undefined && clubs.includes(club) && whole(index, 0, SQUAD_NUMBERS.length - 1) && whole(n, 1, 9999)) goals[`${club}:${index}`] = n;
  }
  // Your injured and suspended: place in the squad, and for how many matches.
  const missing = (list) => Object.fromEntries(Object.entries(list || {}).filter(([i, n]) => whole(Number(i), 0, SQUAD_NUMBERS.length - 1) && whole(n, 1, 9)).map(([i, n]) => [Number(i), n]));
  return { v: 1, club: l.club, legs, seed: l.seed, season: l.season, titles: l.titles, round: l.round, rounds, goals, out: missing(l.out), banned: missing(l.banned) };
}
/** Everything worth keeping, as text for a file. `seasons` is by place in LEAGUES. */
export const leaguesToFile = (seasons) => JSON.stringify({ game: 'FG 19', kind: 'leagues', v: 1, saved: new Date().toISOString(), seasons }, null, 1);
/** The seasons in such a file, by place in LEAGUES; empty if there are none. */
export function leaguesFromFile(text) {
  let data;
  try { data = JSON.parse(text); } catch { return {}; }
  const out = {};
  for (const l of Object.values(data?.seasons || { one: data })) { const ok = readLeague(l); if (ok) out[CLUBS[ok.club].league] = ok; }
  return out;
}

export const finished = (l) => l.round >= l.rounds.length;
/** Your match in a round (the next one by default). */
export const fixture = (l, round = l.round) => l.rounds[round]?.find((m) => m.home === l.club || m.away === l.club) || null;

export function table(l) {
  const rows = l.rounds[0].flatMap((m) => [m.home, m.away]).map((club) => ({ club, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: [] }));
  for (const ms of l.rounds.slice(0, l.round)) {
    for (const m of ms) {
      for (const [me, f, a] of [[m.home, m.hg, m.ag], [m.away, m.ag, m.hg]]) {
        const r = rows.find((x) => x.club === me), res = f > a ? 'w' : f < a ? 'l' : 'd';
        r.p++; r[res]++; r.gf += f; r.ga += a; r.gd = r.gf - r.ga;
        r.pts += res === 'w' ? 3 : res === 'd' ? 1 : 0;
        r.form.push(res);
      }
    }
  }
  return rows.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || CLUBS[a.club].name.localeCompare(CLUBS[b.club].name));
}
export const position = (l, club = l.club) => table(l).findIndex((r) => r.club === club) + 1;

/** Your players who miss the next match: { name, matches, banned }. */
export const missing = (l) => ['out', 'banned'].flatMap((key) => Object.entries(l[key] || {}).map(([i, matches]) => ({ name: squadNames(l.club)[i], matches, banned: key === 'banned' })));

export function topScorers(l, n = 5) {
  return Object.entries(l.goals).map(([key, goals]) => {
    const [club, i] = key.split(':').map(Number);
    return { club, goals, number: squadNumbers(club)[i], name: squadNames(club)[i] };
  }).sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name)).slice(0, n);
}

function goalsFor(rng, mean) { // Poisson
  let k = 0;
  for (let p = rng(), limit = Math.exp(-mean); p > limit; p *= rng()) k++;
  return k;
}

/**
 * Finish the current round. `mine` is your result, { for, against, scorers }
 * with scorers as { club, index } and who got hurt or sent off (places in the squad); leave it out to have your match worked out too.
 */
export function playRound(l, mine = null) {
  if (finished(l)) return;
  const rng = makeRng(l.seed + (l.round + 1) * 104729);
  for (let i = 0; i < 8; i++) rng();
  const credit = (club, index) => { const k = `${club}:${index}`; l.goals[k] = (l.goals[k] || 0) + 1; };
  const total = SCORER_WEIGHT.reduce((a, b) => a + b);
  const anyone = () => { let x = rng() * total; return SCORER_WEIGHT.findIndex((w) => (x -= w) < 0); };
  const my = fixture(l);
  for (const m of l.rounds[l.round]) {
    if (mine && m === my) {
      const home = m.home === l.club;
      m.hg = home ? mine.for : mine.against; m.ag = home ? mine.against : mine.for;
      for (const s of mine.scorers) credit(s.club, s.index);
      continue;
    }
    const gap = (CLUBS[m.home].rating - CLUBS[m.away].rating) * 0.05;
    m.hg = goalsFor(rng, 1.45 * Math.exp(gap)); m.ag = goalsFor(rng, 1.15 * Math.exp(-gap));
    for (let i = 0; i < m.hg; i++) credit(m.home, anyone());
    for (let i = 0; i < m.ag; i++) credit(m.away, anyone());
  }
  for (const [key, more, matches] of [['out', mine?.hurt, INJURED], ['banned', mine?.red, BANNED]]) {
    l[key] = Object.fromEntries([...Object.entries(l[key] || {}).filter(([, n]) => n > 1).map(([i, n]) => [i, n - 1]), ...(more || []).map((i) => [i, matches])]);
  }
  l.round++;
  if (finished(l) && position(l) === 1) l.titles++;
}

/** Same club, new fixtures. */
export const nextSeason = (l, seed, legs = l.legs) => newLeague({ club: l.club, legs, seed, season: l.season + 1, titles: l.titles });
