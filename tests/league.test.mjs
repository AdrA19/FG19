// League seasons: fixtures, results, table, scorers and saving.
import assert from 'node:assert/strict';
import { CLUBS, LEAGUES, clash, kits, squadNames } from '../src/sim/teams.js';
import { FORMATIONS, BUILDUP } from '../src/sim/tactics.js';
import { Match } from '../src/sim/match.js';
import { newLeague, playRound, table, fixture, finished, topScorers, isLeague, leaguesToFile, leaguesFromFile, nextSeason, position, missing } from '../src/sim/league.js';

assert.deepEqual(LEAGUES.map((g) => g.clubs.length), [8, 20, 20]);
for (const c of CLUBS) assert(FORMATIONS[c.plan.formation] && BUILDUP[c.plan.buildup], `${c.name} has a bad plan`);
for (const key of ['name', 'short']) assert.equal(new Set(CLUBS.map((c) => c[key])).size, CLUBS.length);
assert.equal(new Set(CLUBS.map((c) => c.ground.name)).size, CLUBS.length, 'every club has its own ground');
CLUBS.forEach((c, i) => assert.equal(c.id, i));
// Nobody has to tell two teams in the same colours apart.
for (const a of CLUBS) for (const b of CLUBS) if (a !== b) { const [h, w] = kits(a, b); assert(!clash(h, w), `${a.name} v ${b.name}: ${h.shirt} ${w.shirt}`); assert(h.id === a.id && w.id === b.id); }

for (const { clubs } of LEAGUES) for (const legs of [1, 2]) for (let seed = 1; seed <= 20; seed++) {
  const N = clubs.length, first = clubs[0]; // a league's clubs are next to each other
  const l = newLeague({ club: clubs[seed % N], legs, seed });
  assert.equal(l.rounds.length, (N - 1) * legs);
  const pairs = {}, homes = Array(N).fill(0);
  assert(l.rounds.flat().every((m) => clubs.includes(m.home) && clubs.includes(m.away)), 'only clubs from this league');
  for (const ms of l.rounds) {
    assert.equal(new Set(ms.flatMap((m) => [m.home, m.away])).size, N, 'every club plays once a round');
    for (const m of ms) { pairs[`${m.home}-${m.away}`] = (pairs[`${m.home}-${m.away}`] || 0) + 1; homes[m.home - first]++; }
  }
  for (let a = 0; a < N; a++) for (let b = 0; b < a; b++) {
    const x = pairs[`${first + a}-${first + b}`] || 0, y = pairs[`${first + b}-${first + a}`] || 0;
    assert(legs === 2 ? x === 1 && y === 1 : x + y === 1, 'each pair meets the right number of times');
  }
  assert(homes.every((h) => Math.abs(h - l.rounds.length / 2) <= 1.5), `uneven home games ${homes}`);
  while (!finished(l)) {
    assert(fixture(l));
    playRound(l);
  }
  const t = table(l), sum = (k) => t.reduce((n, r) => n + r[k], 0);
  assert(t.every((r) => r.p === l.rounds.length && r.w + r.d + r.l === r.p && r.pts === r.w * 3 + r.d));
  assert.equal(sum('gf'), sum('ga'));
  assert.equal(sum('gf'), Object.values(l.goals).reduce((a, b) => a + b, 0), 'every goal has a scorer');
  assert.equal(l.titles, position(l) === 1 ? 1 : 0);
  assert.equal(fixture(l), null);
  const before = JSON.stringify(l); playRound(l); assert.equal(JSON.stringify(l), before, 'nothing after the last round');
  assert(isLeague(JSON.parse(before)), 'survives saving');
}

// Your own result counts as played, home or away, with your scorers.
for (const club of LEAGUES[0].clubs) {
  const l = newLeague({ club, seed: 5 });
  while (!finished(l)) playRound(l, { for: 2, against: 0, scorers: [{ club, index: 9 }, { club, index: 9 }] });
  const top = table(l)[0];
  assert.equal(top.club, club); assert.equal(top.pts, 21); assert.equal(top.gf, 14); assert.equal(top.ga, 0);
  const s = topScorers(l, 50).find((x) => x.club === club);
  assert.equal(s.goals, 14); assert.equal(s.number, 9); assert.equal(s.name, squadNames(club)[9]);
  assert.equal(l.titles, 1);
  const next = nextSeason(l, 9);
  assert(next.season === 2 && next.titles === 1 && next.round === 0 && next.club === club);
}
for (const bad of [null, {}, { v: 1, club: 99 }, { v: 1, club: 0, rounds: [[{ home: 0, away: 99 }]], round: 0, goals: {} }]) assert(!isLeague(bad));

