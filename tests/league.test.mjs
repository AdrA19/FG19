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

// The cup: sixteen clubs, four rounds, one winner; out is out, and a level match goes to penalties.
{
  const { newCup, nextCup, isCup, myTie, playCupRound, cupOver, champion, knockedOut } = await import('../src/sim/cup.js');
  let won = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const c = newCup({ club: 7, seed });
    assert.equal(new Set(c.rounds[0].flatMap((m) => [m.home, m.away])).size, 16);
    while (!cupOver(c)) { assert.ok(myTie(c) && isCup(JSON.parse(JSON.stringify(c)))); playCupRound(c); }
    assert.ok(isCup(JSON.parse(JSON.stringify(c))) && c.rounds.length === 4);
    assert.equal(champion(c) === 7, !knockedOut(c)); assert.equal(c.wins, champion(c) === 7 ? 1 : 0);
    won += c.wins;
  }
  assert.ok(won < 20);
  // The 11v11 one stays 11v11 from cup to cup, and has fewer goals.
  const big = newCup({ kind: 'full', club: 3, seed: 9 }), small = newCup({ club: 3, seed: 9 });
  playCupRound(big); playCupRound(small);
  const goals = (q) => q.rounds[0].reduce((sum, m) => sum + m.hg + m.ag, 0);
  assert.ok(isCup(big) && nextCup(big, 2).kind === 'full' && nextCup(small, 2).kind === 'cage' && goals(big) < goals(small));
  const c = newCup({ club: 3, seed: 9 });
  for (let i = 0; i < 4; i++) playCupRound(c, i === 3 ? { for: 1, against: 1, pens: [4, 3] } : { for: 2, against: 1 });
  assert.ok(champion(c) === 3 && c.rounds[3][0].pens && isCup(JSON.parse(JSON.stringify(c))) && nextCup(c, 5).wins === 1 && nextCup(c, 5).number === 2);

  const g = new Match({ arena: 'cage', humanTeam: null, golden: true, halfSeconds: 20, clubs: [CLUBS[1], CLUBS[2]], seed: 6 });
  for (let i = 0; i < 120 * 1800 && g.state !== 'fulltime'; i++) { if (!g.shootout && g.teams[0].score !== g.teams[1].score) g.teams[0].score = g.teams[1].score = 0; g.update(1 / 120); }
  assert.ok(g.state === 'fulltime' && g.teams[0].score === g.teams[1].score && g.pens && g.pens[0] !== g.pens[1], `shoot-out: ${g.state} ${g.pens}`);
  new Match({});
}

// A shot that goes past is a miss, and every goal and miss has its shout.
{
  const { goalShout, missShout, saveShout } = await import('../src/shouts.js');
  const m = new Match({ humanTeam: 0, seed: 3, clubs: [CLUBS[1], CLUBS[2]] }), h = m.human, dir = m.teams[0].attackDir;
  const shoot = (z, y, more = {}) => { m.state = 'play'; m.restart = null; m.ball.owner = null; m.ball.lastTouch = h; m.drainEvents(); m.lastKick = { time: m.time, player: h, kind: 'shot', shot: true, speed: 25, from: 12, ...more }; m.ball.prev.set(dir * 52, y, z); m.ball.pos.set(dir * 53, y, z); m.checkOutOfPlay(); return m.drainEvents(); };
  const wide = shoot(4.2, 1).find((e) => e.type === 'miss'), over = shoot(0, 9).find((e) => e.type === 'miss');
  assert.ok(wide && !wide.over && wide.by < 0.8 && over.over && over.by > 6);
  assert.ok(!shoot(9, 1, { shot: false }).some((e) => e.type === 'miss'), 'a pass out of play is no miss');
  for (const e of [wide, over, { by: 3, over: true }, { by: 3 }]) for (let i = 0; i < 40; i++) assert.match(missShout(e), /^[A-Z ]+[!?]$/); // every one of them comes up
  const goal = shoot(1, 1, { volley: true }).find((e) => e.type === 'goal');
  assert.match(goalShout(m, goal), /VOLLEY/); assert.match(goalShout(m, { team: 1, scorer: goal.scorer }), /VOLLEY/); // the same words for both teams assert.match(goalShout(m, { team: 0, scorer: null }), /^OWN GOAL! /);
  // Whoever concedes kicks off, own goals too; in off the keeper is the shooter's goal.
  const foe = m.teams[1].players[4], into = (end, last, kick) => { m.state = 'play'; m.restart = null; m.ball.owner = null; m.ball.lastTouch = last; m.lastKick = { time: m.time, ...kick }; m.ball.prev.set(end * 52, 1, 0); m.ball.pos.set(end * 53, 1, 0); m.drainEvents(); m.checkOutOfPlay(); return m.drainEvents().find((e) => e.type === 'goal'); };
  const mine = into(-dir, h, { player: h, kind: 'pass' }); assert.ok(mine.own && mine.team === 1 && mine.by === h && m.kickoffTeam === 0);
  const theirs = into(dir, foe, { player: foe, kind: 'clear' }); assert.ok(theirs.own && theirs.team === 0 && m.kickoffTeam === 1);
  // Off anyone after your kick of any kind, or poked in as you run at goal: yours. Kicked in by them, or lost to them first: theirs.
  const gk = m.teams[1].players[0], had = (...steps) => { m.setupKickoff(0); for (const [p, how] of steps) { m.time += 0.5; if (how === 'touch') m.touch(p); else { m.state = 'play'; m.restart = null; m.ball.reset(p.pos.x + 0.3, p.pos.z); m.ball.owner = p; m.update(1 / 120); if (how !== 'has') { m.ball.owner = p; p.stun = 0; m.kick(p, { kind: how, power: 0.6, target: p.pos.clone().set(dir * 52, 0, 0) }); } } } return into(dir, m.ball.lastTouch, m.lastKick).scorer; };
  for (const how of ['shot', 'pass', 'lob', 'has']) for (const off of [gk, foe]) assert.equal(had([h, how], [off, 'touch']), h, `${how} in off ${off.role}`);
  assert.equal(had([h, 'shot'], [foe, 'has']), null); assert.equal(had([h, 'has'], [foe, 'clear']), null);
  assert.match(saveShout(true, 30), /!/);
}

