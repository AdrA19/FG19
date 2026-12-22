import { FORMATIONS, MENTALITY, BUILDUP, PRESS, LINE, WIDTH } from './sim/tactics.js';

// Builds the tactics form (used pre-match and in the mid-match panel).
// `get()` returns the current tactics object; `set(patch)` applies a change.
export function renderTacticsForm(container, get, set) {
  container.innerHTML = '';
  const t = get();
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
  row('Mentality', seg('mentality', MENTALITY.map((m, i) => [m.key, String(i + 1), m.label]), Number), 'Keys 1–5 in game: park the bus · defensive · balanced · attacking · all-out');
  row('Build-up', seg('buildup', Object.entries(BUILDUP).map(([k, v]) => [k, k[0].toUpperCase() + k.slice(1), v])));
  row('Pressing', seg('press', PRESS.map((v, i) => [i, ['Stand off', 'Mid block', 'High press'][i], v]), Number));
  row('Defensive line', seg('line', LINE.map((v, i) => [i, ['Deep', 'Normal', 'High'][i], v]), Number));
  row('Width', seg('width', WIDTH.map((v, i) => [i, v]), Number));
  row('Crosses from wide', seg('crosses', [[true, 'On'], [false, 'Off']], (v) => v === true || v === 'true'));
}
