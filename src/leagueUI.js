// Draws the league: the card on the homepage and the League screen.
import { CLUBS, LEAGUES, teamOverall } from './sim/teams.js';
import { medalIcon } from './medals.js';
import { crest } from './crest.js';
import { fixture, finished, table, topScorers, position, missing } from './sim/league.js';

export const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;

let shirts = 0;
/** A club's shirt as a small picture. */
export function shirt(club) {
  const c = CLUBS[club], id = `kit${++shirts}`; // a clip shared with a hidden screen would not draw
  const bar = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c.trim}"/>`;
  const art = {
    stripes: [18, 26, 34, 42].map((x) => bar(x, 0, 4, 64)).join(''),
    hoops: [18, 32, 46].map((y) => bar(0, y, 64, 7)).join(''),
    half: bar(32, 0, 32, 64),
    sash: `<path d="M12 10h12l28 50H40z" fill="${c.trim}"/>`,
    sleeves: `<path d="M22 6 4 16l7 18 7-5 4-21zM42 6l18 10-7 18-7-5-4-21z" fill="${c.trim}"/>`,
  }[c.pattern] || '';
  const body = 'M22 8 6 16l5 15 7-3v28h28V28l7 3 5-15-16-8c-3 5-17 5-20 0z';
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><clipPath id="${id}"><path d="${body}"/></clipPath><g clip-path="url(#${id})"><rect width="64" height="64" fill="${c.shirt}"/>${art}</g><path d="${body}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
}

const MARK = { w: ['Won', 'M4.5 8.3l2.3 2.3 4.7-5'], d: ['Drew', 'M4.8 8h6.4'], l: ['Lost', 'M5.3 5.3l5.4 5.4M10.7 5.3l-5.4 5.4'] };
/** The last five results as little circles, the latest one last and with a ring around it. */
export function lastFive(form) {
  const f = form.slice(-5);
  return `<span class="last5" role="img" aria-label="${f.length ? f.map((r) => MARK[r][0]).join(', ') : 'No matches yet'}">${'<i></i>'.repeat(5 - f.length)}${f.map((r, i) => `<i class="${r}${i === f.length - 1 ? ' now' : ''}" title="${MARK[r][0]}"><svg viewBox="0 0 16 16"><path d="${MARK[r][1]}"/></svg></i>`).join('')}</span>`;
}
/** `n` rows of the table with you among them. */
export function aroundYou(l, n) {
  const rows = table(l).map((r, i) => ({ ...r, pos: i + 1 })), me = rows.findIndex((r) => r.club === l.club);
  const from = Math.max(0, Math.min(me - Math.floor(n / 2), rows.length - n));
  return rows.slice(from, from + n);
}
const signed = (n) => (n > 0 ? `+${n}` : n);

/**
 * The table. rows: only so many, with you among them. few: only the columns that
 * matter most. last: with everyone's last five results. up, down: how many places
 * at the top and at the bottom have a coloured edge.
 */
