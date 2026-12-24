// The Clubs page: rename a club, change its colours, or give it a logo and kits from files.
import { mainColour, secondColour, CLUBS, LEAGUES, LEAGUE_ORDER } from './sim/teams.js';
import { crest } from './crest.js';
import { LONGEST } from './chants.js';
import { WORD } from './cards.js';
import { PEOPLE } from './render/players.js';
import { COLOURS, FILES, KITS, PATTERNS, TEAM } from './customs.js';

/** Your 99 players: one of them at a time, to name and dress up. star: { squad, name, look, face, figure, own }. */
function starForm(stars, star) {
  if (!star) return '';
  const { look } = star, pick = (k, label) => `<div class="row"><label>${label}</label><div class="seg">${PEOPLE[k].map((t, i) => `<button data-star-pick="${k}" data-v="${i}"${look[k] === i ? ' class="on"' : ''}>${t}</button>`).join('')}</div></div>`;
  const paint = (k, label) => `<div class="row"><label for="cl-star-${k}">${label}</label><input type="color" id="cl-star-${k}" data-star="${k}" value="${look[k]}"></div>`;
  return `<div class="stars">${stars.map((s) => `<button data-star-at="${s.squad}" aria-pressed="${s.squad === star.squad}">${s.face}<span style="--n:${s.name.length}">${s.name}</span><small>${s.at} · ${s.number}</small></button>`).join('')}</div>
    <div class="star-look">${star.figure}<p>${WORD[star.at]}, number ${star.number}</p></div>
    <div class="row"><label for="cl-star-name">Name</label><input id="cl-star-name" data-star="name" maxlength="18" autocomplete="off" spellcheck="false" value="${star.name}"></div>
    <div class="row"><label for="cl-star-number">Number</label><input type="number" id="cl-star-number" data-star="number" min="1" max="99" value="${star.number}"></div>
    ${pick('skin', 'Skin')}${pick('face', 'Face')}${pick('hair', 'Hair')}${paint('hairColour', 'Hair colour')}${paint('eyes', 'Eyes')}${paint('boots', 'Boots')}
    <button class="secondary" data-star-reset${star.own ? '' : ' disabled'}>Reset ${star.name}</button>`;
}

