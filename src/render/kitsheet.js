// Kits from a file: the flat 512 x 512 kit sheet of Dream League Soccer. Its
// pieces always lie in the same places, so each one is read from there and
// laid out the way our own shirts, sleeves, shorts and socks are (body.js).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** The value at x in a list of [x, value], straight lines in between. */
function along(list, x) {
  if (x <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (x <= list[i][0]) { const [a, p] = list[i - 1], [b, q] = list[i]; return p + ((q - p) * (x - a)) / (b - a); }
  return list[list.length - 1][1];
}
// How far the cloth reaches from the middle of each piece, so nothing is read from the empty sheet around it.
const FRONT = [[345, 41], [378, 67], [500, 70]], BACK = [[140, 65], [225, 64], [262, 41]];
const SLEEVE = [[97, 20, 97], [110, 8, 104], [120, 6, 112], [150, 14, 110]];
const LEG = [[395, -78, 72], [420, -80, 74], [445, -86, 92], [470, -78, 90], [492, -64, 78]];
const side = (table, i, x) => along(table.map((r) => [r[0], r[i]]), x);

// Where on the sheet each point (u round, v down) of a part comes from.
const shirt = (u, v) => {
  if (u < 0.5) { // the front lies with the neck to the left
    const off = (0.25 - u) * 276, x = Math.abs(off) < 20 ? Math.max(350, 305 + 196 * v) : 305 + 196 * v, reach = along(FRONT, x);
    return [x, 194 + clamp(off, -reach, reach)];
  }
  const off = (u - 0.75) * 276, x = Math.abs(off) < 20 ? Math.min(304, 330 - 190 * v) : 330 - 190 * v, reach = along(BACK, x);
  return [x, 193 + clamp(off, -reach, reach)];
};
const sleeves = (u, v) => { // both side by side, the outside of the arm in the middle of its piece
  const left = u < 0.5, k = left ? u * 2 : u * 2 - 1, round = left ? k - 0.5 : k < 0.5 ? k : k - 1, x = 98 + 54 * v;
  return [left ? x : 319 - x, clamp(62 + (left ? -round : round) * 104, side(SLEEVE, 1, x), side(SLEEVE, 2, x))];
};
const shorts = (u, v) => { // each leg is cut open on the inside, and the seam down the outside is in the middle
  const left = u < 0.5, k = left ? u * 2 : u * 2 - 1, y = 396 + 96 * v;
  const round = left ? k - 0.5 : k < 0.5 ? k : k - 1; // 0 on the outside
  const off = clamp(round * 178, side(LEG, 1, y), side(LEG, 2, y));
  return left ? [140 + off, y] : [354 + clamp(round * 178, -side(LEG, 2, y), -side(LEG, 1, y)), y];
};
const socks = (u, v) => [380 + 108 * v, 10 + ((((85 + (0.25 - u) * 96) % 96) + 96) % 96)];
export const PARTS = { shirt: [shirt, 1024, 512], sleeves: [sleeves, 512, 128], shorts: [shorts, 512, 256], socks: [socks, 256, 256] };

/** One part as pixels. `data`: the sheet, n x n, four bytes a pixel. */
export function cutOut(data, n, [from, w, h]) {
  const out = new Uint8ClampedArray(w * h * 4), k = n / 512;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [sx, sy] = from((x + 0.5) / w, (y + 0.5) / h), X = clamp(sx * k - 0.5, 0, n - 1.001), Y = clamp(sy * k - 0.5, 0, n - 1.001);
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
 * A kit from the sheet's pixels: the parts, and the plain colours that stand
 * in for it on cards, in the crowd and in the simplest graphics.
 */
export function readSheet(data, n) {
  const parts = Object.fromEntries(Object.entries(PARTS).map(([name, p]) => [name, cutOut(data, n, p)]));
  const dot = (x, y) => { const at = (Math.floor(y * n / 512) * n + Math.floor(x * n / 512)) * 4; return hex([data[at], data[at + 1], data[at + 2]]); };
  const [main, other] = mainColours(parts.shirt), one = (p) => hex(mainColours(parts[p])[0][0]);
  const light = ([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11;
  // The number goes on the back in black or white, whichever stands out.
  const back = [0, 0, 0]; let count = 0;
  for (let y = 100; y < 330; y += 5) for (let x = 660; x < 880; x += 5) { for (let c = 0; c < 3; c++) back[c] += parts.shirt[(y * 1024 + x) * 4 + c]; count++; }
  return {
    parts, collar: dot(341, 193), cuff: dot(25, 40), ink: light(back.map((v) => v / count)) > 140 ? '#17181b' : '#ffffff',
    colours: { shirt: hex(main[0]), trim: other ? hex(other[0]) : light(main[0]) > 130 ? '#17181b' : '#ffffff', pattern: other && other[1] > 0.25 ? 'stripes' : 'plain', shorts: one('shorts'), socks: one('socks') },
  };
}
