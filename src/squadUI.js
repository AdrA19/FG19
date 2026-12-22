// The Players tab in Tactics: who is on the pitch, who is on the bench. Pick
// one, then another, and they trade places.
import { positionName } from './sim/tactics.js';
import { overall } from './sim/teams.js';
import { freeChanges } from './sim/squad.js';

const LINE = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
const cards = (p) => (p.red ? '<i class="bk red" title="Sent off"></i>' : p.yellow ? '<i class="bk" title="Booked"></i>' : '');

export function renderSquad(el, match, teamId = 0) {
  const team = match.teams[teamId], cage = match.cage;
  let picked = null, said = '';
  const draw = () => {
    el.replaceChildren();
    const add = (tag, text, cls) => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; el.append(n); return n; };
    const slot = (p) => (team.players.includes(p) ? positionName(p, cage) : null);
    const free = freeChanges(match);
    if (!team.bench.length && !team.off.length) add('p', 'There is no bench in practice, but you can swap positions.', 'note');
    else add('p', cage ? 'Change players as often as you like.' : free ? 'Changes before kick-off are free.' : `Substitutions left: ${team.subs}`, 'note subs-left');
    add('p', said || (picked ? `Now pick who trades places with ${picked.name}.` : 'Pick two players to trade places.'), 'note squad-say').setAttribute('role', 'status');
    const list = (title, people, gone = false) => {
      if (!people.length) return;
      add('h3', title);
      const box = document.createElement('div'); box.className = 'squad'; el.append(box);
      for (const p of people) {
        const b = document.createElement('button'), at = slot(p);
        // With someone on the pitch picked, the bench shows how good they'd be there.
        const as = at || (picked && slot(picked)) || p.natural, v = Math.round(overall(p.attrs, as) * 100);
        b.disabled = gone;
        b.classList.toggle('on', p === picked);
        b.innerHTML = `<em>${at || p.natural}</em><b>${p.number}</b><span>${p.name}${match.human === p ? ' (you)' : ''}</span>${p.goals ? `<small>${p.goals} goal${p.goals > 1 ? 's' : ''}</small>` : ''}${cards(p)}<u title="Energy"><s style="width:${Math.round(p.fit * 100)}%"${p.fit < 0.8 ? ' class="low"' : ''}></s></u><strong class="${v >= 80 ? 'good' : v < 60 ? 'weak' : ''}" title="How good they are as ${as}">${v}</strong>`;
        b.addEventListener('click', () => {
          said = '';
          if (!picked || picked === p) picked = picked ? null : p;
          else if (!slot(picked) && !slot(p)) picked = p; // two from the bench: changed your mind
          else { const a = picked.name, c = p.name; said = match.swapPlayers(teamId, picked, p) || `${a} and ${c} have changed places.`; picked = null; }
          draw();
        });
        box.append(b);
      }
    };
    list('On the pitch', [...team.players].sort((a, b) => LINE[a.role] - LINE[b.role] || a.home.z - b.home.z));
    list('Bench', team.bench);
    list('Off for good', team.off, true);
  };
  draw();
}
