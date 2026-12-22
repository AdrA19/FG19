// The Clubs page: rename a club, change its colours, or give it a logo and kits from files.
import { CLUBS, LEAGUES, LEAGUE_ORDER } from './sim/teams.js';
import { crest } from './crest.js';
import { COLOURS, FILES, KITS, PATTERNS } from './customs.js';

/** picture: what the club wears now, as HTML. sure: the next click resets every club. */
export function clubsScreen(el, { id, customs, picture, sure }) {
  const c = CLUBS[id], own = customs.has(id, 'home');
  const colour = (k) => `<div class="row"><label for="cl-${k}">${COLOURS[k]}</label><input type="color" id="cl-${k}" data-edit="${k}" value="${c[k]}"></div>`;
  const file = (k) => `<div class="row" data-onto="${k}"><label>${FILES[k]}</label><span class="file-buttons">${customs.has(id, k) ? `<button class="secondary" data-drop="${k}">Remove</button>` : ''}<button class="secondary" data-kit="${k}">${customs.has(id, k) ? 'Change' : 'Choose a file'}</button></span></div>`;
  el.innerHTML = `<h2>Clubs</h2>
    <p class="note">Give any club your own name, logo, colours and kits. They show everywhere in the game and stay in this browser. A friend you play online sees your club your way too.</p>
    <div class="sheet-cols"><div class="club-look">${picture}<p class="note">Front, back${customs.has(id, 'away') ? ', away' : ''} and goalkeeper.</p></div><div>
      <div class="row"><label for="cl-club">Club</label><span class="pick"><i>${crest(id)}</i><select id="cl-club">${LEAGUE_ORDER.map((i) => `<optgroup label="${LEAGUES[i].name}">${LEAGUES[i].clubs.map((k) => `<option value="${k}"${k === id ? ' selected' : ''}>${CLUBS[k].name}${customs.isEdited(k) ? ' (changed)' : ''}</option>`).join('')}</optgroup>`).join('')}</select></span></div>
      <div class="row"><label for="cl-name">Name</label><input id="cl-name" data-edit="name" maxlength="22" autocomplete="off" spellcheck="false" value="${c.name}"></div>
      <div class="row"><label for="cl-short">Short name</label><input id="cl-short" data-edit="short" maxlength="3" autocomplete="off" spellcheck="false" value="${c.short}"></div>
      ${file('logo')}
      <p class="note">Any picture works; a PNG with a see-through background looks best. A kit from a file keeps the badge that is drawn on it.</p>
      <h3>Kit files</h3>
      <p class="note">Use a Dream League Soccer kit: the square picture, 512 x 512, with every piece laid out flat. The old and the new layout both work. You can also drag a picture onto a row here, or anywhere else on this page for the home kit.</p>
      ${Object.keys(KITS).map(file).join('')}
      <input type="file" id="cl-file" accept="image/png,image/jpeg,image/webp" hidden>
      <p class="note club-note" role="status">${customs.note}</p>
      <h3>Colours</h3>
      ${own ? '<p class="note">These come from the home kit file. Remove it to pick them yourself.</p>' : `<div class="row"><label>Pattern</label><div class="seg">${Object.entries(PATTERNS).map(([k, t]) => `<button data-pattern="${k}"${c.pattern === k ? ' class="on"' : ''} aria-pressed="${c.pattern === k}">${t}</button>`).join('')}</div></div>${['shirt', 'trim', 'shorts', 'socks'].map(colour).join('')}`}
      ${customs.has(id, 'gk') ? '' : colour('gk')}
      <div class="club-resets"><button class="secondary" data-reset="one"${customs.isEdited(id) ? '' : ' disabled'}>Reset ${c.name}</button><button class="secondary" data-reset="all"${customs.some ? '' : ' disabled'}>${sure ? 'Sure? Reset all clubs' : 'Reset all clubs'}</button></div>
    </div></div>`;
}
