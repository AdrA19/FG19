// Touch screens: floating move stick on the left, drag to look on the right.
// The action buttons also work with a mouse when the pointer isn't locked.
const RADIUS = 56; // px from the stick's centre to full jogging speed
const LOOK_GAIN = 2.2;

export function initTouch(input, { pause, tactics, newBall, replay, look }) {
  const $ = (id) => document.getElementById(id);
  const view = input.el, stickEl = $('stick'), knob = $('stick-knob');
  let move = null, drag = null; // { id, x, y }

  const setTouch = (on) => {
    if (input.touch === on) return;
    input.touch = on;
    document.body.classList.toggle('touch', on);
  };
  setTouch(matchMedia('(pointer: coarse)').matches);
  addEventListener('pointerdown', (e) => setTouch(e.pointerType === 'touch'), true);

  // Keep the browser from turning taps on the pitch into mouse clicks.
  view.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

  const setStick = (dx, dy) => {
    const l = Math.hypot(dx, dy);
    const k = l > RADIUS ? RADIUS / l : 1;
    const dead = l < 8;
    input.stick.x = dead ? 0 : (dx * k) / RADIUS;
    input.stick.y = dead ? 0 : (-dy * k) / RADIUS;
    input.stick.sprint = l > RADIUS * 1.25;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    stickEl.classList.toggle('sprint', input.stick.sprint);
  };
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    view.setPointerCapture(e.pointerId);
    if (e.clientX < innerWidth * 0.45) {
      if (move) return;
      move = { id: e.pointerId, x: e.clientX, y: e.clientY };
      stickEl.style.left = `${e.clientX}px`; stickEl.style.top = `${e.clientY}px`;
      stickEl.classList.add('live');
    } else if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  view.addEventListener('pointermove', (e) => {
    if (move && e.pointerId === move.id) setStick(e.clientX - move.x, e.clientY - move.y);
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
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); input.virtual(code, true); });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => input.virtual(code, false));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const flick = $('t-flick');
  flick.addEventListener('pointerdown', (e) => { e.preventDefault(); flick.setPointerCapture(e.pointerId); input.virtual('Space', true); });
  for (const t of ['pointerup', 'pointercancel']) flick.addEventListener(t, () => input.virtual('Space', false));
  $('t-lock').addEventListener('click', () => { input.virtual('Tab', true); input.virtual('Tab', false); });
  $('t-auto').addEventListener('click', () => { input.virtual('KeyG', true); input.virtual('KeyG', false); });
  $('t-pause').addEventListener('click', pause);
  $('t-ball').addEventListener('click', newBall);
  $('t-tactics').addEventListener('click', tactics);
  $('t-replay').addEventListener('click', replay);
}
