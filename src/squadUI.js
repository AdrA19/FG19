// The team sheet: your players on a small pitch, in their positions, and the
// bench beside it. Drag anyone to where you want them to play. Pick one, then
// another (or drop one on the other), and they trade places.
import { hud } from './scale.js';
import { positionName, slotsOf, slotAt } from './sim/tactics.js';
import { SQUAD_NUMBERS, squadNames, squadNumbers } from './sim/teams.js';
import { startersOf } from './sim/places.js';
import { freeChanges } from './sim/squad.js';
import { WORD, smallCard, bigCard, label, rating, tier } from './cards.js';

const LINES = [['FWD', 'Forwards'], ['MID', 'Midfielders'], ['DEF', 'Defenders'], ['GK', 'Goalkeeper']];

const GRASS = '<path d="M1 1H67V87H1ZM1 44H67M14 1V15H54V1M25 1V6H43V1M14 87V73H54V87M25 87V82H43V87"/><circle cx="34" cy="44" r="9"/>';
// The court on the roof, in the shape and colours of the real one, with its fence all round.
const COURT = `<path class="floor" d="M4 4H64V84H4Z"/><path class="net" d="M29 4V1H39V4ZM29 84V87H39V84Z"/><path class="paint" d="M20 4H48V16H20ZM20 84H48V72H20Z"/><circle class="paint" cx="34" cy="44" r="8"/>
  <path d="M4 4H64V84H4ZM4 44H64M20 4V16H48V4M20 84V72H48V84"/><circle cx="34" cy="44" r="8"/><circle class="spot" cx="34" cy="44" r=".7"/>
  <path class="posts" d="${[4, 19, 49, 64].map((x) => `M${x} .8V3.2M${x} 84.8V87.2`).join('')}${[4, 20, 36, 52, 68, 84].map((y) => `M2 ${y - 1.2}V${y + 1.2}M66 ${y - 1.2}V${y + 1.2}`).join('')}"/>`;

/** An empty pitch, or the cage's court, your goal at the bottom, with a key (people: with You and Energy too, or only 'you'). Returns what to put players on. */
function pitch(el, people, cage) {
  el.innerHTML = `<div class="tp${cage ? ' court' : ''}"><svg viewBox="0 0 68 88" preserveAspectRatio="none" aria-hidden="true">${cage ? COURT : GRASS}</svg></div>
    <p class="tp-key">${LINES.map(([k, text]) => `<span><i class="${k}"></i>${text}</span>`).join('')}${people ? '<span><i class="you"></i>You</span>' : ''}${people === true ? '<span><i class="energy"></i>Energy</span>' : ''}</p>`;
  new ResizeObserver(() => spread(el.firstChild)).observe(el.firstChild);
  return el.firstChild;
}
/** The bench, beside the pitch: a title, and what to put the cards in. */
function benchBox(el, subs, left = '') {
  el.innerHTML = subs.length ? `<h3>Subs${left && ` <small>${left}</small>`}</h3><div class="squad"></div>` : '';
  return el.lastChild;
}
/** Move cards that touch apart, as little as possible, so every one can be read. */
function spread(board) {
  const W = board.clientWidth, H = board.clientHeight, gap = 8;
  if (!W) return; // not on show
  const k = Math.max(0.56, Math.min(1, W / 340, H / 460)); // a small board has small cards
  board.style.setProperty('--k', k.toFixed(3));
  const cards = [...board.querySelectorAll('.tok')].map((n) => ({ n, x: n.spot[0] * W, y: n.spot[1] * H, w: n.offsetWidth * k, h: n.offsetHeight * k }));
  for (let round = 0, moved = true; moved && round < 200; round++) {
    moved = false;
    for (const c of cards) c.dx = c.dy = 0;
    cards.forEach((a, i) => {
      for (const b of cards.slice(i + 1)) {
        const x = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x), y = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y);
        if (x < 0.5 || y < 0.5) continue;
        moved = true;
        const [d, by] = x <= y ? ['dx', a.x <= b.x ? x : -x] : ['dy', a.y <= b.y ? y : -y];
        a[d] -= by * 0.3; b[d] += by * 0.3;
      }
    });
    for (const c of cards) {
      c.x = Math.max(c.w / 2 + 4, Math.min(W - c.w / 2 - 4, c.x + c.dx));
      c.y = Math.max(c.h / 2 + 4, Math.min(H - c.h / 2 - 4, c.y + c.dy));
    }
  }
  for (const { n, x, y } of cards) { n.style.left = `${(x / W) * 100}%`; n.style.top = `${(y / H) * 100}%`; }
}
// Metres in your own half (goal line, front, half the width) to where that is drawn, and back.
const SPAN = { full: [-50.5, 8, 30], cage: [-19.4, 1, 11] };
function place(node, { x, z }, cage) {
  const [back, front, half] = cage ? SPAN.cage : SPAN.full;
  node.spot = [0.5 + (z / half) * 0.42, 0.91 - ((x - back) / (front - back)) * 0.8];
  node.style.left = `${node.spot[0] * 100}%`; node.style.top = `${node.spot[1] * 100}%`;
}
function spotAt(board, px, py, cage) {
  const [back, front, half] = cage ? SPAN.cage : SPAN.full, r = board.getBoundingClientRect();
  if (px < r.left || px > r.right || py < r.top || py > r.bottom) return null;
  return slotAt(back + ((91 - ((py - r.top) / r.height) * 100) / 80) * (front - back), (((px - r.left) / r.width) * 100 - 50) / 42 * half, cage);
}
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
    ghost.style.left = `${x / hud.menu}px`; ghost.style.top = `${y / hud.menu}px`;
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
const positionRole = (at) => (at === 'GK' ? 'GK' : /B$/.test(at) ? 'DEF' : /M$/.test(at) ? 'MID' : 'FWD');
const moved = (tactics, cage, index, { x, z }) => { const key = cage ? 'cageShape' : 'shape'; return { [key]: { ...tactics[key], [index]: { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 } } }; };
/** The copy being dragged says what it would be there. */
function showSpot(ghost, spot, cage, p) {
  const em = ghost.querySelector('em');
  if (!spot) return;
  em.className = spot.role; em.innerHTML = label(positionName({ role: spot.role, home: spot }, cage), p);
}

