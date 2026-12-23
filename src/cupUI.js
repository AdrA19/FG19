// Draws the cups: picking a club, your next match and the bracket.
import { CLUBS, LEAGUES, LEAGUE_ORDER, teamOverall } from './sim/teams.js';
import { crest } from './crest.js';
import { ROUNDS, myTie, cupOver, champion, knockedOut, winner } from './sim/cup.js';

/** kind: what the cup is called and what to know about it. */
export const CUPS = {
  full: { name: 'FG Cup', size: '11v11', about: '16 clubs, 11v11 on the full pitch, four wins to lift it.', rules: 'League rules: offside, free kicks, penalties, cards, VAR and injuries. Cards and injuries don’t carry over to the next match. If it’s level at full time, the next goal wins.' },
  cage: { name: 'Rooftop Cup', size: '5v5', about: '16 clubs, 5v5 in the cage, four wins to lift it.', rules: 'Cage rules: no offside, fouls, penalties, VAR or injuries. If it’s level at full time, the next goal wins.' },
};
const one = (round) => ['the round of 16', 'the quarter-finals', 'the semi-finals', 'the final'][round];

function bracket(c) {
  const side = (m, club, goals, r) => `<span class="${r < c.round ? (winner(m) === club ? 'through' : 'gone') : ''}${club === c.club ? ' me' : ''}">${crest(club)}<b>${CLUBS[club].name}</b><i>${goals ?? ''}</i></span>`;
  return `<div class="bracket">${ROUNDS.map((name, r) => `<div><h3>${name}</h3><div>${Array.from({ length: 8 >> r }, (_, i) => {
    const m = c.rounds[r]?.[i];
    return m ? `<div class="tie">${side(m, m.home, m.hg, r)}${side(m, m.away, m.ag, r)}${m.golden ? '<small>Golden goal</small>' : ''}</div>` : '<div class="tie"><span class="open">To be decided</span><span class="open">To be decided</span></div>';
  }).join('')}</div></div>`).join('')}</div>`;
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
  const tie = myTie(c), side = (club, text) => `<div>${crest(club)}<b>${CLUBS[club].name}</b><small>${text}</small></div>`;
  let main;
  if (tie) {
    main = `<h3>${c.round === 3 ? 'The final' : `Next: ${one(c.round).replace(/s$/, '')}`}</h3><div class="versus">${side(tie.home, `Overall ${teamOverall(tie.home)}`)}<span>v</span>${side(tie.away, `Overall ${teamOverall(tie.away)}`)}</div>
      <p class="note">Lose and you’re out. If it’s level at full time, the next goal wins.</p>
      <div class="cup-buttons"><button class="primary" data-do="play">Play ${one(c.round).replace(/s$/, '')}</button><button class="secondary" data-do="skip">Skip it, just give me a result</button></div>
      <div class="cup-buttons"><button class="secondary" data-do="choose">Change team</button><button class="secondary" data-do="exit">Exit the cup</button></div>`;
  } else {
    const won = champion(c), out = knockedOut(c), by = out && (out.match.home === c.club ? out.match.away : out.match.home);
    main = `<h3>${won === c.club ? `You won the ${name}!` : `${CLUBS[won].name} won the cup`}</h3><div class="versus" style="grid-template-columns:1fr">${side(won, 'Winners')}</div>
      <p class="note">${out ? `${CLUBS[by].name} knocked you out in ${one(out.round)}. ` : ''}${c.wins ? `Cups won: ${c.wins}.` : 'No cup yet.'}</p>
      <div class="cup-buttons"><button class="primary" data-do="choose">Choose a team for the next cup</button></div>`;
  }
  el.innerHTML = `<div class="lg-head"><h2>${name}</h2><p>${CLUBS[c.club].name}, cup ${c.number}${cupOver(c) ? '' : `, ${ROUNDS[c.round].toLowerCase()}`}${c.wins ? `. Cups won: ${c.wins}` : ''}</p></div>${tabs}
    <div class="cup-next">${main}</div>${bracket(c)}`;
}

/** One line for the full-time screen. */
export function cupResult(c) {
  const out = knockedOut(c);
  if (out) return `You’re out of the cup in ${one(out.round)}.`;
  return champion(c) === c.club ? `You won the ${CUPS[c.kind || 'cage'].name}!` : `You’re through to ${one(c.round)}!`;
}
