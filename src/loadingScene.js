// The picture behind the loading screen: a stadium at dusk, in big pixels if you play
// in pixel mode. Not a module: it has
// to be there before the game is (single.mjs puts it into the page right after the screen itself).
(() => {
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
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  // The game's own colours, for the dark and the light theme: slate, ivory and clay.
  const LOOKS = {
    dark: { sky: [[0, '#191919'], [0.16, '#211c1a'], [0.32, '#33251f'], [0.46, '#553529'], [0.58, '#8a4d39'], [0.68, '#c0674a'], [0.78, '#d97757'], [1, '#e89a7a']], sun: '#faf9f5', haze: '#f3c2a8', hills: '#744636', near: '#3d2a24', deep: '#2a1f1b', lamp: '#faf9f5', cloud: '250,249,245', net: '#a5735f', thin: 0.55 },
    light: { sky: [[0, '#faf9f5'], [0.2, '#f8f1e8'], [0.38, '#f5e2d3'], [0.54, '#f0c9b2'], [0.68, '#e8a88a'], [0.8, '#df8a69'], [1, '#d97757']], sun: '#ffffff', haze: '#fdf0e4', hills: '#c98a70', near: '#8a5544', deep: '#6b4034', lamp: '#faf9f5', cloud: '255,255,255', net: '#e3b39f', thin: 1.7 },
  };
  const HILLS = [[0, 0.775], [0.07, 0.72], [0.13, 0.765], [0.21, 0.68], [0.29, 0.768], [0.35, 0.73], [0.43, 0.785], [0.52, 0.7], [0.6, 0.775], [0.69, 0.725], [0.77, 0.782], [0.86, 0.71], [0.94, 0.772], [1, 0.735]];
  const CLOUDS = [[0.04, 0.34, 44, 0.42], [0.1, 0.475, 34, 0.5], [0.76, 0.255, 50, 0.42], [0.82, 0.53, 66, 0.5], [0.5, 0.4, 30, 0.3]]; // where, how wide, how thick
  const PATCHES = 'M0-5.6 5.3-1.7 3.3 4.5H-3.3L-5.3-1.7ZM-3.4-14.4H3.4L0-10.6ZM12.7-7.7 14.8-1.2 10.1-3.3ZM11.3 9.6 5.8 13.6 6.2 8.6ZM-5.8 13.6-11.3 9.6-6.2 8.6ZM-14.8-1.2-12.7-7.7-10.1-3.3Z', SEAMS = 'M0-5.6V-11M5.3-1.7 10.4-3.4M3.3 4.5 6.4 8.9M-3.3 4.5-6.4 8.9M-5.3-1.7-10.4-3.4';
  /** Between the tops: straight in pixels, else rounded. */
  const between = (x, tops, round) => { for (let i = 1; i < tops.length; i++) if (x <= tops[i][0]) { const [a, p] = tops[i - 1], [b, q] = tops[i], t = (x - a) / (b - a); return p + (q - p) * (round ? t * t * (3 - 2 * t) : t); } return tops.at(-1)[1]; };
  let was = '', last = Math.floor(Math.random() * TIPS.length);

  /** Another tip than the last one. */
  window.fg19tip = () => { last = (last + 1 + Math.floor(Math.random() * (TIPS.length - 1))) % TIPS.length; document.getElementById('ld-tip').textContent = TIPS[last]; };

  // For ASCII mode, here and in the menus: letters from thin to thick.
  const RAMP = ' .,:;~=+*coa#%@&$';
  /**
   * Write a picture in letters: `cols` by `rows` of them, each `wide` by `high`, onto `g`.
   * solid: with a darker colour behind each letter; else only the letters. onDark: what is behind them then.
   */
  window.fg19ascii = (pic, g, cols, rows, wide, high, { solid = true, onDark = true } = {}) => {
    const c = document.createElement('canvas'), s = c.getContext('2d', { willReadFrequently: true });
    c.width = cols * 2; c.height = rows * 2;
    s.imageSmoothingQuality = 'high'; s.drawImage(pic, 0, 0, c.width, c.height);
    const { data: d } = s.getImageData(0, 0, c.width, c.height), of = (r, gr, b) => (0.3 * r + 0.59 * gr + 0.11 * b) / 255;
    g.font = `700 ${Math.round(high * 0.92)}px "JetBrains Mono", "Courier New", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const m = [0, 0, 0], l = []; let full = 0;
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const k = ((y * 2 + j) * c.width + x * 2 + i) * 4, a = d[k + 3] / 255;
        full += a / 4; for (let q = 0; q < 3; q++) m[q] += d[k + q] * a; l.push(solid ? of(d[k], d[k + 1], d[k + 2]) : a);
      }
      if (full < 0.2) continue;
      for (let q = 0; q < 3; q++) m[q] /= full * 4;
      const light = of(...m), gx = (l[1] + l[3] - l[0] - l[2]) / 2, gy = (l[0] + l[1] - l[2] - l[3]) / 2, ax = Math.abs(gx), ay = Math.abs(gy);
      const edge = Math.hypot(gx, gy) > (solid ? 0.16 : 0.4), ch = edge ? (ax > 2.4 * ay ? '|' : ay > 2.4 * ax ? '-' : gx * gy > 0 ? '\\' : '/') : RAMP[Math.min(RAMP.length - 1, Math.max(1, Math.floor((solid ? light ** 0.8 : 0.45 + 0.55 * light) * RAMP.length)))];
      const bare = solid && light < 0.115 && !edge; // as dark as the page itself: nothing there
      let k = 1.55; // and never so dark, or so light, that it is lost on the page
      if (!solid) k = onDark ? Math.max(1.1, 0.42 / Math.max(light, 0.04)) : Math.min(1, 0.6 / Math.max(light, 0.04));
      if (solid) { g.fillStyle = `rgb(${m.map((v) => Math.round(v * Math.max(0.5, Math.min(1, 1 - (light - 0.115) * 5))))})`; g.fillRect(x * wide, y * high, wide, high); }
      if (bare) continue;
      g.fillStyle = `rgb(${m.map((v) => Math.min(255, Math.round(v * k + (solid || onDark ? 12 : 0))))})`;
      g.fillText(ch, (x + 0.5) * wide, (y + 0.53) * high);
    }
  };

  /** Paint it, if it isn't there already as it should be. All sizes are in big pixels; without pixel mode the same things are drawn smooth, as fine as the screen can. */
  window.fg19scene = () => {
    const el = document.getElementById('loading'), root = document.documentElement.dataset, name = root.look === 'light' ? 'light' : 'dark', look = LOOKS[name];
    const again = el.classList.contains('again'), written = again ? document.body.classList.contains('ascii') : root.draw === 'ascii', blocky = !written && (again ? document.body.classList.contains('pixel') : root.font === 'pixel'); // before the game is there, from the settings
    const px = Math.max(2, Math.round(Math.min(innerWidth, innerHeight) / 270)), W = Math.ceil(innerWidth / px), H = Math.ceil(innerHeight / px), fine = blocky ? 1 : px * Math.min(devicePixelRatio || 1, 2);
    if (was === `${W} ${H} ${name} ${blocky} ${written}` || !W || !H) return;
    was = `${W} ${H} ${name} ${blocky} ${written}`;
    el.classList.toggle('blocky', blocky); el.classList.toggle('written', written);
    const make = (id, w, h) => { const c = written ? document.createElement('canvas') : document.getElementById(id); c.width = Math.round(w * fine); c.height = Math.round(h * fine); const g = c.getContext('2d'); g.scale(fine, fine); return g; };
    const g = make('ld-scene', W, H), u = Math.min(H, W * 0.75) / 240; // u: how big a thing is, on a screen 240 pixels high

    const sharp = blocky ? Math.round : (v) => v, least = blocky ? 1 : 0;
    const box = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(sharp(x), sharp(y), Math.max(least, sharp(w)), Math.max(least, sharp(h))); };
    const dot = (x, y, r, colour) => {
      g.fillStyle = colour;
      if (!blocky) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); return; }
      for (let j = Math.floor(-r); j <= r; j++) for (let i = Math.floor(-r); i <= r; i++) if (Math.hypot(i, j) < r) g.fillRect(Math.round(x + i), Math.round(y + j), 1, 1);
    };
    /** From point to point, w wide. */
    const line = (points, w, colour) => {
      if (!blocky) { g.strokeStyle = colour; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (const p of points) g.lineTo(...p); g.stroke(); return; }
      for (let i = 1; i < points.length; i++) {
        const [[x1, y1], [x2, y2]] = [points[i - 1], points[i]], n = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1));
        for (let k = 0; k <= n; k++) box(x1 + (x2 - x1) * k / n - w / 2, y1 + (y2 - y1) * k / n - w / 2, w, w, colour);
      }
    };
    /** Everything under a line, from one side to the other. */
    const land = (top, colour, from = 0, to = W) => {
      g.fillStyle = colour;
      if (blocky) { for (let x = from; x < to; x++) g.fillRect(x, Math.round(top(x)), 1, H); return; }
      g.beginPath(); g.moveTo(from, H + 1); for (let x = from; x <= to; x += 0.5) g.lineTo(x, top(x)); g.lineTo(to, H + 1); g.fill();
    };

    // The near ground reaches up over the writing at the bottom, and everything stands that much higher with it.
    const ground = Math.min(H * 0.868, (el.querySelector('.ld-foot').getBoundingClientRect().top - 16) / px - H * 0.022), up = ground - H * 0.868;

    // The sky, with a sun.
    const sx = Math.round(W * 0.72), sy = Math.round(H * 0.735 + up), r = 18 * u;
    if (blocky) { // between two colours a pattern of dots
      const picture = g.createImageData(W, H), d = picture.data, sky = look.sky.map(([at, c]) => [at, rgb(c)]), sun = rgb(look.sun), haze = rgb(look.haze);
      for (let y = 0; y < H; y++) {
        const t = y / H, i = Math.max(1, sky.findIndex(([at]) => at >= t)), [a, p] = sky[i - 1], [b, q] = sky[i], f = (t - a) / (b - a);
        for (let x = 0; x < W; x++) {
          const sieve = BAYER[(y % 4) * 4 + (x % 4)], step = Math.floor(f * 5 + sieve) / 5, far = Math.hypot(x - sx, y - sy), k = (y * W + x) * 4;
          const near = Math.max(0, 1 - (far - r) / (r * 1.7)) ** 1.5 * 0.75 > sieve; // dots, thinner and thinner
          for (let c = 0; c < 3; c++) d[k + c] = far < r ? sun[c] : near ? haze[c] : p[c] + (q[c] - p[c]) * step;
          d[k + 3] = 255;
        }
      }
      g.putImageData(picture, 0, 0);
    } else {
      const sky = g.createLinearGradient(0, 0, 0, H), haze = g.createRadialGradient(sx, sy, r, sx, sy, r * 2.6);
      for (const [at, c] of look.sky) sky.addColorStop(at, c);
      box(0, 0, W, H, sky);
      haze.addColorStop(0, `${look.haze}80`); haze.addColorStop(1, `${look.haze}00`);
      dot(sx, sy, r * 2.6, haze); dot(sx, sy, r, look.sun);
    }
    land((x) => H * between(x / W, HILLS, !blocky) + up, look.hills);

    // The stadium: two decks under a roof, and floodlights at the corners.
    const cx = Math.round(W * 0.42), half = Math.round(Math.min(W * 0.27, 96 * u)), foot = H * 0.85 + up, tall = 34 * u, { near: dark, deep, lamp } = look;
    for (const side of [-1, 1]) for (const at of [0.62, 1.08]) {
      const x = cx + side * half * at, y = foot - tall * (at > 1 ? 1.5 : 1.75), w = 13 * u;
      box(x, y, 1.6 * u, H, dark); box(x - w / 2 + u, y - 5 * u, w, 7 * u, deep);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) if (blocky) box(x - w / 2 + (2 + i * 3) * u, y + (-3.8 + j * 3) * u, 1.8 * u, 1.8 * u, lamp); else dot(x - w / 2 + (2.9 + i * 3) * u, y + (-2.9 + j * 2.9) * u, 1.05 * u, lamp);
    }
    const roof = (x) => foot - tall * (1 - 0.3 * ((x - cx) / half) ** 2), decks = [cx - half, cx + half + (blocky ? 1 : 0)];
    land(roof, dark, ...decks); land((x) => roof(x) + 5 * u, deep, ...decks); land((x) => roof(x) + 7 * u, dark, ...decks);
    for (let x = cx - half; x <= cx + half; x += Math.max(3, Math.round(5 * u))) box(x, roof(x) + 12 * u, blocky ? 1 : 0.8 * u, 10 * u, deep); // pillars
    for (let i = Math.ceil(-half * 0.9); i <= half * 0.9; i++) if (BAYER[Math.abs(i * 7) % 16] > 0.55) { if (blocky) box(cx + i, roof(cx + i) + 9 * u, 1, 1, lamp); else dot(cx + i, roof(cx + i) + 9.4 * u, 0.42 * Math.max(u, 0.8), lamp); } // people with their lights on

    // The near side: a dark rise of grass with the one who kicked it, and the goal.
    const rise = (x) => ground + H * 0.022 * Math.sin(x / W * 7.2 + 2.4), grass = '#191919', mx = W * 0.105, my = rise(mx) + 1, at = (x, y) => [mx + x * u, my - y * u];
    land(rise, grass);
    // A leg or an arm: [x, y, how thick] at each joint, in one flowing curve. A knee is always a little in front of the line from hip to foot.
    const flesh = (...joints) => {
      const j = [joints[0], ...joints, joints.at(-1)];
      for (let i = 1; i < j.length - 2; i++) for (let k = 0; k <= 60; k++) {
        const t = k / 60, [x, y, w] = [0, 1, 2].map((c) => { const [a, b, d, e] = [j[i - 1][c], j[i][c], j[i + 1][c], j[i + 2][c]]; return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); });
        dot(...at(x, y), Math.max(blocky ? 1 : 0, w * u / 2), grass);
      }
    };
    flesh([-1, 18.8, 5.4], [-0.6, 14.8, 5], [0.2, 10.6, 3.4], [-1, 6.6, 3.2], [-2.4, 2.4, 1.9]); flesh([-2.5, 1.9, 2.1], [-0.4, 1.3, 2.2], [1.9, 0.9, 1.5]); // the leg they stand on, and its boot
    flesh([-0.4, 19.2, 5.6], [2.8, 17.6, 5.2], [6.6, 15.4, 3.6], [10, 12.8, 3.3], [13.2, 10.6, 1.9]); flesh([13.1, 10.5, 2.1], [15.2, 10.4, 2.2], [17.6, 11.2, 1.5]); // the one that has just struck the ball
    flesh([-0.7, 19, 5.8], [-1.5, 23.6, 5], [-2.9, 28, 6.2], [-3.7, 30.6, 6.4]); // the body, leaning back a little
    flesh([-5.4, 31.2, 3.2], [-9, 29.6, 2.6], [-12, 27.2, 2.1], [-15.8, 26.6, 1.6]); flesh([-2, 31.4, 3.2], [1.6, 30.2, 2.6], [4.8, 29.4, 2.1], [8.6, 31.4, 1.6]); // the arms, one back and one forward
    flesh([-3.8, 32, 3], [-3.4, 34.8, 2.7]);
    dot(...at(-3, 37.4), 3.4 * u, grass);
    const gx = W * 0.885, gy = rise(gx) + 1, white = '#faf9f5', { net } = look, gw = 27 * u, gh = 25 * u, thin = blocky ? 1 : 0.5 * u;
    for (let i = 1; i < 7; i++) line([[gx + gw * i / 7, gy - gh], [gx + gw * i / 7 + 3 * u, gy]], thin, net);
    for (let j = 1; j < 6; j++) line([[gx, gy - gh * j / 6], [gx + gw, gy - gh * j / 6]], thin, net);
    line([[gx, gy], [gx, gy - gh], [gx + gw, gy - gh], [gx + gw, gy]], 2 * u, white);
    if (!blocky) land((x) => rise(x) + 1, grass, gx - 3 * u, gx + gw + 3 * u); // the posts stand in the grass

    // Clouds have a layer of their own, which drifts.
    const s = make('ld-clouds', W, H);
    for (const [x, y, w, light] of CLOUDS) {
      s.fillStyle = `rgba(${look.cloud},${light * look.thin})`; s.beginPath();
      for (const [i, [from, to]] of [[0.25, 0.65], [0.08, 0.92], [0, 1]].entries()) {
        const l = W * x + (from - 0.5) * w * u, wide = (to - from) * w * u;
        if (blocky) s.rect(Math.round(l), Math.round(H * y) + Math.round([0, 5, 8][i] * u), Math.round(wide), Math.round([5, 3, 2.4][i] * u)); else s.roundRect(l, H * y + [-1, 3, 6.4][i] * u, wide, [9, 7, 4][i] * u, [4.5, 3.5, 2][i] * u);
      }
      s.fill();
    }
    // The ball.
    const n = Math.max(9, Math.round(11 * u)), o = make('ld-ball', n, n), m = (n - 1) / 2;
    if (blocky) {
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const far = Math.hypot(x - m, y - m) / (m + 0.4), turn = Math.atan2(y - m, x - m), patch = far < 0.36 || (far > 0.74 && Math.cos(turn * 5 + 1.57) > 0.35);
        if (far <= 1) { o.fillStyle = patch ? '#191919' : x + y > n * 1.25 ? '#d6d3c9' : '#faf9f5'; o.fillRect(x, y, 1, 1); }
      }
    } else {
      o.translate(n / 2, n / 2); o.scale(n / 32, n / 32);
      o.beginPath(); o.arc(0, 0, 15, 0, 7); o.fillStyle = '#faf9f5'; o.fill(); o.fillStyle = o.strokeStyle = '#191919'; o.fill(new Path2D(PATCHES)); o.lineWidth = 1.2; o.stroke(new Path2D(SEAMS)); o.stroke();
    }
    if (written) { // the clouds stay where they are: letters over letters can't be read
      const dpr = Math.min(devicePixelRatio || 1, 2), show = (id, pic, w, h, solid) => {
        const c = document.getElementById(id), high = 11, cols = Math.ceil(w / 6), rows = Math.ceil(h / high);
        c.width = cols * 6 * dpr; c.height = rows * high * dpr;
        window.fg19ascii(pic, c.getContext('2d'), cols, rows, 6 * dpr, high * dpr, { solid });
      };
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(s.canvas, 0, 0);
      show('ld-scene', g.canvas, innerWidth, innerHeight, true); document.getElementById('ld-clouds').width = 1;
      show('ld-ball', o.canvas, Math.max(40, n * px), Math.max(42, n * px), false);
    }
    // It leaves from the foot, and ends up in the net.
    const path = { '--x0': mx + 22 * u, '--y0': my - 15 * u, '--dx': gx + gw * 0.5 - mx - 22 * u, '--dy': gy - gh * 0.45 - my + 15 * u, '--up': H * 0.42 };
    for (const [k, v] of Object.entries(path)) el.style.setProperty(k, `${Math.round(v * px)}px`);
    el.style.setProperty('--big', written ? 1 / Math.min(devicePixelRatio || 1, 2) : px / fine); // how big one of the ball's pixels is
  };
  /** How much is there, 0 to 1. */
  window.fg19load = (k) => { document.getElementById('loading').style.setProperty('--done', k); document.getElementById('ld-much').textContent = `${Math.round(k * 100)}%`; };
  window.fg19tip(); window.fg19scene(); window.fg19load(0.03);
  addEventListener('resize', () => { if (!document.getElementById('loading').hidden) window.fg19scene(); });
})();