/**
 * Just the shape of a game plan, for the menu. people: who plays where, in a career; otherwise the usual eleven.
 * subs: the bench, for benchEl. onTrade(a, b): two of all those people swap places,
 * when one is dropped on the other or both are clicked.
 */
export function renderShape(el, benchEl, tactics, club, onMove, face, { cage = false, stars = [], people = null, subs = [], onTrade = null } = {}) {
  let picked = null;
  const cards = () => [...el.querySelectorAll('.tok'), ...benchEl.querySelectorAll('button')], benched = (n) => benchEl.contains(n);
  const choose = (n) => {
    if (picked && picked !== n && !(benched(picked) && benched(n))) { onTrade(picked.player, n.player); return; }
    picked = picked === n ? null : n;
    for (const o of cards()) o.classList.toggle('on', o === picked);
  };
  /** Who a card let go here is dropped on. */
  const under = (n, x, y, e) => [...el.querySelectorAll('.tok')].find((o) => { const [a, b] = middle(o); return o !== n && Math.hypot(a - x, b - y) < (benched(n) ? 40 : 24); })
    || (!benched(n) && document.elementFromPoint(e.clientX, e.clientY)?.closest('.subs button')) || null;
  const board = pitch(el, false, cage), names = squadNames(club.id), { five } = startersOf(tactics, cage, stars);
  slotsOf(tactics, cage).forEach((slot, i) => {
    const n = document.createElement(onTrade ? 'button' : 'div'), at = positionName({ role: slot.role, home: slot }, cage), squad = five[i];
    n.className = 'tok';
    n.innerHTML = smallCard(people?.[i] || { name: names[squad], number: squadNumbers(club.id)[squad], squad, role: slot.role }, { at, role: slot.role, club, face });
    n.title = WORD[at]; n.player = people?.[i];
    place(n, slot, cage);
    if (i || onTrade) {
      draggable(n, {
        make: () => n.cloneNode(true),
        over: (ghost, x, y) => showSpot(ghost, spotAt(board, x, y, cage), cage),
        drop: (x, y, e) => {
          const on = onTrade && under(n, x, y, e);
          if (on) { onTrade(n.player, on.player); return; }
          const spot = i ? spotAt(board, x, y, cage) : null;
          if (spot) onMove(moved(tactics, cage, i, spot));
        },
      });
    }
    if (onTrade) n.addEventListener('click', () => choose(n));
    board.append(n);
  });
  const box = benchBox(benchEl, subs);
  for (const p of subs) {
    const b = document.createElement('button'), html = smallCard(p, { at: p.natural, role: positionRole(p.natural), club, face });
    b.innerHTML = html; b.title = `${p.name}, ${WORD[p.natural].toLowerCase()}`; b.player = p; b.disabled = !onTrade;
    if (onTrade) {
      draggable(b, {
        make: () => { const g = document.createElement('div'); g.className = 'tok'; g.innerHTML = html; return g; },
        over: () => {},
        drop: (x, y, e) => { const on = under(b, x, y, e); if (on) onTrade(p, on.player); },
      });
      b.addEventListener('click', () => choose(b));
    }
    box.append(b);
  }
  resetButton(el, tactics, cage, onMove);
}

