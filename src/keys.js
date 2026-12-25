// Your own keys. The game itself only knows its own ones (KeyW is "run forward", Mouse0
// the hard kick...); here a key or mouse button you press becomes the one it stands for.
/** What can be put on another key, by the key it comes with. */
export const ACTIONS = {
  KeyW: 'Run forward', KeyA: 'Run left', KeyS: 'Run back', KeyD: 'Run right', ShiftLeft: 'Sprint',
  Mouse0: 'Hard kick, pressure', Mouse2: 'Low kick, slide', KeyC: 'Lofted kick, switch', KeyQ: 'Curve left', KeyE: 'Curve right',
  Space: 'Flick up, jump', KeyF: 'Skill moves', KeyX: 'Close control', Tab: 'Lock on the ball',
  KeyT: 'Tactics', KeyV: 'Camera', KeyG: 'Auto play', KeyR: 'Replay', KeyB: 'New ball', KeyH: 'Controls panel', KeyP: 'Pause', KeyN: 'Next lesson', KeyM: 'All lessons',
};
// Those that have to stay what they are: ways out, the mentality, and what belongs to the browser.
const FIXED = /^(Escape|Digit[1-5]|Numpad[1-5]|F\d+|Control.*|Alt.*|Meta.*|OS.*|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Fn.*|Unidentified|)$/;
const SHORT = { Mouse0: 'L-click', Mouse1: 'Wheel', Mouse2: 'R-click' }, LONG = { Mouse0: 'Left click', Mouse1: 'Wheel click', Mouse2: 'Right click' };
const NAMES = { ShiftLeft: 'Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Backspace', Delete: 'Del', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn' };

let mine = {}; // by action: { code, label } of the key you gave it
let stands = new Map(), left = new Set(); // your key: its action; keys that came with an action and have none now
const named = (v) => String(v ?? '').replace(/[<>&"'`\s]/g, '').slice(0, 9);
function sort() {
  for (const [a, k] of Object.entries(mine)) if (k.code === a) delete mine[a];
  stands = new Map(Object.entries(mine).map(([a, k]) => [k.code, a]));
  left = new Set(Object.keys(mine).filter((a) => !stands.has(a)));
}
/** Left and right Shift are one key. */
const one = (code) => (code === 'ShiftRight' ? 'ShiftLeft' : code);
/** The key the game knows for the one that was pressed, or null. Mouse buttons are Mouse0, Mouse1... */
export function gameKey(pressed) { const code = one(pressed); return stands.get(code) || (left.has(code) ? null : code); }
/** The same for a key event. The game's own events (buttons on the screen) are right already. */
export const keyOf = (e) => (e.isTrusted ? gameKey(e.code) : e.code) || '';
const codeFor = (action) => mine[action]?.code || action;
/** What it says on the key of an action. long: for reading in a sentence. */
export function keyName(action, long = false) {
  const { code, label } = mine[action] || { code: action };
  return (long ? LONG : SHORT)[code] || (/^Mouse\d/.test(code) ? `Mouse ${Number(code.slice(5)) + 1}` : NAMES[code] || label || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num '));
}
/** Text with keys in it: "{KeyF} + {KeyW}". */
export const withKeys = (text, long) => text.replace(/\{(\w+)\}/g, (_, a) => keyName(a, long));

/** From the settings. Whatever isn't whole is left out. */
export function readKeys(kept) {
  mine = {};
  for (const [a, k] of Object.entries(kept && typeof kept === 'object' ? kept : {})) if (Object.hasOwn(ACTIONS, a) && typeof k?.code === 'string' && /^\w{1,20}$/.test(k.code) && !FIXED.test(k.code)) mine[a] = { code: one(k.code), label: named(k.label) };
  if (new Set(Object.keys(ACTIONS).map(codeFor)).size < Object.keys(ACTIONS).length) mine = {}; // two on one key: not something you did here
  sort();
}
export const myKeys = () => ({ ...mine });
/** Put an action on another key. If that one was taken they trade places. Returns what to tell you. */
export function bindKey(action, pressed, label = '') {
  const code = one(pressed);
  if (FIXED.test(code)) return { text: 'That key can’t be used. Try another one.' };
  if (codeFor(action) === code) return { ok: true, text: '' };
  const other = Object.keys(ACTIONS).find((a) => codeFor(a) === code), was = mine[action] || { code: action };
  mine[action] = { code, label: label.length === 1 ? named(label.toUpperCase()) : '' };
  if (other) mine[other] = was;
  sort();
  return { ok: true, text: `${ACTIONS[action]} is now ${keyName(action, true)}.${other ? ` ${ACTIONS[other]} moved to ${keyName(other, true)}.` : ''}` };
}
export function resetKeys() { mine = {}; sort(); }
