// Draws the Career screen: overview, squad, transfers, club and table.
import { CLUBS, LEAGUES } from './sim/teams.js';
import { crest } from './crest.js';
import { fixture, finished, position, table } from './sim/league.js';
import { shirt, ordinal, tableHTML, resultsHTML } from './leagueUI.js';
import {
  CAREER_LEAGUES, START_MONEY, BASE_MAX, UPGRADES, mine, strength, goalText, windowOpen, windowText, lineup, lineOf, reach, valueOf, newWage, find,
  upgradeCost, budget, prizeMoney, careerScorers,
} from './sim/career.js';

const TABS = [['home', 'Overview'], ['squad', 'Squad'], ['deals', 'Transfers'], ['club', 'Club'], ['table', 'Table']];
const LINES = [['all', 'All'], ['GK', 'Keepers'], ['DEF', 'Defenders'], ['MID', 'Midfielders'], ['FWD', 'Forwards']];
const SORTS = { r: 'Best', t: 'Most promising', price: 'Cheapest', a: 'Youngest' };
const PAGE = 12;
const seg = (key, list, on) => `<div class="seg">${list.map(([v, name]) => `<button data-set="${key}" data-to="${v}"${String(on) === String(v) ? ' class="on"' : ''}>${name}</button>`).join('')}</div>`;
const act = (action, id, name, cls = 'secondary') => `<button class="${cls}" data-act="${action}"${id === '' ? '' : ` data-id="${id}"`}>${name}</button>`;

/** What the screen is showing. */
export const careerView = () => ({ tab: 'home', line: 'all', sort: 'r', who: 'can', page: 0, pick: null, swap: null, deal: null, offer: '', note: '' });

function start(el, pick) {
  const { clubs } = LEAGUES[pick.league];
  el.innerHTML = `<div class="lg-head"><h2>Start a career</h2><p>Take a small club to the title.</p></div>
    <p class="note">You run the club and play its matches. Whichever club you pick, you start with the same weak squad and ${START_MONEY} million. Nobody in the league is above ${BASE_MAX} at first. Win matches and better players will want to join you.</p>
    <div class="row league-tabs"><label>League</label>${seg('league', CAREER_LEAGUES.map((i) => [i, LEAGUES[i].name]), pick.league)}</div>
    <div class="clubs">${clubs.map((i) => `<button data-set="club" data-to="${i}"${pick.club === i ? ' class="on"' : ''} aria-pressed="${pick.club === i}"><span class="badge">${crest(i)}${shirt(i)}</span><b>${CLUBS[i].name}</b></button>`).join('')}</div>
    <div class="row"><label>Season length</label>${seg('legs', [1, 2].map((v) => [v, `${(clubs.length - 1) * v} matches`]), pick.legs)}</div>
    <button class="primary" data-act="start">Start your career at ${CLUBS[pick.club].name}</button>`;
}

