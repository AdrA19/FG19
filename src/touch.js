// Touch screens: floating move stick on the left, drag to look on the right. A
// drag that starts on an action button looks too, so you can aim while you hold a kick.
// The action buttons also work with a mouse when the pointer isn't locked.
import { fitHud, hud } from './scale.js';

const RADIUS = 56; // px from the stick's centre to full jogging speed
const LOOK_GAIN = 2.2;
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } };

/** The whole screen, sideways, where the browser allows it (iPhones don't). Only works from a tap. */
export function wholeScreen() {
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}

export function initTouch(input, { pause, tactics, newBall, replay, view: turn, look }) {
  const $ = (id) => document.getElementById(id);
  const view = input.el, stickEl = $('stick'), knob = $('stick-knob');
  let move = null, drag = null; // { id, x, y }

  const setTouch = (on) => {
    if (input.touch === on) return;
    input.touch = on;
    document.body.classList.toggle('touch', on);
    fitHud();
  };
  const putStick = (x, y) => { stickEl.style.left = `${x / hud.k}px`; stickEl.style.top = `${y / hud.k}px`; };
  setTouch(matchMedia('(pointer: coarse)').matches); fitHud();
  addEventListener('pointerdown', (e) => setTouch(e.pointerType === 'touch'), true);

  // Keep the browser from turning taps on the pitch into mouse clicks.
  view.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

  const setStick = (dx, dy) => {
    const l = Math.hypot(dx, dy);
    const k = l > RADIUS ? RADIUS / l : 1;
    const dead = l < 8;
    input.stick.x = dead ? 0 : (dx * k) / RADIUS;
    input.stick.y = dead ? 0 : (-dy * k) / RADIUS;
    input.stick.sprint = l > RADIUS * 1.25; input.stick.close = !dead && l < RADIUS * 0.55; // a gentle push: close control
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    stickEl.classList.toggle('sprint', input.stick.sprint);
  };
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    view.setPointerCapture(e.pointerId);
    if (e.clientX < innerWidth * 0.45) {
      if (move) return;
      move = { id: e.pointerId, x: e.clientX, y: e.clientY };
      putStick(e.clientX, e.clientY);
      stickEl.classList.add('live');
    } else if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  view.addEventListener('pointermove', (e) => {
    if (move && e.pointerId === move.id) {
      // The stick comes along when your thumb wanders off, so turning back is always quick.
      const dx = e.clientX - move.x, dy = e.clientY - move.y, far = Math.hypot(dx, dy) - RADIUS * 1.5;
      if (far > 0) { const k = far / (far + RADIUS * 1.5); move.x += dx * k; move.y += dy * k; putStick(move.x, move.y); }
      setStick(e.clientX - move.x, e.clientY - move.y);
    }
    else if (drag && e.pointerId === drag.id) {
      if (look()) {
        input.mouse.dx += (e.clientX - drag.x) * LOOK_GAIN;
        input.mouse.dy += (e.clientY - drag.y) * LOOK_GAIN;
      }
      drag.x = e.clientX; drag.y = e.clientY;
    }
  });
  const end = (e) => {
    if (move && e.pointerId === move.id) {
      move = null; setStick(0, 0);
      stickEl.classList.remove('live');
      stickEl.style.left = stickEl.style.top = '';
    } else if (drag && e.pointerId === drag.id) drag = null;
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);

  for (const el of document.querySelectorAll('.act')) {
    const code = `Act${el.dataset.slot}`;
    let at = null;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); input.virtual(code, true); if (e.pointerType === 'touch') { at = { x: e.clientX, y: e.clientY }; buzz(8); } });
    el.addEventListener('pointermove', (e) => {
      if (!at || !look()) return;
      input.mouse.dx += (e.clientX - at.x) * LOOK_GAIN; input.mouse.dy += (e.clientY - at.y) * LOOK_GAIN;
      at = { x: e.clientX, y: e.clientY };
    });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { at = null; input.virtual(code, false); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const flick = $('t-flick');
  flick.addEventListener('pointerdown', (e) => { e.preventDefault(); flick.setPointerCapture(e.pointerId); input.virtual('Space', true); buzz(8); });
  const skill = $('t-skill');
  skill.addEventListener('pointerdown', (e) => { e.preventDefault(); input.virtual('KeyF', true); input.virtual('KeyF', false); buzz(8); }); // let go at once: the button may be gone before your finger is
  for (const b of $('t-curve').children) b.addEventListener('pointerdown', (e) => { e.preventDefault(); const c = Number(b.dataset.curl); input.curl = input.curl === c ? 0 : c; buzz(8); });
  for (const t of ['pointerup', 'pointercancel']) flick.addEventListener(t, () => input.virtual('Space', false));
  // A click only comes from the first finger on the screen, and the left thumb is nearly always there.
  const tap = (id, fn) => {
    const el = $(id); let at = -1e9;
    el.addEventListener('pointerup', (e) => { const r = el.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; at = performance.now(); fn(); });
    el.addEventListener('touchend', (e) => e.preventDefault(), { passive: false }); // no click afterwards, on whatever is there by then
    el.addEventListener('click', () => { if (performance.now() - at > 600) fn(); }); // keyboards and screen readers
  };
  tap('t-lock', () => { input.virtual('Tab', true); input.virtual('Tab', false); });
  tap('t-auto', () => { input.virtual('KeyG', true); input.virtual('KeyG', false); });
  tap('t-pause', pause);
  tap('t-ball', newBall);
  tap('t-tactics', tactics);
  tap('t-replay', replay);
  tap('t-view', turn);
}
