// The match screen (#hud) is laid out for a certain amount of room. With less than
// that all of it gets smaller together, so nothing ends up on top of anything else.
const ROOM = { mouse: [1040, 720], touch: [760, 360] }, SMALLEST = { mouse: 0.55, touch: 0.7 };
const MENU = [900, 560]; // the least a page of the menu gets when you make it bigger
/** k: how big it is drawn. Places on the screen in pixels are divided by it to get places in the HUD. menu: the same for the menus and panels. */
export const hud = { k: 1, menu: 1 };
let size = 1; // what you chose
export function fitHud() {
  const how = document.body.classList.contains('touch') ? 'touch' : 'mouse', [w, h] = ROOM[how], { style } = document.documentElement;
  hud.k = Math.max(SMALLEST[how] * Math.min(1, size), Math.min(size, innerWidth / w, innerHeight / h));
  hud.menu = size <= 1 ? size : Math.min(size, Math.max(1, Math.min(innerWidth / MENU[0], innerHeight / MENU[1])));
  style.setProperty('--ui', hud.k.toFixed(4)); style.setProperty('--menu', hud.menu.toFixed(4));
}
/** percent: 100 is as it was made. */
export function setSize(percent) { size = Math.max(0.5, Math.min(2, Number(percent) / 100 || 1)); fitHud(); }
addEventListener('resize', fitHud);
