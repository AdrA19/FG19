import { makeRng } from './vec.js';

// Made-up clubs, in three leagues. One line each:
//   name, short, pattern, shirt, shorts, socks, keeper, trim, rating,
//   formation, build-up, press, ground, stands (tiers), roof, bowl, mowing
// `rating` (80 is average) shifts how good their players are, the next three
// are how they line up when the computer runs them, and the rest is their
// ground (see render/ground.js): roof 'all' | 'sides' | 'main'.
const LEAGUE_CLUBS = [
  ['FG League', 'mixed', [
    ['Harbor City', 'HBC', 'sash', '#1f5fd6', '#ffffff', '#1f5fd6', '#2dd36f', '#ffffff', 82, '4-3-3', 'balanced', 1, 'Harbor Lights', 2, 'all', true, 'stripes'],
    ['Redwood Utd', 'RWU', 'plain', '#d62b2b', '#1b1b1b', '#d62b2b', '#f5c518', '#ffffff', 84, '4-2-3-1', 'possession', 2, 'Timber Park', 2, 'sides', false, 'checks'],
    ['Northgate', 'NGT', 'hoops', '#f2f2f2', '#13254d', '#f2f2f2', '#ff7a1a', '#13254d', 80, '4-4-2', 'direct', 1, 'The Gatehouse', 2, 'all', false, 'wide'],
    ['Coastline Rovers', 'CLR', 'half', '#ffd21f', '#0d3d2a', '#ffd21f', '#9b5cff', '#0d3d2a', 78, '3-5-2', 'counter', 1, 'Seabreeze Ground', 1, 'main', false, 'stripes'],
    ['Ironvale', 'IRV', 'stripes', '#6b2fa3', '#6b2fa3', '#ffffff', '#00c2c7', '#ffffff', 81, '5-3-2', 'counter', 0, 'The Smelter', 2, 'all', true, 'wide'],
    ['Duskford', 'DSK', 'stripes', '#22252b', '#22252b', '#22252b', '#ff5fa2', '#c9a227', 86, '4-3-3', 'possession', 2, 'Evenfall Stadium', 3, 'all', true, 'rings'],
    ['Emberley Town', 'EMB', 'sash', '#f07818', '#2b2320', '#f07818', '#7fd0ff', '#2b2320', 76, '4-4-2', 'direct', 2, 'Kiln Lane', 1, 'sides', false, 'checks'],
    ['Saltmere', 'SLT', 'hoops', '#f59ac0', '#2a2f5b', '#f59ac0', '#d7f25c', '#2a2f5b', 74, '5-3-2', 'direct', 0, 'The Salt Pans', 1, 'main', false, 'wide'],
  ]],
  ['Premier Division', 'british', [
    ['Highbury Reds', 'HGR', 'plain', '#d8141f', '#ffffff', '#d8141f', '#2dd36f', '#ffffff', 90, '4-3-3', 'possession', 2, 'Cannon Park', 3, 'all', true, 'checks'],
    ['Aston Vale', 'ASV', 'plain', '#741b3a', '#ffffff', '#9fd0f0', '#2dd36f', '#9fd0f0', 84, '4-2-3-1', 'counter', 1, 'Vale Lane', 2, 'all', false, 'stripes'],
    ['Bourne Bay', 'BNB', 'stripes', '#c81e2b', '#17181b', '#17181b', '#7fd0ff', '#17181b', 81, '4-2-3-1', 'direct', 2, 'Pinecliff Park', 1, 'all', false, 'wide'],
    ['Brentwick', 'BWK', 'stripes', '#dd2030', '#17181b', '#dd2030', '#f5c518', '#ffffff', 79, '5-3-2', 'direct', 1, 'Honeycomb Park', 1, 'all', true, 'stripes'],
    ['Brightsea Albion', 'BSA', 'stripes', '#1c5fc4', '#1c5fc4', '#ffffff', '#ff7a1a', '#ffffff', 82, '4-2-3-1', 'possession', 2, 'The Pier Stadium', 2, 'sides', true, 'checks'],
    ['Burnmoor', 'BUR', 'plain', '#6d1f3f', '#ffffff', '#6d1f3f', '#f5c518', '#8ec5ea', 74, '4-4-2', 'direct', 0, 'Chimney Moor', 1, 'sides', false, 'stripes'],
    ['Chelsworth', 'CWH', 'plain', '#1540b8', '#1540b8', '#ffffff', '#ff7a1a', '#ffffff', 86, '4-2-3-1', 'possession', 2, 'Bridge Wharf', 2, 'all', false, 'checks'],
    ['Crystal Park', 'CRK', 'stripes', '#1b48a0', '#1b48a0', '#1b48a0', '#f5c518', '#c9182c', 82, '3-5-2', 'counter', 1, 'Glasshouse Road', 2, 'sides', false, 'wide'],
    ['Evertown', 'EVT', 'plain', '#1a3fa0', '#ffffff', '#ffffff', '#2dd36f', '#ffffff', 80, '4-2-3-1', 'direct', 1, 'Dockside Arena', 3, 'all', true, 'stripes'],
    ['Fulbrook', 'FBK', 'plain', '#f4f4f4', '#17181b', '#f4f4f4', '#2dd36f', '#17181b', 80, '4-3-3', 'balanced', 1, 'Brook Cottage', 1, 'all', false, 'checks'],
    ['Leedham United', 'LDM', 'plain', '#f6f6f6', '#f6f6f6', '#f6f6f6', '#ff5fa2', '#1d428a', 78, '4-3-3', 'direct', 2, 'Elm Road', 2, 'sides', false, 'wide'],
    ['Merseypool', 'MSP', 'plain', '#c4101f', '#c4101f', '#c4101f', '#f5c518', '#f4e3b2', 89, '4-3-3', 'balanced', 2, 'Anvil Road', 3, 'all', false, 'stripes'],
    ['Manford City', 'MFC', 'plain', '#74b6e4', '#ffffff', '#74b6e4', '#ff7a1a', '#ffffff', 90, '4-3-3', 'possession', 2, 'Skyline Stadium', 3, 'all', true, 'rings'],
    ['Manford United', 'MFU', 'plain', '#d21a26', '#ffffff', '#17181b', '#2dd36f', '#17181b', 84, '4-2-3-1', 'counter', 1, 'The Old Mill', 3, 'all', false, 'checks'],
    ['Castleton United', 'CSU', 'stripes', '#1b1c20', '#1b1c20', '#1b1c20', '#2dd36f', '#ffffff', 84, '4-3-3', 'counter', 2, 'Kingsmount', 3, 'sides', true, 'wide'],
    ['Nottingwood', 'NTW', 'plain', '#cf1f2c', '#ffffff', '#cf1f2c', '#7fd0ff', '#ffffff', 81, '4-2-3-1', 'counter', 0, 'Archers Bank', 2, 'sides', false, 'stripes'],
    ['Sunderfield', 'SDF', 'stripes', '#d9202e', '#17181b', '#17181b', '#f5c518', '#ffffff', 78, '4-4-2', 'direct', 1, 'The Lantern', 2, 'all', true, 'checks'],
    ['Tottenhall', 'TTH', 'plain', '#f5f6f8', '#152348', '#f5f6f8', '#2dd36f', '#152348', 83, '4-3-3', 'direct', 2, 'High Lane Stadium', 3, 'all', true, 'wide'],
    ['West Hamlet', 'WHL', 'half', '#7a2140', '#ffffff', '#7a2140', '#2dd36f', '#86bfe6', 79, '4-3-3', 'counter', 0, 'Foundry Stadium', 3, 'all', true, 'stripes'],
    ['Wolverton', 'WVT', 'plain', '#f4a51c', '#17181b', '#f4a51c', '#9b5cff', '#17181b', 77, '3-5-2', 'counter', 1, 'Packhouse Ground', 2, 'sides', false, 'checks'],
  ]],
  ['Liga Primera', 'spanish', [
    ['Real Madria', 'RMD', 'plain', '#fafafa', '#fafafa', '#fafafa', '#2dd36f', '#c9a227', 91, '4-3-3', 'counter', 1, 'Estadio Castellar', 3, 'all', true, 'checks'],
    ['Barcino', 'BCN', 'stripes', '#1c3f94', '#1c3f94', '#1c3f94', '#2dd36f', '#a4163c', 91, '4-3-3', 'possession', 2, 'Camp Gran', 3, 'main', true, 'rings'],
    ['Atlético Madria', 'ATM', 'stripes', '#cf2030', '#22409a', '#cf2030', '#f5c518', '#ffffff', 87, '4-4-2', 'counter', 0, 'Estadio Metropol', 3, 'all', true, 'stripes'],
    ['Bilbara', 'BLB', 'stripes', '#d3202b', '#17181b', '#17181b', '#2dd36f', '#ffffff', 84, '4-2-3-1', 'direct', 2, 'San Telmo', 2, 'all', true, 'checks'],
    ['Villa Regal', 'VRG', 'plain', '#ffe01f', '#ffe01f', '#ffe01f', '#9b5cff', '#1d428a', 84, '4-4-2', 'counter', 1, 'La Loza', 2, 'all', false, 'wide'],
    ['Real Baetia', 'RBT', 'stripes', '#0f8a4a', '#ffffff', '#0f8a4a', '#ff7a1a', '#ffffff', 82, '4-2-3-1', 'possession', 1, 'Estadio Palmera', 3, 'main', false, 'stripes'],
    ['Celtiga', 'CTG', 'plain', '#8cc5ec', '#ffffff', '#8cc5ec', '#ff7a1a', '#ffffff', 80, '3-5-2', 'possession', 1, 'Campo da Ría', 1, 'all', false, 'checks'],
    ['Rayo Valleda', 'RVL', 'sash', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#2dd36f', '#d8202c', 79, '4-2-3-1', 'direct', 2, 'Campo Valleda', 1, 'sides', false, 'wide'],
    ['Pampalona', 'PPL', 'plain', '#c8172a', '#14264f', '#14264f', '#7fd0ff', '#14264f', 79, '3-5-2', 'direct', 1, 'El Encierro', 2, 'all', true, 'stripes'],
    ['Mallora', 'MLR', 'plain', '#d6202c', '#17181b', '#17181b', '#2dd36f', '#f5c518', 78, '4-4-2', 'counter', 0, 'Son Mar', 2, 'main', false, 'checks'],
    ['Real Soledad', 'RSL', 'stripes', '#1f55b5', '#ffffff', '#ffffff', '#f5c518', '#ffffff', 81, '4-3-3', 'possession', 2, 'Estadio Concha', 2, 'all', true, 'wide'],
    ['Valentia', 'VLT', 'plain', '#f8f8f8', '#17181b', '#f8f8f8', '#ff7a1a', '#ff8a1a', 79, '4-4-2', 'balanced', 1, 'La Mestra', 3, 'sides', false, 'stripes'],
    ['Getalba', 'GTB', 'plain', '#1b46b0', '#1b46b0', '#1b46b0', '#ff5fa2', '#ffffff', 77, '5-3-2', 'direct', 0, 'Coliseo Alba', 1, 'main', true, 'wide'],
    ['Espanola', 'EPN', 'stripes', '#2170c9', '#2170c9', '#ffffff', '#2dd36f', '#ffffff', 78, '4-4-2', 'direct', 1, 'Estadio Cornisa', 2, 'all', true, 'checks'],
    ['Alavar', 'AVR', 'stripes', '#1a4db3', '#17181b', '#1a4db3', '#f5c518', '#ffffff', 77, '4-2-3-1', 'direct', 1, 'Mendizar', 1, 'all', false, 'stripes'],
    ['Gironda', 'GRD', 'stripes', '#dc2430', '#ffffff', '#dc2430', '#7fd0ff', '#ffffff', 78, '4-3-3', 'possession', 1, 'Monteverde', 1, 'main', false, 'checks'],
    ['Sevella', 'SVL', 'plain', '#f9f9f9', '#f9f9f9', '#17181b', '#ff7a1a', '#d01f2e', 79, '4-3-3', 'balanced', 1, 'Estadio Nervia', 2, 'main', true, 'stripes'],
    ['Levanta', 'LVN', 'stripes', '#17489e', '#17489e', '#17489e', '#2dd36f', '#b01838', 75, '5-3-2', 'counter', 0, 'Camp del Mar', 2, 'sides', false, 'wide'],
    ['Elchea', 'ECA', 'hoops', '#f6f6f6', '#f6f6f6', '#f6f6f6', '#ff7a1a', '#138a4c', 76, '3-5-2', 'possession', 1, 'El Palmeral', 2, 'main', true, 'checks'],
    ['Real Ovieda', 'ROV', 'plain', '#1d4fc0', '#ffffff', '#1d4fc0', '#f5c518', '#ffffff', 74, '4-2-3-1', 'counter', 0, 'Campo Naranda', 1, 'sides', false, 'stripes'],
  ]],
];

export const CLUBS = LEAGUE_CLUBS.flatMap(([, , rows], league) => rows.map((r) => {
  const [name, short, pattern, shirt, shorts, socks, gk, trim, rating, formation, buildup, press, ground, tiers, roof, bowl, mow] = r;
  return { name, short, pattern, shirt, shorts, socks, gk, trim, rating, league, plan: { formation, buildup, press }, ground: { name: ground, tiers, roof, bowl, mow } };
}));
CLUBS.forEach((c, i) => { c.id = i; });
/** { name, clubs }: clubs are places in CLUBS. */
export const LEAGUES = LEAGUE_CLUBS.map(([name], i) => ({ name, clubs: CLUBS.filter((c) => c.league === i).map((c) => c.id) }));

/** The order leagues are offered in (places in LEAGUES). */
export const LEAGUE_ORDER = [1, 2, 0];

// ------------------------------------------------------------------- kits
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const apart = (a, b) => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const near = (a, b) => apart(a, b) < 125;
/** The colours you see from far off: one, or both on a shirt that is half and half. */
const seen = (c) => (['stripes', 'hoops', 'half'].includes(c.pattern) ? [c.shirt, c.trim] : [c.shirt]);
export const clash = (a, b) => seen(a).some((x) => seen(b).some((y) => near(x, y)));
const CHANGE = [['#f4f4f4', '#17181b'], ['#17181b', '#f4f4f4'], ['#ffd21f', '#17181b'], ['#7fc4f0', '#152348'], ['#e2572b', '#17181b']];
const KEEPERS = ['#2dd36f', '#ff7a1a', '#f5c518', '#9b5cff', '#ff5fa2', '#00c2c7'];

/**
 * What two clubs wear against each other: the visitors change if the shirts are
 * too alike, into their own away kit if you gave them one (customs.js) and it will do.
 */
export function kits(home, away) {
  let there = away;
  if (clash(home, away) && away.away && !clash(home, away.away)) there = { ...away, ...away.away };
  else if (clash(home, away)) {
    const [shirt, trim] = [[away.trim, away.shirt], ...CHANGE].find(([s]) => !clash(home, { shirt: s }) && !near(s, away.shirt)) || CHANGE.find(([s]) => !clash(home, { shirt: s }));
    there = { ...away, pattern: 'plain', shirt, trim, shorts: shirt, socks: shirt, art: null };
  }
  // Keepers stand out from both teams and from each other.
  const worn = [...seen(home), ...seen(there)];
  return [home, there].map((c) => {
    const room = (k) => Math.min(...worn.map((w) => apart(w, k)));
    const gk = room(c.gk) >= 125 ? c.gk : KEEPERS.reduce((a, b) => (room(b) > room(a) ? b : a));
    worn.push(gk);
    return gk === c.gk ? c : { ...c, gk, gkArt: null };
  });
}

export const SHIRT_NUMBERS = [1, 2, 4, 5, 3, 8, 6, 10, 7, 9, 11];
/** Who sits on the bench: position and number. */
export const BENCH = [['GK', 12], ['CB', 13], ['LB', 14], ['CDM', 15], ['CM', 16], ['RW', 17], ['ST', 18]];
export const CAGE_BENCH = [['CB', 13], ['CM', 16], ['ST', 18]];
export const SQUAD_NUMBERS = [...SHIRT_NUMBERS, ...BENCH.map(([, n]) => n)];

// Names by league: British, Spanish, or both. [initials, surnames]
const BRITISH = ['ABCDEFGHIJKLMNORSTW', ['Abbott', 'Ainsworth', 'Ashdown', 'Barlow', 'Bexley', 'Birtles', 'Braithwaite', 'Calloway', 'Cartwright', 'Chadwick', 'Copeland', 'Crompton', 'Dalton', 'Draycott', 'Dunmore', 'Eastwood', 'Ellery', 'Farnham', 'Fenwick', 'Garside', 'Gilchrist', 'Greenhalgh', 'Hadley', 'Hargreave', 'Haworth', 'Hollis', 'Ingham', 'Jessop', 'Kershaw', 'Kirkby', 'Langley', 'Lennox', 'Lockwood', 'Macrae', 'Marlow', 'Merrick', 'Nesbitt', 'Norcott', 'Oakes', 'Ormerod', 'Penhale', 'Pickering', 'Prescott', 'Quigley', 'Radley', 'Rowntree', 'Selby', 'Sheldon', 'Standish', 'Thorne', 'Tranter', 'Tully', 'Upton', 'Wainwright', 'Wetherby', 'Whitlock', 'Winslow', 'Wyndham', 'Yardley']];
const SPANISH = ['ABCDEFGHIJLMNOPRSTV', ['Aldana', 'Arrieta', 'Baeza', 'Barrientos', 'Bermejo', 'Calderón', 'Cebrián', 'Cifuentes', 'Cordero', 'Domenech', 'Echarri', 'Escudero', 'Espinar', 'Figueroa', 'Fuentes', 'Galarza', 'Garrido', 'Guijarro', 'Herrero', 'Hinojosa', 'Ibarra', 'Iturbe', 'Jurado', 'Lafuente', 'Larrea', 'Ledesma', 'Lozano', 'Maldonado', 'Manrique', 'Marquina', 'Miralles', 'Montalbán', 'Narváez', 'Noguera', 'Ochando', 'Olmedo', 'Orellana', 'Palomares', 'Pastrana', 'Peñalver', 'Quesada', 'Quiroga', 'Requena', 'Rincón', 'Robledo', 'Salcedo', 'Santolaya', 'Sotelo', 'Tejada', 'Tordesillas', 'Ugarte', 'Urrutia', 'Valdemoro', 'Valdivia', 'Vidaurre', 'Yáñez', 'Zabala', 'Zurita']];
const NAMES = { british: [BRITISH], spanish: [SPANISH], mixed: [BRITISH, SPANISH] };

export function makeName(rng, from = 'mixed') {
  const any = (list) => list[Math.floor(rng() * list.length)];
  const [initials, last] = any(NAMES[from]);
  return `${any(initials)}. ${any(last)}`;
}

/** A club's names, in SQUAD_NUMBERS order (the first eleven start): the same players every match. */
export function squadNames(clubIndex) {
  const rng = makeRng((clubIndex + 1) * 7919), from = LEAGUE_CLUBS[CLUBS[clubIndex].league][1];
  for (let i = 0; i < 8; i++) rng(); // small seeds start off alike
  const names = new Map(); // by surname: no two alike in a club
  while (names.size < SQUAD_NUMBERS.length) { const name = makeName(rng, from), last = name.slice(3); if (!names.has(last)) names.set(last, name); }
  return [...names.values()];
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
// How long their legs last.
const STAMINA = { GK: 0.6, CB: 0.76, LB: 0.88, RB: 0.88, CDM: 0.88, CM: 0.9, CAM: 0.8, LM: 0.87, RM: 0.87, LW: 0.82, RW: 0.82, ST: 0.78 };
// How well the ball stays with them: through sharp turns, on the first touch and in a tackle.
const CONTROL = { GK: 0.45, CB: 0.62, LB: 0.71, RB: 0.71, CDM: 0.77, CM: 0.85, CAM: 0.92, LM: 0.84, RM: 0.84, LW: 0.87, RW: 0.87, ST: 0.81 };
// How much they can bend a kick.
const CURL = { GK: 0.4, CB: 0.46, LB: 0.76, RB: 0.76, CDM: 0.68, CM: 0.79, CAM: 0.9, LM: 0.84, RM: 0.84, LW: 0.88, RW: 0.88, ST: 0.8 };
export function makeAttrs(position, rng, quality = 0.8) {
  const j = (v) => Math.max(0.3, Math.min(0.99, v * quality / 0.8 + (rng() - 0.5) * 0.12));
  const [pace, shot, pass, dribble, defend] = SKILLS[position].map(j);
  const luck = (pace * 7919 + defend * 6007) % 1; // from the others, not the dice
  const stamina = Math.max(0.3, Math.min(0.99, STAMINA[position] * quality / 0.8 + (luck - 0.5) * 0.12));
  const control = Math.max(0.3, Math.min(0.99, CONTROL[position] * quality / 0.8 + ((shot * 7919 + pass * 6007) % 1 - 0.5) * 0.12));
  const curl = Math.max(0.3, Math.min(0.99, CURL[position] * quality / 0.8 + ((dribble * 7919 + pass * 6007) % 1 - 0.5) * 0.12));
  return { pace, shot, pass, curl, dribble, control, defend, stamina, keeper: position === 'GK' ? j(0.85) : 0.1 };
}
/** One number for how good someone is in a position, 0..1: what matters there counts most. */
export function overall(attrs, position) {
  if (position === 'GK') return attrs.keeper;
  let sum = 0, all = 0;
  [attrs.pace, attrs.shot, attrs.pass, attrs.dribble, attrs.defend].forEach((v, i) => { const w = SKILLS[position][i] ** 4; sum += v * w; all += w; });
  return sum / all;
}
/** A club's overall as you would play with them, like the number on a player's card: the average of its first eleven. */
export function teamOverall(club) {
  const eleven = ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'], quality = 0.82 + (CLUBS[club].rating - 80) / 100;
  return Math.round(eleven.reduce((sum, at) => sum + overall(makeAttrs(at, () => 0.5, quality), at), 0) / eleven.length * 100);
}
/** The typical player in a position, for the settings screen. */
export const typicalAttrs = (position) => makeAttrs(position, () => 0.5);
