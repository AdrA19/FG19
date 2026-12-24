// Kits from a file: the flat 512 x 512 kit sheet of Dream League Soccer, in
// either of its two layouts. The pieces always lie in the same places, so each
// one is read from there and laid out the way our own shirts, sleeves, shorts
// and socks are (body.js).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** The value at x in a list of [x, value], straight lines in between. */
function along(list, x) {
  if (x <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (x <= list[i][0]) { const [a, p] = list[i - 1], [b, q] = list[i]; return p + ((q - p) * (x - a)) / (b - a); }
  return list[list.length - 1][1];
}
const side = (table, i, at) => along(table.map((r) => [r[0], r[i]]), at);
/** Two limbs share a picture, the left one first: which, and how far round from the outside (-0.5 to 0.5). */
const limb = (u) => { const left = u < 0.5, k = left ? u * 2 : u * 2 - 1; return [left, left ? k - 0.5 : k < 0.5 ? k : k - 1]; };

// The strip between front and back lies over the shoulders: its middle, RIDGE, is
// the line from the neck to the sleeve. How far down the sheet the middle of the
// front and of the back is at each v, and how wide the shirt is up there.
const RIDGE = 183, DOWN_FRONT = [[0, 13], [0.03, 16.5], [0.065, 20], [1, 195]], DOWN_BACK = [[0, 17], [0.03, 20], [0.065, 24], [1, 180]];
const WIDE = [[0, 24], [0.03, 36], [0.065, 57], [0.1, 66], [0.16, 72]];
const FRONT_LIES = [[0, 15], [0.03, 17], [0.065, 20], [1, 180]], BACK_LIES = [[0, 15], [0.03, 18], [0.065, 22], [1, 184]], WIDE_LIES = [[0, 25], [0.03, 38], [0.065, 60], [0.1, 67], [0.16, 69]];
const ease = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
/** On the shoulders [across, down] go by how far a point is from that line; further down, straight round the body. */
function overShoulder(off, v, down, round, wide = WIDE) { // off: -0.25 to 0.25 from the middle of the front or back
  const turn = off * Math.PI * 2, body = ease(0.055, 0.12, v), ahead = Math.max(0, Math.cos(turn)) ** 0.9;
  const flat = Math.sign(off) * Math.abs(Math.sin(turn)) ** 0.9 * along(wide, v);
  return [flat + (off * round - flat) * body, along(down, v) * (ahead + (1 - ahead) * body)];
}
// Where on the sheet each point (u round, v down) of a part comes from, for both
// ways the game has laid them out. The tables say how far the cloth reaches, so
// that nothing is read from the empty sheet around it.
const FRONT = [[321, 67], [352, 64], [376, 67], [500, 73]], BACK = [[136, 67], [172, 61], [208, 61], [232, 67], [246, 69], [256, 49], [268, 47], [280, 54], [292, 63], [321, 67]];
const SLEEVE = [[85, 42, 90], [90, 33, 96], [96, 20, 100], [102, 13, 103], [108, 9, 108], [120, 4, 113], [150, 10, 110]];
const LEG = [[395, -78, 72], [420, -80, 74], [445, -86, 92], [470, -78, 90], [492, -64, 78]];
const lying = { // the shirt on its side, the front to the right
  shirt(u, v) {
    const front = u < 0.5, [across, down] = overShoulder(u - (front ? 0.25 : 0.75), v, front ? FRONT_LIES : BACK_LIES, 276, WIDE_LIES);
    const x = front ? 321 + down : 321 - down, reach = along(front ? FRONT : BACK, x);
    return [x, 193.5 + (front ? -1 : 1) * clamp(across, -reach, reach)];
  },
  sleeves(u, v) { // the outside of the arm is in the middle of its piece
    const [left, round] = limb(u), x = 85 + 65 * v;
    return [left ? x : 319 - x, clamp(51 + (left ? -round : round) * 104, side(SLEEVE, 1, x), side(SLEEVE, 2, x))];
  },
  shorts(u, v) { // each leg is cut open on the inside, and the seam down the outside is in the middle
    const [left, round] = limb(u), y = 396 + 96 * v, [a, b] = [side(LEG, 1, y), side(LEG, 2, y)];
    return left ? [140 + clamp(round * 178, a, b), y] : [354 + clamp(round * 178, -b, -a), y];
  },
  socks: (u, v) => [380 + 108 * v, 10 + ((((85 + (0.25 - u) * 96) % 96) + 96) % 96)],
};
const FRONT2 = [[180, 62], [200, 64], [220, 70], [232, 78], [242, 91], [378, 91]], BACK2 = [[2, 72], [112, 72], [124, 60], [178, 60]];
const SLEEVE2 = [[350, 168, 220], [360, 157, 231], [372, 146, 245], [385, 121, 264], [438, 121, 265]];
const LEG2 = [[388, -78, 77], [410, -82, 80], [440, -98, 95], [456, -105, 108], [507, -105, 108]];
const standing = { // the older one: the shirt upright in the middle, its back above it, upside down
  shirt(u, v) {
    const front = u < 0.5, [across, down] = overShoulder(u - (front ? 0.25 : 0.75), v, front ? DOWN_FRONT : DOWN_BACK, front ? 368 : 292);
    const y = front ? RIDGE + down : RIDGE - down, reach = along(front ? FRONT2 : BACK2, y);
    return [256 + (front ? 1 : -1) * clamp(across, -reach, reach), y];
  },
  sleeves(u, v) {
    const [left, round] = limb(u), x = 351 + 86 * v;
    return [left ? x : 514 - x, clamp(201 + (left ? -round : round) * 146, side(SLEEVE2, 1, x), side(SLEEVE2, 2, x))];
  },
  shorts(u, v) {
    const [left, round] = limb(u), y = 389 + 117 * v, [a, b] = [side(LEG2, 1, y), side(LEG2, 2, y)];
    return left ? [398 + clamp(round * 214, a, b), y] : [113 + clamp(round * 214, -b, -a), y];
  },
  socks: (u, v) => [360 + 122 * v, 276 + ((((69 + (0.25 - u) * 97) % 97) + 97) % 97)],
};
// Where the badge is drawn: [x0, y0, x1, y1] on the sheet, and which way the
// stripes run there: 'y' down the sheet, 'x' across it. `one`: the cloth on the
// near side is enough to go by (at the other there is a hem).
const BADGES = {
  lying: { shirt: { box: [346, 153, 373, 184], run: 'x' }, shorts: { box: [374, 462, 398, 488], run: 'y', one: true } },
  standing: { shirt: { box: [268, 206, 304, 243], run: 'y' }, shorts: { box: [134, 464, 160, 504], run: 'y', one: true } },
};
export const LAYOUTS = { lying: { from: lying, collar: [341, 193], cuff: [25, 40] }, standing: { from: standing, collar: [340, 20], cuff: [432, 190] } };
export const SIZES = { shirt: [1024, 512], sleeves: [512, 128], shorts: [512, 256], socks: [256, 256] };

// Spots with cloth in one layout and nothing in the other.
const LYING = [[60, 190], [60, 155], [40, 205], [470, 150], [490, 200], [470, 190]], STANDING = [[280, 330], [100, 135], [480, 300], [475, 335], [8, 470], [500, 490]];
/** Which way this sheet is laid out. */
export function layoutOf(data, n) {
  const at = ([x, y]) => (Math.floor(y * n / 512) * n + Math.floor(x * n / 512)) * 4, spots = [...LYING, ...STANDING].map(at);
  const clear = spots.some((i) => data[i + 3] < 128); // around the pieces it is see-through, or else white
  const cloth = (list) => list.map(at).filter((i) => (clear ? data[i + 3] >= 128 : Math.min(data[i], data[i + 1], data[i + 2]) < 235)).length;
  const lies = cloth(LYING), stands = cloth(STANDING);
  if (!lies && stands > 3) return 'standing';
  if (!stands && lies > 3) return 'lying';
  // No empty space to go by, as when something is painted behind the pieces.
  // The older layout is the same left and right, the newer one above and below.
  // In blocks of 16, so that small print and thin stripes don't count.
  const blocks = Array.from({ length: 1024 }, (_, k) => {
    const sum = [0, 0, 0];
    for (let y = 2; y < 16; y += 4) for (let x = 2; x < 16; x += 4) { const i = at([(k % 32) * 16 + x, (k >> 5) * 16 + y]); for (let c = 0; c < 3; c++) sum[c] += data[i + c] / 16; }
    return sum;
  });
  const unlike = (x, y, x2, y2) => Math.min(150, blocks[y * 32 + x].reduce((t, v, c) => t + Math.abs(v - blocks[y2 * 32 + x2][c]), 0));
  let across = 0, down = 0;
  for (let x = 0; x < 16; x++) for (let y = 17; y < 32; y++) across += unlike(x, y, 31 - x, y) / 240;
  for (let x = 9; x < 31; x++) for (let y = 8; y < 12; y++) down += unlike(x, y, x, 23 - y) / 88;
  return across < down / 2 ? 'standing' : 'lying';
}

/** One part as pixels, or only [x, y, w, h] of it. `data`: the sheet, n x n, four bytes a pixel. */
function cutOut(data, n, from, [W, H], [x0, y0, w, h] = [0, 0, W, H]) {
  const out = new Uint8ClampedArray(w * h * 4), k = n / 512;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [sx, sy] = from((x0 + x + 0.5) / W, (y0 + y + 0.5) / H), X = clamp(sx * k - 0.5, 0, n - 1.001), Y = clamp(sy * k - 0.5, 0, n - 1.001);
      const i = Math.floor(X), j = Math.floor(Y), fx = X - i, fy = Y - j, at = (j * n + i) * 4, o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        out[o + c] = (data[at + c] * (1 - fx) + data[at + 4 + c] * fx) * (1 - fy) + (data[at + n * 4 + c] * (1 - fx) + data[at + n * 4 + 4 + c] * fx) * fy;
      }
      out[o + 3] = 255;
    }
  }
  return out;
}

