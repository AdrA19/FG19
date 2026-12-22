// What is shouted, big across the screen, for a goal, a miss or a save.
import { GOAL_W, GOAL_H, SHOOT_SCALE } from './sim/constants.js';

const said = [];
/** One of these, but not one of the last few. */
function pick(list) {
  const fresh = list.filter((t) => !said.includes(t)), text = (fresh.length ? fresh : list)[Math.floor(Math.random() * (fresh.length || list.length))];
  said.push(text); if (said.length > 4) said.shift();
  return text;
}

/** A goal, just now: `team` scored, by `scorer` (null: an own goal). */
export function goalShout(match, { team, scorer }) {
  const short = match.teams[team].club.short;
  if (!scorer) return `OWN GOAL! ${short} SCORE`;
  const us = match.teams[team].score, them = match.teams[1 - team].score;
  const k = match.lastKick, own = k.player === scorer ? k : null, { y, z } = match.ball.pos;
  if (scorer.goals === 3) return 'HAT-TRICK!';
  if (team !== 0) return us === them ? `${short} LEVEL IT` : pick([`${short} SCORE`, `GOAL FOR ${short}`, 'OH NO!']);
  if (match.golden) return 'GOLDEN GOAL!';
  if (own?.set === 'penalty') return pick(['FROM THE SPOT!', 'PENALTY SCORED!']);
  if (own?.set === 'freekick') return pick(['WHAT A FREE KICK!', 'STRAIGHT IN!']);
  if (own?.volley) return pick(['WHAT A VOLLEY!', 'VOLLEYED IN!', 'ON THE VOLLEY!']);
  if (own?.kind === 'header') return pick(['WHAT A HEADER!', 'HEADED IN!']);
  if (own?.from > 23 * SHOOT_SCALE) return pick(['WHAT A STRIKE!', 'FROM DISTANCE!', 'SCREAMER!']);
  if (y > GOAL_H * 0.65 && Math.abs(z) > GOAL_W * 0.28) return pick(['TOP CORNER!', 'TOP BINS!']);
  if (us === them) return pick(['LEVEL!', 'EQUALISER!']);
  return pick(['GOAL!', 'GOLAZO!', 'GET IN!', 'BACK OF THE NET!', 'WHAT A FINISH!']);
}

/** A shot that went `by` metres past the post, or `over` the bar. */
export function missShout({ by, over }) {
  if (by < 0.8) return over ? pick(['JUST OVER!', 'SO CLOSE!']) : pick(['JUST WIDE!', 'SO CLOSE!', 'INCHES AWAY!']);
  if (by > 6) return pick(['WAY OFF!', 'INTO THE STANDS!', 'WHAT WAS THAT?']);
  return over ? pick(['OVER THE BAR!', 'TOO HIGH!']) : pick(['WIDE!', 'OFF TARGET!', 'MISSED!']);
}

export const saveShout = (caught, speed) => (speed > 24 ? pick(['WHAT A SAVE!', 'SUPER SAVE!', 'DENIED!']) : caught ? pick(['SAVED', 'GOT IT']) : pick(['PARRIED', 'KEPT OUT!']));