export function tableHTML(l, { rows: n = 0, few = false, last = true, up = 0, down = 0 } = {}) {
  const all = l.rounds[0].length * 2, rows = aroundYou(l, n || all);
  const cells = few ? ['p', 'gd', 'pts'] : ['p', 'w', 'd', 'l', 'gf', 'ga', 'gd', 'pts'];
  const names = { p: ['MP', 'Matches played'], w: ['W', 'Won'], d: ['D', 'Drawn'], l: ['L', 'Lost'], gf: ['GF', 'Goals for'], ga: ['GA', 'Goals against'], gd: ['GD', 'Goal difference'], pts: ['Pts', 'Points'] };
  const cls = (k) => (k === 'pts' ? ' class="pts"' : ['w', 'd', 'l', 'gf', 'ga'].includes(k) ? ' class="wide"' : '');
  const edge = (r) => [r.club === l.club ? 'me' : '', r.pos <= up ? 'up' : r.pos > all - down ? 'down' : ''].filter(Boolean).join(' ');
  return `<table class="league${few ? ' few' : ''}"><tr><th></th><th class="club">Club</th>${cells.map((k) => `<th${cls(k)} title="${names[k][1]}">${names[k][0]}</th>`).join('')}${last ? '<th class="l5">Last 5</th>' : ''}</tr>${rows.map((r) => `<tr class="${edge(r)}"><td>${r.pos}</td><td class="club">${crest(r.club)}${CLUBS[r.club].name}</td>${cells.map((k) => `<td${cls(k)}>${k === 'gd' ? signed(r.gd) : r[k]}</td>`).join('')}${last ? `<td class="l5">${lastFive(r.form)}</td>` : ''}</tr>`).join('')}</table>`;
}
/** The table in a button, where there is no room for a real one: `n` rows. */
export const miniTable = (l, n) => `<span class="mini">${aroundYou(l, n).map((r) => `<span${r.club === l.club ? ' class="me"' : ''}><span>${r.pos}</span>${crest(r.club)}<span class="n">${CLUBS[r.club].name}</span><span class="g">${signed(r.gd)}</span><b>${r.pts}</b>${lastFive(r.form)}</span>`).join('')}</span>`;

/** The matches of the next round. */
export const comingHTML = (l) => `<ul class="lg-list">${l.rounds[l.round].map((m) => `<li${m.home === l.club || m.away === l.club ? ' class="me"' : ''}><span>${CLUBS[m.home].name} v ${CLUBS[m.away].name}</span></li>`).join('')}</ul>`;
/** The results of the last round. */
export const resultsHTML = (l) => `<ul class="lg-list">${l.rounds[l.round - 1].map((m) => `<li${m.home === l.club || m.away === l.club ? ' class="me"' : ''}><span>${CLUBS[m.home].name} v ${CLUBS[m.away].name}</span><span>${m.hg} - ${m.ag}</span></li>`).join('')}</ul>`;
const status = (l) => (finished(l) ? `Season ${l.season} is over` : `Season ${l.season}, round ${l.round + 1} of ${l.rounds.length}`);
const opponent = (l) => { const f = fixture(l); return f && { club: f.home === l.club ? f.away : f.home, home: f.home === l.club }; };

/** What the homepage's two big buttons say, and its league card. In a career: `next` match, which may be for a cup, and the `name` of the division. */
export function homeLeague(el, l, { next = null, name = l && LEAGUES[CLUBS[l.club].league].name } = {}) {
  el.hidden = !l; // nothing to say yet: the career box below does
  if (!l) {
    el.innerHTML = '';
    return ['Play a match', ''];
  }
  const o = next ? { club: next.home === l.club ? next.away : next.home, home: next.home === l.club } : opponent(l);
  el.innerHTML = `<h2>${o ? `Next: ${CLUBS[o.club].name} ${o.home ? 'at home' : 'away'}` : position(l) === 1 ? 'Champions!' : `You finished ${ordinal(position(l))}`}</h2><p>${next?.cup ? `${next.cup}. ` : ''}${name}, ${status(l).toLowerCase()}</p>${tableHTML(l, { rows: 4, few: true, last: false })}`;
  return [next?.cup ? 'Play the cup match' : o ? `Play round ${l.round + 1}` : 'Start next season', 'League table'];
}