const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The colours there is most of, bright ones first among equals: [[r, g, b], share]. */
export function mainColours(data) {
  const bins = new Map();
  for (let i = 0; i < data.length; i += 4 * 7) {
    const key = (data[i] >> 5) * 64 + (data[i + 1] >> 5) * 8 + (data[i + 2] >> 5), b = bins.get(key) || bins.set(key, [0, 0, 0, 0]).get(key);
    for (let c = 0; c < 3; c++) b[c] += data[i + c];
    b[3]++;
  }
  const all = [...bins.values()].map(([r, g, b, n]) => ({ c: [r / n, g / n, b / n], n })), total = all.reduce((s, b) => s + b.n, 0);
  for (const b of all) b.weight = b.n * (0.12 + (Math.max(...b.c) - Math.min(...b.c)) / 255);
  all.sort((a, b) => b.weight - a.weight);
  const main = [];
  for (const b of all) { const like = main.find((m) => apart(m.c, b.c) < 90); if (like) like.n += b.n; else main.push(b); }
  return main.map((m) => [m.c, m.n / total]);
}

/**
 * What to put over the badge of a part, for a club with a logo of its own: the
 * cloth without it, { x, y, w, h, data }, and the middle of it, `at`.
 */
function withoutBadge(data, n, layout, name) {
  const { box, run, one } = BADGES[layout][name], [x0, y0, x1, y1] = box.map((v) => Math.round(v * n / 512)), clean = data.slice();
  const near = 2 * n / 512, seen = [[], []];
  const px = (x, y, c) => data[(Math.round(y) * n + Math.round(x)) * 4 + c];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = one ? 0 : run === 'y' ? (y - y0) / (y1 - y0) : (x - x0) / (x1 - x0);
    let off = 0;
    for (let c = 0; c < 3; c++) {
      const a = run === 'y' ? px(x, y0 - near, c) : px(x0 - near, y, c), b = run === 'y' ? px(x, y1 + near / 2, c) : px(x1 + near, y, c), v = a + (b - a) * k;
      off += Math.abs(v - data[(y * n + x) * 4 + c]); clean[(y * n + x) * 4 + c] = v;
    }
    if (off > 110) { seen[0].push(x); seen[1].push(y); }
  }
  // Its middle on the sheet, or that of the place for it if there is none.
  const [mx, my] = seen.map((list, i) => { list.sort((a, b) => a - b); const at = (q) => list[Math.floor((list.length - 1) * q)]; return (list.length > 30 ? (at(0.03) + at(0.97)) / 2 * 512 / n : (box[i] + box[i + 2]) / 2); });
  // And on the part, with all that the box covers there.
  const from = LAYOUTS[layout].from[name], [W, H] = SIZES[name];
  let best = 1e9, at = [0, 0], [l, t, r, b] = [W, H, 0, 0];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const [sx, sy] = from((x + 0.5) / W, (y + 0.5) / H), d = Math.hypot(sx - mx, sy - my);
    if (d < best) { best = d; at = [x, y]; }
    if (sx > box[0] - 2 && sx < box[2] + 2 && sy > box[1] - 2 && sy < box[3] + 2) { l = Math.min(l, x); r = Math.max(r, x + 2); t = Math.min(t, y); b = Math.max(b, y + 2); }
  }
  const area = [l, t, r - l, b - t];
  return { x: l, y: t, w: r - l, h: b - t, at, data: cutOut(clean, n, from, [W, H], area) };
}

