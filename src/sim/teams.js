import { makeRng } from './vec.js';
import { ROLE } from './player.js';

// Fictional clubs. `rating` (80 is average) shifts how good their players are;
// `plan` is how they line up when the computer runs them.
export const CLUBS = [
  { name: 'Harbor City', pattern: 'sash', short: 'HBC', shirt: '#1f5fd6', shorts: '#ffffff', socks: '#1f5fd6', gk: '#2dd36f', trim: '#ffffff', rating: 82, plan: { formation: '4-3-3', buildup: 'balanced', press: 1 } },
  { name: 'Redwood Utd', pattern: 'plain', short: 'RWU', shirt: '#d62b2b', shorts: '#1b1b1b', socks: '#d62b2b', gk: '#f5c518', trim: '#ffffff', rating: 84, plan: { formation: '4-2-3-1', buildup: 'possession', press: 2 } },
  { name: 'Northgate', pattern: 'hoops', short: 'NGT', shirt: '#f2f2f2', shorts: '#13254d', socks: '#f2f2f2', gk: '#ff7a1a', trim: '#13254d', rating: 80, plan: { formation: '4-4-2', buildup: 'direct', press: 1 } },
  { name: 'Coastline Rovers', pattern: 'half', short: 'CLR', shirt: '#ffd21f', shorts: '#0d3d2a', socks: '#ffd21f', gk: '#9b5cff', trim: '#0d3d2a', rating: 78, plan: { formation: '3-5-2', buildup: 'counter', press: 1 } },
  { name: 'Ironvale', pattern: 'stripes', short: 'IRV', shirt: '#6b2fa3', shorts: '#6b2fa3', socks: '#ffffff', gk: '#00c2c7', trim: '#ffffff', rating: 81, plan: { formation: '5-3-2', buildup: 'counter', press: 0 } },
  { name: 'Duskford', pattern: 'stripes', short: 'DSK', shirt: '#22252b', shorts: '#22252b', socks: '#22252b', gk: '#ff5fa2', trim: '#c9a227', rating: 86, plan: { formation: '4-3-3', buildup: 'possession', press: 2 } },
  { name: 'Emberley Town', pattern: 'sash', short: 'EMB', shirt: '#f07818', shorts: '#2b2320', socks: '#f07818', gk: '#7fd0ff', trim: '#2b2320', rating: 76, plan: { formation: '4-4-2', buildup: 'direct', press: 2 } },
  { name: 'Saltmere', pattern: 'hoops', short: 'SLT', shirt: '#f59ac0', shorts: '#2a2f5b', socks: '#f59ac0', gk: '#d7f25c', trim: '#2a2f5b', rating: 74, plan: { formation: '5-3-2', buildup: 'direct', press: 0 } },
];

export const SHIRT_NUMBERS = [1, 2, 4, 5, 3, 8, 6, 10, 7, 9, 11];

const FIRST = ['Alex', 'Rui', 'Tomas', 'Kai', 'Milo', 'Jonah', 'Leo', 'Sami', 'Nico', 'Theo', 'Ivan', 'Omar', 'Luca', 'Ezra', 'Dani', 'Femi', 'Hugo', 'Matej', 'Aris', 'Jude', 'Koa', 'Ilan'];
const LAST = ['Varga', 'Okoro', 'Lindqvist', 'Moreau', 'Tanaka', 'Silva', 'Brandt', 'Kowal', 'Adeyemi', 'Rossi', 'Novak', 'Haddad', 'Quinn', 'Petrov', 'Castillo', 'Mensah', 'Dahl', 'Ferreira', 'Kaya', 'Walsh', 'Ibsen', 'Duarte'];

export function makeName(rng) {
  return `${FIRST[Math.floor(rng() * FIRST.length)][0]}. ${LAST[Math.floor(rng() * LAST.length)]}`;
}

/** A club's eleven names, in SHIRT_NUMBERS order: the same players every match. */
export function squadNames(clubIndex) {
  const rng = makeRng((clubIndex + 1) * 7919);
  for (let i = 0; i < 8; i++) rng(); // small seeds start off alike
  const names = new Set();
  while (names.size < SHIRT_NUMBERS.length) names.add(makeName(rng));
  return [...names];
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
