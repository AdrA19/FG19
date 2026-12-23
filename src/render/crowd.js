// How the crowd feels, for every kind of graphics: 0 is sitting down, 1 is
// everybody up and jumping. The shaders of ground.js, blocks.js and cage.js read it.
export const CROWD = { time: { value: 0 }, home: { value: 0 }, away: { value: 0 }, any: { value: 0 }, flares: 0 }; // flares: whose
const joy = [0, 0];
let party = 0; // seconds of smoke left

/** A goal (8 seconds of joy), or something smaller. side: 0 for the home fans, 1 for the guests. */
export function cheer(side, much = 1) {
  joy[side] = Math.max(joy[side], much);
  if (much >= 1) { party = 12; CROWD.flares = side; }
}
/** Smoke from flares: how long it has been burning, or -1. */
export const smoking = () => (party > 0 ? 12 - party : -1);
export function calmDown() { joy[0] = joy[1] = party = 0; }

/** Once a frame. excite: how loud it is, 0 to 1.5: then the home fans are restless. */
export function liven(dt, excite) {
  for (const i of [0, 1]) joy[i] = Math.max(0, joy[i] - dt / 8);
  party = Math.max(0, party - dt);
  const up = (j) => Math.min(1, j * 1.8); // all of them for the first half, then one after the other sits down
  CROWD.time.value = (CROWD.time.value + dt) % 3600;
  CROWD.home.value = Math.max(up(joy[0]), joy[1] > 0.1 ? 0 : excite * 0.14);
  CROWD.away.value = up(joy[1]);
  CROWD.any.value = Math.max(CROWD.home.value, CROWD.away.value);
}