/** The League screen. `pick` is the club and length being chosen for a new league; `open` the leagues there are (the big two only with a season from before careers). */
export function leagueScreen(el, l, pick, open) {
  const { name: leagueName, clubs } = LEAGUES[CLUBS[l ? l.club : pick.club].league];
  const tabs = open.length < 2 ? '' : `<div class="row league-tabs"><label>League</label><div class="seg">${open.map((i) => `<button data-league="${i}"${LEAGUES[i].clubs === clubs ? ' class="on"' : ''}>${LEAGUES[i].name}</button>`).join('')}</div></div>`;
  const legs = (n) => `<div class="row"><label>Season length</label><div class="seg legs">${[1, 2].map((v) => [v, `${(clubs.length - 1) * v} matches`]).map(([v, t]) => `<button data-legs="${v}"${n === v ? ' class="on"' : ''}>${t}</button>`).join('')}</div></div>`;
  if (!l) {
    el.innerHTML = `${tabs}<div class="lg-head"><h2>Choose your club</h2><p>A higher overall means better players.</p></div>
      <div class="clubs">${clubs.map((i) => [CLUBS[i], i]).map(([c, i]) => `<button data-club="${i}"${pick.club === i ? ' class="on"' : ''} aria-pressed="${pick.club === i}"><span class="badge">${crest(i)}${shirt(i)}</span><b>${c.name}</b><small>Overall ${teamOverall(i)}</small></button>`).join('')}</div>
      ${legs(pick.legs)}<button class="primary" data-do="start">Start the season as ${CLUBS[pick.club].name}</button>`;
    return;
  }
  const o = opponent(l), me = CLUBS[l.club], pos = position(l), scorers = topScorers(l);
  const played = l.round > 0;
  const side = (club, where) => `<div>${crest(club)}<b>${CLUBS[club].name}</b><small>${where}</small></div>`;
  let main;
  if (o) {
    const c = CLUBS[o.club], away = o.home ? o.club : l.club, home = o.home ? l.club : o.club;
    const place = (club) => (played ? ordinal(position(l, club)) : `Overall ${teamOverall(club)}`);
    main = `<h3>Next match</h3><div class="versus">${side(home, `Home, ${place(home)}`)}<span>v</span>${side(away, `Away, ${place(away)}`)}</div>
      <p class="note">At ${CLUBS[home].ground.name}. ${c.name} usually play ${c.plan.formation}, ${{ possession: 'keep the ball', direct: 'go long', counter: 'hit on the break', balanced: 'mix it up' }[c.plan.buildup]} and ${['sit back', 'press in midfield', 'press high'][c.plan.press]}.</p>${missing(l).map((p) => `<p class="note"><i class="${p.banned ? 'bk red' : 'hurt'}"></i> ${p.name} is ${p.banned ? `suspended for ${p.matches > 1 ? `${p.matches} matches` : 'this match'}` : 'injured and misses this match'}</p>`).join('')}
      <button class="primary" data-do="play">Play round ${l.round + 1}</button><button class="secondary" data-do="skip">Skip it, just give me a result</button>`;
  } else {
    main = `<h3>${pos === 1 ? `${me.name} are champions!` : `${CLUBS[table(l)[0].club].name} won the league`}</h3><div class="versus" style="grid-template-columns:1fr">${side(pos === 1 ? l.club : table(l)[0].club, 'Champions')}</div>
      ${pos <= 3 ? `<div class="medal-won">${medalIcon(pos)}<b>You finished ${ordinal(pos)}</b></div>` : ''}<p class="note">You finished ${ordinal(pos)}. ${l.titles ? `Titles so far: ${l.titles}.` : 'No title yet.'}</p>${legs(pick.legs)}
      <button class="primary" data-do="next">Start season ${l.season + 1}</button>`;
  }
  el.innerHTML = `${tabs}<div class="lg-head"><h2>${me.name}</h2><p>${leagueName}, ${status(l).toLowerCase()}${played && o ? `, you’re ${ordinal(pos)}` : ''}${l.titles && o ? `. Titles: ${l.titles}` : ''}</p></div>
    <div class="lg-grid"><div>${main}</div><div>${played ? `<h3>Round ${l.round} results</h3>${resultsHTML(l)}<h3 class="more">Top scorers</h3><ul class="lg-list">${scorers.map((s) => `<li${s.club === l.club ? ' class="me"' : ''}><span>${s.name} <small>${CLUBS[s.club].name}</small></span><span>${s.goals}</span></li>`).join('') || '<li>No goals yet</li>'}</ul>` : `<h3>Round 1 matches</h3>${comingHTML(l)}`}</div>
    <div class="all"><h3>Table</h3>${tableHTML(l)}</div>
    </div><button class="link" data-do="reset">Start this league again with another club</button>`;
}
