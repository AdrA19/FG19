import { FORMATIONS, MENTALITY, BUILDUP, PRESS, LINE, WIDTH, positionName } from './sim/tactics.js';
import { dropPlan, planCalled, plansFor, savePlan } from './plans.js';

// Builds the tactics form (used pre-match and in the mid-match panel).
// `get()` returns the current tactics object; `set(patch)` applies a change.
// `squad`: who can be captain and take set pieces, { on, bench } (see takersFrom); none in the cage.
export function renderTacticsForm(container, get, set, squad = null, cage = false) {
  container.innerHTML = '';
  const t = get();
  container.append(savedPlans(container, get, (plan) => {
    const was = container.firstChild;
    set(plan);
    if (container.firstChild === was) renderTacticsForm(container, get, set, squad, cage); // some pages draw it again themselves
  }, cage));
  const row = (label, el, note) => {
    const r = document.createElement('div');
    r.className = 'row';
    r.dataset.tactic = label;
    const l = document.createElement('label'); l.textContent = label;
    r.append(l, el);
    container.appendChild(r);
    if (note) { const n = document.createElement('div'); n.className = 'note'; n.textContent = note; container.appendChild(n); }
  };
  const seg = (key, options, conv = (v) => v) => {
    const d = document.createElement('div');
    d.className = 'seg';
    for (const [value, text, title] of options) {
      const b = document.createElement('button');
      b.textContent = text;
      if (title) b.title = title;
      b.classList.toggle('on', String(t[key]) === String(value) && !(key === 'formation' && t.shape)); // moved by hand: none of them
      b.addEventListener('click', () => {
        set(key === 'formation' ? { formation: value, shape: null } : { [key]: conv(value) });
        for (const o of d.children) o.classList.toggle('on', o === b);
      });
      d.appendChild(b);
    }
    return d;
  };
  row('Formation', seg('formation', Object.keys(FORMATIONS).map((f) => [f, f])));
  row('Mentality', seg('mentality', MENTALITY.map((m, i) => [m.key, String(i + 1), m.label]), Number), '1 to 5: park the bus · defensive · balanced · attacking · all-out');
  row('Build-up', seg('buildup', Object.entries(BUILDUP).map(([k, v]) => [k, k[0].toUpperCase() + k.slice(1), v])));
  row('Pressing', seg('press', PRESS.map((v, i) => [i, ['Stand off', 'Mid block', 'High press'][i], v]), Number));
  row('Defensive line', seg('line', LINE.map((v, i) => [i, ['Deep', 'Normal', 'High'][i], v]), Number));
  row('Width', seg('width', WIDTH.map((v, i) => [i, v]), Number));
  row('Crosses from wide', seg('crosses', [[true, 'On'], [false, 'Off']], (v) => v === true || v === 'true'));
  if (!squad) return;
  for (const [key, label, stat, skill] of [['captain', 'Captain'], ['penalty', 'Penalty taker', 'shot', 'shooting'], ['freekick', 'Free kick taker', 'curl', 'curl'], ['corner', 'Corner taker', 'curl', 'curl']]) {
    const pick = document.createElement('select'), best = (list) => (stat && list[0]?.attrs ? [...list].sort((a, b) => b.attrs[stat] - a.attrs[stat]) : list);
    const add = (to, list) => { for (const p of best(list)) to.append(new Option(`${p.number} ${p.name} (${p.at})${p.attrs && stat ? `: ${Math.round(p.attrs[stat] * 100)} ${skill}` : ''}`, p.squad)); };
    pick.setAttribute('aria-label', label);
    pick.append(new Option('Automatic', ''));
    const can = (list) => (key === 'captain' ? list : list.filter((p) => p.at !== 'GK')), bench = can(squad.bench);
    add(pick, can(squad.on));
    if (bench.length) { const g = document.createElement('optgroup'); g.label = 'On the bench'; add(g, bench); pick.append(g); }
    pick.value = String(t.takers?.[key] ?? '');
    if (pick.selectedIndex < 0) pick.value = ''; // not here today
    pick.addEventListener('change', () => { const takers = { ...get().takers }; if (pick.value) takers[key] = Number(pick.value); else delete takers[key]; set({ takers }); });
    row(label, pick, key === 'captain' ? 'Team-mates near the captain get their energy back a quarter faster. If the captain goes off, someone else takes the armband.' : '');
  }
  const n = document.createElement('div'); n.className = 'note';
  n.textContent = 'Automatic takers: you, or whoever is nearest. Free kicks in your own half are always automatic.';
  container.append(n);
}
const told = new WeakMap(); // by form: what it said last and which plan is picked, since a form is made anew after each change
/** The plans you saved: pick one and load it, or save what is set now under a name. */
function savedPlans(container, get, load, cage) {
  const box = document.createElement('div'), say = told.get(container) || {}, names = plansFor(cage);
  told.delete(container);
  box.className = 'saved-plans';
  const again = (what) => { told.set(container, what); box.replaceWith(savedPlans(container, get, load, cage)); };
  const button = (text, run) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary'; b.textContent = text; b.addEventListener('click', () => run(b)); return b; };
  if (names.length) {
    const row = document.createElement('div'), pick = document.createElement('select');
    pick.setAttribute('aria-label', 'Saved tactics');
    pick.append(...names.map((n) => new Option(n, n)));
    if (names.includes(say.name)) pick.value = say.name;
    row.append(pick,
      button('Load', () => { const plan = planCalled(pick.value, cage); if (plan) { told.set(container, { name: pick.value, text: `${pick.value} is loaded.` }); load(plan); } }),
      button('Delete', (b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure?'; return; } dropPlan(pick.value, cage); again({ text: `${pick.value} is deleted.` }); }));
    box.append(row);
  }
  const row = document.createElement('div'), name = document.createElement('input');
  Object.assign(name, { type: 'text', maxLength: 24, placeholder: 'Name for these tactics', value: say.name || '' });
  name.setAttribute('aria-label', 'Name for these tactics');
  const save = () => { const done = savePlan(name.value, get(), cage); again({ name: done.name || name.value, text: done.text }); };
  name.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') save(); }); // letters are not controls here
  row.append(name, button('Save', save));
  box.append(row);
  if (say.text) { const n = document.createElement('p'); n.className = 'note'; n.setAttribute('role', 'status'); n.textContent = say.text; box.append(n); }
  return box;
}
/** Everyone who could be captain or take a set piece. `cage`: nobody. */
export const takersFrom = (players, bench, cage) => {
  const who = (list, at) => list.map((p) => ({ squad: p.squad, number: p.number, name: p.name, at: at(p), attrs: p.attrs }));
  return cage ? null : { on: who(players, (p) => positionName(p)), bench: who(bench, (p) => p.natural) };
};
