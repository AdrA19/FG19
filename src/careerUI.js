// Draws the Career screen: overview, squad, transfers, club and table.
import { CLUBS, LEAGUES } from './sim/teams.js';
import { crest } from './crest.js';
import { medalIcon } from './medals.js';
import { finished, position, table } from './sim/league.js';
import { shirt, ordinal, tableHTML, miniTable, lastFive, resultsHTML, comingHTML } from './leagueUI.js';
import { headlines } from './sim/headlines.js';
import {
  CAREER_LEAGUES, START_MONEY, BASE_MAX, UPGRADES, mine, strength, goalText, windowOpen, windowText, lineup, lineOf, reach, valueOf, find, blocked, talkOf, wageAsked, CLAUSES, YEARS,
  upgradeCost, budget, spending, keptBack, wageBill, wageBudget, forecast, BOOKS, captainOf, boostFor, nextMatch, division, leagueName, inLeague, squadOf, cupName, roundName, cupDone, tieIn, phaseOf, firstLeg, total, GO_ON, pressAsks, SCOUT_COST, MOVERS, prizeMoney, careerScorers,
} from './sim/career.js';

const TABS = [['home', 'Overview'], ['squad', 'Squad'], ['tactics', 'Tactics'], ['deals', 'Transfers'], ['money', 'Finance'], ['club', 'Club'], ['cups', 'Cups'], ['table', 'Table']];
const LINES = [['all', 'All'], ['GK', 'Keepers'], ['DEF', 'Defenders'], ['MID', 'Midfielders'], ['FWD', 'Forwards']];
const SORTS = { r: 'Best', t: 'Most promising', price: 'Cheapest', a: 'Youngest' };
const PAGE = 18;
const LEVELS = [['amateur', 'Amateur'], ['normal', 'Normal'], ['pro', 'Pro'], ['world', 'World class']];
const seg = (key, list, on) => `<div class="seg">${list.map(([v, name]) => `<button data-set="${key}" data-to="${v}"${String(on) === String(v) ? ' class="on"' : ''}>${name}</button>`).join('')}</div>`;
const act = (action, id, name, cls = 'secondary') => `<button class="${cls}" data-act="${action}"${id === '' ? '' : ` data-id="${id}"`}>${name}</button>`;

