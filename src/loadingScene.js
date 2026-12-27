// The picture behind the loading screen: a stadium at dusk in big pixels. Not a module: it has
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
  const make = (id, w, h) => { const c = document.getElementById(id); c.width = w; c.height = h; return c.getContext('2d'); };
  const tent = (x, tops) => { for (let i = 1; i < tops.length; i++) if (x <= tops[i][0]) { const [a, p] = tops[i - 1], [b, q] = tops[i]; return p + (q - p) * (x - a) / (b - a); } return tops.at(-1)[1]; };
  let was = '', last = Math.floor(Math.random() * TIPS.length);

  /** Another tip than the last one. */
  window.fg19tip = () => { last = (last + 1 + Math.floor(Math.random() * (TIPS.length - 1))) % TIPS.length; document.getElementById('ld-tip').textContent = TIPS[last]; };

  window.fg19scene = () => {
    const wide = innerWidth, high = innerHeight, px = Math.max(2, Math.round(Math.min(wide, high) / 270)), W = Math.ceil(wide / px), H = Math.ceil(high / px);
    const name = document.documentElement.dataset.look === 'light' ? 'light' : 'dark', look = LOOKS[name], SKY = look.sky.map(([at, c]) => [at, rgb(c)]), SUN = rgb(look.sun), HAZE = rgb(look.haze);
    if (was === `${W} ${H} ${name}` || !W || !H) return;
    was = `${W} ${H} ${name}`;
    const el = document.getElementById('loading');
    el.style.setProperty('--big', px); // of the ball: its pixels are as big as the others
    const g = make('ld-scene', W, H), u = Math.min(H, W * 0.75) / 240; // u: how big a thing is, on a screen 240 pixels high

    // The near ground reaches up over the writing at the bottom, and everything stands that much higher with it.
    const ground = Math.min(H * 0.868, (el.querySelector('.ld-foot').getBoundingClientRect().top - 16) / px - H * 0.022), up = ground - H * 0.868;

    // The sky, with a sun: between two colours a pattern of dots.
    const picture = g.createImageData(W, H), d = picture.data, sx = Math.round(W * 0.72), sy = Math.round(H * 0.735 + up), r = 18 * u;
    for (let y = 0; y < H; y++) {
      const t = y / H, i = Math.max(1, SKY.findIndex(([at]) => at >= t)), [a, p] = SKY[i - 1], [b, q] = SKY[i], f = (t - a) / (b - a);
      for (let x = 0; x < W; x++) {
        const dot = BAYER[(y % 4) * 4 + (x % 4)], step = Math.floor(f * 5 + dot) / 5, far = Math.hypot(x - sx, y - sy), k = (y * W + x) * 4;
        const glow = Math.max(0, 1 - (far - r) / (r * 1.7)) ** 1.5 * 0.75 > dot; // dots, thinner and thinner
        for (let c = 0; c < 3; c++) d[k + c] = far < r ? SUN[c] : glow ? HAZE[c] : p[c] + (q[c] - p[c]) * step;
        d[k + 3] = 255;
      }
    }
    g.putImageData(picture, 0, 0);
    const column = (x, y, colour) => { g.fillStyle = colour; g.fillRect(x, Math.round(y), 1, H); };
    const box = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };

    const hills = [[0, 0.775], [0.07, 0.72], [0.13, 0.765], [0.21, 0.68], [0.29, 0.768], [0.35, 0.73], [0.43, 0.785], [0.52, 0.7], [0.6, 0.775], [0.69, 0.725], [0.77, 0.782], [0.86, 0.71], [0.94, 0.772], [1, 0.735]];
    for (let x = 0; x < W; x++) column(x, H * tent(x / W, hills) + up, look.hills);

    // The stadium: two decks under a roof, and floodlights at the corners.
    const cx = Math.round(W * 0.42), half = Math.round(Math.min(W * 0.27, 96 * u)), foot = H * 0.85 + up, tall = 34 * u, { near: dark, deep, lamp } = look;
    for (let x = -half; x <= half; x++) {
      const e = Math.abs(x) / half, top = foot - tall * (1 - 0.3 * e * e);
      column(cx + x, top, dark);
      box(cx + x, top + 5 * u, 1, 2 * u, deep); // under the roof
      if ((x + half) % Math.max(3, Math.round(5 * u)) === 0) box(cx + x, top + 12 * u, 1, 10 * u, deep); // pillars
      if (e < 0.9 && BAYER[Math.abs(x * 7) % 16] > 0.55) box(cx + x, top + 9 * u, 1, 1, lamp); // people with their lights on
    }
    for (const side of [-1, 1]) for (const at of [0.62, 1.08]) {
      const x = cx + side * half * at, y = foot - tall * (at > 1 ? 1.5 : 1.75), w = 13 * u;
      box(x, y, 1.6 * u, H, dark); box(x - w / 2 + u, y - 5 * u, w, 7 * u, deep);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(x - w / 2 + (2 + i * 3) * u, y + (-3.8 + j * 3) * u, 1.8 * u, 1.8 * u, lamp);
    }

    // The near side: a dark rise of grass with the one who kicked it, and the goal.
    const rise = (x) => ground + H * 0.022 * Math.sin(x / W * 7.2 + 2.4), grass = '#191919';
    for (let x = 0; x < W; x++) column(x, rise(x), grass);
    const line = (x1, y1, x2, y2, w, colour) => { const n = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))); for (let i = 0; i <= n; i++) box(x1 + (x2 - x1) * i / n - w / 2, y1 + (y2 - y1) * i / n - w / 2, w, w, colour); };
    const mx = W * 0.105, my = rise(mx) + 1, at = (x, y) => [mx + x * u, my - y * u], limb = (w, ...points) => { for (let i = 1; i < points.length; i++) line(...at(...points[i - 1]), ...at(...points[i]), w * u, grass); };
    limb(3.4, [-3, 1], [-1, 9], [0, 18]); limb(1.8, [-3, 1], [0, 0.8]); // standing leg
    limb(3.4, [0, 18], [7, 14.5], [14, 17]); limb(1.8, [14, 17], [15.5, 20]); // the one that kicked
    limb(5.6, [-0.4, 19], [-2.4, 30]); limb(2.3, [-2.6, 31], [-9, 27], [-13, 31]); limb(2.3, [-2, 31], [4, 27], [8, 23]); // body and arms
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (Math.hypot(x, y) < 3.6) box(...at(-2.4 + x, 37.5 + y), u + 0.5, u + 0.5, grass); // head
    limb(2.4, [-2.6, 32], [-2.6, 35]);
    const gx = W * 0.885, gy = rise(gx) + 1, white = '#faf9f5', { net } = look, gw = 27 * u, gh = 25 * u;
    for (let i = 1; i < 7; i++) line(gx + gw * i / 7, gy - gh, gx + gw * i / 7 + 3 * u, gy, 1, net);
    for (let j = 1; j < 6; j++) line(gx, gy - gh * j / 6, gx + gw, gy - gh * j / 6, 1, net);
    line(gx, gy, gx, gy - gh, 2 * u, white); line(gx, gy - gh, gx + gw, gy - gh, 2 * u, white); line(gx + gw, gy - gh, gx + gw, gy, 2 * u, white);

    // Clouds have a layer of their own, which drifts.
    const s = make('ld-clouds', W, H);
    for (const [x, y, w, light] of [[0.04, 0.34, 44, 0.42], [0.1, 0.475, 34, 0.5], [0.76, 0.255, 50, 0.42], [0.82, 0.53, 66, 0.5], [0.5, 0.4, 30, 0.3]]) {
      s.fillStyle = `rgba(${look.cloud},${light * look.thin})`;
      for (const [i, [from, to]] of [[0.25, 0.65], [0.08, 0.92], [0, 1]].entries()) s.fillRect(Math.round(W * x + (from - 0.5) * w * u), Math.round(H * y) + Math.round([0, 5, 8][i] * u), Math.round((to - from) * w * u), Math.round([5, 3, 2.4][i] * u));
    }
    // The ball.
    const n = Math.max(9, Math.round(11 * u)), o = make('ld-ball', n, n), m = (n - 1) / 2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const far = Math.hypot(x - m, y - m) / (m + 0.4), turn = Math.atan2(y - m, x - m), patch = far < 0.36 || (far > 0.74 && Math.cos(turn * 5 + 1.57) > 0.35);
      if (far <= 1) { o.fillStyle = patch ? '#191919' : x + y > n * 1.25 ? '#d6d3c9' : '#faf9f5'; o.fillRect(x, y, 1, 1); }
    }
    // It leaves from the foot, and ends up in the net.
    const path = { '--x0': mx + 17 * u, '--y0': my - 21 * u, '--dx': gx + gw * 0.5 - mx - 17 * u, '--dy': gy - gh * 0.45 - my + 21 * u, '--up': H * 0.42 };
    for (const [k, v] of Object.entries(path)) el.style.setProperty(k, `${Math.round(v * px)}px`);
  };
  /** How much is there, 0 to 1. */
  window.fg19load = (k) => { document.getElementById('loading').style.setProperty('--done', k); document.getElementById('ld-much').textContent = `${Math.round(k * 100)}%`; };
  window.fg19tip(); window.fg19scene(); window.fg19load(0.03);
  addEventListener('resize', () => { if (!document.getElementById('loading').hidden) window.fg19scene(); });
})();
