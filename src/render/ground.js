import * as THREE from 'three';
import { mainColour, secondColour } from '../sim/teams.js';
import { HALF_L, HALF_W, BOARD_X, BOARD_Z } from '../sim/constants.js';

// A club's own ground: stands, roof, crowd, boards and floodlights, from the
// `ground` in teams.js. Built again whenever another club is at home.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const DEPTH = [0, 16, 24, 33], HEIGHT = [0, 11, 18, 28]; // by number of tiers
const CORNER = 8; // how far a bowl's corners curve in

/** Black or white, whichever reads better on a colour. */
const inkOn = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#17181b' : '#ffffff'; };

function texture(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/** Seated fans: rows of heads and shoulders, mostly in `color`, over the home side's seats. */
function crowdTexture(color, trim, seat) {
  const c = canvas(1024, 512), g = c.getContext('2d');
  g.fillStyle = '#15181f'; g.fillRect(0, 0, 1024, 512);
  const cols = [color, color, color, color, trim, '#e6e6e6', '#2a2a2a', '#3d5a80', '#8d99ae'];
  const skins = ['#f1c7a5', '#d9a47c', '#a86f4c', '#7a4b31', '#e8b893'];
  const rowH = 16;
  for (let y = 0; y < 512; y += rowH) {
    g.fillStyle = '#23272f'; g.fillRect(0, y + rowH - 4, 1024, 4); // step
    for (let x = 2; x < 1024; x += 11) {
      if (Math.random() < 0.1) { g.fillStyle = seat; g.fillRect(x, y + 5, 8, 8); continue; } // empty seat
      const jx = x + (Math.random() - 0.5) * 2, jy = y + 3 + Math.random() * 2;
      g.fillStyle = pick(cols);
      g.beginPath(); g.ellipse(jx + 4, jy + 9, 5, 5, 0, Math.PI, 0); g.fill();
      g.fillRect(jx - 1, jy + 9, 10, 4);
      g.fillStyle = pick(skins);
      g.beginPath(); g.arc(jx + 4, jy + 2.5, 2.6, 0, Math.PI * 2); g.fill();
      if (Math.random() < 0.15) { g.fillStyle = Math.random() < 0.6 ? color : trim; g.fillRect(jx - 2, jy - 3, 3, 6); } // scarf / raised arm
    }
  }
  return texture(c, true);
}

function lettering(text, bg, fg, w = 512, h = 64) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = `bold ${h * 0.6}px Arial, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h * 0.54, w - 24);
  return texture(c, true);
}

/** Returns { group, crowdMats, setDay, dispose }. `glow` is the floodlight halo. */
export function buildGround(home, away, glow) {
  const { name, tiers, roof, bowl } = home.ground;
  const group = Object.assign(new THREE.Group(), { name: 'ground' }), crowdMats = [], owned = [];
  const std = (o) => { const m = new THREE.MeshStandardMaterial(o); owned.push(m); return m; };
  const mesh = (geo, mat, x = 0, y = 0, z = 0, to = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };

  const concrete = std({ roughness: 1 }), roofMat = std({ roughness: 0.8, side: THREE.DoubleSide });
  const stripMat = std({ color: '#ffffff', emissive: '#eaf2ff' });
  const colour = mainColour(home);
  const fans = [crowdTexture(colour, secondColour(home), colour), crowdTexture(mainColour(away), secondColour(away), colour)];
  const lit = []; // boards and signs glow a little at night
  const sign = (tex) => { const m = std({ map: tex, emissiveMap: tex, emissive: '#ffffff' }); lit.push(m); return m; };
  const crowdMat = (side, u, v) => {
    const map = fans[side].clone();
    map.repeat.set(u, v); map.needsUpdate = true;
    const m = std({ map, roughness: 1, side: THREE.DoubleSide });
    crowdMats.push(m);
    return m;
  };

  // Advertising boards (the ball bounces off these in the sim)
  const ads = [[home.name.toUpperCase(), colour, inkOn(colour)], ['FG 19', '#0b3d91', '#ffffff'], [name.toUpperCase(), '#1c1c1c', '#ffd21f'], ['PLAY FAIR', '#0e6b3a', '#ffffff']]
    .map(([t, bg, fg]) => sign(lettering(t, bg, fg)));
  let n = 0;
  const board = (x, z, len, turn) => { mesh(new THREE.BoxGeometry(len, 0.9, 0.15), ads[n++ % ads.length], x, 0.45, z).rotation.y = turn; };
  for (let x = -HALF_L; x < HALF_L; x += 15) { board(x + 7.5, -BOARD_Z, 14.8, 0); board(x + 7.5, BOARD_Z, 14.8, Math.PI); }
  for (let z = -HALF_W; z < HALF_W; z += 17) { board(-BOARD_X, z + 8.5, 16.8, Math.PI / 2); board(BOARD_X, z + 8.5, 16.8, -Math.PI / 2); }

  // The name along the front of the roofs, once every 30 m or so.
  const nameTex = lettering(home.name.toUpperCase(), colour, inkOn(colour), 1024, 64);
  const band = (len) => { const t = nameTex.clone(); t.repeat.set(Math.max(1, Math.round(len / 30)), 1); t.needsUpdate = true; return sign(t); };
  const plain = std({ color: colour, roughness: 0.7 });

  /** One stand facing the middle of the pitch; `guests` is how much of it is for the away fans. */
  const stand = (len, t, covered, x, z, turn, guests = 0) => {
    const g = new THREE.Group(), depth = DEPTH[t], height = HEIGHT[t], d = depth / t, h = height / t, up = Math.hypot(d, h);
    const parts = guests ? [[-len / 2, len * (0.5 - guests), 0], [len * (0.5 - guests), len / 2, 1]] : [[-len / 2, len / 2, 0]];
    for (let i = 0; i < t; i++) {
      for (const [a, b, side] of parts) {
        mesh(new THREE.PlaneGeometry(b - a, up), crowdMat(side, (b - a) / 24, up / 10), (a + b) / 2, h * i + h / 2 + 1.2, -(d * i + d / 2), g).rotation.x = Math.atan2(h, d) - Math.PI / 2;
      }
      mesh(new THREE.BoxGeometry(len, 1.2, 0.3), concrete, 0, h * i + 0.6, -d * i, g);
    }
    mesh(new THREE.BoxGeometry(len, height + 4, 1), concrete, 0, (height + 4) / 2, -depth - 0.5, g);
    if (covered) {
      const r = mesh(new THREE.PlaneGeometry(len, depth + 6), roofMat, 0, height + 6, -depth / 2 + 1, g);
      r.rotation.x = Math.PI / 2 - 0.12;
      mesh(new THREE.BoxGeometry(len, 1.7, 0.3), band(len), 0, height + 6.6, 4.1, g);
      mesh(new THREE.BoxGeometry(len, 0.3, 0.4), stripMat, 0, height + 5.6, 3.8, g);
      for (let px = -len / 2 + 8; px < len / 2; px += 30) mesh(new THREE.CylinderGeometry(0.25, 0.25, height + 6), concrete, px, (height + 6) / 2, -depth - 0.2, g);
    } else mesh(new THREE.BoxGeometry(len, 1.7, 0.3), band(len), 0, height + 3.4, -depth + 0.2, g); // on the back wall
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    group.add(g);
  };

  const fx = BOARD_X + 5, fz = BOARD_Z + 4;
  const long = bowl ? 2 * (fx - CORNER) : HALF_L * 2 + 20, short = bowl ? 2 * (fz - CORNER) : HALF_W * 2 + 20;
  // The stand the television camera sits in is the main one: big and covered at every ground.
  const main = Math.max(2, tiers), ends = bowl ? tiers : Math.max(1, tiers - 1);
  stand(long, tiers, roof !== 'main', 0, -fz, 0);
  stand(long, main, true, 0, fz, Math.PI);
  stand(short, ends, roof === 'all', -fx, 0, Math.PI / 2);
  stand(short, ends, roof === 'all', fx, 0, -Math.PI / 2, 0.35);
  if (bowl) {
    const depth = DEPTH[tiers], height = HEIGHT[tiers], d = depth / tiers, h = height / tiers;
    const turn = (points, mat, start, x, z, y = 0) => mesh(new THREE.LatheGeometry(points.map(([r, py]) => new THREE.Vector2(r, py)), 8, start, Math.PI / 2), mat, x, y, z);
    const wall = std({ roughness: 1, side: THREE.DoubleSide }), curve = std({ color: colour, roughness: 0.7, side: THREE.DoubleSide });
    concrete.userData.like = wall;
    [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]].forEach(([sx, sz, q]) => {
      const x = sx * (fx - CORNER), z = sz * (fz - CORNER), start = (q * Math.PI) / 2, back = CORNER + depth;
      for (let i = 0; i < tiers; i++) {
        const r0 = CORNER + d * i, up = Math.hypot(d, h);
        turn([[r0, h * i + 1.2], [r0 + d, h * (i + 1) + 1.2]], crowdMat(0, ((r0 + d / 2) * Math.PI) / 2 / 24, up / 10), start, x, z);
        turn([[r0, h * i], [r0, h * i + 1.2]], wall, start, x, z);
      }
      turn([[back, 0], [back, height + 4]], wall, start, x, z);
      if (roof === 'all') {
        turn([[CORNER - 4, height + 6.4], [back + 1, height + 5]], roofMat, start, x, z);
        turn([[CORNER - 4.1, height + 5.7], [CORNER - 4.1, height + 7.4]], curve, start, x, z);
      } else turn([[back - 0.2, height + 2.6], [back - 0.2, height + 4.2]], curve, start, x, z);
    });
  }

  // Flags of the home side behind each end.
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) {
    const x = s * (fx + DEPTH[ends] + 1), y = HEIGHT[ends] + (roof === 'all' ? 9 : 6);
    mesh(new THREE.CylinderGeometry(0.08, 0.08, 6), concrete, x, y, i * 14);
    mesh(new THREE.BoxGeometry(0.05, 1.8, 3), plain, x, y + 2, i * 14 + 1.6);
  }

  // Floodlights: on towers in the corners, or along the roof of a covered bowl.
  const lampMat = std({ color: '#ffffff', emissive: '#fff6dd' }), frame = std({ color: '#2b2f38', roughness: 0.6, metalness: 0.4 });
  const halo = new THREE.SpriteMaterial({ map: glow, color: '#fff4dc', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  owned.push(halo);
  const glows = [];
  const bulb = new THREE.BoxGeometry(1.2, 0.9, 0.2);
  const lamps = (x, y, z, cols, rows) => {
    const head = new THREE.Group();
    head.position.set(x, y, z);
    head.lookAt(0, 0, 0);
    mesh(new THREE.BoxGeometry(cols * 1.5, rows * 1.25, 0.6), frame, 0, 0, -0.35, head);
    const bulbs = new THREE.InstancedMesh(bulb, lampMat, cols * rows), at = new THREE.Matrix4();
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) bulbs.setMatrixAt(i * rows + j, at.makeTranslation((i - (cols - 1) / 2) * 1.45, (j - (rows - 1) / 2) * 1.1, 0));
    head.add(bulbs);
    const s = new THREE.Sprite(halo);
    s.scale.set(rows * 4.5, rows * 4.5, 1);
    s.position.z = 1;
    head.add(s); glows.push(s);
    group.add(head);
  };
  if (bowl && roof === 'all') {
    for (const sz of [-1, 1]) for (const x of [-36, -12, 12, 36]) lamps(x, HEIGHT[sz > 0 ? main : tiers] + 8.6, sz * (fz - 4), 7, 1);
  } else {
    const x = fx + DEPTH[ends] * 0.75, z = fz + DEPTH[tiers] + 3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      mesh(new THREE.CylinderGeometry(0.5, 0.9, 45), concrete, sx * x, 22.5, sz * z);
      lamps(sx * (x - 1), 46, sz * (z - 1), 6, 4);
    }
  }

  return {
    group, crowdMats,
    setDay(day) {
      for (const m of crowdMats) m.color.setScalar(day ? 0.7 : 1); // the roof keeps the sun off them
      for (const m of lit) m.emissiveIntensity = day ? 0.05 : 0.35;
      for (const g of glows) g.visible = !day;
      lampMat.emissiveIntensity = day ? 0.1 : 4;
      stripMat.emissiveIntensity = day ? 0 : 1.1;
      concrete.color.set(day ? '#a9a89f' : '#3a3f4a');
      concrete.userData.like?.color.copy(concrete.color);
      roofMat.color.set(day ? '#d8d5ca' : '#20242c');
    },
    dispose() {
      group.removeFromParent();
      group.traverse((o) => o.geometry && !o.isSprite && o.geometry.dispose());
      for (const m of owned) { if (m.map && m.map !== glow) m.map.dispose(); m.dispose(); }
      for (const t of [...fans, nameTex]) t.dispose();
    },
  };
}
