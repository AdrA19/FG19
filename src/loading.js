// The loading screen. The page shows it by itself while it comes in (loadingScene.js paints it,
// single.mjs moves its bar); from here on it is also there while a match is made ready.
const LEAST = 600; // ms: shorter than that and nobody can read it
const $ = (id) => document.getElementById(id);
const soon = (run) => requestAnimationFrame(() => requestAnimationFrame(run)); // once this has been drawn
let busy = false;

/** Off with it, now that there is something to see. */
export function loaded() {
  const el = $('loading');
  window.fg19load?.(1); el.classList.add('done');
  setTimeout(() => { if (!busy) el.hidden = true; }, 350);
}
/** Do something that takes a moment behind the loading screen. text: what is being made ready. */
export function behindLoading(text, run) {
  if (busy) return;
  busy = true;
  const el = $('loading'), from = performance.now();
  $('ld-text').textContent = text;
  el.classList.add('again'); el.classList.remove('done'); el.hidden = false;
  window.fg19tip?.(); window.fg19scene?.(); window.fg19load?.(0.1);
  document.activeElement?.blur?.();
  soon(() => {
    try { run(); } finally {
      window.fg19load?.(0.8);
      soon(() => setTimeout(() => { busy = false; loaded(); }, Math.max(0, LEAST - (performance.now() - from))));
    }
  });
}
