// Club crests: made up, drawn from a few shapes, and the same drawing on the
// shirts (canvas) as in the menus (SVG).
import { CLUBS, mainColour, secondColour } from './sim/teams.js';

// Outlines on a 64 x 72 card.
const SHIELDS = [
  'M6 6H58V34C58 52 44 63 32 68C20 63 6 52 6 34Z',
  'M32 6A30 30 0 1 1 31.9 6Z',
  'M8 10Q20 12 32 4Q44 12 56 10V38C56 54 43 63 32 69C21 63 8 54 8 38Z',
  'M6 6H58V44C58 58 46 66 32 66C18 66 6 58 6 44Z',
  'M32 3L60 16V50L32 69L4 50V16Z',
];
/** A star, cog or sun: n points between two radii. */
const spiky = (n, r1, r2, flat = 0) => {
  const at = (r, a) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = Math.PI / n;
    d += flat ? `${d ? 'L' : 'M'}${at(r1, a - s * flat)}L${at(r1, a + s * flat)}L${at(r2, a + s * (flat + 0.2))}L${at(r2, a + s * (1.8 - flat))}` : `${d ? 'L' : 'M'}${at(r1, a)}L${at(r2, a + s)}`;
  }
  return `${d}Z`;
};
const wave = (y) => `M-14 ${y}Q-10.5 ${y - 5} -7 ${y}T0 ${y}T7 ${y}T14 ${y}V${y + 4}Q10.5 ${y + 9} 7 ${y + 4}T0 ${y + 4}T-7 ${y + 4}T-14 ${y + 4}Z`;
// Emblems around 0, 0, about 28 across.
const EMBLEMS = {
  star: spiky(5, 14, 5.6),
  sun: `${spiky(12, 14, 9)}M0 -6A6 6 0 1 0 .1 -6Z`,
  gear: `${spiky(8, 14, 10, 0.4)}M0 -5A5 5 0 1 0 .1 -5Z`,
  anchor: 'M0 -14A3.6 3.6 0 0 1 1.7 -7.2V-4H7V-1H1.7V8C6 7.3 8.6 4.6 9 1L6.5 2L10 -4L14 1.5L11.8 1.2C11 8 6.5 12.5 0 13.5C-6.5 12.5 -11 8 -11.8 1.2L-14 1.5L-10 -4L-6.5 2L-9 1C-8.6 4.6 -6 7.3 -1.7 8V-1H-7V-4H-1.7V-7.2A3.6 3.6 0 0 1 0 -14Z',
  tree: 'M0 -14L7 -5H3.5L10 3H5L12 10H2V14H-2V10H-12L-5 3H-10L-3.5 -5H-7Z',
  gate: 'M-12 13V-2A12 12 0 0 1 12 -2V13H8V-2A8 8 0 0 0 -8 -2V13ZM-5 -7H-2.6V13H-5ZM2.6 -7H5V13H2.6ZM-1.2 -9H1.2V13H-1.2Z',
  hammer: 'M-11 -13H6L12 -8V-4H2V14H-3V-4H-11Z',
  moon: 'M4 -13A13 13 0 1 0 12 7A10.5 10.5 0 0 1 4 -13Z',
  flame: 'M0 -14C2 -8 9 -5 9 4A9 9 0 0 1 -9 4C-9 0 -7 -3 -5 -5C-5 -2 -4 -1 -2 -1C-3 -6 -2 -10 0 -14Z',
  diamond: 'M-7 -10H7L13 -3L0 13L-13 -3ZM-6 -3L0 8L6 -3Z',
  mountain: 'M-14 11L-4 -10L1 0L5 -6L14 11ZM-4 -5L-7 1L-4 -1L-2 1Z',
  sail: 'M-1 -13V7H-11C-8 0 -4 -6 -1 -13ZM2 -10C7 -6 10 0 11 7H2ZM-13 9H13C11 12 8 14 5 14H-5C-8 14 -11 12 -13 9Z',
  key: 'M-2 -2.3A6 6 0 1 1 2 -2.3V6H6V9H2V11H6V14H-2ZM0 -11A3 3 0 1 0 .1 -11Z',
  waves: wave(-9) + wave(0) + wave(9),
  chimney: 'M-13 13V1L-7 -4V1L-1 -4V1H2V-14H8V13ZM-9 5H-6V9H-9ZM-3 5H0V9H-3Z',
  bridge: 'M-14 9V5H-10V-10H-7V-5C-4 1 4 1 7 -5V-10H10V5H14V9H10V13H7V9H-7V13H-10V9ZM-7 1V5H7V1C3 4.5 -3 4.5 -7 1Z',
  drop: 'M0 -14C5 -6 9 -1 9 4A9 9 0 0 1 -9 4C-9 -1 -5 -6 0 -14ZM-5 4A5 5 0 0 0 0 9V7A3 3 0 0 1 -3 4Z',
  leaf: 'M0 -14C10 -8 11 3 1.5 9V14H-1.5V9C-11 3 -10 -8 0 -14ZM-.6 -8V6H.6V-8Z',
  anvil: 'M-14 -8H12V-4C7 -3 4 0 4 4V6H8V11H-8V6H-4V4C-4 0 -9 -2 -14 -8Z',
  skyline: 'M-13 13V-1H-8V-7H-3V-14H1V-4H5V-9H10V13ZM-6 -4H-5V-2H-6ZM-6 1H-5V3H-6ZM-1.5 -9H-.5V-7H-1.5ZM-1.5 -4H-.5V-2H-1.5ZM7 -5H8V-3H7ZM7 0H8V2H7Z',
  bell: 'M0 -14A2 2 0 0 1 2 -11.5C7 -10 8 -5 8 0C8 5 9 7 12 9H-12C-9 7 -8 5 -8 0C-8 -5 -7 -10 -2 -11.5A2 2 0 0 1 0 -14ZM-3 11H3A3 3 0 0 1 -3 11Z',
  arrow: 'M0 -14L7 -5H2V6L6 10V14L0 9L-6 14V10L-2 6V-5H-7Z',
  lantern: 'M-4 -14H4V-11H-4ZM-7 -9H7L9 -6H-9ZM-7 -4H7V8H-7ZM0 -2C-2 1 -3 2 -3 4A3 3 0 0 0 3 4C3 2 2 1 0 -2ZM-9 10H9V13H-9Z',
  bolt: 'M3 -14L-9 2H-1L-4 14L9 -3H1Z',
  tower: 'M-10 13V-10H-6V-6H-2V-10H2V-6H6V-10H10V13H3V6A3 3 0 0 0 -3 6V13Z',
  shell: 'M0 13L-14 -1A14 14 0 0 1 14 -1ZM-1 -11L-.3 7H.3L1 -11ZM-9 -7L-2.5 6L-2 5.700L-7 -8.5ZM9 -7L2.5 6L2 5.700L7 -8.5Z',
  cannon: 'M-13 -4L11 -12L13 -5L-10 2ZM-2 0A7 7 0 1 0 -1.9 0ZM-2 3A4 4 0 1 0 -1.9 3ZM-2 5.5A1.5 1.5 0 1 0 -1.9 5.5ZM6 6L13 12H4Z',
  lion: `${spiky(13, 14, 10.5)}M0 -8.5A8.5 8.5 0 1 0 .1 -8.5ZM-6 -7L-3 -5H3L6 -7L6.5 -1L3 4L0 7L-3 4L-6.5 -1ZM-4 -2H-1.5V0H-4ZM1.5 -2H4V0H1.5ZM-1.5 2H1.5L0 4Z`,
  bee: 'M0 -5C4 -5 6 -1 6 4C6 9 3 13 0 14C-3 13 -6 9 -6 4C-6 -1 -4 -5 0 -5ZM-5.5 1H5.5V4H-5.5ZM-4.5 7H4.5V9.5H-4.5ZM0 -12A3 3 0 1 0 .1 -12ZM-6 -3C-14 -13 -16 -1 -7 1ZM6 -3C14 -13 16 -1 7 1Z',
  gull: 'M-14 -3C-9 -10 -3 -9 0 -3C3 -9 9 -10 14 -3C9 -6 5 -5 2 2L5 10L0 7L-5 10L-2 2C-5 -5 -9 -6 -14 -3Z',
  eagle: 'M0 -13A4 4 0 0 1 3 -8L6 -4C10 -7 12 -10 14 -13C14 -4 11 3 5 6L4 9L7 14H-7L-4 9L-5 6C-11 3 -14 -4 -14 -13C-12 -10 -10 -7 -6 -4L-3 -8A4 4 0 0 1 0 -13Z',
  rose: `${Array.from({ length: 5 }, (_, i) => { const at = (rr, a) => `${(Math.sin(a) * rr).toFixed(1)} ${(-Math.cos(a) * rr).toFixed(1)}`, a = i / 5 * Math.PI * 2, h = Math.PI / 5; return `${i ? '' : `M${at(7, a - h)}`}C${at(17, a - h * 0.9)} ${at(17, a + h * 0.9)} ${at(7, a + h)}`; }).join('')}ZM0 -3.5A3.5 3.5 0 1 0 .1 -3.5Z`,
  trident: 'M-1.5 14V0H-8C-9.5 -4 -9.5 -9 -8 -13L-5 -8V-3H-1.5V-9L0 -14L1.5 -9V-3H5V-8L8 -13C9.5 -9 9.5 -4 8 0H1.5V14Z',
  cock: 'M-3 -14L1 -11L5 -13L4 -9C7 -7 6 -3 4 0L10 -9C15 -4 13 5 7 8L3 9V12H6V14H-4V12H1V9C-5 8 -8 2 -6 -4L-11 -6L-5 -8C-5 -11 -5 -12 -3 -14Z',
  hammers: 'M-14 -6L-5 -15L-2 -12L-5.200 -8.800L0 -3L-3 0L-8.200 -5.800L-11 -3ZM14 -6L5 -15L2 -12L5.200 -8.800L-11 10L-8 13L8.200 -5.800L11 -3ZM1.5 4L4.5 1L11 10L8 13Z',
  wolf: 'M-12 -14L-5 -8H5L12 -14L11 0L4 8L0 14L-4 8L-11 0ZM-7.5 -3L-2 1L-6.5 2ZM7.5 -3L2 1L6.5 2ZM-2 8H2L0 11Z',
  ball: `M0 -14A14 14 0 1 0 .1 -14Z${spiky(5, 5.5, 4.45)}${[0, 1, 2, 3, 4].map((i) => { const at = (rr, a) => `${(Math.sin(a) * rr).toFixed(1)} ${(-Math.cos(a) * rr).toFixed(1)}`, a = i / 5 * Math.PI * 2; return `M${at(9.5, a)}L${at(12.6, a + 0.36)}L${at(12.6, a - 0.36)}Z`; }).join('')}`,
  crown: 'M-13 8L-14 -7L-7 0L0 -12L7 0L14 -7L13 8ZM-13 10.5H13V14H-13Z',
  bat: 'M0 -7L2 -11L3 -7C7 -10 11 -9 14 -4C11 -4 10 -2 9 1C7 -1 5 0 4 3C2 2 1 4 0 8C-1 4 -2 2 -4 3C-5 0 -7 -1 -9 1C-10 -2 -11 -4 -14 -4C-11 -9 -7 -10 -3 -7L-2 -11Z',
  sword: 'M0 -14L3 -9L1.5 -7V-4H8L11 -6.5L10 -2.5L11 1L8 -1H1.5V6L3 9L0 14L-3 9L-1.5 6V-1H-8L-11 1L-10 -2.5L-11 -6.5L-8 -4H-1.5V-7L-3 -9Z',
  cross: 'M-3 -14H3L2 -3L13 -4V2L2 1L3 14H-3L-2 1L-13 2V-4L-2 -3Z',
  palm: 'M-1 14C0 6 0 2 -1 -4C-5 -8 -10 -6 -13 -2C-12 -8 -6 -11 -2 -8C-4 -12 -8 -13 -10 -12C-6 -15 0 -13 1 -8C3 -13 8 -14 11 -11C7 -12 4 -10 3 -7C8 -9 13 -5 13 0C10 -5 5 -6 2 -4C4 2 4 8 4 14Z',
  devil: 'M-12 -14C-11 -9 -8 -7 -5 -7H5C8 -7 11 -9 12 -14C14 -8 13 -4 9 -2C9 5 5 10 0 14C-5 10 -9 5 -9 -2C-13 -4 -14 -8 -12 -14ZM-6 -2L-1.5 1L-5.5 2.5ZM6 -2L1.5 1L5.5 2.5ZM-4 6Q0 9 4 6Q0 11 -4 6Z',
};
/**
 * The badges of the big leagues' clubs: ours, on what each club is about. By id:
 * [outline, how it is laid out, emblem, colour of the emblem]. Laid out as
 * 'band' (letters on top), 'ring' (a round one with a rim), 'plain' (all emblem),
 * 'bars' (stripes under the letters) or 'half' (two colours).
 */
