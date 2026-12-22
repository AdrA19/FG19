import { makeRng } from './vec.js';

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
/** Who sits on the bench: position and number. */
export const BENCH = [['GK', 12], ['CB', 13], ['LB', 14], ['CDM', 15], ['CM', 16], ['RW', 17], ['ST', 18]];
export const CAGE_BENCH = [['CB', 13], ['CM', 16], ['ST', 18]];
export const SQUAD_NUMBERS = [...SHIRT_NUMBERS, ...BENCH.map(([, n]) => n)];

const FIRST = ['Alex', 'Rui', 'Tomas', 'Kai', 'Milo', 'Jonah', 'Leo', 'Sami', 'Nico', 'Theo', 'Ivan', 'Omar', 'Luca', 'Ezra', 'Dani', 'Femi', 'Hugo', 'Matej', 'Aris', 'Jude', 'Koa', 'Ilan'];
const LAST = ['Varga', 'Okoro', 'Lindqvist', 'Moreau', 'Tanaka', 'Silva', 'Brandt', 'Kowal', 'Adeyemi', 'Rossi', 'Novak', 'Haddad', 'Quinn', 'Petrov', 'Castillo', 'Mensah', 'Dahl', 'Ferreira', 'Kaya', 'Walsh', 'Ibsen', 'Duarte'];

export function makeName(rng) {
  return `${FIRST[Math.floor(rng() * FIRST.length)][0]}. ${LAST[Math.floor(rng() * LAST.length)]}`;
}

/** A club's names, in SQUAD_NUMBERS order (the first eleven start): the same players every match. */
export function squadNames(clubIndex) {
  const rng = makeRng((clubIndex + 1) * 7919);
  for (let i = 0; i < 8; i++) rng(); // small seeds start off alike
  const names = new Set();
  while (names.size < SQUAD_NUMBERS.length) names.add(makeName(rng));
  return [...names];
}

// What each position is good at (0..1), before the club's level and a little
// luck. Midfielders do a bit of everything; the rest are specialists.
const wide = { back: [0.84, 0.52, 0.74, 0.68, 0.82], mid: [0.85, 0.74, 0.82, 0.84, 0.64], wing: [0.92, 0.8, 0.77, 0.89, 0.42] };
const SKILLS = { //  pace, shot, pass, dribble, defend
  GK: [0.6, 0.4, 0.6, 0.4, 0.4],
  CB: [0.68, 0.42, 0.68, 0.55, 0.92], LB: wide.back, RB: wide.back,
  CDM: [0.74, 0.62, 0.82, 0.74, 0.85], CM: [0.78, 0.76, 0.84, 0.8, 0.74], CAM: [0.8, 0.82, 0.9, 0.87, 0.52],
  LM: wide.mid, RM: wide.mid, LW: wide.wing, RW: wide.wing,
  ST: [0.86, 0.92, 0.7, 0.82, 0.38],
};
export function makeAttrs(position, rng, quality = 0.8) {
  const j = (v) => Math.max(0.3, Math.min(0.99, v * quality / 0.8 + (rng() - 0.5) * 0.12));
  const [pace, shot, pass, dribble, defend] = SKILLS[position].map(j);
  return { pace, shot, pass, dribble, defend, keeper: position === 'GK' ? j(0.85) : 0.1 };
}
/** One number for how good someone is in a position, 0..1: what matters there counts most. */
export function overall(attrs, position) {
  if (position === 'GK') return attrs.keeper;
  let sum = 0, all = 0;
  [attrs.pace, attrs.shot, attrs.pass, attrs.dribble, attrs.defend].forEach((v, i) => { const w = SKILLS[position][i] ** 4; sum += v * w; all += w; });
  return sum / all;
}
/** The typical player in a position, for the settings screen. */
export const typicalAttrs = (position) => makeAttrs(position, () => 0.5);
