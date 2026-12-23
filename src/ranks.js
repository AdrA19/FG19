// Ranks for matches against strangers (Online, "Find an opponent"): you climb by
// winning. There is no server, so the points are kept in this browser and are
// only as honest as whoever sits in front of it. For fun, then, not for a list.
export const RANKS = [
  ['Bronze', 0, '#cf8a55', '#96592c'], ['Silver', 100, '#c3c7cc', '#8b9198'], ['Gold', 250, '#e3b23c', '#b5831d'],
  ['Platinum', 450, '#8fc1bd', '#4f8783'], ['Diamond', 700, '#86a9dc', '#456ea8'], ['Legend', 1000, '#c8573a', '#7f2e1b'],
].map(([name, from, fill, edge]) => ({ name, from, fill, edge })); // from: points
const WIN = 30, DRAW = 10, LOSS = -15, HARDER = 5; // points; more for beating a higher rank, for each rank up to two

export const cleanPoints = (v) => (Number.isInteger(v) && v > 0 ? Math.min(v, 99999) : 0);
/** Which rank that is, 0 to 5. */
export const rankOf = (points) => RANKS.findLastIndex((r) => points >= r.from);
/** result: 1 won, 0 drawn, -1 lost; rival: the rank of the other one. */
export const addPoints = (points, result, rival = 0) => Math.max(0, points + (result > 0 ? WIN + HARDER * Math.max(0, Math.min(2, rival - rankOf(points))) : result < 0 ? LOSS : DRAW));

const count = (n) => `${n} point${n === 1 ? '' : 's'}`;
/** A shield with as many bars as the rank is high. */
export const rankBadge = (rank) => {
  const { name, fill, edge } = RANKS[rank] || RANKS[0], bars = Array.from({ length: rank + 1 }, (_, i) => `<path d="M8 ${31 - i * 4.4}H24"/>`).join('');
  return `<svg class="rank" viewBox="0 0 32 40" role="img" aria-label="${name}"><path fill="${fill}" stroke="${edge}" stroke-width="2" stroke-linejoin="round" d="M2 2H30V24C30 32 22 36 16 38.5C10 36 2 32 2 24Z"/><g stroke="#191919" stroke-width="2.2">${bars}</g></svg>`;
};
/** Your rank, and how far it is to the next one. */
export function rankLine(points) {
  const at = rankOf(points), { name, from } = RANKS[at], next = RANKS[at + 1], part = next ? (points - from) / (next.from - from) : 1;
  return `<span class="rank-line">${rankBadge(at)}<span><b>${name}</b><u><s style="width:${Math.round(part * 100)}%"></s></u><small>${next ? `${count(next.from - points)} to ${next.name}` : count(points)}</small></span></span>`;
}
/** For the full-time screen: what the match did to it. */
export function rankChange({ from, to }) {
  const was = rankOf(from), now = rankOf(to), d = to - from;
  return `<div class="medal-won">${rankBadge(now)}<b>${d < 0 ? '−' : '+'}${count(Math.abs(d))}</b><span>${now > was ? `You are ${RANKS[now].name} now!` : now < was ? `Back to ${RANKS[now].name}.` : `${RANKS[now].name}${RANKS[now + 1] ? `, ${count(RANKS[now + 1].from - to)} to ${RANKS[now + 1].name}` : ''}.`}</span></div>`;
}
