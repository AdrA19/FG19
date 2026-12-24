// Raw keyboard / mouse / touch state with pointer lock support.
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
      if (!e.repeat && !(e.code === 'Tab' && (e.altKey || e.ctrlKey || e.metaKey))) this.pressed.add(e.code); // Alt+Tab is for leaving
      this.keys.add(e.code); this.shift(e);
      if (e.code === 'Escape') this.esc = true;
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code); this.released.add(e.code); this.shift(e);
      if (e.code === 'Escape') { this.esc = false; if (this.later) { this.later = false; this.lock(true); } }
    });
    addEventListener('blur', () => { this.esc = false; this.releaseAll(); });
    // The click that only catches the mouse is not a shot. (Where it can't be caught, every click plays.)
    this.catching = () => false; this.noLock = false;
    document.addEventListener('pointerlockerror', () => { if (!this.quiet && !this.tells) this.noLock = true; }); // tells: the request itself says how it went, see lock
    el.addEventListener('mousedown', (e) => { if (this.catching() && !this.noLock) { e.preventDefault(); return; } this.mouse.buttons.add(e.button); this.mouse.pressed.add(e.button); e.preventDefault(); });
    addEventListener('mouseup', (e) => { if (this.mouse.buttons.has(e.button)) this.mouse.released.add(e.button); this.mouse.buttons.delete(e.button); });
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
    if (!e.shiftKey) { this.keys.delete('ShiftLeft'); this.keys.delete('ShiftRight'); }
    else if (!this.keys.has('ShiftLeft') && !this.keys.has('ShiftRight')) this.keys.add('ShiftLeft');
  }

  /** On-screen buttons act as extra keys. */
  virtual(code, on) {
    if (on) { this.keys.add(code); this.pressed.add(code); }
    else if (this.keys.delete(code)) this.released.add(code);
  }

  releaseAll() {
    this.keys.clear(); this.mouse.buttons.clear();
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
