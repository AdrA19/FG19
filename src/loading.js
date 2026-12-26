// The loading screen. The page shows it by itself while it comes in (game.html and single.mjs
// move its bar); from here on it is also there while a match is made ready.
const TIPS = [
  'Let go of a kick just before the ball arrives and you hit it first time.',
  'Turn hard about two steps from a defender and their ankles go.',
  'Sprint only when you need to. Your energy comes back when you walk.',
  'A slide that reaches the ball always knocks it away.',
  'Curve a free kick round the wall.',
  'Save your tactics under a name and load them anywhere.',
  'A step-over right before you cut makes it easier to break ankles.',
  'Stay near your captain: energy comes back faster there.',
  'Direct teams kick it long. Possession teams pass it out short.',
  'Shoot early: keepers are beaten by pace and by surprise.',
  'You can put every button on another key, on the Controls page.',
  'In the cage the walls are your friends: play the ball off them.',
  'Don’t rush at a dribbler. Stand your ground, then take the ball.',
  'In a career, look at how injury prone someone is before you buy.',
];
const LEAST = 600; // ms: shorter than that and nobody can read it
const $ = (id) => document.getElementById(id);
const soon = (run) => requestAnimationFrame(() => requestAnimationFrame(run)); // once this has been drawn
let busy = false, last = -1;

/** Off with it, now that there is something to see. */
export function loaded() {
  const el = $('loading');
  el.style.setProperty('--done', 1); el.classList.add('done');
  setTimeout(() => { if (!busy) el.hidden = true; }, 300);
}
/** Do something that takes a moment behind the loading screen. text: what is being made ready. */
export function behindLoading(text, run) {
  if (busy) return;
  busy = true;
  const el = $('loading'), from = performance.now();
  last = (last + 1 + Math.floor(Math.random() * (TIPS.length - 1))) % TIPS.length;
  $('ld-text').textContent = text; $('ld-tip').textContent = TIPS[last];
  el.style.setProperty('--done', 0.15); el.classList.add('again'); el.classList.remove('done'); el.hidden = false;
  document.activeElement?.blur?.();
  soon(() => {
    try { run(); } finally {
      el.style.setProperty('--done', 0.9);
      soon(() => setTimeout(() => { busy = false; loaded(); }, Math.max(0, LEAST - (performance.now() - from))));
    }
  });
}