const BADGES = {
  8: [2, 'band', 'cannon', '#d9a441'], 9: [0, 'plain', 'lion', '#f2c230'], 10: [4, 'bars', 'ball'], 11: [1, 'ring', 'bee', '#17181b'], 12: [1, 'ring', 'gull'], 13: [3, 'band', 'bee', '#f2c230'],
  14: [1, 'ring', 'lion', '#d9a441'], 15: [2, 'plain', 'eagle'], 16: [0, 'plain', 'tower'], 17: [3, 'half', 'star', '#c8202c'], 18: [0, 'half', 'rose', '#f2c230'], 19: [2, 'plain', 'eagle', '#f4e3b2'],
  20: [1, 'ring', 'sail', '#f2c230'], 21: [0, 'band', 'devil', '#f2c230'], 22: [0, 'bars', 'tower'], 23: [2, 'plain', 'tree'], 24: [0, 'half', 'bridge', '#f2c230'], 25: [1, 'plain', 'cock', '#152348'],
  26: [4, 'plain', 'hammers', '#f2c230'], 27: [4, 'plain', 'wolf', '#17181b'], 28: [1, 'ring', 'crown', '#d9a441'], 29: [2, 'bars', 'ball', '#f2c230'], 30: [0, 'bars', 'tree', '#1f3f94'], 31: [0, 'bars', 'bridge'],
  32: [0, 'plain', 'tower', '#1d428a'], 33: [4, 'bars', 'crown', '#d9a441'], 34: [2, 'plain', 'sword', '#c8202c'], 35: [0, 'band', 'bolt'], 36: [3, 'band', 'crown', '#f2c230'], 37: [2, 'band', 'crown', '#f2c230'],
  38: [1, 'ring', 'crown', '#d9a441'], 39: [0, 'bars', 'bat', '#17181b'], 40: [1, 'ring', 'ball'], 41: [0, 'bars', 'crown', '#c8202c'], 42: [0, 'bars', 'tower'], 43: [0, 'bars', 'drop'],
  44: [2, 'band', 'ball'], 45: [0, 'bars', 'bat', '#f2c230'], 46: [0, 'plain', 'palm', '#138a4c'], 47: [2, 'plain', 'cross', '#f2c230'],
  48: [1, 'plain', 'gear'], 49: [0, 'plain', 'leaf', '#0a7a3c'], 50: [1, 'ring', 'lion'], 51: [1, 'ring', 'hammers'], 52: [0, 'plain', 'gull'], 53: [1, 'plain', 'gull', '#17181b'], 54: [0, 'bars', 'chimney'], 55: [3, 'plain', 'wolf', '#17181b'],
  56: [1, 'ring', 'tower'], 57: [1, 'ring', 'rose', '#c8202c'], 58: [0, 'plain', 'sword', '#14264f'], 59: [4, 'half', 'bee', '#17181b'],
  60: [0, 'plain', 'lion', '#1c4ea8'], 61: [0, 'bars', 'cross', '#f2c230'], 62: [0, 'bars', 'tower'], 63: [1, 'ring', 'crown'], 64: [0, 'band', 'mountain'], 65: [2, 'half', 'anchor'], 66: [1, 'bars', 'leaf', '#f2c230'], 67: [3, 'bars', 'hammer', '#f2c230'],
  68: [0, 'bars', 'cross', '#f2c230'], 69: [1, 'ring', 'sun', '#f2c230'], 70: [0, 'bars', 'flame', '#f2c230'], 71: [0, 'bars', 'tower', '#f2c230'],
};
// For the others, and for a club you had changed before there were these (customs.js): one a club in CLUBS order.
const WEARS = [
  'anchor', 'tree', 'gate', 'sun', 'hammer', 'moon', 'flame', 'diamond',
  'star', 'mountain', 'sail', 'key', 'waves', 'chimney', 'bridge', 'diamond', 'anchor', 'drop', 'leaf', 'anvil', 'skyline', 'gear', 'bell', 'arrow', 'lantern', 'bolt', 'flame', 'moon',
  'tower', 'sun', 'mountain', 'anvil', 'diamond', 'leaf', 'waves', 'gear', 'bell', 'sail', 'shell', 'lantern', 'arrow', 'gate', 'hammer', 'bridge', 'star', 'anchor', 'drop', 'key',
];