export function careerScreen(el, c, ui, pick, places) {
  if (!c) { start(el, pick); return; }
  const { l } = c, us = l.club, sign = CLUBS[us].league === 2 ? '€' : '£';
  const cash = (v) => `${v < 0 ? '-' : ''}${sign}${Math.abs(v) >= 1 ? `${Math.round(Math.abs(v) * 10) / 10}M` : `${Math.round(Math.abs(v) * 1000)}K`}`, pay = (w) => `${sign}${w}K`;
  const rate = (p) => Math.round(p.r), stars = (p) => { const n = Math.max(1, Math.min(5, Math.round((p.t - 60) / 6))); return `<span class="stars5" title="How good they could get">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`; };
  const state = (p) => (p.inj ? `<i class="hurt" title="Injured"></i> ${p.inj}` : p.ban ? `<i class="bk red" title="Suspended"></i> ${p.ban}` : `${Math.round(p.e)}%`);

  const home = () => {
    if (c.sacked) return `<div class="lg-grid"><div><h3>You’ve been sacked</h3><p class="note">The board wanted: ${goalText(c.goal).toLowerCase()}. That didn’t work out this time.</p>${act('reset', '', 'Start a new career', 'primary')}</div>${news()}</div>`;
    const f = fixture(l), side = (club, where) => `<div>${crest(club)}<b>${CLUBS[club].name}</b><small>${where}, overall ${Math.round(strength(c.squads[club]))}</small></div>`;
    const main = f ? `<h3>Next match</h3><div class="versus">${side(f.home, 'Home')}<span>v</span>${side(f.away, 'Away')}</div>
        ${act('play', '', `Play round ${l.round + 1}`, 'primary')}${act('skip', '', 'Skip it, just give me a result')}`
      : `<h3>${position(l) === 1 ? `${CLUBS[us].name} are champions!` : `You finished ${ordinal(position(l))}`}</h3><p class="note">${CLUBS[table(l)[0].club].name} won the league. Titles so far: ${l.titles}. Players get a year older, contracts of one season run out, and the transfer window opens again.</p>
        <div class="row"><label>Season length</label>${seg('legs', [1, 2].map((v) => [v, `${(LEAGUES[CLUBS[us].league].clubs.length - 1) * v} matches`]), pick.legs)}</div>${act('next', '', `Start season ${l.season + 1}`, 'primary')}`;
    return `<div class="lg-grid"><div>${main}
      <h3 class="more">The board</h3><p class="note">They want: <b>${goalText(c.goal)}</b></p><div class="row"><label>How happy they are</label><div class="meter${c.board < 30 ? ' low' : ''}" title="${Math.round(c.board)} of 100"><i style="width:${c.board}%"></i></div></div>
      ${c.board < 30 ? '<p class="note">Careful: if this runs out, you’re sacked.</p>' : ''}</div>${news()}</div>`;
  };
  const news = () => `<div><h3>News</h3><ul class="lg-list">${c.news.slice(0, 12).map((n) => `<li><span>${n.t}</span><small>S${n.s} R${n.r}</small></li>`).join('')}</ul></div>`;

  const squad = () => {
    const { eleven, bench } = lineup(c, places), rest = mine(c).filter((p) => !eleven.includes(p) && !bench.includes(p)).sort((a, b) => b.r - a.r);
    const row = (p, at) => {
      const on = ui.pick === p.id;
      return `<tr class="who${on ? ' on' : ''}${ui.swap === p.id ? ' swap' : ''}" data-act="pick" data-id="${p.id}" tabindex="0"><td>${at}</td><td class="name">${p.n}${p.l ? ' <small>for sale</small>' : ''}</td><td>${p.p}</td><td><b>${rate(p)}</b></td><td class="wide">${stars(p)}</td><td>${p.a}</td><td>${state(p)}</td><td class="wide">${p.m} / ${p.g}</td><td class="wide">${p.c}</td><td>${cash(valueOf(p))}</td></tr>
        ${on ? `<tr class="deal"><td colspan="10"><div class="file-buttons">${act('swap', p.id, 'Swap with…')}${act('sale', p.id, p.l ? 'Not for sale' : 'Put up for sale')}${act('renew', p.id, `New contract (${pay(newWage(p))} a week)`)}${act('release', p.id, 'Let go for free')}</div><p class="note">Contract: ${p.c} season${p.c === 1 ? '' : 's'} left at ${pay(p.w)} a week.</p></td></tr>` : ''}`;
    };
    return `<div class="row"><label>Formation</label>${seg('formation', ui.formations.map((f) => [f, f]), ui.formation)}</div>
      <div class="row"><label>Who plays</label>${seg('auto', [['true', 'Best team'], ['false', 'My choice']], c.auto)}</div>
      <p class="note" role="status">${ui.note || (ui.swap ? 'Now click who they trade places with.' : 'Click a player to swap, sell or keep them. You can still change the team before each match.')}</p>
      <table class="league people"><tr><th></th><th class="name">Player</th><th>Pos</th><th>Rating</th><th class="wide">Potential</th><th>Age</th><th>Energy</th><th class="wide">Played / goals</th><th class="wide">Contract</th><th>Value</th></tr>
      ${eleven.map((p, i) => row(p, places[i])).join('')}<tr><th colspan="10" class="name">Bench</th></tr>${bench.map((p) => row(p, '')).join('')}${rest.length ? `<tr><th colspan="10" class="name">Not in the squad</th></tr>${rest.map((p) => row(p, '')).join('')}` : ''}</table>`;
  };

  const deals = () => {
    const open = windowOpen(c), all = [...Object.entries(c.squads).filter(([id]) => Number(id) !== us).flatMap(([id, s]) => s.map((p) => ({ p, club: Number(id) }))), ...c.free.map((p) => ({ p, club: null }))]
      .filter(({ p, club }) => (ui.line === 'all' || lineOf(p.p) === ui.line) && (ui.who === 'free' ? club === null : ui.who === 'all' || (p.r < reach(c) + 1 && (club === null || valueOf(p) <= c.money))));
    const price = (x) => (x.club === null ? 0 : valueOf(x.p));
    all.sort((x, y) => (ui.sort === 'price' ? price(x) - price(y) : ui.sort === 'a' ? x.p.a - y.p.a : y.p[ui.sort] - x.p[ui.sort]) || y.p.r - x.p.r);
    const pages = Math.max(1, Math.ceil(all.length / PAGE)), page = Math.min(ui.page, pages - 1);
    const row = ({ p, club }) => `<tr class="who${ui.deal === p.id ? ' on' : ''}" data-act="deal" data-id="${p.id}" tabindex="0"><td>${p.p}</td><td class="name">${p.n}</td><td><b>${rate(p)}</b></td><td class="wide">${stars(p)}</td><td>${p.a}</td><td class="name wide">${club === null ? 'Free agent' : CLUBS[club].name}</td><td>${club === null ? 'Free' : cash(valueOf(p))}</td></tr>
      ${ui.deal === p.id ? `<tr class="deal"><td colspan="7">${club === null ? `<div class="file-buttons">${act('bid', p.id, 'Sign them')}</div>` : `<div class="file-buttons"><label for="ca-fee">Your offer in millions</label><input id="ca-fee" type="number" min="0" step="0.1" value="${ui.offer}">${act('bid', p.id, 'Make the offer')}</div>`}<p class="note" role="status">${ui.note || `They would earn ${pay(newWage(p))} a week${club === null ? '' : `. Plays for ${CLUBS[club].name}`}.`}</p></td></tr>` : ''}`;
    return `<p class="note">${windowText(c)} ${open ? '' : 'Free agents can always join.'}</p><p class="note">You have <b>${cash(c.money)}</b>. Players rated up to <b>${reach(c)}</b> will come to you, and every win raises that.</p>
      ${c.offers.length ? `<h3>Offers for your players</h3><ul class="lg-list offers">${c.offers.map((o) => { const { p } = find(c, o.id); return `<li><span>${CLUBS[o.club].name} offer <b>${cash(o.fee)}</b> for ${p.n} (${p.p}, ${rate(p)})</span><span class="file-buttons">${act('yes', o.id, 'Sell')}${act('no', o.id, 'Turn down')}</span></li>`; }).join('')}</ul>` : ''}
      ${ui.note && ui.deal === null ? `<p class="note" role="status">${ui.note}</p>` : ''}
      <h3 class="more">Find players</h3>
      <div class="row"><label>Position</label>${seg('line', LINES, ui.line)}</div>
      <div class="row"><label>Show</label>${seg('who', [['can', 'I can get'], ['free', 'Free agents'], ['all', 'Everyone']], ui.who)}</div>
      <div class="row"><label>Order</label>${seg('sort', Object.entries(SORTS), ui.sort)}</div>
      <table class="league people"><tr><th>Pos</th><th class="name">Player</th><th>Rating</th><th class="wide">Potential</th><th>Age</th><th class="name wide">Club</th><th>Value</th></tr>${all.slice(page * PAGE, page * PAGE + PAGE).map(row).join('') || '<tr><td colspan="7" class="name">Nobody like that right now.</td></tr>'}</table>
      <div class="pages">${page ? `<button class="secondary" data-set="page" data-to="${page - 1}">Previous</button>` : '<span></span>'}<span>Page ${page + 1} of ${pages}</span>${page < pages - 1 ? `<button class="secondary" data-set="page" data-to="${page + 1}">Next</button>` : '<span></span>'}</div>`;
  };

  const club = () => {
    const b = budget(c), line = (k, v) => `<li><span>${k}</span><span>${v}</span></li>`;
    const about = { ground: 'More fans, so more money from home matches', training: 'Your players get better faster', youth: 'Better youngsters every season' };
    return `<div class="lg-grid"><div><h3>Money</h3><ul class="lg-list">${line('In the bank', `<b>${cash(c.money)}</b>`)}${line('TV, every round', cash(b.tv))}${line('Tickets, home matches', cash(b.gate))}${line('Bonus for a win', cash(b.win))}${line('Wages, every round', `-${cash(b.wages)}`)}${line('Prize for winning the league', cash(prizeMoney(1)))}${line('Prize for 10th place', cash(prizeMoney(10)))}</ul></div>
      <div><h3>Buildings</h3><ul class="lg-list offers">${Object.entries(UPGRADES).map(([k, name]) => { const cost = upgradeCost(c, k); return `<li><span><b>${name}, level ${c[k]}</b><br><small>${about[k]}</small></span><span>${cost === null ? 'Best there is' : `<button class="secondary" data-act="upgrade" data-id="${k}"${cost > c.money ? ' disabled' : ''}>Upgrade, ${cash(cost)}</button>`}</span></li>`; }).join('')}</ul></div>
      <div><h3>Training</h3><p class="note">The group you pick gets better faster. Fitness gives back more energy after a match.</p>${seg('focus', [['all', 'Everyone'], ['GK', 'Keepers'], ['DEF', 'Defence'], ['MID', 'Midfield'], ['FWD', 'Attack'], ['fitness', 'Fitness']], c.focus)}</div>
      <div><h3>Your seasons</h3><ul class="lg-list">${[...c.past].reverse().slice(0, 12).map((s) => line(`Season ${s.s}`, s.place === 1 ? '<b>Champions</b>' : ordinal(s.place))).join('') || '<li>Your first season is still going</li>'}</ul></div></div>
      ${ui.note ? `<p class="note" role="status">${ui.note}</p>` : ''}
      ${act('reset', '', 'Give up this career and start a new one', 'link')}`;
  };

  const standings = () => `<div class="lg-grid"><div><h3>Table</h3>${tableHTML(l)}</div><div>${l.round ? `<h3>Round ${l.round} results</h3>${resultsHTML(l)}` : ''}<h3 class="more">Top scorers</h3><ul class="lg-list">${careerScorers(c, 8).map((s) => `<li${s.club === us ? ' class="me"' : ''}><span>${s.name} <small>${CLUBS[s.club].name}</small></span><span>${s.goals}</span></li>`).join('') || '<li>No goals yet</li>'}</ul></div></div>`;

  const other = CAREER_LEAGUES.map((i) => [i, LEAGUES[i].name]);
  el.innerHTML = `<div class="row league-tabs"><label>League</label>${seg('league', other, pick.league)}</div>
    <div class="ca-head">${crest(us)}<div><h2>${CLUBS[us].name}</h2><p>Season ${l.season}${finished(l) ? ' is over' : `, round ${l.round + 1} of ${l.rounds.length}`}${l.round ? `, ${ordinal(position(l))}` : ''}</p></div>
      <dl><div><dt>Money</dt><dd>${cash(c.money)}</dd></div><div><dt>Overall</dt><dd>${Math.round(strength(mine(c)))}</dd></div><div><dt>Can sign up to</dt><dd>${reach(c)}</dd></div></dl></div>
    <div class="seg ca-tabs">${TABS.map(([k, name]) => `<button data-set="tab" data-to="${k}"${ui.tab === k ? ' class="on"' : ''}>${name}${k === 'deals' && c.offers.length ? ` (${c.offers.length})` : ''}</button>`).join('')}</div>
    <div class="ca-body">${({ home, squad, deals, club, table: standings })[ui.tab]()}</div>`;
}
