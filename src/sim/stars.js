// The prize for beating the best: a random player of yours becomes a star, 99
// at everything, for good. Kept as { club: [places in the squad] }.

const ALL = ['pace', 'shot', 'pass', 'curl', 'dribble', 'control', 'defend', 'stamina', 'keeper'];
/** What a star can do. */
export const starAttrs = () => Object.fromEntries(ALL.map((k) => [k, 0.99]));
/** Everyone in the match squad who isn't one yet, whether they played or not. */
export const notYet = (team, have) => [...team.players, ...team.bench, ...team.off].filter((p) => !have.includes(p.squad));
/** Did you beat a World class side with a World class keeper? */
export const beatTheBest = (m) => !m.opts.practice && m.opts.difficulty === 'world' && m.opts.keeper === 'world' && m.teams[0].score > m.teams[1].score;
/** Only what can really be: a list of places in the squad for each club. */
export const cleanStars = (s, clubs) => Object.fromEntries(Object.entries(s && typeof s === 'object' ? s : {}).filter(([k, v]) => Number(k) in clubs && Array.isArray(v)).map(([k, v]) => [k, [...new Set(v.filter((n) => Number.isInteger(n) && n >= 0 && n < 30))]]));
