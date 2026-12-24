// The cups: sixteen clubs, lose once and you're out. Those who lose a semi-final
// play each other for third place, in the last round beside the final. `kind` 'cage' is the Rooftop
// Cup, 5v5 in the cage; 'full' the FG Cup, 11v11. Plain data like a league, so it
// can be saved as JSON.
import { CLUBS, isCasual } from './teams.js';
import { makeRng } from './vec.js';
import { shootOut, through, isPens } from './shootout.js';

export const ROUNDS = ['Round of 16', 'Quarter-finals', 'Semi-finals', 'Final'];
const SIZE = 16;

function seeded(seed) { const rng = makeRng(seed); for (let i = 0; i < 8; i++) rng(); return rng; }
const pairs = (clubs) => Array.from({ length: clubs.length / 2 }, (_, i) => ({ home: clubs[i * 2], away: clubs[i * 2 + 1] }));

/** You and fifteen others from any league, drawn out of a hat. */
export function newCup({ kind = 'cage', club, seed = 1, wins = 0, number = 1 }) {
  const rng = seeded(seed);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const others = shuffle(CLUBS.map((c) => c.id).filter((i) => i !== club && isCasual(i))).slice(0, SIZE - 1);
  return { v: 1, kind, club, seed, wins, number, round: 0, rounds: [pairs(shuffle([club, ...others]))] };
}

/** Is this really a saved cup? */
export const isCup = (c) => !!c && c.v === 1 && !!CLUBS[c.club] && Array.isArray(c.rounds) && c.round >= 0 && c.round <= ROUNDS.length && c.rounds.length === Math.min(c.round + 1, ROUNDS.length)
  && c.rounds.every((ms, r) => Array.isArray(ms) && (ms.length === SIZE / 2 ** (r + 1) || (r === 3 && ms.length === 2)) && ms.every((m) => m && CLUBS[m.home] && CLUBS[m.away] && (r >= c.round || (m.hg >= 0 && m.ag >= 0 && (m.hg !== m.ag || isPens(m.pens))))));

export const winner = (m) => through(m);
const loser = (m) => (winner(m) === m.home ? m.away : m.home);
const plays = (m, club) => m.home === club || m.away === club;
export const cupOver = (c) => c.round >= ROUNDS.length;
export const champion = (c) => (cupOver(c) ? winner(c.rounds.at(-1)[0]) : null);
/** Your next match, or null once you're out (or have won it). */
export const myTie = (c) => (cupOver(c) ? null : c.rounds[c.round].find((m) => plays(m, c.club)) || null);
/** The match that put you out: { round, match }. */
export function knockedOut(c) {
  const round = c.rounds.findIndex((ms, r) => r < c.round && ms.some((m) => plays(m, c.club) && winner(m) !== c.club));
  return round < 0 ? null : { round, match: c.rounds[round].find((m) => plays(m, c.club)) };
}

/** The match for third place, once it is known who is in it. Cups from before there was one have none. */
export const thirdTie = (c) => c.rounds[3]?.[1] || null;
/** Where you finished, 1 to 4; null before the end, or if you went out earlier. */
export function cupPlace(c) {
  if (!cupOver(c)) return null;
  const at = c.rounds[3].findIndex((m) => plays(m, c.club));
  return at < 0 ? null : at * 2 + (winner(c.rounds[3][at]) === c.club ? 1 : 2);
}

/**
 * Finish the round. mine: { for, against, pens } from your match, pens: [yours, theirs]
 * if it was level; without it that one is worked out too. Once you're out the rest is played to the end.
 */
export function playCupRound(c, mine = null) {
  if (cupOver(c)) return;
  const rng = seeded(c.seed + (c.round + 1) * 15485863), my = myTie(c);
  const usual = c.kind === 'full' ? 1.4 : 3; // goals a side
  const goals = (mean) => { let k = 0; for (let p = rng(), limit = Math.exp(-mean); p > limit; p *= rng()) k++; return k; };
  for (const m of c.rounds[c.round]) {
    if (mine && m === my) {
      const home = m.home === c.club;
      m.hg = home ? mine.for : mine.against; m.ag = home ? mine.against : mine.for;
      if (m.hg === m.ag) m.pens = !isPens(mine.pens) ? shootOut(rng) : home ? [...mine.pens] : [...mine.pens].reverse();
      continue;
    }
    const gap = (CLUBS[m.home].rating - CLUBS[m.away].rating) * 0.05;
    m.hg = goals(usual * Math.exp(gap)); m.ag = goals(usual * Math.exp(-gap));
    if (m.hg === m.ag) m.pens = shootOut(rng, gap);
  }
  const on = c.rounds[c.round].map(winner), out = c.round === 2 ? c.rounds[2].map(loser) : [];
  c.round++;
  if (!cupOver(c)) { c.rounds.push(pairs([...on, ...out])); if (!myTie(c)) playCupRound(c); } else if (champion(c) === c.club) c.wins++;
}

/** Same club, a new draw. */
export const nextCup = (c, seed) => newCup({ kind: c.kind, club: c.club, seed, wins: c.wins, number: c.number + 1 });
