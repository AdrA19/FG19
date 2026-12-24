// Draws the cups: picking a club, your next match and the bracket.
import { CLUBS, LEAGUES, LEAGUE_ORDER, teamOverall } from './sim/teams.js';
import { crest } from './crest.js';
import { ROUNDS, myTie, cupOver, champion, knockedOut, winner, thirdTie, cupPlace } from './sim/cup.js';
import { medalIcon } from './medals.js';

/** kind: what the cup is called and what to know about it. */
export const CUPS = {
  full: { name: 'FG Cup', size: '11v11', about: '16 clubs, 11v11 on the full pitch, four wins to lift it.', rules: 'League rules: offside, free kicks, penalties, cards, VAR and injuries. Cards and injuries don’t carry over to the next match. If it’s level at full time, penalties decide.' },
  cage: { name: 'Rooftop Cup', size: '5v5', about: '16 clubs, 5v5 in the cage, four wins to lift it.', rules: 'Cage rules: no offside, fouls, penalties, VAR or injuries. If it’s level at full time, penalties decide.' },
};
const one = (round) => ['the round of 16', 'the quarter-finals', 'the semi-finals', 'the final'][round];

function bracket(c) {
  const side = (m, club, goals, r) => `<span class="${r < c.round ? (winner(m) === club ? 'through' : 'gone') : ''}${club === c.club ? ' me' : ''}">${crest(club)}<b>${CLUBS[club].name}</b><i>${goals ?? ''}</i></span>`;
  const tie = (m, r) => (m ? `<div class="tie">${side(m, m.home, m.hg, r)}${side(m, m.away, m.ag, r)}${m.pens ? `<small>${m.pens.join(' - ')} on penalties</small>` : ''}</div>` : '<div class="tie"><span class="open">To be decided</span><span class="open">To be decided</span></div>');
  const third = thirdTie(c) || !c.rounds[3] ? `<div class="third"><h3>Third place</h3>${tie(thirdTie(c), 3)}</div>` : '';
  return `<div class="bracket">${ROUNDS.map((name, r) => `<div><h3>${name}</h3><div>${Array.from({ length: 8 >> r }, (_, i) => tie(c.rounds[r]?.[i], r)).join('')}</div>${r === 3 ? third : ''}</div>`).join('')}</div>`;
}

/** The Cup screen, showing cup `kind`. `pick`: { club, league, open } being chosen for a new cup; open: choosing, though there is a cup already. */
export function cupScreen(el, kind, c, pick) {
  const { name, about, rules } = CUPS[kind];
  const tabs = `<div class="row league-tabs"><label>Cup</label><div class="seg">${Object.entries(CUPS).map(([k, q]) => `<button data-cup="${k}"${k === kind ? ' class="on"' : ''} aria-pressed="${k === kind}">${q.name} ${q.size}</button>`).join('')}</div></div>`;
  if (!c || c.left || pick.open) {
    const busy = c && !c.left && !cupOver(c);
    el.innerHTML = `<div class="lg-head"><h2>${name}</h2><p>${about}${c?.wins ? ` Cups won: ${c.wins}` : ''}</p></div>${tabs}
      <p class="note">${rules}</p>
      <div class="row league-tabs"><label>Choose your club from</label><div class="seg">${LEAGUE_ORDER.map((i) => `<button data-league="${i}"${pick.league === i ? ' class="on"' : ''}>${LEAGUES[i].name}</button>`).join('')}</div></div>
      <div class="clubs small">${LEAGUES[pick.league].clubs.map((i) => `<button data-club="${i}"${pick.club === i ? ' class="on"' : ''} aria-pressed="${pick.club === i}">${crest(i)}<b>${CLUBS[i].name}</b><small>Overall ${teamOverall(i)}</small></button>`).join('')}</div>
      ${busy ? `<p class="note">This starts a new cup. The one you are in as ${CLUBS[c.club].name} ends${c.wins ? '; the cups you have won still count' : ''}.</p>` : ''}
      <div class="cup-buttons"><button class="primary" data-do="start">${busy ? 'Start a new cup' : 'Enter the cup'} as ${CLUBS[pick.club].name}</button>${c && !c.left ? '<button class="secondary" data-do="back">Back</button>' : ''}</div>`;
    return;
  }
  const tie = myTie(c), bronze = !!tie && tie === thirdTie(c), what = bronze ? 'the match for third place' : one(c.round)?.replace(/s$/, ''), side = (club, text) => `<div>${crest(club)}<b>${CLUBS[club].name}</b><small>${text}</small></div>`;
  let main;
  if (tie) {
    main = `<h3>${bronze ? 'The match for third place' : c.round === 3 ? 'The final' : `Next: ${what}`}</h3><div class="versus">${side(tie.home, `Overall ${teamOverall(tie.home)}`)}<span>v</span>${side(tie.away, `Overall ${teamOverall(tie.away)}`)}</div>
      <p class="note">${bronze ? 'You lost the semi-final, but there is still a bronze medal to win.' : c.round === 3 ? 'Gold for the winner, silver for the other.' : c.round === 2 ? 'Win and you’re in the final. Lose and you play for third place.' : 'Lose and you’re out.'} If it’s level at full time, penalties decide.</p>
      <div class="cup-buttons"><button class="primary" data-do="play">Play ${what}</button><button class="secondary" data-do="skip">Skip it, just give me a result</button></div>
      <div class="cup-buttons"><button class="secondary" data-do="choose">Change team</button><button class="secondary" data-do="exit">Exit the cup</button></div>`;
  } else {
    const won = champion(c), place = cupPlace(c), out = knockedOut(c), by = out && (out.match.home === c.club ? out.match.away : out.match.home);
    main = `<h3>${won === c.club ? `You won the ${name}!` : `${CLUBS[won].name} won the cup`}</h3><div class="versus" style="grid-template-columns:1fr">${side(won, 'Winners')}</div>
      ${place <= 3 && place ? `<div class="medal-won">${medalIcon(place)}<b>You finished ${['first', 'second', 'third'][place - 1]}</b></div>` : ''}<p class="note">${out ? `${CLUBS[by].name} knocked you out in ${one(out.round)}. ` : ''}${c.wins ? `Cups won: ${c.wins}.` : 'No cup yet.'}</p>
      <div class="cup-buttons"><button class="primary" data-do="choose">Choose a team for the next cup</button></div>`;
  }
  el.innerHTML = `<div class="lg-head"><h2>${name}</h2><p>${CLUBS[c.club].name}, cup ${c.number}${cupOver(c) ? '' : `, ${ROUNDS[c.round].toLowerCase()}`}${c.wins ? `. Cups won: ${c.wins}` : ''}</p></div>${tabs}
    <div class="cup-next">${main}</div>${bracket(c)}`;
}

/** One line for the full-time screen. */
export function cupResult(c) {
  const out = knockedOut(c), place = cupPlace(c);
  if (out && !cupOver(c)) return 'You lost the semi-final. Next is the match for third place.';
  if (out && place) return ['You lost the final and finish second.', 'You finish third!', 'You lost the match for third place.'][place - 2];
  if (out) return `You’re out of the cup in ${one(out.round)}.`;
  return champion(c) === c.club ? `You won the ${CUPS[c.kind || 'cage'].name}!` : `You’re through to ${one(c.round)}!`;
}
