// The prize for a trophy: random players of yours become stars, 99
// at everything, for good. Kept as { club: [places in the squad] }.

const ALL = ['pace', 'shot', 'pass', 'curl', 'dribble', 'control', 'defend', 'stamina', 'keeper'];
/** What a star can do. */
export const starAttrs = () => Object.fromEntries(ALL.map((k) => [k, 0.99]));
/** Everyone in the match squad who isn't one yet, whether they played or not. */
export const notYet = (team, have) => [...team.players, ...team.bench, ...team.off].filter((p) => !have.includes(p.squad));
/** How many you get for a cup or a league, by the level you won it on. luck: 0 to 1. */
export const starsFor = (difficulty, luck) => ({ normal: 1, pro: luck < 0.25 ? 2 : 1, world: 2 })[difficulty] || 0;
/** Only what can really be: a list of places in the squad for each club. */
export const cleanStars = (s, clubs) => Object.fromEntries(Object.entries(s && typeof s === 'object' ? s : {}).filter(([k, v]) => Number(k) in clubs && Array.isArray(v)).map(([k, v]) => [k, [...new Set(v.filter((n) => Number.isInteger(n) && n >= 0 && n < 30))]]));
