// Player cards: face, rating and stats. The small ones stand on the pitch and
// sit on the bench, the big one shows everything about whoever you point at.
import { overall } from './sim/teams.js';
import { crest } from './crest.js';

const SAVING = ['SAV', 'keeper', 'Saving'];
const STATS = [['PAC', 'pace', 'Pace'], ['SHO', 'shot', 'Shooting'], ['PAS', 'pass', 'Passing'], ['CUR', 'curl', 'Curl'], ['DRI', 'dribble', 'Dribbling'], ['CON', 'control', 'Control'], ['DEF', 'defend', 'Defending'], ['STA', 'stamina', 'Stamina']];
const statsFor = (at) => (at === 'GK' ? [SAVING, ...STATS.filter(([k]) => k !== 'DEF')] : STATS);
export const WORD = {
  GK: 'Goalkeeper', CB: 'Centre back', LB: 'Left back', RB: 'Right back', CDM: 'Defensive midfielder', CM: 'Midfielder', CAM: 'Attacking midfielder',
  LM: 'Left midfielder', RM: 'Right midfielder', LW: 'Left winger', RW: 'Right winger', ST: 'Striker',
};
const pct = (v) => Math.round(v * 100);
const grade = (v) => (v >= 80 ? 'good' : v < 60 ? 'weak' : '');
export const rating = (p, at) => pct(overall(p.attrs, at));
/** Gold, silver or bronze. */
export const tier = (p, at) => { const v = p.attrs ? rating(p, at) : 0; return v >= 88 ? 'gold' : v >= 80 ? 'silver' : 'bronze'; };
/** Black or white, whichever reads better on a shirt of this colour. */
export const inkOn = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#191919' : '#ffffff'; };
const booked = (p) => (p.red ? `<i class="bk red" title="${p.red === 'banned' ? 'Suspended' : 'Sent off'}"></i>` : p.yellow ? '<i class="bk" title="Booked"></i>' : '') + (p.hurt ? `<i class="hurt" title="${p.hurt === 'injury' ? 'Injured' : 'Hurt for a moment'}"></i>` : '');
const energy = (p) => (p.fit === undefined ? '' : `<u title="Energy left"><s style="width:${pct(p.fit)}%"${p.fit < 0.8 ? ' class="low"' : ''}></s></u>`);
export const label = (at, p) => `${at}${p?.attrs ? `<strong>${rating(p, at)}</strong>` : ''}`;

/** The numbers in a row, as on the card in a match. */
export const statRow = (attrs) => STATS.map(([k, key]) => { const v = pct(attrs[key]); return `<div><b class="${grade(v)}">${v}</b>${k}</div>`; }).join('');

/** A name for a small card: a long one goes without its initial, so that it can still be read. */
export const cardName = (name) => (name.length > 11 ? name.replace(/^\p{L}\. /u, '') : name);
/** A small card: face, position and rating, name, their two best stats and how fresh they are. */
export function smallCard(p, { at, role, club, face }) {
  const shirt = at === 'GK' ? club.gk : club.shirt;
  const best = p.attrs ? statsFor(at).map(([k, key]) => [k, pct(p.attrs[key])]).sort((a, b) => b[1] - a[1]).slice(0, 2) : [];
  return `${face(p)}<em class="${role}">${label(at, p)}</em><b style="background:${shirt};color:${inkOn(shirt)}">${p.number}</b>${booked(p)}<span style="--n:${cardName(p.name).length}">${cardName(p.name)}</span>${best.length ? `<small>${best.map(([k, v]) => `<i>${k}</i>${v}`).join(' ')}</small>` : ''}${energy(p)}`;
}

/** The big one, for playing in position `at`. */
export function bigCard(p, { at, club, face }) {
  const bars = statsFor(at).map(([, key, word]) => { const v = pct(p.attrs[key]); return `<div><span>${word}</span><u><s class="${grade(v)}" style="width:${v}%"></s></u><b>${v}</b></div>`; }).join('');
  const facts = [p.captain ? 'Captain' : '', p.fit === undefined ? '' : `Energy ${pct(p.fit)}%`, p.goals ? `${p.goals} goal${p.goals > 1 ? 's' : ''}` : '', p.red === 'banned' ? 'Suspended' : p.red ? 'Sent off' : p.yellow ? 'Booked' : '', p.hurt === 'injury' ? 'injured, half as good' : p.hurt ? 'hurt, half as good for a moment' : '', p.natural && p.natural !== at ? `Best as ${p.natural}` : ''].filter(Boolean);
  return `<div class="photo ${tier(p, at)}">${face(p)}<em>${label(at, p)}</em>${crest(club.id)}<b style="--n:${p.name.length}">${p.name}</b><span>${p.number}</span></div><div class="bars"><h3>${WORD[at]}</h3>${bars}<p class="note">${facts.join(', ')}</p></div>`;
}
