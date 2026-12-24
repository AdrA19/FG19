// Who plays where. A formation has eleven slots; here everybody gets the one that
// suits them best, so that a winger plays on the wing (or up front) and never in
// front of the defence just because that slot comes eleventh.
import { FORMATIONS, positionName } from './tactics.js';
import { NATURAL, SQUAD_NUMBERS, cageSquad } from './teams.js';

export const lineOf = (pos) => (pos === 'GK' ? 'GK' : /B$/.test(pos) ? 'DEF' : /M$/.test(pos) ? 'MID' : 'FWD');
const CLOSE = { LB: 'RB LM', RB: 'LB RM', LM: 'LW RM', RM: 'RW LM', LW: 'RW LM', RW: 'LW RM', CM: 'CDM CAM', CDM: 'CM', CAM: 'CM' };
/** How much worse someone is thought to be away from their own position. */
export const off = (own, at) => (own === at ? 0 : own === 'GK' || at === 'GK' ? 45 : CLOSE[own]?.split(' ').includes(at) ? 2 : lineOf(own) === lineOf(at) ? 5 : 12);
/** The same for a slot: the left side is no place for a right winger if there is somebody else, but a winger can be the second striker. A defender goes up front last of all. */
const misfit = (own, at) => (at === 'ST' && lineOf(own) === 'FWD' && own !== 'ST' ? 2 : off(own, at) + (['DEFFWD', 'FWDDEF'].includes(lineOf(own) + lineOf(at)) ? 18 : 0));
const nameOf = (slot) => positionName({ role: slot.role, home: slot });

/** One person for each slot, with the smallest total of cost(person, slot). There are at least as many people as slots. Returns the person of each slot. */
function assign(slots, people, cost) { // the Hungarian method
  const u = Array(slots + 1).fill(0), v = Array(people + 1).fill(0), who = Array(people + 1).fill(0), way = Array(people + 1).fill(0);
  for (let i = 1; i <= slots; i++) {
    const least = Array(people + 1).fill(Infinity), done = Array(people + 1).fill(false);
    let j = 0;
    who[0] = i;
    do {
      done[j] = true;
      const row = who[j];
      let step = Infinity, next = 0;
      for (let k = 1; k <= people; k++) {
        if (done[k]) continue;
        const c = cost(k - 1, row - 1) - u[row] - v[k];
        if (c < least[k]) { least[k] = c; way[k] = j; }
        if (least[k] < step) { step = least[k]; next = k; }
      }
      for (let k = 0; k <= people; k++) if (done[k]) { u[who[k]] += step; v[k] -= step; } else least[k] -= step;
      j = next;
    } while (who[j]);
    do { const k = way[j]; who[j] = who[k]; j = k; } while (j);
  }
  const out = [];
  for (let k = 1; k <= people; k++) if (who[k]) out[who[k] - 1] = k - 1;
  return out;
}

const BENCHED = 3; // how far out of position a regular plays before someone from the bench does it instead
/** Someone's cost in a slot. regular: one of the first eleven; same: they have that slot already. */
const price = (own, at, { regular = true, star = false, same = false }) => misfit(own, at) + (regular ? 0 : BENCHED) - (star ? 30 : 0) - (same ? 0.01 : 0) - (own === 'RW' ? 0.02 : 0);

/**
 * Who starts, for each slot of the formation, and who is on the bench: places in
 * the squad, and [position, number]. stars: your 99 players, who always play.
 */
export function startersOf(tactics, cage = false, stars = []) {
  if (cage) return cageSquad(stars);
  const slots = (FORMATIONS[tactics?.formation] || FORMATIONS['4-3-3']).map(nameOf);
  const five = assign(slots.length, NATURAL.length, (s, i) => price(NATURAL[s], slots[i], { regular: s <= 10, star: stars.includes(s), same: s === i }));
  return { five, bench: NATURAL.map((_, s) => s).filter((s) => !five.includes(s)).map((s) => [NATURAL[s], SQUAD_NUMBERS[s]]) };
}

/**
 * The formation has changed: the team's players take the slots that suit them.
 * With `swap(player, one of the bench)`, before the match, people from the bench can come in too.
 */
export function rearrange(team, { swap = null, stars = [] } = {}) {
  const all = FORMATIONS[team.tactics.formation] || FORMATIONS['4-3-3'], out = team.players.filter((p) => p.role !== 'GK'), slots = out.map((p) => p.index).sort((a, b) => a - b), at = slots.map((i) => nameOf(all[i]));
  const regular = (p) => (p.squad > SQUAD_NUMBERS.length ? out.includes(p) : p.squad <= 10), who = [...out, ...(swap ? team.bench.filter((q) => q.natural !== 'GK' && q.hurt !== 'injury') : [])];
  const picked = assign(slots.length, who.length, (k, i) => price(who[k].natural, at[i], { regular: regular(who[k]), star: stars.includes(who[k].squad), same: who[k].index === slots[i] }));
  const place = new Map(picked.map((k, i) => [who[k], slots[i]])), going = out.filter((p) => !place.has(p));
  for (const [q, index] of [...place]) {
    if (out.includes(q)) { q.index = index; continue; }
    const p = going.pop(); // they come on for someone there is no room for
    p.index = index; swap(p, q);
  }
}
