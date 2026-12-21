import { ROLE } from './player.js';

// Formation slots in metres for a team attacking toward +x, with the ball at
// the centre spot. The AI shifts these with the ball.
export const FORMATION_433 = [
  { role: ROLE.GK, x: -50, z: 0, n: 1 },
  { role: ROLE.DEF, x: -31, z: -21, n: 2 },
  { role: ROLE.DEF, x: -34, z: -7, n: 4 },
  { role: ROLE.DEF, x: -34, z: 7, n: 5 },
  { role: ROLE.DEF, x: -31, z: 21, n: 3 },
  { role: ROLE.MID, x: -16, z: -13, n: 8 },
  { role: ROLE.MID, x: -20, z: 0, n: 6 },
  { role: ROLE.MID, x: -16, z: 13, n: 10 },
  { role: ROLE.FWD, x: 2, z: -20, n: 7 },
  { role: ROLE.FWD, x: 6, z: 0, n: 9 },
  { role: ROLE.FWD, x: 2, z: 20, n: 11 },
];

// Fictional clubs.
export const CLUBS = [
  { name: 'Harbor City', short: 'HBC', shirt: '#1f5fd6', shorts: '#ffffff', socks: '#1f5fd6', gk: '#2dd36f', trim: '#ffffff' },
  { name: 'Redwood Utd', short: 'RWU', shirt: '#d62b2b', shorts: '#1b1b1b', socks: '#d62b2b', gk: '#f5c518', trim: '#ffffff' },
  { name: 'Northgate', short: 'NGT', shirt: '#f2f2f2', shorts: '#13254d', socks: '#f2f2f2', gk: '#ff7a1a', trim: '#13254d' },
  { name: 'Volta FC', short: 'VLT', shirt: '#ffd21f', shorts: '#0d3d2a', socks: '#ffd21f', gk: '#9b5cff', trim: '#0d3d2a' },
  { name: 'Ironvale', short: 'IRV', shirt: '#6b2fa3', shorts: '#6b2fa3', socks: '#ffffff', gk: '#00c2c7', trim: '#ffffff' },
];

const FIRST = ['Alex', 'Rui', 'Tomas', 'Kai', 'Milo', 'Jonah', 'Leo', 'Sami', 'Nico', 'Theo', 'Ivan', 'Omar', 'Luca', 'Ezra', 'Dani', 'Femi', 'Hugo', 'Matej', 'Aris', 'Jude', 'Koa', 'Ilan'];
const LAST = ['Varga', 'Okoro', 'Lindqvist', 'Moreau', 'Tanaka', 'Silva', 'Brandt', 'Kowal', 'Adeyemi', 'Rossi', 'Novak', 'Haddad', 'Quinn', 'Petrov', 'Castillo', 'Mensah', 'Dahl', 'Ferreira', 'Kaya', 'Walsh', 'Ibsen', 'Duarte'];

export function makeName(rng) {
  return `${FIRST[Math.floor(rng() * FIRST.length)][0]}. ${LAST[Math.floor(rng() * LAST.length)]}`;
}

// Base attributes per role, then jittered.
export function makeAttrs(role, rng, quality = 0.8) {
  const j = (v) => Math.max(0.3, Math.min(0.99, v * quality / 0.8 + (rng() - 0.5) * 0.12));
  switch (role) {
    case ROLE.GK: return { pace: j(0.6), shot: j(0.4), pass: j(0.6), dribble: j(0.4), defend: j(0.4), keeper: j(0.85) };
    case ROLE.DEF: return { pace: j(0.75), shot: j(0.5), pass: j(0.7), dribble: j(0.6), defend: j(0.85), keeper: 0.1 };
    case ROLE.MID: return { pace: j(0.78), shot: j(0.72), pass: j(0.86), dribble: j(0.8), defend: j(0.7), keeper: 0.1 };
    default: return { pace: j(0.88), shot: j(0.86), pass: j(0.75), dribble: j(0.85), defend: j(0.45), keeper: 0.1 };
  }
}