const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11; };
/** What the crest of club `id` is made of, back to front: { d, fill, at: [x, y, scale] } cut out by the shield. Always the club's own colours, whatever it is wearing. */
function design(id) {
  const c = CLUBS[id], field = mainColour(c), second = secondColour(c), [outline, lay, emblem, own] = (c.badge !== 'old' && BADGES[id]) || [(id * 3 + 1) % SHIELDS.length, 'band', WEARS[id]];
  const ink = Math.abs(light(second) - light(field)) > 60 ? second : light(field) > 130 ? '#17181b' : '#ffffff';
  // An emblem in a colour of its own has to stand out from what is behind it; if you gave the club other colours it may not.
  const seen = (on) => (own && Math.abs(light(own) - light(on)) > 40 ? own : Math.abs(light(ink) - light(on)) > 60 ? ink : light(on) > 130 ? '#17181b' : '#ffffff');
  const shape = EMBLEMS[emblem] || EMBLEMS.star, layers = [], shade = { d: 'M32 0H64V72H32Z', fill: 'rgba(0,0,0,0.12)' }, all = 'M0 0H64V72H0Z', letters = (y, fill, size = 14) => ({ y, fill, size, text: c.short });
  let text = letters(21.5, field);
  if (lay === 'ring') {
    text = null;
    layers.push({ d: 'M32 14A22 22 0 1 1 31.9 14Z', fill: ink }, { d: 'M32 16.5A19.5 19.5 0 1 1 31.9 16.5Z', fill: field }, { d: shape, fill: seen(field), at: [32, 36, 1.1] });
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; layers.push({ d: 'M0 -1.5A1.5 1.5 0 1 0 .1 -1.5Z', fill: ink, at: [32 + Math.sin(a) * 25.6, 36 - Math.cos(a) * 25.6, 0.8] }); }
  } else if (lay === 'plain') {
    text = letters(outline === 1 ? 60 : 17, seen(field) === own ? ink : seen(field), 11);
    layers.push(shade, { d: shape, fill: seen(field), at: [32, outline === 1 ? 32 : 39, outline === 1 ? 1.25 : 1.4] });
  } else if (lay === 'bars') {
    layers.push({ d: 'M13 24H22V72H13ZM31 24H40V72H31ZM49 24H58V72H49Z', fill: ink }, { d: 'M0 0H64V26H0Z', fill: ink }, { d: 'M32 30A17 17 0 1 1 31.9 30Z', fill: field }, { d: shape, fill: seen(field), at: [32, 47, 0.95] });
  } else if (lay === 'half') {
    text = null;
    layers.push({ d: 'M32 0H64V72H32Z', fill: ink }, { d: 'M32 17A19 19 0 1 1 31.9 17Z', fill: light(field) > 130 ? '#17181b' : '#fafafa' }, { d: shape, fill: own && Math.abs(light(own) - (light(field) > 130 ? 24 : 250)) > 40 ? own : light(field) > 130 ? '#fafafa' : field, at: [32, 36, 1.05] });
  } else layers.push(shade, { d: 'M0 0H64V26H0Z', fill: ink }, { d: shape, fill: seen(field), at: [32, 44, 1] });
  return { shield: SHIELDS[outline], ink, layers: [{ d: all, fill: field }, ...layers], text };
}

