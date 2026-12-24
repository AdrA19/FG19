// What the papers write about the league between two rounds. Worked out from the
// table and the results each time, so nothing of it is saved.
import { CLUBS } from './teams.js';
import { finished, table } from './league.js';
import { careerScorers, inLeague, squadOf, strength } from './career.js';

const nameOf = (club) => CLUBS[club].name;
/** How many of the last matches in a row are one of `kinds`. */
const run = (form, kinds) => { let n = 0; while (n < form.length && kinds.includes(form[form.length - 1 - n])) n++; return n; };
/** The longest such run in the league, of at least `least`: [row, how long]. */
const longest = (rows, kinds, least) => rows.map((r) => [r, run(r.form, kinds)]).filter(([, n]) => n >= least).sort((a, b) => b[1] - a[1])[0];

/** The headlines now, the biggest first. */
export function headlines(c, most = 5) {
  const { l } = c, us = l.club, rows = table(l), [one, two] = rows, out = [];
  if (!l.round) {
    const [best, next] = inLeague(c).map((club) => [club, strength(squadOf(c, club))]).sort((a, b) => b[1] - a[1]);
    return [`${nameOf(best[0])} are the favourites this season, just ahead of ${nameOf(next[0])}.`,
      `Round 1 begins: ${l.rounds[0].slice(0, 2).map((m) => `${nameOf(m.home)} v ${nameOf(m.away)}`).join(', ')} and ${l.rounds[0].length - 2} more.`];
  }
  const gap = one.pts - two.pts;
  if (finished(l)) out.push(`${nameOf(one.club)} are the champions with ${one.pts} points.`);
  else out.push(gap ? `${nameOf(one.club)} lead by ${gap} point${gap > 1 ? 's' : ''} from ${nameOf(two.club)}.` : `${nameOf(one.club)} and ${nameOf(two.club)} are level on ${one.pts} points at the top.`);
  const big = l.rounds[l.round - 1].map((m) => ({ m, by: Math.abs(m.hg - m.ag) })).sort((a, b) => b.by - a.by || b.m.hg + b.m.ag - a.m.hg - a.m.ag)[0];
  if (big.by > 1) {
    const { m } = big, home = m.hg > m.ag;
    out.push(`${nameOf(home ? m.home : m.away)} beat ${nameOf(home ? m.away : m.home)} ${Math.max(m.hg, m.ag)}-${Math.min(m.hg, m.ag)}, the biggest win of the round.`);
  }
  const hot = longest(rows, ['w'], 3), cold = longest(rows, ['l', 'd'], 4), safe = longest(rows, ['w', 'd'], 6), [top] = careerScorers(c, 1);
  if (hot) out.push(`${nameOf(hot[0].club)} have won ${hot[1]} in a row${hot[0].club === us ? '. What a run!' : '.'}`);
  if (cold) out.push(`${nameOf(cold[0].club)} haven’t won for ${cold[1]} matches.`);
  if (top) out.push(`${top.name} of ${nameOf(top.club)} has the most goals: ${top.goals}.`);
  if (safe && safe[0].club !== hot?.[0].club) out.push(`${nameOf(safe[0].club)} are unbeaten in ${safe[1]}.`);
  const leaky = [...rows].sort((a, b) => b.ga - a.ga)[0];
  if (l.round > 2) out.push(`${nameOf(leaky.club)} have let in ${leaky.ga} goals, more than anyone.`);
  return out.slice(0, most);
}