// To a file and back; anything odd in a file stays out of the game.
{
  const mine = {};
  for (const [i, lg] of LEAGUES.entries()) { const l = newLeague({ club: lg.clubs[3], legs: 1 + (i % 2), seed: 11 + i }); for (let n = 0; n < 4; n++) playRound(l); mine[i] = l; }
  assert.deepEqual(leaguesFromFile(leaguesToFile(mine)), mine);
  assert.deepEqual(leaguesFromFile(JSON.stringify(mine[1])), { 1: mine[1] }, 'one league on its own will do');
  const spoil = (change) => { const l = structuredClone(mine[0]); change(l); return leaguesFromFile(JSON.stringify({ seasons: { 0: l } })); };
  for (const change of [(l) => { l.season = '<img src=x>'; }, (l) => { l.rounds[0][0].hg = '<b>1</b>'; }, (l) => { l.rounds.pop(); }, (l) => { l.rounds[2][0].home = l.rounds[2][1].home; }, (l) => { l.round = 99; }, (l) => { l.club = 999; }]) assert.deepEqual(spoil(change), {});
  assert.deepEqual(spoil((l) => { l.extra = 'x'; l.goals['<i>:1'] = 3; }), { 0: mine[0] });
  for (const text of ['', 'hello', '[]', 'null', '{"seasons":7}']) assert.deepEqual(leaguesFromFile(text), {});
}

// Better clubs do better over many seasons.
const pts = LEAGUES[0].clubs.map(() => 0);
for (let seed = 1; seed <= 200; seed++) { const l = newLeague({ club: 0, legs: 2, seed }); while (!finished(l)) playRound(l); for (const r of table(l)) pts[r.club] += r.pts / 200; }
const at = (short) => pts[CLUBS.findIndex((c) => c.short === short)];
assert(at('DSK') > at('NGT') + 3 && at('NGT') > at('SLT') + 3, `ratings should matter: ${pts.map((p) => p.toFixed(1))}`);

// A match knows who scored, under the club's own names.
const m = new Match({ clubs: [CLUBS[5], CLUBS[7]], tactics: [CLUBS[5].plan, CLUBS[7].plan], humanTeam: 0, seed: 3 });
assert.equal(m.teams[0].players.find((p) => p.number === 9).name, squadNames(5)[9]);
m.ball.lastTouch = m.teams[0].players[9]; m.scoreGoal(0);
m.ball.lastTouch = m.teams[0].players[1]; m.scoreGoal(1);
assert.deepEqual(m.goals.map((g) => [g.team, g.index]), [[0, 9], [1, null]]);
console.log('league ok', pts.map((p, i) => `${CLUBS[i].short} ${p.toFixed(1)}`).join(' '));

// Names suit the league, nobody shares a surname in a club, and the injured miss matches.
{
  const last = (l) => new Set(LEAGUES[l].clubs.flatMap((c) => squadNames(c).map((n) => n.slice(3))));
  const [both, british, spanish] = [0, 1, 2].map(last);
  assert.ok(![...british].some((n) => spanish.has(n)), 'no Spanish names in the British league, or the other way round');
  assert.ok([...both].some((n) => british.has(n)) && [...both].some((n) => spanish.has(n)));
  for (const c of CLUBS) assert.equal(new Set(squadNames(c.id).map((n) => n.slice(3))).size, 18);
  const l = newLeague({ club: 9, seed: 4 });
  playRound(l, { for: 1, against: 0, scorers: [], hurt: [9], red: [4] });
  assert.deepEqual([l.out, l.banned], [{ 9: 1 }, { 4: 2 }]);
  assert.deepEqual(leaguesFromFile(leaguesToFile({ 1: l }))[1], l);
  assert.deepEqual(missing(l).map((p) => p.banned), [false, true]);
  playRound(l); assert.deepEqual([l.out, l.banned], [{}, { 4: 1 }]);
  playRound(l); assert.deepEqual([l.out, l.banned], [{}, {}]);
}
