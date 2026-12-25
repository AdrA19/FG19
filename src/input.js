// Raw keyboard / mouse / touch state with pointer lock support. What was pressed is
// noted as the game's own key for it: see keys.js.
import { gameKey, keyOf } from './keys.js';

const BUTTON = /^Mouse(\d)$/;
export class Input {
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since last frame
    this.released = new Set();
    this.mouse = { dx: 0, dy: 0, buttons: new Set(), pressed: new Set(), released: new Set() };
    this.cursor = null; // { x, y } in client pixels, once the mouse has moved
    this.locked = false;
    this.touch = false; // playing with fingers: no pointer lock, on-screen stick
    this.stick = { x: 0, y: 0, sprint: false, close: false }; // y up = forward
    this.curl = 0; // -1 or 1: the next kick bends, picked on the screen

    addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !e.target.closest?.('button, input, select')) e.preventDefault(); // no page scroll
      const leaving = e.code === 'Tab' && (e.altKey || e.ctrlKey || e.metaKey); // Alt+Tab
      this.press(keyOf(e), !e.repeat && !leaving); this.shift(e);
      if (e.code === 'Escape') this.esc = true;
    });
    addEventListener('keyup', (e) => {
      this.letGo(keyOf(e)); this.shift(e);
      if (e.code === 'Escape') { this.esc = false; if (this.later) { this.later = false; this.lock(true); } }
    });
    addEventListener('blur', () => { this.esc = false; this.releaseAll(); });
    // The click that only catches the mouse is not a shot. (Where it can't be caught, every click plays.)
    this.catching = () => false; this.noLock = false;
    document.addEventListener('pointerlockerror', () => { if (!this.quiet && !this.tells) this.noLock = true; }); // tells: the request itself says how it went, see lock
    el.addEventListener('mousedown', (e) => { if (this.catching() && !this.noLock) { e.preventDefault(); return; } this.click(e.button, true); e.preventDefault(); });
    this.clicked = new Set(); // buttons that went down on the pitch
    addEventListener('mouseup', (e) => { if (e.button > 2) e.preventDefault(); if (this.clicked.has(e.button)) this.click(e.button, false); }); // the side buttons would leave the page
    // Anywhere on the page: a right-click menu mid-match would swallow held buttons.
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      this.shift(e);
      if (!this.locked) { if (!this.touch) this.cursor = { x: e.clientX, y: e.clientY }; return; }
      // Some browsers report the jump to the locked position as a movement.
      if (this.justLocked) { this.justLocked = false; return; }
      this.mouse.dx += e.movementX || 0;
      this.mouse.dy += e.movementY || 0;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      this.justLocked = this.locked;
      if (this.locked) this.noLock = false;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  /** Every key and mouse event tells if Shift is down: that puts right what was missed while you were in a menu, a replay or another window. */
  shift(e) {
    const is = gameKey('ShiftLeft');
    if (!e.isTrusted || !is || BUTTON.test(is)) return;
    if (!e.shiftKey) this.keys.delete(is); else this.keys.add(is);
  }
  /** One of the game's keys goes down. first: just now, not held. */
  press(key, first = true) {
    if (!key) return;
    const b = BUTTON.exec(key);
    if (!b) { if (first) this.pressed.add(key); this.keys.add(key); } else if (first) { this.mouse.pressed.add(Number(b[1])); this.mouse.buttons.add(Number(b[1])); }
  }
  letGo(key) {
    if (!key) return;
    const b = BUTTON.exec(key);
    if (!b) { this.keys.delete(key); this.released.add(key); } else if (this.mouse.buttons.delete(Number(b[1]))) this.mouse.released.add(Number(b[1]));
  }
  /** A mouse button. One that stands for a key is passed on as that key, so that everybody hears of it. */
  click(button, on) {
    const key = gameKey(`Mouse${button}`);
    if (on) this.clicked.add(button); else this.clicked.delete(button);
    if (!key) return;
    if (BUTTON.test(key)) { if (on) this.press(key); else this.letGo(key); } else dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: key }));
  }

  /** On-screen buttons act as extra keys. */
  virtual(code, on) {
    if (on) { this.keys.add(code); this.pressed.add(code); }
    else if (this.keys.delete(code)) this.released.add(code);
  }

  releaseAll() {
    this.keys.clear(); this.mouse.buttons.clear(); this.clicked?.clear();
    this.dropped = true; // nobody let go of these on purpose: the controller must not kick
    this.stick.x = this.stick.y = 0; this.stick.sprint = this.stick.close = false; this.curl = 0;
  }

  /** quiet: only a try. For a moment after Esc browsers say no, which doesn't mean they never will. */
  lock(quiet = false) {
    if (this.touch || !this.el.requestPointerLock) return;
    if (this.esc) { this.later = true; return; } // Esc is still held: the browser would take the mouse away again at once
    this.lockedAt = performance.now();
    this.quiet = quiet;
    const no = () => { if (!quiet) this.noLock = true; };
    const plain = () => { try { const r = this.el.requestPointerLock(); this.tells = !!r?.catch; if (r?.catch) r.catch(no); } catch { /* needs a user gesture */ } };
    if (this.noRaw) { plain(); return; }
    // First without the system's mouse acceleration. Not every browser can: that is no reason to give up, so only the plain request counts.
    try {
      const r = this.el.requestPointerLock({ unadjustedMovement: true });
      this.tells = !!r?.catch;
      if (r?.catch) r.catch((e) => { if (e?.name === 'NotSupportedError') this.noRaw = true; plain(); });
    } catch { plain(); }
  }
  unlock() { this.later = false; if (document.exitPointerLock) document.exitPointerLock(); }

  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  up(code) { return this.released.has(code); }
  btn(b) { return this.mouse.buttons.has(b); }
  btnHit(b) { return this.mouse.pressed.has(b); }
  btnUp(b) { return this.mouse.released.has(b); }

  endFrame() {
    this.pressed.clear(); this.released.clear();
    this.mouse.pressed.clear(); this.mouse.released.clear();
    this.mouse.dx = 0; this.mouse.dy = 0;
  }
}