/**
 * A kit from the sheet's pixels: the parts, and the plain colours that stand
 * in for it on cards, in the crowd and in the simplest graphics.
 */
export function readSheet(data, n) {
  const way = layoutOf(data, n), layout = LAYOUTS[way], parts = Object.fromEntries(Object.entries(SIZES).map(([name, size]) => [name, cutOut(data, n, layout.from[name], size)]));
  const dot = ([x, y]) => { const at = (Math.floor(y * n / 512) * n + Math.floor(x * n / 512)) * 4; return hex([data[at], data[at + 1], data[at + 2]]); };
  const [main, other] = mainColours(parts.shirt), one = (p) => hex(mainColours(parts[p]).sort((a, b) => b[1] - a[1])[0][0]); // what there really is most of
  const light = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  // The number goes on the back in black or white, whichever stands out.
  const back = [0, 0, 0]; let count = 0;
  for (let y = 100; y < 330; y += 5) for (let x = 660; x < 880; x += 5) { for (let c = 0; c < 3; c++) back[c] += parts.shirt[(y * 1024 + x) * 4 + c]; count++; }
  return {
    parts, bare: { shirt: withoutBadge(data, n, way, 'shirt'), shorts: withoutBadge(data, n, way, 'shorts') }, collar: dot(layout.collar), cuff: dot(layout.cuff), ink: light(back.map((v) => v / count)) > 140 ? '#17181b' : '#ffffff',
    colours: { shirt: hex(main[0]), trim: other ? hex(other[0]) : light(main[0]) > 130 ? '#17181b' : '#ffffff', pattern: other && other[1] > 0.25 ? 'stripes' : 'plain', shorts: one('shorts'), socks: one('socks') },
  };
}
