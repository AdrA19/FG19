// Draws the Online page: find someone to play, make a game or join one, the code, and who is playing whom.
import { CLUBS, LEAGUES, LEAGUE_ORDER, teamOverall } from './sim/teams.js';
import { awardRow, medalTable, medalRow } from './medals.js';
import { RANKS, rankLine } from './ranks.js';
import { crest } from './crest.js';
import { WORD } from './cards.js';
import { FIXED } from './net/online.js';

const SITE = 'https://adra19.github.io/FG19/';
export const WHY = {
  service: 'Can’t reach the service that brings the two of you together. Check your internet connection, or try again later.',
  code: 'There is no game with that code. Check it with your friend; a code works for one game.',
  full: 'Someone else has already joined that game.',
  blocked: 'Your two networks won’t connect to each other. Try another one, such as a phone’s hotspot.',
  left: 'NAME left the game.',
  lost: 'The connection was lost.',
  version: 'You have different versions of the game. Reload the page on both devices and try again.',
};
const LEVELS = [['amateur', 'Amateur'], ['normal', 'Normal'], ['pro', 'Pro'], ['world', 'World class']];
const seg = (label, key, value, list) => `<div class="row"><label>${label}</label><div class="seg">${list.map(([v, t]) => `<button data-set="${key}" data-v="${v}"${String(value) === String(v) ? ' class="on"' : ''}>${t}</button>`).join('')}</div></div>`;
const clubs = (label, key, at) => `<div class="row"><label for="on-${key}">${label}</label><span class="pick"><i>${crest(at)}</i><select id="on-${key}" data-club="${key}">${LEAGUE_ORDER.map((l) => `<optgroup label="${LEAGUES[l].name}">${LEAGUES[l].clubs.map((i) => `<option value="${i}"${i === at ? ' selected' : ''}>${CLUBS[i].name} (${teamOverall(i)})</option>`).join('')}</optgroup>`).join('')}</select></span></div>`;
const record = ([w, d, l]) => (w + d + l ? `Won ${w}, drawn ${d}, lost ${l}` : 'No matches yet');
/** Who you are to the people you play. */
const profileForm = (me, position) => `<div class="row"><label for="on-name">Name</label><input id="on-name" maxlength="14" autocomplete="off" spellcheck="false" placeholder="Your name" value="${me.name}"></div>
  ${clubs('Favourite club', 'home', me.club)}
  <div class="row"><label for="on-position">Position</label><select id="on-position">${Object.entries(WORD).filter(([k]) => k !== 'GK').map(([k, t]) => `<option value="${k}"${k === position ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
  <div class="row"><label>Rank</label>${rankLine(me.points)}</div>
  <p class="note">You climb by winning matches from Find an opponent. Leaving one early is a loss. Your rank is kept in this browser.</p>
  <div class="row"><label>Online matches</label><span class="record">${record(me.record)}${me.record.some(Boolean) ? `<small>Goals ${me.goals[0]} - ${me.goals[1]}</small>` : ''}</span></div>
  ${medalTable(me.medals)}${awardRow(me.awards)}`;
const side = (club, who) => `<div>${crest(club)}<b>${CLUBS[club].name}</b><small>${who}, overall ${teamOverall(club)}</small></div>`;
const MODES = [['full', 'Match 11v11'], ['cage', 'Cage 5v5']];
/** Seconds as on a clock. */
export const passed = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const halves = (s) => `${s / 60} minute${s === 60 ? '' : 's'} a half`;

function rulesForm(r, home, away, lobby) {
  const cage = r.arena === 'cage';
  return seg('Mode', 'arena', r.arena, MODES)
    + seg('You play', 'together', r.together, [[false, 'Against each other'], [true, 'Together']])
    + (lobby ? clubs(r.together ? 'Your club, both of you' : 'Your club', 'home', home) : '')
    + (r.together ? clubs('Opponent', 'away', away) + seg('Opponent level', 'difficulty', r.difficulty, LEVELS) + seg('Opponent keeper', 'keeper', r.keeper, LEVELS) : '')
    + seg('Half length', 'half', r.half, [...(cage ? [[60, '1 min']] : []), [120, '2 min'], [240, '4 min'], [360, '6 min']])
    + (cage ? '' : seg('VAR', 'var', r.var, [[true, 'On'], [false, 'Off']]) + seg('Injuries', 'injuries', r.injuries, [[true, 'On'], [false, 'Off']]));
}

/** net: the game being set up, if any; me: your profile; position: where you like to play; rules: yours; home, away: clubs picked; note: what went wrong; code: typed so far. */
export function onlineScreen(el, { net, me, position, rules, home, away, note, code }) {
  const say = note ? `<p class="net-note" role="alert">${note}</p>` : '', stop = '<button class="secondary" data-do="leave">Cancel</button>';
  if (window !== top) {
    el.innerHTML = `<h2>Online</h2><p>Online play doesn’t work inside this page. <a href="${SITE}" target="_blank" rel="noopener">Open the game on its website</a> to play a friend or find an opponent.</p><h3>Your profile</h3>${profileForm(me, position)}`;
  } else if (!net) {
    el.innerHTML = `<h2>Online</h2>${say}<h3>Find a match</h3>
      ${seg('Mode', 'arena', rules.arena, MODES)}<button class="primary" data-do="find">Find an opponent</button>
      <p class="note">You play someone you don’t know, one against one, ${halves(FIXED[rules.arena === 'cage' ? 'cage' : 'full'].half)}. They see your player name, rank and club, and your two browsers connect directly, so each can see the other’s internet address.</p>
      <h3>Join a friend</h3>
      <div class="row join"><label for="on-code">Their code</label><span><input id="on-code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE" value="${code}"><button class="primary" data-do="join">Join</button></span></div>
      <h3>Make a game</h3>${rulesForm(rules, home, away, false)}<button class="primary" data-do="make">Get a code</button>
      <p class="note">You connect straight to each other, so each device can see the other’s internet address. Play with people you know.</p>
      <h3>Your profile</h3>${profileForm(me, position)}`;
  } else if (net.matched) {
    el.innerHTML = net.phase === 'finding' ? `<h2>Looking for an opponent…</h2><p class="looking" id="on-time" role="timer">${passed(net.looking)}</p>
      <p>${net.arena === 'cage' ? 'Cage 5v5' : 'Match 11v11'}, ${halves(FIXED[net.arena].half)}. You look among people of about your rank first, then among everybody. The match starts by itself when someone else is looking too. Keep this page open.</p>${stop}` : `<h2>Opponent found</h2><p>Getting the match ready…</p>${stop}`;
  } else if (net.phase === 'making' || net.phase === 'joining') {
    el.innerHTML = `<h2>${net.host ? 'Making your game…' : `Looking for ${net.code}…`}</h2>${stop}`;
  } else if (net.phase === 'waiting') {
    el.innerHTML = `<h2>Give your friend this code</h2><p class="code">${net.code}</p><p>They open Online, type it in and press Join. Keep this page open.</p><button class="primary" data-do="copy">Copy the code</button>${stop}`;
  } else {
    const r = net.rules, f = net.friend;
    const mine = net.host || !r?.together ? home : r.home;
    el.innerHTML = !r || !f ? `<h2>Connected</h2>${stop}` : `<h2>${net.name} is here</h2>
      <div class="versus">${r.together ? side(net.host ? home : f.club, 'Both of you') : side(mine, 'You')}<span>v</span>${r.together ? side(net.host ? away : r.away, 'The computer') : side(f.club, net.name)}</div>
      ${f.record.some(Boolean) ? `<p class="note center">${net.name} online: ${RANKS[f.rank].name}, ${record(f.record).toLowerCase()}</p>` : ''}
      ${f.medals.some(Boolean) ? `<p class="center">${medalRow(f.medals)}</p>` : ''}
      ${net.host ? `${rulesForm(rules, home, away, true)}<button class="primary" data-do="start">Start the match</button>` : `${r.together ? '' : clubs('Your club', 'home', home)}
      <p>${r.arena === 'cage' ? 'Cage 5v5' : '11v11'}, ${r.together ? 'together against the computer' : 'against each other'}, ${r.half / 60} minutes a half. Waiting for ${net.them} to start the match.</p>`}
      <button class="secondary" data-do="leave">Leave</button>`;
  }
}

/** What the pause menu and the team sheet say about the other one. */
export function pauseLine(net) {
  const { held, left, me } = net;
  if (!held) return left === 0 ? 'The pause time of this match is used up: it goes on while you are here.' : '';
  const who = held.by === me ? 'You paused the match.' : `${net.name} paused the match.`;
  return `${who} ${held.ok[1 - me] ? `${net.name} is ready to go on.` : 'It goes on when you both press Resume.'}${left === null ? '' : ` ${Math.ceil(left)} s of pause time left in this match.`}`;
}