/** Everyone in a game plan, before there is a match. */
export function lineUp(tactics, club, cage, stars = []) {
  const names = squadNames(club.id), { five } = startersOf(tactics, cage, stars);
  return slotsOf(tactics, cage).map((home, index) => {
    const squad = five[index];
    return { index, role: home.role, home, number: squadNumbers(club.id)[squad], squad, name: names[squad] };
  });
}
/** And the bench. */
export const benchOf = (tactics, club, stars = [], cage = false) => { const names = squadNames(club.id); return startersOf(tactics, cage, stars).bench.map(([natural, number]) => { const squad = SQUAD_NUMBERS.indexOf(number); return { natural, number: squadNumbers(club.id)[squad], squad, name: names[squad] }; }); };
/** Who do you want to be? Click them on the pitch. */
export function renderChoice(el, players, { mine, cage, club, face, onPick }) {
  const board = pitch(el, 'you', cage);
  for (const p of players) {
    const b = document.createElement('button'), at = positionName(p, cage), keeper = at === 'GK';
    b.className = 'tok';
    b.classList.toggle('me', p === mine);
    b.setAttribute('aria-pressed', String(p === mine));
    b.disabled = keeper;
    b.innerHTML = smallCard(p, { at, role: p.role, club, face });
    b.title = keeper ? 'The goalkeeper plays by themselves' : p === mine ? `${WORD[at]} (you)` : `Play as ${p.name}, ${WORD[at].toLowerCase()}`;
    b.addEventListener('click', () => onPick(p, at));
    place(b, p.home, cage);
    board.append(b);
  }
}

/**
 * Your side in a match: the pitch, the bench beside it, and in `el` all about one
 * player. `onSwap` is told when two have changed places, `onMove` gets
 * the change to the game plan when someone is moved, `face` gives a picture of
 * someone. Returns a function that draws it all again.
 */
export function renderSquad(pitchEl, benchEl, el, match, { onSwap, onMove, face, hurt = null }) {
  const team = match.teams[0], cage = match.cage;
  let picked = hurt, said = hurt ? `${hurt.name} is injured. Pick who comes on.` : '', shown = null;
  const slot = (p) => (team.players.includes(p) ? positionName(p, cage) : null);
  const trade = (a, b) => {
    const names = [a.name, b.name];
    said = match.swapPlayers(0, a, b) || `${names[0]} and ${names[1]} have changed places.`;
    picked = null;
    onSwap();
  };
  const choose = (p) => {
    said = '';
    if (!picked || picked === p) picked = picked ? null : p;
    else if (!slot(picked) && !slot(p)) picked = p; // two from the bench: changed your mind
    else trade(picked, p);
    draw();
  };
  const roleAt = (p, at) => (slot(p) ? p.role : positionRole(at));
  const small = (p, at) => smallCard(p, { at, role: roleAt(p, at), club: team.club, face });
  /** Everything about one player, beside the pitch. */
  const big = document.createElement('div');
  big.className = 'bigcard';
  const show = (p) => { shown = p; const at = slot(p) || (picked && slot(picked)) || p.natural; big.innerHTML = bigCard(p, { at, club: team.club, face }); };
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
    b.addEventListener('pointerenter', () => show(p));
    b.addEventListener('focus', () => show(p));
    const mark = (n) => { for (const o of [...pitchEl.querySelectorAll('.tok'), ...benchEl.querySelectorAll('button')]) o.classList.toggle('on', o === n); };
    draggable(b, {
      make: () => {
        if (slot(p)) return b.cloneNode(true);
        const g = document.createElement('div');
        g.className = `tok ${tier(p, p.natural)}`; g.innerHTML = small(p, p.natural);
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
    const board = pitch(pitchEl, true, cage);
    for (const p of team.players) {
      const at = slot(p);
      const b = button(p, `tok ${tier(p, at)}`, small(p, at));
      b.classList.toggle('me', match.human === p);
      b.title = `${WORD[at]}${match.human === p ? ' (you)' : ''}${p.goals ? ` · ${p.goals} goal${p.goals > 1 ? 's' : ''}` : ''} · rated ${rating(p, at)} here`;
      place(b, p.home, cage);
      board.append(b);
    }
    resetButton(pitchEl, team.tactics, cage, (patch) => { onMove(patch); draw(); });

    const people = [...team.players, ...team.bench];
    show(picked || (people.includes(shown) ? shown : match.human) || team.players[0]);
    el.replaceChildren(big);
    const add = (tag, text, cls) => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; el.append(n); return n; };
    if (team.bench.length || team.off.length) add('p', cage ? 'Change players as often as you like.' : freeChanges(match) ? `Swap as many players as you like now. Once the match starts you get ${team.subs} substitutions.` : `Substitutions left: ${team.subs}`, 'note subs-left');
    const say = document.createElement('p');
    say.className = 'note squad-say'; say.setAttribute('role', 'status');
    say.textContent = said || (picked ? `${picked.name} is picked. Now pick the player to swap with.` : 'Drag a player to move them. Drop one on another, or pick two, to swap them.');
    pitchEl.append(say);
    const list = (box, people, gone = false) => {
      for (const p of people) {
        // With someone on the pitch picked, the bench shows how good they'd be there.
        const as = (picked && slot(picked)) || p.natural;
        const b = button(p, tier(p, as), small(p, as));
        b.title = `${p.name}, ${WORD[p.natural].toLowerCase()}: rated ${rating(p, as)} as ${as}`;
        b.disabled = gone;
        box.append(b);
      }
    };
    list(benchBox(benchEl, team.bench, cage || freeChanges(match) ? '' : `${team.subs} left`), team.bench);
    if (team.off.length) { add('h3', 'Not available'); list(add('div', '', 'squad'), team.off, true); }
  }
  draw();
  return draw;
}
