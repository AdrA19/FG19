// The team sheet: your players on a small pitch, in their positions, and the
// bench beside it. Drag anyone to where you want them to play. Pick one, then
// another (or drop one on the other), and they trade places.
import { positionName, slotsOf, slotAt } from './sim/tactics.js';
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

/** An empty pitch, your goal at the bottom, with a key. Returns what to put players on. */
function pitch(el, people) {
  el.innerHTML = `<div class="tp"><svg viewBox="0 0 68 88" preserveAspectRatio="none" aria-hidden="true"><path d="M1 1H67V87H1ZM1 44H67M14 1V15H54V1M25 1V6H43V1M14 87V73H54V87M25 87V82H43V87"/><circle cx="34" cy="44" r="9"/></svg></div>
    <p class="tp-key">${LINES.map(([k, text]) => `<span><i class="${k}"></i>${text}</span>`).join('')}${people ? '<span><i class="you"></i>You</span><span><i class="energy"></i>Energy</span>' : ''}</p>`;
  return el.firstChild;
}
// Metres in your own half (goal line, front, half the width) to where that is drawn, and back.
const SPAN = { full: [-50, 6, 30], cage: [-19.4, 1.5, 11] };
function place(node, { x, z }, cage) {
  const [back, front, half] = cage ? SPAN.cage : SPAN.full;
  node.style.left = `${50 + (z / half) * 42}%`;
  node.style.top = `${91 - ((x - back) / (front - back)) * 80}%`;
}
function spotAt(board, px, py, cage) {
  const [back, front, half] = cage ? SPAN.cage : SPAN.full, r = board.getBoundingClientRect();
  if (px < r.left || px > r.right || py < r.top || py > r.bottom) return null;
  return slotAt(back + ((91 - ((py - r.top) / r.height) * 100) / 80) * (front - back), (((px - r.left) / r.width) * 100 - 50) / 42 * half, cage);
}
const label = (at, p) => `${at}${p ? `<strong>${Math.round(overall(p.attrs, at) * 100)}</strong>` : ''}`;
const middle = (node) => { const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

/**
 * Drag `node` about: a copy follows the pointer. `make` gives the copy, `over`
 * hears where it is and `drop` where it was let go. A plain click stays a click.
 */
function draggable(node, { make, over, drop }) {
  let from = null, ghost = null, dragged = false;
  const at = (e) => [from.x + e.clientX - from.px, from.y + e.clientY - from.py];
  const stop = () => { ghost?.remove(); ghost = from = null; node.classList.remove('lifted'); };
  node.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.button || (e.pointerType !== 'mouse' && !node.matches('.tok'))) return; // a finger on the bench scrolls it
    const [x, y] = node.matches('.tok') ? middle(node) : [e.clientX, e.clientY];
    from = { px: e.clientX, py: e.clientY, x, y };
    node.setPointerCapture(e.pointerId); // from the start: a quick flick is off the node before it moves
  });
  node.addEventListener('pointermove', (e) => {
    if (!from) return;
    if (!ghost) {
      if (Math.hypot(e.clientX - from.px, e.clientY - from.py) < 5) return;
      dragged = true;
      ghost = make(); ghost.classList.add('ghost'); ghost.classList.remove('on');
      document.body.append(ghost);
      node.classList.add('lifted');
    }
    const [x, y] = at(e);
    ghost.style.left = `${x}px`; ghost.style.top = `${y}px`;
    over(ghost, x, y, e);
  });
  node.addEventListener('pointerup', (e) => { if (ghost) { const [x, y] = at(e); stop(); drop(x, y, e); } else from = null; });
  node.addEventListener('pointercancel', stop);
  node.addEventListener('dragstart', (e) => e.preventDefault());
  node.addEventListener('click', (e) => { if (dragged) { dragged = false; e.stopImmediatePropagation(); } });
}

/** "Reset", once anyone has been moved by hand. */
function resetButton(el, tactics, cage, onMove) {
  const key = cage ? 'cageShape' : 'shape';
  if (!tactics[key]) return;
  const b = document.createElement('button');
  b.className = 'tp-reset'; b.textContent = 'Reset positions';
  b.addEventListener('click', () => onMove({ [key]: null }));
  el.lastChild.append(b);
}
const moved = (tactics, cage, index, { x, z }) => { const key = cage ? 'cageShape' : 'shape'; return { [key]: { ...tactics[key], [index]: { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 } } }; };
/** The copy being dragged says what it would be there. */
function showSpot(ghost, spot, cage, p) {
  const em = ghost.querySelector('em');
  if (!spot) return;
  em.className = spot.role; em.innerHTML = label(positionName({ role: spot.role, home: spot }, cage), p);
}

/** Just the shape of a game plan, for the menu: nobody has been picked yet. */
export function renderShape(el, tactics, club, onMove) {
  const board = pitch(el, false);
  slotsOf(tactics).forEach((slot, i) => {
    const n = document.createElement('div'), at = positionName({ role: slot.role, home: slot }), shirt = i ? club.shirt : club.gk;
    n.className = 'tok';
    n.innerHTML = `<b style="background:${shirt};color:${inkOn(shirt)}">${SHIRT_NUMBERS[i]}</b><em class="${slot.role}">${label(at)}</em>`;
    n.title = WORD[at];
    place(n, slot);
    if (i) {
      draggable(n, {
        make: () => n.cloneNode(true),
        over: (ghost, x, y) => showSpot(ghost, spotAt(board, x, y)),
        drop: (x, y) => { const spot = spotAt(board, x, y); if (spot) onMove(moved(tactics, false, i, spot)); },
      });
    }
    board.append(n);
  });
  resetButton(el, tactics, false, onMove);
}

