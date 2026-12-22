// The team sheet: your players on a small pitch, in their positions, and the
// bench beside it. Pick one, then another (or drag one onto the other), and
// they trade places.
import { positionName, FORMATIONS, CAGE_FORMATION } from './sim/tactics.js';
import { overall, SHIRT_NUMBERS } from './sim/teams.js';
import { freeChanges } from './sim/squad.js';

const WORD = {
  GK: 'Goalkeeper', CB: 'Centre back', LB: 'Left back', RB: 'Right back', CDM: 'Defensive midfielder', CM: 'Midfielder', CAM: 'Attacking midfielder',
  LM: 'Left midfielder', RM: 'Right midfielder', LW: 'Left winger', RW: 'Right winger', ST: 'Striker',
};
const LINES = [['FWD', 'Forwards'], ['MID', 'Midfielders'], ['DEF', 'Defenders'], ['GK', 'Goalkeeper']];
const cards = (p) => (p.red ? '<i class="bk red" title="Sent off"></i>' : p.yellow ? '<i class="bk" title="Booked"></i>' : '');
const energy = (p) => `<u title="Energy"><s style="width:${Math.round(p.fit * 100)}%"${p.fit < 0.8 ? ' class="low"' : ''}></s></u>`;
const grade = (v) => (v >= 80 ? 'good' : v < 60 ? 'weak' : '');
/** Black or white, whichever reads better on a shirt of this colour. */
const inkOn = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#191919' : '#ffffff'; };

/** An empty pitch, your goal at the bottom, with a legend. Returns what to put players on. */
function pitch(el) {
  el.innerHTML = `<div class="tp"><svg viewBox="0 0 68 88" preserveAspectRatio="none" aria-hidden="true"><path d="M1 1H67V87H1ZM1 44H67M14 1V15H54V1M25 1V6H43V1M14 87V73H54V87M25 87V82H43V87"/><circle cx="34" cy="44" r="9"/></svg></div>
    <p class="tp-key">${LINES.map(([k, text]) => `<span><i class="${k}"></i>${text}</span>`).join('')}</p>`;
  return el.firstChild;
}
function place(node, { x, z }, cage) {
  const [back, front, half] = cage ? [-19.4, 1.5, 11] : [-50, 6, 30];
  node.style.left = `${50 + (z / half) * 42}%`;
  node.style.top = `${91 - ((x - back) / (front - back)) * 80}%`;
}

/** Just the shape of a formation, for the menu: nobody has been picked yet. */
export function renderShape(el, formation, club, cage = false) {
  const board = pitch(el);
  (cage ? CAGE_FORMATION : FORMATIONS[formation]).forEach((slot, i) => {
    const n = document.createElement('div'), at = positionName({ role: slot.role, home: slot }, cage), shirt = slot.role === 'GK' ? club.gk : club.shirt;
    n.className = 'tok';
    n.innerHTML = `<b style="background:${shirt};color:${inkOn(shirt)}">${SHIRT_NUMBERS[i]}</b><em class="${slot.role}" title="${WORD[at]}">${at}</em>`;
    place(n, slot, cage);
    board.append(n);
  });
}

/** `onPick` is told when someone is picked. Returns a function that draws it all again. */
export function renderSquad(pitchEl, el, match, teamId = 0, onPick = () => {}) {
  const team = match.teams[teamId], cage = match.cage;
  let picked = null, said = '', dragged = null;
  const slot = (p) => (team.players.includes(p) ? positionName(p, cage) : null);
  const trade = (a, b) => {
    const names = [a.name, b.name];
    said = match.swapPlayers(teamId, a, b) || `${names[0]} and ${names[1]} have changed places.`;
    picked = null;
  };
  const choose = (p) => {
    said = '';
    if (!picked || picked === p) picked = picked ? null : p;
    else if (!slot(picked) && !slot(p)) picked = p; // two from the bench: changed your mind
    else trade(picked, p);
    if (picked) onPick();
    draw();
  };
  const button = (p, cls, html) => {
    const b = document.createElement('button');
    b.className = cls;
    b.classList.toggle('on', p === picked);
    b.innerHTML = html;
    b.addEventListener('click', () => choose(p));
    b.draggable = true;
    b.addEventListener('dragstart', (e) => { dragged = p; e.dataTransfer.setData('text/plain', p.name); if (slot(p)) onPick(); });
    b.addEventListener('dragover', (e) => { if (dragged && dragged !== p) e.preventDefault(); });
    b.addEventListener('drop', (e) => { e.preventDefault(); if (dragged && dragged !== p && (slot(dragged) || slot(p))) { trade(dragged, p); draw(); } dragged = null; });
    return b;
  };
  function draw() {
    const board = pitch(pitchEl);
    for (const p of team.players) {
      const at = slot(p), v = Math.round(overall(p.attrs, at) * 100), shirt = p.role === 'GK' ? team.club.gk : team.club.shirt;
      const b = button(p, 'tok', `<b style="background:${shirt};color:${inkOn(shirt)}">${p.number}</b>${cards(p)}<em class="${p.role}">${at}<strong>${v}</strong></em><span>${p.name}</span>${energy(p)}`);
      b.classList.toggle('me', match.human === p);
      b.title = `${WORD[at]}${match.human === p ? ' (you)' : ''}${p.goals ? ` · ${p.goals} goal${p.goals > 1 ? 's' : ''}` : ''} · rated ${v} here`;
      place(b, p.home, cage);
      board.append(b);
    }

    el.replaceChildren();
    const add = (tag, text, cls) => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; el.append(n); return n; };
    if (!team.bench.length && !team.off.length) add('p', 'There is no bench in practice, but you can swap positions.', 'note');
    else add('p', cage ? 'Change players as often as you like.' : freeChanges(match) ? 'Changes before kick-off are free.' : `Substitutions left: ${team.subs}`, 'note subs-left');
    add('p', said || (picked ? `Now pick who trades places with ${picked.name}.` : 'Pick two players to trade places, or drag one onto the other.'), 'note squad-say').setAttribute('role', 'status');
    const list = (title, people, gone = false) => {
      if (!people.length) return;
      add('h3', title);
      const box = document.createElement('div'); box.className = 'squad'; el.append(box);
      for (const p of people) {
        // With someone on the pitch picked, the bench shows how good they'd be there.
        const as = (picked && slot(picked)) || p.natural, v = Math.round(overall(p.attrs, as) * 100);
        const b = button(p, '', `<em title="${WORD[p.natural]}">${p.natural}</em><b>${p.number}</b><span>${p.name}</span>${cards(p)}${energy(p)}<strong class="${grade(v)}" title="How good they are as ${as}">${v}</strong>`);
        b.disabled = gone; b.draggable = !gone;
        box.append(b);
      }
    };
    list('Bench', team.bench);
    list('Off for good', team.off, true);
  }
  draw();
  return draw;
}