const cashIn = (club) => { const sign = CLUBS[club].league === 2 ? '€' : '£'; return (v) => `${v < 0 ? '-' : ''}${sign}${Math.abs(v) >= 1 ? `${Math.round(Math.abs(v) * 10) / 10}M` : `${Math.round(Math.abs(v) * 1000)}K`}`; };
/** Someone's card: face, position and rating, and their name with what they are worth under it. */
function playerCard(p, { at = p.p, price, face, attrs = '', tag = 'span', cls = '', more = '' }) {
  const r = Math.round(p.r);
  return `<${tag} class="pcard ${r >= 80 ? 'gold' : r >= 70 ? 'silver' : 'bronze'}${cls}"${attrs}>${face}<em class="${lineOf(at)}"><strong>${r}</strong>${at}</em>${p.inj ? '<i class="hurt" title="Injured"></i>' : p.ban ? '<i class="bk red" title="Suspended"></i>' : ''}<b style="--n:${p.n.length}">${p.n}</b><span>${price}</span>${more}</${tag}>`;
}
const SLICE = { tv: 1, tickets: 2, wins: 3, prizes: 4, sales: 5, wages: 4, buys: 1, buildings: 5, scouts: 3 }; // the colour of each kind: always the same, whatever else there is
/** A pie chart with a list beside it. parts: [kind, name, sum]; cash: writes a sum. */
function pie(title, parts, cash) {
  const shown = parts.filter(([, , v]) => v >= 0.005), all = shown.reduce((s, [, , v]) => s + v, 0), share = (v) => { const p = v / all * 100; return p < 1 ? 'under 1%' : `${Math.round(p)}%`; };
  if (!all) return `<div><h4>${title}</h4><p class="note">Nothing yet</p></div>`;
  let at = 0;
  const spot = (u) => `${(50 + 48 * Math.sin(u * Math.PI * 2)).toFixed(2)} ${(50 - 48 * Math.cos(u * Math.PI * 2)).toFixed(2)}`;
  const slices = shown.map(([k, name, v]) => {
    const from = at, u = v / all, tip = `<title>${name}: ${cash(v)}, ${share(v)}</title>`;
    at += u;
    return u > 0.999 ? `<circle class="s${SLICE[k]}" cx="50" cy="50" r="48">${tip}</circle>` : `<path class="s${SLICE[k]}" d="M50 50L${spot(from)}A48 48 0 ${u > 0.5 ? 1 : 0} 1 ${spot(at)}Z">${tip}</path>`;
  }).join('');
  return `<div><h4>${title}: ${cash(all)}</h4><div class="pie"><svg viewBox="0 0 100 100" role="img" aria-label="${title}: ${shown.map(([, name, v]) => `${name} ${share(v)}`).join(', ')}">${slices}</svg>
    <ul>${shown.map(([k, name, v]) => `<li><i class="s${SLICE[k]}"></i><span>${name}</span><b>${cash(v)}</b><small>${share(v)}</small></li>`).join('')}</ul></div></div>`;
}
/** Your season so far, for the home page and the overview. */
function seasonFacts(c) {
  const { l } = c, r = table(l).find((x) => x.club === l.club), top = [...mine(c)].sort((a, b) => (b.gl || 0) - (a.gl || 0))[0], per = (n) => (r.p ? (n / r.p).toFixed(1) : '0');
  return [['Place', l.round ? ordinal(position(l)) : 'Not yet'], ['Won, drawn, lost', `${r.w}-${r.d}-${r.l}`], ['Goals', `${r.gf} : ${r.ga}`], ['Top scorer', top?.gl ? `${top.n} ${top.gl}` : 'Nobody yet'],
    ['Points a match', per(r.pts)], ['Goals a match', per(r.gf)], ['Matches left', l.rounds.length - l.round], ['Squad worth', cashIn(l.club)(mine(c).reduce((n, p) => n + valueOf(p), 0))]];
}
/** The way in on the home page: your best players, or what it is about. face(p, club): a picture of someone. */
export function careerTile(c, face) {
  if (!c || c.sacked) return `<span class="ct-head"><b>Career</b><span>Run a small club in the Premier Division or the Liga Primera. Sign players, win matches and become champions.</span></span><span class="crest-row">${CAREER_LEAGUES.flatMap((i) => LEAGUES[i].clubs.slice(0, 5)).map((i) => crest(i)).join('')}</span>`;
  const { l } = c, cash = cashIn(l.club);
  return `<span class="ct-head">${crest(l.club)}<span><b>Career</b><span>${CLUBS[l.club].name}, ${leagueName(c)}, season ${l.season}${finished(l) ? ' is over' : `, round ${l.round + 1} of ${l.rounds.length}`}</span></span><span class="ct-money"><b>${cash(spending(c))}</b><span>to spend</span></span></span>
    <span class="ct-mid"><span class="ct-two">${miniTable(l, 5)}<span class="ct-stats">${seasonFacts(c).slice(0, 4).map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join('')}
      <span class="w">The board wants<b>${goalText(c.goal)}</b><span class="meter${c.board < 30 ? ' low' : ''}" title="How happy they are: ${Math.round(c.board)} of 100"><i style="width:${c.board}%"></i></span></span></span></span></span>
    <span class="ct-players">${[...mine(c)].sort((a, b) => b.r - a.r).slice(0, 6).map((p) => playerCard(p, { price: cash(valueOf(p)), face: face(p, l.club) })).join('')}</span>`;
}

/** What the screen is showing. */
export const careerView = () => ({ tab: 'home', line: 'all', sort: 'r', who: 'can', page: 0, pick: null, swap: null, deal: null, offer: '', terms: null, wage: '', years: 3, clause: 'normal', more: null, asked: '', scoutFor: 'all', note: '', fresh: false });

/** Choosing a club. now: the career you have in this league already, which a new one replaces. */
function start(el, pick, now) {
  const { clubs } = LEAGUES[pick.league];
  el.innerHTML = `<div class="lg-head"><h2>Start a career</h2><p>Take a small club to the title.</p></div>
    <p class="note">You run the club and play its matches. Whichever club you pick, you start with an equally weak squad and ${START_MONEY} million. But that first team can get all the way to 99, and the better a season goes, the more they gain. Nobody in the league is above ${BASE_MAX} at first. Win matches and better players will want to join you.</p>
    <div class="row league-tabs"><label>League</label>${seg('league', CAREER_LEAGUES.map((i) => [i, LEAGUES[i].name]), pick.league)}</div>
    <div class="clubs">${clubs.map((i) => `<button data-set="club" data-to="${i}"${pick.club === i ? ' class="on"' : ''} aria-pressed="${pick.club === i}"><span class="badge">${crest(i)}${shirt(i)}</span><b>${CLUBS[i].name}</b></button>`).join('')}</div>
    <div class="row"><label>Season length</label>${seg('legs', [1, 2].map((v) => [v, `${(clubs.length - 1) * v} matches`]), pick.legs)}</div>
    ${now ? `<p class="note">You have one career in each league. A new one here replaces your career at ${CLUBS[now.l.club].name} (season ${now.l.season}). Your medals stay.</p>` : ''}
    <div class="cup-buttons"><button class="primary" data-act="start">Start your career at ${CLUBS[pick.club].name}</button>${now ? '<button class="secondary" data-act="back">Keep my career</button>' : ''}</div>`;
}