/**
 * Your side in a match. `onPick` is told when someone is picked, `onMove` gets
 * the change to the game plan when someone is moved. Returns a function that
 * draws it all again.
 */
export function renderSquad(pitchEl, el, match, { onPick, onMove }) {
  const team = match.teams[0], cage = match.cage;
  let picked = null, said = '';
  const slot = (p) => (team.players.includes(p) ? positionName(p, cage) : null);
  const trade = (a, b) => {
    const names = [a.name, b.name];
    said = match.swapPlayers(0, a, b) || `${names[0]} and ${names[1]} have changed places.`;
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
  const shirtOf = (p, keeper) => { const c = keeper ? team.club.gk : team.club.shirt; return `<b style="background:${c};color:${inkOn(c)}">${p.number}</b>`; };
  /** Who a player let go at this point would trade places with. */
  const under = (p, x, y, e) => {
    const near = [...pitchEl.querySelectorAll('.tok')].filter((n) => n.player !== p)
      .map((n) => { const [a, b] = middle(n); return { n, d: Math.hypot(a - x, b - y) }; }).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < (slot(p) ? 24 : 40)) return near.n;
    const row = slot(p) && document.elementFromPoint(e.clientX, e.clientY)?.closest('.squad button');
    return row && team.bench.includes(row.player) ? row : null;
  };
  const button = (p, cls, html) => {
    const b = document.createElement('button');
    b.className = cls;
    b.player = p;
    b.classList.toggle('on', p === picked);
    b.innerHTML = html;
    const mark = (n) => { for (const o of [...pitchEl.querySelectorAll('.tok'), ...el.querySelectorAll('.squad button')]) o.classList.toggle('on', o === n); };
    draggable(b, {
      make: () => {
        if (slot(p)) return b.cloneNode(true);
        const g = document.createElement('div');
        g.className = 'tok'; g.innerHTML = `${shirtOf(p, p.natural === 'GK')}<em>${label(p.natural, p)}</em><span>${p.name}</span>`;
        return g;
      },
      over: (ghost, x, y, e) => {
        const n = under(p, x, y, e);
        mark(n);
        if (n && slot(n.player)) showSpot(ghost, { role: n.player.role, ...n.player.home }, cage, p);
        else if (slot(p) && p.role !== 'GK') showSpot(ghost, spotAt(pitchEl.firstChild, x, y, cage), cage, p);
      },
      drop: (x, y, e) => {
        const n = under(p, x, y, e), spot = spotAt(pitchEl.firstChild, x, y, cage);
        said = ''; picked = null;
        if (n) trade(p, n.player);
        else if (slot(p) && p.role === 'GK') said = 'The goalkeeper stays in goal. Drop them on someone to swap.';
        else if (slot(p) && spot) onMove(moved(team.tactics, cage, p.index, spot));
        draw();
      },
    });
    b.addEventListener('click', () => choose(p));
    return b;
  };
  function draw() {
    const board = pitch(pitchEl, true);
    for (const p of team.players) {
      const at = slot(p);
      const b = button(p, 'tok', `${shirtOf(p, p.role === 'GK')}${cards(p)}<em class="${p.role}">${label(at, p)}</em><span>${p.name}</span>${energy(p)}`);
      b.classList.toggle('me', match.human === p);
      b.title = `${WORD[at]}${match.human === p ? ' (you)' : ''}${p.goals ? ` · ${p.goals} goal${p.goals > 1 ? 's' : ''}` : ''} · rated ${Math.round(overall(p.attrs, at) * 100)} here`;
      place(b, p.home, cage);
      board.append(b);
    }
    resetButton(pitchEl, team.tactics, cage, (patch) => { onMove(patch); draw(); });

    el.replaceChildren();
    const add = (tag, text, cls) => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; el.append(n); return n; };
    if (!team.bench.length && !team.off.length) add('p', 'There is no bench in practice, but you can swap positions.', 'note');
    else add('p', cage ? 'Change players as often as you like.' : freeChanges(match) ? `Swap as many players as you like now. Once the match starts you get ${team.subs} substitutions.` : `Substitutions left: ${team.subs}`, 'note subs-left');
    add('p', said || (picked ? `${picked.name} is picked. Now pick the player to swap with.` : 'Drag a player to move them. Drop one on another, or pick two, to swap them.'), 'note squad-say').setAttribute('role', 'status');
    const list = (title, people, gone = false) => {
      if (!people.length) return;
      add('h3', title);
      const box = document.createElement('div'); box.className = 'squad'; el.append(box);
      for (const p of people) {
        // With someone on the pitch picked, the bench shows how good they'd be there.
        const as = (picked && slot(picked)) || p.natural, v = Math.round(overall(p.attrs, as) * 100);
        const b = button(p, '', `<em title="${WORD[p.natural]}">${p.natural}</em><b>${p.number}</b><span>${p.name}</span>${cards(p)}${energy(p)}<strong class="${grade(v)}" title="How good they are as ${as}">${v}</strong>`);
        b.disabled = gone;
        box.append(b);
      }
    };
    list('Bench', team.bench);
    list('Off for good', team.off, true);
  }
  draw();
  return draw;
}
