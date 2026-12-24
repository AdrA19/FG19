// The match screen (#hud) is laid out for a certain amount of room. With less than
// that all of it gets smaller together, so nothing ends up on top of anything else.
const ROOM = { mouse: [1040, 720], touch: [760, 360] }, SMALLEST = { mouse: 0.55, touch: 0.7 };
/** k: how big it is drawn, 1 or less. Places on the screen in pixels are divided by it to get places in the HUD. */
export const hud = { k: 1 };
export function fitHud() {
  const how = document.body.classList.contains('touch') ? 'touch' : 'mouse', [w, h] = ROOM[how];
  hud.k = Math.max(SMALLEST[how], Math.min(1, innerWidth / w, innerHeight / h));
  document.documentElement.style.setProperty('--ui', hud.k.toFixed(4));
}
addEventListener('resize', fitHud);
