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
};
// One a club, in CLUBS order.
const WEARS = [
  'anchor', 'tree', 'gate', 'sun', 'hammer', 'moon', 'flame', 'diamond',
  'star', 'mountain', 'sail', 'key', 'waves', 'chimney', 'bridge', 'diamond', 'anchor', 'drop', 'leaf', 'anvil', 'skyline', 'gear', 'bell', 'arrow', 'lantern', 'bolt', 'flame', 'moon',
  'tower', 'sun', 'mountain', 'anvil', 'diamond', 'leaf', 'waves', 'gear', 'bell', 'sail', 'shell', 'lantern', 'arrow', 'gate', 'hammer', 'bridge', 'star', 'anchor', 'drop', 'key',
];

const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11; };
/** What the crest of club `id` is made of. Always the club's own colours, whatever it is wearing. */
function design(id) {
  const c = CLUBS[id], field = mainColour(c), second = secondColour(c);
  const ink = Math.abs(light(second) - light(field)) > 60 ? second : light(field) > 130 ? '#17181b' : '#ffffff';
  return { shield: SHIELDS[(id * 3 + 1) % SHIELDS.length], emblem: EMBLEMS[WEARS[id]] || EMBLEMS.star, field, ink, short: c.short };
}

let clips = 0;
/** The crest as an SVG; a logo of your own (customs.js) in place of it. */
export function crest(id) {
  const { logo } = CLUBS[id];
  if (logo) return `<svg class="crest" viewBox="0 0 64 72" aria-hidden="true"><image href="${logo.url}" y="4" width="64" height="64"/></svg>`;
  const d = design(id), clip = `crest${++clips}`; // a clip shared with a hidden screen would not draw
  return `<svg class="crest" viewBox="0 0 64 72" aria-hidden="true"><clipPath id="${clip}"><path d="${d.shield}"/></clipPath><path d="${d.shield}" fill="${d.field}" stroke="#191919" stroke-width="7" stroke-linejoin="round"/><g clip-path="url(#${clip})"><rect width="64" height="26" fill="${d.ink}"/><path d="M32 26H64V72H32Z" opacity="0.12"/></g><path d="${d.shield}" fill="none" stroke="${d.ink}" stroke-width="3.5" stroke-linejoin="round"/><path d="${d.emblem}" transform="translate(32 44)" fill="${d.ink}" fill-rule="evenodd"/><text x="32" y="21.5" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="14" fill="${d.field}">${d.short}</text></svg>`;
}

/** The same on a canvas, centred on x, y. */
export function drawCrest(g, id, x, y, w, h) {
  const { logo } = CLUBS[id];
  if (logo) { g.drawImage(logo.canvas, x - w / 2, y - h * 4 / 9, w, h * 8 / 9); return; }
  const d = design(id), shield = new Path2D(d.shield);
  g.save();
  g.translate(x - w / 2, y - h / 2); g.scale(w / 64, h / 72);
  g.lineJoin = 'round';
  g.strokeStyle = '#191919'; g.lineWidth = 7; g.stroke(shield);
  g.fillStyle = d.field; g.fill(shield);
  g.save(); g.clip(shield);
  g.fillStyle = d.ink; g.fillRect(0, 0, 64, 26);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(32, 26, 32, 46);
  g.restore();
  g.strokeStyle = d.ink; g.lineWidth = 3.5; g.stroke(shield);
  g.fillStyle = d.field; g.font = '900 14px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(d.short, 32, 21.5);
  g.translate(32, 44); g.fillStyle = d.ink; g.fill(new Path2D(d.emblem), 'evenodd');
  g.restore();
}
