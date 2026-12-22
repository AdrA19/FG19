/**
 * Many logos that should be see-through have white around them, or the grey
 * and white squares that stand for see-through, painted into the picture.
 * Clears that, from the edges inwards, in the pixels themselves. White inside
 * the logo stays, and so does everything if the picture is see-through already
 * or has any other background.
 */
export function clearAround(data, w, h) {
  const low = (i) => Math.min(data[i], data[i + 1], data[i + 2]), pale = (i, least) => low(i) >= least && Math.max(data[i], data[i + 1], data[i + 2]) - low(i) <= 14;
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  if (edge.filter((p) => data[p * 4 + 3] < 250).length > edge.length * 0.02) return false;
  const light = edge.filter((p) => pale(p * 4, 185)).map((p) => low(p * 4)).sort((a, b) => a - b);
  if (light.length < edge.length * 0.6) return false;
  const least = Math.min(235, light[Math.floor(light.length * 0.02)] - 8);
  const gone = new Uint8Array(w * h), todo = [];
  const visit = (p) => { if (!gone[p] && pale(p * 4, least)) { gone[p] = 1; todo.push(p); } };
  edge.forEach(visit);
  const around = (p, f) => { const x = p % w; if (x) f(p - 1); if (x < w - 1) f(p + 1); if (p >= w) f(p - w); if (p < w * (h - 1)) f(p + w); };
  while (todo.length) around(todo.pop(), visit);
  // The rim is half logo, half white: take the white out of it.
  const rim = new Set();
  for (let p = 0; p < w * h; p++) if (gone[p]) { data[p * 4 + 3] = 0; around(p, (q) => { if (!gone[q]) rim.add(q); }); }
  for (const p of rim) {
    const i = p * 4, a = Math.min(1, (255 - low(i)) / 110);
    if (a === 1) continue;
    for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, (data[i + c] - 255 * (1 - a)) / Math.max(a, 0.05));
    data[i + 3] = 255 * a;
  }
  return true;
}

/** The part of the picture that has something in it: [x, y, w, h]. */
export function filled(data, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? [0, 0, w, h] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
