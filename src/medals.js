// Medals for coming first, second or third, kept on your online profile:
// { key: [gold, silver, bronze] }, one key for each competition.
export const COMPETITIONS = { prem: 'Premier Division', liga: 'Liga Primera', fg: 'FG League', full: 'FG Cup', cage: 'Rooftop Cup', crown: 'Crown Cup', corona: 'Copa Corona', euro: 'European Nights', prem2: 'Second Division', liga2: 'Liga Segunda' };
const ALWAYS = ['prem', 'liga', 'fg', 'full', 'cage']; // the others show once you have won something there
/** Prizes for your players, counted on your profile. */
export const AWARDS = { motm: 'Player of the match', boot: 'Golden boot', star: 'Player of the season' };
export const LEAGUE_KEYS = ['fg', 'prem', 'liga']; // by place in LEAGUES
const NAMES = ['Gold', 'Silver', 'Bronze'], COLOURS = [['#e3b23c', '#b5831d'], ['#c3c7cc', '#8b9198'], ['#cf8a55', '#96592c']];
const count = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
export const medalsIn = (medals, key) => [0, 1, 2].map((i) => count(medals?.[key]?.[i]));
/** All of them together: [gold, silver, bronze]. */
export const allMedals = (medals) => Object.keys(COMPETITIONS).reduce((sum, key) => medalsIn(medals, key).map((n, i) => n + sum[i]), [0, 0, 0]);
/** Finished in `place`: one more, if it is worth one. */
export function addMedal(medals, key, place) {
  if (!COMPETITIONS[key] || !(place >= 1 && place <= 3)) return false;
  medals[key] = medalsIn(medals, key);
  medals[key][place - 1]++;
  return true;
}

export const medalIcon = (place) => { const [fill, edge] = COLOURS[place - 1]; return `<svg class="medal" viewBox="0 0 32 40" role="img" aria-label="${NAMES[place - 1]}"><path fill="#3f6fa8" d="M6 0H14L19 14H11Z"/><path fill="#c8573a" d="M26 0H18L13 14H21Z"/><circle cx="16" cy="26" r="12.5" fill="${fill}" stroke="${edge}" stroke-width="2"/><text x="16" y="31.5" text-anchor="middle" font-size="15" font-weight="700" fill="#191919">${place}</text></svg>`; };
/** "Gold medal in the FG Cup", for when you have just won it. */
export const medalLine = ({ key, place }) => `<div class="medal-won">${medalIcon(place)}<b>${NAMES[place - 1]} medal in the ${COMPETITIONS[key]}!</b><span>It is on your online profile.</span></div>`;
/** Gold, silver and bronze in a row, with how many of each. */
export const medalRow = (counts) => `<span class="medal-row">${counts.map((n, i) => `<span>${medalIcon(i + 1)}${count(n)}</span>`).join('')}</span>`;
export const medalTable = (medals) => `<table class="league medals"><tr><th class="club">Medals</th>${[1, 2, 3].map((p) => `<th>${medalIcon(p)}</th>`).join('')}</tr>${Object.entries(COMPETITIONS).filter(([key]) => ALWAYS.includes(key) || medalsIn(medals, key).some(Boolean)).map(([key, name]) => `<tr><td class="club">${name}</td>${medalsIn(medals, key).map((n) => `<td>${n || '-'}</td>`).join('')}</tr>`).join('')}</table>`;
const AWARD_ICONS = { motm: 'M12 2L15 9L22 9.5L16.5 14L18.5 21L12 17L5.5 21L7.5 14L2 9.5L9 9Z', boot: 'M3 5H9L10 12L20 15C22 16 22 19 21 20H3ZM5 20V22M10 20V22M16 20V22', star: 'M7 3H17V10A5 5 0 0 1 7 10ZM12 15V19M8 21H16' };
const awardIcon = (key) => `<svg class="award" viewBox="0 0 24 24" aria-hidden="true"><path d="${AWARD_ICONS[key]}"/></svg>`;
/** How often your players won each prize. */
export const awardRow = (awards) => `<div class="awards">${Object.entries(AWARDS).map(([key, name]) => `<div>${awardIcon(key)}<b>${count(awards?.[key])}</b><span>${name}</span></div>`).join('')}</div>`;
export const awardLine = (key) => `<div class="medal-won">${awardIcon(key)}<b>${AWARDS[key]}: one of yours!</b><span>It is on your online profile.</span></div>`;