let clips = 0;
/** The crest as an SVG; a logo of your own (customs.js) in place of it. */
export function crest(id) {
  const { logo } = CLUBS[id];
  if (logo) return `<svg class="crest" viewBox="0 0 64 72" aria-hidden="true"><image href="${logo.url}" y="4" width="64" height="64"/></svg>`;
  const { shield, ink, layers, text } = design(id), clip = `crest${++clips}`; // a clip shared with a hidden screen would not draw
  return `<svg class="crest" viewBox="0 0 64 72" aria-hidden="true"><clipPath id="${clip}"><path d="${shield}"/></clipPath><path d="${shield}" fill="#191919" stroke="#191919" stroke-width="7" stroke-linejoin="round"/><g clip-path="url(#${clip})">${layers.map(({ d, fill, at }) => `<path d="${d}" fill="${fill}" fill-rule="evenodd"${at ? ` transform="translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) scale(${at[2]})"` : ''}/>`).join('')}</g><path d="${shield}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"/>${text ? `<text x="32" y="${text.y}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="${text.size}" fill="${text.fill}">${text.text}</text>` : ''}</svg>`;
}

/** The same on a canvas, centred on x, y. */
export function drawCrest(g, id, x, y, w, h) {
  const { logo } = CLUBS[id];
  if (logo) { g.drawImage(logo.canvas, x - w / 2, y - h * 4 / 9, w, h * 8 / 9); return; }
  const { shield, ink, layers, text } = design(id), outline = new Path2D(shield);
  g.save();
  g.translate(x - w / 2, y - h / 2); g.scale(w / 64, h / 72);
  g.lineJoin = 'round';
  g.strokeStyle = '#191919'; g.lineWidth = 7; g.stroke(outline);
  g.save(); g.clip(outline);
  for (const { d, fill, at } of layers) {
    g.save();
    if (at) { g.translate(at[0], at[1]); g.scale(at[2], at[2]); }
    g.fillStyle = fill; g.fill(new Path2D(d), 'evenodd');
    g.restore();
  }
  g.restore();
  g.strokeStyle = ink; g.lineWidth = 3.5; g.stroke(outline);
  if (text) { g.fillStyle = text.fill; g.font = `900 ${text.size}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(text.text, 32, text.y); }
  g.restore();
}