/** picture: what the club wears now, as HTML. sure: the next click resets every club. */
export function clubsScreen(el, { id, customs, chants, stars, star, picture, sure }) {
  const songs = chants.of(id), changed = (k) => customs.isEdited(k) || chants.of(k).length > 0;
  const c = CLUBS[id], own = customs.has(id, 'home');
  const colour = (k) => `<div class="row"><label for="cl-${k}">${COLOURS[k]}</label><input type="color" id="cl-${k}" data-edit="${k}" value="${c[k]}"></div>`;
  const file = (k) => `<div class="row" data-onto="${k}"><label>${FILES[k]}</label><span class="file-buttons">${customs.has(id, k) ? `<button class="secondary" data-drop="${k}">Remove</button>` : ''}<button class="secondary" data-kit="${k}">${customs.has(id, k) ? 'Change' : 'Choose a file'}</button></span></div>`;
  el.innerHTML = `<h2>Clubs</h2>
    <p class="note">Give any club your own name, logo, colours and kits. They show everywhere in the game and stay in this browser. A friend you play online sees your club your way too.</p>
    <div class="sheet-cols"><div class="club-look">${picture}<p class="note">Front, back${customs.has(id, 'away') ? ', away' : ''} and goalkeeper.</p></div><div>
      <div class="row"><label for="cl-club">Club</label><span class="pick"><i>${crest(id)}</i><select id="cl-club">${LEAGUE_ORDER.map((i) => `<optgroup label="${LEAGUES[i].name}">${LEAGUES[i].clubs.map((k) => `<option value="${k}"${k === id ? ' selected' : ''}>${CLUBS[k].name}${changed(k) ? ' (changed)' : ''}</option>`).join('')}</optgroup>`).join('')}</select></span></div>
      <div class="row"><label for="cl-name">Name</label><input id="cl-name" data-edit="name" maxlength="22" autocomplete="off" spellcheck="false" value="${c.name}"></div>
      <div class="row"><label for="cl-short">Short name</label><input id="cl-short" data-edit="short" maxlength="3" autocomplete="off" spellcheck="false" value="${c.short}"></div>
      <h3>99 players</h3>
      <p class="note">${stars.length ? 'These are 99 at everything. In the cage they always make your five (four of them, and a keeper). You can change their name, number and look. A teammate who wears the number you pick gets this player’s usual one. ' : ''}${stars.length ? '' : `Play a match for ${c.name} and a random player becomes 99 at everything, for good. You can then change their name, number and look. `}Win a cup final or the league and you get more: one on Normal, one or two on Pro, two on World class. Not on Auto play.</p>
      ${starForm(stars, star)}
      <h3>Team colours</h3>
      ${[['main', mainColour], ['accent', secondColour]].map(([k, now]) => `<div class="row"><label for="cl-${k}">${TEAM[k]}</label><span class="file-buttons">${c[k] ? `<button class="secondary" data-same="${k}">Same as the kit</button>` : ''}<input type="color" id="cl-${k}" data-edit="${k}" value="${now(c)}"></span></div>`).join('')}
      <p class="note">For the badge, the scoreboard, the stadium, the fans and the outline of the numbers above your players. The kit keeps its own colours, further down.</p>
      <h3>Logo</h3>
      ${file('logo')}
      <p class="note">Any picture works. White around the logo is cut away by itself. It also replaces the badge on your kit files.</p>
      <h3>Kit files</h3>
      <p class="note">Use a Dream League Soccer kit: the square picture, 512 x 512, with every piece laid out flat. The old and the new layout both work. You can also drag a picture onto a row here, or anywhere else on this page for the home kit.</p>
      ${Object.keys(KITS).map(file).join('')}
      <h3>Chants</h3>
      <p class="note">Sound files (MP3, M4A, MP4, WAV) the fans sing when this club plays at home in the stadium, in place of the game’s chants. The first ${LONGEST} seconds of each are used. A friend online hears the game’s.</p>
      <ul id="cl-songs">${songs.map((c) => `<li><span>${c.name.replace(/[<>&"]/g, ' ')}</span><button class="secondary" data-listen="${c.id}">${chants.on === c.id ? 'Stop' : 'Listen'}</button><button class="secondary" data-unsing="${c.id}">Remove</button></li>`).join('')}</ul>
      <div class="row" data-onto="chants"><label>${songs.length ? `${songs.length} chant${songs.length > 1 ? 's' : ''}` : 'The game’s chants'}</label><span class="file-buttons"><button class="secondary" id="cl-sing">Add chants</button></span></div>
      <input type="file" id="cl-chants" accept="audio/*,video/mp4,.mp3,.m4a,.mp4,.wav" multiple hidden>
      <p class="note club-note" role="status"></p>
      <input type="file" id="cl-file" accept="image/png,image/jpeg,image/webp" hidden>
      <p class="note club-note" role="status">${customs.note}</p>
      <h3>Kit colours</h3>
      ${own ? '<p class="note">These come from the home kit file. Remove it to pick them yourself.</p>' : `<div class="row"><label>Pattern</label><div class="seg">${Object.entries(PATTERNS).map(([k, t]) => `<button data-pattern="${k}"${c.pattern === k ? ' class="on"' : ''} aria-pressed="${c.pattern === k}">${t}</button>`).join('')}</div></div>${['shirt', 'trim', 'shorts', 'socks'].map(colour).join('')}`}
      ${customs.has(id, 'gk') ? '' : colour('gk')}
      <div class="club-resets"><button class="secondary" data-reset="one"${changed(id) ? '' : ' disabled'}>Reset ${c.name}</button><button class="secondary" data-reset="all"${customs.some || chants.all.length ? '' : ' disabled'}>${sure ? 'Sure? Reset all clubs' : 'Reset all clubs'}</button></div>
    </div></div>`;
  el.querySelector('.club-note').textContent = chants.note; // it names files
}
