// What is shouted, big across the screen, for a goal, a miss or a save: the
// commentator's words, the same whichever team it is.
import { fun } from './fun.js';
import { SHOUTS } from './memeLines.js';
import { GOAL_W, GOAL_H, SHOOT_SCALE } from './sim/constants.js';

const said = [];
/** One of these, but not one of the last few. silly: which of the others, with the meme sounds on. */
export function pick(usual, silly) {
  const list = fun.on && silly && Math.random() < 0.8 ? SHOUTS[silly] : usual;
  const fresh = list.filter((t) => !said.includes(t)), text = (fresh.length ? fresh : list)[Math.floor(Math.random() * (fresh.length || list.length))];
  said.push(text); if (said.length > 4) said.shift();
  return text;
}

/** A goal, just now: `team` scored, by `scorer` (null: an own goal). */
export function goalShout(match, { team, scorer }) {
  const short = match.teams[team].club.short;
  if (!scorer) return pick([`OWN GOAL! ${short} SCORE`], 'own');
  const us = match.teams[team].score, them = match.teams[1 - team].score;
  const k = match.lastKick, own = k.player === scorer ? k : null, { y, z } = match.ball.pos;
  if (scorer.goals === 3) return pick(['HAT-TRICK!'], 'hattrick');
  if (own?.set === 'penalty') return pick(['FROM THE SPOT!', 'PENALTY SCORED!'], 'penalty');
  if (own?.set === 'freekick') return pick(['WHAT A FREE KICK!', 'STRAIGHT IN!'], 'freekick');
  if (own?.volley) return pick(['WHAT A VOLLEY!', 'VOLLEYED IN!', 'ON THE VOLLEY!'], 'volley');
  if (own?.kind === 'header') return pick(['WHAT A HEADER!', 'HEADED IN!'], 'header');
  if (own?.from > 23 * SHOOT_SCALE) return pick(['WHAT A STRIKE!', 'FROM DISTANCE!', 'SCREAMER!'], 'far');
  if (y > GOAL_H * 0.65 && Math.abs(z) > GOAL_W * 0.28) return pick(['TOP CORNER!', 'TOP BINS!'], 'corner');
  if (us === them) return pick([`${short} LEVEL IT!`, 'EQUALISER!']);
  return pick([`GOAL FOR ${short}!`, `${short} SCORE!`, 'GOLAZO!', 'BACK OF THE NET!', 'WHAT A FINISH!'], 'goal');
}

/** A shot that went `by` metres past the post, or `over` the bar. */
export function missShout({ by, over }) {
  if (by < 0.8) return over ? pick(['JUST OVER!', 'SO CLOSE!'], 'close') : pick(['JUST WIDE!', 'SO CLOSE!', 'INCHES AWAY!'], 'close');
  if (by > 6) return pick(['WAY OFF!', 'INTO THE STANDS!', 'WHAT WAS THAT?'], 'far_off');
  return over ? pick(['OVER THE BAR!', 'TOO HIGH!'], 'wide') : pick(['WIDE!', 'OFF TARGET!', 'MISSED!'], 'wide');
}

export const saveShout = (caught, speed) => (speed > 24 ? pick(['WHAT A SAVE!', 'SUPER SAVE!', 'DENIED!'], 'save') : caught ? pick(['SAVED', 'HELD'], 'held') : pick(['PARRIED', 'KEPT OUT!'], 'save'));