// The other side's keeper has a level of their own.
{
  const side = (o) => new Match({ clubs: [CLUBS[1], CLUBS[2]], seed: 3, ...o }).teams[1].players.map((p) => p.attrs);
  const [weak, strong] = [side({ difficulty: 'pro', keeper: 'amateur' }), side({ difficulty: 'pro', keeper: 'world' })];
  assert.ok(strong[0].keeper > weak[0].keeper + 0.2);
  assert.deepEqual(strong.slice(1), weak.slice(1));
}

// Keepers' legs are really there: a hard low ball at a shin or a trailing leg stops, whatever the gloves do. Between the feet it can go through.
{
  const m = new Match({ humanTeam: 0, seed: 5 }), gk = m.teams[1].players[0], b = m.ball, dir = m.teams[1].attackDir;
  const at = (z, y, dive = false) => {
    for (const p of m.players) if (p !== gk) p.pos.set(-40 * -dir, 0, 30);
    m.state = 'play'; gk.pos.set(-dir * 48, 0, 0); gk.vel.set(0, 0, 0); gk.yaw = dir > 0 ? 0 : Math.PI; gk.stun = 0; gk.dive = 0;
    if (dive) { gk.startDive(0, 0.01, 1.3, 0.3); gk.dive = 0.4; }
    b.reset(gk.pos.x + dir * 0.6, z); b.pos.y = y; b.vel.set(-dir * 25, 0, 0); b.lastTouch = m.teams[0].players[5];
    for (let i = 0; i < 12; i++) { b.step(1 / 120); m.legSave(gk); }
    return b.vel.x * dir > 0;
  };
  assert.ok(at(0.2, 0.2) && at(-0.2, 0.2), 'the legs stop it');
  assert.ok(!at(0, 0.12), 'through the legs');
  assert.ok(!at(1.5, 0.2), 'nowhere near');
  assert.ok(at(-0.4, 0.45, true) || at(0.4, 0.45, true), 'and in a dive');
}
{ // the clock runs in minutes and seconds
  const m = new Match({ halfSeconds: 60 });
  m.clock = 30; assert.equal(m.clockText, '22:30');
  m.clock = 62; m.added = 3; assert.equal(m.clockText, '45:00 +1:30');
  m.half = 2; m.added = null; m.clock = 1; assert.equal(m.clockText, '45:45');
}
{ // slowly during set pieces, not at all before a kick-off, and no half ends in the middle of one
  const m = new Match({ halfSeconds: 60, humanTeam: 0, seed: 3 });
  const second = () => { const was = m.clock; for (let i = 0; i < 120; i++) m.update(1 / 120); return m.clock - was; };
  m.setupKickoff(0); m.stateTime = 0;
  assert.equal(second(), 0, 'kick-off');
  for (const type of ['throw', 'corner', 'goalkick', 'freekick', 'penalty']) {
    m.state = 'play'; m.clock = 5; m.award(type, 0, m.human.pos.clone().set(20, 0, 10));
    const d = second();
    assert.ok(Math.abs(d - 0.1) < 0.01, `${type}: ${d}`);
  }
  m.clock = 1000; m.added = 1; second();
  assert.ok(m.state === 'dead' || m.state === 'restart', `the penalty is still to be taken: ${m.state}`);
}
