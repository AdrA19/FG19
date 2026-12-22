// Where the cage stands: the roof of a tower in the middle of the city. Only
// the plan of it, in metres, for both kinds of graphics (cage.js, blocks.js).
export const ROOF = { x: 26, z: 19.5, wall: 1.1 }; // to its edges, and the wall along them
export const STREET = -60;
export const FACADES = ['#b5684f', '#cbb89a', '#8f9aa3', '#d9d2c0', '#a5583f', '#7f8b78'];

/** The city: [x, z, width, depth, how high the top is above (or below) you]. */
export const TOWERS = [];
const TOPS = [-9, 6, -20, 15, -4, -14, 24, -26, 2, 11, -17];
for (let i = -4; i <= 4; i++) for (let j = -4; j <= 3; j++) {
  if (!i && !j) continue; // that's us
  const ring = Math.max(Math.abs(i), Math.abs(j)), k = (i + 4) * 8 + j + 4, top = TOPS[(k * 7) % 11];
  // The ones next door are lower, so you see out over them.
  TOWERS.push([i * 47, j * 41, 24 - (k % 3) * 2, 21 - (k % 4) * 1.5, ring === 1 ? Math.min(top, 3) - 5 : top + (ring - 2) * 9]);
}

// Up here with you, all behind the far side and the corners: nothing may stand before the broadcast camera.
export const HUT = { x: -15, z: -17.3, w: 5.4, h: 3.1, d: 3 }; // the stairs up
export const TANK = { x: 17, z: -17, legs: 3.4, r: 1.7, h: 2.7 }; // the water tower
export const FANS = [[-7, -17.6], [-3.6, -17.6], [6, -17.6], [9.4, -17.6], [-22.5, 17.9], [22.5, 17.9]]; // air conditioning
export const PLANTERS = [[0.8, -18.2], [-24.6, -8], [-24.6, 8], [24.6, -8], [24.6, 8], [-12, 18.2], [0, 18.2], [12, 18.2]];
/** Lines of little lamps round the cage, sagging between their posts: a place for each. */
export function bulbs(halfL, halfW) {
  const posts = [[-halfL - 1, halfW + 1.2], [-halfL - 1, -halfW - 1.2], [0, -halfW - 1.2], [halfL + 1, -halfW - 1.2], [halfL + 1, halfW + 1.2]], out = [];
  posts.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = posts[i], n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.3);
    for (let k = 1; k < n; k++) { const u = k / n; out.push([x0 + (x1 - x0) * u, 7.6 - 4 * u * (1 - u) * 1.3, z0 + (z1 - z0) * u]); }
  });
  return out;
}