export function careerScreen(el, c, ui, pick, places, face) {
  if (!c || ui.fresh) { start(el, pick, c); return; }
  const { l } = c, us = l.club, sign = CLUBS[us].league === 2 ? '€' : '£', cash = cashIn(us), pay = (w) => `${sign}${w}K`;
  const rate = (p) => Math.round(p.r), stars = (p) => { const n = Math.max(1, Math.min(5, Math.round((p.t - 60) / 6))); return `<span class="stars5" title="How good they could get">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`; };
  const feels = (p) => (p.u ? 'Wants to leave' : p.h >= 80 ? 'Very happy' : p.h >= 55 ? 'Happy' : p.h >= 35 ? 'Not so happy' : 'Unhappy');
  const facts = (list) => `<dl>${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  const button = (p, act, on, cls) => ({ tag: 'button', cls: `${on ? ' on' : ''}${cls || ''}`, attrs: ` data-act="${act}" data-id="${p.id}" aria-expanded="${!!on}"` });

  const mood = (t) => `<span class="stars5" title="Patience">${'●'.repeat(t.left)}<i>${'●'.repeat(Math.max(0, 3 - t.left))}</i></span>`;
  const status = (text) => `<p class="note" role="status">${text}</p>`;
  /** Talking to someone about a contract. */
  const termsForm = (p, t) => {
    const years = Number(ui.years), ask = wageAsked(t, years, ui.clause), long = (n) => `${n} season${n > 1 ? 's' : ''}`;
    return `${status(ui.note || `${p.n} would like ${long(t.y)}.`)}
      <div class="row"><label for="ca-wage">Wage a week, in thousands</label><input id="ca-wage" type="number" min="1" step="1" value="${ui.wage}"></div>
      <div class="row"><label>Seasons</label>${seg('years', YEARS.map((n) => [n, n]), years)}</div>
      <div class="row"><label>Buyout clause</label>${seg('clause', Object.entries(CLAUSES).map(([k, n]) => [k, `${{ low: 'Low', normal: 'Normal', high: 'High' }[k]}, ${cash(valueOf(p) * n)}`]), ui.clause)}</div>
      <div class="row"><label>Patience</label>${mood(t)}</div>
      <div class="file-buttons">${act('sign', p.id, 'Offer this contract')}${act('please', p.id, `Pay what they ask, ${pay(ask)}`)}</div>`;
  };
  /** Talking to a club about someone, and then to the player. */
  const talks = (p, club) => {
    const why = blocked(c, p.id), t = why ? null : talkOf(c, p.id);
    if (!t) return status(ui.note || why);
    if (t.fee !== null) return `${club === null ? '' : `<p class="note">Fee agreed: <b>${cash(t.fee)}</b>. You pay it once ${p.n} signs. Agree before your next match.</p>`}${termsForm(p, t)}`;
    return `${status(ui.note || `${CLUBS[club].name} want ${cash(t.ask)} for ${p.n}. Offer less and see what they say.`)}
      <div class="row"><label for="ca-fee">Your offer in millions</label><input id="ca-fee" type="number" min="0" step="0.1" value="${ui.offer}"></div>
      <div class="row"><label>Patience</label>${mood(t)}</div>
      <div class="file-buttons">${act('bid', p.id, 'Make the offer')}${act('take', p.id, `Pay what they ask, ${cash(t.ask)}`)}${act('clause', p.id, `Pay the buyout clause, ${cash(p.x)}`)}</div>`;
  };

  const prizes = (s) => (s.boot ? `Golden boot: ${s.boot} goals${s.ours[0] ? ' (yours!)' : ''}. Player of the season: ${s.star}${s.ours[1] ? ' (yours!)' : ''}.` : '');
  const ask = c.sacked ? null : pressAsks(c), press = !ask ? (ui.note && ui.tab === 'home' ? status(ui.note) : '') : `<div class="press"><b>A question from the press</b><p>${ask.ask}</p>${ask.answers.map((text, i) => act('press', i, text)).join('')}</div>`;
  const chosen = c.level || ui, boost = boostFor(chosen.difficulty, chosen.keeper), called = (k) => LEVELS.find(([v]) => v === k)[1];
  const home = () => {
    if (c.sacked) return `<div class="lg-grid"><div><h3>You’ve been sacked</h3><p class="note">The board wanted: ${goalText(c.goal).toLowerCase()}. That didn’t work out this time.</p>${act('reset', '', 'Start a new career', 'primary')}</div>${news()}</div>`;
    const f = nextMatch(c), cup = f && f.kind !== 'league', label = !f ? '' : cup ? `${cupName(c, f.kind)}, ${roundName(f.b).toLowerCase()}` : `Round ${l.round + 1}`, side = (club, where) => `<div>${crest(club)}<b>${CLUBS[club].name}</b><small>${where}, overall ${Math.round(strength(squadOf(c, club)))}</small></div>`;
    const main = f ? `<h3>${cup ? label : 'Next match'}</h3><div class="versus">${side(f.home, 'Home')}<span>v</span>${side(f.away, 'Away')}</div>
        ${cup ? `<p class="note">${rules(f)}</p>` : ''}${act('play', '', cup ? 'Play the cup match' : `Play round ${l.round + 1}`, 'primary')}${act('skip', '', 'Skip it, just give me a result')}`
      : `<h3>${position(l) === 1 ? `${CLUBS[us].name} are champions!` : `You finished ${ordinal(position(l))}`}</h3>${position(l) <= 3 ? `<div class="medal-won">${medalIcon(position(l))}</div>` : ''}<p class="note">${CLUBS[table(l)[0].club].name} won the league. Titles so far: ${l.titles}. ${c.past.at(-1) ? prizes(c.past.at(-1)) : ''} You can choose a new level. Players get a year older, contracts of one season run out, and the transfer window opens again.</p>
        <div class="row"><label>Season length</label>${seg('legs', [1, 2].map((v) => [v, `${(inLeague(c).length - 1) * v} matches`]), pick.legs)}</div>${act('next', '', `Start season ${l.season + 1}`, 'primary')}`;
    const win = budget(c, boost), level = `<h3 class="more">Your level</h3>
      ${c.level ? `<p class="note">Opponents: <b>${called(chosen.difficulty)}</b>. Opponent keeper: <b>${called(chosen.keeper)}</b>. Fixed until this season is over.</p>` : `<p class="note"><b>Choose well: you pick this once a season.</b> It is fixed from your next kick-off until the season is over.</p>
      <div class="row"><label>Opponents</label>${seg('difficulty', LEVELS, ui.difficulty)}</div>
      <div class="row"><label>Opponent keeper</label>${seg('keeper', LEVELS, ui.keeper)}</div>`}
      <div class="row"><label>Half length</label>${seg('half', [[120, '2 min'], [240, '4 min'], [360, '6 min']], ui.half)}</div>
      <p class="note">At this level everything goes <b>${boost}x</b> as fast as on Normal: how quickly your players get better, how soon stars want to join, and what you earn (a home win brings in <b>${cash(win.tv + win.gate + win.win)}</b>). Prices and wages stay the same. A match you skip counts as Normal at most.${!c.level && boost < boostFor(ui.difficulty, 'world') ? ` Put the opponent keeper on ${ui.difficulty === 'normal' ? 'Normal' : 'Pro'} or higher to get the full <b>${boostFor(ui.difficulty, 'world')}x</b>.` : ''}</p>`;
    return `<div class="lg-grid"><div>${press}${f && !c.level ? level : ''}${main}${f && c.level ? level : ''}
      <h3 class="more">The board</h3><p class="note">They want: <b>${goalText(c.goal)}</b></p><div class="row"><label>How happy they are</label><div class="meter${c.board < 30 ? ' low' : ''}" title="${Math.round(c.board)} of 100"><i style="width:${c.board}%"></i></div></div>
      ${c.board < 30 ? '<p class="note">Careful: if this runs out, you’re sacked.</p>' : ''}</div>${news()}</div>`;
  };
  const zones = division(c) === 1 ? { up: 4, down: MOVERS } : { up: MOVERS };
  /** The right half of the overview: the papers, the table around you, your season and what comes next. */
  const news = () => {
    const next = l.rounds.slice(l.round, l.round + 4).map((ms, i) => ({ r: l.round + 1 + i, m: ms.find((m) => m.home === us || m.away === us) })).filter(({ m }) => m), rows = table(l), form = rows.find((r) => r.club === us).form;
    return `<div><h3>News</h3><ul class="lg-list">${headlines(c, 4).map((t) => `<li><span>${t}</span></li>`).join('')}${c.news.slice(0, 5).map((n) => `<li class="ours"><span>${n.t}</span><small>S${n.s} R${n.r}</small></li>`).join('')}</ul>
      <h3 class="more">Table</h3>${tableHTML(l, { rows: 6, few: true, ...zones })}
      <h3 class="more">Your season${form.length ? lastFive(form) : ''}</h3><dl class="season">${seasonFacts(c).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      ${next.length ? `<h3 class="more">Coming up</h3><ul class="lg-list">${next.map(({ r, m }) => { const foe = m.home === us ? m.away : m.home; return `<li><span>${crest(foe)}${CLUBS[foe].name} <small>${m.home === us ? 'at home' : 'away'}${l.round ? `, ${ordinal(rows.findIndex((x) => x.club === foe) + 1)}` : ''}</small></span><small>Round ${r}</small></li>`; }).join('')}</ul>` : ''}</div>`;
  };

  const squad = () => {
    const { eleven, bench } = lineup(c, places), rest = mine(c).filter((p) => !eleven.includes(p) && !bench.includes(p)).sort((a, b) => b.r - a.r);
    const card = (p, at) => {
      const on = ui.pick === p.id;
      return `${playerCard(p, { at, price: cash(valueOf(p)), face: face(p, us), more: `<u title="Energy ${Math.round(p.e)}%"><s style="width:${p.e}%"${p.e < 75 ? ' class="low"' : ''}></s></u>${p.l ? '<small>For sale</small>' : p.u ? '<small>Wants to leave</small>' : p === captainOf(c) ? '<small>Captain</small>' : !p.o && p.x < valueOf(p) * 1.6 ? '<small>Low clause</small>' : ''}`, ...button(p, 'pick', on, ui.swap === p.id ? ' swap' : '') })}
        ${on ? `<div class="pinfo">${facts([['Position', p.p], ['Age', p.a], ['Potential', stars(p)], ['Energy', `${Math.round(p.e)}%`], ['Matches', p.m], ['Goals', p.g], ['Mood', feels(p)], ['At the club', p.o ? 'From the start' : p.y ? `${p.y} season${p.y === 1 ? '' : 's'}` : 'New'], ['Contract', `${p.c} season${p.c === 1 ? '' : 's'}`], ['Wage a week', pay(p.w)], ['Buyout clause', cash(p.x)]])}
        ${p.inj || p.ban ? `<p class="note">${p.inj ? 'Injured' : 'Suspended'} for ${p.inj || p.ban} more match${(p.inj || p.ban) > 1 ? 'es' : ''}.</p>` : ''}<div class="file-buttons">${act('swap', p.id, 'Swap with…')}${act('captain', p.id, p === captainOf(c) ? 'Remove as captain' : 'Make captain')}${act('sale', p.id, p.l ? 'Not for sale' : 'Put up for sale')}${act('terms', p.id, ui.terms === p.id ? 'Stop talking' : 'Talk about a new contract')}${act('release', p.id, 'Let go for free')}</div>${ui.terms === p.id ? `<div class="talks">${talkOf(c, p.id) ? termsForm(p, talkOf(c, p.id)) : status(ui.note || blocked(c, p.id))}</div>` : ''}</div>` : ''}`;
    };
    const group = (title, list) => (list.length ? `<h3 class="more">${title}</h3><div class="pcards">${list.join('')}</div>` : '');
    return `<div class="row"><label>Who plays</label>${seg('auto', [['true', 'Best team'], ['false', 'My choice']], c.auto)}</div>
      <p class="note" role="status">${(ui.terms === null && ui.note) || (ui.swap ? 'Now click who they trade places with.' : 'Click a player to swap, sell or keep them. The formation is on the Tactics page. You can still change everything before each match.')}</p>
      ${group('Starting eleven', eleven.map((p, i) => card(p, places[i])))}${group('Bench', bench.map((p) => card(p)))}${group('Not in the squad', rest.map((p) => card(p)))}`;
  };

  const deals = () => {
    const open = windowOpen(c), all = [...Object.entries(c.squads).filter(([id]) => Number(id) !== us).flatMap(([id, s]) => s.map((p) => ({ p, club: Number(id) }))), ...c.free.map((p) => ({ p, club: null }))]
      .filter(({ p, club }) => (ui.line === 'all' || lineOf(p.p) === ui.line) && (ui.who === 'free' ? club === null : ui.who === 'all' || (p.r < reach(c) + 1 && (club === null || valueOf(p) <= spending(c)))));
    const price = (x) => (x.club === null ? 0 : valueOf(x.p));
    all.sort((x, y) => (ui.sort === 'price' ? price(x) - price(y) : ui.sort === 'a' ? x.p.a - y.p.a : y.p[ui.sort] - x.p[ui.sort]) || y.p.r - x.p.r);
    const pages = Math.max(1, Math.ceil(all.length / PAGE)), page = Math.min(ui.page, pages - 1);
    const name = (id) => (id === null ? 'Free agent' : CLUBS[id].name);
    const card = ({ p, club, left }) => {
      const on = ui.deal === p.id;
      return `${playerCard(p, { price: club === null ? 'Free' : cash(valueOf(p)), face: face(p, club), more: left ? `<small>${left} match${left > 1 ? 'es' : ''} left</small>` : '', ...button(p, 'deal', on) })}
        ${on ? `<div class="pinfo">${facts([['Club', club === null ? (left ? 'Found by your scout' : 'Free agent') : CLUBS[club].name], ['Age', p.a], ['Potential', stars(p)], ['Goals', p.g], ...(club === null ? [] : [['Buyout clause', cash(p.x)]])])}
        <div class="talks">${talks(p, club)}</div></div>` : ''}`;
    };
    return `<p class="note">${windowText(c)} ${open ? '' : 'Free agents can always join.'} Pay a player’s buyout clause and their club can’t say no. Other clubs can do the same to you.</p><p class="note">Your spending budget is <b>${cash(spending(c))}</b>. You pay <b>${cash(wageBill(c) / 1000)}</b> in wages a week and may go up to <b>${cash(wageBudget(c) / 1000)}</b>. Players rated up to <b>${reach(c)}</b> will come to you, and every win raises that.</p>
      ${c.offers.length ? `<h3>Offers for your players</h3><ul class="lg-list offers">${c.offers.map((o) => { const { p } = find(c, o.id); return `<li><span>${CLUBS[o.club].name} offer <b>${cash(o.fee)}</b> for ${p.n} (${p.p}, ${rate(p)})</span><span class="file-buttons">${ui.more === o.id ? `<label for="ca-more">Ask for, in millions</label><input id="ca-more" type="number" min="0" step="0.1" value="${ui.asked}">${act('ask', o.id, 'Ask')}` : act('more', o.id, 'Ask for more')}${act('yes', o.id, 'Sell')}${act('no', o.id, 'Turn down')}</span></li>`; }).join('')}</ul>` : ''}
      ${ui.note && ui.deal === null ? `<p class="note" role="status">${ui.note}</p>` : ''}
      <h3 class="more">Scout</h3>
      ${c.found.length ? `<p class="note">Your scout found these. Only you know about them for a few matches, and they cost no fee.</p><div class="pcards">${c.found.map((p) => card({ p, club: null, left: p.f })).join('')}</div>` : ''}
      ${c.scout ? `<p class="note">Your scout is away and back in ${c.scout.left} match${c.scout.left > 1 ? 'es' : ''}.</p>` : `<p class="note">Send a scout to find three young talents before other clubs do. It takes 3 matches.</p><div class="row"><label>Look for</label>${seg('scoutFor', LINES, ui.scoutFor)}</div>${act('scout', '', `Send the scout, ${cash(SCOUT_COST)}`)}`}
      <h3 class="more">Find players</h3>
      <div class="row"><label>Position</label>${seg('line', LINES, ui.line)}</div>
      <div class="row"><label>Show</label>${seg('who', [['can', 'I can get'], ['free', 'Free agents'], ['all', 'Everyone']], ui.who)}</div>
      <div class="row"><label>Order</label>${seg('sort', Object.entries(SORTS), ui.sort)}</div>
      ${all.length ? `<div class="pcards">${all.slice(page * PAGE, page * PAGE + PAGE).map(card).join('')}</div>` : '<p class="note">Nobody like that right now.</p>'}
      <div class="pages">${page ? `<button class="secondary" data-set="page" data-to="${page - 1}">Previous</button>` : '<span></span>'}<span>Page ${page + 1} of ${pages}</span>${page < pages - 1 ? `<button class="secondary" data-set="page" data-to="${page + 1}">Next</button>` : '<span></span>'}</div>
      <h3 class="more">Latest transfers</h3><ul class="lg-list">${c.deals.slice(0, 15).map((m) => `<li${m.from === us || m.to === us ? ' class="me"' : ''}><span>${m.n} <small>(${m.p}, ${m.v})</small> ${name(m.from)} → ${name(m.to)}</span><span>${m.fee ? cash(m.fee) : 'Free'}${m.clause ? ' <small>clause</small>' : ''}</span></li>`).join('') || '<li>Nobody has moved yet</li>'}</ul>`;
  };

  /** The pitch and the game plan: main.js fills them in. */
  const tactics = () => `<p class="note" role="status">${ui.note || 'Drag a player to where you want them, or onto a team-mate to swap the two. Bring in others on the Squad page. You use the same plan in your other 11v11 matches.'}</p>
    <div class="sheet-cols"><div id="career-pitch" class="team-pitch"></div><div id="career-plan" class="tactics-form"></div></div>`;

  /** Where the money comes from and goes to, and what everybody earns. */
  const money = () => {
    const b = budget(c, boost), bill = wageBill(c), most = wageBudget(c), { now, before } = c.books, week = (k) => cash(k / 1000);
    const line = (k, v) => `<li><span>${k}</span><span>${v}</span></li>`, sum = (books) => Object.values(books).reduce((s, v) => s + v, 0);
    const row = (name, at) => `<tr><td>${name}</td><td>${cash(at(now))}</td>${before ? `<td>${cash(at(before))}</td>` : ''}</tr>`;
    const f = forecast(c, boost), side = (sign) => Object.entries(BOOKS).map(([k, name]) => [k, name, (f.kinds[k] || 0) * sign]);
    const outlook = `<h3 class="more">${f.left ? 'This season, predicted' : 'This season'}</h3>
      <div class="sums"><div><small>You earn</small><b>${cash(f.earned)}</b></div><span>−</span><div><small>You spend</small><b>${cash(f.spent)}</b></div><span>=</span><div class="${f.profit < 0 ? 'loss' : 'gain'}"><small>${f.left ? 'Predicted ' : ''}${f.profit < 0 ? 'loss' : 'profit'}</small><b>${cash(Math.abs(f.profit))}</b></div></div>
      <p class="note">${f.left ? `If you win about ${f.wins} of your last ${f.left} league match${f.left > 1 ? 'es' : ''} and finish ${ordinal(f.place)}, you end the season with <b>${cash(f.end)}</b> in the bank${f.end < 0 ? '. <b>That is debt: sell someone or cut wages</b>' : ''}. Cup prizes and transfers still to come aren’t counted.` : 'The season is over: this is how it turned out.'}</p>
      <div class="pies">${pie('Money in', side(1), cash)}${pie('Money out', side(-1), cash)}</div>`;
    return `<dl class="season">${[['In the bank', cash(c.money)], ['Spending budget', cash(spending(c))], ['Wages a week', week(bill)], ['Wage budget a week', week(most)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <div class="row"><label>Wage budget used</label><div class="meter${bill > most * 0.9 ? ' low' : ''}" title="${week(bill)} of ${week(most)}"><i style="width:${Math.min(100, bill / most * 100)}%"></i></div></div>
      <p class="note">The spending budget is for players, buildings and scouts. The board keeps back ${cash(keptBack(c))} for wages${c.board < 40 ? ', more than usual because they are not happy with you' : ''}. Win more and the wage budget grows. It only counts for new players: your own can always get a new contract.</p>
      ${outlook}
      <div class="lg-grid under"><div><h3>Every round</h3><ul class="lg-list">${line('TV', cash(b.tv))}${line('Tickets, home matches', cash(b.gate))}${line('Bonus for a win', cash(b.win))}${line('Wages', cash(-b.wages))}</ul>
        <h3 class="more">Your seasons in money</h3><table class="wages"><thead><tr><th>In and out</th><th>This season</th>${before ? '<th>Last season</th>' : ''}</tr></thead><tbody>${Object.entries(BOOKS).map(([k, name]) => row(name, (books) => books[k] || 0)).join('')}</tbody><tfoot>${row('Total', sum)}</tfoot></table>
        <h3 class="more">Prize money</h3><ul class="lg-list">${[...new Set([1, 4, 10, inLeague(c).length])].map((n) => line(n === 1 ? 'Winning the league' : `Finishing ${ordinal(n)}`, cash(prizeMoney(n, division(c)) * boost))).join('')}</ul></div>
      <div><h3>Everyone’s wages</h3><p class="note">Click a player to talk about a new contract.</p><table class="wages"><thead><tr><th>Player</th><th>Rating</th><th>Contract</th><th>A week</th><th>A season</th></tr></thead>
        <tbody>${[...mine(c)].sort((x, y) => y.w - x.w || y.r - x.r).map((p) => `<tr><td><button class="link" data-act="wage" data-id="${p.id}">${p.n}</button> <small>${p.p}</small></td><td>${rate(p)}</td><td${p.c <= 1 ? ' class="low"' : ''}>${p.c} season${p.c === 1 ? '' : 's'}</td><td>${pay(p.w)}</td><td>${cash(p.w * 38 / 1000)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td>All ${mine(c).length} players</td><td></td><td></td><td>${week(bill)}</td><td>${cash(bill * 38 / 1000)}</td></tr></tfoot></table></div></div>`;
  };

  const club = () => {
    const about = { ground: 'More fans, so more money from home matches', training: 'Your players get better faster', youth: 'Better youngsters every season' };
    return `<div class="lg-grid"><div><h3>Buildings</h3><ul class="lg-list offers">${Object.entries(UPGRADES).map(([k, name]) => { const cost = upgradeCost(c, k); return `<li><span><b>${name}, level ${c[k]}</b><br><small>${about[k]}</small></span><span>${cost === null ? 'Best there is' : `<button class="secondary" data-act="upgrade" data-id="${k}"${cost > spending(c) ? ' disabled' : ''}>Upgrade, ${cash(cost)}</button>`}</span></li>`; }).join('')}</ul></div>
      <div><h3>Training</h3><p class="note">The group you pick gets better faster. Fitness gives back more energy after a match.</p>${seg('focus', [['all', 'Everyone'], ['GK', 'Keepers'], ['DEF', 'Defence'], ['MID', 'Midfield'], ['FWD', 'Attack'], ['fitness', 'Fitness']], c.focus)}</div>
      <div class="all"><h3>Your seasons</h3><ul class="lg-list">${[...c.past].reverse().slice(0, 12).map((s) => `<li><span>Season ${s.s}${s.div === 2 ? ', second division' : ''}<br><small>${prizes(s)}</small></span><span>${s.place === 1 ? '<b>Champions</b>' : ordinal(s.place)}</span></li>`).join('') || '<li>Your first season is still going</li>'}</ul></div></div>
      ${ui.note ? `<p class="note" role="status">${ui.note}</p>` : ''}`;
  };

  /** What is at stake in a cup match. */
  function rules(f) {
    if (f.before) return `You ${f.before[0] > f.before[1] ? 'won' : f.before[0] < f.before[1] ? 'lost' : 'drew'} the first leg ${f.before.join('-')}. The goals of both legs count together. If that’s level, the next goal wins.`;
    if (f.golden) return 'Lose and you’re out. If it’s level at full time, the next goal wins.';
    return f.b.table && f.b.round < phaseOf(c, f.b).rounds.length ? `${f.b.round ? `You are ${ordinal(position(phaseOf(c, f.b)))} in the table. ` : ''}The first ${GO_ON} go on after six matches.` : 'You play them twice, at home and away. The goals of both legs count together.';
  }
  const cups = () => {
    const show = (kind, b) => {
      if (!b) return kind === 'euro' ? '<div><h3>European Nights</h3><p class="note">Finish in the first four of the first division to play the best clubs from abroad next season: six matches in a table, then ties at home and away.</p></div>' : '';
      const over = cupDone(b), tie = tieIn(c, b), last = b.round - 1, first = b.rounds[over ? last : b.round], phase = phaseOf(c, b), started = phase && b.round >= phase.rounds.length;
      const list = (round) => `<ul class="lg-list">${b.rounds[round].map((m, i) => {
        const done = round < b.round, was = firstLeg(b, round, i), legs = !was ? '' : done ? `${total(m, was).join(' - ')} over both` : `first leg ${was.ag} - ${was.hg}`;
        return `<li${m.home === us || m.away === us ? ' class="me"' : ''}><span>${CLUBS[m.home].name} v ${CLUBS[m.away].name}${m.golden ? ' <small>golden goal</small>' : ''}</span><span>${legs ? `<small>${legs}</small> ` : ''}${done ? `${m.hg} - ${m.ag}` : ''}</span></li>`;
      }).join('')}</ul>`;
      const standing = phase ? `<h4>Table</h4>${tableHTML(phase, { few: true, up: GO_ON })}<p class="note keys"><i class="up"></i>The first ${GO_ON} go on to the quarter-finals.</p>` : '';
      const winner = over && (first[0].hg > first[0].ag ? first[0].home : first[0].away);
      return `<div><h3>${cupName(c, kind)}</h3><p class="note">${over ? `${CLUBS[winner].name} won it.` : tie ? 'You are still in.' : 'You are out.'} Winner’s medal: gold, the other finalist: silver, the losing semi-finalists: bronze.</p>
        ${started ? '' : standing}${over ? '' : `<h4>${roundName(b)}, next</h4>${list(b.round)}`}${last >= 0 ? `<h4>${roundName(b, last)}, results</h4>${list(last)}` : ''}${started ? standing : ''}</div>`;
    };
    return `<div class="lg-grid">${show('cup', c.cup)}${show('euro', c.euro)}</div>`;
  };
  const standings = () => `<h3>Table</h3>${tableHTML(l, zones)}<p class="note keys">${division(c) === 1 ? `<i class="up"></i>The first four play European Nights next season. <i class="down"></i>The last ${MOVERS} go down to the second division.` : `<i class="up"></i>The first ${MOVERS} go up to the first division.`}</p>
    <div class="lg-grid under"><div>${l.round ? `<h3>Round ${l.round} results</h3>${resultsHTML(l)}` : `<h3>Round 1 matches</h3>${comingHTML(l)}`}</div><div><h3>Top scorers</h3><ul class="lg-list">${careerScorers(c, 10).map((s) => `<li${s.club === us ? ' class="me"' : ''}><span>${s.name} <small>${CLUBS[s.club].name}</small></span><span>${s.goals}</span></li>`).join('') || '<li>No goals yet</li>'}</ul></div></div>`;

  const other = CAREER_LEAGUES.map((i) => [i, LEAGUES[i].name]);
  el.innerHTML = `<div class="row league-tabs"><label>League</label>${seg('league', other, pick.league)}</div>
    <div class="ca-head">${crest(us)}<div><h2>${CLUBS[us].name}</h2><p>${leagueName(c)}, season ${l.season}${finished(l) ? ' is over' : `, round ${l.round + 1} of ${l.rounds.length}`}${l.round ? `, ${ordinal(position(l))}` : ''}</p></div>
      <dl><div><dt>To spend</dt><dd>${cash(spending(c))}</dd></div><div><dt>Overall</dt><dd>${Math.round(strength(mine(c)))}</dd></div><div><dt>Can sign up to</dt><dd>${reach(c)}</dd></div></dl>${act('fresh', '', 'New career')}</div>
    <div class="seg ca-tabs">${TABS.map(([k, name]) => `<button data-set="tab" data-to="${k}"${ui.tab === k ? ' class="on"' : ''}>${name}${k === 'deals' && c.offers.length ? ` (${c.offers.length})` : ''}</button>`).join('')}</div>
    <div class="ca-body">${({ home, squad, tactics, deals, money, club, cups, table: standings })[ui.tab]()}</div>`;
}
